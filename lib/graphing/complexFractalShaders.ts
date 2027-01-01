import {
  extractGlslComplexColorLib,
  extractGlslComplexMathLib,
  extractWgslComplexColorLib,
  extractWgslComplexMathLib,
} from "./complexShaders"
import type {
  ComplexFractalConfig,
  ComplexFractalShaderPayload,
  ComplexRenderConfig,
} from "./complexTypes"
import { getRampDef, makeRamp } from "./ramp"
import type { PlotSceneData } from "./types"

// 104 float32 values = 416 bytes (26 vec4f blocks, 16-byte aligned)
export const COMPLEX_FRACTAL_UNIFORM_FLOATS = 104
export const COMPLEX_FRACTAL_UNIFORM_BYTES = COMPLEX_FRACTAL_UNIFORM_FLOATS * 4
const RAMP_STOP_COUNT = 13

function packSharedFractalTail(
  b: Float32Array,
  cfg: ComplexFractalConfig,
  renderCfg: ComplexRenderConfig,
  hasExplicitDeriv: boolean,
  hasExplicitSecondDeriv: boolean,
) {
  const methodIdx =
    cfg.method === "escapeTime"
      ? 0
      : cfg.method === "newton"
        ? 1
        : cfg.method === "nova"
          ? 2
          : 3
  const maxIter = Math.max(4, Math.min(2000, Math.round(cfg.maxIterations)))
  const escapeR = Math.max(2, cfg.escapeRadius)
  const tol = Math.max(1e-9, cfg.convergenceTolerance)
  const interiorIdx =
    cfg.interiorMode === "black" ? 0 : cfg.interiorMode === "slate" ? 1 : 2
  const rootColorIdx = cfg.rootColorMode === "basinHue" ? 0 : 1
  const domGridIdx =
    renderCfg.domainGrid === "none"
      ? 0
      : renderCfg.domainGrid === "cartesian"
        ? 1
        : 2

  // 12..15: frac0 = (methodIdx, usePixelAsC, maxIter, escapeR2)
  b[12] = methodIdx
  b[13] = cfg.usePixelAsC ? 1 : 0
  b[14] = maxIter
  b[15] = escapeR * escapeR
  // 16..19: frac1 = (escapeR, tol, colorCycles, smoothColoring)
  b[16] = escapeR
  b[17] = tol
  b[18] = Math.max(0.25, cfg.colorCycles)
  b[19] = cfg.smoothColoring ? 1 : 0
  // 20..23: frac2 = (interiorModeIdx, rootColorModeIdx, convShading, convStrength)
  b[20] = interiorIdx
  b[21] = rootColorIdx
  b[22] = cfg.convergenceShading ? 1 : 0
  b[23] = Math.max(0, Math.min(1, cfg.convergenceStrength))
  // 24..27: frac3 = (hasExplicitDeriv, hasExplicitSecondDeriv, 0, 0)
  b[24] = hasExplicitDeriv ? 1 : 0
  b[25] = hasExplicitSecondDeriv ? 1 : 0
  b[26] = 0
  b[27] = 0
  // 28..31: constC = (c.re, c.im, p.re, p.im)
  b[28] = cfg.c.re
  b[29] = cfg.c.im
  b[30] = cfg.p.re
  b[31] = cfg.p.im
  // 32..35: constA = (relaxation.re, relaxation.im, z0.re, z0.im)
  b[32] = cfg.relaxation.re
  b[33] = cfg.relaxation.im
  b[34] = cfg.z0.re
  b[35] = cfg.z0.im
  // 36..39: grid0 = (domGridIdx, 0, 0, 0)
  b[36] = domGridIdx

  // 52..103: rampStops[13]
  const rampFn = makeRamp(getRampDef(cfg.colorRamp), cfg.reverseRamp)
  for (let i = 0; i < RAMP_STOP_COUNT; i++) {
    const t = i / (RAMP_STOP_COUNT - 1)
    const [r, g, bl] = rampFn(t)
    const off = 52 + i * 4
    b[off] = r / 255
    b[off + 1] = g / 255
    b[off + 2] = bl / 255
    b[off + 3] = 1
  }
}

export function packComplexFractalUniforms(
  scene: PlotSceneData,
  cssWidth: number,
  cssHeight: number,
  majorX: number,
  majorY: number,
  payload: ComplexFractalShaderPayload,
  renderCfg: ComplexRenderConfig,
): Float32Array {
  const b = new Float32Array(COMPLEX_FRACTAL_UNIFORM_FLOATS)
  const chPos = scene.pointerScreen

  // 0..3: view0 = (resX, resY, scaleX, scaleY)
  b[0] = cssWidth
  b[1] = cssHeight
  b[2] = scene.transform.scaleX
  b[3] = scene.transform.scaleY
  // 4..7: view1 = (offsetX, offsetY, majorX, majorY)
  b[4] = scene.transform.offsetX
  b[5] = scene.transform.offsetY
  b[6] = majorX
  b[7] = majorY
  // 8..11: pointer = (showCrosshair, ptrX, ptrY, 0)
  b[8] = scene.showCrosshair && chPos ? 1 : 0
  b[9] = chPos ? chPos.x : -9999
  b[10] = chPos ? chPos.y : -9999
  b[11] = 0

  packSharedFractalTail(
    b,
    payload.config,
    renderCfg,
    payload.hasExplicitDeriv,
    payload.hasExplicitSecondDeriv,
  )

  // 40..43: bgColor
  b.set(scene.theme.background, 40)
  // 44..47: axisColor
  b[44] = scene.theme.minorGrid[0]
  b[45] = scene.theme.minorGrid[1]
  b[46] = scene.theme.minorGrid[2]
  b[47] = Math.max(0.14, scene.theme.axis[3] * 0.45)
  // 48..51: crosshairColor
  b.set(scene.theme.crosshair, 48)
  return b
}

export function packComplexFractal3DUniforms(
  payload: ComplexFractalShaderPayload,
  renderCfg: ComplexRenderConfig,
  majorX: number,
  majorY: number,
  opacity: number,
  clampCeiling: number,
  zMinClip: number,
  zMaxClip: number,
): Float32Array {
  const b = new Float32Array(COMPLEX_FRACTAL_UNIFORM_FLOATS)
  // 0..3: view0 = (opacity, clampCeiling, zMinClip, zMaxClip)
  b[0] = opacity
  b[1] = clampCeiling
  b[2] = zMinClip
  b[3] = zMaxClip
  // 4..7: view1 = (0, 0, majorX, majorY)
  b[6] = Math.max(0.05, majorX)
  b[7] = Math.max(0.05, majorY)

  packSharedFractalTail(
    b,
    payload.config,
    renderCfg,
    payload.hasExplicitDeriv,
    payload.hasExplicitSecondDeriv,
  )
  return b
}

function buildWgslFractalCommon(
  payload: ComplexFractalShaderPayload,
  uniformVar: "u" | "cf",
): string {
  const mathLib = extractWgslComplexMathLib("u").replaceAll(
    "u.view0.x",
    `${uniformVar}.view0.x`,
  )
  const colorLib = extractWgslComplexColorLib()
  return /* wgsl */ `
${mathLib}

fn eval_step(z: vec2f, c: vec2f, p: vec2f, a: vec2f, z_prev: vec2f) -> vec2f {
  return ${payload.stepWgsl};
}

fn eval_df_expr(z: vec2f, c: vec2f, p: vec2f, a: vec2f, z_prev: vec2f) -> vec2f {
  return ${payload.derivWgsl};
}

fn eval_ddf_expr(z: vec2f, c: vec2f, p: vec2f, a: vec2f, z_prev: vec2f) -> vec2f {
  return ${payload.secondDerivWgsl};
}

fn eval_df_auto(z: vec2f, c: vec2f, p: vec2f, a: vec2f, z_prev: vec2f) -> vec2f {
  if (${uniformVar}.frac3.x > 0.5) {
    return eval_df_expr(z, c, p, a, z_prev);
  }
  let h = max(1.0e-3, 1.0e-3 * c_abs_s(z));
  let fp = eval_step(z + vec2f(h, 0.0), c, p, a, z_prev);
  let fm = eval_step(z - vec2f(h, 0.0), c, p, a, z_prev);
  return (fp - fm) * (0.5 / h);
}

fn eval_ddf_auto(z: vec2f, fVal: vec2f, c: vec2f, p: vec2f, a: vec2f, z_prev: vec2f) -> vec2f {
  if (${uniformVar}.frac3.y > 0.5) {
    return eval_ddf_expr(z, c, p, a, z_prev);
  }
  let h = max(5.0e-3, 4.0e-3 * c_abs_s(z));
  let fp = eval_step(z + vec2f(h, 0.0), c, p, a, z_prev);
  let fm = eval_step(z - vec2f(h, 0.0), c, p, a, z_prev);
  return (fp - 2.0 * fVal + fm) / (h * h);
}

${colorLib}

fn sampleRamp(tIn: f32) -> vec3f {
  let s = clamp(tIn, 0.0, 1.0) * 12.0;
  let idx = min(11, i32(floor(s)));
  let f = s - f32(idx);
  return mix(${uniformVar}.rampStops[idx].xyz, ${uniformVar}.rampStops[idx + 1].xyz, f);
}

fn eval_fractal_color(zPixel: vec2f) -> vec3f {
  let method = i32(round(${uniformVar}.frac0.x));
  let usePixelAsC = ${uniformVar}.frac0.y > 0.5;
  let maxIter = max(4, min(2000, i32(round(${uniformVar}.frac0.z))));
  let escapeR2 = max(4.0, ${uniformVar}.frac0.w);
  let escapeR = max(2.0, ${uniformVar}.frac1.x);
  let tol = max(1.0e-9, ${uniformVar}.frac1.y);
  let colorCycles = max(0.25, ${uniformVar}.frac1.z);
  let smoothCol = ${uniformVar}.frac1.w > 0.5;
  let interiorMode = i32(round(${uniformVar}.frac2.x));
  let rootColorMode = i32(round(${uniformVar}.frac2.y));
  let convShading = ${uniformVar}.frac2.z > 0.5;
  let convStrength = clamp(${uniformVar}.frac2.w, 0.0, 1.0);

  let pVal = ${uniformVar}.constC.zw;
  let aVal = ${uniformVar}.constA.xy;
  let z0Val = ${uniformVar}.constA.zw;
  let cVal = select(${uniformVar}.constC.xy, zPixel, usePixelAsC);
  var z = select(zPixel, z0Val, usePixelAsC);
  var z_prev = vec2f(0.0, 0.0);

  if (method == 0) {
    var escaped = false;
    var smoothIter = f32(maxIter);
    for (var i: i32 = 0; i < 2000; i = i + 1) {
      if (i >= maxIter) { break; }
      let next = eval_step(z, cVal, pVal, aVal, z_prev);
      if (c_bad(next)) {
        escaped = true;
        smoothIter = f32(i + 1);
        break;
      }
      z_prev = z;
      z = next;
      let r2 = dot(z, z);
      if (r2 > escapeR2) {
        escaped = true;
        let iterF = f32(i + 1);
        if (smoothCol) {
          let deg = max(1.15, select(2.0, abs(pVal.x), abs(pVal.x) > 1.05));
          let r = sqrt(r2);
          let nu = log(max(1.0001, log(max(1.0001, r)) / log(escapeR))) / log(deg);
          smoothIter = max(0.0, iterF + 1.0 - nu);
        } else {
          smoothIter = iterF;
        }
        break;
      }
    }
    if (!escaped) {
      if (interiorMode == 1) { return vec3f(0.16, 0.19, 0.24); }
      if (interiorMode == 2) {
        let h = (atan2(z.y, z.x) + PI) / TAU;
        return sampleRamp(h) * 0.45;
      }
      return vec3f(0.05, 0.06, 0.08);
    }
    let t = fract((smoothIter / f32(maxIter)) * colorCycles);
    return sampleRamp(t);
  }

  // Root-finding methods: 1 = Newton, 2 = Nova, 3 = Halley
  var converged = false;
  var smoothIter = f32(maxIter);
  var lastDelta = 0.0;
  for (var i: i32 = 0; i < 2000; i = i + 1) {
    if (i >= maxIter) { break; }
    let fVal = eval_step(z, cVal, pVal, aVal, z_prev);
    let dfVal = eval_df_auto(z, cVal, pVal, aVal, z_prev);
    if (c_bad(fVal) || c_bad(dfVal)) { break; }
    let dfMag = c_abs_s(dfVal);
    if (dfMag < 1.0e-10) { break; }

    var step = vec2f(0.0, 0.0);
    if (method == 3) {
      let ddfVal = eval_ddf_auto(z, fVal, cVal, pVal, aVal, z_prev);
      let num = 2.0 * c_mul(fVal, dfVal);
      let den = 2.0 * c_square(dfVal) - c_mul(fVal, ddfVal);
      if (c_bad(den) || c_abs_s(den) < 1.0e-12) { break; }
      step = c_mul(aVal, c_div(num, den));
    } else {
      step = c_mul(aVal, c_div(fVal, dfVal));
    }

    var next = z - step;
    if (method == 2) {
      next = next + cVal;
    }
    if (c_bad(next)) { break; }
    let delta = c_abs_s(next - z);
    let prevDelta = lastDelta;
    lastDelta = delta;
    z_prev = z;
    z = next;

    if (delta < tol) {
      converged = true;
      smoothIter = f32(i + 1);
      if (prevDelta > tol && delta > 0.0) {
        let logPrev = log(max(1.0e-12, prevDelta / tol));
        let logCurr = log(max(1.0e-12, tol / max(1.0e-12, delta)));
        let frac = clamp(logPrev / max(1.0e-6, logPrev + logCurr), 0.0, 1.0);
        smoothIter = max(0.0, f32(i) + frac);
      }
      break;
    }
    if (dot(z, z) > escapeR2) { break; }
  }

  if (!converged) {
    return vec3f(0.08, 0.09, 0.11);
  }
  let sig = fract((atan2(z.y, z.x) + PI) / TAU + 0.137 * log(1.0 + c_abs_s(z)));
  var shade = 1.0;
  if (convShading) {
    shade = 1.0 - convStrength * 0.72 * clamp(log(1.0 + smoothIter) / log(1.0 + f32(maxIter)), 0.0, 1.0);
  }
  if (rootColorMode == 0) {
    return oklchToSrgb(0.72 * shade, 0.155 * (0.65 + 0.35 * shade), sig * TAU);
  }
  return sampleRamp(sig) * shade;
}
`
}

function buildGlslFractalCommon(payload: ComplexFractalShaderPayload): string {
  const mathLib = extractGlslComplexMathLib()
  const colorLib = extractGlslComplexColorLib()
  return `
${mathLib}

vec2 eval_step(vec2 z, vec2 c, vec2 p, vec2 a, vec2 z_prev) {
  return ${payload.stepGlsl};
}

vec2 eval_df_expr(vec2 z, vec2 c, vec2 p, vec2 a, vec2 z_prev) {
  return ${payload.derivGlsl};
}

vec2 eval_ddf_expr(vec2 z, vec2 c, vec2 p, vec2 a, vec2 z_prev) {
  return ${payload.secondDerivGlsl};
}

vec2 eval_df_auto(vec2 z, vec2 c, vec2 p, vec2 a, vec2 z_prev, float hasExplicit) {
  if (hasExplicit > 0.5) {
    return eval_df_expr(z, c, p, a, z_prev);
  }
  float h = max(1.0e-3, 1.0e-3 * c_abs_s(z));
  vec2 fp = eval_step(z + vec2(h, 0.0), c, p, a, z_prev);
  vec2 fm = eval_step(z - vec2(h, 0.0), c, p, a, z_prev);
  return (fp - fm) * (0.5 / h);
}

vec2 eval_ddf_auto(vec2 z, vec2 fVal, vec2 c, vec2 p, vec2 a, vec2 z_prev, float hasExplicit) {
  if (hasExplicit > 0.5) {
    return eval_ddf_expr(z, c, p, a, z_prev);
  }
  float h = max(5.0e-3, 4.0e-3 * c_abs_s(z));
  vec2 fp = eval_step(z + vec2(h, 0.0), c, p, a, z_prev);
  vec2 fm = eval_step(z - vec2(h, 0.0), c, p, a, z_prev);
  return (fp - 2.0 * fVal + fm) / (h * h);
}

${colorLib}

vec3 sampleRamp(float tIn, vec4 u_data[26]) {
  float s = clamp(tIn, 0.0, 1.0) * 12.0;
  int idx = int(floor(s));
  if (idx < 0) idx = 0;
  if (idx > 11) idx = 11;
  float f = s - float(idx);
  return mix(u_data[13 + idx].xyz, u_data[14 + idx].xyz, f);
}

vec3 eval_fractal_color(vec2 zPixel, vec4 u_data[26]) {
  vec4 frac0 = u_data[3];
  vec4 frac1 = u_data[4];
  vec4 frac2 = u_data[5];
  vec4 frac3 = u_data[6];
  vec4 constC = u_data[7];
  vec4 constA = u_data[8];

  int method = int(frac0.x + 0.5);
  bool usePixelAsC = frac0.y > 0.5;
  int maxIter = max(4, min(2000, int(frac0.z + 0.5)));
  float escapeR2 = max(4.0, frac0.w);
  float escapeR = max(2.0, frac1.x);
  float tol = max(1.0e-9, frac1.y);
  float colorCycles = max(0.25, frac1.z);
  bool smoothCol = frac1.w > 0.5;
  int interiorMode = int(frac2.x + 0.5);
  int rootColorMode = int(frac2.y + 0.5);
  bool convShading = frac2.z > 0.5;
  float convStrength = clamp(frac2.w, 0.0, 1.0);

  vec2 pVal = constC.zw;
  vec2 aVal = constA.xy;
  vec2 z0Val = constA.zw;
  vec2 cVal = usePixelAsC ? zPixel : constC.xy;
  vec2 z = usePixelAsC ? z0Val : zPixel;
  vec2 z_prev = vec2(0.0, 0.0);

  if (method == 0) {
    bool escaped = false;
    float smoothIter = float(maxIter);
    for (int i = 0; i < 2000; i++) {
      if (i >= maxIter) break;
      vec2 next = eval_step(z, cVal, pVal, aVal, z_prev);
      if (c_bad(next)) {
        escaped = true;
        smoothIter = float(i + 1);
        break;
      }
      z_prev = z;
      z = next;
      float r2 = dot(z, z);
      if (r2 > escapeR2) {
        escaped = true;
        float iterF = float(i + 1);
        if (smoothCol) {
          float deg = max(1.15, abs(pVal.x) > 1.05 ? abs(pVal.x) : 2.0);
          float r = sqrt(r2);
          float nu = log(max(1.0001, log(max(1.0001, r)) / log(escapeR))) / log(deg);
          smoothIter = max(0.0, iterF + 1.0 - nu);
        } else {
          smoothIter = iterF;
        }
        break;
      }
    }
    if (!escaped) {
      if (interiorMode == 1) return vec3(0.16, 0.19, 0.24);
      if (interiorMode == 2) {
        float h = (atan(z.y, z.x) + PI) / TAU;
        return sampleRamp(h, u_data) * 0.45;
      }
      return vec3(0.05, 0.06, 0.08);
    }
    float t = fract((smoothIter / float(maxIter)) * colorCycles);
    return sampleRamp(t, u_data);
  }

  bool converged = false;
  float smoothIter = float(maxIter);
  float lastDelta = 0.0;
  for (int i = 0; i < 2000; i++) {
    if (i >= maxIter) break;
    vec2 fVal = eval_step(z, cVal, pVal, aVal, z_prev);
    vec2 dfVal = eval_df_auto(z, cVal, pVal, aVal, z_prev, frac3.x);
    if (c_bad(fVal) || c_bad(dfVal)) break;
    float dfMag = c_abs_s(dfVal);
    if (dfMag < 1.0e-10) break;

    vec2 step = vec2(0.0, 0.0);
    if (method == 3) {
      vec2 ddfVal = eval_ddf_auto(z, fVal, cVal, pVal, aVal, z_prev, frac3.y);
      vec2 num = 2.0 * c_mul(fVal, dfVal);
      vec2 den = 2.0 * c_square(dfVal) - c_mul(fVal, ddfVal);
      if (c_bad(den) || c_abs_s(den) < 1.0e-12) break;
      step = c_mul(aVal, c_div(num, den));
    } else {
      step = c_mul(aVal, c_div(fVal, dfVal));
    }

    vec2 next = z - step;
    if (method == 2) next = next + cVal;
    if (c_bad(next)) break;
    float delta = c_abs_s(next - z);
    float prevDelta = lastDelta;
    lastDelta = delta;
    z_prev = z;
    z = next;

    if (delta < tol) {
      converged = true;
      smoothIter = float(i + 1);
      if (prevDelta > tol && delta > 0.0) {
        float logPrev = log(max(1.0e-12, prevDelta / tol));
        float logCurr = log(max(1.0e-12, tol / max(1.0e-12, delta)));
        float frac = clamp(logPrev / max(1.0e-6, logPrev + logCurr), 0.0, 1.0);
        smoothIter = max(0.0, float(i) + frac);
      }
      break;
    }
    if (dot(z, z) > escapeR2) break;
  }

  if (!converged) {
    return vec3(0.08, 0.09, 0.11);
  }
  float sig = fract((atan(z.y, z.x) + PI) / TAU + 0.137 * log(1.0 + c_abs_s(z)));
  float shade = 1.0;
  if (convShading) {
    shade = 1.0 - convStrength * 0.72 * clamp(log(1.0 + smoothIter) / log(1.0 + float(maxIter)), 0.0, 1.0);
  }
  if (rootColorMode == 0) {
    return oklchToSrgb(0.72 * shade, 0.155 * (0.65 + 0.35 * shade), sig * TAU);
  }
  return sampleRamp(sig, u_data) * shade;
}
`
}

const WGSL_FRACTAL_UNIFORM_STRUCT = /* wgsl */ `
struct ComplexFractalUniforms {
  view0: vec4f,
  view1: vec4f,
  pointer: vec4f,
  frac0: vec4f,
  frac1: vec4f,
  frac2: vec4f,
  frac3: vec4f,
  constC: vec4f,
  constA: vec4f,
  grid0: vec4f,
  bgColor: vec4f,
  axisColor: vec4f,
  crosshairColor: vec4f,
  rampStops: array<vec4f, 13>,
};
`

export function buildComplexFractalWgslShader(
  payload: ComplexFractalShaderPayload,
): string {
  const common = buildWgslFractalCommon(payload, "u")
  return /* wgsl */ `
${WGSL_FRACTAL_UNIFORM_STRUCT}

@group(0) @binding(0) var<uniform> u: ComplexFractalUniforms;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs_main(@builtin(vertex_index) idx: u32) -> VsOut {
  var positions = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let p = positions[idx];
  var out: VsOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f((p.x + 1.0) * 0.5, (1.0 - p.y) * 0.5);
  return out;
}

${common}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let px = in.uv * u.view0.xy;
  let z = vec2f(
    (px.x - u.view1.x) / u.view0.z,
    (u.view1.y - px.y) / u.view0.w
  );

  var rgb = eval_fractal_color(z);

  let domGrid = i32(round(u.grid0.x));
  if (domGrid == 1) {
    let minorA = max(
      domainGridLine(z.x, u.view1.z / 5.0, u.view0.z, 0.4),
      domainGridLine(z.y, u.view1.w / 5.0, u.view0.w, 0.4)
    );
    let majorA = max(
      domainGridLine(z.x, u.view1.z, u.view0.z, 0.55),
      domainGridLine(z.y, u.view1.w, u.view0.w, 0.55)
    );
    let axA = max(
      1.0 - smoothstep(0.4, 1.5, abs(z.x) * u.view0.z),
      1.0 - smoothstep(0.4, 1.5, abs(z.y) * u.view0.w)
    );
    rgb = mix(rgb, vec3f(1.0), minorA * 0.09);
    rgb = mix(rgb, vec3f(1.0), majorA * 0.19);
    rgb = mix(rgb, vec3f(0.98, 0.99, 1.0), axA * 0.55);
  } else if (domGrid == 2) {
    let scaleAvg = sqrt(u.view0.z * u.view0.w);
    let rW = length(z);
    let rPx = rW * scaleAvg;
    let th = atan2(z.y, z.x);
    let ring = domainGridLine(rW, u.view1.z, scaleAvg, 0.5);
    let spokeStep = PI / 6.0;
    let dAng = abs(fract(th / spokeStep - 0.5) - 0.5) * spokeStep;
    let spoke = (1.0 - smoothstep(0.15, 1.15, dAng * rPx)) * smoothstep(10.0, 26.0, rPx);
    let axA = max(
      1.0 - smoothstep(0.4, 1.5, abs(z.x) * u.view0.z),
      1.0 - smoothstep(0.4, 1.5, abs(z.y) * u.view0.w)
    );
    rgb = mix(rgb, vec3f(1.0), max(ring, spoke) * 0.22);
    rgb = mix(rgb, vec3f(0.98, 0.99, 1.0), axA * 0.5);
  }

  if (u.pointer.x > 0.5) {
    var ch = 0.0;
    if (domGrid == 2) {
      let scaleAvg = sqrt(u.view0.z * u.view0.w);
      let rWorld = length(z);
      let theta = atan2(z.y, z.x);
      let pwx = (u.pointer.y - u.view1.x) / u.view0.z;
      let pwy = (u.view1.y - u.pointer.z) / u.view0.w;
      let rPtr = length(vec2f(pwx, pwy));
      if (rPtr > 0.0001) {
        let arcDist = abs(rWorld - rPtr) * scaleAvg;
        let arcDash = step(0.45, fract((theta * rPtr * scaleAvg) / 10.0));
        let chRing = (1.0 - smoothstep(0.25, 1.0, arcDist)) * arcDash;

        let dir = vec2f(pwx, pwy) / rPtr;
        let proj = dot(z, dir);
        let perp = abs(z.x * dir.y - z.y * dir.x) * scaleAvg;
        let rayDash = step(0.45, fract((max(proj, 0.0) * scaleAvg) / 10.0));
        let rayMask = step(-0.0001, proj);
        let chRay = (1.0 - smoothstep(0.25, 1.0, perp)) * rayDash * rayMask;
        ch = max(chRing, chRay);
      }
    } else {
      let dx = abs(px.x - u.pointer.y);
      let dy = abs(px.y - u.pointer.z);
      let dashX = step(0.45, fract(px.y / 10.0));
      let dashY = step(0.45, fract(px.x / 10.0));
      ch = max((1.0 - smoothstep(0.25, 1.0, dx)) * dashX, (1.0 - smoothstep(0.25, 1.0, dy)) * dashY);
    }
    rgb = mix(rgb, vec3f(1.0), ch * 0.55);
  }

  return vec4f(rgb, 1.0);
}
`
}

export function buildComplexFractalGlslFragment(
  payload: ComplexFractalShaderPayload,
): string {
  const common = buildGlslFractalCommon(payload)
  return `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec4 u_data[26];

${common}

void main() {
  vec4 view0 = u_data[0];
  vec4 view1 = u_data[1];
  vec4 ptr = u_data[2];
  vec4 grid0 = u_data[9];

  vec2 px = v_uv * view0.xy;
  vec2 z = vec2(
    (px.x - view1.x) / view0.z,
    (view1.y - px.y) / view0.w
  );

  vec3 rgb = eval_fractal_color(z, u_data);

  int domGrid = int(grid0.x + 0.5);
  if (domGrid == 1) {
    float minorA = max(
      domainGridLine(z.x, view1.z / 5.0, view0.z, 0.4),
      domainGridLine(z.y, view1.w / 5.0, view0.w, 0.4)
    );
    float majorA = max(
      domainGridLine(z.x, view1.z, view0.z, 0.55),
      domainGridLine(z.y, view1.w, view0.w, 0.55)
    );
    float axA = max(
      1.0 - smoothstep(0.4, 1.5, abs(z.x) * view0.z),
      1.0 - smoothstep(0.4, 1.5, abs(z.y) * view0.w)
    );
    rgb = mix(rgb, vec3(1.0), minorA * 0.09);
    rgb = mix(rgb, vec3(1.0), majorA * 0.19);
    rgb = mix(rgb, vec3(0.98, 0.99, 1.0), axA * 0.55);
  } else if (domGrid == 2) {
    float scaleAvg = sqrt(view0.z * view0.w);
    float rW = length(z);
    float rPx = rW * scaleAvg;
    float th = atan(z.y, z.x);
    float ring = domainGridLine(rW, view1.z, scaleAvg, 0.5);
    float spokeStep = PI / 6.0;
    float dAng = abs(fract(th / spokeStep - 0.5) - 0.5) * spokeStep;
    float spoke = (1.0 - smoothstep(0.15, 1.15, dAng * rPx)) * smoothstep(10.0, 26.0, rPx);
    float axA = max(
      1.0 - smoothstep(0.4, 1.5, abs(z.x) * view0.z),
      1.0 - smoothstep(0.4, 1.5, abs(z.y) * view0.w)
    );
    rgb = mix(rgb, vec3(1.0), max(ring, spoke) * 0.22);
    rgb = mix(rgb, vec3(0.98, 0.99, 1.0), axA * 0.5);
  }

  if (ptr.x > 0.5) {
    float ch = 0.0;
    if (domGrid == 2) {
      float scaleAvg = sqrt(view0.z * view0.w);
      float rWorld = length(z);
      float theta = atan(z.y, z.x);
      float pwx = (ptr.y - view1.x) / view0.z;
      float pwy = (view1.y - ptr.z) / view0.w;
      float rPtr = length(vec2(pwx, pwy));
      if (rPtr > 0.0001) {
        float arcDist = abs(rWorld - rPtr) * scaleAvg;
        float arcDash = step(0.45, fract((theta * rPtr * scaleAvg) / 10.0));
        float chRing = (1.0 - smoothstep(0.25, 1.0, arcDist)) * arcDash;

        vec2 dir = vec2(pwx, pwy) / rPtr;
        float proj = dot(z, dir);
        float perp = abs(z.x * dir.y - z.y * dir.x) * scaleAvg;
        float rayDash = step(0.45, fract((max(proj, 0.0) * scaleAvg) / 10.0));
        float rayMask = step(-0.0001, proj);
        float chRay = (1.0 - smoothstep(0.25, 1.0, perp)) * rayDash * rayMask;
        ch = max(chRing, chRay);
      }
    } else {
      float dx = abs(px.x - ptr.y);
      float dy = abs(px.y - ptr.z);
      float dashX = step(0.45, fract(px.y / 10.0));
      float dashY = step(0.45, fract(px.x / 10.0));
      ch = max((1.0 - smoothstep(0.25, 1.0, dx)) * dashX, (1.0 - smoothstep(0.25, 1.0, dy)) * dashY);
    }
    rgb = mix(rgb, vec3(1.0), ch * 0.55);
  }

  fragColor = vec4(rgb, 1.0);
}
`
}

// ============================================================================
// 3D Per-Fragment Complex Fractal Shading (WebGPU + WebGL2)
// ============================================================================

export function buildComplexFractal3DWgslShader(
  payload: ComplexFractalShaderPayload,
): string {
  const common = buildWgslFractalCommon(payload, "cf")
  return /* wgsl */ `
struct Scene3D {
  viewProj: mat4x4f,
  eyeAndWire: vec4f,      // xyz = eye, w = wireframeWeight
  keyDirAndTheme: vec4f,  // xyz = keyLight dir, w = isDark (0/1)
  bgColor: vec4f,
};

${WGSL_FRACTAL_UNIFORM_STRUCT}

@group(0) @binding(0) var<uniform> u: Scene3D;
@group(0) @binding(1) var<uniform> cf: ComplexFractalUniforms;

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

${common}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let z = vec2f(in.worldPos.x, in.worldPos.y);

  // Unconditional fwidth derivatives before any branches (WebGPU uniform control flow)
  let fwZ = fwidth(z);
  let fwBary = fwidth(in.bary);
  let fwDomainMajor = max(fwidth(z.x / max(0.05, cf.view1.z)), fwidth(z.y / max(0.05, cf.view1.w)));
  let fwDomainMinor = fwDomainMajor * 5.0;
  let rWorld = length(z);
  let fwDomainR = fwidth(rWorld / max(0.05, cf.view1.z));
  let thetaDom = atan2(z.y, z.x);
  let domAngNorm = (thetaDom + PI) / TAU;
  let fwDomainAng = min(fwidth(domAngNorm), fwidth(fract(domAngNorm + 0.5))) * 12.0;
  let fwDomAx = min(abs(z.x) / max(fwZ.x, 1.0e-5), abs(z.y) / max(fwZ.y, 1.0e-5));

  var base = eval_fractal_color(z);

  let domGrid = i32(round(cf.grid0.x));
  if (domGrid == 1) {
    let mx = max(
      lineFromDeriv(z.x / max(0.05, cf.view1.z), fwDomainMajor, 0.35),
      lineFromDeriv(z.y / max(0.05, cf.view1.w), fwDomainMajor, 0.35)
    );
    let mn = max(
      lineFromDeriv((z.x * 5.0) / max(0.05, cf.view1.z), fwDomainMinor, 0.25),
      lineFromDeriv((z.y * 5.0) / max(0.05, cf.view1.w), fwDomainMinor, 0.25)
    );
    let axA = 1.0 - smoothstep(0.45, 1.4, fwDomAx);
    base = mix(base, vec3f(1.0), mn * 0.08);
    base = mix(base, vec3f(1.0), mx * 0.17);
    base = mix(base, vec3f(0.98, 0.99, 1.0), axA * 0.35);
  } else if (domGrid == 2) {
    let ring = lineFromDeriv(rWorld / max(0.05, cf.view1.z), fwDomainR, 0.38);
    let spoke = lineFromDeriv(domAngNorm * 12.0, fwDomainAng, 0.32) * smoothstep(0.08, 0.28, rWorld);
    let axA = 1.0 - smoothstep(0.45, 1.4, fwDomAx);
    base = mix(base, vec3f(1.0), max(ring, spoke) * 0.2);
    base = mix(base, vec3f(0.98, 0.99, 1.0), axA * 0.32);
  }

  if (abs(in.worldPos.z) >= cf.view0.y - 0.015 || in.worldPos.z <= cf.view0.z + 0.008 || in.worldPos.z >= cf.view0.w - 0.008) {
    base = mix(base, vec3f(0.96, 0.94, 0.94), 0.16);
  }

  let V = normalize(u.eyeAndWire.xyz - in.worldPos);
  var N = in.worldNormal;
  let nLen = length(N);
  if (nLen > 1.0e-5) { N = N / nLen; } else { N = vec3f(0.0, 0.0, 1.0); }
  if (dot(N, V) < 0.0) { N = -N; }

  let keyDir = normalize(u.keyDirAndTheme.xyz);
  let fillDir = normalize(vec3f(-0.65, -0.55, 0.48));
  let rimDir = normalize(vec3f(-0.3, 0.85, -0.25));
  let diffKey = max(dot(N, keyDir), 0.0);
  let diffFill = max(dot(N, fillDir), 0.0);
  let rim = pow(max(1.0 - abs(dot(N, V)), 0.0), 2.8) * 0.22;
  let H = normalize(keyDir + V);
  let spec = pow(max(dot(N, H), 0.0), 36.0) * 0.18;
  let ambient = select(0.44, 0.36, u.keyDirAndTheme.w > 0.5);
  var rgb = clamp(
    base * (ambient + 0.50 * diffKey + 0.20 * diffFill) +
      vec3f(1.0, 0.97, 0.92) * spec +
      vec3f(0.76, 0.86, 1.0) * rim * (0.4 + 0.6 * max(dot(N, rimDir), 0.0)),
    vec3f(0.0),
    vec3f(1.0)
  );

  var alpha = in.color.a;
  if (u.eyeAndWire.w > 0.01) {
    let edge = min(min(in.bary.x / max(fwBary.x, 1.0e-4), in.bary.y / max(fwBary.y, 1.0e-4)), in.bary.z / max(fwBary.z, 1.0e-4));
    let wire = 1.0 - smoothstep(0.45, 1.35, edge);
    let wireColor = select(vec3f(0.08, 0.10, 0.14), vec3f(0.95, 0.97, 1.0), u.keyDirAndTheme.w > 0.5);
    rgb = mix(rgb, wireColor, wire * 0.52 * u.eyeAndWire.w);
    alpha = max(alpha, wire * 0.72 * u.eyeAndWire.w);
  }
  return vec4f(rgb, alpha);
}
`
}

export function buildComplexFractal3DGlslFragment(
  payload: ComplexFractalShaderPayload,
): string {
  const common = buildGlslFractalCommon(payload)
  return `#version 300 es
precision highp float;
uniform vec4 u_eyeAndWire;
uniform vec4 u_keyDirAndTheme;
uniform vec4 u_cfg[26];
in vec3 v_worldPos;
in vec3 v_normal;
in vec4 v_color;
in vec3 v_bary;
out vec4 fragColor;

${common}

void main() {
  vec4 view0 = u_cfg[0];
  vec4 view1 = u_cfg[1];
  vec4 grid0 = u_cfg[9];

  vec2 z = vec2(v_worldPos.x, v_worldPos.y);
  vec2 fwZ = fwidth(z);
  vec3 fwBary = fwidth(v_bary);
  float fwDomainMajor = max(fwidth(z.x / max(0.05, view1.z)), fwidth(z.y / max(0.05, view1.w)));
  float fwDomainMinor = fwDomainMajor * 5.0;
  float rWorld = length(z);
  float fwDomainR = fwidth(rWorld / max(0.05, view1.z));
  float thetaDom = atan(z.y, z.x);
  float domAngNorm = (thetaDom + PI) / TAU;
  float fwDomainAng = min(fwidth(domAngNorm), fwidth(fract(domAngNorm + 0.5))) * 12.0;
  float fwDomAx = min(abs(z.x) / max(fwZ.x, 1.0e-5), abs(z.y) / max(fwZ.y, 1.0e-5));

  vec3 base = eval_fractal_color(z, u_cfg);

  int domGrid = int(grid0.x + 0.5);
  if (domGrid == 1) {
    float mx = max(
      lineFromDeriv(z.x / max(0.05, view1.z), fwDomainMajor, 0.35),
      lineFromDeriv(z.y / max(0.05, view1.w), fwDomainMajor, 0.35)
    );
    float mn = max(
      lineFromDeriv((z.x * 5.0) / max(0.05, view1.z), fwDomainMinor, 0.25),
      lineFromDeriv((z.y * 5.0) / max(0.05, view1.w), fwDomainMinor, 0.25)
    );
    float axA = 1.0 - smoothstep(0.45, 1.4, fwDomAx);
    base = mix(base, vec3(1.0), mn * 0.08);
    base = mix(base, vec3(1.0), mx * 0.17);
    base = mix(base, vec3(0.98, 0.99, 1.0), axA * 0.35);
  } else if (domGrid == 2) {
    float ring = lineFromDeriv(rWorld / max(0.05, view1.z), fwDomainR, 0.38);
    float spoke = lineFromDeriv(domAngNorm * 12.0, fwDomainAng, 0.32) * smoothstep(0.08, 0.28, rWorld);
    float axA = 1.0 - smoothstep(0.45, 1.4, fwDomAx);
    base = mix(base, vec3(1.0), max(ring, spoke) * 0.2);
    base = mix(base, vec3(0.98, 0.99, 1.0), axA * 0.32);
  }

  if (abs(v_worldPos.z) >= view0.y - 0.015 || v_worldPos.z <= view0.z + 0.008 || v_worldPos.z >= view0.w - 0.008) {
    base = mix(base, vec3(0.96, 0.94, 0.94), 0.16);
  }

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
  float rim = pow(max(1.0 - abs(dot(N, V)), 0.0), 2.8) * 0.22;
  vec3 H = normalize(keyDir + V);
  float spec = pow(max(dot(N, H), 0.0), 36.0) * 0.18;
  float ambient = u_keyDirAndTheme.w > 0.5 ? 0.36 : 0.44;
  vec3 rgb = clamp(
    base * (ambient + 0.50 * diffKey + 0.20 * diffFill) +
      vec3(1.0, 0.97, 0.92) * spec +
      vec3(0.76, 0.86, 1.0) * rim * (0.4 + 0.6 * max(dot(N, rimDir), 0.0)),
    vec3(0.0),
    vec3(1.0)
  );

  float alpha = v_color.a;
  if (u_eyeAndWire.w > 0.01) {
    float edge = min(min(v_bary.x / max(fwBary.x, 1.0e-4), v_bary.y / max(fwBary.y, 1.0e-4)), v_bary.z / max(fwBary.z, 1.0e-4));
    float wire = 1.0 - smoothstep(0.45, 1.35, edge);
    vec3 wireColor = u_keyDirAndTheme.w > 0.5 ? vec3(0.95, 0.97, 1.0) : vec3(0.08, 0.10, 0.14);
    rgb = mix(rgb, wireColor, wire * 0.52 * u_eyeAndWire.w);
    alpha = max(alpha, wire * 0.72 * u_eyeAndWire.w);
  }
  fragColor = vec4(rgb, alpha);
}
`
}
