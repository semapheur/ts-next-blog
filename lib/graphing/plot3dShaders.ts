import type { Plot3DSceneData } from "./plot3dTypes"
import { getViewProjectionMatrix } from "./plot3dMath"

/** Uniform buffer layout for 3D rendering: 128 bytes (32 floats) */
export const PLOT3D_UNIFORM_FLOATS = 32
export const PLOT3D_UNIFORM_BYTES = PLOT3D_UNIFORM_FLOATS * 4

export function pack3dUniforms(
  scene: Plot3DSceneData,
  cssWidth: number,
  cssHeight: number,
  zeroToOne: boolean,
): Float32Array {
  const { viewProj, eye } = getViewProjectionMatrix(
    scene.camera,
    cssWidth,
    cssHeight,
    zeroToOne,
    scene.bounds,
  )
  const out = new Float32Array(PLOT3D_UNIFORM_FLOATS)
  // 0..15: viewProj column-major mat4
  out.set(viewProj, 0)
  // 16..19: eyePos.xyz, wireframeWeight
  out[16] = eye.x
  out[17] = eye.y
  out[18] = eye.z
  out[19] = scene.wireframeWeight ?? 0
  // 20..23: keyLightDir.xyz, isDarkTheme
  out[20] = 0.52
  out[21] = 0.44
  out[22] = 0.73
  const bgLum =
    0.2126 * scene.theme.background[0] +
    0.7152 * scene.theme.background[1] +
    0.0722 * scene.theme.background[2]
  out[23] = bgLum < 0.5 ? 1 : 0
  // 24..27: background color
  out.set(scene.theme.background, 24)
  return out
}

// ============================================================================
// WGSL 3D Shaders (WebGPU Primary)
// ============================================================================

export const WGSL_SURFACE_3D = /* wgsl */ `
struct Scene3D {
  viewProj: mat4x4f,
  eyeAndWire: vec4f,      // xyz = eye, w = wireframeWeight
  keyDirAndTheme: vec4f,  // xyz = keyLight dir, w = isDark (0/1)
  bgColor: vec4f,
};

@group(0) @binding(0) var<uniform> u: Scene3D;

struct VsIn {
  @location(0) pos: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec4f,
  @location(3) bary: vec3f,
};

struct VsOut {
  @builtin(position) clipPos: vec4f,
  @location(0) worldPos: vec3f,
  @location(1) worldNormal: vec3f,
  @location(2) color: vec4f,
  @location(3) bary: vec3f,
};

@vertex
fn vs_main(v: VsIn) -> VsOut {
  var o: VsOut;
  o.clipPos = u.viewProj * vec4f(v.pos, 1.0);
  o.worldPos = v.pos;
  o.worldNormal = v.normal;
  o.color = v.color;
  o.bary = v.bary;
  return o;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let V = normalize(u.eyeAndWire.xyz - in.worldPos);
  var N = in.worldNormal;
  let nLen = length(N);
  if (nLen > 1.0e-5) {
    N = N / nLen;
  } else {
    N = vec3f(0.0, 0.0, 1.0);
  }
  // Double-sided lighting: orient normal toward viewer
  if (dot(N, V) < 0.0) {
    N = -N;
  }

  // Three-point studio lighting (balanced warm key, cool fill, soft rim)
  let keyDir = normalize(u.keyDirAndTheme.xyz);
  let fillDir = normalize(vec3f(-0.65, -0.55, 0.48));
  let rimDir = normalize(vec3f(-0.3, 0.85, -0.25));

  let diffKey = max(dot(N, keyDir), 0.0);
  let diffFill = max(dot(N, fillDir), 0.0);
  let rim = pow(max(1.0 - abs(dot(N, V)), 0.0), 2.8) * 0.28;

  let H = normalize(keyDir + V);
  let spec = pow(max(dot(N, H), 0.0), 36.0) * 0.22;

  let base = in.color.rgb;
  let ambient = select(0.36, 0.28, u.keyDirAndTheme.w > 0.5);
  let lit =
    base * (ambient + 0.58 * diffKey + 0.24 * diffFill) +
    vec3f(1.0, 0.97, 0.92) * spec +
    vec3f(0.76, 0.86, 1.0) * rim * (0.4 + 0.6 * max(dot(N, rimDir), 0.0));

  // Optional barycentric wireframe emphasis
  var rgb = clamp(lit, vec3f(0.0), vec3f(1.0));
  var alpha = in.color.a;
  if (u.eyeAndWire.w > 0.01) {
    let fw = fwidth(in.bary);
    let edge = min(min(in.bary.x / max(fw.x, 1.0e-4), in.bary.y / max(fw.y, 1.0e-4)), in.bary.z / max(fw.z, 1.0e-4));
    let wire = 1.0 - smoothstep(0.45, 1.35, edge);
    let wireColor = select(vec3f(0.08, 0.10, 0.14), vec3f(0.95, 0.97, 1.0), u.keyDirAndTheme.w > 0.5);
    rgb = mix(rgb, wireColor, wire * 0.55 * u.eyeAndWire.w);
    alpha = max(alpha, wire * 0.72 * u.eyeAndWire.w);
  }

  return vec4f(rgb, alpha);
}
`

export const WGSL_LINE_3D = /* wgsl */ `
struct Scene3D {
  viewProj: mat4x4f,
  eyeAndWire: vec4f,
  keyDirAndTheme: vec4f,
  bgColor: vec4f,
};

@group(0) @binding(0) var<uniform> u: Scene3D;

struct VsIn {
  @location(0) pos: vec3f,
  @location(1) color: vec4f,
};

struct VsOut {
  @builtin(position) clipPos: vec4f,
  @location(0) color: vec4f,
};

@vertex
fn vs_main(v: VsIn) -> VsOut {
  var o: VsOut;
  o.clipPos = u.viewProj * vec4f(v.pos, 1.0);
  o.color = v.color;
  return o;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  return in.color;
}
`

// ============================================================================
// GLSL ES 3.00 3D Shaders (WebGL2 Fallback)
// ============================================================================

export const GLSL_SURFACE_3D_VS = `#version 300 es
precision highp float;
uniform mat4 u_viewProj;
in vec3 a_pos;
in vec3 a_normal;
in vec4 a_color;
in vec3 a_bary;
out vec3 v_worldPos;
out vec3 v_normal;
out vec4 v_color;
out vec3 v_bary;
void main() {
  gl_Position = u_viewProj * vec4(a_pos, 1.0);
  v_worldPos = a_pos;
  v_normal = a_normal;
  v_color = a_color;
  v_bary = a_bary;
}
`

export const GLSL_SURFACE_3D_FS = `#version 300 es
precision highp float;
uniform vec4 u_eyeAndWire;
uniform vec4 u_keyDirAndTheme;
in vec3 v_worldPos;
in vec3 v_normal;
in vec4 v_color;
in vec3 v_bary;
out vec4 fragColor;
void main() {
  vec3 V = normalize(u_eyeAndWire.xyz - v_worldPos);
  vec3 N = v_normal;
  float nLen = length(N);
  N = nLen > 1.0e-5 ? (N / nLen) : vec3(0.0, 0.0, 1.0);
  if (dot(N, V) < 0.0) N = -N;

  vec3 keyDir = normalize(u_keyDirAndTheme.xyz);
  vec3 fillDir = normalize(vec3(-0.65, -0.55, 0.48));
  vec3 rimDir = normalize(vec3(-0.3, 0.85, -0.25));

  float diffKey = max(dot(N, keyDir), 0.0);
  float diffFill = max(dot(N, fillDir), 0.0);
  float rim = pow(max(1.0 - abs(dot(N, V)), 0.0), 2.8) * 0.28;

  vec3 H = normalize(keyDir + V);
  float spec = pow(max(dot(N, H), 0.0), 36.0) * 0.22;

  float ambient = u_keyDirAndTheme.w > 0.5 ? 0.28 : 0.36;
  vec3 lit =
    v_color.rgb * (ambient + 0.58 * diffKey + 0.24 * diffFill) +
    vec3(1.0, 0.97, 0.92) * spec +
    vec3(0.76, 0.86, 1.0) * rim * (0.4 + 0.6 * max(dot(N, rimDir), 0.0));

  vec3 rgb = clamp(lit, vec3(0.0), vec3(1.0));
  float alpha = v_color.a;
  if (u_eyeAndWire.w > 0.01) {
    vec3 fw = fwidth(v_bary);
    float edge = min(min(v_bary.x / max(fw.x, 1.0e-4), v_bary.y / max(fw.y, 1.0e-4)), v_bary.z / max(fw.z, 1.0e-4));
    float wire = 1.0 - smoothstep(0.45, 1.35, edge);
    vec3 wireColor = u_keyDirAndTheme.w > 0.5 ? vec3(0.95, 0.97, 1.0) : vec3(0.08, 0.10, 0.14);
    rgb = mix(rgb, wireColor, wire * 0.55 * u_eyeAndWire.w);
    alpha = max(alpha, wire * 0.72 * u_eyeAndWire.w);
  }
  fragColor = vec4(rgb, alpha);
}
`

export const GLSL_LINE_3D_VS = `#version 300 es
precision highp float;
uniform mat4 u_viewProj;
in vec3 a_pos;
in vec4 a_color;
out vec4 v_color;
void main() {
  gl_Position = u_viewProj * vec4(a_pos, 1.0);
  v_color = a_color;
}
`

export const GLSL_LINE_3D_FS = `#version 300 es
precision highp float;
in vec4 v_color;
out vec4 fragColor;
void main() {
  fragColor = v_color;
}
`
