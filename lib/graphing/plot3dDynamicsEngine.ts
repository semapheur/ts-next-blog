import {
  analyzeEquilibrium3D,
  findEquilibria3D,
  integrateDynamicSystem3D,
  type EquilibriumAnalysis3D,
  type Matrix3x3,
  type Ode3DPoint,
  type Scalar3DEvaluator,
} from "./plot3dOdeEngine";
import {
  v3Add,
  v3Cross,
  v3Dot,
  v3Len,
  v3Normalize,
  v3Scale,
  v3Sub,
} from "./plot3dMath";
import type {
  Attractors3DConfig,
  Basins3DConfig,
  Bifurcation3DConfig,
  Bounds3D,
  Dynamics3DAccuracyConfig,
  Dynamics3DSliceAxis,
  Lyapunov3DConfig,
  Manifolds3DConfig,
  Poincare3DConfig,
  PoincareCrossingDirection,
  Vec3,
} from "./plot3dTypes";
import type { OdeSolverConfig } from "./types";

// ============================================================================
// Default Configurations
// ============================================================================

export function makeDefaultDynamics3DAccuracy(): Dynamics3DAccuracyConfig {
  return {
    backend: "auto",
    progressive: true,
    maxHorizon: 40,
    tolerance: 1e-5,
  };
}

export function makeDefaultBasins3D(): Basins3DConfig {
  return {
    enabled: false,
    resolution: 28,
    adaptiveRefinement: true,
    convergenceRadius: 0.25,
    divergenceCeiling: 12,
    sliceAxis: "xy",
    sliceOffset: 0,
    showSlice: true,
    showBoundaryPoints: true,
    showVolumeCloud: false,
    horizon: 28,
  };
}

export function makeDefaultAttractors3D(): Attractors3DConfig {
  return {
    enabled: false,
    transientTime: 10,
    sampleTime: 24,
    showPointCloud: true,
    pointSize: 2.2,
    pointOpacity: 0.72,
    sampleSeeds: 6,
  };
}

export function makeDefaultManifolds3D(): Manifolds3DConfig {
  return {
    enabled: true,
    showStable: true,
    showUnstable: true,
    seedOffset: 0.08,
    horizon: 12,
    patchRings: 14,
  };
}

export function makeDefaultLyapunov3D(): Lyapunov3DConfig {
  return {
    enabled: false,
    computeFullSpectrum: false,
    renormInterval: 0.2,
    transientTime: 4,
    horizon: 36,
    colorTrajectoriesByStretching: false,
    showFtleSlice: false,
    showFtleVolume: false,
    ftleSliceAxis: "xy",
    ftleSliceOffset: 0,
    ftleResolution: 22,
    ftleHorizon: 6,
  };
}

export function makeDefaultPoincare3D(): Poincare3DConfig {
  return {
    enabled: false,
    center: { x: 0, y: 0, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
    halfExtent: 4,
    direction: "positive",
    showPlane: true,
    showMarkers: true,
    markerSize: 4.5,
    maxCrossings: 120,
    horizon: 45,
  };
}

export function makeDefaultBifurcation3D(
  parameterName = "r",
): Bifurcation3DConfig {
  return {
    enabled: false,
    parameterName,
    paramMin: 0.5,
    paramMax: 3.5,
    steps: 48,
    observable: "poincare",
    computeLyapunov: true,
    continueEquilibria: true,
    transientTime: 12,
    sampleTime: 20,
  };
}

export interface StrangeAttractorPreset3D {
  id: string;
  name: string;
  group: "classic" | "sprott";
  paramLabel: string;
  pExpr: string;
  qExpr: string;
  rExpr: string;
  params: Record<string, number>;
  ic: Vec3;
  bounds: Bounds3D;
  tMax: number;
  fixedStep: number;
  maxStep: number;
  maxSteps: number;
  bifurcation?: { parameterName: string; paramMin: number; paramMax: number };
}

/**
 * Canonical continuous-time 3D strange attractor presets with standard parameters,
 * initial conditions, suggested framing bounds, and integration horizons.
 */
export const STRANGE_ATTRACTOR_PRESETS_3D: StrangeAttractorPreset3D[] = [
  {
    id: "lorenz",
    name: "Lorenz",
    group: "classic",
    paramLabel: "σ = 10, ρ = 28, β = 8/3",
    pExpr: "σ * (y - x)",
    qExpr: "x * (ρ - z) - y",
    rExpr: "x * y - β * z",
    params: { σ: 10, ρ: 28, β: 8 / 3 },
    ic: { x: 1, y: 1, z: 1 },
    bounds: { xMin: -25, xMax: 25, yMin: -30, yMax: 30, zMin: 0, zMax: 52 },
    tMax: 40,
    fixedStep: 0.01,
    maxStep: 0.04,
    maxSteps: 6000,
    bifurcation: { parameterName: "ρ", paramMin: 0.5, paramMax: 32 },
  },
  {
    id: "rossler",
    name: "Rössler",
    group: "classic",
    paramLabel: "a = 0.2, b = 0.2, c = 5.7",
    pExpr: "-y - z",
    qExpr: "x + a * y",
    rExpr: "b + z * (x - c)",
    params: { a: 0.2, b: 0.2, c: 5.7 },
    ic: { x: 0.1, y: 0, z: 0 },
    bounds: { xMin: -14, xMax: 16, yMin: -14, yMax: 14, zMin: -2, zMax: 26 },
    tMax: 120,
    fixedStep: 0.025,
    maxStep: 0.08,
    maxSteps: 8000,
    bifurcation: { parameterName: "c", paramMin: 2.0, paramMax: 6.5 },
  },
  {
    id: "chen",
    name: "Chen",
    group: "classic",
    paramLabel: "a = 35, b = 3, c = 28",
    pExpr: "a * (y - x)",
    qExpr: "(c - a) * x - x * z + c * y",
    rExpr: "x * y - b * z",
    params: { a: 35, b: 3, c: 28 },
    ic: { x: -0.1, y: 0.5, z: -0.6 },
    bounds: { xMin: -30, xMax: 30, yMin: -30, yMax: 30, zMin: 0, zMax: 52 },
    tMax: 24,
    fixedStep: 0.005,
    maxStep: 0.02,
    maxSteps: 8000,
    bifurcation: { parameterName: "c", paramMin: 20, paramMax: 32 },
  },
  {
    id: "lu",
    name: "Lü",
    group: "classic",
    paramLabel: "a = 36, b = 3, c = 20",
    pExpr: "a * (y - x)",
    qExpr: "-x * z + c * y",
    rExpr: "x * y - b * z",
    params: { a: 36, b: 3, c: 20 },
    ic: { x: 0.1, y: 0.3, z: -0.6 },
    bounds: { xMin: -30, xMax: 30, yMin: -32, yMax: 32, zMin: 0, zMax: 48 },
    tMax: 28,
    fixedStep: 0.006,
    maxStep: 0.025,
    maxSteps: 8000,
    bifurcation: { parameterName: "c", paramMin: 12, paramMax: 28 },
  },
  {
    id: "thomas",
    name: "Thomas cyclically symmetric",
    group: "classic",
    paramLabel: "b = 0.208186",
    pExpr: "sin(y) - b * x",
    qExpr: "sin(z) - b * y",
    rExpr: "sin(x) - b * z",
    params: { b: 0.208186 },
    ic: { x: 1.1, y: 1.1, z: -0.01 },
    bounds: {
      xMin: -5.5,
      xMax: 5.5,
      yMin: -5.5,
      yMax: 5.5,
      zMin: -5.5,
      zMax: 5.5,
    },
    tMax: 180,
    fixedStep: 0.05,
    maxStep: 0.12,
    maxSteps: 8000,
    bifurcation: { parameterName: "b", paramMin: 0.1, paramMax: 0.35 },
  },
  {
    id: "halvorsen",
    name: "Halvorsen",
    group: "classic",
    paramLabel: "a = 1.4",
    pExpr: "-a * x - 4 * y - 4 * z - y^2",
    qExpr: "-a * y - 4 * z - 4 * x - z^2",
    rExpr: "-a * z - 4 * x - 4 * y - x^2",
    params: { a: 1.4 },
    ic: { x: -1.48, y: -1.51, z: 2.04 },
    bounds: { xMin: -14, xMax: 10, yMin: -14, yMax: 10, zMin: -14, zMax: 10 },
    tMax: 32,
    fixedStep: 0.008,
    maxStep: 0.03,
    maxSteps: 7000,
    bifurcation: { parameterName: "a", paramMin: 1.1, paramMax: 1.9 },
  },
  {
    id: "aizawa",
    name: "Aizawa",
    group: "classic",
    paramLabel: "a = 0.95, b = 0.7, c = 0.6, d = 3.5, e = 0.25, f = 0.1",
    pExpr: "(z - b) * x - d * y",
    qExpr: "d * x + (z - b) * y",
    rExpr: "c + a * z - (z^3) / 3 - (x^2 + y^2) * (1 + e * z) + f * z * x^3",
    params: { a: 0.95, b: 0.7, c: 0.6, d: 3.5, e: 0.25, f: 0.1 },
    ic: { x: 0.1, y: 0, z: 0 },
    bounds: {
      xMin: -2.2,
      xMax: 2.2,
      yMin: -2.2,
      yMax: 2.2,
      zMin: -1.2,
      zMax: 2.6,
    },
    tMax: 60,
    fixedStep: 0.015,
    maxStep: 0.05,
    maxSteps: 6000,
    bifurcation: { parameterName: "e", paramMin: 0.0, paramMax: 0.6 },
  },
  {
    id: "dadras",
    name: "Dadras",
    group: "classic",
    paramLabel: "a = 3, b = 2.7, c = 1.7, d = 2, e = 9",
    pExpr: "y - a * x + b * y * z",
    qExpr: "c * y - x * z + z",
    rExpr: "d * x * y - e * z",
    params: { a: 3, b: 2.7, c: 1.7, d: 2, e: 9 },
    ic: { x: 1.1, y: 2.1, z: -2 },
    bounds: { xMin: -14, xMax: 14, yMin: -14, yMax: 14, zMin: -14, zMax: 14 },
    tMax: 50,
    fixedStep: 0.01,
    maxStep: 0.04,
    maxSteps: 7000,
    bifurcation: { parameterName: "c", paramMin: 1.0, paramMax: 3.0 },
  },
  {
    id: "sprott-a",
    name: "Sprott A",
    group: "sprott",
    paramLabel: "x′ = y, y′ = −x + yz, z′ = 1 − y²",
    pExpr: "y",
    qExpr: "-x + y * z",
    rExpr: "1 - y^2",
    params: {},
    ic: { x: 0, y: 0.5, z: 0 },
    bounds: { xMin: -5, xMax: 5, yMin: -5, yMax: 5, zMin: -6, zMax: 6 },
    tMax: 100,
    fixedStep: 0.025,
    maxStep: 0.08,
    maxSteps: 7000,
  },
  {
    id: "sprott-b",
    name: "Sprott B",
    group: "sprott",
    paramLabel: "x′ = yz, y′ = x − y, z′ = 1 − xy",
    pExpr: "y * z",
    qExpr: "x - y",
    rExpr: "1 - x * y",
    params: {},
    ic: { x: 0.1, y: 0.1, z: 0.1 },
    bounds: { xMin: -5, xMax: 5, yMin: -5, yMax: 5, zMin: -5, zMax: 5 },
    tMax: 100,
    fixedStep: 0.025,
    maxStep: 0.08,
    maxSteps: 7000,
  },
  {
    id: "sprott-c",
    name: "Sprott C",
    group: "sprott",
    paramLabel: "x′ = yz, y′ = x − y, z′ = 1 − x²",
    pExpr: "y * z",
    qExpr: "x - y",
    rExpr: "1 - x^2",
    params: {},
    ic: { x: 0.1, y: 0.1, z: 0.1 },
    bounds: { xMin: -5, xMax: 5, yMin: -5, yMax: 5, zMin: -5, zMax: 5 },
    tMax: 100,
    fixedStep: 0.025,
    maxStep: 0.08,
    maxSteps: 7000,
  },
];

// ============================================================================
// Categorical Palettes & Formatting Helpers
// ============================================================================

export const BASIN_PALETTE_HEX = [
  "#0284c7", // sky-600
  "#d97706", // amber-600
  "#059669", // emerald-600
  "#7c3aed", // violet-600
  "#e11d48", // rose-600
  "#0d9488", // teal-600
  "#ca8a04", // yellow-600
  "#4f46e5", // indigo-600
] as const;

export const BASIN_DIVERGENT_HEX = "#475569"; // slate-600
export const BASIN_UNCLASSIFIED_HEX = "#94a3b8"; // slate-400
export const MANIFOLD_STABLE_HEX = "#0284c7"; // cool cyan-blue
export const MANIFOLD_UNSTABLE_HEX = "#ea580c"; // warm vermilion-orange

export function formatFiniteTimeNote(
  horizon: number,
  tolerance?: number,
): string {
  const tStr = Number.isFinite(horizon)
    ? horizon.toFixed(horizon >= 10 ? 0 : 1)
    : "—";
  if (tolerance !== undefined && Number.isFinite(tolerance)) {
    return `Finite-time estimate (T = ${tStr}, tol = ${tolerance.toExponential(0)})`;
  }
  return `Finite-time estimate (T = ${tStr})`;
}

// ============================================================================
// Fixed-Step RK4 Utility (shared with Lyapunov, FTLE, Poincare, Basins)
// ============================================================================

function evalVec(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  x: number,
  y: number,
  z: number,
  limit = 1e6,
): [number, number, number] | null {
  const vx = pFn(x, y, z);
  const vy = qFn(x, y, z);
  const vz = rFn(x, y, z);
  if (!Number.isFinite(vx) || !Number.isFinite(vy) || !Number.isFinite(vz))
    return null;
  if (Math.abs(vx) > limit || Math.abs(vy) > limit || Math.abs(vz) > limit)
    return null;
  return [vx, vy, vz];
}

export function rk4Step3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  x: number,
  y: number,
  z: number,
  h: number,
  limit = 1e6,
): [number, number, number] | null {
  const k1 = evalVec(pFn, qFn, rFn, x, y, z, limit);
  if (!k1) return null;
  const k2 = evalVec(
    pFn,
    qFn,
    rFn,
    x + 0.5 * h * k1[0],
    y + 0.5 * h * k1[1],
    z + 0.5 * h * k1[2],
    limit,
  );
  if (!k2) return null;
  const k3 = evalVec(
    pFn,
    qFn,
    rFn,
    x + 0.5 * h * k2[0],
    y + 0.5 * h * k2[1],
    z + 0.5 * h * k2[2],
    limit,
  );
  if (!k3) return null;
  const k4 = evalVec(
    pFn,
    qFn,
    rFn,
    x + h * k3[0],
    y + h * k3[1],
    z + h * k3[2],
    limit,
  );
  if (!k4) return null;
  const nx = x + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
  const ny = y + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
  const nz = z + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
  if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz))
    return null;
  return [nx, ny, nz];
}

// ============================================================================
// 1. Equilibrium Eigenvectors & Invariant Manifolds
// ============================================================================

function matrixToRows(
  J: Matrix3x3,
): [
  [number, number, number],
  [number, number, number],
  [number, number, number],
] {
  return [
    [J.j11, J.j12, J.j13],
    [J.j21, J.j22, J.j23],
    [J.j31, J.j32, J.j33],
  ];
}

function cross3(
  a: [number, number, number],
  b: [number, number, number],
): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function norm3(a: [number, number, number]): number {
  return Math.hypot(a[0], a[1], a[2]);
}

/**
 * Computes a unit real eigenvector for a real eigenvalue `lambda` of a 3×3 matrix `J`
 * by finding the nullspace vector of (J - λI) via row cross-products + inverse-iteration fallback.
 */
export function computeRealEigenvector3x3(
  J: Matrix3x3,
  lambda: number,
): Vec3 | null {
  const m = matrixToRows(J);
  m[0][0] -= lambda;
  m[1][1] -= lambda;
  m[2][2] -= lambda;

  const candidates = [
    cross3(m[0], m[1]),
    cross3(m[0], m[2]),
    cross3(m[1], m[2]),
  ];
  let best: [number, number, number] = [0, 0, 0];
  let bestNorm = 0;
  for (const c of candidates) {
    const n = norm3(c);
    if (n > bestNorm) {
      bestNorm = n;
      best = c;
    }
  }
  if (bestNorm > 1e-12) {
    return {
      x: best[0] / bestNorm,
      y: best[1] / bestNorm,
      z: best[2] / bestNorm,
    };
  }

  // Fallback for repeated eigenvalues: pick column orthogonal to dominant row
  let bestRow = m[0];
  let bestRowNorm = norm3(m[0]);
  for (let i = 1; i < 3; i++) {
    const rn = norm3(m[i]);
    if (rn > bestRowNorm) {
      bestRowNorm = rn;
      bestRow = m[i];
    }
  }
  if (bestRowNorm < 1e-12) return { x: 1, y: 0, z: 0 };
  const ref: [number, number, number] =
    Math.abs(bestRow[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const v = cross3(bestRow, ref);
  const vn = norm3(v);
  if (vn < 1e-12) return null;
  return { x: v[0] / vn, y: v[1] / vn, z: v[2] / vn };
}

/**
 * Computes an orthonormal real basis `(e1, e2)` spanning the 2D invariant tangent plane
 * corresponding to a complex-conjugate eigenvalue pair `alpha ± i*beta`.
 */
export function computeComplexPlaneBasis3x3(
  J: Matrix3x3,
  alpha: number,
  beta: number,
): { e1: Vec3; e2: Vec3 } | null {
  if (Math.abs(beta) < 1e-9) return null;
  // Compute real nullspace of A^2 + beta^2 I where A = J - alpha I, or power-shift from orthogonal real vector
  const A = matrixToRows(J);
  A[0][0] -= alpha;
  A[1][1] -= alpha;
  A[2][2] -= alpha;

  // Solve complex nullspace (A - i*beta*I)(u + i*v) = 0 using simple 3x3 real block approximation
  // Orthonormalize against the unique real eigenvector of the 3rd mode if available via Gram-Schmidt on real plane
  const tr = A[0][0] + A[1][1] + A[2][2];
  // Note: for real mode lambda_r, A - (lambda_r - alpha)I has 1D nullspace = real eigenvector.
  // The trace of A is (lambda_r - alpha) + 0 + 0 = lambda_r - alpha.
  const thirdShift = tr;
  const thirdVec = computeRealEigenvector3x3(
    {
      j11: A[0][0],
      j12: A[0][1],
      j13: A[0][2],
      j21: A[1][0],
      j22: A[1][1],
      j23: A[1][2],
      j31: A[2][0],
      j32: A[2][1],
      j33: A[2][2],
    },
    thirdShift,
  );
  // Left nullspace of A - thirdShift*I is orthogonal to the 2D complex invariant plane!
  const At: Matrix3x3 = {
    j11: A[0][0],
    j12: A[1][0],
    j13: A[2][0],
    j21: A[0][1],
    j22: A[1][1],
    j23: A[2][1],
    j31: A[0][2],
    j32: A[1][2],
    j33: A[2][2],
  };
  const normal = computeRealEigenvector3x3(At, thirdShift) ?? thirdVec;
  if (!normal) return null;
  const n = v3Normalize(normal);
  const ref: Vec3 =
    Math.abs(n.z) < 0.8 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
  const e1 = v3Normalize(v3Cross(n, ref));
  const e2 = v3Normalize(v3Cross(n, e1));
  if (v3Len(e1) < 0.5 || v3Len(e2) < 0.5) return null;
  return { e1, e2 };
}

export interface ManifoldCurve3D {
  kind: "stable" | "unstable";
  points: Vec3[];
}

export interface ManifoldPatch3D {
  kind: "stable" | "unstable";
  /** Rings of points: rings[r][k] where r advances in integration time and k loops around [0, 2π). */
  rings: Vec3[][];
}

export interface InvariantManifolds3DResult {
  equilibrium: EquilibriumAnalysis3D;
  curves: ManifoldCurve3D[];
  patches: ManifoldPatch3D[];
  note: string;
}

export function computeInvariantManifolds3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  eq: EquilibriumAnalysis3D,
  bounds: Bounds3D,
  config: Manifolds3DConfig,
  solver?: OdeSolverConfig,
): InvariantManifolds3DResult {
  const curves: ManifoldCurve3D[] = [];
  const patches: ManifoldPatch3D[] = [];
  if (!config.enabled) {
    return { equilibrium: eq, curves, patches, note: "Manifolds disabled" };
  }

  const maxMag = Math.max(
    1,
    ...eq.eigenvalues.map((ev) => Math.hypot(ev.re, ev.im)),
  );
  const zeroTol = 1e-4 * maxMag;
  const eps = Math.max(1e-4, Math.min(0.5, config.seedOffset));
  const horizon = Math.max(0.5, Math.min(60, config.horizon));
  const baseSolver: OdeSolverConfig = {
    method: solver?.method ?? "rk45",
    rtol: solver?.rtol ?? 1e-5,
    atol: solver?.atol ?? 1e-7,
    maxStep: Math.min(0.15, horizon / 40),
    minStep: 1e-6,
    fixedStep: Math.min(0.05, horizon / 120),
    maxSteps: 1400,
    tMax: horizon,
    direction: "forward",
  };

  // Separate real modes and complex conjugate pairs
  const realModes: Array<{ re: number }> = [];
  let complexPair: { re: number; im: number } | null = null;
  for (const ev of eq.eigenvalues) {
    if (Math.abs(ev.im) > zeroTol) {
      if (ev.im > 0) complexPair = { re: ev.re, im: ev.im };
    } else {
      realModes.push({ re: ev.re });
    }
  }

  // 1D manifold curves for real eigenvalues
  for (const mode of realModes) {
    if (Math.abs(mode.re) <= zeroTol) continue;
    const kind: "stable" | "unstable" = mode.re < 0 ? "stable" : "unstable";
    if (kind === "stable" && !config.showStable) continue;
    if (kind === "unstable" && !config.showUnstable) continue;
    const v = computeRealEigenvector3x3(eq.jacobian, mode.re);
    if (!v) continue;
    const dir = kind === "unstable" ? "forward" : "backward";
    for (const sign of [-1, 1]) {
      const sx = eq.x + sign * eps * v.x;
      const sy = eq.y + sign * eps * v.y;
      const sz = eq.z + sign * eps * v.z;
      const res = integrateDynamicSystem3D(
        pFn,
        qFn,
        rFn,
        sx,
        sy,
        sz,
        baseSolver,
        bounds,
        dir,
      );
      const pts: Vec3[] =
        dir === "backward"
          ? [...res.points].reverse().map((p) => ({ x: p.x, y: p.y, z: p.z }))
          : res.points.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      if (pts.length >= 2) {
        curves.push({ kind, points: pts });
      }
    }
  }

  // 2D local tangent manifold patch for complex conjugate pair
  if (complexPair && Math.abs(complexPair.re) > zeroTol) {
    const kind: "stable" | "unstable" =
      complexPair.re < 0 ? "stable" : "unstable";
    if (
      (kind === "stable" && config.showStable) ||
      (kind === "unstable" && config.showUnstable)
    ) {
      const basis = computeComplexPlaneBasis3x3(
        eq.jacobian,
        complexPair.re,
        complexPair.im,
      );
      if (basis) {
        const ringCount = Math.max(
          8,
          Math.min(24, Math.round(config.patchRings)),
        );
        const dt = Math.min(0.05, horizon / 80);
        const timeSteps = Math.max(
          6,
          Math.min(48, Math.round(Math.min(horizon, 4.5) / dt)),
        );
        const dirSign = kind === "unstable" ? 1 : -1;
        const rings: Vec3[][] = [];
        const state: Array<[number, number, number] | null> = [];

        const seedRing: Vec3[] = [];
        for (let k = 0; k < ringCount; k++) {
          const theta = (k / ringCount) * Math.PI * 2;
          const c = Math.cos(theta);
          const s = Math.sin(theta);
          const x = eq.x + eps * (c * basis.e1.x + s * basis.e2.x);
          const y = eq.y + eps * (c * basis.e1.y + s * basis.e2.y);
          const z = eq.z + eps * (c * basis.e1.z + s * basis.e2.z);
          seedRing.push({ x, y, z });
          state.push([x, y, z]);
        }
        rings.push(seedRing);

        const padX = Math.max(1, bounds.xMax - bounds.xMin) * 0.35;
        const padY = Math.max(1, bounds.yMax - bounds.yMin) * 0.35;
        const padZ = Math.max(1, bounds.zMax - bounds.zMin) * 0.35;

        for (let step = 0; step < timeSteps; step++) {
          const nextRing: Vec3[] = [];
          let anyInside = false;
          for (let k = 0; k < ringCount; k++) {
            const cur = state[k];
            if (!cur) {
              nextRing.push(rings[rings.length - 1][k]);
              continue;
            }
            const nxt = rk4Step3D(
              pFn,
              qFn,
              rFn,
              cur[0],
              cur[1],
              cur[2],
              dirSign * dt,
            );
            if (
              !nxt ||
              nxt[0] < bounds.xMin - padX ||
              nxt[0] > bounds.xMax + padX ||
              nxt[1] < bounds.yMin - padY ||
              nxt[1] > bounds.yMax + padY ||
              nxt[2] < bounds.zMin - padZ ||
              nxt[2] > bounds.zMax + padZ
            ) {
              state[k] = null;
              nextRing.push(rings[rings.length - 1][k]);
            } else {
              state[k] = nxt;
              anyInside = true;
              nextRing.push({ x: nxt[0], y: nxt[1], z: nxt[2] });
            }
          }
          if (!anyInside) break;
          rings.push(nextRing);
        }
        if (rings.length >= 2) {
          patches.push({ kind, rings });
        }
      }
    }
  }

  return {
    equilibrium: eq,
    curves,
    patches,
    note: `Local linearization seeded at ε=${eps.toFixed(2)}, ${formatFiniteTimeNote(horizon)}`,
  };
}

// ============================================================================
// 2. Poincaré Section Planes & Directional Crossings
// ============================================================================

export interface PoincareBasis3D {
  center: Vec3;
  normal: Vec3;
  u: Vec3;
  v: Vec3;
  halfExtent: number;
}

export interface PoincareCrossing3D {
  icId: string;
  icLabel: string;
  color: string;
  world: Vec3;
  u: number;
  v: number;
  t: number;
  direction: 1 | -1;
}

export function buildPoincareBasis(config: Poincare3DConfig): PoincareBasis3D {
  const nLen = v3Len(config.normal);
  const normal =
    nLen > 1e-8 ? v3Scale(config.normal, 1 / nLen) : { x: 0, y: 0, z: 1 };
  const ref: Vec3 =
    Math.abs(normal.z) < 0.85 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
  const u = v3Normalize(v3Cross(ref, normal));
  const v = v3Normalize(v3Cross(normal, u));
  return {
    center: { ...config.center },
    normal,
    u,
    v,
    halfExtent: Math.max(0.5, Math.min(30, config.halfExtent)),
  };
}

export function extractPoincareCrossingsFromPoints(
  points: Ode3DPoint[],
  basis: PoincareBasis3D,
  direction: PoincareCrossingDirection,
  maxCrossings: number,
  icMeta: { id: string; label: string; color: string },
): PoincareCrossing3D[] {
  if (points.length < 2 || maxCrossings <= 0) return [];
  const crossings: PoincareCrossing3D[] = [];
  let prevD = v3Dot(
    v3Sub({ x: points[0].x, y: points[0].y, z: points[0].z }, basis.center),
    basis.normal,
  );

  for (let i = 1; i < points.length && crossings.length < maxCrossings; i++) {
    const pA = points[i - 1];
    const pB = points[i];
    const curD = v3Dot(
      v3Sub({ x: pB.x, y: pB.y, z: pB.z }, basis.center),
      basis.normal,
    );

    const crossedPos = prevD < 0 && curD >= 0;
    const crossedNeg = prevD > 0 && curD <= 0;
    if (
      (crossedPos && (direction === "positive" || direction === "both")) ||
      (crossedNeg && (direction === "negative" || direction === "both"))
    ) {
      const denom = curD - prevD;
      const alpha =
        Math.abs(denom) > 1e-12
          ? Math.max(0, Math.min(1, -prevD / denom))
          : 0.5;
      const world: Vec3 = {
        x: pA.x + (pB.x - pA.x) * alpha,
        y: pA.y + (pB.y - pA.y) * alpha,
        z: pA.z + (pB.z - pA.z) * alpha,
      };
      const rel = v3Sub(world, basis.center);
      const u = v3Dot(rel, basis.u);
      const v = v3Dot(rel, basis.v);
      if (Math.abs(u) <= basis.halfExtent && Math.abs(v) <= basis.halfExtent) {
        crossings.push({
          icId: icMeta.id,
          icLabel: icMeta.label,
          color: icMeta.color,
          world,
          u,
          v,
          t: pA.t + (pB.t - pA.t) * alpha,
          direction: crossedPos ? 1 : -1,
        });
      }
    }
    prevD = curD;
  }
  return crossings;
}

// ============================================================================
// 3. Lyapunov Exponents (Benettin QR Spectrum) & Local Stretching
// ============================================================================

export interface LyapunovSeriesPoint {
  t: number;
  l1: number;
  l2?: number;
  l3?: number;
}

export interface LyapunovResult3D {
  exponents: [number] | [number, number, number];
  kaplanYorkeDim: number | null;
  horizon: number;
  stepsTaken: number;
  series: LyapunovSeriesPoint[];
  note: string;
}

export function computeKaplanYorkeDimension(
  exps: [number, number, number],
): number | null {
  const sorted = [...exps].sort((a, b) => b - a);
  if (!sorted.every(Number.isFinite)) return null;
  if (sorted[0] <= 0) return 0;
  let sum = 0;
  for (let j = 0; j < sorted.length; j++) {
    if (sum + sorted[j] >= 0) {
      sum += sorted[j];
      if (j === sorted.length - 1) return 3;
    } else {
      const denom = Math.abs(sorted[j]);
      return denom > 1e-12 ? j + sum / denom : j;
    }
  }
  return 3;
}

function gramSchmidt3(
  v1: [number, number, number],
  v2: [number, number, number],
  v3: [number, number, number],
): {
  q1: [number, number, number];
  q2: [number, number, number];
  q3: [number, number, number];
  norms: [number, number, number];
} | null {
  const n1 = norm3(v1);
  if (!Number.isFinite(n1) || n1 < 1e-15) return null;
  const q1: [number, number, number] = [v1[0] / n1, v1[1] / n1, v1[2] / n1];

  const d12 = q1[0] * v2[0] + q1[1] * v2[1] + q1[2] * v2[2];
  const u2: [number, number, number] = [
    v2[0] - d12 * q1[0],
    v2[1] - d12 * q1[1],
    v2[2] - d12 * q1[2],
  ];
  const n2 = norm3(u2);
  if (!Number.isFinite(n2) || n2 < 1e-15) return null;
  const q2: [number, number, number] = [u2[0] / n2, u2[1] / n2, u2[2] / n2];

  const d13 = q1[0] * v3[0] + q1[1] * v3[1] + q1[2] * v3[2];
  const d23 = q2[0] * v3[0] + q2[1] * v3[1] + q2[2] * v3[2];
  const u3: [number, number, number] = [
    v3[0] - d13 * q1[0] - d23 * q2[0],
    v3[1] - d13 * q1[1] - d23 * q2[1],
    v3[2] - d13 * q1[2] - d23 * q2[2],
  ];
  const n3 = norm3(u3);
  if (!Number.isFinite(n3) || n3 < 1e-15) return null;
  const q3: [number, number, number] = [u3[0] / n3, u3[1] / n3, u3[2] / n3];

  return { q1, q2, q3, norms: [n1, n2, n3] };
}

/**
 * Estimates the largest Lyapunov exponent (LLE) or full 3-exponent Lyapunov spectrum
 * along a trajectory using Benettin tangent-space integration with QR reorthonormalization.
 */
export function computeLyapunovTrajectory3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  start: Vec3,
  options: {
    horizon: number;
    transientTime?: number;
    renormInterval?: number;
    dt?: number;
    fullSpectrum?: boolean;
    perturbEps?: number;
  },
): LyapunovResult3D {
  const horizon = Math.max(1, Math.min(200, options.horizon));
  const transient = Math.max(0, Math.min(100, options.transientTime ?? 0));
  const dt = Math.max(0.005, Math.min(0.05, options.dt ?? 0.02));
  const renormDt = Math.max(dt, Math.min(1, options.renormInterval ?? 0.2));
  const stepsPerRenorm = Math.max(1, Math.round(renormDt / dt));
  const eps = Math.max(1e-7, Math.min(1e-3, options.perturbEps ?? 1e-5));
  const full = Boolean(options.fullSpectrum);

  let x = start.x;
  let y = start.y;
  let z = start.z;

  // Transient spin-up
  const transSteps = Math.round(transient / dt);
  for (let i = 0; i < transSteps; i++) {
    const nxt = rk4Step3D(pFn, qFn, rFn, x, y, z, dt, 1e8);
    if (!nxt) break;
    [x, y, z] = nxt;
  }

  let q1: [number, number, number] = [1, 0, 0];
  let q2: [number, number, number] = [0, 1, 0];
  let q3: [number, number, number] = [0, 0, 1];

  let sum1 = 0;
  let sum2 = 0;
  let sum3 = 0;
  let elapsed = 0;
  let stepsTaken = 0;
  const series: LyapunovSeriesPoint[] = [];
  const maxRenorms = Math.max(4, Math.round(horizon / (stepsPerRenorm * dt)));
  const sampleEvery = Math.max(1, Math.floor(maxRenorms / 64));

  for (let r = 0; r < maxRenorms; r++) {
    let p1x = x + eps * q1[0];
    let p1y = y + eps * q1[1];
    let p1z = z + eps * q1[2];
    let p2x = x + eps * q2[0];
    let p2y = y + eps * q2[1];
    let p2z = z + eps * q2[2];
    let p3x = x + eps * q3[0];
    let p3y = y + eps * q3[1];
    let p3z = z + eps * q3[2];

    let failed = false;
    let blockT = 0;
    for (let s = 0; s < stepsPerRenorm; s++) {
      const nb = rk4Step3D(pFn, qFn, rFn, x, y, z, dt, 1e8);
      const np1 = rk4Step3D(pFn, qFn, rFn, p1x, p1y, p1z, dt, 1e8);
      if (!nb || !np1) {
        failed = true;
        break;
      }
      [x, y, z] = nb;
      [p1x, p1y, p1z] = np1;

      if (full) {
        const np2 = rk4Step3D(pFn, qFn, rFn, p2x, p2y, p2z, dt, 1e8);
        const np3 = rk4Step3D(pFn, qFn, rFn, p3x, p3y, p3z, dt, 1e8);
        if (!np2 || !np3) {
          failed = true;
          break;
        }
        [p2x, p2y, p2z] = np2;
        [p3x, p3y, p3z] = np3;
      }
      blockT += dt;
      stepsTaken++;
    }
    if (failed || blockT <= 0) break;

    const d1: [number, number, number] = [
      (p1x - x) / eps,
      (p1y - y) / eps,
      (p1z - z) / eps,
    ];
    if (full) {
      const d2: [number, number, number] = [
        (p2x - x) / eps,
        (p2y - y) / eps,
        (p2z - z) / eps,
      ];
      const d3: [number, number, number] = [
        (p3x - x) / eps,
        (p3y - y) / eps,
        (p3z - z) / eps,
      ];
      const gs = gramSchmidt3(d1, d2, d3);
      if (!gs) break;
      q1 = gs.q1;
      q2 = gs.q2;
      q3 = gs.q3;
      sum1 += Math.log(gs.norms[0]);
      sum2 += Math.log(gs.norms[1]);
      sum3 += Math.log(gs.norms[2]);
      elapsed += blockT;
      if (r % sampleEvery === 0 || r === maxRenorms - 1) {
        series.push({
          t: elapsed,
          l1: sum1 / elapsed,
          l2: sum2 / elapsed,
          l3: sum3 / elapsed,
        });
      }
    } else {
      const n1 = norm3(d1);
      if (!Number.isFinite(n1) || n1 < 1e-15) break;
      q1 = [d1[0] / n1, d1[1] / n1, d1[2] / n1];
      sum1 += Math.log(n1);
      elapsed += blockT;
      if (r % sampleEvery === 0 || r === maxRenorms - 1) {
        series.push({ t: elapsed, l1: sum1 / elapsed });
      }
    }
  }

  if (elapsed <= 0) {
    return {
      exponents: full ? [0, 0, 0] : [0],
      kaplanYorkeDim: full ? 0 : null,
      horizon: 0,
      stepsTaken,
      series: [],
      note: "Trajectory diverged or encountered singularity",
    };
  }

  if (full) {
    const exps: [number, number, number] = [
      sum1 / elapsed,
      sum2 / elapsed,
      sum3 / elapsed,
    ];
    exps.sort((a, b) => b - a);
    return {
      exponents: exps,
      kaplanYorkeDim: computeKaplanYorkeDimension(exps),
      horizon: elapsed,
      stepsTaken,
      series,
      note: formatFiniteTimeNote(elapsed),
    };
  }

  return {
    exponents: [sum1 / elapsed],
    kaplanYorkeDim: null,
    horizon: elapsed,
    stepsTaken,
    series,
    note: formatFiniteTimeNote(elapsed),
  };
}

/**
 * Computes per-segment local stretching rate proxy along an integrated trajectory
 * (trace/max-growth approximation via Jacobian symmetric part eigenvalues / radial divergence).
 */
export function computeLocalStretchingRates(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  points: Ode3DPoint[],
): Float32Array {
  const out = new Float32Array(points.length);
  if (points.length === 0) return out;
  const h = 1e-4;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const xp = evalVec(pFn, qFn, rFn, p.x + h, p.y, p.z, 1e10);
    const xm = evalVec(pFn, qFn, rFn, p.x - h, p.y, p.z, 1e10);
    const yp = evalVec(pFn, qFn, rFn, p.x, p.y + h, p.z, 1e10);
    const ym = evalVec(pFn, qFn, rFn, p.x, p.y - h, p.z, 1e10);
    const zp = evalVec(pFn, qFn, rFn, p.x, p.y, p.z + h, 1e10);
    const zm = evalVec(pFn, qFn, rFn, p.x, p.y, p.z - h, 1e10);
    if (!xp || !xm || !yp || !ym || !zp || !zm) {
      out[i] = 0;
      continue;
    }
    const inv = 1 / (2 * h);
    // Divergence + Frobenius norm blend gives intuitive visual separation of stretching/folding
    const j11 = (xp[0] - xm[0]) * inv;
    const j22 = (yp[1] - ym[1]) * inv;
    const j33 = (zp[2] - zm[2]) * inv;
    const div = j11 + j22 + j33;
    const j12 = (yp[0] - ym[0]) * inv;
    const j21 = (xp[1] - xm[1]) * inv;
    const j13 = (zp[0] - zm[0]) * inv;
    const j31 = (xp[2] - xm[2]) * inv;
    const j23 = (zp[1] - zm[1]) * inv;
    const j32 = (yp[2] - ym[2]) * inv;
    // Symmetric strain-rate tensor S = 0.5*(J + J^T) norm proxy along flow
    const s12 = 0.5 * (j12 + j21);
    const s13 = 0.5 * (j13 + j31);
    const s23 = 0.5 * (j23 + j32);
    const strainMag = Math.sqrt(
      Math.max(
        0,
        (j11 * j11 + j22 * j22 + j33 * j33) * 0.35 +
          s12 * s12 +
          s13 * s13 +
          s23 * s23,
      ),
    );
    out[i] = Number.isFinite(strainMag)
      ? strainMag + Math.max(0, div * 0.25)
      : 0;
  }
  return out;
}

// ============================================================================
// 4. Slice Coordinate Helpers (shared by Basins & FTLE)
// ============================================================================

export interface Slice2DFrame {
  axis: Dynamics3DSliceAxis;
  offset: number;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  uLabel: string;
  vLabel: string;
}

export function buildSlice2DFrame(
  bounds: Bounds3D,
  axis: Dynamics3DSliceAxis,
  offset: number,
): Slice2DFrame {
  if (axis === "xz") {
    return {
      axis,
      offset,
      uMin: bounds.xMin,
      uMax: bounds.xMax,
      vMin: bounds.zMin,
      vMax: bounds.zMax,
      uLabel: "x",
      vLabel: "z",
    };
  }
  if (axis === "yz") {
    return {
      axis,
      offset,
      uMin: bounds.yMin,
      uMax: bounds.yMax,
      vMin: bounds.zMin,
      vMax: bounds.zMax,
      uLabel: "y",
      vLabel: "z",
    };
  }
  return {
    axis: "xy",
    offset,
    uMin: bounds.xMin,
    uMax: bounds.xMax,
    vMin: bounds.yMin,
    vMax: bounds.yMax,
    uLabel: "x",
    vLabel: "y",
  };
}

export function sliceUVToWorld3D(
  frame: Slice2DFrame,
  u: number,
  v: number,
): Vec3 {
  if (frame.axis === "xz") return { x: u, y: frame.offset, z: v };
  if (frame.axis === "yz") return { x: frame.offset, y: u, z: v };
  return { x: u, y: v, z: frame.offset };
}

// ============================================================================
// 5. FTLE Slice & Volume (Finite-Time Lyapunov Exponent via Cauchy-Green)
// ============================================================================

export interface FtleSliceResult3D {
  frame: Slice2DFrame;
  resolution: number;
  /** Flattened row-major array (row=v, col=u) of FTLE values (NaN for escaped/invalid). */
  values: Float32Array;
  minVal: number;
  maxVal: number;
  horizon: number;
  backend: "gpu" | "worker";
  note: string;
}

function maxEigenvalueSym3x3(
  a11: number,
  a12: number,
  a13: number,
  a22: number,
  a23: number,
  a33: number,
): number {
  // Power iteration for largest eigenvalue of symmetric positive semi-definite C = F^T F
  let v0 = 0.577;
  let v1 = 0.577;
  let v2 = 0.577;
  let eig = 1;
  for (let i = 0; i < 12; i++) {
    const w0 = a11 * v0 + a12 * v1 + a13 * v2;
    const w1 = a12 * v0 + a22 * v1 + a23 * v2;
    const w2 = a13 * v0 + a23 * v1 + a33 * v2;
    const n = Math.hypot(w0, w1, w2);
    if (!Number.isFinite(n) || n < 1e-18) return 1;
    v0 = w0 / n;
    v1 = w1 / n;
    v2 = w2 / n;
    eig = n;
  }
  return Math.max(1e-12, eig);
}

export function computeFtleSliceCpu3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  bounds: Bounds3D,
  axis: Dynamics3DSliceAxis,
  offset: number,
  resolution: number,
  horizon: number,
  dt = 0.05,
): FtleSliceResult3D {
  const res = Math.max(8, Math.min(72, Math.round(resolution)));
  const T = Math.max(0.5, Math.min(30, horizon));
  const frame = buildSlice2DFrame(bounds, axis, offset);
  const values = new Float32Array(res * res);
  const steps = Math.max(4, Math.min(600, Math.round(T / dt)));
  const h = T / steps;
  const eps = Math.max(
    1e-4,
    Math.min(
      0.02,
      Math.min(frame.uMax - frame.uMin, frame.vMax - frame.vMin) / (res * 12),
    ),
  );

  const flowEnd = (
    x0: number,
    y0: number,
    z0: number,
  ): [number, number, number] | null => {
    let x = x0;
    let y = y0;
    let z = z0;
    for (let s = 0; s < steps; s++) {
      const nxt = rk4Step3D(pFn, qFn, rFn, x, y, z, h, 1e6);
      if (!nxt) return null;
      x = nxt[0];
      y = nxt[1];
      z = nxt[2];
      if (Math.abs(x) > 1e4 || Math.abs(y) > 1e4 || Math.abs(z) > 1e4)
        return null;
    }
    return [x, y, z];
  };

  let minVal = Infinity;
  let maxVal = -Infinity;
  const du = res > 1 ? (frame.uMax - frame.uMin) / (res - 1) : 0;
  const dv = res > 1 ? (frame.vMax - frame.vMin) / (res - 1) : 0;

  for (let row = 0; row < res; row++) {
    const v = frame.vMin + row * dv;
    for (let col = 0; col < res; col++) {
      const u = frame.uMin + col * du;
      const w = sliceUVToWorld3D(frame, u, v);
      const xp = flowEnd(w.x + eps, w.y, w.z);
      const xm = flowEnd(w.x - eps, w.y, w.z);
      const yp = flowEnd(w.x, w.y + eps, w.z);
      const ym = flowEnd(w.x, w.y - eps, w.z);
      const zp = flowEnd(w.x, w.y, w.z + eps);
      const zm = flowEnd(w.x, w.y, w.z - eps);
      if (!xp || !xm || !yp || !ym || !zp || !zm) {
        values[row * res + col] = Number.NaN;
        continue;
      }
      const inv = 1 / (2 * eps);
      const f00 = (xp[0] - xm[0]) * inv;
      const f10 = (xp[1] - xm[1]) * inv;
      const f20 = (xp[2] - xm[2]) * inv;
      const f01 = (yp[0] - ym[0]) * inv;
      const f11 = (yp[1] - ym[1]) * inv;
      const f21 = (yp[2] - ym[2]) * inv;
      const f02 = (zp[0] - zm[0]) * inv;
      const f12 = (zp[1] - zm[1]) * inv;
      const f22 = (zp[2] - zm[2]) * inv;

      // Cauchy-Green strain tensor C = F^T * F
      const c11 = f00 * f00 + f10 * f10 + f20 * f20;
      const c12 = f00 * f01 + f10 * f11 + f20 * f21;
      const c13 = f00 * f02 + f10 * f12 + f20 * f22;
      const c22 = f01 * f01 + f11 * f11 + f21 * f21;
      const c23 = f01 * f02 + f11 * f12 + f21 * f22;
      const c33 = f02 * f02 + f12 * f12 + f22 * f22;

      const maxEig = maxEigenvalueSym3x3(c11, c12, c13, c22, c23, c33);
      const ftle = Math.log(Math.sqrt(maxEig)) / T;
      values[row * res + col] = Number.isFinite(ftle) ? ftle : Number.NaN;
      if (Number.isFinite(ftle)) {
        if (ftle < minVal) minVal = ftle;
        if (ftle > maxVal) maxVal = ftle;
      }
    }
  }

  return {
    frame,
    resolution: res,
    values,
    minVal: Number.isFinite(minVal) ? minVal : 0,
    maxVal: Number.isFinite(maxVal) ? maxVal : 1,
    horizon: T,
    backend: "worker",
    note: formatFiniteTimeNote(T),
  };
}

// ============================================================================
// 6. Basins of Attraction (Slice + Adaptive Boundary Refinement + Volume)
// ============================================================================

export type BasinClassCode = -2 | -1 | number; // -2 = divergent, -1 = unclassified, >=0 = attractor index

export interface BasinLegendEntry {
  id: number;
  label: string;
  color: string;
  kind: "equilibrium" | "periodic" | "chaotic" | "divergent" | "unclassified";
  center?: Vec3;
  count: number;
}

export interface BasinSliceResult3D {
  frame: Slice2DFrame;
  resolution: number;
  /** Int16Array of BasinClassCode (-2 divergent, -1 unclassified, 0..N attractor index). */
  labels: Int16Array;
  /** Refined boundary points in world 3D space (including adaptive cell subdivisions). */
  boundaryPoints: Vec3[];
  /** Optional sparse 3D volumetric sample points when showVolumeCloud is enabled. */
  volumePoints?: Array<{ pos: Vec3; label: number }>;
  legend: BasinLegendEntry[];
  horizon: number;
  backend: "gpu" | "worker";
  note: string;
}

export function classifyBasinEndState(
  end: [number, number, number] | null,
  equilibria: EquilibriumAnalysis3D[],
  convergenceRadius: number,
  divergenceCeiling: number,
): BasinClassCode {
  if (!end) return -2;
  const r = Math.hypot(end[0], end[1], end[2]);
  if (!Number.isFinite(r) || r > divergenceCeiling) return -2;
  let bestIdx = -1;
  let bestDist = convergenceRadius;
  for (let i = 0; i < equilibria.length; i++) {
    const eq = equilibria[i];
    const d = Math.hypot(end[0] - eq.x, end[1] - eq.y, end[2] - eq.z);
    if (d <= bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function computeBasinSliceCpu3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  bounds: Bounds3D,
  equilibria: EquilibriumAnalysis3D[],
  config: Basins3DConfig,
  resolutionOverride?: number,
): BasinSliceResult3D {
  const res = Math.max(
    8,
    Math.min(80, Math.round(resolutionOverride ?? config.resolution)),
  );
  const T = Math.max(1, Math.min(120, config.horizon));
  const dt = Math.max(0.02, Math.min(0.1, T / 320));
  const steps = Math.max(10, Math.round(T / dt));
  const h = T / steps;
  const ceil = Math.max(2, config.divergenceCeiling);
  const convR = Math.max(0.05, config.convergenceRadius);
  const frame = buildSlice2DFrame(bounds, config.sliceAxis, config.sliceOffset);
  const labels = new Int16Array(res * res);

  // Only treat stable/nonhyperbolic/attracting equilibria or discovered equilibria as targets
  const targets = equilibria.slice(0, 8);

  const integrateEnd = (
    x0: number,
    y0: number,
    z0: number,
  ): [number, number, number] | null => {
    let x = x0;
    let y = y0;
    let z = z0;
    for (let s = 0; s < steps; s++) {
      const nxt = rk4Step3D(pFn, qFn, rFn, x, y, z, h, 1e6);
      if (!nxt) return null;
      x = nxt[0];
      y = nxt[1];
      z = nxt[2];
      if (Math.hypot(x, y, z) > ceil) return null;
      // Early exit if already settled tightly inside an equilibrium ball
      if (s > 12 && s % 8 === 0) {
        for (let i = 0; i < targets.length; i++) {
          const eq = targets[i];
          if (Math.hypot(x - eq.x, y - eq.y, z - eq.z) < convR * 0.4) {
            return [x, y, z];
          }
        }
      }
    }
    return [x, y, z];
  };

  const counts = new Map<number, number>();
  const du = res > 1 ? (frame.uMax - frame.uMin) / (res - 1) : 0;
  const dv = res > 1 ? (frame.vMax - frame.vMin) / (res - 1) : 0;

  for (let row = 0; row < res; row++) {
    const v = frame.vMin + row * dv;
    for (let col = 0; col < res; col++) {
      const u = frame.uMin + col * du;
      const w = sliceUVToWorld3D(frame, u, v);
      const code = classifyBasinEndState(
        integrateEnd(w.x, w.y, w.z),
        targets,
        convR,
        ceil,
      );
      labels[row * res + col] = code;
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }

  const boundaryPoints: Vec3[] = [];
  for (let row = 0; row < res - 1; row++) {
    for (let col = 0; col < res - 1; col++) {
      const a = labels[row * res + col];
      const b = labels[row * res + (col + 1)];
      const c = labels[(row + 1) * res + col];
      const d = labels[(row + 1) * res + (col + 1)];
      if (a === b && a === c && a === d) continue;

      const uMid = frame.uMin + (col + 0.5) * du;
      const vMid = frame.vMin + (row + 0.5) * dv;
      if (config.adaptiveRefinement && boundaryPoints.length < 2400) {
        // Bisect along edge transitions for sharper boundary points
        const subOffsets: Array<[number, number]> = [
          [-0.25, -0.25],
          [0.25, -0.25],
          [-0.25, 0.25],
          [0.25, 0.25],
        ];
        for (const [su, sv] of subOffsets) {
          const w = sliceUVToWorld3D(frame, uMid + su * du, vMid + sv * dv);
          const subCode = classifyBasinEndState(
            integrateEnd(w.x, w.y, w.z),
            targets,
            convR,
            ceil,
          );
          if (
            subCode !== a ||
            subCode !== b ||
            subCode !== c ||
            subCode !== d
          ) {
            boundaryPoints.push(w);
          }
        }
      } else {
        boundaryPoints.push(sliceUVToWorld3D(frame, uMid, vMid));
      }
    }
  }

  let volumePoints: Array<{ pos: Vec3; label: number }> | undefined;
  if (config.showVolumeCloud) {
    const vn = Math.max(5, Math.min(9, Math.round(res / 4)));
    volumePoints = [];
    for (let i = 0; i < vn; i++) {
      const x = bounds.xMin + ((i + 0.5) / vn) * (bounds.xMax - bounds.xMin);
      for (let j = 0; j < vn; j++) {
        const y = bounds.yMin + ((j + 0.5) / vn) * (bounds.yMax - bounds.yMin);
        for (let k = 0; k < vn; k++) {
          const z =
            bounds.zMin + ((k + 0.5) / vn) * (bounds.zMax - bounds.zMin);
          const code = classifyBasinEndState(
            integrateEnd(x, y, z),
            targets,
            convR,
            ceil,
          );
          volumePoints.push({ pos: { x, y, z }, label: code });
        }
      }
    }
  }

  const legend: BasinLegendEntry[] = [];
  targets.forEach((eq, idx) => {
    const count = counts.get(idx) ?? 0;
    if (count > 0 || eq.category === "stable") {
      legend.push({
        id: idx,
        label: `E${idx + 1} (${eq.subtype})`,
        color: BASIN_PALETTE_HEX[idx % BASIN_PALETTE_HEX.length],
        kind: "equilibrium",
        center: { x: eq.x, y: eq.y, z: eq.z },
        count,
      });
    }
  });
  const divCount = counts.get(-2) ?? 0;
  if (divCount > 0) {
    legend.push({
      id: -2,
      label: "Divergent",
      color: BASIN_DIVERGENT_HEX,
      kind: "divergent",
      count: divCount,
    });
  }
  const uncCount = counts.get(-1) ?? 0;
  if (uncCount > 0) {
    legend.push({
      id: -1,
      label: "Unclassified",
      color: BASIN_UNCLASSIFIED_HEX,
      kind: "unclassified",
      count: uncCount,
    });
  }

  return {
    frame,
    resolution: res,
    labels,
    boundaryPoints,
    volumePoints,
    legend,
    horizon: T,
    backend: "worker",
    note: formatFiniteTimeNote(T),
  };
}

// ============================================================================
// 7. Attractor Detection & Visualization
// ============================================================================

export type AttractorKind3D =
  "equilibrium" | "periodic" | "strange" | "unclassified";

export interface DetectedAttractor3D {
  id: string;
  kind: AttractorKind3D;
  label: string;
  color: string;
  center: Vec3;
  boundsSpan: number;
  estimatedPeriod: number | null;
  estimatedLle: number | null;
  pointCloud: Vec3[];
  note: string;
}

export function detectAndClassifyAttractors3D(
  pFn: Scalar3DEvaluator,
  qFn: Scalar3DEvaluator,
  rFn: Scalar3DEvaluator,
  bounds: Bounds3D,
  equilibria: EquilibriumAnalysis3D[],
  seeds: Vec3[],
  config: Attractors3DConfig,
): DetectedAttractor3D[] {
  if (!config.enabled) return [];
  const transient = Math.max(0, Math.min(80, config.transientTime));
  const sampleT = Math.max(2, Math.min(80, config.sampleTime));
  const dt = 0.03;
  const transSteps = Math.round(transient / dt);
  const sampleSteps = Math.min(2000, Math.round(sampleT / dt));
  const diag = Math.hypot(
    bounds.xMax - bounds.xMin,
    bounds.yMax - bounds.yMin,
    bounds.zMax - bounds.zMin,
  );
  const divLimit = Math.max(20, diag * 6);
  const out: DetectedAttractor3D[] = [];

  const seedList =
    seeds.length > 0
      ? seeds
      : Array.from(
          { length: Math.max(2, Math.min(8, config.sampleSeeds)) },
          (_, k) => {
            const a = k * 2.399963229728653;
            return {
              x:
                0.5 * (bounds.xMin + bounds.xMax) +
                0.25 * (bounds.xMax - bounds.xMin) * Math.cos(a),
              y:
                0.5 * (bounds.yMin + bounds.yMax) +
                0.25 * (bounds.yMax - bounds.yMin) * Math.sin(a),
              z:
                0.5 * (bounds.zMin + bounds.zMax) +
                0.2 * (bounds.zMax - bounds.zMin) * Math.sin(a * 0.7),
            };
          },
        );

  for (let si = 0; si < seedList.length; si++) {
    let x = seedList[si].x;
    let y = seedList[si].y;
    let z = seedList[si].z;
    let diverged = false;

    for (let i = 0; i < transSteps; i++) {
      const nxt = rk4Step3D(pFn, qFn, rFn, x, y, z, dt, 1e7);
      if (!nxt || Math.hypot(nxt[0], nxt[1], nxt[2]) > divLimit) {
        diverged = true;
        break;
      }
      [x, y, z] = nxt;
    }
    if (diverged) continue;

    const cloud: Vec3[] = [];
    const timed: Array<{ x: number; y: number; z: number; t: number }> = [];
    let minX = Infinity,
      maxX = -Infinity;
    let minY = Infinity,
      maxY = -Infinity;
    let minZ = Infinity,
      maxZ = -Infinity;
    let sx = 0,
      sy = 0,
      sz = 0;
    const keepEvery = Math.max(1, Math.floor(sampleSteps / 420));

    for (let i = 0; i < sampleSteps; i++) {
      const nxt = rk4Step3D(pFn, qFn, rFn, x, y, z, dt, 1e7);
      if (!nxt || Math.hypot(nxt[0], nxt[1], nxt[2]) > divLimit) {
        diverged = true;
        break;
      }
      [x, y, z] = nxt;
      const t = i * dt;
      if (i % keepEvery === 0) cloud.push({ x, y, z });
      if (i % 3 === 0) timed.push({ x, y, z, t });
      sx += x;
      sy += y;
      sz += z;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    if (diverged || cloud.length < 4) continue;

    const span = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ);
    const center: Vec3 = {
      x: sx / sampleSteps,
      y: sy / sampleSteps,
      z: sz / sampleSteps,
    };

    // Deduplicate attractors with very similar centers & spans
    const dup = out.some(
      (a) =>
        Math.hypot(
          a.center.x - center.x,
          a.center.y - center.y,
          a.center.z - center.z,
        ) < Math.max(0.25, diag * 0.06) &&
        Math.abs(a.boundsSpan - span) < Math.max(0.35, diag * 0.08),
    );
    if (dup) continue;

    let kind: AttractorKind3D = "unclassified";
    let period: number | null = null;
    let lle: number | null = null;

    const eqHit = equilibria.find(
      (eq) =>
        Math.hypot(x - eq.x, y - eq.y, z - eq.z) < Math.max(0.15, diag * 0.025),
    );
    if (span < Math.max(0.08, diag * 0.012) || eqHit) {
      kind = "equilibrium";
    } else {
      // Recurrence check for periodic orbit
      const ref = timed[timed.length - 1];
      const recTol = Math.max(0.06, span * 0.045);
      let foundPeriod: number | null = null;
      for (let i = timed.length - 12; i >= 0; i--) {
        const pt = timed[i];
        const dtBack = ref.t - pt.t;
        if (dtBack < 0.35) continue;
        if (Math.hypot(ref.x - pt.x, ref.y - pt.y, ref.z - pt.z) < recTol) {
          foundPeriod = dtBack;
          break;
        }
      }

      const lyap = computeLyapunovTrajectory3D(
        pFn,
        qFn,
        rFn,
        { x, y, z },
        {
          horizon: Math.min(18, sampleT),
          transientTime: 1,
          dt: 0.025,
          renormInterval: 0.2,
        },
      );
      lle = lyap.exponents[0];

      if (lle > 0.04) {
        kind = "strange";
      } else if (foundPeriod !== null) {
        kind = "periodic";
        period = foundPeriod;
      } else {
        kind = "unclassified";
      }
    }

    const idx = out.length;
    const label =
      kind === "equilibrium"
        ? "Equilibrium attractor"
        : kind === "periodic"
          ? "Periodic orbit candidate"
          : kind === "strange"
            ? "Strange attractor candidate"
            : "Bounded set (unclassified)";

    out.push({
      id: `attr-${idx + 1}`,
      kind,
      label,
      color: BASIN_PALETTE_HEX[idx % BASIN_PALETTE_HEX.length],
      center,
      boundsSpan: span,
      estimatedPeriod: period,
      estimatedLle: lle,
      pointCloud: cloud,
      note: formatFiniteTimeNote(transient + sampleT),
    });
  }

  return out;
}

// ============================================================================
// 8. Bifurcation Parameter Sweeps
// ============================================================================

export interface BifurcationEqPoint {
  param: number;
  value: number;
  category: EquilibriumAnalysis3D["category"];
}

export interface BifurcationSamplePoint {
  param: number;
  value: number;
}

export interface BifurcationSweepResult3D {
  parameterName: string;
  paramMin: number;
  paramMax: number;
  observable: Bifurcation3DConfig["observable"];
  samples: BifurcationSamplePoint[];
  eqBranches: BifurcationEqPoint[];
  lyapunovCurve: Array<{ param: number; lle: number }>;
  stepsCompleted: number;
  totalSteps: number;
  note: string;
}

const RESERVED_IDENTIFIERS = new Set([
  "x",
  "y",
  "z",
  "t",
  "pi",
  "π",
  "e",
  "tau",
  "i",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "atan2",
  "sinh",
  "cosh",
  "tanh",
  "asinh",
  "acosh",
  "atanh",
  "exp",
  "log",
  "log10",
  "log2",
  "ln",
  "sqrt",
  "cbrt",
  "abs",
  "sign",
  "floor",
  "ceil",
  "round",
  "min",
  "max",
  "pow",
  "mod",
  "sec",
  "csc",
  "cot",
]);

/** Extracts free symbolic parameter names (including Greek letters) referenced in P, Q, R expressions. */
export function extractFreeSymbols3D(
  pExpr: string,
  qExpr: string,
  rExpr: string,
): string[] {
  const combined = `${pExpr} ${qExpr} ${rExpr}`;
  const found = new Set<string>();
  const matches = combined.match(/[\p{L}_][\p{L}\p{N}_]*/gu);
  if (!matches) return [];
  for (const m of matches) {
    if (!RESERVED_IDENTIFIERS.has(m.toLowerCase())) {
      found.add(m);
    }
  }
  return Array.from(found).sort();
}

export function computeBifurcationStep3D(
  buildField: (
    paramVal: number,
  ) => {
    pFn: Scalar3DEvaluator;
    qFn: Scalar3DEvaluator;
    rFn: Scalar3DEvaluator;
  } | null,
  paramVal: number,
  bounds: Bounds3D,
  config: Bifurcation3DConfig,
  seed: Vec3,
  poincareConfig?: Poincare3DConfig,
): {
  samples: BifurcationSamplePoint[];
  eqBranches: BifurcationEqPoint[];
  lle: number | null;
  nextSeed: Vec3;
} {
  const fns = buildField(paramVal);
  if (!fns) {
    return { samples: [], eqBranches: [], lle: null, nextSeed: seed };
  }
  const { pFn, qFn, rFn } = fns;
  const samples: BifurcationSamplePoint[] = [];
  const eqBranches: BifurcationEqPoint[] = [];

  if (config.continueEquilibria || config.observable === "equilibria") {
    const eqs = findEquilibria3D(pFn, qFn, rFn, bounds, 3);
    for (const eq of eqs) {
      const val =
        config.observable === "extremaY"
          ? eq.y
          : config.observable === "extremaZ"
            ? eq.z
            : eq.x;
      eqBranches.push({ param: paramVal, value: val, category: eq.category });
      if (config.observable === "equilibria") {
        samples.push({ param: paramVal, value: val });
      }
    }
  }

  let x = seed.x;
  let y = seed.y;
  let z = seed.z;
  const dt = 0.025;
  const transient = Math.max(0, Math.min(40, config.transientTime));
  const sampleT = Math.max(2, Math.min(40, config.sampleTime));
  const transSteps = Math.round(transient / dt);
  const sampleSteps = Math.min(1800, Math.round(sampleT / dt));
  const ceil = Math.max(
    30,
    Math.hypot(
      bounds.xMax - bounds.xMin,
      bounds.yMax - bounds.yMin,
      bounds.zMax - bounds.zMin,
    ) * 8,
  );

  let ok = true;
  for (let i = 0; i < transSteps; i++) {
    const nxt = rk4Step3D(pFn, qFn, rFn, x, y, z, dt, 1e7);
    if (!nxt || Math.hypot(nxt[0], nxt[1], nxt[2]) > ceil) {
      ok = false;
      break;
    }
    [x, y, z] = nxt;
  }

  let nextSeed = seed;
  if (ok && config.observable !== "equilibria") {
    const basis = poincareConfig ? buildPoincareBasis(poincareConfig) : null;
    let prevX = x,
      prevY = y,
      prevZ = z;
    let prev2X = x,
      prev2Y = y,
      prev2Z = z;
    let prevD = basis
      ? v3Dot(v3Sub({ x, y, z }, basis.center), basis.normal)
      : 0;

    for (let i = 0; i < sampleSteps; i++) {
      const nxt = rk4Step3D(pFn, qFn, rFn, x, y, z, dt, 1e7);
      if (!nxt || Math.hypot(nxt[0], nxt[1], nxt[2]) > ceil) {
        ok = false;
        break;
      }
      [x, y, z] = nxt;

      if (config.observable === "poincare" && basis) {
        const curD = v3Dot(v3Sub({ x, y, z }, basis.center), basis.normal);
        const dir = poincareConfig?.direction ?? "positive";
        const hitPos =
          prevD < 0 && curD >= 0 && (dir === "positive" || dir === "both");
        const hitNeg =
          prevD > 0 && curD <= 0 && (dir === "negative" || dir === "both");
        if (hitPos || hitNeg) {
          const alpha =
            Math.abs(curD - prevD) > 1e-12
              ? Math.max(0, Math.min(1, -prevD / (curD - prevD)))
              : 0.5;
          const hx = prevX + (x - prevX) * alpha;
          const hy = prevY + (y - prevY) * alpha;
          const hz = prevZ + (z - prevZ) * alpha;
          samples.push({
            param: paramVal,
            value: v3Dot(v3Sub({ x: hx, y: hy, z: hz }, basis.center), basis.u),
          });
          if (samples.length >= 24) break;
        }
        prevD = curD;
      } else if (i >= 2) {
        const pick =
          config.observable === "extremaY"
            ? [prev2Y, prevY, y]
            : config.observable === "extremaZ"
              ? [prev2Z, prevZ, z]
              : [prev2X, prevX, x];
        if (pick[1] > pick[0] && pick[1] > pick[2]) {
          samples.push({ param: paramVal, value: pick[1] });
          if (samples.length >= 24) break;
        }
      }
      prev2X = prevX;
      prev2Y = prevY;
      prev2Z = prevZ;
      prevX = x;
      prevY = y;
      prevZ = z;
    }
    if (ok && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      nextSeed = { x, y, z };
    }
  }

  let lle: number | null = null;
  if (config.computeLyapunov && ok) {
    const res = computeLyapunovTrajectory3D(pFn, qFn, rFn, nextSeed, {
      horizon: Math.min(16, sampleT),
      transientTime: 0,
      dt: 0.025,
      renormInterval: 0.25,
    });
    lle = res.exponents[0];
  }

  return { samples, eqBranches, lle, nextSeed };
}

// Re-export helpers for consumers
export { analyzeEquilibrium3D, findEquilibria3D };
