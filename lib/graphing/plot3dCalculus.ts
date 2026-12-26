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
  DifferentialProbeResult,
  DiffPoint3D,
  DiffPointResult3D,
  DivergenceProbeResult,
  IntegralResult3D,
  SurfaceGradientSample3D,
  Vec3,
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
}): { samples: SurfaceGradientSample3D[]; maxMag: number } {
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

  return { samples, maxMag };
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
 * Detects and classifies critical points (local min, max, saddle) of z = f(x, y)
 * by seeding damped Newton steps on ∇f = 0 from a uniform grid over [uMin, uMax] × [vMin, vMax].
 */
export function detectCriticalPoints3D(
  fn: (x: number, y: number) => number,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  gridSize = 18,
  maxPoints = 20,
): CriticalPoint3D[] {
  const n = Math.max(6, Math.min(28, Math.round(gridSize)));
  const h = Math.max(1e-4, Math.min(uMax - uMin, vMax - vMin) * 5e-4);
  const results: CriticalPoint3D[] = [];
  const dedupTol = Math.max(0.08, Math.min(uMax - uMin, vMax - vMin) * 0.03);

  const evalGradHess = (x: number, y: number) => {
    const f0 = fn(x, y);
    const fpx = fn(x + h, y);
    const fmx = fn(x - h, y);
    const fpy = fn(x, y + h);
    const fmy = fn(x, y - h);
    const fpp = fn(x + h, y + h);
    const fpm = fn(x + h, y - h);
    const fmp = fn(x - h, y + h);
    const fmm = fn(x - h, y - h);
    if (
      ![f0, fpx, fmx, fpy, fmy, fpp, fpm, fmp, fmm].every((v) =>
        Number.isFinite(v),
      )
    ) {
      return null;
    }
    const gx = (fpx - fmx) / (2 * h);
    const gy = (fpy - fmy) / (2 * h);
    const fxx = (fpx - 2 * f0 + fmx) / (h * h);
    const fyy = (fpy - 2 * f0 + fmy) / (h * h);
    const fxy = (fpp - fpm - fmp + fmm) / (4 * h * h);
    return { f0, gx, gy, fxx, fyy, fxy };
  };

  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      let x = uMin + (i / n) * (uMax - uMin);
      let y = vMin + (j / n) * (vMax - vMin);

      let converged = false;
      let last = evalGradHess(x, y);
      if (!last) continue;

      // Check local seed promisingness before Newton iteration
      if (Math.hypot(last.gx, last.gy) > 2.5) {
        // Still allow gentle Newton from close candidates, skip steep slopes
        continue;
      }

      for (let it = 0; it < 12; it++) {
        const gNorm = Math.hypot(last.gx, last.gy);
        if (gNorm < 1e-5) {
          converged = true;
          break;
        }
        const det = last.fxx * last.fyy - last.fxy * last.fxy;
        if (Math.abs(det) < 1e-7) break;
        let dx = -(last.fyy * last.gx - last.fxy * last.gy) / det;
        let dy = -(-last.fxy * last.gx + last.fxx * last.gy) / det;
        const stepLen = Math.hypot(dx, dy);
        const maxStep = Math.max(uMax - uMin, vMax - vMin) / (n * 0.7);
        if (stepLen > maxStep) {
          dx = (dx / stepLen) * maxStep;
          dy = (dy / stepLen) * maxStep;
        }
        const nx = x + dx;
        const ny = y + dy;
        if (nx < uMin || nx > uMax || ny < vMin || ny > vMax) break;
        const next = evalGradHess(nx, ny);
        if (!next) break;
        x = nx;
        y = ny;
        last = next;
      }

      if (!converged || !last) continue;
      if (results.some((p) => Math.hypot(p.x - x, p.y - y) < dedupTol))
        continue;

      const trace = last.fxx + last.fyy;
      const det = last.fxx * last.fyy - last.fxy * last.fxy;
      const disc = Math.sqrt(Math.max(0, 0.25 * trace * trace - det));
      const eig1 = 0.5 * trace + disc;
      const eig2 = 0.5 * trace - disc;
      const { kind, note } = classifyHessianEigenvalues(eig1, eig2);

      results.push({
        id: `cp-${results.length + 1}`,
        kind,
        x,
        y,
        z: last.f0,
        gradNorm: Math.hypot(last.gx, last.gy),
        eig1,
        eig2,
        note,
      });
      if (results.length >= maxPoints) return results;
    }
  }

  return results;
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
