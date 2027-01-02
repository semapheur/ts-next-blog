import { formatValue } from "./mathEngine"
import {
  clipSegmentToBounds3D,
  clipTriangleToBounds3D,
  type LineBufferBuilder,
  type SurfaceMeshBuilder,
} from "./plot3dGeometry"
import { v3Add, v3Cross, v3Dot, v3IsFinite, v3Len, v3Normalize, v3Scale, v3Sub } from "./plot3dMath"
import type {
  Bounds3D,
  Plot3DSceneData,
  SelectedHandle3D,
  Vec3,
  Vector3DArithmeticKind,
  Vector3DArithmeticOp,
  Vector3DItem,
  Vector3DLineStyle,
  Vector3DMatrixPreset,
  Vector3DMatrixTransform,
} from "./plot3dTypes"
import { hexToRgba, type AngleUnit, type RGBA, type ThemePalette } from "./types"

export const VECTOR3D_EPS = 1e-9
export const VECTOR3D_DEFAULT_COLORS = [
  "#2563eb", // cobalt
  "#dc2626", // crimson
  "#059669", // emerald
  "#d97706", // amber
  "#7c3aed", // violet
  "#0891b2", // teal
  "#db2777", // rose
  "#4f46e5", // indigo
]
const VECTOR3D_DEFAULT_NAMES = ["u", "v", "w", "a", "b", "c", "d", "p", "q", "r"]

export interface Vector3DRefOption {
  refId: string
  label: string
  kind: "base" | "arithmetic" | "transform"
  color: string
  ownerVectorId: string
}

export interface ResolvedVector3DRef {
  refId: string
  ownerVectorId: string
  kind: "base" | "arithmetic" | "transform"
  label: string
  color: string
  originX: number
  originY: number
  originZ: number
  vx: number
  vy: number
  vz: number
  magnitude: number
  azimuthRad: number | null
  elevationRad: number | null
  isZero: boolean
  missing: boolean
  cyclic: boolean
  lineStyle: Vector3DLineStyle
  lineWidth: number
}

export interface ResolvedAddSub3DOperand {
  refId: string
  sign: 1 | -1
  label: string
  color: string
  vx: number
  vy: number
  vz: number
  originX: number
  originY: number
  originZ: number
  missing: boolean
  cyclic: boolean
}

export interface ResolvedArithmetic3DResult {
  opId: string
  ownerVectorId: string
  kind: Vector3DArithmeticKind
  cyclic: boolean
  missingRef: boolean
  // Add/Sub
  sumVx: number
  sumVy: number
  sumVz: number
  sumMagnitude: number
  sumAzimuthRad: number | null
  sumElevationRad: number | null
  operands: ResolvedAddSub3DOperand[]
  // Dot & Cross operands
  a: ResolvedVector3DRef | null
  b: ResolvedVector3DRef | null
  // Dot
  dot: number | null
  angleBetweenRad: number | null
  projScalar: number | null
  projVx: number | null
  projVy: number | null
  projVz: number | null
  dotDegenerate: boolean
  dotNote: string | null
  // Cross
  crossVx: number | null
  crossVy: number | null
  crossVz: number | null
  crossArea: number | null
  crossDegenerate: boolean
  crossNote: string | null
}

export interface ResolvedTransform3DTarget {
  srcRefId: string
  outRefId: string
  src: ResolvedVector3DRef
  transformedOriginX: number
  transformedOriginY: number
  transformedOriginZ: number
  transformedVx: number
  transformedVy: number
  transformedVz: number
  magnitude: number
  azimuthRad: number | null
  elevationRad: number | null
  isZero: boolean
}

export interface ResolvedTransform3DResult {
  txId: string
  ownerVectorId: string
  det: number
  rank: 0 | 1 | 2 | 3
  isSingular: boolean
  basisE1: Vec3
  basisE2: Vec3
  basisE3: Vec3
  targets: ResolvedTransform3DTarget[]
  cyclic: boolean
  note: string | null
}

export interface ResolvedVector3DSystem {
  refs: Map<string, ResolvedVector3DRef>
  arithmetic: Map<string, ResolvedArithmetic3DResult>
  transforms: Map<string, ResolvedTransform3DResult>
  options: Vector3DRefOption[]
  dependencies: Map<string, string[]>
}

export type Matrix3x3Entries = {
  m00: number
  m01: number
  m02: number
  m10: number
  m11: number
  m12: number
  m20: number
  m21: number
  m22: number
}

// ============================================================================
// Ref ID Helpers
// ============================================================================

export function vec3RefId(vectorId: string): string {
  return `vec3:${vectorId}`
}

export function arith3RefId(opId: string): string {
  return `arith3:${opId}`
}

export function tx3RefId(txId: string, srcRefId: string): string {
  return `tx3:${txId}:${srcRefId}`
}

// ============================================================================
// 3D Vector & 3×3 Matrix Math
// ============================================================================

export function isZeroVector3D(vx: number, vy: number, vz: number, eps = VECTOR3D_EPS): boolean {
  return (
    !Number.isFinite(vx) ||
    !Number.isFinite(vy) ||
    !Number.isFinite(vz) ||
    Math.hypot(vx, vy, vz) <= eps
  )
}

export function vector3DMagnitude(vx: number, vy: number, vz: number): number {
  if (!Number.isFinite(vx) || !Number.isFinite(vy) || !Number.isFinite(vz)) return 0
  return Math.hypot(vx, vy, vz)
}

/** Spherical direction angles (azimuth in XY plane from +X, elevation from XY plane toward +Z). */
export function vector3DSpherical(
  vx: number,
  vy: number,
  vz: number,
): { azimuthRad: number | null; elevationRad: number | null } {
  const r = vector3DMagnitude(vx, vy, vz)
  if (r <= VECTOR3D_EPS) return { azimuthRad: null, elevationRad: null }
  const azimuthRad = Math.atan2(vy, vx)
  const sinEl = Math.max(-1, Math.min(1, vz / r))
  const elevationRad = Math.asin(sinEl)
  return { azimuthRad, elevationRad }
}

export function fromVector3DSpherical(
  mag: number,
  azimuthRad: number,
  elevationRad: number,
): Vec3 {
  const safeMag = Math.max(0, Number.isFinite(mag) ? mag : 0)
  const cosEl = Math.cos(elevationRad)
  return {
    x: safeMag * cosEl * Math.cos(azimuthRad),
    y: safeMag * cosEl * Math.sin(azimuthRad),
    z: safeMag * Math.sin(elevationRad),
  }
}

export function formatVector3DAngle(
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

export function matrix3x3Det(m: Matrix3x3Entries): number {
  return (
    m.m00 * (m.m11 * m.m22 - m.m12 * m.m21) -
    m.m01 * (m.m10 * m.m22 - m.m12 * m.m20) +
    m.m02 * (m.m10 * m.m21 - m.m11 * m.m20)
  )
}

export function matrix3x3Rank(m: Matrix3x3Entries, eps = 1e-8): 0 | 1 | 2 | 3 {
  const rows = [
    [m.m00, m.m01, m.m02],
    [m.m10, m.m11, m.m12],
    [m.m20, m.m21, m.m22],
  ]
  if (rows.some((r) => r.some((v) => !Number.isFinite(v)))) return 0
  let maxAbs = 0
  for (const r of rows) {
    for (const v of r) maxAbs = Math.max(maxAbs, Math.abs(v))
  }
  if (maxAbs <= eps) return 0
  const tol = eps * maxAbs
  let rank = 0
  for (let col = 0; col < 3 && rank < 3; col++) {
    let pivot = rank
    for (let r = rank + 1; r < 3; r++) {
      if (Math.abs(rows[r][col]) > Math.abs(rows[pivot][col])) pivot = r
    }
    if (Math.abs(rows[pivot][col]) <= tol) continue
    if (pivot !== rank) {
      const tmp = rows[rank]
      rows[rank] = rows[pivot]
      rows[pivot] = tmp
    }
    const pv = rows[rank][col]
    for (let r = rank + 1; r < 3; r++) {
      const factor = rows[r][col] / pv
      for (let c = col; c < 3; c++) rows[r][c] -= factor * rows[rank][c]
    }
    rank++
  }
  return rank as 0 | 1 | 2 | 3
}

export function applyMatrix3x3(m: Matrix3x3Entries, x: number, y: number, z: number): Vec3 {
  return {
    x: m.m00 * x + m.m01 * y + m.m02 * z,
    y: m.m10 * x + m.m11 * y + m.m12 * z,
    z: m.m20 * x + m.m21 * y + m.m22 * z,
  }
}

export function computeMatrix3x3FromPreset(
  preset: Vector3DMatrixPreset,
  params: {
    rotationAxis: "x" | "y" | "z" | "custom"
    axisX: number
    axisY: number
    axisZ: number
    angleRad: number
    scaleX: number
    scaleY: number
    scaleZ: number
    shearXY: number
    shearXZ: number
    shearYZ: number
    reflectionPlane: "xy" | "xz" | "yz"
    projectionPlane: "xy" | "xz" | "yz"
  },
): Matrix3x3Entries {
  switch (preset) {
    case "rotation": {
      let ax = 0
      let ay = 0
      let az = 1
      if (params.rotationAxis === "x") {
        ax = 1; ay = 0; az = 0
      } else if (params.rotationAxis === "y") {
        ax = 0; ay = 1; az = 0
      } else if (params.rotationAxis === "z") {
        ax = 0; ay = 0; az = 1
      } else {
        const len = Math.hypot(params.axisX, params.axisY, params.axisZ)
        if (len > VECTOR3D_EPS) {
          ax = params.axisX / len
          ay = params.axisY / len
          az = params.axisZ / len
        }
      }
      // Rodrigues' rotation formula
      const c = Math.cos(params.angleRad)
      const s = Math.sin(params.angleRad)
      const t = 1 - c
      return {
        m00: t * ax * ax + c,
        m01: t * ax * ay - s * az,
        m02: t * ax * az + s * ay,
        m10: t * ax * ay + s * az,
        m11: t * ay * ay + c,
        m12: t * ay * az - s * ax,
        m20: t * ax * az - s * ay,
        m21: t * ay * az + s * ax,
        m22: t * az * az + c,
      }
    }
    case "scale":
      return {
        m00: params.scaleX, m01: 0, m02: 0,
        m10: 0, m11: params.scaleY, m12: 0,
        m20: 0, m21: 0, m22: params.scaleZ,
      }
    case "reflection":
      if (params.reflectionPlane === "xy") {
        return { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0, m20: 0, m21: 0, m22: -1 }
      }
      if (params.reflectionPlane === "xz") {
        return { m00: 1, m01: 0, m02: 0, m10: 0, m11: -1, m12: 0, m20: 0, m21: 0, m22: 1 }
      }
      return { m00: -1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0, m20: 0, m21: 0, m22: 1 }
    case "shear":
      return {
        m00: 1, m01: params.shearXY, m02: params.shearXZ,
        m10: 0, m11: 1, m12: params.shearYZ,
        m20: 0, m21: 0, m22: 1,
      }
    case "projection":
      if (params.projectionPlane === "xy") {
        return { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0, m20: 0, m21: 0, m22: 0 }
      }
      if (params.projectionPlane === "xz") {
        return { m00: 1, m01: 0, m02: 0, m10: 0, m11: 0, m12: 0, m20: 0, m21: 0, m22: 1 }
      }
      return { m00: 0, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0, m20: 0, m21: 0, m22: 1 }
    default:
      return { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0, m20: 0, m21: 0, m22: 1 }
  }
}

// ============================================================================
// Defaults
// ============================================================================

export function makeDefaultVector3DItem(id: string, existingCount = 0): Vector3DItem {
  const name =
    existingCount < VECTOR3D_DEFAULT_NAMES.length
      ? VECTOR3D_DEFAULT_NAMES[existingCount]
      : `v${existingCount + 1}`
  const presetComponents: Array<[number, number, number]> = [
    [2.5, 1.5, 1.2],
    [-1.5, 2.2, 1.0],
    [1.8, -1.6, 1.4],
    [0.8, 2.0, -1.2],
    [-2.0, -1.2, 1.5],
  ]
  const [vx, vy, vz] = presetComponents[existingCount % presetComponents.length]
  return {
    id,
    kind: "vector",
    name,
    color: VECTOR3D_DEFAULT_COLORS[existingCount % VECTOR3D_DEFAULT_COLORS.length],
    lineWidth: 2.5,
    lineStyle: "solid",
    visible: true,
    originX: 0,
    originY: 0,
    originZ: 0,
    vx,
    vy,
    vz,
    showComponentsLabel: false,
    showMagnitudeLabel: false,
    showDirectionLabel: false,
    components: {
      enabled: false,
      showArrows: true,
      showGuides: true,
      showLabels: true,
      projectToAxes: false,
      projectToXY: false,
    },
    arithmetic: [],
    transformations: [],
  }
}

export function makeDefaultVector3DArithmeticOp(
  id: string,
  kind: Vector3DArithmeticKind,
  ownerRefId: string,
  partnerRefId: string | null,
  existingCount = 0,
): Vector3DArithmeticOp {
  const bRef = partnerRefId ?? ownerRefId
  const label =
    kind === "addsub"
      ? `r${existingCount + 1}`
      : kind === "dot"
        ? `dot${existingCount + 1}`
        : `c${existingCount + 1}`
  return {
    id,
    kind,
    label,
    visible: true,
    color:
      kind === "addsub"
        ? "#059669"
        : kind === "dot"
          ? "#d97706"
          : "#7c3aed",
    lineWidth: 2.5,
    lineStyle: "solid",
    operands: [
      { refId: ownerRefId, sign: 1 },
      { refId: bRef, sign: 1 },
    ],
    construction: "head-to-tail",
    showIntermediate: true,
    showOperands: true,
    aRefId: ownerRefId,
    bRefId: bRef,
    useCommonOrigin: true,
    showAngleArc: true,
    showDotValue: true,
    showProjection: true,
    projectionDirection: "aOnB",
    showParallelogram: true,
    showCrossVector: true,
    showAreaLabel: true,
  }
}

export function makeDefaultVector3DMatrixTransform(
  id: string,
  ownerRefId: string,
  existingCount = 0,
): Vector3DMatrixTransform {
  return {
    id,
    label: `T${existingCount + 1}`,
    visible: true,
    preset: "rotation",
    ...computeMatrix3x3FromPreset("rotation", {
      rotationAxis: "z",
      axisX: 0,
      axisY: 0,
      axisZ: 1,
      angleRad: Math.PI / 4,
      scaleX: 1.5,
      scaleY: 1,
      scaleZ: 1,
      shearXY: 0.5,
      shearXZ: 0,
      shearYZ: 0,
      reflectionPlane: "xy",
      projectionPlane: "xy",
    }),
    rotationAxis: "z",
    axisX: 0,
    axisY: 0,
    axisZ: 1,
    angleRad: Math.PI / 4,
    scaleX: 1.5,
    scaleY: 1,
    scaleZ: 1,
    shearXY: 0.5,
    shearXZ: 0,
    shearYZ: 0,
    reflectionPlane: "xy",
    projectionPlane: "xy",
    targetRefIds: [ownerRefId],
    showOriginal: true,
    showTransformed: true,
    showBasis: false,
    showGrid: false,
    transformOrigin: false,
    color: "#7c3aed",
    lineWidth: 2.25,
    lineStyle: "solid",
  }
}

// ============================================================================
// Cycle-Safe DAG Resolver
// ============================================================================

export function wouldCreateVector3DCycle(
  candidateSourceRefId: string,
  targetOutputRefId: string,
  dependencies: Map<string, string[]>,
): boolean {
  if (candidateSourceRefId === targetOutputRefId) return true
  const visited = new Set<string>()
  const stack = [candidateSourceRefId]
  while (stack.length > 0) {
    const cur = stack.pop()!
    if (cur === targetOutputRefId) return true
    if (visited.has(cur)) continue
    visited.add(cur)
    const deps = dependencies.get(cur)
    if (deps) {
      for (const d of deps) stack.push(d)
    }
  }
  return false
}

export function getSelectableVector3DRefs(
  system: ResolvedVector3DSystem,
  excludeOutputRefId?: string,
): Vector3DRefOption[] {
  if (!excludeOutputRefId) return system.options
  return system.options.filter(
    (opt) =>
      opt.refId !== excludeOutputRefId &&
      !wouldCreateVector3DCycle(opt.refId, excludeOutputRefId, system.dependencies),
  )
}

export function resolveVector3DSystem(vectors: Vector3DItem[]): ResolvedVector3DSystem {
  const refs = new Map<string, ResolvedVector3DRef>()
  const arithmetic = new Map<string, ResolvedArithmetic3DResult>()
  const transforms = new Map<string, ResolvedTransform3DResult>()
  const options: Vector3DRefOption[] = []
  const dependencies = new Map<string, string[]>()

  type NodeSpec =
    | { kind: "base"; vector: Vector3DItem }
    | { kind: "arith"; owner: Vector3DItem; op: Vector3DArithmeticOp }
    | { kind: "txTarget"; owner: Vector3DItem; tx: Vector3DMatrixTransform; srcRefId: string }

  const nodes = new Map<string, NodeSpec>()

  for (const vec of vectors) {
    const bId = vec3RefId(vec.id)
    nodes.set(bId, { kind: "base", vector: vec })
    dependencies.set(bId, [])
    options.push({
      refId: bId,
      label: vec.name,
      kind: "base",
      color: vec.color,
      ownerVectorId: vec.id,
    })

    for (const op of vec.arithmetic) {
      if (op.kind === "addsub" || op.kind === "cross") {
        const aId = arith3RefId(op.id)
        nodes.set(aId, { kind: "arith", owner: vec, op })
        dependencies.set(
          aId,
          op.kind === "addsub"
            ? op.operands.map((o) => o.refId)
            : [op.aRefId, op.bRefId],
        )
        options.push({
          refId: aId,
          label: op.label,
          kind: "arithmetic",
          color: op.color,
          ownerVectorId: vec.id,
        })
      }
    }

    for (const tx of vec.transformations) {
      for (const srcRefId of tx.targetRefIds) {
        const tId = tx3RefId(tx.id, srcRefId)
        nodes.set(tId, { kind: "txTarget", owner: vec, tx, srcRefId })
        dependencies.set(tId, [srcRefId])
      }
    }
  }

  const labelById = new Map<string, string>()
  for (const opt of options) labelById.set(opt.refId, opt.label)

  const state = new Map<string, 0 | 1 | 2>()

  const makeMissingRef = (refId: string, cyclic = false): ResolvedVector3DRef => ({
    refId,
    ownerVectorId: "",
    kind: "base",
    label: cyclic ? "cycle" : "?",
    color: "#94a3b8",
    originX: 0,
    originY: 0,
    originZ: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    magnitude: 0,
    azimuthRad: null,
    elevationRad: null,
    isZero: true,
    missing: !cyclic,
    cyclic,
    lineStyle: "solid",
    lineWidth: 2,
  })

  const resolveRef = (refId: string): ResolvedVector3DRef => {
    const existing = refs.get(refId)
    if (existing) return existing
    const spec = nodes.get(refId)
    if (!spec) return makeMissingRef(refId, false)
    const st = state.get(refId) ?? 0
    if (st === 1) return makeMissingRef(refId, true)
    state.set(refId, 1)

    let resolved: ResolvedVector3DRef
    if (spec.kind === "base") {
      const v = spec.vector
      const mag = vector3DMagnitude(v.vx, v.vy, v.vz)
      const { azimuthRad, elevationRad } = vector3DSpherical(v.vx, v.vy, v.vz)
      resolved = {
        refId,
        ownerVectorId: v.id,
        kind: "base",
        label: v.name,
        color: v.color,
        originX: v.originX,
        originY: v.originY,
        originZ: v.originZ,
        vx: v.vx,
        vy: v.vy,
        vz: v.vz,
        magnitude: mag,
        azimuthRad,
        elevationRad,
        isZero: isZeroVector3D(v.vx, v.vy, v.vz),
        missing: false,
        cyclic: false,
        lineStyle: v.lineStyle,
        lineWidth: v.lineWidth,
      }
    } else if (spec.kind === "arith") {
      const { owner, op } = spec
      if (op.kind === "addsub") {
        let sumVx = 0
        let sumVy = 0
        let sumVz = 0
        let cyclic = false
        let missingRef = false
        for (const oper of op.operands) {
          const r = resolveRef(oper.refId)
          if (r.cyclic) cyclic = true
          if (r.missing) missingRef = true
          if (!r.cyclic && !r.missing) {
            sumVx += oper.sign * r.vx
            sumVy += oper.sign * r.vy
            sumVz += oper.sign * r.vz
          }
        }
        const first = op.operands[0] ? resolveRef(op.operands[0].refId) : null
        const mag = vector3DMagnitude(sumVx, sumVy, sumVz)
        const { azimuthRad, elevationRad } = vector3DSpherical(sumVx, sumVy, sumVz)
        resolved = {
          refId,
          ownerVectorId: owner.id,
          kind: "arithmetic",
          label: op.label,
          color: op.color,
          originX: first && !first.missing && !first.cyclic ? first.originX : owner.originX,
          originY: first && !first.missing && !first.cyclic ? first.originY : owner.originY,
          originZ: first && !first.missing && !first.cyclic ? first.originZ : owner.originZ,
          vx: sumVx,
          vy: sumVy,
          vz: sumVz,
          magnitude: mag,
          azimuthRad,
          elevationRad,
          isZero: isZeroVector3D(sumVx, sumVy, sumVz),
          missing: missingRef,
          cyclic,
          lineStyle: op.lineStyle,
          lineWidth: op.lineWidth,
        }
      } else {
        // cross product output
        const a = resolveRef(op.aRefId)
        const b = resolveRef(op.bRefId)
        const cyclic = a.cyclic || b.cyclic
        const missingRef = a.missing || b.missing
        const c =
          !cyclic && !missingRef
            ? v3Cross({ x: a.vx, y: a.vy, z: a.vz }, { x: b.vx, y: b.vy, z: b.vz })
            : { x: 0, y: 0, z: 0 }
        const mag = vector3DMagnitude(c.x, c.y, c.z)
        const { azimuthRad, elevationRad } = vector3DSpherical(c.x, c.y, c.z)
        const ox = op.useCommonOrigin || a.missing || a.cyclic ? 0 : a.originX
        const oy = op.useCommonOrigin || a.missing || a.cyclic ? 0 : a.originY
        const oz = op.useCommonOrigin || a.missing || a.cyclic ? 0 : a.originZ
        resolved = {
          refId,
          ownerVectorId: owner.id,
          kind: "arithmetic",
          label: op.label,
          color: op.color,
          originX: ox,
          originY: oy,
          originZ: oz,
          vx: c.x,
          vy: c.y,
          vz: c.z,
          magnitude: mag,
          azimuthRad,
          elevationRad,
          isZero: isZeroVector3D(c.x, c.y, c.z),
          missing: missingRef,
          cyclic,
          lineStyle: op.lineStyle,
          lineWidth: op.lineWidth,
        }
      }
    } else {
      const { owner, tx, srcRefId } = spec
      const src = resolveRef(srcRefId)
      const tv =
        !src.missing && !src.cyclic
          ? applyMatrix3x3(tx, src.vx, src.vy, src.vz)
          : { x: 0, y: 0, z: 0 }
      const to = tx.transformOrigin && !src.missing && !src.cyclic
        ? applyMatrix3x3(tx, src.originX, src.originY, src.originZ)
        : { x: src.originX, y: src.originY, z: src.originZ }
      const mag = vector3DMagnitude(tv.x, tv.y, tv.z)
      const { azimuthRad, elevationRad } = vector3DSpherical(tv.x, tv.y, tv.z)
      resolved = {
        refId,
        ownerVectorId: owner.id,
        kind: "transform",
        label: `${tx.label}(${src.label})`,
        color: tx.color,
        originX: to.x,
        originY: to.y,
        originZ: to.z,
        vx: tv.x,
        vy: tv.y,
        vz: tv.z,
        magnitude: mag,
        azimuthRad,
        elevationRad,
        isZero: isZeroVector3D(tv.x, tv.y, tv.z),
        missing: src.missing,
        cyclic: src.cyclic,
        lineStyle: tx.lineStyle,
        lineWidth: tx.lineWidth,
      }
    }

    state.set(refId, 2)
    refs.set(refId, resolved)
    return resolved
  }

  for (const refId of nodes.keys()) {
    const r = resolveRef(refId)
    if (r.kind === "transform") {
      const spec = nodes.get(refId)
      if (spec?.kind === "txTarget") {
        const srcLabel = labelById.get(spec.srcRefId) ?? spec.srcRefId
        options.push({
          refId,
          label: `${spec.tx.label}(${srcLabel})`,
          kind: "transform",
          color: spec.tx.color,
          ownerVectorId: spec.owner.id,
        })
      }
    }
  }

  // Build arithmetic results
  for (const vec of vectors) {
    for (const op of vec.arithmetic) {
      if (op.kind === "addsub") {
        const opsResolved: ResolvedAddSub3DOperand[] = op.operands.map((oper) => {
          const r = resolveRef(oper.refId)
          return {
            refId: oper.refId,
            sign: oper.sign,
            label: r.label,
            color: r.color,
            vx: r.vx,
            vy: r.vy,
            vz: r.vz,
            originX: r.originX,
            originY: r.originY,
            originZ: r.originZ,
            missing: r.missing,
            cyclic: r.cyclic,
          }
        })
        const out = resolveRef(arith3RefId(op.id))
        arithmetic.set(op.id, {
          opId: op.id,
          ownerVectorId: vec.id,
          kind: "addsub",
          cyclic: out.cyclic,
          missingRef: out.missing,
          sumVx: out.vx,
          sumVy: out.vy,
          sumVz: out.vz,
          sumMagnitude: out.magnitude,
          sumAzimuthRad: out.azimuthRad,
          sumElevationRad: out.elevationRad,
          operands: opsResolved,
          a: null,
          b: null,
          dot: null,
          angleBetweenRad: null,
          projScalar: null,
          projVx: null,
          projVy: null,
          projVz: null,
          dotDegenerate: false,
          dotNote: null,
          crossVx: null,
          crossVy: null,
          crossVz: null,
          crossArea: null,
          crossDegenerate: false,
          crossNote: null,
        })
      } else if (op.kind === "dot") {
        const a = resolveRef(op.aRefId)
        const b = resolveRef(op.bRefId)
        const cyclic = a.cyclic || b.cyclic
        const missingRef = a.missing || b.missing
        let dot: number | null = null
        let angleBetweenRad: number | null = null
        let projScalar: number | null = null
        let projVx: number | null = null
        let projVy: number | null = null
        let projVz: number | null = null
        let dotDegenerate = false
        let dotNote: string | null = null
        if (cyclic) {
          dotNote = "Cyclic dependency detected."
        } else if (missingRef) {
          dotNote = "One or more operands were removed."
        } else {
          dot = v3Dot({ x: a.vx, y: a.vy, z: a.vz }, { x: b.vx, y: b.vy, z: b.vz })
          if (a.isZero || b.isZero) {
            dotDegenerate = true
            dotNote = "Angle and projection are undefined for a zero vector."
          } else {
            const cosT = Math.max(-1, Math.min(1, dot / (a.magnitude * b.magnitude)))
            angleBetweenRad = Math.acos(cosT)
            if (op.projectionDirection === "aOnB") {
              projScalar = dot / b.magnitude
              const k = dot / (b.magnitude * b.magnitude)
              projVx = k * b.vx
              projVy = k * b.vy
              projVz = k * b.vz
            } else {
              projScalar = dot / a.magnitude
              const k = dot / (a.magnitude * a.magnitude)
              projVx = k * a.vx
              projVy = k * a.vy
              projVz = k * a.vz
            }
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
          sumVz: 0,
          sumMagnitude: 0,
          sumAzimuthRad: null,
          sumElevationRad: null,
          operands: [],
          a,
          b,
          dot,
          angleBetweenRad,
          projScalar,
          projVx,
          projVy,
          projVz,
          dotDegenerate,
          dotNote,
          crossVx: null,
          crossVy: null,
          crossVz: null,
          crossArea: null,
          crossDegenerate: false,
          crossNote: null,
        })
      } else {
        // cross
        const a = resolveRef(op.aRefId)
        const b = resolveRef(op.bRefId)
        const out = resolveRef(arith3RefId(op.id))
        const cyclic = a.cyclic || b.cyclic
        const missingRef = a.missing || b.missing
        let crossDegenerate = false
        let crossNote: string | null = null
        if (cyclic) {
          crossNote = "Cyclic dependency detected."
        } else if (missingRef) {
          crossNote = "One or more operands were removed."
        } else if (a.isZero || b.isZero) {
          crossDegenerate = true
          crossNote = "Cross product is zero when either vector has zero length."
        } else if (out.isZero) {
          crossDegenerate = true
          crossNote = "Vectors are parallel (zero area parallelogram)."
        }
        arithmetic.set(op.id, {
          opId: op.id,
          ownerVectorId: vec.id,
          kind: "cross",
          cyclic,
          missingRef,
          sumVx: out.vx,
          sumVy: out.vy,
          sumVz: out.vz,
          sumMagnitude: out.magnitude,
          sumAzimuthRad: out.azimuthRad,
          sumElevationRad: out.elevationRad,
          operands: [],
          a,
          b,
          dot: null,
          angleBetweenRad: null,
          projScalar: null,
          projVx: null,
          projVy: null,
          projVz: null,
          dotDegenerate: false,
          dotNote: null,
          crossVx: cyclic || missingRef ? null : out.vx,
          crossVy: cyclic || missingRef ? null : out.vy,
          crossVz: cyclic || missingRef ? null : out.vz,
          crossArea: cyclic || missingRef ? null : out.magnitude,
          crossDegenerate,
          crossNote,
        })
      }
    }

    for (const tx of vec.transformations) {
      const det = matrix3x3Det(tx)
      const rank = matrix3x3Rank(tx)
      const isSingular = rank < 3
      let cyclic = false
      const targets: ResolvedTransform3DTarget[] = tx.targetRefIds.map((srcRefId) => {
        const src = resolveRef(srcRefId)
        const outRefId = tx3RefId(tx.id, srcRefId)
        const out = resolveRef(outRefId)
        if (out.cyclic) cyclic = true
        return {
          srcRefId,
          outRefId,
          src,
          transformedOriginX: out.originX,
          transformedOriginY: out.originY,
          transformedOriginZ: out.originZ,
          transformedVx: out.vx,
          transformedVy: out.vy,
          transformedVz: out.vz,
          magnitude: out.magnitude,
          azimuthRad: out.azimuthRad,
          elevationRad: out.elevationRad,
          isZero: out.isZero,
        }
      })
      let note: string | null = null
      if (cyclic) note = "Cyclic target reference ignored."
      else if (rank === 0) note = "Zero matrix collapses all vectors to the origin."
      else if (rank === 1) note = "Singular matrix (rank 1): collapses 3D space onto a line."
      else if (rank === 2) note = "Singular matrix (rank 2): collapses 3D space onto a plane."

      transforms.set(tx.id, {
        txId: tx.id,
        ownerVectorId: vec.id,
        det,
        rank,
        isSingular,
        basisE1: { x: tx.m00, y: tx.m10, z: tx.m20 },
        basisE2: { x: tx.m01, y: tx.m11, z: tx.m21 },
        basisE3: { x: tx.m02, y: tx.m12, z: tx.m22 },
        targets,
        cyclic,
        note,
      })
    }
  }

  return { refs, arithmetic, transforms, options, dependencies }
}

// ============================================================================
// 3D Geometry Helpers & Builder
// ============================================================================

function pushClippedSegment(
  lb: LineBufferBuilder,
  a: Vec3,
  b: Vec3,
  color: RGBA,
  bounds: Bounds3D,
  style: Vector3DLineStyle = "solid",
  dashLen = 0.22,
  gapLen = 0.14,
) {
  const clipped = clipSegmentToBounds3D(a, b, bounds)
  if (!clipped) return
  const [p0, p1] = clipped
  if (style === "solid") {
    lb.pushLine(p0, p1, color)
    return
  }
  const d = v3Sub(p1, p0)
  const total = v3Len(d)
  if (total < 1e-6) return
  const dir = v3Scale(d, 1 / total)
  const on = style === "dotted" ? 0.06 : dashLen
  const off = style === "dotted" ? 0.12 : gapLen
  const period = on + off
  let s = 0
  while (s < total) {
    const sEnd = Math.min(total, s + on)
    lb.pushLine(
      v3Add(p0, v3Scale(dir, s)),
      v3Add(p0, v3Scale(dir, sEnd)),
      color,
    )
    s += period
  }
}

function pushClippedArrow(
  lb: LineBufferBuilder,
  origin: Vec3,
  vec: Vec3,
  color: RGBA,
  bounds: Bounds3D,
  style: Vector3DLineStyle = "solid",
  lineWidth = 2.5,
) {
  if (!v3IsFinite(origin) || !v3IsFinite(vec)) return
  const len = v3Len(vec)
  if (len < 1e-6) return
  const tip = v3Add(origin, vec)
  pushClippedSegment(lb, origin, tip, color, bounds, style)

  // Only emit arrowhead if tip lies inside (or very close to) bounds
  const eps = 1e-4
  const tipIn =
    tip.x >= bounds.xMin - eps &&
    tip.x <= bounds.xMax + eps &&
    tip.y >= bounds.yMin - eps &&
    tip.y <= bounds.yMax + eps &&
    tip.z >= bounds.zMin - eps &&
    tip.z <= bounds.zMax + eps
  if (!tipIn) return

  const dir = v3Scale(vec, 1 / len)
  const ref: Vec3 = Math.abs(dir.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }
  const u = v3Normalize(v3Cross(dir, ref))
  const v = v3Normalize(v3Cross(dir, u))
  const scaleFactor = Math.max(0.7, Math.min(1.6, lineWidth / 2.2))
  const headLen = Math.min(len * 0.25, 0.34 * scaleFactor)
  const headRad = headLen * 0.42
  const base = v3Sub(tip, v3Scale(dir, headLen))

  const spokes = 6
  const wings: Vec3[] = []
  for (let k = 0; k < spokes; k++) {
    const ang = (k / spokes) * Math.PI * 2
    const w = v3Add(
      base,
      v3Add(v3Scale(u, Math.cos(ang) * headRad), v3Scale(v, Math.sin(ang) * headRad)),
    )
    wings.push(w)
    pushClippedSegment(lb, tip, w, color, bounds, "solid")
  }
  for (let k = 0; k < spokes; k++) {
    pushClippedSegment(lb, wings[k], wings[(k + 1) % spokes], color, bounds, "solid")
  }
}

function pushClippedQuadTranslucent(
  smb: SurfaceMeshBuilder,
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  color: RGBA,
  bounds: Bounds3D,
) {
  const nRaw = v3Cross(v3Sub(p1, p0), v3Sub(p3, p0))
  const n = v3Len(nRaw) > 1e-9 ? v3Normalize(nRaw) : { x: 0, y: 0, z: 1 }
  const makeV = (p: Vec3) => ({ p, n, c: color, s: 0, u: 0, v: 0, clipped: 0 })
  for (const tri of [
    [p0, p1, p2],
    [p0, p2, p3],
  ] as const) {
    const poly = clipTriangleToBounds3D(makeV(tri[0]), makeV(tri[1]), makeV(tri[2]), bounds)
    if (poly.length < 3) continue
    for (let k = 1; k < poly.length - 1; k++) {
      smb.pushTriangle(
        poly[0].p,
        poly[k].p,
        poly[k + 1].p,
        n,
        n,
        n,
        color,
        color,
        color,
      )
    }
  }
}

function pointInBounds(p: Vec3, b: Bounds3D): boolean {
  const eps = 1e-4
  return (
    v3IsFinite(p) &&
    p.x >= b.xMin - eps &&
    p.x <= b.xMax + eps &&
    p.y >= b.yMin - eps &&
    p.y <= b.yMax + eps &&
    p.z >= b.zMin - eps &&
    p.z <= b.zMax + eps
  )
}

function withAlpha(c: RGBA, a: number): RGBA {
  return [c[0], c[1], c[2], a]
}

function formatVec3Label(
  item: Vector3DItem,
  mag: number,
  azimuthRad: number | null,
  elevationRad: number | null,
  angleUnit: AngleUnit,
): string {
  const parts: string[] = [item.name]
  if (item.showComponentsLabel) {
    parts.push(`(${formatValue(item.vx, 2)}, ${formatValue(item.vy, 2)}, ${formatValue(item.vz, 2)})`)
  }
  if (item.showMagnitudeLabel) {
    parts.push(`|${item.name}|=${formatValue(mag, 2)}`)
  }
  if (item.showDirectionLabel && azimuthRad !== null && elevationRad !== null) {
    parts.push(`φ=${formatVector3DAngle(azimuthRad, angleUnit, 0)} θ=${formatVector3DAngle(elevationRad, angleUnit, 0)}`)
  }
  return parts.join(" ")
}

function handlesMatch(a: SelectedHandle3D | null | undefined, b: SelectedHandle3D): boolean {
  if (!a) return false
  return a.kind === b.kind && a.itemId === b.itemId
}

export function buildVector3DSceneGeometry({
  vectors,
  resolved,
  bounds,
  angleUnit,
  palette,
  lineBuilder,
  surfaceBuilder,
  screenMarkers,
  screenLabels,
  selectedHandle,
  hoveredHandle,
}: {
  vectors: Vector3DItem[]
  resolved: ResolvedVector3DSystem
  bounds: Bounds3D
  angleUnit: AngleUnit
  palette: ThemePalette
  lineBuilder: LineBufferBuilder
  surfaceBuilder: SurfaceMeshBuilder
  screenMarkers: Plot3DSceneData["screenMarkers"]
  screenLabels: Plot3DSceneData["screenLabels"]
  selectedHandle?: SelectedHandle3D | null
  hoveredHandle?: SelectedHandle3D | null
}): { drewTranslucent: boolean } {
  let drewTranslucent = false
  const labelText = palette.labelText
  const labelBg = palette.labelBg

  const pushLabel = (text: string, world: Vec3, color: RGBA = labelText, fontSizePx = 11) => {
    if (!text || !pointInBounds(world, bounds)) return
    screenLabels.push({ text, world, color, bg: labelBg, fontSizePx })
  }

  for (const item of vectors) {
    if (!item.visible) continue
    const baseColor = hexToRgba(item.color, 1)
    const origin: Vec3 = { x: item.originX, y: item.originY, z: item.originZ }
    const vec: Vec3 = { x: item.vx, y: item.vy, z: item.vz }
    const tip = v3Add(origin, vec)
    const mag = vector3DMagnitude(item.vx, item.vy, item.vz)
    const { azimuthRad, elevationRad } = vector3DSpherical(item.vx, item.vy, item.vz)

    // 1. Base vector arrow
    if (mag > VECTOR3D_EPS) {
      pushClippedArrow(lineBuilder, origin, vec, baseColor, bounds, item.lineStyle, item.lineWidth)
      const dir = v3Scale(vec, 1 / mag)
      pushLabel(
        formatVec3Label(item, mag, azimuthRad, elevationRad, angleUnit),
        v3Add(tip, v3Scale(dir, 0.24)),
        baseColor,
      )
    } else {
      pushLabel(`${item.name} (0)`, { x: origin.x, y: origin.y, z: origin.z + 0.2 }, baseColor)
    }

    // Draggable origin & tip markers
    const originHandle: SelectedHandle3D = { kind: "vector3dOrigin", itemId: item.id }
    const tipHandle: SelectedHandle3D = { kind: "vector3dTip", itemId: item.id }
    const originActive =
      handlesMatch(selectedHandle, originHandle) || handlesMatch(hoveredHandle, originHandle)
    const tipActive =
      handlesMatch(selectedHandle, tipHandle) || handlesMatch(hoveredHandle, tipHandle)

    if (pointInBounds(origin, bounds)) {
      screenMarkers.push({
        world: origin,
        radius: originActive ? 6.5 : 4.2,
        fill: originActive ? baseColor : withAlpha(palette.background, 0.9),
        stroke: originActive ? [1, 1, 1, 1] : baseColor,
        strokeWidth: originActive ? 2.2 : 1.7,
        shape: 0,
      })
    }
    if (pointInBounds(tip, bounds)) {
      screenMarkers.push({
        world: tip,
        radius: tipActive ? 7.2 : 4.8,
        fill: baseColor,
        stroke: [1, 1, 1, tipActive ? 1 : 0.85],
        strokeWidth: tipActive ? 2.4 : 1.6,
        shape: 0,
      })
    }

    // 2. Component decomposition (box guides + axis component arrows)
    const comp = item.components
    if (comp.enabled && mag > VECTOR3D_EPS) {
      const xCol: RGBA = [0.86, 0.15, 0.15, 0.9]
      const yCol: RGBA = [0.02, 0.59, 0.41, 0.9]
      const zCol: RGBA = [0.15, 0.39, 0.92, 0.9]
      const guideCol = withAlpha(baseColor, 0.42)
      const px: Vec3 = { x: origin.x + item.vx, y: origin.y, z: origin.z }
      const pxy: Vec3 = { x: origin.x + item.vx, y: origin.y + item.vy, z: origin.z }

      if (comp.showArrows) {
        if (Math.abs(item.vx) > VECTOR3D_EPS) {
          pushClippedArrow(lineBuilder, origin, { x: item.vx, y: 0, z: 0 }, xCol, bounds, "solid", 1.8)
        }
        if (Math.abs(item.vy) > VECTOR3D_EPS) {
          pushClippedArrow(lineBuilder, px, { x: 0, y: item.vy, z: 0 }, yCol, bounds, "solid", 1.8)
        }
        if (Math.abs(item.vz) > VECTOR3D_EPS) {
          pushClippedArrow(lineBuilder, pxy, { x: 0, y: 0, z: item.vz }, zCol, bounds, "solid", 1.8)
        }
      }

      if (comp.showGuides) {
        const py: Vec3 = { x: origin.x, y: origin.y + item.vy, z: origin.z }
        const pz: Vec3 = { x: origin.x, y: origin.y, z: origin.z + item.vz }
        const pxz: Vec3 = { x: origin.x + item.vx, y: origin.y, z: origin.z + item.vz }
        const pyz: Vec3 = { x: origin.x, y: origin.y + item.vy, z: origin.z + item.vz }
        pushClippedSegment(lineBuilder, py, pxy, guideCol, bounds, "dashed", 0.16, 0.12)
        pushClippedSegment(lineBuilder, px, pxz, guideCol, bounds, "dashed", 0.16, 0.12)
        pushClippedSegment(lineBuilder, py, pyz, guideCol, bounds, "dashed", 0.16, 0.12)
        pushClippedSegment(lineBuilder, pz, pxz, guideCol, bounds, "dashed", 0.16, 0.12)
        pushClippedSegment(lineBuilder, pz, pyz, guideCol, bounds, "dashed", 0.16, 0.12)
        pushClippedSegment(lineBuilder, pxz, tip, guideCol, bounds, "dashed", 0.16, 0.12)
        pushClippedSegment(lineBuilder, pyz, tip, guideCol, bounds, "dashed", 0.16, 0.12)
        if (!comp.showArrows) {
          pushClippedSegment(lineBuilder, origin, px, guideCol, bounds, "dashed", 0.16, 0.12)
          pushClippedSegment(lineBuilder, px, pxy, guideCol, bounds, "dashed", 0.16, 0.12)
          pushClippedSegment(lineBuilder, pxy, tip, guideCol, bounds, "dashed", 0.16, 0.12)
        }
      }

      if (comp.showLabels) {
        if (Math.abs(item.vx) > VECTOR3D_EPS) {
          pushLabel(`${item.name}ₓ=${formatValue(item.vx, 2)}`, {
            x: origin.x + item.vx * 0.5,
            y: origin.y,
            z: origin.z - 0.16,
          }, xCol, 10)
        }
        if (Math.abs(item.vy) > VECTOR3D_EPS) {
          pushLabel(`${item.name}ᵧ=${formatValue(item.vy, 2)}`, {
            x: px.x + 0.14,
            y: origin.y + item.vy * 0.5,
            z: origin.z - 0.16,
          }, yCol, 10)
        }
        if (Math.abs(item.vz) > VECTOR3D_EPS) {
          pushLabel(`${item.name}𝓏=${formatValue(item.vz, 2)}`, {
            x: pxy.x + 0.14,
            y: pxy.y,
            z: origin.z + item.vz * 0.5,
          }, zCol, 10)
        }
      }

      if (comp.projectToAxes) {
        pushClippedSegment(lineBuilder, tip, { x: tip.x, y: 0, z: 0 }, withAlpha(xCol, 0.45), bounds, "dotted")
        pushClippedSegment(lineBuilder, tip, { x: 0, y: tip.y, z: 0 }, withAlpha(yCol, 0.45), bounds, "dotted")
        pushClippedSegment(lineBuilder, tip, { x: 0, y: 0, z: tip.z }, withAlpha(zCol, 0.45), bounds, "dotted")
      }

      if (comp.projectToXY) {
        const drop: Vec3 = { x: tip.x, y: tip.y, z: 0 }
        const origDrop: Vec3 = { x: origin.x, y: origin.y, z: 0 }
        pushClippedSegment(lineBuilder, tip, drop, withAlpha(baseColor, 0.55), bounds, "dashed", 0.15, 0.11)
        pushClippedSegment(lineBuilder, origDrop, drop, withAlpha(baseColor, 0.5), bounds, "solid")
        if (pointInBounds(drop, bounds)) {
          screenMarkers.push({
            world: drop,
            radius: 3.2,
            fill: withAlpha(baseColor, 0.75),
            stroke: [1, 1, 1, 0.8],
            strokeWidth: 1,
            shape: 0,
          })
        }
      }
    }

    // 3. Arithmetic operations
    for (const op of item.arithmetic) {
      if (!op.visible) continue
      const res = resolved.arithmetic.get(op.id)
      if (!res || res.cyclic || res.missingRef) continue
      const opColor = hexToRgba(op.color, 1)

      if (op.kind === "addsub") {
        const ops = res.operands.filter((o) => !o.missing && !o.cyclic)
        if (ops.length === 0) continue
        const startOrigin: Vec3 = { x: ops[0].originX, y: ops[0].originY, z: ops[0].originZ }

        if (op.construction === "head-to-tail") {
          let cursor: Vec3 = { ...startOrigin }
          for (let i = 0; i < ops.length; i++) {
            const oper = ops[i]
            const stepVec: Vec3 = {
              x: oper.sign * oper.vx,
              y: oper.sign * oper.vy,
              z: oper.sign * oper.vz,
            }
            const nextCursor = v3Add(cursor, stepVec)
            if (op.showOperands) {
              const oc = withAlpha(hexToRgba(oper.color, 1), 0.78)
              pushClippedArrow(lineBuilder, cursor, stepVec, oc, bounds, "dashed", 1.8)
            }
            if (op.showIntermediate && i > 0 && i < ops.length - 1) {
              pushClippedSegment(
                lineBuilder,
                startOrigin,
                nextCursor,
                withAlpha(opColor, 0.38),
                bounds,
                "dotted",
              )
            }
            cursor = nextCursor
          }
          const sumVec: Vec3 = { x: res.sumVx, y: res.sumVy, z: res.sumVz }
          if (v3Len(sumVec) > VECTOR3D_EPS) {
            pushClippedArrow(lineBuilder, startOrigin, sumVec, opColor, bounds, op.lineStyle, op.lineWidth)
            pushLabel(
              `${op.label} (${formatValue(res.sumVx, 2)}, ${formatValue(res.sumVy, 2)}, ${formatValue(res.sumVz, 2)})`,
              v3Add(startOrigin, v3Add(sumVec, { x: 0, y: 0, z: 0.22 })),
              opColor,
            )
          }
        } else {
          // Parallelogram construction (first two operands + sum)
          if (ops.length >= 2) {
            const vA: Vec3 = {
              x: ops[0].sign * ops[0].vx,
              y: ops[0].sign * ops[0].vy,
              z: ops[0].sign * ops[0].vz,
            }
            const vB: Vec3 = {
              x: ops[1].sign * ops[1].vx,
              y: ops[1].sign * ops[1].vy,
              z: ops[1].sign * ops[1].vz,
            }
            const pA = v3Add(startOrigin, vA)
            const pB = v3Add(startOrigin, vB)
            const pAB = v3Add(startOrigin, v3Add(vA, vB))
            if (op.showOperands) {
              pushClippedArrow(lineBuilder, startOrigin, vA, withAlpha(hexToRgba(ops[0].color, 1), 0.78), bounds, "dashed", 1.8)
              pushClippedArrow(lineBuilder, startOrigin, vB, withAlpha(hexToRgba(ops[1].color, 1), 0.78), bounds, "dashed", 1.8)
            }
            pushClippedSegment(lineBuilder, pA, pAB, withAlpha(opColor, 0.52), bounds, "dashed", 0.16, 0.12)
            pushClippedSegment(lineBuilder, pB, pAB, withAlpha(opColor, 0.52), bounds, "dashed", 0.16, 0.12)
            pushClippedQuadTranslucent(
              surfaceBuilder,
              startOrigin,
              pA,
              pAB,
              pB,
              withAlpha(opColor, 0.12),
              bounds,
            )
            drewTranslucent = true
          }
          const sumVec: Vec3 = { x: res.sumVx, y: res.sumVy, z: res.sumVz }
          if (v3Len(sumVec) > VECTOR3D_EPS) {
            pushClippedArrow(lineBuilder, startOrigin, sumVec, opColor, bounds, op.lineStyle, op.lineWidth)
            pushLabel(
              `${op.label} (${formatValue(res.sumVx, 2)}, ${formatValue(res.sumVy, 2)}, ${formatValue(res.sumVz, 2)})`,
              v3Add(startOrigin, v3Add(sumVec, { x: 0, y: 0, z: 0.22 })),
              opColor,
            )
          }
        }
      } else if (op.kind === "dot" && res.a && res.b) {
        const base: Vec3 = op.useCommonOrigin
          ? { x: 0, y: 0, z: 0 }
          : { x: res.a.originX, y: res.a.originY, z: res.a.originZ }
        const vA: Vec3 = { x: res.a.vx, y: res.a.vy, z: res.a.vz }
        const vB: Vec3 = { x: res.b.vx, y: res.b.vy, z: res.b.vz }
        const lenA = v3Len(vA)
        const lenB = v3Len(vB)

        if (op.useCommonOrigin && !res.a.isZero) {
          pushClippedArrow(lineBuilder, base, vA, withAlpha(hexToRgba(res.a.color, 1), 0.7), bounds, "dashed", 1.7)
        }
        if (op.useCommonOrigin && !res.b.isZero) {
          pushClippedArrow(lineBuilder, base, vB, withAlpha(hexToRgba(res.b.color, 1), 0.7), bounds, "dashed", 1.7)
        }

        if (op.showAngleArc && res.angleBetweenRad !== null && lenA > VECTOR3D_EPS && lenB > VECTOR3D_EPS) {
          const uA = v3Scale(vA, 1 / lenA)
          const uB = v3Scale(vB, 1 / lenB)
          const arcR = Math.max(0.32, Math.min(0.85, Math.min(lenA, lenB) * 0.42))
          const cross = v3Cross(uA, uB)
          const perpDir =
            v3Len(cross) > 1e-6
              ? v3Normalize(v3Cross(v3Normalize(cross), uA))
              : (() => {
                  const ref: Vec3 = Math.abs(uA.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }
                  return v3Normalize(v3Cross(uA, ref))
                })()
          const segs = 24
          const sectorCol = withAlpha(opColor, 0.16)
          let prev = v3Add(base, v3Scale(uA, arcR))
          const nRaw = v3Cross(uA, perpDir)
          const n = v3Len(nRaw) > 1e-6 ? v3Normalize(nRaw) : { x: 0, y: 0, z: 1 }
          for (let i = 1; i <= segs; i++) {
            const th = (i / segs) * res.angleBetweenRad
            const curr = v3Add(
              base,
              v3Add(v3Scale(uA, Math.cos(th) * arcR), v3Scale(perpDir, Math.sin(th) * arcR)),
            )
            pushClippedSegment(lineBuilder, prev, curr, opColor, bounds, "solid")
            const poly = clipTriangleToBounds3D(
              { p: base, n, c: sectorCol, s: 0, u: 0, v: 0, clipped: 0 },
              { p: prev, n, c: sectorCol, s: 0, u: 0, v: 0, clipped: 0 },
              { p: curr, n, c: sectorCol, s: 0, u: 0, v: 0, clipped: 0 },
              bounds,
            )
            if (poly.length >= 3) {
              for (let k = 1; k < poly.length - 1; k++) {
                surfaceBuilder.pushTriangle(
                  poly[0].p,
                  poly[k].p,
                  poly[k + 1].p,
                  n,
                  n,
                  n,
                  sectorCol,
                  sectorCol,
                  sectorCol,
                )
              }
              drewTranslucent = true
            }
            prev = curr
          }
          if (op.showDotValue && res.dot !== null) {
            const mid = res.angleBetweenRad * 0.5
            const labelPos = v3Add(
              base,
              v3Add(
                v3Scale(uA, Math.cos(mid) * (arcR + 0.28)),
                v3Scale(perpDir, Math.sin(mid) * (arcR + 0.28)),
              ),
            )
            pushLabel(
              `${res.a.label}·${res.b.label}=${formatValue(res.dot, 2)} (${formatVector3DAngle(res.angleBetweenRad, angleUnit, 1)})`,
              labelPos,
              opColor,
              10.5,
            )
          }
        } else if (op.showDotValue && res.dot !== null) {
          pushLabel(`${res.a.label}·${res.b.label}=${formatValue(res.dot, 2)}`, v3Add(base, { x: 0, y: 0, z: 0.3 }), opColor, 10.5)
        }

        if (
          op.showProjection &&
          res.projVx !== null &&
          res.projVy !== null &&
          res.projVz !== null
        ) {
          const pv: Vec3 = { x: res.projVx, y: res.projVy, z: res.projVz }
          const srcTip = v3Add(base, op.projectionDirection === "aOnB" ? vA : vB)
          const projTip = v3Add(base, pv)
          if (v3Len(pv) > VECTOR3D_EPS) {
            pushClippedArrow(lineBuilder, base, pv, opColor, bounds, "solid", op.lineWidth)
          }
          pushClippedSegment(lineBuilder, srcTip, projTip, withAlpha(opColor, 0.7), bounds, "dashed", 0.14, 0.1)
          if (res.projScalar !== null) {
            pushLabel(
              `proj=${formatValue(res.projScalar, 2)}`,
              v3Add(projTip, { x: 0, y: 0, z: -0.18 }),
              opColor,
              10,
            )
          }
        }
      } else if (op.kind === "cross" && res.a && res.b) {
        const base: Vec3 = op.useCommonOrigin
          ? { x: 0, y: 0, z: 0 }
          : { x: res.a.originX, y: res.a.originY, z: res.a.originZ }
        const vA: Vec3 = { x: res.a.vx, y: res.a.vy, z: res.a.vz }
        const vB: Vec3 = { x: res.b.vx, y: res.b.vy, z: res.b.vz }

        if (op.useCommonOrigin && !res.a.isZero) {
          pushClippedArrow(lineBuilder, base, vA, withAlpha(hexToRgba(res.a.color, 1), 0.72), bounds, "dashed", 1.7)
        }
        if (op.useCommonOrigin && !res.b.isZero) {
          pushClippedArrow(lineBuilder, base, vB, withAlpha(hexToRgba(res.b.color, 1), 0.72), bounds, "dashed", 1.7)
        }

        if (op.showParallelogram && !res.a.isZero && !res.b.isZero) {
          const pA = v3Add(base, vA)
          const pB = v3Add(base, vB)
          const pAB = v3Add(base, v3Add(vA, vB))
          pushClippedQuadTranslucent(
            surfaceBuilder,
            base,
            pA,
            pAB,
            pB,
            withAlpha(opColor, 0.2),
            bounds,
          )
          drewTranslucent = true
          pushClippedSegment(lineBuilder, pA, pAB, withAlpha(opColor, 0.75), bounds, "dashed", 0.16, 0.12)
          pushClippedSegment(lineBuilder, pB, pAB, withAlpha(opColor, 0.75), bounds, "dashed", 0.16, 0.12)
          if (op.showAreaLabel && res.crossArea !== null) {
            const center = v3Add(base, v3Scale(v3Add(vA, vB), 0.5))
            pushLabel(`Area=${formatValue(res.crossArea, 2)}`, center, opColor, 10.5)
          }
        }

        if (
          op.showCrossVector &&
          res.crossVx !== null &&
          res.crossVy !== null &&
          res.crossVz !== null
        ) {
          const cv: Vec3 = { x: res.crossVx, y: res.crossVy, z: res.crossVz }
          if (v3Len(cv) > VECTOR3D_EPS) {
            pushClippedArrow(lineBuilder, base, cv, opColor, bounds, op.lineStyle, op.lineWidth)
            pushLabel(
              `${op.label}=${res.a.label}×${res.b.label} (${formatValue(cv.x, 2)}, ${formatValue(cv.y, 2)}, ${formatValue(cv.z, 2)})`,
              v3Add(base, v3Add(cv, { x: 0, y: 0, z: 0.22 })),
              opColor,
            )
          }
        }
      }
    }

    // 4. 3×3 Matrix transformations
    for (const tx of item.transformations) {
      if (!tx.visible) continue
      const res = resolved.transforms.get(tx.id)
      if (!res || res.cyclic) continue
      const txColor = hexToRgba(tx.color, 1)

      if (tx.showGrid) {
        const gCol = withAlpha(txColor, 0.26)
        const minR = -2
        const maxR = 2
        const steps = 16
        const sampleLine = (p0: Vec3, p1: Vec3) => {
          let prev = applyMatrix3x3(tx, p0.x, p0.y, p0.z)
          for (let s = 1; s <= steps; s++) {
            const t = s / steps
            const curr = applyMatrix3x3(
              tx,
              p0.x + (p1.x - p0.x) * t,
              p0.y + (p1.y - p0.y) * t,
              p0.z + (p1.z - p0.z) * t,
            )
            pushClippedSegment(lineBuilder, prev, curr, gCol, bounds, "solid")
            prev = curr
          }
        }
        // Transformed XY, XZ, YZ cage slices at integer coords
        for (let k = minR; k <= maxR; k++) {
          sampleLine({ x: k, y: minR, z: 0 }, { x: k, y: maxR, z: 0 })
          sampleLine({ x: minR, y: k, z: 0 }, { x: maxR, y: k, z: 0 })
          sampleLine({ x: k, y: 0, z: minR }, { x: k, y: 0, z: maxR })
          sampleLine({ x: 0, y: k, z: minR }, { x: 0, y: k, z: maxR })
        }
      }

      if (tx.showBasis) {
        const o: Vec3 = { x: 0, y: 0, z: 0 }
        const e1Col: RGBA = [0.86, 0.15, 0.15, 0.9]
        const e2Col: RGBA = [0.02, 0.59, 0.41, 0.9]
        const e3Col: RGBA = [0.15, 0.39, 0.92, 0.9]
        if (v3Len(res.basisE1) > VECTOR3D_EPS) {
          pushClippedArrow(lineBuilder, o, res.basisE1, e1Col, bounds, "solid", 2)
          pushLabel(`${tx.label}e₁`, v3Add(res.basisE1, { x: 0.14, y: 0, z: 0.14 }), e1Col, 10)
        }
        if (v3Len(res.basisE2) > VECTOR3D_EPS) {
          pushClippedArrow(lineBuilder, o, res.basisE2, e2Col, bounds, "solid", 2)
          pushLabel(`${tx.label}e₂`, v3Add(res.basisE2, { x: 0.14, y: 0, z: 0.14 }), e2Col, 10)
        }
        if (v3Len(res.basisE3) > VECTOR3D_EPS) {
          pushClippedArrow(lineBuilder, o, res.basisE3, e3Col, bounds, "solid", 2)
          pushLabel(`${tx.label}e₃`, v3Add(res.basisE3, { x: 0.14, y: 0, z: 0.14 }), e3Col, 10)
        }
      }

      for (const tgt of res.targets) {
        if (tgt.src.missing || tgt.src.cyclic) continue
        if (tx.showOriginal && !tgt.src.isZero) {
          pushClippedArrow(
            lineBuilder,
            { x: tgt.src.originX, y: tgt.src.originY, z: tgt.src.originZ },
            { x: tgt.src.vx, y: tgt.src.vy, z: tgt.src.vz },
            withAlpha(hexToRgba(tgt.src.color, 1), 0.38),
            bounds,
            "dashed",
            1.6,
          )
        }
        if (tx.showTransformed && !tgt.isZero) {
          const to: Vec3 = {
            x: tgt.transformedOriginX,
            y: tgt.transformedOriginY,
            z: tgt.transformedOriginZ,
          }
          const tv: Vec3 = {
            x: tgt.transformedVx,
            y: tgt.transformedVy,
            z: tgt.transformedVz,
          }
          pushClippedArrow(lineBuilder, to, tv, txColor, bounds, tx.lineStyle, tx.lineWidth)
          pushLabel(`${tx.label}(${tgt.src.label})`, v3Add(to, v3Add(tv, { x: 0, y: 0, z: 0.22 })), txColor)
        }
      }
    }
  }

  return { drewTranslucent }
}
