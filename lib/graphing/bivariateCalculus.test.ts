import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDivergenceEvaluator,
  createGradientFieldEvaluators,
  evaluateBivariateDiff,
  formatDiffCompactReadout,
  nextBivariatePointLabel,
  resolveScalarDisplayRange,
} from "./bivariateCalculus";

function approx(
  actual: number | null,
  expected: number,
  eps = 1e-3,
  msg?: string,
) {
  assert.ok(
    actual !== null && Number.isFinite(actual),
    `${msg ?? "value"} should be finite, got ${actual}`,
  );
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${msg ?? "value"}: expected ${expected} ± ${eps}, got ${actual}`,
  );
}

describe("evaluateBivariateDiff", () => {
  it("classifies a paraboloid minimum accurately", () => {
    const f = (x: number, y: number) => x * x + y * y;
    const res = evaluateBivariateDiff(f, 0, 0);
    assert.equal(res.valid, true);
    approx(res.value, 0, 1e-6, "f");
    approx(res.fx, 0, 1e-4, "fx");
    approx(res.fy, 0, 1e-4, "fy");
    approx(res.gradNorm, 0, 1e-4, "|grad|");
    approx(res.fxx, 2, 1e-2, "fxx");
    approx(res.fxy, 0, 1e-2, "fxy");
    approx(res.fyy, 2, 1e-2, "fyy");
    approx(res.hessianDet, 4, 1e-2, "det(H)");
    approx(res.laplacian, 4, 1e-2, "laplacian");
    assert.equal(res.classification, "min");
  });

  it("classifies a negative paraboloid maximum accurately", () => {
    const f = (x: number, y: number) => 5 - 2 * x * x - 3 * y * y;
    const res = evaluateBivariateDiff(f, 0, 0);
    assert.equal(res.valid, true);
    approx(res.value, 5, 1e-6, "f");
    approx(res.fxx, -4, 1e-2, "fxx");
    approx(res.fyy, -6, 1e-2, "fyy");
    approx(res.hessianDet, 24, 1e-1, "det(H)");
    approx(res.laplacian, -10, 1e-2, "laplacian");
    assert.equal(res.classification, "max");
  });

  it("classifies a saddle point and computes zero Laplacian for harmonic x^2 - y^2", () => {
    const f = (x: number, y: number) => x * x - y * y;
    const res = evaluateBivariateDiff(f, 0, 0);
    assert.equal(res.valid, true);
    approx(res.fxx, 2, 1e-2, "fxx");
    approx(res.fyy, -2, 1e-2, "fyy");
    approx(res.hessianDet, -4, 1e-2, "det(H)");
    approx(res.laplacian, 0, 1e-3, "laplacian");
    assert.equal(res.classification, "saddle");
  });

  it("computes exact first derivatives and zero Hessian for a linear plane", () => {
    const f = (x: number, y: number) => 3 * x - 4 * y + 2;
    const res = evaluateBivariateDiff(f, 1.5, -2);
    assert.equal(res.valid, true);
    approx(res.value, 14.5, 1e-6, "f");
    approx(res.fx, 3, 1e-4, "fx");
    approx(res.fy, -4, 1e-4, "fy");
    approx(res.gradNorm, 5, 1e-4, "|grad|");
    approx(res.fxx, 0, 1e-3, "fxx");
    approx(res.fxy, 0, 1e-3, "fxy");
    approx(res.fyy, 0, 1e-3, "fyy");
    approx(res.hessianDet, 0, 1e-3, "det(H)");
    approx(res.laplacian, 0, 1e-3, "laplacian");
    assert.equal(res.classification, "inconclusive");
  });

  it("computes mixed partial derivatives on a Gaussian peak", () => {
    const f = (x: number, y: number) => Math.exp(-(x * x + y * y));
    const x = 0.5;
    const y = -0.3;
    const e = Math.exp(-(x * x + y * y));
    const res = evaluateBivariateDiff(f, x, y);
    assert.equal(res.valid, true);
    approx(res.fx, -2 * x * e, 1e-4, "fx");
    approx(res.fy, -2 * y * e, 1e-4, "fy");
    approx(res.fxy, 4 * x * y * e, 1e-3, "fxy");
    approx(res.laplacian, (4 * (x * x + y * y) - 4) * e, 1e-3, "laplacian");
  });

  it("guards undefined domain points and non-finite inputs", () => {
    const logFn = (x: number, y: number) => Math.log(x + y);
    const bad = evaluateBivariateDiff(logFn, -1, -1);
    assert.equal(bad.valid, false);
    assert.equal(bad.value, null);
    assert.equal(bad.fx, null);

    const nanCoords = evaluateBivariateDiff((x, y) => x + y, Number.NaN, 0);
    assert.equal(nanCoords.valid, false);
  });
});

describe("createGradientFieldEvaluators", () => {
  it("matches analytical partial derivatives", () => {
    const f = (x: number, y: number) => Math.sin(x) * Math.cos(y);
    const { pFn, qFn } = createGradientFieldEvaluators(f);
    approx(pFn(0.7, -0.4), Math.cos(0.7) * Math.cos(-0.4), 1e-4, "pFn");
    approx(qFn(0.7, -0.4), -Math.sin(0.7) * Math.sin(-0.4), 1e-4, "qFn");
  });
});

describe("bivariate label and readout helpers", () => {
  it("reuses smallest freed subscript index", () => {
    assert.equal(nextBivariatePointLabel([]), "P₁");
    assert.equal(nextBivariatePointLabel(["P₁", "P₂"]), "P₃");
    assert.equal(nextBivariatePointLabel(["P₁", "P₃"]), "P₂");
    assert.equal(nextBivariatePointLabel(["P₂", "P₃"]), "P₁");
  });

  it("formats compact readout for valid and invalid results", () => {
    const valid = evaluateBivariateDiff((x, y) => x * x + y * y, 1, 2);
    const txt = formatDiffCompactReadout("P₁", valid);
    assert.ok(txt.startsWith("P₁"));
    assert.ok(txt.includes("f=5.00"));
    assert.ok(txt.includes("|∇f|="));

    const invalid = evaluateBivariateDiff((x) => Math.sqrt(x), -2, 0);
    assert.equal(formatDiffCompactReadout("P₂", invalid), "P₂: undef");
  });
});

describe("createDivergenceEvaluator", () => {
  it("computes zero divergence for rotational field (-y, x)", () => {
    const div = createDivergenceEvaluator(
      (_x, y) => -y,
      (x) => x,
    );
    approx(div(0, 0), 0, 1e-6, "div at origin");
    approx(div(2.5, -1.7), 0, 1e-6, "div off origin");
  });

  it("computes constant positive divergence for radial field (x, y)", () => {
    const div = createDivergenceEvaluator(
      (x) => x,
      (_x, y) => y,
    );
    approx(div(1.2, -3.4), 2, 1e-4, "div(x,y)");
  });

  it("matches analytical divergence for nonlinear field (x^2*y, y^3 + sin(x))", () => {
    const div = createDivergenceEvaluator(
      (x, y) => x * x * y,
      (x, y) => y * y * y + Math.sin(x),
    );
    const x = 1.3;
    const y = -0.8;
    approx(div(x, y), 2 * x * y + 3 * y * y, 1e-3, "div nonlinear");
  });

  it("returns NaN on undefined domain points and non-finite coordinates", () => {
    const div = createDivergenceEvaluator(
      (x) => Math.sqrt(x),
      (_x, y) => y,
    );
    assert.ok(Number.isNaN(div(-1, 0)));
    assert.ok(Number.isNaN(div(Number.NaN, 0)));
  });
});

describe("resolveScalarDisplayRange", () => {
  it("centers asymmetric range symmetrically around zero when enabled", () => {
    const res = resolveScalarDisplayRange(-1.5, 4.0, true);
    assert.equal(res.isConstant, false);
    assert.equal(res.min, -4.0);
    assert.equal(res.max, 4.0);
  });

  it("preserves exact bounds when symmetricZero is false", () => {
    const res = resolveScalarDisplayRange(-1.5, 4.0, false);
    assert.equal(res.isConstant, false);
    assert.equal(res.min, -1.5);
    assert.equal(res.max, 4.0);
  });

  it("handles constant zero and constant nonzero fields cleanly", () => {
    const zero = resolveScalarDisplayRange(0, 0, true);
    assert.equal(zero.isConstant, true);
    assert.equal(zero.constantValue, 0);
    assert.equal(zero.min, -1);
    assert.equal(zero.max, 1);

    const twoSym = resolveScalarDisplayRange(2, 2, true);
    assert.equal(twoSym.isConstant, true);
    assert.equal(twoSym.constantValue, 2);
    assert.equal(twoSym.min, -2);
    assert.equal(twoSym.max, 2);

    const twoAsym = resolveScalarDisplayRange(2, 2, false);
    assert.equal(twoAsym.isConstant, true);
    assert.equal(twoAsym.constantValue, 2);
    assert.ok(twoAsym.min < 2 && twoAsym.max > 2);
  });
});
