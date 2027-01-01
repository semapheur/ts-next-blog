import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPoincareBasis,
  classifyBasinEndState,
  computeBasinSliceCpu3D,
  computeBifurcationStep3D,
  computeComplexPlaneBasis3x3,
  computeFtleSliceCpu3D,
  computeInvariantManifolds3D,
  computeKaplanYorkeDimension,
  computeLyapunovTrajectory3D,
  computeRealEigenvector3x3,
  detectAndClassifyAttractors3D,
  extractFreeSymbols3D,
  extractPoincareCrossingsFromPoints,
  makeDefaultAttractors3D,
  makeDefaultBasins3D,
  makeDefaultBifurcation3D,
  makeDefaultManifolds3D,
  makeDefaultPoincare3D,
} from "./plot3dDynamicsEngine";
import { transpileExprToWgsl } from "./plot3dDynamicsGpu";
import {
  analyzeEquilibrium3D,
  integrateDynamicSystem3D,
} from "./plot3dOdeEngine";
import type { Bounds3D } from "./plot3dTypes";

const BOUNDS: Bounds3D = {
  xMin: -4,
  xMax: 4,
  yMin: -4,
  yMax: 4,
  zMin: -4,
  zMax: 4,
};

describe("plot3dDynamicsEngine", () => {
  it("computes real eigenvectors and 1D invariant manifolds on a 3D saddle", () => {
    const pFn = (x: number) => x;
    const qFn = (_x: number, y: number) => -y;
    const rFn = (_x: number, _y: number, z: number) => -2 * z;
    const eq = analyzeEquilibrium3D(pFn, qFn, rFn, 0, 0, 0);
    assert.ok(eq);
    const vPos = computeRealEigenvector3x3(eq.jacobian, 1);
    assert.ok(vPos);
    assert.ok(Math.abs(Math.abs(vPos.x) - 1) < 1e-4);

    const manifolds = computeInvariantManifolds3D(pFn, qFn, rFn, eq, BOUNDS, {
      ...makeDefaultManifolds3D(),
      horizon: 2.5,
      seedOffset: 0.1,
    });
    const stable = manifolds.curves.filter((c) => c.kind === "stable");
    const unstable = manifolds.curves.filter((c) => c.kind === "unstable");
    assert.equal(stable.length, 4); // 2 real stable modes * 2 signs
    assert.equal(unstable.length, 2); // 1 real unstable mode * 2 signs
    // Unstable manifold stays along x-axis
    for (const c of unstable) {
      for (const p of c.points) {
        assert.ok(Math.abs(p.y) < 1e-4 && Math.abs(p.z) < 1e-4);
      }
    }
  });

  it("computes 2D tangent manifold patch for complex-conjugate saddle-focus", () => {
    const pFn = (x: number, y: number) => -0.3 * x - y;
    const qFn = (x: number, y: number) => x - 0.3 * y;
    const rFn = (_x: number, _y: number, z: number) => 0.5 * z;
    const eq = analyzeEquilibrium3D(pFn, qFn, rFn, 0, 0, 0);
    assert.ok(eq);
    const basis = computeComplexPlaneBasis3x3(eq.jacobian, -0.3, 1.0);
    assert.ok(basis);
    assert.ok(Math.abs(basis.e1.z) < 1e-4 && Math.abs(basis.e2.z) < 1e-4);

    const manifolds = computeInvariantManifolds3D(pFn, qFn, rFn, eq, BOUNDS, {
      ...makeDefaultManifolds3D(),
      horizon: 3,
      seedOffset: 0.2,
      patchRings: 10,
    });
    assert.equal(manifolds.patches.length, 1);
    assert.equal(manifolds.patches[0].kind, "stable");
    assert.ok(manifolds.patches[0].rings.length >= 2);
  });

  it("records directional Poincaré crossings on a harmonic oscillator", () => {
    const pFn = (_x: number, y: number) => -y;
    const qFn = (x: number) => x;
    const rFn = () => 0;
    const res = integrateDynamicSystem3D(
      pFn,
      qFn,
      rFn,
      2,
      0,
      0,
      {
        method: "rk4",
        rtol: 1e-5,
        atol: 1e-7,
        maxStep: 0.1,
        minStep: 1e-6,
        fixedStep: 0.03,
        maxSteps: 1000,
        tMax: Math.PI * 4 + 0.1,
        direction: "forward",
      },
      BOUNDS,
    );
    const basis = buildPoincareBasis({
      ...makeDefaultPoincare3D(),
      center: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
      halfExtent: 4,
    });
    const posCrossings = extractPoincareCrossingsFromPoints(
      res.points,
      basis,
      "positive",
      20,
      { id: "ic1", label: "C₁", color: "#2563eb" },
    );
    assert.equal(posCrossings.length, 2);
    for (const c of posCrossings) {
      assert.ok(Math.abs(c.world.y) < 1e-6);
      assert.ok(c.world.x > 1.8 && c.world.x < 2.2);
    }
  });

  it("estimates positive largest Lyapunov exponent for the Lorenz attractor", () => {
    const sigma = 10,
      rho = 28,
      beta = 8 / 3;
    const pFn = (x: number, y: number) => sigma * (y - x);
    const qFn = (x: number, y: number, z: number) => x * (rho - z) - y;
    const rFn = (x: number, y: number, z: number) => x * y - beta * z;
    const res = computeLyapunovTrajectory3D(
      pFn,
      qFn,
      rFn,
      { x: 1, y: 1, z: 1 },
      {
        horizon: 24,
        transientTime: 4,
        dt: 0.015,
        renormInterval: 0.15,
        fullSpectrum: true,
      },
    );
    assert.equal(res.exponents.length, 3);
    assert.ok(
      res.exponents[0] > 0.4,
      `Expected positive Lorenz LLE, got ${res.exponents[0]}`,
    );
    assert.ok(
      res.exponents[2] < -8,
      `Expected strongly negative λ₃, got ${res.exponents[2]}`,
    );
    assert.ok(
      res.kaplanYorkeDim !== null &&
        res.kaplanYorkeDim > 1.8 &&
        res.kaplanYorkeDim < 2.4,
    );
  });

  it("computes Kaplan-Yorke dimension correctly", () => {
    assert.equal(computeKaplanYorkeDimension([-0.5, -1, -2]), 0);
    const d = computeKaplanYorkeDimension([0.9, 0, -14.57]);
    assert.ok(d !== null && Math.abs(d - (2 + 0.9 / 14.57)) < 1e-4);
  });

  it("detects FTLE ridge on a linear hyperbolic saddle flow", () => {
    const pFn = (x: number) => 0.8 * x;
    const qFn = (_x: number, y: number) => -0.8 * y;
    const rFn = (_x: number, _y: number, z: number) => -0.2 * z;
    const res = computeFtleSliceCpu3D(
      pFn,
      qFn,
      rFn,
      BOUNDS,
      "xy",
      0,
      9,
      2.0,
      0.05,
    );
    assert.equal(res.values.length, 81);
    assert.ok(
      Math.abs(res.minVal - 0.8) < 0.08,
      `Expected FTLE ~ 0.8, got ${res.minVal}`,
    );
    assert.ok(
      Math.abs(res.maxVal - 0.8) < 0.08,
      `Expected FTLE ~ 0.8, got ${res.maxVal}`,
    );
  });

  it("classifies basins of attraction and extracts boundary points on a bistable system", () => {
    // x' = x - x^3 (stable at -1 and +1), y' = -y, z' = -z
    const pFn = (x: number) => x - x * x * x;
    const qFn = (_x: number, y: number) => -y;
    const rFn = (_x: number, _y: number, z: number) => -z;
    const eqL = analyzeEquilibrium3D(pFn, qFn, rFn, -1, 0, 0)!;
    const eqR = analyzeEquilibrium3D(pFn, qFn, rFn, 1, 0, 0)!;
    const cfg = {
      ...makeDefaultBasins3D(),
      enabled: true,
      resolution: 12,
      horizon: 10,
    };
    const slice = computeBasinSliceCpu3D(
      pFn,
      qFn,
      rFn,
      BOUNDS,
      [eqL, eqR],
      cfg,
    );
    assert.equal(classifyBasinEndState([-1, 0, 0], [eqL, eqR], 0.25, 12), 0);
    assert.equal(classifyBasinEndState([1, 0, 0], [eqL, eqR], 0.25, 12), 1);
    assert.equal(classifyBasinEndState([20, 0, 0], [eqL, eqR], 0.25, 12), -2);
    assert.ok(
      slice.boundaryPoints.length > 0,
      "Expected adaptive boundary points along x = 0",
    );
  });

  it("detects and classifies equilibrium and periodic attractors", () => {
    const eqAttr = detectAndClassifyAttractors3D(
      (x) => -x,
      (_x, y) => -y,
      (_x, _y, z) => -z,
      BOUNDS,
      [
        analyzeEquilibrium3D(
          (x) => -x,
          (_x, y) => -y,
          (_x, _y, z) => -z,
          0,
          0,
          0,
        )!,
      ],
      [{ x: 2, y: 1, z: -1 }],
      {
        ...makeDefaultAttractors3D(),
        enabled: true,
        transientTime: 6,
        sampleTime: 4,
      },
    );
    assert.equal(eqAttr.length, 1);
    assert.equal(eqAttr[0].kind, "equilibrium");
  });

  it("extracts free parameter symbols and computes bifurcation sweep steps", () => {
    const syms = extractFreeSymbols3D(
      "σ * (y - x)",
      "x * (ρ - z) - y",
      "x * y - β * z",
    );
    assert.deepEqual(syms, ["β", "ρ", "σ"]);

    const asciiSyms = extractFreeSymbols3D(
      "sigma * (y - x)",
      "x * (rho - z) - y",
      "x * y - beta * z",
    );
    assert.deepEqual(asciiSyms, ["beta", "rho", "sigma"]);

    const step = computeBifurcationStep3D(
      (mu) => ({
        pFn: (x, y) => mu * x - y - x * (x * x + y * y),
        qFn: (x, y) => x + mu * y - y * (x * x + y * y),
        rFn: (_x, _y, z) => -z,
      }),
      0.5,
      BOUNDS,
      {
        ...makeDefaultBifurcation3D("mu"),
        observable: "extremaX",
        transientTime: 4,
        sampleTime: 10,
      },
      { x: 0.7, y: 0, z: 0 },
    );
    assert.ok(step.eqBranches.length >= 1);
    assert.ok(step.samples.length >= 1);
  });

  it("transpiles supported math expressions to WGSL and rejects unsupported ones", () => {
    const wgsl = transpileExprToWgsl("σ * (y - x) + sin(z^2)", { σ: 10 });
    assert.ok(wgsl && wgsl.includes("10.0") && wgsl.includes("pow(z, 2.0)"));
    assert.equal(transpileExprToWgsl("gamma(x)", {}), null);
    assert.equal(transpileExprToWgsl("unknownParam * x", {}), null);
  });

  it("provides all canonical strange attractor presets that compile and step safely", async () => {
    const { compile } = await import("mathjs");
    const { STRANGE_ATTRACTOR_PRESETS_3D } =
      await import("./plot3dDynamicsEngine");
    const ids = STRANGE_ATTRACTOR_PRESETS_3D.map((p) => p.id);
    for (const expected of [
      "lorenz",
      "rossler",
      "chen",
      "lu",
      "thomas",
      "halvorsen",
      "aizawa",
      "dadras",
      "sprott-a",
      "sprott-b",
      "sprott-c",
    ]) {
      assert.ok(ids.includes(expected), `Missing preset: ${expected}`);
    }
    const lorenz = STRANGE_ATTRACTOR_PRESETS_3D.find((p) => p.id === "lorenz")!;
    assert.deepEqual(Object.keys(lorenz.params), ["σ", "ρ", "β"]);
    assert.equal(lorenz.bifurcation?.parameterName, "ρ");
    for (const preset of STRANGE_ATTRACTOR_PRESETS_3D) {
      const pC = compile(preset.pExpr);
      const qC = compile(preset.qExpr);
      const rC = compile(preset.rExpr);
      const scope = {
        ...preset.params,
        x: preset.ic.x,
        y: preset.ic.y,
        z: preset.ic.z,
      };
      assert.ok(
        Number.isFinite(pC.evaluate(scope)),
        `${preset.id} P non-finite`,
      );
      assert.ok(
        Number.isFinite(qC.evaluate(scope)),
        `${preset.id} Q non-finite`,
      );
      assert.ok(
        Number.isFinite(rC.evaluate(scope)),
        `${preset.id} R non-finite`,
      );
      assert.ok(
        transpileExprToWgsl(preset.pExpr, preset.params) !== null,
        `${preset.id} P WGSL`,
      );
      assert.ok(
        transpileExprToWgsl(preset.qExpr, preset.params) !== null,
        `${preset.id} Q WGSL`,
      );
      assert.ok(
        transpileExprToWgsl(preset.rExpr, preset.params) !== null,
        `${preset.id} R WGSL`,
      );
    }
  });
});
