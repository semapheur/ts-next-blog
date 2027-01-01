import { worldToScreen, type Scalar2DEvaluator } from "./mathEngine";
import { getRampDef, makeRamp } from "./ramp";
import type {
  DiscreteMapAttractorConfig,
  DiscreteMapBasinConfig,
  DiscreteMapItem,
  DiscreteMapPeriodicConfig,
  OdeInitialCondition,
  RampId,
  RGBA,
  ViewTransform,
  WorldBounds,
} from "./types";

export interface DiscreteIteratePoint {
  x: number;
  y: number;
  n: number;
}

export type DiscreteOrbitTermination = "complete" | "escaped" | "nonfinite";

export interface DiscreteOrbitResult {
  points: DiscreteIteratePoint[];
  termination: DiscreteOrbitTermination;
  stepsTaken: number;
  finalPoint: { x: number; y: number };
  escapedAtStep: number | null;
}

export type DiscreteStabilityCategory =
  "sink" | "source" | "saddle" | "nonhyperbolic";

export type DiscreteStabilitySubtype =
  | "attracting node"
  | "attracting spiral"
  | "attracting flip"
  | "repelling node"
  | "repelling spiral"
  | "repelling flip"
  | "saddle"
  | "flip saddle"
  | "fold / unit"
  | "Neimark-Sacker"
  | "degenerate";

export interface ComplexMultiplier {
  re: number;
  im: number;
  abs: number;
}

export interface PeriodicOrbitAnalysis {
  id: string;
  label: string;
  period: number;
  /** Points along the cycle: [p_0, p_1, ..., p_{period-1}] */
  points: Array<{ x: number; y: number }>;
  /** Jacobian DF^p at p_0 */
  jacobian: [[number, number], [number, number]];
  multipliers: [ComplexMultiplier, ComplexMultiplier];
  category: DiscreteStabilityCategory;
  subtype: DiscreteStabilitySubtype;
}

export type LyapunovRegime =
  "chaotic" | "periodic" | "marginal" | "divergent" | "unknown";

export interface DiscreteLyapunovResult {
  valid: boolean;
  lambda1: number | null;
  lambda2: number | null;
  kaplanYorkeDim: number | null;
  stepsUsed: number;
  regime: LyapunovRegime;
  note: string | null;
}

export interface AttractorCloudResult {
  points: Array<{ x: number; y: number }>;
  divergedAll: boolean;
}

export interface AttractorDensityHeatmapResult {
  width: number;
  height: number;
  data: Uint8Array;
  opacity: number;
  min: number;
  max: number;
  nonZeroCells: number;
  bounds?: WorldBounds;
}

export interface BasinLegendEntry {
  key: string;
  label: string;
  color: string;
  fraction: number;
  kind: "attractor" | "bounded" | "escaped" | "unresolved";
}

export interface DiscreteBasinResult {
  width: number;
  height: number;
  data: Uint8Array;
  opacity: number;
  legend: BasinLegendEntry[];
  bounds?: WorldBounds;
}

export const HENON_DEFAULT_MAP = {
  xExpr: "1 - a*x^2 + y",
  yExpr: "b*x",
};

export const HENON_DEFAULT_PARAMETERS: Record<
  string,
  { value: number; min: number; max: number; step: number }
> = {
  a: { value: 1.4, min: -2, max: 2, step: 0.01 },
  b: { value: 0.3, min: -1, max: 1, step: 0.01 },
};

export interface DiscreteAttractorPreset2D {
  id: string;
  name: string;
  summary: string;
  paramLabel: string;
  xExpr: string;
  yExpr: string;
  params: Record<
    string,
    { value: number; min: number; max: number; step: number }
  >;
  ic: { x: number; y: number };
  bounds: WorldBounds;
  escapeRadius: number;
  attractorIterations: number;
  attractorTransient: number;
  orbitIterations: number;
  renderMode?: "cloud" | "density";
}

const GM_X_EXPR = "y + a*(1 - b*y^2)*y + μ*x + (2*(1 - μ)*x^2)/(1 + x^2)";

/**
 * Canonical 2D discrete-time strange attractor presets with verified bounded
 * chaotic orbits, parameter ranges, initial conditions, and framing bounds.
 */
export const DISCRETE_ATTRACTOR_PRESETS_2D: DiscreteAttractorPreset2D[] = [
  {
    id: "henon",
    name: "Hénon map",
    summary: "Classical quadratic strange attractor",
    paramLabel: "a = 1.4, b = 0.3",
    xExpr: "1 - a*x^2 + y",
    yExpr: "b*x",
    params: {
      a: { value: 1.4, min: -2, max: 2, step: 0.01 },
      b: { value: 0.3, min: -1, max: 1, step: 0.01 },
    },
    ic: { x: 0.1, y: 0.1 },
    bounds: { xMin: -1.7, xMax: 1.7, yMin: -0.6, yMax: 0.6 },
    escapeRadius: 100,
    attractorIterations: 6000,
    attractorTransient: 120,
    orbitIterations: 160,
  },
  {
    id: "lozi",
    name: "Lozi map",
    summary: "Piecewise-linear counterpart of the Hénon map",
    paramLabel: "a = 1.7, b = 0.5",
    xExpr: "1 - a*abs(x) + y",
    yExpr: "b*x",
    params: {
      a: { value: 1.7, min: 0, max: 2.2, step: 0.01 },
      b: { value: 0.5, min: -1, max: 1, step: 0.01 },
    },
    ic: { x: 0.1, y: 0.1 },
    bounds: { xMin: -1.7, xMax: 1.7, yMin: -0.95, yMax: 0.95 },
    escapeRadius: 100,
    attractorIterations: 6000,
    attractorTransient: 120,
    orbitIterations: 160,
  },
  {
    id: "ikeda",
    name: "Ikeda map",
    summary: "Nonlinear optical-cavity chaotic map",
    paramLabel: "u = 0.9, t0 = 0.4",
    xExpr:
      "1 + u*(x*cos(t0 - 6/(1 + x^2 + y^2)) - y*sin(t0 - 6/(1 + x^2 + y^2)))",
    yExpr: "u*(x*sin(t0 - 6/(1 + x^2 + y^2)) + y*cos(t0 - 6/(1 + x^2 + y^2)))",
    params: {
      u: { value: 0.9, min: 0.2, max: 1.0, step: 0.005 },
      t0: { value: 0.4, min: -1, max: 2, step: 0.01 },
    },
    ic: { x: 0.1, y: 0.0 },
    bounds: { xMin: -0.7, xMax: 2.0, yMin: -2.5, yMax: 1.2 },
    escapeRadius: 100,
    attractorIterations: 8000,
    attractorTransient: 150,
    orbitIterations: 200,
  },
  {
    id: "tinkerbell",
    name: "Tinkerbell map",
    summary: "Polynomial map with intricate filaments",
    paramLabel: "a = 0.9, b = -0.6013, c = 2, d = 0.5",
    xExpr: "x^2 - y^2 + a*x + b*y",
    yExpr: "2*x*y + c*x + d*y",
    params: {
      a: { value: 0.9, min: -1.5, max: 1.5, step: 0.005 },
      b: { value: -0.6013, min: -1.5, max: 1.5, step: 0.005 },
      c: { value: 2.0, min: -3, max: 3, step: 0.01 },
      d: { value: 0.5, min: -1.5, max: 1.5, step: 0.005 },
    },
    ic: { x: -0.72, y: -0.64 },
    bounds: { xMin: -1.55, xMax: 0.85, yMin: -1.8, yMax: 0.8 },
    escapeRadius: 100,
    attractorIterations: 8000,
    attractorTransient: 150,
    orbitIterations: 200,
  },
  {
    id: "gumowski-mira",
    name: "Gumowski–Mira map",
    summary: "Nonlinear map with complex wing attractors",
    paramLabel: "a = 0.008, b = 0.05, μ = -0.496",
    xExpr: GM_X_EXPR,
    yExpr: `-x + μ*(${GM_X_EXPR}) + (2*(1 - μ)*(${GM_X_EXPR})^2)/(1 + (${GM_X_EXPR})^2)`,
    params: {
      a: { value: 0.008, min: -0.1, max: 0.1, step: 0.001 },
      b: { value: 0.05, min: 0, max: 0.2, step: 0.005 },
      μ: { value: -0.496, min: -1, max: 1, step: 0.002 },
    },
    ic: { x: 0.1, y: 0.1 },
    bounds: { xMin: -18, xMax: 22, yMin: -21, yMax: 13 },
    escapeRadius: 150,
    attractorIterations: 10000,
    attractorTransient: 120,
    orbitIterations: 260,
  },
  {
    id: "bogdanov",
    name: "Bogdanov map",
    summary: "Quadratic map near double-zero bifurcation",
    paramLabel: "ε = 0, k = 1.2, μ = 0",
    xExpr: "x + y + ε*y + k*x*(x - 1) + μ*x*y",
    yExpr: "y + ε*y + k*x*(x - 1) + μ*x*y",
    params: {
      ε: { value: 0.0, min: -0.5, max: 0.5, step: 0.005 },
      k: { value: 1.2, min: -2, max: 2.5, step: 0.01 },
      μ: { value: 0.0, min: -0.5, max: 0.5, step: 0.005 },
    },
    ic: { x: 0.4, y: 0.0 },
    bounds: { xMin: -0.65, xMax: 0.75, yMin: -0.65, yMax: 0.65 },
    escapeRadius: 100,
    attractorIterations: 6000,
    attractorTransient: 100,
    orbitIterations: 240,
  },
  {
    id: "duffing",
    name: "Duffing map",
    summary: "Discrete nonlinear oscillator map",
    paramLabel: "a = 2.75, b = 0.2",
    xExpr: "y",
    yExpr: "-b*x + a*y - y^3",
    params: {
      a: { value: 2.75, min: 0, max: 3.2, step: 0.01 },
      b: { value: 0.2, min: -0.6, max: 0.6, step: 0.01 },
    },
    ic: { x: 0.1, y: 0.1 },
    bounds: { xMin: -2.1, xMax: 2.1, yMin: -2.1, yMax: 2.1 },
    escapeRadius: 100,
    attractorIterations: 6000,
    attractorTransient: 120,
    orbitIterations: 180,
  },
  {
    id: "clifford",
    name: "Clifford attractor",
    summary: "Trigonometric iterated attractor",
    paramLabel: "a = -1.4, b = 1.6, c = 1, d = 0.7",
    xExpr: "sin(a*y) + c*cos(a*x)",
    yExpr: "sin(b*x) + d*cos(b*y)",
    params: {
      a: { value: -1.4, min: -3, max: 3, step: 0.01 },
      b: { value: 1.6, min: -3, max: 3, step: 0.01 },
      c: { value: 1.0, min: -3, max: 3, step: 0.01 },
      d: { value: 0.7, min: -3, max: 3, step: 0.01 },
    },
    ic: { x: 0.1, y: 0.1 },
    bounds: { xMin: -2.0, xMax: 2.4, yMin: -1.8, yMax: 2.0 },
    escapeRadius: 100,
    attractorIterations: 12000,
    attractorTransient: 80,
    orbitIterations: 200,
  },
  {
    id: "de-jong",
    name: "De Jong attractor",
    summary: "Trigonometric map with diverse patterns",
    paramLabel: "a = -2, b = -2, c = -1.2, d = 2",
    xExpr: "sin(a*y) - cos(b*x)",
    yExpr: "sin(c*x) - cos(d*y)",
    params: {
      a: { value: -2.0, min: -3.5, max: 3.5, step: 0.01 },
      b: { value: -2.0, min: -3.5, max: 3.5, step: 0.01 },
      c: { value: -1.2, min: -3.5, max: 3.5, step: 0.01 },
      d: { value: 2.0, min: -3.5, max: 3.5, step: 0.01 },
    },
    ic: { x: 0.1, y: 0.1 },
    bounds: { xMin: -2.4, xMax: 2.4, yMin: -2.4, yMax: 2.4 },
    escapeRadius: 100,
    attractorIterations: 12000,
    attractorTransient: 80,
    orbitIterations: 200,
  },
  {
    id: "svensson",
    name: "Svensson attractor",
    summary: "Trigonometric map with sweeping loops",
    paramLabel: "a = 1.4, b = 1.56, c = 1.4, d = -6.56",
    xExpr: "d*sin(a*x) - sin(b*y)",
    yExpr: "c*cos(a*x) + cos(b*y)",
    params: {
      a: { value: 1.4, min: -4, max: 4, step: 0.01 },
      b: { value: 1.56, min: -4, max: 4, step: 0.01 },
      c: { value: 1.4, min: -4, max: 4, step: 0.01 },
      d: { value: -6.56, min: -8, max: 8, step: 0.02 },
    },
    ic: { x: 0.1, y: 0.1 },
    bounds: { xMin: -8.6, xMax: 8.6, yMin: -3.2, yMax: 3.2 },
    escapeRadius: 100,
    attractorIterations: 12000,
    attractorTransient: 80,
    orbitIterations: 200,
  },
];

export const DEFAULT_DISCRETE_ATTRACTOR: DiscreteMapAttractorConfig = {
  enabled: true,
  renderMode: "cloud",
  iterations: 4500,
  transient: 120,
  pointSize: 1.5,
  pointOpacity: 0.72,
  rampId: "inferno",
  heatmapOpacity: 0.88,
};

export const DEFAULT_DISCRETE_PERIODIC: DiscreteMapPeriodicConfig = {
  enabled: true,
  maxPeriod: 4,
  showLabels: true,
};

export const DEFAULT_DISCRETE_BASINS: DiscreteMapBasinConfig = {
  enabled: false,
  resolution: 120,
  opacity: 0.56,
  maxIterations: 75,
};

export const DEFAULT_DISCRETE_MAP_SETTINGS = {
  iterations: 160,
  transient: 120,
  escapeRadius: 100,
  showOrbits: true,
  connectLines: false,
  pointSize: 3.1,
  lineWidth: 1.25,
  showLyapunov: true,
  animationSpeed: 24,
};

export const DISCRETE_STABILITY_COLORS: Record<
  DiscreteStabilityCategory,
  string
> = {
  sink: "#059669", // emerald
  source: "#dc2626", // crimson
  saddle: "#d97706", // amber
  nonhyperbolic: "#6366f1", // indigo
};

export const DISCRETE_STABILITY_LABELS: Record<
  DiscreteStabilityCategory,
  string
> = {
  sink: "Attracting",
  source: "Repelling",
  saddle: "Saddle",
  nonhyperbolic: "Marginal",
};

/** 0 = circle, 1 = diamond, 4 = square (matching CircleMarkerInstance.shape) */
export const DISCRETE_STABILITY_SHAPES: Record<
  DiscreteStabilityCategory,
  0 | 1 | 4
> = {
  sink: 0,
  source: 0,
  saddle: 1,
  nonhyperbolic: 4,
};

export const BASIN_ATTRACTOR_PALETTE: string[] = [
  "#0284c7", // sky blue
  "#10b981", // emerald
  "#8b5cf6", // violet
  "#f59e0b", // amber
  "#ec4899", // pink
  "#14b8a6", // teal
  "#6366f1", // indigo
  "#84cc16", // lime
];

export const BASIN_BOUNDED_COLOR = "#0ea5e9";
export const BASIN_ESCAPE_COLOR = "#334155";
export const BASIN_UNRESOLVED_COLOR = "#94a3b8";

export function makeDefaultDiscreteMapItem(
  id: string,
  name: string,
  color: string,
  icId: string,
): DiscreteMapItem {
  return {
    id,
    kind: "discreteMap",
    name,
    xExpr: HENON_DEFAULT_MAP.xExpr,
    yExpr: HENON_DEFAULT_MAP.yExpr,
    iterations: DEFAULT_DISCRETE_MAP_SETTINGS.iterations,
    transient: DEFAULT_DISCRETE_MAP_SETTINGS.transient,
    escapeRadius: DEFAULT_DISCRETE_MAP_SETTINGS.escapeRadius,
    showOrbits: DEFAULT_DISCRETE_MAP_SETTINGS.showOrbits,
    connectLines: DEFAULT_DISCRETE_MAP_SETTINGS.connectLines,
    pointSize: DEFAULT_DISCRETE_MAP_SETTINGS.pointSize,
    lineWidth: DEFAULT_DISCRETE_MAP_SETTINGS.lineWidth,
    attractor: { ...DEFAULT_DISCRETE_ATTRACTOR },
    periodic: { ...DEFAULT_DISCRETE_PERIODIC },
    basins: { ...DEFAULT_DISCRETE_BASINS },
    showLyapunov: DEFAULT_DISCRETE_MAP_SETTINGS.showLyapunov,
    animationSpeed: DEFAULT_DISCRETE_MAP_SETTINGS.animationSpeed,
    initialConditions: [
      {
        id: icId,
        label: "C₁",
        x: 0.1,
        y: 0.1,
        color: "#06b6d4",
        visible: true,
      },
    ],
    color,
    visible: true,
  };
}

function hexToRgbBytes(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length === 3) {
    return [
      Number.parseInt(clean[0] + clean[0], 16) || 0,
      Number.parseInt(clean[1] + clean[1], 16) || 0,
      Number.parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return [59, 130, 246];
  }
  return [r, g, b];
}

function isEscaped(x: number, y: number, escapeRadius: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  const rEsc = Math.max(1, escapeRadius);
  return x * x + y * y > rEsc * rEsc;
}

/**
 * Evaluates the 2x2 Jacobian DF(x, y) via adaptive central finite differences.
 */
export function computeMapJacobian(
  f: Scalar2DEvaluator,
  g: Scalar2DEvaluator,
  x: number,
  y: number,
): [[number, number], [number, number]] | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const h = Math.max(1e-6, 1e-6 * (1 + Math.max(Math.abs(x), Math.abs(y))));
  const inv2h = 0.5 / h;

  const fpx = f(x + h, y);
  const fmx = f(x - h, y);
  const fpy = f(x, y + h);
  const fmy = f(x, y - h);
  const gpx = g(x + h, y);
  const gmx = g(x - h, y);
  const gpy = g(x, y + h);
  const gmy = g(x, y - h);

  if (
    ![fpx, fmx, fpy, fmy, gpx, gmx, gpy, gmy].every((v) => Number.isFinite(v))
  ) {
    return null;
  }

  const dfdx = (fpx - fmx) * inv2h;
  const dfdy = (fpy - fmy) * inv2h;
  const dgdx = (gpx - gmx) * inv2h;
  const dgdy = (gpy - gmy) * inv2h;

  if (![dfdx, dfdy, dgdx, dgdy].every((v) => Number.isFinite(v))) return null;
  return [
    [dfdx, dfdy],
    [dgdx, dgdy],
  ];
}

function mulMat2(
  A: [[number, number], [number, number]],
  B: [[number, number], [number, number]],
): [[number, number], [number, number]] {
  return [
    [
      A[0][0] * B[0][0] + A[0][1] * B[1][0],
      A[0][0] * B[0][1] + A[0][1] * B[1][1],
    ],
    [
      A[1][0] * B[0][0] + A[1][1] * B[1][0],
      A[1][0] * B[0][1] + A[1][1] * B[1][1],
    ],
  ];
}

/**
 * Iterates (x_{n+1}, y_{n+1}) = (f(x_n, y_n), g(x_n, y_n)) up to maxSteps,
 * halting cleanly on non-finite values or escape beyond escapeRadius.
 */
export function iterateDiscreteOrbit(
  f: Scalar2DEvaluator,
  g: Scalar2DEvaluator,
  x0: number,
  y0: number,
  iterations: number,
  escapeRadius: number,
  revealedSteps?: number,
): DiscreteOrbitResult {
  const maxN = Math.max(
    0,
    Math.min(
      50000,
      revealedSteps !== undefined
        ? Math.min(iterations, Math.max(0, Math.floor(revealedSteps)))
        : Math.floor(iterations),
    ),
  );

  if (!Number.isFinite(x0) || !Number.isFinite(y0)) {
    return {
      points: [],
      termination: "nonfinite",
      stepsTaken: 0,
      finalPoint: { x: x0, y: y0 },
      escapedAtStep: 0,
    };
  }

  const points: DiscreteIteratePoint[] = [{ x: x0, y: y0, n: 0 }];
  if (isEscaped(x0, y0, escapeRadius)) {
    return {
      points,
      termination: "escaped",
      stepsTaken: 0,
      finalPoint: { x: x0, y: y0 },
      escapedAtStep: 0,
    };
  }

  let x = x0;
  let y = y0;
  for (let n = 1; n <= maxN; n++) {
    const nx = f(x, y);
    const ny = g(x, y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
      return {
        points,
        termination: "nonfinite",
        stepsTaken: n - 1,
        finalPoint: { x, y },
        escapedAtStep: n,
      };
    }
    if (isEscaped(nx, ny, escapeRadius)) {
      return {
        points,
        termination: "escaped",
        stepsTaken: n - 1,
        finalPoint: { x, y },
        escapedAtStep: n,
      };
    }
    x = nx;
    y = ny;
    points.push({ x, y, n });
  }

  return {
    points,
    termination: "complete",
    stepsTaken: maxN,
    finalPoint: { x, y },
    escapedAtStep: null,
  };
}

/**
 * Samples post-transient points for strange attractors using active initial conditions
 * (or safe fallback seeds when ICs diverge or are empty).
 */
export function sampleDiscreteAttractor(
  f: Scalar2DEvaluator,
  g: Scalar2DEvaluator,
  initialConditions: OdeInitialCondition[],
  bounds: WorldBounds,
  iterations: number,
  transient: number,
  escapeRadius: number,
  maxPointsCap = 12000,
): AttractorCloudResult {
  const targetN = Math.max(100, Math.min(maxPointsCap, Math.floor(iterations)));
  const burnIn = Math.max(0, Math.min(5000, Math.floor(transient)));

  const seeds: Array<{ x: number; y: number }> = [];
  for (const ic of initialConditions) {
    if (ic.visible) seeds.push({ x: ic.x, y: ic.y });
  }
  if (seeds.length === 0) {
    const cx = 0.5 * (bounds.xMin + bounds.xMax);
    const cy = 0.5 * (bounds.yMin + bounds.yMax);
    seeds.push({ x: 0.1, y: 0.1 }, { x: cx, y: cy });
  }

  const perSeed = Math.max(
    100,
    Math.floor(targetN / Math.max(1, seeds.length)),
  );
  const points: Array<{ x: number; y: number }> = [];
  let boundedSeedFound = false;

  for (const seed of seeds) {
    let x = seed.x;
    let y = seed.y;
    if (isEscaped(x, y, escapeRadius)) continue;

    let escaped = false;
    for (let t = 0; t < burnIn; t++) {
      const nx = f(x, y);
      const ny = g(x, y);
      if (
        !Number.isFinite(nx) ||
        !Number.isFinite(ny) ||
        isEscaped(nx, ny, escapeRadius)
      ) {
        escaped = true;
        break;
      }
      x = nx;
      y = ny;
    }
    if (escaped) continue;

    boundedSeedFound = true;
    for (let k = 0; k < perSeed; k++) {
      const nx = f(x, y);
      const ny = g(x, y);
      if (
        !Number.isFinite(nx) ||
        !Number.isFinite(ny) ||
        isEscaped(nx, ny, escapeRadius)
      ) {
        break;
      }
      x = nx;
      y = ny;
      points.push({ x, y });
      if (points.length >= maxPointsCap) break;
    }
    if (points.length >= maxPointsCap) break;
  }

  return {
    points,
    divergedAll: !boundedSeedFound && points.length === 0,
  };
}

/**
 * Builds a GPU RGBA log-density texture for post-transient strange attractor points.
 * Zero-density pixels keep alpha = 0 so axes and grid remain crisp.
 */
export function buildAttractorDensityHeatmap(
  points: Array<{ x: number; y: number }>,
  bounds: WorldBounds,
  width: number,
  height: number,
  rampId: RampId,
  opacity: number,
): AttractorDensityHeatmapResult {
  const w = Math.max(16, Math.min(512, Math.round(width)));
  const h = Math.max(16, Math.min(512, Math.round(height)));
  const counts = new Uint32Array(w * h);
  const dx = bounds.xMax - bounds.xMin;
  const dy = bounds.yMax - bounds.yMin;

  let maxCount = 0;
  if (dx > 0 && dy > 0) {
    for (const p of points) {
      const u = (p.x - bounds.xMin) / dx;
      const v = (bounds.yMax - p.y) / dy; // top row = yMax in UV space
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      const col = Math.min(w - 1, Math.max(0, Math.floor(u * w)));
      const row = Math.min(h - 1, Math.max(0, Math.floor(v * h)));
      const idx = row * w + col;
      const next = counts[idx] + 1;
      counts[idx] = next;
      if (next > maxCount) maxCount = next;
    }
  }

  const data = new Uint8Array(w * h * 4);
  const clampedOpacity = Math.max(0.05, Math.min(1, opacity));
  let nonZeroCells = 0;
  const logDenom = Math.log1p(Math.max(1, maxCount));

  if (maxCount > 0) {
    const ramp = makeRamp(getRampDef(rampId));
    for (let i = 0; i < counts.length; i++) {
      const c = counts[i];
      if (c === 0) continue;
      nonZeroCells++;
      const t = Math.max(0.06, Math.min(1, Math.log1p(c) / logDenom));
      const [r, g, b] = ramp(t);
      const alpha = Math.round(
        255 * clampedOpacity * (0.45 + 0.55 * Math.sqrt(t)),
      );
      const o = i * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = Math.max(1, Math.min(255, alpha));
    }
  }

  return {
    width: w,
    height: h,
    data,
    opacity: clampedOpacity,
    min: 0,
    max: Math.max(1, maxCount),
    nonZeroCells,
    bounds: { ...bounds },
  };
}

/**
 * Estimates the 2D Lyapunov spectrum (λ₁ >= λ₂) via Benettin / QR Gram-Schmidt
 * tangent-vector renormalization along the orbit.
 */
export function computeDiscreteLyapunov(
  f: Scalar2DEvaluator,
  g: Scalar2DEvaluator,
  x0: number,
  y0: number,
  transient: number,
  sampleSteps: number,
  escapeRadius: number,
): DiscreteLyapunovResult {
  if (
    !Number.isFinite(x0) ||
    !Number.isFinite(y0) ||
    isEscaped(x0, y0, escapeRadius)
  ) {
    return {
      valid: false,
      lambda1: null,
      lambda2: null,
      kaplanYorkeDim: null,
      stepsUsed: 0,
      regime: "divergent",
      note: "Initial point escaped",
    };
  }

  let x = x0;
  let y = y0;
  const burn = Math.max(20, Math.min(2000, Math.floor(transient)));
  for (let i = 0; i < burn; i++) {
    const nx = f(x, y);
    const ny = g(x, y);
    if (
      !Number.isFinite(nx) ||
      !Number.isFinite(ny) ||
      isEscaped(nx, ny, escapeRadius)
    ) {
      return {
        valid: false,
        lambda1: null,
        lambda2: null,
        kaplanYorkeDim: null,
        stepsUsed: 0,
        regime: "divergent",
        note: "Escaped during transient",
      };
    }
    x = nx;
    y = ny;
  }

  const N = Math.max(120, Math.min(2500, Math.floor(sampleSteps)));
  let q1x = 1;
  let q1y = 0;
  let q2x = 0;
  let q2y = 1;
  let sumLog1 = 0;
  let sumLog2 = 0;
  let validSteps = 0;

  for (let i = 0; i < N; i++) {
    const J = computeMapJacobian(f, g, x, y);
    if (!J) break;

    const z1x = J[0][0] * q1x + J[0][1] * q1y;
    const z1y = J[1][0] * q1x + J[1][1] * q1y;
    const z2x = J[0][0] * q2x + J[0][1] * q2y;
    const z2y = J[1][0] * q2x + J[1][1] * q2y;

    const r11 = Math.hypot(z1x, z1y);
    if (!Number.isFinite(r11)) break;
    const safeR1 = Math.max(1e-30, r11);
    const u1x = r11 > 1e-30 ? z1x / r11 : 1;
    const u1y = r11 > 1e-30 ? z1y / r11 : 0;

    const proj = z2x * u1x + z2y * u1y;
    const v2x = z2x - proj * u1x;
    const v2y = z2y - proj * u1y;
    const r22 = Math.hypot(v2x, v2y);
    if (!Number.isFinite(r22)) break;
    const safeR2 = Math.max(1e-30, r22);
    let u2x = r22 > 1e-30 ? v2x / r22 : -u1y;
    let u2y = r22 > 1e-30 ? v2y / r22 : u1x;

    // Re-normalize defensively to keep frame orthogonal over thousands of steps
    const u2Norm = Math.hypot(u2x, u2y);
    if (u2Norm > 0) {
      u2x /= u2Norm;
      u2y /= u2Norm;
    }

    sumLog1 += Math.log(safeR1);
    sumLog2 += Math.log(safeR2);
    q1x = u1x;
    q1y = u1y;
    q2x = u2x;
    q2y = u2y;
    validSteps++;

    const nx = f(x, y);
    const ny = g(x, y);
    if (
      !Number.isFinite(nx) ||
      !Number.isFinite(ny) ||
      isEscaped(nx, ny, escapeRadius)
    ) {
      return {
        valid: false,
        lambda1: null,
        lambda2: null,
        kaplanYorkeDim: null,
        stepsUsed: validSteps,
        regime: "divergent",
        note: `Escaped at step ${burn + i + 1}`,
      };
    }
    x = nx;
    y = ny;
  }

  if (validSteps < 20) {
    return {
      valid: false,
      lambda1: null,
      lambda2: null,
      kaplanYorkeDim: null,
      stepsUsed: validSteps,
      regime: "unknown",
      note: "Insufficient valid steps",
    };
  }

  let l1 = sumLog1 / validSteps;
  let l2 = sumLog2 / validSteps;
  if (l2 > l1) {
    const tmp = l1;
    l1 = l2;
    l2 = tmp;
  }

  let kaplanYorkeDim = 0;
  if (l1 > 0) {
    if (l1 + l2 >= 0) {
      kaplanYorkeDim = 2;
    } else if (l2 < 0) {
      kaplanYorkeDim = 1 + l1 / Math.abs(l2);
    } else {
      kaplanYorkeDim = 1;
    }
  } else if (Math.abs(l1) <= 5e-3) {
    kaplanYorkeDim = 1;
  }

  const regime: LyapunovRegime =
    l1 > 5e-3 ? "chaotic" : l1 < -5e-3 ? "periodic" : "marginal";

  return {
    valid: true,
    lambda1: l1,
    lambda2: l2,
    kaplanYorkeDim: Math.max(0, Math.min(2, kaplanYorkeDim)),
    stepsUsed: validSteps,
    regime,
    note: null,
  };
}

/**
 * Classifies a 2x2 discrete Jacobian DF^p using eigenvalues vs the unit circle |μ| = 1.
 */
export function classifyDiscreteMultipliers(
  J: [[number, number], [number, number]],
): {
  multipliers: [ComplexMultiplier, ComplexMultiplier];
  category: DiscreteStabilityCategory;
  subtype: DiscreteStabilitySubtype;
} {
  const tr = J[0][0] + J[1][1];
  const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
  const disc = tr * tr - 4 * det;

  let m1: ComplexMultiplier;
  let m2: ComplexMultiplier;
  let isComplex = false;

  if (disc < -1e-12) {
    isComplex = true;
    const re = 0.5 * tr;
    const im = 0.5 * Math.sqrt(-disc);
    const abs = Math.hypot(re, im);
    m1 = { re, im, abs };
    m2 = { re, im: -im, abs };
  } else {
    const s = Math.sqrt(Math.max(0, disc));
    const r1 = 0.5 * (tr + s);
    const r2 = 0.5 * (tr - s);
    const a1 = Math.abs(r1);
    const a2 = Math.abs(r2);
    if (a1 >= a2) {
      m1 = { re: r1, im: 0, abs: a1 };
      m2 = { re: r2, im: 0, abs: a2 };
    } else {
      m1 = { re: r2, im: 0, abs: a2 };
      m2 = { re: r1, im: 0, abs: a1 };
    }
  }

  const tol = 1e-3;
  const abs1 = m1.abs;
  const abs2 = m2.abs;

  if (Math.abs(abs1 - 1) <= tol || Math.abs(abs2 - 1) <= tol) {
    const subtype: DiscreteStabilitySubtype = isComplex
      ? "Neimark-Sacker"
      : "fold / unit";
    return { multipliers: [m1, m2], category: "nonhyperbolic", subtype };
  }

  if (abs1 < 1 && abs2 < 1) {
    const subtype: DiscreteStabilitySubtype = isComplex
      ? "attracting spiral"
      : m1.re < 0 || m2.re < 0
        ? "attracting flip"
        : "attracting node";
    return { multipliers: [m1, m2], category: "sink", subtype };
  }

  if (abs1 > 1 && abs2 > 1) {
    const subtype: DiscreteStabilitySubtype = isComplex
      ? "repelling spiral"
      : m1.re < 0 || m2.re < 0
        ? "repelling flip"
        : "repelling node";
    return { multipliers: [m1, m2], category: "source", subtype };
  }

  // One inside and one outside unit circle => saddle
  const subtype: DiscreteStabilitySubtype =
    m1.re < 0 || m2.re < 0 ? "flip saddle" : "saddle";
  return { multipliers: [m1, m2], category: "saddle", subtype };
}

/**
 * Computes F^p(x, y) and the chain-rule Jacobian DF^p(x, y) = ∏ DF(F^k(x, y)).
 */
export function evaluateIteratedMapWithJacobian(
  f: Scalar2DEvaluator,
  g: Scalar2DEvaluator,
  x0: number,
  y0: number,
  period: number,
  escapeRadius: number,
): {
  points: Array<{ x: number; y: number }>;
  end: { x: number; y: number };
  jacobian: [[number, number], [number, number]];
} | null {
  let x = x0;
  let y = y0;
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    isEscaped(x, y, escapeRadius)
  ) {
    return null;
  }
  const points: Array<{ x: number; y: number }> = [{ x, y }];
  let Jprod: [[number, number], [number, number]] = [
    [1, 0],
    [0, 1],
  ];

  for (let k = 0; k < period; k++) {
    const Jk = computeMapJacobian(f, g, x, y);
    if (!Jk) return null;
    Jprod = mulMat2(Jk, Jprod);
    const nx = f(x, y);
    const ny = g(x, y);
    if (
      !Number.isFinite(nx) ||
      !Number.isFinite(ny) ||
      isEscaped(nx, ny, escapeRadius)
    ) {
      return null;
    }
    x = nx;
    y = ny;
    if (k + 1 < period) {
      points.push({ x, y });
    }
  }

  return {
    points,
    end: { x, y },
    jacobian: Jprod,
  };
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

/**
 * Discovers fixed points (p=1) and periodic orbits up to maxPeriod (clamped 1..6)
 * inside the visible domain, using damped Newton-Raphson on F^p(x) - x = 0 and
 * cyclic deduplication across orbit iterates.
 */
export function findPeriodicOrbits(
  f: Scalar2DEvaluator,
  g: Scalar2DEvaluator,
  bounds: WorldBounds,
  maxPeriod = 4,
  escapeRadius = 100,
  extraSeeds: Array<{ x: number; y: number }> = [],
): PeriodicOrbitAnalysis[] {
  const pCap = Math.max(1, Math.min(6, Math.round(maxPeriod)));
  const spanX = Math.max(1e-3, bounds.xMax - bounds.xMin);
  const spanY = Math.max(1e-3, bounds.yMax - bounds.yMin);
  const xMin = bounds.xMin - spanX * 0.12;
  const xMax = bounds.xMax + spanX * 0.12;
  const yMin = bounds.yMin - spanY * 0.12;
  const yMax = bounds.yMax + spanY * 0.12;

  const accepted: PeriodicOrbitAnalysis[] = [];
  const acceptedAllPoints: Array<{ x: number; y: number; period: number }> = [];
  const dedupeTol = Math.max(1e-4, 4e-4 * Math.min(spanX, spanY));
  const residualTol = 1e-6;

  const hasNearbyPoint = (px: number, py: number, tol: number): boolean => {
    for (const pt of acceptedAllPoints) {
      if (Math.hypot(pt.x - px, pt.y - py) < tol) return true;
    }
    return false;
  };

  for (let p = 1; p <= pCap; p++) {
    const gridN = p === 1 ? 13 : p <= 3 ? 10 : 8;
    const candidates: Array<{ x: number; y: number }> = [...extraSeeds];
    for (let iy = 0; iy < gridN; iy++) {
      const y = yMin + ((iy + 0.5) / gridN) * (yMax - yMin);
      for (let ix = 0; ix < gridN; ix++) {
        const x = xMin + ((ix + 0.5) / gridN) * (xMax - xMin);
        candidates.push({ x, y });
      }
    }

    for (const seed of candidates) {
      if (accepted.length >= 24) break;
      let x = seed.x;
      let y = seed.y;
      let converged = false;

      for (let iter = 0; iter < 16; iter++) {
        const ev = evaluateIteratedMapWithJacobian(
          f,
          g,
          x,
          y,
          p,
          Math.max(escapeRadius, 20),
        );
        if (!ev) break;
        const rx = ev.end.x - x;
        const ry = ev.end.y - y;
        const norm = Math.hypot(rx, ry);
        if (norm < 1e-9) {
          converged = true;
          break;
        }

        // Solve (DF^p - I) * delta = -R
        const a11 = ev.jacobian[0][0] - 1;
        const a12 = ev.jacobian[0][1];
        const a21 = ev.jacobian[1][0];
        const a22 = ev.jacobian[1][1] - 1;
        const det = a11 * a22 - a12 * a21;
        if (!Number.isFinite(det) || Math.abs(det) < 1e-12) break;

        const dx = (-rx * a22 + ry * a12) / det;
        const dy = (-a11 * ry + a21 * rx) / det;
        const stepLen = Math.hypot(dx, dy);
        if (!Number.isFinite(stepLen)) break;

        // Limit giant jumps so Newton remains local
        const maxStep = 0.35 * Math.max(spanX, spanY);
        const clampScale = stepLen > maxStep ? maxStep / stepLen : 1;

        let alpha = clampScale;
        let acceptedStep = false;
        for (let ls = 0; ls < 5; ls++) {
          const nx = x + alpha * dx;
          const ny = y + alpha * dy;
          const evNext = evaluateIteratedMapWithJacobian(
            f,
            g,
            nx,
            ny,
            p,
            Math.max(escapeRadius, 20),
          );
          if (evNext) {
            const nextNorm = Math.hypot(evNext.end.x - nx, evNext.end.y - ny);
            if (nextNorm < norm * 0.99 || nextNorm < 1e-9) {
              x = nx;
              y = ny;
              acceptedStep = true;
              if (nextNorm < 1e-9) converged = true;
              break;
            }
          }
          alpha *= 0.5;
        }
        if (converged) break;
        if (!acceptedStep) break;
      }

      if (!converged) {
        const finalCheck = evaluateIteratedMapWithJacobian(
          f,
          g,
          x,
          y,
          p,
          Math.max(escapeRadius, 20),
        );
        if (
          !finalCheck ||
          Math.hypot(finalCheck.end.x - x, finalCheck.end.y - y) > residualTol
        ) {
          continue;
        }
      }

      // Skip points wildly outside search domain
      if (
        x < bounds.xMin - spanX * 0.45 ||
        x > bounds.xMax + spanX * 0.45 ||
        y < bounds.yMin - spanY * 0.45 ||
        y > bounds.yMax + spanY * 0.45
      ) {
        continue;
      }

      if (hasNearbyPoint(x, y, dedupeTol)) continue;

      const verified = evaluateIteratedMapWithJacobian(
        f,
        g,
        x,
        y,
        p,
        Math.max(escapeRadius, 20),
      );
      if (!verified) continue;
      if (Math.hypot(verified.end.x - x, verified.end.y - y) > residualTol)
        continue;

      // Check primitive period: ensure F^d(x, y) != (x, y) for proper divisors d < p
      let isSubPeriod = false;
      for (let d = 1; d < p; d++) {
        if (p % d !== 0) continue;
        const subPt = verified.points[d];
        if (
          subPt &&
          Math.hypot(subPt.x - x, subPt.y - y) < Math.max(5e-4, dedupeTol * 0.6)
        ) {
          isSubPeriod = true;
          break;
        }
      }
      if (isSubPeriod) continue;

      // Also guard against distinct points inside the candidate cycle colliding
      let collidesExisting = false;
      for (const cyclePt of verified.points) {
        if (hasNearbyPoint(cyclePt.x, cyclePt.y, dedupeTol)) {
          collidesExisting = true;
          break;
        }
      }
      if (collidesExisting) continue;

      const { multipliers, category, subtype } = classifyDiscreteMultipliers(
        verified.jacobian,
      );
      const orbitIdx = accepted.length + 1;
      const label =
        p === 1
          ? `FP${makeSubscript(orbitIdx)}`
          : `O${makeSubscript(orbitIdx)}`;

      accepted.push({
        id: `po-${p}-${orbitIdx}`,
        label,
        period: p,
        points: verified.points,
        jacobian: verified.jacobian,
        multipliers,
        category,
        subtype,
      });
      for (const cyclePt of verified.points) {
        acceptedAllPoints.push({ x: cyclePt.x, y: cyclePt.y, period: p });
      }
    }
  }

  return accepted;
}

export function formatDiscreteMultiplierReadout(
  orbit: PeriodicOrbitAnalysis,
): string {
  const [m1, m2] = orbit.multipliers;
  const pTag = orbit.period === 1 ? "p=1" : `p=${orbit.period}`;
  return `${orbit.label} (${pTag}, ${orbit.subtype}) · |μ|=${m1.abs.toFixed(3)}, ${m2.abs.toFixed(3)}`;
}

export function formatDiscreteLyapunovReadout(
  res: DiscreteLyapunovResult,
): string {
  if (!res.valid || res.lambda1 === null || res.lambda2 === null) {
    return res.note ?? "Unavailable";
  }
  const f1 =
    res.lambda1 >= 0 ? `+${res.lambda1.toFixed(3)}` : res.lambda1.toFixed(3);
  const f2 =
    res.lambda2 >= 0 ? `+${res.lambda2.toFixed(3)}` : res.lambda2.toFixed(3);
  const dky = res.kaplanYorkeDim !== null ? res.kaplanYorkeDim.toFixed(2) : "—";
  return `λ₁=${f1}, λ₂=${f2} · D_KY=${dky} · ${res.regime}`;
}

/**
 * Classifies every cell on a viewport grid into basins of attraction for GPU rendering:
 * - Attracting periodic orbits (one color each)
 * - Bounded / non-escaping attractor (when bounded after maxIterations)
 * - Escaped (> escapeRadius or non-finite)
 * - Unresolved (slow transient / neither settled on sink nor clearly settled)
 */
export function buildBasinTexture(
  f: Scalar2DEvaluator,
  g: Scalar2DEvaluator,
  bounds: WorldBounds,
  width: number,
  height: number,
  periodicOrbits: PeriodicOrbitAnalysis[],
  escapeRadius: number,
  maxIterations: number,
  opacity: number,
  attractorReferencePoints: Array<{ x: number; y: number }> = [],
): DiscreteBasinResult {
  const w = Math.max(24, Math.min(280, Math.round(width)));
  const h = Math.max(24, Math.min(280, Math.round(height)));
  const maxIter = Math.max(12, Math.min(300, Math.floor(maxIterations)));
  const rEsc = Math.max(1, escapeRadius);
  const rEscSq = rEsc * rEsc;
  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;
  const minSpan = Math.max(1e-3, Math.min(spanX, spanY));
  const sinkTol = Math.max(1e-3, Math.min(0.08, minSpan * 0.012));
  const sinkTolSq = sinkTol * sinkTol;
  const refTolSq = Math.max(sinkTolSq * 4, Math.pow(minSpan * 0.035, 2));

  const sinks = periodicOrbits.filter((o) => o.category === "sink");
  const sinkRgb = sinks.map((_, i) =>
    hexToRgbBytes(BASIN_ATTRACTOR_PALETTE[i % BASIN_ATTRACTOR_PALETTE.length]),
  );
  const boundedRgb = hexToRgbBytes(BASIN_BOUNDED_COLOR);
  const escapeRgb = hexToRgbBytes(BASIN_ESCAPE_COLOR);
  const unresolvedRgb = hexToRgbBytes(BASIN_UNRESOLVED_COLOR);

  // Downsampled spatial reference points (if strange attractor was sampled)
  const refPts: Array<{ x: number; y: number }> = [];
  if (attractorReferencePoints.length > 0) {
    const stride = Math.max(
      1,
      Math.floor(attractorReferencePoints.length / 220),
    );
    for (let i = 0; i < attractorReferencePoints.length; i += stride) {
      refPts.push(attractorReferencePoints[i]);
    }
  }

  const data = new Uint8Array(w * h * 4);
  const clampedOpacity = Math.max(0.08, Math.min(0.95, opacity));
  const baseAlpha = Math.round(255 * clampedOpacity);

  const sinkCounts = new Uint32Array(sinks.length);
  let boundedCount = 0;
  let escapedCount = 0;
  let unresolvedCount = 0;

  for (let row = 0; row < h; row++) {
    // UV v=0 is top (yMax), row=0 -> top
    const wy = bounds.yMax - ((row + 0.5) / h) * spanY;
    for (let col = 0; col < w; col++) {
      const wx = bounds.xMin + ((col + 0.5) / w) * spanX;
      let x = wx;
      let y = wy;
      let escapeStep = -1;
      let matchedSink = -1;
      let prevX = x;
      let prevY = y;

      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        x * x + y * y > rEscSq
      ) {
        escapeStep = 0;
      } else {
        for (let k = 1; k <= maxIter; k++) {
          const nx = f(x, y);
          const ny = g(x, y);
          if (
            !Number.isFinite(nx) ||
            !Number.isFinite(ny) ||
            nx * nx + ny * ny > rEscSq
          ) {
            escapeStep = k;
            break;
          }
          prevX = x;
          prevY = y;
          x = nx;
          y = ny;

          if (sinks.length > 0 && k >= 4) {
            for (let sIdx = 0; sIdx < sinks.length; sIdx++) {
              const cycle = sinks[sIdx].points;
              for (let cIdx = 0; cIdx < cycle.length; cIdx++) {
                const dx = x - cycle[cIdx].x;
                const dy = y - cycle[cIdx].y;
                if (dx * dx + dy * dy <= sinkTolSq) {
                  matchedSink = sIdx;
                  break;
                }
              }
              if (matchedSink >= 0) break;
            }
            if (matchedSink >= 0) break;
          }
        }
      }

      const o = (row * w + col) * 4;
      if (escapeStep >= 0) {
        escapedCount++;
        // Subtle escape-speed modulation for readability
        const speedShade =
          0.72 + 0.28 * (1 - Math.min(1, escapeStep / maxIter));
        data[o] = Math.round(escapeRgb[0] * speedShade);
        data[o + 1] = Math.round(escapeRgb[1] * speedShade);
        data[o + 2] = Math.round(escapeRgb[2] * speedShade);
        data[o + 3] = Math.round(baseAlpha * 0.42);
      } else if (matchedSink >= 0) {
        sinkCounts[matchedSink]++;
        const rgb = sinkRgb[matchedSink];
        data[o] = rgb[0];
        data[o + 1] = rgb[1];
        data[o + 2] = rgb[2];
        data[o + 3] = baseAlpha;
      } else {
        // Bounded for all maxIter: test whether settled near bounded attractor or converged step
        const stepDeltaSq =
          (x - prevX) * (x - prevX) + (y - prevY) * (y - prevY);
        let nearAttractor = stepDeltaSq < sinkTolSq * 0.5;
        if (!nearAttractor && refPts.length > 0) {
          for (let r = 0; r < refPts.length; r++) {
            const dx = x - refPts[r].x;
            const dy = y - refPts[r].y;
            if (dx * dx + dy * dy <= refTolSq) {
              nearAttractor = true;
              break;
            }
          }
        }
        // If no sinks exist and no ref points exist yet, bounded long-lived trajectory still belongs to bounded attractor
        if (nearAttractor || (sinks.length === 0 && refPts.length === 0)) {
          boundedCount++;
          data[o] = boundedRgb[0];
          data[o + 1] = boundedRgb[1];
          data[o + 2] = boundedRgb[2];
          data[o + 3] = baseAlpha;
        } else {
          unresolvedCount++;
          data[o] = unresolvedRgb[0];
          data[o + 1] = unresolvedRgb[1];
          data[o + 2] = unresolvedRgb[2];
          data[o + 3] = Math.round(baseAlpha * 0.65);
        }
      }
    }
  }

  const total = Math.max(1, w * h);
  const legend: BasinLegendEntry[] = [];
  for (let i = 0; i < sinks.length; i++) {
    if (sinkCounts[i] === 0) continue;
    legend.push({
      key: sinks[i].id,
      label: `${sinks[i].label} (p=${sinks[i].period})`,
      color: BASIN_ATTRACTOR_PALETTE[i % BASIN_ATTRACTOR_PALETTE.length],
      fraction: sinkCounts[i] / total,
      kind: "attractor",
    });
  }
  if (boundedCount > 0) {
    legend.push({
      key: "bounded",
      label: "Bounded attractor",
      color: BASIN_BOUNDED_COLOR,
      fraction: boundedCount / total,
      kind: "bounded",
    });
  }
  if (escapedCount > 0) {
    legend.push({
      key: "escaped",
      label: "Escaped (divergent)",
      color: BASIN_ESCAPE_COLOR,
      fraction: escapedCount / total,
      kind: "escaped",
    });
  }
  if (unresolvedCount > 0) {
    legend.push({
      key: "unresolved",
      label: "Unresolved",
      color: BASIN_UNRESOLVED_COLOR,
      fraction: unresolvedCount / total,
      kind: "unresolved",
    });
  }

  return {
    width: w,
    height: h,
    data,
    opacity: clampedOpacity,
    legend,
    bounds: { ...bounds },
  };
}

/** Helper projecting discrete iterate points to screen coordinates for rendering. */
export function discretePointsToScreen(
  points: Array<{ x: number; y: number }>,
  transform: ViewTransform,
): Array<{ x: number; y: number }> {
  return points.map((p) => worldToScreen(p.x, p.y, transform));
}

export function buildDiscreteMapCsvReport(
  item: DiscreteMapItem,
  orbits: Map<string, DiscreteOrbitResult>,
  lyapunovs: Map<string, DiscreteLyapunovResult>,
  periodic: PeriodicOrbitAnalysis[],
): string {
  const lines: string[] = [
    `# Discrete Map: ${item.name}`,
    `# x_{n+1} = ${item.xExpr}`,
    `# y_{n+1} = ${item.yExpr}`,
    `# Periodic orbits detected: ${periodic.length}`,
  ];
  for (const po of periodic) {
    lines.push(
      `# ${po.label},p=${po.period},${po.subtype},|mu1|=${po.multipliers[0].abs.toFixed(6)},|mu2|=${po.multipliers[1].abs.toFixed(6)},x0=${po.points[0].x.toFixed(6)},y0=${po.points[0].y.toFixed(6)}`,
    );
  }
  lines.push("ic_label,n,x,y,lyapunov_1,lyapunov_2,d_ky,regime");
  for (const ic of item.initialConditions) {
    const res = orbits.get(`${item.id}:${ic.id}`);
    const ly = lyapunovs.get(`${item.id}:${ic.id}`);
    if (!res) continue;
    for (const pt of res.points) {
      lines.push(
        `${ic.label},${pt.n},${pt.x},${pt.y},${ly?.lambda1 ?? ""},${ly?.lambda2 ?? ""},${ly?.kaplanYorkeDim ?? ""},${ly?.regime ?? ""}`,
      );
    }
  }
  return lines.join("\n");
}
