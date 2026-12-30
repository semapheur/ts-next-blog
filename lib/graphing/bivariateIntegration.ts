import {
  computeDoubleIntegral3D,
  computeSurfaceIntegralDomain3D,
  computeSurfaceLineIntegral3D,
  evalPolylineAtFraction3D,
  slicePolylineByFraction3D,
} from "./plot3dCalculus"
import { projectPointOntoPolyline3D } from "./plot3dGizmo"
import { compileScalarField3D } from "./plot3dMath"
import type {
  ExplicitSurfaceIntegrationConfig3D,
  IntegralResult3D,
  Point2D,
  SurfaceDoubleIntegralConfig3D,
  SurfaceLineIntegralConfig3D,
  SurfaceScalarIntegralConfig3D,
} from "./plot3dTypes"

export interface BivariateIntegrationResult {
  line?: IntegralResult3D
  double?: IntegralResult3D
  surface?: IntegralResult3D
}

export type RectCorner2D = "minMin" | "maxMin" | "maxMax" | "minMax"

export type BivariateIntegrationHandle =
  | { kind: "lineVertex"; itemId: string; index: number }
  | { kind: "lineBound"; itemId: string; bound: "a" | "b" }
  | { kind: "doublePolyVertex"; itemId: string; index: number }
  | { kind: "doubleRectCorner"; itemId: string; corner: RectCorner2D }
  | { kind: "surfacePolyVertex"; itemId: string; index: number }
  | { kind: "surfaceRectCorner"; itemId: string; corner: RectCorner2D }

export interface BivariateIntegrationBounds {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}

export interface BivariateRegionOverlay2D {
  fillPolygons: Point2D[][]
  outline: Point2D[]
  closed: boolean
  vertices: Point2D[]
  rectCorners: { corner: RectCorner2D; x: number; y: number }[]
}

export interface BivariateLineOverlay2D {
  basePath: Point2D[]
  activePath: Point2D[]
  boundA: Point2D | null
  boundB: Point2D | null
  vertices: Point2D[]
}

export interface BivariateIntegrationOverlay2D {
  itemId: string
  line: BivariateLineOverlay2D | null
  double: BivariateRegionOverlay2D | null
  surface: BivariateRegionOverlay2D | null
}

export const BIVARIATE_INTEGRATION_COLORS = {
  lineBase: "#ec4899",
  lineActive: "#db2777",
  boundA: "#10b981",
  boundB: "#f97316",
  doubleStroke: "#06b6d4",
  doubleFill: "rgba(6, 182, 212, 0.16)",
  surfaceStroke: "#8b5cf6",
  surfaceFill: "rgba(139, 92, 246, 0.16)",
} as const

export function makeDefaultBivariateIntegration(
  bounds?: BivariateIntegrationBounds,
): ExplicitSurfaceIntegrationConfig3D {
  const xMin = bounds && Number.isFinite(bounds.xMin) ? bounds.xMin : -6
  const xMax = bounds && Number.isFinite(bounds.xMax) ? bounds.xMax : 6
  const yMin = bounds && Number.isFinite(bounds.yMin) ? bounds.yMin : -6
  const yMax = bounds && Number.isFinite(bounds.yMax) ? bounds.yMax : 6
  const xMid = 0.5 * (xMin + xMax)
  const yMid = 0.5 * (yMin + yMax)
  const xSpan = Math.max(0.5, xMax - xMin)
  const ySpan = Math.max(0.5, yMax - yMin)
  const hx = Math.min(2.5, Math.max(0.4, xSpan * 0.2))
  const hy = Math.min(2.5, Math.max(0.4, ySpan * 0.2))
  const r = Math.min(hx, hy)

  const round2 = (v: number) => Math.round(v * 100) / 100

  return {
    lineIntegral: {
      enabled: false,
      mode: "polyline",
      integrandExpr: "1",
      vertices: [
        { x: round2(xMid - hx), y: round2(yMid - hy) },
        { x: round2(xMid), y: round2(yMid + 0.35 * hy) },
        { x: round2(xMid + hx), y: round2(yMid + hy) },
      ],
      xExpr: `${round2(r)} * cos(t)`,
      yExpr: `${round2(r)} * sin(t)`,
      tMin: 0,
      tMax: Math.PI * 2,
      boundA: 0,
      boundB: 1,
      showPath: true,
      showProjection: false,
      tolerance: "balanced",
    },
    doubleIntegral: {
      enabled: false,
      integrandExpr: "z",
      domainMode: "rectangle",
      xMin: round2(xMid - hx),
      xMax: round2(xMid + hx),
      yMin: round2(yMid - hy),
      yMax: round2(yMid + hy),
      polygon: [
        { x: round2(xMid - hx), y: round2(yMid - hy) },
        { x: round2(xMid + hx), y: round2(yMid - hy * 0.6) },
        { x: round2(xMid + hx * 0.7), y: round2(yMid + hy) },
        { x: round2(xMid - hx * 0.9), y: round2(yMid + hy * 0.8) },
      ],
      paramUMin: round2(xMid - r),
      paramUMax: round2(xMid + r),
      paramYMinExpr: `-sqrt(max(0, ${round2(r * r)} - u^2))`,
      paramYMaxExpr: `sqrt(max(0, ${round2(r * r)} - u^2))`,
      showDomain: true,
      showVolumeUnderSurface: false,
      tolerance: "balanced",
    },
    surfaceIntegral: {
      enabled: false,
      integrandExpr: "1",
      domainMode: "rectangle",
      uMin: round2(xMid - hx),
      uMax: round2(xMid + hx),
      vMin: round2(yMid - hy),
      vMax: round2(yMid + hy),
      polygon: [
        { x: round2(xMid - hx), y: round2(yMid - hy) },
        { x: round2(xMid + hx), y: round2(yMid - hy * 0.7) },
        { x: round2(xMid + hx * 0.6), y: round2(yMid + hy) },
        { x: round2(xMid - hx * 0.8), y: round2(yMid + hy * 0.9) },
      ],
      paramUMin: round2(xMid - r),
      paramUMax: round2(xMid + r),
      paramVMinExpr: `-sqrt(max(0, ${round2(r * r)} - u^2))`,
      paramVMaxExpr: `sqrt(max(0, ${round2(r * r)} - u^2))`,
      showRegionOverlay: true,
      tolerance: "balanced",
    },
  }
}

export function ensureBivariateIntegration(
  cfg?: ExplicitSurfaceIntegrationConfig3D,
  bounds?: BivariateIntegrationBounds,
): ExplicitSurfaceIntegrationConfig3D {
  if (cfg) return cfg
  return makeDefaultBivariateIntegration(bounds)
}

export function hasAnyBivariateIntegrationEnabled(
  cfg?: ExplicitSurfaceIntegrationConfig3D,
): boolean {
  if (!cfg) return false
  return Boolean(
    cfg.lineIntegral.enabled ||
      cfg.doubleIntegral.enabled ||
      cfg.surfaceIntegral.enabled,
  )
}

function compileBound1D(
  raw: string,
  paramValues?: Record<string, number>,
): { fn?: (val: number) => number; error?: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { error: "Enter a bound expression" }
  const mapped = trimmed.replace(/\b(u|t)\b/g, "x")
  const compiled = compileScalarField3D(mapped, paramValues)
  if (!compiled.ok || !compiled.fn) {
    return { error: compiled.error ?? "Invalid bound expression" }
  }
  const fn = compiled.fn
  return { fn: (val: number) => fn(val, 0, 0) }
}

function compileParamPath1D(
  raw: string,
  paramValues?: Record<string, number>,
): { fn?: (t: number) => number; error?: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { error: "Enter a path expression" }
  const mapped = trimmed.replace(/\bt\b/g, "x")
  const compiled = compileScalarField3D(mapped, paramValues)
  if (!compiled.ok || !compiled.fn) {
    return { error: compiled.error ?? "Invalid path expression" }
  }
  const fn = compiled.fn
  return { fn: (t: number) => fn(t, 0, 0) }
}

function invalidResult(warning: string): IntegralResult3D {
  return {
    valid: false,
    value: null,
    errorEstimate: null,
    samples: 0,
    warning,
  }
}

export function computeBivariateIntegrals(
  evalF: (x: number, y: number) => number,
  cfg: ExplicitSurfaceIntegrationConfig3D | undefined,
  paramValues?: Record<string, number>,
): BivariateIntegrationResult {
  if (!cfg) return {}
  const result: BivariateIntegrationResult = {}

  if (cfg.lineIntegral.enabled) {
    const li = cfg.lineIntegral
    const integ = compileScalarField3D(li.integrandExpr, paramValues)
    if (!integ.ok || !integ.fn) {
      result.line = invalidResult(integ.error ?? "Invalid line integrand")
    } else if (li.mode === "polyline") {
      result.line = computeSurfaceLineIntegral3D(integ.fn, evalF, {
        mode: "polyline",
        vertices: li.vertices,
        boundA: li.boundA,
        boundB: li.boundB,
        tolerance: li.tolerance,
      })
    } else {
      const fx = compileParamPath1D(li.xExpr, paramValues)
      const fy = compileParamPath1D(li.yExpr, paramValues)
      if (!fx.fn || !fy.fn) {
        result.line = invalidResult(fx.error ?? fy.error ?? "Invalid parametric path")
      } else {
        result.line = computeSurfaceLineIntegral3D(integ.fn, evalF, {
          mode: "parametric",
          fx: fx.fn,
          fy: fy.fn,
          tMin: li.tMin,
          tMax: li.tMax,
          boundA: li.boundA,
          boundB: li.boundB,
          tolerance: li.tolerance,
        })
      }
    }
  }

  if (cfg.doubleIntegral.enabled) {
    const di = cfg.doubleIntegral
    const integ = compileScalarField3D(di.integrandExpr, paramValues)
    if (!integ.ok || !integ.fn) {
      result.double = invalidResult(integ.error ?? "Invalid double integrand")
    } else if (di.domainMode === "parametric") {
      const yMinC = compileBound1D(di.paramYMinExpr, paramValues)
      const yMaxC = compileBound1D(di.paramYMaxExpr, paramValues)
      if (!yMinC.fn || !yMaxC.fn) {
        result.double = invalidResult(yMinC.error ?? yMaxC.error ?? "Invalid y(u) bounds")
      } else {
        result.double = computeDoubleIntegral3D(evalF, integ.fn, {
          domainMode: "parametric",
          xMin: di.xMin,
          xMax: di.xMax,
          yMin: di.yMin,
          yMax: di.yMax,
          polygon: di.polygon,
          paramUMin: di.paramUMin,
          paramUMax: di.paramUMax,
          paramYMinFn: yMinC.fn,
          paramYMaxFn: yMaxC.fn,
          tolerance: di.tolerance,
        })
      }
    } else {
      result.double = computeDoubleIntegral3D(evalF, integ.fn, {
        domainMode: di.domainMode,
        xMin: di.xMin,
        xMax: di.xMax,
        yMin: di.yMin,
        yMax: di.yMax,
        polygon: di.polygon,
        paramUMin: di.paramUMin,
        paramUMax: di.paramUMax,
        tolerance: di.tolerance,
      })
    }
  }

  if (cfg.surfaceIntegral.enabled) {
    const si = cfg.surfaceIntegral
    const integ = compileScalarField3D(si.integrandExpr, paramValues)
    if (!integ.ok || !integ.fn) {
      result.surface = invalidResult(integ.error ?? "Invalid surface integrand")
    } else {
      const posFn = (u: number, v: number) => ({ x: u, y: v, z: evalF(u, v) })
      if (si.domainMode === "parametric") {
        const vMinC = compileBound1D(si.paramVMinExpr, paramValues)
        const vMaxC = compileBound1D(si.paramVMaxExpr, paramValues)
        if (!vMinC.fn || !vMaxC.fn) {
          result.surface = invalidResult(vMinC.error ?? vMaxC.error ?? "Invalid v(u) bounds")
        } else {
          result.surface = computeSurfaceIntegralDomain3D(posFn, integ.fn, {
            domainMode: "parametric",
            uMin: si.uMin,
            uMax: si.uMax,
            vMin: si.vMin,
            vMax: si.vMax,
            polygon: si.polygon,
            paramUMin: si.paramUMin,
            paramUMax: si.paramUMax,
            paramVMinFn: vMinC.fn,
            paramVMaxFn: vMaxC.fn,
            tolerance: si.tolerance,
          })
        }
      } else {
        result.surface = computeSurfaceIntegralDomain3D(posFn, integ.fn, {
          domainMode: si.domainMode,
          uMin: si.uMin,
          uMax: si.uMax,
          vMin: si.vMin,
          vMax: si.vMax,
          polygon: si.polygon,
          paramUMin: si.paramUMin,
          paramUMax: si.paramUMax,
          tolerance: si.tolerance,
        })
      }
    }
  }

  return result
}

export function sampleBivariateLinePath(
  li: SurfaceLineIntegralConfig3D,
  paramValues?: Record<string, number>,
): Point2D[] {
  if (li.mode === "polyline") {
    return li.vertices.map((p) => ({ x: p.x, y: p.y }))
  }
  const fx = compileParamPath1D(li.xExpr, paramValues).fn
  const fy = compileParamPath1D(li.yExpr, paramValues).fn
  if (!fx || !fy || !Number.isFinite(li.tMin) || !Number.isFinite(li.tMax)) {
    return []
  }
  const pts: Point2D[] = []
  const samples = 96
  for (let i = 0; i <= samples; i++) {
    const t = li.tMin + (i / samples) * (li.tMax - li.tMin)
    const x = fx(t)
    const y = fy(t)
    if (Number.isFinite(x) && Number.isFinite(y)) {
      pts.push({ x, y })
    }
  }
  return pts
}

function buildRectOverlay(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): BivariateRegionOverlay2D {
  const poly: Point2D[] = [
    { x: xMin, y: yMin },
    { x: xMax, y: yMin },
    { x: xMax, y: yMax },
    { x: xMin, y: yMax },
  ]
  return {
    fillPolygons: xMax > xMin && yMax > yMin ? [poly] : [],
    outline: poly,
    closed: true,
    vertices: [],
    rectCorners: [
      { corner: "minMin", x: xMin, y: yMin },
      { corner: "maxMin", x: xMax, y: yMin },
      { corner: "maxMax", x: xMax, y: yMax },
      { corner: "minMax", x: xMin, y: yMax },
    ],
  }
}

function buildParametricRegionOverlay(
  uMin: number,
  uMax: number,
  yMinExpr: string,
  yMaxExpr: string,
  paramValues?: Record<string, number>,
): BivariateRegionOverlay2D | null {
  if (!(uMax > uMin)) return null
  const yMinFn = compileBound1D(yMinExpr, paramValues).fn
  const yMaxFn = compileBound1D(yMaxExpr, paramValues).fn
  if (!yMinFn || !yMaxFn) return null

  const n = 64
  const lower: Point2D[] = []
  const upper: Point2D[] = []
  for (let i = 0; i <= n; i++) {
    const u = uMin + (i / n) * (uMax - uMin)
    const y0 = yMinFn(u)
    const y1 = yMaxFn(u)
    if (Number.isFinite(y0) && Number.isFinite(y1) && y1 >= y0) {
      lower.push({ x: u, y: y0 })
      upper.push({ x: u, y: y1 })
    }
  }
  if (lower.length < 2) return null
  const poly = [...lower, ...upper.reverse()]
  return {
    fillPolygons: [poly],
    outline: poly,
    closed: true,
    vertices: [],
    rectCorners: [],
  }
}

function buildRegionOverlay(
  mode: "rectangle" | "polygon" | "parametric",
  rect: { xMin: number; xMax: number; yMin: number; yMax: number },
  polygon: Point2D[],
  param: { uMin: number; uMax: number; yMinExpr: string; yMaxExpr: string },
  paramValues?: Record<string, number>,
): BivariateRegionOverlay2D | null {
  if (mode === "rectangle") {
    return buildRectOverlay(rect.xMin, rect.xMax, rect.yMin, rect.yMax)
  }
  if (mode === "polygon") {
    if (polygon.length === 0) return null
    return {
      fillPolygons: polygon.length >= 3 ? [polygon] : [],
      outline: polygon,
      closed: polygon.length >= 3,
      vertices: polygon,
      rectCorners: [],
    }
  }
  return buildParametricRegionOverlay(
    param.uMin,
    param.uMax,
    param.yMinExpr,
    param.yMaxExpr,
    paramValues,
  )
}

export function buildBivariateIntegrationOverlayGeometry(
  itemId: string,
  cfg: ExplicitSurfaceIntegrationConfig3D | undefined,
  paramValues?: Record<string, number>,
): BivariateIntegrationOverlay2D | null {
  if (!cfg || !hasAnyBivariateIntegrationEnabled(cfg)) return null

  let line: BivariateLineOverlay2D | null = null
  if (cfg.lineIntegral.enabled && cfg.lineIntegral.showPath) {
    const basePath = sampleBivariateLinePath(cfg.lineIntegral, paramValues)
    if (basePath.length >= 2) {
      const pts3 = basePath.map((p) => ({ x: p.x, y: p.y, z: 0 }))
      const sliced = slicePolylineByFraction3D(
        pts3,
        cfg.lineIntegral.boundA,
        cfg.lineIntegral.boundB,
      )
      const bpA = evalPolylineAtFraction3D(pts3, cfg.lineIntegral.boundA)
      const bpB = evalPolylineAtFraction3D(pts3, cfg.lineIntegral.boundB)
      line = {
        basePath,
        activePath: sliced.subVertices.map((p) => ({ x: p.x, y: p.y })),
        boundA: bpA ? { x: bpA.x, y: bpA.y } : null,
        boundB: bpB ? { x: bpB.x, y: bpB.y } : null,
        vertices: cfg.lineIntegral.mode === "polyline" ? cfg.lineIntegral.vertices : [],
      }
    } else if (cfg.lineIntegral.mode === "polyline" && cfg.lineIntegral.vertices.length > 0) {
      line = {
        basePath: [],
        activePath: [],
        boundA: null,
        boundB: null,
        vertices: cfg.lineIntegral.vertices,
      }
    }
  }

  let doubleOverlay: BivariateRegionOverlay2D | null = null
  if (cfg.doubleIntegral.enabled && cfg.doubleIntegral.showDomain) {
    const di = cfg.doubleIntegral
    doubleOverlay = buildRegionOverlay(
      di.domainMode,
      { xMin: di.xMin, xMax: di.xMax, yMin: di.yMin, yMax: di.yMax },
      di.polygon,
      {
        uMin: di.paramUMin,
        uMax: di.paramUMax,
        yMinExpr: di.paramYMinExpr,
        yMaxExpr: di.paramYMaxExpr,
      },
      paramValues,
    )
  }

  let surfaceOverlay: BivariateRegionOverlay2D | null = null
  if (cfg.surfaceIntegral.enabled && cfg.surfaceIntegral.showRegionOverlay) {
    const si = cfg.surfaceIntegral
    surfaceOverlay = buildRegionOverlay(
      si.domainMode,
      { xMin: si.uMin, xMax: si.uMax, yMin: si.vMin, yMax: si.vMax },
      si.polygon,
      {
        uMin: si.paramUMin,
        uMax: si.paramUMax,
        yMinExpr: si.paramVMinExpr,
        yMaxExpr: si.paramVMaxExpr,
      },
      paramValues,
    )
  }

  if (!line && !doubleOverlay && !surfaceOverlay) return null
  return { itemId, line, double: doubleOverlay, surface: surfaceOverlay }
}

export function isSameBivariateIntegrationHandle(
  a: BivariateIntegrationHandle | null | undefined,
  b: BivariateIntegrationHandle | null | undefined,
): boolean {
  if (!a || !b) return false
  if (a.kind !== b.kind || a.itemId !== b.itemId) return false
  if (
    a.kind === "lineVertex" ||
    a.kind === "doublePolyVertex" ||
    a.kind === "surfacePolyVertex"
  ) {
    return a.index === (b as typeof a).index
  }
  if (a.kind === "lineBound") {
    return a.bound === (b as typeof a).bound
  }
  return a.corner === (b as typeof a).corner
}

function updateRectCornerBounds(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  corner: RectCorner2D,
  worldX: number,
  worldY: number,
): { xMin: number; xMax: number; yMin: number; yMax: number } {
  const minSpan = 0.05
  let nxMin = xMin
  let nxMax = xMax
  let nyMin = yMin
  let nyMax = yMax
  if (corner === "minMin" || corner === "minMax") {
    nxMin = Math.min(nxMax - minSpan, worldX)
  } else {
    nxMax = Math.max(nxMin + minSpan, worldX)
  }
  if (corner === "minMin" || corner === "maxMin") {
    nyMin = Math.min(nyMax - minSpan, worldY)
  } else {
    nyMax = Math.max(nyMin + minSpan, worldY)
  }
  return { xMin: nxMin, xMax: nxMax, yMin: nyMin, yMax: nyMax }
}

export function applyBivariateIntegrationHandleDrag(
  cfg: ExplicitSurfaceIntegrationConfig3D,
  handle: BivariateIntegrationHandle,
  worldX: number,
  worldY: number,
  paramValues?: Record<string, number>,
): ExplicitSurfaceIntegrationConfig3D {
  const round = (v: number) => Math.round(v * 1000) / 1000
  const wx = round(worldX)
  const wy = round(worldY)

  if (handle.kind === "lineVertex") {
    const verts = cfg.lineIntegral.vertices.map((v, idx) =>
      idx === handle.index ? { x: wx, y: wy } : v,
    )
    return {
      ...cfg,
      lineIntegral: { ...cfg.lineIntegral, vertices: verts },
    }
  }

  if (handle.kind === "lineBound") {
    const path = sampleBivariateLinePath(cfg.lineIntegral, paramValues)
    if (path.length < 2) return cfg
    const proj = projectPointOntoPolyline3D(
      { x: worldX, y: worldY, z: 0 },
      path.map((p) => ({ x: p.x, y: p.y, z: 0 })),
    )
    if (!proj) return cfg
    const frac = Math.max(0, Math.min(1, Math.round(proj.fraction * 1000) / 1000))
    return {
      ...cfg,
      lineIntegral: {
        ...cfg.lineIntegral,
        boundA: handle.bound === "a" ? frac : cfg.lineIntegral.boundA,
        boundB: handle.bound === "b" ? frac : cfg.lineIntegral.boundB,
      },
    }
  }

  if (handle.kind === "doublePolyVertex") {
    const poly = cfg.doubleIntegral.polygon.map((v, idx) =>
      idx === handle.index ? { x: wx, y: wy } : v,
    )
    return {
      ...cfg,
      doubleIntegral: { ...cfg.doubleIntegral, polygon: poly },
    }
  }

  if (handle.kind === "doubleRectCorner") {
    const di: SurfaceDoubleIntegralConfig3D = cfg.doubleIntegral
    const next = updateRectCornerBounds(
      di.xMin,
      di.xMax,
      di.yMin,
      di.yMax,
      handle.corner,
      wx,
      wy,
    )
    return {
      ...cfg,
      doubleIntegral: { ...di, ...next },
    }
  }

  if (handle.kind === "surfacePolyVertex") {
    const poly = cfg.surfaceIntegral.polygon.map((v, idx) =>
      idx === handle.index ? { x: wx, y: wy } : v,
    )
    return {
      ...cfg,
      surfaceIntegral: { ...cfg.surfaceIntegral, polygon: poly },
    }
  }

  const si: SurfaceScalarIntegralConfig3D = cfg.surfaceIntegral
  const next = updateRectCornerBounds(
    si.uMin,
    si.uMax,
    si.vMin,
    si.vMax,
    handle.corner,
    wx,
    wy,
  )
  return {
    ...cfg,
    surfaceIntegral: {
      ...si,
      uMin: next.xMin,
      uMax: next.xMax,
      vMin: next.yMin,
      vMax: next.yMax,
    },
  }
}

export function hitTestBivariateIntegrationHandle(
  overlays: BivariateIntegrationOverlay2D[],
  worldToScreen: (x: number, y: number) => { x: number; y: number },
  screenX: number,
  screenY: number,
  hitRadiusPx = 11,
): BivariateIntegrationHandle | null {
  let bestHandle: BivariateIntegrationHandle | null = null
  let bestDistSq = Infinity

  const check = (
    handle: BivariateIntegrationHandle,
    wx: number,
    wy: number,
    bonusRadius = 0,
  ) => {
    const sp = worldToScreen(wx, wy)
    const dx = sp.x - screenX
    const dy = sp.y - screenY
    const d2 = dx * dx + dy * dy
    const r = hitRadiusPx + bonusRadius
    if (d2 <= r * r && d2 < bestDistSq) {
      bestDistSq = d2
      bestHandle = handle
    }
  }

  // Check highest-priority bound handles first, then vertices & rect corners
  for (let i = overlays.length - 1; i >= 0; i--) {
    const ov = overlays[i]
    if (ov.line) {
      if (ov.line.boundA) {
        check({ kind: "lineBound", itemId: ov.itemId, bound: "a" }, ov.line.boundA.x, ov.line.boundA.y, 2)
      }
      if (ov.line.boundB) {
        check({ kind: "lineBound", itemId: ov.itemId, bound: "b" }, ov.line.boundB.x, ov.line.boundB.y, 2)
      }
      ov.line.vertices.forEach((v, idx) => {
        check({ kind: "lineVertex", itemId: ov.itemId, index: idx }, v.x, v.y)
      })
    }
    if (ov.double) {
      ov.double.vertices.forEach((v, idx) => {
        check({ kind: "doublePolyVertex", itemId: ov.itemId, index: idx }, v.x, v.y)
      })
      for (const rc of ov.double.rectCorners) {
        check({ kind: "doubleRectCorner", itemId: ov.itemId, corner: rc.corner }, rc.x, rc.y)
      }
    }
    if (ov.surface) {
      ov.surface.vertices.forEach((v, idx) => {
        check({ kind: "surfacePolyVertex", itemId: ov.itemId, index: idx }, v.x, v.y)
      })
      for (const rc of ov.surface.rectCorners) {
        check({ kind: "surfaceRectCorner", itemId: ov.itemId, corner: rc.corner }, rc.x, rc.y)
      }
    }
  }

  return bestHandle
}

function signedArea2D(pts: Point2D[]): number {
  let area = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    area += a.x * b.y - b.x * a.y
  }
  return 0.5 * area
}

function cross2D(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function pointInTriangle2D(p: Point2D, a: Point2D, b: Point2D, c: Point2D): boolean {
  const c1 = cross2D(a, b, p)
  const c2 = cross2D(b, c, p)
  const c3 = cross2D(c, a, p)
  const hasNeg = c1 < -1e-10 || c2 < -1e-10 || c3 < -1e-10
  const hasPos = c1 > 1e-10 || c2 > 1e-10 || c3 > 1e-10
  return !(hasNeg && hasPos)
}

/**
 * Triangulates a simple 2D polygon (convex or concave) into `[a, b, c]` point triples
 * using ear clipping with a safe triangle-fan fallback for degenerate self-touching inputs.
 */
export function triangulatePolygon2D(polygon: Point2D[]): [Point2D, Point2D, Point2D][] {
  if (polygon.length < 3) return []
  const cleaned: Point2D[] = []
  for (const p of polygon) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
    const prev = cleaned[cleaned.length - 1]
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-9) {
      cleaned.push(p)
    }
  }
  if (
    cleaned.length > 2 &&
    Math.hypot(
      cleaned[0].x - cleaned[cleaned.length - 1].x,
      cleaned[0].y - cleaned[cleaned.length - 1].y,
    ) <= 1e-9
  ) {
    cleaned.pop()
  }
  if (cleaned.length < 3) return []
  if (cleaned.length === 3) return [[cleaned[0], cleaned[1], cleaned[2]]]

  const area = signedArea2D(cleaned)
  if (Math.abs(area) < 1e-12) return []
  const ccw = area > 0 ? cleaned.slice() : cleaned.slice().reverse()

  const indices = ccw.map((_, i) => i)
  const tris: [Point2D, Point2D, Point2D][] = []
  let guard = indices.length * indices.length + 10

  while (indices.length > 3 && guard-- > 0) {
    let earFound = false
    const n = indices.length
    for (let i = 0; i < n; i++) {
      const iPrev = indices[(i + n - 1) % n]
      const iCurr = indices[i]
      const iNext = indices[(i + 1) % n]
      const a = ccw[iPrev]
      const b = ccw[iCurr]
      const c = ccw[iNext]
      if (cross2D(a, b, c) <= 1e-10) continue

      let hasInside = false
      for (let j = 0; j < n; j++) {
        const idx = indices[j]
        if (idx === iPrev || idx === iCurr || idx === iNext) continue
        if (pointInTriangle2D(ccw[idx], a, b, c)) {
          hasInside = true
          break
        }
      }
      if (!hasInside) {
        tris.push([a, b, c])
        indices.splice(i, 1)
        earFound = true
        break
      }
    }
    if (!earFound) break
  }

  if (indices.length === 3) {
    tris.push([ccw[indices[0]], ccw[indices[1]], ccw[indices[2]]])
  } else if (tris.length === 0) {
    for (let i = 1; i < ccw.length - 1; i++) {
      tris.push([ccw[0], ccw[i], ccw[i + 1]])
    }
  }
  return tris
}

