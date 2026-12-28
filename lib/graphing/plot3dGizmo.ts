import {
  distancePointToSegment2D,
  projectWorldToScreen,
  v3Add,
  v3Cross,
  v3Dot,
  v3IsFinite,
  v3Len,
  v3Normalize,
  v3Scale,
  v3Sub,
} from "./plot3dMath";
import { LineBufferBuilder, SurfaceMeshBuilder } from "./plot3dGeometry";
import type { Camera3D, GizmoAxisHandle, Vec3 } from "./plot3dTypes";
import type { RGBA } from "./types";

// ============================================================================
// Constants & Palette (Blender-inspired X=Red, Y=Green, Z=Blue)
// ============================================================================

const AXIS_DIRS: Record<"x" | "y" | "z", Vec3> = {
  x: { x: 1, y: 0, z: 0 },
  y: { x: 0, y: 1, z: 0 },
  z: { x: 0, y: 0, z: 1 },
};

const AXIS_COLORS: Record<"x" | "y" | "z", RGBA> = {
  x: [0.92, 0.24, 0.24, 0.96],
  y: [0.16, 0.72, 0.34, 0.96],
  z: [0.22, 0.48, 0.96, 0.96],
};

const AXIS_COLORS_ACTIVE: Record<"x" | "y" | "z", RGBA> = {
  x: [1.0, 0.45, 0.35, 1],
  y: [0.36, 0.92, 0.48, 1],
  z: [0.42, 0.68, 1.0, 1],
};

const PLANE_DEFS: Record<
  "xy" | "xz" | "yz",
  {
    a: "x" | "y" | "z";
    b: "x" | "y" | "z";
    normal: Vec3;
    color: RGBA;
    activeColor: RGBA;
  }
> = {
  xy: {
    a: "x",
    b: "y",
    normal: { x: 0, y: 0, z: 1 },
    color: [0.22, 0.48, 0.96, 0.28],
    activeColor: [0.35, 0.65, 1.0, 0.56],
  },
  xz: {
    a: "x",
    b: "z",
    normal: { x: 0, y: 1, z: 0 },
    color: [0.16, 0.72, 0.34, 0.28],
    activeColor: [0.36, 0.92, 0.48, 0.56],
  },
  yz: {
    a: "y",
    b: "z",
    normal: { x: 1, y: 0, z: 0 },
    color: [0.92, 0.24, 0.24, 0.28],
    activeColor: [1.0, 0.45, 0.35, 0.56],
  },
};

/**
 * Computes a world-space gizmo size that stays roughly constant on screen
 * across both orthographic and perspective projections.
 */
export function computeGizmoScale(
  camera: Camera3D,
  _origin: Vec3,
  viewportHeight: number,
): number {
  const vh = Math.max(200, viewportHeight);
  const orthoSpan = 2 * camera.distance * Math.tan(camera.fovY * 0.5);
  const worldPerPx = orthoSpan / vh;
  const targetPx = 68;
  return Math.max(0.25, Math.min(3.5, targetPx * worldPerPx));
}

export interface GizmoGeometryInfo {
  origin: Vec3;
  scale: number;
  axes: Record<"x" | "y" | "z", { start: Vec3; end: Vec3; dir: Vec3 }>;
  planes: Record<"xy" | "xz" | "yz", [Vec3, Vec3, Vec3, Vec3]>;
}

export function getGizmoHandleGeometry(
  origin: Vec3,
  scale: number,
): GizmoGeometryInfo {
  const axes = {
    x: {
      start: origin,
      end: v3Add(origin, v3Scale(AXIS_DIRS.x, scale)),
      dir: AXIS_DIRS.x,
    },
    y: {
      start: origin,
      end: v3Add(origin, v3Scale(AXIS_DIRS.y, scale)),
      dir: AXIS_DIRS.y,
    },
    z: {
      start: origin,
      end: v3Add(origin, v3Scale(AXIS_DIRS.z, scale)),
      dir: AXIS_DIRS.z,
    },
  };
  const p0 = scale * 0.24;
  const p1 = scale * 0.52;
  const makeQuad = (da: Vec3, db: Vec3): [Vec3, Vec3, Vec3, Vec3] => [
    v3Add(origin, v3Add(v3Scale(da, p0), v3Scale(db, p0))),
    v3Add(origin, v3Add(v3Scale(da, p1), v3Scale(db, p0))),
    v3Add(origin, v3Add(v3Scale(da, p1), v3Scale(db, p1))),
    v3Add(origin, v3Add(v3Scale(da, p0), v3Scale(db, p1))),
  ];
  return {
    origin,
    scale,
    axes,
    planes: {
      xy: makeQuad(AXIS_DIRS.x, AXIS_DIRS.y),
      xz: makeQuad(AXIS_DIRS.x, AXIS_DIRS.z),
      yz: makeQuad(AXIS_DIRS.y, AXIS_DIRS.z),
    },
  };
}

function pointInQuad2D(
  px: number,
  py: number,
  quad: Array<{ x: number; y: number }>,
): boolean {
  let inside = false;
  for (let i = 0, j = quad.length - 1; i < quad.length; j = i++) {
    const xi = quad[i].x;
    const yi = quad[i].y;
    const xj = quad[j].x;
    const yj = quad[j].y;
    const hit =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-18) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/**
 * Picks the highest-priority gizmo handle under the pointer:
 * 1) center free-drag handle, 2) plane translation quads, 3) axis shafts/tips.
 */
export function pickGizmoHandle(
  screenPos: { x: number; y: number },
  origin: Vec3,
  scale: number,
  viewProj: Float32Array,
  width: number,
  height: number,
): GizmoAxisHandle | null {
  const geo = getGizmoHandleGeometry(origin, scale);
  const scOrigin = projectWorldToScreen(origin, viewProj, width, height);
  if (!scOrigin) return null;

  // 1. Center free-move sphere
  if (Math.hypot(screenPos.x - scOrigin.x, screenPos.y - scOrigin.y) < 11) {
    return "free";
  }

  // 2. Plane translation quads
  for (const key of ["xy", "xz", "yz"] as const) {
    const proj = geo.planes[key].map((v) =>
      projectWorldToScreen(v, viewProj, width, height),
    );
    if (proj.every((p): p is NonNullable<typeof p> => p !== null)) {
      if (pointInQuad2D(screenPos.x, screenPos.y, proj)) {
        return key;
      }
    }
  }

  // 3. Axis arrows (shaft + tip)
  let bestAxis: "x" | "y" | "z" | null = null;
  let bestDist = 11;
  for (const key of ["x", "y", "z"] as const) {
    const scEnd = projectWorldToScreen(
      geo.axes[key].end,
      viewProj,
      width,
      height,
    );
    if (!scEnd) continue;
    const d = distancePointToSegment2D(
      screenPos.x,
      screenPos.y,
      scOrigin.x,
      scOrigin.y,
      scEnd.x,
      scEnd.y,
    );
    if (d < bestDist) {
      bestDist = d;
      bestAxis = key;
    }
  }
  return bestAxis;
}

/**
 * Builds 3D mesh & line vertices for the Blender-inspired transform gizmo.
 */
export function buildGizmoMesh3D(
  origin: Vec3,
  scale: number,
  activeHandle: GizmoAxisHandle | null,
  hoveredHandle: GizmoAxisHandle | null,
): {
  lines: Float32Array;
  axisLines: Float32Array;
  translucent: Float32Array;
  centerMarker: {
    world: Vec3;
    radius: number;
    fill: RGBA;
    stroke: RGBA;
    strokeWidth: number;
    shape: 0;
  };
} {
  const geo = getGizmoHandleGeometry(origin, scale);
  const lb = new LineBufferBuilder();
  const ab = new LineBufferBuilder();
  const smb = new SurfaceMeshBuilder();

  const highlighted = activeHandle ?? hoveredHandle;

  // Translucent plane squares
  for (const key of ["xy", "xz", "yz"] as const) {
    const def = PLANE_DEFS[key];
    const isHi = highlighted === key;
    const q = geo.planes[key];
    const fill = isHi ? def.activeColor : def.color;
    smb.pushTriangle(
      q[0],
      q[1],
      q[2],
      def.normal,
      def.normal,
      def.normal,
      fill,
      fill,
      fill,
    );
    smb.pushTriangle(
      q[0],
      q[2],
      q[3],
      def.normal,
      def.normal,
      def.normal,
      fill,
      fill,
      fill,
    );
    const border: RGBA = isHi
      ? [fill[0], fill[1], fill[2], 0.98]
      : [fill[0], fill[1], fill[2], 0.65];
    lb.pushLine(q[0], q[1], border);
    lb.pushLine(q[1], q[2], border);
    lb.pushLine(q[2], q[3], border);
    lb.pushLine(q[3], q[0], border);
  }

  // Axis arrows
  for (const key of ["x", "y", "z"] as const) {
    const ax = geo.axes[key];
    const isHi = highlighted === key;
    const col = isHi ? AXIS_COLORS_ACTIVE[key] : AXIS_COLORS[key];
    ab.pushLine(ax.start, ax.end, col);

    // Arrowhead cone lines (4 crisp fins)
    const ref =
      Math.abs(ax.dir.z) < 0.8 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    const u = v3Normalize(v3Cross(ax.dir, ref));
    const v = v3Normalize(v3Cross(ax.dir, u));
    const headLen = scale * 0.22;
    const headRad = scale * 0.068;
    const base = v3Add(ax.end, v3Scale(ax.dir, -headLen));
    for (const dir of [u, v3Scale(u, -1), v, v3Scale(v, -1)]) {
      ab.pushLine(ax.end, v3Add(base, v3Scale(dir, headRad)), col);
    }

    // Active drag constraint guide rail extending along axis
    if (activeHandle === key) {
      const ext = scale * 10;
      const railCol: RGBA = [col[0], col[1], col[2], 0.42];
      lb.pushLine(
        v3Add(origin, v3Scale(ax.dir, -ext)),
        v3Add(origin, v3Scale(ax.dir, ext)),
        railCol,
      );
    }
  }

  const isFreeHi = highlighted === "free";
  return {
    lines: lb.toArray(),
    axisLines: ab.toArray(),
    translucent: smb.toArrays().translucent,
    centerMarker: {
      world: origin,
      radius: isFreeHi ? 8.5 : 6.5,
      fill: isFreeHi ? [1, 0.92, 0.45, 0.98] : [0.98, 0.98, 1.0, 0.92],
      stroke: isFreeHi ? [0.1, 0.12, 0.18, 1] : [0.15, 0.18, 0.26, 0.9],
      strokeWidth: 2,
      shape: 0,
    },
  };
}

// ============================================================================
// Ray-Constraint Solvers (Axis, Plane, Camera-Aligned Free Drag)
// ============================================================================

/**
 * Finds the point on the line (axisOrigin + s * axisDir) closest to the given ray.
 */
export function dragRayOnAxis(
  rayOrigin: Vec3,
  rayDir: Vec3,
  axisOrigin: Vec3,
  axisDir: Vec3,
): Vec3 | null {
  const u = v3Normalize(axisDir);
  const v = v3Normalize(rayDir);
  const w0 = v3Sub(axisOrigin, rayOrigin);
  const a = v3Dot(u, u);
  const b = v3Dot(u, v);
  const c = v3Dot(v, v);
  const d = v3Dot(u, w0);
  const e = v3Dot(v, w0);
  const denom = a * c - b * b;
  if (Math.abs(denom) < 1e-6) return null;
  const s = (b * e - c * d) / denom;
  if (!Number.isFinite(s)) return null;
  return v3Add(axisOrigin, v3Scale(u, s));
}

/**
 * Intersects a ray with an arbitrary plane (planeOrigin, planeNormal).
 */
export function dragRayOnPlane(
  rayOrigin: Vec3,
  rayDir: Vec3,
  planeOrigin: Vec3,
  planeNormal: Vec3,
): Vec3 | null {
  const n = v3Normalize(planeNormal);
  const denom = v3Dot(rayDir, n);
  if (Math.abs(denom) < 1e-6) return null;
  const t = v3Dot(v3Sub(planeOrigin, rayOrigin), n) / denom;
  if (!Number.isFinite(t) || t < 0) return null;
  return v3Add(rayOrigin, v3Scale(rayDir, t));
}

export function solveGizmoWorldTarget(
  handle: GizmoAxisHandle,
  rayOrigin: Vec3,
  rayDir: Vec3,
  anchorOrigin: Vec3,
  cameraForward: Vec3,
): Vec3 | null {
  if (handle === "x" || handle === "y" || handle === "z") {
    return dragRayOnAxis(rayOrigin, rayDir, anchorOrigin, AXIS_DIRS[handle]);
  }
  if (handle === "xy" || handle === "xz" || handle === "yz") {
    return dragRayOnPlane(
      rayOrigin,
      rayDir,
      anchorOrigin,
      PLANE_DEFS[handle].normal,
    );
  }
  // Free drag on plane parallel to camera viewport passing through anchorOrigin
  return dragRayOnPlane(rayOrigin, rayDir, anchorOrigin, cameraForward);
}

// ============================================================================
// Geometry-Constrained Projections (Curve, Polyline, Parametric Surface)
// ============================================================================

/**
 * Finds the parameter t ∈ [tMin, tMax] minimizing distance from posFn(t) to targetWorld.
 */
export function projectPointOntoCurve3D(
  targetWorld: Vec3,
  posFn: (t: number) => Vec3,
  tMin: number,
  tMax: number,
  samples = 96,
): { t: number; world: Vec3 } | null {
  if (tMax <= tMin) return null;
  const dist2 = (t: number): number => {
    const p = posFn(t);
    if (!v3IsFinite(p)) return Number.POSITIVE_INFINITY;
    const dx = p.x - targetWorld.x;
    const dy = p.y - targetWorld.y;
    const dz = p.z - targetWorld.z;
    return dx * dx + dy * dy + dz * dz;
  };

  let bestT = tMin;
  let bestD = Number.POSITIVE_INFINITY;
  const n = Math.max(24, samples);
  for (let i = 0; i <= n; i++) {
    const t = tMin + (i / n) * (tMax - tMin);
    const d = dist2(t);
    if (d < bestD) {
      bestD = d;
      bestT = t;
    }
  }
  if (!Number.isFinite(bestD)) return null;

  // Golden-section local refinement around bestT
  const step = (tMax - tMin) / n;
  let a = Math.max(tMin, bestT - step);
  let b = Math.min(tMax, bestT + step);
  const phi = 0.6180339887498949;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let fc = dist2(c);
  let fd = dist2(d);
  for (let it = 0; it < 16; it++) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - phi * (b - a);
      fc = dist2(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + phi * (b - a);
      fd = dist2(d);
    }
  }
  const tOut = 0.5 * (a + b);
  const wOut = posFn(tOut);
  if (!v3IsFinite(wOut)) return null;
  return { t: tOut, world: wOut };
}

/**
 * Projects a target world point onto a polyline and returns its normalized arc-length fraction [0, 1].
 */
export function projectPointOntoPolyline3D(
  targetWorld: Vec3,
  vertices: Vec3[],
): { fraction: number; world: Vec3 } | null {
  if (vertices.length < 2) return null;
  const cum: number[] = [0];
  let total = 0;
  for (let i = 0; i < vertices.length - 1; i++) {
    total += v3Len(v3Sub(vertices[i + 1], vertices[i]));
    cum.push(total);
  }
  if (total < 1e-9) return { fraction: 0, world: vertices[0] };

  let bestDist2 = Number.POSITIVE_INFINITY;
  let bestFrac = 0;
  let bestWorld = vertices[0];
  for (let i = 0; i < vertices.length - 1; i++) {
    const a = vertices[i];
    const b = vertices[i + 1];
    const ab = v3Sub(b, a);
    const ab2 = v3Dot(ab, ab);
    const u =
      ab2 > 1e-12
        ? Math.max(0, Math.min(1, v3Dot(v3Sub(targetWorld, a), ab) / ab2))
        : 0;
    const p = v3Add(a, v3Scale(ab, u));
    const d = v3Sub(p, targetWorld);
    const d2 = v3Dot(d, d);
    if (d2 < bestDist2) {
      bestDist2 = d2;
      const segLen = Math.sqrt(ab2);
      bestFrac = (cum[i] + u * segLen) / total;
      bestWorld = p;
    }
  }
  return { fraction: Math.max(0, Math.min(1, bestFrac)), world: bestWorld };
}

/**
 * Locally projects a 3D target point onto a parametric surface r(u, v) using damped Gauss-Newton steps,
 * falling back cleanly to a coarse local grid if near a singular point.
 */
export function projectPointOntoParametricSurface3D(
  targetWorld: Vec3,
  posFn: (u: number, v: number) => Vec3,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  currentU: number,
  currentV: number,
): { u: number; v: number; world: Vec3 } {
  let u = Math.max(uMin, Math.min(uMax, currentU));
  let v = Math.max(vMin, Math.min(vMax, currentV));
  const hu = Math.max(1e-4, (uMax - uMin) * 5e-4);
  const hv = Math.max(1e-4, (vMax - vMin) * 5e-4);

  for (let it = 0; it < 6; it++) {
    const p = posFn(u, v);
    const pu = posFn(u + hu, v);
    const pv = posFn(u, v + hv);
    if (![p, pu, pv].every(v3IsFinite)) break;
    const ru = v3Scale(v3Sub(pu, p), 1 / hu);
    const rv = v3Scale(v3Sub(pv, p), 1 / hv);
    const err = v3Sub(targetWorld, p);
    const g11 = v3Dot(ru, ru) + 1e-6;
    const g12 = v3Dot(ru, rv);
    const g22 = v3Dot(rv, rv) + 1e-6;
    const det = g11 * g22 - g12 * g12;
    if (Math.abs(det) < 1e-8) break;
    const r1 = v3Dot(ru, err);
    const r2 = v3Dot(rv, err);
    let du = (g22 * r1 - g12 * r2) / det;
    let dv = (-g12 * r1 + g11 * r2) / det;
    const maxDU = (uMax - uMin) * 0.25;
    const maxDV = (vMax - vMin) * 0.25;
    if (Math.abs(du) > maxDU) du = Math.sign(du) * maxDU;
    if (Math.abs(dv) > maxDV) dv = Math.sign(dv) * maxDV;
    u = Math.max(uMin, Math.min(uMax, u + du));
    v = Math.max(vMin, Math.min(vMax, v + dv));
    if (Math.hypot(du, dv) < 1e-4) break;
  }

  const world = posFn(u, v);
  return { u, v, world: v3IsFinite(world) ? world : targetWorld };
}
