import {
  compileScalarField,
  worldToScreen,
  type Scalar2DEvaluator,
} from "./mathEngine"
import { buildNullclineSegments, type WorldSegment } from "./odeEngine"
import {
  DEFAULT_CURVE_COLORS,
  hexToRgba,
  type CircleMarkerInstance,
  type EquationLineStyle,
  type NonlinearEquationEntry,
  type NonlinearSystemItem,
  type NonlinearSystemSolverConfig,
  type NonlinearSystemVisualizationConfig,
  type RGBA,
  type StrokeSegmentInstance,
  type TextCallout,
  type ViewTransform,
  type WorldBounds,
} from "./types"

export type NonlinearSystemClass =
  | "empty"
  | "invalid"
  | "underdetermined"
  | "determined"
  | "overdetermined"

export type NonlinearSolutionClassification =
  | "isolated"
  | "singular"
  | "tangential"
  | "near-minimum"

export type NonlinearSolutionMethod =
  | "newton"
  | "levenberg-marquardt"
  | "seed"

export type NonlinearSolverStatus =
  | "idle"
  | "solving"
  | "complete"
  | "partial"
  | "error"

export interface NormalizedNonlinearEquation {
  id: string
  label: string
  rawExpr: string
  /** Normalized residual expression representing F_i(x, y) = 0. */
  residualExpr: string
  lhsExpr: string | null
  rhsExpr: string | null
  tex: string
  ok: boolean
  error: string | null
}

export interface CompiledNonlinearEquation extends NormalizedNonlinearEquation {
  evaluator: Scalar2DEvaluator | null
}

export interface NonlinearSolutionEntry {
  id: string
  x: number
  y: number
  /** Residuals F_i(x, y) aligned with `equationIds` (enabled valid equations). */
  residuals: number[]
  equationIds: string[]
  equationLabels: string[]
  residualNorm: number
  maxAbsResidual: number
  /** Local Jacobian J(x, y) of shape m x 2 (each row is [dF_i/dx, dF_i/dy]). */
  jacobian: Array<[number, number]>
  /** Determinant when m === 2, otherwise null. */
  determinant: number | null
  /** Singular values [s1, s2] with s1 >= s2 >= 0. */
  singularValues: [number, number]
  /** Spectral condition number s1 / s2 (Infinity if rank-deficient). */
  conditionNumber: number
  iterations: number
  method: NonlinearSolutionMethod
  converged: boolean
  classification: NonlinearSolutionClassification
}

export interface UnresolvedRegionBox {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
  reason: "discontinuity" | "max-depth" | "cell-limit" | "non-finite"
}

export interface NonlinearSystemDiagnostics {
  evaluatedCells: number
  subdividedCells: number
  candidateCount: number
  mergedDuplicates: number
  elapsedMs: number
  equationCount: number
  enabledCount: number
  validCount: number
  coincidentCurveDetected: boolean
  hitMaxSolutions: boolean
  hitCellLimit: boolean
  warnings: string[]
  equationErrors: Record<string, string>
}

export interface NonlinearSystemResult {
  systemId: string
  solverKey: string
  systemClass: NonlinearSystemClass
  status: NonlinearSolverStatus
  searchBounds: WorldBounds
  solutions: NonlinearSolutionEntry[]
  continuousSegments: WorldSegment[]
  unresolvedBoxes: UnresolvedRegionBox[]
  diagnostics: NonlinearSystemDiagnostics
  normalizedEquations: NormalizedNonlinearEquation[]
}

export interface NonlinearEquationCurveSet {
  equationId: string
  color: string
  lineStyle: EquationLineStyle
  lineWidth: number
  segments: WorldSegment[]
}

export interface NonlinearSolutionHit {
  systemId: string
  solutionId: string
  solution: NonlinearSolutionEntry
  screenX: number
  screenY: number
  distancePx: number
  systemName: string
  highlightColor: string
}

export interface NonlinearScenePrimitives {
  strokes: StrokeSegmentInstance[]
  markers: CircleMarkerInstance[]
  labels: TextCallout[]
}

export const NONLINEAR_SOLUTION_HIT_RADIUS_PX = 12

export const DEFAULT_NONLINEAR_SOLVER_CONFIG: NonlinearSystemSolverConfig = {
  domainMode: "viewport",
  fixedBounds: { xMin: -5, xMax: 5, yMin: -5, yMax: 5 },
  residualTol: 1e-6,
  spatialTol: 1e-3,
  maxIterations: 40,
  maxSubdivisionDepth: 5,
  maxCells: 1800,
  maxSolutions: 48,
  includeNearMinima: false,
  autoSolve: true,
}

export const DEFAULT_NONLINEAR_VISUALIZATION_CONFIG: NonlinearSystemVisualizationConfig =
  {
    showSolutionMarkers: true,
    showCoordinateLabels: false,
    showSharedCurves: false,
    showResidualHeatmap: false,
    showResidualContours: false,
    residualColormap: "viridis",
    residualOpacity: 0.38,
    residualContourLevels: 10,
    residualLogScale: true,
    markerSize: 6,
    highlightColor: "#059669",
    sharedCurveWidth: 3.5,
  }

let eqCounter = 1
export function makeDefaultNonlinearEquation(
  index: number,
  rawExpr = "y = x",
  color?: string,
): NonlinearEquationEntry {
  const palette = DEFAULT_CURVE_COLORS
  return {
    id: `eq-${Date.now()}-${eqCounter++}-${index}`,
    label: `E${index + 1}`,
    rawExpr,
    enabled: true,
    visible: true,
    color: color ?? palette[index % palette.length],
    lineStyle: "solid",
    lineWidth: 1.9,
  }
}

export function makeDefaultNonlinearSystemItem(
  id: string,
  index: number,
): NonlinearSystemItem {
  return {
    id,
    kind: "nonlinearSystem",
    name: index === 0 ? "System 1" : `System ${index + 1}`,
    equations: [
      makeDefaultNonlinearEquation(0, "x^2 + y^2 = 4", "#2563eb"),
      makeDefaultNonlinearEquation(1, "y = x^2 - 1", "#d97706"),
    ],
    solver: {
      ...DEFAULT_NONLINEAR_SOLVER_CONFIG,
      fixedBounds: { ...DEFAULT_NONLINEAR_SOLVER_CONFIG.fixedBounds },
    },
    visualization: { ...DEFAULT_NONLINEAR_VISUALIZATION_CONFIG },
    pinnedSolutionId: null,
    color: "#059669",
    visible: true,
  }
}

export function resolveNonlinearSystemSolver(
  config?: Partial<NonlinearSystemSolverConfig>,
): NonlinearSystemSolverConfig {
  return {
    ...DEFAULT_NONLINEAR_SOLVER_CONFIG,
    ...(config ?? {}),
    fixedBounds: {
      ...DEFAULT_NONLINEAR_SOLVER_CONFIG.fixedBounds,
      ...(config?.fixedBounds ?? {}),
    },
  }
}

export function resolveNonlinearSystemVisualization(
  config?: Partial<NonlinearSystemVisualizationConfig>,
): NonlinearSystemVisualizationConfig {
  return {
    ...DEFAULT_NONLINEAR_VISUALIZATION_CONFIG,
    ...(config ?? {}),
  }
}

/**
 * Splits an implicit equation `f(x, y) = g(x, y)` on a single top-level `=`.
 * Ignores relational operators (`==`, `!=`, `<=`, `>=`).
 */
export function splitImplicitEquation(raw: string): {
  lhs: string | null
  rhs: string | null
  error: string | null
} {
  const s = raw.replaceAll("−", "-").replaceAll("–", "-").trim()
  if (!s) return { lhs: null, rhs: null, error: "Enter an equation or expression" }

  let depth = 0
  let eqIndex = -1
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === "(" || ch === "[" || ch === "{") depth++
    else if (ch === ")" || ch === "]" || ch === "}") depth = Math.max(0, depth - 1)
    else if (ch === "=" && depth === 0) {
      const prev = s[i - 1]
      const next = s[i + 1]
      if (prev === "!" || prev === "<" || prev === ">" || prev === "=" || next === "=") {
        continue
      }
      if (eqIndex !== -1) {
        return { lhs: null, rhs: null, error: "Only one '=' sign is allowed per equation" }
      }
      eqIndex = i
    }
  }

  if (eqIndex === -1) {
    return { lhs: s, rhs: null, error: null }
  }
  const lhs = s.slice(0, eqIndex).trim()
  const rhs = s.slice(eqIndex + 1).trim()
  if (!lhs || !rhs) {
    return { lhs: null, rhs: null, error: "Both sides of '=' must be non-empty" }
  }
  return { lhs, rhs, error: null }
}

const compiledFieldCache = new Map<string, CompiledNonlinearEquation>()
const MAX_COMPILE_CACHE = 240

function makeParamSignature(params?: Record<string, number>): string {
  if (!params) return ""
  const keys = Object.keys(params).sort()
  if (keys.length === 0) return ""
  return keys.map((k) => `${k}=${params[k]}`).join(",")
}

export function normalizeNonlinearEquation(
  eq: NonlinearEquationEntry,
  paramValues?: Record<string, number>,
): CompiledNonlinearEquation {
  const paramSig = makeParamSignature(paramValues)
  const cacheKey = `${eq.id}|${eq.label}|${eq.rawExpr}|${paramSig}`
  const cached = compiledFieldCache.get(cacheKey)
  if (cached) return cached

  const split = splitImplicitEquation(eq.rawExpr)
  if (split.error || !split.lhs) {
    const out: CompiledNonlinearEquation = {
      id: eq.id,
      label: eq.label,
      rawExpr: eq.rawExpr,
      residualExpr: "",
      lhsExpr: null,
      rhsExpr: null,
      tex: "",
      ok: false,
      error: split.error ?? "Invalid equation",
      evaluator: null,
    }
    return out
  }

  const residualExpr =
    split.rhs === null ? split.lhs : `(${split.lhs}) - (${split.rhs})`
  const compiled = compileScalarField(residualExpr, paramValues)
  let tex = compiled.tex || ""
  if (compiled.ok) {
    if (split.rhs === null) {
      tex = `${compiled.tex} = 0`
    } else {
      const lhsRes = compileScalarField(split.lhs, paramValues)
      const rhsRes = compileScalarField(split.rhs, paramValues)
      if (lhsRes.ok && rhsRes.ok) {
        tex = `${lhsRes.tex} = ${rhsRes.tex}`
      } else {
        tex = `${compiled.tex} = 0`
      }
    }
  }

  const out: CompiledNonlinearEquation = {
    id: eq.id,
    label: eq.label,
    rawExpr: eq.rawExpr,
    residualExpr,
    lhsExpr: split.lhs,
    rhsExpr: split.rhs,
    tex,
    ok: compiled.ok,
    error: compiled.ok ? null : (compiled.error ?? "Failed to parse expression"),
    evaluator: compiled.ok ? compiled.evaluator : null,
  }

  if (compiledFieldCache.size >= MAX_COMPILE_CACHE) {
    const firstKey = compiledFieldCache.keys().next().value
    if (firstKey !== undefined) compiledFieldCache.delete(firstKey)
  }
  compiledFieldCache.set(cacheKey, out)
  return out
}

export function clearNonlinearEquationCache(): void {
  compiledFieldCache.clear()
}

export function getEffectiveSearchBounds(
  solver: NonlinearSystemSolverConfig,
  viewportBounds: WorldBounds,
): WorldBounds {
  if (solver.domainMode === "fixed") {
    const b = solver.fixedBounds
    const xMin = Math.min(b.xMin, b.xMax)
    const xMax = Math.max(b.xMin, b.xMax)
    const yMin = Math.min(b.yMin, b.yMax)
    const yMax = Math.max(b.yMin, b.yMax)
    if (
      Number.isFinite(xMin) &&
      Number.isFinite(xMax) &&
      Number.isFinite(yMin) &&
      Number.isFinite(yMax) &&
      xMax > xMin &&
      yMax > yMin
    ) {
      return { xMin, xMax, yMin, yMax }
    }
  }
  return viewportBounds
}

function roundBoundKey(v: number): string {
  if (!Number.isFinite(v)) return "0"
  return Number(v.toPrecision(7)).toString()
}

/**
 * Builds a cache key strictly from mathematical solver inputs.
 * Visual styling (color, lineWidth, lineStyle, labels, heatmap opacity, etc.)
 * is intentionally excluded so restyling never triggers solver recomputation.
 */
export function buildNonlinearSystemSolverKey(
  item: NonlinearSystemItem,
  searchBounds: WorldBounds,
  paramValues?: Record<string, number>,
): string {
  const s = resolveNonlinearSystemSolver(item.solver)
  const eqSig = item.equations
    .filter((e) => e.enabled)
    .map((e) => `${e.id}:${e.rawExpr.trim()}`)
    .join("||")
  const boundsSig = [
    roundBoundKey(searchBounds.xMin),
    roundBoundKey(searchBounds.xMax),
    roundBoundKey(searchBounds.yMin),
    roundBoundKey(searchBounds.yMax),
  ].join(",")
  const paramSig = makeParamSignature(paramValues)
  return [
    item.id,
    eqSig,
    boundsSig,
    s.residualTol,
    s.spatialTol,
    s.maxIterations,
    s.maxSubdivisionDepth,
    s.maxCells,
    s.maxSolutions,
    s.includeNearMinima ? 1 : 0,
    paramSig,
  ].join("::")
}

export function evalResiduals(
  fns: Scalar2DEvaluator[],
  x: number,
  y: number,
): number[] | null {
  const vals = new Array<number>(fns.length)
  for (let i = 0; i < fns.length; i++) {
    const v = fns[i](x, y)
    if (!Number.isFinite(v)) return null
    vals[i] = v
  }
  return vals
}

export function residualNormOf(residuals: number[]): number {
  let sum = 0
  for (let i = 0; i < residuals.length; i++) {
    sum += residuals[i] * residuals[i]
  }
  return Math.sqrt(sum)
}

export function maxAbsOf(residuals: number[]): number {
  let m = 0
  for (let i = 0; i < residuals.length; i++) {
    const a = Math.abs(residuals[i])
    if (a > m) m = a
  }
  return m
}

/**
 * Central finite-difference Jacobian J of shape m x 2 with one-sided fallback
 * near domain boundaries.
 */
export function computeJacobianMx2(
  fns: Scalar2DEvaluator[],
  x: number,
  y: number,
): Array<[number, number]> | null {
  const h = Math.max(1e-6, 1e-6 * (1 + Math.max(Math.abs(x), Math.abs(y))))
  const jac: Array<[number, number]> = new Array(fns.length)
  for (let i = 0; i < fns.length; i++) {
    const f = fns[i]
    const f0 = f(x, y)
    if (!Number.isFinite(f0)) return null

    const fxp = f(x + h, y)
    const fxm = f(x - h, y)
    let dfdx: number
    if (Number.isFinite(fxp) && Number.isFinite(fxm)) {
      dfdx = (fxp - fxm) / (2 * h)
    } else if (Number.isFinite(fxp)) {
      dfdx = (fxp - f0) / h
    } else if (Number.isFinite(fxm)) {
      dfdx = (f0 - fxm) / h
    } else {
      return null
    }

    const fyp = f(x, y + h)
    const fym = f(x, y - h)
    let dfdy: number
    if (Number.isFinite(fyp) && Number.isFinite(fym)) {
      dfdy = (fyp - fym) / (2 * h)
    } else if (Number.isFinite(fyp)) {
      dfdy = (fyp - f0) / h
    } else if (Number.isFinite(fym)) {
      dfdy = (f0 - fym) / h
    } else {
      return null
    }

    if (!Number.isFinite(dfdx) || !Number.isFinite(dfdy)) return null
    jac[i] = [dfdx, dfdy]
  }
  return jac
}

export function analyzeJacobianMx2(jac: Array<[number, number]>): {
  determinant: number | null
  singularValues: [number, number]
  conditionNumber: number
  scale: number
} {
  let a = 0 // sum dfdx^2
  let b = 0 // sum dfdx*dfdy
  let c = 0 // sum dfdy^2
  let scale = 0
  for (let i = 0; i < jac.length; i++) {
    const gx = jac[i][0]
    const gy = jac[i][1]
    a += gx * gx
    b += gx * gy
    c += gy * gy
    const mag = Math.max(Math.abs(gx), Math.abs(gy))
    if (mag > scale) scale = mag
  }
  const trace = a + c
  const diff = a - c
  const rad = Math.hypot(diff, 2 * b)
  const lam1 = Math.max(0, 0.5 * (trace + rad))
  const lam2 = Math.max(0, 0.5 * (trace - rad))
  const s1 = Math.sqrt(lam1)
  const s2 = Math.sqrt(lam2)
  const conditionNumber =
    s2 > 1e-14 * Math.max(1, s1) ? s1 / s2 : Number.POSITIVE_INFINITY
  const determinant =
    jac.length === 2
      ? jac[0][0] * jac[1][1] - jac[0][1] * jac[1][0]
      : null
  return { determinant, singularValues: [s1, s2], conditionNumber, scale }
}

function insideBounds(x: number, y: number, b: WorldBounds): boolean {
  return x >= b.xMin && x <= b.xMax && y >= b.yMin && y <= b.yMax
}

function segmentIntersection(
  a: WorldSegment,
  b: WorldSegment,
): { x: number; y: number } | null {
  const rX = a.x2 - a.x1
  const rY = a.y2 - a.y1
  const sX = b.x2 - b.x1
  const sY = b.y2 - b.y1
  const denom = rX * sY - rY * sX
  if (Math.abs(denom) < 1e-15) return null
  const qpX = b.x1 - a.x1
  const qpY = b.y1 - a.y1
  const t = (qpX * sY - qpY * sX) / denom
  const u = (qpX * rY - qpY * rX) / denom
  if (t >= -0.05 && t <= 1.05 && u >= -0.05 && u <= 1.05) {
    return { x: a.x1 + t * rX, y: a.y1 + t * rY }
  }
  return null
}

function extractCellZeroSegments(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  v0: number,
  v1: number,
  v2: number,
  v3: number,
): WorldSegment[] {
  let mask = 0
  if (v0 > 0) mask |= 1
  if (v1 > 0) mask |= 2
  if (v2 > 0) mask |= 4
  if (v3 > 0) mask |= 8
  if (mask === 0 || mask === 15) return []

  const interp = (a: number, b: number, va: number, vb: number): number => {
    const d = vb - va
    if (Math.abs(d) < 1e-18) return 0.5 * (a + b)
    const t = Math.max(0, Math.min(1, -va / d))
    return a + t * (b - a)
  }

  const bPt = { x: interp(x0, x1, v0, v1), y: y0 }
  const rPt = { x: x1, y: interp(y0, y1, v1, v2) }
  const tPt = { x: interp(x0, x1, v3, v2), y: y1 }
  const lPt = { x: x0, y: interp(y0, y1, v0, v3) }

  switch (mask) {
    case 1:
    case 14:
      return [{ x1: lPt.x, y1: lPt.y, x2: bPt.x, y2: bPt.y }]
    case 2:
    case 13:
      return [{ x1: bPt.x, y1: bPt.y, x2: rPt.x, y2: rPt.y }]
    case 3:
    case 12:
      return [{ x1: lPt.x, y1: lPt.y, x2: rPt.x, y2: rPt.y }]
    case 4:
    case 11:
      return [{ x1: rPt.x, y1: rPt.y, x2: tPt.x, y2: tPt.y }]
    case 5: {
      const mid = 0.25 * (v0 + v1 + v2 + v3)
      return mid > 0
        ? [
            { x1: lPt.x, y1: lPt.y, x2: tPt.x, y2: tPt.y },
            { x1: bPt.x, y1: bPt.y, x2: rPt.x, y2: rPt.y },
          ]
        : [
            { x1: lPt.x, y1: lPt.y, x2: bPt.x, y2: bPt.y },
            { x1: rPt.x, y1: rPt.y, x2: tPt.x, y2: tPt.y },
          ]
    }
    case 6:
    case 9:
      return [{ x1: bPt.x, y1: bPt.y, x2: tPt.x, y2: tPt.y }]
    case 7:
    case 8:
      return [{ x1: lPt.x, y1: lPt.y, x2: tPt.x, y2: tPt.y }]
    case 10: {
      const mid = 0.25 * (v0 + v1 + v2 + v3)
      return mid > 0
        ? [
            { x1: lPt.x, y1: lPt.y, x2: bPt.x, y2: bPt.y },
            { x1: rPt.x, y1: rPt.y, x2: tPt.x, y2: tPt.y },
          ]
        : [
            { x1: lPt.x, y1: lPt.y, x2: tPt.x, y2: tPt.y },
            { x1: bPt.x, y1: bPt.y, x2: rPt.x, y2: rPt.y },
          ]
    }
    default:
      return []
  }
}

interface RefineCandidateOutput {
  x: number
  y: number
  residuals: number[]
  residualNorm: number
  maxAbsResidual: number
  jacobian: Array<[number, number]>
  determinant: number | null
  singularValues: [number, number]
  conditionNumber: number
  iterations: number
  method: NonlinearSolutionMethod
  converged: boolean
}

function refineCandidate(
  fns: Scalar2DEvaluator[],
  sx: number,
  sy: number,
  searchBounds: WorldBounds,
  residualTol: number,
  maxIterations: number,
): RefineCandidateOutput | null {
  let x = sx
  let y = sy
  let vals = evalResiduals(fns, x, y)
  if (!vals) return null
  let norm = residualNormOf(vals)
  let maxAbs = maxAbsOf(vals)
  let lambda = 1e-3
  let usedMethod: NonlinearSolutionMethod = fns.length === 2 ? "newton" : "levenberg-marquardt"
  let converged = maxAbs <= residualTol
  let iterations = 0

  const spanX = searchBounds.xMax - searchBounds.xMin
  const spanY = searchBounds.yMax - searchBounds.yMin
  const maxStep = Math.max(spanX, spanY) * 0.35

  if (!converged) {
    for (let iter = 1; iter <= maxIterations; iter++) {
      iterations = iter
      const jac = computeJacobianMx2(fns, x, y)
      if (!jac) break

      // Compute gradient g = J^T F and normal matrix H = J^T J
      let h00 = 0
      let h01 = 0
      let h11 = 0
      let g0 = 0
      let g1 = 0
      for (let i = 0; i < jac.length; i++) {
        const j0 = jac[i][0]
        const j1 = jac[i][1]
        const fi = vals[i]
        h00 += j0 * j0
        h01 += j0 * j1
        h11 += j1 * j1
        g0 += j0 * fi
        g1 += j1 * fi
      }

      const gradNorm = Math.hypot(g0, g1)
      if (gradNorm < 1e-13 && maxAbs > residualTol) {
        // Stationary local minimum of ||F||^2
        converged = false
        break
      }

      let accepted = false
      let stepX = 0
      let stepY = 0

      // Try damped Newton first for well-conditioned square 2x2 systems
      if (fns.length === 2) {
        const det = jac[0][0] * jac[1][1] - jac[0][1] * jac[1][0]
        const scale = Math.max(
          1,
          Math.abs(jac[0][0]),
          Math.abs(jac[0][1]),
          Math.abs(jac[1][0]),
          Math.abs(jac[1][1]),
        )
        if (Math.abs(det) > 1e-11 * scale * scale) {
          const dxN = -(jac[1][1] * vals[0] - jac[0][1] * vals[1]) / det
          const dyN = -(-jac[1][0] * vals[0] + jac[0][0] * vals[1]) / det
          if (Number.isFinite(dxN) && Number.isFinite(dyN)) {
            const lenN = Math.hypot(dxN, dyN)
            const cap = lenN > maxStep ? maxStep / lenN : 1
            let alpha = 1.0
            for (let ls = 0; ls < 8; ls++) {
              const nx = x + alpha * cap * dxN
              const ny = y + alpha * cap * dyN
              if (insideBounds(nx, ny, searchBounds)) {
                const nvals = evalResiduals(fns, nx, ny)
                if (nvals) {
                  const nnorm = residualNormOf(nvals)
                  if (nnorm < norm * (1 - 1e-4 * alpha) || maxAbsOf(nvals) <= residualTol) {
                    stepX = nx - x
                    stepY = ny - y
                    x = nx
                    y = ny
                    vals = nvals
                    norm = nnorm
                    maxAbs = maxAbsOf(nvals)
                    usedMethod = "newton"
                    accepted = true
                    break
                  }
                }
              }
              alpha *= 0.5
            }
          }
        }
      }

      // Fallback: Levenberg-Marquardt (works for singular, underdetermined, and overdetermined m x 2)
      if (!accepted) {
        usedMethod = "levenberg-marquardt"
        const diagScale = Math.max(1e-8, h00, h11)
        let lmTrials = 0
        while (lmTrials < 10) {
          lmTrials++
          const d00 = h00 + lambda * diagScale
          const d11 = h11 + lambda * diagScale
          const detH = d00 * d11 - h01 * h01
          if (Math.abs(detH) < 1e-24) {
            lambda *= 6
            continue
          }
          const dxL = -(d11 * g0 - h01 * g1) / detH
          const dyL = -(-h01 * g0 + d00 * g1) / detH
          if (!Number.isFinite(dxL) || !Number.isFinite(dyL)) {
            lambda *= 6
            continue
          }
          const lenL = Math.hypot(dxL, dyL)
          const cap = lenL > maxStep ? maxStep / lenL : 1
          const nx = x + cap * dxL
          const ny = y + cap * dyL
          if (insideBounds(nx, ny, searchBounds)) {
            const nvals = evalResiduals(fns, nx, ny)
            if (nvals) {
              const nnorm = residualNormOf(nvals)
              if (nnorm < norm) {
                stepX = nx - x
                stepY = ny - y
                x = nx
                y = ny
                vals = nvals
                norm = nnorm
                maxAbs = maxAbsOf(nvals)
                lambda = Math.max(1e-10, lambda * 0.35)
                accepted = true
                break
              }
            }
          }
          lambda *= 4
          if (lambda > 1e12) break
        }
      }

      if (maxAbs <= residualTol) {
        converged = true
        break
      }
      if (!accepted || Math.hypot(stepX, stepY) < 1e-12 * Math.max(1, Math.max(spanX, spanY))) {
        break
      }
    }
  }

  const finalJac = computeJacobianMx2(fns, x, y)
  if (!finalJac) return null
  const info = analyzeJacobianMx2(finalJac)
  return {
    x: Math.abs(x) < 1e-11 ? 0 : x,
    y: Math.abs(y) < 1e-11 ? 0 : y,
    residuals: vals,
    residualNorm: norm,
    maxAbsResidual: maxAbs,
    jacobian: finalJac,
    determinant: info.determinant,
    singularValues: info.singularValues,
    conditionNumber: info.conditionNumber,
    iterations,
    method: iterations === 0 ? "seed" : usedMethod,
    converged: maxAbs <= residualTol || converged,
  }
}

function pointToSegmentDistance(
  px: number,
  py: number,
  s: WorldSegment,
): number {
  const vx = s.x2 - s.x1
  const vy = s.y2 - s.y1
  const lenSq = vx * vx + vy * vy
  if (lenSq <= 1e-20) return Math.hypot(px - s.x1, py - s.y1)
  const t = Math.max(0, Math.min(1, ((px - s.x1) * vx + (py - s.y1) * vy) / lenSq))
  return Math.hypot(px - (s.x1 + t * vx), py - (s.y1 + t * vy))
}

function classifySolution(
  refined: RefineCandidateOutput,
  residualTol: number,
): NonlinearSolutionClassification {
  if (refined.maxAbsResidual > residualTol) return "near-minimum"
  const jac = refined.jacobian
  if (
    !Number.isFinite(refined.conditionNumber) ||
    refined.conditionNumber >= 1e5
  ) {
    if (jac.length === 2) {
      const m0 = Math.hypot(jac[0][0], jac[0][1])
      const m1 = Math.hypot(jac[1][0], jac[1][1])
      if (m0 > 1e-6 && m1 > 1e-6) {
        const cos = Math.abs((jac[0][0] * jac[1][0] + jac[0][1] * jac[1][1]) / (m0 * m1))
        if (cos > 0.996) return "tangential"
      }
    }
    return "singular"
  }
  if (jac.length === 2) {
    const m0 = Math.hypot(jac[0][0], jac[0][1])
    const m1 = Math.hypot(jac[1][0], jac[1][1])
    if (m0 > 1e-6 && m1 > 1e-6) {
      const cos = Math.abs((jac[0][0] * jac[1][0] + jac[0][1] * jac[1][1]) / (m0 * m1))
      if (cos > 0.998) return "tangential"
    }
  }
  return "isolated"
}

/**
 * Extracts verified continuous solution segments where ALL enabled equations
 * stay simultaneously within tolerance along the segment (not just at a crossing).
 */
function extractContinuousSolutions(
  fns: Scalar2DEvaluator[],
  bounds: WorldBounds,
  residualTol: number,
): WorldSegment[] {
  if (fns.length === 0) return []
  const spanX = bounds.xMax - bounds.xMin
  const spanY = bounds.yMax - bounds.yMin
  if (spanX <= 0 || spanY <= 0) return []

  const cols = 88
  const rows = 68
  const baseSegs = buildNullclineSegments(fns[0], bounds, cols, rows)
  if (fns.length === 1) {
    return baseSegs
  }

  // Project 3 sample points per segment onto F_0 = 0 via 2 gradient-Newton steps,
  // then verify ALL secondary equations strictly. This handles curved coincident
  // loci (circles, ellipses, hyperbolas) to near machine precision while rejecting
  // high-multiplicity isolated intersections such as sin(x) = x at the origin.
  const cellDiag = Math.hypot(spanX / cols, spanY / rows)
  const hProj = Math.max(1e-6, cellDiag * 1e-3)
  const strictTol = Math.max(residualTol * 20, 5e-6)
  const sampleTs = [0.2, 0.5, 0.8]
  const verified: WorldSegment[] = []
  const f0 = fns[0]

  for (let i = 0; i < baseSegs.length; i++) {
    const s = baseSegs[i]
    let ok = true
    for (let k = 0; k < sampleTs.length && ok; k++) {
      const t = sampleTs[k]
      let x = s.x1 + t * (s.x2 - s.x1)
      let y = s.y1 + t * (s.y2 - s.y1)
      // 2-step Newton projection onto F_0(x, y) = 0
      for (let p = 0; p < 3; p++) {
        const v0 = f0(x, y)
        if (!Number.isFinite(v0)) {
          ok = false
          break
        }
        if (Math.abs(v0) <= strictTol * 0.1) break
        const gx = (f0(x + hProj, y) - f0(x - hProj, y)) / (2 * hProj)
        const gy = (f0(x, y + hProj) - f0(x, y - hProj)) / (2 * hProj)
        const g2 = gx * gx + gy * gy
        if (!Number.isFinite(g2) || g2 < 1e-16) break
        x -= (v0 * gx) / g2
        y -= (v0 * gy) / g2
      }
      if (!ok) break
      for (let e = 0; e < fns.length; e++) {
        const v = fns[e](x, y)
        if (!Number.isFinite(v) || Math.abs(v) > strictTol) {
          ok = false
          break
        }
      }
    }
    if (ok) verified.push(s)
  }

  // Filter out tiny clusters around high-multiplicity isolated roots (e.g. sin(x) = x):
  // a genuine continuous shared curve forms a connected run of meaningful length.
  if (verified.length < 5) return []
  const eps = cellDiag * 0.65
  const visited = new Uint8Array(verified.length)
  const kept: WorldSegment[] = []
  const minRunLen = Math.min(spanX, spanY) * 0.06

  for (let i = 0; i < verified.length; i++) {
    if (visited[i]) continue
    const comp: number[] = [i]
    visited[i] = 1
    let runLen = 0
    for (let q = 0; q < comp.length; q++) {
      const idx = comp[q]
      const a = verified[idx]
      runLen += Math.hypot(a.x2 - a.x1, a.y2 - a.y1)
      for (let j = 0; j < verified.length; j++) {
        if (visited[j]) continue
        const b = verified[j]
        if (
          Math.hypot(a.x1 - b.x1, a.y1 - b.y1) <= eps ||
          Math.hypot(a.x1 - b.x2, a.y1 - b.y2) <= eps ||
          Math.hypot(a.x2 - b.x1, a.y2 - b.y1) <= eps ||
          Math.hypot(a.x2 - b.x2, a.y2 - b.y2) <= eps
        ) {
          visited[j] = 1
          comp.push(j)
        }
      }
    }
    if (comp.length >= 5 && runLen >= minRunLen) {
      for (const idx of comp) kept.push(verified[idx])
    }
  }
  return kept
}

export interface SolveNonlinearOptions {
  paramValues?: Record<string, number>
  shouldCancel?: () => boolean
}

/**
 * Shared pure world-space nonlinear algebraic system solver.
 * Combines adaptive quadtree subdivision, marching-squares curve-crossing seeds,
 * damped Newton + Levenberg-Marquardt refinement, continuous shared-curve detection,
 * strict all-equation validation, deduplication, and unresolved-region reporting.
 */
export function solveNonlinearSystem(
  item: NonlinearSystemItem,
  bounds: WorldBounds,
  options: SolveNonlinearOptions = {},
): NonlinearSystemResult {
  const tStart =
    typeof performance !== "undefined" ? performance.now() : Date.now()
  const solver = resolveNonlinearSystemSolver(item.solver)
  const solverKey = buildNonlinearSystemSolverKey(
    item,
    bounds,
    options.paramValues,
  )

  const normalizedAll: NormalizedNonlinearEquation[] = []
  const equationErrors: Record<string, string> = {}
  const activeCompiled: CompiledNonlinearEquation[] = []

  for (const eq of item.equations) {
    const norm = normalizeNonlinearEquation(eq, options.paramValues)
    normalizedAll.push({
      id: norm.id,
      label: norm.label,
      rawExpr: norm.rawExpr,
      residualExpr: norm.residualExpr,
      lhsExpr: norm.lhsExpr,
      rhsExpr: norm.rhsExpr,
      tex: norm.tex,
      ok: norm.ok,
      error: norm.error,
    })
    if (!norm.ok && norm.error) {
      equationErrors[eq.id] = norm.error
    }
    if (eq.enabled && norm.ok && norm.evaluator) {
      activeCompiled.push(norm)
    }
  }

  const enabledCount = item.equations.filter((e) => e.enabled).length
  const warnings: string[] = []
  const baseDiag = (): NonlinearSystemDiagnostics => ({
    evaluatedCells: 0,
    subdividedCells: 0,
    candidateCount: 0,
    mergedDuplicates: 0,
    elapsedMs: Math.max(
      0,
      (typeof performance !== "undefined" ? performance.now() : Date.now()) - tStart,
    ),
    equationCount: item.equations.length,
    enabledCount,
    validCount: activeCompiled.length,
    coincidentCurveDetected: false,
    hitMaxSolutions: false,
    hitCellLimit: false,
    warnings,
    equationErrors,
  })

  if (enabledCount === 0) {
    return {
      systemId: item.id,
      solverKey,
      systemClass: "empty",
      status: "idle",
      searchBounds: bounds,
      solutions: [],
      continuousSegments: [],
      unresolvedBoxes: [],
      diagnostics: baseDiag(),
      normalizedEquations: normalizedAll,
    }
  }

  if (activeCompiled.length === 0) {
    warnings.push("No valid enabled equations to solve.")
    return {
      systemId: item.id,
      solverKey,
      systemClass: "invalid",
      status: "error",
      searchBounds: bounds,
      solutions: [],
      continuousSegments: [],
      unresolvedBoxes: [],
      diagnostics: baseDiag(),
      normalizedEquations: normalizedAll,
    }
  }

  if (activeCompiled.length < enabledCount) {
    warnings.push(
      `${enabledCount - activeCompiled.length} enabled equation(s) failed to parse and were skipped.`,
    )
  }

  const m = activeCompiled.length
  const systemClass: NonlinearSystemClass =
    m === 1 ? "underdetermined" : m === 2 ? "determined" : "overdetermined"
  const fns = activeCompiled.map((c) => c.evaluator!)
  const eqIds = activeCompiled.map((c) => c.id)
  const eqLabels = activeCompiled.map((c) => c.label)

  const spanX = bounds.xMax - bounds.xMin
  const spanY = bounds.yMax - bounds.yMin
  if (
    !Number.isFinite(spanX) ||
    !Number.isFinite(spanY) ||
    spanX <= 0 ||
    spanY <= 0
  ) {
    warnings.push("Search domain bounds are invalid.")
    return {
      systemId: item.id,
      solverKey,
      systemClass,
      status: "error",
      searchBounds: bounds,
      solutions: [],
      continuousSegments: [],
      unresolvedBoxes: [],
      diagnostics: baseDiag(),
      normalizedEquations: normalizedAll,
    }
  }

  const residualTol = Math.max(1e-12, Math.min(1e-1, solver.residualTol))
  const spatialTol = Math.max(1e-8, solver.spatialTol)
  const maxIterations = Math.max(4, Math.min(150, Math.round(solver.maxIterations)))
  const maxDepth = Math.max(1, Math.min(8, Math.round(solver.maxSubdivisionDepth)))
  const maxCells = Math.max(100, Math.min(8000, Math.round(solver.maxCells)))
  const maxSolutions = Math.max(1, Math.min(200, Math.round(solver.maxSolutions)))

  // Stage 1: Continuous / coincident shared-curve detection
  const continuousSegments = extractContinuousSolutions(fns, bounds, residualTol)
  const coincidentCurveDetected = m >= 2 && continuousSegments.length > 0

  // For m === 1, solution set is purely the zero-level curve (no isolated points)
  if (m === 1) {
    warnings.push(
      "Underdetermined system (1 equation in 2 unknowns): solution set is a 1D curve.",
    )
    const diag = baseDiag()
    diag.coincidentCurveDetected = continuousSegments.length > 0
    return {
      systemId: item.id,
      solverKey,
      systemClass,
      status: "complete",
      searchBounds: bounds,
      solutions: [],
      continuousSegments,
      unresolvedBoxes: [],
      diagnostics: diag,
      normalizedEquations: normalizedAll,
    }
  }

  // Stage 2: Adaptive quadtree subdivision & seeding
  interface QuadCell {
    x0: number
    y0: number
    x1: number
    y1: number
    depth: number
  }

  const rootCols = 14
  const rootRows = 12
  const dx0 = spanX / rootCols
  const dy0 = spanY / rootRows
  const queue: QuadCell[] = []
  for (let r = 0; r < rootRows; r++) {
    for (let c = 0; c < rootCols; c++) {
      queue.push({
        x0: bounds.xMin + c * dx0,
        y0: bounds.yMin + r * dy0,
        x1: bounds.xMin + (c + 1) * dx0,
        y1: bounds.yMin + (r + 1) * dy0,
        depth: 0,
      })
    }
  }

  const seeds: Array<{ x: number; y: number }> = []
  const unresolvedBoxes: UnresolvedRegionBox[] = []
  let evaluatedCells = 0
  let subdividedCells = 0
  let hitCellLimit = false
  const MAX_JUMP = 1e4
  const shouldCancel = options.shouldCancel

  const cellDiagRoot = Math.hypot(dx0, dy0)
  let qHead = 0

  while (qHead < queue.length) {
    if (shouldCancel?.()) {
      const diag = baseDiag()
      diag.evaluatedCells = evaluatedCells
      diag.subdividedCells = subdividedCells
      return {
        systemId: item.id,
        solverKey,
        systemClass,
        status: "idle",
        searchBounds: bounds,
        solutions: [],
        continuousSegments: [],
        unresolvedBoxes: [],
        diagnostics: diag,
        normalizedEquations: normalizedAll,
      }
    }

    const cell = queue[qHead++]
    evaluatedCells++
    const mx = 0.5 * (cell.x0 + cell.x1)
    const my = 0.5 * (cell.y0 + cell.y1)
    const cellDiag = Math.hypot(cell.x1 - cell.x0, cell.y1 - cell.y0)

    let allFinite = true
    let anyDiscontinuity = false
    let allMayHaveZero = true
    let maxNormSq = 0
    const corners: Array<[number, number, number, number]> = []
    let centerNormSq = 0

    for (let i = 0; i < fns.length; i++) {
      const f = fns[i]
      const v0 = f(cell.x0, cell.y0)
      const v1 = f(cell.x1, cell.y0)
      const v2 = f(cell.x1, cell.y1)
      const v3 = f(cell.x0, cell.y1)
      const vc = f(mx, my)
      corners.push([v0, v1, v2, v3])

      if (![v0, v1, v2, v3, vc].every(Number.isFinite)) {
        allFinite = false
        continue
      }

      const vMin = Math.min(v0, v1, v2, v3, vc)
      const vMax = Math.max(v0, v1, v2, v3, vc)
      const spread = vMax - vMin
      if (spread > MAX_JUMP) {
        anyDiscontinuity = true
      }

      const hasSign = vMin <= 0 && vMax >= 0
      const absMin = Math.min(
        Math.abs(v0),
        Math.abs(v1),
        Math.abs(v2),
        Math.abs(v3),
        Math.abs(vc),
      )
      // Lipschitz-style closeness margin scaled by cell spread so tangential/even roots stay active
      const closeMargin = Math.max(0.08 * spread, 0.04 * (cellDiag / Math.max(1e-9, cellDiagRoot)) + residualTol * 10)
      if (!hasSign && absMin > closeMargin) {
        allMayHaveZero = false
      }
      centerNormSq += vc * vc
      maxNormSq = Math.max(maxNormSq, Math.abs(vc))
    }

    if (!allFinite) {
      if (cell.depth >= Math.min(maxDepth, 2)) {
        if (unresolvedBoxes.length < 48) {
          unresolvedBoxes.push({
            xMin: cell.x0,
            xMax: cell.x1,
            yMin: cell.y0,
            yMax: cell.y1,
            reason: "non-finite",
          })
        }
      } else if (queue.length < maxCells) {
        subdividedCells++
        queue.push(
          { x0: cell.x0, y0: cell.y0, x1: mx, y1: my, depth: cell.depth + 1 },
          { x0: mx, y0: cell.y0, x1: cell.x1, y1: my, depth: cell.depth + 1 },
          { x0: cell.x0, y0: my, x1: mx, y1: cell.y1, depth: cell.depth + 1 },
          { x0: mx, y0: my, x1: cell.x1, y1: cell.y1, depth: cell.depth + 1 },
        )
      } else {
        hitCellLimit = true
      }
      continue
    }

    if (!allMayHaveZero && !(solver.includeNearMinima && Math.sqrt(centerNormSq) < 0.75)) {
      continue
    }

    // Subdivide promising cells when budget allows
    const shouldSubdivide =
      cell.depth < Math.min(maxDepth, 4) && (anyDiscontinuity || allMayHaveZero)
    if (shouldSubdivide && queue.length + 4 <= maxCells) {
      // Only push deeper than depth 1 if cell actually shows crossing/closeness
      const minCenter = Math.sqrt(centerNormSq)
      if (cell.depth < 1 || anyDiscontinuity || minCenter < 2.5 || m >= 2) {
        subdividedCells++
        queue.push(
          { x0: cell.x0, y0: cell.y0, x1: mx, y1: my, depth: cell.depth + 1 },
          { x0: mx, y0: cell.y0, x1: cell.x1, y1: my, depth: cell.depth + 1 },
          { x0: cell.x0, y0: my, x1: mx, y1: cell.y1, depth: cell.depth + 1 },
          { x0: mx, y0: my, x1: cell.x1, y1: cell.y1, depth: cell.depth + 1 },
        )
        continue
      }
    } else if (shouldSubdivide && queue.length + 4 > maxCells) {
      hitCellLimit = true
      if (unresolvedBoxes.length < 48 && anyDiscontinuity) {
        unresolvedBoxes.push({
          xMin: cell.x0,
          xMax: cell.x1,
          yMin: cell.y0,
          yMax: cell.y1,
          reason: "cell-limit",
        })
      }
    }

    if (anyDiscontinuity && unresolvedBoxes.length < 48) {
      unresolvedBoxes.push({
        xMin: cell.x0,
        xMax: cell.x1,
        yMin: cell.y0,
        yMax: cell.y1,
        reason: "discontinuity",
      })
      continue
    }

    // Leaf cell: extract pairwise marching-squares intersections as seeds
    const eqSegs: WorldSegment[][] = []
    for (let i = 0; i < Math.min(fns.length, 4); i++) {
      const [v0, v1, v2, v3] = corners[i]
      eqSegs.push(extractCellZeroSegments(cell.x0, cell.y0, cell.x1, cell.y1, v0, v1, v2, v3))
    }

    let addedIntersectionSeed = false
    for (let a = 0; a < eqSegs.length; a++) {
      for (let b = a + 1; b < eqSegs.length; b++) {
        for (const sa of eqSegs[a]) {
          for (const sb of eqSegs[b]) {
            const hit = segmentIntersection(sa, sb)
            if (hit && insideBounds(hit.x, hit.y, bounds)) {
              seeds.push(hit)
              addedIntersectionSeed = true
            }
          }
        }
      }
    }

    // Always seed cell center for tangential/even-multiplicity/overdetermined checks
    if (!addedIntersectionSeed || maxNormSq < 0.25) {
      seeds.push({ x: mx, y: my })
    }
  }

  // Stage 3: Refinement, strict all-equation validation & deduplication
  const padX = spanX * 0.08
  const padY = spanY * 0.08
  const paddedBounds: WorldBounds = {
    xMin: bounds.xMin - padX,
    xMax: bounds.xMax + padX,
    yMin: bounds.yMin - padY,
    yMax: bounds.yMax + padY,
  }

  const mergeRadius = Math.max(spatialTol, Math.hypot(spanX, spanY) * 1e-4)
  const continuousSuppressRadius = Math.hypot(spanX / 88, spanY / 68) * 0.85

  const accepted: NonlinearSolutionEntry[] = []
  let mergedDuplicates = 0
  let hitMaxSolutions = false

  for (let sIdx = 0; sIdx < seeds.length; sIdx++) {
    if (shouldCancel?.()) break
    const seed = seeds[sIdx]
    const refined = refineCandidate(
      fns,
      seed.x,
      seed.y,
      paddedBounds,
      residualTol,
      maxIterations,
    )
    if (!refined) continue
    if (!insideBounds(refined.x, refined.y, bounds)) continue

    const isExact = refined.maxAbsResidual <= residualTol
    const isNearMin =
      !isExact &&
      solver.includeNearMinima &&
      refined.residualNorm <= Math.max(0.5, residualTol * 1e5)
    if (!isExact && !isNearMin) continue

    // Suppress isolated marker spam lying directly on a verified continuous shared curve
    if (isExact && coincidentCurveDetected) {
      let onCurve = false
      for (let c = 0; c < continuousSegments.length; c++) {
        if (
          pointToSegmentDistance(refined.x, refined.y, continuousSegments[c]) <=
          continuousSuppressRadius
        ) {
          onCurve = true
          break
        }
      }
      if (onCurve) continue
    }

    // Deduplicate against already accepted solutions, keeping the tighter residual
    let dupIdx = -1
    for (let k = 0; k < accepted.length; k++) {
      if (Math.hypot(accepted[k].x - refined.x, accepted[k].y - refined.y) <= mergeRadius) {
        dupIdx = k
        break
      }
    }
    if (dupIdx !== -1) {
      mergedDuplicates++
      if (refined.maxAbsResidual < accepted[dupIdx].maxAbsResidual) {
        accepted[dupIdx] = {
          ...accepted[dupIdx],
          x: refined.x,
          y: refined.y,
          residuals: refined.residuals,
          residualNorm: refined.residualNorm,
          maxAbsResidual: refined.maxAbsResidual,
          jacobian: refined.jacobian,
          determinant: refined.determinant,
          singularValues: refined.singularValues,
          conditionNumber: refined.conditionNumber,
          iterations: refined.iterations,
          method: refined.method,
          converged: isExact,
          classification: classifySolution(refined, residualTol),
        }
      }
      continue
    }

    if (accepted.length >= maxSolutions) {
      hitMaxSolutions = true
      break
    }

    accepted.push({
      id: `${item.id}-sol-${accepted.length + 1}`,
      x: refined.x,
      y: refined.y,
      residuals: refined.residuals,
      equationIds: eqIds,
      equationLabels: eqLabels,
      residualNorm: refined.residualNorm,
      maxAbsResidual: refined.maxAbsResidual,
      jacobian: refined.jacobian,
      determinant: refined.determinant,
      singularValues: refined.singularValues,
      conditionNumber: refined.conditionNumber,
      iterations: refined.iterations,
      method: refined.method,
      converged: isExact,
      classification: classifySolution(refined, residualTol),
    })
  }

  // Final residual-ordered deduplication pass prevents greedy center-drift
  // (e.g. a tangential root accepted as ±eps before exact 0 replaces one side).
  accepted.sort((a, b) => a.maxAbsResidual - b.maxAbsResidual)
  const deduped: NonlinearSolutionEntry[] = []
  for (const cand of accepted) {
    if (
      deduped.some(
        (d) => Math.hypot(d.x - cand.x, d.y - cand.y) <= mergeRadius * 1.15,
      )
    ) {
      mergedDuplicates++
      continue
    }
    deduped.push(cand)
  }
  accepted.length = 0
  for (const d of deduped) accepted.push(d)

  // Deterministic ordering by x, then y, with exact zeros prioritized before near-minima
  accepted.sort((a, b) => {
    const ae = a.classification === "near-minimum" ? 1 : 0
    const be = b.classification === "near-minimum" ? 1 : 0
    if (ae !== be) return ae - be
    if (Math.abs(a.x - b.x) > Math.max(1e-4, spatialTol)) return a.x - b.x
    return a.y - b.y
  })

  // Re-index deterministic IDs after sorting
  for (let i = 0; i < accepted.length; i++) {
    accepted[i].id = `${item.id}-sol-${i + 1}`
  }

  if (hitCellLimit) {
    warnings.push(
      `Subdivision reached cell budget (${maxCells}); some regions may be unresolved.`,
    )
  }
  if (hitMaxSolutions) {
    warnings.push(
      `Reached solution cap (${maxSolutions}); narrow the search box or increase limit.`,
    )
  }
  if (unresolvedBoxes.length > 0 && !hitCellLimit) {
    warnings.push(
      `${unresolvedBoxes.length} unresolved or discontinuous region(s) detected in search bounds.`,
    )
  }
  if (coincidentCurveDetected) {
    warnings.push(
      "Coincident or shared curve solution detected (infinitely many solutions along highlighted curve).",
    )
  }

  const status: NonlinearSolverStatus =
    hitCellLimit || hitMaxSolutions || unresolvedBoxes.length > 0
      ? "partial"
      : "complete"

  const diag = baseDiag()
  diag.evaluatedCells = evaluatedCells
  diag.subdividedCells = subdividedCells
  diag.candidateCount = seeds.length
  diag.mergedDuplicates = mergedDuplicates
  diag.coincidentCurveDetected = coincidentCurveDetected
  diag.hitMaxSolutions = hitMaxSolutions
  diag.hitCellLimit = hitCellLimit

  return {
    systemId: item.id,
    solverKey,
    systemClass,
    status,
    searchBounds: bounds,
    solutions: accepted,
    continuousSegments,
    unresolvedBoxes,
    diagnostics: diag,
    normalizedEquations: normalizedAll,
  }
}

/**
 * Evaluates zero-level implicit curves for all visible valid equations in a system.
 */
export function buildNonlinearSystemCurveSets(
  item: NonlinearSystemItem,
  bounds: WorldBounds,
  paramValues?: Record<string, number>,
  cols = 132,
  rows = 96,
): NonlinearEquationCurveSet[] {
  if (!item.visible) return []
  const out: NonlinearEquationCurveSet[] = []
  for (const eq of item.equations) {
    if (!eq.visible) continue
    const compiled = normalizeNonlinearEquation(eq, paramValues)
    if (!compiled.ok || !compiled.evaluator) continue
    const segs = buildNullclineSegments(compiled.evaluator, bounds, cols, rows)
    out.push({
      equationId: eq.id,
      color: eq.color,
      lineStyle: eq.lineStyle,
      lineWidth: eq.lineWidth,
      segments: segs,
    })
  }
  return out
}

/**
 * Combined residual norm evaluator R(x, y) = sqrt(sum F_i(x, y)^2) for heatmaps/contours.
 */
export function buildCombinedResidualEvaluator(
  item: NonlinearSystemItem,
  paramValues?: Record<string, number>,
  logScale = true,
): Scalar2DEvaluator | null {
  const fns: Scalar2DEvaluator[] = []
  for (const eq of item.equations) {
    if (!eq.enabled) continue
    const compiled = normalizeNonlinearEquation(eq, paramValues)
    if (compiled.ok && compiled.evaluator) fns.push(compiled.evaluator)
  }
  if (fns.length === 0) return null
  return (x: number, y: number) => {
    let sumSq = 0
    for (let i = 0; i < fns.length; i++) {
      const v = fns[i](x, y)
      if (!Number.isFinite(v)) return Number.NaN
      sumSq += v * v
    }
    const r = Math.sqrt(sumSq)
    return logScale ? Math.log10(1 + r) : r
  }
}

export function buildCombinedResidualGpuExpr(
  item: NonlinearSystemItem,
  logScale = true,
): string | null {
  const exprs: string[] = []
  for (const eq of item.equations) {
    if (!eq.enabled) continue
    const split = splitImplicitEquation(eq.rawExpr)
    if (split.error || !split.lhs) continue
    const res = split.rhs === null ? `(${split.lhs})` : `((${split.lhs}) - (${split.rhs}))`
    exprs.push(`(${res})^2`)
  }
  if (exprs.length === 0) return null
  const rExpr = `sqrt(${exprs.join(" + ")})`
  return logScale ? `log10(1 + ${rExpr})` : rExpr
}

export function dashPeriodForEquationLineStyle(style: EquationLineStyle): number {
  if (style === "dashed") return 10
  if (style === "dotted") return 3
  return 0
}

export function formatSolutionCoord(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return "—"
  const c = Math.abs(v) < 1e-10 ? 0 : v
  if (c === 0) return "0"
  if (Math.abs(c) >= 1e4 || Math.abs(c) < 1e-3) return c.toExponential(2)
  return Number(c.toFixed(digits)).toString()
}

export function formatScientific(v: number | null, digits = 2): string {
  if (v === null || !Number.isFinite(v)) return "—"
  if (Math.abs(v) < 1e-15) return "0"
  if (Math.abs(v) >= 1e3 || Math.abs(v) < 1e-2) return v.toExponential(digits)
  return v.toFixed(Math.min(6, digits + 2))
}

export function solutionGlyph(cls: NonlinearSolutionClassification): string {
  switch (cls) {
    case "isolated":
      return "●"
    case "singular":
      return "◆"
    case "tangential":
      return "◆"
    case "near-minimum":
      return "△"
  }
}

export function solutionClassificationLabel(
  cls: NonlinearSolutionClassification,
): string {
  switch (cls) {
    case "isolated":
      return "Isolated zero"
    case "singular":
      return "Singular / ill-conditioned"
    case "tangential":
      return "Tangential zero"
    case "near-minimum":
      return "Near-minimum (approx.)"
  }
}

/**
 * Screen-space hit testing for isolated solution markers under arbitrary pan,
 * zoom, and nonuniform axis scaling.
 */
export function hitTestNonlinearSolution(
  sx: number,
  sy: number,
  systems: NonlinearSystemItem[],
  resultsById: Map<string, NonlinearSystemResult>,
  transform: ViewTransform,
  hitRadiusPx = NONLINEAR_SOLUTION_HIT_RADIUS_PX,
): NonlinearSolutionHit | null {
  let best: NonlinearSolutionHit | null = null
  for (const sys of systems) {
    if (!sys.visible) continue
    const vis = resolveNonlinearSystemVisualization(sys.visualization)
    if (!vis.showSolutionMarkers) continue
    const res = resultsById.get(sys.id)
    if (!res || res.solutions.length === 0) continue
    for (const sol of res.solutions) {
      const p = worldToScreen(sol.x, sol.y, transform)
      const dist = Math.hypot(sx - p.x, sy - p.y)
      if (dist <= hitRadiusPx && (!best || dist < best.distancePx)) {
        best = {
          systemId: sys.id,
          solutionId: sol.id,
          solution: sol,
          screenX: p.x,
          screenY: p.y,
          distancePx: dist,
          systemName: sys.name,
          highlightColor: vis.highlightColor,
        }
      }
    }
  }
  return best
}

/**
 * Builds world-space strokes, markers, and labels for a nonlinear equation system.
 * Both GPU and SVG renderers consume this exact shared geometry and project it
 * into screen coordinates using the active ViewTransform.
 */
export function buildNonlinearSystemScenePrimitives(
  item: NonlinearSystemItem,
  result: NonlinearSystemResult | undefined,
  curveSets: NonlinearEquationCurveSet[],
  options: {
    hoveredSolutionId: string | null
    pinnedSolutionId: string | null
    labelBg: RGBA
    labelText: RGBA
    isDark: boolean
  },
): NonlinearScenePrimitives {
  const strokes: StrokeSegmentInstance[] = []
  const markers: CircleMarkerInstance[] = []
  const labels: TextCallout[] = []
  if (!item.visible) return { strokes, markers, labels }

  const vis = resolveNonlinearSystemVisualization(item.visualization)
  const hiColor = hexToRgba(vis.highlightColor, 0.96)
  const hiGlow = hexToRgba(vis.highlightColor, options.isDark ? 0.35 : 0.25)

  // 1. Individual equation zero-level curves
  for (const set of curveSets) {
    const col = hexToRgba(set.color, 0.92)
    const halfW = Math.max(0.6, set.lineWidth * 0.5)
    const dash = dashPeriodForEquationLineStyle(set.lineStyle)
    for (let i = 0; i < set.segments.length; i++) {
      const s = set.segments[i]
      strokes.push({
        x1: s.x1,
        y1: s.y1,
        x2: s.x2,
        y2: s.y2,
        halfWidth: halfW,
        color: col,
        dashPeriod: dash > 0 ? dash : undefined,
      })
    }
  }

  // 2. Highlighted continuous / shared solution curves (opt-in)
  if (vis.showSharedCurves && result && result.continuousSegments.length > 0) {
    const halfGlow = Math.max(2.5, vis.sharedCurveWidth * 1.1)
    const halfCore = Math.max(1.4, vis.sharedCurveWidth * 0.5)
    for (let i = 0; i < result.continuousSegments.length; i++) {
      const s = result.continuousSegments[i]
      strokes.push({
        x1: s.x1,
        y1: s.y1,
        x2: s.x2,
        y2: s.y2,
        halfWidth: halfGlow,
        color: hiGlow,
      })
      strokes.push({
        x1: s.x1,
        y1: s.y1,
        x2: s.x2,
        y2: s.y2,
        halfWidth: halfCore,
        color: hiColor,
      })
    }
  }

  // 3. Solution markers (default ON) & coordinate labels (opt-in)
  if (vis.showSolutionMarkers && result && result.solutions.length > 0) {
    const white: RGBA = [1, 1, 1, 0.98]
    const darkInk: RGBA = [0.09, 0.09, 0.11, 0.95]
    const strokeContrast = options.isDark ? darkInk : white
    const baseR = Math.max(3.5, Math.min(12, vis.markerSize))

    for (const sol of result.solutions) {
      const isHovered = options.hoveredSolutionId === sol.id
      const isPinned = options.pinnedSolutionId === sol.id
      const isNearMin = sol.classification === "near-minimum"
      const isDeg =
        sol.classification === "singular" || sol.classification === "tangential"

      const fill: RGBA = isNearMin
        ? options.isDark
          ? [0.11, 0.1, 0.09, 0.9]
          : [0.99, 0.99, 0.98, 0.95]
        : isDeg
          ? hexToRgba("#d97706", 0.98)
          : hiColor
      const ring: RGBA = isNearMin ? hexToRgba("#dc2626", 0.95) : strokeContrast

      // Outer halo for pinned / hovered solution
      if (isPinned || isHovered) {
        markers.push({
          cx: sol.x,
          cy: sol.y,
          radius: baseR + (isPinned ? 5 : 3.5),
          fill: isPinned
            ? hexToRgba(vis.highlightColor, 0.22)
            : hexToRgba(vis.highlightColor, 0.14),
          stroke: isPinned ? hiColor : hexToRgba(vis.highlightColor, 0.72),
          strokeWidth: isPinned ? 2 : 1.4,
          shape: 0,
        })
      }

      markers.push({
        cx: sol.x,
        cy: sol.y,
        radius: isHovered || isPinned ? baseR + 1.2 : baseR,
        fill,
        stroke: ring,
        strokeWidth: isNearMin ? 2.0 : 1.6,
        // 0 = circle (isolated), 1 = diamond (singular/tangential), 2 = up triangle (near-minimum)
        shape: isNearMin ? 2 : isDeg ? 1 : 0,
      })

      if (vis.showCoordinateLabels) {
        const prefix = isNearMin ? "△ " : isDeg ? "◆ " : ""
        labels.push({
          text: `${prefix}(${formatSolutionCoord(sol.x)}, ${formatSolutionCoord(sol.y)})`,
          x: sol.x,
          y: sol.y,
          alignX: "left",
          alignY: "bottom",
          color: options.labelText,
          bg: options.labelBg,
          fontSizePx: 11,
        })
      }
    }
  }

  return { strokes, markers, labels }
}

/**
 * Projects world-space NonlinearScenePrimitives into screen-pixel coordinates
 * matching PlotSceneData in Gpu2dPlotApp.
 */
export function projectNonlinearPrimitivesToScreen(
  prims: NonlinearScenePrimitives,
  transform: ViewTransform,
): NonlinearScenePrimitives {
  return {
    strokes: prims.strokes.map((s) => {
      const p1 = worldToScreen(s.x1, s.y1, transform)
      const p2 = worldToScreen(s.x2, s.y2, transform)
      return { ...s, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y }
    }),
    markers: prims.markers.map((m) => {
      const p = worldToScreen(m.cx, m.cy, transform)
      return { ...m, cx: p.x, cy: p.y }
    }),
    labels: prims.labels.map((l) => {
      const p = worldToScreen(l.x, l.y, transform)
      return { ...l, x: p.x + 8, y: p.y - 6 }
    }),
  }
}
