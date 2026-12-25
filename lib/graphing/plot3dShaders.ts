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

// ============================================================================
// Anti-Aliased Screen-Space Expanded 3D Line Shaders (Instanced SDF Quads)
// Instance buffer layout: 14 floats (56 bytes) = [p0.xyz, c0.rgba, p1.xyz, c1.rgba]
// ============================================================================

export const LINE_STYLE_3D_FLOATS = 8
export const LINE_STYLE_3D_BYTES = LINE_STYLE_3D_FLOATS * 4

export const WGSL_AA_LINE_3D = /* wgsl */ `
struct Scene3D {
  viewProj: mat4x4f,
  eyeAndWire: vec4f,
  keyDirAndTheme: vec4f,
  bgColor: vec4f,
};

struct LineStyle3D {
  viewAndWidth: vec4f, // cssWidth, cssHeight, dpr, lineWidthPx
  dashAndBias: vec4f,  // dashPx, gapPx, depthBias, 0
};

@group(0) @binding(0) var<uniform> u: Scene3D;
@group(1) @binding(0) var<uniform> ls: LineStyle3D;

struct InstIn {
  @location(0) p0: vec3f,
  @location(1) c0: vec4f,
  @location(2) p1: vec3f,
  @location(3) c1: vec4f,
};

struct VsOut {
  @builtin(position) clipPos: vec4f,
  @location(0) color: vec4f,
  @location(1) edgeDist: f32,
  @location(2) alongPx: f32,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32, inst: InstIn) -> VsOut {
  var o: VsOut;
  // Two triangles forming one quad: (along, side)
  let alongs = array<f32, 6>(0.0, 1.0, 1.0, 0.0, 1.0, 0.0);
  let sides  = array<f32, 6>(-1.0, -1.0, 1.0, -1.0, 1.0, 1.0);
  let along = alongs[vid];
  let side = sides[vid];

  var clip0 = u.viewProj * vec4f(inst.p0, 1.0);
  var clip1 = u.viewProj * vec4f(inst.p1, 1.0);
  var col0 = inst.c0;
  var col1 = inst.c1;

  let wEps = 0.05;
  if (clip0.w <= wEps && clip1.w <= wEps) {
    o.clipPos = vec4f(2.0, 2.0, 2.0, 1.0);
    o.color = vec4f(0.0);
    o.edgeDist = 0.0;
    o.alongPx = 0.0;
    return o;
  }
  if (clip0.w < wEps) {
    let t = (wEps - clip0.w) / (clip1.w - clip0.w);
    clip0 = mix(clip0, clip1, t);
    col0 = mix(col0, col1, t);
  } else if (clip1.w < wEps) {
    let t = (wEps - clip1.w) / (clip0.w - clip1.w);
    clip1 = mix(clip1, clip0, t);
    col1 = mix(col1, col0, t);
  }

  let res = max(ls.viewAndWidth.xy, vec2f(1.0, 1.0));
  let s0 = ((clip0.xy / clip0.w) * 0.5 + 0.5) * res;
  let s1 = ((clip1.xy / clip1.w) * 0.5 + 0.5) * res;
  let delta = s1 - s0;
  let segLen = length(delta);
  if (segLen < 0.001) {
    o.clipPos = vec4f(2.0, 2.0, 2.0, 1.0);
    o.color = vec4f(0.0);
    o.edgeDist = 0.0;
    o.alongPx = 0.0;
    return o;
  }

  let dir = delta / segLen;
  let perp = vec2f(-dir.y, dir.x);
  let dpr = max(ls.viewAndWidth.z, 1.0);
  let halfW = max(0.35, ls.viewAndWidth.w * 0.5);
  let aaPad = max(1.0, 1.4 / dpr);
  let extentPx = halfW + aaPad;
  let capPx = halfW * 0.45;

  let clipBase = mix(clip0, clip1, along);
  let screenPos = mix(s0, s1, along) + dir * ((along * 2.0 - 1.0) * capPx) + perp * (side * extentPx);
  let finalNdc = (screenPos / res) * 2.0 - 1.0;
  let finalZ = clipBase.z - ls.dashAndBias.z * clipBase.w;

  o.clipPos = vec4f(finalNdc * clipBase.w, finalZ, clipBase.w);
  o.color = mix(col0, col1, along);
  o.edgeDist = side * extentPx;
  o.alongPx = along * segLen;
  return o;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let dpr = max(ls.viewAndWidth.z, 1.0);
  let halfW = max(0.35, ls.viewAndWidth.w * 0.5);
  let feather = max(0.45, 0.95 / dpr);
  var cov = 1.0 - smoothstep(halfW - feather * 0.45, halfW + feather * 0.75, abs(in.edgeDist));

  let dashPx = ls.dashAndBias.x;
  let gapPx = ls.dashAndBias.y;
  if (dashPx > 0.01) {
    let period = dashPx + max(gapPx, 1.0);
    let m = in.alongPx - floor(in.alongPx / period) * period;
    let dashCov = (1.0 - smoothstep(dashPx - feather, dashPx + feather, m)) * smoothstep(-feather, feather, m);
    cov = cov * dashCov;
  }

  let alpha = in.color.a * cov;
  if (alpha <= 0.004) {
    discard;
  }
  return vec4f(in.color.rgb, alpha);
}
`

export const GLSL_AA_LINE_3D_VS = `#version 300 es
precision highp float;
uniform mat4 u_viewProj;
uniform vec4 u_viewAndWidth;
uniform vec4 u_dashAndBias;

in vec3 a_p0;
in vec4 a_c0;
in vec3 a_p1;
in vec4 a_c1;

out vec4 v_color;
out float v_edgeDist;
out float v_alongPx;

void main() {
  int vid = gl_VertexID;
  float along = (vid == 1 || vid == 2 || vid == 4) ? 1.0 : 0.0;
  float side = (vid == 2 || vid == 4 || vid == 5) ? 1.0 : -1.0;

  vec4 clip0 = u_viewProj * vec4(a_p0, 1.0);
  vec4 clip1 = u_viewProj * vec4(a_p1, 1.0);
  vec4 col0 = a_c0;
  vec4 col1 = a_c1;

  float wEps = 0.05;
  if (clip0.w <= wEps && clip1.w <= wEps) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    v_color = vec4(0.0);
    v_edgeDist = 0.0;
    v_alongPx = 0.0;
    return;
  }
  if (clip0.w < wEps) {
    float t = (wEps - clip0.w) / (clip1.w - clip0.w);
    clip0 = mix(clip0, clip1, t);
    col0 = mix(col0, col1, t);
  } else if (clip1.w < wEps) {
    float t = (wEps - clip1.w) / (clip0.w - clip1.w);
    clip1 = mix(clip1, clip0, t);
    col1 = mix(col1, col0, t);
  }

  vec2 res = max(u_viewAndWidth.xy, vec2(1.0, 1.0));
  vec2 s0 = ((clip0.xy / clip0.w) * 0.5 + 0.5) * res;
  vec2 s1 = ((clip1.xy / clip1.w) * 0.5 + 0.5) * res;
  vec2 delta = s1 - s0;
  float segLen = length(delta);
  if (segLen < 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    v_color = vec4(0.0);
    v_edgeDist = 0.0;
    v_alongPx = 0.0;
    return;
  }

  vec2 dir = delta / segLen;
  vec2 perp = vec2(-dir.y, dir.x);
  float dpr = max(u_viewAndWidth.z, 1.0);
  float halfW = max(0.35, u_viewAndWidth.w * 0.5);
  float aaPad = max(1.0, 1.4 / dpr);
  float extentPx = halfW + aaPad;
  float capPx = halfW * 0.45;

  vec4 clipBase = mix(clip0, clip1, along);
  vec2 screenPos = mix(s0, s1, along) + dir * ((along * 2.0 - 1.0) * capPx) + perp * (side * extentPx);
  vec2 finalNdc = (screenPos / res) * 2.0 - 1.0;
  float finalZ = clipBase.z - u_dashAndBias.z * clipBase.w;

  gl_Position = vec4(finalNdc * clipBase.w, finalZ, clipBase.w);
  v_color = mix(col0, col1, along);
  v_edgeDist = side * extentPx;
  v_alongPx = along * segLen;
}
`

export const GLSL_AA_LINE_3D_FS = `#version 300 es
precision highp float;
uniform vec4 u_viewAndWidth;
uniform vec4 u_dashAndBias;

in vec4 v_color;
in float v_edgeDist;
in float v_alongPx;
out vec4 fragColor;

void main() {
  float dpr = max(u_viewAndWidth.z, 1.0);
  float halfW = max(0.35, u_viewAndWidth.w * 0.5);
  float feather = max(0.45, 0.95 / dpr);
  float cov = 1.0 - smoothstep(halfW - feather * 0.45, halfW + feather * 0.75, abs(v_edgeDist));

  float dashPx = u_dashAndBias.x;
  float gapPx = u_dashAndBias.y;
  if (dashPx > 0.01) {
    float period = dashPx + max(gapPx, 1.0);
    float m = mod(v_alongPx, period);
    float dashCov = (1.0 - smoothstep(dashPx - feather, dashPx + feather, m)) * smoothstep(-feather, feather, m);
    cov *= dashCov;
  }

  float alpha = v_color.a * cov;
  if (alpha <= 0.004) discard;
  fragColor = vec4(v_color.rgb, alpha);
}
`

