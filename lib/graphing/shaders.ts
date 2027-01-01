// WGSL (WebGPU) and GLSL ES 3.00 (WebGL2) shader suites for interactive mathematical graphing canvas

export const WGSL_BG_GRID = /* wgsl */ `
struct Uniforms {
  resolution: vec2f,
  scale: vec2f,
  translate: vec2f,
  majorUnit: vec2f,
  flags: vec4f, // x = axisLayout (0 cross, 1 border), y = showCrosshair, z = pointerX, w = pointerY
  bgColor: vec4f,
  minorColor: vec4f,
  majorColor: vec4f,
  axisColor: vec4f,
  crosshairColor: vec4f,
  borderColor: vec4f,
  heatmapParams: vec4f, // x = enabled (0/1), y = coordSystem (0 cart, 1 polar), z = angleUnit (0 rad, 1 deg), w = hasWorldBounds (0/1)
  heatmapBounds: vec4f, // xMin, xMax, yMin, yMax when heatmapParams.w > 0.5
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var uSampler: sampler;
@group(0) @binding(2) var uHeatmap: texture_2d<f32>;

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

fn gridLine(worldCoord: f32, spacing: f32, pxPerUnit: f32, halfWidthPx: f32) -> f32 {
  let v = worldCoord / spacing;
  let distWorld = abs(fract(v - 0.5) - 0.5) * spacing;
  let distPx = distWorld * pxPerUnit;
  return 1.0 - smoothstep(halfWidthPx - 0.5, halfWidthPx + 0.65, distPx);
}

fn axisLine(worldCoord: f32, pxPerUnit: f32, halfWidthPx: f32) -> f32 {
  let distPx = abs(worldCoord) * pxPerUnit;
  return 1.0 - smoothstep(halfWidthPx - 0.5, halfWidthPx + 0.75, distPx);
}

fn blendOver(dst: vec4f, src: vec4f) -> vec4f {
  let a = src.a;
  return vec4f(mix(dst.rgb, src.rgb, a), max(dst.a, a));
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  // Logical screen pixel coords (origin top-left)
  let px = in.uv * u.resolution;
  let wx = (px.x - u.translate.x) / u.scale.x;
  let wy = (u.translate.y - px.y) / u.scale.y;

  var color = u.bgColor;

  if (u.heatmapParams.x > 0.5) {
    if (u.heatmapParams.w > 0.5) {
      let hu = (wx - u.heatmapBounds.x) / max(1e-6, u.heatmapBounds.y - u.heatmapBounds.x);
      let hv = (u.heatmapBounds.w - wy) / max(1e-6, u.heatmapBounds.w - u.heatmapBounds.z);
      if (hu >= 0.0 && hu <= 1.0 && hv >= 0.0 && hv <= 1.0) {
        let hm = textureSampleLevel(uHeatmap, uSampler, vec2f(hu, hv), 0.0);
        color = blendOver(color, hm);
      }
    } else {
      let hm = textureSampleLevel(uHeatmap, uSampler, in.uv, 0.0);
      color = blendOver(color, hm);
    }
  }

  if (u.heatmapParams.y > 0.5) {
    // Polar coordinate grid: concentric rings + 30° major / 15° minor spokes
    let scaleAvg = sqrt(u.scale.x * u.scale.y);
    let rWorld = length(vec2f(wx, wy));
    let rPx = rWorld * scaleAvg;
    let theta = atan2(wy, wx);
    let majorR = u.majorUnit.x;
    let minorR = majorR / 5.0;

    let ringMinor = gridLine(rWorld, minorR, scaleAvg, 0.5);
    let ringMajor = gridLine(rWorld, majorR, scaleAvg, 0.65);

    let piVal = 3.14159265359;
    let spokeMajorStep = piVal / 6.0;  // 30°
    let spokeMinorStep = piVal / 12.0; // 15°
    let dAngMajor = abs(fract(theta / spokeMajorStep - 0.5) - 0.5) * spokeMajorStep;
    let dAngMinor = abs(fract(theta / spokeMinorStep - 0.5) - 0.5) * spokeMinorStep;
    let spokeMajorPx = dAngMajor * rPx;
    let spokeMinorPx = dAngMinor * rPx;

    let spokeMinorFade = smoothstep(28.0, 62.0, rPx);
    let spokeMajorFade = smoothstep(8.0, 26.0, rPx);
    let spokeMinor = (1.0 - smoothstep(0.0, 1.05, spokeMinorPx)) * spokeMinorFade;
    let spokeMajor = (1.0 - smoothstep(0.15, 1.25, spokeMajorPx)) * spokeMajorFade;

    let minorA = max(ringMinor, spokeMinor);
    let majorA = max(ringMajor, spokeMajor);
    color = blendOver(color, vec4f(u.minorColor.rgb, u.minorColor.a * minorA));
    color = blendOver(color, vec4f(u.majorColor.rgb, u.majorColor.a * majorA));

    // Polar axis (horizontal, slightly bolder along +x) and perpendicular reference axis
    let horiz = axisLine(wy, u.scale.y, select(0.65, 1.05, wx >= 0.0));
    let vert = axisLine(wx, u.scale.x, 0.6) * 0.65;
    let poleDot = 1.0 - smoothstep(1.8, 3.0, rPx);
    let axA = max(max(horiz, vert), poleDot);
    color = blendOver(color, vec4f(u.axisColor.rgb, u.axisColor.a * axA));

    // Polar dashed crosshair: circle at r + radial ray at θ
    if (u.flags.y > 0.5) {
      let pwx = (u.flags.z - u.translate.x) / u.scale.x;
      let pwy = (u.translate.y - u.flags.w) / u.scale.y;
      let rPtr = length(vec2f(pwx, pwy));
      var ch = 0.0;
      if (rPtr > 0.0001) {
        let arcDist = abs(rWorld - rPtr) * scaleAvg;
        let arcDash = step(0.45, fract((theta * rPtr * scaleAvg) / 10.0));
        let chRing = (1.0 - smoothstep(0.25, 1.0, arcDist)) * arcDash;

        let dir = vec2f(pwx, pwy) / rPtr;
        let proj = dot(vec2f(wx, wy), dir);
        let perp = abs(wx * dir.y - wy * dir.x) * scaleAvg;
        let rayDash = step(0.45, fract((max(proj, 0.0) * scaleAvg) / 10.0));
        let rayMask = step(-0.0001, proj);
        let chRay = (1.0 - smoothstep(0.25, 1.0, perp)) * rayDash * rayMask;
        ch = max(chRing, chRay);
      }
      color = blendOver(color, vec4f(u.crosshairColor.rgb, u.crosshairColor.a * ch));
    }
    return color;
  }

  let minorX = u.majorUnit.x / 5.0;
  let minorY = u.majorUnit.y / 5.0;

  let minorA = max(
    gridLine(wx, minorX, u.scale.x, 0.5),
    gridLine(wy, minorY, u.scale.y, 0.5)
  );
  let majorA = max(
    gridLine(wx, u.majorUnit.x, u.scale.x, 0.65),
    gridLine(wy, u.majorUnit.y, u.scale.y, 0.65)
  );

  color = blendOver(color, vec4f(u.minorColor.rgb, u.minorColor.a * minorA));
  color = blendOver(color, vec4f(u.majorColor.rgb, u.majorColor.a * majorA));

  if (u.flags.x < 0.5) {
    // Cross-axis mode: origin axes at x = 0, y = 0
    let axA = max(
      axisLine(wx, u.scale.x, 0.9),
      axisLine(wy, u.scale.y, 0.9)
    );
    color = blendOver(color, vec4f(u.axisColor.rgb, u.axisColor.a * axA));
  } else {
    // Border-axis mode: highlight bottom & left edges strongly
    let leftDist = px.x;
    let bottomDist = u.resolution.y - px.y;
    let rightDist = u.resolution.x - px.x;
    let topDist = px.y;
    let mainBorder = max(
      1.0 - smoothstep(0.5, 2.0, leftDist),
      1.0 - smoothstep(0.5, 2.0, bottomDist)
    );
    let softBorder = max(
      1.0 - smoothstep(0.2, 1.2, rightDist),
      1.0 - smoothstep(0.2, 1.2, topDist)
    );
    color = blendOver(color, vec4f(u.borderColor.rgb, u.borderColor.a * softBorder));
    color = blendOver(color, vec4f(u.axisColor.rgb, u.axisColor.a * mainBorder));
  }

  // Toggleable dashed crosshair
  if (u.flags.y > 0.5) {
    let dx = abs(px.x - u.flags.z);
    let dy = abs(px.y - u.flags.w);
    let dashX = step(0.45, fract(px.y / 10.0));
    let dashY = step(0.45, fract(px.x / 10.0));
    let cx = (1.0 - smoothstep(0.25, 1.0, dx)) * dashX;
    let cy = (1.0 - smoothstep(0.25, 1.0, dy)) * dashY;
    let ch = max(cx, cy);
    color = blendOver(color, vec4f(u.crosshairColor.rgb, u.crosshairColor.a * ch));
  }

  return color;
}
`;

export const WGSL_FILL = /* wgsl */ `
struct ScreenUniforms {
  resolution: vec2f,
  _pad: vec2f,
};
@group(0) @binding(0) var<uniform> u: ScreenUniforms;

struct VsIn {
  @location(0) pos: vec2f,
  @location(1) sign: f32,
  @location(2) color: vec4f,
};
struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) screenPos: vec2f,
  @location(1) sign: f32,
  @location(2) color: vec4f,
};

@vertex
fn vs_main(in: VsIn) -> VsOut {
  var out: VsOut;
  let ndc = vec2f(
    (in.pos.x / u.resolution.x) * 2.0 - 1.0,
    1.0 - (in.pos.y / u.resolution.y) * 2.0
  );
  out.pos = vec4f(ndc, 0.0, 1.0);
  out.screenPos = in.pos;
  out.sign = in.sign;
  out.color = in.color;
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  var alpha = in.color.a;
  // Subtle diagonal hatch pattern on negative regions for accessibility
  if (in.sign < 0.0) {
    let diag = fract((in.screenPos.x + in.screenPos.y) / 9.0);
    if (diag < 0.24) {
      alpha = min(0.85, alpha * 1.55);
    }
  }
  return vec4f(in.color.rgb, alpha);
}
`;

export const WGSL_STROKE = /* wgsl */ `
struct ScreenUniforms {
  resolution: vec2f,
  _pad: vec2f,
};
@group(0) @binding(0) var<uniform> u: ScreenUniforms;

struct VsIn {
  @location(0) p0: vec2f,
  @location(1) p1: vec2f,
  @location(2) halfWidth: f32,
  @location(3) dashPeriod: f32,
  @location(4) color: vec4f,
};

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) localCoord: vec2f, // x along segment [0..len], y signed perp distance
  @location(1) segLen: f32,
  @location(2) halfWidth: f32,
  @location(3) dashPeriod: f32,
  @location(4) color: vec4f,
};

@vertex
fn vs_main(in: VsIn, @builtin(vertex_index) vIdx: u32) -> VsOut {
  var corners = array<vec2f, 6>(
    vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(0.0, 1.0),
    vec2f(0.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let c = corners[vIdx];
  let delta = in.p1 - in.p0;
  let segLen = max(length(delta), 0.0001);
  let dir = delta / segLen;
  let perp = vec2f(-dir.y, dir.x);
  let pad = in.halfWidth + 1.5;

  let along = mix(-pad, segLen + pad, c.x);
  let across = c.y * pad;
  let screenPos = in.p0 + dir * along + perp * across;

  let ndc = vec2f(
    (screenPos.x / u.resolution.x) * 2.0 - 1.0,
    1.0 - (screenPos.y / u.resolution.y) * 2.0
  );

  var out: VsOut;
  out.pos = vec4f(ndc, 0.0, 1.0);
  out.localCoord = vec2f(along, across);
  out.segLen = segLen;
  out.halfWidth = in.halfWidth;
  out.dashPeriod = in.dashPeriod;
  out.color = in.color;
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let clampedX = clamp(in.localCoord.x, 0.0, in.segLen);
  let dx = in.localCoord.x - clampedX;
  let dist = length(vec2f(dx, in.localCoord.y));
  var alpha = (1.0 - smoothstep(in.halfWidth - 0.5, in.halfWidth + 0.75, dist)) * in.color.a;
  if (in.dashPeriod > 0.5) {
    let phase = fract(in.localCoord.x / in.dashPeriod);
    if (phase > 0.55) {
      alpha = 0.0;
    }
  }
  return vec4f(in.color.rgb, alpha);
}
`;

export const WGSL_MARKER = /* wgsl */ `
struct ScreenUniforms {
  resolution: vec2f,
  _pad: vec2f,
};
@group(0) @binding(0) var<uniform> u: ScreenUniforms;

struct VsIn {
  @location(0) center: vec2f,
  @location(1) radius: f32,
  @location(2) strokeWidth: f32,
  @location(3) fill: vec4f,
  @location(4) stroke: vec4f,
  @location(5) shape: f32,
};

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) localPos: vec2f,
  @location(1) radius: f32,
  @location(2) strokeWidth: f32,
  @location(3) fill: vec4f,
  @location(4) stroke: vec4f,
  @location(5) shape: f32,
};

fn sdEquilateralTriangle(pIn: vec2f, r: f32) -> f32 {
  let k = 1.7320508;
  var p = vec2f(abs(pIn.x) - r, pIn.y + r / k);
  if (p.x + k * p.y > 0.0) {
    p = vec2f(p.x - k * p.y, -k * p.x - p.y) * 0.5;
  }
  p.x = p.x - clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}

@vertex
fn vs_main(in: VsIn, @builtin(vertex_index) vIdx: u32) -> VsOut {
  var corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let pad = in.radius * 1.4 + in.strokeWidth + 3.0;
  let localPos = corners[vIdx] * pad;
  let screenPos = in.center + localPos;
  let ndc = vec2f(
    (screenPos.x / u.resolution.x) * 2.0 - 1.0,
    1.0 - (screenPos.y / u.resolution.y) * 2.0
  );

  var out: VsOut;
  out.pos = vec4f(ndc, 0.0, 1.0);
  out.localPos = localPos;
  out.radius = in.radius;
  out.strokeWidth = in.strokeWidth;
  out.fill = in.fill;
  out.stroke = in.stroke;
  out.shape = in.shape;
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let p = in.localPos;
  var d = length(p);
  if (in.shape > 0.5 && in.shape < 1.5) {
    // 1: diamond (intersection)
    d = (abs(p.x) + abs(p.y)) * 0.78;
  } else if (in.shape > 1.5 && in.shape < 2.5) {
    // 2: upward triangle (local maximum; screen +y is down)
    d = in.radius + sdEquilateralTriangle(vec2f(p.x, -p.y), in.radius * 0.9);
  } else if (in.shape > 2.5 && in.shape < 3.5) {
    // 3: downward triangle (local minimum)
    d = in.radius + sdEquilateralTriangle(p, in.radius * 0.9);
  } else if (in.shape > 4.5) {
    // 5: diagonal cross (pole)
    let r = in.radius * 0.88;
    let d1 = abs(p.x - p.y) * 0.70710678;
    let d2 = abs(p.x + p.y) * 0.70710678;
    let span = max(abs(p.x), abs(p.y)) - r;
    let arm = max(min(d1, d2) - in.strokeWidth * 0.55, span);
    let outerCross = 1.0 - smoothstep(0.6, 1.8, arm);
    let innerCross = 1.0 - smoothstep(-0.3, 0.7, arm);
    let rgb = mix(in.stroke.rgb, in.fill.rgb, innerCross);
    let a = mix(in.stroke.a, in.fill.a, innerCross) * outerCross;
    return vec4f(rgb, a);
  } else if (in.shape > 3.5) {
    // 4: square (root)
    d = max(abs(p.x), abs(p.y)) * 1.15;
  }
  let outer = in.radius + in.strokeWidth * 0.5;
  let inner = max(0.0, in.radius - in.strokeWidth * 0.5);
  let outerMask = 1.0 - smoothstep(outer - 0.6, outer + 0.6, d);
  let fillMask = 1.0 - smoothstep(inner - 0.6, inner + 0.6, d);
  let rgb = mix(in.stroke.rgb, in.fill.rgb, fillMask);
  let a = mix(in.stroke.a, in.fill.a, fillMask) * outerMask;
  return vec4f(rgb, a);
}
`;

export const WGSL_BOX = /* wgsl */ `
struct ScreenUniforms {
  resolution: vec2f,
  _pad: vec2f,
};
@group(0) @binding(0) var<uniform> u: ScreenUniforms;

struct VsIn {
  @location(0) rect: vec4f, // x, y, w, h
  @location(1) color: vec4f,
};
struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) color: vec4f,
};

@vertex
fn vs_main(in: VsIn, @builtin(vertex_index) vIdx: u32) -> VsOut {
  var corners = array<vec2f, 6>(
    vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0),
    vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0)
  );
  let c = corners[vIdx];
  let screenPos = in.rect.xy + c * in.rect.zw;
  let ndc = vec2f(
    (screenPos.x / u.resolution.x) * 2.0 - 1.0,
    1.0 - (screenPos.y / u.resolution.y) * 2.0
  );
  var out: VsOut;
  out.pos = vec4f(ndc, 0.0, 1.0);
  out.color = in.color;
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  return in.color;
}
`;

export const WGSL_TEXT = /* wgsl */ `
struct ScreenUniforms {
  resolution: vec2f,
  _pad: vec2f,
};
@group(0) @binding(0) var<uniform> u: ScreenUniforms;
@group(0) @binding(1) var uSampler: sampler;
@group(0) @binding(2) var uAtlas: texture_2d<f32>;

struct VsIn {
  @location(0) rect: vec4f, // x, y, w, h
  @location(1) uvRect: vec4f, // u0, v0, u1, v1
  @location(2) color: vec4f,
};
struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
  @location(1) color: vec4f,
};

@vertex
fn vs_main(in: VsIn, @builtin(vertex_index) vIdx: u32) -> VsOut {
  var corners = array<vec2f, 6>(
    vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0),
    vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0)
  );
  let c = corners[vIdx];
  let screenPos = in.rect.xy + c * in.rect.zw;
  let ndc = vec2f(
    (screenPos.x / u.resolution.x) * 2.0 - 1.0,
    1.0 - (screenPos.y / u.resolution.y) * 2.0
  );
  var out: VsOut;
  out.pos = vec4f(ndc, 0.0, 1.0);
  out.uv = mix(in.uvRect.xy, in.uvRect.zw, c);
  out.color = in.color;
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let mask = textureSample(uAtlas, uSampler, in.uv).a;
  return vec4f(in.color.rgb, in.color.a * mask);
}
`;

// ============================================================================
// GLSL ES 3.00 (WebGL2 fallback) Shaders
// ============================================================================

export const GLSL_BG_VS = `#version 300 es
in vec2 a_position;
out vec2 v_uv;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_uv = vec2((a_position.x + 1.0) * 0.5, (1.0 - a_position.y) * 0.5);
}
`;

export const GLSL_BG_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_resolution;
uniform vec2 u_scale;
uniform vec2 u_translate;
uniform vec2 u_majorUnit;
uniform vec4 u_flags;
uniform vec4 u_bgColor;
uniform vec4 u_minorColor;
uniform vec4 u_majorColor;
uniform vec4 u_axisColor;
uniform vec4 u_crosshairColor;
uniform vec4 u_borderColor;
uniform vec4 u_heatmapParams; // x = hasHeatmap, y = coordSystem (0 cart, 1 polar), z = angleUnit (0 rad, 1 deg), w = hasWorldBounds (0/1)
uniform vec4 u_heatmapBounds; // xMin, xMax, yMin, yMax when u_heatmapParams.w > 0.5
uniform sampler2D u_heatmap;

float gridLine(float worldCoord, float spacing, float pxPerUnit, float halfWidthPx) {
  float v = worldCoord / spacing;
  float distWorld = abs(fract(v - 0.5) - 0.5) * spacing;
  float distPx = distWorld * pxPerUnit;
  return 1.0 - smoothstep(halfWidthPx - 0.5, halfWidthPx + 0.65, distPx);
}

float axisLine(float worldCoord, float pxPerUnit, float halfWidthPx) {
  float distPx = abs(worldCoord) * pxPerUnit;
  return 1.0 - smoothstep(halfWidthPx - 0.5, halfWidthPx + 0.75, distPx);
}

vec4 blendOver(vec4 dst, vec4 src) {
  float a = src.a;
  return vec4(mix(dst.rgb, src.rgb, a), max(dst.a, a));
}

void main() {
  vec2 px = v_uv * u_resolution;
  float wx = (px.x - u_translate.x) / u_scale.x;
  float wy = (u_translate.y - px.y) / u_scale.y;

  vec4 color = u_bgColor;

  if (u_heatmapParams.x > 0.5) {
    if (u_heatmapParams.w > 0.5) {
      float hu = (wx - u_heatmapBounds.x) / max(1e-6, u_heatmapBounds.y - u_heatmapBounds.x);
      float hv = (u_heatmapBounds.w - wy) / max(1e-6, u_heatmapBounds.w - u_heatmapBounds.z);
      if (hu >= 0.0 && hu <= 1.0 && hv >= 0.0 && hv <= 1.0) {
        vec4 hm = textureLod(u_heatmap, vec2(hu, hv), 0.0);
        color = blendOver(color, hm);
      }
    } else {
      vec4 hm = textureLod(u_heatmap, v_uv, 0.0);
      color = blendOver(color, hm);
    }
  }

  if (u_heatmapParams.y > 0.5) {
    float scaleAvg = sqrt(u_scale.x * u_scale.y);
    float rWorld = length(vec2(wx, wy));
    float rPx = rWorld * scaleAvg;
    float theta = atan(wy, wx);
    float majorR = u_majorUnit.x;
    float minorR = majorR / 5.0;

    float ringMinor = gridLine(rWorld, minorR, scaleAvg, 0.5);
    float ringMajor = gridLine(rWorld, majorR, scaleAvg, 0.65);

    const float piVal = 3.14159265359;
    float spokeMajorStep = piVal / 6.0;
    float spokeMinorStep = piVal / 12.0;
    float dAngMajor = abs(fract(theta / spokeMajorStep - 0.5) - 0.5) * spokeMajorStep;
    float dAngMinor = abs(fract(theta / spokeMinorStep - 0.5) - 0.5) * spokeMinorStep;
    float spokeMajorPx = dAngMajor * rPx;
    float spokeMinorPx = dAngMinor * rPx;

    float spokeMinorFade = smoothstep(28.0, 62.0, rPx);
    float spokeMajorFade = smoothstep(8.0, 26.0, rPx);
    float spokeMinor = (1.0 - smoothstep(0.0, 1.05, spokeMinorPx)) * spokeMinorFade;
    float spokeMajor = (1.0 - smoothstep(0.15, 1.25, spokeMajorPx)) * spokeMajorFade;

    float minorA = max(ringMinor, spokeMinor);
    float majorA = max(ringMajor, spokeMajor);
    color = blendOver(color, vec4(u_minorColor.rgb, u_minorColor.a * minorA));
    color = blendOver(color, vec4(u_majorColor.rgb, u_majorColor.a * majorA));

    float horiz = axisLine(wy, u_scale.y, wx >= 0.0 ? 1.05 : 0.65);
    float vert = axisLine(wx, u_scale.x, 0.6) * 0.65;
    float poleDot = 1.0 - smoothstep(1.8, 3.0, rPx);
    float axA = max(max(horiz, vert), poleDot);
    color = blendOver(color, vec4(u_axisColor.rgb, u_axisColor.a * axA));

    if (u_flags.y > 0.5) {
      float pwx = (u_flags.z - u_translate.x) / u_scale.x;
      float pwy = (u_translate.y - u_flags.w) / u_scale.y;
      float rPtr = length(vec2(pwx, pwy));
      float ch = 0.0;
      if (rPtr > 0.0001) {
        float arcDist = abs(rWorld - rPtr) * scaleAvg;
        float arcDash = step(0.45, fract((theta * rPtr * scaleAvg) / 10.0));
        float chRing = (1.0 - smoothstep(0.25, 1.0, arcDist)) * arcDash;

        vec2 dir = vec2(pwx, pwy) / rPtr;
        float proj = dot(vec2(wx, wy), dir);
        float perp = abs(wx * dir.y - wy * dir.x) * scaleAvg;
        float rayDash = step(0.45, fract((max(proj, 0.0) * scaleAvg) / 10.0));
        float rayMask = step(-0.0001, proj);
        float chRay = (1.0 - smoothstep(0.25, 1.0, perp)) * rayDash * rayMask;
        ch = max(chRing, chRay);
      }
      color = blendOver(color, vec4(u_crosshairColor.rgb, u_crosshairColor.a * ch));
    }

    fragColor = color;
    return;
  }

  float minorX = u_majorUnit.x / 5.0;
  float minorY = u_majorUnit.y / 5.0;

  float minorA = max(
    gridLine(wx, minorX, u_scale.x, 0.5),
    gridLine(wy, minorY, u_scale.y, 0.5)
  );
  float majorA = max(
    gridLine(wx, u_majorUnit.x, u_scale.x, 0.65),
    gridLine(wy, u_majorUnit.y, u_scale.y, 0.65)
  );

  color = blendOver(color, vec4(u_minorColor.rgb, u_minorColor.a * minorA));
  color = blendOver(color, vec4(u_majorColor.rgb, u_majorColor.a * majorA));

  if (u_flags.x < 0.5) {
    float axA = max(
      axisLine(wx, u_scale.x, 0.9),
      axisLine(wy, u_scale.y, 0.9)
    );
    color = blendOver(color, vec4(u_axisColor.rgb, u_axisColor.a * axA));
  } else {
    float leftDist = px.x;
    float bottomDist = u_resolution.y - px.y;
    float rightDist = u_resolution.x - px.x;
    float topDist = px.y;
    float mainBorder = max(
      1.0 - smoothstep(0.5, 2.0, leftDist),
      1.0 - smoothstep(0.5, 2.0, bottomDist)
    );
    float softBorder = max(
      1.0 - smoothstep(0.2, 1.2, rightDist),
      1.0 - smoothstep(0.2, 1.2, topDist)
    );
    color = blendOver(color, vec4(u_borderColor.rgb, u_borderColor.a * softBorder));
    color = blendOver(color, vec4(u_axisColor.rgb, u_axisColor.a * mainBorder));
  }

  if (u_flags.y > 0.5) {
    float dx = abs(px.x - u_flags.z);
    float dy = abs(px.y - u_flags.w);
    float dashX = step(0.45, fract(px.y / 10.0));
    float dashY = step(0.45, fract(px.x / 10.0));
    float cx = (1.0 - smoothstep(0.25, 1.0, dx)) * dashX;
    float cy = (1.0 - smoothstep(0.25, 1.0, dy)) * dashY;
    float ch = max(cx, cy);
    color = blendOver(color, vec4(u_crosshairColor.rgb, u_crosshairColor.a * ch));
  }

  fragColor = color;
}
`;

export const GLSL_FILL_VS = `#version 300 es
uniform vec2 u_resolution;
in vec2 a_pos;
in float a_sign;
in vec4 a_color;
out vec2 v_screenPos;
out float v_sign;
out vec4 v_color;
void main() {
  vec2 ndc = vec2(
    (a_pos.x / u_resolution.x) * 2.0 - 1.0,
    1.0 - (a_pos.y / u_resolution.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_screenPos = a_pos;
  v_sign = a_sign;
  v_color = a_color;
}
`;

export const GLSL_FILL_FS = `#version 300 es
precision highp float;
in vec2 v_screenPos;
in float v_sign;
in vec4 v_color;
out vec4 fragColor;
void main() {
  float alpha = v_color.a;
  if (v_sign < 0.0) {
    float diag = fract((v_screenPos.x + v_screenPos.y) / 9.0);
    if (diag < 0.24) {
      alpha = min(0.85, alpha * 1.55);
    }
  }
  fragColor = vec4(v_color.rgb, alpha);
}
`;

export const GLSL_STROKE_VS = `#version 300 es
uniform vec2 u_resolution;
in vec2 a_corner;
in vec2 a_p0;
in vec2 a_p1;
in float a_halfWidth;
in float a_dashPeriod;
in vec4 a_color;
out vec2 v_localCoord;
out float v_segLen;
out float v_halfWidth;
out float v_dashPeriod;
out vec4 v_color;
void main() {
  vec2 delta = a_p1 - a_p0;
  float segLen = max(length(delta), 0.0001);
  vec2 dir = delta / segLen;
  vec2 perp = vec2(-dir.y, dir.x);
  float pad = a_halfWidth + 1.5;

  float along = mix(-pad, segLen + pad, a_corner.x);
  float across = a_corner.y * pad;
  vec2 screenPos = a_p0 + dir * along + perp * across;

  vec2 ndc = vec2(
    (screenPos.x / u_resolution.x) * 2.0 - 1.0,
    1.0 - (screenPos.y / u_resolution.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_localCoord = vec2(along, across);
  v_segLen = segLen;
  v_halfWidth = a_halfWidth;
  v_dashPeriod = a_dashPeriod;
  v_color = a_color;
}
`;

export const GLSL_STROKE_FS = `#version 300 es
precision highp float;
in vec2 v_localCoord;
in float v_segLen;
in float v_halfWidth;
in float v_dashPeriod;
in vec4 v_color;
out vec4 fragColor;
void main() {
  float clampedX = clamp(v_localCoord.x, 0.0, v_segLen);
  float dx = v_localCoord.x - clampedX;
  float dist = length(vec2(dx, v_localCoord.y));
  float alpha = (1.0 - smoothstep(v_halfWidth - 0.5, v_halfWidth + 0.75, dist)) * v_color.a;
  if (v_dashPeriod > 0.5) {
    float phase = fract(v_localCoord.x / v_dashPeriod);
    if (phase > 0.55) {
      alpha = 0.0;
    }
  }
  fragColor = vec4(v_color.rgb, alpha);
}
`;

export const GLSL_MARKER_VS = `#version 300 es
uniform vec2 u_resolution;
in vec2 a_corner;
in vec2 a_center;
in float a_radius;
in float a_strokeWidth;
in vec4 a_fill;
in vec4 a_stroke;
in float a_shape;
out vec2 v_localPos;
out float v_radius;
out float v_strokeWidth;
out vec4 v_fill;
out vec4 v_stroke;
out float v_shape;
void main() {
  float pad = a_radius * 1.4 + a_strokeWidth + 3.0;
  vec2 localPos = a_corner * pad;
  vec2 screenPos = a_center + localPos;
  vec2 ndc = vec2(
    (screenPos.x / u_resolution.x) * 2.0 - 1.0,
    1.0 - (screenPos.y / u_resolution.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_localPos = localPos;
  v_radius = a_radius;
  v_strokeWidth = a_strokeWidth;
  v_fill = a_fill;
  v_stroke = a_stroke;
  v_shape = a_shape;
}
`;

export const GLSL_MARKER_FS = `#version 300 es
precision highp float;
in vec2 v_localPos;
in float v_radius;
in float v_strokeWidth;
in vec4 v_fill;
in vec4 v_stroke;
in float v_shape;
out vec4 fragColor;

float sdEquilateralTriangle(vec2 pIn, float r) {
  const float k = 1.7320508;
  vec2 p = vec2(abs(pIn.x) - r, pIn.y + r / k);
  if (p.x + k * p.y > 0.0) {
    p = vec2(p.x - k * p.y, -k * p.x - p.y) * 0.5;
  }
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}

void main() {
  vec2 p = v_localPos;
  float d = length(p);
  if (v_shape > 0.5 && v_shape < 1.5) {
    d = (abs(p.x) + abs(p.y)) * 0.78;
  } else if (v_shape > 1.5 && v_shape < 2.5) {
    d = v_radius + sdEquilateralTriangle(vec2(p.x, -p.y), v_radius * 0.9);
  } else if (v_shape > 2.5 && v_shape < 3.5) {
    d = v_radius + sdEquilateralTriangle(p, v_radius * 0.9);
  } else if (v_shape > 4.5) {
    float r = v_radius * 0.88;
    float d1 = abs(p.x - p.y) * 0.70710678;
    float d2 = abs(p.x + p.y) * 0.70710678;
    float span = max(abs(p.x), abs(p.y)) - r;
    float arm = max(min(d1, d2) - v_strokeWidth * 0.55, span);
    float outerCross = 1.0 - smoothstep(0.6, 1.8, arm);
    float innerCross = 1.0 - smoothstep(-0.3, 0.7, arm);
    vec3 rgb = mix(v_stroke.rgb, v_fill.rgb, innerCross);
    float a = mix(v_stroke.a, v_fill.a, innerCross) * outerCross;
    fragColor = vec4(rgb, a);
    return;
  } else if (v_shape > 3.5) {
    d = max(abs(p.x), abs(p.y)) * 1.15;
  }
  float outer = v_radius + v_strokeWidth * 0.5;
  float inner = max(0.0, v_radius - v_strokeWidth * 0.5);
  float outerMask = 1.0 - smoothstep(outer - 0.6, outer + 0.6, d);
  float fillMask = 1.0 - smoothstep(inner - 0.6, inner + 0.6, d);
  vec3 rgb = mix(v_stroke.rgb, v_fill.rgb, fillMask);
  float a = mix(v_stroke.a, v_fill.a, fillMask) * outerMask;
  fragColor = vec4(rgb, a);
}
`;

export const GLSL_BOX_VS = `#version 300 es
uniform vec2 u_resolution;
in vec2 a_corner;
in vec4 a_rect;
in vec4 a_color;
out vec4 v_color;
void main() {
  vec2 screenPos = a_rect.xy + a_corner * a_rect.zw;
  vec2 ndc = vec2(
    (screenPos.x / u_resolution.x) * 2.0 - 1.0,
    1.0 - (screenPos.y / u_resolution.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_color = a_color;
}
`;

export const GLSL_BOX_FS = `#version 300 es
precision highp float;
in vec4 v_color;
out vec4 fragColor;
void main() {
  fragColor = v_color;
}
`;

export const GLSL_TEXT_VS = `#version 300 es
uniform vec2 u_resolution;
in vec2 a_corner;
in vec4 a_rect;
in vec4 a_uvRect;
in vec4 a_color;
out vec2 v_uv;
out vec4 v_color;
void main() {
  vec2 screenPos = a_rect.xy + a_corner * a_rect.zw;
  vec2 ndc = vec2(
    (screenPos.x / u_resolution.x) * 2.0 - 1.0,
    1.0 - (screenPos.y / u_resolution.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_uv = mix(a_uvRect.xy, a_uvRect.zw, a_corner);
  v_color = a_color;
}
`;

export const GLSL_TEXT_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec4 v_color;
uniform sampler2D u_atlas;
out vec4 fragColor;
void main() {
  float mask = texture(u_atlas, v_uv).a;
  fragColor = vec4(v_color.rgb, v_color.a * mask);
}
`;
