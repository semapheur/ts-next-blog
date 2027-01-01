import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compile } from "mathjs";
import {
  DISCRETE_ATTRACTOR_PRESETS_2D,
  HENON_DEFAULT_MAP,
  HENON_DEFAULT_PARAMETERS,
  buildAttractorDensityHeatmap,
  buildBasinTexture,
  classifyDiscreteMultipliers,
  computeDiscreteLyapunov,
  evaluateIteratedMapWithJacobian,
  findPeriodicOrbits,
  formatDiscreteLyapunovReadout,
  formatDiscreteMultiplierReadout,
  iterateDiscreteOrbit,
  makeDefaultDiscreteMapItem,
  sampleDiscreteAttractor,
} from "./discreteMapEngine";
import { transpile2DExprToWgsl } from "./discreteMapGpu";
import { DiscreteMapWorkerRuntime } from "./discreteMapJobRunner";
import type { DiscreteMapWorkerResponse } from "./discreteMapWorkerProtocol";
import type { WorldBounds } from "./types";

const DEFAULT_BOUNDS: WorldBounds = {
  xMin: -2.5,
  xMax: 2.5,
  yMin: -1.5,
  yMax: 1.5,
};

const henonF =
  (a = 1.4) =>
  (x: number, y: number) =>
    1 - a * x * x + y;
const henonG =
  (b = 0.3) =>
  (x: number, _y: number) =>
    b * x;

describe("discreteMapEngine: defaults & orbit iteration", () => {
  it("provides Henon map defaults with a=1.4 and b=0.3", () => {
    assert.equal(HENON_DEFAULT_MAP.xExpr, "1 - a*x^2 + y");
    assert.equal(HENON_DEFAULT_MAP.yExpr, "b*x");
    assert.equal(HENON_DEFAULT_PARAMETERS.a.value, 1.4);
    assert.equal(HENON_DEFAULT_PARAMETERS.b.value, 0.3);

    const item = makeDefaultDiscreteMapItem("dm-1", "T", "#2563eb", "ic-1");
    assert.equal(item.kind, "discreteMap");
    assert.equal(item.xExpr, HENON_DEFAULT_MAP.xExpr);
    assert.equal(item.yExpr, HENON_DEFAULT_MAP.yExpr);
    assert.equal(item.periodic.maxPeriod, 4);
    assert.equal(item.initialConditions.length, 1);
  });

  it("iterates Henon map orbit and honors animation revealedSteps cap", () => {
    const f = henonF(1.4);
    const g = henonG(0.3);
    const full = iterateDiscreteOrbit(f, g, 0.1, 0.1, 120, 50);
    assert.equal(full.termination, "complete");
    assert.equal(full.stepsTaken, 120);
    assert.equal(full.points.length, 121);

    const partial = iterateDiscreteOrbit(f, g, 0.1, 0.1, 120, 50, 7);
    assert.equal(partial.termination, "complete");
    assert.equal(partial.stepsTaken, 7);
    assert.equal(partial.points.length, 8);
    assert.deepEqual(partial.points[0], { x: 0.1, y: 0.1, n: 0 });
    assert.ok(Math.abs(partial.points[1].x - (1 - 1.4 * 0.01 + 0.1)) < 1e-12);
    assert.ok(Math.abs(partial.points[1].y - 0.03) < 1e-12);
  });

  it("handles escaping and non-finite trajectories gracefully", () => {
    const divF = (x: number, _y: number) => 2.5 * x;
    const divG = (_x: number, y: number) => 2.5 * y;
    const esc = iterateDiscreteOrbit(divF, divG, 1, 1, 50, 20);
    assert.equal(esc.termination, "escaped");
    assert.ok(esc.escapedAtStep !== null && esc.escapedAtStep > 0);

    const nanRes = iterateDiscreteOrbit(
      () => Number.NaN,
      () => 0,
      0.5,
      0.5,
      10,
      20,
    );
    assert.equal(nanRes.termination, "nonfinite");
    assert.equal(nanRes.stepsTaken, 0);
  });
});

describe("discreteMapEngine: Lyapunov spectrum & strange attractors", () => {
  it("detects chaos (lambda1 > 0, Kaplan-Yorke dimension > 1) for standard Henon map", () => {
    const res = computeDiscreteLyapunov(
      henonF(1.4),
      henonG(0.3),
      0.1,
      0.1,
      200,
      1500,
      50,
    );
    assert.equal(res.valid, true);
    assert.equal(res.regime, "chaotic");
    assert.ok(res.lambda1 !== null && res.lambda1 > 0.35 && res.lambda1 < 0.5);
    assert.ok(res.lambda2 !== null && res.lambda2 < -1.4);
    assert.ok(
      res.kaplanYorkeDim !== null &&
        res.kaplanYorkeDim > 1.15 &&
        res.kaplanYorkeDim < 1.35,
      `unexpected D_KY=${res.kaplanYorkeDim}`,
    );
    const readout = formatDiscreteLyapunovReadout(res);
    assert.ok(readout.includes("chaotic"));
  });

  it("classifies a contracting linear map as periodic / stable with negative exponents", () => {
    const res = computeDiscreteLyapunov(
      (x, y) => 0.4 * x - 0.1 * y,
      (x, y) => 0.1 * x + 0.5 * y,
      1.2,
      -0.8,
      60,
      400,
      50,
    );
    assert.equal(res.valid, true);
    assert.equal(res.regime, "periodic");
    assert.ok(res.lambda1 !== null && res.lambda1 < 0);
  });

  it("samples post-transient attractor cloud and builds log-density heatmap", () => {
    const f = henonF(1.4);
    const g = henonG(0.3);
    const cloud = sampleDiscreteAttractor(
      f,
      g,
      [
        {
          id: "ic-1",
          label: "C1",
          x: 0.1,
          y: 0.1,
          color: "#06b6d4",
          visible: true,
        },
      ],
      DEFAULT_BOUNDS,
      2000,
      120,
      50,
    );
    assert.equal(cloud.divergedAll, false);
    assert.equal(cloud.points.length, 2000);

    const hm = buildAttractorDensityHeatmap(
      cloud.points,
      DEFAULT_BOUNDS,
      80,
      60,
      "viridis",
      0.85,
    );
    assert.equal(hm.width, 80);
    assert.equal(hm.height, 60);
    assert.equal(hm.data.length, 80 * 60 * 4);
    assert.ok(hm.nonZeroCells > 20);
    assert.deepEqual(hm.bounds, DEFAULT_BOUNDS);
  });
});

describe("discreteMapEngine: periodic orbits & multiplier classification", () => {
  it("evaluates DF^p via chain rule and classifies stability categories", () => {
    const sinkClass = classifyDiscreteMultipliers([
      [0.3, 0.1],
      [-0.1, 0.4],
    ]);
    assert.equal(sinkClass.category, "sink");

    const sourceClass = classifyDiscreteMultipliers([
      [1.4, 0],
      [0, -1.3],
    ]);
    assert.equal(sourceClass.category, "source");

    const saddleClass = classifyDiscreteMultipliers([
      [1.6, 0],
      [0, 0.4],
    ]);
    assert.equal(saddleClass.category, "saddle");

    const nonHyp = classifyDiscreteMultipliers([
      [Math.cos(0.7), -Math.sin(0.7)],
      [Math.sin(0.7), Math.cos(0.7)],
    ]);
    assert.equal(nonHyp.category, "nonhyperbolic");
  });

  it("finds Henon fixed points as saddles and period-2 sink at a=0.65, b=0.3", () => {
    // At a=1.4, b=0.3, both fixed points of Henon map are saddles
    const orbitsChaotic = findPeriodicOrbits(
      henonF(1.4),
      henonG(0.3),
      DEFAULT_BOUNDS,
      2,
      50,
    );
    const p1 = orbitsChaotic.filter((o) => o.period === 1);
    assert.equal(p1.length, 2);
    assert.ok(p1.every((o) => o.category === "saddle"));

    // At a=0.65, b=0.3 (between PD1=0.3675 and PD2~0.9125), Henon has an attracting period-2 cycle
    const orbitsP2 = findPeriodicOrbits(
      henonF(0.65),
      henonG(0.3),
      DEFAULT_BOUNDS,
      3,
      50,
    );
    const p2Sinks = orbitsP2.filter(
      (o) => o.period === 2 && o.category === "sink",
    );
    assert.equal(
      p2Sinks.length,
      1,
      `expected 1 period-2 sink, got ${orbitsP2.length} total`,
    );

    // Verify DF^2 residual and readout formatting
    const evalP2 = evaluateIteratedMapWithJacobian(
      henonF(0.65),
      henonG(0.3),
      p2Sinks[0].points[0].x,
      p2Sinks[0].points[0].y,
      2,
      50,
    );
    assert.ok(evalP2 !== null);
    assert.ok(
      Math.hypot(
        evalP2.end.x - p2Sinks[0].points[0].x,
        evalP2.end.y - p2Sinks[0].points[0].y,
      ) < 1e-6,
    );
    const readout = formatDiscreteMultiplierReadout(p2Sinks[0]);
    assert.ok(readout.includes("p=2"));
  });

  it("builds basins of attraction texture distinguishing attracting cycles vs escape", () => {
    const f = henonF(0.65);
    const g = henonG(0.3);
    const periodic = findPeriodicOrbits(f, g, DEFAULT_BOUNDS, 2, 50);
    const basin = buildBasinTexture(
      f,
      g,
      DEFAULT_BOUNDS,
      48,
      36,
      periodic,
      20,
      90,
      0.75,
    );
    assert.equal(basin.width, 48);
    assert.equal(basin.height, 36);
    assert.equal(basin.data.length, 48 * 36 * 4);
    const hasAttractor = basin.legend.some((e) => e.kind === "attractor");
    const hasEscaped = basin.legend.some((e) => e.kind === "escaped");
    assert.equal(hasAttractor, true);
    assert.equal(hasEscaped, true);
    const totalFraction = basin.legend.reduce((acc, e) => acc + e.fraction, 0);
    assert.ok(Math.abs(totalFraction - 1) < 1e-6);
    assert.deepEqual(basin.bounds, DEFAULT_BOUNDS);
  });
});

describe("discreteMapEngine: 2D strange attractor presets & WGSL transpiler", () => {
  it("contains all 10 requested discrete dynamical systems with bounded orbits and WGSL support", () => {
    const expectedIds = [
      "henon",
      "lozi",
      "ikeda",
      "tinkerbell",
      "gumowski-mira",
      "bogdanov",
      "duffing",
      "clifford",
      "de-jong",
      "svensson",
    ];
    assert.deepEqual(
      DISCRETE_ATTRACTOR_PRESETS_2D.map((p) => p.id),
      expectedIds,
    );

    for (const preset of DISCRETE_ATTRACTOR_PRESETS_2D) {
      const paramValues: Record<string, number> = {};
      for (const [k, cfg] of Object.entries(preset.params)) {
        paramValues[k] = cfg.value;
      }

      const wgslX = transpile2DExprToWgsl(preset.xExpr, paramValues);
      const wgslY = transpile2DExprToWgsl(preset.yExpr, paramValues);
      assert.ok(wgslX && wgslX.length > 0, `WGSL X failed for ${preset.id}`);
      assert.ok(wgslY && wgslY.length > 0, `WGSL Y failed for ${preset.id}`);

      const cx = compile(preset.xExpr);
      const cy = compile(preset.yExpr);
      const scope = {
        pi: Math.PI,
        e: Math.E,
        tau: Math.PI * 2,
        ...paramValues,
        x: 0,
        y: 0,
      };
      const f = (x: number, y: number) => {
        scope.x = x;
        scope.y = y;
        return Number(cx.evaluate(scope));
      };
      const g = (x: number, y: number) => {
        scope.x = x;
        scope.y = y;
        return Number(cy.evaluate(scope));
      };

      const orbit = iterateDiscreteOrbit(
        f,
        g,
        preset.ic.x,
        preset.ic.y,
        400,
        preset.escapeRadius,
      );
      assert.equal(
        orbit.termination,
        "complete",
        `${preset.id} diverged or hit NaN`,
      );
      assert.ok(orbit.points.length === 401);
    }
  });

  it("executes basin, attractor, periodic, and lyapunov jobs off-thread via DiscreteMapWorkerRuntime", () => {
    const emitted: DiscreteMapWorkerResponse[] = [];
    const runtime = new DiscreteMapWorkerRuntime((msg) => {
      emitted.push(msg);
    });

    const mapParams = { a: 0.65, b: 0.3 };
    runtime.handleMessage({
      type: "run",
      gen: 1,
      job: {
        kind: "periodic",
        itemId: "dm-1",
        xExpr: HENON_DEFAULT_MAP.xExpr,
        yExpr: HENON_DEFAULT_MAP.yExpr,
        params: mapParams,
        bounds: DEFAULT_BOUNDS,
        maxPeriod: 2,
        escapeRadius: 50,
        extraSeeds: [{ x: 0.1, y: 0.1 }],
      },
    });
    runtime.handleMessage({
      type: "run",
      gen: 2,
      job: {
        kind: "lyapunov",
        itemId: "dm-1",
        xExpr: HENON_DEFAULT_MAP.xExpr,
        yExpr: HENON_DEFAULT_MAP.yExpr,
        params: mapParams,
        x0: 0.1,
        y0: 0.1,
        transient: 60,
        sampleSteps: 400,
        escapeRadius: 50,
      },
    });
    runtime.handleMessage({
      type: "run",
      gen: 3,
      job: {
        kind: "attractor",
        itemId: "dm-1",
        xExpr: HENON_DEFAULT_MAP.xExpr,
        yExpr: HENON_DEFAULT_MAP.yExpr,
        params: { a: 1.4, b: 0.3 },
        initialConditions: [
          {
            id: "ic-1",
            label: "C1",
            x: 0.1,
            y: 0.1,
            color: "#06b6d4",
            visible: true,
          },
        ],
        bounds: DEFAULT_BOUNDS,
        iterations: 500,
        transient: 60,
        escapeRadius: 50,
        maxPointsCap: 500,
        buildHeatmap: true,
        heatmapWidth: 48,
        heatmapHeight: 36,
        rampId: "viridis",
        heatmapOpacity: 0.85,
      },
    });
    runtime.handleMessage({
      type: "run",
      gen: 4,
      job: {
        kind: "basins",
        itemId: "dm-1",
        xExpr: HENON_DEFAULT_MAP.xExpr,
        yExpr: HENON_DEFAULT_MAP.yExpr,
        params: mapParams,
        bounds: DEFAULT_BOUNDS,
        width: 72,
        height: 54,
        periodicOrbits: [],
        escapeRadius: 20,
        maxIterations: 60,
        opacity: 0.75,
        attractorReferencePoints: [],
        progressive: true,
      },
    });

    const periodicDone = emitted.find(
      (m) => m.type === "done" && m.kind === "periodic",
    );
    const lyapDone = emitted.find(
      (m) => m.type === "done" && m.kind === "lyapunov",
    );
    const attrDone = emitted.find(
      (m) => m.type === "done" && m.kind === "attractor",
    );
    const basinProg = emitted.find(
      (m) => m.type === "progress" && m.kind === "basins",
    );
    const basinDone = emitted.find(
      (m) => m.type === "done" && m.kind === "basins",
    );

    assert.ok(
      periodicDone &&
        periodicDone.type === "done" &&
        (periodicDone.periodic?.length ?? 0) > 0,
    );
    assert.ok(lyapDone && lyapDone.type === "done" && lyapDone.lyapunov?.valid);
    assert.ok(
      attrDone &&
        attrDone.type === "done" &&
        (attrDone.attractorCloud?.points.length ?? 0) > 100 &&
        attrDone.attractorHeatmap,
    );
    assert.ok(basinProg && basinProg.type === "progress" && basinProg.basin);
    assert.ok(
      basinDone && basinDone.type === "done" && basinDone.basin?.width === 72,
    );
    assert.deepEqual(basinDone.basin?.bounds, DEFAULT_BOUNDS);
    assert.deepEqual(attrDone.attractorHeatmap?.bounds, DEFAULT_BOUNDS);
  });
});
