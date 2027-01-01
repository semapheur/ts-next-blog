import { compile, type EvalFunction } from "mathjs";
import type { AngleUnit, RGBA } from "./types";
import { getRampDef, makeRamp, rampCss } from "./ramp";
import type {
  AxisLayout3D,
  Bounds3D,
  Camera3D,
  CoordSystem3D,
  SurfaceColormap3D,
  Vec3,
} from "./plot3dTypes";

// ============================================================================
// Vector & Matrix Math (Right-Handed Z-Up, Column-Major Mat4 for WebGPU/WebGL2)
// ============================================================================

export function v3Add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function v3Sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function v3Scale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

export function v3Dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function v3Cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function v3Len(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z);
}

export function v3Normalize(a: Vec3): Vec3 {
  const len = Math.hypot(a.x, a.y, a.z);
  if (!Number.isFinite(len) || len < 1e-12) return { x: 0, y: 0, z: 1 };
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

export function v3IsFinite(a: Vec3): boolean {
  return Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z);
}

export function mat4Mul(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += a[k * 4 + row] * b[col * 4 + k];
      }
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

export function mat4LookAt(eye: Vec3, target: Vec3, up: Vec3): Float32Array {
  const f = v3Normalize(v3Sub(target, eye));
  let s = v3Cross(f, up);
  if (v3Len(s) < 1e-6) {
    s = v3Cross(f, { x: 0, y: 1, z: 0 });
  }
  s = v3Normalize(s);
  const u = v3Cross(s, f);

  const out = new Float32Array(16);
  out[0] = s.x;
  out[1] = u.x;
  out[2] = -f.x;
  out[3] = 0;

  out[4] = s.y;
  out[5] = u.y;
  out[6] = -f.y;
  out[7] = 0;

  out[8] = s.z;
  out[9] = u.z;
  out[10] = -f.z;
  out[11] = 0;

  out[12] = -v3Dot(s, eye);
  out[13] = -v3Dot(u, eye);
  out[14] = v3Dot(f, eye);
  out[15] = 1;
  return out;
}

/**
 * Perspective matrix mapping Z to [0, 1] (WebGPU NDC) when zeroToOne=true,
 * or [-1, 1] (OpenGL/WebGL2 NDC) when zeroToOne=false.
 */
export function mat4Perspective(
  fovY: number,
  aspect: number,
  near: number,
  far: number,
  zeroToOne: boolean,
): Float32Array {
  const f = 1 / Math.tan(fovY * 0.5);
  const out = new Float32Array(16);
  out[0] = f / Math.max(0.05, aspect);
  out[5] = f;
  out[11] = -1;
  if (zeroToOne) {
    out[10] = far / (near - far);
    out[14] = (far * near) / (near - far);
  } else {
    out[10] = (far + near) / (near - far);
    out[14] = (2 * far * near) / (near - far);
  }
  return out;
}

/**
 * Orthographic projection matrix mapping Z to [0, 1] (WebGPU NDC) when zeroToOne=true,
 * or [-1, 1] (OpenGL/WebGL2 NDC) when zeroToOne=false.
 */
export function mat4Ortho(
  left: number,
  right: number,
  bottom: number,
  top: number,
  near: number,
  far: number,
  zeroToOne: boolean,
): Float32Array {
  const out = new Float32Array(16);
  const rl = right - left;
  const tb = top - bottom;
  const fn = far - near;
  out[0] = 2 / (Math.abs(rl) < 1e-6 ? 1 : rl);
  out[5] = 2 / (Math.abs(tb) < 1e-6 ? 1 : tb);
  out[12] = -(right + left) / (Math.abs(rl) < 1e-6 ? 1 : rl);
  out[13] = -(top + bottom) / (Math.abs(tb) < 1e-6 ? 1 : tb);
  out[15] = 1;
  if (zeroToOne) {
    out[10] = -1 / (Math.abs(fn) < 1e-6 ? 1 : fn);
    out[14] = -near / (Math.abs(fn) < 1e-6 ? 1 : fn);
  } else {
    out[10] = -2 / (Math.abs(fn) < 1e-6 ? 1 : fn);
    out[14] = -(far + near) / (Math.abs(fn) < 1e-6 ? 1 : fn);
  }
  return out;
}

export function getCameraBasis(camera: Camera3D): {
  eye: Vec3;
  forward: Vec3;
  right: Vec3;
  up: Vec3;
} {
  const el = Math.max(
    -Math.PI * 0.495,
    Math.min(Math.PI * 0.495, camera.elevation),
  );
  const cosEl = Math.cos(el);
  const eye: Vec3 = {
    x: camera.target.x + camera.distance * cosEl * Math.cos(camera.azimuth),
    y: camera.target.y + camera.distance * cosEl * Math.sin(camera.azimuth),
    z: camera.target.z + camera.distance * Math.sin(el),
  };
  const forward = v3Normalize(v3Sub(camera.target, eye));
  const worldUp: Vec3 = { x: 0, y: 0, z: 1 };
  let right = v3Cross(forward, worldUp);
  if (v3Len(right) < 1e-6) {
    right = {
      x: Math.cos(camera.azimuth + Math.PI * 0.5),
      y: Math.sin(camera.azimuth + Math.PI * 0.5),
      z: 0,
    };
  } else {
    right = v3Normalize(right);
  }
  const up = v3Normalize(v3Cross(right, forward));
  return { eye, forward, right, up };
}

export function getCameraAxisScale(camera: Camera3D): {
  sx: number;
  sy: number;
  sz: number;
  isScaled: boolean;
} {
  const s = camera.axisScale;
  if (!s) return { sx: 1, sy: 1, sz: 1, isScaled: false };
  const sx = Math.max(0.12, Math.min(12, s.x));
  const sy = Math.max(0.12, Math.min(12, s.y));
  const sz = Math.max(0.12, Math.min(12, s.z));
  const isScaled =
    Math.abs(sx - 1) > 1e-6 ||
    Math.abs(sy - 1) > 1e-6 ||
    Math.abs(sz - 1) > 1e-6;
  return { sx, sy, sz, isScaled };
}

export function getViewProjectionMatrix(
  camera: Camera3D,
  width: number,
  height: number,
  zeroToOne: boolean,
  bounds?: Bounds3D,
): {
  view: Float32Array;
  proj: Float32Array;
  viewProj: Float32Array;
  eye: Vec3;
  near: number;
  far: number;
} {
  const { eye: eyeDisp, up } = getCameraBasis(camera);
  const { sx, sy, sz, isScaled } = getCameraAxisScale(camera);
  const aspect = Math.max(0.05, width / Math.max(1, height));
  let near = Math.max(0.05, camera.distance * 0.03);
  let far = Math.max(near + 20, camera.distance * 6);
  const projMode = camera.projection ?? "orthographic";
  let safeRadiusForOrtho = Math.max(8, camera.distance * 1.5);
  if (bounds) {
    const dispBounds: Bounds3D = isScaled
      ? {
          xMin: camera.target.x + (bounds.xMin - camera.target.x) / sx,
          xMax: camera.target.x + (bounds.xMax - camera.target.x) / sx,
          yMin: camera.target.y + (bounds.yMin - camera.target.y) / sy,
          yMax: camera.target.y + (bounds.yMax - camera.target.y) / sy,
          zMin: camera.target.z + (bounds.zMin - camera.target.z) / sz,
          zMax: camera.target.z + (bounds.zMax - camera.target.z) / sz,
        }
      : bounds;
    const { center, radius } = computeBoundsCenterAndRadius(dispBounds);
    const distToCenter = v3Len(v3Sub(eyeDisp, center));
    const safeRadius = Math.max(1, radius);
    safeRadiusForOrtho = Math.max(safeRadius, 4);
    if (projMode === "orthographic") {
      near = Math.min(-safeRadius * 2, distToCenter - safeRadius * 3.5);
      far = Math.max(safeRadius * 4, distToCenter + safeRadius * 3.5);
    } else {
      // Keep near tight against the scene bounding sphere without clipping close views
      near = Math.max(
        0.08,
        Math.min(
          camera.distance * 0.08,
          Math.max(0.08, distToCenter - safeRadius * 1.65),
        ),
      );
      far = Math.max(
        near + 12,
        distToCenter + safeRadius * 2.6,
        camera.distance * 3.5,
      );
    }
  } else if (projMode === "orthographic") {
    near = -Math.max(40, camera.distance * 3);
    far = Math.max(80, camera.distance * 5);
  }
  const view = mat4LookAt(eyeDisp, camera.target, up);
  let proj: Float32Array;
  if (projMode === "orthographic") {
    const halfH = Math.max(0.25, camera.distance * Math.tan(camera.fovY * 0.5));
    const halfW = halfH * aspect;
    if (!bounds) {
      near = -Math.max(safeRadiusForOrtho * 2, camera.distance * 2.5);
      far = Math.max(safeRadiusForOrtho * 3, camera.distance * 4.5);
    }
    proj = mat4Ortho(-halfW, halfW, -halfH, halfH, near, far, zeroToOne);
  } else {
    proj = mat4Perspective(camera.fovY, aspect, near, far, zeroToOne);
  }
  let viewProj = mat4Mul(proj, view);
  let eye = eyeDisp;
  if (isScaled) {
    const invSx = 1 / sx;
    const invSy = 1 / sy;
    const invSz = 1 / sz;
    const scaleMat = new Float32Array(16);
    scaleMat[0] = invSx;
    scaleMat[5] = invSy;
    scaleMat[10] = invSz;
    scaleMat[12] = camera.target.x * (1 - invSx);
    scaleMat[13] = camera.target.y * (1 - invSy);
    scaleMat[14] = camera.target.z * (1 - invSz);
    scaleMat[15] = 1;
    viewProj = mat4Mul(viewProj, scaleMat);
    eye = {
      x: camera.target.x + (eyeDisp.x - camera.target.x) * sx,
      y: camera.target.y + (eyeDisp.y - camera.target.y) * sy,
      z: camera.target.z + (eyeDisp.z - camera.target.z) * sz,
    };
  }
  return { view, proj, viewProj, eye, near, far };
}

/** Projects a 3D world point to CSS screen coordinates (returns null if behind camera). */
export function projectWorldToScreen(
  p: Vec3,
  viewProj: Float32Array,
  width: number,
  height: number,
): { x: number; y: number; depth: number } | null {
  const cx =
    viewProj[0] * p.x + viewProj[4] * p.y + viewProj[8] * p.z + viewProj[12];
  const cy =
    viewProj[1] * p.x + viewProj[5] * p.y + viewProj[9] * p.z + viewProj[13];
  const cz =
    viewProj[2] * p.x + viewProj[6] * p.y + viewProj[10] * p.z + viewProj[14];
  const cw =
    viewProj[3] * p.x + viewProj[7] * p.y + viewProj[11] * p.z + viewProj[15];
  if (cw <= 1e-4 || !Number.isFinite(cw)) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  const ndcZ = cz / cw;
  if (ndcZ < -1.1 || ndcZ > 1.1) return null;
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (0.5 - ndcY * 0.5) * height,
    depth: ndcZ,
  };
}

/** Builds a world-space picking ray originating at the camera eye through a CSS screen pixel. */
export function screenToRay3D(
  screenX: number,
  screenY: number,
  camera: Camera3D,
  width: number,
  height: number,
): { origin: Vec3; dir: Vec3 } {
  const { eye, forward, right, up } = getCameraBasis(camera);
  const { sx, sy, sz, isScaled } = getCameraAxisScale(camera);
  const aspect = Math.max(0.05, width / Math.max(1, height));
  const tanHalfFov = Math.tan(camera.fovY * 0.5);
  const ndcX = (screenX / Math.max(1, width)) * 2 - 1;
  const ndcY = 1 - (screenY / Math.max(1, height)) * 2;
  const projMode = camera.projection ?? "orthographic";

  let dispOrigin = eye;
  let dispDir: Vec3;
  if (projMode === "orthographic") {
    const halfH = Math.max(0.25, camera.distance * tanHalfFov);
    const halfW = halfH * aspect;
    // Start well behind eye so orthographic ray picking hits everything in the plot box
    const planeOffset = v3Add(
      v3Scale(right, ndcX * halfW),
      v3Scale(up, ndcY * halfH),
    );
    dispOrigin = v3Sub(
      v3Add(eye, planeOffset),
      v3Scale(forward, Math.max(20, camera.distance * 2)),
    );
    dispDir = forward;
  } else {
    dispDir = v3Normalize(
      v3Add(
        forward,
        v3Add(
          v3Scale(right, ndcX * aspect * tanHalfFov),
          v3Scale(up, ndcY * tanHalfFov),
        ),
      ),
    );
  }

  if (!isScaled) return { origin: dispOrigin, dir: dispDir };
  return {
    origin: {
      x: camera.target.x + (dispOrigin.x - camera.target.x) * sx,
      y: camera.target.y + (dispOrigin.y - camera.target.y) * sy,
      z: camera.target.z + (dispOrigin.z - camera.target.z) * sz,
    },
    dir: v3Normalize({
      x: dispDir.x * sx,
      y: dispDir.y * sy,
      z: dispDir.z * sz,
    }),
  };
}

export interface MeshResolutionRange3D {
  minExp: number;
  maxExp: number;
  min: number;
  max: number;
  recommended: number;
  steps: number[];
}

/**
 * Computes a dynamic power-of-2 mesh resolution range from the active 3D boundary extent.
 * Larger extents shift both the floor and ceiling higher so far zoomed-out surfaces remain crisp.
 */
export function getMeshResolutionRange3D(
  bounds: Bounds3D,
): MeshResolutionRange3D {
  const extent = Math.max(
    0.1,
    Math.abs(bounds.xMax - bounds.xMin),
    Math.abs(bounds.yMax - bounds.yMin),
  );
  let minExp = 4; // 16
  let maxExp = 7; // 128
  let recExp = 6; // 64
  if (extent > 40) {
    minExp = 6; // 64
    maxExp = 9; // 512
    recExp = 8; // 256
  } else if (extent > 18) {
    minExp = 5; // 32
    maxExp = 8; // 256
    recExp = 7; // 128
  } else if (extent > 10) {
    minExp = 4; // 16
    maxExp = 8; // 256
    recExp = 6; // 64
  }
  const steps: number[] = [];
  for (let e = minExp; e <= maxExp; e++) {
    steps.push(1 << e);
  }
  return {
    minExp,
    maxExp,
    min: 1 << minExp,
    max: 1 << maxExp,
    recommended: 1 << recExp,
    steps,
  };
}

export function snapPowerOf2Exp3D(
  resolution: number,
  minExp = 4,
  maxExp = 9,
): number {
  const safe = Math.max(1, Number.isFinite(resolution) ? resolution : 64);
  const exp = Math.round(Math.log2(safe));
  return Math.max(minExp, Math.min(maxExp, exp));
}

export function clampPowerOf2Resolution3D(
  resolution: number,
  bounds: Bounds3D,
): number {
  const range = getMeshResolutionRange3D(bounds);
  return 1 << snapPowerOf2Exp3D(resolution, range.minExp, range.maxExp);
}

export function panCamera3D(
  camera: Camera3D,
  dxPx: number,
  dyPx: number,
  heightPx: number,
): Camera3D {
  const { right, up } = getCameraBasis(camera);
  const { sx, sy, sz, isScaled } = getCameraAxisScale(camera);
  const worldPerPx =
    (2 * camera.distance * Math.tan(camera.fovY * 0.5)) /
    Math.max(120, heightPx);
  const delta = v3Add(
    v3Scale(right, -dxPx * worldPerPx),
    v3Scale(up, dyPx * worldPerPx),
  );
  if (isScaled) {
    return {
      ...camera,
      target: {
        x: camera.target.x + delta.x * sx,
        y: camera.target.y + delta.y * sy,
        z: camera.target.z + delta.z * sz,
      },
    };
  }
  return { ...camera, target: v3Add(camera.target, delta) };
}

export function orbitCamera3D(
  camera: Camera3D,
  dxPx: number,
  dyPx: number,
): Camera3D {
  const speed = 0.0075;
  const azimuth = camera.azimuth - dxPx * speed;
  const elevation = Math.max(
    -Math.PI * 0.485,
    Math.min(Math.PI * 0.485, camera.elevation + dyPx * speed),
  );
  return { ...camera, azimuth, elevation };
}

export function zoomCamera3D(camera: Camera3D, wheelDeltaY: number): Camera3D {
  const factor = Math.exp(wheelDeltaY * 0.0012);
  const distance = Math.max(1.2, Math.min(80, camera.distance * factor));
  return { ...camera, distance };
}

// ============================================================================
// Coordinate System Conversions (Right-Handed Z-Up)
// Cylindrical: x = r cos θ, y = r sin θ, z = z
// Spherical (physics ISO): x = ρ sin φ cos θ, y = ρ sin φ sin θ, z = ρ cos φ
// ============================================================================

export function cylindricalToCartesian(
  r: number,
  theta: number,
  z: number,
): Vec3 {
  return {
    x: r * Math.cos(theta),
    y: r * Math.sin(theta),
    z,
  };
}

export function cartesianToCylindrical(p: Vec3): {
  r: number;
  theta: number;
  z: number;
} {
  const r = Math.hypot(p.x, p.y);
  const theta = r < 1e-12 ? 0 : Math.atan2(p.y, p.x);
  return { r, theta, z: p.z };
}

export function sphericalToCartesian(
  rho: number,
  theta: number,
  phi: number,
): Vec3 {
  const sinPhi = Math.sin(phi);
  return {
    x: rho * sinPhi * Math.cos(theta),
    y: rho * sinPhi * Math.sin(theta),
    z: rho * Math.cos(phi),
  };
}

export function cartesianToSpherical(p: Vec3): {
  rho: number;
  theta: number;
  phi: number;
} {
  const rho = Math.hypot(p.x, p.y, p.z);
  if (rho < 1e-12) return { rho: 0, theta: 0, phi: 0 };
  const theta = Math.hypot(p.x, p.y) < 1e-12 ? 0 : Math.atan2(p.y, p.x);
  const phi = Math.acos(Math.max(-1, Math.min(1, p.z / rho)));
  return { rho, theta, phi };
}

export function toNativeCoords3D(
  p: Vec3,
  coordSystem: CoordSystem3D,
  angleUnit: AngleUnit = "rad",
): { c1: number; c2: number; c3: number; labels: [string, string, string] } {
  const ang = (rad: number) =>
    angleUnit === "deg" ? (rad * 180) / Math.PI : rad;
  if (coordSystem === "cylindrical") {
    const c = cartesianToCylindrical(p);
    return { c1: c.r, c2: ang(c.theta), c3: c.z, labels: ["r", "θ", "z"] };
  }
  if (coordSystem === "spherical") {
    const s = cartesianToSpherical(p);
    return {
      c1: s.rho,
      c2: ang(s.theta),
      c3: ang(s.phi),
      labels: ["ρ", "θ", "φ"],
    };
  }
  return { c1: p.x, c2: p.y, c3: p.z, labels: ["x", "y", "z"] };
}

export function fromNativeCoords3D(
  c1: number,
  c2: number,
  c3: number,
  coordSystem: CoordSystem3D,
): Vec3 {
  if (coordSystem === "cylindrical") return cylindricalToCartesian(c1, c2, c3);
  if (coordSystem === "spherical") return sphericalToCartesian(c1, c2, c3);
  return { x: c1, y: c2, z: c3 };
}

export function formatCoordReadout3D(
  p: Vec3,
  coordSystem: CoordSystem3D,
  angleUnit: AngleUnit,
  precision = 2,
): string {
  const n = toNativeCoords3D(p, coordSystem, angleUnit);
  const u = angleUnit === "deg" ? "°" : "";
  if (coordSystem === "cylindrical") {
    return `(r=${n.c1.toFixed(precision)}, θ=${n.c2.toFixed(precision)}${u}, z=${n.c3.toFixed(precision)})`;
  }
  if (coordSystem === "spherical") {
    return `(ρ=${n.c1.toFixed(precision)}, θ=${n.c2.toFixed(precision)}${u}, φ=${n.c3.toFixed(precision)}${u})`;
  }
  return `(${p.x.toFixed(precision)}, ${p.y.toFixed(precision)}, ${p.z.toFixed(precision)})`;
}

// ============================================================================
// Safe Expression Compilers (reuses mathjs with unicode alias normalization)
// ============================================================================

function normalizeExpr(raw: string, preserveGreekParams = false): string {
  let out = raw
    .trim()
    .replace(/π/g, "pi")
    .replace(/−/g, "-")
    .replace(/·/g, "*");
  if (!preserveGreekParams) {
    out = out
      .replace(/θ/g, "theta")
      .replace(/φ/g, "phi")
      .replace(/ϕ/g, "phi")
      .replace(/ρ/g, "rho");
  }
  return out;
}

export interface CompiledScalarUV {
  ok: boolean;
  fn: ((u: number, v: number) => number) | null;
  error: string | null;
}

export interface CompiledScalarXYZ {
  ok: boolean;
  fn: ((x: number, y: number, z: number) => number) | null;
  error: string | null;
}

export interface CompiledScalarT {
  ok: boolean;
  fn: ((t: number) => number) | null;
  error: string | null;
}

const MATH_CONSTANTS = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi_const: (1 + Math.sqrt(5)) * 0.5,
};

function safeEval(
  compiled: EvalFunction,
  scope: Record<string, number>,
): number {
  try {
    const res = compiled.evaluate(scope);
    const val = typeof res === "number" ? res : Number(res);
    return Number.isFinite(val) ? val : Number.NaN;
  } catch {
    return Number.NaN;
  }
}

export function compileExplicitSurfaceExpr(
  raw: string,
  coordSystem: CoordSystem3D,
  cylindricalSolveFor: "z" | "r" = "z",
  paramValues?: Record<string, number>,
): CompiledScalarUV {
  const expr = normalizeExpr(raw);
  if (!expr) return { ok: false, fn: null, error: "Enter an expression" };
  try {
    const compiled = compile(expr);
    const baseScope: Record<string, number> = {
      ...MATH_CONSTANTS,
      ...(paramValues ?? {}),
    };
    // Smoke-test evaluation
    const testScope: Record<string, number> = {
      ...baseScope,
      x: 0.3,
      y: 0.4,
      r: 1.0,
      theta: 0.5,
      phi: 0.8,
      rho: 1.0,
      z: 0.2,
    };
    const check = compiled.evaluate(testScope);
    if (typeof check !== "number" && typeof check?.valueOf?.() !== "number") {
      return {
        ok: false,
        fn: null,
        error: "Expression must evaluate to a real number",
      };
    }
    const runtimeScope: Record<string, number> = { ...baseScope };
    const fn = (u: number, v: number): number => {
      if (coordSystem === "cylindrical") {
        if (cylindricalSolveFor === "r") {
          runtimeScope.theta = u;
          runtimeScope.z = v;
          return safeEval(compiled, runtimeScope);
        }
        runtimeScope.r = u;
        runtimeScope.theta = v;
        return safeEval(compiled, runtimeScope);
      }
      if (coordSystem === "spherical") {
        runtimeScope.theta = u;
        runtimeScope.phi = v;
        return safeEval(compiled, runtimeScope);
      }
      runtimeScope.x = u;
      runtimeScope.y = v;
      return safeEval(compiled, runtimeScope);
    };
    return { ok: true, fn, error: null };
  } catch (err) {
    return {
      ok: false,
      fn: null,
      error: err instanceof Error ? err.message : "Invalid expression",
    };
  }
}

export function compileParametricSurfaceComponent(
  raw: string,
  paramValues?: Record<string, number>,
): CompiledScalarUV {
  const expr = normalizeExpr(raw, true);
  if (!expr) return { ok: false, fn: null, error: "Enter an expression" };
  try {
    const compiled = compile(expr);
    const baseScope: Record<string, number> = {
      ...MATH_CONSTANTS,
      ...(paramValues ?? {}),
    };
    const test = compiled.evaluate({ ...baseScope, u: 0.5, v: 0.5 });
    if (typeof test !== "number") {
      return { ok: false, fn: null, error: "Must return a real number" };
    }
    const runtimeScope: Record<string, number> = { ...baseScope, u: 0, v: 0 };
    return {
      ok: true,
      fn: (u: number, v: number) => {
        runtimeScope.u = u;
        runtimeScope.v = v;
        return safeEval(compiled, runtimeScope);
      },
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      fn: null,
      error: err instanceof Error ? err.message : "Invalid expression",
    };
  }
}

export function compileParametricCurveComponent(
  raw: string,
  paramValues?: Record<string, number>,
): CompiledScalarT {
  const expr = normalizeExpr(raw, true);
  if (!expr) return { ok: false, fn: null, error: "Enter an expression" };
  try {
    const compiled = compile(expr);
    const baseScope: Record<string, number> = {
      ...MATH_CONSTANTS,
      ...(paramValues ?? {}),
    };
    const test = compiled.evaluate({ ...baseScope, t: 0.5 });
    if (typeof test !== "number") {
      return { ok: false, fn: null, error: "Must return a real number" };
    }
    const runtimeScope: Record<string, number> = { ...baseScope, t: 0 };
    return {
      ok: true,
      fn: (t: number) => {
        runtimeScope.t = t;
        return safeEval(compiled, runtimeScope);
      },
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      fn: null,
      error: err instanceof Error ? err.message : "Invalid expression",
    };
  }
}

export function compileScalarField3D(
  raw: string,
  paramValues?: Record<string, number>,
): CompiledScalarXYZ {
  const expr = normalizeExpr(raw, true);
  if (!expr) return { ok: false, fn: null, error: "Enter an expression" };
  try {
    const compiled = compile(expr);
    const baseScope: Record<string, number> = {
      ...MATH_CONSTANTS,
      ...(paramValues ?? {}),
    };
    const test = compiled.evaluate({
      ...baseScope,
      x: 0.3,
      y: 0.4,
      z: 0.2,
      r: 0.5,
      theta: 0.5,
      phi: 0.8,
      rho: 0.6,
    });
    if (typeof test !== "number") {
      return { ok: false, fn: null, error: "Must return a real number" };
    }
    const runtimeScope: Record<string, number> = { ...baseScope };
    return {
      ok: true,
      fn: (x: number, y: number, z: number) => {
        const r = Math.hypot(x, y);
        const rho = Math.hypot(x, y, z);
        const theta = r < 1e-12 ? 0 : Math.atan2(y, x);
        const phi =
          rho < 1e-12 ? 0 : Math.acos(Math.max(-1, Math.min(1, z / rho)));
        runtimeScope.x = x;
        runtimeScope.y = y;
        runtimeScope.z = z;
        runtimeScope.r = r;
        runtimeScope.theta = theta;
        runtimeScope.phi = phi;
        runtimeScope.rho = rho;
        return safeEval(compiled, runtimeScope);
      },
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      fn: null,
      error: err instanceof Error ? err.message : "Invalid expression",
    };
  }
}

// ============================================================================
// Scientific Colormaps (delegates to ramp.ts 9-ramp palette)
// ============================================================================

const rampSamplerCache = new Map<
  string,
  (t: number) => [number, number, number]
>();

export function sampleColormap3D(
  colormap: SurfaceColormap3D,
  t: number,
  alpha = 1,
  reverse = false,
): RGBA {
  const key = `${colormap}:${reverse ? 1 : 0}`;
  let sampler = rampSamplerCache.get(key);
  if (!sampler) {
    sampler = makeRamp(getRampDef(colormap), reverse);
    rampSamplerCache.set(key, sampler);
  }
  const safeT = Number.isFinite(t) ? t : 0.5;
  const [r, g, b] = sampler(safeT);
  return [r / 255, g / 255, b / 255, alpha];
}

export function buildColormapLegendCss(
  colormap: SurfaceColormap3D,
  reverse = false,
): string {
  return rampCss(getRampDef(colormap), reverse);
}

export function computeBoundsCenterAndRadius(b: Bounds3D): {
  center: Vec3;
  radius: number;
} {
  const center: Vec3 = {
    x: 0.5 * (b.xMin + b.xMax),
    y: 0.5 * (b.yMin + b.yMax),
    z: 0.5 * (b.zMin + b.zMax),
  };
  const radius =
    0.5 * Math.hypot(b.xMax - b.xMin, b.yMax - b.yMin, b.zMax - b.zMin);
  return { center, radius };
}

/**
 * Computes dynamic axis bounds centered on the camera target, scaling with
 * camera distance and optional per-axis scale multipliers. Defaults to smooth
 * continuous updates so Shift+drag panning never jumps or vibrates.
 */
export function computeDynamicBounds3D(
  camera: Camera3D,
  options?: {
    zRatio?: number;
    quantizeStep?: number;
    minHalfXY?: number;
    maxHalfXY?: number;
    axisScale?: { x: number; y: number; z: number };
  },
): Bounds3D {
  const zRatio = options?.zRatio ?? 0.55;
  const minHalf = options?.minHalfXY ?? 1.2;
  const maxHalf = options?.maxHalfXY ?? 36;
  const sx = Math.max(0.12, Math.min(12, options?.axisScale?.x ?? 1));
  const sy = Math.max(0.12, Math.min(12, options?.axisScale?.y ?? 1));
  const sz = Math.max(0.12, Math.min(12, options?.axisScale?.z ?? 1));
  // At default distance 13.5 and fovY 42°, halfXY ≈ 4.0 matches DEFAULT_BOUNDS_3D
  const rawHalfXY = Math.max(
    minHalf,
    Math.min(maxHalf, camera.distance * Math.tan(camera.fovY * 0.5) * 0.77),
  );

  if (options?.quantizeStep !== undefined) {
    const step = options.quantizeStep;
    const halfXY = Math.max(minHalf, Math.round(rawHalfXY / step) * step);
    const halfX = Math.max(0.25, halfXY * sx);
    const halfY = Math.max(0.25, halfXY * sy);
    const halfZ = Math.max(
      0.25,
      Math.round((halfXY * zRatio) / step) * step * sz,
    );
    const cx = Math.round(camera.target.x / step) * step;
    const cy = Math.round(camera.target.y / step) * step;
    const cz = Math.round(camera.target.z / step) * step;
    return {
      xMin: cx - halfX,
      xMax: cx + halfX,
      yMin: cy - halfY,
      yMax: cy + halfY,
      zMin: cz - halfZ,
      zMax: cz + halfZ,
    };
  }

  const halfX = Math.max(0.25, rawHalfXY * sx);
  const halfY = Math.max(0.25, rawHalfXY * sy);
  const halfZ = Math.max(0.25, rawHalfXY * zRatio * sz);
  const cx = camera.target.x;
  const cy = camera.target.y;
  const cz = camera.target.z;

  return {
    xMin: cx - halfX,
    xMax: cx + halfX,
    yMin: cy - halfY,
    yMax: cy + halfY,
    zMin: cz - halfZ,
    zMax: cz + halfZ,
  };
}

export function boundsApproxEqual(
  a: Bounds3D,
  b: Bounds3D,
  eps = 1e-4,
): boolean {
  return (
    Math.abs(a.xMin - b.xMin) <= eps &&
    Math.abs(a.xMax - b.xMax) <= eps &&
    Math.abs(a.yMin - b.yMin) <= eps &&
    Math.abs(a.yMax - b.yMax) <= eps &&
    Math.abs(a.zMin - b.zMin) <= eps &&
    Math.abs(a.zMax - b.zMax) <= eps
  );
}

export type Axis3D = "x" | "y" | "z";

/** Scales a Bounds3D along a single axis around its center. */
export function scaleBoundsAlongAxis(
  bounds: Bounds3D,
  axis: Axis3D,
  factor: number,
  minHalf = 0.2,
  maxHalf = 250,
): Bounds3D {
  const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
  if (axis === "x") {
    const c = 0.5 * (bounds.xMin + bounds.xMax);
    const h = Math.max(
      minHalf,
      Math.min(maxHalf, 0.5 * (bounds.xMax - bounds.xMin) * safeFactor),
    );
    return { ...bounds, xMin: c - h, xMax: c + h };
  }
  if (axis === "y") {
    const c = 0.5 * (bounds.yMin + bounds.yMax);
    const h = Math.max(
      minHalf,
      Math.min(maxHalf, 0.5 * (bounds.yMax - bounds.yMin) * safeFactor),
    );
    return { ...bounds, yMin: c - h, yMax: c + h };
  }
  const c = 0.5 * (bounds.zMin + bounds.zMax);
  const h = Math.max(
    minHalf,
    Math.min(maxHalf, 0.5 * (bounds.zMax - bounds.zMin) * safeFactor),
  );
  return { ...bounds, zMin: c - h, zMax: c + h };
}

/**
 * Grab-anchored panning constrained strictly to the XY plane (target.z unchanged).
 * Uses the pointer ray against the grab-start plane z = planeZ so there is no
 * incremental drift or oscillation during dragging.
 */
export function panCamera3DXY(
  startCamera: Camera3D,
  startHit: Vec3 | null,
  currentRay: { origin: Vec3; dir: Vec3 },
  planeZ: number,
  dxPx: number,
  dyPx: number,
  heightPx: number,
): Camera3D {
  if (startHit && Math.abs(currentRay.dir.z) > 0.08) {
    const t = (planeZ - currentRay.origin.z) / currentRay.dir.z;
    if (t > 0 && Number.isFinite(t)) {
      const hitX = currentRay.origin.x + currentRay.dir.x * t;
      const hitY = currentRay.origin.y + currentRay.dir.y * t;
      const maxJump = Math.max(4, startCamera.distance * 4.5);
      const moveX = startHit.x - hitX;
      const moveY = startHit.y - hitY;
      const moveLen = Math.hypot(moveX, moveY);
      const scale = moveLen > maxJump ? maxJump / moveLen : 1;
      return {
        ...startCamera,
        target: {
          x: startCamera.target.x + moveX * scale,
          y: startCamera.target.y + moveY * scale,
          z: startCamera.target.z,
        },
      };
    }
  }
  // Fallback when viewing nearly edge-on to the XY plane
  const { right, up } = getCameraBasis(startCamera);
  const worldPerPx =
    (2 * startCamera.distance * Math.tan(startCamera.fovY * 0.5)) /
    Math.max(120, heightPx);
  const horizRight = { x: right.x, y: right.y, z: 0 };
  const horizFwd = v3Cross({ x: 0, y: 0, z: 1 }, horizRight);
  const fwdFallback =
    v3Len(horizFwd) > 1e-6 ? v3Normalize(horizFwd) : { x: up.x, y: up.y, z: 0 };
  const rNorm =
    v3Len(horizRight) > 1e-6 ? v3Normalize(horizRight) : { x: 1, y: 0, z: 0 };
  return {
    ...startCamera,
    target: {
      x:
        startCamera.target.x +
        (-dxPx * rNorm.x + dyPx * fwdFallback.x) * worldPerPx,
      y:
        startCamera.target.y +
        (-dxPx * rNorm.y + dyPx * fwdFallback.y) * worldPerPx,
      z: startCamera.target.z,
    },
  };
}

/**
 * Grab-anchored panning constrained strictly along the world Z axis.
 * Projects the pointer delta onto the screen-space +Z direction so moving the
 * mouse vertically tracks the plotted surface 1:1.
 */
export function panCamera3DZ(
  startCamera: Camera3D,
  dxPx: number,
  dyPx: number,
  zScreenVec: { x: number; y: number } | null,
  heightPx: number,
): Camera3D {
  const { sz } = getCameraAxisScale(startCamera);
  let deltaZ = 0;
  if (zScreenVec) {
    const lenSq = zScreenVec.x * zScreenVec.x + zScreenVec.y * zScreenVec.y;
    if (lenSq > 36) {
      // Grabbing scene upward (+zScreenVec) moves target.z downward so the plot follows cursor
      deltaZ = -(dxPx * zScreenVec.x + dyPx * zScreenVec.y) / lenSq;
    } else {
      const worldPerPx =
        ((2 * startCamera.distance * Math.tan(startCamera.fovY * 0.5)) /
          Math.max(120, heightPx)) *
        sz;
      deltaZ = dyPx * worldPerPx;
    }
  } else {
    const worldPerPx =
      ((2 * startCamera.distance * Math.tan(startCamera.fovY * 0.5)) /
        Math.max(120, heightPx)) *
      sz;
    deltaZ = dyPx * worldPerPx;
  }
  const maxStep = Math.max(4, startCamera.distance * 4.5) * sz;
  deltaZ = Math.max(-maxStep, Math.min(maxStep, deltaZ));
  return {
    ...startCamera,
    target: {
      x: startCamera.target.x,
      y: startCamera.target.y,
      z: startCamera.target.z + deltaZ,
    },
  };
}

export function distancePointToSegment2D(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-8) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

/**
 * Returns the exact visible X, Y, Z axis world segments matching buildAxesAndGrid3D
 * for both "cross" and "border" axis layouts.
 */
export function getAxisSegments3D(
  bounds: Bounds3D,
  axisLayout: AxisLayout3D,
  eye?: Vec3,
): Record<Axis3D, [Vec3, Vec3]> {
  if (axisLayout === "border") {
    const cx = 0.5 * (bounds.xMin + bounds.xMax);
    const cy = 0.5 * (bounds.yMin + bounds.yMax);
    const cz = 0.5 * (bounds.zMin + bounds.zMax);
    const ex = eye ? eye.x : cx + 10;
    const ey = eye ? eye.y : cy + 10;
    const ez = eye ? eye.z : cz + 10;
    const xWall = ex >= cx ? bounds.xMin : bounds.xMax;
    const yWall = ey >= cy ? bounds.yMin : bounds.yMax;
    const zWall = ez >= cz ? bounds.zMin : bounds.zMax;
    const xOpp = xWall === bounds.xMin ? bounds.xMax : bounds.xMin;
    const yOpp = yWall === bounds.yMin ? bounds.yMax : bounds.yMin;
    return {
      x: [
        { x: bounds.xMin, y: yOpp, z: zWall },
        { x: bounds.xMax, y: yOpp, z: zWall },
      ],
      y: [
        { x: xOpp, y: bounds.yMin, z: zWall },
        { x: xOpp, y: bounds.yMax, z: zWall },
      ],
      z: [
        { x: xWall, y: yOpp, z: bounds.zMin },
        { x: xWall, y: yOpp, z: bounds.zMax },
      ],
    };
  }
  const xOrigin = Math.max(bounds.xMin, Math.min(bounds.xMax, 0));
  const yOrigin = Math.max(bounds.yMin, Math.min(bounds.yMax, 0));
  const zOrigin = Math.max(bounds.zMin, Math.min(bounds.zMax, 0));
  return {
    x: [
      { x: bounds.xMin, y: yOrigin, z: zOrigin },
      { x: bounds.xMax, y: yOrigin, z: zOrigin },
    ],
    y: [
      { x: xOrigin, y: bounds.yMin, z: zOrigin },
      { x: xOrigin, y: bounds.yMax, z: zOrigin },
    ],
    z: [
      { x: xOrigin, y: yOrigin, z: bounds.zMin },
      { x: xOrigin, y: yOrigin, z: bounds.zMax },
    ],
  };
}

export function detectShiftPanAxis(
  pointer: { x: number; y: number },
  bounds: Bounds3D,
  axisLayout: AxisLayout3D,
  eye: Vec3 | undefined,
  viewProj: Float32Array,
  width: number,
  height: number,
  thresholdPx = 32,
): "z" | "xy" {
  const segs = getAxisSegments3D(bounds, axisLayout, eye);
  const [z0, z1] = segs.z;
  const p0 = projectWorldToScreen(z0, viewProj, width, height);
  const p1 = projectWorldToScreen(z1, viewProj, width, height);
  if (!p0 || !p1) return "xy";
  const d = distancePointToSegment2D(
    pointer.x,
    pointer.y,
    p0.x,
    p0.y,
    p1.x,
    p1.y,
  );
  return d <= thresholdPx ? "z" : "xy";
}

export function detectNearestAxis3D(
  pointer: { x: number; y: number },
  bounds: Bounds3D,
  axisLayout: AxisLayout3D,
  eye: Vec3 | undefined,
  viewProj: Float32Array,
  width: number,
  height: number,
): Axis3D {
  const segs = getAxisSegments3D(bounds, axisLayout, eye);
  let bestAxis: Axis3D = "z";
  let bestDist = Number.POSITIVE_INFINITY;
  for (const axis of ["x", "y", "z"] as const) {
    const [a, b] = segs[axis];
    const p0 = projectWorldToScreen(a, viewProj, width, height);
    const p1 = projectWorldToScreen(b, viewProj, width, height);
    if (!p0 || !p1) continue;
    const d = distancePointToSegment2D(
      pointer.x,
      pointer.y,
      p0.x,
      p0.y,
      p1.x,
      p1.y,
    );
    if (d < bestDist) {
      bestDist = d;
      bestAxis = axis;
    }
  }
  return bestAxis;
}
