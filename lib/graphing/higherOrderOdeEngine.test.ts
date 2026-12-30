import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_HIGHER_ODE_SOLVER,
  clampOdeOrder,
  clampPhaseAxes,
  computeHigherOrderPhaseArrows,
  extractHigherOrderOdeParameters,
  formatDerivativeIcLabel,
  formatDerivativeLabel,
  formatDerivativeTex,
  integrateHigherOrderOde,
  makeDefaultHigherOrderOdeItem,
  normalizeOdeText,
  parseAndCompileHigherOrderOde,
  resizeHigherOrderValues,
  resizeVisibleDerivatives,
  rewriteHigherOrderDerivatives,
} from "./higherOrderOdeEngine";
import {
  compileSvgSceneItems,
  type SvgSceneState,
} from "../controller/svg2dPlotController";
import type { HigherOrderOdeItem } from "./types";

function makeMinimalSvgState(
  higherOrderOdes?: HigherOrderOdeItem[],
): SvgSceneState {
  return {
    coordMode: "cartesian",
    angleUnit: "rad",
    axisLayout: "cross",
    showMinorGrid: true,
    mode: "pan",
    snapping: {
      enabled: false,
      thresholdPx: 12,
      showCoords: false,
    },
    realFunctions: [],
    polarFunctions: [],
    parametricCurves: [],
    contourPlots: [],
    quiverFields: [],
    higherOrderOdes,
    tangents: [],
    polarTangents: [],
    integrals: [],
    polarIntegrals: [],
    extrema: [],
    inflections: [],
    roots: [],
    intersections: [],
    polarExtrema: [],
  };
}

test("derivative formatting and state helpers work across arbitrary orders", () => {
  assert.equal(formatDerivativeLabel(0), "y");
  assert.equal(formatDerivativeLabel(1), "y′");
  assert.equal(formatDerivativeLabel(2), "y″");
  assert.equal(formatDerivativeLabel(3), "y‴");
  assert.equal(formatDerivativeLabel(4), "y^(4)");
  assert.equal(formatDerivativeIcLabel(2), "y″(x₀)");
  assert.equal(formatDerivativeTex(1), "y'");
  assert.equal(formatDerivativeTex(5), "y^{(5)}");

  assert.equal(clampOdeOrder(0), 1);
  assert.equal(clampOdeOrder(99), 16);
  assert.equal(clampOdeOrder(Number.NaN), 1);

  assert.deepEqual(resizeHigherOrderValues([1, 2], 4), [1, 2, 0, 0]);
  assert.deepEqual(resizeHigherOrderValues([1, 2, 3, 4], 2), [1, 2]);
  assert.deepEqual(resizeVisibleDerivatives([true], 4), [true, false, false]);
  assert.deepEqual(resizeVisibleDerivatives([true, true], 1), []);

  assert.deepEqual(clampPhaseAxes([0, 0], 3), [0, 1]);
  assert.deepEqual(clampPhaseAxes([2, 2], 3), [2, 0]);
  assert.deepEqual(clampPhaseAxes([5, 1], 3), [2, 1]);
  assert.deepEqual(clampPhaseAxes([1, 2], 1), [0, 0]);
});

test("rewriteHigherOrderDerivatives supports prime, Unicode prime, y^(k), deriv(y, k), and preserves powers", () => {
  const primes = rewriteHigherOrderDerivatives("-0.15*y' - sin(y) + 2y''");
  assert.equal(primes.error, null);
  assert.equal(primes.maxOrder, 2);
  assert.ok(primes.rewritten.includes("__u1"));
  assert.ok(primes.rewritten.includes("2*__u2"));
  assert.ok(primes.rewritten.includes("sin(__u0)"));

  const unicodePrimes = rewriteHigherOrderDerivatives(
    normalizeOdeText("y′ + y″ - y‴"),
  );
  assert.equal(unicodePrimes.error, null);
  assert.equal(unicodePrimes.maxOrder, 3);
  assert.ok(unicodePrimes.rewritten.includes("__u1"));
  assert.ok(unicodePrimes.rewritten.includes("__u2"));
  assert.ok(unicodePrimes.rewritten.includes("__u3"));

  const parsedUnicode = parseAndCompileHigherOrderOde("y″ = −y′ − y", 1);
  assert.equal(parsedUnicode.ok, true);
  assert.equal(parsedUnicode.order, 2);
  assert.equal(parsedUnicode.evaluator!(0, [1, 2]), -3);

  const caretOrder = rewriteHigherOrderDerivatives("y^(2) + 3*y^(1) - y^(0)");
  assert.equal(caretOrder.error, null);
  assert.equal(caretOrder.maxOrder, 2);
  assert.ok(caretOrder.rewritten.includes("__u2"));
  assert.ok(caretOrder.rewritten.includes("__u1"));
  assert.ok(caretOrder.rewritten.includes("__u0"));

  const derivCall = rewriteHigherOrderDerivatives("deriv(y, 2) + 3deriv(y, 1)");
  assert.equal(derivCall.error, null);
  assert.equal(derivCall.maxOrder, 2);
  assert.ok(derivCall.rewritten.includes("__u2"));
  assert.ok(derivCall.rewritten.includes("3*__u1"));

  // Plain powers remain exponentiation on y (__u0), NOT derivative order
  const powers = rewriteHigherOrderDerivatives("y^2 + y^(-1) - y^(x)");
  assert.equal(powers.error, null);
  assert.equal(powers.maxOrder, 0);
  assert.ok(!powers.rewritten.includes("__u2"));
});

test("parseAndCompileHigherOrderOde handles explicit LHS, parameters, and validation errors", () => {
  const fullEq = parseAndCompileHigherOrderOde("y'' = -y", 1);
  assert.equal(fullEq.ok, true);
  assert.equal(fullEq.hasExplicitLhs, true);
  assert.equal(fullEq.order, 2);
  assert.ok(fullEq.evaluator);
  assert.equal(fullEq.evaluator(0, [3, 0]), -3);

  const vanDerPol = parseAndCompileHigherOrderOde(
    "y'' = mu*(1 - y^2)*y' - y",
    2,
    { mu: 2.5 },
  );
  assert.equal(vanDerPol.ok, true);
  assert.deepEqual(vanDerPol.parameters, ["mu"]);
  assert.deepEqual(extractHigherOrderOdeParameters("mu*(1 - y^2)*y' - y"), [
    "mu",
  ]);
  // At y = 0, y' = 2: mu*(1 - 0)*2 - 0 = 5
  assert.ok(Math.abs(vanDerPol.evaluator!(0, [0, 2]) - 5) < 1e-12);

  // Derivative on RHS >= equation order provides suggestedOrder
  const mismatch = parseAndCompileHigherOrderOde("-y'' - y", 2);
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.suggestedOrder, 3);
  assert.ok(mismatch.error);

  // Syntax error
  const badSyntax = parseAndCompileHigherOrderOde("sin(x +", 2);
  assert.equal(badSyntax.ok, false);
  assert.ok(badSyntax.error);

  // Wrong variable in deriv()
  const badVar = parseAndCompileHigherOrderOde("deriv(z, 2) + y", 3);
  assert.equal(badVar.ok, false);
  assert.ok(badVar.error);

  // Non-integer order in deriv()
  const badOrder = parseAndCompileHigherOrderOde("deriv(y, 1.5)", 3);
  assert.equal(badOrder.ok, false);
  assert.ok(badOrder.error);
});

test("integrateHigherOrderOde matches harmonic oscillator y'' = -y with RK45 and RK4", () => {
  const parsed = parseAndCompileHigherOrderOde("-y", 2);
  assert.equal(parsed.ok, true);
  assert.ok(parsed.evaluator);

  const solverRk45 = {
    ...DEFAULT_HIGHER_ODE_SOLVER,
    method: "rk45" as const,
    direction: "both" as const,
    tMax: Math.PI,
    rtol: 1e-6,
    atol: 1e-8,
    maxStep: 0.1,
  };
  const res45 = integrateHigherOrderOde(
    parsed.evaluator,
    2,
    { x0: 0, values: [1, 0] },
    solverRk45,
  );
  assert.equal(res45.polylines.length, 1);
  const poly45 = res45.polylines[0];
  assert.ok(poly45.length > 20);
  for (const pt of poly45) {
    assert.ok(
      Math.abs(pt.state[0] - Math.cos(pt.x)) < 1e-3,
      `y(${pt.x}) mismatch: ${pt.state[0]} vs ${Math.cos(pt.x)}`,
    );
    assert.ok(
      Math.abs(pt.state[1] + Math.sin(pt.x)) < 1e-3,
      `y'(${pt.x}) mismatch: ${pt.state[1]} vs ${-Math.sin(pt.x)}`,
    );
  }
  assert.ok(poly45[0].x < -3.1);
  assert.ok(poly45[poly45.length - 1].x > 3.1);

  const solverRk4 = {
    ...DEFAULT_HIGHER_ODE_SOLVER,
    method: "rk4" as const,
    direction: "forward" as const,
    tMax: Math.PI,
    fixedStep: 0.02,
  };
  const res4 = integrateHigherOrderOde(
    parsed.evaluator,
    2,
    { x0: 0, values: [1, 0] },
    solverRk4,
  );
  const last4 = res4.polylines[0][res4.polylines[0].length - 1];
  assert.ok(Math.abs(last4.state[0] - Math.cos(last4.x)) < 1e-4);
  assert.ok(Math.abs(last4.state[1] + Math.sin(last4.x)) < 1e-4);
});

test("integrateHigherOrderOde solves 3rd-order ODE y''' = -y and variable-coeff Airy ODE", () => {
  // y(x) = exp(-x) satisfies y''' = -y with y(0)=1, y'(0)=-1, y''(0)=1
  const third = parseAndCompileHigherOrderOde("deriv(y, 3) = -y", 1);
  assert.equal(third.ok, true);
  assert.equal(third.order, 3);
  const res3 = integrateHigherOrderOde(
    third.evaluator!,
    3,
    { x0: 0, values: [1, -1, 1] },
    {
      ...DEFAULT_HIGHER_ODE_SOLVER,
      direction: "forward",
      tMax: 2,
      rtol: 1e-6,
      atol: 1e-8,
      maxStep: 0.1,
    },
  );
  const endPt = res3.polylines[0][res3.polylines[0].length - 1];
  assert.ok(Math.abs(endPt.state[0] - Math.exp(-endPt.x)) < 1e-3);
  assert.ok(Math.abs(endPt.state[1] + Math.exp(-endPt.x)) < 1e-3);
  assert.ok(Math.abs(endPt.state[2] - Math.exp(-endPt.x)) < 1e-3);

  // Variable coefficient: y'' = x*y compiles and integrates cleanly
  const airy = parseAndCompileHigherOrderOde("x * y", 2);
  assert.equal(airy.ok, true);
  const resAiry = integrateHigherOrderOde(
    airy.evaluator!,
    2,
    { x0: 0, values: [1, 0] },
    { ...DEFAULT_HIGHER_ODE_SOLVER, direction: "backward", tMax: 3 },
  );
  assert.equal(resAiry.polylines.length, 1);
  assert.ok(resAiry.polylines[0][0].x < -2.9);
});

test("integrateHigherOrderOde handles singularities gracefully", () => {
  // y' = y^2 with y(0) = 1 blows up at x = 1
  const blowup = parseAndCompileHigherOrderOde("y^2", 1);
  assert.equal(blowup.ok, true);
  const res = integrateHigherOrderOde(
    blowup.evaluator!,
    1,
    { x0: 0, values: [1] },
    {
      ...DEFAULT_HIGHER_ODE_SOLVER,
      direction: "forward",
      tMax: 5,
      maxStep: 0.05,
    },
  );
  assert.equal(res.termination, "singularity");
  assert.ok(res.polylines.length === 1);
  const last = res.polylines[0][res.polylines[0].length - 1];
  assert.ok(last.x < 1.05);
  assert.ok(Number.isFinite(last.state[0]));
});

test("computeHigherOrderPhaseArrows places directional chevrons along phase curves", () => {
  const pts = Array.from({ length: 40 }, (_, i) => ({ x: i * 10, y: 100 }));
  const arrows = computeHigherOrderPhaseArrows(pts, 100, 9, 8);
  assert.ok(arrows.length >= 2);
  assert.ok(arrows.every((a) => Number.isFinite(a.x) && Number.isFinite(a.y)));
  // Moving left-to-right, wings trail behind arrow tip
  assert.ok(arrows[0].wing1X < arrows[0].x);
  assert.ok(arrows[0].wing2X < arrows[0].x);
});

test("compileSvgSceneItems compiles higherOrderOdes with parameter scope", () => {
  const item = makeDefaultHigherOrderOdeItem("h-1", "y", "#2563eb", "ic-1");
  item.rhsExpr = "y'' = -k * y";
  const compiled = compileSvgSceneItems({
    ...makeMinimalSvgState([item]),
    paramValues: { k: 4 },
  });
  assert.equal(compiled.higherOrderOdes.length, 1);
  const entry = compiled.higherOrderOdes[0];
  assert.equal(entry.error, null);
  assert.equal(entry.parsed.ok, true);
  assert.equal(entry.parsed.order, 2);
  assert.equal(entry.parsed.evaluator!(0, [2, 0]), -8);
});
