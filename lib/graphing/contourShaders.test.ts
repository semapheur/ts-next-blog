import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildContourGlslFragment,
  buildContourWgslShader,
  compileScalarFieldToGpu,
  CONTOUR_UNIFORM_FLOATS,
  estimateScalarRange,
  packContourUniforms,
} from "./contourShaders";

describe("2D GPU anti-moiré contour shaders", () => {
  it("translates scalar mathjs expressions with parameters into WGSL and GLSL", () => {
    const basic = compileScalarFieldToGpu("sin(x) * cos(y)");
    assert.ok(basic);
    assert.ok(basic.wgslExpr.includes("sin(x)"));
    assert.ok(basic.wgslExpr.includes("cos(y)"));
    assert.ok(basic.glslExpr.includes("sin(x)"));
    assert.ok(basic.glslExpr.includes("cos(y)"));

    const param = compileScalarFieldToGpu("a * sin(k * hypot(x, y)) + x^2", {
      a: 1.5,
      k: 2,
    });
    assert.ok(param);
    assert.ok(param.wgslExpr.includes("(1.5)"));
    assert.ok(param.wgslExpr.includes("(2.0)"));
    assert.ok(param.wgslExpr.includes("length(vec2f(x, y))"));
    assert.ok(param.glslExpr.includes("length(vec2(x, y))"));
    assert.ok(param.wgslExpr.includes("s_pow(x, 2.0)"));
    assert.ok(param.exprKey.includes("a=1.5,k=2"));

    const atan2Res = compileScalarFieldToGpu("atan2(y, x) + mod(x, 2)");
    assert.ok(atan2Res);
    assert.ok(atan2Res.wgslExpr.includes("atan2(y, x)"));
    assert.ok(atan2Res.glslExpr.includes("s_atan2(y, x)"));

    // Unsupported symbols/functions gracefully return null for CPU fallback
    assert.equal(compileScalarFieldToGpu("erf(x)"), null);
    assert.equal(compileScalarFieldToGpu("unknownVar + x"), null);
    assert.equal(compileScalarFieldToGpu("sin("), null);
    assert.equal(compileScalarFieldToGpu("   "), null);
  });

  it("emits uniform-control-flow multi-tap anti-moiré Nyquist fade in WGSL and GLSL", () => {
    const compiled = compileScalarFieldToGpu("sin(x^2 + y^2)")!;
    const wgsl = buildContourWgslShader(compiled.wgslExpr);
    const glsl = buildContourGlslFragment(compiled.glslExpr);

    for (const token of [
      "fn eval_f(x: f32, y: f32) -> f32",
      "fwidth(u0)",
      "localSpan",
      "nyquistWash",
      "lineFade",
      "textureSample(uRampTex, uRampSampler",
      "discFade",
    ]) {
      assert.ok(wgsl.includes(token), `WGSL contour shader missing ${token}`);
    }

    // Ensure WGSL calls fwidth and textureSample before any discard
    const firstDiscard = wgsl.indexOf("discard;");
    assert.ok(firstDiscard > wgsl.indexOf("fwidth(u0)"));
    assert.ok(firstDiscard > wgsl.indexOf("textureSample(uRampTex"));

    for (const token of [
      "float eval_f(float x, float y)",
      "fwidth(u0)",
      "localSpan",
      "nyquistWash",
      "lineFade",
      "texture(u_ramp",
      "discFade",
    ]) {
      assert.ok(glsl.includes(token), `GLSL contour shader missing ${token}`);
    }
  });

  it("packs contour uniforms with DPR-aware line thickness and ramp flags", () => {
    const u = packContourUniforms(
      {
        id: "c1",
        exprKey: "sin(x)*cos(y)",
        wgslExpr: "(sin(x) * cos(y))",
        glslExpr: "(sin(x) * cos(y))",
        min: -1,
        max: 1,
        levels: 12,
        halfWidth: 1.1,
        color: [0.1, 0.4, 0.9, 0.88],
        useColormap: true,
        rampId: "viridis",
      },
      { scaleX: 40, scaleY: 35, offsetX: 500, offsetY: 300 },
      1000,
      600,
      2,
    );
    assert.equal(u.length, CONTOUR_UNIFORM_FLOATS);
    assert.equal(u[0], 1000);
    assert.equal(u[1], 600);
    assert.equal(u[2], 40);
    assert.equal(u[3], 35);
    assert.equal(u[6], -1);
    assert.equal(u[7], 1);
    assert.equal(u[8], 12);
    assert.equal(u[10], 1);
    assert.equal(u[11], 2);
    assert.ok(Math.abs(u[15] - 0.88) < 1e-6);
  });

  it("estimates finite scalar ranges safely while ignoring NaN/Inf singularities", () => {
    const range = estimateScalarRange(
      (x, y) =>
        Math.abs(x) < 0.05 && Math.abs(y) < 0.05
          ? Number.NaN
          : Math.sin(x) * Math.cos(y),
      { xMin: -5, xMax: 5, yMin: -5, yMax: 5 },
    );
    assert.ok(range);
    assert.ok(range.min < -0.9 && range.max > 0.9);

    assert.equal(
      estimateScalarRange(() => 3, { xMin: -5, xMax: 5, yMin: -5, yMax: 5 }),
      null,
    );
    assert.equal(
      estimateScalarRange(() => Number.POSITIVE_INFINITY, {
        xMin: -5,
        xMax: 5,
        yMin: -5,
        yMax: 5,
      }),
      null,
    );
  });
});
