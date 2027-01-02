import {
  computeScaledAxisTicks,
  isAnyAxisNonlinear3D,
  mathBoundsToDisplayBounds3D,
  mathToDisplay,
  type AxisScaling3D,
} from "./axisScaling";
import {
  cAbs,
  cArg,
  cIsFinite,
  hslToSrgb,
  hsvToSrgb,
  oklchToSrgb,
  type ComplexEvaluator,
} from "./complexEngine";
import {
  createFastFractalEvaluator,
  createFractalRampSampler,
  evaluateFractal3DHeight,
  type CompiledComplexFractal,
  type FractalPointEvaluation,
} from "./complexFractals";
import type {
  Complex,
  ComplexFractalConfig,
  ComplexRenderConfig,
} from "./complexTypes";
import { niceGridUnit } from "./mathEngine";
import {
  computeBoundsCenterAndRadius,
  cylindricalToCartesian,
  fromNativeCoords3D,
  sampleColormap3D,
  sphericalToCartesian,
  v3Add,
  v3Cross,
  v3Dot,
  v3IsFinite,
  v3Len,
  v3Normalize,
  v3Scale,
  v3Sub,
} from "./plot3dMath";
import {
  LINE_VERTEX_FLOATS,
  SURFACE_VERTEX_FLOATS,
  type AxisLayout3D,
  type Bounds3D,
  type Complex3DConfig,
  type ComplexHeightMode,
  type CoordSystem3D,
  type ExplicitSurface3DItem,
  type ParametricCurve3DItem,
  type ParametricSurface3DItem,
  type PickHit3D,
  type SurfaceColormap3D,
  type SurfaceRenderStyle3D,
  type Vec3,
  type VectorField3DItem,
} from "./plot3dTypes";
import {
  hexToRgba,
  type AngleUnit,
  type RGBA,
  type ThemePalette,
} from "./types";

// ============================================================================
// Dynamic Typed Buffer Builders
// ============================================================================

export class SurfaceMeshBuilder {
  #opaqueBuf = new Float32Array(4096);
  #opaqueLen = 0;
  #transBuf = new Float32Array(4096);
  #transLen = 0;

  #ensure(isOpaque: boolean, needed: number) {
    const buf = isOpaque ? this.#opaqueBuf : this.#transBuf;
    const len = isOpaque ? this.#opaqueLen : this.#transLen;
    if (len + needed <= buf.length) return;
    let nextLen = buf.length;
    while (nextLen < len + needed) nextLen *= 2;
    const next = new Float32Array(nextLen);
    next.set(buf.subarray(0, len));
    if (isOpaque) this.#opaqueBuf = next;
    else this.#transBuf = next;
  }

  pushTriangle(
    a: Vec3,
    b: Vec3,
    c: Vec3,
    na: Vec3,
    nb: Vec3,
    nc: Vec3,
    ca: RGBA,
    cb: RGBA,
    cc: RGBA,
  ) {
    if (!v3IsFinite(a) || !v3IsFinite(b) || !v3IsFinite(c)) return;
    const avgAlpha = (ca[3] + cb[3] + cc[3]) / 3;
    if (avgAlpha <= 0.005) return;
    const isOpaque = avgAlpha >= 0.99;
    this.#ensure(isOpaque, 39);
    const buf = isOpaque ? this.#opaqueBuf : this.#transBuf;
    let o = isOpaque ? this.#opaqueLen : this.#transLen;
    // Vertex A (bary = 1,0,0)
    buf[o++] = a.x;
    buf[o++] = a.y;
    buf[o++] = a.z;
    buf[o++] = na.x;
    buf[o++] = na.y;
    buf[o++] = na.z;
    buf[o++] = ca[0];
    buf[o++] = ca[1];
    buf[o++] = ca[2];
    buf[o++] = ca[3];
    buf[o++] = 1;
    buf[o++] = 0;
    buf[o++] = 0;
    // Vertex B (bary = 0,1,0)
    buf[o++] = b.x;
    buf[o++] = b.y;
    buf[o++] = b.z;
    buf[o++] = nb.x;
    buf[o++] = nb.y;
    buf[o++] = nb.z;
    buf[o++] = cb[0];
    buf[o++] = cb[1];
    buf[o++] = cb[2];
    buf[o++] = cb[3];
    buf[o++] = 0;
    buf[o++] = 1;
    buf[o++] = 0;
    // Vertex C (bary = 0,0,1)
    buf[o++] = c.x;
    buf[o++] = c.y;
    buf[o++] = c.z;
    buf[o++] = nc.x;
    buf[o++] = nc.y;
    buf[o++] = nc.z;
    buf[o++] = cc[0];
    buf[o++] = cc[1];
    buf[o++] = cc[2];
    buf[o++] = cc[3];
    buf[o++] = 0;
    buf[o++] = 0;
    buf[o++] = 1;
    if (isOpaque) this.#opaqueLen = o;
    else this.#transLen = o;
  }

  toArrays(): { opaque: Float32Array; translucent: Float32Array } {
    return {
      opaque: this.#opaqueBuf.slice(0, this.#opaqueLen),
      translucent: this.#transBuf.slice(0, this.#transLen),
    };
  }
}

export class LineBufferBuilder {
  #data: number[] = [];

  pushLine(a: Vec3, b: Vec3, colorA: RGBA, colorB: RGBA = colorA) {
    if (!v3IsFinite(a) || !v3IsFinite(b)) return;
    this.#data.push(
      a.x,
      a.y,
      a.z,
      colorA[0],
      colorA[1],
      colorA[2],
      colorA[3],
      b.x,
      b.y,
      b.z,
      colorB[0],
      colorB[1],
      colorB[2],
      colorB[3],
    );
  }

  pushArrow(origin: Vec3, vector: Vec3, color: RGBA, headRatio = 0.24) {
    if (!v3IsFinite(origin) || !v3IsFinite(vector)) return;
    const len = v3Len(vector);
    if (len < 1e-6) return;
    const tip = v3Add(origin, vector);
    this.pushLine(origin, tip, color);

    const dir = v3Scale(vector, 1 / len);
    const ref: Vec3 =
      Math.abs(dir.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    const u = v3Normalize(v3Cross(dir, ref));
    const v = v3Normalize(v3Cross(dir, u));
    const headLen = Math.min(len * headRatio, 0.35);
    const headRad = headLen * 0.42;
    const base = v3Sub(tip, v3Scale(dir, headLen));

    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2;
      const wing = v3Add(
        base,
        v3Add(
          v3Scale(u, Math.cos(ang) * headRad),
          v3Scale(v, Math.sin(ang) * headRad),
        ),
      );
      this.pushLine(tip, wing, color);
    }
  }

  pushQuadOutline(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, color: RGBA) {
    this.pushLine(p0, p1, color);
    this.pushLine(p1, p2, color);
    this.pushLine(p2, p3, color);
    this.pushLine(p3, p0, color);
  }

  toArray(): Float32Array {
    return new Float32Array(this.#data);
  }
}

interface ClipVertex {
  p: Vec3;
  n: Vec3;
  c: RGBA;
  s: number;
  u: number;
  v: number;
  clipped: number;
}

function lerpClipVertex(a: ClipVertex, b: ClipVertex, t: number): ClipVertex {
  const mt = 1 - t;
  return {
    p: {
      x: a.p.x * mt + b.p.x * t,
      y: a.p.y * mt + b.p.y * t,
      z: a.p.z * mt + b.p.z * t,
    },
    n: {
      x: a.n.x * mt + b.n.x * t,
      y: a.n.y * mt + b.n.y * t,
      z: a.n.z * mt + b.n.z * t,
    },
    c: [
      a.c[0] * mt + b.c[0] * t,
      a.c[1] * mt + b.c[1] * t,
      a.c[2] * mt + b.c[2] * t,
      a.c[3] * mt + b.c[3] * t,
    ],
    s: a.s * mt + b.s * t,
    u: a.u * mt + b.u * t,
    v: a.v * mt + b.v * t,
    clipped: a.clipped | b.clipped | 1,
  };
}

function clipPolyHalfSpace(
  poly: ClipVertex[],
  axis: "x" | "y" | "z",
  bound: number,
  keepGreater: boolean,
): ClipVertex[] {
  if (poly.length === 0) return poly;
  const out: ClipVertex[] = [];
  const dist = (p: Vec3) => (keepGreater ? p[axis] - bound : bound - p[axis]);
  let prev = poly[poly.length - 1];
  let dPrev = dist(prev.p);
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const dCurr = dist(curr.p);
    const prevIn = dPrev >= -1e-7;
    const currIn = dCurr >= -1e-7;
    if (currIn) {
      if (!prevIn) {
        const denom = dPrev - dCurr;
        const t =
          Math.abs(denom) < 1e-12
            ? 0.5
            : Math.max(0, Math.min(1, dPrev / denom));
        const v = lerpClipVertex(prev, curr, t);
        v.p[axis] = bound;
        out.push(v);
      }
      out.push(curr);
    } else if (prevIn) {
      const denom = dPrev - dCurr;
      const t =
        Math.abs(denom) < 1e-12 ? 0.5 : Math.max(0, Math.min(1, dPrev / denom));
      const v = lerpClipVertex(prev, curr, t);
      v.p[axis] = bound;
      out.push(v);
    }
    prev = curr;
    dPrev = dCurr;
  }
  return out;
}

export function clipTriangleToBounds3D(
  a: ClipVertex,
  b: ClipVertex,
  c: ClipVertex,
  bounds: Bounds3D,
): ClipVertex[] {
  const eps = 1e-6;
  // Fast reject when all three vertices lie strictly outside any single face
  if (
    a.p.x < bounds.xMin - eps &&
    b.p.x < bounds.xMin - eps &&
    c.p.x < bounds.xMin - eps
  )
    return [];
  if (
    a.p.x > bounds.xMax + eps &&
    b.p.x > bounds.xMax + eps &&
    c.p.x > bounds.xMax + eps
  )
    return [];
  if (
    a.p.y < bounds.yMin - eps &&
    b.p.y < bounds.yMin - eps &&
    c.p.y < bounds.yMin - eps
  )
    return [];
  if (
    a.p.y > bounds.yMax + eps &&
    b.p.y > bounds.yMax + eps &&
    c.p.y > bounds.yMax + eps
  )
    return [];
  if (
    a.p.z < bounds.zMin - eps &&
    b.p.z < bounds.zMin - eps &&
    c.p.z < bounds.zMin - eps
  )
    return [];
  if (
    a.p.z > bounds.zMax + eps &&
    b.p.z > bounds.zMax + eps &&
    c.p.z > bounds.zMax + eps
  )
    return [];

  // Fast accept when all three vertices already lie strictly inside bounds
  const inside = (p: Vec3) =>
    p.x >= bounds.xMin - eps &&
    p.x <= bounds.xMax + eps &&
    p.y >= bounds.yMin - eps &&
    p.y <= bounds.yMax + eps &&
    p.z >= bounds.zMin - eps &&
    p.z <= bounds.zMax + eps;
  if (inside(a.p) && inside(b.p) && inside(c.p)) return [a, b, c];

  let poly: ClipVertex[] = [a, b, c];
  poly = clipPolyHalfSpace(poly, "x", bounds.xMin, true);
  if (poly.length < 3) return [];
  poly = clipPolyHalfSpace(poly, "x", bounds.xMax, false);
  if (poly.length < 3) return [];
  poly = clipPolyHalfSpace(poly, "y", bounds.yMin, true);
  if (poly.length < 3) return [];
  poly = clipPolyHalfSpace(poly, "y", bounds.yMax, false);
  if (poly.length < 3) return [];
  poly = clipPolyHalfSpace(poly, "z", bounds.zMin, true);
  if (poly.length < 3) return [];
  poly = clipPolyHalfSpace(poly, "z", bounds.zMax, false);
  return poly.length < 3 ? [] : poly;
}

function emitClippedTriangle(
  mesh: SurfaceMeshBuilder,
  triPositions: number[] | null,
  triMeta: number[] | null,
  a: ClipVertex,
  b: ClipVertex,
  c: ClipVertex,
  bounds: Bounds3D,
) {
  const poly = clipTriangleToBounds3D(a, b, c, bounds);
  if (poly.length < 3) return;
  const v0 = poly[0];
  const n0 = v3Normalize(v0.n);
  for (let k = 1; k < poly.length - 1; k++) {
    const v1 = poly[k];
    const v2 = poly[k + 1];
    const n1 = v3Normalize(v1.n);
    const n2 = v3Normalize(v2.n);
    mesh.pushTriangle(v0.p, v1.p, v2.p, n0, n1, n2, v0.c, v1.c, v2.c);
    if (triPositions && triMeta) {
      triPositions.push(
        v0.p.x,
        v0.p.y,
        v0.p.z,
        v1.p.x,
        v1.p.y,
        v1.p.z,
        v2.p.x,
        v2.p.y,
        v2.p.z,
      );
      triMeta.push(
        (v0.s + v1.s + v2.s) / 3,
        (v0.u + v1.u + v2.u) / 3,
        (v0.v + v1.v + v2.v) / 3,
        v0.clipped | v1.clipped | v2.clipped,
      );
    }
  }
}

/** Liang-Barsky 3D segment clipping against an axis-aligned Bounds3D box. */
export function clipSegmentToBounds3D(
  a: Vec3,
  b: Vec3,
  bounds: Bounds3D,
): [Vec3, Vec3] | null {
  if (!v3IsFinite(a) || !v3IsFinite(b)) return null;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, a.x - bounds.xMin],
    [dx, bounds.xMax - a.x],
    [-dy, a.y - bounds.yMin],
    [dy, bounds.yMax - a.y],
    [-dz, a.z - bounds.zMin],
    [dz, bounds.zMax - a.z],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q < -1e-6) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  if (t0 > t1) return null;
  return [
    { x: a.x + dx * t0, y: a.y + dy * t0, z: a.z + dz * t0 },
    { x: a.x + dx * t1, y: a.y + dy * t1, z: a.z + dz * t1 },
  ];
}

function clipSegment2D(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): [number, number, number, number] | null {
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, ax - xMin],
    [dx, xMax - ax],
    [-dy, ay - yMin],
    [dy, yMax - ay],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q < -1e-6) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  if (t0 > t1) return null;
  return [ax + dx * t0, ay + dy * t0, ax + dx * t1, ay + dy * t1];
}

export function concatFloat32(arrays: Float32Array[]): Float32Array {
  let total = 0;
  for (const a of arrays) total += a.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

/**
 * Sorts interleaved surface triangles (13 floats/vertex, 39 floats/triangle)
 * strictly back-to-front by squared distance from camera eye to triangle centroid.
 * Deterministic tie-breaking by original index prevents frame-to-frame flicker.
 */
export function sortTrianglesBackToFront(
  vertices: Float32Array,
  eye: Vec3,
): Float32Array {
  const triStride = SURFACE_VERTEX_FLOATS * 3;
  const triCount = Math.floor(vertices.length / triStride);
  if (triCount <= 1) return vertices;

  const dists = new Float32Array(triCount);
  const order = new Int32Array(triCount);
  const ex = eye.x;
  const ey = eye.y;
  const ez = eye.z;

  for (let i = 0; i < triCount; i++) {
    const o = i * triStride;
    const cx =
      (vertices[o] +
        vertices[o + SURFACE_VERTEX_FLOATS] +
        vertices[o + SURFACE_VERTEX_FLOATS * 2]) /
      3;
    const cy =
      (vertices[o + 1] +
        vertices[o + SURFACE_VERTEX_FLOATS + 1] +
        vertices[o + SURFACE_VERTEX_FLOATS * 2 + 1]) /
      3;
    const cz =
      (vertices[o + 2] +
        vertices[o + SURFACE_VERTEX_FLOATS + 2] +
        vertices[o + SURFACE_VERTEX_FLOATS * 2 + 2]) /
      3;
    const dx = cx - ex;
    const dy = cy - ey;
    const dz = cz - ez;
    dists[i] = dx * dx + dy * dy + dz * dz;
    order[i] = i;
  }

  order.sort((a, b) => {
    const diff = dists[b] - dists[a];
    return diff !== 0 ? diff : a - b;
  });

  const out = new Float32Array(triCount * triStride);
  for (let i = 0; i < triCount; i++) {
    const src = order[i] * triStride;
    out.set(vertices.subarray(src, src + triStride), i * triStride);
  }
  return out;
}

/**
 * Selects the three domain boundary walls facing away from the camera eye
 * relative to the active domain center so border grid planes always stay behind the plot.
 */
export function selectBackWalls3D(
  bounds: Bounds3D,
  eye?: Vec3,
): { xWall: number; yWall: number; zWall: number; octantKey: string } {
  const cx = 0.5 * (bounds.xMin + bounds.xMax);
  const cy = 0.5 * (bounds.yMin + bounds.yMax);
  const cz = 0.5 * (bounds.zMin + bounds.zMax);
  const sx = !eye || eye.x >= cx ? -1 : 1;
  const sy = !eye || eye.y >= cy ? -1 : 1;
  const sz = !eye || eye.z >= cz ? -1 : 1;
  return {
    xWall: sx < 0 ? bounds.xMin : bounds.xMax,
    yWall: sy < 0 ? bounds.yMin : bounds.yMax,
    zWall: sz < 0 ? bounds.zMin : bounds.zMax,
    octantKey: `${sx},${sy},${sz}`,
  };
}

// ============================================================================
// Pickable Geometry Record (cached on CPU alongside GPU buffers)
// ============================================================================

export interface PickableSurface {
  plotId: string;
  plotName: string;
  /** Flat array of triangles: 9 floats per tri [ax,ay,az, bx,by,bz, cx,cy,cz] */
  tris: Float32Array;
  /** Optional parallel metadata per triangle: [avgValue, u, v, clippedFlag] */
  meta: Float32Array;
}

export interface PickableCurve {
  plotId: string;
  plotName: string;
  points: Vec3[];
  params: number[];
}

// ============================================================================
// Marching-Squares Isoline Extraction on a Regular (u, v) Surface Grid
// ============================================================================

export interface ContourSegment3D {
  a: Vec3;
  b: Vec3;
}

/**
 * Extracts isoline segments where `scalars[i*nv + j] === level` on a grid of 3D points.
 * Uses linear edge interpolation and gracefully skips cells with non-finite vertices.
 */
export function extractGridIsolines(
  positions: Vec3[],
  scalars: Float64Array,
  nu: number,
  nv: number,
  level: number,
): ContourSegment3D[] {
  const segs: ContourSegment3D[] = [];
  const interp = (i1: number, i2: number): Vec3 => {
    const s1 = scalars[i1];
    const s2 = scalars[i2];
    const denom = s2 - s1;
    const t =
      Math.abs(denom) < 1e-12
        ? 0.5
        : Math.max(0, Math.min(1, (level - s1) / denom));
    const p1 = positions[i1];
    const p2 = positions[i2];
    return {
      x: p1.x + (p2.x - p1.x) * t,
      y: p1.y + (p2.y - p1.y) * t,
      z: p1.z + (p2.z - p1.z) * t,
    };
  };

  for (let i = 0; i < nu - 1; i++) {
    for (let j = 0; j < nv - 1; j++) {
      const idx00 = i * nv + j;
      const idx10 = (i + 1) * nv + j;
      const idx11 = (i + 1) * nv + (j + 1);
      const idx01 = i * nv + (j + 1);

      const s0 = scalars[idx00];
      const s1 = scalars[idx10];
      const s2 = scalars[idx11];
      const s3 = scalars[idx01];
      if (
        !Number.isFinite(s0) ||
        !Number.isFinite(s1) ||
        !Number.isFinite(s2) ||
        !Number.isFinite(s3) ||
        !v3IsFinite(positions[idx00]) ||
        !v3IsFinite(positions[idx10]) ||
        !v3IsFinite(positions[idx11]) ||
        !v3IsFinite(positions[idx01])
      ) {
        continue;
      }

      const pts: Vec3[] = [];
      const b0 = s0 >= level;
      const b1 = s1 >= level;
      const b2 = s2 >= level;
      const b3 = s3 >= level;
      if (b0 !== b1) pts.push(interp(idx00, idx10));
      if (b1 !== b2) pts.push(interp(idx10, idx11));
      if (b2 !== b3) pts.push(interp(idx11, idx01));
      if (b3 !== b0) pts.push(interp(idx01, idx00));

      if (pts.length === 2) {
        segs.push({ a: pts[0], b: pts[1] });
      } else if (pts.length === 4) {
        // Saddle disambiguation using cell center average
        const center = 0.25 * (s0 + s1 + s2 + s3);
        if (center >= level === b0) {
          segs.push({ a: pts[0], b: pts[3] });
          segs.push({ a: pts[1], b: pts[2] });
        } else {
          segs.push({ a: pts[0], b: pts[1] });
          segs.push({ a: pts[2], b: pts[3] });
        }
      }
    }
  }
  return segs;
}

function generateContourLevels(
  minVal: number,
  maxVal: number,
  interval: number,
  maxLevels = 48,
): number[] {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || maxVal <= minVal)
    return [];
  const step = Math.max(1e-4, interval);
  const rawCount = (maxVal - minVal) / step;
  const effStep = rawCount > maxLevels ? (maxVal - minVal) / maxLevels : step;
  const start = Math.ceil(minVal / effStep) * effStep;
  const levels: number[] = [];
  for (let v = start; v <= maxVal; v += effStep) {
    levels.push(Math.abs(v) < 1e-10 ? 0 : v);
    if (levels.length >= maxLevels) break;
  }
  return levels;
}

// ============================================================================
// Grid Normal Computation & Surface Builder
// ============================================================================

function computeGridNormals(
  positions: Vec3[],
  nu: number,
  nv: number,
  flip = false,
): Vec3[] {
  const normals: Vec3[] = new Array(nu * nv);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const idx = i * nv + j;
      const pL = positions[Math.max(0, i - 1) * nv + j];
      const pR = positions[Math.min(nu - 1, i + 1) * nv + j];
      const pD = positions[i * nv + Math.max(0, j - 1)];
      const pU = positions[i * nv + Math.min(nv - 1, j + 1)];
      if (
        !v3IsFinite(pL) ||
        !v3IsFinite(pR) ||
        !v3IsFinite(pD) ||
        !v3IsFinite(pU)
      ) {
        normals[idx] = { x: 0, y: 0, z: flip ? -1 : 1 };
        continue;
      }
      const du = v3Sub(pR, pL);
      const dv = v3Sub(pU, pD);
      let n = v3Cross(du, dv);
      const len = v3Len(n);
      if (len < 1e-9 || !Number.isFinite(len)) {
        n = { x: 0, y: 0, z: 1 };
      } else {
        n = v3Scale(n, (flip ? -1 : 1) / len);
      }
      normals[idx] = n;
    }
  }
  return normals;
}

function colorForSurfaceVertex(
  style: SurfaceRenderStyle3D,
  colormap: SurfaceColormap3D,
  solidHex: string,
  opacity: number,
  tNorm: number,
  clipped = false,
  reverse = false,
): RGBA {
  if (clipped) {
    return [0.78, 0.24, 0.28, opacity];
  }
  if (style === "solid") {
    return hexToRgba(solidHex, opacity);
  }
  if (style === "wireframe") {
    return hexToRgba(solidHex, Math.max(0.08, Math.min(0.32, opacity * 0.25)));
  }
  return sampleColormap3D(colormap, tNorm, opacity, reverse);
}

export interface BuiltSurfaceGeometry {
  opaque: Float32Array;
  translucent: Float32Array;
  lines: Float32Array;
  contourLines: Float32Array;
  pickable: PickableSurface;
  scalarMin: number;
  scalarMax: number;
}

function appendContoursForGrid(
  baseLines: LineBufferBuilder,
  contourLines: LineBufferBuilder,
  positions: Vec3[],
  scalars: Float64Array,
  nu: number,
  nv: number,
  scalarMin: number,
  scalarMax: number,
  bounds: Bounds3D,
  surfaceContours: ExplicitSurface3DItem["surfaceContours"],
  projectedContours: ExplicitSurface3DItem["projectedContours"],
  normals?: Vec3[],
  eye?: Vec3,
) {
  const { radius } = computeBoundsCenterAndRadius(bounds);
  const walls = selectBackWalls3D(bounds, eye);

  if (surfaceContours.enabled) {
    const levels = generateContourLevels(
      scalarMin,
      scalarMax,
      surfaceContours.interval,
      36,
    );
    const span = Math.max(1e-6, scalarMax - scalarMin);
    const solidCol = hexToRgba(surfaceContours.color, 0.94);
    const liftDist = Math.max(0.004, radius * 0.0028);
    const interpPt = (
      i1: number,
      i2: number,
      level: number,
    ): { p: Vec3; n: Vec3 } => {
      const s1 = scalars[i1];
      const s2 = scalars[i2];
      const denom = s2 - s1;
      const t =
        Math.abs(denom) < 1e-12
          ? 0.5
          : Math.max(0, Math.min(1, (level - s1) / denom));
      const p1 = positions[i1];
      const p2 = positions[i2];
      const n1 = normals?.[i1] ?? { x: 0, y: 0, z: 1 };
      const n2 = normals?.[i2] ?? { x: 0, y: 0, z: 1 };
      const n = v3Normalize({
        x: n1.x + (n2.x - n1.x) * t,
        y: n1.y + (n2.y - n1.y) * t,
        z: n1.z + (n2.z - n1.z) * t,
      });
      return {
        p: {
          x: p1.x + (p2.x - p1.x) * t,
          y: p1.y + (p2.y - p1.y) * t,
          z: p1.z + (p2.z - p1.z) * t,
        },
        n,
      };
    };
    for (const lv of levels) {
      const tNorm = Math.max(0, Math.min(1, (lv - scalarMin) / span));
      const cCol = surfaceContours.useColormap
        ? sampleColormap3D(
            surfaceContours.colormap ?? "viridis",
            tNorm,
            0.94,
            Boolean(surfaceContours.reverseColormap),
          )
        : solidCol;
      for (let i = 0; i < nu - 1; i++) {
        for (let j = 0; j < nv - 1; j++) {
          const idx00 = i * nv + j;
          const idx10 = (i + 1) * nv + j;
          const idx11 = (i + 1) * nv + (j + 1);
          const idx01 = i * nv + (j + 1);
          const s0 = scalars[idx00];
          const s1 = scalars[idx10];
          const s2 = scalars[idx11];
          const s3 = scalars[idx01];
          if (
            !Number.isFinite(s0) ||
            !Number.isFinite(s1) ||
            !Number.isFinite(s2) ||
            !Number.isFinite(s3) ||
            !v3IsFinite(positions[idx00]) ||
            !v3IsFinite(positions[idx10]) ||
            !v3IsFinite(positions[idx11]) ||
            !v3IsFinite(positions[idx01])
          ) {
            continue;
          }
          const pts: Array<{ p: Vec3; n: Vec3 }> = [];
          const b0 = s0 >= lv;
          const b1 = s1 >= lv;
          const b2 = s2 >= lv;
          const b3 = s3 >= lv;
          if (b0 !== b1) pts.push(interpPt(idx00, idx10, lv));
          if (b1 !== b2) pts.push(interpPt(idx10, idx11, lv));
          if (b2 !== b3) pts.push(interpPt(idx11, idx01, lv));
          if (b3 !== b0) pts.push(interpPt(idx01, idx00, lv));

          const emit = (u: { p: Vec3; n: Vec3 }, v: { p: Vec3; n: Vec3 }) => {
            const pA = v3Add(u.p, v3Scale(u.n, liftDist));
            const pB = v3Add(v.p, v3Scale(v.n, liftDist));
            const clipped = clipSegmentToBounds3D(pA, pB, bounds);
            if (clipped) {
              contourLines.pushLine(clipped[0], clipped[1], cCol);
            }
          };
          if (pts.length === 2) {
            emit(pts[0], pts[1]);
          } else if (pts.length === 4) {
            const center = 0.25 * (s0 + s1 + s2 + s3);
            if (center >= lv === b0) {
              emit(pts[0], pts[3]);
              emit(pts[1], pts[2]);
            } else {
              emit(pts[0], pts[1]);
              emit(pts[2], pts[3]);
            }
          }
        }
      }
    }
  }

  if (projectedContours.xy || projectedContours.xz || projectedContours.yz) {
    const levels = generateContourLevels(
      scalarMin,
      scalarMax,
      projectedContours.interval,
      32,
    );
    const span = Math.max(1e-6, scalarMax - scalarMin);
    const solidCol = hexToRgba(projectedContours.color, 0.8);
    const zSpanB = Math.max(0.5, bounds.zMax - bounds.zMin);
    const ySpanB = Math.max(0.5, bounds.yMax - bounds.yMin);
    const xSpanB = Math.max(0.5, bounds.xMax - bounds.xMin);
    const zOff = Math.max(0.012, zSpanB * 0.0045);
    const yOff = Math.max(0.012, ySpanB * 0.0045);
    const xOff = Math.max(0.012, xSpanB * 0.0045);
    const zProj = walls.zWall + (walls.zWall === bounds.zMin ? zOff : -zOff);
    const yProj = walls.yWall + (walls.yWall === bounds.yMin ? yOff : -yOff);
    const xProj = walls.xWall + (walls.xWall === bounds.xMin ? xOff : -xOff);
    for (const lv of levels) {
      const tNorm = Math.max(0, Math.min(1, (lv - scalarMin) / span));
      const pCol = projectedContours.useColormap
        ? sampleColormap3D(
            projectedContours.colormap ?? "viridis",
            tNorm,
            0.88,
            Boolean(projectedContours.reverseColormap),
          )
        : solidCol;
      const segs = extractGridIsolines(positions, scalars, nu, nv, lv);
      for (const s of segs) {
        if (projectedContours.xy) {
          const c = clipSegment2D(
            s.a.x,
            s.a.y,
            s.b.x,
            s.b.y,
            bounds.xMin,
            bounds.xMax,
            bounds.yMin,
            bounds.yMax,
          );
          if (c) {
            baseLines.pushLine(
              { x: c[0], y: c[1], z: zProj },
              { x: c[2], y: c[3], z: zProj },
              pCol,
            );
          }
        }
        if (projectedContours.xz) {
          const c = clipSegment2D(
            s.a.x,
            s.a.z,
            s.b.x,
            s.b.z,
            bounds.xMin,
            bounds.xMax,
            bounds.zMin,
            bounds.zMax,
          );
          if (c) {
            baseLines.pushLine(
              { x: c[0], y: yProj, z: c[1] },
              { x: c[2], y: yProj, z: c[3] },
              pCol,
            );
          }
        }
        if (projectedContours.yz) {
          const c = clipSegment2D(
            s.a.y,
            s.a.z,
            s.b.y,
            s.b.z,
            bounds.yMin,
            bounds.yMax,
            bounds.zMin,
            bounds.zMax,
          );
          if (c) {
            baseLines.pushLine(
              { x: xProj, y: c[0], z: c[1] },
              { x: xProj, y: c[2], z: c[3] },
              pCol,
            );
          }
        }
      }
    }
  }
}

export function buildExplicitSurfaceGeometry(
  item: ExplicitSurface3DItem,
  evaluator: (u: number, v: number) => number,
  coordSystem: CoordSystem3D,
  bounds: Bounds3D,
  divergenceField?: ((x: number, y: number, z: number) => number) | null,
  options?: { syncToDomain?: boolean; strictClipZ?: boolean; eye?: Vec3 },
): BuiltSurfaceGeometry {
  const n = Math.max(8, Math.min(512, Math.round(item.resolution)));
  const nu = n;
  const nv = n;
  const positions: Vec3[] = new Array(nu * nv);
  const scalars = new Float64Array(nu * nv);
  const clippedFlags = new Uint8Array(nu * nv);
  const uVals = new Float64Array(nu * nv);
  const vVals = new Float64Array(nu * nv);

  const syncCart = Boolean(
    options?.syncToDomain && coordSystem === "cartesian",
  );
  const uMinEff = syncCart ? bounds.xMin : item.uMin;
  const uMaxEff = syncCart ? bounds.xMax : item.uMax;
  const vMinEff = syncCart ? bounds.yMin : item.vMin;
  const vMaxEff = syncCart ? bounds.yMax : item.vMax;
  const zSpan = Math.max(1, Math.abs(bounds.zMax - bounds.zMin));
  const rCeil = Math.max(
    4,
    Math.hypot(bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin) * 2.5,
  );
  // Keep a generous finite ceiling for unclipped coordinates so triangles cross
  // domain walls cleanly for exact AABB slicing AND projected XY contours persist
  // even when the Z window is shifted far above or below the surface.
  const zEvalCeil = Math.max(
    rCeil,
    Math.abs(bounds.zMin),
    Math.abs(bounds.zMax),
    zSpan * 4,
    40,
  );

  let sMin = Number.POSITIVE_INFINITY;
  let sMax = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < nu; i++) {
    const u = uMinEff + (i / (nu - 1)) * (uMaxEff - uMinEff);
    for (let j = 0; j < nv; j++) {
      const v = vMinEff + (j / (nv - 1)) * (vMaxEff - vMinEff);
      const idx = i * nv + j;
      uVals[idx] = u;
      vVals[idx] = v;
      const val = evaluator(u, v);
      if (!Number.isFinite(val)) {
        positions[idx] = { x: Number.NaN, y: Number.NaN, z: Number.NaN };
        scalars[idx] = Number.NaN;
        continue;
      }

      let pos: Vec3;
      let scalar = val;
      if (coordSystem === "cylindrical") {
        if (item.cylindricalSolveFor === "r") {
          const rClamped = Math.max(-rCeil, Math.min(rCeil, val));
          if (Math.abs(val) > rCeil) clippedFlags[idx] = 1;
          pos = cylindricalToCartesian(rClamped, u, v);
          scalar = rClamped;
        } else {
          const zClamped = Math.max(-zEvalCeil, Math.min(zEvalCeil, val));
          if (val < bounds.zMin || val > bounds.zMax) clippedFlags[idx] = 1;
          pos = cylindricalToCartesian(u, v, zClamped);
          scalar = val;
        }
      } else if (coordSystem === "spherical") {
        const rhoClamped = Math.max(-rCeil, Math.min(rCeil, val));
        if (Math.abs(val) > rCeil) clippedFlags[idx] = 1;
        pos = sphericalToCartesian(rhoClamped, u, v);
        scalar = rhoClamped;
      } else {
        const zClamped = Math.max(-zEvalCeil, Math.min(zEvalCeil, val));
        if (val < bounds.zMin || val > bounds.zMax) clippedFlags[idx] = 1;
        pos = { x: u, y: v, z: zClamped };
        scalar = val;
      }

      positions[idx] = pos;
      if (divergenceField && v3IsFinite(pos)) {
        const dVal = divergenceField(pos.x, pos.y, pos.z);
        if (Number.isFinite(dVal)) scalar = dVal;
      }
      scalars[idx] = scalar;
      if (scalar < sMin) sMin = scalar;
      if (scalar > sMax) sMax = scalar;
    }
  }

  if (!Number.isFinite(sMin) || !Number.isFinite(sMax)) {
    sMin = -1;
    sMax = 1;
  }
  const span = Math.max(1e-6, sMax - sMin);
  const normals = computeGridNormals(positions, nu, nv, false);
  const mesh = new SurfaceMeshBuilder();
  const baseLines = new LineBufferBuilder();
  const contourLines = new LineBufferBuilder();
  const triPositions: number[] = [];
  const triMeta: number[] = [];

  const effectiveColormap: SurfaceColormap3D = divergenceField
    ? "coolwarm"
    : item.colormap;
  const reverseMap = divergenceField ? false : Boolean(item.reverseColormap);

  for (let i = 0; i < nu - 1; i++) {
    for (let j = 0; j < nv - 1; j++) {
      const i00 = i * nv + j;
      const i10 = (i + 1) * nv + j;
      const i11 = (i + 1) * nv + (j + 1);
      const i01 = i * nv + (j + 1);
      const p00 = positions[i00];
      const p10 = positions[i10];
      const p11 = positions[i11];
      const p01 = positions[i01];
      if (
        !v3IsFinite(p00) ||
        !v3IsFinite(p10) ||
        !v3IsFinite(p11) ||
        !v3IsFinite(p01)
      ) {
        continue;
      }

      const c00 = colorForSurfaceVertex(
        item.renderStyle,
        effectiveColormap,
        item.color,
        item.opacity,
        (scalars[i00] - sMin) / span,
        false,
        reverseMap,
      );
      const c10 = colorForSurfaceVertex(
        item.renderStyle,
        effectiveColormap,
        item.color,
        item.opacity,
        (scalars[i10] - sMin) / span,
        false,
        reverseMap,
      );
      const c11 = colorForSurfaceVertex(
        item.renderStyle,
        effectiveColormap,
        item.color,
        item.opacity,
        (scalars[i11] - sMin) / span,
        false,
        reverseMap,
      );
      const c01 = colorForSurfaceVertex(
        item.renderStyle,
        effectiveColormap,
        item.color,
        item.opacity,
        (scalars[i01] - sMin) / span,
        false,
        reverseMap,
      );

      const v00: ClipVertex = {
        p: p00,
        n: normals[i00],
        c: c00,
        s: scalars[i00],
        u: uVals[i00],
        v: vVals[i00],
        clipped: clippedFlags[i00],
      };
      const v10: ClipVertex = {
        p: p10,
        n: normals[i10],
        c: c10,
        s: scalars[i10],
        u: uVals[i10],
        v: vVals[i10],
        clipped: clippedFlags[i10],
      };
      const v11: ClipVertex = {
        p: p11,
        n: normals[i11],
        c: c11,
        s: scalars[i11],
        u: uVals[i11],
        v: vVals[i11],
        clipped: clippedFlags[i11],
      };
      const v01: ClipVertex = {
        p: p01,
        n: normals[i01],
        c: c01,
        s: scalars[i01],
        u: uVals[i01],
        v: vVals[i01],
        clipped: clippedFlags[i01],
      };

      emitClippedTriangle(mesh, triPositions, triMeta, v00, v10, v11, bounds);
      emitClippedTriangle(mesh, triPositions, triMeta, v00, v11, v01, bounds);

      if (item.renderStyle === "wireframe") {
        const wCol = hexToRgba(item.color, 0.92);
        if (i % 2 === 0 || j === nv - 2) {
          const seg = clipSegmentToBounds3D(p00, p01, bounds);
          if (seg) contourLines.pushLine(seg[0], seg[1], wCol);
        }
        if (j % 2 === 0 || i === nu - 2) {
          const seg = clipSegmentToBounds3D(p00, p10, bounds);
          if (seg) contourLines.pushLine(seg[0], seg[1], wCol);
        }
      }
    }
  }

  appendContoursForGrid(
    baseLines,
    contourLines,
    positions,
    scalars,
    nu,
    nv,
    sMin,
    sMax,
    bounds,
    item.surfaceContours,
    item.projectedContours,
    normals,
    options?.eye,
  );

  const arrays = mesh.toArrays();
  return {
    opaque: arrays.opaque,
    translucent: arrays.translucent,
    lines: baseLines.toArray(),
    contourLines: contourLines.toArray(),
    pickable: {
      plotId: item.id,
      plotName: item.name,
      tris: new Float32Array(triPositions),
      meta: new Float32Array(triMeta),
    },
    scalarMin: sMin,
    scalarMax: sMax,
  };
}

export function buildParametricSurfaceGeometry(
  item: ParametricSurface3DItem,
  f1: (u: number, v: number) => number,
  f2: (u: number, v: number) => number,
  f3: (u: number, v: number) => number,
  coordSystem: CoordSystem3D,
  bounds: Bounds3D,
  divergenceField?: ((x: number, y: number, z: number) => number) | null,
  eye?: Vec3,
): BuiltSurfaceGeometry {
  const nu = Math.max(8, Math.min(512, Math.round(item.uSteps)));
  const nv = Math.max(8, Math.min(512, Math.round(item.vSteps)));
  const positions: Vec3[] = new Array(nu * nv);
  const scalars = new Float64Array(nu * nv);
  const uVals = new Float64Array(nu * nv);
  const vVals = new Float64Array(nu * nv);
  let sMin = Number.POSITIVE_INFINITY;
  let sMax = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < nu; i++) {
    const u = item.uMin + (i / (nu - 1)) * (item.uMax - item.uMin);
    for (let j = 0; j < nv; j++) {
      const v = item.vMin + (j / (nv - 1)) * (item.vMax - item.vMin);
      const idx = i * nv + j;
      uVals[idx] = u;
      vVals[idx] = v;
      const c1 = f1(u, v);
      const c2 = f2(u, v);
      const c3 = f3(u, v);
      if (
        !Number.isFinite(c1) ||
        !Number.isFinite(c2) ||
        !Number.isFinite(c3)
      ) {
        positions[idx] = { x: Number.NaN, y: Number.NaN, z: Number.NaN };
        scalars[idx] = Number.NaN;
        continue;
      }
      const pos = fromNativeCoords3D(c1, c2, c3, coordSystem);
      positions[idx] = pos;
      let s = pos.z;
      if (divergenceField && v3IsFinite(pos)) {
        const dVal = divergenceField(pos.x, pos.y, pos.z);
        if (Number.isFinite(dVal)) s = dVal;
      }
      scalars[idx] = s;
      if (s < sMin) sMin = s;
      if (s > sMax) sMax = s;
    }
  }

  if (!Number.isFinite(sMin) || !Number.isFinite(sMax)) {
    sMin = -1;
    sMax = 1;
  }
  const span = Math.max(1e-6, sMax - sMin);
  const normals = computeGridNormals(positions, nu, nv, item.flipNormal);
  const mesh = new SurfaceMeshBuilder();
  const baseLines = new LineBufferBuilder();
  const contourLines = new LineBufferBuilder();
  const triPositions: number[] = [];
  const triMeta: number[] = [];
  const effectiveColormap: SurfaceColormap3D = divergenceField
    ? "coolwarm"
    : item.colormap;
  const reverseMap = divergenceField ? false : Boolean(item.reverseColormap);

  for (let i = 0; i < nu - 1; i++) {
    for (let j = 0; j < nv - 1; j++) {
      const i00 = i * nv + j;
      const i10 = (i + 1) * nv + j;
      const i11 = (i + 1) * nv + (j + 1);
      const i01 = i * nv + (j + 1);
      const p00 = positions[i00];
      const p10 = positions[i10];
      const p11 = positions[i11];
      const p01 = positions[i01];
      if (
        !v3IsFinite(p00) ||
        !v3IsFinite(p10) ||
        !v3IsFinite(p11) ||
        !v3IsFinite(p01)
      ) {
        continue;
      }
      const c00 = colorForSurfaceVertex(
        item.renderStyle,
        effectiveColormap,
        item.color,
        item.opacity,
        (scalars[i00] - sMin) / span,
        false,
        reverseMap,
      );
      const c10 = colorForSurfaceVertex(
        item.renderStyle,
        effectiveColormap,
        item.color,
        item.opacity,
        (scalars[i10] - sMin) / span,
        false,
        reverseMap,
      );
      const c11 = colorForSurfaceVertex(
        item.renderStyle,
        effectiveColormap,
        item.color,
        item.opacity,
        (scalars[i11] - sMin) / span,
        false,
        reverseMap,
      );
      const c01 = colorForSurfaceVertex(
        item.renderStyle,
        effectiveColormap,
        item.color,
        item.opacity,
        (scalars[i01] - sMin) / span,
        false,
        reverseMap,
      );

      const v00: ClipVertex = {
        p: p00,
        n: normals[i00],
        c: c00,
        s: scalars[i00],
        u: uVals[i00],
        v: vVals[i00],
        clipped: 0,
      };
      const v10: ClipVertex = {
        p: p10,
        n: normals[i10],
        c: c10,
        s: scalars[i10],
        u: uVals[i10],
        v: vVals[i10],
        clipped: 0,
      };
      const v11: ClipVertex = {
        p: p11,
        n: normals[i11],
        c: c11,
        s: scalars[i11],
        u: uVals[i11],
        v: vVals[i11],
        clipped: 0,
      };
      const v01: ClipVertex = {
        p: p01,
        n: normals[i01],
        c: c01,
        s: scalars[i01],
        u: uVals[i01],
        v: vVals[i01],
        clipped: 0,
      };

      emitClippedTriangle(mesh, triPositions, triMeta, v00, v10, v11, bounds);
      emitClippedTriangle(mesh, triPositions, triMeta, v00, v11, v01, bounds);

      if (item.renderStyle === "wireframe") {
        const wCol = hexToRgba(item.color, 0.92);
        if (i % 2 === 0 || j === nv - 2) {
          const seg = clipSegmentToBounds3D(p00, p01, bounds);
          if (seg) contourLines.pushLine(seg[0], seg[1], wCol);
        }
        if (j % 2 === 0 || i === nu - 2) {
          const seg = clipSegmentToBounds3D(p00, p10, bounds);
          if (seg) contourLines.pushLine(seg[0], seg[1], wCol);
        }
      }
    }
  }

  appendContoursForGrid(
    baseLines,
    contourLines,
    positions,
    scalars,
    nu,
    nv,
    sMin,
    sMax,
    bounds,
    item.surfaceContours,
    item.projectedContours,
    normals,
    eye,
  );

  const arrays = mesh.toArrays();
  return {
    opaque: arrays.opaque,
    translucent: arrays.translucent,
    lines: baseLines.toArray(),
    contourLines: contourLines.toArray(),
    pickable: {
      plotId: item.id,
      plotName: item.name,
      tris: new Float32Array(triPositions),
      meta: new Float32Array(triMeta),
    },
    scalarMin: sMin,
    scalarMax: sMax,
  };
}

// ============================================================================
// 3D Complex Domain-Coloring Relief Surface Builder
// ============================================================================

export function evaluateComplexHeight(
  w: Complex,
  mode: ComplexHeightMode,
  scale: number,
  clampMax: number,
): { height: number; raw: number; clipped: boolean } {
  if (!cIsFinite(w)) {
    return { height: clampMax, raw: Number.POSITIVE_INFINITY, clipped: true };
  }
  let raw: number;
  if (mode === "abs") {
    raw = cAbs(w);
  } else if (mode === "logAbs") {
    raw = Math.log(Math.max(1e-6, cAbs(w)));
  } else if (mode === "re") {
    raw = w.re;
  } else {
    raw = w.im;
  }
  const scaled = raw * scale;
  if (scaled > clampMax) return { height: clampMax, raw, clipped: true };
  if (scaled < -clampMax) return { height: -clampMax, raw, clipped: true };
  return { height: scaled, raw, clipped: false };
}

function colorComplexValueCpu(
  w: Complex,
  cfg: ComplexRenderConfig,
  opacity: number,
  clipped: boolean,
): RGBA {
  if (!cIsFinite(w)) return [0.22, 0.22, 0.26, opacity];
  const r = cAbs(w);
  const logR = Math.log(Math.max(r, 1e-20));
  const log2R = logR / Math.LN2;
  const argRaw = cArg(w);
  const rawHue =
    (((argRaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
  const orientedHue = cfg.invertHue ? 1 - rawHue : rawHue;
  const hue = (orientedHue + cfg.hueRotationDeg / 360 + 10) % 1;

  const freq = Math.max(0.05, cfg.bandFrequency);
  const modContrast = Math.max(0, Math.min(1, cfg.modulusContrast));
  const modIntensity = Math.max(0, Math.min(1, cfg.modulusIntensity));

  let modL = cfg.oklchLightness;
  let modS = 1;
  let modV = 1;
  if (cfg.modulusMode === "continuous") {
    let g = 0.5 + 0.5 * (2 / Math.PI) * Math.atan(logR * 0.42 * freq);
    g = 0.5 + (g - 0.5) * modIntensity;
    if (cfg.invertModulus) g = 1 - g;
    modL = Math.max(0.12, Math.min(0.95, 0.14 + 0.78 * g));
    modV = Math.max(0.12, Math.min(1, 0.15 + 0.85 * g));
    modS = Math.max(
      0.25,
      Math.min(1, 1 - (0.55 * Math.max(0, g - 0.65)) / 0.35),
    );
  } else if (cfg.modulusMode === "bands") {
    const u = (((log2R * freq) % 1) + 1) % 1;
    const w = 0.08;
    const band = u <= 1 - w ? u : ((1 - u) * (1 - w)) / w;
    let ramp = 1 - modContrast * 0.62 * (1 - band);
    const globalT = 0.5 * (2 / Math.PI) * Math.atan(logR * 0.22);
    ramp = Math.max(
      0.12,
      Math.min(1.15, ramp * (1 + globalT * 0.28 * modIntensity)),
    );
    if (cfg.invertModulus)
      ramp = Math.max(0.12, Math.min(1, 1.12 - ramp * 0.85));
    modL = Math.max(
      0.16,
      Math.min(0.94, cfg.oklchLightness * (1 + (ramp - 1) * modIntensity)),
    );
    modV = Math.max(0.18, Math.min(1, 1 + (ramp - 1) * modIntensity));
    modS = Math.max(
      0.2,
      Math.min(1, 1 + (0.72 + 0.28 * band - 1) * modIntensity),
    );
  }

  let rgb: [number, number, number];
  if (cfg.colorSpace === "oklch") {
    rgb = oklchToSrgb(modL, cfg.oklchChroma, hue * Math.PI * 2);
  } else if (cfg.colorSpace === "hsl") {
    rgb = hslToSrgb(
      hue,
      cfg.modulusMode === "off" ? 0.85 : 0.86 * modS,
      cfg.modulusMode === "off" ? 0.54 : modL,
    );
  } else {
    rgb = hsvToSrgb(
      hue,
      cfg.modulusMode === "off" ? 0.88 : 0.9 * modS,
      cfg.modulusMode === "off" ? 0.92 : modV,
    );
  }
  if (clipped) {
    rgb = [rgb[0] * 0.8 + 0.2, rgb[1] * 0.8 + 0.16, rgb[2] * 0.8 + 0.16];
  }
  return [rgb[0], rgb[1], rgb[2], opacity];
}

export function buildComplex3DSurfaceGeometry(
  evaluator: ComplexEvaluator,
  renderCfg: ComplexRenderConfig,
  c3d: Complex3DConfig,
  bounds: Bounds3D,
  eye?: Vec3,
  options?: { strictClipZ?: boolean },
): BuiltSurfaceGeometry {
  const n = Math.max(16, Math.min(512, Math.round(c3d.resolution)));
  const positions: Vec3[] = new Array(n * n);
  const scalars = new Float64Array(n * n);
  const colors: RGBA[] = new Array(n * n);
  const clippedFlags = new Uint8Array(n * n);
  const xVals = new Float64Array(n * n);
  const yVals = new Float64Array(n * n);
  const strictClipZ = Boolean(options?.strictClipZ);

  let sMin = Number.POSITIVE_INFINITY;
  let sMax = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < n; i++) {
    const x = bounds.xMin + (i / (n - 1)) * (bounds.xMax - bounds.xMin);
    for (let j = 0; j < n; j++) {
      const y = bounds.yMin + (j / (n - 1)) * (bounds.yMax - bounds.yMin);
      const idx = i * n + j;
      xVals[idx] = x;
      yVals[idx] = y;
      const w = evaluator({ re: x, im: y });
      const h = evaluateComplexHeight(
        w,
        c3d.heightMode,
        c3d.heightScale,
        c3d.clampMax,
      );
      const zVal = h.height;
      const clipped =
        h.clipped ||
        (strictClipZ && (zVal < bounds.zMin || zVal > bounds.zMax));
      positions[idx] = { x, y, z: zVal };
      scalars[idx] = zVal;
      clippedFlags[idx] = clipped ? 1 : 0;
      colors[idx] = colorComplexValueCpu(
        w,
        renderCfg,
        c3d.renderStyle === "wireframe"
          ? Math.min(0.28, c3d.opacity * 0.3)
          : c3d.opacity,
        h.clipped,
      );
      if (zVal < sMin) sMin = zVal;
      if (zVal > sMax) sMax = zVal;
    }
  }

  if (!Number.isFinite(sMin) || !Number.isFinite(sMax)) {
    sMin = -1;
    sMax = 1;
  }

  const normals = computeGridNormals(positions, n, n, false);
  const mesh = new SurfaceMeshBuilder();
  const baseLines = new LineBufferBuilder();
  const contourLines = new LineBufferBuilder();
  const triPositions: number[] = [];
  const triMeta: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const i00 = i * n + j;
      const i10 = (i + 1) * n + j;
      const i11 = (i + 1) * n + (j + 1);
      const i01 = i * n + (j + 1);
      const p00 = positions[i00];
      const p10 = positions[i10];
      const p11 = positions[i11];
      const p01 = positions[i01];
      if (
        !v3IsFinite(p00) ||
        !v3IsFinite(p10) ||
        !v3IsFinite(p11) ||
        !v3IsFinite(p01)
      ) {
        continue;
      }
      const v00: ClipVertex = {
        p: p00,
        n: normals[i00],
        c: colors[i00],
        s: scalars[i00],
        u: xVals[i00],
        v: yVals[i00],
        clipped: clippedFlags[i00],
      };
      const v10: ClipVertex = {
        p: p10,
        n: normals[i10],
        c: colors[i10],
        s: scalars[i10],
        u: xVals[i10],
        v: yVals[i10],
        clipped: clippedFlags[i10],
      };
      const v11: ClipVertex = {
        p: p11,
        n: normals[i11],
        c: colors[i11],
        s: scalars[i11],
        u: xVals[i11],
        v: yVals[i11],
        clipped: clippedFlags[i11],
      };
      const v01: ClipVertex = {
        p: p01,
        n: normals[i01],
        c: colors[i01],
        s: scalars[i01],
        u: xVals[i01],
        v: yVals[i01],
        clipped: clippedFlags[i01],
      };

      emitClippedTriangle(mesh, triPositions, triMeta, v00, v10, v11, bounds);
      emitClippedTriangle(mesh, triPositions, triMeta, v00, v11, v01, bounds);

      if (c3d.renderStyle === "wireframe") {
        const wc = colors[i00];
        const wCol: RGBA = [wc[0], wc[1], wc[2], 0.95];
        if (i % 2 === 0 || j === n - 2) {
          const seg = clipSegmentToBounds3D(p00, p01, bounds);
          if (seg) contourLines.pushLine(seg[0], seg[1], wCol);
        }
        if (j % 2 === 0 || i === n - 2) {
          const seg = clipSegmentToBounds3D(p00, p10, bounds);
          if (seg) contourLines.pushLine(seg[0], seg[1], wCol);
        }
      }
    }
  }

  appendContoursForGrid(
    baseLines,
    contourLines,
    positions,
    scalars,
    n,
    n,
    sMin,
    sMax,
    bounds,
    {
      enabled: c3d.surfaceContours,
      interval: c3d.contourInterval,
      color: "#0f172a",
      width: 1,
    },
    {
      xy: c3d.projectedContoursXY,
      xz: false,
      yz: false,
      interval: c3d.contourInterval,
      color: "#475569",
      width: 1,
    },
    normals,
    eye,
  );

  const arrays = mesh.toArrays();
  return {
    opaque: arrays.opaque,
    translucent: arrays.translucent,
    lines: baseLines.toArray(),
    contourLines: contourLines.toArray(),
    pickable: {
      plotId: "complex-3d",
      plotName: "f(z)",
      tris: new Float32Array(triPositions),
      meta: new Float32Array(triMeta),
    },
    scalarMin: sMin,
    scalarMax: sMax,
  };
}

export function buildComplexFractal3DSurfaceGeometry(
  compiledFractal: CompiledComplexFractal,
  fractalCfg: ComplexFractalConfig,
  c3d: Complex3DConfig,
  bounds: Bounds3D,
  eye?: Vec3,
  options?: {
    strictClipZ?: boolean;
    gpuShaded?: boolean;
    skipPickable?: boolean;
  },
): BuiltSurfaceGeometry {
  const n = Math.max(16, Math.min(256, Math.round(c3d.resolution)));
  const positions: Vec3[] = new Array(n * n);
  const scalars = new Float64Array(n * n);
  const colors: RGBA[] = new Array(n * n);
  const clippedFlags = new Uint8Array(n * n);
  const xVals = new Float64Array(n * n);
  const yVals = new Float64Array(n * n);
  const strictClipZ = Boolean(options?.strictClipZ);
  const gpuShaded =
    Boolean(options?.gpuShaded) && c3d.renderStyle !== "wireframe";
  const skipPickable = Boolean(options?.skipPickable);

  let sMin = Number.POSITIVE_INFINITY;
  let sMax = Number.NEGATIVE_INFINITY;
  const vertOpacity =
    c3d.renderStyle === "wireframe"
      ? Math.min(0.28, c3d.opacity * 0.3)
      : c3d.opacity;
  const sharedGpuColor: RGBA = [0.5, 0.5, 0.5, vertOpacity];
  const sampleColor = gpuShaded
    ? null
    : createFractalRampSampler(fractalCfg, vertOpacity);
  const evalFast = createFastFractalEvaluator(compiledFractal, fractalCfg);
  const evalRes: FractalPointEvaluation = {
    status: "interior",
    iterations: 0,
    smoothIter: 0,
    finalZ: { re: 0, im: 0 },
    lastDelta: 0,
    escaped: false,
    converged: false,
  };
  const dx = (bounds.xMax - bounds.xMin) / (n - 1);
  const dy = (bounds.yMax - bounds.yMin) / (n - 1);

  for (let i = 0; i < n; i++) {
    const x = bounds.xMin + i * dx;
    for (let j = 0; j < n; j++) {
      const y = bounds.yMin + j * dy;
      const idx = i * n + j;
      xVals[idx] = x;
      yVals[idx] = y;
      evalFast(x, y, evalRes);
      const h = evaluateFractal3DHeight(
        evalRes,
        fractalCfg,
        fractalCfg.heightMode,
        c3d.heightScale,
        c3d.clampMax,
      );
      const zVal = h.height;
      const clipped =
        h.clipped ||
        (strictClipZ && (zVal < bounds.zMin || zVal > bounds.zMax));
      positions[idx] = { x, y, z: zVal };
      scalars[idx] = zVal;
      clippedFlags[idx] = clipped ? 1 : 0;
      colors[idx] = sampleColor ? sampleColor(evalRes) : sharedGpuColor;
      if (zVal < sMin) sMin = zVal;
      if (zVal > sMax) sMax = zVal;
    }
  }

  if (!Number.isFinite(sMin) || !Number.isFinite(sMax)) {
    sMin = 0;
    sMax = 1;
  }

  const normals = computeGridNormals(positions, n, n, false);
  const mesh = new SurfaceMeshBuilder();
  const baseLines = new LineBufferBuilder();
  const contourLines = new LineBufferBuilder();
  const triPositions: number[] | null = skipPickable ? null : [];
  const triMeta: number[] | null = skipPickable ? null : [];

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const i00 = i * n + j;
      const i10 = (i + 1) * n + j;
      const i11 = (i + 1) * n + (j + 1);
      const i01 = i * n + (j + 1);
      const p00 = positions[i00];
      const p10 = positions[i10];
      const p11 = positions[i11];
      const p01 = positions[i01];
      if (
        !v3IsFinite(p00) ||
        !v3IsFinite(p10) ||
        !v3IsFinite(p11) ||
        !v3IsFinite(p01)
      ) {
        continue;
      }
      const v00: ClipVertex = {
        p: p00,
        n: normals[i00],
        c: colors[i00],
        s: scalars[i00],
        u: xVals[i00],
        v: yVals[i00],
        clipped: clippedFlags[i00],
      };
      const v10: ClipVertex = {
        p: p10,
        n: normals[i10],
        c: colors[i10],
        s: scalars[i10],
        u: xVals[i10],
        v: yVals[i10],
        clipped: clippedFlags[i10],
      };
      const v11: ClipVertex = {
        p: p11,
        n: normals[i11],
        c: colors[i11],
        s: scalars[i11],
        u: xVals[i11],
        v: yVals[i11],
        clipped: clippedFlags[i11],
      };
      const v01: ClipVertex = {
        p: p01,
        n: normals[i01],
        c: colors[i01],
        s: scalars[i01],
        u: xVals[i01],
        v: yVals[i01],
        clipped: clippedFlags[i01],
      };

      emitClippedTriangle(mesh, triPositions, triMeta, v00, v10, v11, bounds);
      emitClippedTriangle(mesh, triPositions, triMeta, v00, v11, v01, bounds);

      if (c3d.renderStyle === "wireframe") {
        const wc = colors[i00];
        const wCol: RGBA = [wc[0], wc[1], wc[2], 0.95];
        if (i % 2 === 0 || j === n - 2) {
          const seg = clipSegmentToBounds3D(p00, p01, bounds);
          if (seg) contourLines.pushLine(seg[0], seg[1], wCol);
        }
        if (j % 2 === 0 || i === n - 2) {
          const seg = clipSegmentToBounds3D(p00, p10, bounds);
          if (seg) contourLines.pushLine(seg[0], seg[1], wCol);
        }
      }
    }
  }

  appendContoursForGrid(
    baseLines,
    contourLines,
    positions,
    scalars,
    n,
    n,
    sMin,
    sMax,
    bounds,
    {
      enabled: c3d.surfaceContours,
      interval: c3d.contourInterval,
      color: "#0f172a",
      width: 1,
    },
    {
      xy: c3d.projectedContoursXY,
      xz: false,
      yz: false,
      interval: c3d.contourInterval,
      color: "#475569",
      width: 1,
    },
    normals,
    eye,
  );

  const arrays = mesh.toArrays();
  return {
    opaque: arrays.opaque,
    translucent: arrays.translucent,
    lines: baseLines.toArray(),
    contourLines: contourLines.toArray(),
    pickable: {
      plotId: "complex-3d",
      plotName: "Fractal",
      tris: triPositions ? new Float32Array(triPositions) : new Float32Array(0),
      meta: triMeta ? new Float32Array(triMeta) : new Float32Array(0),
    },
    scalarMin: sMin,
    scalarMax: sMax,
  };
}

// ============================================================================
// Parametric Curves & 3D Quiver Vector Fields
// ============================================================================

export function buildParametricCurveGeometry(
  item: ParametricCurve3DItem,
  f1: (t: number) => number,
  f2: (t: number) => number,
  f3: (t: number) => number,
  coordSystem: CoordSystem3D,
  bounds?: Bounds3D,
): { lines: Float32Array; pickable: PickableCurve } {
  const steps = Math.max(16, Math.min(800, Math.round(item.samples)));
  const lines = new LineBufferBuilder();
  const col = hexToRgba(item.color, 1);
  const pts: Vec3[] = [];
  const params: number[] = [];
  let prev: Vec3 | null = null;

  for (let i = 0; i <= steps; i++) {
    const t = item.tMin + (i / steps) * (item.tMax - item.tMin);
    const c1 = f1(t);
    const c2 = f2(t);
    const c3 = f3(t);
    if (!Number.isFinite(c1) || !Number.isFinite(c2) || !Number.isFinite(c3)) {
      prev = null;
      continue;
    }
    const p = fromNativeCoords3D(c1, c2, c3, coordSystem);
    if (!v3IsFinite(p)) {
      prev = null;
      continue;
    }
    if (
      !bounds ||
      (p.x >= bounds.xMin &&
        p.x <= bounds.xMax &&
        p.y >= bounds.yMin &&
        p.y <= bounds.yMax &&
        p.z >= bounds.zMin &&
        p.z <= bounds.zMax)
    ) {
      pts.push(p);
      params.push(t);
    }
    if (prev && v3Len(v3Sub(p, prev)) < 15) {
      if (bounds) {
        const seg = clipSegmentToBounds3D(prev, p, bounds);
        if (seg) lines.pushLine(seg[0], seg[1], col);
      } else {
        lines.pushLine(prev, p, col);
      }
    }
    prev = p;
  }

  return {
    lines: lines.toArray(),
    pickable: { plotId: item.id, plotName: item.name, points: pts, params },
  };
}

export interface BuiltQuiver3DGeometry {
  lines: Float32Array;
  minMag: number;
  maxMag: number;
  maxAbsDiv: number;
}

export function buildQuiver3DGeometryWithRange(
  item: VectorField3DItem,
  pFn: (x: number, y: number, z: number) => number,
  qFn: (x: number, y: number, z: number) => number,
  rFn: (x: number, y: number, z: number) => number,
  bounds: Bounds3D,
): BuiltQuiver3DGeometry {
  const d = Math.max(3, Math.min(9, Math.round(item.density)));
  const lines = new LineBufferBuilder();
  const baseCol = hexToRgba(item.color, 0.92);
  const magRamp: SurfaceColormap3D = item.colormap ?? "plasma";
  const magReverse = Boolean(item.reverseColormap);

  interface Sample {
    origin: Vec3;
    vec: Vec3;
    mag: number;
    div: number;
  }
  const samples: Sample[] = [];
  let maxMag = 0;
  let minMag = Number.POSITIVE_INFINITY;
  let maxAbsDiv = 0;
  const eps = 1e-3;

  for (let i = 0; i < d; i++) {
    const x = bounds.xMin + ((i + 0.5) / d) * (bounds.xMax - bounds.xMin);
    for (let j = 0; j < d; j++) {
      const y = bounds.yMin + ((j + 0.5) / d) * (bounds.yMax - bounds.yMin);
      for (let k = 0; k < d; k++) {
        const z = bounds.zMin + ((k + 0.5) / d) * (bounds.zMax - bounds.zMin);
        const vx = pFn(x, y, z);
        const vy = qFn(x, y, z);
        const vz = rFn(x, y, z);
        const mag = Math.hypot(vx, vy, vz);
        if (!Number.isFinite(mag) || mag < 1e-8) continue;
        let div = 0;
        if (item.showDivergenceColors) {
          const dPdx = (pFn(x + eps, y, z) - pFn(x - eps, y, z)) / (2 * eps);
          const dQdy = (qFn(x, y + eps, z) - qFn(x, y - eps, z)) / (2 * eps);
          const dRdz = (rFn(x, y, z + eps) - rFn(x, y, z - eps)) / (2 * eps);
          div = dPdx + dQdy + dRdz;
          if (Number.isFinite(div))
            maxAbsDiv = Math.max(maxAbsDiv, Math.abs(div));
          else div = 0;
        }
        maxMag = Math.max(maxMag, mag);
        minMag = Math.min(minMag, mag);
        samples.push({
          origin: { x, y, z },
          vec: { x: vx, y: vy, z: vz },
          mag,
          div,
        });
      }
    }
  }

  const cellSpan = Math.min(
    (bounds.xMax - bounds.xMin) / d,
    (bounds.yMax - bounds.yMin) / d,
    (bounds.zMax - bounds.zMin) / d,
  );
  const targetLen = cellSpan * 0.72 * item.scale;
  const magDen = Math.max(1e-6, maxMag);
  const divDen = Math.max(1e-6, maxAbsDiv);

  for (const s of samples) {
    const tMag = Math.min(1, s.mag / magDen);
    const len = targetLen * (0.28 + 0.72 * tMag);
    const scaled = v3Scale(s.vec, len / s.mag);
    let col = baseCol;
    if (item.showDivergenceColors) {
      col = sampleColormap3D("coolwarm", 0.5 + 0.5 * (s.div / divDen), 0.94);
    } else if (item.colorByMagnitude) {
      col = sampleColormap3D(magRamp, tMag, 0.94, magReverse);
    }
    lines.pushArrow(s.origin, scaled, col, 0.28);
  }

  return {
    lines: lines.toArray(),
    minMag: Number.isFinite(minMag) ? minMag : 0,
    maxMag,
    maxAbsDiv,
  };
}

export function buildQuiver3DGeometry(
  item: VectorField3DItem,
  pFn: (x: number, y: number, z: number) => number,
  qFn: (x: number, y: number, z: number) => number,
  rFn: (x: number, y: number, z: number) => number,
  bounds: Bounds3D,
): Float32Array {
  return buildQuiver3DGeometryWithRange(item, pFn, qFn, rFn, bounds).lines;
}

// ============================================================================
// Coordinate System Axes, Grids & Tick Labels (Cartesian / Cyl / Spherical)
// ============================================================================

export function buildAxesAndGrid3D(
  bounds: Bounds3D,
  coordSystem: CoordSystem3D,
  axisLayout: AxisLayout3D,
  angleUnit: AngleUnit,
  theme: ThemePalette,
  eye?: Vec3,
  axisScaling?: AxisScaling3D,
): {
  lines: Float32Array;
  gridLines: Float32Array;
  frameLines: Float32Array;
  axisLines: Float32Array;
  labels: Array<{
    text: string;
    world: Vec3;
    color: RGBA;
    bg: RGBA;
    fontSizePx?: number;
  }>;
} {
  const gridLb = new LineBufferBuilder();
  const frameLb = new LineBufferBuilder();
  const axisLb = new LineBufferBuilder();
  const labels: Array<{
    text: string;
    world: Vec3;
    color: RGBA;
    bg: RGBA;
    fontSizePx?: number;
  }> = [];
  const gridCol: RGBA = [
    theme.majorGrid[0],
    theme.majorGrid[1],
    theme.majorGrid[2],
    Math.max(0.18, theme.majorGrid[3] * 1.1),
  ];
  const minorCol: RGBA = [
    theme.minorGrid[0],
    theme.minorGrid[1],
    theme.minorGrid[2],
    Math.max(0.1, theme.minorGrid[3] * 1.15),
  ];
  const boxCol: RGBA = [
    theme.borderLine[0],
    theme.borderLine[1],
    theme.borderLine[2],
    Math.max(0.28, theme.borderLine[3] * 0.9),
  ];
  const axX: RGBA = [0.88, 0.24, 0.26, 0.96];
  const axY: RGBA = [0.06, 0.67, 0.45, 0.96];
  const axZ: RGBA = [0.22, 0.48, 0.96, 0.96];
  const tickCol = theme.labelText;
  const tickBg = theme.labelBg;

  const nonlinear =
    coordSystem === "cartesian" &&
    axisScaling !== undefined &&
    isAnyAxisNonlinear3D(axisScaling);

  if (nonlinear && axisScaling) {
    const db = mathBoundsToDisplayBounds3D(bounds, axisScaling);
    const dSpanX = Math.max(0.5, db.xMax - db.xMin);
    const dSpanY = Math.max(0.5, db.yMax - db.yMin);
    const dSpanZ = Math.max(0.5, db.zMax - db.zMin);
    const labelPad = Math.max(
      0.18,
      Math.min(0.45, Math.max(dSpanX, dSpanY) * 0.04),
    );
    const tickHalf = Math.max(
      0.05,
      Math.min(0.14, Math.max(dSpanX, dSpanY) * 0.015),
    );
    const walls = selectBackWalls3D(db, eye);
    const xOpp = walls.xWall === db.xMin ? db.xMax : db.xMin;
    const yOpp = walls.yWall === db.yMin ? db.yMax : db.yMin;
    const zOpp = walls.zWall === db.zMin ? db.zMax : db.zMin;

    const xTicks = computeScaledAxisTicks(
      db.xMin,
      db.xMax,
      420,
      axisScaling.x,
      72,
    );
    const yTicks = computeScaledAxisTicks(
      db.yMin,
      db.yMax,
      420,
      axisScaling.y,
      72,
    );
    const zTicks = computeScaledAxisTicks(
      db.zMin,
      db.zMax,
      340,
      axisScaling.z,
      72,
    );

    const wallMajorCol = axisLayout === "cross" ? minorCol : gridCol;
    const wallMinorCol: RGBA = [
      minorCol[0],
      minorCol[1],
      minorCol[2],
      minorCol[3] * 0.55,
    ];

    for (const tk of xTicks) {
      const col = tk.major ? wallMajorCol : wallMinorCol;
      const x = tk.displayValue;
      gridLb.pushLine(
        { x, y: db.yMin, z: walls.zWall },
        { x, y: db.yMax, z: walls.zWall },
        col,
      );
      gridLb.pushLine(
        { x, y: walls.yWall, z: db.zMin },
        { x, y: walls.yWall, z: db.zMax },
        col,
      );
    }
    for (const tk of yTicks) {
      const col = tk.major ? wallMajorCol : wallMinorCol;
      const y = tk.displayValue;
      gridLb.pushLine(
        { x: db.xMin, y, z: walls.zWall },
        { x: db.xMax, y, z: walls.zWall },
        col,
      );
      gridLb.pushLine(
        { x: walls.xWall, y, z: db.zMin },
        { x: walls.xWall, y, z: db.zMax },
        col,
      );
    }
    for (const tk of zTicks) {
      const col = tk.major ? wallMajorCol : wallMinorCol;
      const z = tk.displayValue;
      gridLb.pushLine(
        { x: db.xMin, y: walls.yWall, z },
        { x: db.xMax, y: walls.yWall, z },
        col,
      );
      gridLb.pushLine(
        { x: walls.xWall, y: db.yMin, z },
        { x: walls.xWall, y: db.yMax, z },
        col,
      );
    }

    frameLb.pushQuadOutline(
      { x: db.xMin, y: db.yMin, z: walls.zWall },
      { x: db.xMax, y: db.yMin, z: walls.zWall },
      { x: db.xMax, y: db.yMax, z: walls.zWall },
      { x: db.xMin, y: db.yMax, z: walls.zWall },
      boxCol,
    );
    frameLb.pushQuadOutline(
      { x: db.xMin, y: walls.yWall, z: db.zMin },
      { x: db.xMax, y: walls.yWall, z: db.zMin },
      { x: db.xMax, y: walls.yWall, z: db.zMax },
      { x: db.xMin, y: walls.yWall, z: db.zMax },
      boxCol,
    );
    frameLb.pushQuadOutline(
      { x: walls.xWall, y: db.yMin, z: db.zMin },
      { x: walls.xWall, y: db.yMax, z: db.zMin },
      { x: walls.xWall, y: db.yMax, z: db.zMax },
      { x: walls.xWall, y: db.yMin, z: db.zMax },
      boxCol,
    );

    if (axisLayout === "border") {
      const b000 = { x: db.xMin, y: db.yMin, z: db.zMin };
      const b100 = { x: db.xMax, y: db.yMin, z: db.zMin };
      const b110 = { x: db.xMax, y: db.yMax, z: db.zMin };
      const b010 = { x: db.xMin, y: db.yMax, z: db.zMin };
      const b001 = { x: db.xMin, y: db.yMin, z: db.zMax };
      const b101 = { x: db.xMax, y: db.yMin, z: db.zMax };
      const b111 = { x: db.xMax, y: db.yMax, z: db.zMax };
      const b011 = { x: db.xMin, y: db.yMax, z: db.zMax };
      frameLb.pushQuadOutline(b000, b100, b110, b010, boxCol);
      frameLb.pushQuadOutline(b001, b101, b111, b011, boxCol);
      frameLb.pushLine(b000, b001, boxCol);
      frameLb.pushLine(b100, b101, boxCol);
      frameLb.pushLine(b110, b111, boxCol);
      frameLb.pushLine(b010, b011, boxCol);

      axisLb.pushLine(
        { x: db.xMin, y: yOpp, z: walls.zWall },
        { x: db.xMax, y: yOpp, z: walls.zWall },
        axX,
      );
      axisLb.pushLine(
        { x: xOpp, y: db.yMin, z: walls.zWall },
        { x: xOpp, y: db.yMax, z: walls.zWall },
        axY,
      );
      axisLb.pushLine(
        { x: walls.xWall, y: yOpp, z: db.zMin },
        { x: walls.xWall, y: yOpp, z: db.zMax },
        axZ,
      );

      const yPadDir = yOpp === db.yMax ? 1 : -1;
      const xPadDir = xOpp === db.xMax ? 1 : -1;
      for (const tk of xTicks) {
        if (!tk.major) continue;
        labels.push({
          text: tk.label,
          world: {
            x: tk.displayValue,
            y: yOpp + yPadDir * labelPad,
            z: walls.zWall,
          },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }
      for (const tk of yTicks) {
        if (!tk.major) continue;
        labels.push({
          text: tk.label,
          world: {
            x: xOpp + xPadDir * labelPad,
            y: tk.displayValue,
            z: walls.zWall,
          },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }
      for (const tk of zTicks) {
        if (!tk.major) continue;
        labels.push({
          text: tk.label,
          world: {
            x: walls.xWall - xPadDir * labelPad * 0.8,
            y: yOpp + yPadDir * labelPad * 0.5,
            z: tk.displayValue,
          },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }

      labels.push({
        text: "x",
        world: { x: db.xMax + labelPad, y: yOpp, z: walls.zWall },
        color: axX,
        bg: tickBg,
        fontSizePx: 12,
      });
      labels.push({
        text: "y",
        world: { x: xOpp, y: db.yMax + labelPad, z: walls.zWall },
        color: axY,
        bg: tickBg,
        fontSizePx: 12,
      });
      labels.push({
        text: "z",
        world: {
          x: walls.xWall,
          y: yOpp,
          z: zOpp + (zOpp === db.zMax ? labelPad : -labelPad),
        },
        color: axZ,
        bg: tickBg,
        fontSizePx: 12,
      });
    } else {
      const dzx = mathToDisplay(0, axisScaling.x);
      const dzy = mathToDisplay(0, axisScaling.y);
      const dzz = mathToDisplay(0, axisScaling.z);
      const xRef = Number.isFinite(dzx)
        ? Math.max(db.xMin, Math.min(db.xMax, dzx))
        : walls.xWall;
      const yRef = Number.isFinite(dzy)
        ? Math.max(db.yMin, Math.min(db.yMax, dzy))
        : walls.yWall;
      const zRef = Number.isFinite(dzz)
        ? Math.max(db.zMin, Math.min(db.zMax, dzz))
        : walls.zWall;

      axisLb.pushLine(
        { x: db.xMin, y: yRef, z: zRef },
        { x: db.xMax, y: yRef, z: zRef },
        axX,
      );
      axisLb.pushLine(
        { x: xRef, y: db.yMin, z: zRef },
        { x: xRef, y: db.yMax, z: zRef },
        axY,
      );
      axisLb.pushLine(
        { x: xRef, y: yRef, z: db.zMin },
        { x: xRef, y: yRef, z: db.zMax },
        axZ,
      );

      for (const tk of xTicks) {
        if (!tk.major || Math.abs(tk.mathValue) < 1e-12) continue;
        axisLb.pushLine(
          { x: tk.displayValue, y: yRef - tickHalf, z: zRef },
          { x: tk.displayValue, y: yRef + tickHalf, z: zRef },
          axX,
        );
        labels.push({
          text: tk.label,
          world: { x: tk.displayValue, y: yRef, z: zRef },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }
      for (const tk of yTicks) {
        if (!tk.major || Math.abs(tk.mathValue) < 1e-12) continue;
        axisLb.pushLine(
          { x: xRef - tickHalf, y: tk.displayValue, z: zRef },
          { x: xRef + tickHalf, y: tk.displayValue, z: zRef },
          axY,
        );
        labels.push({
          text: tk.label,
          world: { x: xRef, y: tk.displayValue, z: zRef },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }
      for (const tk of zTicks) {
        if (!tk.major || Math.abs(tk.mathValue) < 1e-12) continue;
        axisLb.pushLine(
          { x: xRef - tickHalf, y: yRef, z: tk.displayValue },
          { x: xRef + tickHalf, y: yRef, z: tk.displayValue },
          axZ,
        );
        labels.push({
          text: tk.label,
          world: { x: xRef + labelPad * 0.65, y: yRef, z: tk.displayValue },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }

      labels.push({
        text: "x",
        world: { x: db.xMax + labelPad, y: yRef, z: zRef },
        color: axX,
        bg: tickBg,
        fontSizePx: 12,
      });
      labels.push({
        text: "y",
        world: { x: xRef, y: db.yMax + labelPad, z: zRef },
        color: axY,
        bg: tickBg,
        fontSizePx: 12,
      });
      labels.push({
        text: "z",
        world: { x: xRef, y: yRef, z: db.zMax + labelPad },
        color: axZ,
        bg: tickBg,
        fontSizePx: 12,
      });
    }

    const gridLines = gridLb.toArray();
    const frameLines = frameLb.toArray();
    const axisLines = axisLb.toArray();
    const lines = new Float32Array(
      gridLines.length + frameLines.length + axisLines.length,
    );
    lines.set(gridLines, 0);
    lines.set(frameLines, gridLines.length);
    lines.set(axisLines, gridLines.length + frameLines.length);
    return { lines, gridLines, frameLines, axisLines, labels };
  }

  const spanX = Math.max(0.5, bounds.xMax - bounds.xMin);
  const spanY = Math.max(0.5, bounds.yMax - bounds.yMin);
  const spanZ = Math.max(0.5, bounds.zMax - bounds.zMin);
  const stepX = niceGridUnit(spanX / 6);
  const stepY = niceGridUnit(spanY / 6);
  const stepZ = niceGridUnit(spanZ / 4.5);
  const labelPad = Math.max(
    0.18,
    Math.min(0.45, Math.max(spanX, spanY) * 0.04),
  );

  const walls = selectBackWalls3D(bounds, eye);
  const xOpp = walls.xWall === bounds.xMin ? bounds.xMax : bounds.xMin;
  const yOpp = walls.yWall === bounds.yMin ? bounds.yMax : bounds.yMin;
  const zOpp = walls.zWall === bounds.zMin ? bounds.zMax : bounds.zMin;

  const zOriginClamped = Math.max(bounds.zMin, Math.min(bounds.zMax, 0));
  const xOriginClamped = Math.max(bounds.xMin, Math.min(bounds.xMax, 0));
  const yOriginClamped = Math.max(bounds.yMin, Math.min(bounds.yMax, 0));

  // Always draw the 3 camera-opposite back-wall border grid planes aligned with active bounds
  const drawBackWallGrids = (wallLineCol: RGBA, frameCol: RGBA) => {
    for (
      let x = Math.ceil(bounds.xMin / stepX) * stepX;
      x <= bounds.xMax + 1e-6;
      x += stepX
    ) {
      // Back XY wall
      gridLb.pushLine(
        { x, y: bounds.yMin, z: walls.zWall },
        { x, y: bounds.yMax, z: walls.zWall },
        wallLineCol,
      );
      // Back XZ wall
      gridLb.pushLine(
        { x, y: walls.yWall, z: bounds.zMin },
        { x, y: walls.yWall, z: bounds.zMax },
        wallLineCol,
      );
    }
    for (
      let y = Math.ceil(bounds.yMin / stepY) * stepY;
      y <= bounds.yMax + 1e-6;
      y += stepY
    ) {
      // Back XY wall
      gridLb.pushLine(
        { x: bounds.xMin, y, z: walls.zWall },
        { x: bounds.xMax, y, z: walls.zWall },
        wallLineCol,
      );
      // Back YZ wall
      gridLb.pushLine(
        { x: walls.xWall, y, z: bounds.zMin },
        { x: walls.xWall, y, z: bounds.zMax },
        wallLineCol,
      );
    }
    for (
      let z = Math.ceil(bounds.zMin / stepZ) * stepZ;
      z <= bounds.zMax + 1e-6;
      z += stepZ
    ) {
      // Back XZ wall
      gridLb.pushLine(
        { x: bounds.xMin, y: walls.yWall, z },
        { x: bounds.xMax, y: walls.yWall, z },
        wallLineCol,
      );
      // Back YZ wall
      gridLb.pushLine(
        { x: walls.xWall, y: bounds.yMin, z },
        { x: walls.xWall, y: bounds.yMax, z },
        wallLineCol,
      );
    }

    // Perimeter outlines of the three back walls
    frameLb.pushQuadOutline(
      { x: bounds.xMin, y: bounds.yMin, z: walls.zWall },
      { x: bounds.xMax, y: bounds.yMin, z: walls.zWall },
      { x: bounds.xMax, y: bounds.yMax, z: walls.zWall },
      { x: bounds.xMin, y: bounds.yMax, z: walls.zWall },
      frameCol,
    );
    frameLb.pushQuadOutline(
      { x: bounds.xMin, y: walls.yWall, z: bounds.zMin },
      { x: bounds.xMax, y: walls.yWall, z: bounds.zMin },
      { x: bounds.xMax, y: walls.yWall, z: bounds.zMax },
      { x: bounds.xMin, y: walls.yWall, z: bounds.zMax },
      frameCol,
    );
    frameLb.pushQuadOutline(
      { x: walls.xWall, y: bounds.yMin, z: bounds.zMin },
      { x: walls.xWall, y: bounds.yMax, z: bounds.zMin },
      { x: walls.xWall, y: bounds.yMax, z: bounds.zMax },
      { x: walls.xWall, y: bounds.yMin, z: bounds.zMax },
      frameCol,
    );
  };

  // Coordinate-system-specific reference grid
  if (coordSystem === "cylindrical") {
    const zRef = axisLayout === "cross" ? zOriginClamped : walls.zWall;
    const rMax = Math.max(
      Math.abs(bounds.xMin),
      Math.abs(bounds.xMax),
      Math.abs(bounds.yMin),
      Math.abs(bounds.yMax),
    );
    const ringStep = niceGridUnit(Math.max(0.5, rMax) / 4);
    for (let r = ringStep; r <= rMax + 1e-4; r += ringStep) {
      const segs = 64;
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2;
        const a1 = ((k + 1) / segs) * Math.PI * 2;
        gridLb.pushLine(
          { x: r * Math.cos(a0), y: r * Math.sin(a0), z: zRef },
          { x: r * Math.cos(a1), y: r * Math.sin(a1), z: zRef },
          gridCol,
        );
      }
      labels.push({
        text: `${Number(r.toFixed(1))}`,
        world: { x: r, y: 0, z: zRef },
        color: tickCol,
        bg: tickBg,
        fontSizePx: 10,
      });
    }
    for (let k = 0; k < 12; k++) {
      const th = (k / 12) * Math.PI * 2;
      gridLb.pushLine(
        { x: 0, y: 0, z: zRef },
        { x: rMax * Math.cos(th), y: rMax * Math.sin(th), z: zRef },
        minorCol,
      );
      if (k % 3 === 0 || rMax >= 3) {
        const txt =
          angleUnit === "deg"
            ? `${Math.round((k * 360) / 12)}°`
            : k === 0
              ? "0"
              : `${(k / 6).toFixed(2).replace(/\.00$/, "")}π`;
        labels.push({
          text: txt,
          world: {
            x: (rMax + labelPad) * Math.cos(th),
            y: (rMax + labelPad) * Math.sin(th),
            z: zRef,
          },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }
    }
    drawBackWallGrids(minorCol, boxCol);
  } else if (coordSystem === "spherical") {
    const rhoMax = Math.max(
      Math.abs(bounds.xMax),
      Math.abs(bounds.xMin),
      Math.abs(bounds.yMax),
      Math.abs(bounds.yMin),
      Math.abs(bounds.zMax),
      Math.abs(bounds.zMin),
    );
    const ringStep = niceGridUnit(Math.max(0.5, rhoMax) / 3.5);
    const segs = 48;
    for (let rho = ringStep; rho <= rhoMax + 1e-4; rho += ringStep) {
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2;
        const a1 = ((k + 1) / segs) * Math.PI * 2;
        gridLb.pushLine(
          { x: rho * Math.cos(a0), y: rho * Math.sin(a0), z: zOriginClamped },
          { x: rho * Math.cos(a1), y: rho * Math.sin(a1), z: zOriginClamped },
          gridCol,
        );
        gridLb.pushLine(
          { x: rho * Math.cos(a0), y: yOriginClamped, z: rho * Math.sin(a0) },
          { x: rho * Math.cos(a1), y: yOriginClamped, z: rho * Math.sin(a1) },
          minorCol,
        );
        gridLb.pushLine(
          { x: xOriginClamped, y: rho * Math.cos(a0), z: rho * Math.sin(a0) },
          { x: xOriginClamped, y: rho * Math.cos(a1), z: rho * Math.sin(a1) },
          minorCol,
        );
      }
      labels.push({
        text: `ρ=${Number(rho.toFixed(1))}`,
        world: { x: rho, y: 0, z: zOriginClamped },
        color: tickCol,
        bg: tickBg,
        fontSizePx: 10,
      });
    }
    drawBackWallGrids(minorCol, boxCol);
  } else {
    // Cartesian: back-wall border grid planes in BOTH cross and border modes
    drawBackWallGrids(axisLayout === "cross" ? minorCol : gridCol, boxCol);
  }

  // Axis lines and numeric ticks synchronized with active bounds
  if (axisLayout === "border") {
    const b000 = { x: bounds.xMin, y: bounds.yMin, z: bounds.zMin };
    const b100 = { x: bounds.xMax, y: bounds.yMin, z: bounds.zMin };
    const b110 = { x: bounds.xMax, y: bounds.yMax, z: bounds.zMin };
    const b010 = { x: bounds.xMin, y: bounds.yMax, z: bounds.zMin };
    const b001 = { x: bounds.xMin, y: bounds.yMin, z: bounds.zMax };
    const b101 = { x: bounds.xMax, y: bounds.yMin, z: bounds.zMax };
    const b111 = { x: bounds.xMax, y: bounds.yMax, z: bounds.zMax };
    const b011 = { x: bounds.xMin, y: bounds.yMax, z: bounds.zMax };
    frameLb.pushQuadOutline(b000, b100, b110, b010, boxCol);
    frameLb.pushQuadOutline(b001, b101, b111, b011, boxCol);
    frameLb.pushLine(b000, b001, boxCol);
    frameLb.pushLine(b100, b101, boxCol);
    frameLb.pushLine(b110, b111, boxCol);
    frameLb.pushLine(b010, b011, boxCol);

    // Highlighted axis edges along front-facing corner opposite the back walls
    axisLb.pushLine(
      { x: bounds.xMin, y: yOpp, z: walls.zWall },
      { x: bounds.xMax, y: yOpp, z: walls.zWall },
      axX,
    );
    axisLb.pushLine(
      { x: xOpp, y: bounds.yMin, z: walls.zWall },
      { x: xOpp, y: bounds.yMax, z: walls.zWall },
      axY,
    );
    axisLb.pushLine(
      { x: walls.xWall, y: yOpp, z: bounds.zMin },
      { x: walls.xWall, y: yOpp, z: bounds.zMax },
      axZ,
    );

    const yPadDir = yOpp === bounds.yMax ? 1 : -1;
    const xPadDir = xOpp === bounds.xMax ? 1 : -1;
    if (coordSystem === "cartesian") {
      for (
        let x = Math.ceil(bounds.xMin / stepX) * stepX;
        x <= bounds.xMax + 1e-6;
        x += stepX
      ) {
        labels.push({
          text: `${Number(x.toFixed(2))}`,
          world: { x, y: yOpp + yPadDir * labelPad, z: walls.zWall },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }
      for (
        let y = Math.ceil(bounds.yMin / stepY) * stepY;
        y <= bounds.yMax + 1e-6;
        y += stepY
      ) {
        labels.push({
          text: `${Number(y.toFixed(2))}`,
          world: { x: xOpp + xPadDir * labelPad, y, z: walls.zWall },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }
    }
    for (
      let z = Math.ceil(bounds.zMin / stepZ) * stepZ;
      z <= bounds.zMax + 1e-6;
      z += stepZ
    ) {
      labels.push({
        text: `${Number(z.toFixed(2))}`,
        world: {
          x: walls.xWall - xPadDir * labelPad * 0.8,
          y: yOpp + yPadDir * labelPad * 0.5,
          z,
        },
        color: tickCol,
        bg: tickBg,
        fontSizePx: 10,
      });
    }

    labels.push({
      text: "x",
      world: { x: bounds.xMax + labelPad, y: yOpp, z: walls.zWall },
      color: axX,
      bg: tickBg,
      fontSizePx: 12,
    });
    labels.push({
      text: "y",
      world: { x: xOpp, y: bounds.yMax + labelPad, z: walls.zWall },
      color: axY,
      bg: tickBg,
      fontSizePx: 12,
    });
    labels.push({
      text: "z",
      world: {
        x: walls.xWall,
        y: yOpp,
        z: zOpp + (zOpp === bounds.zMax ? labelPad : -labelPad),
      },
      color: axZ,
      bg: tickBg,
      fontSizePx: 12,
    });
  } else {
    // Cross-axis mode: origin-intersecting colored axes + tick marks along active bounds
    axisLb.pushLine(
      { x: bounds.xMin, y: yOriginClamped, z: zOriginClamped },
      { x: bounds.xMax, y: yOriginClamped, z: zOriginClamped },
      axX,
    );
    axisLb.pushLine(
      { x: xOriginClamped, y: bounds.yMin, z: zOriginClamped },
      { x: xOriginClamped, y: bounds.yMax, z: zOriginClamped },
      axY,
    );
    axisLb.pushLine(
      { x: xOriginClamped, y: yOriginClamped, z: bounds.zMin },
      { x: xOriginClamped, y: yOriginClamped, z: bounds.zMax },
      axZ,
    );

    const tickHalf = Math.max(
      0.05,
      Math.min(0.14, Math.max(spanX, spanY) * 0.015),
    );
    if (coordSystem === "cartesian") {
      for (
        let x = Math.ceil(bounds.xMin / stepX) * stepX;
        x <= bounds.xMax + 1e-6;
        x += stepX
      ) {
        if (Math.abs(x) > 1e-6) {
          axisLb.pushLine(
            { x, y: yOriginClamped - tickHalf, z: zOriginClamped },
            { x, y: yOriginClamped + tickHalf, z: zOriginClamped },
            axX,
          );
          labels.push({
            text: `${Number(x.toFixed(2))}`,
            world: { x, y: yOriginClamped, z: zOriginClamped },
            color: tickCol,
            bg: tickBg,
            fontSizePx: 10,
          });
        }
      }
      for (
        let y = Math.ceil(bounds.yMin / stepY) * stepY;
        y <= bounds.yMax + 1e-6;
        y += stepY
      ) {
        if (Math.abs(y) > 1e-6) {
          axisLb.pushLine(
            { x: xOriginClamped - tickHalf, y, z: zOriginClamped },
            { x: xOriginClamped + tickHalf, y, z: zOriginClamped },
            axY,
          );
          labels.push({
            text: `${Number(y.toFixed(2))}`,
            world: { x: xOriginClamped, y, z: zOriginClamped },
            color: tickCol,
            bg: tickBg,
            fontSizePx: 10,
          });
        }
      }
    }
    for (
      let z = Math.ceil(bounds.zMin / stepZ) * stepZ;
      z <= bounds.zMax + 1e-6;
      z += stepZ
    ) {
      if (Math.abs(z) > 1e-6) {
        axisLb.pushLine(
          { x: xOriginClamped - tickHalf, y: yOriginClamped, z },
          { x: xOriginClamped + tickHalf, y: yOriginClamped, z },
          axZ,
        );
        labels.push({
          text: `${Number(z.toFixed(2))}`,
          world: { x: xOriginClamped + labelPad * 0.65, y: yOriginClamped, z },
          color: tickCol,
          bg: tickBg,
          fontSizePx: 10,
        });
      }
    }
    labels.push({
      text: "x",
      world: {
        x: bounds.xMax + labelPad,
        y: yOriginClamped,
        z: zOriginClamped,
      },
      color: axX,
      bg: tickBg,
      fontSizePx: 12,
    });
    labels.push({
      text: "y",
      world: {
        x: xOriginClamped,
        y: bounds.yMax + labelPad,
        z: zOriginClamped,
      },
      color: axY,
      bg: tickBg,
      fontSizePx: 12,
    });
    labels.push({
      text: "z",
      world: {
        x: xOriginClamped,
        y: yOriginClamped,
        z: bounds.zMax + labelPad,
      },
      color: axZ,
      bg: tickBg,
      fontSizePx: 12,
    });
  }

  const gridLines = gridLb.toArray();
  const frameLines = frameLb.toArray();
  const axisLines = axisLb.toArray();
  const lines = new Float32Array(
    gridLines.length + frameLines.length + axisLines.length,
  );
  lines.set(gridLines, 0);
  lines.set(frameLines, gridLines.length);
  lines.set(axisLines, gridLines.length + frameLines.length);

  return { lines, gridLines, frameLines, axisLines, labels };
}

// ============================================================================
// Ray-Triangle & Ray-Segment Picking
// ============================================================================

function rayTriangleIntersect(
  origin: Vec3,
  dir: Vec3,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
): number | null {
  const e1x = bx - ax;
  const e1y = by - ay;
  const e1z = bz - az;
  const e2x = cx - ax;
  const e2y = cy - ay;
  const e2z = cz - az;

  const hx = dir.y * e2z - dir.z * e2y;
  const hy = dir.z * e2x - dir.x * e2z;
  const hz = dir.x * e2y - dir.y * e2x;
  const a = e1x * hx + e1y * hy + e1z * hz;
  if (Math.abs(a) < 1e-8) return null;
  const f = 1 / a;
  const sx = origin.x - ax;
  const sy = origin.y - ay;
  const sz = origin.z - az;
  const u = f * (sx * hx + sy * hy + sz * hz);
  if (u < 0 || u > 1) return null;
  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;
  const v = f * (dir.x * qx + dir.y * qy + dir.z * qz);
  if (v < 0 || u + v > 1) return null;
  const t = f * (e2x * qx + e2y * qy + e2z * qz);
  return t > 1e-4 ? t : null;
}

function raySegmentDistance(
  origin: Vec3,
  dir: Vec3,
  a: Vec3,
  b: Vec3,
): { dist: number; rayT: number; segT: number } {
  const u = v3Sub(b, a);
  const w0 = v3Sub(a, origin);
  const aDot = v3Dot(u, u);
  const bDot = v3Dot(u, dir);
  const cDot = v3Dot(dir, dir);
  const dDot = v3Dot(u, w0);
  const eDot = v3Dot(dir, w0);
  const denom = aDot * cDot - bDot * bDot;
  let segT = 0;
  let rayT = 0;
  if (denom < 1e-8) {
    segT = 0;
    rayT = eDot / Math.max(1e-8, cDot);
  } else {
    segT = (bDot * eDot - cDot * dDot) / denom;
    segT = Math.max(0, Math.min(1, segT));
    rayT = (aDot * eDot - bDot * dDot) / denom;
  }
  if (rayT < 0) rayT = 0;
  const pSeg = v3Add(a, v3Scale(u, segT));
  const pRay = v3Add(origin, v3Scale(dir, rayT));
  return { dist: v3Len(v3Sub(pSeg, pRay)), rayT, segT };
}

export function pickScene3D(
  origin: Vec3,
  dir: Vec3,
  surfaces: PickableSurface[],
  curves: PickableCurve[],
): PickHit3D | null {
  let best: PickHit3D | null = null;

  for (const s of surfaces) {
    const tris = s.tris;
    const meta = s.meta;
    const triCount = tris.length / 9;
    for (let i = 0; i < triCount; i++) {
      const o = i * 9;
      const t = rayTriangleIntersect(
        origin,
        dir,
        tris[o],
        tris[o + 1],
        tris[o + 2],
        tris[o + 3],
        tris[o + 4],
        tris[o + 5],
        tris[o + 6],
        tris[o + 7],
        tris[o + 8],
      );
      if (t !== null && (!best || t < best.distance)) {
        const ax = tris[o];
        const ay = tris[o + 1];
        const az = tris[o + 2];
        const e1 = {
          x: tris[o + 3] - ax,
          y: tris[o + 4] - ay,
          z: tris[o + 5] - az,
        };
        const e2 = {
          x: tris[o + 6] - ax,
          y: tris[o + 7] - ay,
          z: tris[o + 8] - az,
        };
        const normal = v3Normalize(v3Cross(e1, e2));
        const mo = i * 4;
        best = {
          plotId: s.plotId,
          plotName: s.plotName,
          world: v3Add(origin, v3Scale(dir, t)),
          normal,
          value: meta[mo],
          params: { u: meta[mo + 1], v: meta[mo + 2] },
          distance: t,
          clipped: meta[mo + 3] > 0.5,
        };
      }
    }
  }

  for (const c of curves) {
    for (let i = 0; i < c.points.length - 1; i++) {
      const res = raySegmentDistance(origin, dir, c.points[i], c.points[i + 1]);
      if (
        res.dist < 0.2 &&
        res.rayT > 0.05 &&
        (!best || res.rayT < best.distance - 0.15)
      ) {
        const tParam = c.params[i] + (c.params[i + 1] - c.params[i]) * res.segT;
        const pt = v3Add(
          c.points[i],
          v3Scale(v3Sub(c.points[i + 1], c.points[i]), res.segT),
        );
        best = {
          plotId: c.plotId,
          plotName: c.plotName,
          world: pt,
          normal: null,
          value: pt.z,
          params: { t: tParam },
          distance: res.rayT,
        };
      }
    }
  }

  return best;
}

export function intersectRayPlaneZ(
  origin: Vec3,
  dir: Vec3,
  zPlane: number,
): Vec3 | null {
  if (Math.abs(dir.z) < 1e-6) return null;
  const t = (zPlane - origin.z) / dir.z;
  if (t <= 0) return null;
  return v3Add(origin, v3Scale(dir, t));
}

export { SURFACE_VERTEX_FLOATS, LINE_VERTEX_FLOATS };
