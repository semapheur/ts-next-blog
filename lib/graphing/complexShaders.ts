import type { ComplexRenderConfig } from "./complexTypes";
import type { PlotSceneData } from "./types";

// 60 float32 values = 240 bytes (15 vec4f blocks, 16-byte aligned)
export const COMPLEX_UNIFORM_FLOATS = 60;
export const COMPLEX_UNIFORM_BYTES = COMPLEX_UNIFORM_FLOATS * 4;

export function packComplexUniforms(
  scene: PlotSceneData,
  cssWidth: number,
  cssHeight: number,
  majorX: number,
  majorY: number,
  cfg: ComplexRenderConfig,
  knownNonHolomorphic: boolean,
): Float32Array {
  const b = new Float32Array(COMPLEX_UNIFORM_FLOATS);
  const colorSpaceIdx =
    cfg.colorSpace === "oklch" ? 0 : cfg.colorSpace === "hsl" ? 1 : 2;
  const modModeIdx =
    cfg.modulusMode === "off" ? 0 : cfg.modulusMode === "continuous" ? 1 : 2;
  const domGridIdx =
    cfg.domainGrid === "none" ? 0 : cfg.domainGrid === "cartesian" ? 1 : 2;
  const patIdx =
    cfg.transformedPattern === "none"
      ? 0
      : cfg.transformedPattern === "cartesian"
        ? 1
        : cfg.transformedPattern === "polar"
          ? 2
          : 3;
  const confModeIdx =
    cfg.conformalityMode === "mask"
      ? 0
      : cfg.conformalityMode === "scale"
        ? 1
        : 2;

  const chPos = scene.pointerScreen;

  // 0..3: view0 = (resX, resY, scaleX, scaleY)
  b[0] = cssWidth;
  b[1] = cssHeight;
  b[2] = scene.transform.scaleX;
  b[3] = scene.transform.scaleY;
  // 4..7: view1 = (offsetX, offsetY, majorX, majorY)
  b[4] = scene.transform.offsetX;
  b[5] = scene.transform.offsetY;
  b[6] = majorX;
  b[7] = majorY;
  // 8..11: pointer = (showCrosshair, ptrX, ptrY, knownNonHolo)
  b[8] = scene.showCrosshair && chPos ? 1 : 0;
  b[9] = chPos ? chPos.x : -9999;
  b[10] = chPos ? chPos.y : -9999;
  b[11] = knownNonHolomorphic ? 1 : 0;
  // 12..15: color0 = (colorSpace, hueRotRad, invertHue, modulusMode)
  b[12] = colorSpaceIdx;
  b[13] = (cfg.hueRotationDeg * Math.PI) / 180;
  b[14] = cfg.invertHue ? 1 : 0;
  b[15] = modModeIdx;
  // 16..19: color1 = (oklchL, oklchC, bandFreq, modContrast)
  b[16] = cfg.oklchLightness;
  b[17] = cfg.oklchChroma;
  b[18] = Math.max(0.05, cfg.bandFrequency);
  b[19] = cfg.modulusContrast;
  // 20..23: color2 = (modIntensity, invertMod, showModContours, modContourSpacing)
  b[20] = cfg.modulusIntensity;
  b[21] = cfg.invertModulus ? 1 : 0;
  b[22] = cfg.showModulusContours ? 1 : 0;
  b[23] = Math.max(0.05, cfg.modulusContourSpacing);
  // 24..27: color3 = (showArgContours, argDivs, domainGrid, transformedPattern)
  b[24] = cfg.showArgumentContours ? 1 : 0;
  b[25] = Math.max(2, Math.round(cfg.argumentContourDivisions));
  b[26] = domGridIdx;
  b[27] = patIdx;
  // 28..31: pattern0 = (gridSpacing, polarRadialLog, polarAngularDivs, checkerStyle)
  b[28] = Math.max(0.02, cfg.gridSpacing);
  b[29] = cfg.polarRadialLog ? 1 : 0;
  b[30] = Math.max(2, Math.round(cfg.polarAngularDivisions));
  b[31] = cfg.checkerStyle === "saturation" ? 1 : 0;
  // 32..35: pattern1 = (patternDensity, patternContrast, patternOpacity, derivModEnabled)
  b[32] = Math.max(0.1, cfg.patternDensity);
  b[33] = cfg.patternContrast;
  b[34] = cfg.patternOpacity;
  b[35] = cfg.derivativeModulation ? 1 : 0;
  // 36..39: deriv0 = (lowThresh, highThresh, strength, smoothness)
  b[36] = Math.max(1e-5, cfg.derivLowThreshold);
  b[37] = Math.max(1e-4, cfg.derivHighThreshold);
  b[38] = cfg.derivStrength;
  b[39] = Math.max(0.05, cfg.derivSmoothness);
  // 40..43: conf0 = (enabled, mode, threshold, opacity)
  b[40] = cfg.conformalityEnabled ? 1 : 0;
  b[41] = confModeIdx;
  b[42] = Math.max(1e-5, cfg.conformalityThreshold);
  b[43] = cfg.conformalityOpacity;
  // 44..47: conf1 = (crTolerance, 0, 0, 0)
  b[44] = Math.max(1e-4, cfg.crTolerance);
  // 48..51: bgColor
  b.set(scene.theme.background, 48);
  // 52..55: gridAxisColor (minor/major/axis packed cleanly)
  b[52] = scene.theme.minorGrid[0];
  b[53] = scene.theme.minorGrid[1];
  b[54] = scene.theme.minorGrid[2];
  b[55] = Math.max(0.14, scene.theme.axis[3] * 0.45);
  // 56..59: crosshairColor
  b.set(scene.theme.crosshair, 56);
  return b;
}

// ============================================================================
// WGSL Domain-Coloring Shader Builder (WebGPU)
// ============================================================================

export function buildComplexWgslShader(wgslExpr: string): string {
  return /* wgsl */ `
struct ComplexUniforms {
  view0: vec4f,    // resX, resY, scaleX, scaleY
  view1: vec4f,    // offsetX, offsetY, majorX, majorY
  pointer: vec4f,  // showCrosshair, ptrX, ptrY, knownNonHolo
  color0: vec4f,   // colorSpace, hueRotRad, invertHue, modMode
  color1: vec4f,   // oklchL, oklchC, bandFreq, modContrast
  color2: vec4f,   // modIntensity, invertMod, showModContours, modContourSpacing
  color3: vec4f,   // showArgContours, argDivs, domainGrid, transformedPattern
  pattern0: vec4f, // gridSpacing, polarRadialLog, polarAngularDivs, checkerStyle
  pattern1: vec4f, // patternDensity, patternContrast, patternOpacity, derivModEnabled
  deriv0: vec4f,   // lowThresh, highThresh, strength, smoothness
  conf0: vec4f,    // enabled, mode, threshold, opacity
  conf1: vec4f,    // crTol, 0, 0, 0
  bgColor: vec4f,
  axisColor: vec4f,
  crosshairColor: vec4f,
};

@group(0) @binding(0) var<uniform> u: ComplexUniforms;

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

const PI: f32 = 3.14159265358979323846;
const TAU: f32 = 6.28318530717958647692;
const LN2: f32 = 0.69314718055994530942;
const LN10: f32 = 2.30258509299404568402;
const BIG_VAL: f32 = 1.0e28;

fn isBad(x: f32) -> bool {
  return (x != x) || (abs(x) > BIG_VAL);
}

fn c_bad(z: vec2f) -> bool {
  return isBad(z.x) || isBad(z.y);
}

fn c_nan() -> vec2f {
  let zero = u.view0.x * 0.0;
  return vec2f(zero / max(zero, 0.0) - 0.0, 0.0);
}

fn c_abs_s(z: vec2f) -> f32 {
  let ax = abs(z.x);
  let ay = abs(z.y);
  let m = max(ax, ay);
  if (m == 0.0) { return 0.0; }
  if (m > BIG_VAL) { return 1.0e32; }
  let rx = ax / m;
  let ry = ay / m;
  return m * sqrt(rx * rx + ry * ry);
}

fn c_mul(a: vec2f, b: vec2f) -> vec2f {
  return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

fn c_square(z: vec2f) -> vec2f {
  return vec2f(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y);
}

fn c_div(a: vec2f, b: vec2f) -> vec2f {
  let br = abs(b.x);
  let bi = abs(b.y);
  if (br == 0.0 && bi == 0.0) {
    return vec2f(1.0e32, 1.0e32);
  }
  if (br >= bi) {
    let r = b.y / b.x;
    let den = b.x + b.y * r;
    return vec2f((a.x + a.y * r) / den, (a.y - a.x * r) / den);
  }
  let r = b.x / b.y;
  let den = b.y + b.x * r;
  return vec2f((a.x * r + a.y) / den, (a.y * r - a.x) / den);
}

fn c_recip(z: vec2f) -> vec2f {
  return c_div(vec2f(1.0, 0.0), z);
}

fn c_powi(baseIn: vec2f, expIn: i32) -> vec2f {
  if (expIn == 0) { return vec2f(1.0, 0.0); }
  var b = baseIn;
  var n = expIn;
  if (n < 0) {
    b = c_recip(b);
    n = -n;
  }
  var acc = vec2f(1.0, 0.0);
  for (var i: i32 = 0; i < 16; i = i + 1) {
    if (n <= 0) { break; }
    if ((n & 1) == 1) {
      acc = c_mul(acc, b);
    }
    n = n >> 1;
    if (n > 0) {
      b = c_square(b);
    }
  }
  return acc;
}

fn c_exp(z: vec2f) -> vec2f {
  if (z.x > 75.0) { return vec2f(1.0e32, 1.0e32); }
  if (z.x < -85.0) { return vec2f(0.0, 0.0); }
  let e = exp(z.x);
  return vec2f(e * cos(z.y), e * sin(z.y));
}

fn c_log(z: vec2f) -> vec2f {
  let r = c_abs_s(z);
  if (r <= 1.0e-34) { return vec2f(-80.0, 0.0); }
  return vec2f(log(r), atan2(z.y, z.x));
}

fn c_log2(z: vec2f) -> vec2f { return c_log(z) / LN2; }
fn c_log10(z: vec2f) -> vec2f { return c_log(z) / LN10; }

fn c_sqrt(z: vec2f) -> vec2f {
  let r = c_abs_s(z);
  if (r == 0.0) { return vec2f(0.0, 0.0); }
  if (z.x >= 0.0) {
    let t = sqrt(0.5 * (r + z.x));
    return vec2f(t, 0.5 * z.y / max(t, 1.0e-20));
  }
  let t = sqrt(0.5 * (r - z.x));
  let s = select(1.0, -1.0, z.y < 0.0);
  return vec2f(abs(0.5 * z.y) / max(t, 1.0e-20), s * t);
}

fn c_pow(a: vec2f, b: vec2f) -> vec2f {
  let r = c_abs_s(a);
  if (r <= 1.0e-34) {
    if (b.x > 0.0) { return vec2f(0.0, 0.0); }
    return vec2f(1.0e32, 1.0e32);
  }
  return c_exp(c_mul(c_log(a), b));
}

fn c_nthRoot(z: vec2f, n: vec2f) -> vec2f {
  return c_pow(z, c_recip(n));
}

fn c_sin(z: vec2f) -> vec2f {
  let y = clamp(z.y, -75.0, 75.0);
  return vec2f(sin(z.x) * cosh(y), cos(z.x) * sinh(y));
}

fn c_cos(z: vec2f) -> vec2f {
  let y = clamp(z.y, -75.0, 75.0);
  return vec2f(cos(z.x) * cosh(y), -sin(z.x) * sinh(y));
}

fn c_tan(z: vec2f) -> vec2f { return c_div(c_sin(z), c_cos(z)); }
fn c_sec(z: vec2f) -> vec2f { return c_recip(c_cos(z)); }
fn c_csc(z: vec2f) -> vec2f { return c_recip(c_sin(z)); }
fn c_cot(z: vec2f) -> vec2f { return c_div(c_cos(z), c_sin(z)); }

fn c_sinh(z: vec2f) -> vec2f {
  let x = clamp(z.x, -75.0, 75.0);
  return vec2f(sinh(x) * cos(z.y), cosh(x) * sin(z.y));
}

fn c_cosh(z: vec2f) -> vec2f {
  let x = clamp(z.x, -75.0, 75.0);
  return vec2f(cosh(x) * cos(z.y), sinh(x) * sin(z.y));
}

fn c_tanh(z: vec2f) -> vec2f { return c_div(c_sinh(z), c_cosh(z)); }
fn c_sech(z: vec2f) -> vec2f { return c_recip(c_cosh(z)); }
fn c_csch(z: vec2f) -> vec2f { return c_recip(c_sinh(z)); }
fn c_coth(z: vec2f) -> vec2f { return c_div(c_cosh(z), c_sinh(z)); }

fn c_asin(z: vec2f) -> vec2f {
  let s = c_sqrt(vec2f(1.0, 0.0) - c_square(z));
  let iz = vec2f(-z.y, z.x);
  let w = c_log(iz + s);
  return vec2f(w.y, -w.x);
}

fn c_acos(z: vec2f) -> vec2f {
  let s = c_asin(z);
  return vec2f(PI * 0.5 - s.x, -s.y);
}

fn c_atan(z: vec2f) -> vec2f {
  let iz = vec2f(-z.y, z.x);
  let diff = c_log(vec2f(1.0, 0.0) - iz) - c_log(vec2f(1.0, 0.0) + iz);
  return vec2f(-0.5 * diff.y, 0.5 * diff.x);
}

fn c_asinh(z: vec2f) -> vec2f {
  return c_log(z + c_sqrt(c_square(z) + vec2f(1.0, 0.0)));
}

fn c_acosh(z: vec2f) -> vec2f {
  return c_log(z + c_mul(c_sqrt(z + vec2f(1.0, 0.0)), c_sqrt(z - vec2f(1.0, 0.0))));
}

fn c_atanh(z: vec2f) -> vec2f {
  let diff = c_log(vec2f(1.0, 0.0) + z) - c_log(vec2f(1.0, 0.0) - z);
  return 0.5 * diff;
}

fn c_conj(z: vec2f) -> vec2f { return vec2f(z.x, -z.y); }
fn c_abs(z: vec2f) -> vec2f { return vec2f(c_abs_s(z), 0.0); }
fn c_arg(z: vec2f) -> vec2f { return vec2f(atan2(z.y, z.x), 0.0); }
fn c_re(z: vec2f) -> vec2f { return vec2f(z.x, 0.0); }
fn c_im(z: vec2f) -> vec2f { return vec2f(z.y, 0.0); }

fn eval_f(z: vec2f) -> vec2f {
  return ${wgslExpr};
}

fn linearToSrgb(x: f32) -> f32 {
  let c = clamp(x, 0.0, 1.0);
  if (c <= 0.0031308) { return 12.92 * c; }
  return 1.055 * pow(c, 1.0 / 2.4) - 0.055;
}

fn oklabToLinSrgb(L: f32, a: f32, b: f32) -> vec3f {
  let l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  let m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  let s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  let l = l_ * l_ * l_;
  let m = m_ * m_ * m_;
  let s = s_ * s_ * s_;
  return vec3f(
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

fn inGamut(rgb: vec3f) -> bool {
  return rgb.r >= 0.0 && rgb.r <= 1.0 && rgb.g >= 0.0 && rgb.g <= 1.0 && rgb.b >= 0.0 && rgb.b <= 1.0;
}

fn oklchToSrgb(L: f32, C: f32, hRad: f32) -> vec3f {
  let ch = cos(hRad);
  let sh = sin(hRad);
  var rgb = oklabToLinSrgb(L, C * ch, C * sh);
  if (!inGamut(rgb)) {
    var lo = 0.0;
    var hi = C;
    for (var i: i32 = 0; i < 8; i = i + 1) {
      let mid = 0.5 * (lo + hi);
      let t = oklabToLinSrgb(L, mid * ch, mid * sh);
      if (inGamut(t)) { lo = mid; } else { hi = mid; }
    }
    rgb = oklabToLinSrgb(L, lo * ch, lo * sh);
  }
  return vec3f(linearToSrgb(rgb.r), linearToSrgb(rgb.g), linearToSrgb(rgb.b));
}

fn hslToSrgb(hIn: f32, s: f32, l: f32) -> vec3f {
  let h = fract(hIn);
  let c = (1.0 - abs(2.0 * l - 1.0)) * s;
  let hp = h * 6.0;
  let x = c * (1.0 - abs((hp % 2.0) - 1.0));
  var rgb = vec3f(0.0);
  if (hp < 1.0) { rgb = vec3f(c, x, 0.0); }
  else if (hp < 2.0) { rgb = vec3f(x, c, 0.0); }
  else if (hp < 3.0) { rgb = vec3f(0.0, c, x); }
  else if (hp < 4.0) { rgb = vec3f(0.0, x, c); }
  else if (hp < 5.0) { rgb = vec3f(x, 0.0, c); }
  else { rgb = vec3f(c, 0.0, x); }
  let m = l - 0.5 * c;
  return clamp(rgb + vec3f(m), vec3f(0.0), vec3f(1.0));
}

fn hsvToSrgb(hIn: f32, s: f32, v: f32) -> vec3f {
  let h = fract(hIn);
  let K = vec4f(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  let p = abs(fract(vec3f(h) + K.xyz) * 6.0 - K.www);
  return v * mix(K.xxx, clamp(p - K.xxx, vec3f(0.0), vec3f(1.0)), s);
}

fn domainGridLine(worldCoord: f32, spacing: f32, pxPerUnit: f32, halfWidthPx: f32) -> f32 {
  let v = worldCoord / spacing;
  let distPx = abs(fract(v - 0.5) - 0.5) * spacing * pxPerUnit;
  return 1.0 - smoothstep(halfWidthPx - 0.4, halfWidthPx + 0.7, distPx);
}

fn lineFromDeriv(coord: f32, fw: f32, halfPx: f32) -> f32 {
  let d = abs(fract(coord - 0.5) - 0.5);
  let px = d / max(fw, 1.0e-5);
  let fade = 1.0 - smoothstep(0.28, 0.55, fw);
  return (1.0 - smoothstep(halfPx, halfPx + 1.0, px)) * fade;
}

fn bandSawAA(coord: f32, fw: f32) -> f32 {
  let u = fract(coord);
  let w = clamp(fw * 1.25, 0.002, 0.48);
  let saw = select((1.0 - u) * (1.0 - w) / w, u, u <= 1.0 - w);
  let nyquistFade = smoothstep(0.28, 0.58, fw);
  return mix(saw, 0.5, nyquistFade);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let px = in.uv * u.view0.xy;
  let z = vec2f(
    (px.x - u.view1.x) / u.view0.z,
    (u.view1.y - px.y) / u.view0.w
  );

  let w = eval_f(z);
  let badW = c_bad(w);
  let safeW = select(w, vec2f(0.0, 0.0), badW);
  let r = c_abs_s(safeW);
  let logR = log(max(r, 1.0e-30));
  let log2R = logR / LN2;
  let argRaw = atan2(safeW.y, safeW.x);

  // Finite-difference Jacobian computed in uniform control flow for fwidth & CR
  let stepWorld = max(1.0e-5, 0.65 / max(u.view0.z, u.view0.w));
  let wxp = eval_f(z + vec2f(stepWorld, 0.0));
  let wxm = eval_f(z - vec2f(stepWorld, 0.0));
  let wyp = eval_f(z + vec2f(0.0, stepWorld));
  let wym = eval_f(z - vec2f(0.0, stepWorld));

  // Unconditional fwidth calls (uniform control flow required by WebGPU/WGSL)
  let gridScale = max(0.02, u.pattern0.x) / max(0.1, u.pattern1.x);
  let safeCart = clamp(safeW, vec2f(-1.0e6), vec2f(1.0e6)) / gridScale;
  let fwCart = fwidth(safeCart);
  let fwLogR = fwidth(log2R * max(0.1, u.pattern1.x));
  let fwLinR = fwidth(clamp(r, 0.0, 1.0e6) / gridScale);
  let angUnitNorm = (argRaw + PI) / TAU;
  let fwArgUnwrap = min(fwidth(angUnitNorm), fwidth(fract(angUnitNorm + 0.5)));
  let fwBand = fwidth(log2R * max(0.05, u.color1.z));
  let fwModCont = fwidth(log2R / max(0.05, u.color2.w));
  let fwArgCont = fwArgUnwrap * max(2.0, u.color3.y);

  let badJac = c_bad(wxp) || c_bad(wxm) || c_bad(wyp) || c_bad(wym);
  let inv2h = 0.5 / stepWorld;
  let ddx = (select(wxp, vec2f(0.0), badJac) - select(wxm, vec2f(0.0), badJac)) * inv2h;
  let ddy = (select(wyp, vec2f(0.0), badJac) - select(wym, vec2f(0.0), badJac)) * inv2h;
  let ux = ddx.x;
  let vx = ddx.y;
  let uy = ddy.x;
  let vy = ddy.y;
  let fprime = vec2f(0.5 * (ux + vy), 0.5 * (vx - uy));
  let fpMag = c_abs_s(fprime);
  let fpArg = atan2(fprime.y, fprime.x);
  let jacNorm = max(1.0, sqrt(ux * ux + vx * vx + uy * uy + vy * vy));
  let crRes = sqrt((ux - vy) * (ux - vy) + (uy + vx) * (uy + vx)) / jacNorm;

  // Map argument to cyclic hue in [0, 1)
  let rawHue = ((argRaw % TAU) + TAU) % TAU / TAU;
  let orientedHue = select(rawHue, 1.0 - rawHue, u.color0.z > 0.5);
  let hue = fract(orientedHue + u.color0.y / TAU);

  // Modulus modulation
  let modMode = i32(round(u.color0.w));
  var modL = u.color1.x; // OKLCH lightness or HSL lightness base
  var modS = 1.0;
  var modV = 1.0;

  let freq = max(0.05, u.color1.z);
  let modContrast = clamp(u.color1.w, 0.0, 1.0);
  let modIntensity = clamp(u.color2.x, 0.0, 1.0);
  let invertMod = u.color2.y > 0.5;

  if (modMode == 1) {
    // Continuous logarithmic magnitude gradient: r=0 -> 0, r=1 -> 0.5, r=inf -> 1
    var g = 0.5 + 0.5 * (2.0 / PI) * atan(logR * 0.42 * freq);
    g = mix(0.5, g, modIntensity);
    if (invertMod) { g = 1.0 - g; }
    modL = clamp(0.14 + 0.78 * g, 0.08, 0.96);
    modV = clamp(0.15 + 0.85 * g, 0.1, 1.0);
    modS = clamp(1.0 - 0.55 * max(0.0, g - 0.65) / 0.35, 0.25, 1.0);
  } else if (modMode == 2) {
    // Anti-aliased periodic logarithmic modulus bands
    let band = bandSawAA(log2R * freq, fwBand);
    var ramp = mix(1.0 - modContrast * 0.62, 1.0, band);
    // Subtle global magnitude cue so zeros darken and poles brighten slightly
    let globalT = 0.5 * (2.0 / PI) * atan(logR * 0.22);
    ramp = clamp(ramp * (1.0 + globalT * 0.28 * modIntensity), 0.12, 1.15);
    if (invertMod) { ramp = clamp(1.12 - ramp * 0.85, 0.12, 1.0); }
    modL = clamp(u.color1.x * mix(1.0, ramp, modIntensity), 0.14, 0.94);
    modV = clamp(mix(1.0, ramp, modIntensity), 0.15, 1.0);
    modS = clamp(mix(1.0, 0.72 + 0.28 * band, modIntensity), 0.2, 1.0);
  } else {
    // Off: keep uniform perceived lightness across the hue cycle
    modL = u.color1.x;
    modV = 0.92;
    modS = 0.88;
  }

  // Optional derivative-dependent saturation modulation using |f'(z)|
  var derivSatScale = 1.0;
  if (u.pattern1.w > 0.5 && !badJac && !badW) {
    let lowLog = log(max(1.0e-5, u.deriv0.x));
    let highLog = log(max(1.0e-4, u.deriv0.y));
    let fpLog = log(max(fpMag, 1.0e-20));
    let sm = max(0.05, u.deriv0.w);
    let lowFade = smoothstep(lowLog - sm, lowLog + sm, fpLog);
    let highFade = 1.0 - smoothstep(highLog - sm, highLog + sm, fpLog);
    let atten = lowFade * highFade;
    derivSatScale = mix(1.0, atten, clamp(u.deriv0.z, 0.0, 1.0));
  }

  // Transformed pattern (Cartesian, Polar, Checkerboard)
  let patMode = i32(round(u.color3.w));
  let patContrast = clamp(u.pattern1.y, 0.0, 1.0);
  let patOpacity = clamp(u.pattern1.z, 0.0, 1.0);
  var lineDark = 0.0;
  var checkerDelta = 0.0;
  if (patMode == 1 && !badW && r < 1.0e6) {
    let gx = lineFromDeriv(safeCart.x, fwCart.x, 0.35);
    let gy = lineFromDeriv(safeCart.y, fwCart.y, 0.35);
    lineDark = max(gx, gy) * patContrast * patOpacity;
  } else if (patMode == 2 && !badW) {
    let useLog = u.pattern0.y > 0.5;
    let rCoord = select(clamp(r, 0.0, 1.0e6) / gridScale, log2R * max(0.1, u.pattern1.x), useLog);
    let rFw = select(fwLinR, fwLogR, useLog);
    let gr = lineFromDeriv(rCoord, rFw, 0.35);
    let angDivs = max(2.0, u.pattern0.z);
    let ga = lineFromDeriv(angUnitNorm * angDivs, fwArgUnwrap * angDivs, 0.35);
    lineDark = max(gr, ga) * patContrast * patOpacity;
  } else if (patMode == 3 && !badW && r < 1.0e6) {
    let cx = floor(safeCart.x);
    let cy = floor(safeCart.y);
    let parity = ((cx + cy) % 2.0 + 2.0) % 2.0;
    let fade = 1.0 - smoothstep(0.22, 0.55, max(fwCart.x, fwCart.y));
    checkerDelta = select(-1.0, 1.0, parity > 0.5) * patContrast * patOpacity * 0.24 * fade;
  }

  // Optional constant modulus and argument contours
  var contourAlpha = 0.0;
  if (u.color2.z > 0.5 && !badW) {
    contourAlpha = max(contourAlpha, lineFromDeriv(log2R / max(0.05, u.color2.w), fwModCont, 0.45) * 0.85);
  }
  if (u.color3.x > 0.5 && !badW) {
    let angDivs = max(2.0, u.color3.y);
    contourAlpha = max(contourAlpha, lineFromDeriv(angUnitNorm * angDivs, fwArgCont, 0.4) * 0.72);
  }

  // Compute final RGB in selected color space
  let checkerSat = u.pattern0.w > 0.5;
  var rgb = vec3f(0.0);
  let cs = i32(round(u.color0.x));
  if (cs == 0) {
    var L = modL;
    var C = u.color1.y;
    if (modMode == 0) {
      L = u.color1.x;
    }
    if (checkerSat) {
      C = clamp(C * (1.0 + checkerDelta * 2.2), 0.0, 0.32);
    } else {
      L = clamp(L + checkerDelta, 0.05, 0.98);
    }
    C = C * derivSatScale;
    rgb = oklchToSrgb(L, C, hue * TAU);
  } else if (cs == 1) {
    var s = clamp(0.86 * modS * derivSatScale, 0.0, 1.0);
    var l = modL;
    if (modMode == 0) { l = 0.52; s = clamp(0.85 * derivSatScale, 0.0, 1.0); }
    if (checkerSat) {
      s = clamp(s * (1.0 + checkerDelta * 2.2), 0.0, 1.0);
    } else {
      l = clamp(l + checkerDelta, 0.06, 0.96);
    }
    rgb = hslToSrgb(hue, s, l);
  } else {
    var s = clamp(0.9 * modS * derivSatScale, 0.0, 1.0);
    var v = modV;
    if (modMode == 0) { v = 0.92; s = clamp(0.88 * derivSatScale, 0.0, 1.0); }
    if (checkerSat) {
      s = clamp(s * (1.0 + checkerDelta * 2.2), 0.0, 1.0);
    } else {
      v = clamp(v + checkerDelta, 0.08, 1.0);
    }
    rgb = hsvToSrgb(hue, s, v);
  }

  // Blend transformed grid lines and contours
  rgb = mix(rgb, vec3f(0.06, 0.07, 0.09), lineDark);
  rgb = mix(rgb, vec3f(0.98, 0.98, 0.99), contourAlpha * 0.65);

  // Undefined / NaN / overflow handling (distinct neutral checkerboard hatch)
  if (badW) {
    let hatch = (((floor(px.x / 6.0) + floor(px.y / 6.0)) % 2.0) + 2.0) % 2.0;
    rgb = select(vec3f(0.14, 0.14, 0.16), vec3f(0.24, 0.24, 0.27), hatch > 0.5);
  }

  // Optional Cauchy-Riemann conformality overlay
  if (u.conf0.x > 0.5) {
    let cMode = i32(round(u.conf0.y));
    let cThresh = max(1.0e-5, u.conf0.z);
    let cOp = clamp(u.conf0.w, 0.0, 1.0);
    let crTol = max(1.0e-4, u.conf1.x);
    let nonHolo = (u.pointer.w > 0.5) || (!badJac && crRes > crTol);
    let uncertain = badW || badJac;
    let isCritical = !uncertain && !nonHolo && fpMag < cThresh;

    var tint = vec3f(0.06, 0.65, 0.45); // emerald = locally conformal
    if (uncertain) {
      tint = vec3f(0.45, 0.45, 0.52); // neutral slate = uncertain
    } else if (nonHolo) {
      tint = vec3f(0.86, 0.20, 0.24); // crimson = non-holomorphic
    } else if (isCritical) {
      tint = vec3f(0.96, 0.62, 0.05); // amber = critical f'(z) ≈ 0
    } else if (cMode == 1) {
      // Local scaling |f'(z)|
      let scT = 0.5 + 0.5 * (2.0 / PI) * atan(log(max(fpMag, 1.0e-12)) * 0.7);
      tint = mix(vec3f(0.10, 0.24, 0.65), vec3f(0.98, 0.90, 0.25), scT);
    } else if (cMode == 2) {
      // Local rotation arg(f'(z))
      tint = oklchToSrgb(0.70, 0.14, fpArg);
    }
    rgb = mix(rgb, tint, cOp);
  }

  // Input-domain grid & axes overlay
  let domGrid = i32(round(u.color3.z));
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

  // Subtle dashed crosshair following pointer (polar ring + radial ray when domain grid is polar)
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
`;
}

// ============================================================================
// GLSL ES 3.00 Domain-Coloring Shader Builder (WebGL2 Fallback)
// ============================================================================

export const COMPLEX_GLSL_VS = `#version 300 es
in vec2 a_position;
out vec2 v_uv;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_uv = vec2((a_position.x + 1.0) * 0.5, (1.0 - a_position.y) * 0.5);
}
`;

export function buildComplexGlslFragment(glslExpr: string): string {
  return `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec4 u_data[15];

const float PI = 3.14159265358979323846;
const float TAU = 6.28318530717958647692;
const float LN2 = 0.69314718055994530942;
const float LN10 = 2.30258509299404568402;
const float BIG_VAL = 1.0e28;

bool isBad(float x) {
  return (x != x) || (abs(x) > BIG_VAL);
}

bool c_bad(vec2 z) {
  return isBad(z.x) || isBad(z.y);
}

float c_abs_s(vec2 z) {
  float ax = abs(z.x);
  float ay = abs(z.y);
  float m = max(ax, ay);
  if (m == 0.0) return 0.0;
  if (m > BIG_VAL) return 1.0e32;
  float rx = ax / m;
  float ry = ay / m;
  return m * sqrt(rx * rx + ry * ry);
}

vec2 c_mul(vec2 a, vec2 b) {
  return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

vec2 c_square(vec2 z) {
  return vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y);
}

vec2 c_div(vec2 a, vec2 b) {
  float br = abs(b.x);
  float bi = abs(b.y);
  if (br == 0.0 && bi == 0.0) return vec2(1.0e32, 1.0e32);
  if (br >= bi) {
    float r = b.y / b.x;
    float den = b.x + b.y * r;
    return vec2((a.x + a.y * r) / den, (a.y - a.x * r) / den);
  }
  float r = b.x / b.y;
  float den = b.y + b.x * r;
  return vec2((a.x * r + a.y) / den, (a.y * r - a.x) / den);
}

vec2 c_recip(vec2 z) { return c_div(vec2(1.0, 0.0), z); }

vec2 c_powi(vec2 baseIn, int expIn) {
  if (expIn == 0) return vec2(1.0, 0.0);
  vec2 b = baseIn;
  int n = expIn;
  if (n < 0) {
    b = c_recip(b);
    n = -n;
  }
  vec2 acc = vec2(1.0, 0.0);
  for (int i = 0; i < 16; i++) {
    if (n <= 0) break;
    if ((n & 1) == 1) acc = c_mul(acc, b);
    n = n >> 1;
    if (n > 0) b = c_square(b);
  }
  return acc;
}

vec2 c_exp(vec2 z) {
  if (z.x > 75.0) return vec2(1.0e32, 1.0e32);
  if (z.x < -85.0) return vec2(0.0, 0.0);
  float e = exp(z.x);
  return vec2(e * cos(z.y), e * sin(z.y));
}

vec2 c_log(vec2 z) {
  float r = c_abs_s(z);
  if (r <= 1.0e-34) return vec2(-80.0, 0.0);
  return vec2(log(r), atan(z.y, z.x));
}

vec2 c_log2(vec2 z) { return c_log(z) / LN2; }
vec2 c_log10(vec2 z) { return c_log(z) / LN10; }

vec2 c_sqrt(vec2 z) {
  float r = c_abs_s(z);
  if (r == 0.0) return vec2(0.0, 0.0);
  if (z.x >= 0.0) {
    float t = sqrt(0.5 * (r + z.x));
    return vec2(t, 0.5 * z.y / max(t, 1.0e-20));
  }
  float t = sqrt(0.5 * (r - z.x));
  float s = z.y < 0.0 ? -1.0 : 1.0;
  return vec2(abs(0.5 * z.y) / max(t, 1.0e-20), s * t);
}

vec2 c_pow(vec2 a, vec2 b) {
  float r = c_abs_s(a);
  if (r <= 1.0e-34) {
    if (b.x > 0.0) return vec2(0.0, 0.0);
    return vec2(1.0e32, 1.0e32);
  }
  return c_exp(c_mul(c_log(a), b));
}

vec2 c_nthRoot(vec2 z, vec2 n) { return c_pow(z, c_recip(n)); }

vec2 c_sin(vec2 z) {
  float y = clamp(z.y, -75.0, 75.0);
  return vec2(sin(z.x) * cosh(y), cos(z.x) * sinh(y));
}

vec2 c_cos(vec2 z) {
  float y = clamp(z.y, -75.0, 75.0);
  return vec2(cos(z.x) * cosh(y), -sin(z.x) * sinh(y));
}

vec2 c_tan(vec2 z) { return c_div(c_sin(z), c_cos(z)); }
vec2 c_sec(vec2 z) { return c_recip(c_cos(z)); }
vec2 c_csc(vec2 z) { return c_recip(c_sin(z)); }
vec2 c_cot(vec2 z) { return c_div(c_cos(z), c_sin(z)); }

vec2 c_sinh(vec2 z) {
  float x = clamp(z.x, -75.0, 75.0);
  return vec2(sinh(x) * cos(z.y), cosh(x) * sin(z.y));
}

vec2 c_cosh(vec2 z) {
  float x = clamp(z.x, -75.0, 75.0);
  return vec2(cosh(x) * cos(z.y), sinh(x) * sin(z.y));
}

vec2 c_tanh(vec2 z) { return c_div(c_sinh(z), c_cosh(z)); }
vec2 c_sech(vec2 z) { return c_recip(c_cosh(z)); }
vec2 c_csch(vec2 z) { return c_recip(c_sinh(z)); }
vec2 c_coth(vec2 z) { return c_div(c_cosh(z), c_sinh(z)); }

vec2 c_asin(vec2 z) {
  vec2 s = c_sqrt(vec2(1.0, 0.0) - c_square(z));
  vec2 iz = vec2(-z.y, z.x);
  vec2 w = c_log(iz + s);
  return vec2(w.y, -w.x);
}

vec2 c_acos(vec2 z) {
  vec2 s = c_asin(z);
  return vec2(PI * 0.5 - s.x, -s.y);
}

vec2 c_atan(vec2 z) {
  vec2 iz = vec2(-z.y, z.x);
  vec2 diff = c_log(vec2(1.0, 0.0) - iz) - c_log(vec2(1.0, 0.0) + iz);
  return vec2(-0.5 * diff.y, 0.5 * diff.x);
}

vec2 c_asinh(vec2 z) {
  return c_log(z + c_sqrt(c_square(z) + vec2(1.0, 0.0)));
}

vec2 c_acosh(vec2 z) {
  return c_log(z + c_mul(c_sqrt(z + vec2(1.0, 0.0)), c_sqrt(z - vec2(1.0, 0.0))));
}

vec2 c_atanh(vec2 z) {
  vec2 diff = c_log(vec2(1.0, 0.0) + z) - c_log(vec2(1.0, 0.0) - z);
  return 0.5 * diff;
}

vec2 c_conj(vec2 z) { return vec2(z.x, -z.y); }
vec2 c_abs(vec2 z) { return vec2(c_abs_s(z), 0.0); }
vec2 c_arg(vec2 z) { return vec2(atan(z.y, z.x), 0.0); }
vec2 c_re(vec2 z) { return vec2(z.x, 0.0); }
vec2 c_im(vec2 z) { return vec2(z.y, 0.0); }

vec2 eval_f(vec2 z) {
  return ${glslExpr};
}

float linearToSrgb(float x) {
  float c = clamp(x, 0.0, 1.0);
  if (c <= 0.0031308) return 12.92 * c;
  return 1.055 * pow(c, 1.0 / 2.4) - 0.055;
}

vec3 oklabToLinSrgb(float L, float a, float b) {
  float l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  float m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  float s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;
  return vec3(
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

bool inGamut(vec3 rgb) {
  return rgb.r >= 0.0 && rgb.r <= 1.0 && rgb.g >= 0.0 && rgb.g <= 1.0 && rgb.b >= 0.0 && rgb.b <= 1.0;
}

vec3 oklchToSrgb(float L, float C, float hRad) {
  float ch = cos(hRad);
  float sh = sin(hRad);
  vec3 rgb = oklabToLinSrgb(L, C * ch, C * sh);
  if (!inGamut(rgb)) {
    float lo = 0.0;
    float hi = C;
    for (int i = 0; i < 8; i++) {
      float mid = 0.5 * (lo + hi);
      vec3 t = oklabToLinSrgb(L, mid * ch, mid * sh);
      if (inGamut(t)) lo = mid; else hi = mid;
    }
    rgb = oklabToLinSrgb(L, lo * ch, lo * sh);
  }
  return vec3(linearToSrgb(rgb.r), linearToSrgb(rgb.g), linearToSrgb(rgb.b));
}

vec3 hslToSrgb(float hIn, float s, float l) {
  float h = fract(hIn);
  float c = (1.0 - abs(2.0 * l - 1.0)) * s;
  float hp = h * 6.0;
  float x = c * (1.0 - abs(mod(hp, 2.0) - 1.0));
  vec3 rgb = vec3(0.0);
  if (hp < 1.0) rgb = vec3(c, x, 0.0);
  else if (hp < 2.0) rgb = vec3(x, c, 0.0);
  else if (hp < 3.0) rgb = vec3(0.0, c, x);
  else if (hp < 4.0) rgb = vec3(0.0, x, c);
  else if (hp < 5.0) rgb = vec3(x, 0.0, c);
  else rgb = vec3(c, 0.0, x);
  float m = l - 0.5 * c;
  return clamp(rgb + vec3(m), 0.0, 1.0);
}

vec3 hsvToSrgb(float hIn, float s, float v) {
  float h = fract(hIn);
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(vec3(h) + K.xyz) * 6.0 - K.www);
  return v * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), s);
}

float domainGridLine(float worldCoord, float spacing, float pxPerUnit, float halfWidthPx) {
  float v = worldCoord / spacing;
  float distPx = abs(fract(v - 0.5) - 0.5) * spacing * pxPerUnit;
  return 1.0 - smoothstep(halfWidthPx - 0.4, halfWidthPx + 0.7, distPx);
}

float lineFromDeriv(float coord, float fw, float halfPx) {
  float d = abs(fract(coord - 0.5) - 0.5);
  float px = d / max(fw, 1.0e-5);
  float fade = 1.0 - smoothstep(0.28, 0.55, fw);
  return (1.0 - smoothstep(halfPx, halfPx + 1.0, px)) * fade;
}

float bandSawAA(float coord, float fw) {
  float u = fract(coord);
  float w = clamp(fw * 1.25, 0.002, 0.48);
  float saw = (u <= 1.0 - w) ? u : ((1.0 - u) * (1.0 - w) / w);
  float nyquistFade = smoothstep(0.28, 0.58, fw);
  return mix(saw, 0.5, nyquistFade);
}

void main() {
  vec4 view0 = u_data[0];
  vec4 view1 = u_data[1];
  vec4 ptr = u_data[2];
  vec4 color0 = u_data[3];
  vec4 color1 = u_data[4];
  vec4 color2 = u_data[5];
  vec4 color3 = u_data[6];
  vec4 pattern0 = u_data[7];
  vec4 pattern1 = u_data[8];
  vec4 deriv0 = u_data[9];
  vec4 conf0 = u_data[10];
  vec4 conf1 = u_data[11];

  vec2 px = v_uv * view0.xy;
  vec2 z = vec2(
    (px.x - view1.x) / view0.z,
    (view1.y - px.y) / view0.w
  );

  vec2 w = eval_f(z);
  bool badW = c_bad(w);
  vec2 safeW = badW ? vec2(0.0, 0.0) : w;
  float r = c_abs_s(safeW);
  float logR = log(max(r, 1.0e-30));
  float log2R = logR / LN2;
  float argRaw = atan(safeW.y, safeW.x);

  float stepWorld = max(1.0e-5, 0.65 / max(view0.z, view0.w));
  vec2 wxp = eval_f(z + vec2(stepWorld, 0.0));
  vec2 wxm = eval_f(z - vec2(stepWorld, 0.0));
  vec2 wyp = eval_f(z + vec2(0.0, stepWorld));
  vec2 wym = eval_f(z - vec2(0.0, stepWorld));

  float gridScale = max(0.02, pattern0.x) / max(0.1, pattern1.x);
  vec2 safeCart = clamp(safeW, vec2(-1.0e6), vec2(1.0e6)) / gridScale;
  vec2 fwCart = fwidth(safeCart);
  float fwLogR = fwidth(log2R * max(0.1, pattern1.x));
  float fwLinR = fwidth(clamp(r, 0.0, 1.0e6) / gridScale);
  float angUnitNorm = (argRaw + PI) / TAU;
  float fwArgUnwrap = min(fwidth(angUnitNorm), fwidth(fract(angUnitNorm + 0.5)));
  float fwBand = fwidth(log2R * max(0.05, color1.z));
  float fwModCont = fwidth(log2R / max(0.05, color2.w));
  float fwArgCont = fwArgUnwrap * max(2.0, color3.y);

  bool badJac = c_bad(wxp) || c_bad(wxm) || c_bad(wyp) || c_bad(wym);
  float inv2h = 0.5 / stepWorld;
  vec2 ddx = badJac ? vec2(0.0) : (wxp - wxm) * inv2h;
  vec2 ddy = badJac ? vec2(0.0) : (wyp - wym) * inv2h;
  float ux = ddx.x;
  float vx = ddx.y;
  float uy = ddy.x;
  float vy = ddy.y;
  vec2 fprime = vec2(0.5 * (ux + vy), 0.5 * (vx - uy));
  float fpMag = c_abs_s(fprime);
  float fpArg = atan(fprime.y, fprime.x);
  float jacNorm = max(1.0, sqrt(ux * ux + vx * vx + uy * uy + vy * vy));
  float crRes = sqrt((ux - vy) * (ux - vy) + (uy + vx) * (uy + vx)) / jacNorm;

  float rawHue = mod(mod(argRaw, TAU) + TAU, TAU) / TAU;
  float orientedHue = color0.z > 0.5 ? (1.0 - rawHue) : rawHue;
  float hue = fract(orientedHue + color0.y / TAU);

  int modMode = int(color0.w + 0.5);
  float freq = max(0.05, color1.z);
  float modContrast = clamp(color1.w, 0.0, 1.0);
  float modIntensity = clamp(color2.x, 0.0, 1.0);
  bool invertMod = color2.y > 0.5;
  float modL = color1.x;
  float modS = 1.0;
  float modV = 1.0;

  if (modMode == 1) {
    float g = 0.5 + 0.5 * (2.0 / PI) * atan(logR * 0.42 * freq);
    g = mix(0.5, g, modIntensity);
    if (invertMod) g = 1.0 - g;
    modL = clamp(0.14 + 0.78 * g, 0.08, 0.96);
    modV = clamp(0.15 + 0.85 * g, 0.1, 1.0);
    modS = clamp(1.0 - 0.55 * max(0.0, g - 0.65) / 0.35, 0.25, 1.0);
  } else if (modMode == 2) {
    float band = bandSawAA(log2R * freq, fwBand);
    float ramp = mix(1.0 - modContrast * 0.62, 1.0, band);
    float globalT = 0.5 * (2.0 / PI) * atan(logR * 0.22);
    ramp = clamp(ramp * (1.0 + globalT * 0.28 * modIntensity), 0.12, 1.15);
    if (invertMod) ramp = clamp(1.12 - ramp * 0.85, 0.12, 1.0);
    modL = clamp(color1.x * mix(1.0, ramp, modIntensity), 0.14, 0.94);
    modV = clamp(mix(1.0, ramp, modIntensity), 0.15, 1.0);
    modS = clamp(mix(1.0, 0.72 + 0.28 * band, modIntensity), 0.2, 1.0);
  } else {
    modL = color1.x;
    modV = 0.92;
    modS = 0.88;
  }

  float derivSatScale = 1.0;
  if (pattern1.w > 0.5 && !badJac && !badW) {
    float lowLog = log(max(1.0e-5, deriv0.x));
    float highLog = log(max(1.0e-4, deriv0.y));
    float fpLog = log(max(fpMag, 1.0e-20));
    float sm = max(0.05, deriv0.w);
    float lowFade = smoothstep(lowLog - sm, lowLog + sm, fpLog);
    float highFade = 1.0 - smoothstep(highLog - sm, highLog + sm, fpLog);
    derivSatScale = mix(1.0, lowFade * highFade, clamp(deriv0.z, 0.0, 1.0));
  }

  int patMode = int(color3.w + 0.5);
  float patContrast = clamp(pattern1.y, 0.0, 1.0);
  float patOpacity = clamp(pattern1.z, 0.0, 1.0);
  float lineDark = 0.0;
  float checkerDelta = 0.0;
  if (patMode == 1 && !badW && r < 1.0e6) {
    lineDark = max(lineFromDeriv(safeCart.x, fwCart.x, 0.35), lineFromDeriv(safeCart.y, fwCart.y, 0.35)) * patContrast * patOpacity;
  } else if (patMode == 2 && !badW) {
    bool useLog = pattern0.y > 0.5;
    float rCoord = useLog ? log2R * max(0.1, pattern1.x) : clamp(r, 0.0, 1.0e6) / gridScale;
    float rFw = useLog ? fwLogR : fwLinR;
    float gr = lineFromDeriv(rCoord, rFw, 0.35);
    float angDivs = max(2.0, pattern0.z);
    float ga = lineFromDeriv(angUnitNorm * angDivs, fwArgUnwrap * angDivs, 0.35);
    lineDark = max(gr, ga) * patContrast * patOpacity;
  } else if (patMode == 3 && !badW && r < 1.0e6) {
    float cx = floor(safeCart.x);
    float cy = floor(safeCart.y);
    float parity = mod(mod(cx + cy, 2.0) + 2.0, 2.0);
    float fade = 1.0 - smoothstep(0.22, 0.55, max(fwCart.x, fwCart.y));
    checkerDelta = (parity > 0.5 ? 1.0 : -1.0) * patContrast * patOpacity * 0.24 * fade;
  }

  float contourAlpha = 0.0;
  if (color2.z > 0.5 && !badW) {
    contourAlpha = max(contourAlpha, lineFromDeriv(log2R / max(0.05, color2.w), fwModCont, 0.45) * 0.85);
  }
  if (color3.x > 0.5 && !badW) {
    float angDivs = max(2.0, color3.y);
    contourAlpha = max(contourAlpha, lineFromDeriv(angUnitNorm * angDivs, fwArgCont, 0.4) * 0.72);
  }

  bool checkerSat = pattern0.w > 0.5;
  int cs = int(color0.x + 0.5);
  vec3 rgb = vec3(0.0);
  if (cs == 0) {
    float L = modMode == 0 ? color1.x : modL;
    float C = color1.y;
    if (checkerSat) C = clamp(C * (1.0 + checkerDelta * 2.2), 0.0, 0.32);
    else L = clamp(L + checkerDelta, 0.05, 0.98);
    C = C * derivSatScale;
    rgb = oklchToSrgb(L, C, hue * TAU);
  } else if (cs == 1) {
    float s = modMode == 0 ? clamp(0.85 * derivSatScale, 0.0, 1.0) : clamp(0.86 * modS * derivSatScale, 0.0, 1.0);
    float l = modMode == 0 ? 0.52 : modL;
    if (checkerSat) s = clamp(s * (1.0 + checkerDelta * 2.2), 0.0, 1.0);
    else l = clamp(l + checkerDelta, 0.06, 0.96);
    rgb = hslToSrgb(hue, s, l);
  } else {
    float s = modMode == 0 ? clamp(0.88 * derivSatScale, 0.0, 1.0) : clamp(0.9 * modS * derivSatScale, 0.0, 1.0);
    float v = modMode == 0 ? 0.92 : modV;
    if (checkerSat) s = clamp(s * (1.0 + checkerDelta * 2.2), 0.0, 1.0);
    else v = clamp(v + checkerDelta, 0.08, 1.0);
    rgb = hsvToSrgb(hue, s, v);
  }

  rgb = mix(rgb, vec3(0.06, 0.07, 0.09), lineDark);
  rgb = mix(rgb, vec3(0.98, 0.98, 0.99), contourAlpha * 0.65);

  if (badW) {
    float hatch = mod(mod(floor(px.x / 6.0) + floor(px.y / 6.0), 2.0) + 2.0, 2.0);
    rgb = hatch > 0.5 ? vec3(0.24, 0.24, 0.27) : vec3(0.14, 0.14, 0.16);
  }

  if (conf0.x > 0.5) {
    int cMode = int(conf0.y + 0.5);
    float cThresh = max(1.0e-5, conf0.z);
    float cOp = clamp(conf0.w, 0.0, 1.0);
    float crTol = max(1.0e-4, conf1.x);
    bool nonHolo = (ptr.w > 0.5) || (!badJac && crRes > crTol);
    bool uncertain = badW || badJac;
    bool isCritical = !uncertain && !nonHolo && fpMag < cThresh;

    vec3 tint = vec3(0.06, 0.65, 0.45);
    if (uncertain) {
      tint = vec3(0.45, 0.45, 0.52);
    } else if (nonHolo) {
      tint = vec3(0.86, 0.20, 0.24);
    } else if (isCritical) {
      tint = vec3(0.96, 0.62, 0.05);
    } else if (cMode == 1) {
      float scT = 0.5 + 0.5 * (2.0 / PI) * atan(log(max(fpMag, 1.0e-12)) * 0.7);
      tint = mix(vec3(0.10, 0.24, 0.65), vec3(0.98, 0.90, 0.25), scT);
    } else if (cMode == 2) {
      tint = oklchToSrgb(0.70, 0.14, fpArg);
    }
    rgb = mix(rgb, tint, cOp);
  }

  int domGrid = int(color3.z + 0.5);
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
`;
}

// ============================================================================
// 3D Per-Fragment Complex Domain Coloring (WebGPU + WebGL2)
// ============================================================================

export function packComplex3DUniforms(
  cfg: ComplexRenderConfig,
  knownNonHolomorphic: boolean,
  majorX: number,
  majorY: number,
  opacity: number,
  clampCeiling: number,
  zMinClip: number,
  zMaxClip: number,
): Float32Array {
  const b = new Float32Array(COMPLEX_UNIFORM_FLOATS);
  const colorSpaceIdx =
    cfg.colorSpace === "oklch" ? 0 : cfg.colorSpace === "hsl" ? 1 : 2;
  const modModeIdx =
    cfg.modulusMode === "off" ? 0 : cfg.modulusMode === "continuous" ? 1 : 2;
  const domGridIdx =
    cfg.domainGrid === "none" ? 0 : cfg.domainGrid === "cartesian" ? 1 : 2;
  const patIdx =
    cfg.transformedPattern === "none"
      ? 0
      : cfg.transformedPattern === "cartesian"
        ? 1
        : cfg.transformedPattern === "polar"
          ? 2
          : 3;
  const confModeIdx =
    cfg.conformalityMode === "mask"
      ? 0
      : cfg.conformalityMode === "scale"
        ? 1
        : 2;

  // 0..3: view0 = (opacity, clampCeiling, zMinClip, zMaxClip)
  b[0] = opacity;
  b[1] = clampCeiling;
  b[2] = zMinClip;
  b[3] = zMaxClip;
  // 4..7: view1 = (0, 0, majorX, majorY)
  b[6] = Math.max(0.05, majorX);
  b[7] = Math.max(0.05, majorY);
  // 8..11: pointer = (0, 0, 0, knownNonHolo)
  b[11] = knownNonHolomorphic ? 1 : 0;
  // 12..15: color0 = (colorSpace, hueRotRad, invertHue, modulusMode)
  b[12] = colorSpaceIdx;
  b[13] = (cfg.hueRotationDeg * Math.PI) / 180;
  b[14] = cfg.invertHue ? 1 : 0;
  b[15] = modModeIdx;
  // 16..19: color1 = (oklchL, oklchC, bandFreq, modContrast)
  b[16] = cfg.oklchLightness;
  b[17] = cfg.oklchChroma;
  b[18] = Math.max(0.05, cfg.bandFrequency);
  b[19] = cfg.modulusContrast;
  // 20..23: color2 = (modIntensity, invertMod, showModContours, modContourSpacing)
  b[20] = cfg.modulusIntensity;
  b[21] = cfg.invertModulus ? 1 : 0;
  b[22] = cfg.showModulusContours ? 1 : 0;
  b[23] = Math.max(0.05, cfg.modulusContourSpacing);
  // 24..27: color3 = (showArgContours, argDivs, domainGrid, transformedPattern)
  b[24] = cfg.showArgumentContours ? 1 : 0;
  b[25] = Math.max(2, Math.round(cfg.argumentContourDivisions));
  b[26] = domGridIdx;
  b[27] = patIdx;
  // 28..31: pattern0 = (gridSpacing, polarRadialLog, polarAngularDivs, checkerStyle)
  b[28] = Math.max(0.02, cfg.gridSpacing);
  b[29] = cfg.polarRadialLog ? 1 : 0;
  b[30] = Math.max(2, Math.round(cfg.polarAngularDivisions));
  b[31] = cfg.checkerStyle === "saturation" ? 1 : 0;
  // 32..35: pattern1 = (patternDensity, patternContrast, patternOpacity, derivModEnabled)
  b[32] = Math.max(0.1, cfg.patternDensity);
  b[33] = cfg.patternContrast;
  b[34] = cfg.patternOpacity;
  b[35] = cfg.derivativeModulation ? 1 : 0;
  // 36..39: deriv0 = (lowThresh, highThresh, strength, smoothness)
  b[36] = Math.max(1e-5, cfg.derivLowThreshold);
  b[37] = Math.max(1e-4, cfg.derivHighThreshold);
  b[38] = cfg.derivStrength;
  b[39] = Math.max(0.05, cfg.derivSmoothness);
  // 40..43: conf0 = (enabled, mode, threshold, opacity)
  b[40] = cfg.conformalityEnabled ? 1 : 0;
  b[41] = confModeIdx;
  b[42] = Math.max(1e-5, cfg.conformalityThreshold);
  b[43] = cfg.conformalityOpacity;
  // 44..47: conf1 = (crTolerance, 0, 0, 0)
  b[44] = Math.max(1e-4, cfg.crTolerance);
  return b;
}

export function extractWgslComplexMathLib(uniformVar: "u" | "c" = "u"): string {
  const full = buildComplexWgslShader("z");
  const start = full.indexOf("const PI: f32");
  const end = full.indexOf("fn eval_f(z: vec2f)");
  if (start < 0 || end < 0) return "";
  return full
    .slice(start, end)
    .replaceAll("u.view0.x", `${uniformVar}.view0.x`);
}

export function extractWgslComplexColorLib(): string {
  const full = buildComplexWgslShader("z");
  const start = full.indexOf("fn linearToSrgb(x: f32)");
  const end = full.indexOf("@fragment");
  if (start < 0 || end < 0) return "";
  return full.slice(start, end);
}

export function extractGlslComplexMathLib(): string {
  const full = buildComplexGlslFragment("z");
  const start = full.indexOf("const float PI =");
  const end = full.indexOf("vec2 eval_f(vec2 z)");
  if (start < 0 || end < 0) return "";
  return full.slice(start, end);
}

export function extractGlslComplexColorLib(): string {
  const full = buildComplexGlslFragment("z");
  const start = full.indexOf("float linearToSrgb(float x)");
  const end = full.indexOf("void main()");
  if (start < 0 || end < 0) return "";
  return full.slice(start, end);
}

function extractWgslComplexLib(wgslExpr: string): string {
  const full = buildComplexWgslShader(wgslExpr);
  const start = full.indexOf("const PI: f32");
  const end = full.indexOf("@fragment");
  if (start < 0 || end < 0) return "";
  return full.slice(start, end).replaceAll("u.view0.x", "c.view0.x");
}

function extractGlslComplexLib(glslExpr: string): string {
  const full = buildComplexGlslFragment(glslExpr);
  const start = full.indexOf("const float PI =");
  const end = full.indexOf("void main()");
  if (start < 0 || end < 0) return "";
  return full.slice(start, end);
}

export function buildComplex3DWgslShader(wgslExpr: string): string {
  const lib = extractWgslComplexLib(wgslExpr);
  return /* wgsl */ `
struct Scene3D {
  viewProj: mat4x4f,
  eyeAndWire: vec4f,      // xyz = eye, w = wireframeWeight
  keyDirAndTheme: vec4f,  // xyz = keyLight dir, w = isDark (0/1)
  bgColor: vec4f,
};

struct ComplexUniforms {
  view0: vec4f,    // opacity, clampCeiling, zMinClip, zMaxClip
  view1: vec4f,    // 0, 0, majorX, majorY
  pointer: vec4f,  // 0, 0, 0, knownNonHolo
  color0: vec4f,   // colorSpace, hueRotRad, invertHue, modMode
  color1: vec4f,   // oklchL, oklchC, bandFreq, modContrast
  color2: vec4f,   // modIntensity, invertMod, showModContours, modContourSpacing
  color3: vec4f,   // showArgContours, argDivs, domainGrid, transformedPattern
  pattern0: vec4f, // gridSpacing, polarRadialLog, polarAngularDivs, checkerStyle
  pattern1: vec4f, // patternDensity, patternContrast, patternOpacity, derivModEnabled
  deriv0: vec4f,   // lowThresh, highThresh, strength, smoothness
  conf0: vec4f,    // enabled, mode, threshold, opacity
  conf1: vec4f,    // crTol, 0, 0, 0
  bgColor: vec4f,
  axisColor: vec4f,
  crosshairColor: vec4f,
};

@group(0) @binding(0) var<uniform> u: Scene3D;
@group(0) @binding(1) var<uniform> c: ComplexUniforms;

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

${lib}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let z = vec2f(in.worldPos.x, in.worldPos.y);
  let w = eval_f(z);
  let badW = c_bad(w);
  let safeW = select(w, vec2f(0.0, 0.0), badW);
  let r = c_abs_s(safeW);
  let logR = log(max(r, 1.0e-30));
  let log2R = logR / LN2;
  let argRaw = atan2(safeW.y, safeW.x);

  // Unconditional fwidth derivatives (uniform control flow required by WebGPU/WGSL)
  let fwZ = fwidth(z);
  let fwBary = fwidth(in.bary);
  let gridScale = max(0.02, c.pattern0.x) / max(0.1, c.pattern1.x);
  let safeCart = clamp(safeW, vec2f(-1.0e6), vec2f(1.0e6)) / gridScale;
  let fwCart = fwidth(safeCart);
  let fwLogR = fwidth(log2R * max(0.1, c.pattern1.x));
  let fwLinR = fwidth(clamp(r, 0.0, 1.0e6) / gridScale);
  let angUnitNorm = (argRaw + PI) / TAU;
  let fwArgUnwrap = min(fwidth(angUnitNorm), fwidth(fract(angUnitNorm + 0.5)));
  let fwBand = fwidth(log2R * max(0.05, c.color1.z));
  let fwModCont = fwidth(log2R / max(0.05, c.color2.w));
  let fwArgCont = fwArgUnwrap * max(2.0, c.color3.y);
  let fwDomainMajor = max(fwidth(z.x / max(0.05, c.view1.z)), fwidth(z.y / max(0.05, c.view1.w)));
  let fwDomainMinor = fwDomainMajor * 5.0;
  let rWorld = length(z);
  let fwDomainR = fwidth(rWorld / max(0.05, c.view1.z));
  let thetaDom = atan2(z.y, z.x);
  let domAngNorm = (thetaDom + PI) / TAU;
  let fwDomainAng = min(fwidth(domAngNorm), fwidth(fract(domAngNorm + 0.5))) * 12.0;
  let fwDomAx = min(abs(z.x) / max(fwZ.x, 1.0e-5), abs(z.y) / max(fwZ.y, 1.0e-5));

  // Local finite-difference Jacobian for derivative modulation / conformality overlay
  let stepWorld = clamp(max(max(fwZ.x, fwZ.y), 1.0e-4) * 0.65, 1.0e-4, 0.04);
  let wxp = eval_f(z + vec2f(stepWorld, 0.0));
  let wxm = eval_f(z - vec2f(stepWorld, 0.0));
  let wyp = eval_f(z + vec2f(0.0, stepWorld));
  let wym = eval_f(z - vec2f(0.0, stepWorld));
  let badJac = c_bad(wxp) || c_bad(wxm) || c_bad(wyp) || c_bad(wym);
  let inv2h = 0.5 / stepWorld;
  let ddx = (select(wxp, vec2f(0.0), badJac) - select(wxm, vec2f(0.0), badJac)) * inv2h;
  let ddy = (select(wyp, vec2f(0.0), badJac) - select(wym, vec2f(0.0), badJac)) * inv2h;
  let ux = ddx.x;
  let vx = ddx.y;
  let uy = ddy.x;
  let vy = ddy.y;
  let fprime = vec2f(0.5 * (ux + vy), 0.5 * (vx - uy));
  let fpMag = c_abs_s(fprime);
  let fpArg = atan2(fprime.y, fprime.x);
  let jacNorm = max(1.0, sqrt(ux * ux + vx * vx + uy * uy + vy * vy));
  let crRes = sqrt((ux - vy) * (ux - vy) + (uy + vx) * (uy + vx)) / jacNorm;

  // Cyclic argument hue
  let rawHue = ((argRaw % TAU) + TAU) % TAU / TAU;
  let orientedHue = select(rawHue, 1.0 - rawHue, c.color0.z > 0.5);
  let hue = fract(orientedHue + c.color0.y / TAU);

  // Anti-aliased modulus modulation
  let modMode = i32(round(c.color0.w));
  var modL = c.color1.x;
  var modS = 1.0;
  var modV = 1.0;
  let freq = max(0.05, c.color1.z);
  let modContrast = clamp(c.color1.w, 0.0, 1.0);
  let modIntensity = clamp(c.color2.x, 0.0, 1.0);
  let invertMod = c.color2.y > 0.5;

  if (modMode == 1) {
    var g = 0.5 + 0.5 * (2.0 / PI) * atan(logR * 0.42 * freq);
    g = mix(0.5, g, modIntensity);
    if (invertMod) { g = 1.0 - g; }
    modL = clamp(0.14 + 0.78 * g, 0.08, 0.96);
    modV = clamp(0.15 + 0.85 * g, 0.1, 1.0);
    modS = clamp(1.0 - 0.55 * max(0.0, g - 0.65) / 0.35, 0.25, 1.0);
  } else if (modMode == 2) {
    let band = bandSawAA(log2R * freq, fwBand);
    var ramp = mix(1.0 - modContrast * 0.62, 1.0, band);
    let globalT = 0.5 * (2.0 / PI) * atan(logR * 0.22);
    ramp = clamp(ramp * (1.0 + globalT * 0.28 * modIntensity), 0.12, 1.15);
    if (invertMod) { ramp = clamp(1.12 - ramp * 0.85, 0.12, 1.0); }
    modL = clamp(c.color1.x * mix(1.0, ramp, modIntensity), 0.14, 0.94);
    modV = clamp(mix(1.0, ramp, modIntensity), 0.15, 1.0);
    modS = clamp(mix(1.0, 0.72 + 0.28 * band, modIntensity), 0.2, 1.0);
  } else {
    modL = c.color1.x;
    modV = 0.92;
    modS = 0.88;
  }

  var derivSatScale = 1.0;
  if (c.pattern1.w > 0.5 && !badJac && !badW) {
    let lowLog = log(max(1.0e-5, c.deriv0.x));
    let highLog = log(max(1.0e-4, c.deriv0.y));
    let fpLog = log(max(fpMag, 1.0e-20));
    let sm = max(0.05, c.deriv0.w);
    let lowFade = smoothstep(lowLog - sm, lowLog + sm, fpLog);
    let highFade = 1.0 - smoothstep(highLog - sm, highLog + sm, fpLog);
    derivSatScale = mix(1.0, lowFade * highFade, clamp(c.deriv0.z, 0.0, 1.0));
  }

  // Transformed grid patterns (Cartesian, Polar, Checkerboard)
  let patMode = i32(round(c.color3.w));
  let patContrast = clamp(c.pattern1.y, 0.0, 1.0);
  let patOpacity = clamp(c.pattern1.z, 0.0, 1.0);
  var lineDark = 0.0;
  var checkerDelta = 0.0;
  if (patMode == 1 && !badW && r < 1.0e6) {
    let gx = lineFromDeriv(safeCart.x, fwCart.x, 0.42);
    let gy = lineFromDeriv(safeCart.y, fwCart.y, 0.42);
    lineDark = max(gx, gy) * patContrast * patOpacity;
  } else if (patMode == 2 && !badW) {
    let useLog = c.pattern0.y > 0.5;
    let rCoord = select(clamp(r, 0.0, 1.0e6) / gridScale, log2R * max(0.1, c.pattern1.x), useLog);
    let rFw = select(fwLinR, fwLogR, useLog);
    let gr = lineFromDeriv(rCoord, rFw, 0.42);
    let angDivs = max(2.0, c.pattern0.z);
    let ga = lineFromDeriv(angUnitNorm * angDivs, fwArgUnwrap * angDivs, 0.42);
    lineDark = max(gr, ga) * patContrast * patOpacity;
  } else if (patMode == 3 && !badW && r < 1.0e6) {
    let cx = floor(safeCart.x);
    let cy = floor(safeCart.y);
    let parity = ((cx + cy) % 2.0 + 2.0) % 2.0;
    let fade = 1.0 - smoothstep(0.22, 0.55, max(fwCart.x, fwCart.y));
    checkerDelta = select(-1.0, 1.0, parity > 0.5) * patContrast * patOpacity * 0.24 * fade;
  }

  // Constant |f(z)| & arg(f(z)) contours
  var contourAlpha = 0.0;
  if (c.color2.z > 0.5 && !badW) {
    contourAlpha = max(contourAlpha, lineFromDeriv(log2R / max(0.05, c.color2.w), fwModCont, 0.5) * 0.88);
  }
  if (c.color3.x > 0.5 && !badW) {
    let angDivs = max(2.0, c.color3.y);
    contourAlpha = max(contourAlpha, lineFromDeriv(angUnitNorm * angDivs, fwArgCont, 0.45) * 0.76);
  }

  let checkerSat = c.pattern0.w > 0.5;
  var base = vec3f(0.0);
  let cs = i32(round(c.color0.x));
  if (cs == 0) {
    var L = select(modL, c.color1.x, modMode == 0);
    var C = c.color1.y;
    if (checkerSat) {
      C = clamp(C * (1.0 + checkerDelta * 2.2), 0.0, 0.32);
    } else {
      L = clamp(L + checkerDelta, 0.05, 0.98);
    }
    base = oklchToSrgb(L, C * derivSatScale, hue * TAU);
  } else if (cs == 1) {
    var s = clamp(0.86 * modS * derivSatScale, 0.0, 1.0);
    var l = modL;
    if (modMode == 0) { l = 0.52; s = clamp(0.85 * derivSatScale, 0.0, 1.0); }
    if (checkerSat) {
      s = clamp(s * (1.0 + checkerDelta * 2.2), 0.0, 1.0);
    } else {
      l = clamp(l + checkerDelta, 0.06, 0.96);
    }
    base = hslToSrgb(hue, s, l);
  } else {
    var s = clamp(0.9 * modS * derivSatScale, 0.0, 1.0);
    var v = modV;
    if (modMode == 0) { v = 0.92; s = clamp(0.88 * derivSatScale, 0.0, 1.0); }
    if (checkerSat) {
      s = clamp(s * (1.0 + checkerDelta * 2.2), 0.0, 1.0);
    } else {
      v = clamp(v + checkerDelta, 0.08, 1.0);
    }
    base = hsvToSrgb(hue, s, v);
  }

  base = mix(base, vec3f(0.06, 0.07, 0.09), lineDark);
  base = mix(base, vec3f(0.98, 0.98, 0.99), contourAlpha * 0.72);

  if (badW) {
    let hatch = (((floor(z.x * 6.0) + floor(z.y * 6.0)) % 2.0) + 2.0) % 2.0;
    base = select(vec3f(0.18, 0.19, 0.22), vec3f(0.28, 0.29, 0.33), hatch > 0.5);
  }

  if (c.conf0.x > 0.5) {
    let cMode = i32(round(c.conf0.y));
    let cThresh = max(1.0e-5, c.conf0.z);
    let cOp = clamp(c.conf0.w, 0.0, 1.0);
    let crTol = max(1.0e-4, c.conf1.x);
    let nonHolo = (c.pointer.w > 0.5) || (!badJac && crRes > crTol);
    let uncertain = badW || badJac;
    let isCritical = !uncertain && !nonHolo && fpMag < cThresh;
    var tint = vec3f(0.06, 0.65, 0.45);
    if (uncertain) { tint = vec3f(0.45, 0.45, 0.52); }
    else if (nonHolo) { tint = vec3f(0.86, 0.20, 0.24); }
    else if (isCritical) { tint = vec3f(0.96, 0.62, 0.05); }
    else if (cMode == 1) {
      let scT = 0.5 + 0.5 * (2.0 / PI) * atan(log(max(fpMag, 1.0e-12)) * 0.7);
      tint = mix(vec3f(0.10, 0.24, 0.65), vec3f(0.98, 0.90, 0.25), scT);
    } else if (cMode == 2) {
      tint = oklchToSrgb(0.70, 0.14, fpArg);
    }
    base = mix(base, tint, cOp);
  }

  // Subtle input-domain grid draped on the 3D surface
  let domGrid = i32(round(c.color3.z));
  if (domGrid == 1) {
    let mx = max(
      lineFromDeriv(z.x / max(0.05, c.view1.z), fwDomainMajor, 0.35),
      lineFromDeriv(z.y / max(0.05, c.view1.w), fwDomainMajor, 0.35)
    );
    let mn = max(
      lineFromDeriv((z.x * 5.0) / max(0.05, c.view1.z), fwDomainMinor, 0.25),
      lineFromDeriv((z.y * 5.0) / max(0.05, c.view1.w), fwDomainMinor, 0.25)
    );
    let axA = 1.0 - smoothstep(0.45, 1.4, fwDomAx);
    base = mix(base, vec3f(1.0), mn * 0.08);
    base = mix(base, vec3f(1.0), mx * 0.17);
    base = mix(base, vec3f(0.98, 0.99, 1.0), axA * 0.35);
  } else if (domGrid == 2) {
    let ring = lineFromDeriv(rWorld / max(0.05, c.view1.z), fwDomainR, 0.38);
    let spoke = lineFromDeriv(domAngNorm * 12.0, fwDomainAng, 0.32) * smoothstep(0.08, 0.28, rWorld);
    let axA = 1.0 - smoothstep(0.45, 1.4, fwDomAx);
    base = mix(base, vec3f(1.0), max(ring, spoke) * 0.2);
    base = mix(base, vec3f(0.98, 0.99, 1.0), axA * 0.32);
  }

  // Subtle highlight on pole-clamped / bounds-clipped plateaus
  if (abs(in.worldPos.z) >= c.view0.y - 0.015 || in.worldPos.z <= c.view0.z + 0.008 || in.worldPos.z >= c.view0.w - 0.008) {
    base = mix(base, vec3f(0.96, 0.94, 0.94), 0.18);
  }

  // Double-sided three-point studio lighting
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
  let ambient = select(0.42, 0.34, u.keyDirAndTheme.w > 0.5);
  var rgb = clamp(
    base * (ambient + 0.52 * diffKey + 0.20 * diffFill) +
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
`;
}

export const GLSL_COMPLEX_3D_VS = `#version 300 es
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
`;

export function buildComplex3DGlslFragment(glslExpr: string): string {
  const lib = extractGlslComplexLib(glslExpr);
  return `#version 300 es
precision highp float;
uniform vec4 u_eyeAndWire;
uniform vec4 u_keyDirAndTheme;
uniform vec4 u_cfg[15];
in vec3 v_worldPos;
in vec3 v_normal;
in vec4 v_color;
in vec3 v_bary;
out vec4 fragColor;

${lib}

void main() {
  vec4 view0 = u_cfg[0];
  vec4 view1 = u_cfg[1];
  vec4 ptr = u_cfg[2];
  vec4 color0 = u_cfg[3];
  vec4 color1 = u_cfg[4];
  vec4 color2 = u_cfg[5];
  vec4 color3 = u_cfg[6];
  vec4 pattern0 = u_cfg[7];
  vec4 pattern1 = u_cfg[8];
  vec4 deriv0 = u_cfg[9];
  vec4 conf0 = u_cfg[10];
  vec4 conf1 = u_cfg[11];

  vec2 z = vec2(v_worldPos.x, v_worldPos.y);
  vec2 w = eval_f(z);
  bool badW = c_bad(w);
  vec2 safeW = badW ? vec2(0.0, 0.0) : w;
  float r = c_abs_s(safeW);
  float logR = log(max(r, 1.0e-30));
  float log2R = logR / LN2;
  float argRaw = atan(safeW.y, safeW.x);

  vec2 fwZ = fwidth(z);
  vec3 fwBary = fwidth(v_bary);
  float gridScale = max(0.02, pattern0.x) / max(0.1, pattern1.x);
  vec2 safeCart = clamp(safeW, vec2(-1.0e6), vec2(1.0e6)) / gridScale;
  vec2 fwCart = fwidth(safeCart);
  float fwLogR = fwidth(log2R * max(0.1, pattern1.x));
  float fwLinR = fwidth(clamp(r, 0.0, 1.0e6) / gridScale);
  float angUnitNorm = (argRaw + PI) / TAU;
  float fwArgUnwrap = min(fwidth(angUnitNorm), fwidth(fract(angUnitNorm + 0.5)));
  float fwBand = fwidth(log2R * max(0.05, color1.z));
  float fwModCont = fwidth(log2R / max(0.05, color2.w));
  float fwArgCont = fwArgUnwrap * max(2.0, color3.y);
  float fwDomainMajor = max(fwidth(z.x / max(0.05, view1.z)), fwidth(z.y / max(0.05, view1.w)));
  float fwDomainMinor = fwDomainMajor * 5.0;
  float rWorld = length(z);
  float fwDomainR = fwidth(rWorld / max(0.05, view1.z));
  float thetaDom = atan(z.y, z.x);
  float domAngNorm = (thetaDom + PI) / TAU;
  float fwDomainAng = min(fwidth(domAngNorm), fwidth(fract(domAngNorm + 0.5))) * 12.0;
  float fwDomAx = min(abs(z.x) / max(fwZ.x, 1.0e-5), abs(z.y) / max(fwZ.y, 1.0e-5));

  float stepWorld = clamp(max(max(fwZ.x, fwZ.y), 1.0e-4) * 0.65, 1.0e-4, 0.04);
  vec2 wxp = eval_f(z + vec2(stepWorld, 0.0));
  vec2 wxm = eval_f(z - vec2(stepWorld, 0.0));
  vec2 wyp = eval_f(z + vec2(0.0, stepWorld));
  vec2 wym = eval_f(z - vec2(0.0, stepWorld));
  bool badJac = c_bad(wxp) || c_bad(wxm) || c_bad(wyp) || c_bad(wym);
  float inv2h = 0.5 / stepWorld;
  vec2 ddx = badJac ? vec2(0.0) : (wxp - wxm) * inv2h;
  vec2 ddy = badJac ? vec2(0.0) : (wyp - wym) * inv2h;
  float ux = ddx.x;
  float vx = ddx.y;
  float uy = ddy.x;
  float vy = ddy.y;
  vec2 fprime = vec2(0.5 * (ux + vy), 0.5 * (vx - uy));
  float fpMag = c_abs_s(fprime);
  float fpArg = atan(fprime.y, fprime.x);
  float jacNorm = max(1.0, sqrt(ux * ux + vx * vx + uy * uy + vy * vy));
  float crRes = sqrt((ux - vy) * (ux - vy) + (uy + vx) * (uy + vx)) / jacNorm;

  float rawHue = mod(mod(argRaw, TAU) + TAU, TAU) / TAU;
  float orientedHue = color0.z > 0.5 ? (1.0 - rawHue) : rawHue;
  float hue = fract(orientedHue + color0.y / TAU);

  int modMode = int(color0.w + 0.5);
  float freq = max(0.05, color1.z);
  float modContrast = clamp(color1.w, 0.0, 1.0);
  float modIntensity = clamp(color2.x, 0.0, 1.0);
  bool invertMod = color2.y > 0.5;
  float modL = color1.x;
  float modS = 1.0;
  float modV = 1.0;

  if (modMode == 1) {
    float g = 0.5 + 0.5 * (2.0 / PI) * atan(logR * 0.42 * freq);
    g = mix(0.5, g, modIntensity);
    if (invertMod) g = 1.0 - g;
    modL = clamp(0.14 + 0.78 * g, 0.08, 0.96);
    modV = clamp(0.15 + 0.85 * g, 0.1, 1.0);
    modS = clamp(1.0 - 0.55 * max(0.0, g - 0.65) / 0.35, 0.25, 1.0);
  } else if (modMode == 2) {
    float band = bandSawAA(log2R * freq, fwBand);
    float ramp = mix(1.0 - modContrast * 0.62, 1.0, band);
    float globalT = 0.5 * (2.0 / PI) * atan(logR * 0.22);
    ramp = clamp(ramp * (1.0 + globalT * 0.28 * modIntensity), 0.12, 1.15);
    if (invertMod) ramp = clamp(1.12 - ramp * 0.85, 0.12, 1.0);
    modL = clamp(color1.x * mix(1.0, ramp, modIntensity), 0.14, 0.94);
    modV = clamp(mix(1.0, ramp, modIntensity), 0.15, 1.0);
    modS = clamp(mix(1.0, 0.72 + 0.28 * band, modIntensity), 0.2, 1.0);
  } else {
    modL = color1.x;
    modV = 0.92;
    modS = 0.88;
  }

  float derivSatScale = 1.0;
  if (pattern1.w > 0.5 && !badJac && !badW) {
    float lowLog = log(max(1.0e-5, deriv0.x));
    float highLog = log(max(1.0e-4, deriv0.y));
    float fpLog = log(max(fpMag, 1.0e-20));
    float sm = max(0.05, deriv0.w);
    float lowFade = smoothstep(lowLog - sm, lowLog + sm, fpLog);
    float highFade = 1.0 - smoothstep(highLog - sm, highLog + sm, fpLog);
    derivSatScale = mix(1.0, lowFade * highFade, clamp(deriv0.z, 0.0, 1.0));
  }

  int patMode = int(color3.w + 0.5);
  float patContrast = clamp(pattern1.y, 0.0, 1.0);
  float patOpacity = clamp(pattern1.z, 0.0, 1.0);
  float lineDark = 0.0;
  float checkerDelta = 0.0;
  if (patMode == 1 && !badW && r < 1.0e6) {
    lineDark = max(lineFromDeriv(safeCart.x, fwCart.x, 0.42), lineFromDeriv(safeCart.y, fwCart.y, 0.42)) * patContrast * patOpacity;
  } else if (patMode == 2 && !badW) {
    bool useLog = pattern0.y > 0.5;
    float rCoord = useLog ? log2R * max(0.1, pattern1.x) : clamp(r, 0.0, 1.0e6) / gridScale;
    float rFw = useLog ? fwLogR : fwLinR;
    float gr = lineFromDeriv(rCoord, rFw, 0.42);
    float angDivs = max(2.0, pattern0.z);
    float ga = lineFromDeriv(angUnitNorm * angDivs, fwArgUnwrap * angDivs, 0.42);
    lineDark = max(gr, ga) * patContrast * patOpacity;
  } else if (patMode == 3 && !badW && r < 1.0e6) {
    float cx = floor(safeCart.x);
    float cy = floor(safeCart.y);
    float parity = mod(mod(cx + cy, 2.0) + 2.0, 2.0);
    float fade = 1.0 - smoothstep(0.22, 0.55, max(fwCart.x, fwCart.y));
    checkerDelta = (parity > 0.5 ? 1.0 : -1.0) * patContrast * patOpacity * 0.24 * fade;
  }

  float contourAlpha = 0.0;
  if (color2.z > 0.5 && !badW) {
    contourAlpha = max(contourAlpha, lineFromDeriv(log2R / max(0.05, color2.w), fwModCont, 0.5) * 0.88);
  }
  if (color3.x > 0.5 && !badW) {
    float angDivs = max(2.0, color3.y);
    contourAlpha = max(contourAlpha, lineFromDeriv(angUnitNorm * angDivs, fwArgCont, 0.45) * 0.76);
  }

  bool checkerSat = pattern0.w > 0.5;
  int cs = int(color0.x + 0.5);
  vec3 base = vec3(0.0);
  if (cs == 0) {
    float L = modMode == 0 ? color1.x : modL;
    float C = color1.y;
    if (checkerSat) C = clamp(C * (1.0 + checkerDelta * 2.2), 0.0, 0.32);
    else L = clamp(L + checkerDelta, 0.05, 0.98);
    base = oklchToSrgb(L, C * derivSatScale, hue * TAU);
  } else if (cs == 1) {
    float s = modMode == 0 ? clamp(0.85 * derivSatScale, 0.0, 1.0) : clamp(0.86 * modS * derivSatScale, 0.0, 1.0);
    float l = modMode == 0 ? 0.52 : modL;
    if (checkerSat) s = clamp(s * (1.0 + checkerDelta * 2.2), 0.0, 1.0);
    else l = clamp(l + checkerDelta, 0.06, 0.96);
    base = hslToSrgb(hue, s, l);
  } else {
    float s = modMode == 0 ? clamp(0.88 * derivSatScale, 0.0, 1.0) : clamp(0.9 * modS * derivSatScale, 0.0, 1.0);
    float v = modMode == 0 ? 0.92 : modV;
    if (checkerSat) s = clamp(s * (1.0 + checkerDelta * 2.2), 0.0, 1.0);
    else v = clamp(v + checkerDelta, 0.08, 1.0);
    base = hsvToSrgb(hue, s, v);
  }

  base = mix(base, vec3(0.06, 0.07, 0.09), lineDark);
  base = mix(base, vec3(0.98, 0.98, 0.99), contourAlpha * 0.72);

  if (badW) {
    float hatch = mod(mod(floor(z.x * 6.0) + floor(z.y * 6.0), 2.0) + 2.0, 2.0);
    base = hatch > 0.5 ? vec3(0.28, 0.29, 0.33) : vec3(0.18, 0.19, 0.22);
  }

  if (conf0.x > 0.5) {
    int cMode = int(conf0.y + 0.5);
    float cThresh = max(1.0e-5, conf0.z);
    float cOp = clamp(conf0.w, 0.0, 1.0);
    float crTol = max(1.0e-4, conf1.x);
    bool nonHolo = (ptr.w > 0.5) || (!badJac && crRes > crTol);
    bool uncertain = badW || badJac;
    bool isCritical = !uncertain && !nonHolo && fpMag < cThresh;
    vec3 tint = vec3(0.06, 0.65, 0.45);
    if (uncertain) tint = vec3(0.45, 0.45, 0.52);
    else if (nonHolo) tint = vec3(0.86, 0.20, 0.24);
    else if (isCritical) tint = vec3(0.96, 0.62, 0.05);
    else if (cMode == 1) {
      float scT = 0.5 + 0.5 * (2.0 / PI) * atan(log(max(fpMag, 1.0e-12)) * 0.7);
      tint = mix(vec3(0.10, 0.24, 0.65), vec3(0.98, 0.90, 0.25), scT);
    } else if (cMode == 2) {
      tint = oklchToSrgb(0.70, 0.14, fpArg);
    }
    base = mix(base, tint, cOp);
  }

  int domGrid = int(color3.z + 0.5);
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
    base = mix(base, vec3(0.96, 0.94, 0.94), 0.18);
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
  float ambient = u_keyDirAndTheme.w > 0.5 ? 0.34 : 0.42;
  vec3 rgb = clamp(
    base * (ambient + 0.52 * diffKey + 0.20 * diffFill) +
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
`;
}
