import type { Scalar2DEvaluator } from "./mathEngine";
import type {
  BivariateGradientFieldConfig,
  VectorFieldCurlConfig,
  VectorFieldDivergenceConfig,
} from "./types";
import {
  DEFAULT_QUIVER_SETTINGS,
  DEFAULT_STREAMLINE_SETTINGS,
} from "./streamlines";

export interface BivariateDiffResult {
  valid: boolean;
  x: number;
  y: number;
  value: number | null;
  fx: number | null;
  fy: number | null;
  gradNorm: number | null;
  fxx: number | null;
  fxy: number | null;
  fyy: number | null;
  hessianDet: number | null;
  laplacian: number | null;
  classification: "min" | "max" | "saddle" | "inconclusive" | null;
  note: string | null;
}

export interface VectorFieldInspectResult {
  valid: boolean;
  x: number;
  y: number;
  p: number | null;
  q: number | null;
  mag: number | null;
  angleRad: number | null;
  divergence: number | null;
  curl: number | null;
  note: string | null;
}

export interface InspectArrowScreen {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  wing1X: number;
  wing1Y: number;
  wing2X: number;
  wing2Y: number;
  length: number;
}

export const BIVARIATE_POINT_COLORS = [
  "#f97316", // orange
  "#06b6d4", // cyan
  "#a855f7", // violet
  "#eab308", // yellow-amber
  "#ec4899", // pink
  "#10b981", // emerald
];

export const DEFAULT_BIVARIATE_GRADIENT_FIELD: BivariateGradientFieldConfig = {
  enabled: false,
  mode: "quiver",
  density: DEFAULT_QUIVER_SETTINGS.density,
  scale: DEFAULT_QUIVER_SETTINGS.scale,
  normalize: DEFAULT_QUIVER_SETTINGS.normalize,
  headSize: DEFAULT_QUIVER_SETTINGS.headSize,
  colorByMagnitude: true,
  rampId: "plasma",
  color: "#dc2626",
  streamDensity: DEFAULT_STREAMLINE_SETTINGS.streamDensity,
  streamMaxLength: DEFAULT_STREAMLINE_SETTINGS.streamMaxLength,
  streamStepSize: DEFAULT_STREAMLINE_SETTINGS.streamStepSize,
  streamDirection: DEFAULT_STREAMLINE_SETTINGS.streamDirection,
  streamShowArrows: DEFAULT_STREAMLINE_SETTINGS.streamShowArrows,
  streamArrowSize: DEFAULT_STREAMLINE_SETTINGS.streamArrowSize,
  streamArrowSpacing: DEFAULT_STREAMLINE_SETTINGS.streamArrowSpacing,
  streamLineWidth: DEFAULT_STREAMLINE_SETTINGS.streamLineWidth,
  streamColorByMagnitude: DEFAULT_STREAMLINE_SETTINGS.streamColorByMagnitude,
};

export const DEFAULT_VECTOR_FIELD_DIVERGENCE: VectorFieldDivergenceConfig = {
  enabled: false,
  showContours: true,
  levels: 11,
  lineWidth: 1.5,
  color: "#0ea5e9",
  useColormap: true,
  rampId: "coolwarm",
  showHeatmap: false,
  heatmapColormap: "coolwarm",
  heatmapOpacity: 0.5,
  symmetricRange: true,
};

export const DEFAULT_VECTOR_FIELD_CURL: VectorFieldCurlConfig = {
  enabled: false,
  showContours: true,
  levels: 11,
  lineWidth: 1.5,
  color: "#8b5cf6",
  useColormap: true,
  rampId: "geoid",
  showHeatmap: false,
  heatmapColormap: "geoid",
  heatmapOpacity: 0.5,
  symmetricRange: true,
};

/**
 * Resolves whether differentiation overlays (gradient field, critical points,
 * inspection points) are enabled for a 2D scalar function f(x, y).
 * Preserves backward compatibility when `diffEnabled` is omitted.
 */
export function isBivariateDiffEnabled(item: {
  diffEnabled?: boolean;
  gradientField?: { enabled: boolean };
  detectCriticalPoints?: boolean;
  inspectionPoints?: unknown[];
}): boolean {
  if (item.diffEnabled !== undefined) return item.diffEnabled;
  return Boolean(
    item.gradientField?.enabled ||
    item.detectCriticalPoints ||
    (item.inspectionPoints?.length ?? 0) > 0,
  );
}

function makeSubscript(num: number): string {
  const digits: Record<string, string> = {
    "0": "₀",
    "1": "₁",
    "2": "₂",
    "3": "₃",
    "4": "₄",
    "5": "₅",
    "6": "₆",
    "7": "₇",
    "8": "₈",
    "9": "₉",
  };
  return String(num)
    .split("")
    .map((ch) => digits[ch] ?? ch)
    .join("");
}

export function nextBivariatePointLabel(
  existingLabels: string[],
  prefix = "P",
): string {
  const used = new Set(existingLabels);
  for (let i = 1; i <= existingLabels.length + 1; i++) {
    const candidate = `${prefix}${makeSubscript(i)}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${prefix}${makeSubscript(existingLabels.length + 1)}`;
}

/**
 * Evaluates f(x, y), first partial derivatives (fx, fy), gradient magnitude |∇f|,
 * Hessian matrix (fxx, fxy, fyy, det), Laplacian ∇²f, and curvature classification
 * using adaptive central finite differences.
 */
export function evaluateBivariateDiff(
  fn: Scalar2DEvaluator,
  x: number,
  y: number,
): BivariateDiffResult {
  const invalid = (note: string): BivariateDiffResult => ({
    valid: false,
    x,
    y,
    value: null,
    fx: null,
    fy: null,
    gradNorm: null,
    fxx: null,
    fxy: null,
    fyy: null,
    hessianDet: null,
    laplacian: null,
    classification: null,
    note,
  });

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return invalid("Non-finite coordinates");
  }

  const value = fn(x, y);
  if (!Number.isFinite(value)) {
    return invalid("f(x, y) is undefined at this point");
  }

  const mag = Math.max(Math.abs(x), Math.abs(y));
  const h1 = Math.max(1e-5, 1e-5 * (1 + mag));
  const h2 = Math.max(1e-3, 1e-3 * (1 + mag));

  const fpx = fn(x + h1, y);
  const fmx = fn(x - h1, y);
  const fpy = fn(x, y + h1);
  const fmy = fn(x, y - h1);
  if (![fpx, fmx, fpy, fmy].every(Number.isFinite)) {
    return invalid("First partial derivatives undefined near this point");
  }

  const fx = (fpx - fmx) / (2 * h1);
  const fy = (fpy - fmy) / (2 * h1);
  const gradNorm = Math.hypot(fx, fy);
  if (
    !Number.isFinite(fx) ||
    !Number.isFinite(fy) ||
    !Number.isFinite(gradNorm)
  ) {
    return invalid("Gradient overflow or singularity");
  }

  const fpx2 = fn(x + h2, y);
  const fmx2 = fn(x - h2, y);
  const fpy2 = fn(x, y + h2);
  const fmy2 = fn(x, y - h2);
  const fpp = fn(x + h2, y + h2);
  const fpm = fn(x + h2, y - h2);
  const fmp = fn(x - h2, y + h2);
  const fmm = fn(x - h2, y - h2);

  let fxx: number | null = null;
  let fyy: number | null = null;
  let fxy: number | null = null;
  let hessianDet: number | null = null;
  let laplacian: number | null = null;
  let classification: BivariateDiffResult["classification"] = null;

  if ([fpx2, fmx2, fpy2, fmy2, fpp, fpm, fmp, fmm].every(Number.isFinite)) {
    const h2Sq = h2 * h2;
    const xx = (fpx2 - 2 * value + fmx2) / h2Sq;
    const yy = (fpy2 - 2 * value + fmy2) / h2Sq;
    const xy = (fpp - fpm - fmp + fmm) / (4 * h2Sq);
    if (Number.isFinite(xx) && Number.isFinite(yy) && Number.isFinite(xy)) {
      fxx = xx;
      fyy = yy;
      fxy = xy;
      hessianDet = xx * yy - xy * xy;
      laplacian = xx + yy;
      const tol = 1e-4;
      if (hessianDet > tol && xx > tol) classification = "min";
      else if (hessianDet > tol && xx < -tol) classification = "max";
      else if (hessianDet < -tol) classification = "saddle";
      else classification = "inconclusive";
    }
  }

  return {
    valid: true,
    x,
    y,
    value,
    fx,
    fy,
    gradNorm,
    fxx,
    fxy,
    fyy,
    hessianDet,
    laplacian,
    classification,
    note: null,
  };
}

/**
 * Returns numerical (∂f/∂x, ∂f/∂y) evaluators suitable for passing directly into
 * the viewport-adaptive quiver sampler and RK4 streamline integrator.
 */
export function createGradientFieldEvaluators(fn: Scalar2DEvaluator): {
  pFn: Scalar2DEvaluator;
  qFn: Scalar2DEvaluator;
} {
  const pFn: Scalar2DEvaluator = (x, y) => {
    const h = Math.max(1e-4, 1e-4 * (1 + Math.max(Math.abs(x), Math.abs(y))));
    const a = fn(x + h, y);
    const b = fn(x - h, y);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return Number.NaN;
    return (a - b) / (2 * h);
  };
  const qFn: Scalar2DEvaluator = (x, y) => {
    const h = Math.max(1e-4, 1e-4 * (1 + Math.max(Math.abs(x), Math.abs(y))));
    const a = fn(x, y + h);
    const b = fn(x, y - h);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return Number.NaN;
    return (a - b) / (2 * h);
  };
  return { pFn, qFn };
}

/**
 * Returns a numerical divergence evaluator ∇·F = ∂P/∂x + ∂Q/∂y using adaptive
 * central finite differences.
 */
export function createDivergenceEvaluator(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
): Scalar2DEvaluator {
  return (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return Number.NaN;
    const h = Math.max(1e-4, 1e-4 * (1 + Math.max(Math.abs(x), Math.abs(y))));
    const pxp = pFn(x + h, y);
    const pxm = pFn(x - h, y);
    const qyp = qFn(x, y + h);
    const qym = qFn(x, y - h);
    if (
      !Number.isFinite(pxp) ||
      !Number.isFinite(pxm) ||
      !Number.isFinite(qyp) ||
      !Number.isFinite(qym)
    ) {
      return Number.NaN;
    }
    const div = (pxp - pxm + (qyp - qym)) / (2 * h);
    return Number.isFinite(div) ? div : Number.NaN;
  };
}

/**
 * Returns a numerical signed 2D curl evaluator (∇×F)z = ∂Q/∂x − ∂P/∂y using
 * adaptive central finite differences (+ for CCW rotation, − for CW rotation).
 */
export function createCurlEvaluator(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
): Scalar2DEvaluator {
  return (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return Number.NaN;
    const h = Math.max(1e-4, 1e-4 * (1 + Math.max(Math.abs(x), Math.abs(y))));
    const qxp = qFn(x + h, y);
    const qxm = qFn(x - h, y);
    const pyp = pFn(x, y + h);
    const pym = pFn(x, y - h);
    if (
      !Number.isFinite(qxp) ||
      !Number.isFinite(qxm) ||
      !Number.isFinite(pyp) ||
      !Number.isFinite(pym)
    ) {
      return Number.NaN;
    }
    const curl = (qxp - qxm - (pyp - pym)) / (2 * h);
    return Number.isFinite(curl) ? curl : Number.NaN;
  };
}

/**
 * Resolves the display range [min, max] for a scalar field such as divergence,
 * optionally centering symmetrically at 0 and guarding constant fields.
 */
export function resolveScalarDisplayRange(
  rawMin: number,
  rawMax: number,
  symmetricZero: boolean,
): { min: number; max: number; isConstant: boolean; constantValue: number } {
  const safeMin = Number.isFinite(rawMin) ? rawMin : 0;
  const safeMax = Number.isFinite(rawMax) ? rawMax : safeMin;
  const lo = Math.min(safeMin, safeMax);
  const hi = Math.max(safeMin, safeMax);
  const scale = Math.max(1, Math.abs(lo), Math.abs(hi));
  const isConstant = hi - lo <= 1e-6 * scale;
  const mid = 0.5 * (lo + hi);
  const constantValue = Math.abs(mid) < 1e-9 ? 0 : mid;

  if (symmetricZero) {
    const absMax = Math.max(Math.abs(lo), Math.abs(hi));
    if (absMax <= 1e-6) {
      return { min: -1, max: 1, isConstant: true, constantValue: 0 };
    }
    return {
      min: -absMax,
      max: absMax,
      isConstant,
      constantValue,
    };
  }

  if (isConstant) {
    const pad = Math.max(1, Math.abs(constantValue) * 0.1);
    return {
      min: constantValue - pad,
      max: constantValue + pad,
      isConstant: true,
      constantValue,
    };
  }

  return { min: lo, max: hi, isConstant: false, constantValue };
}

function fmtCompact(v: number): string {
  if (!Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  if (abs === 0) return "0";
  if (abs >= 1000 || abs < 0.01) return v.toExponential(1);
  return v.toFixed(2);
}

export function formatDiffCompactReadout(
  label: string,
  res: BivariateDiffResult,
): string {
  if (!res.valid || res.value === null || res.gradNorm === null) {
    return `${label}: undef`;
  }
  return `${label}  f=${fmtCompact(res.value)}  |∇f|=${fmtCompact(res.gradNorm)}`;
}

/**
 * Evaluates a 2D vector field F(x, y) = (P, Q), its magnitude ‖F‖, direction
 * angle, divergence ∇·F = ∂P/∂x + ∂Q/∂y, and signed scalar curl
 * (∇×F)z = ∂Q/∂x − ∂P/∂y using adaptive central finite differences matching
 * createDivergenceEvaluator and createCurlEvaluator.
 */
export function evaluateVectorFieldInspect(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  x: number,
  y: number,
): VectorFieldInspectResult {
  const invalid = (note: string): VectorFieldInspectResult => ({
    valid: false,
    x,
    y,
    p: null,
    q: null,
    mag: null,
    angleRad: null,
    divergence: null,
    curl: null,
    note,
  });

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return invalid("Non-finite coordinates");
  }

  const p = pFn(x, y);
  const q = qFn(x, y);
  if (!Number.isFinite(p) || !Number.isFinite(q)) {
    return invalid("F(x, y) is undefined at this point");
  }

  const mag = Math.hypot(p, q);
  if (!Number.isFinite(mag)) {
    return invalid("Vector magnitude overflow");
  }
  const angleRad = mag > 1e-12 ? Math.atan2(q, p) : null;

  const h = Math.max(1e-4, 1e-4 * (1 + Math.max(Math.abs(x), Math.abs(y))));
  const pxp = pFn(x + h, y);
  const pxm = pFn(x - h, y);
  const pyp = pFn(x, y + h);
  const pym = pFn(x, y - h);
  const qxp = qFn(x + h, y);
  const qxm = qFn(x - h, y);
  const qyp = qFn(x, y + h);
  const qym = qFn(x, y - h);

  let divergence: number | null = null;
  if (
    Number.isFinite(pxp) &&
    Number.isFinite(pxm) &&
    Number.isFinite(qyp) &&
    Number.isFinite(qym)
  ) {
    const d = (pxp - pxm + (qyp - qym)) / (2 * h);
    if (Number.isFinite(d)) divergence = d;
  }

  let curl: number | null = null;
  if (
    Number.isFinite(qxp) &&
    Number.isFinite(qxm) &&
    Number.isFinite(pyp) &&
    Number.isFinite(pym)
  ) {
    const c = (qxp - qxm - (pyp - pym)) / (2 * h);
    if (Number.isFinite(c)) curl = c;
  }

  const note =
    divergence === null || curl === null
      ? "Partial derivatives undefined near this point"
      : null;

  return {
    valid: true,
    x,
    y,
    p,
    q,
    mag,
    angleRad,
    divergence,
    curl,
    note,
  };
}

/**
 * Shared screen-space geometry for inspection point vector/gradient arrows so
 * WebGPU/WebGL and SVG render identical orientation, length, and arrowheads.
 */
export function computeInspectArrowScreen(
  originX: number,
  originY: number,
  vx: number,
  vy: number,
  scaleX: number,
  scaleY: number,
): InspectArrowScreen | null {
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) return null;
  const mag = Math.hypot(vx, vy);
  if (!Number.isFinite(mag) || mag <= 1e-6) return null;
  const dx = vx * scaleX;
  const dy = -vy * scaleY;
  const screenMag = Math.hypot(dx, dy);
  if (!Number.isFinite(screenMag) || screenMag <= 1e-9) return null;
  const ux = dx / screenMag;
  const uy = dy / screenMag;
  const length = Math.min(72, Math.max(24, 18 + 20 * Math.log1p(mag)));
  const x2 = originX + ux * length;
  const y2 = originY + uy * length;
  const headLen = 9;
  const headHalf = 4.2;
  const px = -uy;
  const py = ux;
  return {
    x1: originX,
    y1: originY,
    x2,
    y2,
    wing1X: x2 - ux * headLen + px * headHalf,
    wing1Y: y2 - uy * headLen + py * headHalf,
    wing2X: x2 - ux * headLen - px * headHalf,
    wing2Y: y2 - uy * headLen - py * headHalf,
    length,
  };
}

function fmtCompactScalar(v: number): string {
  if (!Number.isFinite(v)) return "—";
  return fmtCompact(Math.abs(v) < 1e-9 ? 0 : v);
}

/**
 * Formats a compact single-line canvas callout for a vector field inspection
 * point. Uses only characters present in lib/graphing/glyphAtlas.ts.
 */
export function formatVectorFieldCompactReadout(
  label: string,
  res: VectorFieldInspectResult,
): string {
  if (!res.valid || res.mag === null) {
    return `${label}: undef`;
  }
  const parts = [`${label}`, `‖F‖=${fmtCompactScalar(res.mag)}`];
  if (res.divergence !== null) {
    parts.push(`∇·F=${fmtCompactScalar(res.divergence)}`);
  }
  if (res.curl !== null) {
    parts.push(`∇×F=${fmtCompactScalar(res.curl)}`);
  }
  return parts.join("  ");
}

export function formatDiffNum(v: number | null, digits = 3): string {
  if (v === null || !Number.isFinite(v)) return "—";
  const cleaned = Math.abs(v) < 1e-9 ? 0 : v;
  const abs = Math.abs(cleaned);
  if (abs >= 10000 || (abs > 0 && abs < 1e-4)) return cleaned.toExponential(2);
  return cleaned.toFixed(digits);
}
