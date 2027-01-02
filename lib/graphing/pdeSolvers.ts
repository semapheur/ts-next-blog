import { compile, type EvalFunction } from "mathjs"
import { pdeDerivSymbol, validatePdeItem, type PdeValidationResult } from "./pdeParser"
import {
  PDE_SOLVER_DESCRIPTORS,
  computePdeSolverHash,
  type Pde3DItem,
  type PdeDiagnostics,
  type PdeDimension,
  type PdeFaceKey,
  type PdeSampleResult,
  type PdeSnapshot,
  type PdeSolverDescriptor,
  type PdeSolverId,
  type PdeSolutionField,
  type PdeVariableBoundaries,
} from "./pdeTypes"

// ============================================================================
// Pluggable Solver Registry (supports future FEM / Spectral providers)
// ============================================================================

export interface PdeSolveOptions {
  paramValues?: Record<string, number>
  solverHash?: string
  backendUsed?: "worker" | "gpu" | "sync"
  shouldCancel?: () => boolean
  onProgress?: (fraction: number, label: string, partial?: PdeSolutionField) => void
}

export type PdeSolverExecutor = (
  item: Pde3DItem,
  validation: PdeValidationResult,
  options: PdeSolveOptions,
) => PdeSolutionField

export interface PdeSolverEntry {
  descriptor: PdeSolverDescriptor
  execute: PdeSolverExecutor
}

const SOLVER_REGISTRY = new Map<PdeSolverId, PdeSolverEntry>()

export function registerPdeSolver(entry: PdeSolverEntry): void {
  SOLVER_REGISTRY.set(entry.descriptor.id, entry)
}

export function getPdeSolver(id: PdeSolverId): PdeSolverEntry | undefined {
  return SOLVER_REGISTRY.get(id)
}

export function listPdeSolvers(): PdeSolverDescriptor[] {
  return Array.from(SOLVER_REGISTRY.values()).map((e) => e.descriptor)
}

// ============================================================================
// Grid Indexing & Compiled Field Helpers
// ============================================================================

interface GridDims {
  dim: PdeDimension
  nx: number
  ny: number
  nz: number
  dx: number
  dy: number
  dz: number
  xMin: number
  xMax: number
  yMin: number
  yMax: number
  zMin: number
  zMax: number
  total: number
}

function makeGridDims(item: Pde3DItem): GridDims {
  const dim = item.dimension
  const nx = Math.max(5, Math.floor(item.domain.nx))
  const ny = dim >= 2 ? Math.max(5, Math.floor(item.domain.ny)) : 1
  const nz = dim >= 3 ? Math.max(5, Math.floor(item.domain.nz)) : 1
  const dx = (item.domain.xMax - item.domain.xMin) / (nx - 1)
  const dy = dim >= 2 ? (item.domain.yMax - item.domain.yMin) / (ny - 1) : 1
  const dz = dim >= 3 ? (item.domain.zMax - item.domain.zMin) / (nz - 1) : 1
  return {
    dim,
    nx,
    ny,
    nz,
    dx,
    dy,
    dz,
    xMin: item.domain.xMin,
    xMax: item.domain.xMax,
    yMin: dim >= 2 ? item.domain.yMin : 0,
    yMax: dim >= 2 ? item.domain.yMax : 0,
    zMin: dim >= 3 ? item.domain.zMin : 0,
    zMax: dim >= 3 ? item.domain.zMax : 0,
    total: nx * ny * nz,
  }
}

function gIdx(g: GridDims, ix: number, iy: number, iz: number): number {
  return (iz * g.ny + iy) * g.nx + ix
}

function safeCompileExpr(expr: string): EvalFunction {
  try {
    return compile((expr || "0").trim() || "0")
  } catch {
    return compile("0")
  }
}

function evalScalar(fn: EvalFunction, scope: Record<string, number>): number {
  try {
    const v = fn.evaluate(scope)
    return typeof v === "number" && Number.isFinite(v) ? v : 0
  } catch {
    return 0
  }
}

interface CompiledBoundaryFns {
  xMin: EvalFunction
  xMax: EvalFunction
  yMin: EvalFunction
  yMax: EvalFunction
  zMin: EvalFunction
  zMax: EvalFunction
}

function compileBoundaries(bc: PdeVariableBoundaries): CompiledBoundaryFns {
  return {
    xMin: safeCompileExpr(bc.xMin.valueExpr),
    xMax: safeCompileExpr(bc.xMax.valueExpr),
    yMin: safeCompileExpr(bc.yMin.valueExpr),
    yMax: safeCompileExpr(bc.yMax.valueExpr),
    zMin: safeCompileExpr(bc.zMin.valueExpr),
    zMax: safeCompileExpr(bc.zMax.valueExpr),
  }
}

function isBoundaryNode(g: GridDims, ix: number, iy: number, iz: number): boolean {
  if (ix === 0 || ix === g.nx - 1) return true
  if (g.dim >= 2 && (iy === 0 || iy === g.ny - 1)) return true
  if (g.dim >= 3 && (iz === 0 || iz === g.nz - 1)) return true
  return false
}

function applyBoundaryConditions(
  arr: Float32Array,
  g: GridDims,
  bc: PdeVariableBoundaries,
  bcFns: CompiledBoundaryFns,
  t: number,
  paramValues: Record<string, number>,
): void {
  const scope: Record<string, number> = { x: 0, y: 0, z: 0, t, ...paramValues }
  const faces: Array<{
    face: PdeFaceKey
    isMatch: (ix: number, iy: number, iz: number) => boolean
    innerIdx: (ix: number, iy: number, iz: number) => number
    periodicIdx: (ix: number, iy: number, iz: number) => number
    h: number
    sign: number
  }> = [
    {
      face: "xMin",
      isMatch: (ix) => ix === 0,
      innerIdx: (_ix, iy, iz) => gIdx(g, 1, iy, iz),
      periodicIdx: (_ix, iy, iz) => gIdx(g, g.nx - 2, iy, iz),
      h: g.dx,
      sign: -1,
    },
    {
      face: "xMax",
      isMatch: (ix) => ix === g.nx - 1,
      innerIdx: (_ix, iy, iz) => gIdx(g, g.nx - 2, iy, iz),
      periodicIdx: (_ix, iy, iz) => gIdx(g, 0, iy, iz),
      h: g.dx,
      sign: 1,
    },
  ]
  if (g.dim >= 2) {
    faces.push(
      {
        face: "yMin",
        isMatch: (_ix, iy) => iy === 0,
        innerIdx: (ix, _iy, iz) => gIdx(g, ix, 1, iz),
        periodicIdx: (ix, _iy, iz) => gIdx(g, ix, g.ny - 2, iz),
        h: g.dy,
        sign: -1,
      },
      {
        face: "yMax",
        isMatch: (_ix, iy) => iy === g.ny - 1,
        innerIdx: (ix, _iy, iz) => gIdx(g, ix, g.ny - 2, iz),
        periodicIdx: (ix, _iy, iz) => gIdx(g, ix, 0, iz),
        h: g.dy,
        sign: 1,
      },
    )
  }
  if (g.dim >= 3) {
    faces.push(
      {
        face: "zMin",
        isMatch: (_ix, _iy, iz) => iz === 0,
        innerIdx: (ix, iy) => gIdx(g, ix, iy, 1),
        periodicIdx: (ix, iy) => gIdx(g, ix, iy, g.nz - 2),
        h: g.dz,
        sign: -1,
      },
      {
        face: "zMax",
        isMatch: (_ix, _iy, iz) => iz === g.nz - 1,
        innerIdx: (ix, iy) => gIdx(g, ix, iy, g.nz - 2),
        periodicIdx: (ix, iy) => gIdx(g, ix, iy, 0),
        h: g.dz,
        sign: 1,
      },
    )
  }

  for (let iz = 0; iz < g.nz; iz++) {
    const z = g.dim >= 3 ? g.zMin + iz * g.dz : 0
    for (let iy = 0; iy < g.ny; iy++) {
      const y = g.dim >= 2 ? g.yMin + iy * g.dy : 0
      for (let ix = 0; ix < g.nx; ix++) {
        if (!isBoundaryNode(g, ix, iy, iz)) continue
        const idx = gIdx(g, ix, iy, iz)
        const x = g.xMin + ix * g.dx
        scope.x = x
        scope.y = y
        scope.z = z
        for (const f of faces) {
          if (!f.isMatch(ix, iy, iz)) continue
          const cfg = bc[f.face]
          if (cfg.type === "dirichlet") {
            arr[idx] = evalScalar(bcFns[f.face], scope)
          } else if (cfg.type === "neumann") {
            const flux = evalScalar(bcFns[f.face], scope)
            arr[idx] = arr[f.innerIdx(ix, iy, iz)] + flux * f.h * f.sign
          } else if (f.face === "xMax" || f.face === "yMax" || f.face === "zMax") {
            arr[idx] = arr[f.periodicIdx(ix, iy, iz)]
          }
          break
        }
      }
    }
  }
}

function sampleNeighbor(
  arr: Float32Array,
  g: GridDims,
  bc: PdeVariableBoundaries,
  ix: number,
  iy: number,
  iz: number,
): number {
  let cx = ix
  let cy = iy
  let cz = iz
  if (cx < 0) cx = bc.xMin.type === "periodic" ? g.nx - 2 : 0
  else if (cx >= g.nx) cx = bc.xMax.type === "periodic" ? 1 : g.nx - 1
  if (g.dim >= 2) {
    if (cy < 0) cy = bc.yMin.type === "periodic" ? g.ny - 2 : 0
    else if (cy >= g.ny) cy = bc.yMax.type === "periodic" ? 1 : g.ny - 1
  }
  if (g.dim >= 3) {
    if (cz < 0) cz = bc.zMin.type === "periodic" ? g.nz - 2 : 0
    else if (cz >= g.nz) cz = bc.zMax.type === "periodic" ? 1 : g.nz - 1
  }
  return arr[gIdx(g, cx, cy, cz)]
}

function computeFieldStats(arr: Float32Array): { min: number; max: number; energy: number; invalid: boolean } {
  let min = Infinity
  let max = -Infinity
  let energy = 0
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i]
    if (!Number.isFinite(v) || Math.abs(v) > 1e5) {
      return { min: NaN, max: NaN, energy: NaN, invalid: true }
    }
    if (v < min) min = v
    if (v > max) max = v
    energy += v * v
  }
  if (!Number.isFinite(min)) { min = 0; max = 0 }
  return { min, max, energy: energy / Math.max(1, arr.length), invalid: false }
}

function makeSnapshot(
  time: number,
  state: Record<string, Float32Array>,
  variables: string[],
): { snapshot: PdeSnapshot; invalid: boolean; totalEnergy: number } {
  const values: Record<string, Float32Array> = {}
  const minByVar: Record<string, number> = {}
  const maxByVar: Record<string, number> = {}
  let totalEnergy = 0
  for (const v of variables) {
    const copy = new Float32Array(state[v])
    const st = computeFieldStats(copy)
    if (st.invalid) {
      return {
        snapshot: { time, values: {}, minByVar: {}, maxByVar: {} },
        invalid: true,
        totalEnergy: NaN,
      }
    }
    values[v] = copy
    minByVar[v] = st.min
    maxByVar[v] = st.max
    totalEnergy += st.energy
  }
  return { snapshot: { time, values, minByVar, maxByVar }, invalid: false, totalEnergy }
}

function buildSolutionField(
  item: Pde3DItem,
  g: GridDims,
  solverHash: string,
  snapshots: PdeSnapshot[],
  status: PdeSolutionField["status"],
  message: string | null,
  diagnostics: PdeDiagnostics,
): PdeSolutionField {
  return {
    itemId: item.id,
    solverHash,
    dimension: g.dim,
    timeDependent: item.timeDependent,
    variables: [...item.variables],
    nx: g.nx,
    ny: g.ny,
    nz: g.nz,
    dx: g.dx,
    dy: g.dy,
    dz: g.dz,
    domain: {
      xMin: g.xMin,
      xMax: g.xMax,
      yMin: g.yMin,
      yMax: g.yMax,
      zMin: g.zMin,
      zMax: g.zMax,
    },
    tStart: item.domain.tStart,
    tEnd: item.domain.tEnd,
    snapshots,
    status,
    message,
    diagnostics,
  }
}

function estimateSnapshotBytes(snapshots: PdeSnapshot[]): number {
  let bytes = 0
  for (const s of snapshots) {
    for (const arr of Object.values(s.values)) bytes += arr.byteLength
  }
  return bytes
}

function makeEmptyDiagnostics(
  solverId: PdeSolverId,
  backendUsed: "worker" | "gpu" | "sync",
  warnings: string[] = [],
): PdeDiagnostics {
  const desc = PDE_SOLVER_DESCRIPTORS.find((d) => d.id === solverId)
  return {
    iterations: 0,
    residual: null,
    residualHistory: [],
    cfl: null,
    diffusionNumber: null,
    stabilityNote: null,
    energyHistory: [],
    wallTimeMs: 0,
    backendUsed,
    memoryBytes: 0,
    solverLabel: desc?.label ?? solverId,
    warnings,
  }
}

// ============================================================================
// Elliptic Finite-Difference Solvers (Jacobi, Gauss–Seidel, SOR, CG)
// ============================================================================

function solveElliptic(
  item: Pde3DItem,
  validation: PdeValidationResult,
  options: PdeSolveOptions,
): PdeSolutionField {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now()
  const g = makeGridDims(item)
  const pv = options.paramValues ?? {}
  const hash = options.solverHash ?? computePdeSolverHash(item, pv)
  const backendUsed = options.backendUsed ?? "sync"
  const diag = makeEmptyDiagnostics(item.solver.solverId, backendUsed, [...validation.warnings])

  const vName = item.variables[0]
  const eq = validation.equations[vName]
  const bc = item.boundaryConditions[vName]
  const bcFns = compileBoundaries(bc)
  const dxx = eq.diffCoeffs.xx
  const dyy = g.dim >= 2 ? eq.diffCoeffs.yy : 0
  const dzz = g.dim >= 3 ? eq.diffCoeffs.zz : 0

  const u = new Float32Array(g.total)
  const rhs = new Float64Array(g.total)
  const scope: Record<string, number> = { x: 0, y: 0, z: 0, t: 0, ...pv }

  // Precompute RHS source f(x, y, z) for Dxx*u_xx + Dyy*u_yy + Dzz*u_zz = f
  for (let iz = 0; iz < g.nz; iz++) {
    const z = g.dim >= 3 ? g.zMin + iz * g.dz : 0
    for (let iy = 0; iy < g.ny; iy++) {
      const y = g.dim >= 2 ? g.yMin + iy * g.dy : 0
      for (let ix = 0; ix < g.nx; ix++) {
        const idx = gIdx(g, ix, iy, iz)
        scope.x = g.xMin + ix * g.dx
        scope.y = y
        scope.z = z
        for (const vv of item.variables) scope[vv] = 0
        const fv = eq.evalEllipticSource ? eq.evalEllipticSource(scope) : 0
        rhs[idx] = Number.isFinite(fv) ? fv : 0
      }
    }
  }
  applyBoundaryConditions(u, g, bc, bcFns, 0, pv)

  const cx = dxx / (g.dx * g.dx)
  const cy = g.dim >= 2 ? dyy / (g.dy * g.dy) : 0
  const cz = g.dim >= 3 ? dzz / (g.dz * g.dz) : 0
  const centerCoeff = 2 * (cx + cy + cz)
  if (Math.abs(centerCoeff) < 1e-12) {
    return buildSolutionField(item, g, hash, [], "error", "Zero elliptic operator diagonal.", diag)
  }

  const maxIter = Math.max(10, Math.floor(item.solver.maxIterations))
  const tol = Math.max(1e-10, item.solver.tolerance)
  const omega = Math.max(0.5, Math.min(1.98, item.solver.relaxation))
  const solverId = item.solver.solverId

  let residual = Infinity
  let iter = 0
  const residualHistory: number[] = []
  let cancelled = false
  let diverged = false

  if (solverId === "cg") {
    // Matrix-free Conjugate Gradient on SPD system A*u = b where A = -(Dxx u_xx + Dyy u_yy + Dzz u_zz)
    const xVec = new Float64Array(g.total)
    for (let i = 0; i < g.total; i++) xVec[i] = u[i]
    const bVec = new Float64Array(g.total)
    const rVec = new Float64Array(g.total)
    const pVec = new Float64Array(g.total)
    const ApVec = new Float64Array(g.total)

    for (let i = 0; i < g.total; i++) bVec[i] = -rhs[i]

    const applyA = (src: Float64Array, dst: Float64Array) => {
      for (let iz = 0; iz < g.nz; iz++) {
        for (let iy = 0; iy < g.ny; iy++) {
          for (let ix = 0; ix < g.nx; ix++) {
            const idx = gIdx(g, ix, iy, iz)
            if (isBoundaryNode(g, ix, iy, iz)) {
              dst[idx] = 0
              continue
            }
            let sum = centerCoeff * src[idx]
            sum -= cx * (src[gIdx(g, ix - 1, iy, iz)] + src[gIdx(g, ix + 1, iy, iz)])
            if (g.dim >= 2) sum -= cy * (src[gIdx(g, ix, iy - 1, iz)] + src[gIdx(g, ix, iy + 1, iz)])
            if (g.dim >= 3) sum -= cz * (src[gIdx(g, ix, iy, iz - 1)] + src[gIdx(g, ix, iy, iz + 1)])
            dst[idx] = sum
          }
        }
      }
    }

    // Initial residual r = b - A*x (interior nodes only; boundary entries hold Dirichlet values)
    applyA(xVec, ApVec)
    let rsOld = 0
    for (let iz = 0; iz < g.nz; iz++) {
      for (let iy = 0; iy < g.ny; iy++) {
        for (let ix = 0; ix < g.nx; ix++) {
          const idx = gIdx(g, ix, iy, iz)
          if (isBoundaryNode(g, ix, iy, iz)) {
            rVec[idx] = 0
            pVec[idx] = 0
            continue
          }
          const r = bVec[idx] - ApVec[idx]
          rVec[idx] = r
          pVec[idx] = r
          rsOld += r * r
        }
      }
    }

    for (iter = 1; iter <= maxIter; iter++) {
      if (options.shouldCancel?.()) { cancelled = true; break }
      applyA(pVec, ApVec)
      let pAp = 0
      for (let i = 0; i < g.total; i++) pAp += pVec[i] * ApVec[i]
      if (!Number.isFinite(pAp) || Math.abs(pAp) < 1e-18) {
        residual = Math.sqrt(Math.max(0, rsOld))
        break
      }
      const alpha = rsOld / pAp
      let rsNew = 0
      for (let i = 0; i < g.total; i++) {
        xVec[i] += alpha * pVec[i]
        rVec[i] -= alpha * ApVec[i]
        rsNew += rVec[i] * rVec[i]
      }
      residual = Math.sqrt(Math.max(0, rsNew))
      if (!Number.isFinite(residual) || residual > 1e12) { diverged = true; break }
      if (iter % Math.max(1, Math.floor(maxIter / 40)) === 0 || iter === 1 || residual < tol) {
        residualHistory.push(residual)
      }
      if (residual < tol) break
      const beta = rsNew / Math.max(1e-30, rsOld)
      for (let i = 0; i < g.total; i++) pVec[i] = rVec[i] + beta * pVec[i]
      rsOld = rsNew
      if (iter % 100 === 0 && options.onProgress) {
        options.onProgress(Math.min(0.95, iter / maxIter), `CG iter ${iter} · res ${residual.toExponential(1)}`)
      }
    }
    for (let i = 0; i < g.total; i++) u[i] = xVec[i]
    applyBoundaryConditions(u, g, bc, bcFns, 0, pv)
  } else {
    // Jacobi / Gauss-Seidel / SOR
    const nextBuf = solverId === "jacobi" ? new Float32Array(u) : null
    const relax = solverId === "sor" ? omega : 1.0
    for (iter = 1; iter <= maxIter; iter++) {
      if (options.shouldCancel?.()) { cancelled = true; break }
      let maxDiff = 0
      const src = solverId === "jacobi" ? u : u
      const dst = solverId === "jacobi" ? nextBuf! : u
      for (let iz = 0; iz < g.nz; iz++) {
        for (let iy = 0; iy < g.ny; iy++) {
          for (let ix = 0; ix < g.nx; ix++) {
            if (isBoundaryNode(g, ix, iy, iz)) continue
            const idx = gIdx(g, ix, iy, iz)
            let neigh = cx * (src[gIdx(g, ix - 1, iy, iz)] + src[gIdx(g, ix + 1, iy, iz)])
            if (g.dim >= 2) neigh += cy * (src[gIdx(g, ix, iy - 1, iz)] + src[gIdx(g, ix, iy + 1, iz)])
            if (g.dim >= 3) neigh += cz * (src[gIdx(g, ix, iy, iz - 1)] + src[gIdx(g, ix, iy, iz + 1)])
            const gs = (neigh - rhs[idx]) / centerCoeff
            const updated = solverId === "sor" ? (1 - relax) * src[idx] + relax * gs : gs
            const diff = Math.abs(updated - src[idx])
            if (diff > maxDiff) maxDiff = diff
            dst[idx] = updated
          }
        }
      }
      if (nextBuf) u.set(nextBuf)
      applyBoundaryConditions(u, g, bc, bcFns, 0, pv)
      residual = maxDiff
      if (!Number.isFinite(residual) || residual > 1e10) { diverged = true; break }
      if (iter % Math.max(1, Math.floor(maxIter / 40)) === 0 || iter === 1 || residual < tol) {
        residualHistory.push(residual)
      }
      if (residual < tol) break
      if (iter % 150 === 0 && options.onProgress) {
        options.onProgress(Math.min(0.95, iter / maxIter), `${solverId.toUpperCase()} iter ${iter} · Δ ${residual.toExponential(1)}`)
      }
    }
  }

  diag.iterations = iter
  diag.residual = Number.isFinite(residual) ? residual : null
  diag.residualHistory = residualHistory
  diag.wallTimeMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0

  if (cancelled) {
    return buildSolutionField(item, g, hash, [], "cancelled", "Solver cancelled.", diag)
  }
  if (diverged) {
    return buildSolutionField(item, g, hash, [], "diverged", `Solver diverged at iteration ${iter}. Check equation signs or relaxation factor.`, diag)
  }
  const snapRes = makeSnapshot(0, { [vName]: u }, [vName])
  if (snapRes.invalid) {
    return buildSolutionField(item, g, hash, [], "diverged", "Numerical overflow (NaN/Infinity) detected.", diag)
  }
  const snapshots = [snapRes.snapshot]
  diag.memoryBytes = estimateSnapshotBytes(snapshots)
  const converged = residual <= tol
  return buildSolutionField(
    item,
    g,
    hash,
    snapshots,
    converged ? "converged" : "error",
    converged
      ? `Converged in ${iter} iterations (res ${residual.toExponential(2)}).`
      : `Did not converge within ${maxIter} iterations (residual ${residual.toExponential(2)} > tol ${tol.toExponential(1)}). Increase max iterations or use CG/SOR.`,
    diag,
  )
}

// ============================================================================
// Time-Dependent RHS Evaluator (General: Linear, Nonlinear, Coupled, Mixed)
// ============================================================================

function computeRhsAtGrid(
  state: Record<string, Float32Array>,
  out: Record<string, Float32Array>,
  g: GridDims,
  item: Pde3DItem,
  validation: PdeValidationResult,
  t: number,
  paramValues: Record<string, number>,
): void {
  const vars = item.variables
  const inv2Dx = 1 / (2 * g.dx)
  const invDx2 = 1 / (g.dx * g.dx)
  const inv2Dy = g.dim >= 2 ? 1 / (2 * g.dy) : 0
  const invDy2 = g.dim >= 2 ? 1 / (g.dy * g.dy) : 0
  const inv2Dz = g.dim >= 3 ? 1 / (2 * g.dz) : 0
  const invDz2 = g.dim >= 3 ? 1 / (g.dz * g.dz) : 0
  const inv4DxDy = g.dim >= 2 ? 1 / (4 * g.dx * g.dy) : 0
  const inv4DxDz = g.dim >= 3 ? 1 / (4 * g.dx * g.dz) : 0
  const inv4DyDz = g.dim >= 3 ? 1 / (4 * g.dy * g.dz) : 0

  const scope: Record<string, number> = { x: 0, y: 0, z: 0, t, ...paramValues }
  const neededDerivsByVar = vars.map((v) => validation.equations[v]?.derivatives ?? [])

  for (let iz = 0; iz < g.nz; iz++) {
    const z = g.dim >= 3 ? g.zMin + iz * g.dz : 0
    for (let iy = 0; iy < g.ny; iy++) {
      const y = g.dim >= 2 ? g.yMin + iy * g.dy : 0
      for (let ix = 0; ix < g.nx; ix++) {
        const idx = gIdx(g, ix, iy, iz)
        const isBd = isBoundaryNode(g, ix, iy, iz)
        if (isBd) {
          for (const v of vars) out[v][idx] = 0
          continue
        }
        scope.x = g.xMin + ix * g.dx
        scope.y = y
        scope.z = z
        for (const v of vars) {
          scope[v] = state[v][idx]
        }

        for (let vi = 0; vi < vars.length; vi++) {
          const v = vars[vi]
          const eq = validation.equations[v]
          if (!eq?.evalRhs) { out[v][idx] = 0; continue }
          const bc = item.boundaryConditions[v]
          const derivs = neededDerivsByVar[vi]

          for (const d of derivs) {
            if (d.isTime) continue
            const arr = state[d.variable]
            const c = arr[idx]
            let val = 0
            switch (d.multiIndex) {
              case "x": {
                const xm = sampleNeighbor(arr, g, bc, ix - 1, iy, iz)
                const xp = sampleNeighbor(arr, g, bc, ix + 1, iy, iz)
                val = (xp - xm) * inv2Dx
                break
              }
              case "xx": {
                const xm = sampleNeighbor(arr, g, bc, ix - 1, iy, iz)
                const xp = sampleNeighbor(arr, g, bc, ix + 1, iy, iz)
                val = (xp - 2 * c + xm) * invDx2
                break
              }
              case "y": {
                const ym = sampleNeighbor(arr, g, bc, ix, iy - 1, iz)
                const yp = sampleNeighbor(arr, g, bc, ix, iy + 1, iz)
                val = (yp - ym) * inv2Dy
                break
              }
              case "yy": {
                const ym = sampleNeighbor(arr, g, bc, ix, iy - 1, iz)
                const yp = sampleNeighbor(arr, g, bc, ix, iy + 1, iz)
                val = (yp - 2 * c + ym) * invDy2
                break
              }
              case "z": {
                const zm = sampleNeighbor(arr, g, bc, ix, iy, iz - 1)
                const zp = sampleNeighbor(arr, g, bc, ix, iy, iz + 1)
                val = (zp - zm) * inv2Dz
                break
              }
              case "zz": {
                const zm = sampleNeighbor(arr, g, bc, ix, iy, iz - 1)
                const zp = sampleNeighbor(arr, g, bc, ix, iy, iz + 1)
                val = (zp - 2 * c + zm) * invDz2
                break
              }
              case "xy": {
                const pp = sampleNeighbor(arr, g, bc, ix + 1, iy + 1, iz)
                const pm = sampleNeighbor(arr, g, bc, ix + 1, iy - 1, iz)
                const mp = sampleNeighbor(arr, g, bc, ix - 1, iy + 1, iz)
                const mm = sampleNeighbor(arr, g, bc, ix - 1, iy - 1, iz)
                val = (pp - pm - mp + mm) * inv4DxDy
                break
              }
              case "xz": {
                const pp = sampleNeighbor(arr, g, bc, ix + 1, iy, iz + 1)
                const pm = sampleNeighbor(arr, g, bc, ix + 1, iy, iz - 1)
                const mp = sampleNeighbor(arr, g, bc, ix - 1, iy, iz + 1)
                const mm = sampleNeighbor(arr, g, bc, ix - 1, iy, iz - 1)
                val = (pp - pm - mp + mm) * inv4DxDz
                break
              }
              case "yz": {
                const pp = sampleNeighbor(arr, g, bc, ix, iy + 1, iz + 1)
                const pm = sampleNeighbor(arr, g, bc, ix, iy + 1, iz - 1)
                const mp = sampleNeighbor(arr, g, bc, ix, iy - 1, iz + 1)
                const mm = sampleNeighbor(arr, g, bc, ix, iy - 1, iz - 1)
                val = (pp - pm - mp + mm) * inv4DyDz
                break
              }
            }
            scope[d.symbol] = val
          }

          const rhsVal = eq.evalRhs(scope)
          out[v][idx] = Number.isFinite(rhsVal) ? rhsVal : NaN
        }
      }
    }
  }
}

// Specialized fast advection step (Upwind & Lax-Wendroff) for u_t = -a·∇u
function stepAdvection(
  state: Record<string, Float32Array>,
  next: Record<string, Float32Array>,
  g: GridDims,
  item: Pde3DItem,
  validation: PdeValidationResult,
  dt: number,
  mode: "upwind" | "lax-wendroff",
): void {
  for (const v of item.variables) {
    const eq = validation.equations[v]
    const bc = item.boundaryConditions[v]
    const arr = state[v]
    const dst = next[v]
    const ax = eq.advectionVel.x
    const ay = g.dim >= 2 ? eq.advectionVel.y : 0
    const az = g.dim >= 3 ? eq.advectionVel.z : 0
    const cx = (ax * dt) / g.dx
    const cy = g.dim >= 2 ? (ay * dt) / g.dy : 0
    const cz = g.dim >= 3 ? (az * dt) / g.dz : 0

    for (let iz = 0; iz < g.nz; iz++) {
      for (let iy = 0; iy < g.ny; iy++) {
        for (let ix = 0; ix < g.nx; ix++) {
          const idx = gIdx(g, ix, iy, iz)
          const fixedX = (ix === 0 && bc.xMin.type !== "periodic") || (ix === g.nx - 1 && bc.xMax.type !== "periodic")
          const fixedY = g.dim >= 2 && ((iy === 0 && bc.yMin.type !== "periodic") || (iy === g.ny - 1 && bc.yMax.type !== "periodic"))
          const fixedZ = g.dim >= 3 && ((iz === 0 && bc.zMin.type !== "periodic") || (iz === g.nz - 1 && bc.zMax.type !== "periodic"))
          if (fixedX || fixedY || fixedZ) { dst[idx] = arr[idx]; continue }
          const c = arr[idx]
          const xm = sampleNeighbor(arr, g, bc, ix - 1, iy, iz)
          const xp = sampleNeighbor(arr, g, bc, ix + 1, iy, iz)
          const ym = g.dim >= 2 ? sampleNeighbor(arr, g, bc, ix, iy - 1, iz) : c
          const yp = g.dim >= 2 ? sampleNeighbor(arr, g, bc, ix, iy + 1, iz) : c
          const zm = g.dim >= 3 ? sampleNeighbor(arr, g, bc, ix, iy, iz - 1) : c
          const zp = g.dim >= 3 ? sampleNeighbor(arr, g, bc, ix, iy, iz + 1) : c

          if (mode === "upwind") {
            let uNext = c
            uNext -= ax >= 0 ? cx * (c - xm) : cx * (xp - c)
            if (g.dim >= 2) uNext -= ay >= 0 ? cy * (c - ym) : cy * (yp - c)
            if (g.dim >= 3) uNext -= az >= 0 ? cz * (c - zm) : cz * (zp - c)
            dst[idx] = uNext
          } else {
            // Second-order Lax-Wendroff (with 2D cross-derivative correction for diagonal accuracy)
            let uNext = c - 0.5 * cx * (xp - xm) + 0.5 * cx * cx * (xp - 2 * c + xm)
            if (g.dim >= 2) {
              uNext += -0.5 * cy * (yp - ym) + 0.5 * cy * cy * (yp - 2 * c + ym)
              const pp = sampleNeighbor(arr, g, bc, ix + 1, iy + 1, iz)
              const pm = sampleNeighbor(arr, g, bc, ix + 1, iy - 1, iz)
              const mp = sampleNeighbor(arr, g, bc, ix - 1, iy + 1, iz)
              const mm = sampleNeighbor(arr, g, bc, ix - 1, iy - 1, iz)
              uNext += 0.25 * cx * cy * (pp - pm - mp + mm)
            }
            if (g.dim >= 3) {
              uNext += -0.5 * cz * (zp - zm) + 0.5 * cz * cz * (zp - 2 * c + zm)
            }
            dst[idx] = uNext
          }
        }
      }
    }
  }
}

// ============================================================================
// Time-Dependent Solver Execution
// ============================================================================

function solveTimeDependent(
  item: Pde3DItem,
  validation: PdeValidationResult,
  options: PdeSolveOptions,
): PdeSolutionField {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now()
  const g = makeGridDims(item)
  const pv = options.paramValues ?? {}
  const hash = options.solverHash ?? computePdeSolverHash(item, pv)
  const backendUsed = options.backendUsed ?? "sync"
  const diag = makeEmptyDiagnostics(item.solver.solverId, backendUsed, [...validation.warnings])
  diag.cfl = validation.cflEstimate
  diag.diffusionNumber = validation.diffusionNumberEstimate
  diag.stabilityNote = validation.stabilityNote

  const vars = item.variables
  const solverId = item.solver.solverId
  const tStart = item.domain.tStart
  const tEnd = item.domain.tEnd
  const rawDt = Math.max(1e-5, item.solver.timeStep)
  const totalSpan = tEnd - tStart
  const numSteps = Math.min(20000, Math.max(1, Math.ceil(totalSpan / rawDt)))
  const dt = totalSpan / numSteps

  // Enforce memory budget by capping snapshot count
  const budgetBytes = Math.max(4, item.solver.memoryBudgetMb) * 1024 * 1024
  const bytesPerSnap = g.total * vars.length * 4
  const maxSnapsByMem = Math.max(2, Math.floor(budgetBytes / Math.max(1, bytesPerSnap)))
  const targetSnaps = Math.max(2, Math.min(item.solver.snapshotCount, maxSnapsByMem, numSteps + 1))
  const snapEvery = Math.max(1, Math.floor(numSteps / (targetSnaps - 1)))

  const bcFnsByVar: Record<string, CompiledBoundaryFns> = {}
  const state: Record<string, Float32Array> = {}
  const prevWave: Record<string, Float32Array> = {}
  const k1: Record<string, Float32Array> = {}
  const k2: Record<string, Float32Array> = {}
  const tmp: Record<string, Float32Array> = {}
  const next: Record<string, Float32Array> = {}

  const scope: Record<string, number> = { x: 0, y: 0, z: 0, t: tStart, ...pv }

  for (const v of vars) {
    bcFnsByVar[v] = compileBoundaries(item.boundaryConditions[v])
    const arr = new Float32Array(g.total)
    const icFn = safeCompileExpr(item.initialConditions[v]?.valueExpr ?? "0")
    for (let iz = 0; iz < g.nz; iz++) {
      const z = g.dim >= 3 ? g.zMin + iz * g.dz : 0
      for (let iy = 0; iy < g.ny; iy++) {
        const y = g.dim >= 2 ? g.yMin + iy * g.dy : 0
        for (let ix = 0; ix < g.nx; ix++) {
          scope.x = g.xMin + ix * g.dx
          scope.y = y
          scope.z = z
          arr[gIdx(g, ix, iy, iz)] = evalScalar(icFn, scope)
        }
      }
    }
    applyBoundaryConditions(arr, g, item.boundaryConditions[v], bcFnsByVar[v], tStart, pv)
    state[v] = arr
    k1[v] = new Float32Array(g.total)
    k2[v] = new Float32Array(g.total)
    tmp[v] = new Float32Array(g.total)
    next[v] = new Float32Array(g.total)
    prevWave[v] = new Float32Array(g.total)
  }

  const snapshots: PdeSnapshot[] = []
  const energyHistory: number[] = []
  const s0 = makeSnapshot(tStart, state, vars)
  if (s0.invalid) {
    return buildSolutionField(item, g, hash, [], "diverged", "Initial condition contains non-finite values.", diag)
  }
  snapshots.push(s0.snapshot)
  energyHistory.push(s0.totalEnergy)

  const isSecondOrder = validation.maxTimeOrder === 2
  const isPureAdvection =
    validation.maxTimeOrder === 1 &&
    validation.maxSpatialOrder === 1 &&
    vars.every((v) => !validation.equations[v].isNonlinear) &&
    (solverId === "upwind" || solverId === "lax-wendroff")

  let cancelled = false
  let diverged = false
  let failMsg: string | null = null

  // Second-order wave startup: u^1 = u^0 + dt*v^0 + 0.5*dt^2 * RHS(u^0)
  let startStep = 1
  if (isSecondOrder) {
    computeRhsAtGrid(state, k1, g, item, validation, tStart, pv)
    for (const v of vars) {
      const velFn = safeCompileExpr(item.initialConditions[v]?.velocityExpr ?? "0")
      prevWave[v].set(state[v])
      for (let iz = 0; iz < g.nz; iz++) {
        const z = g.dim >= 3 ? g.zMin + iz * g.dz : 0
        for (let iy = 0; iy < g.ny; iy++) {
          const y = g.dim >= 2 ? g.yMin + iy * g.dy : 0
          for (let ix = 0; ix < g.nx; ix++) {
            const idx = gIdx(g, ix, iy, iz)
            if (isBoundaryNode(g, ix, iy, iz)) continue
            scope.x = g.xMin + ix * g.dx
            scope.y = y
            scope.z = z
            const vel = evalScalar(velFn, scope)
            next[v][idx] = state[v][idx] + dt * vel + 0.5 * dt * dt * k1[v][idx]
          }
        }
      }
      applyBoundaryConditions(next[v], g, item.boundaryConditions[v], bcFnsByVar[v], tStart + dt, pv)
      state[v].set(next[v])
    }
    startStep = 2
  }

  for (let step = startStep; step <= numSteps; step++) {
    if (options.shouldCancel?.()) { cancelled = true; break }
    const tCurr = tStart + (step - 1) * dt
    const tNext = tStart + step * dt

    if (isSecondOrder) {
      // Leapfrog / Velocity Verlet
      computeRhsAtGrid(state, k1, g, item, validation, tCurr, pv)
      for (const v of vars) {
        for (let i = 0; i < g.total; i++) {
          next[v][i] = 2 * state[v][i] - prevWave[v][i] + dt * dt * k1[v][i]
        }
        applyBoundaryConditions(next[v], g, item.boundaryConditions[v], bcFnsByVar[v], tNext, pv)
        prevWave[v].set(state[v])
        state[v].set(next[v])
      }
    } else if (isPureAdvection) {
      stepAdvection(state, next, g, item, validation, dt, solverId === "upwind" ? "upwind" : "lax-wendroff")
      for (const v of vars) {
        applyBoundaryConditions(next[v], g, item.boundaryConditions[v], bcFnsByVar[v], tNext, pv)
        state[v].set(next[v])
      }
    } else if (solverId === "rk2") {
      computeRhsAtGrid(state, k1, g, item, validation, tCurr, pv)
      for (const v of vars) {
        for (let i = 0; i < g.total; i++) tmp[v][i] = state[v][i] + dt * k1[v][i]
        applyBoundaryConditions(tmp[v], g, item.boundaryConditions[v], bcFnsByVar[v], tNext, pv)
      }
      computeRhsAtGrid(tmp, k2, g, item, validation, tNext, pv)
      for (const v of vars) {
        for (let i = 0; i < g.total; i++) {
          state[v][i] = state[v][i] + 0.5 * dt * (k1[v][i] + k2[v][i])
        }
        applyBoundaryConditions(state[v], g, item.boundaryConditions[v], bcFnsByVar[v], tNext, pv)
      }
    } else if (solverId === "crank-nicolson") {
      // Trapezoidal fixed-point iteration: u^{n+1} = u^n + 0.5*dt*(RHS(u^n) + RHS(u^{n+1}))
      computeRhsAtGrid(state, k1, g, item, validation, tCurr, pv)
      for (const v of vars) tmp[v].set(state[v])
      const cnMaxIter = Math.max(4, Math.min(25, Math.floor(item.solver.maxIterations)))
      for (let it = 0; it < cnMaxIter; it++) {
        computeRhsAtGrid(tmp, k2, g, item, validation, tNext, pv)
        let maxDiff = 0
        for (const v of vars) {
          for (let i = 0; i < g.total; i++) {
            const val = state[v][i] + 0.5 * dt * (k1[v][i] + k2[v][i])
            const d = Math.abs(val - tmp[v][i])
            if (d > maxDiff) maxDiff = d
            tmp[v][i] = val
          }
          applyBoundaryConditions(tmp[v], g, item.boundaryConditions[v], bcFnsByVar[v], tNext, pv)
        }
        if (maxDiff < Math.max(1e-6, item.solver.tolerance)) break
      }
      for (const v of vars) state[v].set(tmp[v])
    } else {
      // Explicit Euler (FTCS)
      computeRhsAtGrid(state, k1, g, item, validation, tCurr, pv)
      for (const v of vars) {
        for (let i = 0; i < g.total; i++) state[v][i] += dt * k1[v][i]
        applyBoundaryConditions(state[v], g, item.boundaryConditions[v], bcFnsByVar[v], tNext, pv)
      }
    }

    if (step % snapEvery === 0 || step === numSteps) {
      const snap = makeSnapshot(tNext, state, vars)
      const energyBlowUp =
        s0.totalEnergy > 1e-12 &&
        Number.isFinite(snap.totalEnergy) &&
        snap.totalEnergy > s0.totalEnergy * 1e6
      if (snap.invalid || energyBlowUp) {
        diverged = true
        failMsg = `Solution diverged at t = ${tNext.toFixed(4)} (step ${step}/${numSteps}). Reduce time step Δt or use a more stable solver.`
        break
      }
      snapshots.push(snap.snapshot)
      energyHistory.push(snap.totalEnergy)

      if (options.onProgress && (snapshots.length % 4 === 0 || step === numSteps)) {
        diag.iterations = step
        diag.energyHistory = energyHistory.slice()
        diag.memoryBytes = estimateSnapshotBytes(snapshots)
        const partial = buildSolutionField(item, g, hash, snapshots.slice(), "running", `Solving t = ${tNext.toFixed(2)} / ${tEnd.toFixed(2)}`, { ...diag })
        options.onProgress(step / numSteps, `t = ${tNext.toFixed(2)} / ${tEnd.toFixed(2)}`, partial)
      }
    }
  }

  diag.iterations = numSteps
  diag.energyHistory = energyHistory
  diag.memoryBytes = estimateSnapshotBytes(snapshots)
  diag.wallTimeMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0

  if (cancelled) {
    return buildSolutionField(item, g, hash, snapshots, "cancelled", "Simulation cancelled.", diag)
  }
  if (diverged) {
    return buildSolutionField(item, g, hash, snapshots, "diverged", failMsg, diag)
  }
  return buildSolutionField(
    item,
    g,
    hash,
    snapshots,
    "converged",
    `Completed ${numSteps} steps (${snapshots.length} snapshots, ${diag.wallTimeMs.toFixed(0)} ms).`,
    diag,
  )
}

// Register built-in finite-difference solvers
for (const desc of PDE_SOLVER_DESCRIPTORS) {
  registerPdeSolver({
    descriptor: desc,
    execute: desc.timeDependent ? solveTimeDependent : solveElliptic,
  })
}

export function solvePdeItem(item: Pde3DItem, options: PdeSolveOptions = {}): PdeSolutionField {
  const pv = options.paramValues ?? {}
  const hash = options.solverHash ?? computePdeSolverHash(item, pv)
  const validation = validatePdeItem(item, pv)
  const g = makeGridDims(item)
  const diag = makeEmptyDiagnostics(item.solver.solverId, options.backendUsed ?? "sync", validation.warnings)

  if (!validation.valid) {
    return buildSolutionField(
      item,
      g,
      hash,
      [],
      validation.family === "unsupported" ? "unsupported" : "error",
      validation.errors[0] ?? "Invalid PDE configuration.",
      diag,
    )
  }

  const solverId =
    validation.compatibleSolvers.includes(item.solver.solverId)
      ? item.solver.solverId
      : validation.compatibleSolvers[0] ?? item.solver.solverId

  const entry = getPdeSolver(solverId)
  if (!entry) {
    return buildSolutionField(
      item,
      g,
      hash,
      [],
      "unsupported",
      `No solver registered for "${solverId}".`,
      diag,
    )
  }

  return entry.execute(item, validation, { ...options, solverHash: hash })
}

// ============================================================================
// Pure Interpolation, Gradient & Partial-Derivative Sampling Helpers
// ============================================================================

export function samplePdeSnapshotAtTime(
  field: PdeSolutionField,
  variable: string,
  time: number,
): { data: Float32Array; min: number; max: number; time: number } | null {
  if (field.snapshots.length === 0) return null
  const snaps = field.snapshots
  if (!field.timeDependent || snaps.length === 1 || time <= snaps[0].time) {
    const s = snaps[0]
    const arr = s.values[variable]
    if (!arr) return null
    return { data: arr, min: s.minByVar[variable] ?? 0, max: s.maxByVar[variable] ?? 0, time: s.time }
  }
  const last = snaps[snaps.length - 1]
  if (time >= last.time) {
    const arr = last.values[variable]
    if (!arr) return null
    return { data: arr, min: last.minByVar[variable] ?? 0, max: last.maxByVar[variable] ?? 0, time: last.time }
  }
  // Binary search enclosing snapshots
  let lo = 0
  let hi = snaps.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (snaps[mid].time <= time) lo = mid
    else hi = mid
  }
  const s0 = snaps[lo]
  const s1 = snaps[hi]
  const a0 = s0.values[variable]
  const a1 = s1.values[variable]
  if (!a0 || !a1) return null
  const alpha = Math.max(0, Math.min(1, (time - s0.time) / Math.max(1e-12, s1.time - s0.time)))
  if (alpha < 1e-4) return { data: a0, min: s0.minByVar[variable] ?? 0, max: s0.maxByVar[variable] ?? 0, time: s0.time }
  if (alpha > 1 - 1e-4) return { data: a1, min: s1.minByVar[variable] ?? 0, max: s1.maxByVar[variable] ?? 0, time: s1.time }
  const out = new Float32Array(a0.length)
  let min = Infinity
  let max = -Infinity
  const mt = 1 - alpha
  for (let i = 0; i < a0.length; i++) {
    const v = a0[i] * mt + a1[i] * alpha
    out[i] = v
    if (v < min) min = v
    if (v > max) max = v
  }
  return { data: out, min, max, time }
}

/** Trilinear / bilinear / linear interpolation over a PDE snapshot buffer. */
export function interpolatePdeBuffer(
  data: Float32Array,
  field: PdeSolutionField,
  x: number,
  y: number,
  z: number,
): number {
  const { nx, ny, nz, domain, dimension } = field
  const u = Math.max(0, Math.min(1, (x - domain.xMin) / Math.max(1e-12, domain.xMax - domain.xMin)))
  const fx = u * (nx - 1)
  const ix0 = Math.min(nx - 1, Math.floor(fx))
  const ix1 = Math.min(nx - 1, ix0 + 1)
  const tx = fx - ix0

  if (dimension === 1) {
    return data[ix0] * (1 - tx) + data[ix1] * tx
  }

  const v = Math.max(0, Math.min(1, (y - domain.yMin) / Math.max(1e-12, domain.yMax - domain.yMin)))
  const fy = v * (ny - 1)
  const iy0 = Math.min(ny - 1, Math.floor(fy))
  const iy1 = Math.min(ny - 1, iy0 + 1)
  const ty = fy - iy0

  const at = (ix: number, iy: number, iz: number) => data[(iz * ny + iy) * nx + ix]
  if (dimension === 2) {
    const c00 = at(ix0, iy0, 0)
    const c10 = at(ix1, iy0, 0)
    const c01 = at(ix0, iy1, 0)
    const c11 = at(ix1, iy1, 0)
    return (c00 * (1 - tx) + c10 * tx) * (1 - ty) + (c01 * (1 - tx) + c11 * tx) * ty
  }

  const w = Math.max(0, Math.min(1, (z - domain.zMin) / Math.max(1e-12, domain.zMax - domain.zMin)))
  const fz = w * (nz - 1)
  const iz0 = Math.min(nz - 1, Math.floor(fz))
  const iz1 = Math.min(nz - 1, iz0 + 1)
  const tz = fz - iz0

  const c000 = at(ix0, iy0, iz0)
  const c100 = at(ix1, iy0, iz0)
  const c010 = at(ix0, iy1, iz0)
  const c110 = at(ix1, iy1, iz0)
  const c001 = at(ix0, iy0, iz1)
  const c101 = at(ix1, iy0, iz1)
  const c011 = at(ix0, iy1, iz1)
  const c111 = at(ix1, iy1, iz1)

  const c00 = c000 * (1 - tx) + c100 * tx
  const c10 = c010 * (1 - tx) + c110 * tx
  const c01 = c001 * (1 - tx) + c101 * tx
  const c11 = c011 * (1 - tx) + c111 * tx
  return (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz
}

export function samplePdeField(
  field: PdeSolutionField,
  variable: string,
  x: number,
  y: number,
  z: number,
  time: number,
): PdeSampleResult {
  const snap = samplePdeSnapshotAtTime(field, variable, time)
  if (!snap) {
    return {
      valid: false,
      interpolated: true,
      value: 0,
      gradient: { x: 0, y: 0, z: 0 },
      partials: { ux: 0, uy: 0, uz: 0, uxx: 0, uyy: 0, uzz: 0, uxy: 0, uxz: 0, uyz: 0 },
      laplacian: 0,
      time,
    }
  }
  const d = snap.data
  const val = interpolatePdeBuffer(d, field, x, y, z)
  const hx = field.dx * 0.5
  const hy = field.dimension >= 2 ? field.dy * 0.5 : 1
  const hz = field.dimension >= 3 ? field.dz * 0.5 : 1

  const ux =
    (interpolatePdeBuffer(d, field, x + hx, y, z) - interpolatePdeBuffer(d, field, x - hx, y, z)) /
    (2 * hx)
  const uy =
    field.dimension >= 2
      ? (interpolatePdeBuffer(d, field, x, y + hy, z) - interpolatePdeBuffer(d, field, x, y - hy, z)) / (2 * hy)
      : 0
  const uz =
    field.dimension >= 3
      ? (interpolatePdeBuffer(d, field, x, y, z + hz) - interpolatePdeBuffer(d, field, x, y, z - hz)) / (2 * hz)
      : 0

  const uxx =
    (interpolatePdeBuffer(d, field, x + field.dx, y, z) - 2 * val + interpolatePdeBuffer(d, field, x - field.dx, y, z)) /
    (field.dx * field.dx)
  const uyy =
    field.dimension >= 2
      ? (interpolatePdeBuffer(d, field, x, y + field.dy, z) - 2 * val + interpolatePdeBuffer(d, field, x, y - field.dy, z)) /
        (field.dy * field.dy)
      : 0
  const uzz =
    field.dimension >= 3
      ? (interpolatePdeBuffer(d, field, x, y, z + field.dz) - 2 * val + interpolatePdeBuffer(d, field, x, y, z - field.dz)) /
        (field.dz * field.dz)
      : 0

  const uxy =
    field.dimension >= 2
      ? (interpolatePdeBuffer(d, field, x + field.dx, y + field.dy, z) -
          interpolatePdeBuffer(d, field, x + field.dx, y - field.dy, z) -
          interpolatePdeBuffer(d, field, x - field.dx, y + field.dy, z) +
          interpolatePdeBuffer(d, field, x - field.dx, y - field.dy, z)) /
        (4 * field.dx * field.dy)
      : 0
  const uxz =
    field.dimension >= 3
      ? (interpolatePdeBuffer(d, field, x + field.dx, y, z + field.dz) -
          interpolatePdeBuffer(d, field, x + field.dx, y, z - field.dz) -
          interpolatePdeBuffer(d, field, x - field.dx, y, z + field.dz) +
          interpolatePdeBuffer(d, field, x - field.dx, y, z - field.dz)) /
        (4 * field.dx * field.dz)
      : 0
  const uyz =
    field.dimension >= 3
      ? (interpolatePdeBuffer(d, field, x, y + field.dy, z + field.dz) -
          interpolatePdeBuffer(d, field, x, y + field.dy, z - field.dz) -
          interpolatePdeBuffer(d, field, x, y - field.dy, z + field.dz) +
          interpolatePdeBuffer(d, field, x, y - field.dy, z - field.dz)) /
        (4 * field.dy * field.dz)
      : 0

  return {
    valid: Number.isFinite(val),
    interpolated: true,
    value: val,
    gradient: { x: ux, y: uy, z: uz },
    partials: { ux, uy, uz, uxx, uyy, uzz, uxy, uxz, uyz },
    laplacian: uxx + uyy + uzz,
    time: snap.time,
  }
}

export { pdeDerivSymbol }
