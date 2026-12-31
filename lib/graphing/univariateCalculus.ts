import { compile, derivative, gamma, parse, type MathNode } from "mathjs"
import { compileRealFunction, type ScalarEvaluator } from "./mathEngine"
import type {
  OperatorLineStyle,
  UnivariateCalculusOperatorItem,
} from "./types"

export const MIN_OPERATOR_ORDER = 0.05
export const MAX_OPERATOR_ORDER = 12
const INTEGER_ORDER_EPS = 1e-8
const MAX_SYMBOLIC_DERIV_TEXT_LEN = 12000
const MAX_CACHE_ENTRIES = 6144

export const DEFAULT_OPERATOR_COLORS = [
  "#7c3aed", // violet
  "#0891b2", // teal
  "#d97706", // amber
  "#059669", // emerald
  "#dc2626", // crimson
  "#2563eb", // cobalt
]

export interface BasePointDerivativeReadout {
  order: number
  value: number | null
}

export interface CompiledUnivariateOperator {
  ok: boolean
  evaluator: ScalarEvaluator | null
  label: string
  shortLabel: string
  tex: string
  isInteger: boolean
  effectiveDirection: "left" | "right" | "both" | "full"
  basePointValues: BasePointDerivativeReadout[]
  usedSymbolic: boolean
  error: string | null
  warning: string | null
}

export function isIntegerOrder(order: number): boolean {
  return (
    Number.isFinite(order) &&
    order > 0 &&
    Math.abs(order - Math.round(order)) < INTEGER_ORDER_EPS
  )
}

export function clampOperatorOrder(order: number): number {
  if (!Number.isFinite(order)) return 1
  return Math.max(MIN_OPERATOR_ORDER, Math.min(MAX_OPERATOR_ORDER, order))
}

export function resizeIntegrationConstants(
  constants: number[] | undefined,
  order: number,
): number[] {
  const prev = Array.isArray(constants) ? constants : []
  if (!isIntegerOrder(order)) return prev
  const m = Math.max(1, Math.min(MAX_OPERATOR_ORDER, Math.round(order)))
  const out: number[] = []
  for (let k = 0; k < m; k++) {
    const v = prev[k]
    out.push(typeof v === "number" && Number.isFinite(v) ? v : 0)
  }
  return out
}

export function makeDefaultUnivariateOperator(
  id: string,
  colorIndex = 0,
  existingCount = 0,
): UnivariateCalculusOperatorItem {
  const order = existingCount === 0 ? 2 : 0.5
  return {
    id,
    kind: "derivative",
    order,
    framework: "caputo",
    basePoint: 0,
    direction: "left",
    constants: [0, 0],
    color: DEFAULT_OPERATOR_COLORS[colorIndex % DEFAULT_OPERATOR_COLORS.length],
    visible: true,
    lineStyle: "dashed",
    lineWidth: 1.75,
  }
}

export function operatorLineDashPeriod(style: OperatorLineStyle): number | undefined {
  if (style === "dashed") return 10
  if (style === "dotted") return 4
  return undefined
}

export function operatorLineSvgDashArray(style: OperatorLineStyle): string | undefined {
  if (style === "dashed") return "6 4"
  if (style === "dotted") return "2 3"
  return undefined
}

export function formatOperatorOrder(order: number): string {
  if (!Number.isFinite(order)) return "?"
  if (isIntegerOrder(order)) return String(Math.round(order))
  return String(Number(order.toFixed(4)))
}

function formatBaseCompact(a: number): string {
  if (!Number.isFinite(a)) return "?"
  return String(Number(a.toFixed(3)))
}

export function formatOperatorLabel(
  fnName: string,
  op: UnivariateCalculusOperatorItem,
): { label: string; shortLabel: string; tex: string } {
  const ord = formatOperatorOrder(op.order)
  const intOrd = isIntegerOrder(op.order)
  const aStr = formatBaseCompact(op.basePoint)

  if (op.kind === "derivative") {
    if (intOrd) {
      return {
        label: `D^${ord} ${fnName}(x)`,
        shortLabel: `D^${ord} ${fnName}`,
        tex: `D^{${ord}}\\,${fnName}(x)`,
      }
    }
    const prefix = op.framework === "caputo" ? "ᶜD" : "ᴿᴸD"
    const texPrefix = op.framework === "caputo" ? "{}^{C}D" : "{}^{RL}D"
    const dirSub = op.direction === "right" ? `${aStr}^-` : aStr
    return {
      label: `${prefix}^${ord} ${fnName}(x) [a=${dirSub}]`,
      shortLabel: `${prefix}^${ord} ${fnName}`,
      tex:
        op.direction === "right"
          ? `${texPrefix}_{x,\\,${aStr}}^{${ord}}\\,${fnName}(x)`
          : `${texPrefix}_{${aStr}}^{${ord}}\\,${fnName}(x)`,
    }
  }

  const dirNote =
    intOrd && op.direction === "both"
      ? `a=${aStr}`
      : op.direction === "right"
        ? `a=${aStr}^-`
        : `a=${aStr}`
  return {
    label: `I^${ord} ${fnName}(x) [${dirNote}]`,
    shortLabel: `I^${ord} ${fnName}`,
    tex:
      op.direction === "right"
        ? `I_{x,\\,${aStr}}^{${ord}}\\,${fnName}(x)`
        : `I_{${aStr}}^{${ord}}\\,${fnName}(x)`,
  }
}

export function buildUnivariateOperatorKey(
  expression: string,
  fnName: string,
  op: UnivariateCalculusOperatorItem,
  paramScope?: Record<string, number>,
): string {
  const paramStr = paramScope
    ? Object.keys(paramScope)
        .sort()
        .map((k) => `${k}=${paramScope[k]}`)
        .join(",")
    : ""
  return JSON.stringify({
    e: expression,
    fn: fnName,
    p: paramStr,
    k: op.kind,
    o: op.order,
    fw: op.framework,
    a: op.basePoint,
    d: op.direction,
    c: op.constants,
  })
}

function toFiniteReal(val: unknown): number {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : Number.NaN
  }
  if (typeof val === "bigint") {
    const n = Number(val)
    return Number.isFinite(n) ? n : Number.NaN
  }
  if (val && typeof val === "object") {
    const maybeComplex = val as { re?: number; im?: number }
    if (
      typeof maybeComplex.re === "number" &&
      typeof maybeComplex.im === "number"
    ) {
      if (Math.abs(maybeComplex.im) < 1e-9 && Number.isFinite(maybeComplex.re)) {
        return maybeComplex.re
      }
      return Number.NaN
    }
  }
  return Number.NaN
}

function factorial(k: number): number {
  let acc = 1
  for (let i = 2; i <= k; i++) acc *= i
  return acc
}

function safeGamma(x: number): number {
  if (!Number.isFinite(x)) return Number.NaN
  if (x <= 0 && Math.abs(x - Math.round(x)) < 1e-12) return Number.NaN
  try {
    const g = gamma(x)
    return typeof g === "number" && Number.isFinite(g) ? g : Number.NaN
  } catch {
    return Number.NaN
  }
}

/**
 * 16-point Gauss-Legendre nodes & weights on [-1, 1] (high precision).
 */
const GL16_NODES = [
  -0.9894009349916499, -0.9445750230732326, -0.8656312023878318,
  -0.755404408355003, -0.6178762444026438, -0.4580167776572274,
  -0.2816035507792589, -0.0950125098376374, 0.0950125098376374,
  0.2816035507792589, 0.4580167776572274, 0.6178762444026438,
  0.755404408355003, 0.8656312023878318, 0.9445750230732326,
  0.9894009349916499,
]

const GL16_WEIGHTS = [
  0.0271524594117541, 0.0622535239386479, 0.0951585116824928,
  0.1246289712555339, 0.1495959888165767, 0.1691565193950025,
  0.1826034150449236, 0.1894506104550685, 0.1894506104550685,
  0.1826034150449236, 0.1691565193950025, 0.1495959888165767,
  0.1246289712555339, 0.0951585116824928, 0.0622535239386479,
  0.0271524594117541,
]

/**
 * Compute Fornberg finite-difference weights for derivative order m at x0
 * over the provided distinct grid nodes.
 */
export function fornbergWeights(
  m: number,
  nodes: number[],
  x0 = 0,
): number[] {
  const n = nodes.length - 1
  const c: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  )
  c[0][0] = 1
  let c1 = 1
  for (let i = 1; i <= n; i++) {
    let c2 = 1
    const c4 = nodes[i] - x0
    const jMax = Math.min(i, m)
    for (let j = 0; j < i; j++) {
      const c3 = nodes[i] - nodes[j]
      c2 *= c3
      if (j === i - 1) {
        for (let k = jMax; k >= 1; k--) {
          c[i][k] = (c1 * (k * c[i - 1][k - 1] - (nodes[i - 1] - x0) * c[i - 1][k])) / c2
        }
        c[i][0] = (-c1 * (nodes[i - 1] - x0) * c[i - 1][0]) / c2
      }
      for (let k = jMax; k >= 1; k--) {
        c[j][k] = (c4 * c[j][k] - k * c[j][k - 1]) / c3
      }
      c[j][0] = (c4 * c[j][0]) / c3
    }
    c1 = c2
  }
  return c.map((row) => row[m])
}

/**
 * Precompute centered symmetric Fornberg stencil weights for derivative order m.
 */
function buildCenteredStencil(order: number): {
  offsets: number[]
  weights: number[]
  hBase: number
} {
  if (order === 0) {
    return { offsets: [0], weights: [1], hBase: 1e-4 }
  }
  const halfRadius = Math.min(8, Math.floor((order + 1) / 2) + 2)
  const offsets: number[] = []
  for (let k = -halfRadius; k <= halfRadius; k++) offsets.push(k)
  const weights = fornbergWeights(order, offsets, 0)
  // Step size balancing truncation O(h^4) vs roundoff O(eps/h^order)
  const hBase = Math.min(0.18, Math.max(2e-4, 2.5 * Math.pow(1e-15, 1 / (order + 4))))
  return { offsets, weights, hBase }
}

/**
 * Build one-sided Fornberg stencil weights on nodes [0, 1, ..., r] for evaluating
 * derivative right at a boundary from the interior (sign = +1 for right of a, -1 for left of a).
 */
function buildOneSidedStencil(order: number, sign: 1 | -1): {
  offsets: number[]
  weights: number[]
  hBase: number
} {
  if (order === 0) {
    return { offsets: [0], weights: [1], hBase: 1e-4 }
  }
  const count = Math.min(12, order + 3)
  const offsets: number[] = []
  for (let k = 0; k <= count; k++) offsets.push(k * sign)
  const weights = fornbergWeights(order, offsets, 0)
  const hBase = Math.min(0.18, Math.max(3e-4, 3 * Math.pow(1e-15, 1 / (order + 3))))
  return { offsets, weights, hBase }
}

function evalFiniteDiffWithGuard(
  fn: ScalarEvaluator,
  x: number,
  order: number,
  stencil: { offsets: number[]; weights: number[]; hBase: number },
): number {
  if (order === 0) return fn(x)
  const h = stencil.hBase * Math.max(1, Math.abs(x) * 0.25)
  const invHp = 1 / Math.pow(h, order)

  let sum = 0
  let maxAbsVal = 0
  const vals: number[] = []
  for (let i = 0; i < stencil.offsets.length; i++) {
    const sample = fn(x + stencil.offsets[i] * h)
    if (!Number.isFinite(sample)) return Number.NaN
    vals.push(sample)
    maxAbsVal = Math.max(maxAbsVal, Math.abs(sample))
    sum += stencil.weights[i] * sample
  }

  // Catch jump discontinuities / poles across adjacent stencil samples
  for (let i = 1; i < vals.length; i++) {
    const diff = Math.abs(vals[i] - vals[i - 1])
    if (diff > Math.max(1e2, h * 1e5, maxAbsVal * 1.95) && maxAbsVal > 20) {
      return Number.NaN
    }
  }

  const val1 = sum * invHp
  if (!Number.isFinite(val1) || Math.abs(val1) > 1e8) return Number.NaN

  // Stability check with widened step
  const h2 = h * 1.45
  const invHp2 = 1 / Math.pow(h2, order)
  let sum2 = 0
  for (let i = 0; i < stencil.offsets.length; i++) {
    const sample = fn(x + stencil.offsets[i] * h2)
    if (!Number.isFinite(sample)) return Number.NaN
    sum2 += stencil.weights[i] * sample
  }
  const val2 = sum2 * invHp2
  if (!Number.isFinite(val2)) return Number.NaN

  // Reject wild numerical blowups / jumps where wider stencil disagrees sharply at high magnitude
  const mag = Math.max(1, Math.abs(val1), Math.abs(val2))
  if (order >= 1 && Math.abs(val1 - val2) / mag > (order <= 2 ? 0.35 : 0.65)) {
    if (Math.abs(val1) > 25 || Math.abs(val2) > 25) {
      return Number.NaN
    }
  }
  return val1
}

function buildSymbolicDerivativeEvaluators(
  expression: string,
  maxOrder: number,
  paramValues?: Record<string, number>,
): Array<ScalarEvaluator | null> {
  const result: Array<ScalarEvaluator | null> = []
  const base = compileRealFunction(expression, paramValues)
  result.push(base.ok && base.evaluator ? base.evaluator : null)
  if (!base.ok || !base.evaluator || maxOrder <= 0) return result

  try {
    let node: MathNode = parse(expression.trim())
    for (let k = 1; k <= maxOrder; k++) {
      node = derivative(node, "x")
      const exprText = node.toString()
      if (!exprText || exprText.length > MAX_SYMBOLIC_DERIV_TEXT_LEN) {
        break
      }
      const compiled = compile(exprText)
      const scope: Record<string, number> = { ...(paramValues ?? {}), x: 0 }
      const evalK: ScalarEvaluator = (x: number) => {
        scope.x = x
        try {
          return toFiniteReal(compiled.evaluate(scope))
        } catch {
          return Number.NaN
        }
      }
      result.push(evalK)
    }
  } catch {
    // Non-symbolic functions (abs, floor, piecewise) stop symbolic chain cleanly
  }

  return result
}

function makeBoundedCacheEvaluator(fn: ScalarEvaluator): ScalarEvaluator {
  const cache = new Map<number, number>()
  return (x: number) => {
    if (!Number.isFinite(x)) return Number.NaN
    // Quantize slightly only below sub-ULP noise so identical points hit cache
    const key = Object.is(x, -0) ? 0 : x
    const hit = cache.get(key)
    if (hit !== undefined) return hit
    const val = fn(x)
    if (cache.size >= MAX_CACHE_ENTRIES) {
      cache.clear()
    }
    cache.set(key, val)
    return val
  }
}

/**
 * Composite 16-point Gauss-Legendre integral over [0, 1] with pole/domain guards.
 */
function integrateUnitIntervalGL16(
  integrand: (u: number) => number,
  subIntervals = 4,
): number {
  let total = 0
  let prevVal = Number.NaN
  let prevU = Number.NaN
  const invM = 1 / subIntervals
  for (let sub = 0; sub < subIntervals; sub++) {
    const a = sub * invM
    const b = (sub + 1) * invM
    if (sub > 0) {
      // Probe interior sub-interval boundary so symmetric poles at midpoints (e.g. t=0 on [-1,1]) are caught
      const bnd = integrand(a)
      if (!Number.isFinite(bnd)) return Number.NaN
    }
    const mid = 0.5 * (a + b)
    const half = 0.5 * (b - a)
    let subSum = 0
    for (let i = 0; i < GL16_NODES.length; i++) {
      const u = mid + half * GL16_NODES[i]
      const v = integrand(u)
      if (!Number.isFinite(v)) return Number.NaN
      // Catch non-integrable poles (e.g. 1/(x - p)): opposite signs with sharp spike
      if (Number.isFinite(prevVal) && prevVal * v < 0) {
        const jump = Math.abs(v - prevVal)
        const du = Math.abs(u - prevU)
        if (du > 0 && jump > 40 && jump / du > 2000) {
          // Verify whether midpoint grows larger in magnitude (pole) vs crosses zero (smooth)
          const uMid = 0.5 * (prevU + u)
          const vMid = integrand(uMid)
          if (
            !Number.isFinite(vMid) ||
            Math.abs(vMid) > Math.max(Math.abs(prevVal), Math.abs(v)) * 1.2
          ) {
            return Number.NaN
          }
        }
      }
      prevVal = v
      prevU = u
      subSum += GL16_WEIGHTS[i] * v
    }
    total += half * subSum
  }
  return Number.isFinite(total) ? total : Number.NaN
}

/**
 * Evaluate Riemann-Liouville fractional integral of order alpha > 0:
 *   Left (x > a): (1/Gamma(alpha)) * int_a^x (x - t)^(alpha - 1) f(t) dt
 *               = ((x - a)^alpha / Gamma(alpha + 1)) * int_0^1 f(x - (x - a)*u^(1/alpha)) du
 *   Right (x < a): ((a - x)^alpha / Gamma(alpha + 1)) * int_0^1 f(x + (a - x)*u^(1/alpha)) du
 */
function evalRiemannLiouvilleIntegral(
  f: ScalarEvaluator,
  x: number,
  a: number,
  alpha: number,
  dir: "left" | "right",
  subIntervals = 5,
): number {
  const diff = x - a
  if (dir === "left" && diff < -1e-12) return Number.NaN
  if (dir === "right" && diff > 1e-12) return Number.NaN
  const dist = Math.abs(diff)
  if (dist <= 1e-13) {
    // Verify f is defined near a
    const probe = f(a + (dir === "left" ? 1e-9 : -1e-9))
    const atA = f(a)
    return Number.isFinite(atA) || Number.isFinite(probe) ? 0 : Number.NaN
  }

  const gAlphaPlus1 = safeGamma(alpha + 1)
  if (!Number.isFinite(gAlphaPlus1) || gAlphaPlus1 === 0) return Number.NaN
  const prefactor = Math.pow(dist, alpha) / gAlphaPlus1
  if (!Number.isFinite(prefactor)) return Number.NaN

  const invAlpha = 1 / alpha
  const integral = integrateUnitIntervalGL16((u) => {
    const t = x - diff * Math.pow(u, invAlpha)
    return f(t)
  }, subIntervals)
  if (!Number.isFinite(integral)) return Number.NaN
  return prefactor * integral
}

/**
 * Evaluate integer antiderivative of order m >= 1 anchored at basePoint a:
 *   I_a^m f(x) = ((x - a)^m / (m - 1)!) * int_0^1 (1 - s)^(m - 1) f(a + (x - a)*s) ds
 *                + sum_{k=0}^{m-1} c_k * (x - a)^k / k!
 */
function evalIntegerAntiderivative(
  f: ScalarEvaluator,
  x: number,
  a: number,
  m: number,
  constants: number[],
  direction: "left" | "right" | "both",
): number {
  const diff = x - a
  if (direction === "left" && diff < -1e-12) return Number.NaN
  if (direction === "right" && diff > 1e-12) return Number.NaN

  // Taylor constant polynomial
  let poly = 0
  let powDiff = 1
  let fact = 1
  for (let k = 0; k < m; k++) {
    const ck = Number.isFinite(constants[k]) ? constants[k] : 0
    if (k > 0) {
      powDiff *= diff
      fact *= k
    }
    poly += (ck * powDiff) / fact
  }

  if (Math.abs(diff) <= 1e-13) {
    const atA = f(a)
    const pPlus = f(a + 1e-9)
    const pMinus = f(a - 1e-9)
    if (!Number.isFinite(atA) && !Number.isFinite(pPlus) && !Number.isFinite(pMinus)) {
      return Number.NaN
    }
    return poly
  }

  const subIntervals = Math.min(12, Math.max(4, Math.ceil(Math.abs(diff) / 2)))
  const integral = integrateUnitIntervalGL16((s) => {
    const t = a + diff * s
    const ft = f(t)
    if (!Number.isFinite(ft)) return Number.NaN
    const weight = m === 1 ? 1 : Math.pow(1 - s, m - 1)
    return weight * ft
  }, subIntervals)

  if (!Number.isFinite(integral)) return Number.NaN
  const cauchy = (Math.pow(diff, m) / factorial(m - 1)) * integral
  const total = cauchy + poly
  return Number.isFinite(total) ? total : Number.NaN
}

/**
 * Compile a univariate higher-order or fractional calculus operator D^n f(x) or I^n f(x)
 * with consistent symbolic/numerical differentiation, singularity-free quadrature,
 * Taylor integration constants, and base-point / domain diagnostics.
 */
export function compileUnivariateOperator(
  expression: string,
  fnName: string,
  op: UnivariateCalculusOperatorItem,
  paramValues?: Record<string, number>,
): CompiledUnivariateOperator {
  const { label, shortLabel, tex } = formatOperatorLabel(fnName, op)

  const baseCompiled = compileRealFunction(expression, paramValues)
  if (!baseCompiled.ok || !baseCompiled.evaluator) {
    return {
      ok: false,
      evaluator: null,
      label,
      shortLabel,
      tex,
      isInteger: isIntegerOrder(op.order),
      effectiveDirection: "full",
      basePointValues: [],
      usedSymbolic: false,
      error: baseCompiled.error ?? "Base function expression is invalid",
      warning: null,
    }
  }

  const baseFn = baseCompiled.evaluator
  if (!Number.isFinite(op.order) || op.order <= 0 || op.order > MAX_OPERATOR_ORDER) {
    return {
      ok: false,
      evaluator: null,
      label,
      shortLabel,
      tex,
      isInteger: false,
      effectiveDirection: "full",
      basePointValues: [],
      usedSymbolic: false,
      error: `Order n must be between ${MIN_OPERATOR_ORDER} and ${MAX_OPERATOR_ORDER}`,
      warning: null,
    }
  }

  const intOrder = isIntegerOrder(op.order)
  const m = intOrder ? Math.round(op.order) : Math.ceil(op.order)

  if ((op.kind === "integral" || !intOrder) && !Number.isFinite(op.basePoint)) {
    return {
      ok: false,
      evaluator: null,
      label,
      shortLabel,
      tex,
      isInteger: intOrder,
      effectiveDirection: op.direction,
      basePointValues: [],
      usedSymbolic: false,
      error: "Base point a must be a finite real number",
      warning: null,
    }
  }

  const a = op.basePoint
  const dir: "left" | "right" = op.direction === "right" ? "right" : "left"

  // Symbolic chain up to order m (for derivatives or base-point boundary derivatives)
  const symChain =
    op.kind === "derivative"
      ? buildSymbolicDerivativeEvaluators(expression, m, paramValues)
      : [baseFn]

  // Build kth derivative evaluator (symbolic when available, else Fornberg stencil on baseFn)
  const centeredStencils = new Map<
    number,
    { offsets: number[]; weights: number[]; hBase: number }
  >()
  const getDerivEvaluator = (order: number): { evalFn: ScalarEvaluator; symbolic: boolean } => {
    const sym = symChain[order]
    if (sym) {
      // Guard symbolic derivative against domain/base discontinuities
      return {
        evalFn: (x: number) => {
          const baseVal = baseFn(x)
          if (!Number.isFinite(baseVal)) return Number.NaN
          return sym(x)
        },
        symbolic: true,
      }
    }
    let stencil = centeredStencils.get(order)
    if (!stencil) {
      stencil = buildCenteredStencil(order)
      centeredStencils.set(order, stencil)
    }
    return {
      evalFn: (x: number) => evalFiniteDiffWithGuard(baseFn, x, order, stencil!),
      symbolic: false,
    }
  }

  // Case 1: Integer-order Differentiation D^m f(x)
  if (op.kind === "derivative" && intOrder) {
    const { evalFn, symbolic } = getDerivEvaluator(m)
    const cached = makeBoundedCacheEvaluator(evalFn)
    return {
      ok: true,
      evaluator: cached,
      label,
      shortLabel,
      tex,
      isInteger: true,
      effectiveDirection: "full",
      basePointValues: [],
      usedSymbolic: symbolic,
      error: null,
      warning: symbolic
        ? null
        : "Using centered finite-difference stencil (expression lacks closed-form symbolic derivative)",
    }
  }

  // Case 2: Integer-order Indefinite Antiderivative I^m f(x) with Taylor constants
  if (op.kind === "integral" && intOrder) {
    const intDir: "left" | "right" | "both" =
      op.direction === "left" || op.direction === "right" ? op.direction : "both"
    const constants = resizeIntegrationConstants(op.constants, m)
    const probeDelta = intDir === "right" ? -1e-4 : 1e-4
    const baseValid =
      Number.isFinite(baseFn(a)) ||
      Number.isFinite(baseFn(a + probeDelta)) ||
      (intDir === "both" && Number.isFinite(baseFn(a - probeDelta)))

    const evalFn: ScalarEvaluator = (x: number) =>
      evalIntegerAntiderivative(baseFn, x, a, m, constants, intDir)

    return {
      ok: true,
      evaluator: makeBoundedCacheEvaluator(evalFn),
      label,
      shortLabel,
      tex,
      isInteger: true,
      effectiveDirection: intDir,
      basePointValues: constants.map((c, k) => ({ order: k, value: c })),
      usedSymbolic: false,
      error: null,
      warning: baseValid
        ? null
        : `Base point a = ${formatBaseCompact(a)} lies outside the domain of ${fnName}(x)`,
    }
  }

  // Case 3: Fractional-order Riemann-Liouville Integral I^alpha f(x)
  if (op.kind === "integral" && !intOrder) {
    const probeDelta = dir === "right" ? -1e-4 : 1e-4
    const baseValid =
      Number.isFinite(baseFn(a)) || Number.isFinite(baseFn(a + probeDelta))
    const alpha = op.order
    const evalFn: ScalarEvaluator = (x: number) =>
      evalRiemannLiouvilleIntegral(baseFn, x, a, alpha, dir, 6)

    return {
      ok: true,
      evaluator: makeBoundedCacheEvaluator(evalFn),
      label,
      shortLabel,
      tex,
      isInteger: false,
      effectiveDirection: dir,
      basePointValues: [],
      usedSymbolic: false,
      error: null,
      warning: baseValid
        ? null
        : `Base point a = ${formatBaseCompact(a)} lies outside the directional domain of ${fnName}(x)`,
    }
  }

  // Case 4: Fractional-order Differentiation D^alpha f(x) (Caputo or Riemann-Liouville)
  const alpha = op.order
  const beta = m - alpha // strictly in (0, 1)
  const signDir: 1 | -1 = dir === "right" ? -1 : 1
  const dirSignDeriv = dir === "right" && m % 2 === 1 ? -1 : 1

  const { evalFn: dmEval, symbolic: dmSymbolic } = getDerivEvaluator(m)

  // Compute f^(k)(a) for k = 0..m-1 (needed for Riemann-Liouville and base diagnostics)
  const basePointValues: BasePointDerivativeReadout[] = []
  let allBaseDerivsValid = true
  for (let k = 0; k < m; k++) {
    let val = Number.NaN
    const symK = symChain[k]
    if (symK) {
      val = symK(a)
    }
    if (!Number.isFinite(val)) {
      // Try one-sided stencil from inside the active domain
      const oneSided = buildOneSidedStencil(k, signDir)
      val = evalFiniteDiffWithGuard(baseFn, a, k, oneSided)
      // Fallback: if one-sided at exact a hits boundary, nudge slightly inside
      if (!Number.isFinite(val) && k === 0) {
        const nudged = baseFn(a + signDir * 1e-9)
        if (Number.isFinite(nudged)) val = nudged
      }
    }
    if (!Number.isFinite(val)) {
      allBaseDerivsValid = false
      basePointValues.push({ order: k, value: null })
    } else {
      basePointValues.push({ order: k, value: val })
    }
  }

  // Caputo evaluation: (sigma^m) * I_a^(m - alpha) f^(m)(x)
  const evalCaputo: ScalarEvaluator = (x: number) => {
    const raw = evalRiemannLiouvilleIntegral(dmEval, x, a, beta, dir, 6)
    if (!Number.isFinite(raw)) return Number.NaN
    return dirSignDeriv * raw
  }

  // Fallback for Riemann-Liouville when f^(k)(a) or f^(m) has boundary singularity:
  // Direct m-th derivative of G(x) = I_a^beta f(x) via one-sided/centered stencil
  const fallbackStencil = buildCenteredStencil(m)
  const fallbackOneSided = buildOneSidedStencil(m, signDir)
  const rlIntFn: ScalarEvaluator = (x: number) =>
    evalRiemannLiouvilleIntegral(baseFn, x, a, beta, dir, 6)

  const evalRlFallback: ScalarEvaluator = (x: number) => {
    const dist = Math.abs(x - a)
    if (dir === "left" && x - a <= 1e-9) return Number.NaN
    if (dir === "right" && x - a >= -1e-9) return Number.NaN
    const hTest = fallbackStencil.hBase * Math.max(1, Math.abs(x) * 0.25)
    const maxRadius = Math.max(...fallbackStencil.offsets.map(Math.abs))
    const raw =
      dist > hTest * (maxRadius + 1.5)
        ? evalFiniteDiffWithGuard(rlIntFn, x, m, fallbackStencil)
        : evalFiniteDiffWithGuard(rlIntFn, x, m, fallbackOneSided)
    if (!Number.isFinite(raw)) return Number.NaN
    return dirSignDeriv * raw
  }

  let evalFn: ScalarEvaluator
  let warning: string | null = null

  if (op.framework === "caputo") {
    const probeInterior = dmEval(a + signDir * 1e-3)
    if (!Number.isFinite(probeInterior)) {
      warning = `f^(${m})(x) is undefined near base point a = ${formatBaseCompact(a)} on ${dir === "right" ? "x < a" : "x > a"}`
    } else if (!dmSymbolic) {
      warning = "Using numerical higher-order derivative inside Caputo integral"
    }
    evalFn = evalCaputo
  } else {
    // Riemann-Liouville
    if (allBaseDerivsValid) {
      evalFn = (x: number) => {
        const diff = x - a
        if (dir === "left" && diff < -1e-12) return Number.NaN
        if (dir === "right" && diff > 1e-12) return Number.NaN
        const dist = Math.abs(diff)
        if (dist <= 1e-11) {
          // If any boundary derivative f^(k)(a) != 0 with k - alpha < 0, (x-a)^(k-alpha) -> infinity
          const hasNonZero = basePointValues.some(
            (bp) => bp.value !== null && Math.abs(bp.value) > 1e-9 && bp.order - alpha < 0,
          )
          return hasNonZero ? Number.NaN : 0
        }

        const caputoPart = evalCaputo(x)
        if (!Number.isFinite(caputoPart)) {
          // If Caputo integrand hits an endpoint singularity (e.g. sqrt(x) at a=0), try direct RL fallback
          return evalRlFallback(x)
        }

        let boundarySum = 0
        for (let k = 0; k < m; k++) {
          const fk = basePointValues[k]?.value ?? 0
          if (Math.abs(fk) === 0) continue
          const g = safeGamma(k - alpha + 1)
          if (!Number.isFinite(g) || g === 0) return Number.NaN
          const dirSignK = dir === "right" && k % 2 === 1 ? -1 : 1
          const term = ((dirSignK * fk) / g) * Math.pow(dist, k - alpha)
          if (!Number.isFinite(term)) return Number.NaN
          boundarySum += term
        }
        const total = boundarySum + caputoPart
        return Number.isFinite(total) ? total : Number.NaN
      }
      if (!dmSymbolic) {
        warning = "Using numerical differentiation in Riemann–Liouville formula"
      }
    } else {
      const probeBase = baseFn(a + signDir * 1e-3)
      warning = Number.isFinite(probeBase)
        ? `Using direct fractional-integral differentiation (f^(${m - 1}) unavailable at a = ${formatBaseCompact(a)})`
        : `Base point a = ${formatBaseCompact(a)} lies outside the directional domain of ${fnName}(x)`
      evalFn = evalRlFallback
    }
  }

  return {
    ok: true,
    evaluator: makeBoundedCacheEvaluator(evalFn),
    label,
    shortLabel,
    tex,
    isInteger: false,
    effectiveDirection: dir,
    basePointValues,
    usedSymbolic: dmSymbolic,
    error: null,
    warning,
  }
}
