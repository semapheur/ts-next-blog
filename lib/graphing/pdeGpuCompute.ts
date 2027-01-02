import { compile } from "mathjs"
import { validatePdeItem } from "./pdeParser"
import {
  computePdeSolverHash,
  type Pde3DItem,
  type PdeSnapshot,
  type PdeSolutionField,
} from "./pdeTypes"

// Minimal structural WebGPU compute interfaces (mirrors plot3dDynamicsGpu.ts)
interface GpuBufferLike {
  getMappedRange(offset?: number, size?: number): ArrayBuffer
  mapAsync(mode: number): Promise<void>
  unmap(): void
  destroy(): void
}

interface GpuDeviceLike {
  createShaderModule(desc: { code: string }): unknown
  createComputePipelineAsync(desc: {
    layout: "auto"
    compute: { module: unknown; entryPoint: string }
  }): Promise<unknown>
  createBuffer(desc: { size: number; usage: number }): GpuBufferLike
  createBindGroup(desc: {
    layout: unknown
    entries: Array<{ binding: number; resource: { buffer: GpuBufferLike } }>
  }): unknown
  createCommandEncoder(): {
    beginComputePass(): {
      setPipeline(p: unknown): void
      setBindGroup(index: number, bg: unknown): void
      dispatchWorkgroups(x: number, y?: number, z?: number): void
      end(): void
    }
    copyBufferToBuffer(
      src: GpuBufferLike,
      srcOffset: number,
      dst: GpuBufferLike,
      dstOffset: number,
      size: number,
    ): void
    finish(): unknown
  }
  queue: {
    writeBuffer(buf: GpuBufferLike, offset: number, data: ArrayBufferView): void
    submit(cmds: unknown[]): void
  }
}

const GPU_USAGE_STORAGE = 0x0080
const GPU_USAGE_COPY_SRC = 0x0004
const GPU_USAGE_COPY_DST = 0x0008
const GPU_USAGE_UNIFORM = 0x0040
const GPU_USAGE_MAP_READ = 0x0001
const GPU_MAP_READ = 0x0001

export function isWebGpuPdeComputeAvailable(): boolean {
  if (typeof navigator === "undefined") return false
  return "gpu" in navigator && Boolean((navigator as unknown as { gpu?: unknown }).gpu)
}

/**
 * Checks whether a PDE item is eligible for the fast WebGPU compute shader kernel:
 * scalar linear heat/diffusion equation (2D/3D) with explicit-euler and uniform
 * zero-Dirichlet or periodic boundaries.
 */
export function isPdeGpuEligible(item: Pde3DItem, paramValues: Record<string, number>): boolean {
  if (item.dimension < 2 || !item.timeDependent) return false
  if (item.variables.length !== 1) return false
  if (item.solver.solverId !== "explicit-euler") return false
  const val = validatePdeItem(item, paramValues)
  if (!val.valid || val.family !== "parabolic") return false
  const v = item.variables[0]
  const eq = val.equations[v]
  if (!eq || eq.isNonlinear || eq.hasMixedSpatial) return false
  if (eq.diffCoeffs.xx <= 0 || eq.diffCoeffs.yy <= 0) return false
  if (item.dimension === 3 && eq.diffCoeffs.zz <= 0) return false
  const bc = item.boundaryConditions[v]
  if (!bc) return false
  const faces = item.dimension === 3
    ? (["xMin", "xMax", "yMin", "yMax", "zMin", "zMax"] as const)
    : (["xMin", "xMax", "yMin", "yMax"] as const)
  for (const f of faces) {
    if (bc[f].type === "neumann") return false
    if (bc[f].type === "dirichlet" && bc[f].valueExpr.trim() !== "0") return false
  }
  return true
}

const HEAT_WGSL = /* wgsl */ `
struct Params {
  nx: u32,
  ny: u32,
  nz: u32,
  dim: u32,
  rx: f32,
  ry: f32,
  rz: f32,
  periodic: u32,
};

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> dst: array<f32>;

fn idx(ix: u32, iy: u32, iz: u32) -> u32 {
  return (iz * params.ny + iy) * params.nx + ix;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let total = params.nx * params.ny * params.nz;
  let i = gid.x;
  if (i >= total) { return; }

  let iz = i / (params.nx * params.ny);
  let rem = i - iz * params.nx * params.ny;
  let iy = rem / params.nx;
  let ix = rem - iy * params.nx;

  let isBx = (ix == 0u || ix == params.nx - 1u);
  let isBy = (iy == 0u || iy == params.ny - 1u);
  let isBz = (params.dim == 3u && (iz == 0u || iz == params.nz - 1u));

  if (isBx || isBy || isBz) {
    if (params.periodic == 0u) {
      dst[i] = 0.0;
    } else {
      let sx = select(ix, select(params.nx - 2u, 1u, ix == params.nx - 1u), isBx);
      let sy = select(iy, select(params.ny - 2u, 1u, iy == params.ny - 1u), isBy);
      let sz = select(iz, select(params.nz - 2u, 1u, iz == params.nz - 1u), isBz);
      dst[i] = src[idx(sx, sy, sz)];
    }
    return;
  }

  let c = src[i];
  var nextVal = c + params.rx * (src[idx(ix - 1u, iy, iz)] - 2.0 * c + src[idx(ix + 1u, iy, iz)]);
  nextVal += params.ry * (src[idx(ix, iy - 1u, iz)] - 2.0 * c + src[idx(ix, iy + 1u, iz)]);
  if (params.dim == 3u) {
    nextVal += params.rz * (src[idx(ix, iy, iz - 1u)] - 2.0 * c + src[idx(ix, iy, iz + 1u)]);
  }
  dst[i] = nextVal;
}
`

export async function runHeatPdeGpu(
  item: Pde3DItem,
  paramValues: Record<string, number>,
  shouldCancel: () => boolean,
  onProgress?: (fraction: number, label: string, partial?: PdeSolutionField) => void,
): Promise<PdeSolutionField | null> {
  if (!isWebGpuPdeComputeAvailable()) return null
  if (!isPdeGpuEligible(item, paramValues)) return null

  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now()
  const nav = navigator as unknown as { gpu: { requestAdapter(): Promise<{ requestDevice(): Promise<GpuDeviceLike> } | null> } }
  const adapter = await nav.gpu.requestAdapter()
  if (!adapter) return null
  const device = await adapter.requestDevice()

  const val = validatePdeItem(item, paramValues)
  const vName = item.variables[0]
  const eq = val.equations[vName]
  const dim = item.dimension
  const nx = Math.max(5, Math.floor(item.domain.nx))
  const ny = Math.max(5, Math.floor(item.domain.ny))
  const nz = dim === 3 ? Math.max(5, Math.floor(item.domain.nz)) : 1
  const total = nx * ny * nz
  const dx = (item.domain.xMax - item.domain.xMin) / (nx - 1)
  const dy = (item.domain.yMax - item.domain.yMin) / (ny - 1)
  const dz = dim === 3 ? (item.domain.zMax - item.domain.zMin) / (nz - 1) : 1

  const tStart = item.domain.tStart
  const tEnd = item.domain.tEnd
  const numSteps = Math.min(20000, Math.max(1, Math.ceil((tEnd - tStart) / Math.max(1e-5, item.solver.timeStep))))
  const dt = (tEnd - tStart) / numSteps
  const budgetBytes = Math.max(4, item.solver.memoryBudgetMb) * 1024 * 1024
  const maxSnaps = Math.max(2, Math.floor(budgetBytes / Math.max(1, total * 4)))
  const targetSnaps = Math.max(2, Math.min(item.solver.snapshotCount, maxSnaps, numSteps + 1))
  const snapEvery = Math.max(1, Math.floor(numSteps / (targetSnaps - 1)))

  const init = new Float32Array(total)
  const icFn = compile(item.initialConditions[vName]?.valueExpr || "0")
  const bc = item.boundaryConditions[vName]
  const periodic = bc.xMin.type === "periodic" ? 1 : 0
  const scope: Record<string, number> = { x: 0, y: 0, z: 0, t: tStart, ...paramValues }
  for (let iz = 0; iz < nz; iz++) {
    const z = dim === 3 ? item.domain.zMin + iz * dz : 0
    for (let iy = 0; iy < ny; iy++) {
      const y = item.domain.yMin + iy * dy
      for (let ix = 0; ix < nx; ix++) {
        scope.x = item.domain.xMin + ix * dx
        scope.y = y
        scope.z = z
        const v = icFn.evaluate(scope)
        init[(iz * ny + iy) * nx + ix] = typeof v === "number" && Number.isFinite(v) ? v : 0
      }
    }
  }

  const uniformData = new ArrayBuffer(32)
  const u32 = new Uint32Array(uniformData)
  const f32 = new Float32Array(uniformData)
  u32[0] = nx
  u32[1] = ny
  u32[2] = nz
  u32[3] = dim
  f32[4] = (eq.diffCoeffs.xx * dt) / (dx * dx)
  f32[5] = (eq.diffCoeffs.yy * dt) / (dy * dy)
  f32[6] = dim === 3 ? (eq.diffCoeffs.zz * dt) / (dz * dz) : 0
  u32[7] = periodic

  const byteSize = total * 4
  const uniformBuf = device.createBuffer({ size: 32, usage: GPU_USAGE_UNIFORM | GPU_USAGE_COPY_DST })
  const bufA = device.createBuffer({ size: byteSize, usage: GPU_USAGE_STORAGE | GPU_USAGE_COPY_SRC | GPU_USAGE_COPY_DST })
  const bufB = device.createBuffer({ size: byteSize, usage: GPU_USAGE_STORAGE | GPU_USAGE_COPY_SRC | GPU_USAGE_COPY_DST })
  const readBuf = device.createBuffer({ size: byteSize, usage: GPU_USAGE_MAP_READ | GPU_USAGE_COPY_DST })

  device.queue.writeBuffer(uniformBuf, 0, new Uint8Array(uniformData))
  device.queue.writeBuffer(bufA, 0, init)
  device.queue.writeBuffer(bufB, 0, init)

  const mod = device.createShaderModule({ code: HEAT_WGSL })
  const pipeline = (await device.createComputePipelineAsync({
    layout: "auto",
    compute: { module: mod, entryPoint: "main" },
  })) as { getBindGroupLayout(index: number): unknown }
  const bgl = pipeline.getBindGroupLayout(0)
  const bgAB = device.createBindGroup({
    layout: bgl,
    entries: [
      { binding: 0, resource: { buffer: uniformBuf } },
      { binding: 1, resource: { buffer: bufA } },
      { binding: 2, resource: { buffer: bufB } },
    ],
  })
  const bgBA = device.createBindGroup({
    layout: bgl,
    entries: [
      { binding: 0, resource: { buffer: uniformBuf } },
      { binding: 1, resource: { buffer: bufB } },
      { binding: 2, resource: { buffer: bufA } },
    ],
  })

  const makeSnap = (t: number, arr: Float32Array): { snap: PdeSnapshot; invalid: boolean; energy: number } => {
    let min = Infinity; let max = -Infinity; let energy = 0
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i]
      if (!Number.isFinite(v) || Math.abs(v) > 1e8) {
        return { snap: { time: t, values: {}, minByVar: {}, maxByVar: {} }, invalid: true, energy: NaN }
      }
      if (v < min) min = v
      if (v > max) max = v
      energy += v * v
    }
    return {
      snap: { time: t, values: { [vName]: arr }, minByVar: { [vName]: min }, maxByVar: { [vName]: max } },
      invalid: false,
      energy: energy / Math.max(1, arr.length),
    }
  }

  const hash = computePdeSolverHash(item, paramValues)
  const snapshots: PdeSnapshot[] = []
  const energyHistory: number[] = []
  const s0 = makeSnap(tStart, new Float32Array(init))
  snapshots.push(s0.snap)
  energyHistory.push(s0.energy)

  const workgroups = Math.ceil(total / 64)
  let ping = true
  let cancelled = false
  let diverged = false

  try {
    for (let step = 1; step <= numSteps; step++) {
      if (shouldCancel()) { cancelled = true; break }
      const enc = device.createCommandEncoder()
      const pass = enc.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, ping ? bgAB : bgBA)
      pass.dispatchWorkgroups(workgroups)
      pass.end()
      ping = !ping

      if (step % snapEvery === 0 || step === numSteps) {
        const activeBuf = ping ? bufA : bufB
        enc.copyBufferToBuffer(activeBuf, 0, readBuf, 0, byteSize)
        device.queue.submit([enc.finish()])
        await readBuf.mapAsync(GPU_MAP_READ)
        const copy = new Float32Array(readBuf.getMappedRange(0, byteSize).slice(0))
        readBuf.unmap()
        const t = tStart + step * dt
        const sr = makeSnap(t, copy)
        if (sr.invalid) { diverged = true; break }
        snapshots.push(sr.snap)
        energyHistory.push(sr.energy)
        onProgress?.(step / numSteps, `GPU t = ${t.toFixed(2)} / ${tEnd.toFixed(2)}`)
      } else {
        device.queue.submit([enc.finish()])
      }
    }
  } finally {
    uniformBuf.destroy()
    bufA.destroy()
    bufB.destroy()
    readBuf.destroy()
  }

  const wallTimeMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0
  return {
    itemId: item.id,
    solverHash: hash,
    dimension: dim,
    timeDependent: true,
    variables: [vName],
    nx,
    ny,
    nz,
    dx,
    dy,
    dz,
    domain: {
      xMin: item.domain.xMin,
      xMax: item.domain.xMax,
      yMin: item.domain.yMin,
      yMax: item.domain.yMax,
      zMin: dim === 3 ? item.domain.zMin : 0,
      zMax: dim === 3 ? item.domain.zMax : 0,
    },
    tStart,
    tEnd,
    snapshots,
    status: cancelled ? "cancelled" : diverged ? "diverged" : "converged",
    message: cancelled
      ? "GPU simulation cancelled."
      : diverged
        ? "GPU simulation diverged. Reduce Δt."
        : `GPU completed ${numSteps} steps (${snapshots.length} snapshots, ${wallTimeMs.toFixed(0)} ms).`,
    diagnostics: {
      iterations: numSteps,
      residual: null,
      residualHistory: [],
      cfl: val.cflEstimate,
      diffusionNumber: val.diffusionNumberEstimate,
      stabilityNote: val.stabilityNote,
      energyHistory,
      wallTimeMs,
      backendUsed: "gpu",
      memoryBytes: snapshots.reduce((acc, s) => acc + (s.values[vName]?.byteLength ?? 0), 0),
      solverLabel: "Explicit Euler (WebGPU Compute)",
      warnings: val.warnings,
    },
  }
}
