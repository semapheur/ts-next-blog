import {
  cAbs,
  cAdd,
  cArg,
  cDiv,
  cIsFinite,
  cMul,
  cSub,
  evalComplexDerivative,
  type ComplexEvaluator,
} from "./complexEngine"
import { screenToWorld, worldToScreen } from "./mathEngine"
import type {
  Complex,
  ComplexContourItem,
  ComplexContourResult,
  ComplexFeature,
  ComplexFunctionMeta,
  ComplexIntegrationConfig,
} from "./complexTypes"
import type { StrokeSegmentInstance, ViewTransform } from "./types"
import { hexToRgba } from "./types"

// Gauss-Kronrod (7-point Gauss, 15-point Kronrod) nodes & weights on [-1, 1]
const GK_NODES = [
  -0.9914553711208126,
  -0.9491079123427585,
  -0.8648644233597691,
  -0.7415311855993944,
  -0.5860872354376911,
  -0.4058451513773972,
  -0.2077849550078985,
  0.0,
  0.2077849550078985,
  0.4058451513773972,
  0.5860872354376911,
  0.7415311855993944,
  0.8648644233597691,
  0.9491079123427585,
  0.9914553711208126,
]

const GK_WEIGHTS_15 = [
  0.022935322010529224,
  0.06309209262997855,
  0.10479001032225018,
  0.14065325971552592,
  0.1690047266392679,
  0.1903505780647854,
  0.20443294007529889,
  0.20948214108472782,
  0.20443294007529889,
  0.1903505780647854,
  0.1690047266392679,
  0.14065325971552592,
  0.10479001032225018,
  0.06309209262997855,
  0.022935322010529224,
]

const GK_WEIGHTS_7 = [
  0.0,
  0.1294849661688697,
  0.0,
  0.27970539148927664,
  0.0,
  0.3818300505051189,
  0.0,
  0.4179591836734694,
  0.0,
  0.3818300505051189,
  0.0,
  0.27970539148927664,
  0.0,
  0.1294849661688697,
  0.0,
]

export interface ContourSegmentParam {
  evalPoint: (t: number) => Complex
  evalTangent: (t: number) => Complex
}

export function getContourSegments(contour: ComplexContourItem): ContourSegmentParam[] {
  if (contour.kind === "circle") {
    const { center, radius } = contour
    const sign = contour.orientation === "cw" ? -1 : 1
    // Split full circle into 2 arcs for reliable adaptive quadrature and arrow placement
    return [0, Math.PI].map((startAngle) => ({
      evalPoint: (t: number) => {
        const theta = startAngle + sign * t * Math.PI
        return {
          re: center.re + radius * Math.cos(theta),
          im: center.im + radius * Math.sin(theta),
        }
      },
      evalTangent: (t: number) => {
        const theta = startAngle + sign * t * Math.PI
        const scale = sign * Math.PI * radius
        return {
          re: -Math.sin(theta) * scale,
          im: Math.cos(theta) * scale,
        }
      },
    }))
  }

  const pts = contour.vertices

  if (pts.length < 2) return []
  const segs: ContourSegmentParam[] = []
  const count = contour.kind === "polygon" ? pts.length : pts.length - 1
  for (let i = 0; i < count; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const d = cSub(b, a)
    segs.push({
      evalPoint: (t: number) => ({ re: a.re + d.re * t, im: a.im + d.im * t }),
      evalTangent: () => d,
    })
  }
  return segs
}

function pointInPolygon(p: Complex, verts: Complex[]): boolean {
  let inside = false
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i].re
    const yi = verts[i].im
    const xj = verts[j].re
    const yj = verts[j].im
    const intersect =
      yi > p.im !== yj > p.im &&
      p.re < ((xj - xi) * (p.im - yi)) / (yj - yi + 1e-18) + xi
    if (intersect) inside = !inside
  }
  return inside
}

export function isPointInsideClosedContour(
  contour: ComplexContourItem,
  p: Complex,
): boolean {
  if (contour.kind === "circle") {
    return cAbs(cSub(p, contour.center)) < contour.radius * 0.999
  }
  if (contour.kind === "polygon" && contour.vertices.length >= 3) {
    return pointInPolygon(p, contour.vertices)
  }
  return false
}

function polygonSignedArea(verts: Complex[]): number {
  let area = 0
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i]
    const b = verts[(i + 1) % verts.length]
    area += a.re * b.im - b.re * a.im
  }
  return 0.5 * area
}

/** Ensures polygon vertices match requested CW/CCW orientation geometrically. */
export function normalizePolygonOrientation(contour: ComplexContourItem): ComplexContourItem {
  if (contour.kind !== "polygon" || contour.vertices.length < 3) return contour
  const signed = polygonSignedArea(contour.vertices)
  const isCcw = signed >= 0
  if ((contour.orientation === "ccw" && !isCcw) || (contour.orientation === "cw" && isCcw)) {
    return { ...contour, vertices: [...contour.vertices].reverse() }
  }
  return contour
}

export function translateContour(contour: ComplexContourItem, dz: Complex): ComplexContourItem {
  if (contour.kind === "circle") {
    return { ...contour, center: cAdd(contour.center, dz) }
  }
  return {
    ...contour,
    vertices: contour.vertices.map((v) => cAdd(v, dz)),
  }
}

export function reverseContour(contour: ComplexContourItem): ComplexContourItem {
  const nextOrient = contour.orientation === "ccw" ? "cw" : "ccw"
  return {
    ...contour,
    orientation: nextOrient,
    vertices: contour.kind === "circle" ? contour.vertices : [...contour.vertices].reverse(),
  }
}

function estimateLocalResidue(
  fn: ComplexEvaluator,
  pole: Complex,
  radius: number,
): Complex | null {
  const n = 64
  let sumRe = 0
  let sumIm = 0
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2
    const z = { re: pole.re + radius * Math.cos(th), im: pole.im + radius * Math.sin(th) }
    const w = fn(z)
    if (!cIsFinite(w)) return null
    const dz = { re: -radius * Math.sin(th), im: radius * Math.cos(th) }
    const p = cMul(w, dz)
    sumRe += p.re
    sumIm += p.im
  }
  const scale = (Math.PI * 2) / n
  // Res = (1 / 2πi) ∮ f(z) dz = (1 / n) ∑ f(z_k) dz_k / i
  const intRe = sumRe * scale
  const intIm = sumIm * scale
  return { re: intIm / (Math.PI * 2), im: -intRe / (Math.PI * 2) }
}

function integrateSegmentGK(
  fn: ComplexEvaluator,
  seg: ContourSegmentParam,
  cfg: ComplexIntegrationConfig,
  isCancelled?: () => boolean,
): {
  value: Complex
  error: number
  subdivisions: number
  evaluations: number
  converged: boolean
  nearSingularity: boolean
  singularityPoint: Complex | null
} {
  let evaluations = 0
  let subdivisions = 0
  let nearSingularity = false
  let singularityPoint: Complex | null = null
  let converged = true

  // Gauss-Kronrod is an open rule, so explicitly probe endpoints (e.g., poles on vertices/arc joins)
  for (const tEnd of [0, 1]) {
    const zEnd = seg.evalPoint(tEnd)
    const wEnd = fn(zEnd)
    evaluations += 1
    if (!cIsFinite(wEnd) || cAbs(wEnd) > 1e6) {
      nearSingularity = true
      singularityPoint = singularityPoint ?? zEnd
      converged = false
    }
  }

  const evalSub = (a: number, b: number) => {
    const mid = 0.5 * (a + b)
    const half = 0.5 * (b - a)
    let g15Re = 0
    let g15Im = 0
    let g7Re = 0
    let g7Im = 0
    let maxMag = 0

    for (let i = 0; i < GK_NODES.length; i++) {
      const t = mid + half * GK_NODES[i]
      const z = seg.evalPoint(t)
      const dz = seg.evalTangent(t)
      const w = fn(z)
      evaluations += 1
      if (!cIsFinite(w)) {
        nearSingularity = true
        singularityPoint = singularityPoint ?? z
        return { ok: false, value: { re: Number.NaN, im: Number.NaN }, err: Number.POSITIVE_INFINITY, maxMag: Number.POSITIVE_INFINITY }
      }
      const wMag = cAbs(w)
      if (wMag > maxMag) maxMag = wMag
      if (wMag > 1e6) {
        nearSingularity = true
        singularityPoint = singularityPoint ?? z
      }
      const prod = cMul(w, dz)
      const w15 = GK_WEIGHTS_15[i]
      g15Re += w15 * prod.re
      g15Im += w15 * prod.im
      const w7 = GK_WEIGHTS_7[i]
      if (w7 !== 0) {
        g7Re += w7 * prod.re
        g7Im += w7 * prod.im
      }
    }

    const v15 = { re: g15Re * half, im: g15Im * half }
    const v7 = { re: g7Re * half, im: g7Im * half }
    const err = Math.hypot(v15.re - v7.re, v15.im - v7.im)
    return { ok: true, value: v15, err, maxMag }
  }

  const stack: Array<{ a: number; b: number; depth: number; tol: number }> = [
    { a: 0, b: 1, depth: 0, tol: cfg.absTolerance },
  ]
  let totalRe = 0
  let totalIm = 0
  let totalErr = 0

  while (stack.length > 0) {
    if (isCancelled?.()) {
      return {
        value: { re: Number.NaN, im: Number.NaN },
        error: Number.POSITIVE_INFINITY,
        subdivisions,
        evaluations,
        converged: false,
        nearSingularity,
        singularityPoint,
      }
    }
    const item = stack.pop()!
    const res = evalSub(item.a, item.b)
    subdivisions += 1
    if (!res.ok) {
      converged = false
      nearSingularity = true
      continue
    }
    const targetTol = Math.max(
      item.tol,
      cfg.relTolerance * cAbs(res.value),
      cfg.absTolerance * 0.25,
    )
    if (res.err <= targetTol || item.depth >= cfg.maxDepth) {
      if (res.err > targetTol * 4) {
        converged = false
      }
      totalRe += res.value.re
      totalIm += res.value.im
      totalErr += res.err
    } else if (subdivisions > 900) {
      converged = false
      totalRe += res.value.re
      totalIm += res.value.im
      totalErr += res.err
    } else {
      const mid = 0.5 * (item.a + item.b)
      stack.push({ a: mid, b: item.b, depth: item.depth + 1, tol: item.tol * 0.5 })
      stack.push({ a: item.a, b: mid, depth: item.depth + 1, tol: item.tol * 0.5 })
    }
  }

  return {
    value: { re: totalRe, im: totalIm },
    error: totalErr,
    subdivisions,
    evaluations,
    converged,
    nearSingularity,
    singularityPoint,
  }
}

export function integrateContour(
  fn: ComplexEvaluator,
  contour: ComplexContourItem,
  cfg: ComplexIntegrationConfig,
  meta: ComplexFunctionMeta,
  knownFeatures: ComplexFeature[] = [],
  isCancelled?: () => boolean,
): ComplexContourResult {
  const segs = getContourSegments(contour)
  if (segs.length === 0) {
    return {
      valid: false,
      converged: false,
      value: null,
      errorEstimate: null,
      subdivisions: 0,
      evaluations: 0,
      warnings: ["Contour requires at least 2 vertices (or positive radius)"],
      nearSingularity: false,
      singularityPoint: null,
      deltaArg: null,
      windingNumber: null,
      argumentPrincipleNote: null,
      residueEstimate: null,
      residueComparisonError: null,
      residueNote: null,
    }
  }

  let totalRe = 0
  let totalIm = 0
  let totalErr = 0
  let totalSub = 0
  let totalEval = 0
  let converged = true
  let nearSingularity = false
  let singularityPoint: Complex | null = null
  const warnings: string[] = []

  // Check if any known pole/singularity lies dangerously close to the contour
  const segTol =
    contour.kind === "circle"
      ? Math.max(1e-3, contour.radius * 0.025)
      : 0.02
  for (const seg of segs) {
    for (let k = 0; k <= 24; k++) {
      const z = seg.evalPoint(k / 24)
      for (const f of knownFeatures) {
        if (f.kind === "pole" || f.kind === "singularity" || f.kind === "branch") {
          if (cAbs(cSub(z, f.z)) < segTol) {
            nearSingularity = true
            singularityPoint = f.z
          }
        }
      }
    }
  }

  for (const seg of segs) {
    const r = integrateSegmentGK(fn, seg, cfg, isCancelled)
    totalSub += r.subdivisions
    totalEval += r.evaluations
    totalErr += r.error
    if (!r.converged) converged = false
    if (r.nearSingularity) {
      nearSingularity = true
      singularityPoint = singularityPoint ?? r.singularityPoint
    }
    if (Number.isFinite(r.value.re) && Number.isFinite(r.value.im)) {
      totalRe += r.value.re
      totalIm += r.value.im
    } else {
      converged = false
    }
  }

  if (nearSingularity) {
    warnings.push("Singularity or extreme value detected on or near the contour")
  }
  if (!converged) {
    warnings.push("Adaptive quadrature did not converge within tolerance/depth budget")
  }
  if (meta.usesNonHolomorphic) {
    warnings.push("Function is non-holomorphic (Cauchy theorem / residue checks do not apply)")
  }

  // Optional closed-contour analysis (Δarg, winding number, argument principle, residues)
  let deltaArg: number | null = null
  let windingNumber: number | null = null
  let argumentPrincipleNote: string | null = null
  let residueEstimate: Complex | null = null
  let residueComparisonError: number | null = null
  let residueNote: string | null = null

  const isClosed =
    contour.kind === "circle" ||
    (contour.kind === "polygon" && contour.vertices.length >= 3)

  if (isClosed && cfg.computeClosedAnalysis && !isCancelled?.()) {
    // 1. Δarg(f) along contour
    let prevA: number | null = null
    let dArgSum = 0
    let argOk = true
    const perSeg = Math.max(24, Math.ceil(96 / segs.length))
    for (const seg of segs) {
      for (let i = 0; i <= perSeg; i++) {
        const w = fn(seg.evalPoint(i / perSeg))
        if (!cIsFinite(w) || cAbs(w) < 1e-12) {
          argOk = false
          break
        }
        const a = cArg(w)
        if (prevA !== null) {
          let d = a - prevA
          while (d > Math.PI) d -= Math.PI * 2
          while (d <= -Math.PI) d += Math.PI * 2
          if (Math.abs(d) > Math.PI * 0.7) argOk = false
          dArgSum += d
        }
        prevA = a
      }
      if (!argOk) break
    }

    if (argOk && Number.isFinite(dArgSum)) {
      deltaArg = dArgSum
      const wNum = dArgSum / (Math.PI * 2)
      windingNumber = Math.abs(wNum - Math.round(wNum)) < 0.08 ? Math.round(wNum) : wNum
      if (!meta.usesNonHolomorphic && !nearSingularity) {
        const sign = contour.orientation === "cw" ? -1 : 1
        argumentPrincipleNote = `Argument principle: Z − P ≈ ${(windingNumber * sign).toFixed(2)}`
      } else {
        argumentPrincipleNote = "Argument principle requires meromorphic f without poles/zeros on γ"
      }
    }

    // 2. Residue comparison using enclosed classified poles (only when holomorphic & no branch cuts)
    if (
      !meta.usesNonHolomorphic &&
      meta.branchSources.length === 0 &&
      !nearSingularity &&
      converged
    ) {
      const enclosedPoles = knownFeatures.filter(
        (f) => f.kind === "pole" && isPointInsideClosedContour(contour, f.z),
      )
      if (enclosedPoles.length > 0) {
        let sumRes: Complex = { re: 0, im: 0 }
        let okRes = true
        for (const pole of enclosedPoles) {
          const rProbe =
            contour.kind === "circle"
              ? Math.min(0.08, contour.radius * 0.15)
              : 0.06
          const res = estimateLocalResidue(fn, pole.z, rProbe)
          if (!res) {
            okRes = false
            break
          }
          sumRes = cAdd(sumRes, res)
        }
        if (okRes) {
          const orientSign = contour.orientation === "cw" ? -1 : 1
          // 2πi * ΣRes
          residueEstimate = {
            re: -2 * Math.PI * orientSign * sumRes.im,
            im: 2 * Math.PI * orientSign * sumRes.re,
          }
          residueComparisonError = cAbs(
            cSub({ re: totalRe, im: totalIm }, residueEstimate),
          )
          residueNote = `From ${enclosedPoles.length} detected pole(s) inside γ`
        }
      } else if (knownFeatures.length > 0) {
        residueNote = "No detected poles inside γ"
      } else {
        residueNote = "Enable Poles overlay to compare against residue theorem"
      }
    }
  }

  return {
    valid: converged && !nearSingularity,
    converged,
    value:
      converged && Number.isFinite(totalRe) && Number.isFinite(totalIm)
        ? { re: totalRe, im: totalIm }
        : null,
    errorEstimate: Number.isFinite(totalErr) ? totalErr : null,
    subdivisions: totalSub,
    evaluations: totalEval,
    warnings,
    nearSingularity,
    singularityPoint,
    deltaArg,
    windingNumber,
    argumentPrincipleNote,
    residueEstimate,
    residueComparisonError,
    residueNote,
  }
}

export function buildContourStrokesAndArrows(
  contour: ComplexContourItem,
  transform: ViewTransform,
  isSelected: boolean,
): StrokeSegmentInstance[] {
  const strokes: StrokeSegmentInstance[] = []
  const baseColor = hexToRgba(contour.color, isSelected ? 0.98 : 0.78)
  const segs = getContourSegments(contour)
  const halfW = isSelected ? 2.1 : 1.4

  for (const seg of segs) {
    const steps = contour.kind === "circle" ? 48 : 1
    for (let i = 0; i < steps; i++) {
      const p1 = worldToScreen(
        seg.evalPoint(i / steps).re,
        seg.evalPoint(i / steps).im,
        transform,
      )
      const p2 = worldToScreen(
        seg.evalPoint((i + 1) / steps).re,
        seg.evalPoint((i + 1) / steps).im,
        transform,
      )
      strokes.push({
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        halfWidth: halfW,
        color: baseColor,
      })
    }

    // Orientation chevron at midpoint of segment
    const mid = seg.evalPoint(0.5)
    const tang = seg.evalTangent(0.5)
    const scMid = worldToScreen(mid.re, mid.im, transform)
    const sxDir = tang.re * transform.scaleX
    const syDir = -tang.im * transform.scaleY
    const len = Math.hypot(sxDir, syDir)
    if (len > 12) {
      const ux = sxDir / len
      const uy = syDir / len
      const px = -uy
      const py = ux
      const arm = isSelected ? 8.5 : 6.8
      const spread = isSelected ? 5.2 : 4.2
      strokes.push({
        x1: scMid.x,
        y1: scMid.y,
        x2: scMid.x - ux * arm + px * spread,
        y2: scMid.y - uy * arm + py * spread,
        halfWidth: halfW,
        color: baseColor,
      })
      strokes.push({
        x1: scMid.x,
        y1: scMid.y,
        x2: scMid.x - ux * arm - px * spread,
        y2: scMid.y - uy * arm - py * spread,
        halfWidth: halfW,
        color: baseColor,
      })
    }
  }

  return strokes
}

export type ContourHit =
  | { kind: "vertex"; contourId: string; index: number }
  | { kind: "center"; contourId: string }
  | { kind: "radius"; contourId: string }
  | { kind: "body"; contourId: string }

function distToSegmentPx(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const vx = bx - ax
  const vy = by - ay
  const lenSq = vx * vx + vy * vy
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq))
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy))
}

export function hitTestContour(
  contours: ComplexContourItem[],
  sx: number,
  sy: number,
  transform: ViewTransform,
  thresholdPx = 14,
): ContourHit | null {
  // 1. Check draggable handles first (vertex, radius handle, center)
  for (let i = contours.length - 1; i >= 0; i--) {
    const c = contours[i]
    if (!c.visible) continue
    if (c.kind === "circle") {
      const rHandle = worldToScreen(c.center.re + c.radius, c.center.im, transform)
      if (Math.hypot(rHandle.x - sx, rHandle.y - sy) <= thresholdPx) {
        return { kind: "radius", contourId: c.id }
      }
      const centerSc = worldToScreen(c.center.re, c.center.im, transform)
      if (Math.hypot(centerSc.x - sx, centerSc.y - sy) <= thresholdPx) {
        return { kind: "center", contourId: c.id }
      }
    } else {
      for (let v = 0; v < c.vertices.length; v++) {
        const pt = worldToScreen(c.vertices[v].re, c.vertices[v].im, transform)
        if (Math.hypot(pt.x - sx, pt.y - sy) <= thresholdPx) {
          return { kind: "vertex", contourId: c.id, index: v }
        }
      }
    }
  }

  // 2. Check contour bodies/edges for selection or whole-contour translation
  const ptrW = screenToWorld(sx, sy, transform)
  for (let i = contours.length - 1; i >= 0; i--) {
    const c = contours[i]
    if (!c.visible) continue
    if (c.kind === "circle") {
      const distW = Math.hypot(ptrW.x - c.center.re, ptrW.y - c.center.im)
      const distPx = Math.abs(distW - c.radius) * Math.sqrt(transform.scaleX * transform.scaleY)
      if (distPx <= 10) {
        return { kind: "body", contourId: c.id }
      }
    } else if (c.vertices.length >= 2) {
      const count = c.kind === "polygon" ? c.vertices.length : c.vertices.length - 1
      for (let v = 0; v < count; v++) {
        const p1 = worldToScreen(c.vertices[v].re, c.vertices[v].im, transform)
        const p2 = worldToScreen(
          c.vertices[(v + 1) % c.vertices.length].re,
          c.vertices[(v + 1) % c.vertices.length].im,
          transform,
        )
        if (distToSegmentPx(sx, sy, p1.x, p1.y, p2.x, p2.y) <= 9) {
          return { kind: "body", contourId: c.id }
        }
      }
    }
  }

  return null
}

export interface ContourEdgeInsertion {
  contourId: string
  insertIndex: number
  point: Complex
}

/** Inserts a vertex into a polyline or polygon at the given index (no-op for circles). */
export function insertContourVertex(
  contour: ComplexContourItem,
  insertIndex: number,
  point: Complex,
): ComplexContourItem {
  if (contour.kind === "circle") return contour
  const clamped = Math.max(0, Math.min(contour.vertices.length, insertIndex))
  const next = [...contour.vertices]
  next.splice(clamped, 0, point)
  return { ...contour, vertices: next }
}

/** Removes a vertex from a polyline or polygon while preserving minimum valid count (2 for polyline, 3 for polygon). */
export function removeContourVertex(
  contour: ComplexContourItem,
  index: number,
): ComplexContourItem {
  if (contour.kind === "circle") return contour
  const minV = contour.kind === "polygon" ? 3 : 2
  if (contour.vertices.length <= minV) return contour
  if (index < 0 || index >= contour.vertices.length) return contour
  return {
    ...contour,
    vertices: contour.vertices.filter((_, i) => i !== index),
  }
}

/**
 * Finds the closest polyline/polygon edge to a screen point for inserting a new vertex.
 * Prefers the currently selected contour when multiple contours overlap.
 * Ignores clicks right on top of existing endpoints to prevent duplicate zero-length edges.
 */
export function findContourEdgeInsertion(
  contours: ComplexContourItem[],
  sx: number,
  sy: number,
  transform: ViewTransform,
  selectedContourId?: string | null,
  thresholdPx = 14,
  minEndpointDistPx = 6,
): ContourEdgeInsertion | null {
  const ordered: ComplexContourItem[] = []
  if (selectedContourId) {
    const sel = contours.find((c) => c.id === selectedContourId)
    if (sel) ordered.push(sel)
  }
  for (let i = contours.length - 1; i >= 0; i--) {
    const c = contours[i]
    if (c.id !== selectedContourId) ordered.push(c)
  }

  let best: ContourEdgeInsertion | null = null
  let bestDist = thresholdPx

  for (const c of ordered) {
    if (!c.visible || c.kind === "circle" || c.vertices.length < 2) continue
    const count = c.kind === "polygon" ? c.vertices.length : c.vertices.length - 1
    let contourBest: ContourEdgeInsertion | null = null
    let contourBestDist = bestDist

    for (let v = 0; v < count; v++) {
      const a = c.vertices[v]
      const b = c.vertices[(v + 1) % c.vertices.length]
      const p1 = worldToScreen(a.re, a.im, transform)
      const p2 = worldToScreen(b.re, b.im, transform)
      const vx = p2.x - p1.x
      const vy = p2.y - p1.y
      const lenSq = vx * vx + vy * vy
      if (lenSq < 1e-6) continue
      const t = Math.max(0, Math.min(1, ((sx - p1.x) * vx + (sy - p1.y) * vy) / lenSq))
      const projX = p1.x + t * vx
      const projY = p1.y + t * vy
      const dist = Math.hypot(sx - projX, sy - projY)
      if (dist > contourBestDist) continue
      if (
        Math.hypot(projX - p1.x, projY - p1.y) < minEndpointDistPx ||
        Math.hypot(projX - p2.x, projY - p2.y) < minEndpointDistPx
      ) {
        continue
      }
      contourBestDist = dist
      contourBest = {
        contourId: c.id,
        insertIndex: v + 1,
        point: {
          re: a.re + (b.re - a.re) * t,
          im: a.im + (b.im - a.im) * t,
        },
      }
    }

    if (contourBest) {
      best = contourBest
      bestDist = contourBestDist
      if (c.id === selectedContourId) return best
    }
  }

  return best
}

/** Silence unused import warning if tree-shaker checks */
export { evalComplexDerivative }
