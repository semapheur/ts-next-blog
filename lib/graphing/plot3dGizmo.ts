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
import {
  LineBufferBuilder,
  selectBackWalls3D,
  SurfaceMeshBuilder,
} from "./plot3dGeometry";
import type {
  Bounds3D,
  Camera3D,
  GizmoAxisHandle,
  GizmoConfig3D,
  Vec3,
} from "./plot3dTypes";
import type { RGBA } from "./types";

// ============================================================================
// Constants & Palette (Blender-inspired X=Red, Y=Green, Z=Blue)
// ============================================================================

const AXIS_DIRS: Record<"x" | "y" | "z", Vec3> = {
  x: { x: 1, y: 0, z: 0 },
  y: { x: 0, y: 1, z: 0 },
  z: { x: 0, y: 0, z: 1 },
};

const AXIS_COLORS: Record<"x" | "y" | "z" | "u" | "v", RGBA> = {
  x: [0.92, 0.24, 0.24, 0.96],
  y: [0.16, 0.72, 0.34, 0.96],
  z: [0.22, 0.48, 0.96, 0.96],
  u: [0.92, 0.24, 0.24, 0.96],
  v: [0.16, 0.72, 0.34, 0.96],
};

const AXIS_COLORS_ACTIVE: Record<"x" | "y" | "z" | "u" | "v", RGBA> = {
  x: [1.0, 0.45, 0.35, 1],
  y: [0.36, 0.92, 0.48, 1],
  z: [0.42, 0.68, 1.0, 1],
  u: [1.0, 0.45, 0.35, 1],
  v: [0.36, 0.92, 0.48, 1],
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

function getActiveAxisHandles(
  origin: Vec3,
  scale: number,
  config?: GizmoConfig3D,
): Array<{
  key: "x" | "y" | "z" | "u" | "v";
  start: Vec3;
  end: Vec3;
  dir: Vec3;
}> {
  if (config?.mode === "surfaceXY") {
    return [
      {
        key: "x",
        start: origin,
        end: v3Add(origin, v3Scale(AXIS_DIRS.x, scale)),
        dir: AXIS_DIRS.x,
      },
      {
        key: "y",
        start: origin,
        end: v3Add(origin, v3Scale(AXIS_DIRS.y, scale)),
        dir: AXIS_DIRS.y,
      },
    ];
  }
  if (config?.mode === "parametricUV") {
    const out: Array<{ key: "u" | "v"; start: Vec3; end: Vec3; dir: Vec3 }> =
      [];
    const lenU = v3Len(config.dirU);
    if (Number.isFinite(lenU) && lenU > 1e-8) {
      const du = v3Scale(config.dirU, 1 / lenU);
      out.push({
        key: "u",
        start: origin,
        end: v3Add(origin, v3Scale(du, scale)),
        dir: du,
      });
    }
    const lenV = v3Len(config.dirV);
    if (Number.isFinite(lenV) && lenV > 1e-8) {
      const dv = v3Scale(config.dirV, 1 / lenV);
      out.push({
        key: "v",
        start: origin,
        end: v3Add(origin, v3Scale(dv, scale)),
        dir: dv,
      });
    }
    return out;
  }
  return [
    {
      key: "x",
      start: origin,
      end: v3Add(origin, v3Scale(AXIS_DIRS.x, scale)),
      dir: AXIS_DIRS.x,
    },
    {
      key: "y",
      start: origin,
      end: v3Add(origin, v3Scale(AXIS_DIRS.y, scale)),
      dir: AXIS_DIRS.y,
    },
    {
      key: "z",
      start: origin,
      end: v3Add(origin, v3Scale(AXIS_DIRS.z, scale)),
      dir: AXIS_DIRS.z,
    },
  ];
}

/**
 * Picks the highest-priority gizmo handle under the pointer:
 * - For `surfaceXY`: only `x` / `y` axis arrows.
 * - For `parametricUV`: only `u` / `v` local tangent axis arrows.
 * - For `full` (default): 1) center free-drag handle, 2) plane quads, 3) xyz axis arrows.
 */
export function pickGizmoHandle(
  screenPos: { x: number; y: number },
  origin: Vec3,
  scale: number,
  viewProj: Float32Array,
  width: number,
  height: number,
  config?: GizmoConfig3D,
): GizmoAxisHandle | null {
  const scOrigin = projectWorldToScreen(origin, viewProj, width, height);
  if (!scOrigin) return null;

  const isRestricted =
    config?.mode === "surfaceXY" || config?.mode === "parametricUV";

  if (isRestricted) {
    // Let the inspection point marker itself remain directly draggable at the exact center
    if (Math.hypot(screenPos.x - scOrigin.x, screenPos.y - scOrigin.y) < 10) {
      return null;
    }
  } else {
    const geo = getGizmoHandleGeometry(origin, scale);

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
  }

  // 3. Axis arrows (shaft + tip)
  const axes = getActiveAxisHandles(origin, scale, config);
  let bestAxis: "x" | "y" | "z" | "u" | "v" | null = null;
  let bestDist = 11;
  for (const ax of axes) {
    const scEnd = projectWorldToScreen(ax.end, viewProj, width, height);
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
      bestAxis = ax.key;
    }
  }
  return bestAxis;
}

/**
 * Builds 3D mesh & line vertices for the Blender-inspired transform gizmo.
 * Restricted modes (`surfaceXY` and `parametricUV`) show only the two translation
 * axis handles without plane quads, z arrow, or overlapping center sphere.
 */
export function buildGizmoMesh3D(
  origin: Vec3,
  scale: number,
  activeHandle: GizmoAxisHandle | null,
  hoveredHandle: GizmoAxisHandle | null,
  config?: GizmoConfig3D,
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
  } | null;
} {
  const isRestricted =
    config?.mode === "surfaceXY" || config?.mode === "parametricUV";
  const lb = new LineBufferBuilder();
  const ab = new LineBufferBuilder();
  const smb = new SurfaceMeshBuilder();

  const highlighted = activeHandle ?? hoveredHandle;

  if (!isRestricted) {
    const geo = getGizmoHandleGeometry(origin, scale);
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
  }

  // Axis arrows
  const axes = getActiveAxisHandles(origin, scale, config);
  for (const ax of axes) {
    const isHi = highlighted === ax.key;
    const col = isHi ? AXIS_COLORS_ACTIVE[ax.key] : AXIS_COLORS[ax.key];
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
    if (activeHandle === ax.key) {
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
    centerMarker: isRestricted
      ? null
      : {
          world: origin,
          radius: isFreeHi ? 8.5 : 6.5,
          fill: isFreeHi ? [1, 0.92, 0.45, 0.98] : [0.98, 0.98, 1.0, 0.92],
          stroke: isFreeHi ? [0.1, 0.12, 0.18, 1] : [0.15, 0.18, 0.26, 0.9],
          strokeWidth: 2,
          shape: 0,
        },
  };
}

function convexHull2D(
  points: Array<{ x: number; y: number }>,
): Array<{ x: number; y: number }> {
  if (points.length <= 2) return points.slice();
  const sorted = points
    .slice()
    .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  const cross = (
    o: { x: number; y: number },
    a: { x: number; y: number },
    b: { x: number; y: number },
  ) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Array<{ x: number; y: number }> = [];
  for (const p of sorted) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0
    ) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Array<{ x: number; y: number }> = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0
    ) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Returns true when `screenPos` is inside (or within `paddingPx` of) the
 * projected convex hull enclosing the active gizmo's origin, arrows, and
 * plane translation quads.
 */
export function isPointerInGizmoArea(
  screenPos: { x: number; y: number },
  origin: Vec3,
  scale: number,
  viewProj: Float32Array,
  width: number,
  height: number,
  config?: GizmoConfig3D,
  paddingPx = 18,
): boolean {
  const scOrigin = projectWorldToScreen(origin, viewProj, width, height);
  if (!scOrigin) return false;

  const pts: Array<{ x: number; y: number }> = [scOrigin];
  const axes = getActiveAxisHandles(origin, scale, config);
  for (const ax of axes) {
    const scEnd = projectWorldToScreen(ax.end, viewProj, width, height);
    if (scEnd) pts.push(scEnd);
  }

  const isRestricted =
    config?.mode === "surfaceXY" || config?.mode === "parametricUV";
  if (!isRestricted) {
    const geo = getGizmoHandleGeometry(origin, scale);
    for (const key of ["xy", "xz", "yz"] as const) {
      for (const v of geo.planes[key]) {
        const sc = projectWorldToScreen(v, viewProj, width, height);
        if (sc) pts.push(sc);
      }
    }
  }

  if (pts.length === 1) {
    return (
      Math.hypot(screenPos.x - scOrigin.x, screenPos.y - scOrigin.y) <=
      paddingPx
    );
  }
  if (pts.length === 2) {
    return (
      distancePointToSegment2D(
        screenPos.x,
        screenPos.y,
        pts[0].x,
        pts[0].y,
        pts[1].x,
        pts[1].y,
      ) <= paddingPx
    );
  }

  const hull = convexHull2D(pts);
  if (hull.length === 1) {
    return (
      Math.hypot(screenPos.x - hull[0].x, screenPos.y - hull[0].y) <= paddingPx
    );
  }
  if (hull.length === 2) {
    return (
      distancePointToSegment2D(
        screenPos.x,
        screenPos.y,
        hull[0].x,
        hull[0].y,
        hull[1].x,
        hull[1].y,
      ) <= paddingPx
    );
  }
  if (pointInQuad2D(screenPos.x, screenPos.y, hull)) {
    return true;
  }
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    if (
      distancePointToSegment2D(screenPos.x, screenPos.y, a.x, a.y, b.x, b.y) <=
      paddingPx
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Builds projection guide lines (dashed) and crisp crosshair markers (solid ticks + dots)
 * on the three visible back coordinate planes (xy, xz, yz) for a moving 3D point.
 */
export function buildPointPlaneCrosshairs3D(
  point: Vec3,
  bounds: Bounds3D,
  eye: Vec3,
  scale: number,
): {
  guideLines: Float32Array;
  crosshairLines: Float32Array;
  markers: Array<{
    world: Vec3;
    radius: number;
    fill: RGBA;
    stroke: RGBA;
    strokeWidth: number;
    shape: 0;
  }>;
} {
  const empty = {
    guideLines: new Float32Array(0),
    crosshairLines: new Float32Array(0),
    markers: [] as Array<{
      world: Vec3;
      radius: number;
      fill: RGBA;
      stroke: RGBA;
      strokeWidth: number;
      shape: 0;
    }>,
  };
  if (
    !v3IsFinite(point) ||
    !Number.isFinite(bounds.xMin) ||
    !Number.isFinite(bounds.xMax) ||
    !Number.isFinite(bounds.yMin) ||
    !Number.isFinite(bounds.yMax) ||
    !Number.isFinite(bounds.zMin) ||
    !Number.isFinite(bounds.zMax) ||
    bounds.xMax < bounds.xMin ||
    bounds.yMax < bounds.yMin ||
    bounds.zMax < bounds.zMin
  ) {
    return empty;
  }

  const walls = selectBackWalls3D(bounds, eye);
  const clamp = (v: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, v));
  const px = clamp(point.x, bounds.xMin, bounds.xMax);
  const py = clamp(point.y, bounds.yMin, bounds.yMax);
  const pz = clamp(point.z, bounds.zMin, bounds.zMax);

  const xyProj: Vec3 = { x: px, y: py, z: walls.zWall };
  const xzProj: Vec3 = { x: px, y: walls.yWall, z: pz };
  const yzProj: Vec3 = { x: walls.xWall, y: py, z: pz };

  const cXY: RGBA = [0.22, 0.48, 0.96, 0.94];
  const cXZ: RGBA = [0.06, 0.67, 0.45, 0.94];
  const cYZ: RGBA = [0.88, 0.24, 0.26, 0.94];
  const gXY: RGBA = [0.22, 0.48, 0.96, 0.56];
  const gXZ: RGBA = [0.06, 0.67, 0.45, 0.56];
  const gYZ: RGBA = [0.88, 0.24, 0.26, 0.56];

  const guides = new LineBufferBuilder();
  const crosshairs = new LineBufferBuilder();

  // Dashed drop lines from the moving point to each plane projection
  guides.pushLine(point, xyProj, cXY);
  guides.pushLine(point, xzProj, cXZ);
  guides.pushLine(point, yzProj, cYZ);

  // Subtle dashed wall reference lines spanning each coordinate plane through the projection
  if (bounds.xMax > bounds.xMin) {
    guides.pushLine(
      { x: bounds.xMin, y: py, z: walls.zWall },
      { x: bounds.xMax, y: py, z: walls.zWall },
      gXY,
    );
    guides.pushLine(
      { x: bounds.xMin, y: walls.yWall, z: pz },
      { x: bounds.xMax, y: walls.yWall, z: pz },
      gXZ,
    );
  }
  if (bounds.yMax > bounds.yMin) {
    guides.pushLine(
      { x: px, y: bounds.yMin, z: walls.zWall },
      { x: px, y: bounds.yMax, z: walls.zWall },
      gXY,
    );
    guides.pushLine(
      { x: walls.xWall, y: bounds.yMin, z: pz },
      { x: walls.xWall, y: bounds.yMax, z: pz },
      gYZ,
    );
  }
  if (bounds.zMax > bounds.zMin) {
    guides.pushLine(
      { x: px, y: walls.yWall, z: bounds.zMin },
      { x: px, y: walls.yWall, z: bounds.zMax },
      gXZ,
    );
    guides.pushLine(
      { x: walls.xWall, y: py, z: bounds.zMin },
      { x: walls.xWall, y: py, z: bounds.zMax },
      gYZ,
    );
  }

  // Crisp solid '+' crosshair ticks centered on each plane projection
  const arm = Math.max(0.08, scale * 0.24);
  const xLo = clamp(px - arm, bounds.xMin, bounds.xMax);
  const xHi = clamp(px + arm, bounds.xMin, bounds.xMax);
  const yLo = clamp(py - arm, bounds.yMin, bounds.yMax);
  const yHi = clamp(py + arm, bounds.yMin, bounds.yMax);
  const zLo = clamp(pz - arm, bounds.zMin, bounds.zMax);
  const zHi = clamp(pz + arm, bounds.zMin, bounds.zMax);

  // XY plane crosshair (z = zWall)
  if (xHi > xLo) {
    crosshairs.pushLine(
      { x: xLo, y: py, z: walls.zWall },
      { x: xHi, y: py, z: walls.zWall },
      cXY,
    );
  }
  if (yHi > yLo) {
    crosshairs.pushLine(
      { x: px, y: yLo, z: walls.zWall },
      { x: px, y: yHi, z: walls.zWall },
      cXY,
    );
  }

  // XZ plane crosshair (y = yWall)
  if (xHi > xLo) {
    crosshairs.pushLine(
      { x: xLo, y: walls.yWall, z: pz },
      { x: xHi, y: walls.yWall, z: pz },
      cXZ,
    );
  }
  if (zHi > zLo) {
    crosshairs.pushLine(
      { x: px, y: walls.yWall, z: zLo },
      { x: px, y: walls.yWall, z: zHi },
      cXZ,
    );
  }

  // YZ plane crosshair (x = xWall)
  if (yHi > yLo) {
    crosshairs.pushLine(
      { x: walls.xWall, y: yLo, z: pz },
      { x: walls.xWall, y: yHi, z: pz },
      cYZ,
    );
  }
  if (zHi > zLo) {
    crosshairs.pushLine(
      { x: walls.xWall, y: py, z: zLo },
      { x: walls.xWall, y: py, z: zHi },
      cYZ,
    );
  }

  const dotStroke: RGBA = [0.08, 0.08, 0.1, 0.9];
  return {
    guideLines: guides.toArray(),
    crosshairLines: crosshairs.toArray(),
    markers: [
      {
        world: xyProj,
        radius: 3.8,
        fill: cXY,
        stroke: dotStroke,
        strokeWidth: 1.2,
        shape: 0,
      },
      {
        world: xzProj,
        radius: 3.8,
        fill: cXZ,
        stroke: dotStroke,
        strokeWidth: 1.2,
        shape: 0,
      },
      {
        world: yzProj,
        radius: 3.8,
        fill: cYZ,
        stroke: dotStroke,
        strokeWidth: 1.2,
        shape: 0,
      },
    ],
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
  config?: GizmoConfig3D,
): Vec3 | null {
  if (handle === "x" || handle === "y" || handle === "z") {
    return dragRayOnAxis(rayOrigin, rayDir, anchorOrigin, AXIS_DIRS[handle]);
  }
  if ((handle === "u" || handle === "v") && config?.mode === "parametricUV") {
    const dir = handle === "u" ? config.dirU : config.dirV;
    if (v3Len(dir) < 1e-8) return null;
    return dragRayOnAxis(rayOrigin, rayDir, anchorOrigin, dir);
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

/**
 * Constrains dragging of a parametric surface inspection point to a single parameter
 * (`"u"` or `"v"`), holding the orthogonal parameter strictly fixed and continuously
 * evaluating `posFn(u, v)` along that isoparametric curve.
 */
export function solveParametricAxisDrag1D(
  axis: "u" | "v",
  targetWorld: Vec3,
  anchorOrigin: Vec3,
  anchorU: number,
  anchorV: number,
  anchorTangent: Vec3,
  posFn: (u: number, v: number) => Vec3,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
): { u: number; v: number; world: Vec3 } {
  const isU = axis === "u";
  const pMin = isU ? uMin : vMin;
  const pMax = isU ? uMax : vMax;
  const pAnchor = Math.max(pMin, Math.min(pMax, isU ? anchorU : anchorV));
  const span = Math.max(1e-6, pMax - pMin);
  const clampP = (p: number) => Math.max(pMin, Math.min(pMax, p));
  const evalP = (p: number): Vec3 =>
    isU ? posFn(p, anchorV) : posFn(anchorU, p);

  // Initial parameter estimate by projecting world displacement onto the anchored tangent vector
  let p = pAnchor;
  const tanLen = v3Len(anchorTangent);
  if (Number.isFinite(tanLen) && tanLen > 1e-8) {
    const unitDir = v3Scale(anchorTangent, 1 / tanLen);
    const s = v3Dot(v3Sub(targetWorld, anchorOrigin), unitDir);
    if (Number.isFinite(s)) {
      p = clampP(pAnchor + s / tanLen);
    }
  }

  // Refine along the fixed-parameter curve with damped 1D Gauss-Newton steps
  const h = Math.max(1e-5, span * 5e-4);
  const maxStep = span * 0.35;
  const dist2 = (q: Vec3) => {
    const d = v3Sub(q, targetWorld);
    return v3Dot(d, d);
  };

  for (let it = 0; it < 6; it++) {
    const cur = evalP(p);
    const plus = evalP(clampP(p + h));
    const minus = evalP(clampP(p - h));
    if (![cur, plus, minus].every(v3IsFinite)) break;
    const dpNum = clampP(p + h) - clampP(p - h);
    if (Math.abs(dpNum) < 1e-10) break;
    const deriv = v3Scale(v3Sub(plus, minus), 1 / dpNum);
    const denom = v3Dot(deriv, deriv);
    if (!Number.isFinite(denom) || denom < 1e-10) break;
    let dp = v3Dot(deriv, v3Sub(targetWorld, cur)) / denom;
    if (!Number.isFinite(dp)) break;
    if (Math.abs(dp) > maxStep) dp = Math.sign(dp) * maxStep;
    const curD2 = dist2(cur);
    let accepted = false;
    let alpha = 1;
    for (let ls = 0; ls < 4; ls++) {
      const cand = clampP(p + alpha * dp);
      const candW = evalP(cand);
      if (v3IsFinite(candW) && dist2(candW) <= curD2 + 1e-12) {
        p = cand;
        accepted = true;
        break;
      }
      alpha *= 0.5;
    }
    if (!accepted || Math.abs(dp * alpha) < 1e-4 * span) break;
  }

  const world = evalP(p);
  const safeWorld = v3IsFinite(world) ? world : anchorOrigin;
  return isU
    ? { u: p, v: anchorV, world: safeWorld }
    : { u: anchorU, v: p, world: safeWorld };
}

/**
 * Evaluates local surface position and partial derivative tangent vectors
 * ∂r/∂u and ∂r/∂v at (u, v), using central differences inside the domain
 * and one-sided differences cleanly at domain boundaries.
 */
export function evaluateSurfaceTangents3D(
  posFn: (u: number, v: number) => Vec3,
  u: number,
  v: number,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
): { world: Vec3; tangentU: Vec3; tangentV: Vec3 } | null {
  const uSpan = Math.max(1e-6, uMax - uMin);
  const vSpan = Math.max(1e-6, vMax - vMin);
  const cu = Math.max(uMin, Math.min(uMax, u));
  const cv = Math.max(vMin, Math.min(vMax, v));
  const world = posFn(cu, cv);
  if (!v3IsFinite(world)) return null;

  const hu = Math.max(1e-5, uSpan * 5e-4);
  const hv = Math.max(1e-5, vSpan * 5e-4);

  const uPlus = Math.min(uMax, cu + hu);
  const uMinus = Math.max(uMin, cu - hu);
  const du = uPlus - uMinus;
  if (du < 1e-10) return null;
  const pUp = posFn(uPlus, cv);
  const pUm = posFn(uMinus, cv);
  if (!v3IsFinite(pUp) || !v3IsFinite(pUm)) return null;
  const tangentU = v3Scale(v3Sub(pUp, pUm), 1 / du);

  const vPlus = Math.min(vMax, cv + hv);
  const vMinus = Math.max(vMin, cv - hv);
  const dv = vPlus - vMinus;
  if (dv < 1e-10) return null;
  const pVp = posFn(cu, vPlus);
  const pVm = posFn(cu, vMinus);
  if (!v3IsFinite(pVp) || !v3IsFinite(pVm)) return null;
  const tangentV = v3Scale(v3Sub(pVp, pVm), 1 / dv);

  if (!v3IsFinite(tangentU) || !v3IsFinite(tangentV)) return null;
  return { world, tangentU, tangentV };
}

/**
 * Advances a parametric surface inspection point incrementally along a single coordinate
 * curve (`"u"` or `"v"`) using continuously recomputed local tangent directions and
 * screen-space Jacobian projection with RK2 substeps. Keeps the orthogonal parameter
 * strictly fixed and smoothly tracks curved surfaces past 90°/180° without reversals or jumps.
 */
export function stepParametricAxisDragContinuous(options: {
  axis: "u" | "v";
  prevScreen: { x: number; y: number };
  currScreen: { x: number; y: number };
  currentU: number;
  currentV: number;
  posFn: (u: number, v: number) => Vec3;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  viewProj: Float32Array;
  viewportWidth: number;
  viewportHeight: number;
}): {
  u: number;
  v: number;
  world: Vec3;
  tangentU: Vec3;
  tangentV: Vec3;
} | null {
  const {
    axis,
    prevScreen,
    currScreen,
    currentU,
    currentV,
    posFn,
    uMin,
    uMax,
    vMin,
    vMax,
    viewProj,
    viewportWidth,
    viewportHeight,
  } = options;

  const isU = axis === "u";
  const pMin = isU ? uMin : vMin;
  const pMax = isU ? uMax : vMax;
  const span = Math.max(1e-6, pMax - pMin);
  const clampP = (p: number) => Math.max(pMin, Math.min(pMax, p));
  const fixedParam = isU ? currentV : currentU;
  let p = clampP(isU ? currentU : currentV);

  const evalAt = (param: number) =>
    isU
      ? evaluateSurfaceTangents3D(
          posFn,
          param,
          fixedParam,
          uMin,
          uMax,
          vMin,
          vMax,
        )
      : evaluateSurfaceTangents3D(
          posFn,
          fixedParam,
          param,
          uMin,
          uMax,
          vMin,
          vMax,
        );

  const dx = currScreen.x - prevScreen.x;
  const dy = currScreen.y - prevScreen.y;
  const pxDist = Math.hypot(dx, dy);

  if (pxDist > 1e-4) {
    const steps = Math.max(1, Math.min(16, Math.ceil(pxDist / 6)));
    const stepDx = dx / steps;
    const stepDy = dy / steps;
    const maxDpPerSubstep = span * 0.08;

    for (let i = 0; i < steps; i++) {
      const local = evalAt(p);
      if (!local) break;
      const tVec = isU ? local.tangentU : local.tangentV;
      const tanLen = v3Len(tVec);
      if (!Number.isFinite(tanLen) || tanLen < 1e-7) break;
      const unitT = v3Scale(tVec, 1 / tanLen);

      const epsWorld = Math.max(1e-3, Math.min(0.25, tanLen * span * 0.01));
      const sc0 = projectWorldToScreen(
        local.world,
        viewProj,
        viewportWidth,
        viewportHeight,
      );
      const sc1 = projectWorldToScreen(
        v3Add(local.world, v3Scale(unitT, epsWorld)),
        viewProj,
        viewportWidth,
        viewportHeight,
      );
      if (!sc0 || !sc1) break;

      // Screen-space velocity (px per world unit along the current local tangent)
      const vx = (sc1.x - sc0.x) / epsWorld;
      const vy = (sc1.y - sc0.y) / epsWorld;
      const vLen2 = vx * vx + vy * vy;
      if (!Number.isFinite(vLen2) || vLen2 < 1e-6) break;

      // Soft floor avoids wild spikes when a tangent points nearly straight at the camera
      const safeDenom = Math.max(vLen2, 4);
      const ds = (stepDx * vx + stepDy * vy) / safeDenom;
      if (!Number.isFinite(ds) || Math.abs(ds) < 1e-9) continue;

      let dp = ds / tanLen;
      if (Math.abs(dp) > maxDpPerSubstep) {
        dp = Math.sign(dp) * maxDpPerSubstep;
      }

      // RK2 midpoint refinement so fast drags hug high curvature accurately
      const pMid = clampP(p + 0.5 * dp);
      const midLocal = evalAt(pMid);
      if (midLocal) {
        const tMid = isU ? midLocal.tangentU : midLocal.tangentV;
        const midLen = v3Len(tMid);
        if (Number.isFinite(midLen) && midLen > 1e-7 && v3Dot(tMid, tVec) > 0) {
          let dpMid = ds / midLen;
          if (Math.abs(dpMid) > maxDpPerSubstep) {
            dpMid = Math.sign(dpMid) * maxDpPerSubstep;
          }
          dp = dpMid;
        }
      }

      const nextP = clampP(p + dp);
      if (nextP === p) break;
      p = nextP;
    }
  }

  const finalEval = evalAt(p);
  if (!finalEval) return null;
  return isU
    ? { u: p, v: fixedParam, ...finalEval }
    : { u: fixedParam, v: p, ...finalEval };
}
