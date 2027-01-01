import { parse, type MathNode } from "mathjs"
import type { EquilibriumAnalysis3D } from "./plot3dOdeEngine"
import {
  BASIN_DIVERGENT_HEX,
  BASIN_PALETTE_HEX,
  BASIN_UNCLASSIFIED_HEX,
  buildSlice2DFrame,
  classifyBasinEndState,
  formatFiniteTimeNote,
  sliceUVToWorld3D,
  type BasinLegendEntry,
  type BasinSliceResult3D,
  type FtleSliceResult3D,
} from "./plot3dDynamicsEngine"
import type { Basins3DConfig, Bounds3D, Dynamics3DSliceAxis, Vec3 } from "./plot3dTypes"

// Minimal structural WebGPU compute interfaces (no @webgpu/types dependency needed)
interface GpuDeviceLike {
  createShaderModule(desc: { code: string }): unknown
  createComputePipelineAsync(desc: {
    layout: "auto"
    compute: { module: unknown; entryPoint: string }
  }): Promise<GpuPipelineLike>
  createBuffer(desc: {
    size: number
    usage: number
    mappedAtCreation?: boolean
  }): GpuBufferLike
  createBindGroup(desc: {
    layout: unknown
    entries: Array<{ binding: number; resource: { buffer: GpuBufferLike } }>
  }): unknown
  createCommandEncoder(): {
    beginComputePass(): {
      setPipeline(p: unknown): void
      setBindGroup(index: number, bg: unknown): void
      dispatchWorkgroups(x: number): void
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
  pushErrorScope?(filter: "validation" | "out-of-memory"): void
  popErrorScope?(): Promise<{ message?: string } | null>
}

interface GpuBufferLike {
  getMappedRange(offset?: number, size?: number): ArrayBuffer
  mapAsync(mode: number): Promise<void>
  unmap(): void
  destroy(): void
}

interface GpuPipelineLike {
  getBindGroupLayout(index: number): unknown
}

const GPU_USAGE_MAP_READ = 0x0001
const GPU_USAGE_COPY_SRC = 0x0004
const GPU_USAGE_COPY_DST = 0x0008
const GPU_USAGE_UNIFORM = 0x0040
const GPU_USAGE_STORAGE = 0x0080
const GPU_MAP_READ = 0x0001

let cachedDevicePromise: Promise<GpuDeviceLike | null> | null = null
const pipelineCache = new Map<string, GpuPipelineLike>()

export function isWebGpuOdeComputeAvailable(): boolean {
  if (typeof navigator === "undefined") return false
  const gpu = (navigator as unknown as { gpu?: { requestAdapter?: unknown } }).gpu
  return Boolean(gpu && typeof gpu.requestAdapter === "function")
}

async function getOdeComputeDevice(): Promise<GpuDeviceLike | null> {
  if (!isWebGpuOdeComputeAvailable()) return null
  if (cachedDevicePromise) return cachedDevicePromise
  cachedDevicePromise = (async () => {
    try {
      const gpu = (
        navigator as unknown as {
          gpu: {
            requestAdapter: () => Promise<{ requestDevice: () => Promise<GpuDeviceLike> } | null>
          }
        }
      ).gpu
      const adapter = await gpu.requestAdapter()
      if (!adapter) return null
      return await adapter.requestDevice()
    } catch {
      return null
    }
  })()
  return cachedDevicePromise
}

const SUPPORTED_WGSL_FUNCS = new Set([
  "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh",
  "exp", "log", "sqrt", "abs", "sign", "floor", "ceil", "round",
  "min", "max", "pow",
])

function formatWgslFloat(val: number): string {
  if (!Number.isFinite(val)) return "0.0"
  const s = val.toString()
  if (s.includes(".") || s.includes("e") || s.includes("E")) return `${s}`
  return `${s}.0`
}

/**
 * Safely transpiles a mathjs scalar expression of `(x, y, z)` and numeric parameters
 * into a WGSL `f32` expression string. Returns `null` if any construct is unsupported.
 */
export function transpileExprToWgsl(
  expr: string,
  params: Record<string, number>,
): string | null {
  let ast: MathNode
  try {
    ast = parse(expr)
  } catch {
    return null
  }

  const visit = (node: MathNode): string | null => {
    const n = node as unknown as {
      type: string
      value?: unknown
      name?: string
      op?: string
      fn?: string
      args?: MathNode[]
      content?: MathNode
    }

    switch (n.type) {
      case "ConstantNode": {
        const v = Number(n.value)
        if (!Number.isFinite(v)) return null
        return formatWgslFloat(v)
      }
      case "SymbolNode": {
        const name = n.name ?? ""
        if (name === "x" || name === "y" || name === "z") return name
        if (name === "pi" || name === "PI") return "3.14159265"
        if (name === "e" || name === "E") return "2.71828183"
        if (name === "tau") return "6.2831853"
        if (Object.prototype.hasOwnProperty.call(params, name) && Number.isFinite(params[name])) {
          return formatWgslFloat(params[name])
        }
        return null
      }
      case "ParenthesisNode": {
        if (!n.content) return null
        const inner = visit(n.content)
        return inner ? `(${inner})` : null
      }
      case "OperatorNode": {
        const args = n.args ?? []
        if (n.fn === "unaryMinus" && args.length === 1) {
          const a = visit(args[0])
          return a ? `(-(${a}))` : null
        }
        if (n.fn === "unaryPlus" && args.length === 1) {
          return visit(args[0])
        }
        if (args.length === 2) {
          const l = visit(args[0])
          const r = visit(args[1])
          if (!l || !r) return null
          if (n.op === "+" || n.op === "-" || n.op === "*" || n.op === "/") {
            return `((${l}) ${n.op} (${r}))`
          }
          if (n.op === "^") {
            return `pow(${l}, ${r})`
          }
        }
        return null
      }
      case "FunctionNode": {
        const fname = (n.name ?? "").toLowerCase()
        const mapped = fname === "ln" ? "log" : fname
        const args = n.args ?? []
        if (!SUPPORTED_WGSL_FUNCS.has(mapped)) return null
        const compiledArgs: string[] = []
        for (const a of args) {
          const c = visit(a)
          if (!c) return null
          compiledArgs.push(c)
        }
        if (mapped === "pow" && compiledArgs.length !== 2) return null
        if ((mapped === "min" || mapped === "max") && compiledArgs.length !== 2) return null
        if (mapped !== "pow" && mapped !== "min" && mapped !== "max" && compiledArgs.length !== 1) return null
        return `${mapped}(${compiledArgs.join(", ")})`
      }
      default:
        return null
    }
  }

  return visit(ast)
}

function buildOdeSliceShader(pWgsl: string, qWgsl: string, rWgsl: string, mode: "basin" | "ftle"): string {
  const header = `
struct Params {
  res: u32,
  steps: u32,
  axis: u32, // 0=xy, 1=xz, 2=yz
  _pad: u32,
  uMin: f32,
  uMax: f32,
  vMin: f32,
  vMax: f32,
  sliceOffset: f32,
  dt: f32,
  ceiling: f32,
  eps: f32,
  horizon: f32,
  _p1: f32,
  _p2: f32,
  _p3: f32,
};

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read_write> outBuf: array<vec4<f32>>;

fn field(p: vec3<f32>) -> vec3<f32> {
  let x = p.x;
  let y = p.y;
  let z = p.z;
  return vec3<f32>(${pWgsl}, ${qWgsl}, ${rWgsl});
}

fn flowEnd(p0: vec3<f32>, steps: u32, dt: f32, ceilR: f32) -> vec4<f32> {
  var p = p0;
  for (var i: u32 = 0u; i < steps; i = i + 1u) {
    let k1 = field(p);
    let k2 = field(p + 0.5 * dt * k1);
    let k3 = field(p + 0.5 * dt * k2);
    let k4 = field(p + dt * k3);
    p = p + (dt / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4);
    if (length(p) > ceilR || !(abs(p.x) < 1e6 && abs(p.y) < 1e6 && abs(p.z) < 1e6)) {
      return vec4<f32>(p, 0.0);
    }
  }
  return vec4<f32>(p, 1.0);
}

fn uvToWorld(u: f32, v: f32) -> vec3<f32> {
  if (params.axis == 1u) { return vec3<f32>(u, params.sliceOffset, v); }
  if (params.axis == 2u) { return vec3<f32>(params.sliceOffset, u, v); }
  return vec3<f32>(u, v, params.sliceOffset);
}
`

  if (mode === "basin") {
    return `${header}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  let total = params.res * params.res;
  if (idx >= total) { return; }
  let row = idx / params.res;
  let col = idx % params.res;
  let denom = max(1.0, f32(params.res - 1u));
  let u = params.uMin + (f32(col) / denom) * (params.uMax - params.uMin);
  let v = params.vMin + (f32(row) / denom) * (params.vMax - params.vMin);
  let p0 = uvToWorld(u, v);
  outBuf[idx] = flowEnd(p0, params.steps, params.dt, params.ceiling);
}
`
  }

  return `${header}
fn maxEigSym3(a11: f32, a12: f32, a13: f32, a22: f32, a23: f32, a33: f32) -> f32 {
  var v = vec3<f32>(0.577, 0.577, 0.577);
  var eig = 1.0;
  for (var i: u32 = 0u; i < 12u; i = i + 1u) {
    let w = vec3<f32>(
      a11 * v.x + a12 * v.y + a13 * v.z,
      a12 * v.x + a22 * v.y + a23 * v.z,
      a13 * v.x + a23 * v.y + a33 * v.z
    );
    let n = length(w);
    if (n < 1e-12) { return 1.0; }
    v = w / n;
    eig = n;
  }
  return max(1e-12, eig);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  let total = params.res * params.res;
  if (idx >= total) { return; }
  let row = idx / params.res;
  let col = idx % params.res;
  let denom = max(1.0, f32(params.res - 1u));
  let u = params.uMin + (f32(col) / denom) * (params.uMax - params.uMin);
  let v = params.vMin + (f32(row) / denom) * (params.vMax - params.vMin);
  let p0 = uvToWorld(u, v);
  let e = params.eps;
  let xp = flowEnd(p0 + vec3<f32>(e, 0.0, 0.0), params.steps, params.dt, 1e4);
  let xm = flowEnd(p0 - vec3<f32>(e, 0.0, 0.0), params.steps, params.dt, 1e4);
  let yp = flowEnd(p0 + vec3<f32>(0.0, e, 0.0), params.steps, params.dt, 1e4);
  let ym = flowEnd(p0 - vec3<f32>(0.0, e, 0.0), params.steps, params.dt, 1e4);
  let zp = flowEnd(p0 + vec3<f32>(0.0, 0.0, e), params.steps, params.dt, 1e4);
  let zm = flowEnd(p0 - vec3<f32>(0.0, 0.0, e), params.steps, params.dt, 1e4);
  if (xp.w < 0.5 || xm.w < 0.5 || yp.w < 0.5 || ym.w < 0.5 || zp.w < 0.5 || zm.w < 0.5) {
    outBuf[idx] = vec4<f32>(0.0, 0.0, 0.0, 0.0);
    return;
  }
  let inv = 0.5 / e;
  let f0 = (xp.xyz - xm.xyz) * inv;
  let f1 = (yp.xyz - ym.xyz) * inv;
  let f2 = (zp.xyz - zm.xyz) * inv;
  let c11 = dot(f0, f0);
  let c12 = dot(f0, f1);
  let c13 = dot(f0, f2);
  let c22 = dot(f1, f1);
  let c23 = dot(f1, f2);
  let c33 = dot(f2, f2);
  let lmax = maxEigSym3(c11, c12, c13, c22, c23, c33);
  let ftle = log(sqrt(lmax)) / max(1e-3, params.horizon);
  outBuf[idx] = vec4<f32>(ftle, 0.0, 0.0, 1.0);
}
`
}

async function runSliceCompute(
  pExpr: string,
  qExpr: string,
  rExpr: string,
  params: Record<string, number>,
  mode: "basin" | "ftle",
  axis: Dynamics3DSliceAxis,
  offset: number,
  bounds: Bounds3D,
  resolution: number,
  horizon: number,
  ceiling: number,
  eps: number,
): Promise<Float32Array | null> {
  const pWgsl = transpileExprToWgsl(pExpr, params)
  const qWgsl = transpileExprToWgsl(qExpr, params)
  const rWgsl = transpileExprToWgsl(rExpr, params)
  if (!pWgsl || !qWgsl || !rWgsl) return null

  const device = await getOdeComputeDevice()
  if (!device) return null

  const cacheKey = `${mode}:${pWgsl}|${qWgsl}|${rWgsl}`
  let pipeline = pipelineCache.get(cacheKey)
  if (!pipeline) {
    try {
      device.pushErrorScope?.("validation")
      const code = buildOdeSliceShader(pWgsl, qWgsl, rWgsl, mode)
      const moduleObj = device.createShaderModule({ code })
      pipeline = await device.createComputePipelineAsync({
        layout: "auto",
        compute: { module: moduleObj, entryPoint: "main" },
      })
      const err = await device.popErrorScope?.()
      if (err) return null
      if (pipelineCache.size >= 16) {
        const firstKey = pipelineCache.keys().next().value
        if (firstKey) pipelineCache.delete(firstKey)
      }
      pipelineCache.set(cacheKey, pipeline)
    } catch {
      return null
    }
  }

  const res = Math.max(8, Math.min(96, Math.round(resolution)))
  const total = res * res
  const frame = buildSlice2DFrame(bounds, axis, offset)
  const dt = Math.max(0.02, Math.min(0.08, horizon / 320))
  const steps = Math.max(8, Math.min(600, Math.round(horizon / dt)))
  const h = horizon / steps

  const uniformData = new ArrayBuffer(64)
  const uView = new Uint32Array(uniformData)
  const fView = new Float32Array(uniformData)
  uView[0] = res
  uView[1] = steps
  uView[2] = axis === "xz" ? 1 : axis === "yz" ? 2 : 0
  uView[3] = 0
  fView[4] = frame.uMin
  fView[5] = frame.uMax
  fView[6] = frame.vMin
  fView[7] = frame.vMax
  fView[8] = offset
  fView[9] = h
  fView[10] = ceiling
  fView[11] = eps
  fView[12] = horizon

  const outBytes = total * 16
  let uniformBuf: GpuBufferLike | null = null
  let outBuf: GpuBufferLike | null = null
  let readBuf: GpuBufferLike | null = null

  try {
    uniformBuf = device.createBuffer({
      size: 64,
      usage: GPU_USAGE_UNIFORM | GPU_USAGE_COPY_DST,
    })
    outBuf = device.createBuffer({
      size: outBytes,
      usage: GPU_USAGE_STORAGE | GPU_USAGE_COPY_SRC,
    })
    readBuf = device.createBuffer({
      size: outBytes,
      usage: GPU_USAGE_MAP_READ | GPU_USAGE_COPY_DST,
    })

    device.queue.writeBuffer(uniformBuf, 0, new Uint8Array(uniformData))
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: { buffer: outBuf } },
      ],
    })
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, bindGroup)
    pass.dispatchWorkgroups(Math.ceil(total / 64))
    pass.end()
    encoder.copyBufferToBuffer(outBuf, 0, readBuf, 0, outBytes)
    device.queue.submit([encoder.finish()])

    await readBuf.mapAsync(GPU_MAP_READ)
    const copy = new Float32Array(readBuf.getMappedRange(0, outBytes)).slice()
    readBuf.unmap()
    return copy
  } catch {
    return null
  } finally {
    uniformBuf?.destroy()
    outBuf?.destroy()
    readBuf?.destroy()
  }
}

export async function runBasinSliceGpu3D(
  pExpr: string,
  qExpr: string,
  rExpr: string,
  params: Record<string, number>,
  bounds: Bounds3D,
  equilibria: EquilibriumAnalysis3D[],
  config: Basins3DConfig,
  resolutionOverride?: number,
): Promise<BasinSliceResult3D | null> {
  const res = Math.max(8, Math.min(80, Math.round(resolutionOverride ?? config.resolution)))
  const raw = await runSliceCompute(
    pExpr,
    qExpr,
    rExpr,
    params,
    "basin",
    config.sliceAxis,
    config.sliceOffset,
    bounds,
    res,
    config.horizon,
    config.divergenceCeiling,
    0.005,
  )
  if (!raw) return null

  const targets = equilibria.slice(0, 8)
  const labels = new Int16Array(res * res)
  const counts = new Map<number, number>()
  for (let i = 0; i < res * res; i++) {
    const ok = raw[i * 4 + 3] > 0.5
    const end: [number, number, number] | null = ok
      ? [raw[i * 4], raw[i * 4 + 1], raw[i * 4 + 2]]
      : null
    const code = classifyBasinEndState(end, targets, config.convergenceRadius, config.divergenceCeiling)
    labels[i] = code
    counts.set(code, (counts.get(code) ?? 0) + 1)
  }

  const frame = buildSlice2DFrame(bounds, config.sliceAxis, config.sliceOffset)
  const du = res > 1 ? (frame.uMax - frame.uMin) / (res - 1) : 0
  const dv = res > 1 ? (frame.vMax - frame.vMin) / (res - 1) : 0
  const boundaryPoints: Vec3[] = []
  for (let row = 0; row < res - 1; row++) {
    for (let col = 0; col < res - 1; col++) {
      const a = labels[row * res + col]
      const b = labels[row * res + col + 1]
      const c = labels[(row + 1) * res + col]
      const d = labels[(row + 1) * res + col + 1]
      if (a === b && a === c && a === d) continue
      boundaryPoints.push(
        sliceUVToWorld3D(frame, frame.uMin + (col + 0.5) * du, frame.vMin + (row + 0.5) * dv),
      )
    }
  }

  const legend: BasinLegendEntry[] = []
  targets.forEach((eq, idx) => {
    const count = counts.get(idx) ?? 0
    if (count > 0 || eq.category === "stable") {
      legend.push({
        id: idx,
        label: `E${idx + 1} (${eq.subtype})`,
        color: BASIN_PALETTE_HEX[idx % BASIN_PALETTE_HEX.length],
        kind: "equilibrium",
        center: { x: eq.x, y: eq.y, z: eq.z },
        count,
      })
    }
  })
  if ((counts.get(-2) ?? 0) > 0) {
    legend.push({ id: -2, label: "Divergent", color: BASIN_DIVERGENT_HEX, kind: "divergent", count: counts.get(-2) ?? 0 })
  }
  if ((counts.get(-1) ?? 0) > 0) {
    legend.push({ id: -1, label: "Unclassified", color: BASIN_UNCLASSIFIED_HEX, kind: "unclassified", count: counts.get(-1) ?? 0 })
  }

  return {
    frame,
    resolution: res,
    labels,
    boundaryPoints,
    legend,
    horizon: config.horizon,
    backend: "gpu",
    note: `${formatFiniteTimeNote(config.horizon)} · WebGPU RK4`,
  }
}

export async function runFtleSliceGpu3D(
  pExpr: string,
  qExpr: string,
  rExpr: string,
  params: Record<string, number>,
  bounds: Bounds3D,
  axis: Dynamics3DSliceAxis,
  offset: number,
  resolution: number,
  horizon: number,
): Promise<FtleSliceResult3D | null> {
  const res = Math.max(8, Math.min(72, Math.round(resolution)))
  const frame = buildSlice2DFrame(bounds, axis, offset)
  const eps = Math.max(1e-4, Math.min(0.02, Math.min(frame.uMax - frame.uMin, frame.vMax - frame.vMin) / (res * 12)))
  const raw = await runSliceCompute(
    pExpr,
    qExpr,
    rExpr,
    params,
    "ftle",
    axis,
    offset,
    bounds,
    res,
    horizon,
    1e4,
    eps,
  )
  if (!raw) return null

  const values = new Float32Array(res * res)
  let minVal = Infinity
  let maxVal = -Infinity
  for (let i = 0; i < res * res; i++) {
    const ok = raw[i * 4 + 3] > 0.5
    const v = ok ? raw[i * 4] : Number.NaN
    values[i] = v
    if (Number.isFinite(v)) {
      if (v < minVal) minVal = v
      if (v > maxVal) maxVal = v
    }
  }
  return {
    frame,
    resolution: res,
    values,
    minVal: Number.isFinite(minVal) ? minVal : 0,
    maxVal: Number.isFinite(maxVal) ? maxVal : 1,
    horizon,
    backend: "gpu",
    note: `${formatFiniteTimeNote(horizon)} · WebGPU RK4`,
  }
}
