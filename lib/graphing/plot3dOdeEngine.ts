import {
  DEFAULT_ODE_SOLVER_SYSTEM,
  EQUILIBRIUM_COLORS,
  ODE_IC_COLORS,
  type ComplexNumber,
  type EquilibriumCategory,
  type OdeTerminationReason,
} from "./odeEngine"
import { SurfaceMeshBuilder } from "./plot3dGeometry"
import { v3Cross, v3Dot, v3IsFinite, v3Len, v3Normalize, v3Scale, v3Sub } from "./plot3dMath"
import type {
  Bounds3D,
  Ode3DInitialCondition,
  Vec3,
  VectorFieldDynamicalSystem3DConfig,
} from "./plot3dTypes"
import type { OdeDirection, OdeSolverConfig, RGBA } from "./types"

// ============================================================================
// Public Types
// ============================================================================

export type Scalar3DEvaluator = (x: number, y: number, z: number) => number

export interface Ode3DPoint {
  x: number
  y: number
  z: number
  t: number
}

export interface Ode3DIntegrationResult {
  points: Ode3DPoint[]
  stepsTaken: number
  termination: OdeTerminationReason
}

export interface Ode3DFlowArrow {
  position: Vec3
  direction: Vec3
  t: number
}

export interface Matrix3x3 {
  j11: number
  j12: number
  j13: number
  j21: number
  j22: number
  j23: number
  j31: number
  j32: number
  j33: number
}

export interface EquilibriumAnalysis3D {
  x: number
  y: number
  z: number
  residual: number
  jacobian: Matrix3x3
  trace: number
  det: number
  eigenvalues: [ComplexNumber, ComplexNumber, ComplexNumber]
  category: EquilibriumCategory
  subtype: string
}

export { DEFAULT_ODE_SOLVER_SYSTEM, EQUILIBRIUM_COLORS, ODE_IC_COLORS }

// ============================================================================
// Defaults & Labels
// ============================================================================

export function makeDefaultVectorFieldDynamicalSystem3D(): VectorFieldDynamicalSystem3DConfig {
  return {
    enabled: false,
    showDirectionField: true,
    showTrajectories: true,
    trajectoryLineWidth: 2.2,
    showTrajectoryArrows: true,
    showNullsurfaceX: false,
    nullsurfaceXColor: "#ef4444",
    showNullsurfaceY: false,
    nullsurfaceYColor: "#10b981",
    showNullsurfaceZ: false,
    nullsurfaceZColor: "#3b82f6",
    nullsurfaceOpacity: 0.22,
    nullsurfaceResolution: 18,
    showEquilibria: true,
    equilibriumGridDensity: 5,
    solver: { ...DEFAULT_ODE_SOLVER_SYSTEM, tMax: 16, maxSteps: 3000 },
    initialConditions: [],
  }
}

export function nextOde3DIcLabel(existingLabels: string[], prefix = "C"): string {
  const used = new Set(existingLabels)
  for (let i = 1; i < 1000; i++) {
    const label = `${prefix}${toSubscript(i)}`
    if (!used.has(label)) return label
  }
  return `${prefix}${existingLabels.length + 1}`
}

function toSubscript(n: number): string {
  const map = "₀₁₂₃₄₅₆₇₈₉"
  return String(n)
    .split("")
    .map((ch) => map[Number(ch)] ?? ch)
    .join("")
}

// ============================================================================
// Solver Helpers (Dormand-Prince RK45 + RK4 in 3D)
// ============================================================================

function expandBounds3D(bounds: Bounds3D, padFraction = 0.22): Bounds3D {
  const dx = Math.max(1, bounds.xMax - bounds.xMin) * padFraction
  const dy = Math.max(1, bounds.yMax - bounds.yMin) * padFraction
  const dz = Math.max(1, bounds.zMax - bounds.zMin) * padFraction
  return {
    xMin: bounds.xMin - dx,
    xMax: bounds.xMax + dx,
    yMin: bounds.yMin - dy,
    yMax: bounds.yMax + dy,
    zMin: bounds.zMin - dz,
    zMax: bounds.zMax + dz,
  }
}

function insideBounds3D(x: number, y: number, z: number, b: Bounds3D): boolean {
  return (
    x >= b.xMin &&
    x <= b.xMax &&
    y >= b.yMin &&
    y <= b.yMax &&
    z >= b.zMin &&
    z <= b.zMax
  )
}

function sanitizeSolver(solver: OdeSolverConfig): OdeSolverConfig {
  return {
    method: solver.method === "rk4" ? "rk4" : "rk45",
    rtol: Math.max(1e-10, Math.min(1e-1, Number.isFinite(solver.rtol) ? solver.rtol : 1e-5)),
    atol: Math.max(1e-12, Math.min(1e-1, Number.isFinite(solver.atol) ? solver.atol : 1e-7)),
    maxStep: Math.max(1e-4, Math.min(5, Number.isFinite(solver.maxStep) ? solver.maxStep : 0.25)),
    minStep: Math.max(1e-9, Math.min(0.1, Number.isFinite(solver.minStep) ? solver.minStep : 1e-6)),
    fixedStep: Math.max(1e-4, Math.min(2, Number.isFinite(solver.fixedStep) ? solver.fixedStep : 0.04)),
    maxSteps: Math.max(10, Math.min(20000, Math.round(Number.isFinite(solver.maxSteps) ? solver.maxSteps : 3000))),
    tMax: Math.max(0.1, Math.min(500, Number.isFinite(solver.tMax) ? solver.tMax : 16)),
    direction:
      solver.direction === "forward" || solver.direction === "backward"
        ? solver.direction
        : "both",
  }
}

// Dormand-Prince RK45 Butcher tableau coefficients
const A21 = 1 / 5
const A31 = 3 / 40
const A32 = 9 / 40
const A41 = 44 / 45
const A42 = -56 / 15
const A43 = 32 / 9
const A51 = 19372 / 6561
const A52 = -25360 / 2187
const A53 = 64448 / 6561
const A54 = -212 / 729
const A61 = 9017 / 3168
const A62 = -355 / 33
const A63 = 46732 / 5247
const A64 = 49 / 176
const A65 = -5103 / 18656

// 5th-order weights (FSAL)
const B1 = 35 / 384
const B3 = 500 / 1113
const B4 = 125 / 192
const B5 = -2187 / 6784
const B6 = 11 / 84

// Error weights (5th - 4th)
const E1 = 71 / 57600
const E3 = -71 / 16695
const E4 = 71 / 1920
const E5 = -17253 / 339200
const E6 = 22 / 525
const E7 = -1 / 40

function evalField3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  x: number,
  y: number,
  z: number,
  maxSpeed: number,
): [number, number, number] | null {
  const vx = pFn(x, y, z)
  const vy = qFn(x, y, z)
  const vz = rFn(x, y, z)
  if (!Number.isFinite(vx) || !Number.isFinite(vy) || !Number.isFinite(vz)) return null
  if (Math.abs(vx) > maxSpeed || Math.abs(vy) > maxSpeed || Math.abs(vz) > maxSpeed) return null
  return [vx, vy, vz]
}

function integrateSystem3DOneWay(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  x0: number,
  y0: number,
  z0: number,
  dir: 1 | -1,
  s: OdeSolverConfig,
  clip: Bounds3D,
): Ode3DIntegrationResult {
  const MAX_SPEED = 1e6
  const diag = Math.hypot(
    Math.max(1, clip.xMax - clip.xMin),
    Math.max(1, clip.yMax - clip.yMin),
    Math.max(1, clip.zMax - clip.zMin),
  )
  const MAX_JUMP = diag * 0.9

  const k0 = evalField3D(pFn, qFn, rFn, x0, y0, z0, MAX_SPEED)
  if (!k0) {
    return {
      points:
        Number.isFinite(x0) && Number.isFinite(y0) && Number.isFinite(z0)
          ? [{ x: x0, y: y0, z: z0, t: 0 }]
          : [],
      stepsTaken: 0,
      termination: "singularity",
    }
  }

  const points: Ode3DPoint[] = [{ x: x0, y: y0, z: z0, t: 0 }]
  let x = x0
  let y = y0
  let z = z0
  let t = 0
  let k1x = k0[0]
  let k1y = k0[1]
  let k1z = k0[2]
  let traveled = 0
  let stepsTaken = 0
  let hMag =
    s.method === "rk4"
      ? Math.min(s.fixedStep, s.tMax)
      : Math.min(s.maxStep, Math.max(s.minStep * 10, s.tMax / 120))

  while (stepsTaken < s.maxSteps && traveled < s.tMax) {
    const remaining = s.tMax - traveled
    if (remaining <= 1e-12) break
    const stepMag = Math.min(hMag, remaining)
    const h = dir * stepMag

    if (s.method === "rk4") {
      const f1 = evalField3D(pFn, qFn, rFn, x, y, z, MAX_SPEED)
      if (!f1) return { points, stepsTaken, termination: "singularity" }
      const f2 = evalField3D(
        pFn,
        qFn,
        rFn,
        x + 0.5 * h * f1[0],
        y + 0.5 * h * f1[1],
        z + 0.5 * h * f1[2],
        MAX_SPEED,
      )
      if (!f2) return { points, stepsTaken, termination: "singularity" }
      const f3 = evalField3D(
        pFn,
        qFn,
        rFn,
        x + 0.5 * h * f2[0],
        y + 0.5 * h * f2[1],
        z + 0.5 * h * f2[2],
        MAX_SPEED,
      )
      if (!f3) return { points, stepsTaken, termination: "singularity" }
      const f4 = evalField3D(
        pFn,
        qFn,
        rFn,
        x + h * f3[0],
        y + h * f3[1],
        z + h * f3[2],
        MAX_SPEED,
      )
      if (!f4) return { points, stepsTaken, termination: "singularity" }

      const nx = x + (h / 6) * (f1[0] + 2 * f2[0] + 2 * f3[0] + f4[0])
      const ny = y + (h / 6) * (f1[1] + 2 * f2[1] + 2 * f3[1] + f4[1])
      const nz = z + (h / 6) * (f1[2] + 2 * f2[2] + 2 * f3[2] + f4[2])
      if (
        !Number.isFinite(nx) ||
        !Number.isFinite(ny) ||
        !Number.isFinite(nz) ||
        Math.hypot(nx - x, ny - y, nz - z) > MAX_JUMP
      ) {
        return { points, stepsTaken, termination: "singularity" }
      }
      x = nx
      y = ny
      z = nz
      t += h
      traveled += stepMag
      stepsTaken++
      points.push({ x, y, z, t })
      if (!insideBounds3D(x, y, z, clip)) {
        return { points, stepsTaken, termination: "domain" }
      }
      continue
    }

    // Dormand-Prince RK45 with FSAL
    const k2 = evalField3D(
      pFn,
      qFn,
      rFn,
      x + h * (A21 * k1x),
      y + h * (A21 * k1y),
      z + h * (A21 * k1z),
      MAX_SPEED,
    )
    const k3 =
      k2 &&
      evalField3D(
        pFn,
        qFn,
        rFn,
        x + h * (A31 * k1x + A32 * k2[0]),
        y + h * (A31 * k1y + A32 * k2[1]),
        z + h * (A31 * k1z + A32 * k2[2]),
        MAX_SPEED,
      )
    const k4 =
      k2 &&
      k3 &&
      evalField3D(
        pFn,
        qFn,
        rFn,
        x + h * (A41 * k1x + A42 * k2[0] + A43 * k3[0]),
        y + h * (A41 * k1y + A42 * k2[1] + A43 * k3[1]),
        z + h * (A41 * k1z + A42 * k2[2] + A43 * k3[2]),
        MAX_SPEED,
      )
    const k5 =
      k2 &&
      k3 &&
      k4 &&
      evalField3D(
        pFn,
        qFn,
        rFn,
        x + h * (A51 * k1x + A52 * k2[0] + A53 * k3[0] + A54 * k4[0]),
        y + h * (A51 * k1y + A52 * k2[1] + A53 * k3[1] + A54 * k4[1]),
        z + h * (A51 * k1z + A52 * k2[2] + A53 * k3[2] + A54 * k4[2]),
        MAX_SPEED,
      )
    const k6 =
      k2 &&
      k3 &&
      k4 &&
      k5 &&
      evalField3D(
        pFn,
        qFn,
        rFn,
        x + h * (A61 * k1x + A62 * k2[0] + A63 * k3[0] + A64 * k4[0] + A65 * k5[0]),
        y + h * (A61 * k1y + A62 * k2[1] + A63 * k3[1] + A64 * k4[1] + A65 * k5[1]),
        z + h * (A61 * k1z + A62 * k2[2] + A63 * k3[2] + A64 * k4[2] + A65 * k5[2]),
        MAX_SPEED,
      )
    if (!k2 || !k3 || !k4 || !k5 || !k6) {
      if (stepMag <= s.minStep * 1.5) {
        return { points, stepsTaken, termination: "singularity" }
      }
      hMag = Math.max(s.minStep, stepMag * 0.4)
      stepsTaken++
      continue
    }

    const nx = x + h * (B1 * k1x + B3 * k3[0] + B4 * k4[0] + B5 * k5[0] + B6 * k6[0])
    const ny = y + h * (B1 * k1y + B3 * k3[1] + B4 * k4[1] + B5 * k5[1] + B6 * k6[1])
    const nz = z + h * (B1 * k1z + B3 * k3[2] + B4 * k4[2] + B5 * k5[2] + B6 * k6[2])
    const k7 = evalField3D(pFn, qFn, rFn, nx, ny, nz, MAX_SPEED)
    if (
      !k7 ||
      !Number.isFinite(nx) ||
      !Number.isFinite(ny) ||
      !Number.isFinite(nz) ||
      Math.hypot(nx - x, ny - y, nz - z) > MAX_JUMP
    ) {
      if (stepMag <= s.minStep * 1.5) {
        return { points, stepsTaken, termination: "singularity" }
      }
      hMag = Math.max(s.minStep, stepMag * 0.4)
      stepsTaken++
      continue
    }

    const ex = h * (E1 * k1x + E3 * k3[0] + E4 * k4[0] + E5 * k5[0] + E6 * k6[0] + E7 * k7[0])
    const ey = h * (E1 * k1y + E3 * k3[1] + E4 * k4[1] + E5 * k5[1] + E6 * k6[1] + E7 * k7[1])
    const ez = h * (E1 * k1z + E3 * k3[2] + E4 * k4[2] + E5 * k5[2] + E6 * k6[2] + E7 * k7[2])
    const scx = s.atol + s.rtol * Math.max(Math.abs(x), Math.abs(nx))
    const scy = s.atol + s.rtol * Math.max(Math.abs(y), Math.abs(ny))
    const scz = s.atol + s.rtol * Math.max(Math.abs(z), Math.abs(nz))
    const errNorm = Math.sqrt(((ex / scx) ** 2 + (ey / scy) ** 2 + (ez / scz) ** 2) / 3)

    if (!Number.isFinite(errNorm)) {
      return { points, stepsTaken, termination: "singularity" }
    }

    stepsTaken++
    if (errNorm <= 1 || stepMag <= s.minStep * 1.05) {
      x = nx
      y = ny
      z = nz
      t += h
      traveled += stepMag
      k1x = k7[0]
      k1y = k7[1]
      k1z = k7[2]
      points.push({ x, y, z, t })

      if (!insideBounds3D(x, y, z, clip)) {
        return { points, stepsTaken, termination: "domain" }
      }
      if (errNorm > 1 && stepMag <= s.minStep * 1.05) {
        return { points, stepsTaken, termination: "stiff" }
      }

      const speed = Math.hypot(k1x, k1y, k1z)
      if (speed < 1e-8 && stepsTaken > 20 && traveled > Math.min(0.25, s.tMax * 0.05)) {
        return { points, stepsTaken, termination: "stationary" }
      }

      const factor = errNorm === 0 ? 2.5 : Math.min(2.5, Math.max(0.2, 0.9 * errNorm ** -0.2))
      hMag = Math.min(s.maxStep, Math.max(s.minStep, stepMag * factor))
    } else {
      const factor = Math.max(0.15, 0.9 * errNorm ** -0.25)
      hMag = Math.max(s.minStep, stepMag * factor)
    }
  }

  return {
    points,
    stepsTaken,
    termination: traveled >= s.tMax - 1e-9 ? "span" : "maxSteps",
  }
}

export function integrateDynamicSystem3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  x0: number,
  y0: number,
  z0: number,
  solver: OdeSolverConfig,
  bounds: Bounds3D,
  directionOverride?: OdeDirection,
): Ode3DIntegrationResult {
  const s = sanitizeSolver(solver)
  const dir = directionOverride ?? s.direction
  const clip = expandBounds3D(bounds, 0.25)

  if (dir === "forward") {
    return integrateSystem3DOneWay(pFn, qFn, rFn, x0, y0, z0, 1, s, clip)
  }
  if (dir === "backward") {
    const bwd = integrateSystem3DOneWay(pFn, qFn, rFn, x0, y0, z0, -1, s, clip)
    return {
      points: bwd.points.reverse(),
      stepsTaken: bwd.stepsTaken,
      termination: bwd.termination,
    }
  }

  const bwd = integrateSystem3DOneWay(pFn, qFn, rFn, x0, y0, z0, -1, s, clip)
  const fwd = integrateSystem3DOneWay(pFn, qFn, rFn, x0, y0, z0, 1, s, clip)
  const merged = bwd.points.slice(1).reverse().concat(fwd.points)
  const term: OdeTerminationReason =
    fwd.termination === "singularity" || bwd.termination === "singularity"
      ? "singularity"
      : fwd.termination === "stiff" || bwd.termination === "stiff"
        ? "stiff"
        : fwd.termination === "maxSteps" || bwd.termination === "maxSteps"
          ? "maxSteps"
          : fwd.termination === "span" && bwd.termination === "span"
            ? "span"
            : fwd.termination === "stationary" || bwd.termination === "stationary"
              ? "stationary"
              : "domain"
  return {
    points: merged,
    stepsTaken: bwd.stepsTaken + fwd.stepsTaken,
    termination: term,
  }
}

export function computeOde3DFlowArrows(
  points: Ode3DPoint[],
  bounds: Bounds3D,
  maxArrows = 6,
): Ode3DFlowArrow[] {
  if (points.length < 3 || maxArrows <= 0) return []
  const diag = Math.hypot(
    Math.max(1e-3, bounds.xMax - bounds.xMin),
    Math.max(1e-3, bounds.yMax - bounds.yMin),
    Math.max(1e-3, bounds.zMax - bounds.zMin),
  )
  const minSegLen = diag * 0.002

  const cum: number[] = [0]
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(
      points[i].x - points[i - 1].x,
      points[i].y - points[i - 1].y,
      points[i].z - points[i - 1].z,
    )
    total += d
    cum.push(total)
  }
  if (total < diag * 0.06) return []

  const spacing = Math.max(diag * 0.08, total / (maxArrows + 1))
  const out: Ode3DFlowArrow[] = []
  let target = spacing * 0.65
  for (let i = 1; i < points.length && out.length < maxArrows; i++) {
    while (cum[i] >= target && out.length < maxArrows) {
      const a = points[i - 1]
      const b = points[i]
      const seg = cum[i] - cum[i - 1]
      if (seg > minSegLen) {
        const u = Math.max(0, Math.min(1, (target - cum[i - 1]) / seg))
        const pos: Vec3 = {
          x: a.x + (b.x - a.x) * u,
          y: a.y + (b.y - a.y) * u,
          z: a.z + (b.z - a.z) * u,
        }
        const dir = v3Normalize({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z })
        if (v3IsFinite(pos) && v3IsFinite(dir) && v3Len(dir) > 0.5 && insideBounds3D(pos.x, pos.y, pos.z, bounds)) {
          out.push({ position: pos, direction: dir, t: a.t + (b.t - a.t) * u })
        }
      }
      target += spacing
    }
  }
  return out
}

// ============================================================================
// 3D Nullsurface Extractor (Crack-free Marching Tetrahedra)
// ============================================================================

const CUBE_TETS: ReadonlyArray<[number, number, number, number]> = [
  [0, 5, 1, 6],
  [0, 1, 2, 6],
  [0, 2, 3, 6],
  [0, 3, 7, 6],
  [0, 7, 4, 6],
  [0, 4, 5, 6],
]

function hexToRgba(hex: string, alpha: number): RGBA {
  const clean = hex.replace("#", "")
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16) / 255
    const g = Number.parseInt(clean[1] + clean[1], 16) / 255
    const b = Number.parseInt(clean[2] + clean[2], 16) / 255
    return [r, g, b, alpha]
  }
  const n = Number.parseInt(clean, 16)
  if (!Number.isFinite(n)) return [0.3, 0.55, 0.95, alpha]
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha]
}

function evalNullsurfaceNormal(
  fn: Scalar3DEvaluator,
  p: Vec3,
  hx: number,
  hy: number,
  hz: number,
): Vec3 {
  const fx1 = fn(p.x + hx, p.y, p.z)
  const fx0 = fn(p.x - hx, p.y, p.z)
  const fy1 = fn(p.x, p.y + hy, p.z)
  const fy0 = fn(p.x, p.y - hy, p.z)
  const fz1 = fn(p.x, p.y, p.z + hz)
  const fz0 = fn(p.x, p.y, p.z - hz)
  const g: Vec3 = {
    x: Number.isFinite(fx1) && Number.isFinite(fx0) ? (fx1 - fx0) / (2 * hx) : 0,
    y: Number.isFinite(fy1) && Number.isFinite(fy0) ? (fy1 - fy0) / (2 * hy) : 0,
    z: Number.isFinite(fz1) && Number.isFinite(fz0) ? (fz1 - fz0) / (2 * hz) : 0,
  }
  const n = v3Normalize(g)
  return v3Len(n) > 0.5 ? n : { x: 0, y: 0, z: 1 }
}

/**
 * Extracts a translucent zero-level isosurface mesh (`fn(x, y, z) = 0`) over `bounds`
 * using crack-free Marching Tetrahedra (6 consistent tetrahedra per grid cell).
 */
export function extractNullsurfaceMesh3D(
  fn: Scalar3DEvaluator,
  bounds: Bounds3D,
  resolution: number,
  colorHex: string,
  opacity: number,
): Float32Array {
  const n = Math.max(8, Math.min(34, Math.round(Number.isFinite(resolution) ? resolution : 18)))
  const dx = bounds.xMax - bounds.xMin
  const dy = bounds.yMax - bounds.yMin
  const dz = bounds.zMax - bounds.zMin
  if (dx <= 1e-6 || dy <= 1e-6 || dz <= 1e-6) return new Float32Array(0)

  const strideY = n + 1
  const strideX = (n + 1) * (n + 1)
  const values = new Float32Array((n + 1) * (n + 1) * (n + 1))

  const stepX = dx / n
  const stepY = dy / n
  const stepZ = dz / n

  for (let i = 0; i <= n; i++) {
    const x = bounds.xMin + i * stepX
    for (let j = 0; j <= n; j++) {
      const y = bounds.yMin + j * stepY
      for (let k = 0; k <= n; k++) {
        const z = bounds.zMin + k * stepZ
        const v = fn(x, y, z)
        values[i * strideX + j * strideY + k] = Number.isFinite(v) && Math.abs(v) < 1e8 ? v : Number.NaN
      }
    }
  }

  const col = hexToRgba(colorHex, Math.max(0.05, Math.min(0.85, opacity)))
  const smb = new SurfaceMeshBuilder()
  const hx = Math.max(1e-5, stepX * 0.25)
  const hy = Math.max(1e-5, stepY * 0.25)
  const hz = Math.max(1e-5, stepZ * 0.25)

  const interp = (a: Vec3, b: Vec3, va: number, vb: number): Vec3 => {
    const denom = vb - va
    const t = Math.abs(denom) < 1e-12 ? 0.5 : Math.max(0, Math.min(1, -va / denom))
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
    }
  }

  const pushTriWithGradNormals = (p0: Vec3, p1: Vec3, p2: Vec3) => {
    const geoN = v3Cross(v3Sub(p1, p0), v3Sub(p2, p0))
    if (v3Len(geoN) < 1e-10) return
    const n0 = evalNullsurfaceNormal(fn, p0, hx, hy, hz)
    const n1 = evalNullsurfaceNormal(fn, p1, hx, hy, hz)
    const n2 = evalNullsurfaceNormal(fn, p2, hx, hy, hz)
    // Align winding with gradient normal for consistent two-sided lighting
    if (v3Dot(geoN, n0) >= 0) {
      smb.pushTriangle(p0, p1, p2, n0, n1, n2, col, col, col)
    } else {
      smb.pushTriangle(p0, p2, p1, n0, n2, n1, col, col, col)
    }
  }

  const corners: Vec3[] = new Array(8)
  const cv: number[] = new Array(8)

  for (let i = 0; i < n; i++) {
    const x0 = bounds.xMin + i * stepX
    const x1 = x0 + stepX
    for (let j = 0; j < n; j++) {
      const y0 = bounds.yMin + j * stepY
      const y1 = y0 + stepY
      for (let k = 0; k < n; k++) {
        const z0 = bounds.zMin + k * stepZ
        const z1 = z0 + stepZ

        const idx000 = i * strideX + j * strideY + k
        const idx100 = (i + 1) * strideX + j * strideY + k
        const idx110 = (i + 1) * strideX + (j + 1) * strideY + k
        const idx010 = i * strideX + (j + 1) * strideY + k
        const idx001 = idx000 + 1
        const idx101 = idx100 + 1
        const idx111 = idx110 + 1
        const idx011 = idx010 + 1

        cv[0] = values[idx000]
        cv[1] = values[idx100]
        cv[2] = values[idx110]
        cv[3] = values[idx010]
        cv[4] = values[idx001]
        cv[5] = values[idx101]
        cv[6] = values[idx111]
        cv[7] = values[idx011]

        let hasPos = false
        let hasNeg = false
        let anyNaN = false
        for (let c = 0; c < 8; c++) {
          const val = cv[c]
          if (!Number.isFinite(val)) {
            anyNaN = true
            break
          }
          if (val >= 0) hasPos = true
          else hasNeg = true
        }
        if (anyNaN || !hasPos || !hasNeg) continue

        corners[0] = { x: x0, y: y0, z: z0 }
        corners[1] = { x: x1, y: y0, z: z0 }
        corners[2] = { x: x1, y: y1, z: z0 }
        corners[3] = { x: x0, y: y1, z: z0 }
        corners[4] = { x: x0, y: y0, z: z1 }
        corners[5] = { x: x1, y: y0, z: z1 }
        corners[6] = { x: x1, y: y1, z: z1 }
        corners[7] = { x: x0, y: y1, z: z1 }

        for (const [i0, i1, i2, i3] of CUBE_TETS) {
          const tIdx = [i0, i1, i2, i3]
          const ins: number[] = []
          const outs: number[] = []
          for (const ci of tIdx) {
            if (cv[ci] < 0) ins.push(ci)
            else outs.push(ci)
          }
          if (ins.length === 0 || outs.length === 0) continue

          if (ins.length === 1) {
            const a = ins[0]
            const p0 = interp(corners[a], corners[outs[0]], cv[a], cv[outs[0]])
            const p1 = interp(corners[a], corners[outs[1]], cv[a], cv[outs[1]])
            const p2 = interp(corners[a], corners[outs[2]], cv[a], cv[outs[2]])
            pushTriWithGradNormals(p0, p1, p2)
          } else if (outs.length === 1) {
            const a = outs[0]
            const p0 = interp(corners[a], corners[ins[0]], cv[a], cv[ins[0]])
            const p1 = interp(corners[a], corners[ins[1]], cv[a], cv[ins[1]])
            const p2 = interp(corners[a], corners[ins[2]], cv[a], cv[ins[2]])
            pushTriWithGradNormals(p0, p1, p2)
          } else {
            // 2 inside, 2 outside -> quad split into 2 triangles
            const a0 = ins[0]
            const a1 = ins[1]
            const b0 = outs[0]
            const b1 = outs[1]
            const p00 = interp(corners[a0], corners[b0], cv[a0], cv[b0])
            const p01 = interp(corners[a0], corners[b1], cv[a0], cv[b1])
            const p10 = interp(corners[a1], corners[b0], cv[a1], cv[b0])
            const p11 = interp(corners[a1], corners[b1], cv[a1], cv[b1])
            pushTriWithGradNormals(p00, p01, p11)
            pushTriWithGradNormals(p00, p11, p10)
          }
        }
      }
    }
  }

  return smb.toArrays().translucent
}

// ============================================================================
// 3x3 Linear Algebra, Cubic Eigenvalues & 3D Equilibrium Detection
// ============================================================================

function solveLinear3x3(m: number[][], rhs: [number, number, number]): [number, number, number] | null {
  const a: number[][] = [
    [m[0][0], m[0][1], m[0][2], rhs[0]],
    [m[1][0], m[1][1], m[1][2], rhs[1]],
    [m[2][0], m[2][1], m[2][2], rhs[2]],
  ]
  for (let col = 0; col < 3; col++) {
    let pivotRow = col
    let best = Math.abs(a[col][col])
    for (let r = col + 1; r < 3; r++) {
      const av = Math.abs(a[r][col])
      if (av > best) {
        best = av
        pivotRow = r
      }
    }
    if (best < 1e-14 || !Number.isFinite(best)) return null
    if (pivotRow !== col) {
      const tmp = a[col]
      a[col] = a[pivotRow]
      a[pivotRow] = tmp
    }
    const piv = a[col][col]
    for (let r = col + 1; r < 3; r++) {
      const factor = a[r][col] / piv
      for (let c = col; c < 4; c++) {
        a[r][c] -= factor * a[col][c]
      }
    }
  }
  const x2 = a[2][3] / a[2][2]
  const x1 = (a[1][3] - a[1][2] * x2) / a[1][1]
  const x0 = (a[0][3] - a[0][1] * x1 - a[0][2] * x2) / a[0][0]
  if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(x2)) return null
  return [x0, x1, x2]
}

function polishRealCubicRoot(r0: number, c2: number, c1: number, c0: number): number {
  let r = r0
  for (let i = 0; i < 6; i++) {
    const f = ((r + c2) * r + c1) * r + c0
    const df = (3 * r + 2 * c2) * r + c1
    if (Math.abs(df) < 1e-14) break
    const step = f / df
    if (!Number.isFinite(step)) break
    r -= step
    if (Math.abs(step) < 1e-13) break
  }
  return r
}

/**
 * Computes the 3 eigenvalues (real or complex-conjugate pair) of a real 3×3 matrix
 * using the analytical depressed cubic + root polishing, sorted canonically by Re ascending.
 */
export function computeEigenvalues3x3(J: Matrix3x3): {
  trace: number
  det: number
  eigenvalues: [ComplexNumber, ComplexNumber, ComplexNumber]
} {
  const { j11, j12, j13, j21, j22, j23, j31, j32, j33 } = J
  const trace = j11 + j22 + j33
  const sumMinors =
    (j11 * j22 - j12 * j21) +
    (j11 * j33 - j13 * j31) +
    (j22 * j33 - j23 * j32)
  const det =
    j11 * (j22 * j33 - j23 * j32) -
    j12 * (j21 * j33 - j23 * j31) +
    j13 * (j21 * j32 - j22 * j31)

  // Characteristic polynomial: λ^3 + c2 λ^2 + c1 λ + c0 = 0
  const c2 = -trace
  const c1 = sumMinors
  const c0 = -det

  // Depressed cubic t^3 + p t + q = 0 with λ = t - c2/3
  const shift = -c2 / 3
  const p = c1 - (c2 * c2) / 3
  const q = (2 * c2 * c2 * c2) / 27 - (c2 * c1) / 3 + c0
  const disc = (q * q) / 4 + (p * p * p) / 27

  let roots: [ComplexNumber, ComplexNumber, ComplexNumber]
  if (disc <= 1e-12) {
    // 3 real roots (trig form avoids cancellation)
    const r = Math.sqrt(Math.max(0, -p / 3))
    if (r < 1e-14) {
      const val = polishRealCubicRoot(shift, c2, c1, c0)
      roots = [
        { re: val, im: 0 },
        { re: val, im: 0 },
        { re: val, im: 0 },
      ]
    } else {
      const cosArg = Math.max(-1, Math.min(1, -q / (2 * r * r * r)))
      const theta = Math.acos(cosArg) / 3
      const l1 = polishRealCubicRoot(2 * r * Math.cos(theta) + shift, c2, c1, c0)
      const l2 = polishRealCubicRoot(2 * r * Math.cos(theta + (2 * Math.PI) / 3) + shift, c2, c1, c0)
      const l3 = polishRealCubicRoot(2 * r * Math.cos(theta + (4 * Math.PI) / 3) + shift, c2, c1, c0)
      roots = [
        { re: l1, im: 0 },
        { re: l2, im: 0 },
        { re: l3, im: 0 },
      ]
    }
  } else {
    // 1 real root + 1 complex conjugate pair
    const s = Math.sqrt(disc)
    const u = Math.cbrt(-q / 2 + s)
    const v = Math.cbrt(-q / 2 - s)
    const realRoot = polishRealCubicRoot(u + v + shift, c2, c1, c0)

    // Deflate: λ^3 + c2 λ^2 + c1 λ + c0 = (λ - realRoot)(λ^2 + b λ + c)
    const b = c2 + realRoot
    const c = c1 + b * realRoot
    const quadDisc = b * b - 4 * c
    if (quadDisc >= 0) {
      const sd = Math.sqrt(quadDisc)
      roots = [
        { re: realRoot, im: 0 },
        { re: (-b + sd) / 2, im: 0 },
        { re: (-b - sd) / 2, im: 0 },
      ]
    } else {
      const im = Math.sqrt(-quadDisc) / 2
      roots = [
        { re: realRoot, im: 0 },
        { re: -b / 2, im },
        { re: -b / 2, im: -im },
      ]
    }
  }

  roots.sort((a, b) => (Math.abs(a.re - b.re) > 1e-8 ? a.re - b.re : b.im - a.im))
  return { trace, det, eigenvalues: roots }
}

function estimateJacobian3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  x: number,
  y: number,
  z: number,
  eps = 1e-5,
): Matrix3x3 | null {
  const h = eps * Math.max(1, Math.abs(x), Math.abs(y), Math.abs(z))
  const xp = evalField3D(pFn, qFn, rFn, x + h, y, z, 1e12)
  const xm = evalField3D(pFn, qFn, rFn, x - h, y, z, 1e12)
  const yp = evalField3D(pFn, qFn, rFn, x, y + h, z, 1e12)
  const ym = evalField3D(pFn, qFn, rFn, x, y - h, z, 1e12)
  const zp = evalField3D(pFn, qFn, rFn, x, y, z + h, 1e12)
  const zm = evalField3D(pFn, qFn, rFn, x, y, z - h, 1e12)
  if (!xp || !xm || !yp || !ym || !zp || !zm) return null
  const inv = 1 / (2 * h)
  return {
    j11: (xp[0] - xm[0]) * inv,
    j12: (yp[0] - ym[0]) * inv,
    j13: (zp[0] - zm[0]) * inv,
    j21: (xp[1] - xm[1]) * inv,
    j22: (yp[1] - ym[1]) * inv,
    j23: (zp[1] - zm[1]) * inv,
    j31: (xp[2] - xm[2]) * inv,
    j32: (yp[2] - ym[2]) * inv,
    j33: (zp[2] - zm[2]) * inv,
  }
}

export function analyzeEquilibrium3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  x: number,
  y: number,
  z: number,
): EquilibriumAnalysis3D | null {
  const f = evalField3D(pFn, qFn, rFn, x, y, z, 1e12)
  if (!f) return null
  const residual = Math.hypot(f[0], f[1], f[2])
  const jacobian = estimateJacobian3D(pFn, qFn, rFn, x, y, z)
  if (!jacobian) return null

  const { trace, det, eigenvalues } = computeEigenvalues3x3(jacobian)
  const maxMag = Math.max(
    1,
    ...eigenvalues.map((ev) => Math.hypot(ev.re, ev.im)),
  )
  const zeroTol = 1e-4 * maxMag
  const hasComplex = eigenvalues.some((ev) => Math.abs(ev.im) > zeroTol)
  const nNeg = eigenvalues.filter((ev) => ev.re < -zeroTol).length
  const nPos = eigenvalues.filter((ev) => ev.re > zeroTol).length
  const nZero = eigenvalues.length - nNeg - nPos

  let category: EquilibriumCategory
  let subtype: string
  if (nZero > 0) {
    category = "nonhyperbolic"
    if (hasComplex && nZero === 2 && (nNeg === 1 || nPos === 1)) {
      subtype = nNeg === 1 ? "Stable center-line" : "Unstable center-line"
    } else if (hasComplex && nZero === 2) {
      subtype = "Center (non-hyperbolic)"
    } else {
      subtype = "Non-hyperbolic"
    }
  } else if (nNeg === 3) {
    category = "stable"
    subtype = hasComplex ? "Stable focus-node" : "Stable node"
  } else if (nPos === 3) {
    category = "unstable"
    subtype = hasComplex ? "Unstable focus-node" : "Unstable node"
  } else {
    category = "saddle"
    subtype = hasComplex ? "Saddle-focus" : "Saddle-node"
  }

  return {
    x,
    y,
    z,
    residual,
    jacobian,
    trace,
    det,
    eigenvalues,
    category,
    subtype,
  }
}

export function findEquilibria3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  bounds: Bounds3D,
  gridDensity = 5,
): EquilibriumAnalysis3D[] {
  const n = Math.max(3, Math.min(8, Math.round(Number.isFinite(gridDensity) ? gridDensity : 5)))
  const spanX = bounds.xMax - bounds.xMin
  const spanY = bounds.yMax - bounds.yMin
  const spanZ = bounds.zMax - bounds.zMin
  if (spanX <= 1e-6 || spanY <= 1e-6 || spanZ <= 1e-6) return []

  const diag = Math.hypot(spanX, spanY, spanZ)
  const dedupTol = Math.max(1e-3, diag * 0.015)
  const residTol = 1e-5
  const padBounds = expandBounds3D(bounds, 0.02)

  const roots: EquilibriumAnalysis3D[] = []

  const addIfUnique = (x: number, y: number, z: number) => {
    if (!insideBounds3D(x, y, z, padBounds)) return
    const f = evalField3D(pFn, qFn, rFn, x, y, z, 1e12)
    if (!f) return
    const res = Math.hypot(f[0], f[1], f[2])
    if (res > residTol) return
    for (let i = 0; i < roots.length; i++) {
      const existing = roots[i]
      if (Math.hypot(x - existing.x, y - existing.y, z - existing.z) < dedupTol) {
        if (res < existing.residual) {
          const better = analyzeEquilibrium3D(pFn, qFn, rFn, x, y, z)
          if (better) roots[i] = better
        }
        return
      }
    }
    const analysis = analyzeEquilibrium3D(pFn, qFn, rFn, x, y, z)
    if (analysis && analysis.residual <= residTol) {
      roots.push(analysis)
    }
  }

  const maxStepLen = diag * 0.35

  const tryNewton = (sx: number, sy: number, sz: number) => {
    let x = sx
    let y = sy
    let z = sz
    let lambda = 1e-6
    for (let it = 0; it < 28; it++) {
      const f = evalField3D(pFn, qFn, rFn, x, y, z, 1e10)
      if (!f) return
      const res = Math.hypot(f[0], f[1], f[2])
      if (res < 1e-9) {
        addIfUnique(x, y, z)
        return
      }
      const J = estimateJacobian3D(pFn, qFn, rFn, x, y, z)
      if (!J) return

      // Try plain Newton first; fall back to ridge-damped (J^T J + λ I) δ = -J^T F
      let delta = solveLinear3x3(
        [
          [J.j11, J.j12, J.j13],
          [J.j21, J.j22, J.j23],
          [J.j31, J.j32, J.j33],
        ],
        [-f[0], -f[1], -f[2]],
      )
      if (!delta) {
        const jt = [
          [J.j11, J.j21, J.j31],
          [J.j12, J.j22, J.j32],
          [J.j13, J.j23, J.j33],
        ]
        const jm = [
          [J.j11, J.j12, J.j13],
          [J.j21, J.j22, J.j23],
          [J.j31, J.j32, J.j33],
        ]
        const A = [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ]
        const g: [number, number, number] = [0, 0, 0]
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            A[r][c] = jt[r][0] * jm[0][c] + jt[r][1] * jm[1][c] + jt[r][2] * jm[2][c]
          }
          A[r][r] += lambda
          g[r] = -(jt[r][0] * f[0] + jt[r][1] * f[1] + jt[r][2] * f[2])
        }
        delta = solveLinear3x3(A, g)
        if (!delta) return
      }

      const dLen = Math.hypot(delta[0], delta[1], delta[2])
      if (dLen > maxStepLen) {
        const sc = maxStepLen / dLen
        delta = [delta[0] * sc, delta[1] * sc, delta[2] * sc]
      }

      // Backtracking line search
      let accepted = false
      let alpha = 1
      for (let ls = 0; ls < 8; ls++) {
        const nx = x + alpha * delta[0]
        const ny = y + alpha * delta[1]
        const nz = z + alpha * delta[2]
        const nf = evalField3D(pFn, qFn, rFn, nx, ny, nz, 1e10)
        if (nf && Math.hypot(nf[0], nf[1], nf[2]) < res) {
          x = nx
          y = ny
          z = nz
          lambda = Math.max(1e-8, lambda * 0.3)
          accepted = true
          break
        }
        alpha *= 0.5
      }
      if (!accepted) {
        lambda = Math.min(1e4, lambda * 5)
        if (lambda >= 1e4) {
          if (res <= residTol) addIfUnique(x, y, z)
          return
        }
      }
      if (Math.hypot(alpha * delta[0], alpha * delta[1], alpha * delta[2]) < 1e-10) {
        addIfUnique(x, y, z)
        return
      }
    }
    addIfUnique(x, y, z)
  }

  for (let i = 0; i < n; i++) {
    const sx = bounds.xMin + ((i + 0.5) / n) * spanX
    for (let j = 0; j < n; j++) {
      const sy = bounds.yMin + ((j + 0.5) / n) * spanY
      for (let k = 0; k < n; k++) {
        const sz = bounds.zMin + ((k + 0.5) / n) * spanZ
        tryNewton(sx, sy, sz)
      }
    }
  }
  // Always probe exact origin when inside bounds
  if (insideBounds3D(0, 0, 0, bounds)) {
    tryNewton(0, 0, 0)
  }

  roots.sort((a, b) => {
    if (Math.abs(a.x - b.x) > 1e-3) return a.x - b.x
    if (Math.abs(a.y - b.y) > 1e-3) return a.y - b.y
    return a.z - b.z
  })
  return roots
}

export function formatComplex3D(c: ComplexNumber, digits = 2): string {
  const re = Math.abs(c.re) < 1e-6 ? 0 : c.re
  const im = Math.abs(c.im) < 1e-6 ? 0 : c.im
  if (im === 0) return re.toFixed(digits)
  if (re === 0) return `${im.toFixed(digits)}i`
  const sign = im >= 0 ? "+" : "−"
  return `${re.toFixed(digits)}${sign}${Math.abs(im).toFixed(digits)}i`
}

export function formatEigenvalueTriplet3D(eq: EquilibriumAnalysis3D): string {
  const [l1, l2, l3] = eq.eigenvalues
  return `${formatComplex3D(l1)}, ${formatComplex3D(l2)}, ${formatComplex3D(l3)}`
}

export function pickNextInitialConditionPos3D(
  bounds: Bounds3D,
  existing: Ode3DInitialCondition[],
): Vec3 {
  const cx = 0.5 * (bounds.xMin + bounds.xMax)
  const cy = 0.5 * (bounds.yMin + bounds.yMax)
  const cz = 0.5 * (bounds.zMin + bounds.zMax)
  const rx = 0.22 * (bounds.xMax - bounds.xMin)
  const ry = 0.22 * (bounds.yMax - bounds.yMin)
  const rz = 0.22 * (bounds.zMax - bounds.zMin)
  const k = existing.length
  const angle = k * 2.399963229728653 // golden angle offset
  const round2 = (v: number) => Math.round(v * 100) / 100
  return {
    x: round2(cx + Math.cos(angle) * rx),
    y: round2(cy + Math.sin(angle) * ry),
    z: round2(cz + Math.sin(angle * 0.7 + 0.8) * rz * 0.7),
  }
}

export function pushArrowhead3D(
  positions: Vec3,
  direction: Vec3,
  size: number,
): Array<[Vec3, Vec3]> {
  const dir = v3Normalize(direction)
  if (v3Len(dir) < 0.5) return []
  const ref = Math.abs(dir.z) < 0.8 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }
  const u = v3Normalize(v3Cross(dir, ref))
  const v = v3Normalize(v3Cross(dir, u))
  const headLen = size
  const headRad = size * 0.44
  const tip = positions
  const base = {
    x: tip.x - dir.x * headLen,
    y: tip.y - dir.y * headLen,
    z: tip.z - dir.z * headLen,
  }
  return [
    [tip, { x: base.x + u.x * headRad, y: base.y + u.y * headRad, z: base.z + u.z * headRad }],
    [tip, { x: base.x - u.x * headRad, y: base.y - u.y * headRad, z: base.z - u.z * headRad }],
    [tip, { x: base.x + v.x * headRad, y: base.y + v.y * headRad, z: base.z + v.z * headRad }],
    [tip, { x: base.x - v.x * headRad, y: base.y - v.y * headRad, z: base.z - v.z * headRad }],
  ]
}
