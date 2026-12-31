import { formatValue, screenToWorld, worldToScreen } from "./mathEngine"
import {
  hexToRgba,
  type AngleUnit,
  type CircleMarkerInstance,
  type FillTriangleVertex,
  type RGBA,
  type StrokeSegmentInstance,
  type TextCallout,
  type ThemePalette,
  type Vector2DArithmeticKind,
  type Vector2DArithmeticOp,
  type Vector2DItem,
  type Vector2DLineStyle,
  type Vector2DMatrixPreset,
  type Vector2DMatrixTransform,
  type ViewTransform,
  type WorldBounds,
} from "./types"

export const VECTOR_EPS = 1e-9
export const VECTOR_HANDLE_HIT_RADIUS_PX = 12
export const VECTOR_DEFAULT_COLORS = [
  "#2563eb", // cobalt
  "#dc2626", // crimson
  "#059669", // emerald
  "#d97706", // amber
  "#7c3aed", // violet
  "#0891b2", // teal
  "#db2777", // rose
  "#4f46e5", // indigo
]
const VECTOR_DEFAULT_NAMES = ["u", "v", "w", "a", "b", "c", "d", "p", "q", "r"]

export interface Vector2DHandleHit {
  vectorId: string
  part: "tip" | "origin"
  distancePx: number
}

export interface VectorRefOption {
  refId: string
  label: string
  kind: "base" | "arithmetic" | "transform"
  color: string
  ownerVectorId: string
}

export interface ResolvedVectorRef {
  refId: string
  ownerVectorId: string
  kind: "base" | "arithmetic" | "transform"
  label: string
  color: string
  originX: number
  originY: number
  vx: number
  vy: number
  magnitude: number
  angleRad: number | null
  isZero: boolean
  missing: boolean
  cyclic: boolean
  lineStyle: Vector2DLineStyle
  lineWidth: number
}

export interface ResolvedAddSubOperand {
  refId: string
  sign: 1 | -1
  label: string
  color: string
  vx: number
  vy: number
  originX: number
  originY: number
  missing: boolean
  cyclic: boolean
}

export interface ResolvedArithmeticResult {
  opId: string
  ownerVectorId: string
  kind: Vector2DArithmeticKind
  cyclic: boolean
  missingRef: boolean
  // Add/Sub
  sumVx: number
  sumVy: number
  sumMagnitude: number
  sumAngleRad: number | null
  operands: ResolvedAddSubOperand[]
  // Dot & Wedge operands
  a: ResolvedVectorRef | null
  b: ResolvedVectorRef | null
  // Dot
  dot: number | null
  angleBetweenRad: number | null
  projScalar: number | null
  projVx: number | null
  projVy: number | null
  dotDegenerate: boolean
  dotNote: string | null
  // Wedge
  bivector: number | null
  absArea: number | null
  orientation: "positive" | "negative" | "zero"
  wedgeDegenerate: boolean
  wedgeNote: string | null
}

export interface ResolvedTransformTarget {
  srcRefId: string
  outRefId: string
  src: ResolvedVectorRef
  transformedOriginX: number
  transformedOriginY: number
  transformedVx: number
  transformedVy: number
  magnitude: number
  angleRad: number | null
  isZero: boolean
}

export interface ResolvedTransformResult {
  txId: string
  ownerVectorId: string
  det: number
  rank: 0 | 1 | 2
  isSingular: boolean
  basisE1: { x: number; y: number }
  basisE2: { x: number; y: number }
  targets: ResolvedTransformTarget[]
  cyclic: boolean
  note: string | null
}

export interface ResolvedVectorSystem {
  refs: Map<string, ResolvedVectorRef>
  arithmetic: Map<string, ResolvedArithmeticResult>
  transforms: Map<string, ResolvedTransformResult>
  options: VectorRefOption[]
  dependencies: Map<string, string[]>
}

export interface Vector2DScenePrimitives {
  triangles: FillTriangleVertex[]
  strokes: StrokeSegmentInstance[]
  markers: CircleMarkerInstance[]
  labels: TextCallout[]
}

export function vecRefId(vectorId: string): string {
  return `vec:${vectorId}`
}

export function arithRefId(opId: string): string {
  return `arith:${opId}`
}

export function txRefId(txId: string, srcRefId: string): string {
  return `tx:${txId}:${srcRefId}`
}

export function isZeroVector(vx: number, vy: number, eps = VECTOR_EPS): boolean {
  return !Number.isFinite(vx) || !Number.isFinite(vy) || Math.hypot(vx, vy) <= eps
}

export function vectorMagnitude(vx: number, vy: number): number {
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) return 0
  return Math.hypot(vx, vy)
}

export function vectorAngleRad(vx: number, vy: number): number | null {
  if (isZeroVector(vx, vy)) return null
  return Math.atan2(vy, vx)
}

export function formatVectorAngle(
  angleRad: number | null,
  angleUnit: AngleUnit,
  decimals = 1,
): string {
  if (angleRad === null || !Number.isFinite(angleRad)) return "undef"
  if (angleUnit === "deg") {
    return `${((angleRad * 180) / Math.PI).toFixed(decimals)}°`
  }
  return `${angleRad.toFixed(Math.max(2, decimals))} rad`
}

export function vectorLineDashPeriod(style: Vector2DLineStyle): number | undefined {
  if (style === "dashed") return 10
  if (style === "dotted") return 4
  return undefined
}

export function vectorLineSvgDashArray(style: Vector2DLineStyle): string | undefined {
  if (style === "dashed") return "6 4"
  if (style === "dotted") return "2 3"
  return undefined
}

export function matrixDeterminant(
  m00: number,
  m01: number,
  m10: number,
  m11: number,
): number {
  return m00 * m11 - m01 * m10
}

export function matrixRank(
  m00: number,
  m01: number,
  m10: number,
  m11: number,
  eps = 1e-8,
): 0 | 1 | 2 {
  const entries = [m00, m01, m10, m11]
  if (entries.some((v) => !Number.isFinite(v))) return 0
  const maxAbs = Math.max(
    Math.abs(m00),
    Math.abs(m01),
    Math.abs(m10),
    Math.abs(m11),
  )
  if (maxAbs <= eps) return 0
  const det = matrixDeterminant(m00, m01, m10, m11)
  if (Math.abs(det) <= eps * maxAbs * maxAbs) return 1
  return 2
}

export function applyMatrix2x2(
  m00: number,
  m01: number,
  m10: number,
  m11: number,
  x: number,
  y: number,
): { x: number; y: number } {
  return {
    x: m00 * x + m01 * y,
    y: m10 * x + m11 * y,
  }
}

export function computeMatrixFromPreset(
  preset: Vector2DMatrixPreset,
  params: {
    angleRad: number
    scaleX: number
    scaleY: number
    shearX: number
    shearY: number
    reflectionAxis: "x" | "y" | "line"
    projectionAxis: "x" | "y" | "line"
  },
): { m00: number; m01: number; m10: number; m11: number } {
  const c = Math.cos(params.angleRad)
  const s = Math.sin(params.angleRad)
  const c2 = Math.cos(2 * params.angleRad)
  const s2 = Math.sin(2 * params.angleRad)
  switch (preset) {
    case "rotation":
      return { m00: c, m01: -s, m10: s, m11: c }
    case "scale":
      return { m00: params.scaleX, m01: 0, m10: 0, m11: params.scaleY }
    case "reflection":
      if (params.reflectionAxis === "x") {
        return { m00: 1, m01: 0, m10: 0, m11: -1 }
      }
      if (params.reflectionAxis === "y") {
        return { m00: -1, m01: 0, m10: 0, m11: 1 }
      }
      return { m00: c2, m01: s2, m10: s2, m11: -c2 }
    case "shear":
      return { m00: 1, m01: params.shearX, m10: params.shearY, m11: 1 }
    case "projection":
      if (params.projectionAxis === "x") {
        return { m00: 1, m01: 0, m10: 0, m11: 0 }
      }
      if (params.projectionAxis === "y") {
        return { m00: 0, m01: 0, m10: 0, m11: 1 }
      }
      return { m00: c * c, m01: s * c, m10: s * c, m11: s * s }
    default:
      return { m00: 1, m01: 0, m10: 0, m11: 1 }
  }
}

export function makeDefaultVector2DItem(
  id: string,
  existingCount = 0,
): Vector2DItem {
  const name =
    existingCount < VECTOR_DEFAULT_NAMES.length
      ? VECTOR_DEFAULT_NAMES[existingCount]
      : `v${existingCount + 1}`
  const presetComponents: Array<[number, number]> = [
    [3, 1.5],
    [1.5, 3],
    [-2, 2.5],
    [2.5, -1.5],
  ]
  const [vx, vy] = presetComponents[existingCount % presetComponents.length]
  return {
    id,
    kind: "vector",
    name,
    originX: 0,
    originY: 0,
    vx,
    vy,
    color: VECTOR_DEFAULT_COLORS[existingCount % VECTOR_DEFAULT_COLORS.length],
    visible: true,
    lineWidth: 2.25,
    showCoords: false,
    showMagnitude: false,
    showDirection: false,
    components: {
      enabled: false,
      showArrows: true,
      showGuides: true,
      showLabels: true,
      projectToAxes: false,
    },
    arithmetic: [],
    transformations: [],
  }
}

export function makeDefaultVectorArithmeticOp(
  id: string,
  kind: Vector2DArithmeticKind,
  ownerRefId: string,
  partnerRefId: string,
  colorIndex = 2,
): Vector2DArithmeticOp {
  return {
    id,
    kind,
    label:
      kind === "addsub" ? "sum" : kind === "dot" ? "dot" : "wedge",
    visible: true,
    color: VECTOR_DEFAULT_COLORS[(colorIndex + 2) % VECTOR_DEFAULT_COLORS.length],
    lineStyle: "solid",
    lineWidth: 2.25,
    operands: partnerRefId
      ? [
          { refId: ownerRefId, sign: 1 },
          { refId: partnerRefId, sign: 1 },
        ]
      : [{ refId: ownerRefId, sign: 1 }],
    construction: "head-to-tail",
    showOperands: true,
    showGuides: true,
    showResultant: true,
    showResultantReadout: true,
    resultOriginX: 0,
    resultOriginY: 0,
    firstRefId: ownerRefId,
    secondRefId: partnerRefId || ownerRefId,
    commonOrigin: true,
    commonOriginX: 0,
    commonOriginY: 0,
    showAngleArc: true,
    showProjection: true,
    projectionDirection: "a-on-b",
    showProjectionGuide: true,
    showProjectionLength: true,
    showParallelogram: true,
    showOrientation: true,
    showAbsArea: false,
  }
}

export function makeDefaultVectorMatrixTransform(
  id: string,
  ownerRefId: string,
  colorIndex = 3,
): Vector2DMatrixTransform {
  const angleRad = Math.PI / 4
  const mat = computeMatrixFromPreset("rotation", {
    angleRad,
    scaleX: 1.5,
    scaleY: 0.8,
    shearX: 0.6,
    shearY: 0,
    reflectionAxis: "x",
    projectionAxis: "x",
  })
  return {
    id,
    label: "A",
    visible: true,
    ...mat,
    preset: "rotation",
    angleRad,
    scaleX: 1.5,
    scaleY: 0.8,
    shearX: 0.6,
    shearY: 0,
    reflectionAxis: "x",
    projectionAxis: "x",
    targetRefIds: [ownerRefId],
    transformOrigin: false,
    showOriginal: true,
    showTransformed: true,
    showBasis: false,
    showGrid: false,
    color: VECTOR_DEFAULT_COLORS[(colorIndex + 4) % VECTOR_DEFAULT_COLORS.length],
    lineStyle: "dashed",
    lineWidth: 2.25,
  }
}

/**
 * Checks whether adding a dependency edge `nodeRefId -> candidateRefId` would
 * create a cycle in the resolved vector DAG.
 */
export function wouldCreateVectorCycle(
  dependencies: Map<string, string[]>,
  nodeRefId: string,
  candidateRefId: string,
): boolean {
  if (!nodeRefId || !candidateRefId) return false
  if (nodeRefId === candidateRefId) return true
  const visited = new Set<string>()
  const stack = [candidateRefId]
  while (stack.length > 0) {
    const cur = stack.pop()!
    if (cur === nodeRefId) return true
    if (visited.has(cur)) continue
    visited.add(cur)
    const deps = dependencies.get(cur)
    if (deps) {
      for (const d of deps) stack.push(d)
    }
  }
  return false
}

export function getSelectableVectorRefs(
  system: ResolvedVectorSystem,
  excludeNodeRefId?: string,
): VectorRefOption[] {
  if (!excludeNodeRefId) return system.options
  return system.options.filter(
    (opt) => !wouldCreateVectorCycle(system.dependencies, excludeNodeRefId, opt.refId),
  )
}

function makeMissingRef(refId: string, ownerVectorId: string, label = "missing"): ResolvedVectorRef {
  return {
    refId,
    ownerVectorId,
    kind: "base",
    label,
    color: "#9ca3af",
    originX: 0,
    originY: 0,
    vx: 0,
    vy: 0,
    magnitude: 0,
    angleRad: null,
    isZero: true,
    missing: true,
    cyclic: false,
    lineStyle: "dotted",
    lineWidth: 1.5,
  }
}

/**
 * Resolves all base vectors, arithmetic operations, and 2x2 matrix transforms
 * into a cycle-safe memoized DAG. World-space math only.
 */
export function resolveVectorSystem(vectors: Vector2DItem[]): ResolvedVectorSystem {
  const refs = new Map<string, ResolvedVectorRef>()
  const arithmetic = new Map<string, ResolvedArithmeticResult>()
  const transforms = new Map<string, ResolvedTransformResult>()
  const options: VectorRefOption[] = []
  const dependencies = new Map<string, string[]>()

  type NodeMeta =
    | { kind: "base"; vec: Vector2DItem }
    | { kind: "arith"; vec: Vector2DItem; op: Vector2DArithmeticOp }
    | {
        kind: "txTarget"
        vec: Vector2DItem
        tx: Vector2DMatrixTransform
        srcRefId: string
      }

  const registry = new Map<string, NodeMeta>()

  for (const vec of vectors) {
    const id = vecRefId(vec.id)
    registry.set(id, { kind: "base", vec })
    dependencies.set(id, [])
    options.push({
      refId: id,
      label: vec.name,
      kind: "base",
      color: vec.color,
      ownerVectorId: vec.id,
    })

    for (const op of vec.arithmetic ?? []) {
      if (op.kind === "addsub") {
        const outId = arithRefId(op.id)
        registry.set(outId, { kind: "arith", vec, op })
        dependencies.set(
          outId,
          (op.operands ?? []).map((o) => o.refId),
        )
        const opLabel = op.label.trim() || `${vec.name} sum`
        options.push({
          refId: outId,
          label: opLabel,
          kind: "arithmetic",
          color: op.color,
          ownerVectorId: vec.id,
        })
      }
    }

    for (const tx of vec.transformations ?? []) {
      const txLabel = tx.label.trim() || "A"
      const targetIds =
        tx.targetRefIds && tx.targetRefIds.length > 0
          ? tx.targetRefIds
          : [vecRefId(vec.id)]
      for (const srcId of targetIds) {
        const outId = txRefId(tx.id, srcId)
        registry.set(outId, { kind: "txTarget", vec, tx, srcRefId: srcId })
        dependencies.set(outId, [srcId])
        const srcOwner = vectors.find((v) => vecRefId(v.id) === srcId)
        const srcName = srcOwner ? srcOwner.name : "v"
        options.push({
          refId: outId,
          label: `${txLabel}(${srcName})`,
          kind: "transform",
          color: tx.color,
          ownerVectorId: vec.id,
        })
      }
    }
  }

  const labelById = new Map(options.map((o) => [o.refId, o.label]))
  // Update transformed labels once all options exist (so chained tx names read cleanly)
  for (const opt of options) {
    if (opt.kind === "transform") {
      const meta = registry.get(opt.refId)
      if (meta && meta.kind === "txTarget") {
        const srcLabel = labelById.get(meta.srcRefId) ?? "?"
        const txLabel = meta.tx.label.trim() || "A"
        opt.label = `${txLabel}(${srcLabel})`
        labelById.set(opt.refId, opt.label)
      }
    }
  }

  const visiting = new Set<string>()

  const resolveRef = (refId: string): ResolvedVectorRef => {
    const cached = refs.get(refId)
    if (cached) return cached
    const meta = registry.get(refId)
    if (!meta) {
      return makeMissingRef(refId, "", "missing")
    }
    if (visiting.has(refId)) {
      return {
        ...makeMissingRef(refId, meta.vec.id, labelById.get(refId) ?? "cycle"),
        cyclic: true,
      }
    }
    visiting.add(refId)
    let resolved: ResolvedVectorRef
    if (meta.kind === "base") {
      const vx = Number.isFinite(meta.vec.vx) ? meta.vec.vx : 0
      const vy = Number.isFinite(meta.vec.vy) ? meta.vec.vy : 0
      const originX = Number.isFinite(meta.vec.originX) ? meta.vec.originX : 0
      const originY = Number.isFinite(meta.vec.originY) ? meta.vec.originY : 0
      resolved = {
        refId,
        ownerVectorId: meta.vec.id,
        kind: "base",
        label: meta.vec.name,
        color: meta.vec.color,
        originX,
        originY,
        vx,
        vy,
        magnitude: vectorMagnitude(vx, vy),
        angleRad: vectorAngleRad(vx, vy),
        isZero: isZeroVector(vx, vy),
        missing: false,
        cyclic: false,
        lineStyle: "solid",
        lineWidth: meta.vec.lineWidth,
      }
    } else if (meta.kind === "arith") {
      const op = meta.op
      let sumVx = 0
      let sumVy = 0
      let cyclic = false
      let missing = false
      for (const oper of op.operands ?? []) {
        const r = resolveRef(oper.refId)
        if (r.cyclic) {
          cyclic = true
          continue
        }
        if (r.missing) {
          missing = true
          continue
        }
        sumVx += oper.sign * r.vx
        sumVy += oper.sign * r.vy
      }
      resolved = {
        refId,
        ownerVectorId: meta.vec.id,
        kind: "arithmetic",
        label: labelById.get(refId) ?? (op.label.trim() || "sum"),
        color: op.color,
        originX: Number.isFinite(op.resultOriginX) ? op.resultOriginX : 0,
        originY: Number.isFinite(op.resultOriginY) ? op.resultOriginY : 0,
        vx: sumVx,
        vy: sumVy,
        magnitude: vectorMagnitude(sumVx, sumVy),
        angleRad: vectorAngleRad(sumVx, sumVy),
        isZero: isZeroVector(sumVx, sumVy),
        missing: missing && op.operands.length === 0,
        cyclic,
        lineStyle: op.lineStyle,
        lineWidth: op.lineWidth,
      }
    } else {
      const tx = meta.tx
      const src = resolveRef(meta.srcRefId)
      const m00 = Number.isFinite(tx.m00) ? tx.m00 : 0
      const m01 = Number.isFinite(tx.m01) ? tx.m01 : 0
      const m10 = Number.isFinite(tx.m10) ? tx.m10 : 0
      const m11 = Number.isFinite(tx.m11) ? tx.m11 : 0
      const tv = applyMatrix2x2(m00, m01, m10, m11, src.vx, src.vy)
      const to = tx.transformOrigin
        ? applyMatrix2x2(m00, m01, m10, m11, src.originX, src.originY)
        : { x: src.originX, y: src.originY }
      resolved = {
        refId,
        ownerVectorId: meta.vec.id,
        kind: "transform",
        label: labelById.get(refId) ?? `${tx.label || "A"}(${src.label})`,
        color: tx.color,
        originX: to.x,
        originY: to.y,
        vx: tv.x,
        vy: tv.y,
        magnitude: vectorMagnitude(tv.x, tv.y),
        angleRad: vectorAngleRad(tv.x, tv.y),
        isZero: isZeroVector(tv.x, tv.y),
        missing: src.missing,
        cyclic: src.cyclic,
        lineStyle: tx.lineStyle,
        lineWidth: tx.lineWidth,
      }
    }
    visiting.delete(refId)
    refs.set(refId, resolved)
    return resolved
  }

  for (const id of registry.keys()) {
    resolveRef(id)
  }

  // Compute detailed arithmetic results
  for (const vec of vectors) {
    for (const op of vec.arithmetic ?? []) {
      if (op.kind === "addsub") {
        let sumVx = 0
        let sumVy = 0
        let cyclic = false
        let missingCount = 0
        const operands: ResolvedAddSubOperand[] = (op.operands ?? []).map((oper) => {
          const r = resolveRef(oper.refId)
          if (r.cyclic) cyclic = true
          else if (r.missing) missingCount++
          else {
            sumVx += oper.sign * r.vx
            sumVy += oper.sign * r.vy
          }
          return {
            refId: oper.refId,
            sign: oper.sign,
            label: r.label,
            color: r.color,
            vx: r.vx,
            vy: r.vy,
            originX: r.originX,
            originY: r.originY,
            missing: r.missing,
            cyclic: r.cyclic,
          }
        })
        arithmetic.set(op.id, {
          opId: op.id,
          ownerVectorId: vec.id,
          kind: "addsub",
          cyclic,
          missingRef: missingCount > 0,
          sumVx,
          sumVy,
          sumMagnitude: vectorMagnitude(sumVx, sumVy),
          sumAngleRad: vectorAngleRad(sumVx, sumVy),
          operands,
          a: null,
          b: null,
          dot: null,
          angleBetweenRad: null,
          projScalar: null,
          projVx: null,
          projVy: null,
          dotDegenerate: false,
          dotNote: null,
          bivector: null,
          absArea: null,
          orientation: "zero",
          wedgeDegenerate: false,
          wedgeNote: null,
        })
      } else if (op.kind === "dot") {
        const a = resolveRef(op.firstRefId || vecRefId(vec.id))
        const b = resolveRef(op.secondRefId || vecRefId(vec.id))
        const cyclic = a.cyclic || b.cyclic
        const missingRef = a.missing || b.missing
        const dot = missingRef || cyclic ? null : a.vx * b.vx + a.vy * b.vy
        const zeroA = a.isZero
        const zeroB = b.isZero
        const denom = a.magnitude * b.magnitude
        let angleBetweenRad: number | null = null
        let dotNote: string | null = null
        if (cyclic) dotNote = "Skipped to avoid circular dependency"
        else if (missingRef) dotNote = "Select two valid vectors"
        else if (zeroA || zeroB) dotNote = "Angle and projection undefined for zero vector"
        else if (dot !== null && denom > VECTOR_EPS) {
          const cosVal = Math.max(-1, Math.min(1, dot / denom))
          angleBetweenRad = Math.acos(cosVal)
        }

        let projScalar: number | null = null
        let projVx: number | null = null
        let projVy: number | null = null
        if (!cyclic && !missingRef && dot !== null) {
          if (op.projectionDirection === "a-on-b") {
            if (!zeroB) {
              projScalar = dot / b.magnitude
              const factor = dot / (b.magnitude * b.magnitude)
              projVx = factor * b.vx
              projVy = factor * b.vy
            }
          } else if (!zeroA) {
            projScalar = dot / a.magnitude
            const factor = dot / (a.magnitude * a.magnitude)
            projVx = factor * a.vx
            projVy = factor * a.vy
          }
        }

        arithmetic.set(op.id, {
          opId: op.id,
          ownerVectorId: vec.id,
          kind: "dot",
          cyclic,
          missingRef,
          sumVx: 0,
          sumVy: 0,
          sumMagnitude: 0,
          sumAngleRad: null,
          operands: [],
          a,
          b,
          dot,
          angleBetweenRad,
          projScalar,
          projVx,
          projVy,
          dotDegenerate: zeroA || zeroB || missingRef || cyclic,
          dotNote,
          bivector: null,
          absArea: null,
          orientation: "zero",
          wedgeDegenerate: false,
          wedgeNote: null,
        })
      } else {
        const a = resolveRef(op.firstRefId || vecRefId(vec.id))
        const b = resolveRef(op.secondRefId || vecRefId(vec.id))
        const cyclic = a.cyclic || b.cyclic
        const missingRef = a.missing || b.missing
        const bivector = missingRef || cyclic ? null : a.vx * b.vy - a.vy * b.vx
        const absArea = bivector === null ? null : Math.abs(bivector)
        const areaTol = Math.max(VECTOR_EPS, 1e-8 * Math.max(1, a.magnitude * b.magnitude))
        let orientation: "positive" | "negative" | "zero" = "zero"
        let wedgeDegenerate = false
        let wedgeNote: string | null = null
        if (cyclic) {
          wedgeDegenerate = true
          wedgeNote = "Skipped to avoid circular dependency"
        } else if (missingRef) {
          wedgeDegenerate = true
          wedgeNote = "Select two valid vectors"
        } else if (a.isZero || b.isZero) {
          wedgeDegenerate = true
          orientation = "zero"
          wedgeNote = "Degenerate: zero vector (area = 0)"
        } else if (bivector !== null && Math.abs(bivector) <= areaTol) {
          wedgeDegenerate = true
          orientation = "zero"
          const dot = a.vx * b.vx + a.vy * b.vy
          wedgeNote =
            dot >= 0
              ? "Degenerate: parallel vectors (area = 0)"
              : "Degenerate: antiparallel vectors (area = 0)"
        } else if (bivector !== null) {
          orientation = bivector > 0 ? "positive" : "negative"
        }

        arithmetic.set(op.id, {
          opId: op.id,
          ownerVectorId: vec.id,
          kind: "wedge",
          cyclic,
          missingRef,
          sumVx: 0,
          sumVy: 0,
          sumMagnitude: 0,
          sumAngleRad: null,
          operands: [],
          a,
          b,
          dot: null,
          angleBetweenRad: null,
          projScalar: null,
          projVx: null,
          projVy: null,
          dotDegenerate: false,
          dotNote: null,
          bivector,
          absArea,
          orientation,
          wedgeDegenerate,
          wedgeNote,
        })
      }
    }

    for (const tx of vec.transformations ?? []) {
      const m00 = Number.isFinite(tx.m00) ? tx.m00 : 0
      const m01 = Number.isFinite(tx.m01) ? tx.m01 : 0
      const m10 = Number.isFinite(tx.m10) ? tx.m10 : 0
      const m11 = Number.isFinite(tx.m11) ? tx.m11 : 0
      const det = matrixDeterminant(m00, m01, m10, m11)
      const rank = matrixRank(m00, m01, m10, m11)
      const isSingular = rank < 2
      const targetIds =
        tx.targetRefIds && tx.targetRefIds.length > 0
          ? tx.targetRefIds
          : [vecRefId(vec.id)]
      let cyclic = false
      const targets: ResolvedTransformTarget[] = []
      for (const srcId of targetIds) {
        const outId = txRefId(tx.id, srcId)
        const src = resolveRef(srcId)
        const out = resolveRef(outId)
        if (src.cyclic || out.cyclic) cyclic = true
        targets.push({
          srcRefId: srcId,
          outRefId: outId,
          src,
          transformedOriginX: out.originX,
          transformedOriginY: out.originY,
          transformedVx: out.vx,
          transformedVy: out.vy,
          magnitude: out.magnitude,
          angleRad: out.angleRad,
          isZero: out.isZero,
        })
      }
      const note = cyclic
        ? "Cyclic target reference detected"
        : rank === 0
          ? "Zero matrix: collapses all vectors to (0, 0)"
          : rank === 1
            ? "Singular matrix (det = 0): collapses plane onto a line"
            : null
      transforms.set(tx.id, {
        txId: tx.id,
        ownerVectorId: vec.id,
        det,
        rank,
        isSingular,
        basisE1: { x: m00, y: m10 },
        basisE2: { x: m01, y: m11 },
        targets,
        cyclic,
        note,
      })
    }
  }

  return { refs, arithmetic, transforms, options, dependencies }
}

/**
 * Hit-tests visible base vector tips (priority) and origins in screen pixels.
 * Exact under panning, zooming, and nonuniform axis scaling.
 */
export function hitTestVectorHandle(
  screenX: number,
  screenY: number,
  vectors: Vector2DItem[],
  transform: ViewTransform,
  hitRadiusPx = VECTOR_HANDLE_HIT_RADIUS_PX,
): Vector2DHandleHit | null {
  let bestTip: Vector2DHandleHit | null = null
  let bestOrigin: Vector2DHandleHit | null = null

  for (let i = vectors.length - 1; i >= 0; i--) {
    const v = vectors[i]
    if (!v.visible) continue
    const tipScreen = worldToScreen(v.originX + v.vx, v.originY + v.vy, transform)
    const tipDist = Math.hypot(screenX - tipScreen.x, screenY - tipScreen.y)
    if (tipDist <= hitRadiusPx && (!bestTip || tipDist < bestTip.distancePx)) {
      bestTip = { vectorId: v.id, part: "tip", distancePx: tipDist }
    }

    const origScreen = worldToScreen(v.originX, v.originY, transform)
    const origDist = Math.hypot(screenX - origScreen.x, screenY - origScreen.y)
    if (origDist <= hitRadiusPx && (!bestOrigin || origDist < bestOrigin.distancePx)) {
      bestOrigin = { vectorId: v.id, part: "origin", distancePx: origDist }
    }
  }

  return bestTip ?? bestOrigin
}

function pushScreenArrow(
  strokes: StrokeSegmentInstance[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  halfWidth: number,
  color: RGBA,
  transform: ViewTransform,
  options?: {
    dashPeriod?: number
    headLenPx?: number
    headHalfWidthPx?: number
  },
) {
  const s1 = worldToScreen(x1, y1, transform)
  const s2 = worldToScreen(x2, y2, transform)
  const dxPx = s2.x - s1.x
  const dyPx = s2.y - s1.y
  const lenPx = Math.hypot(dxPx, dyPx)
  if (lenPx < 0.75) return

  strokes.push({
    x1,
    y1,
    x2,
    y2,
    halfWidth,
    color,
    dashPeriod: options?.dashPeriod,
  })

  const headLenPx = Math.min(options?.headLenPx ?? 10.5, lenPx * 0.52)
  const headHalfWidthPx = options?.headHalfWidthPx ?? headLenPx * 0.44
  if (headLenPx < 2.5) return

  const ux = dxPx / lenPx
  const uy = dyPx / lenPx
  const px = -uy
  const py = ux
  const baseX = s2.x - ux * headLenPx
  const baseY = s2.y - uy * headLenPx
  const w1 = screenToWorld(baseX + px * headHalfWidthPx, baseY + py * headHalfWidthPx, transform)
  const w2 = screenToWorld(baseX - px * headHalfWidthPx, baseY - py * headHalfWidthPx, transform)
  const wingHw = Math.max(0.85, halfWidth * 0.92)
  strokes.push({ x1: w1.x, y1: w1.y, x2, y2, halfWidth: wingHw, color })
  strokes.push({ x1: w2.x, y1: w2.y, x2, y2, halfWidth: wingHw, color })
}

function pushScreenArc(
  strokes: StrokeSegmentInstance[],
  cx: number,
  cy: number,
  aStartX: number,
  aStartY: number,
  aEndX: number,
  aEndY: number,
  radiusPx: number,
  halfWidth: number,
  color: RGBA,
  transform: ViewTransform,
  withArrowHead = false,
) {
  const cS = worldToScreen(cx, cy, transform)
  const sA = worldToScreen(cx + aStartX, cy + aStartY, transform)
  const sB = worldToScreen(cx + aEndX, cy + aEndY, transform)
  const angA = Math.atan2(sA.y - cS.y, sA.x - cS.x)
  const angB = Math.atan2(sB.y - cS.y, sB.x - cS.x)
  let delta = angB - angA
  while (delta > Math.PI) delta -= 2 * Math.PI
  while (delta < -Math.PI) delta += 2 * Math.PI
  if (Math.abs(delta) < 0.02) return

  const steps = Math.max(10, Math.min(36, Math.ceil((Math.abs(delta) * radiusPx) / 4)))
  let prev = screenToWorld(
    cS.x + Math.cos(angA) * radiusPx,
    cS.y + Math.sin(angA) * radiusPx,
    transform,
  )
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const ang = angA + delta * t
    const cur = screenToWorld(
      cS.x + Math.cos(ang) * radiusPx,
      cS.y + Math.sin(ang) * radiusPx,
      transform,
    )
    if (withArrowHead && i === steps) {
      pushScreenArrow(strokes, prev.x, prev.y, cur.x, cur.y, halfWidth, color, transform, {
        headLenPx: 7.5,
        headHalfWidthPx: 3.3,
      })
    } else {
      strokes.push({ x1: prev.x, y1: prev.y, x2: cur.x, y2: cur.y, halfWidth, color })
    }
    prev = cur
  }
}

function pushQuadTriangles(
  triangles: FillTriangleVertex[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  color: RGBA,
  sign: 1 | -1 = 1,
) {
  triangles.push(
    { x: x0, y: y0, sign, color },
    { x: x1, y: y1, sign, color },
    { x: x2, y: y2, sign, color },
    { x: x0, y: y0, sign, color },
    { x: x2, y: y2, sign, color },
    { x: x3, y: y3, sign, color },
  )
}

function pushRightAngleMarker(
  strokes: StrokeSegmentInstance[],
  cornerX: number,
  cornerY: number,
  dir1X: number,
  dir1Y: number,
  dir2X: number,
  dir2Y: number,
  sizePx: number,
  color: RGBA,
  transform: ViewTransform,
) {
  const cS = worldToScreen(cornerX, cornerY, transform)
  const s1 = worldToScreen(cornerX + dir1X, cornerY + dir1Y, transform)
  const s2 = worldToScreen(cornerX + dir2X, cornerY + dir2Y, transform)
  const d1x = s1.x - cS.x
  const d1y = s1.y - cS.y
  const l1 = Math.hypot(d1x, d1y)
  const d2x = s2.x - cS.x
  const d2y = s2.y - cS.y
  const l2 = Math.hypot(d2x, d2y)
  if (l1 < 1e-4 || l2 < 1e-4) return
  const u1x = (d1x / l1) * sizePx
  const u1y = (d1y / l1) * sizePx
  const u2x = (d2x / l2) * sizePx
  const u2y = (d2y / l2) * sizePx
  const p1 = screenToWorld(cS.x + u1x, cS.y + u1y, transform)
  const p2 = screenToWorld(cS.x + u1x + u2x, cS.y + u1y + u2y, transform)
  const p3 = screenToWorld(cS.x + u2x, cS.y + u2y, transform)
  strokes.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, halfWidth: 0.75, color })
  strokes.push({ x1: p2.x, y1: p2.y, x2: p3.x, y2: p3.y, halfWidth: 0.75, color })
}

function offsetWorldLabelPos(
  wx: number,
  wy: number,
  dxPx: number,
  dyPx: number,
  transform: ViewTransform,
): { x: number; y: number } {
  const s = worldToScreen(wx, wy, transform)
  return screenToWorld(s.x + dxPx, s.y + dyPx, transform)
}

function pushTransformedGrid(
  strokes: StrokeSegmentInstance[],
  m00: number,
  m01: number,
  m10: number,
  m11: number,
  bounds: WorldBounds,
  color: RGBA,
) {
  const maxExtent = Math.max(
    Math.abs(bounds.xMin),
    Math.abs(bounds.xMax),
    Math.abs(bounds.yMin),
    Math.abs(bounds.yMax),
    4,
  )
  const rank = matrixRank(m00, m01, m10, m11)
  if (rank === 0) return

  const det = matrixDeterminant(m00, m01, m10, m11)
  const invNorm =
    Math.abs(det) > 1e-6
      ? Math.max(
          Math.hypot(m11 / det, -m10 / det),
          Math.hypot(-m01 / det, m00 / det),
        )
      : 1.5
  const gridRange = Math.max(4, Math.min(18, Math.ceil(maxExtent * Math.min(invNorm, 2.5))))
  const step = gridRange > 10 ? 2 : 1
  const lineAlpha: RGBA = [color[0], color[1], color[2], color[3] * 0.28]

  for (let k = -gridRange; k <= gridRange; k += step) {
    const a1 = applyMatrix2x2(m00, m01, m10, m11, k, -gridRange)
    const a2 = applyMatrix2x2(m00, m01, m10, m11, k, gridRange)
    strokes.push({
      x1: a1.x,
      y1: a1.y,
      x2: a2.x,
      y2: a2.y,
      halfWidth: k === 0 ? 1.1 : 0.6,
      color: k === 0 ? [color[0], color[1], color[2], color[3] * 0.6] : lineAlpha,
    })

    const b1 = applyMatrix2x2(m00, m01, m10, m11, -gridRange, k)
    const b2 = applyMatrix2x2(m00, m01, m10, m11, gridRange, k)
    strokes.push({
      x1: b1.x,
      y1: b1.y,
      x2: b2.x,
      y2: b2.y,
      halfWidth: k === 0 ? 1.1 : 0.6,
      color: k === 0 ? [color[0], color[1], color[2], color[3] * 0.6] : lineAlpha,
    })
  }
}

export function formatVectorReadout(
  name: string,
  vx: number,
  vy: number,
  originX: number,
  originY: number,
  options: {
    showCoords: boolean
    showMagnitude: boolean
    showDirection: boolean
    angleUnit: AngleUnit
  },
): string {
  const parts: string[] = [name]
  if (options.showCoords) {
    const base = `(${formatValue(vx, 2)}, ${formatValue(vy, 2)})`
    const moved = Math.abs(originX) > VECTOR_EPS || Math.abs(originY) > VECTOR_EPS
    parts.push(moved ? `${base} @ (${formatValue(originX, 2)}, ${formatValue(originY, 2)})` : base)
  }
  if (options.showMagnitude) {
    parts.push(`|${name}|=${formatValue(vectorMagnitude(vx, vy), 2)}`)
  }
  if (options.showDirection) {
    parts.push(`θ=${formatVectorAngle(vectorAngleRad(vx, vy), options.angleUnit)}`)
  }
  return parts.join(" ")
}

/**
 * Generates backend-agnostic render primitives shared identically between the
 * GPU (WebGPU/WebGL2) and SVG 2D plotting renderers.
 */
export function buildVector2DScenePrimitives(params: {
  vectors: Vector2DItem[]
  resolved: ResolvedVectorSystem
  transform: ViewTransform
  bounds: WorldBounds
  theme: ThemePalette
  angleUnit: AngleUnit
  hoveredHandle?: Vector2DHandleHit | null
  activeHandle?: Vector2DHandleHit | null
}): Vector2DScenePrimitives {
  const { vectors, resolved, transform, bounds, theme, angleUnit, hoveredHandle, activeHandle } =
    params
  const triangles: FillTriangleVertex[] = []
  const strokes: StrokeSegmentInstance[] = []
  const markers: CircleMarkerInstance[] = []
  const labels: TextCallout[] = []
  const bg = theme.labelBg
  const subtleBg: RGBA = [bg[0], bg[1], bg[2], Math.min(0.92, bg[3] * 0.96)]

  // Layer 1: Transformed grids & wedge parallelograms (behind arrows)
  for (const vec of vectors) {
    if (!vec.visible) continue
    for (const tx of vec.transformations ?? []) {
      if (!tx.visible || !tx.showGrid) continue
      const txCol = hexToRgba(tx.color, 1)
      pushTransformedGrid(strokes, tx.m00, tx.m01, tx.m10, tx.m11, bounds, txCol)
    }

    for (const op of vec.arithmetic ?? []) {
      if (!op.visible || op.kind !== "wedge") continue
      const res = resolved.arithmetic.get(op.id)
      if (!res || !res.a || !res.b || res.cyclic || res.missingRef) continue
      const ax = res.a.vx
      const ay = res.a.vy
      const bx = res.b.vx
      const by = res.b.vy
      const ox = op.commonOrigin ? op.commonOriginX : res.a.originX
      const oy = op.commonOrigin ? op.commonOriginY : res.a.originY
      const col = hexToRgba(op.color, 1)
      if (op.showParallelogram && !res.wedgeDegenerate) {
        const fillAlpha = res.orientation === "negative" ? 0.16 : 0.14
        const fillCol: RGBA = [col[0], col[1], col[2], fillAlpha]
        pushQuadTriangles(
          triangles,
          ox,
          oy,
          ox + ax,
          oy + ay,
          ox + ax + bx,
          oy + ay + by,
          ox + bx,
          oy + by,
          fillCol,
          res.orientation === "negative" ? -1 : 1,
        )
        const edgeCol: RGBA = [col[0], col[1], col[2], 0.55]
        strokes.push(
          { x1: ox + ax, y1: oy + ay, x2: ox + ax + bx, y2: oy + ay + by, halfWidth: 0.75, color: edgeCol, dashPeriod: 6 },
          { x1: ox + bx, y1: oy + by, x2: ox + ax + bx, y2: oy + ay + by, halfWidth: 0.75, color: edgeCol, dashPeriod: 6 },
        )
      }
      if (op.commonOrigin) {
        const aCol = hexToRgba(res.a.color, 0.9)
        const bCol = hexToRgba(res.b.color, 0.9)
        pushScreenArrow(strokes, ox, oy, ox + ax, oy + ay, 1.5, aCol, transform)
        pushScreenArrow(strokes, ox, oy, ox + bx, oy + by, 1.5, bCol, transform)
      }
      if (op.showOrientation && !res.wedgeDegenerate && res.bivector !== null) {
        const cx = ox + (ax + bx) * 0.5
        const cy = oy + (ay + by) * 0.5
        // Draw curved arc showing orientation direction (CCW positive, CW negative)
        const startX = res.orientation === "positive" ? 1 : -1
        const endX = res.orientation === "positive" ? -0.4 : 0.4
        pushScreenArc(
          strokes,
          cx,
          cy,
          startX * 0.5,
          0.35,
          endX * 0.5,
          0.35,
          14,
          1.0,
          col,
          transform,
          true,
        )
        const areaText = op.showAbsArea
          ? `|${res.a.label}∧${res.b.label}|=${formatValue(res.absArea ?? 0, 2)} (${formatValue(res.bivector, 2)} e₁∧e₂)`
          : `${formatValue(res.bivector, 2)} e₁∧e₂`
        labels.push({
          text: areaText,
          x: cx,
          y: cy,
          alignX: "center",
          alignY: "middle",
          color: col,
          bg: subtleBg,
          fontSizePx: 11,
        })
      } else if (res.wedgeDegenerate && op.showParallelogram && !res.cyclic && !res.missingRef) {
        labels.push({
          text: `${res.a.label}∧${res.b.label}=0 e₁∧e₂`,
          x: ox + (ax + bx) * 0.5,
          y: oy + (ay + by) * 0.5,
          alignX: "center",
          alignY: "middle",
          color: col,
          bg: subtleBg,
          fontSizePx: 11,
        })
      }
    }
  }

  // Layer 2: Component decompositions, arithmetic constructions, dot projections, transforms
  for (const vec of vectors) {
    if (!vec.visible) continue
    const col = hexToRgba(vec.color, 1)
    const ox = vec.originX
    const oy = vec.originY
    const tx = ox + vec.vx
    const ty = oy + vec.vy

    // 2a. Component decomposition
    if (vec.components.enabled) {
      const compColX: RGBA = [0.86, 0.15, 0.15, 0.9]
      const compColY: RGBA = [0.02, 0.59, 0.41, 0.9]
      const guideCol: RGBA = [col[0], col[1], col[2], 0.48]

      if (vec.components.showArrows) {
        if (Math.abs(vec.vx) > VECTOR_EPS) {
          pushScreenArrow(strokes, ox, oy, ox + vec.vx, oy, 1.15, compColX, transform, {
            headLenPx: 7.5,
            headHalfWidthPx: 3.2,
          })
        }
        if (Math.abs(vec.vy) > VECTOR_EPS) {
          pushScreenArrow(strokes, ox, oy, ox, oy + vec.vy, 1.15, compColY, transform, {
            headLenPx: 7.5,
            headHalfWidthPx: 3.2,
          })
        }
      }
      if (vec.components.showGuides) {
        strokes.push(
          { x1: tx, y1: ty, x2: tx, y2: oy, halfWidth: 0.75, color: guideCol, dashPeriod: 5 },
          { x1: tx, y1: ty, x2: ox, y2: ty, halfWidth: 0.75, color: guideCol, dashPeriod: 5 },
        )
        if (Math.abs(vec.vx) > VECTOR_EPS && Math.abs(vec.vy) > VECTOR_EPS) {
          pushRightAngleMarker(
            strokes,
            ox + vec.vx,
            oy,
            -Math.sign(vec.vx),
            0,
            0,
            Math.sign(vec.vy),
            7,
            guideCol,
            transform,
          )
        }
      }
      if (vec.components.showLabels) {
        if (Math.abs(vec.vx) > VECTOR_EPS) {
          const lp = offsetWorldLabelPos(ox + vec.vx * 0.5, oy, 0, vec.vy >= 0 ? 12 : -12, transform)
          labels.push({
            text: `${vec.name}ₓ=${formatValue(vec.vx, 2)}`,
            x: lp.x,
            y: lp.y,
            alignX: "center",
            alignY: "middle",
            color: compColX,
            bg: subtleBg,
            fontSizePx: 10.5,
          })
        }
        if (Math.abs(vec.vy) > VECTOR_EPS) {
          const lp = offsetWorldLabelPos(ox, oy + vec.vy * 0.5, vec.vx >= 0 ? -16 : 16, 0, transform)
          labels.push({
            text: `${vec.name}ᵧ=${formatValue(vec.vy, 2)}`,
            x: lp.x,
            y: lp.y,
            alignX: vec.vx >= 0 ? "right" : "left",
            alignY: "middle",
            color: compColY,
            bg: subtleBg,
            fontSizePx: 10.5,
          })
        }
      }
      if (vec.components.projectToAxes) {
        const axisGuide: RGBA = [theme.axis[0], theme.axis[1], theme.axis[2], 0.45]
        strokes.push(
          { x1: ox, y1: oy, x2: ox, y2: 0, halfWidth: 0.7, color: axisGuide, dashPeriod: 4 },
          { x1: tx, y1: ty, x2: tx, y2: 0, halfWidth: 0.7, color: axisGuide, dashPeriod: 4 },
          { x1: ox, y1: oy, x2: 0, y2: oy, halfWidth: 0.7, color: axisGuide, dashPeriod: 4 },
          { x1: tx, y1: ty, x2: 0, y2: ty, halfWidth: 0.7, color: axisGuide, dashPeriod: 4 },
        )
        pushScreenArrow(strokes, ox, 0, tx, 0, 1.35, compColX, transform, {
          headLenPx: 7,
          headHalfWidthPx: 3,
        })
        pushScreenArrow(strokes, 0, oy, 0, ty, 1.35, compColY, transform, {
          headLenPx: 7,
          headHalfWidthPx: 3,
        })
      }
    }

    // 2b. Arithmetic operations owned by this vector
    for (const op of vec.arithmetic ?? []) {
      if (!op.visible) continue
      const res = resolved.arithmetic.get(op.id)
      if (!res || res.cyclic) continue
      const opCol = hexToRgba(op.color, 1)
      const dash = vectorLineDashPeriod(op.lineStyle)
      const rx0 = op.resultOriginX
      const ry0 = op.resultOriginY

      if (op.kind === "addsub") {
        if (op.construction === "head-to-tail") {
          let curX = rx0
          let curY = ry0
          for (const oper of res.operands) {
            if (oper.cyclic || oper.missing) continue
            const dx = oper.sign * oper.vx
            const dy = oper.sign * oper.vy
            const oc = hexToRgba(oper.color, 0.85)
            if (op.showOperands) {
              pushScreenArrow(strokes, curX, curY, curX + dx, curY + dy, 1.4, oc, transform, {
                dashPeriod: oper.sign < 0 ? 6 : undefined,
                headLenPx: 8.5,
                headHalfWidthPx: 3.6,
              })
            }
            if (op.showGuides) {
              const gCol: RGBA = [oc[0], oc[1], oc[2], 0.42]
              strokes.push({
                x1: curX,
                y1: curY,
                x2: curX + dx,
                y2: curY + dy,
                halfWidth: 0.7,
                color: gCol,
                dashPeriod: 4,
              })
            }
            curX += dx
            curY += dy
          }
        } else {
          // Parallelogram construction (supports 2+ operands pairwise visually from origin)
          const validOps = res.operands.filter((o) => !o.cyclic && !o.missing)
          if (validOps.length >= 2) {
            const d0x = validOps[0].sign * validOps[0].vx
            const d0y = validOps[0].sign * validOps[0].vy
            const d1x = validOps[1].sign * validOps[1].vx
            const d1y = validOps[1].sign * validOps[1].vy
            if (op.showOperands) {
              pushScreenArrow(
                strokes,
                rx0,
                ry0,
                rx0 + d0x,
                ry0 + d0y,
                1.4,
                hexToRgba(validOps[0].color, 0.85),
                transform,
                { dashPeriod: validOps[0].sign < 0 ? 6 : undefined },
              )
              pushScreenArrow(
                strokes,
                rx0,
                ry0,
                rx0 + d1x,
                ry0 + d1y,
                1.4,
                hexToRgba(validOps[1].color, 0.85),
                transform,
                { dashPeriod: validOps[1].sign < 0 ? 6 : undefined },
              )
            }
            if (op.showGuides) {
              const gCol: RGBA = [opCol[0], opCol[1], opCol[2], 0.5]
              strokes.push(
                {
                  x1: rx0 + d0x,
                  y1: ry0 + d0y,
                  x2: rx0 + d0x + d1x,
                  y2: ry0 + d0y + d1y,
                  halfWidth: 0.75,
                  color: gCol,
                  dashPeriod: 5,
                },
                {
                  x1: rx0 + d1x,
                  y1: ry0 + d1y,
                  x2: rx0 + d0x + d1x,
                  y2: ry0 + d0y + d1y,
                  halfWidth: 0.75,
                  color: gCol,
                  dashPeriod: 5,
                },
              )
            }
          }
          // Any additional 3rd+ operands chain head-to-tail from partial sum
          if (validOps.length > 2) {
            let curX = rx0 + validOps[0].sign * validOps[0].vx + validOps[1].sign * validOps[1].vx
            let curY = ry0 + validOps[0].sign * validOps[0].vy + validOps[1].sign * validOps[1].vy
            for (let k = 2; k < validOps.length; k++) {
              const oper = validOps[k]
              const dx = oper.sign * oper.vx
              const dy = oper.sign * oper.vy
              if (op.showOperands) {
                pushScreenArrow(
                  strokes,
                  curX,
                  curY,
                  curX + dx,
                  curY + dy,
                  1.3,
                  hexToRgba(oper.color, 0.8),
                  transform,
                  { dashPeriod: oper.sign < 0 ? 6 : undefined },
                )
              }
              curX += dx
              curY += dy
            }
          }
        }

        if (op.showResultant) {
          pushScreenArrow(
            strokes,
            rx0,
            ry0,
            rx0 + res.sumVx,
            ry0 + res.sumVy,
            Math.max(1.0, op.lineWidth * 0.5),
            opCol,
            transform,
            { dashPeriod: dash },
          )
          const rLabel = op.label.trim() || "R"
          const text = op.showResultantReadout
            ? formatVectorReadout(rLabel, res.sumVx, res.sumVy, rx0, ry0, {
                showCoords: true,
                showMagnitude: true,
                showDirection: true,
                angleUnit,
              })
            : rLabel
          const lp = offsetWorldLabelPos(rx0 + res.sumVx, ry0 + res.sumVy, 10, -10, transform)
          labels.push({
            text,
            x: lp.x,
            y: lp.y,
            alignX: "left",
            alignY: "middle",
            color: opCol,
            bg: subtleBg,
            fontSizePx: 11,
          })
        }
      } else if (op.kind === "dot") {
        if (!res.a || !res.b || res.missingRef) continue
        const oxDot = op.commonOrigin ? op.commonOriginX : res.a.originX
        const oyDot = op.commonOrigin ? op.commonOriginY : res.a.originY
        const aCol = hexToRgba(res.a.color, 0.9)
        const bCol = hexToRgba(res.b.color, 0.9)
        if (op.commonOrigin) {
          pushScreenArrow(strokes, oxDot, oyDot, oxDot + res.a.vx, oyDot + res.a.vy, 1.45, aCol, transform)
          pushScreenArrow(strokes, oxDot, oyDot, oxDot + res.b.vx, oyDot + res.b.vy, 1.45, bCol, transform)
        }
        if (op.showAngleArc && !res.dotDegenerate && res.angleBetweenRad !== null) {
          pushScreenArc(
            strokes,
            oxDot,
            oyDot,
            res.a.vx,
            res.a.vy,
            res.b.vx,
            res.b.vy,
            24,
            0.95,
            opCol,
            transform,
          )
          const midX =
            res.a.vx / res.a.magnitude + res.b.vx / res.b.magnitude
          const midY =
            res.a.vy / res.a.magnitude + res.b.vy / res.b.magnitude
          const mLen = Math.hypot(midX, midY)
          const anglePos =
            mLen > 1e-4
              ? offsetWorldLabelPos(
                  oxDot,
                  oyDot,
                  (midX / mLen) * 34 * (transform.scaleX > 0 ? 1 : 1),
                  -(midY / mLen) * 34,
                  transform,
                )
              : offsetWorldLabelPos(oxDot, oyDot, 22, -22, transform)
          labels.push({
            text: `θ=${formatVectorAngle(res.angleBetweenRad, angleUnit)}`,
            x: anglePos.x,
            y: anglePos.y,
            alignX: "center",
            alignY: "middle",
            color: opCol,
            bg: subtleBg,
            fontSizePx: 10.5,
          })
        }
        if (
          op.showProjection &&
          res.projVx !== null &&
          res.projVy !== null &&
          res.projScalar !== null
        ) {
          const srcTipX =
            oxDot + (op.projectionDirection === "a-on-b" ? res.a.vx : res.b.vx)
          const srcTipY =
            oyDot + (op.projectionDirection === "a-on-b" ? res.a.vy : res.b.vy)
          const base = op.projectionDirection === "a-on-b" ? res.b : res.a
          const pTipX = oxDot + res.projVx
          const pTipY = oyDot + res.projVy
          pushScreenArrow(
            strokes,
            oxDot,
            oyDot,
            pTipX,
            pTipY,
            Math.max(1.2, op.lineWidth * 0.55),
            opCol,
            transform,
          )
          if (op.showProjectionGuide) {
            strokes.push({
              x1: srcTipX,
              y1: srcTipY,
              x2: pTipX,
              y2: pTipY,
              halfWidth: 0.85,
              color: [opCol[0], opCol[1], opCol[2], 0.72],
              dashPeriod: 5,
            })
            pushRightAngleMarker(
              strokes,
              pTipX,
              pTipY,
              srcTipX - pTipX,
              srcTipY - pTipY,
              -base.vx,
              -base.vy,
              7,
              opCol,
              transform,
            )
          }
          if (op.showProjectionLength) {
            const lp = offsetWorldLabelPos(
              oxDot + res.projVx * 0.5,
              oyDot + res.projVy * 0.5,
              0,
              -12,
              transform,
            )
            labels.push({
              text: `proj=${formatValue(res.projScalar, 2)}`,
              x: lp.x,
              y: lp.y,
              alignX: "center",
              alignY: "middle",
              color: opCol,
              bg: subtleBg,
              fontSizePx: 10.5,
            })
          }
        }
      }
    }

    // 2c. Matrix transformations owned by this vector
    for (const txItem of vec.transformations ?? []) {
      if (!txItem.visible) continue
      const txRes = resolved.transforms.get(txItem.id)
      if (!txRes || txRes.cyclic) continue
      const txCol = hexToRgba(txItem.color, 1)
      const txDash = vectorLineDashPeriod(txItem.lineStyle)
      const txLabel = txItem.label.trim() || "A"

      if (txItem.showBasis) {
        const e1Col: RGBA = [0.86, 0.15, 0.15, 0.9]
        const e2Col: RGBA = [0.02, 0.59, 0.41, 0.9]
        pushScreenArrow(strokes, 0, 0, txRes.basisE1.x, txRes.basisE1.y, 1.35, e1Col, transform)
        pushScreenArrow(strokes, 0, 0, txRes.basisE2.x, txRes.basisE2.y, 1.35, e2Col, transform)
        const e1Lp = offsetWorldLabelPos(txRes.basisE1.x, txRes.basisE1.y, 8, -8, transform)
        const e2Lp = offsetWorldLabelPos(txRes.basisE2.x, txRes.basisE2.y, 8, -8, transform)
        labels.push(
          { text: `${txLabel}e₁`, x: e1Lp.x, y: e1Lp.y, alignX: "left", alignY: "middle", color: e1Col, bg: subtleBg, fontSizePx: 10.5 },
          { text: `${txLabel}e₂`, x: e2Lp.x, y: e2Lp.y, alignX: "left", alignY: "middle", color: e2Col, bg: subtleBg, fontSizePx: 10.5 },
        )
      }

      for (const tgt of txRes.targets) {
        if (tgt.src.missing || tgt.src.cyclic) continue
        if (txItem.showOriginal) {
          const origCol: RGBA = hexToRgba(tgt.src.color, 0.45)
          pushScreenArrow(
            strokes,
            tgt.src.originX,
            tgt.src.originY,
            tgt.src.originX + tgt.src.vx,
            tgt.src.originY + tgt.src.vy,
            1.1,
            origCol,
            transform,
            { dashPeriod: 4 },
          )
        }
        if (txItem.showTransformed) {
          if (tgt.isZero) {
            markers.push({
              cx: tgt.transformedOriginX,
              cy: tgt.transformedOriginY,
              radius: 4.5,
              fill: txCol,
              stroke: [1, 1, 1, 1],
              strokeWidth: 1.5,
              shape: 0,
            })
          } else {
            pushScreenArrow(
              strokes,
              tgt.transformedOriginX,
              tgt.transformedOriginY,
              tgt.transformedOriginX + tgt.transformedVx,
              tgt.transformedOriginY + tgt.transformedVy,
              Math.max(1.0, txItem.lineWidth * 0.5),
              txCol,
              transform,
              { dashPeriod: txDash },
            )
          }
          const lp = offsetWorldLabelPos(
            tgt.transformedOriginX + tgt.transformedVx,
            tgt.transformedOriginY + tgt.transformedVy,
            10,
            -10,
            transform,
          )
          labels.push({
            text: `${txLabel}(${tgt.src.label})`,
            x: lp.x,
            y: lp.y,
            alignX: "left",
            alignY: "middle",
            color: txCol,
            bg: subtleBg,
            fontSizePx: 11,
          })
        }
      }
    }
  }

  // Layer 3: Base vector arrows, draggable origin/tip handles, and labels (topmost)
  for (const vec of vectors) {
    if (!vec.visible) continue
    const col = hexToRgba(vec.color, 1)
    const ox = vec.originX
    const oy = vec.originY
    const tx = ox + vec.vx
    const ty = oy + vec.vy

    if (isZeroVector(vec.vx, vec.vy)) {
      markers.push({
        cx: ox,
        cy: oy,
        radius: 5,
        fill: col,
        stroke: [1, 1, 1, 1],
        strokeWidth: 1.5,
        shape: 0,
      })
    } else {
      pushScreenArrow(
        strokes,
        ox,
        oy,
        tx,
        ty,
        Math.max(1.0, vec.lineWidth * 0.5),
        col,
        transform,
      )
    }

    const originActive =
      (activeHandle?.vectorId === vec.id && activeHandle.part === "origin") ||
      (hoveredHandle?.vectorId === vec.id && hoveredHandle.part === "origin")
    const tipActive =
      (activeHandle?.vectorId === vec.id && activeHandle.part === "tip") ||
      (hoveredHandle?.vectorId === vec.id && hoveredHandle.part === "tip")

    // Subtle anchor dot (enlarged on hover/drag)
    markers.push({
      cx: ox,
      cy: oy,
      radius: originActive ? 6 : 3.2,
      fill: originActive ? col : [1, 1, 1, 0.95],
      stroke: col,
      strokeWidth: originActive ? 2 : 1.4,
      shape: 0,
    })
    // Tip drag handle (subtle ring by default, prominent on hover/drag)
    if (!isZeroVector(vec.vx, vec.vy)) {
      markers.push({
        cx: tx,
        cy: ty,
        radius: tipActive ? 6.5 : 3.6,
        fill: tipActive ? col : [col[0], col[1], col[2], 0.2],
        stroke: col,
        strokeWidth: tipActive ? 2 : 1.1,
        shape: 0,
      })
    }

    const text = formatVectorReadout(vec.name, vec.vx, vec.vy, ox, oy, {
      showCoords: vec.showCoords,
      showMagnitude: vec.showMagnitude,
      showDirection: vec.showDirection,
      angleUnit,
    })
    const lp = offsetWorldLabelPos(
      ox + vec.vx * 0.55,
      oy + vec.vy * 0.55,
      vec.vy >= 0 ? -10 : 10,
      vec.vx >= 0 ? -12 : 12,
      transform,
    )
    labels.push({
      text,
      x: lp.x,
      y: lp.y,
      alignX: "center",
      alignY: "middle",
      color: col,
      bg: subtleBg,
      fontSizePx: 11.5,
    })
  }

  return { triangles, strokes, markers, labels }
}

/**
 * Projects world-space vector primitives into screen-pixel coordinates for
 * direct consumption by WebGPU/WebGL2 PlotSceneData or SVG overlays.
 */
export function projectVector2DPrimitivesToScreen(
  primitives: Vector2DScenePrimitives,
  transform: ViewTransform,
): Vector2DScenePrimitives {
  return {
    triangles: primitives.triangles.map((v) => {
      const p = worldToScreen(v.x, v.y, transform)
      return { ...v, x: p.x, y: p.y }
    }),
    strokes: primitives.strokes.map((s) => {
      const p1 = worldToScreen(s.x1, s.y1, transform)
      const p2 = worldToScreen(s.x2, s.y2, transform)
      return { ...s, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y }
    }),
    markers: primitives.markers.map((m) => {
      const p = worldToScreen(m.cx, m.cy, transform)
      return { ...m, cx: p.x, cy: p.y }
    }),
    labels: primitives.labels.map((l) => {
      const p = worldToScreen(l.x, l.y, transform)
      return { ...l, x: p.x, y: p.y }
    }),
  }
}
