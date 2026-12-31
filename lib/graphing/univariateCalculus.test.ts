import assert from "node:assert/strict";
import test from "node:test";
import {
  compileUnivariateOperator,
  formatOperatorLabel,
  isIntegerOrder,
  makeDefaultUnivariateOperator,
  resizeIntegrationConstants,
} from "./univariateCalculus";
import type { UnivariateCalculusOperatorItem } from "./types";

function makeOp(
  patch: Partial<UnivariateCalculusOperatorItem>,
): UnivariateCalculusOperatorItem {
  return {
    ...makeDefaultUnivariateOperator("op-1"),
    ...patch,
  };
}

test("integer derivatives D^n match closed-form symbolic derivatives including higher orders", () => {
  const op3 = makeOp({ kind: "derivative", order: 3 });
  const res3 = compileUnivariateOperator("sin(x) + 2*x^4", "f", op3);
  assert.equal(res3.ok, true);
  assert.equal(res3.usedSymbolic, true);
  assert.ok(res3.evaluator);
  // d^3/dx^3 (sin(x) + 2x^4) = -cos(x) + 48x
  for (const x of [-1.5, 0, 1.2, 2.5]) {
    const expected = -Math.cos(x) + 48 * x;
    assert.ok(Math.abs(res3.evaluator!(x) - expected) < 1e-8);
  }

  // Numerical stencil fallback when expression lacks symbolic derivative (abs)
  const op1 = makeOp({ kind: "derivative", order: 1 });
  const resAbs = compileUnivariateOperator("abs(x - 1) + 0.5*x^2", "f", op1);
  assert.equal(resAbs.ok, true);
  assert.ok(resAbs.evaluator);
  // At x = 3 (>1): d/dx ((x - 1) + 0.5x^2) = 1 + 3 = 4
  assert.ok(Math.abs(resAbs.evaluator!(3) - 4) < 1e-5);
  // At x = -2 (<1): d/dx (-(x - 1) + 0.5x^2) = -1 - 2 = -3
  assert.ok(Math.abs(resAbs.evaluator!(-2) - -3) < 1e-5);
});

test("integer antiderivatives I^n satisfy Taylor constants c_k = F^(k)(a) at basePoint a", () => {
  // f(x) = 6x -> I_1^2 f(x) with c0 = 4, c1 = -2:
  // int_1^x (x - t) * 6t dt = (x - 1)^2 * (x + 2) = x^3 - 3x + 2
  // Total = (x - 1)^2 * (x + 2) + 4 - 2*(x - 1)
  // Check F''(x) = 6x, F'(1) = -2, F(1) = 4
  const op = makeOp({
    kind: "integral",
    order: 2,
    basePoint: 1,
    direction: "both",
    constants: [4, -2],
  });
  const res = compileUnivariateOperator("6*x", "f", op);
  assert.equal(res.ok, true);
  assert.ok(res.evaluator);
  const fn = res.evaluator!;

  assert.ok(Math.abs(fn(1) - 4) < 1e-10);
  // Exact polynomial antiderivative: F(x) = x^3 - 3x + 2 + 4 - 2(x - 1) = x^3 - 5x + 8
  for (const x of [-2, 0, 1, 2.5, 4]) {
    const exact = x ** 3 - 5 * x + 8;
    assert.ok(Math.abs(fn(x) - exact) < 1e-7);
  }

  // Right-only restriction returns NaN for x > a
  const opRight = makeOp({
    kind: "integral",
    order: 1,
    basePoint: 1,
    direction: "right",
    constants: [3],
  });
  const resRight = compileUnivariateOperator("2*x", "f", opRight);
  assert.ok(Number.isNaN(resRight.evaluator!(2)));
  assert.ok(Math.abs(resRight.evaluator!(0) - 2) < 1e-8); // 3 + (0^2 - 1^2) = 2
});

test("fractional Riemann-Liouville integral matches analytical power-law formula", () => {
  // I_0^0.5 (x) = (Gamma(2)/Gamma(2.5)) x^1.5 = (4 / (3 * sqrt(pi))) x^1.5
  const op = makeOp({
    kind: "integral",
    order: 0.5,
    basePoint: 0,
    direction: "left",
  });
  const res = compileUnivariateOperator("x", "f", op);
  assert.equal(res.ok, true);
  assert.ok(res.evaluator);
  const fn = res.evaluator!;

  assert.ok(Number.isNaN(fn(-0.5))); // outside left-sided domain x > a
  for (const x of [0.25, 1, 2.5, 4]) {
    const exact = (4 / (3 * Math.sqrt(Math.PI))) * Math.pow(x, 1.5);
    assert.ok(Math.abs(fn(x) - exact) < 1e-6);
  }

  // Right-sided RL integral for x < a=2 of f(x) = 1: (2 - x)^0.5 / Gamma(1.5)
  const opRight = makeOp({
    kind: "integral",
    order: 0.5,
    basePoint: 2,
    direction: "right",
  });
  const resRight = compileUnivariateOperator("1", "f", opRight);
  assert.ok(resRight.evaluator);
  assert.ok(Number.isNaN(resRight.evaluator!(3)));
  const exactRight = (2 / Math.sqrt(Math.PI)) * Math.sqrt(1.5);
  assert.ok(Math.abs(resRight.evaluator!(0.5) - exactRight) < 1e-7);
});

test("Caputo vs Riemann-Liouville fractional derivatives agree for f(a)=0 and differ appropriately on constants", () => {
  // Constant function f(x) = 1, a = 0, order = 0.5:
  // Caputo D^0.5 (1) = 0
  // Riemann-Liouville D^0.5 (1) = 1 / sqrt(pi * x)
  const capConst = compileUnivariateOperator(
    "1",
    "f",
    makeOp({
      kind: "derivative",
      order: 0.5,
      framework: "caputo",
      basePoint: 0,
      direction: "left",
    }),
  );
  const rlConst = compileUnivariateOperator(
    "1",
    "f",
    makeOp({
      kind: "derivative",
      order: 0.5,
      framework: "riemann-liouville",
      basePoint: 0,
      direction: "left",
    }),
  );
  assert.ok(capConst.evaluator && rlConst.evaluator);
  for (const x of [0.25, 1, 3]) {
    assert.ok(Math.abs(capConst.evaluator!(x)) < 1e-9);
    assert.ok(
      Math.abs(rlConst.evaluator!(x) - 1 / Math.sqrt(Math.PI * x)) < 1e-6,
    );
  }

  // Linear function f(x) = x - 1 anchored at a = 1 (so f(1) = 0), order = 0.5:
  // Both Caputo and RL yield (2 / sqrt(pi)) * sqrt(x - 1)
  const capLin = compileUnivariateOperator(
    "x - 1",
    "f",
    makeOp({
      kind: "derivative",
      order: 0.5,
      framework: "caputo",
      basePoint: 1,
      direction: "left",
    }),
  );
  const rlLin = compileUnivariateOperator(
    "x - 1",
    "f",
    makeOp({
      kind: "derivative",
      order: 0.5,
      framework: "riemann-liouville",
      basePoint: 1,
      direction: "left",
    }),
  );
  assert.ok(capLin.evaluator && rlLin.evaluator);
  for (const x of [1.25, 2, 5]) {
    const exact = (2 / Math.sqrt(Math.PI)) * Math.sqrt(x - 1);
    assert.ok(Math.abs(capLin.evaluator!(x) - exact) < 1e-6);
    assert.ok(Math.abs(rlLin.evaluator!(x) - exact) < 1e-6);
  }
});

test("fractional semigroup consistency and integer limit reduction", () => {
  // For f(x) = x^2 - 1 anchored at a = 0:
  // Caputo D^1.9999 f(x) approaches f''(x) = 2
  const nearInt = compileUnivariateOperator(
    "x^2 - 1",
    "f",
    makeOp({
      kind: "derivative",
      order: 1.9999,
      framework: "caputo",
      basePoint: 0,
      direction: "left",
    }),
  );
  assert.ok(nearInt.evaluator);
  assert.ok(Math.abs(nearInt.evaluator!(1.5) - 2) < 5e-3);

  // Composition check: D^0.5 (I^0.5 (sin(x))) approx sin(x)
  // Using analytical Taylor test: for f(x) = x^2, I_0^0.5 f(x) = Gamma(3)/Gamma(3.5) x^2.5,
  // and D_0^0.5 applied to x^2.5 gives Gamma(3.5)/Gamma(3) x^2 => recovers x^2.
  const gamma3Over3_5 = 2 / ((15 / 8) * Math.sqrt(Math.PI));
  const backDeriv = compileUnivariateOperator(
    `${gamma3Over3_5} * x^2.5`,
    "g",
    makeOp({
      kind: "derivative",
      order: 0.5,
      framework: "riemann-liouville",
      basePoint: 0,
      direction: "left",
    }),
  );
  assert.ok(backDeriv.evaluator);
  for (const x of [0.5, 1.5, 3]) {
    assert.ok(Math.abs(backDeriv.evaluator!(x) - x * x) < 1e-4);
  }
});

test("handles singularities, domain boundaries, and helper formatting cleanly", () => {
  // Pole crossing: I_{-1}^1 (1/x) at x = 1 crosses x = 0 pole -> returns NaN
  const poleInt = compileUnivariateOperator(
    "1/x",
    "f",
    makeOp({
      kind: "integral",
      order: 1,
      basePoint: -1,
      direction: "both",
      constants: [0],
    }),
  );
  assert.equal(poleInt.ok, true);
  assert.ok(poleInt.evaluator);
  assert.ok(Number.isNaN(poleInt.evaluator!(1)));
  assert.ok(Number.isFinite(poleInt.evaluator!(-0.5)));

  // Outside real domain sqrt(x) at basePoint a = -2 gives warning + NaN
  const domOp = compileUnivariateOperator(
    "sqrt(x)",
    "f",
    makeOp({
      kind: "integral",
      order: 0.5,
      basePoint: -2,
      direction: "left",
    }),
  );
  assert.equal(domOp.ok, true);
  assert.ok(domOp.warning);
  assert.ok(Number.isNaN(domOp.evaluator!(1)));

  // Helpers
  assert.equal(isIntegerOrder(2), true);
  assert.equal(isIntegerOrder(2.000000001), true);
  assert.equal(isIntegerOrder(0.5), false);
  assert.deepEqual(resizeIntegrationConstants([3, 5], 4), [3, 5, 0, 0]);
  assert.deepEqual(resizeIntegrationConstants([3, 5, 7], 2), [3, 5]);
  const lbl = formatOperatorLabel(
    "f",
    makeOp({ kind: "derivative", order: 0.5 }),
  );
  assert.equal(lbl.shortLabel, "ᶜD^0.5 f");

  // Default operators always use integer orders with integer mode across added plots
  const def0 = makeDefaultUnivariateOperator("op-a", 0, 0);
  const def1 = makeDefaultUnivariateOperator("op-b", 1, 1);
  const def2 = makeDefaultUnivariateOperator("op-c", 2, 2);
  assert.equal(def0.order, 1);
  assert.equal(def1.order, 2);
  assert.equal(def2.order, 3);
  assert.equal(def0.orderMode, "integer");
  assert.equal(def1.orderMode, "integer");
  assert.equal(isIntegerOrder(def0.order), true);
  assert.equal(isIntegerOrder(def1.order), true);
  assert.equal(isIntegerOrder(def2.order), true);
  assert.deepEqual(def1.constants, [0, 0]);
});
