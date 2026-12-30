import {
  getWorldBounds,
  worldToScreen,
  type Scalar2DEvaluator,
} from "./mathEngine";
import type {
  LegacyDynamicSystemItem,
  OdeDirection,
  OdeSolverConfig,
  QuiverFieldItem,
  RampId,
  RealFunctionOdeConfig,
  RGBA,
  StrokeSegmentInstance,
  VectorFieldDynamicalSystemConfig,
  ViewTransform,
  VisualizationItem,
  WorldBounds,
} from "./types";

export interface OdePoint {
  x: number;
  y: number;
  /** Parameter value: x for scalar ODEs, t for dynamic systems. */
  t: number;
}

export type OdeTerminationReason =
  "span" | "domain" | "singularity" | "maxSteps" | "stiff" | "stationary";

export interface OdeIntegrationResult {
  polylines: OdePoint[][];
  stepsTaken: number;
  termination: OdeTerminationReason;
}

export interface OdeFlowArrow {
  x: number;
  y: number;
  wing1X: number;
  wing1Y: number;
  wing2X: number;
  wing2Y: number;
}

export interface WorldSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface ComplexNumber {
  re: number;
  im: number;
}

export type EquilibriumCategory =
  "stable" | "unstable" | "saddle" | "nonhyperbolic";

export interface EquilibriumAnalysis {
  x: number;
  y: number;
  residual: number;
  jacobian: {
    j11: number;
    j12: number;
    j21: number;
    j22: number;
  };
  trace: number;
  det: number;
  discriminant: number;
  lambda1: ComplexNumber;
  lambda2: ComplexNumber;
  category: EquilibriumCategory;
  subtype: string;
}

export const ODE_IC_COLORS = [
  "#2563eb", // blue
  "#ea580c", // orange
  "#059669", // emerald
  "#9333ea", // purple
  "#db2777", // pink
  "#0891b2", // cyan
  "#ca8a04", // amber-gold
  "#4f46e5", // indigo
];

export const EQUILIBRIUM_COLORS: Record<EquilibriumCategory, string> = {
  stable: "#059669",
  unstable: "#dc2626",
  saddle: "#d97706",
  nonhyperbolic: "#6366f1",
};

export const DEFAULT_ODE_SOLVER_SCALAR: OdeSolverConfig = {
  method: "rk45",
  rtol: 1e-5,
  atol: 1e-7,
  maxStep: 0.25,
  minStep: 1e-6,
  fixedStep: 0.05,
  maxSteps: 2000,
  tMax: 12,
  direction: "both",
};

export const DEFAULT_ODE_SOLVER_SYSTEM: OdeSolverConfig = {
  method: "rk45",
  rtol: 1e-5,
  atol: 1e-7,
  maxStep: 0.25,
  minStep: 1e-6,
  fixedStep: 0.04,
  maxSteps: 2500,
  tMax: 25,
  direction: "both",
};

export const DEFAULT_SCALAR_ODE_SETTINGS = {
  expression: "x - y",
  showSlopeField: true,
  slopeDensity: 18,
  slopeLength: 0.72,
  slopeLineWidth: 1.25,
  slopeColor: "#64748b",
  showSolutions: true,
  solutionLineWidth: 2.0,
} as const;

export const DEFAULT_REAL_FUNCTION_ODE: RealFunctionOdeConfig = {
  enabled: false,
  showSlopeField: DEFAULT_SCALAR_ODE_SETTINGS.showSlopeField,
  slopeDensity: DEFAULT_SCALAR_ODE_SETTINGS.slopeDensity,
  slopeLength: DEFAULT_SCALAR_ODE_SETTINGS.slopeLength,
  slopeLineWidth: DEFAULT_SCALAR_ODE_SETTINGS.slopeLineWidth,
  slopeColor: DEFAULT_SCALAR_ODE_SETTINGS.slopeColor,
  showSolutions: DEFAULT_SCALAR_ODE_SETTINGS.showSolutions,
  solutionLineWidth: DEFAULT_SCALAR_ODE_SETTINGS.solutionLineWidth,
  solver: { ...DEFAULT_ODE_SOLVER_SCALAR },
  initialConditions: [],
};

export function resolveRealFunctionOde(
  config?: Partial<RealFunctionOdeConfig>,
): RealFunctionOdeConfig {
  return {
    ...DEFAULT_REAL_FUNCTION_ODE,
    ...(config ?? {}),
    solver: {
      ...DEFAULT_ODE_SOLVER_SCALAR,
      ...(config?.solver ?? {}),
    },
    initialConditions: config?.initialConditions ?? [],
  };
}

export const DEFAULT_DYNAMIC_SYSTEM_SETTINGS = {
  pExpr: "y",
  qExpr: "-x + (1 - x^2) * y",
  showDirectionField: true,
  showTrajectories: true,
  trajectoryLineWidth: 1.9,
  showTrajectoryArrows: true,
  showNullclineX: true,
  nullclineXColor: "#dc2626",
  showNullclineY: true,
  nullclineYColor: "#2563eb",
  nullclineLineWidth: 1.5,
  showEquilibria: true,
} as const;

export const DEFAULT_VECTOR_FIELD_DYNAMICAL_SYSTEM: VectorFieldDynamicalSystemConfig =
  {
    enabled: false,
    showDirectionField: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.showDirectionField,
    showTrajectories: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.showTrajectories,
    trajectoryLineWidth: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.trajectoryLineWidth,
    showTrajectoryArrows: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.showTrajectoryArrows,
    showNullclineX: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.showNullclineX,
    nullclineXColor: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.nullclineXColor,
    showNullclineY: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.showNullclineY,
    nullclineYColor: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.nullclineYColor,
    nullclineLineWidth: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.nullclineLineWidth,
    showEquilibria: DEFAULT_DYNAMIC_SYSTEM_SETTINGS.showEquilibria,
    solver: { ...DEFAULT_ODE_SOLVER_SYSTEM },
    initialConditions: [],
  };

export function resolveVectorFieldDynamicalSystem(
  config?: Partial<VectorFieldDynamicalSystemConfig>,
): VectorFieldDynamicalSystemConfig {
  return {
    ...DEFAULT_VECTOR_FIELD_DYNAMICAL_SYSTEM,
    ...(config ?? {}),
    solver: {
      ...DEFAULT_ODE_SOLVER_SYSTEM,
      ...(config?.solver ?? {}),
    },
    initialConditions: config?.initialConditions
      ? config.initialConditions.map((ic) => ({ ...ic }))
      : [],
  };
}

export function migrateDynamicSystemToQuiver(
  legacy: LegacyDynamicSystemItem,
): QuiverFieldItem & { rampId: RampId } {
  return {
    id: legacy.id,
    kind: "quiver",
    name: legacy.name,
    pExpr: legacy.pExpr,
    qExpr: legacy.qExpr,
    mode: legacy.mode ?? "quiver",
    density: legacy.density,
    scale: legacy.scale,
    normalize: legacy.normalize,
    headSize: legacy.headSize,
    colorByMagnitude: legacy.colorByMagnitude,
    rampId: legacy.rampId ?? "plasma",
    color: legacy.color,
    streamDensity: legacy.streamDensity,
    streamMaxLength: legacy.streamMaxLength,
    streamStepSize: legacy.streamStepSize,
    streamDirection: legacy.streamDirection,
    streamShowArrows: legacy.streamShowArrows,
    streamArrowSize: legacy.streamArrowSize,
    streamArrowSpacing: legacy.streamArrowSpacing,
    streamLineWidth: legacy.streamLineWidth,
    streamColorByMagnitude: legacy.streamColorByMagnitude,
    divergence: legacy.divergence ? { ...legacy.divergence } : undefined,
    curl: legacy.curl ? { ...legacy.curl } : undefined,
    inspectionPoints: legacy.inspectionPoints
      ? legacy.inspectionPoints.map((pt) => ({ ...pt }))
      : undefined,
    dynamicalSystem: {
      enabled: true,
      showDirectionField: legacy.showDirectionField,
      showTrajectories: legacy.showTrajectories,
      trajectoryLineWidth: legacy.trajectoryLineWidth,
      showTrajectoryArrows: legacy.showTrajectoryArrows,
      showNullclineX: legacy.showNullclineX,
      nullclineXColor: legacy.nullclineXColor,
      showNullclineY: legacy.showNullclineY,
      nullclineYColor: legacy.nullclineYColor,
      nullclineLineWidth: legacy.nullclineLineWidth,
      showEquilibria: legacy.showEquilibria,
      solver: {
        ...DEFAULT_ODE_SOLVER_SYSTEM,
        ...legacy.solver,
      },
      initialConditions: legacy.initialConditions.map((ic) => ({ ...ic })),
    },
    visible: legacy.visible,
  };
}

export function migrateVisualizationItems(
  items: ReadonlyArray<VisualizationItem | LegacyDynamicSystemItem>,
): VisualizationItem[] {
  return items.map((item) =>
    item.kind === "dynamicSystem" ? migrateDynamicSystemToQuiver(item) : item,
  );
}

const SUBSCRIPT_DIGITS: Record<string, string> = {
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

function makeSubscript(num: number): string {
  return String(num)
    .split("")
    .map((ch) => SUBSCRIPT_DIGITS[ch] ?? ch)
    .join("");
}

export function nextOdeIcLabel(existingLabels: string[], prefix = "C"): string {
  const used = new Set(existingLabels);
  for (let i = 1; i <= existingLabels.length + 1; i++) {
    const candidate = `${prefix}${makeSubscript(i)}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${prefix}${makeSubscript(existingLabels.length + 1)}`;
}

function padBounds(bounds: WorldBounds, padFactor = 0.6): WorldBounds {
  const spanX = Math.max(1e-3, bounds.xMax - bounds.xMin);
  const spanY = Math.max(1e-3, bounds.yMax - bounds.yMin);
  const padX = Math.max(2, spanX * padFactor);
  const padY = Math.max(2, spanY * padFactor);
  return {
    xMin: bounds.xMin - padX,
    xMax: bounds.xMax + padX,
    yMin: bounds.yMin - padY,
    yMax: bounds.yMax + padY,
  };
}

function insideBounds(x: number, y: number, b: WorldBounds): boolean {
  return x >= b.xMin && x <= b.xMax && y >= b.yMin && y <= b.yMax;
}

function sanitizeSolver(solver: OdeSolverConfig): OdeSolverConfig {
  return {
    method: solver.method === "rk4" ? "rk4" : "rk45",
    rtol: Math.max(
      1e-10,
      Math.min(1e-1, Number.isFinite(solver.rtol) ? solver.rtol : 1e-5),
    ),
    atol: Math.max(
      1e-12,
      Math.min(1e-1, Number.isFinite(solver.atol) ? solver.atol : 1e-7),
    ),
    maxStep: Math.max(
      1e-4,
      Math.min(5, Number.isFinite(solver.maxStep) ? solver.maxStep : 0.25),
    ),
    minStep: Math.max(
      1e-9,
      Math.min(0.1, Number.isFinite(solver.minStep) ? solver.minStep : 1e-6),
    ),
    fixedStep: Math.max(
      1e-4,
      Math.min(2, Number.isFinite(solver.fixedStep) ? solver.fixedStep : 0.04),
    ),
    maxSteps: Math.max(
      10,
      Math.min(
        20000,
        Math.round(Number.isFinite(solver.maxSteps) ? solver.maxSteps : 2000),
      ),
    ),
    tMax: Math.max(
      0.1,
      Math.min(500, Number.isFinite(solver.tMax) ? solver.tMax : 20),
    ),
    direction:
      solver.direction === "forward" || solver.direction === "backward"
        ? solver.direction
        : "both",
  };
}

// Dormand-Prince RK45 Butcher tableau coefficients
const A21 = 1 / 5;
const A31 = 3 / 40;
const A32 = 9 / 40;
const A41 = 44 / 45;
const A42 = -56 / 15;
const A43 = 32 / 9;
const A51 = 19372 / 6561;
const A52 = -25360 / 2187;
const A53 = 64448 / 6561;
const A54 = -212 / 729;
const A61 = 9017 / 3168;
const A62 = -355 / 33;
const A63 = 46732 / 5247;
const A64 = 49 / 176;
const A65 = -5103 / 18656;

// 5th-order solution weights (also A7i for FSAL)
const B1 = 35 / 384;
const B3 = 500 / 1113;
const B4 = 125 / 192;
const B5 = -2187 / 6784;
const B6 = 11 / 84;

// Error estimate weights (5th - 4th order)
const E1 = 71 / 57600;
const E3 = -71 / 16695;
const E4 = 71 / 1920;
const E5 = -17253 / 339200;
const E6 = 22 / 525;
const E7 = -1 / 40;

interface OneWayResult {
  points: OdePoint[];
  stepsTaken: number;
  termination: OdeTerminationReason;
}

function integrateScalarOneWay(
  fn: Scalar2DEvaluator,
  x0: number,
  y0: number,
  dir: 1 | -1,
  s: OdeSolverConfig,
  clip: WorldBounds,
): OneWayResult {
  const MAX_DERIV = 1e6;
  const spanY = Math.max(1, clip.yMax - clip.yMin);
  const MAX_JUMP = spanY * 1.5;

  const f0 = fn(x0, y0);
  if (!Number.isFinite(f0) || Math.abs(f0) > MAX_DERIV) {
    return {
      points:
        Number.isFinite(x0) && Number.isFinite(y0)
          ? [{ x: x0, y: y0, t: x0 }]
          : [],
      stepsTaken: 0,
      termination: "singularity",
    };
  }

  const points: OdePoint[] = [{ x: x0, y: y0, t: x0 }];
  let x = x0;
  let y = y0;
  let k1 = f0;
  let traveled = 0;
  let stepsTaken = 0;
  let hMag =
    s.method === "rk4"
      ? Math.min(s.fixedStep, s.tMax)
      : Math.min(s.maxStep, Math.max(s.minStep * 10, s.tMax / 80));

  while (stepsTaken < s.maxSteps && traveled < s.tMax) {
    const remaining = s.tMax - traveled;
    if (remaining <= 1e-12) break;
    const stepMag = Math.min(hMag, remaining);
    const h = dir * stepMag;

    if (s.method === "rk4") {
      const k1v = fn(x, y);
      const k2v = fn(x + 0.5 * h, y + 0.5 * h * k1v);
      const k3v = fn(x + 0.5 * h, y + 0.5 * h * k2v);
      const k4v = fn(x + h, y + h * k3v);
      if (
        ![k1v, k2v, k3v, k4v].every(
          (v) => Number.isFinite(v) && Math.abs(v) <= MAX_DERIV,
        )
      ) {
        return { points, stepsTaken, termination: "singularity" };
      }
      const nx = x + h;
      const ny = y + (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      if (
        !Number.isFinite(nx) ||
        !Number.isFinite(ny) ||
        Math.abs(ny - y) > MAX_JUMP
      ) {
        return { points, stepsTaken, termination: "singularity" };
      }
      x = nx;
      y = ny;
      traveled += stepMag;
      stepsTaken++;
      points.push({ x, y, t: x });
      if (!insideBounds(x, y, clip)) {
        return { points, stepsTaken, termination: "domain" };
      }
      continue;
    }

    // Dormand-Prince RK45 with FSAL
    const k2 = fn(x + h * (1 / 5), y + h * (A21 * k1));
    const k3 = fn(x + h * (3 / 10), y + h * (A31 * k1 + A32 * k2));
    const k4 = fn(x + h * (4 / 5), y + h * (A41 * k1 + A42 * k2 + A43 * k3));
    const k5 = fn(
      x + h * (8 / 9),
      y + h * (A51 * k1 + A52 * k2 + A53 * k3 + A54 * k4),
    );
    const k6 = fn(
      x + h,
      y + h * (A61 * k1 + A62 * k2 + A63 * k3 + A64 * k4 + A65 * k5),
    );
    if (
      ![k2, k3, k4, k5, k6].every(
        (v) => Number.isFinite(v) && Math.abs(v) <= MAX_DERIV,
      )
    ) {
      if (stepMag <= s.minStep * 1.5) {
        return { points, stepsTaken, termination: "singularity" };
      }
      hMag = Math.max(s.minStep, stepMag * 0.35);
      stepsTaken++;
      continue;
    }

    const nx = x + h;
    const ny = y + h * (B1 * k1 + B3 * k3 + B4 * k4 + B5 * k5 + B6 * k6);
    const k7 = fn(nx, ny);
    if (
      !Number.isFinite(ny) ||
      !Number.isFinite(k7) ||
      Math.abs(k7) > MAX_DERIV
    ) {
      if (stepMag <= s.minStep * 1.5) {
        return { points, stepsTaken, termination: "singularity" };
      }
      hMag = Math.max(s.minStep, stepMag * 0.35);
      stepsTaken++;
      continue;
    }

    const err = Math.abs(
      h * (E1 * k1 + E3 * k3 + E4 * k4 + E5 * k5 + E6 * k6 + E7 * k7),
    );
    const scale = s.atol + s.rtol * Math.max(Math.abs(y), Math.abs(ny));
    const errNorm = err / Math.max(scale, 1e-18);

    if (errNorm <= 1 || stepMag <= s.minStep * 1.01) {
      if (Math.abs(ny - y) > MAX_JUMP && stepMag <= s.minStep * 2) {
        return { points, stepsTaken, termination: "singularity" };
      }
      x = nx;
      y = ny;
      k1 = k7;
      traveled += stepMag;
      stepsTaken++;
      points.push({ x, y, t: x });

      if (!insideBounds(x, y, clip)) {
        return { points, stepsTaken, termination: "domain" };
      }
      if (stepMag <= s.minStep * 1.01 && errNorm > 10) {
        return { points, stepsTaken, termination: "stiff" };
      }

      const factor =
        errNorm === 0
          ? 4.0
          : Math.min(4.0, Math.max(0.2, 0.9 * errNorm ** -0.2));
      hMag = Math.min(s.maxStep, Math.max(s.minStep, stepMag * factor));
    } else {
      const factor = Math.max(0.2, Math.min(0.8, 0.9 * errNorm ** -0.25));
      hMag = Math.max(s.minStep, stepMag * factor);
      stepsTaken++;
    }
  }

  return {
    points,
    stepsTaken,
    termination: traveled >= s.tMax - 1e-9 ? "span" : "maxSteps",
  };
}

export function integrateScalarOde(
  fn: Scalar2DEvaluator,
  x0: number,
  y0: number,
  solver: OdeSolverConfig,
  viewBounds: WorldBounds,
  directionOverride?: OdeDirection,
): OdeIntegrationResult {
  if (!Number.isFinite(x0) || !Number.isFinite(y0)) {
    return { polylines: [], stepsTaken: 0, termination: "singularity" };
  }
  const s = sanitizeSolver(solver);
  const dirMode = directionOverride ?? s.direction;
  const clip = padBounds(viewBounds, 0.65);
  // Always ensure the initial condition itself lies within integration clip
  const effectiveClip: WorldBounds = {
    xMin: Math.min(clip.xMin, x0 - 1),
    xMax: Math.max(clip.xMax, x0 + 1),
    yMin: Math.min(clip.yMin, y0 - 1),
    yMax: Math.max(clip.yMax, y0 + 1),
  };

  if (dirMode === "forward") {
    const fwd = integrateScalarOneWay(fn, x0, y0, 1, s, effectiveClip);
    return {
      polylines: fwd.points.length >= 2 ? [fwd.points] : [],
      stepsTaken: fwd.stepsTaken,
      termination: fwd.termination,
    };
  }

  if (dirMode === "backward") {
    const bwd = integrateScalarOneWay(fn, x0, y0, -1, s, effectiveClip);
    const ordered = bwd.points.slice().reverse();
    return {
      polylines: ordered.length >= 2 ? [ordered] : [],
      stepsTaken: bwd.stepsTaken,
      termination: bwd.termination,
    };
  }

  const bwd = integrateScalarOneWay(fn, x0, y0, -1, s, effectiveClip);
  const fwd = integrateScalarOneWay(fn, x0, y0, 1, s, effectiveClip);
  const combined: OdePoint[] = [];
  for (let i = bwd.points.length - 1; i >= 1; i--) combined.push(bwd.points[i]);
  for (let i = 0; i < fwd.points.length; i++) combined.push(fwd.points[i]);

  const termOrder: Record<OdeTerminationReason, number> = {
    singularity: 4,
    stiff: 3,
    maxSteps: 2,
    domain: 1,
    span: 0,
    stationary: 0,
  };
  const termination =
    termOrder[fwd.termination] >= termOrder[bwd.termination]
      ? fwd.termination
      : bwd.termination;

  return {
    polylines: combined.length >= 2 ? [combined] : [],
    stepsTaken: bwd.stepsTaken + fwd.stepsTaken,
    termination,
  };
}

function integrateSystemOneWay(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  x0: number,
  y0: number,
  dir: 1 | -1,
  s: OdeSolverConfig,
  clip: WorldBounds,
): OneWayResult {
  const MAX_SPEED = 1e6;
  const p0 = pFn(x0, y0);
  const q0 = qFn(x0, y0);
  if (!Number.isFinite(p0) || !Number.isFinite(q0)) {
    return {
      points:
        Number.isFinite(x0) && Number.isFinite(y0)
          ? [{ x: x0, y: y0, t: 0 }]
          : [],
      stepsTaken: 0,
      termination: "singularity",
    };
  }
  if (Math.hypot(p0, q0) < 1e-10) {
    return {
      points: [{ x: x0, y: y0, t: 0 }],
      stepsTaken: 0,
      termination: "stationary",
    };
  }

  const points: OdePoint[] = [{ x: x0, y: y0, t: 0 }];
  let x = x0;
  let y = y0;
  let t = 0;
  let k1x = p0;
  let k1y = q0;
  let traveled = 0;
  let stepsTaken = 0;
  let hMag =
    s.method === "rk4"
      ? Math.min(s.fixedStep, s.tMax)
      : Math.min(s.maxStep, Math.max(s.minStep * 10, s.tMax / 120));

  while (stepsTaken < s.maxSteps && traveled < s.tMax) {
    const remaining = s.tMax - traveled;
    if (remaining <= 1e-12) break;
    const stepMag = Math.min(hMag, remaining);
    const h = dir * stepMag;

    if (s.method === "rk4") {
      const a1 = pFn(x, y);
      const b1 = qFn(x, y);
      const a2 = pFn(x + 0.5 * h * a1, y + 0.5 * h * b1);
      const b2 = qFn(x + 0.5 * h * a1, y + 0.5 * h * b1);
      const a3 = pFn(x + 0.5 * h * a2, y + 0.5 * h * b2);
      const b3 = qFn(x + 0.5 * h * a2, y + 0.5 * h * b2);
      const a4 = pFn(x + h * a3, y + h * b3);
      const b4 = qFn(x + h * a3, y + h * b3);
      if (
        ![a1, b1, a2, b2, a3, b3, a4, b4].every(
          (v) => Number.isFinite(v) && Math.abs(v) <= MAX_SPEED,
        )
      ) {
        return { points, stepsTaken, termination: "singularity" };
      }
      const nx = x + (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
      const ny = y + (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
        return { points, stepsTaken, termination: "singularity" };
      }
      x = nx;
      y = ny;
      t += h;
      traveled += stepMag;
      stepsTaken++;
      points.push({ x, y, t });
      if (!insideBounds(x, y, clip)) {
        return { points, stepsTaken, termination: "domain" };
      }
      continue;
    }

    // Dormand-Prince RK45 with FSAL
    const x2 = x + h * (A21 * k1x);
    const y2 = y + h * (A21 * k1y);
    const k2x = pFn(x2, y2);
    const k2y = qFn(x2, y2);

    const x3 = x + h * (A31 * k1x + A32 * k2x);
    const y3 = y + h * (A31 * k1y + A32 * k2y);
    const k3x = pFn(x3, y3);
    const k3y = qFn(x3, y3);

    const x4 = x + h * (A41 * k1x + A42 * k2x + A43 * k3x);
    const y4 = y + h * (A41 * k1y + A42 * k2y + A43 * k3y);
    const k4x = pFn(x4, y4);
    const k4y = qFn(x4, y4);

    const x5 = x + h * (A51 * k1x + A52 * k2x + A53 * k3x + A54 * k4x);
    const y5 = y + h * (A51 * k1y + A52 * k2y + A53 * k3y + A54 * k4y);
    const k5x = pFn(x5, y5);
    const k5y = qFn(x5, y5);

    const x6 =
      x + h * (A61 * k1x + A62 * k2x + A63 * k3x + A64 * k4x + A65 * k5x);
    const y6 =
      y + h * (A61 * k1y + A62 * k2y + A63 * k3y + A64 * k4y + A65 * k5y);
    const k6x = pFn(x6, y6);
    const k6y = qFn(x6, y6);

    if (
      ![k2x, k2y, k3x, k3y, k4x, k4y, k5x, k5y, k6x, k6y].every(
        (v) => Number.isFinite(v) && Math.abs(v) <= MAX_SPEED,
      )
    ) {
      if (stepMag <= s.minStep * 1.5) {
        return { points, stepsTaken, termination: "singularity" };
      }
      hMag = Math.max(s.minStep, stepMag * 0.35);
      stepsTaken++;
      continue;
    }

    const nx = x + h * (B1 * k1x + B3 * k3x + B4 * k4x + B5 * k5x + B6 * k6x);
    const ny = y + h * (B1 * k1y + B3 * k3y + B4 * k4y + B5 * k5y + B6 * k6y);
    const k7x = pFn(nx, ny);
    const k7y = qFn(nx, ny);

    if (
      !Number.isFinite(nx) ||
      !Number.isFinite(ny) ||
      !Number.isFinite(k7x) ||
      !Number.isFinite(k7y) ||
      Math.abs(k7x) > MAX_SPEED ||
      Math.abs(k7y) > MAX_SPEED
    ) {
      if (stepMag <= s.minStep * 1.5) {
        return { points, stepsTaken, termination: "singularity" };
      }
      hMag = Math.max(s.minStep, stepMag * 0.35);
      stepsTaken++;
      continue;
    }

    const errX = Math.abs(
      h * (E1 * k1x + E3 * k3x + E4 * k4x + E5 * k5x + E6 * k6x + E7 * k7x),
    );
    const errY = Math.abs(
      h * (E1 * k1y + E3 * k3y + E4 * k4y + E5 * k5y + E6 * k6y + E7 * k7y),
    );
    const scaleX = s.atol + s.rtol * Math.max(Math.abs(x), Math.abs(nx));
    const scaleY = s.atol + s.rtol * Math.max(Math.abs(y), Math.abs(ny));
    const errNorm =
      Math.hypot(
        errX / Math.max(scaleX, 1e-18),
        errY / Math.max(scaleY, 1e-18),
      ) * Math.SQRT1_2;

    if (errNorm <= 1 || stepMag <= s.minStep * 1.01) {
      x = nx;
      y = ny;
      t += h;
      k1x = k7x;
      k1y = k7y;
      traveled += stepMag;
      stepsTaken++;
      points.push({ x, y, t });

      if (!insideBounds(x, y, clip)) {
        return { points, stepsTaken, termination: "domain" };
      }
      if (Math.hypot(k7x, k7y) < 1e-10) {
        return { points, stepsTaken, termination: "stationary" };
      }
      if (stepMag <= s.minStep * 1.01 && errNorm > 10) {
        return { points, stepsTaken, termination: "stiff" };
      }

      const factor =
        errNorm === 0
          ? 4.0
          : Math.min(4.0, Math.max(0.2, 0.9 * errNorm ** -0.2));
      hMag = Math.min(s.maxStep, Math.max(s.minStep, stepMag * factor));
    } else {
      const factor = Math.max(0.2, Math.min(0.8, 0.9 * errNorm ** -0.25));
      hMag = Math.max(s.minStep, stepMag * factor);
      stepsTaken++;
    }
  }

  return {
    points,
    stepsTaken,
    termination: traveled >= s.tMax - 1e-9 ? "span" : "maxSteps",
  };
}

export function integrateDynamicSystem(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  x0: number,
  y0: number,
  solver: OdeSolverConfig,
  viewBounds: WorldBounds,
  directionOverride?: OdeDirection,
): OdeIntegrationResult {
  if (!Number.isFinite(x0) || !Number.isFinite(y0)) {
    return { polylines: [], stepsTaken: 0, termination: "singularity" };
  }
  const s = sanitizeSolver(solver);
  const dirMode = directionOverride ?? s.direction;
  const clip = padBounds(viewBounds, 0.65);
  const effectiveClip: WorldBounds = {
    xMin: Math.min(clip.xMin, x0 - 1),
    xMax: Math.max(clip.xMax, x0 + 1),
    yMin: Math.min(clip.yMin, y0 - 1),
    yMax: Math.max(clip.yMax, y0 + 1),
  };

  if (dirMode === "forward") {
    const fwd = integrateSystemOneWay(pFn, qFn, x0, y0, 1, s, effectiveClip);
    return {
      polylines: fwd.points.length >= 2 ? [fwd.points] : [],
      stepsTaken: fwd.stepsTaken,
      termination: fwd.termination,
    };
  }

  if (dirMode === "backward") {
    const bwd = integrateSystemOneWay(pFn, qFn, x0, y0, -1, s, effectiveClip);
    const ordered = bwd.points.slice().reverse();
    return {
      polylines: ordered.length >= 2 ? [ordered] : [],
      stepsTaken: bwd.stepsTaken,
      termination: bwd.termination,
    };
  }

  const bwd = integrateSystemOneWay(pFn, qFn, x0, y0, -1, s, effectiveClip);
  const fwd = integrateSystemOneWay(pFn, qFn, x0, y0, 1, s, effectiveClip);
  const combined: OdePoint[] = [];
  for (let i = bwd.points.length - 1; i >= 1; i--) combined.push(bwd.points[i]);
  for (let i = 0; i < fwd.points.length; i++) combined.push(fwd.points[i]);

  const termOrder: Record<OdeTerminationReason, number> = {
    singularity: 5,
    stiff: 4,
    maxSteps: 3,
    domain: 2,
    stationary: 1,
    span: 0,
  };
  const termination =
    termOrder[fwd.termination] >= termOrder[bwd.termination]
      ? fwd.termination
      : bwd.termination;

  return {
    polylines: combined.length >= 2 ? [combined] : [],
    stepsTaken: bwd.stepsTaken + fwd.stepsTaken,
    termination,
  };
}

/**
 * Computes evenly spaced screen-space arrowheads pointing in forward time (+t)
 * along integrated phase-portrait trajectories. Shared by GPU and SVG renderers.
 */
export function computeOdeFlowArrows(
  polylines: OdePoint[][],
  transform: ViewTransform,
  width: number,
  height: number,
  spacingPx = 110,
  headLen = 8,
  headHalf = 3.8,
): OdeFlowArrow[] {
  const arrows: OdeFlowArrow[] = [];
  const minSpacing = Math.max(48, spacingPx);
  for (const pts of polylines) {
    if (pts.length < 2) continue;
    let accum = minSpacing * 0.5;
    let prev = worldToScreen(pts[0].x, pts[0].y, transform);
    for (let i = 1; i < pts.length; i++) {
      const cur = worldToScreen(pts[i].x, pts[i].y, transform);
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 1e-4) continue;
      accum += segLen;
      if (accum >= minSpacing) {
        accum = 0;
        if (
          cur.x >= -12 &&
          cur.x <= width + 12 &&
          cur.y >= -12 &&
          cur.y <= height + 12
        ) {
          const ux = dx / segLen;
          const uy = dy / segLen;
          const px = -uy;
          const py = ux;
          arrows.push({
            x: cur.x,
            y: cur.y,
            wing1X: cur.x - ux * headLen + px * headHalf,
            wing1Y: cur.y - uy * headLen + py * headHalf,
            wing2X: cur.x - ux * headLen - px * headHalf,
            wing2Y: cur.y - uy * headLen - py * headHalf,
          });
        }
      }
      prev = cur;
    }
  }
  return arrows;
}

/**
 * Generates short unarrowed slope-field segments for dy/dx = f(x, y) in screen
 * space so visual angles match the rendered aspect ratio identically across
 * WebGPU/WebGL and SVG.
 */
export function buildSlopeFieldSegments(
  fn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  density: number,
  lengthFactor: number,
  color: RGBA,
  halfWidth: number,
): StrokeSegmentInstance[] {
  if (width <= 0 || height <= 0) return [];
  const bounds = getWorldBounds(transform, width, height);
  const cols = Math.max(6, Math.min(40, Math.round(density)));
  const aspect = height / Math.max(1, width);
  const rows = Math.max(5, Math.min(34, Math.round(cols * aspect)));
  const cellPxX = width / cols;
  const cellPxY = height / rows;
  const halfLen = Math.max(
    3,
    Math.min(
      28,
      0.5 *
        Math.min(cellPxX, cellPxY) *
        Math.max(0.25, Math.min(1.0, lengthFactor)),
    ),
  );
  const segments: StrokeSegmentInstance[] = [];

  for (let r = 0; r < rows; r++) {
    const wy = bounds.yMax - ((r + 0.5) / rows) * (bounds.yMax - bounds.yMin);
    for (let c = 0; c < cols; c++) {
      const wx = bounds.xMin + ((c + 0.5) / cols) * (bounds.xMax - bounds.xMin);
      const slope = fn(wx, wy);
      if (!Number.isFinite(slope)) continue;
      const s = worldToScreen(wx, wy, transform);
      const dx = transform.scaleX;
      const dy = -slope * transform.scaleY;
      const mag = Math.hypot(dx, dy);
      if (!Number.isFinite(mag) || mag < 1e-9) continue;
      const ux = dx / mag;
      const uy = dy / mag;
      segments.push({
        x1: s.x - ux * halfLen,
        y1: s.y - uy * halfLen,
        x2: s.x + ux * halfLen,
        y2: s.y + uy * halfLen,
        halfWidth,
        color,
      });
    }
  }
  return segments;
}

/**
 * Extracts zero-level nullcline segments (fn(x, y) = 0) using marching squares
 * with saddle disambiguation and pole/non-finite guards.
 */
export function buildNullclineSegments(
  fn: Scalar2DEvaluator,
  bounds: WorldBounds,
  cols = 140,
  rows = 100,
): WorldSegment[] {
  const cCount = Math.max(20, Math.min(240, Math.round(cols)));
  const rCount = Math.max(20, Math.min(180, Math.round(rows)));
  const dx = (bounds.xMax - bounds.xMin) / cCount;
  const dy = (bounds.yMax - bounds.yMin) / rCount;
  if (dx <= 0 || dy <= 0) return [];

  const grid = new Float64Array((cCount + 1) * (rCount + 1));
  for (let r = 0; r <= rCount; r++) {
    const wy = bounds.yMin + r * dy;
    for (let c = 0; c <= cCount; c++) {
      const wx = bounds.xMin + c * dx;
      grid[r * (cCount + 1) + c] = fn(wx, wy);
    }
  }

  const interp = (a: number, b: number, va: number, vb: number): number => {
    const denom = vb - va;
    if (Math.abs(denom) < 1e-18) return 0.5 * (a + b);
    const t = Math.max(0, Math.min(1, -va / denom));
    return a + t * (b - a);
  };

  const segments: WorldSegment[] = [];
  const MAX_JUMP_VAL = 1e4;

  for (let r = 0; r < rCount; r++) {
    const y0 = bounds.yMin + r * dy;
    const y1 = y0 + dy;
    for (let c = 0; c < cCount; c++) {
      const x0 = bounds.xMin + c * dx;
      const x1 = x0 + dx;
      const v0 = grid[r * (cCount + 1) + c]; // bottom-left
      const v1 = grid[r * (cCount + 1) + c + 1]; // bottom-right
      const v2 = grid[(r + 1) * (cCount + 1) + c + 1]; // top-right
      const v3 = grid[(r + 1) * (cCount + 1) + c]; // top-left
      if (![v0, v1, v2, v3].every(Number.isFinite)) continue;

      let mask = 0;
      if (v0 > 0) mask |= 1;
      if (v1 > 0) mask |= 2;
      if (v2 > 0) mask |= 4;
      if (v3 > 0) mask |= 8;
      if (mask === 0 || mask === 15) continue;

      // Pole / discontinuity guard: skip cells jumping wildly across zero
      const vMin = Math.min(v0, v1, v2, v3);
      const vMax = Math.max(v0, v1, v2, v3);
      if (vMax - vMin > MAX_JUMP_VAL) {
        const vm = fn(0.5 * (x0 + x1), 0.5 * (y0 + y1));
        if (
          !Number.isFinite(vm) ||
          Math.abs(vm) >
            Math.max(Math.abs(v0), Math.abs(v1), Math.abs(v2), Math.abs(v3)) * 2
        ) {
          continue;
        }
      }

      const bPt = { x: interp(x0, x1, v0, v1), y: y0 };
      const rPt = { x: x1, y: interp(y0, y1, v1, v2) };
      const tPt = { x: interp(x0, x1, v3, v2), y: y1 };
      const lPt = { x: x0, y: interp(y0, y1, v0, v3) };

      const push = (
        a: { x: number; y: number },
        b: { x: number; y: number },
      ) => {
        segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
      };

      switch (mask) {
        case 1:
        case 14:
          push(lPt, bPt);
          break;
        case 2:
        case 13:
          push(bPt, rPt);
          break;
        case 3:
        case 12:
          push(lPt, rPt);
          break;
        case 4:
        case 11:
          push(rPt, tPt);
          break;
        case 5: {
          const mid = 0.25 * (v0 + v1 + v2 + v3);
          if (mid > 0) {
            push(lPt, tPt);
            push(bPt, rPt);
          } else {
            push(lPt, bPt);
            push(rPt, tPt);
          }
          break;
        }
        case 6:
        case 9:
          push(bPt, tPt);
          break;
        case 7:
        case 8:
          push(lPt, tPt);
          break;
        case 10: {
          const mid = 0.25 * (v0 + v1 + v2 + v3);
          if (mid > 0) {
            push(lPt, bPt);
            push(rPt, tPt);
          } else {
            push(lPt, tPt);
            push(bPt, rPt);
          }
          break;
        }
      }
    }
  }
  return segments;
}

export function analyzeEquilibrium(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  x: number,
  y: number,
): EquilibriumAnalysis {
  const f = pFn(x, y);
  const g = qFn(x, y);
  const residual =
    Number.isFinite(f) && Number.isFinite(g)
      ? Math.hypot(f, g)
      : Number.POSITIVE_INFINITY;
  const h = Math.max(1e-5, 1e-5 * (1 + Math.max(Math.abs(x), Math.abs(y))));
  const j11 = (pFn(x + h, y) - pFn(x - h, y)) / (2 * h);
  const j12 = (pFn(x, y + h) - pFn(x, y - h)) / (2 * h);
  const j21 = (qFn(x + h, y) - qFn(x - h, y)) / (2 * h);
  const j22 = (qFn(x, y + h) - qFn(x, y - h)) / (2 * h);

  const trace = j11 + j22;
  const det = j11 * j22 - j12 * j21;
  const discriminant = trace * trace - 4 * det;
  const scale = Math.max(
    1,
    Math.abs(j11),
    Math.abs(j12),
    Math.abs(j21),
    Math.abs(j22),
  );
  const tolDet = 1e-5 * scale * scale;
  const tolRe = 1e-4 * scale;
  const tolDisc = 1e-6 * scale * scale;

  let lambda1: ComplexNumber;
  let lambda2: ComplexNumber;
  if (discriminant < -tolDisc) {
    const im = 0.5 * Math.sqrt(-discriminant);
    lambda1 = { re: 0.5 * trace, im };
    lambda2 = { re: 0.5 * trace, im: -im };
  } else {
    const s = Math.sqrt(Math.max(0, discriminant));
    lambda1 = { re: 0.5 * (trace - s), im: 0 };
    lambda2 = { re: 0.5 * (trace + s), im: 0 };
  }

  let category: EquilibriumCategory;
  let subtype: string;

  if (![j11, j12, j21, j22].every(Number.isFinite)) {
    category = "nonhyperbolic";
    subtype = "singular";
  } else if (Math.abs(det) <= tolDet) {
    category = "nonhyperbolic";
    subtype = "nonhyperbolic";
  } else if (det < 0) {
    category = "saddle";
    subtype = "saddle";
  } else if (discriminant < -tolDisc) {
    if (Math.abs(lambda1.re) <= tolRe) {
      category = "nonhyperbolic";
      subtype = "center";
    } else if (lambda1.re < 0) {
      category = "stable";
      subtype = "stable spiral";
    } else {
      category = "unstable";
      subtype = "unstable spiral";
    }
  } else if (Math.abs(lambda1.re) <= tolRe || Math.abs(lambda2.re) <= tolRe) {
    category = "nonhyperbolic";
    subtype = "nonhyperbolic";
  } else if (trace < 0) {
    category = "stable";
    subtype =
      Math.abs(discriminant) <= tolDisc ? "stable degenerate" : "stable node";
  } else {
    category = "unstable";
    subtype =
      Math.abs(discriminant) <= tolDisc
        ? "unstable degenerate"
        : "unstable node";
  }

  return {
    x: Math.abs(x) < 1e-9 ? 0 : x,
    y: Math.abs(y) < 1e-9 ? 0 : y,
    residual,
    jacobian: { j11, j12, j21, j22 },
    trace,
    det,
    discriminant,
    lambda1,
    lambda2,
    category,
    subtype,
  };
}

/**
 * Finds isolated equilibria (f(x, y) = 0, g(x, y) = 0) inside the given world
 * bounds using grid seeding + damped Newton-Raphson refinement, deduplication,
 * and analytical 2x2 Jacobian stability classification.
 */
export function findEquilibria(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  bounds: WorldBounds,
  gridSize = 26,
  maxResults = 24,
): EquilibriumAnalysis[] {
  const n = Math.max(10, Math.min(44, Math.round(gridSize)));
  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;
  if (spanX <= 0 || spanY <= 0) return [];
  const dx = spanX / n;
  const dy = spanY / n;

  const fGrid = new Float64Array((n + 1) * (n + 1));
  const gGrid = new Float64Array((n + 1) * (n + 1));
  for (let r = 0; r <= n; r++) {
    const wy = bounds.yMin + r * dy;
    for (let c = 0; c <= n; c++) {
      const wx = bounds.xMin + c * dx;
      const idx = r * (n + 1) + c;
      fGrid[idx] = pFn(wx, wy);
      gGrid[idx] = qFn(wx, wy);
    }
  }

  const hasSignChange = (
    a: number,
    b: number,
    c: number,
    d: number,
  ): boolean => {
    if (![a, b, c, d].every(Number.isFinite)) return false;
    const mn = Math.min(a, b, c, d);
    const mx = Math.max(a, b, c, d);
    return mn <= 0 && mx >= 0;
  };

  const seeds: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const i0 = r * (n + 1) + c;
      const i1 = i0 + 1;
      const i2 = i0 + (n + 1) + 1;
      const i3 = i0 + (n + 1);
      if (
        hasSignChange(fGrid[i0], fGrid[i1], fGrid[i2], fGrid[i3]) &&
        hasSignChange(gGrid[i0], gGrid[i1], gGrid[i2], gGrid[i3])
      ) {
        seeds.push({
          x: bounds.xMin + (c + 0.5) * dx,
          y: bounds.yMin + (r + 0.5) * dy,
        });
      }
    }
  }

  const padX = spanX * 0.08;
  const padY = spanY * 0.08;
  const searchBounds: WorldBounds = {
    xMin: bounds.xMin - padX,
    xMax: bounds.xMax + padX,
    yMin: bounds.yMin - padY,
    yMax: bounds.yMax + padY,
  };
  const mergeTol = Math.max(1e-3, Math.max(spanX, spanY) * 0.012);
  const found: EquilibriumAnalysis[] = [];

  const refine = (sx: number, sy: number): { x: number; y: number } | null => {
    let x = sx;
    let y = sy;
    for (let iter = 0; iter < 30; iter++) {
      const f = pFn(x, y);
      const g = qFn(x, y);
      if (!Number.isFinite(f) || !Number.isFinite(g)) return null;
      const res = Math.hypot(f, g);
      if (res < 1e-8) return { x, y };

      const h = Math.max(1e-6, 1e-5 * (1 + Math.max(Math.abs(x), Math.abs(y))));
      const j11 = (pFn(x + h, y) - pFn(x - h, y)) / (2 * h);
      const j12 = (pFn(x, y + h) - pFn(x, y - h)) / (2 * h);
      const j21 = (qFn(x + h, y) - qFn(x - h, y)) / (2 * h);
      const j22 = (qFn(x, y + h) - qFn(x, y - h)) / (2 * h);
      if (![j11, j12, j21, j22].every(Number.isFinite)) return null;

      let det = j11 * j22 - j12 * j21;
      let d11 = j11;
      let d22 = j22;
      if (Math.abs(det) < 1e-12) {
        // Small damping for near-singular Jacobian
        const lam = 1e-4;
        d11 += lam;
        d22 += lam;
        det = d11 * d22 - j12 * j21;
        if (Math.abs(det) < 1e-14) return null;
      }

      const stepX = -(d22 * f - j12 * g) / det;
      const stepY = -(-j21 * f + d11 * g) / det;
      if (!Number.isFinite(stepX) || !Number.isFinite(stepY)) return null;

      let alpha = 1.0;
      let accepted = false;
      for (let ls = 0; ls < 8; ls++) {
        const nx = x + alpha * stepX;
        const ny = y + alpha * stepY;
        if (!insideBounds(nx, ny, searchBounds)) {
          alpha *= 0.5;
          continue;
        }
        const nf = pFn(nx, ny);
        const ng = qFn(nx, ny);
        if (
          Number.isFinite(nf) &&
          Number.isFinite(ng) &&
          Math.hypot(nf, ng) < res
        ) {
          x = nx;
          y = ny;
          accepted = true;
          break;
        }
        alpha *= 0.5;
      }
      if (!accepted) {
        return res < 1e-5 ? { x, y } : null;
      }
      if (Math.hypot(alpha * stepX, alpha * stepY) < 1e-9) {
        const finalRes = Math.hypot(pFn(x, y), qFn(x, y));
        return finalRes < 1e-5 ? { x, y } : null;
      }
    }
    const finalRes = Math.hypot(pFn(x, y), qFn(x, y));
    return finalRes < 1e-5 ? { x, y } : null;
  };

  for (const seed of seeds) {
    const sol = refine(seed.x, seed.y);
    if (!sol || !insideBounds(sol.x, sol.y, bounds)) continue;
    if (found.some((e) => Math.hypot(e.x - sol.x, e.y - sol.y) <= mergeTol))
      continue;
    const eq = analyzeEquilibrium(pFn, qFn, sol.x, sol.y);
    if (eq.residual <= 1e-5) {
      found.push(eq);
      if (found.length >= maxResults) break;
    }
  }

  // Deterministic ordering by x then y
  found.sort((a, b) => (Math.abs(a.x - b.x) > 1e-3 ? a.x - b.x : a.y - b.y));
  return found;
}

function fmtNum(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return "—";
  const cleaned = Math.abs(v) < 1e-9 ? 0 : v;
  if (Math.abs(cleaned) === 0) return "0";
  if (Math.abs(cleaned) >= 1000 || Math.abs(cleaned) < 0.01) {
    return cleaned.toExponential(1);
  }
  return cleaned.toFixed(digits);
}

export function formatEigenvaluePair(eq: EquilibriumAnalysis): string {
  if (Math.abs(eq.lambda1.im) > 1e-6) {
    return `${fmtNum(eq.lambda1.re)}±${fmtNum(Math.abs(eq.lambda1.im))}i`;
  }
  return `${fmtNum(eq.lambda1.re)}, ${fmtNum(eq.lambda2.re)}`;
}

/**
 * Formats a compact single-line equilibrium label using only characters present
 * in lib/graphing/glyphAtlas.ts.
 */
export function formatEquilibriumCompactReadout(
  eq: EquilibriumAnalysis,
): string {
  return `${eq.subtype}  (${fmtNum(eq.x)}, ${fmtNum(eq.y)})  λ=${formatEigenvaluePair(eq)}`;
}

export function formatTerminationNote(reason: OdeTerminationReason): string {
  switch (reason) {
    case "span":
      return "Reached span limit";
    case "domain":
      return "Stopped: left domain";
    case "singularity":
      return "Stopped: singularity";
    case "stiff":
      return "Stopped: stiff / step floor";
    case "maxSteps":
      return "Stopped: max steps";
    case "stationary":
      return "At equilibrium";
  }
}
