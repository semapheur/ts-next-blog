import type { Scalar2DEvaluator } from "./mathEngine";
import type { BivariateGradientFieldConfig } from "./types";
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

export function formatDiffNum(v: number | null, digits = 3): string {
  if (v === null || !Number.isFinite(v)) return "—";
  const cleaned = Math.abs(v) < 1e-9 ? 0 : v;
  const abs = Math.abs(cleaned);
  if (abs >= 10000 || (abs > 0 && abs < 1e-4)) return cleaned.toExponential(2);
  return cleaned.toFixed(digits);
}
