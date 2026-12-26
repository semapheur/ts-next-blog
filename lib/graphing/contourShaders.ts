import { parse } from "mathjs";
import type { Scalar2DEvaluator } from "./mathEngine";
import type { ContourGpuLayer, ViewTransform, WorldBounds } from "./types";

// ============================================================================
// Scalar 2D Expression -> WGSL / GLSL Translator (for GPU Anti-Moiré Contours)
// ============================================================================

export interface CompiledGpuScalarExpr {
  exprKey: string;
  wgslExpr: string;
  glslExpr: string;
}

function fmtFloat(n: number): string | null {
  if (!Number.isFinite(n)) return null;
  if (Object.is(n, -0) || n === 0) return "0.0";
  const s = n.toString();
  if (/[.eE]/.test(s)) {
    if (!s.includes(".") && /[eE]/.test(s)) {
      return s.replace(/([eE])/, ".0$1");
    }
    return s;
  }
  return `${s}.0`;
}

type Lang = "wgsl" | "glsl";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function translateNode(
  node: any,
  lang: Lang,
  params: Record<string, number>,
): string | null {
  if (!node) return null;

  if (node.isParenthesisNode) {
    const inner = translateNode(node.content, lang, params);
    return inner ? `(${inner})` : null;
  }

  if (node.isConstantNode) {
    const val = Number(node.value);
    return fmtFloat(val);
  }

  if (node.isSymbolNode) {
    const name = String(node.name);
    if (name === "x") return "x";
    if (name === "y") return "y";
    if (name === "pi" || name === "PI") return "3.141592653589793";
    if (name === "e" || name === "E") return "2.718281828459045";
    if (name === "tau" || name === "TAU") return "6.283185307179586";
    if (name === "phi" || name === "PHI") return "1.618033988749895";
    if (Object.prototype.hasOwnProperty.call(params, name)) {
      const lit = fmtFloat(params[name]);
      return lit ? `(${lit})` : null;
    }
    return null;
  }

  if (node.isOperatorNode) {
    const op = String(node.op);
    const args: unknown[] = node.args ?? [];
    if (args.length === 1) {
      const a = translateNode(args[0], lang, params);
      if (!a) return null;
      if (op === "+") return `(${a})`;
      if (op === "-") return `(-(${a}))`;
      return null;
    }
    if (args.length === 2) {
      const a = translateNode(args[0], lang, params);
      const b = translateNode(args[1], lang, params);
      if (!a || !b) return null;
      if (op === "+" || op === "-" || op === "*" || op === "/") {
        return `((${a}) ${op} (${b}))`;
      }
      if (op === "^") return `s_pow(${a}, ${b})`;
      if (op === "%") return `s_mod(${a}, ${b})`;
      return null;
    }
    return null;
  }

  if (node.isFunctionNode) {
    const name = String(node.fn?.name ?? "").toLowerCase();
    const rawArgs: unknown[] = node.args ?? [];
    const args: string[] = [];
    for (const arg of rawArgs) {
      const t = translateNode(arg, lang, params);
      if (!t) return null;
      args.push(t);
    }

    if (args.length === 1) {
      const a = args[0];
      switch (name) {
        case "sin":
        case "cos":
        case "tan":
        case "sinh":
        case "cosh":
        case "tanh":
        case "exp":
        case "abs":
        case "floor":
        case "ceil":
        case "round":
          return `${name}(${a})`;
        case "sign":
          return `s_sign(${a})`;
        case "asin":
          return `asin(clamp(${a}, -1.0, 1.0))`;
        case "acos":
          return `acos(clamp(${a}, -1.0, 1.0))`;
        case "atan":
          return `atan(${a})`;
        case "asinh":
          return `s_asinh(${a})`;
        case "acosh":
          return `s_acosh(${a})`;
        case "atanh":
          return `s_atanh(${a})`;
        case "expm1":
          return `(exp(${a}) - 1.0)`;
        case "log":
        case "ln":
          return `s_log(${a})`;
        case "log2":
          return `s_log2(${a})`;
        case "log10":
          return `(s_log(${a}) * 0.4342944819032518)`;
        case "sqrt":
          return `s_sqrt(${a})`;
        case "cbrt":
          return `s_cbrt(${a})`;
        default:
          return null;
      }
    }

    if (args.length === 2) {
      const [a, b] = args;
      switch (name) {
        case "atan2":
          return lang === "wgsl" ? `atan2(${a}, ${b})` : `s_atan2(${a}, ${b})`;
        case "mod":
          return `s_mod(${a}, ${b})`;
        case "min":
          return `min(${a}, ${b})`;
        case "max":
          return `max(${a}, ${b})`;
        case "pow":
          return `s_pow(${a}, ${b})`;
        case "hypot":
          return `length(${lang === "wgsl" ? "vec2f" : "vec2"}(${a}, ${b}))`;
        case "log":
          return `(s_log(${a}) / s_log(${b}))`;
        default:
          return null;
      }
    }

    if (args.length === 3 && name === "clamp") {
      return `clamp(${args[0]}, ${args[1]}, ${args[2]})`;
    }

    return null;
  }

  return null;
}

/**
 * Translates a real 2D scalar mathjs expression (in x, y, and numeric parameters)
 * into WGSL and GLSL ES 3.00 expressions. Returns null if the expression uses
 * unsupported syntax or functions so callers can fall back to CPU marching squares.
 */
export function compileScalarFieldToGpu(
  expression: string,
  paramValues?: Record<string, number>,
): CompiledGpuScalarExpr | null {
  const trimmed = expression.trim();
  if (!trimmed) return null;
  const scope: Record<string, number> = {};
  if (paramValues) {
    for (const key of Object.keys(paramValues).sort()) {
      const v = paramValues[key];
      if (Number.isFinite(v)) scope[key] = v;
    }
  }
  let ast: unknown;
  try {
    ast = parse(trimmed);
  } catch {
    return null;
  }
  const wgslExpr = translateNode(ast, "wgsl", scope);
  const glslExpr = translateNode(ast, "glsl", scope);
  if (!wgslExpr || !glslExpr) return null;
  const paramKey = Object.entries(scope)
    .map(([k, v]) => `${k}=${v}`)
    .join(",");
  return {
    exprKey: paramKey ? `${trimmed}@@${paramKey}` : trimmed,
    wgslExpr,
    glslExpr,
  };
}

/**
 * Fast finite scalar range estimate over visible world bounds.
 * Used to place evenly spaced contour levels without running full CPU marching squares.
 */
export function estimateScalarRange(
  fn: Scalar2DEvaluator,
  bounds: WorldBounds,
  cols = 64,
  rows = 48,
): { min: number; max: number } | null {
  if (
    !Number.isFinite(bounds.xMin) ||
    !Number.isFinite(bounds.xMax) ||
    !Number.isFinite(bounds.yMin) ||
    !Number.isFinite(bounds.yMax) ||
    bounds.xMax <= bounds.xMin ||
    bounds.yMax <= bounds.yMin
  ) {
    return null;
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  const dx = bounds.xMax - bounds.xMin;
  const dy = bounds.yMax - bounds.yMin;
  for (let r = 0; r <= rows; r++) {
    const wy = bounds.yMax - (dy * r) / rows;
    for (let c = 0; c <= cols; c++) {
      const wx = bounds.xMin + (dx * c) / cols;
      const z = fn(wx, wy);
      if (Number.isFinite(z) && Math.abs(z) < 1e15) {
        if (z < min) min = z;
        if (z > max) max = z;
      }
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return null;
  }
  return { min, max };
}

// ============================================================================
// Uniform Packing (64 bytes = 4 × vec4f)
// ============================================================================

export const CONTOUR_UNIFORM_FLOATS = 16;
export const CONTOUR_UNIFORM_BYTES = CONTOUR_UNIFORM_FLOATS * 4;

export function packContourUniforms(
  layer: ContourGpuLayer,
  transform: ViewTransform,
  cssWidth: number,
  cssHeight: number,
  dpr = 1,
): Float32Array {
  const u = new Float32Array(CONTOUR_UNIFORM_FLOATS);
  u[0] = Math.max(1, cssWidth);
  u[1] = Math.max(1, cssHeight);
  u[2] = Math.max(1e-9, transform.scaleX);
  u[3] = Math.max(1e-9, transform.scaleY);
  u[4] = transform.offsetX;
  u[5] = transform.offsetY;
  u[6] = layer.min;
  u[7] = layer.max;
  u[8] = Math.max(2, Math.min(28, Math.round(layer.levels)));
  u[9] = Math.max(0.5, layer.halfWidth);
  u[10] = layer.useColormap ? 1 : 0;
  u[11] = Math.max(1, dpr);
  u[12] = layer.color[0];
  u[13] = layer.color[1];
  u[14] = layer.color[2];
  u[15] = layer.color[3];
  return u;
}

// ============================================================================
// Anti-Moiré Per-Pixel Contour Shaders (WGSL + GLSL ES 3.00)
// ============================================================================
//
// Why this eliminates zoom-out moiré:
//   1. Evaluates f(x, y) per pixel instead of a coarse CPU marching-squares grid.
//   2. Combines hardware fwidth(u) with 6 incommensurate sub-pixel taps spanning
//      each pixel footprint so high-frequency periodic waves (sin(x)*cos(y),
//      sin(x^2+y^2), etc.) cannot slip between uniform grid samples and create
//      beat-frequency moiré patterns.
//   3. Uses crisp analytical SDF thickness when lines are well-separated, and
//      smoothly crossfades to a gentle mean-value tint as line spacing approaches
//      the Nyquist limit (gradPx in 0.35..0.82 lines/px).

export function buildContourWgslShader(wgslExpr: string): string {
  return /* wgsl */ `
struct ContourUniforms {
  view0: vec4f, // cssW, cssH, scaleX, scaleY
  view1: vec4f, // offsetX, offsetY, minVal, maxVal
  style: vec4f, // numLevels, halfWidthCssPx, useColormap, dpr
  color: vec4f, // baseColor RGBA
};

@group(0) @binding(0) var<uniform> u: ContourUniforms;
@group(0) @binding(1) var uRampSampler: sampler;
@group(0) @binding(2) var uRampTex: texture_2d<f32>;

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

fn s_is_bad(v: f32) -> bool {
  return !(abs(v) < 1.0e15);
}

fn s_sign(v: f32) -> f32 {
  if (v > 0.0) { return 1.0; }
  if (v < 0.0) { return -1.0; }
  return 0.0;
}

fn s_mod(a: f32, b: f32) -> f32 {
  if (abs(b) < 1.0e-30) { return 1.0e20; }
  return a - b * floor(a / b);
}

fn s_log(v: f32) -> f32 {
  if (v <= 0.0) { return 1.0e20; }
  return log(v);
}

fn s_log2(v: f32) -> f32 {
  if (v <= 0.0) { return 1.0e20; }
  return log2(v);
}

fn s_sqrt(v: f32) -> f32 {
  if (v < 0.0) { return 1.0e20; }
  return sqrt(v);
}

fn s_cbrt(v: f32) -> f32 {
  if (v == 0.0) { return 0.0; }
  return s_sign(v) * pow(abs(v), 1.0 / 3.0);
}

fn s_asinh(v: f32) -> f32 {
  return log(v + sqrt(v * v + 1.0));
}

fn s_acosh(v: f32) -> f32 {
  if (v < 1.0) { return 1.0e20; }
  return log(v + sqrt(max(0.0, v * v - 1.0)));
}

fn s_atanh(v: f32) -> f32 {
  if (abs(v) >= 1.0) { return 1.0e20; }
  return 0.5 * log((1.0 + v) / (1.0 - v));
}

fn s_pow(a: f32, b: f32) -> f32 {
  if (a == 0.0) {
    if (b == 0.0) { return 1.0; }
    if (b > 0.0) { return 0.0; }
    return 1.0e20;
  }
  if (a > 0.0) {
    return pow(a, b);
  }
  let rb = round(b);
  if (abs(b - rb) < 1.0e-5) {
    let p = pow(-a, rb);
    let parity = abs(s_mod(rb, 2.0));
    return select(p, -p, parity > 0.5);
  }
  return 1.0e20;
}

fn eval_f(x: f32, y: f32) -> f32 {
  return ${wgslExpr};
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let px = in.uv * u.view0.xy;
  let invSX = 1.0 / max(u.view0.z, 1.0e-9);
  let invSY = 1.0 / max(u.view0.w, 1.0e-9);
  let wx = (px.x - u.view1.x) * invSX;
  let wy = (u.view1.y - px.y) * invSY;

  let minVal = u.view1.z;
  let maxVal = u.view1.w;
  let span = max(maxVal - minVal, 1.0e-12);
  let numLevels = max(2.0, u.style.x);
  let scaleToLevel = (numLevels + 1.0) / span;

  // Evaluate center + 6 incommensurate sub-pixel taps to detect sub-pixel aliasing
  let v0 = eval_f(wx, wy);
  let v1 = eval_f(wx + 0.311 * invSX, wy + 0.193 * invSY);
  let v2 = eval_f(wx - 0.271 * invSX, wy + 0.347 * invSY);
  let v3 = eval_f(wx - 0.389 * invSX, wy - 0.173 * invSY);
  let v4 = eval_f(wx + 0.197 * invSX, wy - 0.409 * invSY);
  let v5 = eval_f(wx + 0.117 * invSX, wy + 0.073 * invSY);
  let v6 = eval_f(wx - 0.083 * invSX, wy + 0.131 * invSY);

  let bad0 = s_is_bad(v0);
  let badAny = bad0 || s_is_bad(v1) || s_is_bad(v2) || s_is_bad(v3) || s_is_bad(v4) || s_is_bad(v5) || s_is_bad(v6);

  let sv0 = select(v0, minVal, bad0);
  let u0 = (sv0 - minVal) * scaleToLevel;

  // Unconditional derivative calls (uniform control flow required by WebGPU/WGSL)
  let fw = fwidth(u0);

  let sv1 = select(v1, sv0, s_is_bad(v1));
  let sv2 = select(v2, sv0, s_is_bad(v2));
  let sv3 = select(v3, sv0, s_is_bad(v3));
  let sv4 = select(v4, sv0, s_is_bad(v4));
  let sv5 = select(v5, sv0, s_is_bad(v5));
  let sv6 = select(v6, sv0, s_is_bad(v6));

  let uMin = min(min(min(sv0, sv1), min(sv2, sv3)), min(min(sv4, sv5), sv6));
  let uMax = max(max(max(sv0, sv1), max(sv2, sv3)), max(max(sv4, sv5), sv6));
  let localSpan = (uMax - uMin) * scaleToLevel;

  // Mean normalized value for smooth anti-moiré wash & colormap lookup
  let meanVal = (sv0 + sv1 + sv2 + sv3 + sv4 + sv5 + sv6) * (1.0 / 7.0);
  let lineLevel = clamp(round(u0), 1.0, numLevels);
  let levelFrac = lineLevel / (numLevels + 1.0);
  let meanFrac = clamp((meanVal - minVal) / span, 0.0, 1.0);

  let nyquistMetric = max(fw, localSpan * (1.15 / max(u.style.w, 1.0)));
  let nyquistWash = smoothstep(0.32, 0.85, nyquistMetric);
  let lineFade = 1.0 - smoothstep(0.32, 0.78, nyquistMetric);

  // Unconditional texture sample in uniform control flow
  let rampU = clamp(mix(levelFrac, meanFrac, nyquistWash), 0.0, 1.0);
  let sampledRamp = textureSample(uRampTex, uRampSampler, vec2f(rampU, 0.5)).rgb;

  if (bad0) {
    discard;
  }

  let dpr = max(u.style.w, 1.0);
  let levelVal = minVal + levelFrac * span;
  let isZero = abs(levelVal) < span / (numLevels * 4.0);
  let hw = u.style.y * dpr * select(1.0, 1.4, isZero);

  // Distance to nearest integer contour level in framebuffer pixels
  let distLevel = abs(fract(u0 - 0.5) - 0.5);
  let inRange = step(0.45, u0) * step(u0, numLevels + 0.55);
  let safeFw = max(fw, 1.0e-5);
  let distPx = distLevel / safeFw;

  // Avoid wild thick blobs across discontinuities where neighboring pixels jump sharply
  let discFade = select(1.0, 1.0 - smoothstep(numLevels * 0.5, numLevels * 1.5, localSpan), badAny);

  let feather = max(0.55, 0.65 * dpr);
  let lineCov = (1.0 - smoothstep(hw - feather * 0.75, hw + feather, distPx)) * inRange * lineFade * discFade;
  let zeroAlphaBoost = select(1.0, select(1.15, 1.12, u.style.z > 0.5), isZero);
  let lineAlpha = min(1.0, u.color.a * zeroAlphaBoost) * lineCov;

  // Gentle anti-moiré wash replaces lines smoothly once spacing drops past Nyquist
  let washStrength = select(0.14, 0.24, u.style.z > 0.5);
  let washAlpha = u.color.a * washStrength * nyquistWash * discFade * select(1.0, 0.0, badAny);

  let alpha = max(lineAlpha, washAlpha);
  if (alpha <= 0.004) {
    discard;
  }

  let rgb = select(u.color.rgb, sampledRamp, u.style.z > 0.5);
  return vec4f(rgb, alpha);
}
`;
}

export const CONTOUR_GLSL_VS = `#version 300 es
precision highp float;
in vec2 a_position;
out vec2 v_uv;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_uv = vec2((a_position.x + 1.0) * 0.5, (1.0 - a_position.y) * 0.5);
}
`;

export function buildContourGlslFragment(glslExpr: string): string {
  return `#version 300 es
precision highp float;
uniform vec4 u_data[4];
uniform sampler2D u_ramp;
in vec2 v_uv;
out vec4 fragColor;

bool s_is_bad(float v) {
  return !(abs(v) < 1.0e15);
}

float s_sign(float v) {
  if (v > 0.0) return 1.0;
  if (v < 0.0) return -1.0;
  return 0.0;
}

float s_mod(float a, float b) {
  if (abs(b) < 1.0e-30) return 1.0e20;
  return a - b * floor(a / b);
}

float s_log(float v) {
  if (v <= 0.0) return 1.0e20;
  return log(v);
}

float s_log2(float v) {
  if (v <= 0.0) return 1.0e20;
  return log2(v);
}

float s_sqrt(float v) {
  if (v < 0.0) return 1.0e20;
  return sqrt(v);
}

float s_cbrt(float v) {
  if (v == 0.0) return 0.0;
  return s_sign(v) * pow(abs(v), 1.0 / 3.0);
}

float s_atan2(float y, float x) {
  if (x == 0.0 && y == 0.0) return 0.0;
  return atan(y, x);
}

float s_asinh(float v) {
  return log(v + sqrt(v * v + 1.0));
}

float s_acosh(float v) {
  if (v < 1.0) return 1.0e20;
  return log(v + sqrt(max(0.0, v * v - 1.0)));
}

float s_atanh(float v) {
  if (abs(v) >= 1.0) return 1.0e20;
  return 0.5 * log((1.0 + v) / (1.0 - v));
}

float s_pow(float a, float b) {
  if (a == 0.0) {
    if (b == 0.0) return 1.0;
    if (b > 0.0) return 0.0;
    return 1.0e20;
  }
  if (a > 0.0) {
    return pow(a, b);
  }
  float rb = floor(b + 0.5);
  if (abs(b - rb) < 1.0e-5) {
    float p = pow(-a, rb);
    float parity = abs(s_mod(rb, 2.0));
    return parity > 0.5 ? -p : p;
  }
  return 1.0e20;
}

float eval_f(float x, float y) {
  return ${glslExpr};
}

void main() {
  vec4 view0 = u_data[0];
  vec4 view1 = u_data[1];
  vec4 style = u_data[2];
  vec4 baseColor = u_data[3];

  vec2 px = v_uv * view0.xy;
  float invSX = 1.0 / max(view0.z, 1.0e-9);
  float invSY = 1.0 / max(view0.w, 1.0e-9);
  float wx = (px.x - view1.x) * invSX;
  float wy = (view1.y - px.y) * invSY;

  float minVal = view1.z;
  float maxVal = view1.w;
  float span = max(maxVal - minVal, 1.0e-12);
  float numLevels = max(2.0, style.x);
  float scaleToLevel = (numLevels + 1.0) / span;

  float v0 = eval_f(wx, wy);
  float v1 = eval_f(wx + 0.311 * invSX, wy + 0.193 * invSY);
  float v2 = eval_f(wx - 0.271 * invSX, wy + 0.347 * invSY);
  float v3 = eval_f(wx - 0.389 * invSX, wy - 0.173 * invSY);
  float v4 = eval_f(wx + 0.197 * invSX, wy - 0.409 * invSY);
  float v5 = eval_f(wx + 0.117 * invSX, wy + 0.073 * invSY);
  float v6 = eval_f(wx - 0.083 * invSX, wy + 0.131 * invSY);

  bool bad0 = s_is_bad(v0);
  bool badAny = bad0 || s_is_bad(v1) || s_is_bad(v2) || s_is_bad(v3) || s_is_bad(v4) || s_is_bad(v5) || s_is_bad(v6);

  float sv0 = bad0 ? minVal : v0;
  float u0 = (sv0 - minVal) * scaleToLevel;
  float fw = fwidth(u0);

  if (bad0) discard;

  float sv1 = s_is_bad(v1) ? sv0 : v1;
  float sv2 = s_is_bad(v2) ? sv0 : v2;
  float sv3 = s_is_bad(v3) ? sv0 : v3;
  float sv4 = s_is_bad(v4) ? sv0 : v4;
  float sv5 = s_is_bad(v5) ? sv0 : v5;
  float sv6 = s_is_bad(v6) ? sv0 : v6;

  float uMin = min(min(min(sv0, sv1), min(sv2, sv3)), min(min(sv4, sv5), sv6));
  float uMax = max(max(max(sv0, sv1), max(sv2, sv3)), max(max(sv4, sv5), sv6));
  float localSpan = (uMax - uMin) * scaleToLevel;

  float meanVal = (sv0 + sv1 + sv2 + sv3 + sv4 + sv5 + sv6) * (1.0 / 7.0);
  float lineLevel = clamp(floor(u0 + 0.5), 1.0, numLevels);
  float levelFrac = lineLevel / (numLevels + 1.0);
  float meanFrac = clamp((meanVal - minVal) / span, 0.0, 1.0);

  float dpr = max(style.w, 1.0);
  float gradEst = max(fw, localSpan * (1.15 / dpr));
  float nyquistWash = smoothstep(0.32, 0.85, gradEst);
  float lineFade = 1.0 - smoothstep(0.32, 0.78, gradEst);

  float rampU = clamp(mix(levelFrac, meanFrac, nyquistWash), 0.0, 1.0);
  vec3 sampledRamp = texture(u_ramp, vec2(rampU, 0.5)).rgb;

  float levelVal = minVal + levelFrac * span;
  bool isZero = abs(levelVal) < span / (numLevels * 4.0);
  float hw = style.y * dpr * (isZero ? 1.4 : 1.0);

  float distLevel = abs(fract(u0 - 0.5) - 0.5);
  float inRange = step(0.45, u0) * step(u0, numLevels + 0.55);
  float distPx = distLevel / max(fw, 1.0e-5);
  float discFade = badAny ? (1.0 - smoothstep(numLevels * 0.5, numLevels * 1.5, localSpan)) : 1.0;

  float feather = max(0.55, 0.65 * dpr);
  float lineCov = (1.0 - smoothstep(hw - feather * 0.75, hw + feather, distPx)) * inRange * lineFade * discFade;
  float zeroBoost = isZero ? (style.z > 0.5 ? 1.12 : 1.15) : 1.0;
  float lineAlpha = min(1.0, baseColor.a * zeroBoost) * lineCov;

  float washStrength = style.z > 0.5 ? 0.24 : 0.14;
  float washAlpha = baseColor.a * washStrength * nyquistWash * discFade * (badAny ? 0.0 : 1.0);

  float alpha = max(lineAlpha, washAlpha);
  if (alpha <= 0.004) discard;

  vec3 rgb = style.z > 0.5 ? sampledRamp : baseColor.rgb;
  fragColor = vec4(rgb, alpha);
}
`;
}
