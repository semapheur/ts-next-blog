import assert from "node:assert/strict";
import test from "node:test";
import { compileSvgSceneItems } from "../controller/svg2dPlotController";
import {
  buildSampledCurveEvaluator,
  compileUnivariateOperator,
  makeDefaultUnivariateOperator,
} from "./univariateCalculus";
import {
  compileOperatorGpuPlan,
  evaluateOperatorOnWebGpu,
  isWebGpuComputeAvailable,
} from "./univariateGpuCompute";
import { UnivariateWorkerRuntime } from "./univariateOperatorJobRunner";
import { UnivariateOperatorScheduler } from "./univariateOperatorScheduler";
import type { UnivariateCalculusOperatorItem } from "./types";
import type { OperatorWorkerResponse } from "./univariateWorkerProtocol";

function makeOp(
  patch: Partial<UnivariateCalculusOperatorItem>,
): UnivariateCalculusOperatorItem {
  return {
    ...makeDefaultUnivariateOperator("test-op", 0, 0),
    ...patch,
  };
}

test("async scheduler matches synchronous operator & analytical values across calculus cases", async () => {
  const scheduler = new UnivariateOperatorScheduler({
    disableWorkers: true,
    enableWebGpuCompute: false,
  });

  try {
    // 1. Fractional RL integral: I_0^0.5 (x) = (8 / (3*sqrt(pi))) * x^1.5 for x > 0
    const opFracInt = makeOp({
      id: "frac-int",
      kind: "integral",
      order: 0.5,
      basePoint: 0,
      direction: "left",
    });
    const asyncFracInt = await scheduler.evaluateSlot(
      {
        slotId: "fn1:frac-int",
        functionId: "fn1",
        fnName: "f",
        expression: "x",
        op: opFracInt,
      },
      { xMin: -2, xMax: 6, ySpanHint: 12, viewportWidthPx: 800 },
    );
    const syncFracInt = compileUnivariateOperator("x", "f", opFracInt);
    assert.equal(asyncFracInt.ok, true);
    assert.equal(asyncFracInt.status, "complete");
    assert.equal(asyncFracInt.isPartial, false);
    assert.ok(asyncFracInt.evaluator);
    assert.ok(syncFracInt.evaluator);

    assert.ok(Number.isNaN(asyncFracInt.evaluator(-0.5)));
    for (const x of [0.25, 1.0, 2.5, 4.0]) {
      const exact = (4 / (3 * Math.sqrt(Math.PI))) * Math.pow(x, 1.5);
      const valAsync = asyncFracInt.evaluator(x);
      const valSync = syncFracInt.evaluator(x);
      assert.ok(
        Math.abs(valAsync - exact) < 2e-2,
        `I^0.5(x) at x=${x}: async=${valAsync}, exact=${exact}`,
      );
      assert.ok(
        Math.abs(valAsync - valSync) < 2e-2,
        `I^0.5(x) parity at x=${x}: async=${valAsync}, sync=${valSync}`,
      );
    }

    // 2. Caputo vs RL fractional derivative D_0^0.5(1)
    const opCapConst = makeOp({
      id: "cap-const",
      kind: "derivative",
      order: 0.5,
      framework: "caputo",
      basePoint: 0,
      direction: "left",
    });
    const resCapConst = await scheduler.evaluateSlot(
      {
        slotId: "fn2:cap-const",
        functionId: "fn2",
        fnName: "f",
        expression: "1",
        op: opCapConst,
      },
      { xMin: -1, xMax: 5, ySpanHint: 6, viewportWidthPx: 720 },
    );
    assert.ok(resCapConst.evaluator);
    for (const x of [0.5, 1.5, 3.0]) {
      assert.ok(Math.abs(resCapConst.evaluator(x)) < 1e-6);
    }

    const opRlConst = makeOp({
      id: "rl-const",
      kind: "derivative",
      order: 0.5,
      framework: "riemann-liouville",
      basePoint: 0,
      direction: "left",
    });
    const resRlConst = await scheduler.evaluateSlot(
      {
        slotId: "fn3:rl-const",
        functionId: "fn3",
        fnName: "f",
        expression: "1",
        op: opRlConst,
      },
      { xMin: -1, xMax: 5, ySpanHint: 6, viewportWidthPx: 720 },
    );
    assert.ok(resRlConst.evaluator);
    for (const x of [0.5, 1.5, 3.0]) {
      const exact = 1 / Math.sqrt(Math.PI * x);
      const val = resRlConst.evaluator(x);
      assert.ok(
        Math.abs(val - exact) < 2e-2,
        `RL D^0.5(1) at x=${x}: async=${val}, exact=${exact}`,
      );
    }

    // 3. Integer antiderivative I_0^2(6x) with Taylor constants [3, -2] => x^3 - 2x + 3
    const opInt2 = makeOp({
      id: "int-2",
      kind: "integral",
      order: 2,
      basePoint: 0,
      direction: "both",
      constants: [3, -2],
    });
    const resInt2 = await scheduler.evaluateSlot(
      {
        slotId: "fn4:int-2",
        functionId: "fn4",
        fnName: "f",
        expression: "6*x",
        op: opInt2,
      },
      { xMin: -3, xMax: 3, ySpanHint: 16, viewportWidthPx: 800 },
    );
    assert.ok(resInt2.evaluator);
    for (const x of [-2, -1, 0, 1.5, 2.5]) {
      const exact = x * x * x - 2 * x + 3;
      const val = resInt2.evaluator(x);
      assert.ok(
        Math.abs(val - exact) < 1e-2,
        `I^2(6x) at x=${x}: async=${val}, exact=${exact}`,
      );
    }

    // 4. Non-symbolic expression D^1.5 floor(x) + 0.5*x^2 handles domain cleanly without crashing
    const opNonSym = makeOp({
      id: "nonsym",
      kind: "derivative",
      order: 1.5,
      framework: "caputo",
      basePoint: 0.25,
      direction: "left",
    });
    const resNonSym = await scheduler.evaluateSlot(
      {
        slotId: "fn5:nonsym",
        functionId: "fn5",
        fnName: "f",
        expression: "floor(x) + 0.5*x^2",
        op: opNonSym,
      },
      { xMin: -2, xMax: 4, ySpanHint: 8, viewportWidthPx: 640 },
    );
    assert.equal(resNonSym.ok, true);
    assert.equal(resNonSym.usedSymbolic, false);
    assert.ok(resNonSym.evaluator);
    assert.ok(Number.isNaN(resNonSym.evaluator(-0.5)));
    assert.ok(Number.isFinite(resNonSym.evaluator(0.75)));
  } finally {
    scheduler.dispose();
  }
});

test("progressive updates emit partial Pass 1 before complete Pass 2, and cancellation discards obsolete work", async () => {
  const events: OperatorWorkerResponse[] = [];
  const runtime = new UnivariateWorkerRuntime((msg) => {
    events.push(msg);
  });

  // Emits Pass 1 progressive then Pass 2 complete
  runtime.handleMessage({
    type: "evaluate",
    requestId: 1,
    slotId: "fn:op",
    specKey: "k1",
    expression: "sin(x)",
    fnName: "f",
    op: makeOp({ kind: "derivative", order: 0.5, framework: "caputo" }),
    xMin: -4,
    xMax: 6,
    ySpanHint: 6,
    viewportWidthPx: 800,
    forceProgressive: true,
  });

  await new Promise((r) => setTimeout(r, 80));
  const req1Results = events.filter(
    (e): e is Extract<OperatorWorkerResponse, { type: "result" }> =>
      e.type === "result" && e.requestId === 1,
  );
  assert.ok(
    req1Results.length >= 2,
    "Expected Pass 1 progressive + Pass 2 complete",
  );
  assert.equal(req1Results[0].status, "progressive");
  assert.equal(req1Results[0].isPartial, true);
  assert.equal(req1Results[req1Results.length - 1].status, "complete");
  assert.equal(req1Results[req1Results.length - 1].isPartial, false);

  // Rapid burst cancellation on scheduler: only final order wins
  const scheduler = new UnivariateOperatorScheduler({
    disableWorkers: true,
    enableWebGpuCompute: false,
  });
  try {
    const expressions = [
      "sin(x)",
      "cos(x)",
      "x^2",
      "exp(-0.2*x^2)",
      "sin(2*x)",
    ];
    const settled = expressions.map((expr, idx) =>
      scheduler
        .evaluateSlot(
          {
            slotId: "burst:op",
            functionId: "burst",
            fnName: "f",
            expression: expr,
            op: makeOp({ order: 0.5 + idx * 0.25 }),
          },
          { xMin: -2, xMax: 6, ySpanHint: 8, viewportWidthPx: 700 },
        )
        .then(
          (val) => ({ ok: true as const, val }),
          (err) => ({ ok: false as const, err }),
        ),
    );
    const outcomes = await Promise.all(settled);
    for (let i = 0; i < outcomes.length - 1; i++) {
      assert.equal(
        outcomes[i].ok,
        false,
        `Obsolete request ${i} should be cancelled`,
      );
    }
    const last = outcomes[outcomes.length - 1];
    assert.equal(last.ok, true);
    if (last.ok) {
      assert.equal(last.val.status, "complete");
      assert.ok(last.val.label.includes("1.5"));
    }
  } finally {
    scheduler.dispose();
  }
});

test("compileOperatorGpuPlan translates supported expressions and WebGPU evaluator falls back gracefully without device", async () => {
  const opFrac = makeOp({
    kind: "derivative",
    order: 0.5,
    framework: "caputo",
    basePoint: 0,
  });
  const plan = compileOperatorGpuPlan("sin(x) + 0.25*x^2", opFrac);
  assert.ok(plan !== null);
  assert.equal(plan.isInteger, false);
  assert.equal(plan.m, 1);

  // Order > 6 falls back to Worker f64
  const highOrdPlan = compileOperatorGpuPlan("sin(x)", makeOp({ order: 8 }));
  assert.equal(highOrdPlan, null);

  // Non-symbolic floor(x) derivative falls back cleanly to Worker f64
  const nonSymPlan = compileOperatorGpuPlan("floor(x)", opFrac);
  assert.equal(nonSymPlan, null);

  // In Node (no navigator.gpu), evaluateOperatorOnWebGpu cleanly returns null
  assert.equal(isWebGpuComputeAvailable(), false);
  const res = await evaluateOperatorOnWebGpu(
    plan,
    Float64Array.from([0.5, 1, 2]),
    { subIntervals: 4 },
  );
  assert.equal(res, null);
});

test("compileSvgSceneItems respects asyncOperatorResults without invoking synchronous calculus on main thread", () => {
  const xs = Float64Array.from([0, 1, 2, 3, 4]);
  const ys = Float64Array.from([0, 1, 4, 9, 16]);
  const preSampledEval = buildSampledCurveEvaluator(xs, ys);
  const op = makeOp({ id: "op-async", order: 0.5 });

  // Pending slot returns computing placeholder when async map is active
  const pendingMap = new Map();
  const pendingCompiled = compileSvgSceneItems({
    coordMode: "cartesian",
    angleUnit: "rad",
    axisLayout: "cross",
    showMinorGrid: true,
    mode: "pan",
    snapping: { enabled: true, thresholdPx: 20, showCoords: true },
    realFunctions: [
      {
        id: "fn-1",
        kind: "function",
        name: "f",
        expression: "sin(x)",
        color: "#2563eb",
        visible: true,
        operators: [op],
      },
    ],
    polarFunctions: [],
    parametricCurves: [],
    contourPlots: [],
    quiverFields: [],
    tangents: [],
    polarTangents: [],
    integrals: [],
    polarIntegrals: [],
    extrema: [],
    inflections: [],
    roots: [],
    intersections: [],
    polarExtrema: [],
    asyncOperatorResults: pendingMap,
  });
  assert.equal(
    pendingCompiled.real[0].operators[0].compiled.status,
    "computing",
  );
  assert.equal(pendingCompiled.real[0].operators[0].compiled.evaluator, null);

  // Populated slot returns exact async evaluator
  pendingMap.set("fn-1:op-async", {
    ok: true,
    evaluator: preSampledEval,
    label: "ᶜD^0.5 f(x)",
    shortLabel: "ᶜD^0.5 f",
    tex: "{}^{C}D_{0}^{0.5}f(x)",
    isInteger: false,
    effectiveDirection: "left",
    basePointValues: [],
    usedSymbolic: true,
    error: null,
    warning: null,
    status: "complete",
    progress: 1,
    backend: "worker-f64",
    isPartial: false,
  });
  const readyCompiled = compileSvgSceneItems({
    coordMode: "cartesian",
    angleUnit: "rad",
    axisLayout: "cross",
    showMinorGrid: true,
    mode: "pan",
    snapping: { enabled: true, thresholdPx: 20, showCoords: true },
    realFunctions: [
      {
        id: "fn-1",
        kind: "function",
        name: "f",
        expression: "sin(x)",
        color: "#2563eb",
        visible: true,
        operators: [op],
      },
    ],
    polarFunctions: [],
    parametricCurves: [],
    contourPlots: [],
    quiverFields: [],
    tangents: [],
    polarTangents: [],
    integrals: [],
    polarIntegrals: [],
    extrema: [],
    inflections: [],
    roots: [],
    intersections: [],
    polarExtrema: [],
    asyncOperatorResults: pendingMap,
  });
  assert.equal(readyCompiled.real[0].operators[0].compiled.status, "complete");
  assert.equal(
    readyCompiled.real[0].operators[0].compiled.evaluator?.(2.5),
    6.5,
  );
});

test("benchmark: main-thread sampled interpolant queries complete sub-millisecond vs worker quadrature", async () => {
  const scheduler = new UnivariateOperatorScheduler({
    disableWorkers: true,
    enableWebGpuCompute: false,
  });
  try {
    const cases = [
      {
        name: "D^0.5 sin(x^2)",
        expr: "sin(x^2)",
        op: makeOp({ kind: "derivative", order: 0.5, framework: "caputo" }),
      },
      {
        name: "D^1.75 RL x^2*cos(x)",
        expr: "x^2*cos(x)",
        op: makeOp({
          kind: "derivative",
          order: 1.75,
          framework: "riemann-liouville",
        }),
      },
      {
        name: "I^0.5 abs(x)",
        expr: "abs(x)",
        op: makeOp({ kind: "integral", order: 0.5 }),
      },
    ];

    for (const tc of cases) {
      const t0 = performance.now();
      const res = await scheduler.evaluateSlot(
        {
          slotId: `bench:${tc.name}`,
          functionId: "bench",
          fnName: "f",
          expression: tc.expr,
          op: tc.op,
        },
        { xMin: -2, xMax: 8, ySpanHint: 12, viewportWidthPx: 960 },
      );
      const offThreadMs = performance.now() - t0;
      assert.equal(res.ok, true);
      assert.ok(res.evaluator);

      // Simulate 1000 main-thread pointer/snap queries during 60fps zoom/pan
      const tSnap0 = performance.now();
      let acc = 0;
      for (let i = 0; i < 1000; i++) {
        const x = -2 + (10 * i) / 999;
        const y = res.evaluator(x);
        if (Number.isFinite(y)) acc += y;
      }
      const mainThreadSnapMs = performance.now() - tSnap0;
      assert.ok(Number.isFinite(acc));
      assert.ok(
        mainThreadSnapMs < 15,
        `${tc.name}: 1000 main-thread lookups took ${mainThreadSnapMs.toFixed(2)}ms (off-thread ${offThreadMs.toFixed(1)}ms)`,
      );
    }
  } finally {
    scheduler.dispose();
  }
});

test("high-order and fractional derivatives of sqrt(1 - x^2) keep syncTasks < 5ms and evaluate accurately", async () => {
  const scheduler = new UnivariateOperatorScheduler({
    disableWorkers: true,
    enableWebGpuCompute: false,
  });
  try {
    // 1. Verify syncTasks dispatch on main thread does ZERO symbolic derivative / mathjs blocking
    for (const order of [4, 4.5, 5, 5.5, 6, 7.5, 8]) {
      const tDispatch0 = performance.now();
      scheduler.syncTasks(
        [
          {
            slotId: "semi:op",
            functionId: "semi",
            fnName: "f",
            expression: "sqrt(1 - x^2)",
            op: makeOp({
              id: "op",
              kind: "derivative",
              order,
              framework: "caputo",
              basePoint: 0,
              direction: "left",
            }),
          },
        ],
        { xMin: -2, xMax: 2, ySpanHint: 8, viewportWidthPx: 900 },
      );
      const dispatchMs = performance.now() - tDispatch0;
      assert.ok(
        dispatchMs < 5,
        `syncTasks main-thread call for sqrt(1-x^2) order=${order} took ${dispatchMs.toFixed(2)}ms`,
      );
    }

    // 2. Verify numerical accuracy of D^4 and D^4.5 on sqrt(1 - x^2) (exact D^4(0.5) = -16.4224)
    const resD4 = await scheduler.evaluateSlot(
      {
        slotId: "semi-acc:d4",
        functionId: "semi-acc",
        fnName: "f",
        expression: "sqrt(1 - x^2)",
        op: makeOp({ id: "d4", kind: "derivative", order: 4 }),
      },
      { xMin: -2, xMax: 2, ySpanHint: 12, viewportWidthPx: 800 },
    );
    assert.equal(resD4.ok, true);
    assert.ok(resD4.evaluator);
    assert.ok(Math.abs(resD4.evaluator(0) - -3) < 0.05);
    assert.ok(Math.abs(resD4.evaluator(0.5) - -16.4224) < 0.35);
    assert.ok(Number.isNaN(resD4.evaluator(1.2)));

    const t45 = performance.now();
    const resD45 = await scheduler.evaluateSlot(
      {
        slotId: "semi-acc:d45",
        functionId: "semi-acc",
        fnName: "f",
        expression: "sqrt(1 - x^2)",
        op: makeOp({
          id: "d45",
          kind: "derivative",
          order: 4.5,
          framework: "caputo",
          basePoint: 0,
        }),
      },
      { xMin: -2, xMax: 2, ySpanHint: 12, viewportWidthPx: 800 },
    );
    const d45Ms = performance.now() - t45;
    assert.equal(resD45.ok, true);
    assert.ok(resD45.evaluator);
    assert.ok(Number.isFinite(resD45.evaluator(0.5)));
    assert.ok(Number.isNaN(resD45.evaluator(-0.5)));
    assert.ok(d45Ms < 1500, `D^4.5 sqrt(1-x^2) took ${d45Ms.toFixed(1)}ms`);

    const t6 = performance.now();
    const resD6 = await scheduler.evaluateSlot(
      {
        slotId: "semi-acc:d6",
        functionId: "semi-acc",
        fnName: "f",
        expression: "sqrt(1 - x^2)",
        op: makeOp({ id: "d6", kind: "derivative", order: 6 }),
      },
      { xMin: -2, xMax: 2, ySpanHint: 20, viewportWidthPx: 800 },
    );
    const d6Ms = performance.now() - t6;
    assert.equal(resD6.ok, true);
    assert.ok(resD6.evaluator);
    // Exact 6th derivative of sqrt(1 - x^2) at 0 is -45
    assert.ok(
      Math.abs(resD6.evaluator(0) - -45) < 1.5,
      `D^6 sqrt(1-x^2) at 0 got ${resD6.evaluator(0)}`,
    );
    assert.ok(d6Ms < 1500, `D^6 sqrt(1-x^2) took ${d6Ms.toFixed(1)}ms`);
  } finally {
    scheduler.dispose();
  }
});
