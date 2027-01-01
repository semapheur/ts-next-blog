import {
  evalPolylineAtFraction3D,
  isPointInPolygon2D,
  polygonBoundingBox2D,
  slicePolylineByFraction3D,
} from "./plot3dCalculus";
import { LineBufferBuilder, SurfaceMeshBuilder } from "./plot3dGeometry";
import {
  sampleColormap3D,
  v3Add,
  v3Cross,
  v3IsFinite,
  v3Len,
  v3Normalize,
  v3Scale,
  v3Sub,
} from "./plot3dMath";
import {
  EQUILIBRIUM_COLORS,
  pushArrowhead3D,
  type EquilibriumAnalysis3D,
  type Ode3DFlowArrow,
  type Ode3DIntegrationResult,
} from "./plot3dOdeEngine";
import {
  BASIN_DIVERGENT_HEX,
  BASIN_PALETTE_HEX,
  BASIN_UNCLASSIFIED_HEX,
  buildPoincareBasis,
  MANIFOLD_STABLE_HEX,
  MANIFOLD_UNSTABLE_HEX,
  sliceUVToWorld3D,
  type BasinSliceResult3D,
  type DetectedAttractor3D,
  type FtleSliceResult3D,
  type InvariantManifolds3DResult,
  type PoincareCrossing3D,
} from "./plot3dDynamicsEngine";
import type {
  Bounds3D,
  CriticalPoint3D,
  CurlFieldSample3D,
  CurveDiffPointResult3D,
  DiffPointResult3D,
  DivergenceVolumeData3D,
  ExplicitSurface3DItem,
  ParametricCurve3DItem,
  ParametricSurface3DItem,
  Plot3DItem,
  Point2D,
  SelectedHandle3D,
  SurfaceGradientSample3D,
  Vec3,
  VectorField3DItem,
  VectorFieldDiffPointResult3D,
} from "./plot3dTypes";
import type { RGBA } from "./types";

function hexToRgba(hex: string, alpha = 1): RGBA {
  const clean = hex.replace("#", "");
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16) / 255;
    const g = Number.parseInt(clean[1] + clean[1], 16) / 255;
    const b = Number.parseInt(clean[2] + clean[2], 16) / 255;
    return [r, g, b, alpha];
  }
  const n = Number.parseInt(clean, 16);
  if (!Number.isFinite(n)) return [0.95, 0.45, 0.15, alpha];
  return [
    ((n >> 16) & 255) / 255,
    ((n >> 8) & 255) / 255,
    (n & 255) / 255,
    alpha,
  ];
}

export function pushArrow3D(
  lb: LineBufferBuilder,
  origin: Vec3,
  vec: Vec3,
  color: RGBA,
  headFraction = 0.24,
): void {
  const len = v3Len(vec);
  if (!Number.isFinite(len) || len < 1e-6) return;
  const tip = v3Add(origin, vec);
  lb.pushLine(origin, tip, color);
  const dir = v3Scale(vec, 1 / len);
  const ref =
    Math.abs(dir.z) < 0.8 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
  const u = v3Normalize(v3Cross(dir, ref));
  const v = v3Normalize(v3Cross(dir, u));
  const headLen = len * headFraction;
  const headRad = headLen * 0.42;
  const base = v3Add(tip, v3Scale(dir, -headLen));
  lb.pushLine(tip, v3Add(base, v3Scale(u, headRad)), color);
  lb.pushLine(tip, v3Add(base, v3Scale(u, -headRad)), color);
  lb.pushLine(tip, v3Add(base, v3Scale(v, headRad)), color);
  lb.pushLine(tip, v3Add(base, v3Scale(v, -headRad)), color);
}

export function pushBoxOverlay3D(
  lb: LineBufferBuilder,
  smb: SurfaceMeshBuilder,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  zMin: number,
  zMax: number,
  borderCol: RGBA,
  fillCol: RGBA,
): void {
  if (xMax <= xMin || yMax <= yMin || zMax <= zMin) return;
  const c000 = { x: xMin, y: yMin, z: zMin };
  const c100 = { x: xMax, y: yMin, z: zMin };
  const c110 = { x: xMax, y: yMax, z: zMin };
  const c010 = { x: xMin, y: yMax, z: zMin };
  const c001 = { x: xMin, y: yMin, z: zMax };
  const c101 = { x: xMax, y: yMin, z: zMax };
  const c111 = { x: xMax, y: yMax, z: zMax };
  const c011 = { x: xMin, y: yMax, z: zMax };

  const edges: Array<[Vec3, Vec3]> = [
    [c000, c100],
    [c100, c110],
    [c110, c010],
    [c010, c000],
    [c001, c101],
    [c101, c111],
    [c111, c011],
    [c011, c001],
    [c000, c001],
    [c100, c101],
    [c110, c111],
    [c010, c011],
  ];
  for (const [a, b] of edges) lb.pushLine(a, b, borderCol);

  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, n: Vec3) => {
    smb.pushTriangle(a, b, c, n, n, n, fillCol, fillCol, fillCol);
    smb.pushTriangle(a, c, d, n, n, n, fillCol, fillCol, fillCol);
  };
  quad(c000, c100, c110, c010, { x: 0, y: 0, z: -1 });
  quad(c001, c101, c111, c011, { x: 0, y: 0, z: 1 });
  quad(c000, c100, c101, c001, { x: 0, y: -1, z: 0 });
  quad(c010, c110, c111, c011, { x: 0, y: 1, z: 0 });
  quad(c000, c010, c011, c001, { x: -1, y: 0, z: 0 });
  quad(c100, c110, c111, c101, { x: 1, y: 0, z: 0 });
}

export function pushCylinderOverlay3D(
  lb: LineBufferBuilder,
  smb: SurfaceMeshBuilder,
  radius: number,
  zMin: number,
  zMax: number,
  borderCol: RGBA,
  fillCol: RGBA,
  segs = 28,
): void {
  if (radius <= 0.01 || zMax <= zMin) return;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = radius * Math.cos(a0);
    const y0 = radius * Math.sin(a0);
    const x1 = radius * Math.cos(a1);
    const y1 = radius * Math.sin(a1);
    const b0 = { x: x0, y: y0, z: zMin };
    const b1 = { x: x1, y: y1, z: zMin };
    const t0 = { x: x0, y: y0, z: zMax };
    const t1 = { x: x1, y: y1, z: zMax };
    lb.pushLine(b0, b1, borderCol);
    lb.pushLine(t0, t1, borderCol);
    if (i % 7 === 0) lb.pushLine(b0, t0, borderCol);
    const n = v3Normalize({ x: x0 + x1, y: y0 + y1, z: 0 });
    smb.pushTriangle(b0, b1, t1, n, n, n, fillCol, fillCol, fillCol);
    smb.pushTriangle(b0, t1, t0, n, n, n, fillCol, fillCol, fillCol);
    smb.pushTriangle(
      { x: 0, y: 0, z: zMax },
      t0,
      t1,
      { x: 0, y: 0, z: 1 },
      { x: 0, y: 0, z: 1 },
      { x: 0, y: 0, z: 1 },
      fillCol,
      fillCol,
      fillCol,
    );
    smb.pushTriangle(
      { x: 0, y: 0, z: zMin },
      b1,
      b0,
      { x: 0, y: 0, z: -1 },
      { x: 0, y: 0, z: -1 },
      { x: 0, y: 0, z: -1 },
      fillCol,
      fillCol,
      fillCol,
    );
  }
}

export function pushSphereOverlay3D(
  lb: LineBufferBuilder,
  smb: SurfaceMeshBuilder,
  radius: number,
  borderCol: RGBA,
  fillCol: RGBA,
  uSegs = 24,
  vSegs = 12,
): void {
  if (radius <= 0.01) return;
  for (let i = 0; i < uSegs; i++) {
    const th0 = (i / uSegs) * Math.PI * 2;
    const th1 = ((i + 1) / uSegs) * Math.PI * 2;
    for (let j = 0; j < vSegs; j++) {
      const ph0 = (j / vSegs) * Math.PI;
      const ph1 = ((j + 1) / vSegs) * Math.PI;
      const pt = (th: number, ph: number): Vec3 => ({
        x: radius * Math.sin(ph) * Math.cos(th),
        y: radius * Math.sin(ph) * Math.sin(th),
        z: radius * Math.cos(ph),
      });
      const p00 = pt(th0, ph0);
      const p10 = pt(th1, ph0);
      const p11 = pt(th1, ph1);
      const p01 = pt(th0, ph1);
      const n = v3Normalize(v3Add(v3Add(p00, p10), v3Add(p11, p01)));
      smb.pushTriangle(p00, p10, p11, n, n, n, fillCol, fillCol, fillCol);
      smb.pushTriangle(p00, p11, p01, n, n, n, fillCol, fillCol, fillCol);
      if (j === Math.floor(vSegs / 2)) lb.pushLine(p00, p10, borderCol);
    }
    if (i % 6 === 0) {
      for (let j = 0; j < vSegs; j++) {
        const ph0 = (j / vSegs) * Math.PI;
        const ph1 = ((j + 1) / vSegs) * Math.PI;
        lb.pushLine(
          {
            x: radius * Math.sin(ph0) * Math.cos(th0),
            y: radius * Math.sin(ph0) * Math.sin(th0),
            z: radius * Math.cos(ph0),
          },
          {
            x: radius * Math.sin(ph1) * Math.cos(th0),
            y: radius * Math.sin(ph1) * Math.sin(th0),
            z: radius * Math.cos(ph1),
          },
          borderCol,
        );
      }
    }
  }
}

export interface CalculusOverlayCollectors {
  lb: LineBufferBuilder;
  ab: LineBufferBuilder;
  smb: SurfaceMeshBuilder;
  /** Optional surface-attached triangle overlay buffer drawn above opaque/translucent surfaces without depth jitter. */
  surfaceOverlaySmb?: SurfaceMeshBuilder;
  /** Optional surface-attached line overlay buffer drawn above surfaces (gradient arrows, polygon borders, base polylines). */
  surfaceOverlayLb?: LineBufferBuilder;
  /** Optional emphasized surface-attached line overlay buffer drawn above surfaces (active path & projected curve). */
  surfaceOverlayAb?: LineBufferBuilder;
  screenMarkers: Array<{
    world: Vec3;
    radius: number;
    fill: RGBA;
    stroke: RGBA;
    strokeWidth: number;
    shape?: 0 | 1 | 2 | 3 | 4 | 5;
  }>;
  screenLabels: Array<{
    text: string;
    world: Vec3;
    color: RGBA;
    bg: RGBA;
    fontSizePx?: number;
  }>;
  labelText: RGBA;
  labelBg: RGBA;
}

function handlesEqual(
  a: SelectedHandle3D | null,
  b: SelectedHandle3D,
): boolean {
  if (!a || a.kind !== b.kind || a.itemId !== b.itemId) return false;
  if ("pointId" in a && "pointId" in b) return a.pointId === b.pointId;
  if ("index" in a && "index" in b) return a.index === b.index;
  if ("bound" in a && "bound" in b) return a.bound === b.bound;
  if ("corner" in a && "corner" in b) return a.corner === b.corner;
  if (
    a.kind === "vectorFieldPoincareCenter" ||
    a.kind === "vectorFieldPoincareNormal"
  ) {
    return true;
  }
  return false;
}

export function renderSurfaceDiffPointOverlay(
  c: CalculusOverlayCollectors,
  item: ExplicitSurface3DItem | ParametricSurface3DItem,
  pt: {
    id: string;
    label: string;
    color: string;
    visible: boolean;
    showTangentPlane: boolean;
    showNormal: boolean;
    showGradient: boolean;
    showDirectional: boolean;
    planeSize: number;
    vectorScale: number;
  },
  res: DiffPointResult3D,
  selectedHandle: SelectedHandle3D | null,
): void {
  if (!pt.visible || !res.valid || !res.world || !res.normal) return;
  const p = res.world;
  const n = res.normal;
  const handleRef: SelectedHandle3D =
    item.kind === "surface"
      ? { kind: "surfaceDiffPoint", itemId: item.id, pointId: pt.id }
      : { kind: "paramSurfaceDiffPoint", itemId: item.id, pointId: pt.id };
  const isSel = handlesEqual(selectedHandle, handleRef);

  if (pt.showTangentPlane && res.basisE1 && res.basisE2) {
    const lift = v3Scale(n, 0.01);
    const e1s = v3Scale(res.basisE1, pt.planeSize);
    const e2s = v3Scale(res.basisE2, pt.planeSize);
    const center = v3Add(p, lift);
    const c0 = v3Add(v3Add(center, v3Scale(e1s, -1)), v3Scale(e2s, -1));
    const c1 = v3Add(v3Add(center, e1s), v3Scale(e2s, -1));
    const c2 = v3Add(v3Add(center, e1s), e2s);
    const c3 = v3Add(v3Add(center, v3Scale(e1s, -1)), e2s);
    const fill = hexToRgba(pt.color, 0.24);
    c.smb.pushTriangle(c0, c1, c2, n, n, n, fill, fill, fill);
    c.smb.pushTriangle(c0, c2, c3, n, n, n, fill, fill, fill);
    const bCol = hexToRgba(pt.color, 0.92);
    c.lb.pushLine(c0, c1, bCol);
    c.lb.pushLine(c1, c2, bCol);
    c.lb.pushLine(c2, c3, bCol);
    c.lb.pushLine(c3, c0, bCol);
  }

  if (pt.showNormal) {
    pushArrow3D(
      c.ab,
      p,
      v3Scale(n, 1.05 * pt.vectorScale),
      [0.39, 0.4, 0.95, 0.98],
    );
  }

  if (item.kind === "surface") {
    if (pt.showGradient && res.surfaceGradient) {
      const g = res.surfaceGradient;
      const gLen = v3Len(g);
      if (gLen > 1e-6) {
        const len =
          Math.min(2.0, Math.max(0.28, res.gradientNorm)) *
          0.85 *
          pt.vectorScale;
        pushArrow3D(
          c.ab,
          v3Add(p, v3Scale(n, 0.02)),
          v3Scale(g, len / gLen),
          [0.94, 0.27, 0.27, 0.98],
        );
      }
    }
  } else {
    // Parametric surface: show both parameter tangent vectors r_u and r_v
    if (pt.showGradient && res.tangentU && res.tangentV) {
      const lu = v3Len(res.tangentU);
      const lv = v3Len(res.tangentV);
      if (lu > 1e-6) {
        const len = Math.min(1.6, Math.max(0.45, lu * 0.5)) * pt.vectorScale;
        pushArrow3D(
          c.ab,
          v3Add(p, v3Scale(n, 0.02)),
          v3Scale(res.tangentU, len / lu),
          [0.94, 0.27, 0.27, 0.98],
        );
      }
      if (lv > 1e-6) {
        const len = Math.min(1.6, Math.max(0.45, lv * 0.5)) * pt.vectorScale;
        pushArrow3D(
          c.ab,
          v3Add(p, v3Scale(n, 0.02)),
          v3Scale(res.tangentV, len / lv),
          [0.16, 0.72, 0.34, 0.98],
        );
      }
    }
  }

  if (pt.showDirectional && res.directionalVec) {
    const dv = res.directionalVec;
    const dLen = v3Len(dv);
    if (dLen > 1e-6) {
      pushArrow3D(
        c.ab,
        v3Add(p, v3Scale(n, 0.02)),
        v3Scale(dv, (1.0 * pt.vectorScale) / dLen),
        [0.06, 0.72, 0.51, 0.98],
      );
    }
  }

  c.screenMarkers.push({
    world: p,
    radius: isSel ? 7.5 : 5.5,
    fill: hexToRgba(pt.color, 1),
    stroke: isSel ? [1, 1, 1, 1] : [1, 1, 1, 0.85],
    strokeWidth: isSel ? 2.5 : 1.5,
    shape: 0,
  });
  c.screenLabels.push({
    text: pt.label,
    world: v3Add(p, v3Scale(n, 0.24)),
    color: c.labelText,
    bg: c.labelBg,
    fontSizePx: isSel ? 11 : 10,
  });
}

export function renderGradientFieldOverlay(
  c: CalculusOverlayCollectors,
  samples: SurfaceGradientSample3D[],
  maxMag: number,
  scale: number,
  colorByMagnitude: boolean,
  colormap: Parameters<typeof sampleColormap3D>[0],
  uniformColorHex: string,
  cellSize?: number,
): void {
  const uniform = hexToRgba(uniformColorHex, 0.92);
  const useCellScale =
    cellSize !== undefined && Number.isFinite(cellSize) && cellSize > 1e-6;
  const targetLb = c.surfaceOverlayLb ?? c.lb;
  for (const s of samples) {
    if (s.magnitude < 1e-6) continue;
    const gLen = v3Len(s.gradient);
    if (gLen < 1e-6) continue;
    const tMag = maxMag > 1e-6 ? Math.min(1, s.magnitude / maxMag) : 0;
    const len =
      (useCellScale
        ? Math.min(
            cellSize * 0.88,
            Math.max(cellSize * 0.18, tMag * cellSize * 0.85),
          )
        : Math.min(1.35, Math.max(0.18, tMag * 0.9))) * scale;
    const col = colorByMagnitude
      ? sampleColormap3D(colormap, tMag, 0.94, false)
      : uniform;
    pushArrow3D(
      targetLb,
      v3Add(s.world, v3Scale(s.normal, 0.02)),
      v3Scale(s.gradient, len / gLen),
      col,
      0.28,
    );
  }
}

export function renderCriticalPointsOverlay(
  c: CalculusOverlayCollectors,
  points: CriticalPoint3D[],
  hoveredCpId?: string | null,
): void {
  for (const cp of points) {
    const isHovered = Boolean(hoveredCpId && cp.id === hoveredCpId);
    const fill: RGBA =
      cp.kind === "max"
        ? [0.06, 0.72, 0.45, 1]
        : cp.kind === "min"
          ? [0.15, 0.52, 0.95, 1]
          : cp.kind === "saddle"
            ? [0.95, 0.62, 0.12, 1]
            : [0.6, 0.6, 0.65, 1];
    if (isHovered) {
      c.screenMarkers.push({
        world: { x: cp.x, y: cp.y, z: cp.z },
        radius: 10.5,
        fill: [1, 0.9, 0.25, 0.28],
        stroke: [1, 0.88, 0.2, 0.98],
        strokeWidth: 2.2,
        shape: 0,
      });
    }
    c.screenMarkers.push({
      world: { x: cp.x, y: cp.y, z: cp.z },
      radius: isHovered ? 7.2 : 5.5,
      fill,
      stroke: isHovered ? [1, 0.94, 0.35, 1] : [1, 1, 1, 0.95],
      strokeWidth: isHovered ? 2.2 : 1.5,
      shape: cp.kind === "max" ? 2 : cp.kind === "min" ? 3 : 1,
    });
    if (isHovered) {
      const suffix = cp.reason === "undefined-gradient" ? " (∇f undef)" : "";
      c.screenLabels.push({
        text: `${cp.kind}${suffix} (${cp.x.toFixed(2)}, ${cp.y.toFixed(2)}, ${cp.z.toFixed(2)})`,
        world: { x: cp.x, y: cp.y, z: cp.z },
        color: c.labelText,
        bg: c.labelBg,
        fontSizePx: 10,
      });
    }
  }
}

export function renderPlanarPolygonAndVolumeOverlay(
  c: CalculusOverlayCollectors,
  item: ExplicitSurface3DItem,
  surfaceZFn: (x: number, y: number) => number,
  domainMode: "rectangle" | "polygon" | "parametric",
  rect: { xMin: number; xMax: number; yMin: number; yMax: number },
  polygon: Point2D[],
  param: {
    uMin: number;
    uMax: number;
    yMinFn?: (u: number) => number;
    yMaxFn?: (u: number) => number;
  },
  showDomain: boolean,
  showVolume: boolean,
  selectedHandle: SelectedHandle3D | null,
  polyHandleKind: "surfaceDoublePolyVertex" | "surfaceScalarPolyVertex",
  accentHex = "#06b6d4",
): void {
  const borderCol = hexToRgba(accentHex, 0.96);
  const domFill = hexToRgba(accentHex, 0.18);
  const volFill = hexToRgba(accentHex, 0.26);
  const targetSmb = c.surfaceOverlaySmb ?? c.smb;
  const targetLb = c.surfaceOverlayLb ?? c.lb;
  const nRes = 28;
  const up: Vec3 = { x: 0, y: 0, z: 1 };

  const normalStep = (() => {
    if (domainMode === "polygon" && polygon.length >= 3) {
      const bb = polygonBoundingBox2D(polygon);
      if (bb) {
        return Math.max(
          1e-4,
          Math.max(bb.xMax - bb.xMin, bb.yMax - bb.yMin) * 0.002,
        );
      }
    }
    if (domainMode === "parametric") {
      return Math.max(1e-4, Math.abs(param.uMax - param.uMin) * 0.002);
    }
    return Math.max(
      1e-4,
      Math.max(rect.xMax - rect.xMin, rect.yMax - rect.yMin) * 0.002,
    );
  })();

  const evalNormal = (x: number, y: number): Vec3 => {
    const zxp = surfaceZFn(x + normalStep, y);
    const zxm = surfaceZFn(x - normalStep, y);
    const zyp = surfaceZFn(x, y + normalStep);
    const zym = surfaceZFn(x, y - normalStep);
    if (![zxp, zxm, zyp, zym].every(Number.isFinite)) return up;
    const dzdx = (zxp - zxm) / (2 * normalStep);
    const dzdy = (zyp - zym) / (2 * normalStep);
    const n = v3Normalize({ x: -dzdx, y: -dzdy, z: 1 });
    return v3IsFinite(n) ? n : up;
  };

  // Emit domain triangles before projected surface triangles for deterministic, jitter-free layering
  const domSmb = new SurfaceMeshBuilder();
  const volSmb = showVolume ? new SurfaceMeshBuilder() : null;

  const pushQuad = (
    p00x: number,
    p00y: number,
    p10x: number,
    p10y: number,
    p11x: number,
    p11y: number,
    p01x: number,
    p01y: number,
  ) => {
    const z00 = surfaceZFn(p00x, p00y);
    const z10 = surfaceZFn(p10x, p10y);
    const z11 = surfaceZFn(p11x, p11y);
    const z01 = surfaceZFn(p01x, p01y);
    if (![z00, z10, z11, z01].every(Number.isFinite)) return;
    if (showDomain) {
      domSmb.pushTriangle(
        { x: p00x, y: p00y, z: 0 },
        { x: p10x, y: p10y, z: 0 },
        { x: p11x, y: p11y, z: 0 },
        up,
        up,
        up,
        domFill,
        domFill,
        domFill,
      );
      domSmb.pushTriangle(
        { x: p00x, y: p00y, z: 0 },
        { x: p11x, y: p11y, z: 0 },
        { x: p01x, y: p01y, z: 0 },
        up,
        up,
        up,
        domFill,
        domFill,
        domFill,
      );
    }
    if (volSmb) {
      const p00 = { x: p00x, y: p00y, z: z00 };
      const p10 = { x: p10x, y: p10y, z: z10 };
      const p11 = { x: p11x, y: p11y, z: z11 };
      const p01 = { x: p01x, y: p01y, z: z01 };
      const n00 = evalNormal(p00x, p00y);
      const n10 = evalNormal(p10x, p10y);
      const n11 = evalNormal(p11x, p11y);
      const n01 = evalNormal(p01x, p01y);
      volSmb.pushTriangle(
        p00,
        p10,
        p11,
        n00,
        n10,
        n11,
        volFill,
        volFill,
        volFill,
      );
      volSmb.pushTriangle(
        p00,
        p11,
        p01,
        n00,
        n11,
        n01,
        volFill,
        volFill,
        volFill,
      );
    }
  };

  const pushCell = (x0: number, y0: number, x1: number, y1: number) => {
    pushQuad(x0, y0, x1, y0, x1, y1, x0, y1);
  };

  const flushOverlayTris = () => {
    const domArr = domSmb.toArrays().translucent;
    for (let i = 0; i < domArr.length; i += 39) {
      targetSmb.pushTriangle(
        { x: domArr[i], y: domArr[i + 1], z: domArr[i + 2] },
        { x: domArr[i + 13], y: domArr[i + 14], z: domArr[i + 15] },
        { x: domArr[i + 26], y: domArr[i + 27], z: domArr[i + 28] },
        { x: domArr[i + 3], y: domArr[i + 4], z: domArr[i + 5] },
        { x: domArr[i + 16], y: domArr[i + 17], z: domArr[i + 18] },
        { x: domArr[i + 29], y: domArr[i + 30], z: domArr[i + 31] },
        [domArr[i + 6], domArr[i + 7], domArr[i + 8], domArr[i + 9]],
        [domArr[i + 19], domArr[i + 20], domArr[i + 21], domArr[i + 22]],
        [domArr[i + 32], domArr[i + 33], domArr[i + 34], domArr[i + 35]],
      );
    }
    if (volSmb) {
      const volArr = volSmb.toArrays().translucent;
      for (let i = 0; i < volArr.length; i += 39) {
        targetSmb.pushTriangle(
          { x: volArr[i], y: volArr[i + 1], z: volArr[i + 2] },
          { x: volArr[i + 13], y: volArr[i + 14], z: volArr[i + 15] },
          { x: volArr[i + 26], y: volArr[i + 27], z: volArr[i + 28] },
          { x: volArr[i + 3], y: volArr[i + 4], z: volArr[i + 5] },
          { x: volArr[i + 16], y: volArr[i + 17], z: volArr[i + 18] },
          { x: volArr[i + 29], y: volArr[i + 30], z: volArr[i + 31] },
          [volArr[i + 6], volArr[i + 7], volArr[i + 8], volArr[i + 9]],
          [volArr[i + 19], volArr[i + 20], volArr[i + 21], volArr[i + 22]],
          [volArr[i + 32], volArr[i + 33], volArr[i + 34], volArr[i + 35]],
        );
      }
    }
  };

  if (
    domainMode === "rectangle" &&
    rect.xMax > rect.xMin &&
    rect.yMax > rect.yMin
  ) {
    const dx = (rect.xMax - rect.xMin) / nRes;
    const dy = (rect.yMax - rect.yMin) / nRes;
    for (let i = 0; i < nRes; i++) {
      for (let j = 0; j < nRes; j++) {
        pushCell(
          rect.xMin + i * dx,
          rect.yMin + j * dy,
          rect.xMin + (i + 1) * dx,
          rect.yMin + (j + 1) * dy,
        );
      }
    }
    flushOverlayTris();
    const corners: Point2D[] = [
      { x: rect.xMin, y: rect.yMin },
      { x: rect.xMax, y: rect.yMin },
      { x: rect.xMax, y: rect.yMax },
      { x: rect.xMin, y: rect.yMax },
    ];
    for (let e = 0; e < 4; e++) {
      const a = corners[e];
      const b = corners[(e + 1) % 4];
      if (showDomain)
        targetLb.pushLine(
          { x: a.x, y: a.y, z: 0.01 },
          { x: b.x, y: b.y, z: 0.01 },
          borderCol,
        );
      if (showVolume) {
        const za = surfaceZFn(a.x, a.y);
        if (Number.isFinite(za))
          targetLb.pushLine(
            { x: a.x, y: a.y, z: 0 },
            { x: a.x, y: a.y, z: za },
            hexToRgba(accentHex, 0.55),
          );
        for (let s = 0; s < 24; s++) {
          const t0 = s / 24;
          const t1 = (s + 1) / 24;
          const x0 = a.x + (b.x - a.x) * t0;
          const y0 = a.y + (b.y - a.y) * t0;
          const x1 = a.x + (b.x - a.x) * t1;
          const y1 = a.y + (b.y - a.y) * t1;
          const z0 = surfaceZFn(x0, y0);
          const z1 = surfaceZFn(x1, y1);
          if (Number.isFinite(z0) && Number.isFinite(z1)) {
            targetLb.pushLine(
              { x: x0, y: y0, z: z0 },
              { x: x1, y: y1, z: z1 },
              borderCol,
            );
          }
        }
      }
    }
  } else if (domainMode === "polygon" && polygon.length >= 3) {
    const bb = polygonBoundingBox2D(polygon);
    if (bb) {
      // Adaptive boundary refinement eliminates coarse cell popping during interactive polygon edits
      const pushPolyCell = (
        x0: number,
        y0: number,
        x1: number,
        y1: number,
        depth: number,
      ) => {
        const in00 = isPointInPolygon2D(x0, y0, polygon);
        const in10 = isPointInPolygon2D(x1, y0, polygon);
        const in11 = isPointInPolygon2D(x1, y1, polygon);
        const in01 = isPointInPolygon2D(x0, y1, polygon);
        const inCount =
          (in00 ? 1 : 0) + (in10 ? 1 : 0) + (in11 ? 1 : 0) + (in01 ? 1 : 0);
        if (inCount === 4) {
          pushCell(x0, y0, x1, y1);
          return;
        }
        const cx = 0.5 * (x0 + x1);
        const cy = 0.5 * (y0 + y1);
        const inCenter = isPointInPolygon2D(cx, cy, polygon);
        if (inCount === 0 && !inCenter) {
          // Check if any polygon vertex falls inside this cell (thin spike)
          if (depth === 0) return;
          let hasVert = false;
          for (let k = 0; k < polygon.length; k++) {
            const p = polygon[k];
            if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) {
              hasVert = true;
              break;
            }
          }
          if (!hasVert) return;
        }
        if (depth <= 0) {
          if (inCenter || inCount >= 2) {
            pushCell(x0, y0, x1, y1);
          }
          return;
        }
        pushPolyCell(x0, y0, cx, cy, depth - 1);
        pushPolyCell(cx, y0, x1, cy, depth - 1);
        pushPolyCell(cx, cy, x1, y1, depth - 1);
        pushPolyCell(x0, cy, cx, y1, depth - 1);
      };

      const dx = (bb.xMax - bb.xMin) / nRes;
      const dy = (bb.yMax - bb.yMin) / nRes;
      for (let i = 0; i < nRes; i++) {
        for (let j = 0; j < nRes; j++) {
          pushPolyCell(
            bb.xMin + i * dx,
            bb.yMin + j * dy,
            bb.xMin + (i + 1) * dx,
            bb.yMin + (j + 1) * dy,
            2,
          );
        }
      }
      flushOverlayTris();
    }
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      if (showDomain)
        targetLb.pushLine(
          { x: a.x, y: a.y, z: 0.01 },
          { x: b.x, y: b.y, z: 0.01 },
          borderCol,
        );
      const isSel = handlesEqual(selectedHandle, {
        kind: polyHandleKind,
        itemId: item.id,
        index: i,
      });
      c.screenMarkers.push({
        world: { x: a.x, y: a.y, z: 0.02 },
        radius: isSel ? 7 : 5,
        fill: borderCol,
        stroke: [1, 1, 1, 0.95],
        strokeWidth: isSel ? 2.2 : 1.5,
        shape: 0,
      });
      if (showVolume) {
        const za = surfaceZFn(a.x, a.y);
        if (Number.isFinite(za))
          targetLb.pushLine(
            { x: a.x, y: a.y, z: 0 },
            { x: a.x, y: a.y, z: za },
            hexToRgba(accentHex, 0.55),
          );
        for (let s = 0; s < 20; s++) {
          const t0 = s / 20;
          const t1 = (s + 1) / 20;
          const x0 = a.x + (b.x - a.x) * t0;
          const y0 = a.y + (b.y - a.y) * t0;
          const x1 = a.x + (b.x - a.x) * t1;
          const y1 = a.y + (b.y - a.y) * t1;
          const z0 = surfaceZFn(x0, y0);
          const z1 = surfaceZFn(x1, y1);
          if (Number.isFinite(z0) && Number.isFinite(z1)) {
            targetLb.pushLine(
              { x: x0, y: y0, z: z0 },
              { x: x1, y: y1, z: z1 },
              borderCol,
            );
          }
        }
      }
    }
  } else if (
    domainMode === "parametric" &&
    param.yMinFn &&
    param.yMaxFn &&
    param.uMax > param.uMin
  ) {
    const du = (param.uMax - param.uMin) / nRes;
    const ny = 12;
    for (let i = 0; i < nRes; i++) {
      const u0 = param.uMin + i * du;
      const u1 = u0 + du;
      const y0a = param.yMinFn(u0);
      const y1a = param.yMaxFn(u0);
      const y0b = param.yMinFn(u1);
      const y1b = param.yMaxFn(u1);
      if (![y0a, y1a, y0b, y1b].every(Number.isFinite)) continue;
      if (showDomain) {
        targetLb.pushLine(
          { x: u0, y: y0a, z: 0.01 },
          { x: u1, y: y0b, z: 0.01 },
          borderCol,
        );
        targetLb.pushLine(
          { x: u0, y: y1a, z: 0.01 },
          { x: u1, y: y1b, z: 0.01 },
          borderCol,
        );
      }
      if (showVolume) {
        const za0 = surfaceZFn(u0, y0a);
        const za1 = surfaceZFn(u1, y0b);
        const zb0 = surfaceZFn(u0, y1a);
        const zb1 = surfaceZFn(u1, y1b);
        if (Number.isFinite(za0) && Number.isFinite(za1)) {
          targetLb.pushLine(
            { x: u0, y: y0a, z: za0 },
            { x: u1, y: y0b, z: za1 },
            borderCol,
          );
        }
        if (Number.isFinite(zb0) && Number.isFinite(zb1)) {
          targetLb.pushLine(
            { x: u0, y: y1a, z: zb0 },
            { x: u1, y: y1b, z: zb1 },
            borderCol,
          );
        }
      }
      if (y1a > y0a || y1b > y0b) {
        for (let j = 0; j < ny; j++) {
          const t0 = j / ny;
          const t1 = (j + 1) / ny;
          const p00y = y0a + (y1a - y0a) * t0;
          const p01y = y0a + (y1a - y0a) * t1;
          const p10y = y0b + (y1b - y0b) * t0;
          const p11y = y0b + (y1b - y0b) * t1;
          pushQuad(u0, p00y, u1, p10y, u1, p11y, u0, p01y);
        }
      }
    }
    flushOverlayTris();
  }
}

function pushAdaptiveProjectedSegment(
  lb: LineBufferBuilder,
  a: { x: number; y: number },
  b: { x: number; y: number },
  surfaceZFn: (x: number, y: number) => number,
  color: RGBA,
  options?: {
    minBaseSegs?: number;
    maxBaseSegs?: number;
    targetStep?: number;
    maxDepth?: number;
    maxTotalSegs?: number;
    relTol?: number;
    onFirstFinite?: (p: Vec3) => void;
  },
): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const segLen = Math.hypot(dx, dy);
  if (!Number.isFinite(segLen) || segLen < 1e-8) return;

  const minBase = options?.minBaseSegs ?? 16;
  const maxBase = options?.maxBaseSegs ?? 256;
  const targetStep = options?.targetStep ?? 0.18;
  const maxDepth = options?.maxDepth ?? 5;
  const maxTotalSegs = options?.maxTotalSegs ?? 2048;
  const relTol = options?.relTol ?? 0.005;

  const baseSegs = Math.min(
    maxBase,
    Math.max(minBase, Math.ceil(segLen / targetStep)),
  );
  const baseTs = new Array<number>(baseSegs + 1);
  const baseZs = new Array<number>(baseSegs + 1);
  let zMin = Infinity;
  let zMax = -Infinity;
  let firstFiniteEmitted = false;

  for (let s = 0; s <= baseSegs; s++) {
    const t = s / baseSegs;
    const z = surfaceZFn(a.x + dx * t, a.y + dy * t);
    baseTs[s] = t;
    baseZs[s] = z;
    if (Number.isFinite(z)) {
      if (z < zMin) zMin = z;
      if (z > zMax) zMax = z;
    }
  }

  const zRange =
    Number.isFinite(zMin) && Number.isFinite(zMax)
      ? Math.max(1e-3, zMax - zMin)
      : 1;
  const tol = zRange * relTol;
  let emitted = 0;

  const emitSpan = (
    t0: number,
    z0: number,
    t1: number,
    z1: number,
    depth: number,
    remainingBase: number,
  ): void => {
    const finite0 = Number.isFinite(z0);
    const finite1 = Number.isFinite(z1);
    const spanLen = segLen * (t1 - t0);
    const canSplit =
      depth < maxDepth &&
      emitted + remainingBase + 1 < maxTotalSegs &&
      spanLen > 1e-4;

    if (canSplit) {
      if (finite0 && finite1) {
        const tm = 0.5 * (t0 + t1);
        const zm = surfaceZFn(a.x + dx * tm, a.y + dy * tm);
        if (Number.isFinite(zm)) {
          const zLin = 0.5 * (z0 + z1);
          const err = Math.abs(zm - zLin);
          // Avoid spending the whole budget on discontinuities/poles
          const isJump = Math.abs(z1 - z0) > 4 * zRange && depth >= 2;
          if (!isJump && err > tol) {
            emitSpan(t0, z0, tm, zm, depth + 1, remainingBase + 1);
            emitSpan(tm, zm, t1, z1, depth + 1, remainingBase);
            return;
          }
        } else if (depth < 2) {
          emitSpan(t0, z0, tm, zm, depth + 1, remainingBase + 1);
          emitSpan(tm, zm, t1, z1, depth + 1, remainingBase);
          return;
        }
      } else if (depth < 2) {
        const tm = 0.5 * (t0 + t1);
        const zm = surfaceZFn(a.x + dx * tm, a.y + dy * tm);
        emitSpan(t0, z0, tm, zm, depth + 1, remainingBase + 1);
        emitSpan(tm, zm, t1, z1, depth + 1, remainingBase);
        return;
      }
    }

    if (finite0 && finite1) {
      const p0: Vec3 = { x: a.x + dx * t0, y: a.y + dy * t0, z: z0 };
      const p1: Vec3 = { x: a.x + dx * t1, y: a.y + dy * t1, z: z1 };
      if (!firstFiniteEmitted && options?.onFirstFinite) {
        firstFiniteEmitted = true;
        options.onFirstFinite(p0);
      }
      lb.pushLine(p0, p1, color);
      emitted++;
    }
  };

  for (let s = 0; s < baseSegs; s++) {
    emitSpan(
      baseTs[s],
      baseZs[s],
      baseTs[s + 1],
      baseZs[s + 1],
      0,
      baseSegs - s - 1,
    );
  }
}

export function renderSurfaceLineIntegralOverlay(
  c: CalculusOverlayCollectors,
  item: ExplicitSurface3DItem,
  cfg: NonNullable<ExplicitSurface3DItem["integration"]>["lineIntegral"],
  surfaceZFn: ((x: number, y: number) => number) | null,
  paramFx: ((t: number) => number) | null,
  paramFy: ((t: number) => number) | null,
  selectedHandle: SelectedHandle3D | null,
): void {
  if (!cfg.enabled) return;
  const baseCol: RGBA = [0.92, 0.22, 0.58, 0.45];
  const activeCol: RGBA = [0.95, 0.18, 0.52, 1];
  const projCol: RGBA = [0.98, 0.55, 0.18, 0.98];

  const samplePath = (): Vec3[] => {
    if (cfg.mode === "polyline") {
      return cfg.vertices.map((p) => ({ x: p.x, y: p.y, z: 0.01 }));
    }
    if (!paramFx || !paramFy) return [];
    const pts: Vec3[] = [];
    const N = 80;
    for (let i = 0; i <= N; i++) {
      const t = cfg.tMin + (i / N) * (cfg.tMax - cfg.tMin);
      const x = paramFx(t);
      const y = paramFy(t);
      if (Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y, z: 0.01 });
    }
    return pts;
  };

  const pts = samplePath();
  if (pts.length < 2) return;

  const targetLb = c.surfaceOverlayLb ?? c.lb;
  const targetAb = c.surfaceOverlayAb ?? c.ab;
  if (cfg.showPath) {
    for (let i = 0; i < pts.length - 1; i++)
      targetLb.pushLine(pts[i], pts[i + 1], baseCol);
  }

  const sliced = slicePolylineByFraction3D(pts, cfg.boundA, cfg.boundB);
  if (sliced.subVertices.length >= 2) {
    for (let i = 0; i < sliced.subVertices.length - 1; i++) {
      const a = sliced.subVertices[i];
      const b = sliced.subVertices[i + 1];
      if (cfg.showPath) targetAb.pushLine(a, b, activeCol);
      if (cfg.showProjection && surfaceZFn) {
        const isFirstSeg = i === 0;
        pushAdaptiveProjectedSegment(targetAb, a, b, surfaceZFn, projCol, {
          minBaseSegs: cfg.mode === "polyline" ? 16 : 1,
          maxBaseSegs: cfg.mode === "polyline" ? 256 : 24,
          targetStep: 0.18,
          maxDepth: 5,
          maxTotalSegs: cfg.mode === "polyline" ? 2048 : 128,
          relTol: 0.005,
          onFirstFinite: isFirstSeg
            ? (p0) => {
                targetLb.pushLine(
                  { x: p0.x, y: p0.y, z: 0 },
                  p0,
                  [0.98, 0.55, 0.18, 0.45],
                );
              }
            : undefined,
        });
      }
    }
  }

  if (cfg.mode === "polyline") {
    cfg.vertices.forEach((v, idx) => {
      const isSel = handlesEqual(selectedHandle, {
        kind: "surfaceLineVertex",
        itemId: item.id,
        index: idx,
      });
      c.screenMarkers.push({
        world: { x: v.x, y: v.y, z: 0.02 },
        radius: isSel ? 7 : 5,
        fill: [0.92, 0.22, 0.58, 0.9],
        stroke: [1, 1, 1, 0.95],
        strokeWidth: isSel ? 2.2 : 1.5,
        shape: 0,
      });
    });
  }

  for (const bound of ["a", "b"] as const) {
    const frac = bound === "a" ? cfg.boundA : cfg.boundB;
    const bp = evalPolylineAtFraction3D(pts, frac);
    if (!bp) continue;
    const isSel = handlesEqual(selectedHandle, {
      kind: "surfaceLineBound",
      itemId: item.id,
      bound,
    });
    c.screenMarkers.push({
      world: bp,
      radius: isSel ? 7.5 : 6,
      fill: bound === "a" ? [0.06, 0.72, 0.51, 1] : [0.98, 0.55, 0.18, 1],
      stroke: [1, 1, 1, 1],
      strokeWidth: isSel ? 2.4 : 1.6,
      shape: 1,
    });
    c.screenLabels.push({
      text: bound === "a" ? "A" : "B",
      world: { x: bp.x, y: bp.y, z: bp.z + 0.2 },
      color: c.labelText,
      bg: c.labelBg,
      fontSizePx: 10,
    });
  }
}

export function renderCurveCalculusOverlay(
  c: CalculusOverlayCollectors,
  item: ParametricCurve3DItem,
  posFn: (t: number) => Vec3,
  diffResults: Map<string, CurveDiffPointResult3D>,
  selectedHandle: SelectedHandle3D | null,
): void {
  const diff = item.diff;
  if (diff?.enabled) {
    for (const pt of diff.points) {
      if (!pt.visible) continue;
      const res = diffResults.get(`${item.id}:${pt.id}`);
      if (!res?.valid || !res.world) continue;
      const isSel = handlesEqual(selectedHandle, {
        kind: "curveDiffPoint",
        itemId: item.id,
        pointId: pt.id,
      });
      if (pt.showVelocity && res.velocity) {
        const vLen = v3Len(res.velocity);
        if (vLen > 1e-6) {
          pushArrow3D(
            c.ab,
            res.world,
            v3Scale(
              res.velocity,
              (Math.min(2.0, vLen * 0.5) * pt.vectorScale) / vLen,
            ),
            [0.06, 0.72, 0.51, 0.98],
          );
        }
      }
      if (pt.showAcceleration && res.acceleration) {
        const aLen = v3Len(res.acceleration);
        if (aLen > 1e-6) {
          pushArrow3D(
            c.ab,
            res.world,
            v3Scale(
              res.acceleration,
              (Math.min(1.8, aLen * 0.4) * pt.vectorScale) / aLen,
            ),
            [0.94, 0.27, 0.27, 0.98],
          );
        }
      }
      if (pt.showNormal && res.unitNormal) {
        pushArrow3D(
          c.ab,
          res.world,
          v3Scale(res.unitNormal, 0.95 * pt.vectorScale),
          [0.22, 0.52, 0.98, 0.98],
        );
      }
      if (pt.showBinormal && res.unitBinormal) {
        pushArrow3D(
          c.ab,
          res.world,
          v3Scale(res.unitBinormal, 0.95 * pt.vectorScale),
          [0.76, 0.36, 0.96, 0.98],
        );
      }
      c.screenMarkers.push({
        world: res.world,
        radius: isSel ? 7.5 : 5.5,
        fill: hexToRgba(pt.color, 1),
        stroke: [1, 1, 1, 0.95],
        strokeWidth: isSel ? 2.4 : 1.5,
        shape: 0,
      });
      c.screenLabels.push({
        text: pt.label,
        world: { x: res.world.x, y: res.world.y, z: res.world.z + 0.22 },
        color: c.labelText,
        bg: c.labelBg,
        fontSizePx: isSel ? 11 : 10,
      });
    }
  }

  const integ = item.integration;
  if (integ?.enabled) {
    const lo = Math.min(integ.tA, integ.tB);
    const hi = Math.max(integ.tA, integ.tB);
    if (integ.highlightSegment && hi > lo) {
      const segs = 72;
      let prev: Vec3 | null = null;
      for (let i = 0; i <= segs; i++) {
        const t = lo + (i / segs) * (hi - lo);
        const p = posFn(t);
        if (prev && v3IsFinite(p) && v3IsFinite(prev)) {
          c.ab.pushLine(prev, p, [0.98, 0.62, 0.12, 1]);
        }
        prev = p;
      }
    }
    for (const bound of ["a", "b"] as const) {
      const t = bound === "a" ? integ.tA : integ.tB;
      const p = posFn(t);
      if (!v3IsFinite(p)) continue;
      const isSel = handlesEqual(selectedHandle, {
        kind: "curveIntegralBound",
        itemId: item.id,
        bound,
      });
      c.screenMarkers.push({
        world: p,
        radius: isSel ? 7.5 : 6,
        fill: bound === "a" ? [0.06, 0.72, 0.51, 1] : [0.98, 0.55, 0.18, 1],
        stroke: [1, 1, 1, 1],
        strokeWidth: isSel ? 2.4 : 1.6,
        shape: 1,
      });
      c.screenLabels.push({
        text: bound === "a" ? "tₐ" : "tᵦ",
        world: { x: p.x, y: p.y, z: p.z + 0.22 },
        color: c.labelText,
        bg: c.labelBg,
        fontSizePx: 10,
      });
    }
  }
}

export function renderDivergenceVolumeOverlay(
  c: CalculusOverlayCollectors,
  data: DivergenceVolumeData3D,
  showSlices: boolean,
  showPoints: boolean,
  opacity: number,
  colormap: Parameters<typeof sampleColormap3D>[0] = "coolwarm",
  reverse = false,
): void {
  const maxAbs = Math.max(1e-6, data.maxAbsDiv);
  const colorForDiv = (val: number, alpha: number): RGBA => {
    const t = Math.max(0, Math.min(1, 0.5 + 0.5 * (val / maxAbs)));
    return sampleColormap3D(colormap, t, alpha, reverse);
  };

  if (showSlices) {
    // XY slice at z
    {
      const s = data.sliceXY;
      const n = s.res;
      const dx = (s.xMax - s.xMin) / (n - 1);
      const dy = (s.yMax - s.yMin) / (n - 1);
      const norm: Vec3 = { x: 0, y: 0, z: 1 };
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < n - 1; j++) {
          const v00 = s.values[i * n + j];
          const v10 = s.values[(i + 1) * n + j];
          const v11 = s.values[(i + 1) * n + (j + 1)];
          const v01 = s.values[i * n + (j + 1)];
          if (![v00, v10, v11, v01].every(Number.isFinite)) continue;
          const x0 = s.xMin + i * dx;
          const y0 = s.yMin + j * dy;
          const p00 = { x: x0, y: y0, z: s.z };
          const p10 = { x: x0 + dx, y: y0, z: s.z };
          const p11 = { x: x0 + dx, y: y0 + dy, z: s.z };
          const p01 = { x: x0, y: y0 + dy, z: s.z };
          const c00 = colorForDiv(v00, opacity);
          const c10 = colorForDiv(v10, opacity);
          const c11 = colorForDiv(v11, opacity);
          const c01 = colorForDiv(v01, opacity);
          c.smb.pushTriangle(p00, p10, p11, norm, norm, norm, c00, c10, c11);
          c.smb.pushTriangle(p00, p11, p01, norm, norm, norm, c00, c11, c01);
        }
      }
      const bCol: RGBA = [0.6, 0.65, 0.75, 0.55];
      c.lb.pushLine(
        { x: s.xMin, y: s.yMin, z: s.z },
        { x: s.xMax, y: s.yMin, z: s.z },
        bCol,
      );
      c.lb.pushLine(
        { x: s.xMax, y: s.yMin, z: s.z },
        { x: s.xMax, y: s.yMax, z: s.z },
        bCol,
      );
      c.lb.pushLine(
        { x: s.xMax, y: s.yMax, z: s.z },
        { x: s.xMin, y: s.yMax, z: s.z },
        bCol,
      );
      c.lb.pushLine(
        { x: s.xMin, y: s.yMax, z: s.z },
        { x: s.xMin, y: s.yMin, z: s.z },
        bCol,
      );
    }
    // XZ slice at y
    {
      const s = data.sliceXZ;
      const n = s.res;
      const dx = (s.xMax - s.xMin) / (n - 1);
      const dz = (s.zMax - s.zMin) / (n - 1);
      const norm: Vec3 = { x: 0, y: 1, z: 0 };
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < n - 1; j++) {
          const v00 = s.values[i * n + j];
          const v10 = s.values[(i + 1) * n + j];
          const v11 = s.values[(i + 1) * n + (j + 1)];
          const v01 = s.values[i * n + (j + 1)];
          if (![v00, v10, v11, v01].every(Number.isFinite)) continue;
          const x0 = s.xMin + i * dx;
          const z0 = s.zMin + j * dz;
          const p00 = { x: x0, y: s.y, z: z0 };
          const p10 = { x: x0 + dx, y: s.y, z: z0 };
          const p11 = { x: x0 + dx, y: s.y, z: z0 + dz };
          const p01 = { x: x0, y: s.y, z: z0 + dz };
          const c00 = colorForDiv(v00, opacity);
          const c10 = colorForDiv(v10, opacity);
          const c11 = colorForDiv(v11, opacity);
          const c01 = colorForDiv(v01, opacity);
          c.smb.pushTriangle(p00, p10, p11, norm, norm, norm, c00, c10, c11);
          c.smb.pushTriangle(p00, p11, p01, norm, norm, norm, c00, c11, c01);
        }
      }
    }
    // YZ slice at x
    {
      const s = data.sliceYZ;
      const n = s.res;
      const dy = (s.yMax - s.yMin) / (n - 1);
      const dz = (s.zMax - s.zMin) / (n - 1);
      const norm: Vec3 = { x: 1, y: 0, z: 0 };
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < n - 1; j++) {
          const v00 = s.values[i * n + j];
          const v10 = s.values[(i + 1) * n + j];
          const v11 = s.values[(i + 1) * n + (j + 1)];
          const v01 = s.values[i * n + (j + 1)];
          if (![v00, v10, v11, v01].every(Number.isFinite)) continue;
          const y0 = s.yMin + i * dy;
          const z0 = s.zMin + j * dz;
          const p00 = { x: s.x, y: y0, z: z0 };
          const p10 = { x: s.x, y: y0 + dy, z: z0 };
          const p11 = { x: s.x, y: y0 + dy, z: z0 + dz };
          const p01 = { x: s.x, y: y0, z: z0 + dz };
          const c00 = colorForDiv(v00, opacity);
          const c10 = colorForDiv(v10, opacity);
          const c11 = colorForDiv(v11, opacity);
          const c01 = colorForDiv(v01, opacity);
          c.smb.pushTriangle(p00, p10, p11, norm, norm, norm, c00, c10, c11);
          c.smb.pushTriangle(p00, p11, p01, norm, norm, norm, c00, c11, c01);
        }
      }
    }
  }

  if (showPoints) {
    for (const pt of data.points) {
      const col = colorForDiv(pt.value, 0.92);
      const magRatio = Math.min(1, Math.abs(pt.value) / maxAbs);
      c.screenMarkers.push({
        world: pt.world,
        radius: 2.5 + magRatio * 3.0,
        fill: col,
        stroke: [1, 1, 1, 0.35],
        strokeWidth: 0.8,
        shape: 0,
      });
    }
  }
}

export function renderCurlFieldOverlay(
  c: CalculusOverlayCollectors,
  samples: CurlFieldSample3D[],
  maxMag: number,
  scale: number,
  colorByMagnitude: boolean,
  colormap: Parameters<typeof sampleColormap3D>[0],
  reverse = false,
): void {
  for (const s of samples) {
    if (s.magnitude < 1e-6) continue;
    const tMag = maxMag > 1e-6 ? Math.min(1, s.magnitude / maxMag) : 0;
    const len = Math.min(1.4, Math.max(0.2, tMag * 0.95)) * scale;
    const col: RGBA = colorByMagnitude
      ? sampleColormap3D(colormap, tMag, 0.92, reverse)
      : [0.68, 0.32, 0.95, 0.92];
    pushArrow3D(c.lb, s.world, v3Scale(s.curl, len / s.magnitude), col, 0.28);
  }
}

export function renderVectorFieldDiffPointsOverlay(
  c: CalculusOverlayCollectors,
  item: VectorField3DItem,
  results: Map<string, VectorFieldDiffPointResult3D>,
  selectedHandle: SelectedHandle3D | null,
): void {
  const diff = item.diff;
  if (!diff?.enabled) return;
  for (const pt of diff.points) {
    if (!pt.visible) continue;
    const res = results.get(`${item.id}:${pt.id}`);
    if (!res) continue;
    const isSel = handlesEqual(selectedHandle, {
      kind: "vectorFieldDiffPoint",
      itemId: item.id,
      pointId: pt.id,
    });
    if (pt.showField && res.field) {
      const fLen = v3Len(res.field);
      if (fLen > 1e-6) {
        pushArrow3D(
          c.ab,
          res.world,
          v3Scale(
            res.field,
            (Math.min(1.8, fLen * 0.45) * pt.vectorScale) / fLen,
          ),
          [0.16, 0.62, 0.96, 0.98],
        );
      }
    }
    if (pt.showCurl && res.curl) {
      const cLen = v3Len(res.curl);
      if (cLen > 1e-6) {
        pushArrow3D(
          c.ab,
          res.world,
          v3Scale(
            res.curl,
            (Math.min(1.8, cLen * 0.45) * pt.vectorScale) / cLen,
          ),
          [0.78, 0.32, 0.96, 0.98],
        );
      }
    }
    c.screenMarkers.push({
      world: res.world,
      radius: isSel ? 7.5 : 5.5,
      fill: hexToRgba(pt.color, 1),
      stroke: [1, 1, 1, 0.95],
      strokeWidth: isSel ? 2.4 : 1.5,
      shape: 0,
    });
    c.screenLabels.push({
      text:
        pt.showDivergence && res.divergence !== null
          ? `${pt.label} · ∇·F=${res.divergence.toFixed(2)}`
          : pt.label,
      world: { x: res.world.x, y: res.world.y, z: res.world.z + 0.24 },
      color: c.labelText,
      bg: c.labelBg,
      fontSizePx: isSel ? 11 : 10,
    });
  }
}

export function renderVectorFieldLineIntegralOverlay(
  c: CalculusOverlayCollectors,
  item: VectorField3DItem,
  cfg: NonNullable<VectorField3DItem["integration"]>["lineIntegral"],
  fx: ((t: number) => number) | null,
  fy: ((t: number) => number) | null,
  fz: ((t: number) => number) | null,
  selectedHandle: SelectedHandle3D | null,
): void {
  if (!cfg.enabled) return;
  const baseCol: RGBA = [0.12, 0.72, 0.65, 0.45];
  const activeCol: RGBA = [0.06, 0.8, 0.68, 1];

  const pts: Vec3[] = [];
  if (cfg.mode === "polyline") {
    pts.push(...cfg.vertices);
  } else if (fx && fy && fz) {
    const N = 80;
    for (let i = 0; i <= N; i++) {
      const t = cfg.tMin + (i / N) * (cfg.tMax - cfg.tMin);
      const p = { x: fx(t), y: fy(t), z: fz(t) };
      if (v3IsFinite(p)) pts.push(p);
    }
  }
  if (pts.length < 2) return;

  if (cfg.showPath) {
    for (let i = 0; i < pts.length - 1; i++)
      c.lb.pushLine(pts[i], pts[i + 1], baseCol);
  }
  const sliced = slicePolylineByFraction3D(pts, cfg.boundA, cfg.boundB);
  if (sliced.subVertices.length >= 2) {
    for (let i = 0; i < sliced.subVertices.length - 1; i++) {
      const a = sliced.subVertices[i];
      const b = sliced.subVertices[i + 1];
      c.ab.pushLine(a, b, activeCol);
      if (i % 8 === 0 || i === sliced.subVertices.length - 2) {
        const mid = {
          x: 0.5 * (a.x + b.x),
          y: 0.5 * (a.y + b.y),
          z: 0.5 * (a.z + b.z),
        };
        const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
        const len = v3Len(d);
        if (len > 1e-4)
          pushArrow3D(
            c.ab,
            mid,
            v3Scale(d, Math.min(0.42, len * 0.55) / len),
            activeCol,
            0.45,
          );
      }
    }
  }

  if (cfg.mode === "polyline") {
    cfg.vertices.forEach((v, idx) => {
      const isSel = handlesEqual(selectedHandle, {
        kind: "vectorFieldLineVertex",
        itemId: item.id,
        index: idx,
      });
      c.screenMarkers.push({
        world: v,
        radius: isSel ? 7 : 5,
        fill: [0.06, 0.72, 0.65, 0.92],
        stroke: [1, 1, 1, 0.95],
        strokeWidth: isSel ? 2.2 : 1.5,
        shape: 0,
      });
    });
  }
  for (const bound of ["a", "b"] as const) {
    const bp = evalPolylineAtFraction3D(
      pts,
      bound === "a" ? cfg.boundA : cfg.boundB,
    );
    if (!bp) continue;
    const isSel = handlesEqual(selectedHandle, {
      kind: "vectorFieldLineBound",
      itemId: item.id,
      bound,
    });
    c.screenMarkers.push({
      world: bp,
      radius: isSel ? 7.5 : 6,
      fill: bound === "a" ? [0.06, 0.72, 0.51, 1] : [0.98, 0.55, 0.18, 1],
      stroke: [1, 1, 1, 1],
      strokeWidth: isSel ? 2.4 : 1.6,
      shape: 1,
    });
  }
}

export function renderFluxSurfaceOverlay(
  c: CalculusOverlayCollectors,
  posFn: (u: number, v: number) => Vec3,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  showNormals: boolean,
  normalDensity: number,
  flipOrientation: boolean,
  renderPatchMesh: boolean,
): void {
  const fill: RGBA = flipOrientation
    ? [0.94, 0.42, 0.24, 0.22]
    : [0.14, 0.56, 0.95, 0.22];
  const nCol: RGBA = flipOrientation
    ? [0.94, 0.42, 0.24, 0.95]
    : [0.14, 0.56, 0.95, 0.95];
  const flip = flipOrientation ? -1 : 1;

  if (renderPatchMesh && uMax > uMin && vMax > vMin) {
    const n = 16;
    const du = (uMax - uMin) / n;
    const dv = (vMax - vMin) / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const u0 = uMin + i * du;
        const v0 = vMin + j * dv;
        const p00 = posFn(u0, v0);
        const p10 = posFn(u0 + du, v0);
        const p11 = posFn(u0 + du, v0 + dv);
        const p01 = posFn(u0, v0 + dv);
        if (![p00, p10, p11, p01].every(v3IsFinite)) continue;
        const ru = { x: p10.x - p00.x, y: p10.y - p00.y, z: p10.z - p00.z };
        const rv = { x: p01.x - p00.x, y: p01.y - p00.y, z: p01.z - p00.z };
        const nVec = v3Normalize(v3Scale(v3Cross(ru, rv), flip));
        c.smb.pushTriangle(p00, p10, p11, nVec, nVec, nVec, fill, fill, fill);
        c.smb.pushTriangle(p00, p11, p01, nVec, nVec, nVec, fill, fill, fill);
      }
    }
  }

  if (showNormals && uMax > uMin && vMax > vMin) {
    const nd = Math.max(2, Math.min(10, Math.round(normalDensity)));
    const eps = 1e-3;
    for (let i = 1; i < nd; i++) {
      const u = uMin + (i / nd) * (uMax - uMin);
      for (let j = 1; j < nd; j++) {
        const v = vMin + (j / nd) * (vMax - vMin);
        const p = posFn(u, v);
        const pu = posFn(u + eps, v);
        const pv = posFn(u, v + eps);
        if (![p, pu, pv].every(v3IsFinite)) continue;
        const du = { x: pu.x - p.x, y: pu.y - p.y, z: pu.z - p.z };
        const dv = { x: pv.x - p.x, y: pv.y - p.y, z: pv.z - p.z };
        const nVec = v3Normalize(v3Cross(du, dv));
        pushArrow3D(c.lb, p, v3Scale(nVec, 0.55 * flip), nCol, 0.28);
      }
    }
  }
}

export function resolveSelectedHandleWorldPos(
  handle: SelectedHandle3D | null,
  items: Plot3DItem[],
  diffResults: Map<string, DiffPointResult3D>,
  curveDiffResults: Map<string, CurveDiffPointResult3D>,
  curvePosFn: (item: ParametricCurve3DItem) => ((t: number) => Vec3) | null,
  surfaceLineParamFn: (
    item: ExplicitSurface3DItem,
  ) => { fx: (t: number) => number; fy: (t: number) => number } | null,
  vfLineParamFn: (
    item: VectorField3DItem,
  ) => {
    fx: (t: number) => number;
    fy: (t: number) => number;
    fz: (t: number) => number;
  } | null,
): Vec3 | null {
  if (!handle) return null;
  const item = items.find((it) => it.id === handle.itemId);
  if (!item) return null;

  switch (handle.kind) {
    case "surfaceDiffPoint":
    case "paramSurfaceDiffPoint": {
      const r = diffResults.get(`${item.id}:${handle.pointId}`);
      return r?.world ?? null;
    }
    case "surfaceLineVertex": {
      if (item.kind !== "surface" || !item.integration) return null;
      const v = item.integration.lineIntegral.vertices[handle.index];
      return v ? { x: v.x, y: v.y, z: 0.02 } : null;
    }
    case "surfaceLineBound": {
      if (item.kind !== "surface" || !item.integration) return null;
      const li = item.integration.lineIntegral;
      const pts: Vec3[] = [];
      if (li.mode === "polyline") {
        for (const p of li.vertices) pts.push({ x: p.x, y: p.y, z: 0.02 });
      } else {
        const pf = surfaceLineParamFn(item);
        if (!pf) return null;
        for (let i = 0; i <= 80; i++) {
          const t = li.tMin + (i / 80) * (li.tMax - li.tMin);
          const x = pf.fx(t);
          const y = pf.fy(t);
          if (Number.isFinite(x) && Number.isFinite(y))
            pts.push({ x, y, z: 0.02 });
        }
      }
      return evalPolylineAtFraction3D(
        pts,
        handle.bound === "a" ? li.boundA : li.boundB,
      );
    }
    case "surfaceDoublePolyVertex": {
      if (item.kind !== "surface" || !item.integration) return null;
      const p = item.integration.doubleIntegral.polygon[handle.index];
      return p ? { x: p.x, y: p.y, z: 0.02 } : null;
    }
    case "surfaceScalarPolyVertex": {
      if (item.kind !== "surface" || !item.integration) return null;
      const p = item.integration.surfaceIntegral.polygon[handle.index];
      return p ? { x: p.x, y: p.y, z: 0.02 } : null;
    }
    case "paramSurfaceVolumeCorner": {
      if (item.kind !== "parametricSurface" || !item.integration) return null;
      const vi = item.integration.volumeIntegral;
      return handle.corner === "min"
        ? { x: vi.xMin, y: vi.yMin, z: vi.zMin }
        : { x: vi.xMax, y: vi.yMax, z: vi.zMax };
    }
    case "curveDiffPoint": {
      const r = curveDiffResults.get(`${item.id}:${handle.pointId}`);
      return r?.world ?? null;
    }
    case "curveIntegralBound": {
      if (item.kind !== "curve" || !item.integration) return null;
      const fn = curvePosFn(item);
      if (!fn) return null;
      const p = fn(
        handle.bound === "a" ? item.integration.tA : item.integration.tB,
      );
      return v3IsFinite(p) ? p : null;
    }
    case "vectorFieldDiffPoint": {
      if (item.kind !== "quiver" || !item.diff) return null;
      const pt = item.diff.points.find((p) => p.id === handle.pointId);
      return pt ? pt.position : null;
    }
    case "vectorFieldLineVertex": {
      if (item.kind !== "quiver" || !item.integration) return null;
      return item.integration.lineIntegral.vertices[handle.index] ?? null;
    }
    case "vectorFieldLineBound": {
      if (item.kind !== "quiver" || !item.integration) return null;
      const li = item.integration.lineIntegral;
      const pts: Vec3[] = [];
      if (li.mode === "polyline") {
        pts.push(...li.vertices);
      } else {
        const pf = vfLineParamFn(item);
        if (!pf) return null;
        for (let i = 0; i <= 80; i++) {
          const t = li.tMin + (i / 80) * (li.tMax - li.tMin);
          const p = { x: pf.fx(t), y: pf.fy(t), z: pf.fz(t) };
          if (v3IsFinite(p)) pts.push(p);
        }
      }
      return evalPolylineAtFraction3D(
        pts,
        handle.bound === "a" ? li.boundA : li.boundB,
      );
    }
    case "vectorFieldVolumeCorner": {
      if (item.kind !== "quiver" || !item.integration) return null;
      const vi = item.integration.volumeIntegral;
      return handle.corner === "min"
        ? { x: vi.xMin, y: vi.yMin, z: vi.zMin }
        : { x: vi.xMax, y: vi.yMax, z: vi.zMax };
    }
    case "vectorFieldOdeIC": {
      if (item.kind !== "quiver" || !item.dynamicalSystem) return null;
      const ic = item.dynamicalSystem.initialConditions.find(
        (c) => c.id === handle.icId,
      );
      return ic ? { x: ic.x, y: ic.y, z: ic.z } : null;
    }
    case "vectorFieldPoincareCenter": {
      if (item.kind !== "quiver" || !item.dynamicalSystem?.poincare)
        return null;
      return { ...item.dynamicalSystem.poincare.center };
    }
    case "vectorFieldPoincareNormal": {
      if (item.kind !== "quiver" || !item.dynamicalSystem?.poincare)
        return null;
      const basis = buildPoincareBasis(item.dynamicalSystem.poincare);
      const tipDist = Math.max(1.2, basis.halfExtent * 0.45);
      return v3Add(basis.center, v3Scale(basis.normal, tipDist));
    }
  }
}

export function collectSelectableHandles3D(
  items: Plot3DItem[],
  diffResults: Map<string, DiffPointResult3D>,
  curveDiffResults: Map<string, CurveDiffPointResult3D>,
  curvePosFn: (item: ParametricCurve3DItem) => ((t: number) => Vec3) | null,
  surfaceLineParamFn: (
    item: ExplicitSurface3DItem,
  ) => { fx: (t: number) => number; fy: (t: number) => number } | null,
  vfLineParamFn: (
    item: VectorField3DItem,
  ) => {
    fx: (t: number) => number;
    fy: (t: number) => number;
    fz: (t: number) => number;
  } | null,
): Array<{ handle: SelectedHandle3D; world: Vec3 }> {
  const out: Array<{ handle: SelectedHandle3D; world: Vec3 }> = [];
  for (const item of items) {
    if (!item.visible) continue;
    if (item.kind === "surface") {
      if (item.diff?.enabled) {
        for (const pt of item.diff.points) {
          if (!pt.visible) continue;
          const r = diffResults.get(`${item.id}:${pt.id}`);
          if (r?.world)
            out.push({
              handle: {
                kind: "surfaceDiffPoint",
                itemId: item.id,
                pointId: pt.id,
              },
              world: r.world,
            });
        }
      }
      const li = item.integration?.lineIntegral;
      if (li?.enabled) {
        const pts: Vec3[] = [];
        if (li.mode === "polyline") {
          li.vertices.forEach((v, index) => {
            const w = { x: v.x, y: v.y, z: 0.02 };
            pts.push(w);
            out.push({
              handle: { kind: "surfaceLineVertex", itemId: item.id, index },
              world: w,
            });
          });
        } else {
          const pf = surfaceLineParamFn(item);
          if (pf) {
            for (let i = 0; i <= 60; i++) {
              const t = li.tMin + (i / 60) * (li.tMax - li.tMin);
              const x = pf.fx(t);
              const y = pf.fy(t);
              if (Number.isFinite(x) && Number.isFinite(y))
                pts.push({ x, y, z: 0.02 });
            }
          }
        }
        const pa = evalPolylineAtFraction3D(pts, li.boundA);
        const pb = evalPolylineAtFraction3D(pts, li.boundB);
        if (pa)
          out.push({
            handle: { kind: "surfaceLineBound", itemId: item.id, bound: "a" },
            world: pa,
          });
        if (pb)
          out.push({
            handle: { kind: "surfaceLineBound", itemId: item.id, bound: "b" },
            world: pb,
          });
      }
      const di = item.integration?.doubleIntegral;
      if (di?.enabled && di.domainMode === "polygon") {
        di.polygon.forEach((p, index) => {
          out.push({
            handle: { kind: "surfaceDoublePolyVertex", itemId: item.id, index },
            world: { x: p.x, y: p.y, z: 0.02 },
          });
        });
      }
      const si = item.integration?.surfaceIntegral;
      if (si?.enabled && si.domainMode === "polygon") {
        si.polygon.forEach((p, index) => {
          out.push({
            handle: { kind: "surfaceScalarPolyVertex", itemId: item.id, index },
            world: { x: p.x, y: p.y, z: 0.02 },
          });
        });
      }
    } else if (item.kind === "parametricSurface") {
      if (item.diff?.enabled) {
        for (const pt of item.diff.points) {
          if (!pt.visible) continue;
          const r = diffResults.get(`${item.id}:${pt.id}`);
          if (r?.world)
            out.push({
              handle: {
                kind: "paramSurfaceDiffPoint",
                itemId: item.id,
                pointId: pt.id,
              },
              world: r.world,
            });
        }
      }
      const vi = item.integration?.volumeIntegral;
      if (vi?.enabled && vi.domainMode === "box" && vi.showDomain) {
        out.push({
          handle: {
            kind: "paramSurfaceVolumeCorner",
            itemId: item.id,
            corner: "min",
          },
          world: { x: vi.xMin, y: vi.yMin, z: vi.zMin },
        });
        out.push({
          handle: {
            kind: "paramSurfaceVolumeCorner",
            itemId: item.id,
            corner: "max",
          },
          world: { x: vi.xMax, y: vi.yMax, z: vi.zMax },
        });
      }
    } else if (item.kind === "curve") {
      if (item.diff?.enabled) {
        for (const pt of item.diff.points) {
          if (!pt.visible) continue;
          const r = curveDiffResults.get(`${item.id}:${pt.id}`);
          if (r?.world)
            out.push({
              handle: {
                kind: "curveDiffPoint",
                itemId: item.id,
                pointId: pt.id,
              },
              world: r.world,
            });
        }
      }
      if (item.integration?.enabled) {
        const fn = curvePosFn(item);
        if (fn) {
          const pa = fn(item.integration.tA);
          const pb = fn(item.integration.tB);
          if (v3IsFinite(pa))
            out.push({
              handle: {
                kind: "curveIntegralBound",
                itemId: item.id,
                bound: "a",
              },
              world: pa,
            });
          if (v3IsFinite(pb))
            out.push({
              handle: {
                kind: "curveIntegralBound",
                itemId: item.id,
                bound: "b",
              },
              world: pb,
            });
        }
      }
    } else if (item.kind === "quiver") {
      if (item.diff?.enabled) {
        for (const pt of item.diff.points) {
          if (!pt.visible) continue;
          out.push({
            handle: {
              kind: "vectorFieldDiffPoint",
              itemId: item.id,
              pointId: pt.id,
            },
            world: pt.position,
          });
        }
      }
      const li = item.integration?.lineIntegral;
      if (li?.enabled) {
        const pts: Vec3[] = [];
        if (li.mode === "polyline") {
          li.vertices.forEach((v, index) => {
            pts.push(v);
            out.push({
              handle: { kind: "vectorFieldLineVertex", itemId: item.id, index },
              world: v,
            });
          });
        } else {
          const pf = vfLineParamFn(item);
          if (pf) {
            for (let i = 0; i <= 60; i++) {
              const t = li.tMin + (i / 60) * (li.tMax - li.tMin);
              const p = { x: pf.fx(t), y: pf.fy(t), z: pf.fz(t) };
              if (v3IsFinite(p)) pts.push(p);
            }
          }
        }
        const pa = evalPolylineAtFraction3D(pts, li.boundA);
        const pb = evalPolylineAtFraction3D(pts, li.boundB);
        if (pa)
          out.push({
            handle: {
              kind: "vectorFieldLineBound",
              itemId: item.id,
              bound: "a",
            },
            world: pa,
          });
        if (pb)
          out.push({
            handle: {
              kind: "vectorFieldLineBound",
              itemId: item.id,
              bound: "b",
            },
            world: pb,
          });
      }
      const vi = item.integration?.volumeIntegral;
      if (vi?.enabled && vi.domainMode === "box" && vi.showDomain) {
        out.push({
          handle: {
            kind: "vectorFieldVolumeCorner",
            itemId: item.id,
            corner: "min",
          },
          world: { x: vi.xMin, y: vi.yMin, z: vi.zMin },
        });
        out.push({
          handle: {
            kind: "vectorFieldVolumeCorner",
            itemId: item.id,
            corner: "max",
          },
          world: { x: vi.xMax, y: vi.yMax, z: vi.zMax },
        });
      }
      const ds = item.dynamicalSystem;
      if (ds?.enabled) {
        for (const ic of ds.initialConditions) {
          if (!ic.visible) continue;
          out.push({
            handle: { kind: "vectorFieldOdeIC", itemId: item.id, icId: ic.id },
            world: { x: ic.x, y: ic.y, z: ic.z },
          });
        }
        if (ds.poincare?.enabled && ds.poincare.showPlane) {
          const basis = buildPoincareBasis(ds.poincare);
          const tipDist = Math.max(1.2, basis.halfExtent * 0.45);
          out.push({
            handle: { kind: "vectorFieldPoincareCenter", itemId: item.id },
            world: basis.center,
          });
          out.push({
            handle: { kind: "vectorFieldPoincareNormal", itemId: item.id },
            world: v3Add(basis.center, v3Scale(basis.normal, tipDist)),
          });
        }
      }
    }
  }
  return out;
}

export interface DynamicalSystem3DOverlayExtras {
  stretchingRates?: Map<string, Float32Array>;
  manifolds?: InvariantManifolds3DResult | null;
  poincareCrossings?: PoincareCrossing3D[];
  highlightedPoincareWorld?: Vec3 | null;
  basinSlice?: BasinSliceResult3D;
  ftleSlice?: FtleSliceResult3D;
  attractors?: DetectedAttractor3D[];
}

function strainRampRgba(tRaw: number, alpha = 0.96): RGBA {
  const t = Math.max(0, Math.min(1, tRaw));
  // Cool blue (low strain) -> teal/gold -> vivid coral/red (high stretching)
  if (t < 0.5) {
    const k = t * 2;
    return [0.08 + k * 0.85, 0.45 + k * 0.35, 0.88 - k * 0.55, alpha];
  }
  const k = (t - 0.5) * 2;
  return [0.93 + k * 0.04, 0.8 - k * 0.55, 0.33 - k * 0.2, alpha];
}

function ftleRampRgba(tRaw: number, alpha = 0.68): RGBA {
  const t = Math.max(0, Math.min(1, tRaw));
  const r = Math.min(1, Math.max(0, -0.35 + 1.9 * t * t));
  const g = Math.min(1, Math.max(0, 0.1 + 0.85 * Math.sin(t * Math.PI * 0.92)));
  const b = Math.min(
    1,
    Math.max(0, 0.35 + 0.65 * Math.cos(t * Math.PI * 0.72)),
  );
  return [r, g, b, alpha];
}

export function renderVectorFieldDynamicalSystemOverlay(
  collectors: CalculusOverlayCollectors,
  item: VectorField3DItem,
  bounds: Bounds3D,
  trajectories: Map<
    string,
    { result: Ode3DIntegrationResult; arrows: Ode3DFlowArrow[] }
  >,
  equilibria: EquilibriumAnalysis3D[],
  selectedHandle: SelectedHandle3D | null,
  selectedEquilibrium: { itemId: string; eqIndex: number } | null,
  extras?: DynamicalSystem3DOverlayExtras,
): void {
  const ds = item.dynamicalSystem;
  if (!ds?.enabled) return;

  const diag = Math.hypot(
    Math.max(1e-3, bounds.xMax - bounds.xMin),
    Math.max(1e-3, bounds.yMax - bounds.yMin),
    Math.max(1e-3, bounds.zMax - bounds.zMin),
  );
  const arrowSize = Math.max(0.08, diag * 0.022);
  const targetLb = ds.trajectoryLineWidth >= 2 ? collectors.ab : collectors.lb;
  const colorByStretch = Boolean(ds.lyapunov?.colorTrajectoriesByStretching);

  // 1. Trajectories + directional flow arrowheads + draggable IC markers
  for (const ic of ds.initialConditions) {
    if (!ic.visible) continue;
    const col = hexToRgba(ic.color, 0.96);
    const entry = trajectories.get(`${item.id}:${ic.id}`);
    const rates = colorByStretch
      ? extras?.stretchingRates?.get(`${item.id}:${ic.id}`)
      : undefined;
    let maxRate = 1e-4;
    if (rates) {
      for (let i = 0; i < rates.length; i++) {
        if (rates[i] > maxRate) maxRate = rates[i];
      }
    }

    if (ds.showTrajectories && entry && entry.result.points.length >= 2) {
      const pts = entry.result.points;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const segCol =
          rates && i < rates.length
            ? strainRampRgba(rates[i] / maxRate, 0.96)
            : col;
        targetLb.pushLine(
          { x: a.x, y: a.y, z: a.z },
          { x: b.x, y: b.y, z: b.z },
          segCol,
        );
      }
      if (ds.showTrajectoryArrows) {
        for (const arrow of entry.arrows) {
          const segs = pushArrowhead3D(
            arrow.position,
            arrow.direction,
            arrowSize,
          );
          for (const [p0, p1] of segs) {
            targetLb.pushLine(p0, p1, col);
          }
        }
      }
    }

    const isSel =
      selectedHandle?.kind === "vectorFieldOdeIC" &&
      selectedHandle.itemId === item.id &&
      selectedHandle.icId === ic.id;
    collectors.screenMarkers.push({
      world: { x: ic.x, y: ic.y, z: ic.z },
      radius: isSel ? 7.2 : 5.4,
      fill: col,
      stroke: isSel ? [1, 0.95, 0.45, 1] : [1, 1, 1, 0.95],
      strokeWidth: isSel ? 2.4 : 1.6,
      shape: 0,
    });
    collectors.screenLabels.push({
      text: ic.label,
      world: { x: ic.x, y: ic.y, z: ic.z },
      color: collectors.labelText,
      bg: collectors.labelBg,
      fontSizePx: 10,
    });
  }

  // 2. Equilibrium stability markers (matching 2D ODE symbology)
  if (ds.showEquilibria) {
    equilibria.forEach((eq, idx) => {
      const world: Vec3 = { x: eq.x, y: eq.y, z: eq.z };
      const color = hexToRgba(EQUILIBRIUM_COLORS[eq.category], 1);
      const isSel =
        selectedEquilibrium?.itemId === item.id &&
        selectedEquilibrium.eqIndex === idx;

      if (isSel) {
        collectors.screenMarkers.push({
          world,
          radius: 12.2,
          fill: [color[0], color[1], color[2], 0.22],
          stroke: [1, 0.9, 0.28, 0.98],
          strokeWidth: 2.2,
          shape: 0,
        });
      }

      if (eq.category === "stable") {
        collectors.screenMarkers.push({
          world,
          radius: isSel ? 7.2 : 6.0,
          fill: color,
          stroke: [0.08, 0.1, 0.14, 0.9],
          strokeWidth: 1.5,
          shape: 0,
        });
      } else if (eq.category === "unstable") {
        collectors.screenMarkers.push({
          world,
          radius: isSel ? 7.4 : 6.2,
          fill: [1, 1, 1, 0.92],
          stroke: color,
          strokeWidth: 2.6,
          shape: 0,
        });
      } else if (eq.category === "saddle") {
        collectors.screenMarkers.push({
          world,
          radius: isSel ? 7.8 : 6.6,
          fill: [color[0], color[1], color[2], 0.26],
          stroke: color,
          strokeWidth: 2.2,
          shape: 1,
        });
      } else {
        collectors.screenMarkers.push({
          world,
          radius: isSel ? 7.4 : 6.2,
          fill: [color[0], color[1], color[2], 0.16],
          stroke: color,
          strokeWidth: 2.2,
          shape: 4,
        });
      }
    });
  }

  // 3. Per-selected-equilibrium invariant manifolds (1D curves + 2D tangent patches)
  const manifolds = extras?.manifolds;
  if (manifolds && ds.manifolds?.enabled) {
    for (const curve of manifolds.curves) {
      const col = hexToRgba(
        curve.kind === "stable" ? MANIFOLD_STABLE_HEX : MANIFOLD_UNSTABLE_HEX,
        0.95,
      );
      for (let i = 1; i < curve.points.length; i++) {
        collectors.ab.pushLine(curve.points[i - 1], curve.points[i], col);
      }
    }
    for (const patch of manifolds.patches) {
      const fill = hexToRgba(
        patch.kind === "stable" ? MANIFOLD_STABLE_HEX : MANIFOLD_UNSTABLE_HEX,
        0.22,
      );
      const wire = hexToRgba(
        patch.kind === "stable" ? MANIFOLD_STABLE_HEX : MANIFOLD_UNSTABLE_HEX,
        0.55,
      );
      for (let r = 0; r < patch.rings.length - 1; r++) {
        const ringA = patch.rings[r];
        const ringB = patch.rings[r + 1];
        const count = ringA.length;
        for (let k = 0; k < count; k++) {
          const kn = (k + 1) % count;
          const p00 = ringA[k];
          const p01 = ringA[kn];
          const p10 = ringB[k];
          const p11 = ringB[kn];
          const n = v3Normalize(v3Cross(v3Sub(p01, p00), v3Sub(p10, p00)));
          const nn = v3Len(n) > 0.2 ? n : { x: 0, y: 0, z: 1 };
          collectors.smb.pushTriangle(
            p00,
            p01,
            p11,
            nn,
            nn,
            nn,
            fill,
            fill,
            fill,
          );
          collectors.smb.pushTriangle(
            p00,
            p11,
            p10,
            nn,
            nn,
            nn,
            fill,
            fill,
            fill,
          );
          if (r === patch.rings.length - 2 || r % 4 === 0) {
            collectors.lb.pushLine(p00, p01, wire);
          }
        }
      }
    }
  }

  // 4. Poincaré section plane & directional intersection markers
  const poincare = ds.poincare;
  if (poincare?.enabled) {
    const basis = buildPoincareBasis(poincare);
    if (poincare.showPlane) {
      const he = basis.halfExtent;
      const c = basis.center;
      const uH = v3Scale(basis.u, he);
      const vH = v3Scale(basis.v, he);
      const p0 = v3Add(v3Sub(c, uH), v3Scale(vH, -1));
      const p1 = v3Add(v3Add(c, uH), v3Scale(vH, -1));
      const p2 = v3Add(v3Add(c, uH), vH);
      const p3 = v3Add(v3Sub(c, uH), vH);
      const fill: RGBA = [0.49, 0.23, 0.93, 0.1];
      const edge: RGBA = [0.49, 0.23, 0.93, 0.72];
      collectors.smb.pushTriangle(
        p0,
        p1,
        p2,
        basis.normal,
        basis.normal,
        basis.normal,
        fill,
        fill,
        fill,
      );
      collectors.smb.pushTriangle(
        p0,
        p2,
        p3,
        basis.normal,
        basis.normal,
        basis.normal,
        fill,
        fill,
        fill,
      );
      collectors.lb.pushLine(p0, p1, edge);
      collectors.lb.pushLine(p1, p2, edge);
      collectors.lb.pushLine(p2, p3, edge);
      collectors.lb.pushLine(p3, p0, edge);
      // Crosshair axes on plane
      collectors.lb.pushLine(
        v3Sub(c, uH),
        v3Add(c, uH),
        [0.49, 0.23, 0.93, 0.35],
      );
      collectors.lb.pushLine(
        v3Sub(c, vH),
        v3Add(c, vH),
        [0.49, 0.23, 0.93, 0.35],
      );
      // Normal vector handle
      const tipDist = Math.max(1.2, he * 0.45);
      const tip = v3Add(c, v3Scale(basis.normal, tipDist));
      pushArrow3D(collectors.ab, c, v3Scale(basis.normal, tipDist), edge);

      const selCenter =
        selectedHandle?.kind === "vectorFieldPoincareCenter" &&
        selectedHandle.itemId === item.id;
      const selNorm =
        selectedHandle?.kind === "vectorFieldPoincareNormal" &&
        selectedHandle.itemId === item.id;
      collectors.screenMarkers.push({
        world: c,
        radius: selCenter ? 7.0 : 5.0,
        fill: [0.49, 0.23, 0.93, 0.9],
        stroke: selCenter ? [1, 0.95, 0.45, 1] : [1, 1, 1, 0.9],
        strokeWidth: selCenter ? 2.2 : 1.4,
        shape: 4,
      });
      collectors.screenMarkers.push({
        world: tip,
        radius: selNorm ? 6.5 : 4.5,
        fill: [0.93, 0.9, 1, 0.95],
        stroke: [0.49, 0.23, 0.93, 1],
        strokeWidth: selNorm ? 2.4 : 1.6,
        shape: 1,
      });
    }

    if (poincare.showMarkers && extras?.poincareCrossings) {
      for (const cr of extras.poincareCrossings) {
        const col = hexToRgba(cr.color, 0.95);
        collectors.screenMarkers.push({
          world: cr.world,
          radius: Math.max(2.5, Math.min(8, poincare.markerSize)),
          fill: col,
          stroke: [1, 1, 1, 0.85],
          strokeWidth: 1,
          shape: 1,
        });
      }
    }
    if (extras?.highlightedPoincareWorld) {
      collectors.screenMarkers.push({
        world: extras.highlightedPoincareWorld,
        radius: 9.5,
        fill: [1, 0.9, 0.25, 0.28],
        stroke: [1, 0.85, 0.15, 1],
        strokeWidth: 2.2,
        shape: 0,
      });
    }
  }

  // 5. Basin of attraction 2D slice, translucent boundary points, & optional 3D cloud
  const basinCfg = ds.basins;
  const basinData = extras?.basinSlice;
  if (basinCfg?.enabled && basinData) {
    const { frame, resolution: res, labels } = basinData;
    if (basinCfg.showSlice && res >= 2) {
      const du = (frame.uMax - frame.uMin) / (res - 1);
      const dv = (frame.vMax - frame.vMin) / (res - 1);
      const n: Vec3 =
        frame.axis === "xz"
          ? { x: 0, y: 1, z: 0 }
          : frame.axis === "yz"
            ? { x: 1, y: 0, z: 0 }
            : { x: 0, y: 0, z: 1 };
      for (let r = 0; r < res - 1; r++) {
        const v0 = frame.vMin + r * dv;
        const v1 = v0 + dv;
        for (let c = 0; c < res - 1; c++) {
          const u0 = frame.uMin + c * du;
          const u1 = u0 + du;
          const code = labels[r * res + c];
          const hex =
            code === -2
              ? BASIN_DIVERGENT_HEX
              : code === -1
                ? BASIN_UNCLASSIFIED_HEX
                : BASIN_PALETTE_HEX[code % BASIN_PALETTE_HEX.length];
          const col = hexToRgba(hex, code === -1 ? 0.26 : 0.44);
          const p00 = sliceUVToWorld3D(frame, u0, v0);
          const p10 = sliceUVToWorld3D(frame, u1, v0);
          const p11 = sliceUVToWorld3D(frame, u1, v1);
          const p01 = sliceUVToWorld3D(frame, u0, v1);
          collectors.smb.pushTriangle(p00, p10, p11, n, n, n, col, col, col);
          collectors.smb.pushTriangle(p00, p11, p01, n, n, n, col, col, col);
        }
      }
    }
    if (basinCfg.showBoundaryPoints) {
      const maxPts = Math.min(basinData.boundaryPoints.length, 600);
      const stride = Math.max(
        1,
        Math.floor(basinData.boundaryPoints.length / Math.max(1, maxPts)),
      );
      for (let i = 0; i < basinData.boundaryPoints.length; i += stride) {
        collectors.screenMarkers.push({
          world: basinData.boundaryPoints[i],
          radius: 2.3,
          fill: [1, 1, 1, 0.52],
          stroke: [0.06, 0.09, 0.14, 0.38],
          strokeWidth: 0.7,
          shape: 0,
        });
      }
    }
    if (basinCfg.showVolumeCloud && basinData.volumePoints) {
      for (const vp of basinData.volumePoints) {
        const hex =
          vp.label === -2
            ? BASIN_DIVERGENT_HEX
            : vp.label === -1
              ? BASIN_UNCLASSIFIED_HEX
              : BASIN_PALETTE_HEX[vp.label % BASIN_PALETTE_HEX.length];
        collectors.screenMarkers.push({
          world: vp.pos,
          radius: 2.8,
          fill: hexToRgba(hex, 0.52),
          stroke: [0, 0, 0, 0],
          strokeWidth: 0,
          shape: 0,
        });
      }
    }
  }

  // 6. FTLE 2D slice overlay
  const ftleData = extras?.ftleSlice;
  if (ds.lyapunov?.showFtleSlice && ftleData && ftleData.resolution >= 2) {
    const { frame, resolution: res, values, minVal, maxVal } = ftleData;
    const span = Math.max(1e-6, maxVal - minVal);
    const du = (frame.uMax - frame.uMin) / (res - 1);
    const dv = (frame.vMax - frame.vMin) / (res - 1);
    const n: Vec3 =
      frame.axis === "xz"
        ? { x: 0, y: 1, z: 0 }
        : frame.axis === "yz"
          ? { x: 1, y: 0, z: 0 }
          : { x: 0, y: 0, z: 1 };
    for (let r = 0; r < res - 1; r++) {
      const v0 = frame.vMin + r * dv;
      const v1 = v0 + dv;
      for (let c = 0; c < res - 1; c++) {
        const val = values[r * res + c];
        if (!Number.isFinite(val)) continue;
        const u0 = frame.uMin + c * du;
        const u1 = u0 + du;
        const col = ftleRampRgba((val - minVal) / span, 0.56);
        const p00 = sliceUVToWorld3D(frame, u0, v0);
        const p10 = sliceUVToWorld3D(frame, u1, v0);
        const p11 = sliceUVToWorld3D(frame, u1, v1);
        const p01 = sliceUVToWorld3D(frame, u0, v1);
        collectors.smb.pushTriangle(p00, p10, p11, n, n, n, col, col, col);
        collectors.smb.pushTriangle(p00, p11, p01, n, n, n, col, col, col);
      }
    }
  }

  // 7. Attractor point clouds
  if (
    ds.attractors?.enabled &&
    ds.attractors.showPointCloud &&
    extras?.attractors
  ) {
    const r = Math.max(1.5, Math.min(5, ds.attractors.pointSize));
    const a = Math.max(0.15, Math.min(1, ds.attractors.pointOpacity));
    for (const attr of extras.attractors) {
      const col = hexToRgba(attr.color, a);
      const stride = Math.max(1, Math.floor(attr.pointCloud.length / 260));
      for (let i = 0; i < attr.pointCloud.length; i += stride) {
        collectors.screenMarkers.push({
          world: attr.pointCloud[i],
          radius: r,
          fill: col,
          stroke: [0, 0, 0, 0],
          strokeWidth: 0,
          shape: 0,
        });
      }
    }
  }
}

export function clampHandleBoundsHelper(bounds: Bounds3D, p: Vec3): Vec3 {
  return {
    x: Math.max(bounds.xMin, Math.min(bounds.xMax, p.x)),
    y: Math.max(bounds.yMin, Math.min(bounds.yMax, p.y)),
    z: Math.max(bounds.zMin, Math.min(bounds.zMax, p.z)),
  };
}
