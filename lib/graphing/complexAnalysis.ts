import {
  cAbs,
  cArg,
  cDiv,
  cIsFinite,
  cSub,
  evalComplexDerivative,
  evaluateCauchyRiemann,
  type ComplexEvaluator,
} from "./complexEngine"
import type {
  Complex,
  ComplexFeature,
  ComplexFeatureConfig,
  ComplexFeatureConfidence,
  ComplexFunctionMeta,
} from "./complexTypes"
import type { WorldBounds } from "./types"

function unwrapDelta(prev: number, curr: number): number {
  let d = curr - prev
  while (d > Math.PI) d -= Math.PI * 2
  while (d <= -Math.PI) d += Math.PI * 2
  return d
}

/**
 * Estimates the winding number (1 / 2π) ∮ d(arg f) on a circle centered at z0.
 * Returns null if the function vanishes, diverges, or has large phase jumps on the loop.
 */
export function computeLocalWindingNumber(
  fn: ComplexEvaluator,
  z0: Complex,
  radius: number,
  samples = 48,
): { winding: number | null; reliable: boolean; minAbs: number; maxAbs: number } {
  let prevArg: number | null = null
  let totalDelta = 0
  let maxJump = 0
  let minAbs = Number.POSITIVE_INFINITY
  let maxAbs = 0
  let badCount = 0

  for (let i = 0; i <= samples; i++) {
    const theta = (i / samples) * Math.PI * 2
    const z = { re: z0.re + radius * Math.cos(theta), im: z0.im + radius * Math.sin(theta) }
    const w = fn(z)
    if (!cIsFinite(w)) {
      badCount += 1
      continue
    }
    const r = cAbs(w)
    if (r < minAbs) minAbs = r
    if (r > maxAbs) maxAbs = r
    if (r < 1e-13) return { winding: null, reliable: false, minAbs, maxAbs }
    const a = cArg(w)
    if (prevArg !== null) {
      const d = unwrapDelta(prevArg, a)
      if (Math.abs(d) > maxJump) maxJump = Math.abs(d)
      totalDelta += d
    }
    prevArg = a
  }

  if (badCount > 0 || prevArg === null) {
    return { winding: null, reliable: false, minAbs, maxAbs }
  }
  const winding = totalDelta / (Math.PI * 2)
  const rounded = Math.round(winding)
  const closeToInt = Math.abs(winding - rounded) < 0.12
  const reliable = closeToInt && maxJump < Math.PI * 0.65
  return { winding: closeToInt ? rounded : winding, reliable, minAbs, maxAbs }
}

function refineNewton(
  fn: ComplexEvaluator,
  start: Complex,
  tol: number,
  maxIter = 18,
): { z: Complex; valAbs: number; converged: boolean } {
  let z = { ...start }
  let bestZ = { ...z }
  let bestAbs = cAbs(fn(z))
  if (!Number.isFinite(bestAbs)) {
    return { z, valAbs: Number.POSITIVE_INFINITY, converged: false }
  }

  for (let i = 0; i < maxIter; i++) {
    const w = fn(z)
    if (!cIsFinite(w)) break
    const curAbs = cAbs(w)
    if (curAbs < bestAbs) {
      bestAbs = curAbs
      bestZ = { ...z }
    }
    if (curAbs <= tol) {
      return { z, valAbs: curAbs, converged: true }
    }
    const df = evalComplexDerivative(fn, z)
    const dfAbs = cAbs(df)
    if (!cIsFinite(df) || dfAbs < 1e-12) break
    const rawStep = cDiv(w, df)
    const stepAbs = cAbs(rawStep)
    if (!Number.isFinite(stepAbs) || stepAbs > 5) break

    // Backtracking damping to stay stable near multiple roots / poles
    let alpha = 1
    let accepted = false
    for (let b = 0; b < 5; b++) {
      const cand = { re: z.re - alpha * rawStep.re, im: z.im - alpha * rawStep.im }
      const cw = fn(cand)
      const cVal = cAbs(cw)
      if (Number.isFinite(cVal) && cVal < curAbs * 1.05) {
        z = cand
        accepted = true
        break
      }
      alpha *= 0.5
    }
    if (!accepted) break
  }

  return { z: bestZ, valAbs: bestAbs, converged: bestAbs <= Math.max(tol * 20, 1e-4) }
}

function dedupePush(
  list: ComplexFeature[],
  candidate: ComplexFeature,
  minDist: number,
  maxFeatures: number,
) {
  if (list.length >= maxFeatures) return
  for (let i = 0; i < list.length; i++) {
    const existing = list[i]
    if (existing.kind !== candidate.kind) continue
    if (cAbs(cSub(existing.z, candidate.z)) < minDist) {
      // Keep higher confidence or tighter residual
      const rank = (c: ComplexFeatureConfidence) =>
        c === "verified" ? 2 : c === "estimated" ? 1 : 0
      if (
        rank(candidate.confidence) > rank(existing.confidence) ||
        (rank(candidate.confidence) === rank(existing.confidence) &&
          candidate.valueAbs < existing.valueAbs)
      ) {
        list[i] = candidate
      }
      return
    }
  }
  list.push(candidate)
}

/**
 * Classifies a candidate singular point conservatively:
 * - Never calls large magnitude alone a pole (checks logarithmic Laurent slope + winding).
 * - Distinguishes removable singularities from poles.
 * - Flags essential singularities & branch points explicitly as uncertain / branch.
 */
function classifySingularity(
  fn: ComplexEvaluator,
  z0: Complex,
  baseRadius: number,
  meta: ComplexFunctionMeta,
): {
  kind: "pole" | "singularity" | "branch"
  order: number | null
  confidence: ComplexFeatureConfidence
  winding: number | null
  note: string
} {
  const r1 = baseRadius
  const r2 = baseRadius * 0.45
  const r3 = baseRadius * 0.2

  const w1 = computeLocalWindingNumber(fn, z0, r1, 48)
  const w2 = computeLocalWindingNumber(fn, z0, r2, 48)
  const w3 = computeLocalWindingNumber(fn, z0, r3, 48)

  // Check if the neighborhood actually diverges or stays bounded (removable)
  const boundedAtSmall =
    Number.isFinite(w3.maxAbs) &&
    Number.isFinite(w1.maxAbs) &&
    w3.maxAbs < Math.max(5, w1.maxAbs * 1.45)

  if (boundedAtSmall && w2.reliable && w2.winding === 0) {
    return {
      kind: "singularity",
      order: null,
      confidence: "estimated",
      winding: 0,
      note: "Possible removable singularity (bounded neighborhood, winding 0)",
    }
  }

  // Wild magnitude variation across the loop suggests an essential singularity
  const ratioOscillation =
    w2.minAbs > 0 && Number.isFinite(w2.maxAbs) ? w2.maxAbs / w2.minAbs : Number.POSITIVE_INFINITY
  if (ratioOscillation > 250 && !w2.reliable) {
    return {
      kind: "singularity",
      order: null,
      confidence: "uncertain",
      winding: null,
      note: "Isolated essential or wild singularity (phase/modulus vary rapidly)",
    }
  }

  // Check for consistent branch discontinuity if AST has branch sources
  if (
    meta.branchSources.length > 0 &&
    !w1.reliable &&
    !w2.reliable &&
    Number.isFinite(w2.maxAbs) &&
    w2.maxAbs < 50
  ) {
    return {
      kind: "branch",
      order: null,
      confidence: "uncertain",
      winding: null,
      note: "Possible branch point / cut intersection (non-integer winding)",
    }
  }

  // Consistent negative integer winding + inverse power growth => pole of order -winding
  if (
    w1.reliable &&
    w2.reliable &&
    w1.winding !== null &&
    w2.winding !== null &&
    w1.winding < 0 &&
    w1.winding === w2.winding &&
    w2.minAbs > w1.minAbs * 1.35
  ) {
    const order = Math.abs(Math.round(w2.winding))
    // Verify magnitude growth exponent agrees roughly with order
    const slope =
      w1.maxAbs > 0 && w2.maxAbs > 0 && Number.isFinite(w2.maxAbs)
        ? Math.log(w2.maxAbs / w1.maxAbs) / Math.log(r1 / r2)
        : Number.NaN
    const slopeAgrees = Number.isFinite(slope) && Math.abs(slope - order) < 0.65
    return {
      kind: "pole",
      order,
      confidence: slopeAgrees ? "verified" : "estimated",
      winding: w2.winding,
      note: slopeAgrees
        ? `Order-${order} pole (winding ${w2.winding}, growth slope ${slope.toFixed(2)})`
        : `Estimated order-${order} pole (winding ${w2.winding})`,
    }
  }

  // Fall back conservatively — do NOT label large magnitude alone as a pole
  if (w3.maxAbs > 1e5 && !w2.reliable) {
    return {
      kind: "singularity",
      order: null,
      confidence: "uncertain",
      winding: w2.winding,
      note: "Uncertain singularity (large magnitude without verified negative winding)",
    }
  }

  return {
    kind: "singularity",
    order: null,
    confidence: "uncertain",
    winding: w2.winding,
    note: "Unclassified non-analytic or steep region (verify analytically)",
  }
}

export function detectComplexFeatures(
  fn: ComplexEvaluator,
  bounds: WorldBounds,
  config: ComplexFeatureConfig,
  meta: ComplexFunctionMeta,
  isCancelled?: () => boolean,
): ComplexFeature[] {
  if (
    !config.showZeros &&
    !config.showPoles &&
    !config.showCritical &&
    !config.showSingularities
  ) {
    return []
  }

  const nx = Math.max(10, Math.min(36, Math.round(config.gridResolution)))
  const ny = Math.max(10, Math.min(36, Math.round(config.gridResolution)))
  const width = Math.max(1e-6, bounds.xMax - bounds.xMin)
  const height = Math.max(1e-6, bounds.yMax - bounds.yMin)
  const dx = width / nx
  const dy = height / ny
  const cellR = Math.hypot(dx, dy)
  const tol = Math.max(1e-10, config.tolerance)
  const dedupeDist = Math.max(cellR * 0.45, 0.04 * Math.min(width, height))

  // Sample |f(z)| and |f'(z)| on a coarse adaptive grid
  const absGrid: number[] = new Array((nx + 1) * (ny + 1))
  const finGrid: boolean[] = new Array((nx + 1) * (ny + 1))
  const idx = (ix: number, iy: number) => iy * (nx + 1) + ix

  for (let iy = 0; iy <= ny; iy++) {
    if (isCancelled?.()) return []
    const im = bounds.yMin + (iy / ny) * height
    for (let ix = 0; ix <= nx; ix++) {
      const re = bounds.xMin + (ix / nx) * width
      const w = fn({ re, im })
      const finite = cIsFinite(w)
      finGrid[idx(ix, iy)] = finite
      absGrid[idx(ix, iy)] = finite ? cAbs(w) : Number.POSITIVE_INFINITY
    }
  }

  const results: ComplexFeature[] = []
  const insideBounds = (z: Complex) =>
    z.re >= bounds.xMin - dx * 0.2 &&
    z.re <= bounds.xMax + dx * 0.2 &&
    z.im >= bounds.yMin - dy * 0.2 &&
    z.im <= bounds.yMax + dy * 0.2

  const dfFn: ComplexEvaluator = (z) => evalComplexDerivative(fn, z)
  const invFn: ComplexEvaluator = (z) => {
    const w = fn(z)
    if (!cIsFinite(w)) return { re: 0, im: 0 }
    return cDiv({ re: 1, im: 0 }, w)
  }

  // 1. Scan local minima (zeros), local maxima / non-finite cells (poles/singularities)
  for (let iy = 1; iy < ny; iy++) {
    if (isCancelled?.()) return []
    for (let ix = 1; ix < nx; ix++) {
      const curIdx = idx(ix, iy)
      const val = absGrid[curIdx]
      const zCell = {
        re: bounds.xMin + (ix / nx) * width,
        im: bounds.yMin + (iy / ny) * height,
      }

      let isLocalMin = finGrid[curIdx]
      let isLocalMax = !finGrid[curIdx] || val > 2.5
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue
          const nb = absGrid[idx(ix + ox, iy + oy)]
          if (nb < val) isLocalMin = false
          if (finGrid[curIdx] && nb > val) isLocalMax = false
        }
      }

      // Zeros
      if (config.showZeros && isLocalMin && val < 3.0) {
        const ref = refineNewton(fn, zCell, tol, 20)
        if (ref.converged && ref.valAbs < Math.max(tol * 20, 1e-4) && insideBounds(ref.z)) {
          const loopR = Math.min(cellR * 0.45, 0.08 * Math.min(width, height))
          const wind = computeLocalWindingNumber(fn, ref.z, loopR, 40)
          const cr = evaluateCauchyRiemann(fn, ref.z, 1e-6, 0.08)
          const isHoloZero = cr.status !== "non-holomorphic" && !meta.usesNonHolomorphic
          const order =
            isHoloZero && wind.reliable && wind.winding !== null && wind.winding > 0
              ? Math.round(wind.winding)
              : null
          const confidence: ComplexFeatureConfidence =
            order !== null
              ? "verified"
              : ref.valAbs < tol * 5
                ? "estimated"
                : "uncertain"
          dedupePush(
            results,
            {
              id: `zero-${results.length}-${ref.z.re.toFixed(3)}-${ref.z.im.toFixed(3)}`,
              kind: "zero",
              z: ref.z,
              order,
              confidence,
              valueAbs: ref.valAbs,
              windingNumber: wind.winding,
              note:
                order !== null
                  ? `Order-${order} zero (argument principle winding +${order})`
                  : isHoloZero
                    ? `Numerical zero (|f(z)| ≈ ${ref.valAbs.toExponential(1)})`
                    : "Zero of non-holomorphic expression (winding not conclusive)",
            },
            dedupeDist,
            config.maxFeatures,
          )
        }
      }

      // Poles & isolated singularities
      if ((config.showPoles || config.showSingularities) && isLocalMax) {
        // Refine 1/f(z) toward 0 to locate candidate singularity accurately
        const ref = refineNewton(invFn, zCell, Math.max(tol, 1e-6), 16)
        const candZ =
          ref.converged && insideBounds(ref.z) && cAbs(cSub(ref.z, zCell)) < cellR * 1.5
            ? ref.z
            : zCell
        const cls = classifySingularity(fn, candZ, Math.min(cellR * 0.55, 0.1 * Math.min(width, height)), meta)

        // Ignore smooth steep regions that have finite value, winding 0, and holomorphic neighborhood
        const isTrueCandidate =
          cls.kind === "pole" ||
          cls.kind === "branch" ||
          !finGrid[curIdx] ||
          (cls.confidence === "estimated" && cls.winding === 0) ||
          cAbs(fn(candZ)) > 1e3 ||
          !cIsFinite(fn(candZ))

        if (!isTrueCandidate) continue
        if (cls.kind === "pole" && !config.showPoles) continue
        if ((cls.kind === "singularity" || cls.kind === "branch") && !config.showSingularities) {
          continue
        }

        const fAt = fn(candZ)
        dedupePush(
          results,
          {
            id: `${cls.kind}-${results.length}-${candZ.re.toFixed(3)}-${candZ.im.toFixed(3)}`,
            kind: cls.kind,
            z: candZ,
            order: cls.order,
            confidence: cls.confidence,
            valueAbs: cIsFinite(fAt) ? cAbs(fAt) : Number.POSITIVE_INFINITY,
            windingNumber: cls.winding,
            note: cls.note,
          },
          dedupeDist,
          config.maxFeatures,
        )
      }
    }
  }

  // 2. Critical points f'(z) = 0
  if (config.showCritical && !isCancelled?.()) {
    const dfGrid: number[] = new Array((nx + 1) * (ny + 1))
    for (let iy = 0; iy <= ny; iy++) {
      const im = bounds.yMin + (iy / ny) * height
      for (let ix = 0; ix <= nx; ix++) {
        const re = bounds.xMin + (ix / nx) * width
        const d = dfFn({ re, im })
        dfGrid[idx(ix, iy)] = cIsFinite(d) ? cAbs(d) : Number.POSITIVE_INFINITY
      }
    }
    for (let iy = 1; iy < ny; iy++) {
      if (isCancelled?.()) return results
      for (let ix = 1; ix < nx; ix++) {
        const val = dfGrid[idx(ix, iy)]
        if (!Number.isFinite(val) || val > 2.5) continue
        let isMin = true
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (ox === 0 && oy === 0) continue
            if (dfGrid[idx(ix + ox, iy + oy)] < val) isMin = false
          }
        }
        if (!isMin) continue
        const zCell = {
          re: bounds.xMin + (ix / nx) * width,
          im: bounds.yMin + (iy / ny) * height,
        }
        const ref = refineNewton(dfFn, zCell, Math.max(tol * 2, 1e-5), 16)
        if (!ref.converged || ref.valAbs > 1e-3 || !insideBounds(ref.z)) continue
        const cr = evaluateCauchyRiemann(fn, ref.z, 1e-4, 0.08)
        if (cr.status === "non-holomorphic" || meta.usesNonHolomorphic) continue
        dedupePush(
          results,
          {
            id: `crit-${results.length}-${ref.z.re.toFixed(3)}-${ref.z.im.toFixed(3)}`,
            kind: "critical",
            z: ref.z,
            order: null,
            confidence: ref.valAbs < 1e-4 ? "estimated" : "uncertain",
            valueAbs: ref.valAbs,
            windingNumber: null,
            note: `Critical point (|f'(z)| ≈ ${ref.valAbs.toExponential(1)})`,
          },
          dedupeDist,
          config.maxFeatures,
        )
      }
    }
  }

  return results
}
