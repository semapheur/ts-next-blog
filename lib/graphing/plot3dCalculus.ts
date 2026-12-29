import {
  v3Add,
  v3Cross,
  v3Dot,
  v3IsFinite,
  v3Len,
  v3Normalize,
  v3Scale,
  v3Sub,
} from "./plot3dMath";
import type {
  CriticalPoint3D,
  CurlFieldSample3D,
  CurveDiffPoint3D,
  CurveDiffPointResult3D,
  CurveIntegralsResult3D,
  DifferentialProbeResult,
  DiffPoint3D,
  DiffPointResult3D,
  DivergenceProbeResult,
  DivergenceVolumeData3D,
  DivergenceVolumeSample3D,
  IntegralResult3D,
  PlanarDomainMode,
  Point2D,
  QuadratureTolerancePreset,
  SurfaceGradientSample3D,
  Vec3,
  VectorFieldDiffPoint3D,
  VectorFieldDiffPointResult3D,
  VolumeDomainMode,
} from "./plot3dTypes";

// ============================================================================
// Differential Calculus: Gradient, Directional Derivative, Hessian & Extrema
// ============================================================================

export function evaluateDifferentialProbe(
  fn: (x: number, y: number) => number,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  h = 1e-3,
): DifferentialProbeResult {
  const dirLen = Math.hypot(dirX, dirY);
  const ux = dirLen > 1e-9 ? dirX / dirLen : 1;
  const uy = dirLen > 1e-9 ? dirY / dirLen : 0;

  const f0 = fn(x, y);
  const fpx = fn(x + h, y);
  const fmx = fn(x - h, y);
  const fpy = fn(x, y + h);
  const fmy = fn(x, y - h);
  const fpp = fn(x + h, y + h);
  const fpm = fn(x + h, y - h);
  const fmp = fn(x - h, y + h);
  const fmm = fn(x - h, y - h);

  if (![f0, fpx, fmx, fpy, fmy].every((v) => Number.isFinite(v))) {
    return {
      valid: false,
      world: null,
      gradient: null,
      directionalDerivative: null,
      unitDir: { ux, uy },
      hessian: null,
      note: "Function or first derivative undefined at probe",
    };
  }

  const gx = (fpx - fmx) / (2 * h);
  const gy = (fpy - fmy) / (2 * h);
  const norm = Math.hypot(gx, gy);
  const directionalDerivative = gx * ux + gy * uy;

  let hessian: DifferentialProbeResult["hessian"] = null;
  if ([fpp, fpm, fmp, fmm].every((v) => Number.isFinite(v))) {
    const fxx = (fpx - 2 * f0 + fmx) / (h * h);
    const fyy = (fpy - 2 * f0 + fmy) / (h * h);
    const fxy = (fpp - fpm - fmp + fmm) / (4 * h * h);
    const trace = fxx + fyy;
    const det = fxx * fyy - fxy * fxy;
    const disc = Math.sqrt(Math.max(0, 0.25 * trace * trace - det));
    const eig1 = 0.5 * trace + disc;
    const eig2 = 0.5 * trace - disc;
    hessian = { fxx, fxy, fyy, det, eig1, eig2 };
  }

  return {
    valid: true,
    world: { x, y, z: f0 },
    gradient: { gx, gy, norm },
    directionalDerivative,
    unitDir: { ux, uy },
    hessian,
    note: null,
  };
}

function invalidDiffPoint(
  point: DiffPoint3D,
  surfaceKind: "surface" | "parametricSurface",
  ux: number,
  uy: number,
  note: string,
): DiffPointResult3D {
  return {
    pointId: point.id,
    surfaceId: point.surfaceId,
    surfaceKind,
    valid: false,
    world: null,
    normal: null,
    tangentU: null,
    tangentV: null,
    basisE1: null,
    basisE2: null,
    gradient2d: null,
    surfaceGradient: null,
    gradientNorm: 0,
    unitDir2d: { ux, uy },
    directionalVec: null,
    directionalDerivative: null,
    hessian: null,
    note,
  };
}

/**
 * Evaluates full local differential geometry for a point on either a Cartesian explicit
 * scalar surface z = f(x, y) or a general parameterized surface r(u, v).
 * Gradient and directional derivative vectors are ALWAYS tangent to the surface.
 */
export function evaluateSurfaceDiffPoint(
  point: DiffPoint3D,
  options: {
    surfaceKind: "surface" | "parametricSurface";
    /** Explicit Cartesian evaluator z = f(x, y) when applicable. */
    explicitCartesianFn?: (x: number, y: number) => number;
    /** General parametric evaluator r(u, v) -> Vec3. */
    posFn: (u: number, v: number) => Vec3;
    /** Active parameter domain span for adaptive finite differences. */
    uSpan?: number;
    vSpan?: number;
    flipNormal?: boolean;
  },
): DiffPointResult3D {
  const angleRad = (point.dirAngleDeg * Math.PI) / 180;
  const ux = Math.cos(angleRad);
  const uy = Math.sin(angleRad);
  const {
    surfaceKind,
    explicitCartesianFn,
    posFn,
    flipNormal = false,
  } = options;
  const hU = Math.max(1e-4, Math.min(2e-2, (options.uSpan ?? 4) * 5e-4));
  const hV = Math.max(1e-4, Math.min(2e-2, (options.vSpan ?? 4) * 5e-4));

  if (surfaceKind === "surface" && explicitCartesianFn) {
    const h = Math.max(1e-4, Math.min(hU, hV));
    const probe = evaluateDifferentialProbe(
      explicitCartesianFn,
      point.u,
      point.v,
      ux,
      uy,
      h,
    );
    if (!probe.valid || !probe.world || !probe.gradient) {
      return invalidDiffPoint(
        point,
        surfaceKind,
        ux,
        uy,
        probe.note ?? "Undefined at point",
      );
    }
    const { gx, gy, norm } = probe.gradient;
    const tangentU: Vec3 = { x: 1, y: 0, z: gx };
    const tangentV: Vec3 = { x: 0, y: 1, z: gy };
    let normal = v3Normalize({ x: -gx, y: -gy, z: 1 });
    if (flipNormal) normal = v3Scale(normal, -1);

    const e1 = v3Normalize(tangentU);
    const e2 = v3Normalize(v3Cross(normal, e1));

    // Steepest ascent vector of z = f(x, y) lifted onto the tangent plane:
    // fx * r_x + fy * r_y = (fx, fy, fx^2 + fy^2)
    const surfaceGradient: Vec3 = {
      x: gx,
      y: gy,
      z: gx * gx + gy * gy,
    };
    const dirDeriv = probe.directionalDerivative ?? 0;
    // Directional tangent vector on the surface in the XY direction (ux, uy):
    // ux * r_x + uy * r_y = (ux, uy, D_u f)
    const directionalVec: Vec3 = {
      x: ux,
      y: uy,
      z: dirDeriv,
    };

    return {
      pointId: point.id,
      surfaceId: point.surfaceId,
      surfaceKind,
      valid: true,
      world: probe.world,
      normal,
      tangentU,
      tangentV,
      basisE1: e1,
      basisE2: e2,
      gradient2d: { gx, gy, norm },
      surfaceGradient,
      gradientNorm: norm,
      unitDir2d: { ux, uy },
      directionalVec,
      directionalDerivative: dirDeriv,
      hessian: probe.hessian,
      note: null,
    };
  }

  // General parametric / non-Cartesian surface r(u, v)
  const p0 = posFn(point.u, point.v);
  const pup = posFn(point.u + hU, point.v);
  const pum = posFn(point.u - hU, point.v);
  const pvp = posFn(point.u, point.v + hV);
  const pvm = posFn(point.u, point.v - hV);

  if (![p0, pup, pum, pvp, pvm].every(v3IsFinite)) {
    return invalidDiffPoint(
      point,
      surfaceKind,
      ux,
      uy,
      "Surface or partial derivative undefined at point",
    );
  }

  const tangentU = v3Scale(v3Sub(pup, pum), 1 / (2 * hU));
  const tangentV = v3Scale(v3Sub(pvp, pvm), 1 / (2 * hV));
  const cross = v3Cross(tangentU, tangentV);
  const crossLen = v3Len(cross);
  if (!Number.isFinite(crossLen) || crossLen < 1e-8) {
    return invalidDiffPoint(
      point,
      surfaceKind,
      ux,
      uy,
      "Degenerate tangent plane (singular parameterization)",
    );
  }

  let normal = v3Scale(cross, 1 / crossLen);
  if (flipNormal) normal = v3Scale(normal, -1);

  const e1Len = v3Len(tangentU);
  const e1 =
    e1Len > 1e-8 ? v3Scale(tangentU, 1 / e1Len) : v3Normalize(tangentV);
  const e2 = v3Normalize(v3Cross(normal, e1));

  // Intrinsic Riemannian gradient of height function z along the surface:
  // ∇_S z = k̂ - (k̂ · n) n
  const kDotN = normal.z;
  const surfaceGradient: Vec3 = {
    x: -kDotN * normal.x,
    y: -kDotN * normal.y,
    z: 1 - kDotN * normal.z,
  };
  const gradientNorm = v3Len(surfaceGradient);

  // Unit tangent vector in local orthonormal frame (e1, e2)
  const unitTangent = v3Add(v3Scale(e1, ux), v3Scale(e2, uy));
  const directionalDerivative = v3Dot(surfaceGradient, unitTangent);

  return {
    pointId: point.id,
    surfaceId: point.surfaceId,
    surfaceKind,
    valid: true,
    world: p0,
    normal,
    tangentU,
    tangentV,
    basisE1: e1,
    basisE2: e2,
    gradient2d: null,
    surfaceGradient,
    gradientNorm,
    unitDir2d: { ux, uy },
    directionalVec: unitTangent,
    directionalDerivative,
    hessian: null,
    note: null,
  };
}

/**
 * Samples surface-tangent height gradient vectors directly on an explicit or parametric surface.
 */
export function sampleSurfaceGradientField(options: {
  surfaceKind: "surface" | "parametricSurface";
  explicitCartesianFn?: (x: number, y: number) => number;
  posFn: (u: number, v: number) => Vec3;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  density: number;
  flipNormal?: boolean;
  bounds?: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    zMin: number;
    zMax: number;
  };
}): { samples: SurfaceGradientSample3D[]; maxMag: number; cellSize: number } {
  const {
    surfaceKind,
    explicitCartesianFn,
    posFn,
    uMin,
    uMax,
    vMin,
    vMax,
    density,
    flipNormal = false,
    bounds,
  } = options;
  const n = Math.max(3, Math.min(18, Math.round(density)));
  const uSpan = Math.max(1e-6, uMax - uMin);
  const vSpan = Math.max(1e-6, vMax - vMin);
  const samples: SurfaceGradientSample3D[] = [];
  let maxMag = 0;

  for (let i = 0; i < n; i++) {
    const tu = n === 1 ? 0.5 : (i + 0.5) / n;
    const u = uMin + tu * uSpan;
    for (let j = 0; j < n; j++) {
      const tv = n === 1 ? 0.5 : (j + 0.5) / n;
      const v = vMin + tv * vSpan;
      const res = evaluateSurfaceDiffPoint(
        {
          id: "gf",
          label: "",
          color: "#ef4444",
          visible: true,
          surfaceId: "",
          u,
          v,
          showTangentPlane: false,
          showNormal: false,
          showGradient: true,
          showDirectional: false,
          dirAngleDeg: 0,
          planeSize: 0.5,
          vectorScale: 1,
        },
        {
          surfaceKind,
          explicitCartesianFn,
          posFn,
          uSpan,
          vSpan,
          flipNormal,
        },
      );
      if (!res.valid || !res.world || !res.normal || !res.surfaceGradient)
        continue;
      const p = res.world;
      if (
        bounds &&
        (p.x < bounds.xMin - 1e-4 ||
          p.x > bounds.xMax + 1e-4 ||
          p.y < bounds.yMin - 1e-4 ||
          p.y > bounds.yMax + 1e-4 ||
          p.z < bounds.zMin - 1e-4 ||
          p.z > bounds.zMax + 1e-4)
      ) {
        continue;
      }
      const magnitude = res.gradientNorm;
      if (!Number.isFinite(magnitude)) continue;
      if (magnitude > maxMag) maxMag = magnitude;
      samples.push({
        world: p,
        normal: res.normal,
        gradient: res.surfaceGradient,
        magnitude,
      });
    }
  }

  const cellSize = Math.min(uSpan, vSpan) / n;
  return { samples, maxMag, cellSize };
}

export function classifyHessianEigenvalues(
  eig1: number,
  eig2: number,
  tol = 1e-3,
): { kind: CriticalPoint3D["kind"]; note: string } {
  if (!Number.isFinite(eig1) || !Number.isFinite(eig2)) {
    return { kind: "inconclusive", note: "Undefined Hessian" };
  }
  if (eig1 > tol && eig2 > tol) {
    return { kind: "min", note: "Positive definite Hessian (λ₁, λ₂ > 0)" };
  }
  if (eig1 < -tol && eig2 < -tol) {
    return { kind: "max", note: "Negative definite Hessian (λ₁, λ₂ < 0)" };
  }
  if ((eig1 > tol && eig2 < -tol) || (eig1 < -tol && eig2 > tol)) {
    return { kind: "saddle", note: "Indefinite Hessian (opposite signs)" };
  }
  return { kind: "inconclusive", note: "Degenerate / near-zero eigenvalue" };
}

/**
 * Numerically detects and classifies critical points (local min, max, saddle, inconclusive)
 * of z = f(x, y) over [uMin, uMax] × [vMin, vMax].
 *
 * Uses adaptive grid pre-sampling to identify candidate cells (local extrema, gradient
 * sign-changes, small-gradient valleys, and undefined/discontinuous-gradient kinks), then
 * refines smooth candidates with damped Newton + backtracking on ∇f = 0 (with gradient-descent
 * fallback on ½‖∇f‖² near singular Hessians) and refines non-differentiable candidates via
 * derivative-free pattern search.
 *
 * Note: Numerical detection is not mathematically guaranteed to be exhaustive.
 */
export function detectCriticalPoints3D(
  fn: (x: number, y: number) => number,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  gridSize = 18,
  maxPoints = 600,
): CriticalPoint3D[] {
  const xSpan = uMax - uMin;
  const ySpan = vMax - vMin;
  if (
    !Number.isFinite(xSpan) ||
    !Number.isFinite(ySpan) ||
    xSpan <= 1e-9 ||
    ySpan <= 1e-9
  ) {
    return [];
  }

  const safeEval = (x: number, y: number): number => {
    try {
      const val = fn(x, y);
      return Number.isFinite(val) ? val : Number.NaN;
    } catch {
      return Number.NaN;
    }
  };

  // Probe oscillation frequency along non-symmetric scanlines so periodic functions
  // are sampled densely enough across the entire visible domain (no missed periods).
  const probeFracs = [0.09, 0.19, 0.31, 0.43, 0.52, 0.61, 0.73, 0.82, 0.91];
  const probeSamples = 96;
  const countFlips = (isHorizontal: boolean): number => {
    let maxFlips = 0;
    for (const frac of probeFracs) {
      const fixed = isHorizontal ? vMin + frac * ySpan : uMin + frac * xSpan;
      let prev = Number.NaN;
      let prevSlopeSign = 0;
      let flips = 0;
      let minVal = Number.POSITIVE_INFINITY;
      let maxVal = Number.NEGATIVE_INFINITY;
      const vals = new Float64Array(probeSamples + 1);
      for (let k = 0; k <= probeSamples; k++) {
        const t = k / probeSamples;
        const v = isHorizontal
          ? safeEval(uMin + t * xSpan, fixed)
          : safeEval(fixed, vMin + t * ySpan);
        vals[k] = v;
        if (Number.isFinite(v)) {
          if (v < minVal) minVal = v;
          if (v > maxVal) maxVal = v;
        }
      }
      const lineScale =
        Number.isFinite(minVal) && Number.isFinite(maxVal)
          ? maxVal - minVal
          : 0;
      if (lineScale <= 1e-9) continue;
      const slopeNoise = lineScale * 1e-5;
      for (let k = 0; k <= probeSamples; k++) {
        const v = vals[k];
        if (!Number.isFinite(v)) {
          prev = Number.NaN;
          prevSlopeSign = 0;
          continue;
        }
        if (Number.isFinite(prev)) {
          const d = v - prev;
          if (Math.abs(d) > slopeNoise) {
            const sign = d > 0 ? 1 : -1;
            if (prevSlopeSign !== 0 && sign !== prevSlopeSign) {
              flips++;
            }
            prevSlopeSign = sign;
          }
        }
        prev = v;
      }
      if (flips > maxFlips) maxFlips = flips;
    }
    return maxFlips;
  };

  const baseN = Math.max(16, Math.min(32, Math.round(gridSize)));
  const flipsX = countFlips(true);
  const flipsY = countFlips(false);
  let nx = Math.max(baseN, Math.ceil(flipsX * 3.5) + 4);
  let ny = Math.max(baseN, Math.ceil(flipsY * 3.5) + 4);
  nx = Math.min(72, nx);
  ny = Math.min(72, ny);
  const maxCells = 4096;
  if (nx * ny > maxCells) {
    const scale = Math.sqrt(maxCells / (nx * ny));
    nx = Math.max(16, Math.floor(nx * scale));
    ny = Math.max(16, Math.floor(ny * scale));
  }

  const minSpan = Math.min(xSpan, ySpan);
  const cellDx = xSpan / nx;
  const cellDy = ySpan / ny;
  const minCell = Math.min(cellDx, cellDy);
  const h = Math.max(1e-6, Math.min(minSpan * 4e-4, minCell * 1.5e-3));
  const dedupTol = Math.max(1e-3, minCell * 0.22);

  const clampX = (x: number) => Math.max(uMin, Math.min(uMax, x));
  const clampY = (y: number) => Math.max(vMin, Math.min(vMax, y));

  const evalGradHess = (x: number, y: number) => {
    const f0 = safeEval(x, y);
    const fpx = safeEval(x + h, y);
    const fmx = safeEval(x - h, y);
    const fpy = safeEval(x, y + h);
    const fmy = safeEval(x, y - h);
    const fpp = safeEval(x + h, y + h);
    const fpm = safeEval(x + h, y - h);
    const fmp = safeEval(x - h, y + h);
    const fmm = safeEval(x - h, y - h);
    if (![f0, fpx, fmx, fpy, fmy, fpp, fpm, fmp, fmm].every(Number.isFinite)) {
      return null;
    }
    const gx = (fpx - fmx) / (2 * h);
    const gy = (fpy - fmy) / (2 * h);
    const fxx = (fpx - 2 * f0 + fmx) / (h * h);
    const fyy = (fpy - 2 * f0 + fmy) / (h * h);
    const fxy = (fpp - fpm - fmp + fmm) / (4 * h * h);
    if (![gx, gy, fxx, fyy, fxy].every(Number.isFinite)) return null;
    return { f0, gx, gy, fxx, fyy, fxy };
  };

  // Checks continuity & one-sided derivative jump at a point where f is finite
  const probeKinkOrUndefined = (x: number, y: number, f0: number) => {
    const kh = Math.max(1e-4, Math.min(minSpan * 2e-3, minCell * 0.04));
    const fpx = safeEval(x + kh, y);
    const fmx = safeEval(x - kh, y);
    const fpy = safeEval(x, y + kh);
    const fmy = safeEval(x, y - kh);
    const hasMissingNeighbor =
      !Number.isFinite(fpx) ||
      !Number.isFinite(fmx) ||
      !Number.isFinite(fpy) ||
      !Number.isFinite(fmy);
    if (hasMissingNeighbor) {
      return {
        isCandidate: true,
        missingNeighbor: true,
        kinkScore: Number.POSITIVE_INFINITY,
      };
    }
    const dxp = (fpx - f0) / kh;
    const dxm = (f0 - fmx) / kh;
    const dyp = (fpy - f0) / kh;
    const dym = (f0 - fmy) / kh;
    const jumpX = Math.abs(dxp - dxm);
    const jumpY = Math.abs(dyp - dym);
    const signFlipX = dxp * dxm < 0;
    const signFlipY = dyp * dym < 0;
    const maxJump = Math.max(jumpX, jumpY);
    // True kinks/cusps keep finite jumps even as step shrinks, unlike smooth curves where |d+ - d-| = O(kh * f'')
    const kh2 = kh * 0.25;
    const fpx2 = safeEval(x + kh2, y);
    const fmx2 = safeEval(x - kh2, y);
    const fpy2 = safeEval(x, y + kh2);
    const fmy2 = safeEval(x, y - kh2);
    if (![fpx2, fmx2, fpy2, fmy2].every(Number.isFinite)) {
      return {
        isCandidate: true,
        missingNeighbor: true,
        kinkScore: Number.POSITIVE_INFINITY,
      };
    }
    const jumpX2 = Math.abs((fpx2 - f0) / kh2 - (f0 - fmx2) / kh2);
    const jumpY2 = Math.abs((fpy2 - f0) / kh2 - (f0 - fmy2) / kh2);
    const maxJump2 = Math.max(jumpX2, jumpY2);
    // For smooth f, maxJump2 ≈ 0.25 * maxJump. For kinks/cusps, maxJump2 >= 0.7 * maxJump.
    // For jump discontinuities, maxJump2 ≈ 4 * maxJump (we reject huge discontinuities separately).
    const ratio = maxJump > 1e-6 ? maxJump2 / maxJump : 0;
    const isKink =
      maxJump > 0.15 && ratio > 0.6 && ratio < 2.2 && (signFlipX || signFlipY);
    return { isCandidate: isKink, missingNeighbor: false, kinkScore: maxJump2 };
  };

  // Classify a point by inspecting values on a tiny circular ring around (x, y)
  const classifyByRing = (
    x: number,
    y: number,
    f0: number,
    ringRadius: number,
    fScale: number,
  ): {
    kind: CriticalPoint3D["kind"];
    continuous: boolean;
    crossings: number;
    flat: boolean;
    maxAbsDiff: number;
  } => {
    const samples = 12;
    const tol = Math.max(1e-7, 1e-6 * fScale);
    const maxJumpAllowed = Math.max(
      0.5,
      0.35 * fScale + 2 * ringRadius * Math.max(1, fScale),
    );
    let pos = 0;
    let neg = 0;
    let finiteCount = 0;
    let maxAbsDiff = 0;
    const signs: number[] = [];
    for (let k = 0; k < samples; k++) {
      const ang = (k / samples) * Math.PI * 2;
      const rx = x + Math.cos(ang) * ringRadius;
      const ry = y + Math.sin(ang) * ringRadius;
      if (
        rx < uMin - 1e-9 ||
        rx > uMax + 1e-9 ||
        ry < vMin - 1e-9 ||
        ry > vMax + 1e-9
      ) {
        continue;
      }
      const val = safeEval(rx, ry);
      if (!Number.isFinite(val)) continue;
      finiteCount++;
      const diff = val - f0;
      const absDiff = Math.abs(diff);
      if (absDiff > maxAbsDiff) maxAbsDiff = absDiff;
      if (absDiff > maxJumpAllowed && absDiff > ringRadius * 1000) {
        return {
          kind: "inconclusive",
          continuous: false,
          crossings: 0,
          flat: false,
          maxAbsDiff,
        };
      }
      if (diff > tol) {
        pos++;
        signs.push(1);
      } else if (diff < -tol) {
        neg++;
        signs.push(-1);
      }
    }
    if (finiteCount < 4) {
      return {
        kind: "inconclusive",
        continuous: finiteCount > 0,
        crossings: 0,
        flat: false,
        maxAbsDiff,
      };
    }
    if (pos === 0 && neg === 0) {
      return {
        kind: "inconclusive",
        continuous: true,
        crossings: 0,
        flat: true,
        maxAbsDiff,
      };
    }
    if (pos > 0 && neg === 0) {
      return {
        kind: "min",
        continuous: true,
        crossings: 0,
        flat: false,
        maxAbsDiff,
      };
    }
    if (neg > 0 && pos === 0) {
      return {
        kind: "max",
        continuous: true,
        crossings: 0,
        flat: false,
        maxAbsDiff,
      };
    }
    let crossings = 0;
    for (let i = 0; i < signs.length; i++) {
      if (signs[i] !== signs[(i + 1) % signs.length]) crossings++;
    }
    if (crossings >= 4) {
      return {
        kind: "saddle",
        continuous: true,
        crossings,
        flat: false,
        maxAbsDiff,
      };
    }
    return {
      kind: "inconclusive",
      continuous: true,
      crossings,
      flat: false,
      maxAbsDiff,
    };
  };

  // 1. Pre-sample f once on the adaptive (nx+1)×(ny+1) grid and derive candidate gradients from gridF
  const rowsY = ny + 1;
  const gridF = new Float64Array((nx + 1) * rowsY);
  const gridGx = new Float64Array((nx + 1) * rowsY);
  const gridGy = new Float64Array((nx + 1) * rowsY);
  const gridG = new Float64Array((nx + 1) * rowsY);
  let fMin = Number.POSITIVE_INFINITY;
  let fMax = Number.NEGATIVE_INFINITY;
  const idxOf = (i: number, j: number) => i * rowsY + j;

  for (let i = 0; i <= nx; i++) {
    const x = uMin + (i / nx) * xSpan;
    for (let j = 0; j <= ny; j++) {
      const y = vMin + (j / ny) * ySpan;
      const f = safeEval(x, y);
      gridF[idxOf(i, j)] = f;
      if (Number.isFinite(f)) {
        if (f < fMin) fMin = f;
        if (f > fMax) fMax = f;
      }
    }
  }

  if (!Number.isFinite(fMin) || !Number.isFinite(fMax)) return [];

  let gMedianAccum = 0;
  let gCount = 0;
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= ny; j++) {
      const idx = idxOf(i, j);
      const f0 = gridF[idx];
      if (!Number.isFinite(f0)) {
        gridGx[idx] = Number.NaN;
        gridGy[idx] = Number.NaN;
        gridG[idx] = Number.NaN;
        continue;
      }
      let gx = Number.NaN;
      if (i > 0 && i < nx) {
        const fl = gridF[idxOf(i - 1, j)];
        const fr = gridF[idxOf(i + 1, j)];
        if (Number.isFinite(fl) && Number.isFinite(fr))
          gx = (fr - fl) / (2 * cellDx);
        else if (Number.isFinite(fr)) gx = (fr - f0) / cellDx;
        else if (Number.isFinite(fl)) gx = (f0 - fl) / cellDx;
      } else if (i === 0) {
        const fr = gridF[idxOf(1, j)];
        if (Number.isFinite(fr)) gx = (fr - f0) / cellDx;
      } else {
        const fl = gridF[idxOf(nx - 1, j)];
        if (Number.isFinite(fl)) gx = (f0 - fl) / cellDx;
      }
      let gy = Number.NaN;
      if (j > 0 && j < ny) {
        const fd = gridF[idxOf(i, j - 1)];
        const fu = gridF[idxOf(i, j + 1)];
        if (Number.isFinite(fd) && Number.isFinite(fu))
          gy = (fu - fd) / (2 * cellDy);
        else if (Number.isFinite(fu)) gy = (fu - f0) / cellDy;
        else if (Number.isFinite(fd)) gy = (f0 - fd) / cellDy;
      } else if (j === 0) {
        const fu = gridF[idxOf(i, 1)];
        if (Number.isFinite(fu)) gy = (fu - f0) / cellDy;
      } else {
        const fd = gridF[idxOf(i, ny - 1)];
        if (Number.isFinite(fd)) gy = (f0 - fd) / cellDy;
      }
      gridGx[idx] = gx;
      gridGy[idx] = gy;
      if (Number.isFinite(gx) && Number.isFinite(gy)) {
        const gn = Math.hypot(gx, gy);
        gridG[idx] = gn;
        gMedianAccum += gn;
        gCount++;
      } else {
        gridG[idx] = Number.NaN;
      }
    }
  }

  const fScale = Math.max(1e-3, fMax - fMin);
  const avgGrad = gCount > 0 ? gMedianAccum / gCount : 1;
  const gradTol = Math.max(
    1e-5,
    Math.min(2e-2, 2e-5 * Math.max(1, avgGrad, fScale)),
  );

  const cx = 0.5 * (uMin + uMax);
  const cy = 0.5 * (vMin + vMax);
  const smoothSeeds: Array<{
    x: number;
    y: number;
    priority: number;
    dist2: number;
  }> = [];
  const kinkSeeds: Array<{
    x: number;
    y: number;
    hint: "min" | "max" | "any";
    dist2: number;
  }> = [];

  for (let i = 0; i <= nx; i++) {
    const x = uMin + (i / nx) * xSpan;
    for (let j = 0; j <= ny; j++) {
      const y = vMin + (j / ny) * ySpan;
      const idx = idxOf(i, j);
      const f0 = gridF[idx];
      if (!Number.isFinite(f0)) continue;

      let isLocalMin = true;
      let isLocalMax = true;
      let isGradMin = Number.isFinite(gridG[idx]);
      let hasInvalidNbr = false;
      const g0 = gridG[idx];

      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          if (di === 0 && dj === 0) continue;
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || ni > nx || nj < 0 || nj > ny) continue;
          const nIdx = idxOf(ni, nj);
          const fnbr = gridF[nIdx];
          if (!Number.isFinite(fnbr)) {
            hasInvalidNbr = true;
            isLocalMin = false;
            isLocalMax = false;
            continue;
          }
          if (fnbr < f0 - 1e-12) isLocalMin = false;
          if (fnbr > f0 + 1e-12) isLocalMax = false;
          const gnbr = gridG[nIdx];
          if (isGradMin && Number.isFinite(gnbr) && gnbr < g0 - 1e-12) {
            isGradMin = false;
          }
        }
      }

      // Check 2×2 cell gradient sign changes (catches steep saddles and roots even if ‖∇f‖ > 2.5)
      let hasSignChange = false;
      if (i < nx && j < ny) {
        const gxs = [
          gridGx[idxOf(i, j)],
          gridGx[idxOf(i + 1, j)],
          gridGx[idxOf(i, j + 1)],
          gridGx[idxOf(i + 1, j + 1)],
        ];
        const gys = [
          gridGy[idxOf(i, j)],
          gridGy[idxOf(i + 1, j)],
          gridGy[idxOf(i, j + 1)],
          gridGy[idxOf(i + 1, j + 1)],
        ];
        if (gxs.every(Number.isFinite) && gys.every(Number.isFinite)) {
          const xHasPos = gxs.some((v) => v >= 0);
          const xHasNeg = gxs.some((v) => v <= 0);
          const yHasPos = gys.some((v) => v >= 0);
          const yHasNeg = gys.some((v) => v <= 0);
          hasSignChange = xHasPos && xHasNeg && yHasPos && yHasNeg;
        }
      }

      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (hasSignChange) {
        const mx = x + 0.5 * cellDx;
        const my = y + 0.5 * cellDy;
        smoothSeeds.push({
          x: mx,
          y: my,
          priority: 0,
          dist2: (mx - cx) ** 2 + (my - cy) ** 2,
        });
      }
      if (isLocalMin || isLocalMax) {
        smoothSeeds.push({ x, y, priority: 1, dist2: d2 });
        kinkSeeds.push({ x, y, hint: isLocalMin ? "min" : "max", dist2: d2 });
      } else if (isGradMin && Number.isFinite(g0)) {
        smoothSeeds.push({ x, y, priority: 2, dist2: d2 });
        if (hasInvalidNbr || !Number.isFinite(gridG[idx])) {
          kinkSeeds.push({ x, y, hint: "any", dist2: d2 });
        }
      } else if (hasInvalidNbr || !Number.isFinite(gridG[idx])) {
        kinkSeeds.push({ x, y, hint: "any", dist2: d2 });
      }
      // Also detect interior saddle-type kinks like |x| - |y|
      if (i < nx && j < ny && hasSignChange) {
        const mx = x + 0.5 * cellDx;
        const my = y + 0.5 * cellDy;
        kinkSeeds.push({
          x: mx,
          y: my,
          hint: "any",
          dist2: (mx - cx) ** 2 + (my - cy) ** 2,
        });
      }
    }
  }

  // Always seed center of domain lightly so centered functions like x^4+y^4 or |x|+|y| are checked
  if (Number.isFinite(safeEval(cx, cy))) {
    smoothSeeds.push({ x: cx, y: cy, priority: 3, dist2: 0 });
    kinkSeeds.push({ x: cx, y: cy, hint: "any", dist2: 0 });
  }

  // Prioritize sign-change cells, breaking ties center-outward so coverage is always balanced
  smoothSeeds.sort((a, b) =>
    a.priority !== b.priority ? a.priority - b.priority : a.dist2 - b.dist2,
  );
  kinkSeeds.sort((a, b) => a.dist2 - b.dist2);

  // O(1) spatial hash deduplication so large periodic domains stay fast
  const results: CriticalPoint3D[] = [];
  const buckets = new Map<string, number[]>();
  const bucketKey = (bx: number, by: number) => `${bx},${by}`;
  const findExistingNear = (x: number, y: number, tol: number): number => {
    const r = Math.max(1, Math.ceil(tol / dedupTol));
    const bx = Math.floor(x / dedupTol);
    const by = Math.floor(y / dedupTol);
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        const list = buckets.get(bucketKey(bx + dx, by + dy));
        if (!list) continue;
        for (const idx of list) {
          const p = results[idx];
          if (Math.hypot(p.x - x, p.y - y) < tol) return idx;
        }
      }
    }
    return -1;
  };

  const addOrReplace = (cand: CriticalPoint3D) => {
    const existingIdx = findExistingNear(cand.x, cand.y, dedupTol);
    if (existingIdx >= 0) {
      const prev = results[existingIdx];
      // Prefer converged smooth stationary point over kink fallback, or tighter gradient norm
      if (
        (prev.reason === "undefined-gradient" &&
          cand.reason === "stationary") ||
        (prev.reason === cand.reason && cand.gradNorm < prev.gradNorm)
      ) {
        results[existingIdx] = cand;
      }
      return;
    }
    const newIdx = results.length;
    results.push(cand);
    const key = bucketKey(
      Math.floor(cand.x / dedupTol),
      Math.floor(cand.y / dedupTol),
    );
    const bucket = buckets.get(key);
    if (bucket) bucket.push(newIdx);
    else buckets.set(key, [newIdx]);
  };

  // 2. Refine smooth stationary points (∇f = 0) with damped Newton + backtracking
  const maxStep = Math.max(cellDx, cellDy) * 1.15;
  for (const seed of smoothSeeds) {
    let x = clampX(seed.x);
    let y = clampY(seed.y);
    let last = evalGradHess(x, y);
    if (!last) continue;

    let converged = false;
    for (let it = 0; it < 20; it++) {
      const gNorm = Math.hypot(last.gx, last.gy);
      if (gNorm <= gradTol) {
        converged = true;
        break;
      }

      const det = last.fxx * last.fyy - last.fxy * last.fxy;
      let dx = 0;
      let dy = 0;
      let usedNewton = false;

      if (Math.abs(det) > 1e-10) {
        dx = -(last.fyy * last.gx - last.fxy * last.gy) / det;
        dy = -(-last.fxy * last.gx + last.fxx * last.gy) / det;
        if (Number.isFinite(dx) && Number.isFinite(dy)) {
          usedNewton = true;
        }
      }

      if (!usedNewton) {
        // Fallback: descent step on merit function M(x, y) = 1/2 ‖∇f‖² (handles singular Hessians like x^4+y^4)
        const mx = last.fxx * last.gx + last.fxy * last.gy;
        const my = last.fxy * last.gx + last.fyy * last.gy;
        const mLen = Math.hypot(mx, my);
        if (!Number.isFinite(mLen) || mLen < 1e-12) break;
        const scale = Math.min(maxStep * 0.5, gNorm / mLen);
        dx = -(mx / mLen) * scale;
        dy = -(my / mLen) * scale;
      }

      const stepLen = Math.hypot(dx, dy);
      if (stepLen > maxStep) {
        dx = (dx / stepLen) * maxStep;
        dy = (dy / stepLen) * maxStep;
      }

      // Backtracking line search on merit ‖∇f‖
      let alpha = 1;
      let accepted = false;
      for (let ls = 0; ls < 6; ls++) {
        const nx = x + alpha * dx;
        const ny = y + alpha * dy;
        if (nx < uMin || nx > uMax || ny < vMin || ny > vMax) {
          alpha *= 0.5;
          continue;
        }
        const next = evalGradHess(nx, ny);
        if (next && Math.hypot(next.gx, next.gy) < gNorm * (1 - 1e-4) + 1e-12) {
          x = nx;
          y = ny;
          last = next;
          accepted = true;
          break;
        }
        alpha *= 0.5;
      }
      if (!accepted) {
        // Accept tiny stall if residual is already very small
        if (gNorm <= gradTol * 8) {
          converged = true;
        }
        break;
      }
      if (
        alpha * stepLen < 1e-6 * minSpan &&
        Math.hypot(last.gx, last.gy) <= gradTol * 8
      ) {
        converged = true;
        break;
      }
    }

    if (!converged) continue;
    if (x < uMin || x > uMax || y < vMin || y > vMax) continue;
    const gFinal = Math.hypot(last.gx, last.gy);
    if (!Number.isFinite(last.f0) || !Number.isFinite(gFinal)) continue;

    // Guard against false stationary points across steep jumps/kinks
    const kinkCheck = probeKinkOrUndefined(x, y, last.f0);
    if (kinkCheck.isCandidate) continue;

    const trace = last.fxx + last.fyy;
    const det = last.fxx * last.fyy - last.fxy * last.fxy;
    const disc = Math.sqrt(Math.max(0, 0.25 * trace * trace - det));
    const eig1 = 0.5 * trace + disc;
    const eig2 = 0.5 * trace - disc;
    const eigTol = Math.max(
      1e-3,
      1e-4 * Math.max(1, Math.abs(eig1), Math.abs(eig2)),
    );
    let { kind, note } = classifyHessianEigenvalues(eig1, eig2, eigTol);

    // When Hessian is degenerate (e.g., x^4 + y^4 or monkey saddle), classify via concentric rings
    if (kind === "inconclusive") {
      const ringR = Math.max(h * 12, Math.min(minSpan * 0.008, minCell * 0.12));
      const ring = classifyByRing(x, y, last.f0, ringR, fScale);
      const ringInner = classifyByRing(x, y, last.f0, ringR * 0.5, fScale);
      // Skip locally constant flat plateaus (e.g., interior of step functions like floor(x))
      // and reject step discontinuities where the variation doesn't shrink with radius.
      if (
        !ring.continuous ||
        !ringInner.continuous ||
        ring.flat ||
        ringInner.flat
      )
        continue;
      if (ring.maxAbsDiff > 0 && ringInner.maxAbsDiff / ring.maxAbsDiff > 0.72)
        continue;
      if (ring.kind !== "inconclusive" && ring.kind === ringInner.kind) {
        kind = ring.kind;
        note =
          ring.kind === "min"
            ? "Higher-order local minimum (degenerate Hessian)"
            : ring.kind === "max"
              ? "Higher-order local maximum (degenerate Hessian)"
              : "Higher-order saddle point (degenerate Hessian)";
      } else {
        continue;
      }
    }

    addOrReplace({
      id: "cp",
      kind,
      x,
      y,
      z: last.f0,
      gradNorm: gFinal,
      eig1,
      eig2,
      note,
      reason: "stationary",
    });
  }

  // 3. Refine non-differentiable / undefined-gradient critical points where f remains defined
  for (const seed of kinkSeeds) {
    let x = clampX(seed.x);
    let y = clampY(seed.y);
    let f0 = safeEval(x, y);
    if (!Number.isFinite(f0)) continue;

    // Derivative-free pattern search to home in on sharp cone/cusp/corner vertex
    let stepX = cellDx * 0.5;
    let stepY = cellDy * 0.5;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const;

    if (seed.hint === "min" || seed.hint === "max") {
      const sign = seed.hint === "min" ? 1 : -1;
      for (let it = 0; it < 20; it++) {
        let bestX = x;
        let bestY = y;
        let bestF = f0;
        for (const [dx, dy] of dirs) {
          const nx = clampX(x + dx * stepX);
          const ny = clampY(y + dy * stepY);
          const nf = safeEval(nx, ny);
          if (Number.isFinite(nf) && sign * nf < sign * bestF) {
            bestX = nx;
            bestY = ny;
            bestF = nf;
          }
        }
        if (bestX !== x || bestY !== y) {
          x = bestX;
          y = bestY;
          f0 = bestF;
        } else {
          stepX *= 0.5;
          stepY *= 0.5;
        }
        if (Math.max(stepX, stepY) < 1e-4 * minSpan) break;
      }
    } else {
      // Maximize derivative-jump score locally to pin down non-differentiable saddle/ridge vertices
      let bestScore = probeKinkOrUndefined(x, y, f0).kinkScore;
      for (let it = 0; it < 12; it++) {
        let moved = false;
        for (const [dx, dy] of dirs) {
          const nx = clampX(x + dx * stepX);
          const ny = clampY(y + dy * stepY);
          const nf = safeEval(nx, ny);
          if (!Number.isFinite(nf)) continue;
          const sc = probeKinkOrUndefined(nx, ny, nf);
          if (sc.isCandidate && sc.kinkScore > bestScore + 1e-4) {
            x = nx;
            y = ny;
            f0 = nf;
            bestScore = sc.kinkScore;
            moved = true;
          }
        }
        if (!moved) {
          stepX *= 0.5;
          stepY *= 0.5;
        }
        if (Math.max(stepX, stepY) < 5e-4 * minSpan) break;
      }
    }

    if (findExistingNear(x, y, dedupTol) >= 0) continue;
    const kink = probeKinkOrUndefined(x, y, f0);
    if (!kink.isCandidate) continue;

    const ringR = Math.max(1e-3, Math.min(minSpan * 0.008, minCell * 0.12));
    const ring = classifyByRing(x, y, f0, ringR, fScale);
    const ringInner = classifyByRing(x, y, f0, ringR * 0.5, fScale);
    if (
      !ring.continuous ||
      !ringInner.continuous ||
      ring.flat ||
      ringInner.flat
    )
      continue;
    if (ring.maxAbsDiff > 0 && ringInner.maxAbsDiff / ring.maxAbsDiff > 0.78)
      continue;
    // Skip straight-line crease ridges where derivative is undefined along a whole line (unless a true isolated extremum/saddle)
    if (ring.kind === "inconclusive" && !kink.missingNeighbor) continue;

    addOrReplace({
      id: "cp",
      kind: ring.kind,
      x,
      y,
      z: f0,
      gradNorm: Number.NaN,
      eig1: Number.NaN,
      eig2: Number.NaN,
      note:
        ring.kind === "min"
          ? "Local minimum where ∇f is undefined"
          : ring.kind === "max"
            ? "Local maximum where ∇f is undefined"
            : ring.kind === "saddle"
              ? "Saddle point where ∇f is undefined"
              : "Point where f is defined but ∇f is undefined",
      reason: "undefined-gradient",
    });
  }

  // If a very high-frequency domain exceeds maxPoints, keep the maxPoints closest to the center
  // rather than clipping along a single edge.
  let finalPoints = results;
  if (finalPoints.length > maxPoints) {
    finalPoints = finalPoints
      .slice()
      .sort(
        (a, b) =>
          (a.x - cx) ** 2 +
          (a.y - cy) ** 2 -
          ((b.x - cx) ** 2 + (b.y - cy) ** 2),
      )
      .slice(0, maxPoints);
  }

  // Deterministic ordering by x then y with stable IDs
  finalPoints.sort((a, b) =>
    Math.abs(a.x - b.x) > 1e-3 ? a.x - b.x : a.y - b.y,
  );
  return finalPoints.map((cp, idx) => ({
    ...cp,
    id: `cp-${idx + 1}`,
  }));
}

// ============================================================================
// Integral Calculus: Scalar Line Integrals ∫_C f ds & Surface Integrals ∬_S f dS
// ============================================================================

function simpsonLinePolyline(
  fn: (x: number, y: number, z: number) => number,
  vertices: Vec3[],
  subPerSeg: number,
): { value: number; ok: boolean; samples: number } {
  let total = 0;
  let samples = 0;
  for (let s = 0; s < vertices.length - 1; s++) {
    const a = vertices[s];
    const b = vertices[s + 1];
    const d = v3Sub(b, a);
    const segLen = v3Len(d);
    if (!Number.isFinite(segLen) || segLen < 1e-9) continue;
    const n = Math.max(2, subPerSeg % 2 === 0 ? subPerSeg : subPerSeg + 1);
    let sum = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const val = fn(a.x + d.x * t, a.y + d.y * t, a.z + d.z * t);
      samples += 1;
      if (!Number.isFinite(val))
        return { value: Number.NaN, ok: false, samples };
      const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
      sum += w * val;
    }
    total += (segLen / (3 * n)) * sum;
  }
  return { value: total, ok: true, samples };
}

export function computeLineIntegralPolyline(
  fn: (x: number, y: number, z: number) => number,
  vertices: Vec3[],
  subdivisions = 48,
): IntegralResult3D {
  if (vertices.length < 2) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: 0,
      warning: "Add at least 2 path vertices",
    };
  }
  const nCoarse = Math.max(4, Math.min(200, Math.round(subdivisions)));
  const coarse = simpsonLinePolyline(fn, vertices, nCoarse);
  if (!coarse.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: coarse.samples,
      warning: "Integrand undefined along path",
    };
  }
  const fine = simpsonLinePolyline(fn, vertices, nCoarse * 2);
  if (!fine.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: fine.samples,
      warning: "Integrand undefined along refined path",
    };
  }
  const err = Math.abs(fine.value - coarse.value) / 15;
  return {
    valid: true,
    value: fine.value,
    errorEstimate: err,
    samples: coarse.samples + fine.samples,
    warning:
      err > 1e-2 * Math.max(1, Math.abs(fine.value))
        ? "Increase subdivisions for tighter accuracy"
        : null,
  };
}

export function computeLineIntegralParametric(
  fn: (x: number, y: number, z: number) => number,
  fx: (t: number) => number,
  fy: (t: number) => number,
  fz: (t: number) => number,
  tMin: number,
  tMax: number,
  subdivisions = 64,
): IntegralResult3D {
  if (
    !Number.isFinite(tMin) ||
    !Number.isFinite(tMax) ||
    Math.abs(tMax - tMin) < 1e-9
  ) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: 0,
      warning: "Invalid parameter range",
    };
  }

  const evalPass = (nRaw: number) => {
    const n = Math.max(8, nRaw % 2 === 0 ? nRaw : nRaw + 1);
    const dt = (tMax - tMin) / n;
    const h = Math.max(1e-5, Math.abs(dt) * 0.01);
    let sum = 0;
    for (let i = 0; i <= n; i++) {
      const t = tMin + i * dt;
      const x = fx(t);
      const y = fy(t);
      const z = fz(t);
      const val = fn(x, y, z);
      const dx = (fx(t + h) - fx(t - h)) / (2 * h);
      const dy = (fy(t + h) - fy(t - h)) / (2 * h);
      const dz = (fz(t + h) - fz(t - h)) / (2 * h);
      const speed = Math.hypot(dx, dy, dz);
      if (!Number.isFinite(val) || !Number.isFinite(speed)) {
        return { ok: false, value: Number.NaN, samples: i + 1 };
      }
      const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
      sum += w * val * speed;
    }
    return { ok: true, value: (dt / 3) * sum, samples: n + 1 };
  };

  const nCoarse = Math.max(12, Math.min(400, Math.round(subdivisions)));
  const c = evalPass(nCoarse);
  if (!c.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: c.samples,
      warning: "Undefined value or derivative along curve",
    };
  }
  const f = evalPass(nCoarse * 2);
  if (!f.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: f.samples,
      warning: "Undefined value or derivative along refined curve",
    };
  }
  const err = Math.abs(f.value - c.value) / 15;
  return {
    valid: true,
    value: f.value,
    errorEstimate: err,
    samples: c.samples + f.samples,
    warning:
      err > 1e-2 * Math.max(1, Math.abs(f.value))
        ? "Increase subdivisions for tighter accuracy"
        : null,
  };
}

/** Computes scalar surface integral ∬_S f(x, y, z) dS with midpoint rule refinement error estimate. */
export function computeSurfaceIntegral3D(
  posFn: (u: number, v: number) => Vec3,
  integrand: (x: number, y: number, z: number) => number,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  resolution = 20,
): IntegralResult3D {
  if (uMax <= uMin || vMax <= vMin) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: 0,
      warning: "Region bounds must satisfy min < max",
    };
  }

  const evalPass = (nRaw: number) => {
    const n = Math.max(4, Math.min(80, Math.round(nRaw)));
    const du = (uMax - uMin) / n;
    const dv = (vMax - vMin) / n;
    const hu = du * 1e-3;
    const hv = dv * 1e-3;
    let sum = 0;
    let samples = 0;
    let skipped = 0;

    for (let i = 0; i < n; i++) {
      const u = uMin + (i + 0.5) * du;
      for (let j = 0; j < n; j++) {
        const v = vMin + (j + 0.5) * dv;
        const p = posFn(u, v);
        const puP = posFn(u + hu, v);
        const puM = posFn(u - hu, v);
        const pvP = posFn(u, v + hv);
        const pvM = posFn(u, v - hv);
        samples += 1;
        if (![p, puP, puM, pvP, pvM].every(v3IsFinite)) {
          skipped += 1;
          continue;
        }
        const fVal = integrand(p.x, p.y, p.z);
        if (!Number.isFinite(fVal)) {
          return { ok: false, value: Number.NaN, samples, skipped };
        }
        const ru = {
          x: (puP.x - puM.x) / (2 * hu),
          y: (puP.y - puM.y) / (2 * hu),
          z: (puP.z - puM.z) / (2 * hu),
        };
        const rv = {
          x: (pvP.x - pvM.x) / (2 * hv),
          y: (pvP.y - pvM.y) / (2 * hv),
          z: (pvP.z - pvM.z) / (2 * hv),
        };
        const dS = v3Len(v3Cross(ru, rv));
        if (!Number.isFinite(dS)) {
          skipped += 1;
          continue;
        }
        sum += fVal * dS;
      }
    }
    if (skipped > n * n * 0.25) {
      return { ok: false, value: Number.NaN, samples, skipped };
    }
    return { ok: true, value: sum * du * dv, samples, skipped };
  };

  const nC = Math.max(6, Math.min(40, Math.round(resolution)));
  const c = evalPass(nC);
  if (!c.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: c.samples,
      warning: "Singularity or undefined region encountered",
    };
  }
  const f = evalPass(nC * 2);
  if (!f.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: f.samples,
      warning: "Singularity or undefined region on refined grid",
    };
  }
  const err = Math.abs(f.value - c.value) / 3;
  return {
    valid: true,
    value: f.value,
    errorEstimate: err,
    samples: c.samples + f.samples,
    warning: f.skipped > 0 ? `${f.skipped} degenerate sample(s) skipped` : null,
  };
}

// ============================================================================
// Vector Calculus: Divergence ∇·F & Oriented Surface Flux Φ = ∬_S F·n dS
// ============================================================================

export function evaluateDivergence3D(
  pFn: (x: number, y: number, z: number) => number,
  qFn: (x: number, y: number, z: number) => number,
  rFn: (x: number, y: number, z: number) => number,
  x: number,
  y: number,
  z: number,
  h = 1e-3,
): DivergenceProbeResult {
  const px1 = pFn(x + h, y, z);
  const px0 = pFn(x - h, y, z);
  const qy1 = qFn(x, y + h, z);
  const qy0 = qFn(x, y - h, z);
  const rz1 = rFn(x, y, z + h);
  const rz0 = rFn(x, y, z - h);
  if (![px1, px0, qy1, qy0, rz1, rz0].every((v) => Number.isFinite(v))) {
    return {
      valid: false,
      value: null,
      partials: null,
      warning: "Field partial derivative undefined",
    };
  }
  const dPdx = (px1 - px0) / (2 * h);
  const dQdy = (qy1 - qy0) / (2 * h);
  const dRdz = (rz1 - rz0) / (2 * h);
  return {
    valid: true,
    value: dPdx + dQdy + dRdz,
    partials: { dPdx, dQdy, dRdz },
    warning: null,
  };
}

/**
 * Computes oriented surface flux Φ = ∬_S F · (r_u × r_v) du dv (negated when flipOrientation=true).
 */
export function computeSurfaceFlux3D(
  posFn: (u: number, v: number) => Vec3,
  pFn: (x: number, y: number, z: number) => number,
  qFn: (x: number, y: number, z: number) => number,
  rFn: (x: number, y: number, z: number) => number,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  resolution = 18,
  flipOrientation = false,
): IntegralResult3D {
  if (uMax <= uMin || vMax <= vMin) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: 0,
      warning: "Invalid surface domain",
    };
  }
  const sign = flipOrientation ? -1 : 1;

  const evalPass = (nRaw: number) => {
    const n = Math.max(4, Math.min(72, Math.round(nRaw)));
    const du = (uMax - uMin) / n;
    const dv = (vMax - vMin) / n;
    const hu = du * 1e-3;
    const hv = dv * 1e-3;
    let sum = 0;
    let samples = 0;
    let skipped = 0;

    for (let i = 0; i < n; i++) {
      const u = uMin + (i + 0.5) * du;
      for (let j = 0; j < n; j++) {
        const v = vMin + (j + 0.5) * dv;
        const p = posFn(u, v);
        const puP = posFn(u + hu, v);
        const puM = posFn(u - hu, v);
        const pvP = posFn(u, v + hv);
        const pvM = posFn(u, v - hv);
        samples += 1;
        if (![p, puP, puM, pvP, pvM].every(v3IsFinite)) {
          skipped += 1;
          continue;
        }
        const fx = pFn(p.x, p.y, p.z);
        const fy = qFn(p.x, p.y, p.z);
        const fz = rFn(p.x, p.y, p.z);
        if (
          !Number.isFinite(fx) ||
          !Number.isFinite(fy) ||
          !Number.isFinite(fz)
        ) {
          return { ok: false, value: Number.NaN, samples, skipped };
        }
        const ru = {
          x: (puP.x - puM.x) / (2 * hu),
          y: (puP.y - puM.y) / (2 * hu),
          z: (puP.z - puM.z) / (2 * hu),
        };
        const rv = {
          x: (pvP.x - pvM.x) / (2 * hv),
          y: (pvP.y - pvM.y) / (2 * hv),
          z: (pvP.z - pvM.z) / (2 * hv),
        };
        const normalVec = v3Cross(ru, rv);
        sum += sign * v3Dot({ x: fx, y: fy, z: fz }, normalVec);
      }
    }
    if (skipped > n * n * 0.25) {
      return { ok: false, value: Number.NaN, samples, skipped };
    }
    return { ok: true, value: sum * du * dv, samples, skipped };
  };

  const nC = Math.max(6, Math.min(36, Math.round(resolution)));
  const c = evalPass(nC);
  if (!c.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: c.samples,
      warning: "Undefined vector field or degenerate surface",
    };
  }
  const f = evalPass(nC * 2);
  if (!f.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: f.samples,
      warning: "Undefined vector field on refined grid",
    };
  }
  const err = Math.abs(f.value - c.value) / 3;
  return {
    valid: true,
    value: f.value,
    errorEstimate: err,
    samples: c.samples + f.samples,
    warning: f.skipped > 0 ? `${f.skipped} degenerate sample(s) skipped` : null,
  };
}

// ============================================================================
// Adaptive Quadrature Helpers & Tolerance Presets
// ============================================================================

export function getQuadratureToleranceParams(
  preset: QuadratureTolerancePreset,
): {
  tol: number;
  maxDepth: number;
  grid1d: number;
  grid2d: number;
  grid3d: number;
} {
  switch (preset) {
    case "fast":
      return { tol: 1e-2, maxDepth: 5, grid1d: 32, grid2d: 14, grid3d: 8 };
    case "high":
      return { tol: 1e-6, maxDepth: 9, grid1d: 96, grid2d: 32, grid3d: 16 };
    case "balanced":
    default:
      return { tol: 1e-4, maxDepth: 7, grid1d: 64, grid2d: 22, grid3d: 12 };
  }
}

export function adaptiveSimpson1D(
  fn: (t: number) => number,
  a: number,
  b: number,
  tol = 1e-4,
  maxDepth = 7,
): IntegralResult3D {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: 0,
      warning: "Invalid integration bounds",
    };
  }
  if (Math.abs(b - a) < 1e-12) {
    return {
      valid: true,
      value: 0,
      errorEstimate: 0,
      samples: 1,
      warning: null,
    };
  }
  const sign = b < a ? -1 : 1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  let samples = 0;
  let nonFinite = false;
  let errSum = 0;

  const safeEval = (t: number): number => {
    samples += 1;
    const v = fn(t);
    if (!Number.isFinite(v)) {
      nonFinite = true;
      return 0;
    }
    return v;
  };

  const recurse = (
    x0: number,
    x2: number,
    f0: number,
    f1: number,
    f2: number,
    whole: number,
    eps: number,
    depth: number,
  ): number => {
    if (nonFinite) return 0;
    const x1 = 0.5 * (x0 + x2);
    const xl = 0.5 * (x0 + x1);
    const xr = 0.5 * (x1 + x2);
    const fl = safeEval(xl);
    const fr = safeEval(xr);
    const h = x2 - x0;
    const left = (h / 12) * (f0 + 4 * fl + f1);
    const right = (h / 12) * (f1 + 4 * fr + f2);
    const delta = left + right - whole;
    if (depth <= 0 || Math.abs(delta) <= 15 * eps) {
      errSum += Math.abs(delta) / 15;
      return left + right + delta / 15;
    }
    return (
      recurse(x0, x1, f0, fl, f1, left, eps * 0.5, depth - 1) +
      recurse(x1, x2, f1, fr, f2, right, eps * 0.5, depth - 1)
    );
  };

  // Split into 4 initial subintervals to avoid missing symmetric cancellations
  const nInit = 4;
  const step = (hi - lo) / nInit;
  let total = 0;
  for (let i = 0; i < nInit; i++) {
    const x0 = lo + i * step;
    const x2 = x0 + step;
    const x1 = 0.5 * (x0 + x2);
    const f0 = safeEval(x0);
    const f1 = safeEval(x1);
    const f2 = safeEval(x2);
    if (nonFinite) break;
    const whole = ((x2 - x0) / 6) * (f0 + 4 * f1 + f2);
    total += recurse(x0, x2, f0, f1, f2, whole, tol / nInit, maxDepth);
  }

  if (nonFinite) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples,
      warning: "Singularity or non-finite value encountered on interval",
    };
  }
  return {
    valid: true,
    value: sign * total,
    errorEstimate: errSum,
    samples,
    warning:
      errSum > Math.max(1e-2, tol * 50) * Math.max(1, Math.abs(total))
        ? "Increase tolerance preset for tighter convergence"
        : null,
  };
}

// ============================================================================
// Planar Geometry Helpers (Polygon Domains & Polyline Arc-Length Slicing)
// ============================================================================

export function isPointInPolygon2D(
  x: number,
  y: number,
  polygon: Point2D[],
): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-18) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function polygonBoundingBox2D(polygon: Point2D[]): {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
} | null {
  if (polygon.length < 3) return null;
  let xMin = Number.POSITIVE_INFINITY;
  let xMax = Number.NEGATIVE_INFINITY;
  let yMin = Number.POSITIVE_INFINITY;
  let yMax = Number.NEGATIVE_INFINITY;
  for (const p of polygon) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (p.x < xMin) xMin = p.x;
    if (p.x > xMax) xMax = p.x;
    if (p.y < yMin) yMin = p.y;
    if (p.y > yMax) yMax = p.y;
  }
  if (!Number.isFinite(xMin) || xMax <= xMin || yMax <= yMin) return null;
  return { xMin, xMax, yMin, yMax };
}

/**
 * Slices a 2D or 3D polyline by normalized cumulative arc-length fractions [a, b] in [0, 1].
 */
export function slicePolylineByFraction3D(
  vertices: Vec3[],
  boundA: number,
  boundB: number,
): { subVertices: Vec3[]; totalLength: number; reversed: boolean } {
  if (vertices.length < 2) {
    return { subVertices: [], totalLength: 0, reversed: false };
  }
  const cum: number[] = [0];
  let total = 0;
  for (let i = 0; i < vertices.length - 1; i++) {
    total += v3Len(v3Sub(vertices[i + 1], vertices[i]));
    cum.push(total);
  }
  if (total < 1e-9) {
    return { subVertices: [vertices[0]], totalLength: 0, reversed: false };
  }
  const reversed = boundA > boundB;
  const fLo = Math.max(0, Math.min(1, Math.min(boundA, boundB)));
  const fHi = Math.max(0, Math.min(1, Math.max(boundA, boundB)));
  const sLo = fLo * total;
  const sHi = fHi * total;
  if (Math.abs(sHi - sLo) < 1e-9) {
    const p = samplePolylineAtArcLength(vertices, cum, sLo);
    return { subVertices: [p, p], totalLength: total, reversed };
  }

  const out: Vec3[] = [samplePolylineAtArcLength(vertices, cum, sLo)];
  for (let i = 1; i < vertices.length - 1; i++) {
    if (cum[i] > sLo + 1e-9 && cum[i] < sHi - 1e-9) {
      out.push(vertices[i]);
    }
  }
  out.push(samplePolylineAtArcLength(vertices, cum, sHi));
  if (reversed) out.reverse();
  return { subVertices: out, totalLength: total, reversed };
}

function samplePolylineAtArcLength(
  vertices: Vec3[],
  cum: number[],
  s: number,
): Vec3 {
  if (s <= 0) return vertices[0];
  const total = cum[cum.length - 1];
  if (s >= total) return vertices[vertices.length - 1];
  for (let i = 0; i < cum.length - 1; i++) {
    if (s >= cum[i] && s <= cum[i + 1]) {
      const seg = cum[i + 1] - cum[i];
      const t = seg > 1e-12 ? (s - cum[i]) / seg : 0;
      return {
        x: vertices[i].x + (vertices[i + 1].x - vertices[i].x) * t,
        y: vertices[i].y + (vertices[i + 1].y - vertices[i].y) * t,
        z: vertices[i].z + (vertices[i + 1].z - vertices[i].z) * t,
      };
    }
  }
  return vertices[vertices.length - 1];
}

export function evalPolylineAtFraction3D(
  vertices: Vec3[],
  frac: number,
): Vec3 | null {
  if (vertices.length === 0) return null;
  if (vertices.length === 1) return vertices[0];
  const cum: number[] = [0];
  let total = 0;
  for (let i = 0; i < vertices.length - 1; i++) {
    total += v3Len(v3Sub(vertices[i + 1], vertices[i]));
    cum.push(total);
  }
  if (total < 1e-9) return vertices[0];
  return samplePolylineAtArcLength(
    vertices,
    cum,
    Math.max(0, Math.min(1, frac)) * total,
  );
}

// ============================================================================
// Parametric Curves r(t): Frenet-Serret Kinematics & Curve Integrals
// ============================================================================

function curveDerivatives(
  posFn: (t: number) => Vec3,
  t: number,
  h: number,
): { p: Vec3; v: Vec3; a: Vec3; j: Vec3 } | null {
  const pm2 = posFn(t - 2 * h);
  const pm1 = posFn(t - h);
  const p0 = posFn(t);
  const pp1 = posFn(t + h);
  const pp2 = posFn(t + 2 * h);
  if (![pm2, pm1, p0, pp1, pp2].every(v3IsFinite)) return null;

  const inv1 = 1 / (12 * h);
  const v: Vec3 = {
    x: (pm2.x - 8 * pm1.x + 8 * pp1.x - pp2.x) * inv1,
    y: (pm2.y - 8 * pm1.y + 8 * pp1.y - pp2.y) * inv1,
    z: (pm2.z - 8 * pm1.z + 8 * pp1.z - pp2.z) * inv1,
  };
  const inv2 = 1 / (12 * h * h);
  const a: Vec3 = {
    x: (-pm2.x + 16 * pm1.x - 30 * p0.x + 16 * pp1.x - pp2.x) * inv2,
    y: (-pm2.y + 16 * pm1.y - 30 * p0.y + 16 * pp1.y - pp2.y) * inv2,
    z: (-pm2.z + 16 * pm1.z - 30 * p0.z + 16 * pp1.z - pp2.z) * inv2,
  };
  const inv3 = 1 / (2 * h * h * h);
  const j: Vec3 = {
    x: (-pm2.x + 2 * pm1.x - 2 * pp1.x + pp2.x) * inv3,
    y: (-pm2.y + 2 * pm1.y - 2 * pp1.y + pp2.y) * inv3,
    z: (-pm2.z + 2 * pm1.z - 2 * pp1.z + pp2.z) * inv3,
  };
  if (![v, a, j].every(v3IsFinite)) return null;
  return { p: p0, v, a, j };
}

export function evaluateCurveDiffPoint3D(
  point: CurveDiffPoint3D,
  posFn: (t: number) => Vec3,
  tSpan = 4,
): CurveDiffPointResult3D {
  const h = Math.max(5e-4, Math.min(1.5e-2, Math.abs(tSpan) * 1.2e-3));
  const d = curveDerivatives(posFn, point.t, h);
  if (!d) {
    return {
      pointId: point.id,
      valid: false,
      t: point.t,
      world: null,
      velocity: null,
      acceleration: null,
      jerk: null,
      speed: 0,
      unitTangent: null,
      unitNormal: null,
      unitBinormal: null,
      curvature: null,
      torsion: null,
      note: "Curve or derivative undefined at t",
    };
  }
  const speed = v3Len(d.v);
  if (speed < 1e-8) {
    return {
      pointId: point.id,
      valid: true,
      t: point.t,
      world: d.p,
      velocity: d.v,
      acceleration: d.a,
      jerk: d.j,
      speed,
      unitTangent: null,
      unitNormal: null,
      unitBinormal: null,
      curvature: null,
      torsion: null,
      note: "Stationary point (‖r'(t)‖ ≈ 0); tangent frame undefined",
    };
  }

  const T = v3Scale(d.v, 1 / speed);
  const crossVA = v3Cross(d.v, d.a);
  const crossLen = v3Len(crossVA);
  const curvature = crossLen / (speed * speed * speed);

  let N: Vec3 | null = null;
  let B: Vec3 | null = null;
  let torsion: number | null = null;
  let note: string | null = null;

  if (crossLen > 1e-8) {
    B = v3Scale(crossVA, 1 / crossLen);
    N = v3Normalize(v3Cross(B, T));
    torsion = v3Dot(crossVA, d.j) / (crossLen * crossLen);
    if (!Number.isFinite(torsion)) torsion = null;
  } else {
    note = "Inflection or straight segment (κ ≈ 0); normal & torsion undefined";
  }

  return {
    pointId: point.id,
    valid: true,
    t: point.t,
    world: d.p,
    velocity: d.v,
    acceleration: d.a,
    jerk: d.j,
    speed,
    unitTangent: T,
    unitNormal: N,
    unitBinormal: B,
    curvature,
    torsion,
    note,
  };
}

export function computeCurveIntegrals3D(
  posFn: (t: number) => Vec3,
  tA: number,
  tB: number,
  tolerance: QuadratureTolerancePreset = "balanced",
): CurveIntegralsResult3D {
  const { tol, maxDepth } = getQuadratureToleranceParams(tolerance);
  const span = Math.max(1e-3, Math.abs(tB - tA));
  const h = Math.max(5e-4, Math.min(1.5e-2, span * 1.5e-3));

  const evalLocal = (t: number) => curveDerivatives(posFn, t, h);

  const arcLength = adaptiveSimpson1D(
    (t) => {
      const d = evalLocal(t);
      return d ? v3Len(d.v) : Number.NaN;
    },
    tA,
    tB,
    tol,
    maxDepth,
  );

  const curvatureIntegral = adaptiveSimpson1D(
    (t) => {
      const d = evalLocal(t);
      if (!d) return Number.NaN;
      const speed = v3Len(d.v);
      if (speed < 1e-9) return 0;
      const crossLen = v3Len(v3Cross(d.v, d.a));
      return crossLen / (speed * speed); // κ * ds = (|v×a|/v^3) * v
    },
    tA,
    tB,
    tol,
    maxDepth,
  );

  const torsionIntegral = adaptiveSimpson1D(
    (t) => {
      const d = evalLocal(t);
      if (!d) return Number.NaN;
      const speed = v3Len(d.v);
      if (speed < 1e-9) return 0;
      const crossVA = v3Cross(d.v, d.a);
      const c2 = v3Dot(crossVA, crossVA);
      if (c2 < 1e-10) return 0;
      const tau = v3Dot(crossVA, d.j) / c2;
      return Number.isFinite(tau) ? tau * speed : 0;
    },
    tA,
    tB,
    Math.max(tol, 1e-4),
    Math.min(maxDepth, 6),
  );

  return { arcLength, curvatureIntegral, torsionIntegral };
}

// ============================================================================
// Surface Line Integrals, Double Integrals & Domain-Aware Surface Integrals
// ============================================================================

export function computeSurfaceLineIntegral3D(
  integrandFn: (x: number, y: number, z: number) => number,
  surfaceZFn: ((x: number, y: number) => number) | null,
  options: {
    mode: "polyline" | "parametric";
    vertices?: Point2D[];
    fx?: (t: number) => number;
    fy?: (t: number) => number;
    tMin?: number;
    tMax?: number;
    boundA: number;
    boundB: number;
    tolerance: QuadratureTolerancePreset;
  },
): IntegralResult3D {
  const { tol, maxDepth, grid1d } = getQuadratureToleranceParams(
    options.tolerance,
  );
  if (options.mode === "polyline") {
    const verts3: Vec3[] = (options.vertices ?? []).map((p) => ({
      x: p.x,
      y: p.y,
      z: 0,
    }));
    const sliced = slicePolylineByFraction3D(
      verts3,
      options.boundA,
      options.boundB,
    );
    if (sliced.subVertices.length < 2) {
      return {
        valid: false,
        value: null,
        errorEstimate: null,
        samples: 0,
        warning: "Add at least 2 path vertices",
      };
    }
    const evalFn = (x: number, y: number, _z: number) => {
      const z = surfaceZFn ? surfaceZFn(x, y) : 0;
      if (!Number.isFinite(z)) return Number.NaN;
      return integrandFn(x, y, z);
    };
    return computeLineIntegralPolyline(evalFn, sliced.subVertices, grid1d);
  }

  const { fx, fy, tMin = 0, tMax = Math.PI * 2 } = options;
  if (!fx || !fy) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: 0,
      warning: "Invalid parametric path",
    };
  }
  const tA = tMin + options.boundA * (tMax - tMin);
  const tB = tMin + options.boundB * (tMax - tMin);
  const h = Math.max(1e-5, Math.abs(tB - tA) * 5e-4);
  return adaptiveSimpson1D(
    (t) => {
      const x = fx(t);
      const y = fy(t);
      const z = surfaceZFn ? surfaceZFn(x, y) : 0;
      const dx = (fx(t + h) - fx(t - h)) / (2 * h);
      const dy = (fy(t + h) - fy(t - h)) / (2 * h);
      const speed = Math.hypot(dx, dy);
      return integrandFn(x, y, z) * speed;
    },
    tA,
    tB,
    tol,
    maxDepth,
  );
}

export function computeDoubleIntegral3D(
  surfaceZFn: (x: number, y: number) => number,
  integrandFn: (x: number, y: number, z: number) => number,
  options: {
    domainMode: PlanarDomainMode;
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    polygon: Point2D[];
    paramUMin: number;
    paramUMax: number;
    paramYMinFn?: (u: number) => number;
    paramYMaxFn?: (u: number) => number;
    tolerance: QuadratureTolerancePreset;
  },
): IntegralResult3D {
  const { grid2d } = getQuadratureToleranceParams(options.tolerance);
  const evalPass = (
    n: number,
  ): { ok: boolean; value: number; samples: number; skipped: number } => {
    let sum = 0;
    let samples = 0;
    let skipped = 0;

    if (
      options.domainMode === "parametric" &&
      options.paramYMinFn &&
      options.paramYMaxFn
    ) {
      const { paramUMin, paramUMax, paramYMinFn, paramYMaxFn } = options;
      if (paramUMax <= paramUMin)
        return { ok: false, value: Number.NaN, samples: 0, skipped: 0 };
      const du = (paramUMax - paramUMin) / n;
      for (let i = 0; i < n; i++) {
        const u = paramUMin + (i + 0.5) * du;
        const y0 = paramYMinFn(u);
        const y1 = paramYMaxFn(u);
        if (!Number.isFinite(y0) || !Number.isFinite(y1) || y1 <= y0) {
          skipped += n;
          continue;
        }
        const dv = (y1 - y0) / n;
        for (let j = 0; j < n; j++) {
          const y = y0 + (j + 0.5) * dv;
          const z = surfaceZFn(u, y);
          samples += 1;
          if (!Number.isFinite(z)) {
            skipped += 1;
            continue;
          }
          const val = integrandFn(u, y, z);
          if (!Number.isFinite(val))
            return { ok: false, value: Number.NaN, samples, skipped };
          sum += val * du * dv;
        }
      }
      return { ok: true, value: sum, samples, skipped };
    }

    const bb =
      options.domainMode === "polygon"
        ? polygonBoundingBox2D(options.polygon)
        : options.xMax > options.xMin && options.yMax > options.yMin
          ? {
              xMin: options.xMin,
              xMax: options.xMax,
              yMin: options.yMin,
              yMax: options.yMax,
            }
          : null;
    if (!bb) return { ok: false, value: Number.NaN, samples: 0, skipped: 0 };

    const dx = (bb.xMax - bb.xMin) / n;
    const dy = (bb.yMax - bb.yMin) / n;
    const dA = dx * dy;
    for (let i = 0; i < n; i++) {
      const x = bb.xMin + (i + 0.5) * dx;
      for (let j = 0; j < n; j++) {
        const y = bb.yMin + (j + 0.5) * dy;
        if (
          options.domainMode === "polygon" &&
          !isPointInPolygon2D(x, y, options.polygon)
        ) {
          continue;
        }
        const z = surfaceZFn(x, y);
        samples += 1;
        if (!Number.isFinite(z)) {
          skipped += 1;
          continue;
        }
        const val = integrandFn(x, y, z);
        if (!Number.isFinite(val))
          return { ok: false, value: Number.NaN, samples, skipped };
        sum += val * dA;
      }
    }
    return { ok: true, value: sum, samples, skipped };
  };

  const c = evalPass(grid2d);
  if (!c.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: c.samples,
      warning: "Invalid domain or integrand",
    };
  }
  const f = evalPass(Math.min(64, Math.round(grid2d * 1.5)));
  if (!f.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: f.samples,
      warning: "Undefined value on refined grid",
    };
  }
  const err = Math.abs(f.value - c.value);
  return {
    valid: true,
    value: f.value,
    errorEstimate: err,
    samples: c.samples + f.samples,
    warning: f.skipped > 0 ? `${f.skipped} undefined sample(s) skipped` : null,
  };
}

export function computeSurfaceIntegralDomain3D(
  posFn: (u: number, v: number) => Vec3,
  integrandFn: (x: number, y: number, z: number) => number,
  options: {
    domainMode: PlanarDomainMode;
    uMin: number;
    uMax: number;
    vMin: number;
    vMax: number;
    polygon: Point2D[];
    paramUMin: number;
    paramUMax: number;
    paramVMinFn?: (u: number) => number;
    paramVMaxFn?: (u: number) => number;
    tolerance: QuadratureTolerancePreset;
  },
): IntegralResult3D {
  const { grid2d } = getQuadratureToleranceParams(options.tolerance);
  if (options.domainMode === "rectangle") {
    return computeSurfaceIntegral3D(
      posFn,
      integrandFn,
      options.uMin,
      options.uMax,
      options.vMin,
      options.vMax,
      grid2d,
    );
  }

  const evalPass = (
    n: number,
  ): { ok: boolean; value: number; samples: number; skipped: number } => {
    let sum = 0;
    let samples = 0;
    let skipped = 0;

    const evalAt = (
      u: number,
      v: number,
      hu: number,
      hv: number,
      dArea: number,
    ): boolean => {
      const p = posFn(u, v);
      const puP = posFn(u + hu, v);
      const puM = posFn(u - hu, v);
      const pvP = posFn(u, v + hv);
      const pvM = posFn(u, v - hv);
      samples += 1;
      if (![p, puP, puM, pvP, pvM].every(v3IsFinite)) {
        skipped += 1;
        return true;
      }
      const fVal = integrandFn(p.x, p.y, p.z);
      if (!Number.isFinite(fVal)) return false;
      const ru = {
        x: (puP.x - puM.x) / (2 * hu),
        y: (puP.y - puM.y) / (2 * hu),
        z: (puP.z - puM.z) / (2 * hu),
      };
      const rv = {
        x: (pvP.x - pvM.x) / (2 * hv),
        y: (pvP.y - pvM.y) / (2 * hv),
        z: (pvP.z - pvM.z) / (2 * hv),
      };
      const dS = v3Len(v3Cross(ru, rv));
      if (!Number.isFinite(dS)) {
        skipped += 1;
        return true;
      }
      sum += fVal * dS * dArea;
      return true;
    };

    if (
      options.domainMode === "parametric" &&
      options.paramVMinFn &&
      options.paramVMaxFn
    ) {
      const { paramUMin, paramUMax, paramVMinFn, paramVMaxFn } = options;
      if (paramUMax <= paramUMin)
        return { ok: false, value: Number.NaN, samples: 0, skipped: 0 };
      const du = (paramUMax - paramUMin) / n;
      const hu = Math.max(1e-5, du * 1e-3);
      for (let i = 0; i < n; i++) {
        const u = paramUMin + (i + 0.5) * du;
        const v0 = paramVMinFn(u);
        const v1 = paramVMaxFn(u);
        if (!Number.isFinite(v0) || !Number.isFinite(v1) || v1 <= v0) continue;
        const dv = (v1 - v0) / n;
        const hv = Math.max(1e-5, dv * 1e-3);
        for (let j = 0; j < n; j++) {
          const v = v0 + (j + 0.5) * dv;
          if (!evalAt(u, v, hu, hv, du * dv))
            return { ok: false, value: Number.NaN, samples, skipped };
        }
      }
      return { ok: true, value: sum, samples, skipped };
    }

    const bb = polygonBoundingBox2D(options.polygon);
    if (!bb) return { ok: false, value: Number.NaN, samples: 0, skipped: 0 };
    const du = (bb.xMax - bb.xMin) / n;
    const dv = (bb.yMax - bb.yMin) / n;
    const hu = Math.max(1e-5, du * 1e-3);
    const hv = Math.max(1e-5, dv * 1e-3);
    for (let i = 0; i < n; i++) {
      const u = bb.xMin + (i + 0.5) * du;
      for (let j = 0; j < n; j++) {
        const v = bb.yMin + (j + 0.5) * dv;
        if (!isPointInPolygon2D(u, v, options.polygon)) continue;
        if (!evalAt(u, v, hu, hv, du * dv))
          return { ok: false, value: Number.NaN, samples, skipped };
      }
    }
    return { ok: true, value: sum, samples, skipped };
  };

  const c = evalPass(grid2d);
  if (!c.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: c.samples,
      warning: "Invalid region or integrand",
    };
  }
  const f = evalPass(Math.min(56, Math.round(grid2d * 1.5)));
  if (!f.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: f.samples,
      warning: "Singularity on refined region",
    };
  }
  return {
    valid: true,
    value: f.value,
    errorEstimate: Math.abs(f.value - c.value),
    samples: c.samples + f.samples,
    warning: f.skipped > 0 ? `${f.skipped} degenerate sample(s) skipped` : null,
  };
}

// ============================================================================
// Volume / Triple Integrals ∭_V g(x, y, z) dV
// ============================================================================

export function computeVolumeIntegral3D(
  integrandFn: (x: number, y: number, z: number) => number,
  options: {
    domainMode: VolumeDomainMode;
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    zMin: number;
    zMax: number;
    paramShape: "cylinder" | "sphere";
    paramRadius: number;
    paramZMin: number;
    paramZMax: number;
    tolerance: QuadratureTolerancePreset;
  },
): IntegralResult3D {
  const { grid3d } = getQuadratureToleranceParams(options.tolerance);
  const evalPass = (
    n: number,
  ): { ok: boolean; value: number; samples: number; skipped: number } => {
    let sum = 0;
    let samples = 0;
    let skipped = 0;

    if (options.domainMode === "box") {
      if (
        options.xMax <= options.xMin ||
        options.yMax <= options.yMin ||
        options.zMax <= options.zMin
      ) {
        return { ok: false, value: Number.NaN, samples: 0, skipped: 0 };
      }
      const dx = (options.xMax - options.xMin) / n;
      const dy = (options.yMax - options.yMin) / n;
      const dz = (options.zMax - options.zMin) / n;
      const dV = dx * dy * dz;
      for (let i = 0; i < n; i++) {
        const x = options.xMin + (i + 0.5) * dx;
        for (let j = 0; j < n; j++) {
          const y = options.yMin + (j + 0.5) * dy;
          for (let k = 0; k < n; k++) {
            const z = options.zMin + (k + 0.5) * dz;
            const v = integrandFn(x, y, z);
            samples += 1;
            if (!Number.isFinite(v)) {
              skipped += 1;
              continue;
            }
            sum += v * dV;
          }
        }
      }
      return { ok: true, value: sum, samples, skipped };
    }

    const R = Math.max(0.05, options.paramRadius);
    if (options.paramShape === "cylinder") {
      const zMin = options.paramZMin;
      const zMax = options.paramZMax;
      if (zMax <= zMin)
        return { ok: false, value: Number.NaN, samples: 0, skipped: 0 };
      const dr = R / n;
      const dTheta = (2 * Math.PI) / n;
      const dz = (zMax - zMin) / n;
      for (let i = 0; i < n; i++) {
        const r = (i + 0.5) * dr;
        for (let j = 0; j < n; j++) {
          const th = (j + 0.5) * dTheta;
          const x = r * Math.cos(th);
          const y = r * Math.sin(th);
          for (let k = 0; k < n; k++) {
            const z = zMin + (k + 0.5) * dz;
            const v = integrandFn(x, y, z);
            samples += 1;
            if (!Number.isFinite(v)) {
              skipped += 1;
              continue;
            }
            sum += v * r * dr * dTheta * dz;
          }
        }
      }
      return { ok: true, value: sum, samples, skipped };
    }

    // Sphere: Jacobian = rho^2 sin(phi)
    const dRho = R / n;
    const dTheta = (2 * Math.PI) / n;
    const dPhi = Math.PI / n;
    for (let i = 0; i < n; i++) {
      const rho = (i + 0.5) * dRho;
      for (let j = 0; j < n; j++) {
        const th = (j + 0.5) * dTheta;
        const cT = Math.cos(th);
        const sT = Math.sin(th);
        for (let k = 0; k < n; k++) {
          const phi = (k + 0.5) * dPhi;
          const sP = Math.sin(phi);
          const cP = Math.cos(phi);
          const v = integrandFn(rho * sP * cT, rho * sP * sT, rho * cP);
          samples += 1;
          if (!Number.isFinite(v)) {
            skipped += 1;
            continue;
          }
          sum += v * rho * rho * sP * dRho * dTheta * dPhi;
        }
      }
    }
    return { ok: true, value: sum, samples, skipped };
  };

  const c = evalPass(grid3d);
  if (!c.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: c.samples,
      warning: "Invalid 3D volume domain",
    };
  }
  const f = evalPass(Math.min(22, Math.round(grid3d * 1.35)));
  if (!f.ok) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: f.samples,
      warning: "Error on refined volume grid",
    };
  }
  return {
    valid: true,
    value: f.value,
    errorEstimate: Math.abs(f.value - c.value),
    samples: c.samples + f.samples,
    warning: f.skipped > 0 ? `${f.skipped} undefined voxel(s) skipped` : null,
  };
}

// ============================================================================
// Vector Fields: Curl ∇×F, Volumetric Divergence Slices, Work Line Integral
// ============================================================================

export function evaluateCurl3D(
  pFn: (x: number, y: number, z: number) => number,
  qFn: (x: number, y: number, z: number) => number,
  rFn: (x: number, y: number, z: number) => number,
  x: number,
  y: number,
  z: number,
  h = 1e-3,
): { valid: boolean; curl: Vec3 | null; norm: number } {
  const dRdy = (rFn(x, y + h, z) - rFn(x, y - h, z)) / (2 * h);
  const dQdz = (qFn(x, y, z + h) - qFn(x, y, z - h)) / (2 * h);
  const dPdz = (pFn(x, y, z + h) - pFn(x, y, z - h)) / (2 * h);
  const dRdx = (rFn(x + h, y, z) - rFn(x - h, y, z)) / (2 * h);
  const dQdx = (qFn(x + h, y, z) - qFn(x - h, y, z)) / (2 * h);
  const dPdy = (pFn(x, y + h, z) - pFn(x, y - h, z)) / (2 * h);
  const curl: Vec3 = {
    x: dRdy - dQdz,
    y: dPdz - dRdx,
    z: dQdx - dPdy,
  };
  if (!v3IsFinite(curl)) {
    return { valid: false, curl: null, norm: 0 };
  }
  return { valid: true, curl, norm: v3Len(curl) };
}

export function evaluateVectorFieldDiffPoint3D(
  point: VectorFieldDiffPoint3D,
  pFn: (x: number, y: number, z: number) => number,
  qFn: (x: number, y: number, z: number) => number,
  rFn: (x: number, y: number, z: number) => number,
): VectorFieldDiffPointResult3D {
  const { x, y, z } = point.position;
  const field: Vec3 = { x: pFn(x, y, z), y: qFn(x, y, z), z: rFn(x, y, z) };
  const fieldOk = v3IsFinite(field);
  const curlRes = evaluateCurl3D(pFn, qFn, rFn, x, y, z);
  const divRes = evaluateDivergence3D(pFn, qFn, rFn, x, y, z);
  const valid = fieldOk && curlRes.valid && divRes.valid;
  return {
    pointId: point.id,
    valid,
    world: { x, y, z },
    field: fieldOk ? field : null,
    curl: curlRes.curl,
    curlNorm: curlRes.norm,
    divergence: divRes.value,
    divPartials: divRes.partials,
    note: valid ? null : "Field or partial derivative undefined at probe",
  };
}

export function sampleCurlField3D(
  pFn: (x: number, y: number, z: number) => number,
  qFn: (x: number, y: number, z: number) => number,
  rFn: (x: number, y: number, z: number) => number,
  bounds: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    zMin: number;
    zMax: number;
  },
  density = 4,
): { samples: CurlFieldSample3D[]; maxMag: number } {
  const n = Math.max(2, Math.min(8, Math.round(density)));
  const samples: CurlFieldSample3D[] = [];
  let maxMag = 0;
  for (let i = 0; i < n; i++) {
    const x = bounds.xMin + ((i + 0.5) / n) * (bounds.xMax - bounds.xMin);
    for (let j = 0; j < n; j++) {
      const y = bounds.yMin + ((j + 0.5) / n) * (bounds.yMax - bounds.yMin);
      for (let k = 0; k < n; k++) {
        const z = bounds.zMin + ((k + 0.5) / n) * (bounds.zMax - bounds.zMin);
        const c = evaluateCurl3D(pFn, qFn, rFn, x, y, z);
        if (!c.valid || !c.curl) continue;
        if (c.norm > maxMag) maxMag = c.norm;
        samples.push({ world: { x, y, z }, curl: c.curl, magnitude: c.norm });
      }
    }
  }
  return { samples, maxMag };
}

export function sampleDivergenceVolume3D(
  pFn: (x: number, y: number, z: number) => number,
  qFn: (x: number, y: number, z: number) => number,
  rFn: (x: number, y: number, z: number) => number,
  bounds: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    zMin: number;
    zMax: number;
  },
  sliceX: number,
  sliceY: number,
  sliceZ: number,
  resolution = 14,
): DivergenceVolumeData3D {
  const res = Math.max(6, Math.min(28, Math.round(resolution)));
  const divAt = (x: number, y: number, z: number): number => {
    const d = evaluateDivergence3D(pFn, qFn, rFn, x, y, z);
    return d.valid && d.value !== null ? d.value : Number.NaN;
  };

  let maxAbsDiv = 0;
  const track = (v: number) => {
    if (Number.isFinite(v) && Math.abs(v) > maxAbsDiv) maxAbsDiv = Math.abs(v);
  };

  const xyVals = new Float32Array(res * res);
  const xzVals = new Float32Array(res * res);
  const yzVals = new Float32Array(res * res);

  const zClamped = Math.max(bounds.zMin, Math.min(bounds.zMax, sliceZ));
  const yClamped = Math.max(bounds.yMin, Math.min(bounds.yMax, sliceY));
  const xClamped = Math.max(bounds.xMin, Math.min(bounds.xMax, sliceX));

  for (let i = 0; i < res; i++) {
    const u = i / (res - 1);
    const x = bounds.xMin + u * (bounds.xMax - bounds.xMin);
    const y = bounds.yMin + u * (bounds.yMax - bounds.yMin);
    for (let j = 0; j < res; j++) {
      const v = j / (res - 1);
      const y2 = bounds.yMin + v * (bounds.yMax - bounds.yMin);
      const z2 = bounds.zMin + v * (bounds.zMax - bounds.zMin);

      const dXY = divAt(x, y2, zClamped);
      xyVals[i * res + j] = dXY;
      track(dXY);

      const dXZ = divAt(x, yClamped, z2);
      xzVals[i * res + j] = dXZ;
      track(dXZ);

      const dYZ = divAt(xClamped, y, z2);
      yzVals[i * res + j] = dYZ;
      track(dYZ);
    }
  }

  const ptN = Math.max(4, Math.min(7, Math.round(res * 0.4)));
  const points: DivergenceVolumeSample3D[] = [];
  for (let i = 0; i < ptN; i++) {
    const x = bounds.xMin + ((i + 0.5) / ptN) * (bounds.xMax - bounds.xMin);
    for (let j = 0; j < ptN; j++) {
      const y = bounds.yMin + ((j + 0.5) / ptN) * (bounds.yMax - bounds.yMin);
      for (let k = 0; k < ptN; k++) {
        const z = bounds.zMin + ((k + 0.5) / ptN) * (bounds.zMax - bounds.zMin);
        const val = divAt(x, y, z);
        if (!Number.isFinite(val)) continue;
        track(val);
        points.push({ world: { x, y, z }, value: val });
      }
    }
  }

  return {
    sliceXY: {
      z: zClamped,
      xMin: bounds.xMin,
      xMax: bounds.xMax,
      yMin: bounds.yMin,
      yMax: bounds.yMax,
      res,
      values: xyVals,
    },
    sliceXZ: {
      y: yClamped,
      xMin: bounds.xMin,
      xMax: bounds.xMax,
      zMin: bounds.zMin,
      zMax: bounds.zMax,
      res,
      values: xzVals,
    },
    sliceYZ: {
      x: xClamped,
      yMin: bounds.yMin,
      yMax: bounds.yMax,
      zMin: bounds.zMin,
      zMax: bounds.zMax,
      res,
      values: yzVals,
    },
    points,
    maxAbsDiv,
  };
}

export function computeVectorLineIntegral3D(
  pFn: (x: number, y: number, z: number) => number,
  qFn: (x: number, y: number, z: number) => number,
  rFn: (x: number, y: number, z: number) => number,
  options: {
    mode: "polyline" | "parametric";
    vertices?: Vec3[];
    fx?: (t: number) => number;
    fy?: (t: number) => number;
    fz?: (t: number) => number;
    tMin?: number;
    tMax?: number;
    boundA: number;
    boundB: number;
    tolerance: QuadratureTolerancePreset;
  },
): IntegralResult3D {
  const { tol, maxDepth, grid1d } = getQuadratureToleranceParams(
    options.tolerance,
  );
  if (options.mode === "polyline") {
    const sliced = slicePolylineByFraction3D(
      options.vertices ?? [],
      options.boundA,
      options.boundB,
    );
    if (sliced.subVertices.length < 2) {
      return {
        valid: false,
        value: null,
        errorEstimate: null,
        samples: 0,
        warning: "Add at least 2 path vertices",
      };
    }
    let total = 0;
    let samples = 0;
    const n = Math.max(8, grid1d);
    for (let s = 0; s < sliced.subVertices.length - 1; s++) {
      const a = sliced.subVertices[s];
      const b = sliced.subVertices[s + 1];
      const dr = v3Sub(b, a);
      if (v3Len(dr) < 1e-10) continue;
      const segRes = adaptiveSimpson1D(
        (u) => {
          const x = a.x + dr.x * u;
          const y = a.y + dr.y * u;
          const z = a.z + dr.z * u;
          return (
            pFn(x, y, z) * dr.x + qFn(x, y, z) * dr.y + rFn(x, y, z) * dr.z
          );
        },
        0,
        1,
        tol / Math.max(1, sliced.subVertices.length - 1),
        Math.min(maxDepth, Math.max(4, Math.round(Math.log2(n)))),
      );
      samples += segRes.samples;
      if (!segRes.valid || segRes.value === null) return segRes;
      total += segRes.value;
    }
    return {
      valid: true,
      value: total,
      errorEstimate: tol,
      samples,
      warning: null,
    };
  }

  const { fx, fy, fz, tMin = 0, tMax = Math.PI * 2 } = options;
  if (!fx || !fy || !fz) {
    return {
      valid: false,
      value: null,
      errorEstimate: null,
      samples: 0,
      warning: "Invalid parametric curve",
    };
  }
  const tA = tMin + options.boundA * (tMax - tMin);
  const tB = tMin + options.boundB * (tMax - tMin);
  const h = Math.max(1e-5, Math.abs(tB - tA) * 5e-4);
  return adaptiveSimpson1D(
    (t) => {
      const x = fx(t);
      const y = fy(t);
      const z = fz(t);
      const dx = (fx(t + h) - fx(t - h)) / (2 * h);
      const dy = (fy(t + h) - fy(t - h)) / (2 * h);
      const dz = (fz(t + h) - fz(t - h)) / (2 * h);
      return pFn(x, y, z) * dx + qFn(x, y, z) * dy + rFn(x, y, z) * dz;
    },
    tA,
    tB,
    tol,
    maxDepth,
  );
}
