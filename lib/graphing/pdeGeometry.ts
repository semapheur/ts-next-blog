import {
  samplePdeField,
  samplePdeSnapshotAtTime,
  interpolatePdeBuffer,
} from "./pdeSolvers"
import {
  pdeNormalizedToWorld,
  type Pde3DItem,
  type PdeProbe3D,
  type PdeSolutionField,
} from "./pdeTypes"
import {
  clipSegmentToBounds3D,
  clipTriangleToBounds3D,
  type LineBufferBuilder,
  type SurfaceMeshBuilder,
} from "./plot3dGeometry"
import { sampleColormap3D, v3Add, v3Cross, v3Len, v3Normalize, v3Scale, v3Sub } from "./plot3dMath"
import type { Bounds3D, Plot3DSceneData, SelectedHandle3D, Vec3 } from "./plot3dTypes"
import { hexToRgba, type RGBA, type ThemePalette } from "./types"

export interface BuildPdeSceneParams {
  item: Pde3DItem
  field: PdeSolutionField
  bounds: Bounds3D
  palette: ThemePalette
  lineBuilder: LineBufferBuilder
  contourBuilder?: LineBufferBuilder
  surfaceBuilder: SurfaceMeshBuilder
  screenMarkers: Plot3DSceneData["screenMarkers"]
  screenLabels: Plot3DSceneData["screenLabels"]
  selectedHandle: SelectedHandle3D | null
}

export interface BuildPdeSceneResult {
  drewTranslucent: boolean
  legendRange: { min: number; max: number; variable: string } | null
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function emitClippedTriangle(
  surfaceBuilder: SurfaceMeshBuilder,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  na: Vec3,
  nb: Vec3,
  nc: Vec3,
  ca: RGBA,
  cb: RGBA,
  cc: RGBA,
  bounds: Bounds3D,
): boolean {
  const poly = clipTriangleToBounds3D(
    { p: a, n: na, c: ca, s: 0, u: 0, v: 0, clipped: 0 },
    { p: b, n: nb, c: cb, s: 0, u: 0, v: 0, clipped: 0 },
    { p: c, n: nc, c: cc, s: 0, u: 0, v: 0, clipped: 0 },
    bounds,
  )
  if (poly.length < 3) return false
  let drewTranslucent = false
  const v0 = poly[0]
  const n0 = v3Normalize(v0.n)
  for (let k = 1; k < poly.length - 1; k++) {
    const v1 = poly[k]
    const v2 = poly[k + 1]
    const n1 = v3Normalize(v1.n)
    const n2 = v3Normalize(v2.n)
    const avgAlpha = (v0.c[3] + v1.c[3] + v2.c[3]) / 3
    if (avgAlpha > 0.005 && avgAlpha < 0.99) drewTranslucent = true
    surfaceBuilder.pushTriangle(v0.p, v1.p, v2.p, n0, n1, n2, v0.c, v1.c, v2.c)
  }
  return drewTranslucent
}

function emitClippedLine(
  builder: LineBufferBuilder,
  a: Vec3,
  b: Vec3,
  colorA: RGBA,
  colorB: RGBA,
  bounds: Bounds3D,
): void {
  const seg = clipSegmentToBounds3D(a, b, bounds)
  if (!seg) return
  builder.pushLine(seg[0], seg[1], colorA, colorB)
}

function emitClippedArrow(
  builder: LineBufferBuilder,
  origin: Vec3,
  vec: Vec3,
  color: RGBA,
  bounds: Bounds3D,
  headRatio = 0.25,
): void {
  const len = v3Len(vec)
  if (!Number.isFinite(len) || len < 1e-6) return
  const tip = v3Add(origin, vec)
  const shaft = clipSegmentToBounds3D(origin, tip, bounds)
  if (!shaft) return
  builder.pushLine(shaft[0], shaft[1], color, color)

  const dir = v3Scale(vec, 1 / len)
  const ref: Vec3 = Math.abs(dir.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }
  const u = v3Normalize(v3Cross(dir, ref))
  const v = v3Normalize(v3Cross(dir, u))
  const headLen = Math.min(len * headRatio, 0.32)
  const headRad = headLen * 0.42
  const base = v3Sub(tip, v3Scale(dir, headLen))

  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2
    const wing = v3Add(
      base,
      v3Add(v3Scale(u, Math.cos(ang) * headRad), v3Scale(v, Math.sin(ang) * headRad)),
    )
    const seg = clipSegmentToBounds3D(tip, wing, bounds)
    if (seg) builder.pushLine(seg[0], seg[1], color, color)
  }
}

function emitIsoSegment2D(
  contourBuilder: LineBufferBuilder,
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  v0: number,
  v1: number,
  v2: number,
  v3: number,
  level: number,
  color: RGBA,
  bounds: Bounds3D,
  projectZ?: number,
): void {
  // Quad corners ordered (0,0)=p0, (1,0)=p1, (1,1)=p2, (0,1)=p3
  const pts: Vec3[] = []
  const edges: Array<[Vec3, Vec3, number, number]> = [
    [p0, p1, v0, v1],
    [p1, p2, v1, v2],
    [p2, p3, v2, v3],
    [p3, p0, v3, v0],
  ]
  for (const [a, b, va, vb] of edges) {
    const da = va - level
    const db = vb - level
    if ((da < 0 && db < 0) || (da > 0 && db > 0)) continue
    if (Math.abs(da) < 1e-12 && Math.abs(db) < 1e-12) continue
    const t = Math.max(0, Math.min(1, da / (da - db)))
    pts.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: projectZ !== undefined ? projectZ : a.z + (b.z - a.z) * t,
    })
  }
  if (pts.length === 2) {
    emitClippedLine(contourBuilder, pts[0], pts[1], color, color, bounds)
  } else if (pts.length === 4) {
    emitClippedLine(contourBuilder, pts[0], pts[1], color, color, bounds)
    emitClippedLine(contourBuilder, pts[2], pts[3], color, color, bounds)
  }
}

function resolveColorRange(
  item: Pde3DItem,
  snapMin: number,
  snapMax: number,
): { min: number; max: number } {
  if (item.visual.valueRangeMode === "manual") {
    const lo = Number.isFinite(item.visual.valueMin) ? item.visual.valueMin : -1
    const hi = Number.isFinite(item.visual.valueMax) ? item.visual.valueMax : 1
    return hi > lo + 1e-9 ? { min: lo, max: hi } : { min: lo - 0.5, max: lo + 0.5 }
  }
  let lo = Number.isFinite(snapMin) ? snapMin : -1
  let hi = Number.isFinite(snapMax) ? snapMax : 1
  if (Math.abs(hi - lo) < 1e-6) {
    lo -= 0.5
    hi += 0.5
  }
  return { min: lo, max: hi }
}

function computeContrastContourColor(palette: ThemePalette, alpha = 0.72): RGBA {
  const lum = 0.2126 * palette.background[0] + 0.7152 * palette.background[1] + 0.0722 * palette.background[2]
  return lum < 0.45 ? [0.96, 0.98, 1.0, alpha] : [0.08, 0.1, 0.14, alpha]
}

function formatCompact(v: number): string {
  if (!Number.isFinite(v)) return "NaN"
  if (Math.abs(v) < 1e-4) return "0"
  if (Math.abs(v) >= 1000 || Math.abs(v) < 0.01) return v.toExponential(2)
  return v.toFixed(2)
}

/** Shared world-position resolver for PDE inspection probes (matches gizmo dragging). */
export function computePdeProbeWorldPos(
  item: Pde3DItem,
  field: PdeSolutionField | undefined,
  probe: PdeProbe3D,
): Vec3 {
  const dom = field ? field.domain : item.domain
  const dim = field ? field.dimension : item.dimension
  const x = dom.xMin + probe.u * (dom.xMax - dom.xMin)
  const activeVar = item.variables.includes(item.visual.activeVariable)
    ? item.visual.activeVariable
    : (item.variables[0] ?? "u")
  const t = item.playback.currentTime
  const hs = item.visual.surfaceHeightScale

  if (dim === 1) {
    const val = field ? samplePdeField(field, activeVar, x, 0, 0, t).value : 0
    if (item.visual.mode === "spacetime" && item.timeDependent) {
      const tSpan = Math.max(1e-9, item.domain.tEnd - item.domain.tStart)
      const tNorm = clamp01((t - item.domain.tStart) / tSpan)
      const y = item.domain.yMin + tNorm * (item.domain.yMax - item.domain.yMin)
      return { x, y, z: hs * val }
    }
    return { x, y: 0, z: hs * val }
  }

  const y = dom.yMin + probe.v * (dom.yMax - dom.yMin)
  if (dim === 2) {
    if (item.visual.mode === "heatmap" || item.visual.mode === "vector-field" || item.visual.mode === "streamlines") {
      return { x, y, z: 0 }
    }
    const val = field ? samplePdeField(field, activeVar, x, y, 0, t).value : 0
    return { x, y, z: hs * val }
  }

  return pdeNormalizedToWorld(dom, probe.u, probe.v, probe.w)
}

/** Shared world-position resolver for 3D PDE slice plane center handles. */
export function computePdeSliceHandleWorldPos(
  item: Pde3DItem,
  field: PdeSolutionField | undefined,
  axis: "x" | "y" | "z",
): Vec3 {
  const dom = field ? field.domain : item.domain
  const cx = (dom.xMin + dom.xMax) * 0.5
  const cy = (dom.yMin + dom.yMax) * 0.5
  const cz = (dom.zMin + dom.zMax) * 0.5
  const off = clamp01(item.visual.slicePlanes[axis].offset)
  if (axis === "x") return { x: dom.xMin + off * (dom.xMax - dom.xMin), y: cy, z: cz }
  if (axis === "y") return { x: cx, y: dom.yMin + off * (dom.yMax - dom.yMin), z: cz }
  return { x: cx, y: cy, z: dom.zMin + off * (dom.zMax - dom.zMin) }
}

// ============================================================================
// Marching Tetrahedra (6-tetrahedron cube decomposition for 3D isosurfaces)
// ============================================================================

const CUBE_TETS: ReadonlyArray<[number, number, number, number]> = [
  [0, 5, 1, 6],
  [0, 1, 2, 6],
  [0, 2, 3, 6],
  [0, 3, 7, 6],
  [0, 7, 4, 6],
  [0, 4, 5, 6],
]

function lerpPos(a: Vec3, b: Vec3, va: number, vb: number, iso: number): Vec3 {
  const denom = vb - va
  const t = Math.abs(denom) < 1e-12 ? 0.5 : clamp01((iso - va) / denom)
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  }
}

function lerpVec(a: Vec3, b: Vec3, va: number, vb: number, iso: number): Vec3 {
  const denom = vb - va
  const t = Math.abs(denom) < 1e-12 ? 0.5 : clamp01((iso - va) / denom)
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  }
}

function emitIsoTet(
  surfaceBuilder: SurfaceMeshBuilder,
  p: Vec3[],
  n: Vec3[],
  v: number[],
  iso: number,
  color: RGBA,
  bounds: Bounds3D,
): boolean {
  const inside: number[] = []
  const outside: number[] = []
  for (let i = 0; i < 4; i++) {
    if (v[i] >= iso) inside.push(i)
    else outside.push(i)
  }
  if (inside.length === 0 || inside.length === 4) return false

  let drewTranslucent = false
  const emitTri = (pa: Vec3, pb: Vec3, pc: Vec3, na: Vec3, nb: Vec3, nc: Vec3) => {
    const faceN = v3Cross(v3Sub(pb, pa), v3Sub(pc, pa))
    const avgN = v3Add(v3Add(na, nb), nc)
    if (v3Dot(faceN, avgN) < 0) {
      if (emitClippedTriangle(surfaceBuilder, pa, pc, pb, na, nc, nb, color, color, color, bounds)) {
        drewTranslucent = true
      }
    } else {
      if (emitClippedTriangle(surfaceBuilder, pa, pb, pc, na, nb, nc, color, color, color, bounds)) {
        drewTranslucent = true
      }
    }
  }

  if (inside.length === 1 || inside.length === 3) {
    const single = inside.length === 1 ? inside[0] : outside[0]
    const others = inside.length === 1 ? outside : inside
    const a = lerpPos(p[single], p[others[0]], v[single], v[others[0]], iso)
    const b = lerpPos(p[single], p[others[1]], v[single], v[others[1]], iso)
    const c = lerpPos(p[single], p[others[2]], v[single], v[others[2]], iso)
    const na = lerpVec(n[single], n[others[0]], v[single], v[others[0]], iso)
    const nb = lerpVec(n[single], n[others[1]], v[single], v[others[1]], iso)
    const nc = lerpVec(n[single], n[others[2]], v[single], v[others[2]], iso)
    emitTri(a, b, c, na, nb, nc)
  } else {
    // 2 inside, 2 outside -> quad split into 2 triangles
    const i0 = inside[0]
    const i1 = inside[1]
    const o0 = outside[0]
    const o1 = outside[1]
    const p00 = lerpPos(p[i0], p[o0], v[i0], v[o0], iso)
    const p01 = lerpPos(p[i0], p[o1], v[i0], v[o1], iso)
    const p10 = lerpPos(p[i1], p[o0], v[i1], v[o0], iso)
    const p11 = lerpPos(p[i1], p[o1], v[i1], v[o1], iso)
    const n00 = lerpVec(n[i0], n[o0], v[i0], v[o0], iso)
    const n01 = lerpVec(n[i0], n[o1], v[i0], v[o1], iso)
    const n10 = lerpVec(n[i1], n[o0], v[i1], v[o0], iso)
    const n11 = lerpVec(n[i1], n[o1], v[i1], v[o1], iso)
    emitTri(p00, p01, p11, n00, n01, n11)
    emitTri(p00, p11, p10, n00, n11, n10)
  }
  return drewTranslucent
}

function v3Dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

function sampleFieldVector(
  field: PdeSolutionField,
  item: Pde3DItem,
  snapActive: Float32Array,
  snapVx: Float32Array | null,
  snapVy: Float32Array | null,
  snapVz: Float32Array | null,
  x: number,
  y: number,
  z: number,
): Vec3 {
  if (snapVx && snapVy) {
    return {
      x: interpolatePdeBuffer(snapVx, field, x, y, z),
      y: interpolatePdeBuffer(snapVy, field, x, y, z),
      z: field.dimension === 3 && snapVz ? interpolatePdeBuffer(snapVz, field, x, y, z) : 0,
    }
  }
  const hx = field.dx * 0.5
  const hy = field.dimension >= 2 ? field.dy * 0.5 : 1
  const hz = field.dimension >= 3 ? field.dz * 0.5 : 1
  const ux = (interpolatePdeBuffer(snapActive, field, x + hx, y, z) - interpolatePdeBuffer(snapActive, field, x - hx, y, z)) / (2 * hx)
  const uy = field.dimension >= 2
    ? (interpolatePdeBuffer(snapActive, field, x, y + hy, z) - interpolatePdeBuffer(snapActive, field, x, y - hy, z)) / (2 * hy)
    : 0
  const uz = field.dimension >= 3
    ? (interpolatePdeBuffer(snapActive, field, x, y, z + hz) - interpolatePdeBuffer(snapActive, field, x, y, z - hz)) / (2 * hz)
    : 0
  return { x: ux, y: uy, z: uz }
}

// ============================================================================
// Main Geometry Builder
// ============================================================================

export function buildPdeSceneGeometry(params: BuildPdeSceneParams): BuildPdeSceneResult {
  const {
    item,
    field,
    bounds,
    palette,
    lineBuilder,
    contourBuilder,
    surfaceBuilder,
    screenMarkers,
    screenLabels,
    selectedHandle,
  } = params

  if (
    !item.visible ||
    field.snapshots.length === 0 ||
    field.status === "diverged" ||
    field.status === "error" ||
    field.status === "unsupported"
  ) {
    return { drewTranslucent: false, legendRange: null }
  }

  const activeVar = field.variables.includes(item.visual.activeVariable)
    ? item.visual.activeVariable
    : field.variables[0]
  if (!activeVar) return { drewTranslucent: false, legendRange: null }

  const t = item.playback.currentTime
  const snap = samplePdeSnapshotAtTime(field, activeVar, t)
  if (!snap) return { drewTranslucent: false, legendRange: null }

  const { min: vMin, max: vMax } = resolveColorRange(item, snap.min, snap.max)
  const vSpan = Math.max(1e-9, vMax - vMin)
  const cm = item.visual.colormap
  const rev = item.visual.reverseColormap
  const opacity = clamp01(item.visual.opacity)
  const hs = item.visual.surfaceHeightScale
  const stride = Math.max(1, Math.floor(item.visual.viewStride))
  const dom = field.domain
  const contourColor = computeContrastContourColor(palette, 0.72)
  const projectedContourColor = computeContrastContourColor(palette, 0.55)
  const cBuilder = contourBuilder ?? lineBuilder
  let drewTranslucent = false

  const colorForValue = (val: number, alpha = opacity): RGBA =>
    sampleColormap3D(cm, clamp01((val - vMin) / vSpan), alpha, rev)

  // --------------------------------------------------------------------------
  // 1D Spatial Solutions (Curve / Space-Time Surface)
  // --------------------------------------------------------------------------
  if (field.dimension === 1) {
    const nx = field.nx
    const mode = item.visual.mode
    if (mode === "spacetime" && field.timeDependent && field.snapshots.length >= 2) {
      const snaps = field.snapshots
      const nt = snaps.length
      const tStride = Math.max(1, Math.floor(stride))
      const yMin = item.domain.yMin
      const yMax = item.domain.yMax
      const tMin = snaps[0].time
      const tMax = snaps[nt - 1].time
      const tSpan = Math.max(1e-9, tMax - tMin)

      const xs: number[] = []
      for (let ix = 0; ix < nx; ix += stride) xs.push(ix)
      if (xs[xs.length - 1] !== nx - 1) xs.push(nx - 1)
      const ts: number[] = []
      for (let it = 0; it < nt; it += tStride) ts.push(it)
      if (ts[ts.length - 1] !== nt - 1) ts.push(nt - 1)

      const rows = ts.length
      const cols = xs.length
      const gridP: Vec3[] = new Array(rows * cols)
      const gridV: number[] = new Array(rows * cols)
      const gridN: Vec3[] = new Array(rows * cols)

      for (let r = 0; r < rows; r++) {
        const s = snaps[ts[r]]
        const arr = s.values[activeVar]
        const y = yMin + ((s.time - tMin) / tSpan) * (yMax - yMin)
        for (let c = 0; c < cols; c++) {
          const ix = xs[c]
          const x = dom.xMin + (ix / (nx - 1)) * (dom.xMax - dom.xMin)
          const val = arr ? arr[ix] : 0
          gridP[r * cols + c] = { x, y, z: hs * val }
          gridV[r * cols + c] = val
          gridN[r * cols + c] = { x: 0, y: 0, z: 1 }
        }
      }

      // Compute smooth finite-difference normals
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const pL = gridP[r * cols + Math.max(0, c - 1)]
          const pR = gridP[r * cols + Math.min(cols - 1, c + 1)]
          const pD = gridP[Math.max(0, r - 1) * cols + c]
          const pU = gridP[Math.min(rows - 1, r + 1) * cols + c]
          const tx = v3Sub(pR, pL)
          const ty = v3Sub(pU, pD)
          const n = v3Cross(tx, ty)
          gridN[r * cols + c] = v3Len(n) > 1e-8 ? v3Normalize(n) : { x: 0, y: 0, z: 1 }
        }
      }

      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const i00 = r * cols + c
          const i10 = r * cols + c + 1
          const i11 = (r + 1) * cols + c + 1
          const i01 = (r + 1) * cols + c
          const c00 = colorForValue(gridV[i00])
          const c10 = colorForValue(gridV[i10])
          const c11 = colorForValue(gridV[i11])
          const c01 = colorForValue(gridV[i01])
          if (emitClippedTriangle(surfaceBuilder, gridP[i00], gridP[i10], gridP[i11], gridN[i00], gridN[i10], gridN[i11], c00, c10, c11, bounds)) drewTranslucent = true
          if (emitClippedTriangle(surfaceBuilder, gridP[i00], gridP[i11], gridP[i01], gridN[i00], gridN[i11], gridN[i01], c00, c11, c01, bounds)) drewTranslucent = true

          if (item.visual.showContours && item.visual.contourInterval > 1e-6) {
            const iv = item.visual.contourInterval
            const qMin = Math.min(gridV[i00], gridV[i10], gridV[i11], gridV[i01])
            const qMax = Math.max(gridV[i00], gridV[i10], gridV[i11], gridV[i01])
            const k0 = Math.ceil(qMin / iv)
            const k1 = Math.floor(qMax / iv)
            for (let k = k0; k <= k1; k++) {
              const lvl = k * iv
              emitIsoSegment2D(cBuilder, gridP[i00], gridP[i10], gridP[i11], gridP[i01], gridV[i00], gridV[i10], gridV[i11], gridV[i01], lvl, contourColor, bounds)
              if (item.visual.projectedContoursXY) {
                emitIsoSegment2D(cBuilder, gridP[i00], gridP[i10], gridP[i11], gridP[i01], gridV[i00], gridV[i10], gridV[i11], gridV[i01], lvl, projectedContourColor, bounds, bounds.zMin + 0.01)
              }
            }
          }
        }
      }

      // Highlight current playback time slice ribbon across space-time surface
      const tNorm = clamp01((snap.time - tMin) / tSpan)
      const yCur = yMin + tNorm * (yMax - yMin)
      const ribbonCol = hexToRgba("#ffffff", 0.95)
      for (let ix = 0; ix < nx - 1; ix++) {
        const x0 = dom.xMin + (ix / (nx - 1)) * (dom.xMax - dom.xMin)
        const x1 = dom.xMin + ((ix + 1) / (nx - 1)) * (dom.xMax - dom.xMin)
        emitClippedLine(
          lineBuilder,
          { x: x0, y: yCur, z: hs * snap.data[ix] + 0.02 },
          { x: x1, y: yCur, z: hs * snap.data[ix + 1] + 0.02 },
          ribbonCol,
          ribbonCol,
          bounds,
        )
      }
    } else {
      // 1D curve at current time
      for (let ix = 0; ix < nx - 1; ix++) {
        const x0 = dom.xMin + (ix / (nx - 1)) * (dom.xMax - dom.xMin)
        const x1 = dom.xMin + ((ix + 1) / (nx - 1)) * (dom.xMax - dom.xMin)
        const v0 = snap.data[ix]
        const v1 = snap.data[ix + 1]
        emitClippedLine(
          lineBuilder,
          { x: x0, y: 0, z: hs * v0 },
          { x: x1, y: 0, z: hs * v1 },
          colorForValue(v0, 1),
          colorForValue(v1, 1),
          bounds,
        )
      }
    }
  }

  // --------------------------------------------------------------------------
  // 2D Spatial Solutions (Height / Heatmap / Contours / Vector / Streamlines)
  // --------------------------------------------------------------------------
  if (field.dimension === 2) {
    const mode = item.visual.mode
    const isVector = mode === "vector-field" || mode === "streamlines"
    const flatHeatmap = mode === "heatmap"
    const showSurface = !isVector

    if (showSurface) {
      const xs: number[] = []
      const ys: number[] = []
      for (let ix = 0; ix < field.nx; ix += stride) xs.push(ix)
      if (xs[xs.length - 1] !== field.nx - 1) xs.push(field.nx - 1)
      for (let iy = 0; iy < field.ny; iy += stride) ys.push(iy)
      if (ys[ys.length - 1] !== field.ny - 1) ys.push(field.ny - 1)

      const rows = ys.length
      const cols = xs.length
      const gridP: Vec3[] = new Array(rows * cols)
      const gridV: number[] = new Array(rows * cols)
      const gridN: Vec3[] = new Array(rows * cols)

      for (let r = 0; r < rows; r++) {
        const iy = ys[r]
        const y = dom.yMin + (iy / (field.ny - 1)) * (dom.yMax - dom.yMin)
        for (let c = 0; c < cols; c++) {
          const ix = xs[c]
          const x = dom.xMin + (ix / (field.nx - 1)) * (dom.xMax - dom.xMin)
          const val = snap.data[iy * field.nx + ix]
          gridP[r * cols + c] = { x, y, z: flatHeatmap ? 0 : hs * val }
          gridV[r * cols + c] = val
          gridN[r * cols + c] = { x: 0, y: 0, z: 1 }
        }
      }

      if (!flatHeatmap) {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const pL = gridP[r * cols + Math.max(0, c - 1)]
            const pR = gridP[r * cols + Math.min(cols - 1, c + 1)]
            const pD = gridP[Math.max(0, r - 1) * cols + c]
            const pU = gridP[Math.min(rows - 1, r + 1) * cols + c]
            const n = v3Cross(v3Sub(pR, pL), v3Sub(pU, pD))
            gridN[r * cols + c] = v3Len(n) > 1e-8 ? v3Normalize(n) : { x: 0, y: 0, z: 1 }
          }
        }
      }

      const drawContours =
        (item.visual.showContours || mode === "height-contours") &&
        item.visual.contourInterval > 1e-6
      const iv = item.visual.contourInterval

      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const i00 = r * cols + c
          const i10 = r * cols + c + 1
          const i11 = (r + 1) * cols + c + 1
          const i01 = (r + 1) * cols + c
          const c00 = colorForValue(gridV[i00])
          const c10 = colorForValue(gridV[i10])
          const c11 = colorForValue(gridV[i11])
          const c01 = colorForValue(gridV[i01])
          if (emitClippedTriangle(surfaceBuilder, gridP[i00], gridP[i10], gridP[i11], gridN[i00], gridN[i10], gridN[i11], c00, c10, c11, bounds)) drewTranslucent = true
          if (emitClippedTriangle(surfaceBuilder, gridP[i00], gridP[i11], gridP[i01], gridN[i00], gridN[i11], gridN[i01], c00, c11, c01, bounds)) drewTranslucent = true

          if (drawContours) {
            const qMin = Math.min(gridV[i00], gridV[i10], gridV[i11], gridV[i01])
            const qMax = Math.max(gridV[i00], gridV[i10], gridV[i11], gridV[i01])
            const k0 = Math.ceil(qMin / iv)
            const k1 = Math.floor(qMax / iv)
            for (let k = k0; k <= k1; k++) {
              const lvl = k * iv
              emitIsoSegment2D(cBuilder, gridP[i00], gridP[i10], gridP[i11], gridP[i01], gridV[i00], gridV[i10], gridV[i11], gridV[i01], lvl, contourColor, bounds, flatHeatmap ? 0.015 : undefined)
              if (item.visual.projectedContoursXY && !flatHeatmap) {
                emitIsoSegment2D(cBuilder, gridP[i00], gridP[i10], gridP[i11], gridP[i01], gridV[i00], gridV[i10], gridV[i11], gridV[i01], lvl, projectedContourColor, bounds, bounds.zMin + 0.01)
              }
            }
          }
        }
      }
    } else {
      // 2D vector field or streamlines
      const vxSnap = item.visual.vectorCompX ? samplePdeSnapshotAtTime(field, item.visual.vectorCompX, t) : null
      const vySnap = item.visual.vectorCompY ? samplePdeSnapshotAtTime(field, item.visual.vectorCompY, t) : null
      const density = Math.max(3, Math.min(18, Math.round(item.visual.vectorDensity)))
      const scale = item.visual.vectorScale

      if (mode === "vector-field") {
        const cellStep = Math.min((dom.xMax - dom.xMin) / density, (dom.yMax - dom.yMin) / density)
        for (let j = 0; j < density; j++) {
          const y = dom.yMin + ((j + 0.5) / density) * (dom.yMax - dom.yMin)
          for (let i = 0; i < density; i++) {
            const x = dom.xMin + ((i + 0.5) / density) * (dom.xMax - dom.xMin)
            const vec = sampleFieldVector(field, item, snap.data, vxSnap?.data ?? null, vySnap?.data ?? null, null, x, y, 0)
            const mag = v3Len(vec)
            if (mag < 1e-6) continue
            const targetLen = Math.min(cellStep * 0.92, mag * scale)
            const scaled = v3Scale(vec, targetLen / mag)
            const val = interpolatePdeBuffer(snap.data, field, x, y, 0)
            emitClippedArrow(lineBuilder, { x, y, z: 0 }, scaled, colorForValue(val, 0.95), bounds)
          }
        }
      } else {
        // RK2 streamlines
        const seeds = Math.max(3, Math.min(12, Math.round(density * 0.75)))
        const stepSize = Math.min(field.dx, field.dy) * 0.45 * Math.max(0.4, scale)
        const maxSteps = 44
        for (let j = 0; j < seeds; j++) {
          const y0 = dom.yMin + ((j + 0.5) / seeds) * (dom.yMax - dom.yMin)
          for (let i = 0; i < seeds; i++) {
            const x0 = dom.xMin + ((i + 0.5) / seeds) * (dom.xMax - dom.xMin)
            let px = x0
            let py = y0
            for (let s = 0; s < maxSteps; s++) {
              const v1 = sampleFieldVector(field, item, snap.data, vxSnap?.data ?? null, vySnap?.data ?? null, null, px, py, 0)
              const m1 = v3Len(v1)
              if (m1 < 1e-5) break
              const d1x = v1.x / m1
              const d1y = v1.y / m1
              const mx = px + d1x * stepSize * 0.5
              const my = py + d1y * stepSize * 0.5
              if (mx < dom.xMin || mx > dom.xMax || my < dom.yMin || my > dom.yMax) break
              const v2 = sampleFieldVector(field, item, snap.data, vxSnap?.data ?? null, vySnap?.data ?? null, null, mx, my, 0)
              const m2 = v3Len(v2)
              if (m2 < 1e-5) break
              const nxPos = px + (v2.x / m2) * stepSize
              const nyPos = py + (v2.y / m2) * stepSize
              if (nxPos < dom.xMin || nxPos > dom.xMax || nyPos < dom.yMin || nyPos > dom.yMax) break
              const valA = interpolatePdeBuffer(snap.data, field, px, py, 0)
              const valB = interpolatePdeBuffer(snap.data, field, nxPos, nyPos, 0)
              emitClippedLine(
                lineBuilder,
                { x: px, y: py, z: 0.01 },
                { x: nxPos, y: nyPos, z: 0.01 },
                colorForValue(valA, 0.9),
                colorForValue(valB, 0.9),
                bounds,
              )
              px = nxPos
              py = nyPos
            }
          }
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 3D Spatial Solutions (Slices / Isosurfaces / Volumetric / Vector / Streams)
  // --------------------------------------------------------------------------
  if (field.dimension === 3) {
    const mode = item.visual.mode
    const outlineColor = computeContrastContourColor(palette, 0.52)
    const { nx, ny, nz } = field
    const at = (ix: number, iy: number, iz: number) => snap.data[(iz * ny + iy) * nx + ix]

    // Subtle domain bounding box wireframe for 3D PDE clarity
    const boxCorners: Vec3[] = [
      { x: dom.xMin, y: dom.yMin, z: dom.zMin },
      { x: dom.xMax, y: dom.yMin, z: dom.zMin },
      { x: dom.xMax, y: dom.yMax, z: dom.zMin },
      { x: dom.xMin, y: dom.yMax, z: dom.zMin },
      { x: dom.xMin, y: dom.yMin, z: dom.zMax },
      { x: dom.xMax, y: dom.yMin, z: dom.zMax },
      { x: dom.xMax, y: dom.yMax, z: dom.zMax },
      { x: dom.xMin, y: dom.yMax, z: dom.zMax },
    ]
    const boxEdges: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ]
    const boxCol = computeContrastContourColor(palette, 0.25)
    for (const [a, b] of boxEdges) {
      emitClippedLine(lineBuilder, boxCorners[a], boxCorners[b], boxCol, boxCol, bounds)
    }

    // Interactive orthogonal slicing planes
    if (mode === "slices" || mode === "slices-iso") {
      const planes = item.visual.slicePlanes
      const sliceAlpha = Math.max(0.25, Math.min(0.95, opacity))

      if (planes.x.enabled) {
        const off = clamp01(planes.x.offset)
        const x = dom.xMin + off * (dom.xMax - dom.xMin)
        const n: Vec3 = { x: 1, y: 0, z: 0 }
        for (let iz = 0; iz < nz - 1; iz += stride) {
          const iz1 = Math.min(nz - 1, iz + stride)
          const z0 = dom.zMin + (iz / (nz - 1)) * (dom.zMax - dom.zMin)
          const z1 = dom.zMin + (iz1 / (nz - 1)) * (dom.zMax - dom.zMin)
          for (let iy = 0; iy < ny - 1; iy += stride) {
            const iy1 = Math.min(ny - 1, iy + stride)
            const y0 = dom.yMin + (iy / (ny - 1)) * (dom.yMax - dom.yMin)
            const y1 = dom.yMin + (iy1 / (ny - 1)) * (dom.yMax - dom.yMin)
            const p00: Vec3 = { x, y: y0, z: z0 }
            const p10: Vec3 = { x, y: y1, z: z0 }
            const p11: Vec3 = { x, y: y1, z: z1 }
            const p01: Vec3 = { x, y: y0, z: z1 }
            const c00 = colorForValue(interpolatePdeBuffer(snap.data, field, x, y0, z0), sliceAlpha)
            const c10 = colorForValue(interpolatePdeBuffer(snap.data, field, x, y1, z0), sliceAlpha)
            const c11 = colorForValue(interpolatePdeBuffer(snap.data, field, x, y1, z1), sliceAlpha)
            const c01 = colorForValue(interpolatePdeBuffer(snap.data, field, x, y0, z1), sliceAlpha)
            if (emitClippedTriangle(surfaceBuilder, p00, p10, p11, n, n, n, c00, c10, c11, bounds)) drewTranslucent = true
            if (emitClippedTriangle(surfaceBuilder, p00, p11, p01, n, n, n, c00, c11, c01, bounds)) drewTranslucent = true
          }
        }
        emitClippedLine(lineBuilder, { x, y: dom.yMin, z: dom.zMin }, { x, y: dom.yMax, z: dom.zMin }, outlineColor, outlineColor, bounds)
        emitClippedLine(lineBuilder, { x, y: dom.yMax, z: dom.zMin }, { x, y: dom.yMax, z: dom.zMax }, outlineColor, outlineColor, bounds)
        emitClippedLine(lineBuilder, { x, y: dom.yMax, z: dom.zMax }, { x, y: dom.yMin, z: dom.zMax }, outlineColor, outlineColor, bounds)
        emitClippedLine(lineBuilder, { x, y: dom.yMin, z: dom.zMax }, { x, y: dom.yMin, z: dom.zMin }, outlineColor, outlineColor, bounds)
        const hPos = computePdeSliceHandleWorldPos(item, field, "x")
        const isSel = selectedHandle?.kind === "pdeSlice" && selectedHandle.itemId === item.id && selectedHandle.axis === "x"
        screenMarkers.push({
          world: hPos,
          radius: isSel ? 7 : 5,
          fill: hexToRgba("#ef4444", 0.95),
          stroke: hexToRgba("#ffffff", 0.95),
          strokeWidth: isSel ? 2.5 : 1.5,
          shape: 2,
        })
      }

      if (planes.y.enabled) {
        const off = clamp01(planes.y.offset)
        const y = dom.yMin + off * (dom.yMax - dom.yMin)
        const n: Vec3 = { x: 0, y: 1, z: 0 }
        for (let iz = 0; iz < nz - 1; iz += stride) {
          const iz1 = Math.min(nz - 1, iz + stride)
          const z0 = dom.zMin + (iz / (nz - 1)) * (dom.zMax - dom.zMin)
          const z1 = dom.zMin + (iz1 / (nz - 1)) * (dom.zMax - dom.zMin)
          for (let ix = 0; ix < nx - 1; ix += stride) {
            const ix1 = Math.min(nx - 1, ix + stride)
            const x0 = dom.xMin + (ix / (nx - 1)) * (dom.xMax - dom.xMin)
            const x1 = dom.xMin + (ix1 / (nx - 1)) * (dom.xMax - dom.xMin)
            const p00: Vec3 = { x: x0, y, z: z0 }
            const p10: Vec3 = { x: x1, y, z: z0 }
            const p11: Vec3 = { x: x1, y, z: z1 }
            const p01: Vec3 = { x: x0, y, z: z1 }
            const c00 = colorForValue(interpolatePdeBuffer(snap.data, field, x0, y, z0), sliceAlpha)
            const c10 = colorForValue(interpolatePdeBuffer(snap.data, field, x1, y, z0), sliceAlpha)
            const c11 = colorForValue(interpolatePdeBuffer(snap.data, field, x1, y, z1), sliceAlpha)
            const c01 = colorForValue(interpolatePdeBuffer(snap.data, field, x0, y, z1), sliceAlpha)
            if (emitClippedTriangle(surfaceBuilder, p00, p10, p11, n, n, n, c00, c10, c11, bounds)) drewTranslucent = true
            if (emitClippedTriangle(surfaceBuilder, p00, p11, p01, n, n, n, c00, c11, c01, bounds)) drewTranslucent = true
          }
        }
        emitClippedLine(lineBuilder, { x: dom.xMin, y, z: dom.zMin }, { x: dom.xMax, y, z: dom.zMin }, outlineColor, outlineColor, bounds)
        emitClippedLine(lineBuilder, { x: dom.xMax, y, z: dom.zMin }, { x: dom.xMax, y, z: dom.zMax }, outlineColor, outlineColor, bounds)
        emitClippedLine(lineBuilder, { x: dom.xMax, y, z: dom.zMax }, { x: dom.xMin, y, z: dom.zMax }, outlineColor, outlineColor, bounds)
        emitClippedLine(lineBuilder, { x: dom.xMin, y, z: dom.zMax }, { x: dom.xMin, y, z: dom.zMin }, outlineColor, outlineColor, bounds)
        const hPos = computePdeSliceHandleWorldPos(item, field, "y")
        const isSel = selectedHandle?.kind === "pdeSlice" && selectedHandle.itemId === item.id && selectedHandle.axis === "y"
        screenMarkers.push({
          world: hPos,
          radius: isSel ? 7 : 5,
          fill: hexToRgba("#22c55e", 0.95),
          stroke: hexToRgba("#ffffff", 0.95),
          strokeWidth: isSel ? 2.5 : 1.5,
          shape: 2,
        })
      }

      if (planes.z.enabled) {
        const off = clamp01(planes.z.offset)
        const z = dom.zMin + off * (dom.zMax - dom.zMin)
        const n: Vec3 = { x: 0, y: 0, z: 1 }
        for (let iy = 0; iy < ny - 1; iy += stride) {
          const iy1 = Math.min(ny - 1, iy + stride)
          const y0 = dom.yMin + (iy / (ny - 1)) * (dom.yMax - dom.yMin)
          const y1 = dom.yMin + (iy1 / (ny - 1)) * (dom.yMax - dom.yMin)
          for (let ix = 0; ix < nx - 1; ix += stride) {
            const ix1 = Math.min(nx - 1, ix + stride)
            const x0 = dom.xMin + (ix / (nx - 1)) * (dom.xMax - dom.xMin)
            const x1 = dom.xMin + (ix1 / (nx - 1)) * (dom.xMax - dom.xMin)
            const p00: Vec3 = { x: x0, y: y0, z }
            const p10: Vec3 = { x: x1, y: y0, z }
            const p11: Vec3 = { x: x1, y: y1, z }
            const p01: Vec3 = { x: x0, y: y1, z }
            const c00 = colorForValue(interpolatePdeBuffer(snap.data, field, x0, y0, z), sliceAlpha)
            const c10 = colorForValue(interpolatePdeBuffer(snap.data, field, x1, y0, z), sliceAlpha)
            const c11 = colorForValue(interpolatePdeBuffer(snap.data, field, x1, y1, z), sliceAlpha)
            const c01 = colorForValue(interpolatePdeBuffer(snap.data, field, x0, y1, z), sliceAlpha)
            if (emitClippedTriangle(surfaceBuilder, p00, p10, p11, n, n, n, c00, c10, c11, bounds)) drewTranslucent = true
            if (emitClippedTriangle(surfaceBuilder, p00, p11, p01, n, n, n, c00, c11, c01, bounds)) drewTranslucent = true
          }
        }
        emitClippedLine(lineBuilder, { x: dom.xMin, y: dom.yMin, z }, { x: dom.xMax, y: dom.yMin, z }, outlineColor, outlineColor, bounds)
        emitClippedLine(lineBuilder, { x: dom.xMax, y: dom.yMin, z }, { x: dom.xMax, y: dom.yMax, z }, outlineColor, outlineColor, bounds)
        emitClippedLine(lineBuilder, { x: dom.xMax, y: dom.yMax, z }, { x: dom.xMin, y: dom.yMax, z }, outlineColor, outlineColor, bounds)
        emitClippedLine(lineBuilder, { x: dom.xMin, y: dom.yMax, z }, { x: dom.xMin, y: dom.yMin, z }, outlineColor, outlineColor, bounds)
        const hPos = computePdeSliceHandleWorldPos(item, field, "z")
        const isSel = selectedHandle?.kind === "pdeSlice" && selectedHandle.itemId === item.id && selectedHandle.axis === "z"
        screenMarkers.push({
          world: hPos,
          radius: isSel ? 7 : 5,
          fill: hexToRgba("#3b82f6", 0.95),
          stroke: hexToRgba("#ffffff", 0.95),
          strokeWidth: isSel ? 2.5 : 1.5,
          shape: 2,
        })
      }
    }

    // Marching-tetrahedra isosurfaces
    if ((mode === "isosurface" || mode === "slices-iso") && item.visual.isoValues.length > 0) {
      const gradAt = (ix: number, iy: number, iz: number): Vec3 => {
        const xm = Math.max(0, ix - 1)
        const xp = Math.min(nx - 1, ix + 1)
        const ym = Math.max(0, iy - 1)
        const yp = Math.min(ny - 1, iy + 1)
        const zm = Math.max(0, iz - 1)
        const zp = Math.min(nz - 1, iz + 1)
        const gx = (at(xp, iy, iz) - at(xm, iy, iz)) / Math.max(1e-6, (xp - xm) * field.dx)
        const gy = (at(ix, yp, iz) - at(ix, ym, iz)) / Math.max(1e-6, (yp - ym) * field.dy)
        const gz = (at(ix, iy, zp) - at(ix, iy, zm)) / Math.max(1e-6, (zp - zm) * field.dz)
        const len = Math.hypot(gx, gy, gz)
        return len > 1e-8 ? { x: -gx / len, y: -gy / len, z: -gz / len } : { x: 0, y: 0, z: 1 }
      }

      const isoStep = Math.max(1, stride)
      const isoAlpha = mode === "slices-iso" ? Math.min(0.62, opacity) : Math.min(0.88, opacity)
      for (const iso of item.visual.isoValues) {
        if (!Number.isFinite(iso)) continue
        const isoColor = colorForValue(iso, isoAlpha)
        for (let iz = 0; iz < nz - 1; iz += isoStep) {
          const iz1 = Math.min(nz - 1, iz + isoStep)
          const z0 = dom.zMin + (iz / (nz - 1)) * (dom.zMax - dom.zMin)
          const z1 = dom.zMin + (iz1 / (nz - 1)) * (dom.zMax - dom.zMin)
          for (let iy = 0; iy < ny - 1; iy += isoStep) {
            const iy1 = Math.min(ny - 1, iy + isoStep)
            const y0 = dom.yMin + (iy / (ny - 1)) * (dom.yMax - dom.yMin)
            const y1 = dom.yMin + (iy1 / (ny - 1)) * (dom.yMax - dom.yMin)
            for (let ix = 0; ix < nx - 1; ix += isoStep) {
              const ix1 = Math.min(nx - 1, ix + isoStep)
              const vals = [
                at(ix, iy, iz),
                at(ix1, iy, iz),
                at(ix1, iy1, iz),
                at(ix, iy1, iz),
                at(ix, iy, iz1),
                at(ix1, iy, iz1),
                at(ix1, iy1, iz1),
                at(ix, iy1, iz1),
              ]
              let cMin = vals[0]
              let cMax = vals[0]
              for (let k = 1; k < 8; k++) {
                if (vals[k] < cMin) cMin = vals[k]
                if (vals[k] > cMax) cMax = vals[k]
              }
              if (iso < cMin || iso > cMax) continue

              const x0 = dom.xMin + (ix / (nx - 1)) * (dom.xMax - dom.xMin)
              const x1 = dom.xMin + (ix1 / (nx - 1)) * (dom.xMax - dom.xMin)
              const pts: Vec3[] = [
                { x: x0, y: y0, z: z0 },
                { x: x1, y: y0, z: z0 },
                { x: x1, y: y1, z: z0 },
                { x: x0, y: y1, z: z0 },
                { x: x0, y: y0, z: z1 },
                { x: x1, y: y0, z: z1 },
                { x: x1, y: y1, z: z1 },
                { x: x0, y: y1, z: z1 },
              ]
              const norms: Vec3[] = [
                gradAt(ix, iy, iz),
                gradAt(ix1, iy, iz),
                gradAt(ix1, iy1, iz),
                gradAt(ix, iy1, iz),
                gradAt(ix, iy, iz1),
                gradAt(ix1, iy, iz1),
                gradAt(ix1, iy1, iz1),
                gradAt(ix, iy1, iz1),
              ]
              for (const tet of CUBE_TETS) {
                const tp = [pts[tet[0]], pts[tet[1]], pts[tet[2]], pts[tet[3]]]
                const tn = [norms[tet[0]], norms[tet[1]], norms[tet[2]], norms[tet[3]]]
                const tv = [vals[tet[0]], vals[tet[1]], vals[tet[2]], vals[tet[3]]]
                if (emitIsoTet(surfaceBuilder, tp, tn, tv, iso, isoColor, bounds)) {
                  drewTranslucent = true
                }
              }
            }
          }
        }
      }
    }

    // Volumetric density point cloud
    if (mode === "volumetric") {
      const step = Math.max(1, Math.ceil(Math.max(nx, ny, nz) / 11) * Math.max(1, Math.floor(stride * 0.75)))
      for (let iz = 0; iz < nz; iz += step) {
        const z = dom.zMin + (iz / (nz - 1)) * (dom.zMax - dom.zMin)
        for (let iy = 0; iy < ny; iy += step) {
          const y = dom.yMin + (iy / (ny - 1)) * (dom.yMax - dom.yMin)
          for (let ix = 0; ix < nx; ix += step) {
            const x = dom.xMin + (ix / (nx - 1)) * (dom.xMax - dom.xMin)
            const val = at(ix, iy, iz)
            const magNorm = clamp01(Math.abs(val) / Math.max(1e-6, Math.max(Math.abs(vMin), Math.abs(vMax))))
            if (magNorm < 0.08) continue
            const col = colorForValue(val, Math.min(0.9, magNorm * opacity * 1.15))
            screenMarkers.push({
              world: { x, y, z },
              radius: 2 + magNorm * 6.5,
              fill: col,
              stroke: [col[0], col[1], col[2], col[3] * 0.25],
              strokeWidth: 0,
              shape: 0,
            })
          }
        }
      }
    }

    // 3D vector field & streamlines
    if (mode === "vector-field" || mode === "streamlines") {
      const vxSnap = item.visual.vectorCompX ? samplePdeSnapshotAtTime(field, item.visual.vectorCompX, t) : null
      const vySnap = item.visual.vectorCompY ? samplePdeSnapshotAtTime(field, item.visual.vectorCompY, t) : null
      const vzSnap = item.visual.vectorCompZ ? samplePdeSnapshotAtTime(field, item.visual.vectorCompZ, t) : null
      const density = Math.max(3, Math.min(8, Math.round(item.visual.vectorDensity)))
      const scale = item.visual.vectorScale

      if (mode === "vector-field") {
        const cellStep = Math.min(
          (dom.xMax - dom.xMin) / density,
          (dom.yMax - dom.yMin) / density,
          (dom.zMax - dom.zMin) / density,
        )
        for (let k = 0; k < density; k++) {
          const z = dom.zMin + ((k + 0.5) / density) * (dom.zMax - dom.zMin)
          for (let j = 0; j < density; j++) {
            const y = dom.yMin + ((j + 0.5) / density) * (dom.yMax - dom.yMin)
            for (let i = 0; i < density; i++) {
              const x = dom.xMin + ((i + 0.5) / density) * (dom.xMax - dom.xMin)
              const vec = sampleFieldVector(field, item, snap.data, vxSnap?.data ?? null, vySnap?.data ?? null, vzSnap?.data ?? null, x, y, z)
              const mag = v3Len(vec)
              if (mag < 1e-6) continue
              const targetLen = Math.min(cellStep * 0.9, mag * scale)
              const val = interpolatePdeBuffer(snap.data, field, x, y, z)
              emitClippedArrow(lineBuilder, { x, y, z }, v3Scale(vec, targetLen / mag), colorForValue(val, 0.92), bounds)
            }
          }
        }
      } else {
        const seeds = Math.max(2, Math.min(5, Math.round(density * 0.55)))
        const stepSize = Math.min(field.dx, field.dy, field.dz) * 0.5 * Math.max(0.4, scale)
        const maxSteps = 32
        for (let k = 0; k < seeds; k++) {
          const z0 = dom.zMin + ((k + 0.5) / seeds) * (dom.zMax - dom.zMin)
          for (let j = 0; j < seeds; j++) {
            const y0 = dom.yMin + ((j + 0.5) / seeds) * (dom.yMax - dom.yMin)
            for (let i = 0; i < seeds; i++) {
              const x0 = dom.xMin + ((i + 0.5) / seeds) * (dom.xMax - dom.xMin)
              let px = x0
              let py = y0
              let pz = z0
              for (let s = 0; s < maxSteps; s++) {
                const v1 = sampleFieldVector(field, item, snap.data, vxSnap?.data ?? null, vySnap?.data ?? null, vzSnap?.data ?? null, px, py, pz)
                const m1 = v3Len(v1)
                if (m1 < 1e-5) break
                const mx = px + (v1.x / m1) * stepSize * 0.5
                const my = py + (v1.y / m1) * stepSize * 0.5
                const mz = pz + (v1.z / m1) * stepSize * 0.5
                if (mx < dom.xMin || mx > dom.xMax || my < dom.yMin || my > dom.yMax || mz < dom.zMin || mz > dom.zMax) break
                const v2 = sampleFieldVector(field, item, snap.data, vxSnap?.data ?? null, vySnap?.data ?? null, vzSnap?.data ?? null, mx, my, mz)
                const m2 = v3Len(v2)
                if (m2 < 1e-5) break
                const nxP = px + (v2.x / m2) * stepSize
                const nyP = py + (v2.y / m2) * stepSize
                const nzP = pz + (v2.z / m2) * stepSize
                if (nxP < dom.xMin || nxP > dom.xMax || nyP < dom.yMin || nyP > dom.yMax || nzP < dom.zMin || nzP > dom.zMax) break
                emitClippedLine(
                  lineBuilder,
                  { x: px, y: py, z: pz },
                  { x: nxP, y: nyP, z: nzP },
                  colorForValue(interpolatePdeBuffer(snap.data, field, px, py, pz), 0.9),
                  colorForValue(interpolatePdeBuffer(snap.data, field, nxP, nyP, nzP), 0.9),
                  bounds,
                )
                px = nxP
                py = nyP
                pz = nzP
              }
            }
          }
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // Interactive Inspection Probes (clearly labeled as interpolated)
  // --------------------------------------------------------------------------
  for (const probe of item.probes) {
    if (!probe.visible) continue
    const x = dom.xMin + probe.u * (dom.xMax - dom.xMin)
    const y = field.dimension >= 2 ? dom.yMin + probe.v * (dom.yMax - dom.yMin) : 0
    const z = field.dimension >= 3 ? dom.zMin + probe.w * (dom.zMax - dom.zMin) : 0
    const sample = samplePdeField(field, activeVar, x, y, z, t)
    const worldPos = computePdeProbeWorldPos(item, field, probe)
    const isSel =
      selectedHandle?.kind === "pdeProbe" &&
      selectedHandle.itemId === item.id &&
      selectedHandle.probeId === probe.id

    const fill = hexToRgba(probe.color, 0.98)
    screenMarkers.push({
      world: worldPos,
      radius: isSel ? 8 : 6,
      fill,
      stroke: hexToRgba("#ffffff", 0.95),
      strokeWidth: isSel ? 2.6 : 1.8,
      shape: 0,
    })

    if (probe.showGradient && sample.valid) {
      const gLen = v3Len(sample.gradient)
      if (gLen > 1e-6) {
        const arrowLen = Math.min(1.4, Math.max(0.25, gLen * 0.45))
        emitClippedArrow(lineBuilder, worldPos, v3Scale(sample.gradient, arrowLen / gLen), fill, bounds, 0.28)
      }
    }

    screenLabels.push({
      text: `${probe.label}: ${activeVar}≈${formatCompact(sample.value)} (interp)`,
      world: { x: worldPos.x, y: worldPos.y, z: worldPos.z + 0.14 },
      color: palette.labelText,
      bg: palette.labelBg,
      fontSizePx: 11,
    })
  }

  return {
    drewTranslucent,
    legendRange: { min: vMin, max: vMax, variable: activeVar },
  }
}
