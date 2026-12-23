import {
  v3Cross,
  v3Dot,
  v3IsFinite,
  v3Len,
  v3Sub,
} from "./plot3dMath"
import type {
  CriticalPoint3D,
  DifferentialProbeResult,
  DivergenceProbeResult,
  IntegralResult3D,
  Vec3,
} from "./plot3dTypes"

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
  const dirLen = Math.hypot(dirX, dirY)
  const ux = dirLen > 1e-9 ? dirX / dirLen : 1
  const uy = dirLen > 1e-9 ? dirY / dirLen : 0

  const f0 = fn(x, y)
  const fpx = fn(x + h, y)
  const fmx = fn(x - h, y)
  const fpy = fn(x, y + h)
  const fmy = fn(x, y - h)
  const fpp = fn(x + h, y + h)
  const fpm = fn(x + h, y - h)
  const fmp = fn(x - h, y + h)
  const fmm = fn(x - h, y - h)

  if (
    ![f0, fpx, fmx, fpy, fmy].every((v) => Number.isFinite(v))
  ) {
    return {
      valid: false,
      world: null,
      gradient: null,
      directionalDerivative: null,
      unitDir: { ux, uy },
      hessian: null,
      note: "Function or first derivative undefined at probe",
    }
  }

  const gx = (fpx - fmx) / (2 * h)
  const gy = (fpy - fmy) / (2 * h)
  const norm = Math.hypot(gx, gy)
  const directionalDerivative = gx * ux + gy * uy

  let hessian: DifferentialProbeResult["hessian"] = null
  if ([fpp, fpm, fmp, fmm].every((v) => Number.isFinite(v))) {
    const fxx = (fpx - 2 * f0 + fmx) / (h * h)
    const fyy = (fpy - 2 * f0 + fmy) / (h * h)
    const fxy = (fpp - fpm - fmp + fmm) / (4 * h * h)
    const trace = fxx + fyy
    const det = fxx * fyy - fxy * fxy
    const disc = Math.sqrt(Math.max(0, 0.25 * trace * trace - det))
    const eig1 = 0.5 * trace + disc
    const eig2 = 0.5 * trace - disc
    hessian = { fxx, fxy, fyy, det, eig1, eig2 }
  }

  return {
    valid: true,
    world: { x, y, z: f0 },
    gradient: { gx, gy, norm },
    directionalDerivative,
    unitDir: { ux, uy },
    hessian,
    note: null,
  }
}

export function classifyHessianEigenvalues(
  eig1: number,
  eig2: number,
  tol = 1e-3,
): { kind: CriticalPoint3D["kind"]; note: string } {
  if (!Number.isFinite(eig1) || !Number.isFinite(eig2)) {
    return { kind: "inconclusive", note: "Undefined Hessian" }
  }
  if (eig1 > tol && eig2 > tol) {
    return { kind: "min", note: "Positive definite Hessian (λ₁, λ₂ > 0)" }
  }
  if (eig1 < -tol && eig2 < -tol) {
    return { kind: "max", note: "Negative definite Hessian (λ₁, λ₂ < 0)" }
  }
  if ((eig1 > tol && eig2 < -tol) || (eig1 < -tol && eig2 > tol)) {
    return { kind: "saddle", note: "Indefinite Hessian (opposite signs)" }
  }
  return { kind: "inconclusive", note: "Degenerate / near-zero eigenvalue" }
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
  const n = Math.max(6, Math.min(28, Math.round(gridSize)))
  const h = Math.max(1e-4, Math.min(uMax - uMin, vMax - vMin) * 5e-4)
  const results: CriticalPoint3D[] = []
  const dedupTol = Math.max(0.08, Math.min(uMax - uMin, vMax - vMin) * 0.03)

  const evalGradHess = (x: number, y: number) => {
    const f0 = fn(x, y)
    const fpx = fn(x + h, y)
    const fmx = fn(x - h, y)
    const fpy = fn(x, y + h)
    const fmy = fn(x, y - h)
    const fpp = fn(x + h, y + h)
    const fpm = fn(x + h, y - h)
    const fmp = fn(x - h, y + h)
    const fmm = fn(x - h, y - h)
    if (![f0, fpx, fmx, fpy, fmy, fpp, fpm, fmp, fmm].every((v) => Number.isFinite(v))) {
      return null
    }
    const gx = (fpx - fmx) / (2 * h)
    const gy = (fpy - fmy) / (2 * h)
    const fxx = (fpx - 2 * f0 + fmx) / (h * h)
    const fyy = (fpy - 2 * f0 + fmy) / (h * h)
    const fxy = (fpp - fpm - fmp + fmm) / (4 * h * h)
    return { f0, gx, gy, fxx, fyy, fxy }
  }

  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      let x = uMin + (i / n) * (uMax - uMin)
      let y = vMin + (j / n) * (vMax - vMin)

      let converged = false
      let last = evalGradHess(x, y)
      if (!last) continue

      // Check local seed promisingness before Newton iteration
      if (Math.hypot(last.gx, last.gy) > 2.5) {
        // Still allow gentle Newton from close candidates, skip steep slopes
        continue
      }

      for (let it = 0; it < 12; it++) {
        const gNorm = Math.hypot(last.gx, last.gy)
        if (gNorm < 1e-5) {
          converged = true
          break
        }
        const det = last.fxx * last.fyy - last.fxy * last.fxy
        if (Math.abs(det) < 1e-7) break
        let dx = -(last.fyy * last.gx - last.fxy * last.gy) / det
        let dy = -(-last.fxy * last.gx + last.fxx * last.gy) / det
        const stepLen = Math.hypot(dx, dy)
        const maxStep = Math.max(uMax - uMin, vMax - vMin) / (n * 0.7)
        if (stepLen > maxStep) {
          dx = (dx / stepLen) * maxStep
          dy = (dy / stepLen) * maxStep
        }
        const nx = x + dx
        const ny = y + dy
        if (nx < uMin || nx > uMax || ny < vMin || ny > vMax) break
        const next = evalGradHess(nx, ny)
        if (!next) break
        x = nx
        y = ny
        last = next
      }

      if (!converged || !last) continue
      if (results.some((p) => Math.hypot(p.x - x, p.y - y) < dedupTol)) continue

      const trace = last.fxx + last.fyy
      const det = last.fxx * last.fyy - last.fxy * last.fxy
      const disc = Math.sqrt(Math.max(0, 0.25 * trace * trace - det))
      const eig1 = 0.5 * trace + disc
      const eig2 = 0.5 * trace - disc
      const { kind, note } = classifyHessianEigenvalues(eig1, eig2)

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
      })
      if (results.length >= maxPoints) return results
    }
  }

  return results
}

// ============================================================================
// Integral Calculus: Scalar Line Integrals ∫_C f ds & Surface Integrals ∬_S f dS
// ============================================================================

function simpsonLinePolyline(
  fn: (x: number, y: number, z: number) => number,
  vertices: Vec3[],
  subPerSeg: number,
): { value: number; ok: boolean; samples: number } {
  let total = 0
  let samples = 0
  for (let s = 0; s < vertices.length - 1; s++) {
    const a = vertices[s]
    const b = vertices[s + 1]
    const d = v3Sub(b, a)
    const segLen = v3Len(d)
    if (!Number.isFinite(segLen) || segLen < 1e-9) continue
    const n = Math.max(2, subPerSeg % 2 === 0 ? subPerSeg : subPerSeg + 1)
    let sum = 0
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const val = fn(a.x + d.x * t, a.y + d.y * t, a.z + d.z * t)
      samples += 1
      if (!Number.isFinite(val)) return { value: Number.NaN, ok: false, samples }
      const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2
      sum += w * val
    }
    total += (segLen / (3 * n)) * sum
  }
  return { value: total, ok: true, samples }
}

export function computeLineIntegralPolyline(
  fn: (x: number, y: number, z: number) => number,
  vertices: Vec3[],
  subdivisions = 48,
): IntegralResult3D {
  if (vertices.length < 2) {
    return { valid: false, value: null, errorEstimate: null, samples: 0, warning: "Add at least 2 path vertices" }
  }
  const nCoarse = Math.max(4, Math.min(200, Math.round(subdivisions)))
  const coarse = simpsonLinePolyline(fn, vertices, nCoarse)
  if (!coarse.ok) {
    return { valid: false, value: null, errorEstimate: null, samples: coarse.samples, warning: "Integrand undefined along path" }
  }
  const fine = simpsonLinePolyline(fn, vertices, nCoarse * 2)
  if (!fine.ok) {
    return { valid: false, value: null, errorEstimate: null, samples: fine.samples, warning: "Integrand undefined along refined path" }
  }
  const err = Math.abs(fine.value - coarse.value) / 15
  return {
    valid: true,
    value: fine.value,
    errorEstimate: err,
    samples: coarse.samples + fine.samples,
    warning: err > 1e-2 * Math.max(1, Math.abs(fine.value)) ? "Increase subdivisions for tighter accuracy" : null,
  }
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
  if (!Number.isFinite(tMin) || !Number.isFinite(tMax) || Math.abs(tMax - tMin) < 1e-9) {
    return { valid: false, value: null, errorEstimate: null, samples: 0, warning: "Invalid parameter range" }
  }

  const evalPass = (nRaw: number) => {
    const n = Math.max(8, nRaw % 2 === 0 ? nRaw : nRaw + 1)
    const dt = (tMax - tMin) / n
    const h = Math.max(1e-5, Math.abs(dt) * 0.01)
    let sum = 0
    for (let i = 0; i <= n; i++) {
      const t = tMin + i * dt
      const x = fx(t)
      const y = fy(t)
      const z = fz(t)
      const val = fn(x, y, z)
      const dx = (fx(t + h) - fx(t - h)) / (2 * h)
      const dy = (fy(t + h) - fy(t - h)) / (2 * h)
      const dz = (fz(t + h) - fz(t - h)) / (2 * h)
      const speed = Math.hypot(dx, dy, dz)
      if (!Number.isFinite(val) || !Number.isFinite(speed)) {
        return { ok: false, value: Number.NaN, samples: i + 1 }
      }
      const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2
      sum += w * val * speed
    }
    return { ok: true, value: (dt / 3) * sum, samples: n + 1 }
  }

  const nCoarse = Math.max(12, Math.min(400, Math.round(subdivisions)))
  const c = evalPass(nCoarse)
  if (!c.ok) {
    return { valid: false, value: null, errorEstimate: null, samples: c.samples, warning: "Undefined value or derivative along curve" }
  }
  const f = evalPass(nCoarse * 2)
  if (!f.ok) {
    return { valid: false, value: null, errorEstimate: null, samples: f.samples, warning: "Undefined value or derivative along refined curve" }
  }
  const err = Math.abs(f.value - c.value) / 15
  return {
    valid: true,
    value: f.value,
    errorEstimate: err,
    samples: c.samples + f.samples,
    warning: err > 1e-2 * Math.max(1, Math.abs(f.value)) ? "Increase subdivisions for tighter accuracy" : null,
  }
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
    return { valid: false, value: null, errorEstimate: null, samples: 0, warning: "Region bounds must satisfy min < max" }
  }

  const evalPass = (nRaw: number) => {
    const n = Math.max(4, Math.min(80, Math.round(nRaw)))
    const du = (uMax - uMin) / n
    const dv = (vMax - vMin) / n
    const hu = du * 1e-3
    const hv = dv * 1e-3
    let sum = 0
    let samples = 0
    let skipped = 0

    for (let i = 0; i < n; i++) {
      const u = uMin + (i + 0.5) * du
      for (let j = 0; j < n; j++) {
        const v = vMin + (j + 0.5) * dv
        const p = posFn(u, v)
        const puP = posFn(u + hu, v)
        const puM = posFn(u - hu, v)
        const pvP = posFn(u, v + hv)
        const pvM = posFn(u, v - hv)
        samples += 1
        if (![p, puP, puM, pvP, pvM].every(v3IsFinite)) {
          skipped += 1
          continue
        }
        const fVal = integrand(p.x, p.y, p.z)
        if (!Number.isFinite(fVal)) {
          return { ok: false, value: Number.NaN, samples, skipped }
        }
        const ru = { x: (puP.x - puM.x) / (2 * hu), y: (puP.y - puM.y) / (2 * hu), z: (puP.z - puM.z) / (2 * hu) }
        const rv = { x: (pvP.x - pvM.x) / (2 * hv), y: (pvP.y - pvM.y) / (2 * hv), z: (pvP.z - pvM.z) / (2 * hv) }
        const dS = v3Len(v3Cross(ru, rv))
        if (!Number.isFinite(dS)) {
          skipped += 1
          continue
        }
        sum += fVal * dS
      }
    }
    if (skipped > n * n * 0.25) {
      return { ok: false, value: Number.NaN, samples, skipped }
    }
    return { ok: true, value: sum * du * dv, samples, skipped }
  }

  const nC = Math.max(6, Math.min(40, Math.round(resolution)))
  const c = evalPass(nC)
  if (!c.ok) {
    return { valid: false, value: null, errorEstimate: null, samples: c.samples, warning: "Singularity or undefined region encountered" }
  }
  const f = evalPass(nC * 2)
  if (!f.ok) {
    return { valid: false, value: null, errorEstimate: null, samples: f.samples, warning: "Singularity or undefined region on refined grid" }
  }
  const err = Math.abs(f.value - c.value) / 3
  return {
    valid: true,
    value: f.value,
    errorEstimate: err,
    samples: c.samples + f.samples,
    warning: f.skipped > 0 ? `${f.skipped} degenerate sample(s) skipped` : null,
  }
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
  const px1 = pFn(x + h, y, z)
  const px0 = pFn(x - h, y, z)
  const qy1 = qFn(x, y + h, z)
  const qy0 = qFn(x, y - h, z)
  const rz1 = rFn(x, y, z + h)
  const rz0 = rFn(x, y, z - h)
  if (![px1, px0, qy1, qy0, rz1, rz0].every((v) => Number.isFinite(v))) {
    return { valid: false, value: null, partials: null, warning: "Field partial derivative undefined" }
  }
  const dPdx = (px1 - px0) / (2 * h)
  const dQdy = (qy1 - qy0) / (2 * h)
  const dRdz = (rz1 - rz0) / (2 * h)
  return {
    valid: true,
    value: dPdx + dQdy + dRdz,
    partials: { dPdx, dQdy, dRdz },
    warning: null,
  }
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
    return { valid: false, value: null, errorEstimate: null, samples: 0, warning: "Invalid surface domain" }
  }
  const sign = flipOrientation ? -1 : 1

  const evalPass = (nRaw: number) => {
    const n = Math.max(4, Math.min(72, Math.round(nRaw)))
    const du = (uMax - uMin) / n
    const dv = (vMax - vMin) / n
    const hu = du * 1e-3
    const hv = dv * 1e-3
    let sum = 0
    let samples = 0
    let skipped = 0

    for (let i = 0; i < n; i++) {
      const u = uMin + (i + 0.5) * du
      for (let j = 0; j < n; j++) {
        const v = vMin + (j + 0.5) * dv
        const p = posFn(u, v)
        const puP = posFn(u + hu, v)
        const puM = posFn(u - hu, v)
        const pvP = posFn(u, v + hv)
        const pvM = posFn(u, v - hv)
        samples += 1
        if (![p, puP, puM, pvP, pvM].every(v3IsFinite)) {
          skipped += 1
          continue
        }
        const fx = pFn(p.x, p.y, p.z)
        const fy = qFn(p.x, p.y, p.z)
        const fz = rFn(p.x, p.y, p.z)
        if (!Number.isFinite(fx) || !Number.isFinite(fy) || !Number.isFinite(fz)) {
          return { ok: false, value: Number.NaN, samples, skipped }
        }
        const ru = { x: (puP.x - puM.x) / (2 * hu), y: (puP.y - puM.y) / (2 * hu), z: (puP.z - puM.z) / (2 * hu) }
        const rv = { x: (pvP.x - pvM.x) / (2 * hv), y: (pvP.y - pvM.y) / (2 * hv), z: (pvP.z - pvM.z) / (2 * hv) }
        const normalVec = v3Cross(ru, rv)
        sum += sign * v3Dot({ x: fx, y: fy, z: fz }, normalVec)
      }
    }
    if (skipped > n * n * 0.25) {
      return { ok: false, value: Number.NaN, samples, skipped }
    }
    return { ok: true, value: sum * du * dv, samples, skipped }
  }

  const nC = Math.max(6, Math.min(36, Math.round(resolution)))
  const c = evalPass(nC)
  if (!c.ok) {
    return { valid: false, value: null, errorEstimate: null, samples: c.samples, warning: "Undefined vector field or degenerate surface" }
  }
  const f = evalPass(nC * 2)
  if (!f.ok) {
    return { valid: false, value: null, errorEstimate: null, samples: f.samples, warning: "Undefined vector field on refined grid" }
  }
  const err = Math.abs(f.value - c.value) / 3
  return {
    valid: true,
    value: f.value,
    errorEstimate: err,
    samples: c.samples + f.samples,
    warning: f.skipped > 0 ? `${f.skipped} degenerate sample(s) skipped` : null,
  }
}
