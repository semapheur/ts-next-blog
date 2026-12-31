import { compile, derivative, gamma, parse, type MathNode } from "mathjs";
import { compileRealFunction, type ScalarEvaluator } from "./mathEngine";
import type {
  OperatorLineStyle,
  UnivariateCalculusOperatorItem,
  UnivariateOrderMode,
} from "./types";

export const MIN_OPERATOR_ORDER = 0.05;
export const MAX_OPERATOR_ORDER = 12;
const INTEGER_ORDER_EPS = 1e-8;
const MAX_SYMBOLIC_DERIV_TEXT_LEN = 320;
const MAX_SYMBOLIC_ORDER = 4;
const MAX_SYMBOLIC_TIME_MS = 45;
const MAX_CACHE_ENTRIES = 6144;

export const DEFAULT_OPERATOR_COLORS = [
  "#7c3aed", // violet
  "#0891b2", // teal
  "#d97706", // amber
  "#059669", // emerald
  "#dc2626", // crimson
  "#2563eb", // cobalt
];

export const OPERATOR_COMPUTE_LIMITS = {
  pass1Points: 76,
  pass2Points: 340,
  maxTotalPoints: 720,
  pass1SubIntervals: 2,
  pass2SubIntervals: 6,
  maxAdaptivePasses: 2,
  maxEvaluationsPerJob: 960,
  maxJobWallMs: 1800,
  quantizeEps: 1e-9,
  maxCachedSpecs: 24,
  maxCachedPointsPerSpec: 8192,
} as const;

export type OperatorComputeStatus =
  "idle" | "computing" | "progressive" | "complete" | "error";

export type OperatorComputeBackend =
  "worker-f64" | "webgpu-compute" | "sync-f64";

export interface OperatorCompileOptions {
  /** Number of 16-pt Gauss-Legendre sub-intervals on [0, 1] (default 6). */
  subIntervals?: number;
}

export interface BasePointDerivativeReadout {
  order: number;
  value: number | null;
}

export interface CompiledUnivariateOperator {
  ok: boolean;
  evaluator: ScalarEvaluator | null;
  label: string;
  shortLabel: string;
  tex: string;
  isInteger: boolean;
  effectiveDirection: "left" | "right" | "both" | "full";
  basePointValues: BasePointDerivativeReadout[];
  usedSymbolic: boolean;
  error: string | null;
  warning: string | null;
  status?: OperatorComputeStatus;
  progress?: number;
  backend?: OperatorComputeBackend;
  isPartial?: boolean;
}

export function isIntegerOrder(order: number): boolean {
  return (
    Number.isFinite(order) &&
    order > 0 &&
    Math.abs(order - Math.round(order)) < INTEGER_ORDER_EPS
  );
}

export function clampOperatorOrder(order: number): number {
  if (!Number.isFinite(order)) return 1;
  return Math.max(MIN_OPERATOR_ORDER, Math.min(MAX_OPERATOR_ORDER, order));
}

export function clampIntegerOperatorOrder(order: number): number {
  if (!Number.isFinite(order)) return 1;
  return Math.max(1, Math.min(MAX_OPERATOR_ORDER, Math.round(order)));
}

export function resolveOperatorOrderMode(
  op: Pick<UnivariateCalculusOperatorItem, "orderMode" | "order">,
): UnivariateOrderMode {
  if (op.orderMode === "integer" || op.orderMode === "fractional") {
    return op.orderMode;
  }
  return isIntegerOrder(op.order) ? "integer" : "fractional";
}

export function resizeIntegrationConstants(
  constants: number[] | undefined,
  order: number,
): number[] {
  const prev = Array.isArray(constants) ? constants : [];
  if (!isIntegerOrder(order)) return prev;
  const m = Math.max(1, Math.min(MAX_OPERATOR_ORDER, Math.round(order)));
  const out: number[] = [];
  for (let k = 0; k < m; k++) {
    const v = prev[k];
    out.push(typeof v === "number" && Number.isFinite(v) ? v : 0);
  }
  return out;
}

export function makeDefaultUnivariateOperator(
  id: string,
  colorIndex = 0,
  existingCount = 0,
): UnivariateCalculusOperatorItem {
  const order = clampIntegerOperatorOrder(existingCount + 1);
  return {
    id,
    kind: "derivative",
    orderMode: "integer",
    order,
    framework: "caputo",
    basePoint: 0,
    direction: "left",
    constants: resizeIntegrationConstants([], order),
    color: DEFAULT_OPERATOR_COLORS[colorIndex % DEFAULT_OPERATOR_COLORS.length],
    visible: true,
    lineStyle: "dashed",
    lineWidth: 1.75,
  };
}

export function operatorLineDashPeriod(
  style: OperatorLineStyle,
): number | undefined {
  if (style === "dashed") return 10;
  if (style === "dotted") return 4;
  return undefined;
}

export function operatorLineSvgDashArray(
  style: OperatorLineStyle,
): string | undefined {
  if (style === "dashed") return "6 4";
  if (style === "dotted") return "2 3";
  return undefined;
}

export function formatOperatorOrder(order: number): string {
  if (!Number.isFinite(order)) return "?";
  if (isIntegerOrder(order)) return String(Math.round(order));
  return String(Number(order.toFixed(4)));
}

function formatBaseCompact(a: number): string {
  if (!Number.isFinite(a)) return "?";
  return String(Number(a.toFixed(3)));
}

export function formatOperatorLabel(
  fnName: string,
  op: UnivariateCalculusOperatorItem,
): { label: string; shortLabel: string; tex: string } {
  const ord = formatOperatorOrder(op.order);
  const intOrd = isIntegerOrder(op.order);
  const aStr = formatBaseCompact(op.basePoint);

  if (op.kind === "derivative") {
    if (intOrd) {
      return {
        label: `D^${ord} ${fnName}(x)`,
        shortLabel: `D^${ord} ${fnName}`,
        tex: `D^{${ord}}\\,${fnName}(x)`,
      };
    }
    const prefix = op.framework === "caputo" ? "ᶜD" : "ᴿᴸD";
    const texPrefix = op.framework === "caputo" ? "{}^{C}D" : "{}^{RL}D";
    const dirSub = op.direction === "right" ? `${aStr}^-` : aStr;
    return {
      label: `${prefix}^${ord} ${fnName}(x) [a=${dirSub}]`,
      shortLabel: `${prefix}^${ord} ${fnName}`,
      tex:
        op.direction === "right"
          ? `${texPrefix}_{x,\\,${aStr}}^{${ord}}\\,${fnName}(x)`
          : `${texPrefix}_{${aStr}}^{${ord}}\\,${fnName}(x)`,
    };
  }

  const dirNote =
    intOrd && op.direction === "both"
      ? `a=${aStr}`
      : op.direction === "right"
        ? `a=${aStr}^-`
        : `a=${aStr}`;
  return {
    label: `I^${ord} ${fnName}(x) [${dirNote}]`,
    shortLabel: `I^${ord} ${fnName}`,
    tex:
      op.direction === "right"
        ? `I_{x,\\,${aStr}}^{${ord}}\\,${fnName}(x)`
        : `I_{${aStr}}^{${ord}}\\,${fnName}(x)`,
  };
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
    : "";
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
  });
}

function toFiniteReal(val: unknown): number {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : Number.NaN;
  }
  if (typeof val === "bigint") {
    const n = Number(val);
    return Number.isFinite(n) ? n : Number.NaN;
  }
  if (val && typeof val === "object") {
    const maybeComplex = val as { re?: number; im?: number };
    if (
      typeof maybeComplex.re === "number" &&
      typeof maybeComplex.im === "number"
    ) {
      if (
        Math.abs(maybeComplex.im) < 1e-9 &&
        Number.isFinite(maybeComplex.re)
      ) {
        return maybeComplex.re;
      }
      return Number.NaN;
    }
  }
  return Number.NaN;
}

function factorial(k: number): number {
  let acc = 1;
  for (let i = 2; i <= k; i++) acc *= i;
  return acc;
}

function safeGamma(x: number): number {
  if (!Number.isFinite(x)) return Number.NaN;
  if (x <= 0 && Math.abs(x - Math.round(x)) < 1e-12) return Number.NaN;
  try {
    const g = gamma(x);
    return typeof g === "number" && Number.isFinite(g) ? g : Number.NaN;
  } catch {
    return Number.NaN;
  }
}

/**
 * 16-point Gauss-Legendre nodes & weights on [-1, 1] (high precision).
 */
const GL16_NODES = [
  -0.9894009349916499, -0.9445750230732326, -0.8656312023878318,
  -0.755404408355003, -0.6178762444026438, -0.4580167776572274,
  -0.2816035507792589, -0.0950125098376374, 0.0950125098376374,
  0.2816035507792589, 0.4580167776572274, 0.6178762444026438, 0.755404408355003,
  0.8656312023878318, 0.9445750230732326, 0.9894009349916499,
];

const GL16_WEIGHTS = [
  0.0271524594117541, 0.0622535239386479, 0.0951585116824928,
  0.1246289712555339, 0.1495959888165767, 0.1691565193950025,
  0.1826034150449236, 0.1894506104550685, 0.1894506104550685,
  0.1826034150449236, 0.1691565193950025, 0.1495959888165767,
  0.1246289712555339, 0.0951585116824928, 0.0622535239386479,
  0.0271524594117541,
];

/**
 * Compute Fornberg finite-difference weights for derivative order m at x0
 * over the provided distinct grid nodes.
 */
export function fornbergWeights(m: number, nodes: number[], x0 = 0): number[] {
  const n = nodes.length - 1;
  const c: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  c[0][0] = 1;
  let c1 = 1;
  for (let i = 1; i <= n; i++) {
    let c2 = 1;
    const c4 = nodes[i] - x0;
    const jMax = Math.min(i, m);
    for (let j = 0; j < i; j++) {
      const c3 = nodes[i] - nodes[j];
      c2 *= c3;
      if (j === i - 1) {
        for (let k = jMax; k >= 1; k--) {
          c[i][k] =
            (c1 * (k * c[i - 1][k - 1] - (nodes[i - 1] - x0) * c[i - 1][k])) /
            c2;
        }
        c[i][0] = (-c1 * (nodes[i - 1] - x0) * c[i - 1][0]) / c2;
      }
      for (let k = jMax; k >= 1; k--) {
        c[j][k] = (c4 * c[j][k] - k * c[j][k - 1]) / c3;
      }
      c[j][0] = (c4 * c[j][0]) / c3;
    }
    c1 = c2;
  }
  return c.map((row) => row[m]);
}

/**
 * Precompute centered symmetric Fornberg stencil weights for derivative order m.
 */
function buildCenteredStencil(order: number): {
  offsets: number[];
  weights: number[];
  hBase: number;
} {
  if (order === 0) {
    return { offsets: [0], weights: [1], hBase: 1e-4 };
  }
  const halfRadius = Math.min(8, Math.floor((order + 1) / 2) + 2);
  const offsets: number[] = [];
  for (let k = -halfRadius; k <= halfRadius; k++) offsets.push(k);
  const weights = fornbergWeights(order, offsets, 0);
  // Step size balancing truncation O(h^4) vs roundoff O(eps/h^order)
  const hBase = Math.min(
    0.18,
    Math.max(2e-4, 2.5 * Math.pow(1e-15, 1 / (order + 4))),
  );
  return { offsets, weights, hBase };
}

/**
 * Build one-sided Fornberg stencil weights on nodes [0, 1, ..., r] for evaluating
 * derivative right at a boundary from the interior (sign = +1 for right of a, -1 for left of a).
 */
function buildOneSidedStencil(
  order: number,
  sign: 1 | -1,
): {
  offsets: number[];
  weights: number[];
  hBase: number;
} {
  if (order === 0) {
    return { offsets: [0], weights: [1], hBase: 1e-4 };
  }
  const count = Math.min(12, order + 3);
  const offsets: number[] = [];
  for (let k = 0; k <= count; k++) offsets.push(k * sign);
  const weights = fornbergWeights(order, offsets, 0);
  const hBase = Math.min(
    0.18,
    Math.max(3e-4, 3 * Math.pow(1e-15, 1 / (order + 3))),
  );
  return { offsets, weights, hBase };
}

function evalFiniteDiffWithGuard(
  fn: ScalarEvaluator,
  x: number,
  order: number,
  stencil: { offsets: number[]; weights: number[]; hBase: number },
): number {
  if (order === 0) return fn(x);
  const h = stencil.hBase * Math.max(1, Math.abs(x) * 0.25);
  const invHp = 1 / Math.pow(h, order);

  let sum = 0;
  let maxAbsVal = 0;
  const vals: number[] = [];
  for (let i = 0; i < stencil.offsets.length; i++) {
    const sample = fn(x + stencil.offsets[i] * h);
    if (!Number.isFinite(sample)) return Number.NaN;
    vals.push(sample);
    maxAbsVal = Math.max(maxAbsVal, Math.abs(sample));
    sum += stencil.weights[i] * sample;
  }

  // Catch jump discontinuities / poles across adjacent stencil samples
  for (let i = 1; i < vals.length; i++) {
    const diff = Math.abs(vals[i] - vals[i - 1]);
    if (diff > Math.max(1e2, h * 1e5, maxAbsVal * 1.95) && maxAbsVal > 20) {
      return Number.NaN;
    }
  }

  const val1 = sum * invHp;
  if (!Number.isFinite(val1) || Math.abs(val1) > 1e8) return Number.NaN;

  // Stability check with widened step
  const h2 = h * 1.45;
  const invHp2 = 1 / Math.pow(h2, order);
  let sum2 = 0;
  for (let i = 0; i < stencil.offsets.length; i++) {
    const sample = fn(x + stencil.offsets[i] * h2);
    if (!Number.isFinite(sample)) return Number.NaN;
    sum2 += stencil.weights[i] * sample;
  }
  const val2 = sum2 * invHp2;
  if (!Number.isFinite(val2)) return Number.NaN;

  // Reject wild numerical blowups / jumps where wider stencil disagrees sharply at high magnitude
  const mag = Math.max(1, Math.abs(val1), Math.abs(val2));
  if (order >= 1 && Math.abs(val1 - val2) / mag > (order <= 2 ? 0.35 : 0.65)) {
    if (Math.abs(val1) > 25 || Math.abs(val2) > 25) {
      return Number.NaN;
    }
  }
  return val1;
}

function buildSymbolicDerivativeEvaluators(
  expression: string,
  maxOrder: number,
  paramValues?: Record<string, number>,
): Array<ScalarEvaluator | null> {
  const result: Array<ScalarEvaluator | null> = [];
  const base = compileRealFunction(expression, paramValues);
  result.push(base.ok && base.evaluator ? base.evaluator : null);
  const capOrder = Math.min(maxOrder, MAX_SYMBOLIC_ORDER);
  if (!base.ok || !base.evaluator || capOrder <= 0) return result;

  const tStart = performance.now();
  try {
    let node: MathNode = parse(expression.trim());
    for (let k = 1; k <= capOrder; k++) {
      if (performance.now() - tStart > MAX_SYMBOLIC_TIME_MS) {
        break;
      }
      node = derivative(node, "x");
      const exprText = node.toString();
      if (!exprText || exprText.length > MAX_SYMBOLIC_DERIV_TEXT_LEN) {
        break;
      }
      const compiled = compile(exprText);
      const scope: Record<string, number> = { ...(paramValues ?? {}), x: 0 };
      const evalK: ScalarEvaluator = (x: number) => {
        scope.x = x;
        try {
          return toFiniteReal(compiled.evaluate(scope));
        } catch {
          return Number.NaN;
        }
      };
      result.push(evalK);
    }
  } catch {
    // Non-symbolic functions (abs, floor, piecewise) stop symbolic chain cleanly
  }

  return result;
}

function makeBoundedCacheEvaluator(fn: ScalarEvaluator): ScalarEvaluator {
  const cache = new Map<number, number>();
  return (x: number) => {
    if (!Number.isFinite(x)) return Number.NaN;
    // Quantize slightly only below sub-ULP noise so identical points hit cache
    const key = Object.is(x, -0) ? 0 : x;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const val = fn(x);
    if (cache.size >= MAX_CACHE_ENTRIES) {
      cache.clear();
    }
    cache.set(key, val);
    return val;
  };
}

/**
 * Composite 16-point Gauss-Legendre integral over [0, 1] with pole/domain guards.
 */
function integrateUnitIntervalGL16(
  integrand: (u: number) => number,
  subIntervals = 4,
): number {
  let total = 0;
  let prevVal = Number.NaN;
  let prevU = Number.NaN;
  const invM = 1 / subIntervals;
  for (let sub = 0; sub < subIntervals; sub++) {
    const a = sub * invM;
    const b = (sub + 1) * invM;
    if (sub > 0) {
      // Probe interior sub-interval boundary so symmetric poles at midpoints (e.g. t=0 on [-1,1]) are caught
      const bnd = integrand(a);
      if (!Number.isFinite(bnd)) return Number.NaN;
    }
    const mid = 0.5 * (a + b);
    const half = 0.5 * (b - a);
    let subSum = 0;
    for (let i = 0; i < GL16_NODES.length; i++) {
      const u = mid + half * GL16_NODES[i];
      const v = integrand(u);
      if (!Number.isFinite(v)) return Number.NaN;
      // Catch non-integrable poles (e.g. 1/(x - p)): opposite signs with sharp spike
      if (Number.isFinite(prevVal) && prevVal * v < 0) {
        const jump = Math.abs(v - prevVal);
        const du = Math.abs(u - prevU);
        if (du > 0 && jump > 40 && jump / du > 2000) {
          // Verify whether midpoint grows larger in magnitude (pole) vs crosses zero (smooth)
          const uMid = 0.5 * (prevU + u);
          const vMid = integrand(uMid);
          if (
            !Number.isFinite(vMid) ||
            Math.abs(vMid) > Math.max(Math.abs(prevVal), Math.abs(v)) * 1.2
          ) {
            return Number.NaN;
          }
        }
      }
      prevVal = v;
      prevU = u;
      subSum += GL16_WEIGHTS[i] * v;
    }
    total += half * subSum;
  }
  return Number.isFinite(total) ? total : Number.NaN;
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
  const diff = x - a;
  if (dir === "left" && diff < -1e-12) return Number.NaN;
  if (dir === "right" && diff > 1e-12) return Number.NaN;
  const dist = Math.abs(diff);
  if (dist <= 1e-13) {
    // Verify f is defined near a
    const probe = f(a + (dir === "left" ? 1e-9 : -1e-9));
    const atA = f(a);
    return Number.isFinite(atA) || Number.isFinite(probe) ? 0 : Number.NaN;
  }

  const gAlphaPlus1 = safeGamma(alpha + 1);
  if (!Number.isFinite(gAlphaPlus1) || gAlphaPlus1 === 0) return Number.NaN;
  const prefactor = Math.pow(dist, alpha) / gAlphaPlus1;
  if (!Number.isFinite(prefactor)) return Number.NaN;

  const invAlpha = 1 / alpha;
  const integral = integrateUnitIntervalGL16((u) => {
    const t = x - diff * Math.pow(u, invAlpha);
    return f(t);
  }, subIntervals);
  if (!Number.isFinite(integral)) return Number.NaN;
  return prefactor * integral;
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
  const diff = x - a;
  if (direction === "left" && diff < -1e-12) return Number.NaN;
  if (direction === "right" && diff > 1e-12) return Number.NaN;

  // Taylor constant polynomial
  let poly = 0;
  let powDiff = 1;
  let fact = 1;
  for (let k = 0; k < m; k++) {
    const ck = Number.isFinite(constants[k]) ? constants[k] : 0;
    if (k > 0) {
      powDiff *= diff;
      fact *= k;
    }
    poly += (ck * powDiff) / fact;
  }

  if (Math.abs(diff) <= 1e-13) {
    const atA = f(a);
    const pPlus = f(a + 1e-9);
    const pMinus = f(a - 1e-9);
    if (
      !Number.isFinite(atA) &&
      !Number.isFinite(pPlus) &&
      !Number.isFinite(pMinus)
    ) {
      return Number.NaN;
    }
    return poly;
  }

  const subIntervals = Math.min(12, Math.max(4, Math.ceil(Math.abs(diff) / 2)));
  const integral = integrateUnitIntervalGL16((s) => {
    const t = a + diff * s;
    const ft = f(t);
    if (!Number.isFinite(ft)) return Number.NaN;
    const weight = m === 1 ? 1 : Math.pow(1 - s, m - 1);
    return weight * ft;
  }, subIntervals);

  if (!Number.isFinite(integral)) return Number.NaN;
  const cauchy = (Math.pow(diff, m) / factorial(m - 1)) * integral;
  const total = cauchy + poly;
  return Number.isFinite(total) ? total : Number.NaN;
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
  options?: OperatorCompileOptions,
): CompiledUnivariateOperator {
  const glSubIntervals = Math.max(
    1,
    Math.min(16, Math.round(options?.subIntervals ?? 6)),
  );
  const { label, shortLabel, tex } = formatOperatorLabel(fnName, op);

  const baseCompiled = compileRealFunction(expression, paramValues);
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
    };
  }

  const baseFn = baseCompiled.evaluator;
  if (
    !Number.isFinite(op.order) ||
    op.order <= 0 ||
    op.order > MAX_OPERATOR_ORDER
  ) {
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
    };
  }

  const intOrder = isIntegerOrder(op.order);
  const m = intOrder ? Math.round(op.order) : Math.ceil(op.order);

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
    };
  }

  const a = op.basePoint;
  const dir: "left" | "right" = op.direction === "right" ? "right" : "left";

  // Symbolic chain up to order m (for derivatives or base-point boundary derivatives)
  const symChain =
    op.kind === "derivative"
      ? buildSymbolicDerivativeEvaluators(expression, m, paramValues)
      : [baseFn];

  // Build kth derivative evaluator (exact symbolic when available, else residual Fornberg FD
  // applied on the highest available symbolic derivative f^(kSym) to keep accuracy high & avoid AST blowup)
  const centeredStencils = new Map<
    number,
    { offsets: number[]; weights: number[]; hBase: number }
  >();
  const guardedSymCache = new Map<number, ScalarEvaluator>();
  const getGuardedSym = (kSym: number): ScalarEvaluator => {
    let cached = guardedSymCache.get(kSym);
    if (cached) return cached;
    const sym = symChain[kSym];
    if (!sym || kSym === 0) {
      cached = makeBoundedCacheEvaluator(baseFn);
    } else {
      cached = makeBoundedCacheEvaluator((x: number) => {
        const baseVal = baseFn(x);
        if (!Number.isFinite(baseVal)) return Number.NaN;
        return sym(x);
      });
    }
    guardedSymCache.set(kSym, cached);
    return cached;
  };
  const getHighestSymbolicIndex = (targetOrder: number): number => {
    const cap = Math.min(targetOrder, symChain.length - 1);
    for (let k = cap; k >= 1; k--) {
      if (symChain[k]) return k;
    }
    return 0;
  };

  const getDerivEvaluator = (
    order: number,
  ): { evalFn: ScalarEvaluator; symbolic: boolean } => {
    const sym = symChain[order];
    if (sym) {
      return {
        evalFn: getGuardedSym(order),
        symbolic: true,
      };
    }
    const kSym = getHighestSymbolicIndex(order);
    const remOrder = order - kSym;
    const symBase = getGuardedSym(kSym);
    let stencil = centeredStencils.get(remOrder);
    if (!stencil) {
      stencil = buildCenteredStencil(remOrder);
      centeredStencils.set(remOrder, stencil);
    }
    return {
      evalFn: (x: number) =>
        evalFiniteDiffWithGuard(symBase, x, remOrder, stencil!),
      symbolic: false,
    };
  };

  // Case 1: Integer-order Differentiation D^m f(x)
  if (op.kind === "derivative" && intOrder) {
    const { evalFn, symbolic } = getDerivEvaluator(m);
    const cached = makeBoundedCacheEvaluator(evalFn);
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
    };
  }

  // Case 2: Integer-order Indefinite Antiderivative I^m f(x) with Taylor constants
  if (op.kind === "integral" && intOrder) {
    const intDir: "left" | "right" | "both" =
      op.direction === "left" || op.direction === "right"
        ? op.direction
        : "both";
    const constants = resizeIntegrationConstants(op.constants, m);
    const probeDelta = intDir === "right" ? -1e-4 : 1e-4;
    const baseValid =
      Number.isFinite(baseFn(a)) ||
      Number.isFinite(baseFn(a + probeDelta)) ||
      (intDir === "both" && Number.isFinite(baseFn(a - probeDelta)));

    const evalFn: ScalarEvaluator = (x: number) =>
      evalIntegerAntiderivative(baseFn, x, a, m, constants, intDir);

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
    };
  }

  // Case 3: Fractional-order Riemann-Liouville Integral I^alpha f(x)
  if (op.kind === "integral" && !intOrder) {
    const probeDelta = dir === "right" ? -1e-4 : 1e-4;
    const baseValid =
      Number.isFinite(baseFn(a)) || Number.isFinite(baseFn(a + probeDelta));
    const alpha = op.order;
    const evalFn: ScalarEvaluator = (x: number) =>
      evalRiemannLiouvilleIntegral(baseFn, x, a, alpha, dir, glSubIntervals);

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
    };
  }

  // Case 4: Fractional-order Differentiation D^alpha f(x) (Caputo or Riemann-Liouville)
  const alpha = op.order;
  const beta = m - alpha; // strictly in (0, 1)
  const signDir: 1 | -1 = dir === "right" ? -1 : 1;
  const dirSignDeriv = dir === "right" && m % 2 === 1 ? -1 : 1;

  const { evalFn: rawDmEval, symbolic: dmSymbolic } = getDerivEvaluator(m);
  const dmEval = dmSymbolic ? rawDmEval : makeBoundedCacheEvaluator(rawDmEval);

  // Compute f^(k)(a) for k = 0..m-1 (needed for Riemann-Liouville and base diagnostics)
  const basePointValues: BasePointDerivativeReadout[] = [];
  let allBaseDerivsValid = true;
  for (let k = 0; k < m; k++) {
    let val = Number.NaN;
    const symK = symChain[k];
    if (symK) {
      val =
        k === 0 ? baseFn(a) : Number.isFinite(baseFn(a)) ? symK(a) : Number.NaN;
    }
    if (!Number.isFinite(val)) {
      const kSym = getHighestSymbolicIndex(k);
      const remK = k - kSym;
      const symBase = getGuardedSym(kSym);
      const oneSided = buildOneSidedStencil(remK, signDir);
      val = evalFiniteDiffWithGuard(symBase, a, remK, oneSided);
      // Fallback: if one-sided at exact a hits boundary, nudge slightly inside
      if (!Number.isFinite(val) && k === 0) {
        const nudged = baseFn(a + signDir * 1e-9);
        if (Number.isFinite(nudged)) val = nudged;
      }
    }
    if (!Number.isFinite(val)) {
      allBaseDerivsValid = false;
      basePointValues.push({ order: k, value: null });
    } else {
      basePointValues.push({ order: k, value: val });
    }
  }

  // Caputo evaluation: (sigma^m) * I_a^(m - alpha) f^(m)(x)
  const evalCaputo: ScalarEvaluator = (x: number) => {
    const raw = evalRiemannLiouvilleIntegral(
      dmEval,
      x,
      a,
      beta,
      dir,
      glSubIntervals,
    );
    if (!Number.isFinite(raw)) return Number.NaN;
    return dirSignDeriv * raw;
  };

  // Fallback for Riemann-Liouville when f^(k)(a) or f^(m) has boundary singularity:
  // Direct m-th derivative of G(x) = I_a^beta f(x) via one-sided/centered stencil
  const fallbackStencil = buildCenteredStencil(m);
  const fallbackOneSided = buildOneSidedStencil(m, signDir);
  const fallbackSubs = m >= 3 ? Math.min(glSubIntervals, 3) : glSubIntervals;
  const rlIntFn: ScalarEvaluator = makeBoundedCacheEvaluator((x: number) =>
    evalRiemannLiouvilleIntegral(baseFn, x, a, beta, dir, fallbackSubs),
  );

  const evalRlFallback: ScalarEvaluator = (x: number) => {
    const dist = Math.abs(x - a);
    if (dir === "left" && x - a <= 1e-9) return Number.NaN;
    if (dir === "right" && x - a >= -1e-9) return Number.NaN;
    const hTest = fallbackStencil.hBase * Math.max(1, Math.abs(x) * 0.25);
    const maxRadius = Math.max(...fallbackStencil.offsets.map(Math.abs));
    const raw =
      dist > hTest * (maxRadius + 1.5)
        ? evalFiniteDiffWithGuard(rlIntFn, x, m, fallbackStencil)
        : evalFiniteDiffWithGuard(rlIntFn, x, m, fallbackOneSided);
    if (!Number.isFinite(raw)) return Number.NaN;
    return dirSignDeriv * raw;
  };

  let evalFn: ScalarEvaluator;
  let warning: string | null = null;

  if (op.framework === "caputo") {
    const probeInterior = dmEval(a + signDir * 1e-3);
    if (!Number.isFinite(probeInterior)) {
      warning = `f^(${m})(x) is undefined near base point a = ${formatBaseCompact(a)} on ${dir === "right" ? "x < a" : "x > a"}`;
    } else if (!dmSymbolic) {
      warning =
        "Using numerical higher-order derivative inside Caputo integral";
    }
    evalFn = evalCaputo;
  } else {
    // Riemann-Liouville
    if (allBaseDerivsValid) {
      evalFn = (x: number) => {
        const diff = x - a;
        if (dir === "left" && diff < -1e-12) return Number.NaN;
        if (dir === "right" && diff > 1e-12) return Number.NaN;
        const dist = Math.abs(diff);
        if (dist <= 1e-11) {
          // If any boundary derivative f^(k)(a) != 0 with k - alpha < 0, (x-a)^(k-alpha) -> infinity
          const hasNonZero = basePointValues.some(
            (bp) =>
              bp.value !== null &&
              Math.abs(bp.value) > 1e-9 &&
              bp.order - alpha < 0,
          );
          return hasNonZero ? Number.NaN : 0;
        }

        const caputoPart = evalCaputo(x);
        if (!Number.isFinite(caputoPart)) {
          // If Caputo integrand hits an endpoint singularity (e.g. sqrt(x) at a=0), try direct RL fallback
          return evalRlFallback(x);
        }

        let boundarySum = 0;
        for (let k = 0; k < m; k++) {
          const fk = basePointValues[k]?.value ?? 0;
          if (Math.abs(fk) === 0) continue;
          const g = safeGamma(k - alpha + 1);
          if (!Number.isFinite(g) || g === 0) return Number.NaN;
          const dirSignK = dir === "right" && k % 2 === 1 ? -1 : 1;
          const term = ((dirSignK * fk) / g) * Math.pow(dist, k - alpha);
          if (!Number.isFinite(term)) return Number.NaN;
          boundarySum += term;
        }
        const total = boundarySum + caputoPart;
        return Number.isFinite(total) ? total : Number.NaN;
      };
      if (!dmSymbolic) {
        warning =
          "Using numerical differentiation in Riemann–Liouville formula";
      }
    } else {
      const probeBase = baseFn(a + signDir * 1e-3);
      warning = Number.isFinite(probeBase)
        ? `Using direct fractional-integral differentiation (f^(${m - 1}) unavailable at a = ${formatBaseCompact(a)})`
        : `Base point a = ${formatBaseCompact(a)} lies outside the directional domain of ${fnName}(x)`;
      evalFn = evalRlFallback;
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
  };
}

/**
 * Fast O(log N) piecewise-linear interpolant over pre-sampled sorted (xs, ys) pairs,
 * preserving undefined domains (NaN), vertical asymptote splits, and directional boundaries.
 * Runs in microseconds on the main thread so panning/zooming/snapping never blocks UI.
 */
export function buildSampledCurveEvaluator(
  xs: Float64Array,
  ys: Float64Array,
): ScalarEvaluator {
  const n = Math.min(xs.length, ys.length);
  if (n === 0) return () => Number.NaN;
  if (n === 1) {
    const x0 = xs[0];
    const y0 = ys[0];
    return (x: number) => (Math.abs(x - x0) <= 1e-12 ? y0 : Number.NaN);
  }

  const firstX = xs[0];
  const lastX = xs[n - 1];
  const span = Math.max(1e-9, lastX - firstX);
  const edgeTol = span * 1e-6;

  return (x: number): number => {
    if (!Number.isFinite(x)) return Number.NaN;
    if (x < firstX - edgeTol || x > lastX + edgeTol) return Number.NaN;
    if (x <= firstX) return ys[0];
    if (x >= lastX) return ys[n - 1];

    // Binary search for index lo such that xs[lo] <= x <= xs[lo + 1]
    let lo = 0;
    let hi = n - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= x) lo = mid;
      else hi = mid;
    }

    const x0 = xs[lo];
    const x1 = xs[hi];
    const y0 = ys[lo];
    const y1 = ys[hi];
    if (!Number.isFinite(y0) || !Number.isFinite(y1)) {
      if (Math.abs(x - x0) <= 1e-11) return y0;
      if (Math.abs(x - x1) <= 1e-11) return y1;
      return Number.NaN;
    }
    const dx = x1 - x0;
    if (dx <= 0) return y0;
    // Prevent interpolating false connector across detected sign-flip asymptote
    if (y0 * y1 < 0 && Math.abs(y1 - y0) / dx > 2500) {
      return Number.NaN;
    }
    const t = (x - x0) / dx;
    return y0 + (y1 - y0) * t;
  };
}

/**
 * Generate sorted adaptive-friendly sampling grid over [xMin, xMax], adding subtle
 * local density near basePoint a when fractional/integral anchor sits inside or near view.
 */
export function buildSamplingGrid(
  xMin: number,
  xMax: number,
  count: number,
  basePoint?: number,
  includeBaseClusters = false,
): Float64Array {
  const safeCount = Math.max(
    16,
    Math.min(OPERATOR_COMPUTE_LIMITS.maxTotalPoints, Math.round(count)),
  );
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin) {
    return new Float64Array(0);
  }

  const pts: number[] = [];
  const span = xMax - xMin;
  for (let i = 0; i <= safeCount; i++) {
    pts.push(xMin + (span * i) / safeCount);
  }

  if (
    includeBaseClusters &&
    basePoint !== undefined &&
    Number.isFinite(basePoint) &&
    basePoint >= xMin - span * 0.1 &&
    basePoint <= xMax + span * 0.1
  ) {
    // Anchor exact boundary and quadratic cluster near x = a so fractional singularities
    // (e.g. (x - a)^(-0.5) or sqrt(x - a)) render crisply without jagged gaps
    if (basePoint >= xMin && basePoint <= xMax) {
      pts.push(basePoint);
    }
    const clusterOffsets = [1e-4, 4e-4, 1.5e-3, 5e-3, 1.5e-2, 4e-2, 1e-1];
    for (const frac of clusterOffsets) {
      const d = span * frac;
      const xl = basePoint - d;
      const xr = basePoint + d;
      if (xl > xMin && xl < xMax) pts.push(xl);
      if (xr > xMin && xr < xMax) pts.push(xr);
    }
  }

  pts.sort((a, b) => a - b);
  const deduped: number[] = [];
  const minGap = span * 1e-7;
  for (let i = 0; i < pts.length; i++) {
    if (deduped.length === 0 || pts[i] - deduped[deduped.length - 1] > minGap) {
      deduped.push(pts[i]);
    }
  }
  return Float64Array.from(deduped);
}

/**
 * Identify additional midpoint X coordinates where consecutive (xs, ys) samples show
 * steep change, boundary transitions (finite <-> NaN), or high curvature for adaptive refinement.
 */
export function selectAdaptiveRefinementXs(
  xs: Float64Array,
  ys: Float64Array,
  ySpanHint: number,
  maxInsertions: number,
): Float64Array {
  const n = Math.min(xs.length, ys.length);
  if (n < 2 || maxInsertions <= 0) return new Float64Array(0);

  const candidates: Array<{ x: number; score: number }> = [];
  const fullXSpan = Math.max(1e-9, xs[n - 1] - xs[0]);
  const safeYSpan = Math.max(1e-3, Number.isFinite(ySpanHint) ? ySpanHint : 8);

  for (let i = 0; i + 1 < n; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const dx = x1 - x0;
    if (dx <= fullXSpan * 1e-5) continue;
    const y0 = ys[i];
    const y1 = ys[i + 1];
    const f0 = Number.isFinite(y0);
    const f1 = Number.isFinite(y1);
    if (!f0 && !f1) continue;

    let score = 0;
    if (f0 !== f1) {
      // Domain boundary or pole entrance -> high refinement priority
      score = 10;
    } else if (f0 && f1) {
      const dyNorm = Math.abs(y1 - y0) / safeYSpan;
      const dxNorm = dx / fullXSpan;
      if (dyNorm > 0.04) {
        score = dyNorm + dxNorm * 0.5;
      } else if (
        i > 0 &&
        i + 2 < n &&
        Number.isFinite(ys[i - 1]) &&
        Number.isFinite(ys[i + 2])
      ) {
        // Estimate second difference (curvature)
        const curvature = Math.abs(y1 - 2 * y0 + ys[i - 1]) / safeYSpan;
        if (curvature > 0.025) {
          score = curvature * 1.5;
        }
      }
    }
    if (score > 0.03) {
      candidates.push({ x: 0.5 * (x0 + x1), score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const take = Math.min(maxInsertions, candidates.length);
  const out = new Float64Array(take);
  for (let i = 0; i < take; i++) {
    out[i] = candidates[i].x;
  }
  return out;
}

/**
 * Merge newly evaluated (newXs, newYs) points into an existing sorted (baseXs, baseYs) pair.
 */
export function mergeSortedSamples(
  baseXs: Float64Array,
  baseYs: Float64Array,
  addXs: Float64Array,
  addYs: Float64Array,
): { xs: Float64Array; ys: Float64Array } {
  const combined: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < baseXs.length; i++) {
    combined.push({ x: baseXs[i], y: baseYs[i] });
  }
  for (let i = 0; i < addXs.length; i++) {
    combined.push({ x: addXs[i], y: addYs[i] });
  }
  combined.sort((a, b) => a.x - b.x);
  const outX: number[] = [];
  const outY: number[] = [];
  for (let i = 0; i < combined.length; i++) {
    if (
      outX.length > 0 &&
      Math.abs(combined[i].x - outX[outX.length - 1]) <= 1e-12
    ) {
      outX[outX.length - 1] = combined[i].x;
      outY[outY.length - 1] = combined[i].y;
    } else {
      outX.push(combined[i].x);
      outY.push(combined[i].y);
    }
  }
  return {
    xs: Float64Array.from(outX),
    ys: Float64Array.from(outY),
  };
}
