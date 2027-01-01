import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFractalScenePayload,
  colorFractalValueCpu,
  COMPLEX_FRACTAL_PRESETS,
  compileComplexFractal,
  createFastFractalEvaluator,
  DEFAULT_COMPLEX_FRACTAL_CONFIG,
  evaluateFractal3DHeight,
  evaluateFractalPoint,
  getFractalPresetById,
  makeFractalConfigFromPreset,
  type FractalPointEvaluation,
} from "./complexFractals";
import {
  buildComplexFractal3DGlslFragment,
  buildComplexFractal3DWgslShader,
  buildComplexFractalGlslFragment,
  buildComplexFractalWgslShader,
  COMPLEX_FRACTAL_UNIFORM_BYTES,
  COMPLEX_FRACTAL_UNIFORM_FLOATS,
  packComplexFractal3DUniforms,
  packComplexFractalUniforms,
} from "./complexFractalShaders";
import { DEFAULT_COMPLEX_RENDER_CONFIG } from "./complexTypes";
import { buildComplexFractal3DSurfaceGeometry } from "./plot3dGeometry";
import { DEFAULT_BOUNDS_3D, DEFAULT_COMPLEX_3D_CONFIG } from "./plot3dTypes";
import { DARK_THEME_PALETTE, type PlotSceneData } from "./types";

test("all 17 complex fractal presets compile cleanly across CPU, WGSL, and GLSL", () => {
  assert.equal(COMPLEX_FRACTAL_PRESETS.length, 17);

  const expectedCategories = new Set(["mandelbrot", "julia", "rootFinding"]);
  for (const preset of COMPLEX_FRACTAL_PRESETS) {
    assert.ok(
      expectedCategories.has(preset.category),
      `preset ${preset.id} category`,
    );
    assert.ok(
      preset.description.length > 10,
      `preset ${preset.id} description`,
    );
    assert.ok(
      preset.characteristics.length > 10,
      `preset ${preset.id} characteristics`,
    );
    const vp = preset.config.recommendedViewport;
    assert.ok(
      vp.xMax > vp.xMin && vp.yMax > vp.yMin,
      `preset ${preset.id} viewport`,
    );

    const cfg = makeFractalConfigFromPreset(preset);
    const compiled = compileComplexFractal(cfg);
    assert.equal(
      compiled.ok,
      true,
      `preset ${preset.id} failed: ${compiled.error}`,
    );
    assert.ok(compiled.stepCompiled.wgslExpr.length > 0);
    assert.ok(compiled.stepCompiled.glslExpr.length > 0);
    assert.ok(compiled.stepCompiled.evaluator !== null);
  }
});

test("Mandelbrot, Multibrot, Burning Ship, Tricorn, Celtic, and Perpendicular Burning Ship behaviors", () => {
  // Classical Mandelbrot
  const mandel = makeFractalConfigFromPreset(
    getFractalPresetById("mandelbrot")!,
  );
  const mandelComp = compileComplexFractal(mandel);
  const originRes = evaluateFractalPoint(mandelComp, mandel, { re: 0, im: 0 });
  assert.equal(originRes.status, "interior");
  assert.equal(originRes.escaped, false);

  const outRes = evaluateFractalPoint(mandelComp, mandel, { re: 2, im: 0.5 });
  assert.equal(outRes.status, "escaped");
  assert.equal(outRes.escaped, true);
  assert.ok(outRes.iterations <= 3);

  // Multibrot with p = 3
  const multi = makeFractalConfigFromPreset(getFractalPresetById("multibrot")!);
  const multiComp = compileComplexFractal(multi);
  assert.equal(
    evaluateFractalPoint(multiComp, multi, { re: 0, im: 0 }).status,
    "interior",
  );
  assert.equal(
    evaluateFractalPoint(multiComp, multi, { re: 1.5, im: 1.2 }).status,
    "escaped",
  );

  // Parameter modification without recreating preset (p = 4)
  const multiP4 = { ...multi, p: { re: 4, im: 0 } };
  const multiP4Comp = compileComplexFractal(multiP4);
  assert.equal(multiP4Comp.ok, true);
  assert.equal(
    evaluateFractalPoint(multiP4Comp, multiP4, { re: 0, im: 0 }).status,
    "interior",
  );

  // Burning Ship, Tricorn, Celtic Mandelbrot, Perpendicular Burning Ship
  for (const id of [
    "burning-ship",
    "tricorn",
    "celtic-mandelbrot",
    "perpendicular-burning-ship",
  ]) {
    const cfg = makeFractalConfigFromPreset(getFractalPresetById(id)!);
    const comp = compileComplexFractal(cfg);
    const inside = evaluateFractalPoint(comp, cfg, { re: -0.2, im: 0 });
    const outside = evaluateFractalPoint(comp, cfg, { re: 3, im: 2 });
    assert.equal(
      inside.escaped,
      false,
      `${id} expected interior near (-0.2, 0)`,
    );
    assert.equal(outside.escaped, true, `${id} expected escaped at (3, 2)`);
  }
});

test("Julia family including Phoenix Julia previous-state dependency z_prev", () => {
  for (const id of [
    "julia-quadratic",
    "julia-multibrot",
    "julia-burning-ship",
    "julia-tricorn",
    "julia-phoenix",
  ]) {
    const cfg = makeFractalConfigFromPreset(getFractalPresetById(id)!);
    assert.equal(cfg.planeRole, "dynamical");
    assert.equal(cfg.usePixelAsC, false);
    const comp = compileComplexFractal(cfg);
    assert.equal(comp.ok, true);
    const outside = evaluateFractalPoint(comp, cfg, { re: 3, im: 3 });
    assert.equal(outside.escaped, true, `${id} should escape far outside`);
    if (id === "julia-phoenix") {
      assert.equal(comp.usesPrevState, true);
      const inside = evaluateFractalPoint(comp, cfg, { re: 0, im: 0.75 });
      assert.equal(
        inside.escaped,
        false,
        "Phoenix Julia should stay bounded at (0, 0.75i)",
      );
      // Confirm z_prev alters step evaluation vs p = 0
      const noMemCfg = { ...cfg, p: { re: 0, im: 0 } };
      const noMemRes = evaluateFractalPoint(comp, noMemCfg, {
        re: 0.4,
        im: 0.4,
      });
      const memRes = evaluateFractalPoint(comp, cfg, { re: 0.4, im: 0.4 });
      assert.notEqual(
        Math.hypot(memRes.finalZ.re, memRes.finalZ.im),
        Math.hypot(noMemRes.finalZ.re, noMemRes.finalZ.im),
      );
    }
  }
});

test("Newton, Nova, and Halley root-finding fractals converge with explicit and finite-difference derivatives", () => {
  // Newton z^3 - 1
  const newton3 = makeFractalConfigFromPreset(
    getFractalPresetById("newton-cubic")!,
  );
  const newton3Comp = compileComplexFractal(newton3);
  const r1 = evaluateFractalPoint(newton3Comp, newton3, { re: 0.9, im: 0.05 });
  assert.equal(r1.status, "converged");
  assert.equal(r1.converged, true);
  assert.ok(Math.hypot(r1.finalZ.re - 1, r1.finalZ.im) < 1e-3);

  // Newton z^3 - 1 with blank derivFormula -> finite difference fallback
  const newton3Auto = { ...newton3, derivFormula: "" };
  const newton3AutoComp = compileComplexFractal(newton3Auto);
  assert.equal(newton3AutoComp.hasExplicitDeriv, false);
  const r1Auto = evaluateFractalPoint(newton3AutoComp, newton3Auto, {
    re: 0.9,
    im: 0.05,
  });
  assert.equal(r1Auto.converged, true);
  assert.ok(Math.hypot(r1Auto.finalZ.re - 1, r1Auto.finalZ.im) < 1e-3);

  // Newton z^4 - 1, z^5 - 1, and z^3 - 2z + 2
  for (const id of ["newton-quartic", "newton-quintic", "newton-general"]) {
    const cfg = makeFractalConfigFromPreset(getFractalPresetById(id)!);
    const comp = compileComplexFractal(cfg);
    const pt = evaluateFractalPoint(comp, cfg, { re: 1.1, im: 0.2 });
    assert.equal(pt.converged, true, `${id} should converge`);
  }

  // Halley with explicit & automatic second derivative
  const halley = makeFractalConfigFromPreset(getFractalPresetById("halley")!);
  const halleyComp = compileComplexFractal(halley);
  const hExplicit = evaluateFractalPoint(halleyComp, halley, {
    re: -0.45,
    im: 0.85,
  });
  assert.equal(hExplicit.converged, true);

  const halleyAuto = { ...halley, derivFormula: "", secondDerivFormula: "" };
  const halleyAutoComp = compileComplexFractal(halleyAuto);
  const hAuto = evaluateFractalPoint(halleyAutoComp, halleyAuto, {
    re: -0.45,
    im: 0.85,
  });
  assert.equal(hAuto.converged, true);

  // Nova converges near attracting root x = 1 for default c = (0, 0)
  const nova = makeFractalConfigFromPreset(getFractalPresetById("nova")!);
  const novaComp = compileComplexFractal(nova);
  const novaConv = evaluateFractalPoint(novaComp, nova, { re: 0.95, im: 0.1 });
  assert.equal(novaConv.converged, true);
});

test("custom slider parameters in fractal formula stay independent from reserved symbols", () => {
  const cfg = {
    ...DEFAULT_COMPLEX_FRACTAL_CONFIG,
    formula: "z^2 + k * c",
  };
  const comp = compileComplexFractal(cfg, { k: 0.5 });
  assert.equal(comp.ok, true);
  const p = evaluateFractalPoint(comp, cfg, { re: -1.5, im: 0 });
  // With k = 0.5, effective c = -0.75 which is on the boundary / interior of Mandelbrot
  assert.ok(p.iterations > 10);
});

test("GPU fractal uniform packing and 2D/3D WGSL & GLSL shader builders", () => {
  assert.equal(
    COMPLEX_FRACTAL_UNIFORM_BYTES,
    COMPLEX_FRACTAL_UNIFORM_FLOATS * 4,
  );

  const mandel = makeFractalConfigFromPreset(
    getFractalPresetById("mandelbrot")!,
  );
  const mandelComp = compileComplexFractal(mandel);
  const payload = buildFractalScenePayload(
    mandelComp,
    mandel,
    DEFAULT_COMPLEX_RENDER_CONFIG,
    mandelComp,
  );
  assert.ok(payload && payload.fractal);

  const scene2d: PlotSceneData = {
    transform: { scaleX: 180, scaleY: 180, offsetX: 400, offsetY: 300 },
    coordSystem: "complex",
    angleUnit: "rad",
    axisLayout: "cross",
    theme: DARK_THEME_PALETTE,
    showCrosshair: false,
    pointerScreen: null,
    pointerWorld: null,
    snapHit: null,
    heatmap: null,
    integralTriangles: [],
    strokes: [],
    markers: [],
    labels: [],
    complexDomain: payload,
  };

  const u2d = packComplexFractalUniforms(
    scene2d,
    800,
    600,
    1,
    1,
    payload.fractal,
    DEFAULT_COMPLEX_RENDER_CONFIG,
  );
  assert.equal(u2d.length, COMPLEX_FRACTAL_UNIFORM_FLOATS);
  for (let i = 0; i < u2d.length; i++) {
    assert.ok(Number.isFinite(u2d[i]), `2D uniform[${i}] not finite`);
  }

  const u3d = packComplexFractal3DUniforms(
    payload.fractal,
    DEFAULT_COMPLEX_RENDER_CONFIG,
    1,
    1,
    0.95,
    6,
    -6,
    6,
  );
  assert.equal(u3d.length, COMPLEX_FRACTAL_UNIFORM_FLOATS);
  for (let i = 0; i < u3d.length; i++) {
    assert.ok(Number.isFinite(u3d[i]), `3D uniform[${i}] not finite`);
  }

  const wgsl2d = buildComplexFractalWgslShader(payload.fractal);
  const glsl2d = buildComplexFractalGlslFragment(payload.fractal);
  const wgsl3d = buildComplexFractal3DWgslShader(payload.fractal);
  const glsl3d = buildComplexFractal3DGlslFragment(payload.fractal);

  assert.ok(wgsl2d.includes("fn eval_step("));
  assert.ok(wgsl2d.includes("fn sampleRamp("));
  assert.ok(glsl2d.includes("vec2 eval_step("));
  assert.ok(glsl2d.includes("u_data[26]"));
  assert.ok(wgsl3d.includes("cf: ComplexFractalUniforms"));
  assert.ok(wgsl3d.includes("fwidth("));
  assert.ok(glsl3d.includes("u_cfg[26]"));
});

test("3D fractal relief surface builder and CPU coloring produce finite geometry", () => {
  const newton = makeFractalConfigFromPreset(
    getFractalPresetById("newton-cubic")!,
  );
  const newtonComp = compileComplexFractal(newton);

  const pt = evaluateFractalPoint(newtonComp, newton, { re: 0.9, im: 0.1 });
  const h = evaluateFractal3DHeight(pt, newton, "convergence", 1, 6);
  assert.ok(Number.isFinite(h.height));
  const colHue = colorFractalValueCpu(pt, newton, 1);
  const colRamp = colorFractalValueCpu(
    pt,
    { ...newton, rootColorMode: "rampByRoot" },
    0.9,
  );
  assert.equal(colHue.length, 4);
  assert.equal(colRamp.length, 4);

  const geom = buildComplexFractal3DSurfaceGeometry(
    newtonComp,
    newton,
    { ...DEFAULT_COMPLEX_3D_CONFIG, resolution: 16 },
    DEFAULT_BOUNDS_3D,
    { x: 4, y: 4, z: 4 },
    { strictClipZ: true },
  );
  assert.ok(geom.opaque.length > 0 || geom.translucent.length > 0);
  assert.ok(geom.pickable.tris.length > 0);
  assert.ok(Number.isFinite(geom.scalarMin) && Number.isFinite(geom.scalarMax));

  const geomFast = buildComplexFractal3DSurfaceGeometry(
    newtonComp,
    newton,
    { ...DEFAULT_COMPLEX_3D_CONFIG, resolution: 16 },
    DEFAULT_BOUNDS_3D,
    { x: 4, y: 4, z: 4 },
    { strictClipZ: true, gpuShaded: true, skipPickable: true },
  );
  assert.equal(geomFast.translucent.length, geom.translucent.length);
  assert.equal(geomFast.opaque.length, geom.opaque.length);
  assert.equal(geomFast.pickable.tris.length, 0);
  assert.equal(geomFast.pickable.meta.length, 0);
  assert.equal(geomFast.scalarMin, geom.scalarMin);
  assert.equal(geomFast.scalarMax, geom.scalarMax);
});

test("fast zero-alloc fractal VM evaluator matches reference evaluator across all presets and functions", () => {
  const sampleCoords: Array<[number, number]> = [
    [0, 0],
    [-0.75, 0.2],
    [0.35, -0.45],
    [1.15, 0.85],
    [-1.4, -0.6],
  ];
  const scratch: FractalPointEvaluation = {
    status: "interior",
    iterations: 0,
    smoothIter: 0,
    finalZ: { re: 0, im: 0 },
    lastDelta: 0,
    escaped: false,
    converged: false,
  };

  for (const preset of COMPLEX_FRACTAL_PRESETS) {
    const cfg = makeFractalConfigFromPreset(preset);
    const comp = compileComplexFractal(cfg);
    assert.ok(
      comp.stepCompiled.fastEvaluator !== null,
      `${preset.id} fastEvaluator missing`,
    );
    const fastEval = createFastFractalEvaluator(comp, cfg);
    for (const [px, py] of sampleCoords) {
      const ref = evaluateFractalPoint(comp, cfg, { re: px, im: py });
      fastEval(px, py, scratch);
      assert.equal(
        scratch.status,
        ref.status,
        `${preset.id} (${px},${py}) status`,
      );
      assert.equal(
        scratch.iterations,
        ref.iterations,
        `${preset.id} (${px},${py}) iterations`,
      );
      assert.equal(
        scratch.escaped,
        ref.escaped,
        `${preset.id} (${px},${py}) escaped`,
      );
      assert.equal(
        scratch.converged,
        ref.converged,
        `${preset.id} (${px},${py}) converged`,
      );
      assert.ok(
        Math.abs(scratch.smoothIter - ref.smoothIter) < 1e-9,
        `${preset.id} (${px},${py}) smoothIter`,
      );
      if (Number.isFinite(ref.finalZ.re) && Number.isFinite(ref.finalZ.im)) {
        assert.ok(
          Math.abs(scratch.finalZ.re - ref.finalZ.re) < 1e-9 &&
            Math.abs(scratch.finalZ.im - ref.finalZ.im) < 1e-9,
          `${preset.id} (${px},${py}) finalZ`,
        );
      }
    }
  }

  // Also test transcendental, hyperbolic, inverse, and root ops directly on fastEvaluator
  const extraExprs = [
    "sin(z) + cos(c) - tan(0.25 * z)",
    "exp(z * 0.4) + log(z + 2) + sqrt(z + 1)",
    "sinh(z * 0.3) + cosh(z * 0.2) + tanh(0.3 * z)",
    "conj(z)^3 + abs(re(z)) + i * abs(im(z)) + arg(z + 2) * 0.1",
    "z^p + a * z_prev + nthRoot(z + 3, 2)",
  ];
  const ctx = {
    c: { re: -0.3, im: 0.45 },
    p: { re: 2.3, im: -0.1 },
    a: { re: 0.85, im: 0.05 },
    z_prev: { re: 0.2, im: -0.15 },
  };
  const vmOut = new Float64Array(2);
  for (const expr of extraExprs) {
    const comp = compileComplexFractal({
      ...DEFAULT_COMPLEX_FRACTAL_CONFIG,
      formula: expr,
    });
    assert.equal(comp.ok, true, `extra expr ${expr} failed: ${comp.error}`);
    const refFn = comp.stepCompiled.evaluator!;
    const fastFn = comp.stepCompiled.fastEvaluator!;
    for (const [zr, zi] of sampleCoords) {
      const refVal = refFn({ re: zr, im: zi }, ctx);
      fastFn(
        zr,
        zi,
        ctx.c.re,
        ctx.c.im,
        ctx.p.re,
        ctx.p.im,
        ctx.a.re,
        ctx.a.im,
        ctx.z_prev.re,
        ctx.z_prev.im,
        vmOut,
      );
      if (Number.isFinite(refVal.re) && Number.isFinite(refVal.im)) {
        assert.ok(
          Math.abs(vmOut[0] - refVal.re) < 1e-10 &&
            Math.abs(vmOut[1] - refVal.im) < 1e-10,
          `${expr} (${zr},${zi}) mismatch: vm=(${vmOut[0]},${vmOut[1]}) ref=(${refVal.re},${refVal.im})`,
        );
      }
    }
  }
});
