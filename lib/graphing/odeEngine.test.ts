import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_ODE_SOLVER_SCALAR,
  DEFAULT_ODE_SOLVER_SYSTEM,
  analyzeEquilibrium,
  buildNullclineSegments,
  buildSlopeFieldSegments,
  computeOdeFlowArrows,
  findEquilibria,
  formatEquilibriumCompactReadout,
  integrateDynamicSystem,
  integrateScalarOde,
  migrateDynamicSystemToQuiver,
  migrateVisualizationItems,
  nextOdeIcLabel,
  resolveVectorFieldDynamicalSystem,
} from "./odeEngine";
import type {
  LegacyDynamicSystemItem,
  QuiverFieldItem,
  ViewTransform,
  WorldBounds,
} from "./types";

const DEFAULT_BOUNDS: WorldBounds = {
  xMin: -6,
  xMax: 6,
  yMin: -5,
  yMax: 5,
};

const DEFAULT_TRANSFORM: ViewTransform = {
  scaleX: 50,
  scaleY: 50,
  offsetX: 400,
  offsetY: 300,
};

describe("odeEngine: scalar ODE integration", () => {
  it("integrates dy/dx = y accurately with Dormand-Prince RK45", () => {
    const res = integrateScalarOde(
      (_x, y) => y,
      0,
      1,
      {
        ...DEFAULT_ODE_SOLVER_SCALAR,
        method: "rk45",
        tMax: 2,
        direction: "forward",
      },
      { xMin: -5, xMax: 5, yMin: -2, yMax: 20 },
    );
    assert.equal(res.termination, "span");
    assert.equal(res.polylines.length, 1);
    const last = res.polylines[0][res.polylines[0].length - 1];
    assert.ok(Math.abs(last.x - 2) < 1e-6);
    assert.ok(
      Math.abs(last.y - Math.exp(2)) < 1e-3,
      `got y=${last.y}, expected ${Math.exp(2)}`,
    );
  });

  it("integrates dy/dx = y accurately with fixed-step RK4", () => {
    const res = integrateScalarOde(
      (_x, y) => y,
      0,
      1,
      {
        ...DEFAULT_ODE_SOLVER_SCALAR,
        method: "rk4",
        fixedStep: 0.05,
        tMax: 1.5,
        direction: "forward",
      },
      { xMin: -5, xMax: 5, yMin: -2, yMax: 15 },
    );
    assert.equal(res.termination, "span");
    const last = res.polylines[0][res.polylines[0].length - 1];
    assert.ok(Math.abs(last.y - Math.exp(1.5)) < 1e-3, `got y=${last.y}`);
  });

  it("supports bidirectional integration passing through (x0, y0)", () => {
    const res = integrateScalarOde(
      (_x, y) => y * (1 - y),
      0,
      0.5,
      { ...DEFAULT_ODE_SOLVER_SCALAR, tMax: 3, direction: "both" },
      DEFAULT_BOUNDS,
    );
    assert.equal(res.polylines.length, 1);
    const pts = res.polylines[0];
    assert.ok(pts[0].x < -2.9);
    assert.ok(pts[pts.length - 1].x > 2.9);
    for (const p of pts) {
      const exact = 1 / (1 + Math.exp(-p.x));
      assert.ok(
        Math.abs(p.y - exact) < 1e-3,
        `logistic mismatch at x=${p.x}: ${p.y} vs ${exact}`,
      );
    }
  });

  it("terminates gracefully on finite-time blow-up y' = y^2", () => {
    const res = integrateScalarOde(
      (_x, y) => y * y,
      0,
      1,
      { ...DEFAULT_ODE_SOLVER_SCALAR, tMax: 3, direction: "forward" },
      { xMin: -4, xMax: 4, yMin: -4, yMax: 4 },
    );
    assert.ok(
      res.termination === "domain" ||
        res.termination === "singularity" ||
        res.termination === "stiff",
      `unexpected termination: ${res.termination}`,
    );
    for (const poly of res.polylines) {
      for (const p of poly) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      }
    }
  });

  it("handles non-finite domain (sqrt(x)) without throwing or emitting NaN", () => {
    const res = integrateScalarOde(
      (x) => Math.sqrt(x),
      -1,
      0,
      { ...DEFAULT_ODE_SOLVER_SCALAR, direction: "forward" },
      DEFAULT_BOUNDS,
    );
    assert.equal(res.termination, "singularity");
    assert.equal(res.polylines.length, 0);
  });

  it("respects maxSteps limit", () => {
    const res = integrateScalarOde(
      (_x, y) => y,
      0,
      1,
      {
        ...DEFAULT_ODE_SOLVER_SCALAR,
        method: "rk4",
        fixedStep: 0.01,
        maxSteps: 10,
        tMax: 5,
        direction: "forward",
      },
      DEFAULT_BOUNDS,
    );
    assert.equal(res.termination, "maxSteps");
    assert.equal(res.stepsTaken, 10);
  });
});

describe("odeEngine: dynamic systems & phase portraits", () => {
  it("conserves energy on harmonic oscillator x' = y, y' = -x", () => {
    const res = integrateDynamicSystem(
      (_x, y) => y,
      (x) => -x,
      2,
      0,
      {
        ...DEFAULT_ODE_SOLVER_SYSTEM,
        method: "rk45",
        tMax: Math.PI * 4,
        direction: "forward",
      },
      DEFAULT_BOUNDS,
    );
    assert.equal(res.termination, "span");
    const pts = res.polylines[0];
    for (const p of pts) {
      const r2 = p.x * p.x + p.y * p.y;
      assert.ok(Math.abs(r2 - 4) < 1e-2, `energy drift r^2=${r2}`);
    }
  });

  it("reports stationary when initialized directly at an equilibrium", () => {
    const res = integrateDynamicSystem(
      (x) => -x,
      (_x, y) => -y,
      0,
      0,
      DEFAULT_ODE_SOLVER_SYSTEM,
      DEFAULT_BOUNDS,
    );
    assert.equal(res.termination, "stationary");
  });

  it("computes forward-time flow arrows along trajectories", () => {
    const res = integrateDynamicSystem(
      (_x, y) => y,
      (x) => -x,
      2,
      0,
      { ...DEFAULT_ODE_SOLVER_SYSTEM, tMax: 6, direction: "forward" },
      DEFAULT_BOUNDS,
    );
    const arrows = computeOdeFlowArrows(
      res.polylines,
      DEFAULT_TRANSFORM,
      800,
      600,
      90,
    );
    assert.ok(arrows.length >= 2);
    for (const a of arrows) {
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y));
      assert.ok(Number.isFinite(a.wing1X) && Number.isFinite(a.wing2Y));
    }
  });
});

describe("odeEngine: slope fields & nullclines", () => {
  it("builds slope field segments and skips non-finite slopes", () => {
    const segs = buildSlopeFieldSegments(
      (x) => 1 / x,
      DEFAULT_TRANSFORM,
      800,
      600,
      10,
      0.7,
      [0.4, 0.5, 0.6, 1],
      0.7,
    );
    assert.ok(segs.length > 0);
    for (const s of segs) {
      assert.ok(Number.isFinite(s.x1) && Number.isFinite(s.y1));
      assert.ok(Number.isFinite(s.x2) && Number.isFinite(s.y2));
    }
    // Check angle of constant slope y' = 1 is -45 deg in screen space (dy = -dx)
    const diag = buildSlopeFieldSegments(
      () => 1,
      DEFAULT_TRANSFORM,
      800,
      600,
      8,
      0.7,
      [0, 0, 0, 1],
      0.6,
    );
    const sample = diag[0];
    assert.ok(Math.abs(sample.x2 - sample.x1 + (sample.y2 - sample.y1)) < 1e-6);
  });

  it("extracts exact nullcline zero-level segments for x - y = 0", () => {
    const segs = buildNullclineSegments(
      (x, y) => x - y,
      DEFAULT_BOUNDS,
      60,
      50,
    );
    assert.ok(segs.length > 20);
    for (const s of segs) {
      assert.ok(Math.abs(s.x1 - s.y1) < 1e-2);
      assert.ok(Math.abs(s.x2 - s.y2) < 1e-2);
    }
  });
});

describe("odeEngine: equilibria discovery & stability classification", () => {
  it("classifies stable node, unstable node, saddle, spirals, center, and nonhyperbolic", () => {
    assert.equal(
      analyzeEquilibrium(
        (x) => -x,
        (_x, y) => -2 * y,
        0,
        0,
      ).subtype,
      "stable node",
    );
    assert.equal(
      analyzeEquilibrium(
        (x) => x,
        (_x, y) => 2 * y,
        0,
        0,
      ).subtype,
      "unstable node",
    );
    assert.equal(
      analyzeEquilibrium(
        (x) => x,
        (_x, y) => -y,
        0,
        0,
      ).subtype,
      "saddle",
    );
    assert.equal(
      analyzeEquilibrium(
        (x, y) => -0.5 * x - y,
        (x, y) => x - 0.5 * y,
        0,
        0,
      ).subtype,
      "stable spiral",
    );
    assert.equal(
      analyzeEquilibrium(
        (x, y) => 0.5 * x - y,
        (x, y) => x + 0.5 * y,
        0,
        0,
      ).subtype,
      "unstable spiral",
    );
    assert.equal(
      analyzeEquilibrium(
        (_x, y) => y,
        (x) => -x,
        0,
        0,
      ).subtype,
      "center",
    );
    assert.equal(
      analyzeEquilibrium(
        (x) => x * x,
        (_x, y) => -y,
        0,
        0,
      ).category,
      "nonhyperbolic",
    );
  });

  it("finds Van der Pol equilibrium at (0, 0) as unstable spiral", () => {
    const eqs = findEquilibria(
      (_x, y) => y,
      (x, y) => -x + (1 - x * x) * y,
      { xMin: -4, xMax: 4, yMin: -4, yMax: 4 },
    );
    assert.equal(eqs.length, 1);
    assert.ok(Math.hypot(eqs[0].x, eqs[0].y) < 1e-5);
    assert.equal(eqs[0].subtype, "unstable spiral");
  });

  it("finds both equilibria of Lotka-Volterra predator-prey system", () => {
    const eqs = findEquilibria(
      (x, y) => x * (1.5 - y),
      (x, y) => y * (x - 1),
      { xMin: -1, xMax: 4, yMin: -1, yMax: 4 },
    );
    assert.equal(eqs.length, 2);
    const origin = eqs.find((e) => Math.hypot(e.x, e.y) < 0.05);
    const interior = eqs.find((e) => Math.hypot(e.x - 1, e.y - 1.5) < 0.05);
    assert.ok(origin && origin.category === "saddle");
    assert.ok(interior && interior.subtype === "center");
  });

  it("formats compact equilibrium readouts and IC labels", () => {
    assert.equal(nextOdeIcLabel([]), "C₁");
    assert.equal(nextOdeIcLabel(["C₁", "C₂"]), "C₃");
    assert.equal(nextOdeIcLabel(["C₁", "C₃"]), "C₂");
    const eq = analyzeEquilibrium(
      (x, y) => -0.5 * x - y,
      (x, y) => x - 0.5 * y,
      0,
      0,
    );
    const readout = formatEquilibriumCompactReadout(eq);
    assert.ok(readout.includes("stable spiral"));
    assert.ok(readout.includes("λ="));
    assert.ok(readout.includes("±"));
  });
});

describe("odeEngine: unified Vector Field dynamical system migration & defaults", () => {
  it("resolves default dynamical system config cleanly when omitted or partial", () => {
    const defaults = resolveVectorFieldDynamicalSystem(undefined);
    assert.equal(defaults.enabled, false);
    assert.equal(defaults.showDirectionField, true);
    assert.equal(defaults.showTrajectories, true);
    assert.equal(defaults.showEquilibria, true);
    assert.deepEqual(defaults.initialConditions, []);

    const partial = resolveVectorFieldDynamicalSystem({
      enabled: true,
      showDirectionField: false,
      nullclineXColor: "#ff0000",
    });
    assert.equal(partial.enabled, true);
    assert.equal(partial.showDirectionField, false);
    assert.equal(partial.nullclineXColor, "#ff0000");
    assert.equal(partial.showTrajectories, true);
  });

  it("migrates LegacyDynamicSystemItem to unified QuiverFieldItem preserving all settings and ICs", () => {
    const legacy: LegacyDynamicSystemItem = {
      id: "dyn-1",
      kind: "dynamicSystem",
      name: "System 1",
      pExpr: "y",
      qExpr: "-x + (1 - x^2)*y",
      showDirectionField: false,
      mode: "streamlines",
      density: 18,
      scale: 0.9,
      colorByMagnitude: true,
      streamMaxLength: 28,
      streamStepSize: 0.12,
      color: "#ec4899",
      rampId: "plasma",
      divergence: {
        enabled: true,
        showHeatmap: true,
        showContours: true,
        levels: 10,
        lineWidth: 1.5,
        color: "#0ea5e9",
        useColormap: true,
        rampId: "geoid",
        heatmapColormap: "geoid",
        heatmapOpacity: 0.5,
        symmetricRange: true,
      },
      curl: {
        enabled: true,
        showHeatmap: false,
        showContours: true,
        levels: 8,
        lineWidth: 1.5,
        color: "#8b5cf6",
        useColormap: true,
        rampId: "geoid",
        heatmapColormap: "geoid",
        heatmapOpacity: 0.45,
        symmetricRange: true,
      },
      inspectionPoints: [
        {
          id: "ip-1",
          label: "P₁",
          x: 1,
          y: 0.5,
          color: "#f59e0b",
          visible: true,
        },
      ],
      showTrajectories: true,
      trajectoryLineWidth: 2.4,
      showTrajectoryArrows: false,
      showNullclineX: true,
      nullclineXColor: "#14b8a6",
      showNullclineY: true,
      nullclineYColor: "#f97316",
      nullclineLineWidth: 1.6,
      showEquilibria: true,
      solver: {
        method: "rk4",
        rtol: 1e-6,
        atol: 1e-8,
        maxStep: 0.25,
        minStep: 1e-5,
        tMax: 16,
        direction: "forward",
        fixedStep: 0.02,
        maxSteps: 3000,
      },
      initialConditions: [
        {
          id: "ic-1",
          label: "C₁",
          x: 1.5,
          y: 0.5,
          color: "#06b6d4",
          visible: true,
        },
        {
          id: "ic-2",
          label: "C₂",
          x: -1.0,
          y: 0.25,
          color: "#f43f5e",
          visible: false,
        },
      ],
      visible: true,
    };

    const migrated = migrateDynamicSystemToQuiver(legacy);
    assert.equal(migrated.kind, "quiver");
    assert.equal(migrated.id, "dyn-1");
    assert.equal(migrated.pExpr, "y");
    assert.equal(migrated.qExpr, "-x + (1 - x^2)*y");
    assert.equal(migrated.mode, "streamlines");
    assert.equal(migrated.rampId, "plasma");
    assert.deepEqual(migrated.divergence, legacy.divergence);
    assert.deepEqual(migrated.curl, legacy.curl);
    assert.deepEqual(migrated.inspectionPoints, legacy.inspectionPoints);
    assert.ok(migrated.dynamicalSystem);
    assert.equal(migrated.dynamicalSystem.enabled, true);
    assert.equal(migrated.dynamicalSystem.showDirectionField, false);
    assert.equal(migrated.dynamicalSystem.trajectoryLineWidth, 2.4);
    assert.equal(migrated.dynamicalSystem.showTrajectoryArrows, false);
    assert.equal(migrated.dynamicalSystem.showNullclineX, true);
    assert.equal(migrated.dynamicalSystem.nullclineXColor, "#14b8a6");
    assert.equal(migrated.dynamicalSystem.showNullclineY, true);
    assert.equal(migrated.dynamicalSystem.nullclineYColor, "#f97316");
    assert.equal(migrated.dynamicalSystem.solver.method, "rk4");
    assert.equal(migrated.dynamicalSystem.initialConditions.length, 2);
    assert.equal(migrated.dynamicalSystem.initialConditions[1].visible, false);
  });

  it("migrateVisualizationItems preserves standard quiver items while converting legacy dynamic systems", () => {
    const plainQuiver: QuiverFieldItem = {
      id: "q-1",
      kind: "quiver",
      name: "V1",
      pExpr: "-y",
      qExpr: "x",
      mode: "quiver",
      density: 14,
      scale: 0.75,
      color: "#3b82f6",
      colorByMagnitude: true,
      rampId: "viridis",
      visible: true,
    };
    const legacyDyn: LegacyDynamicSystemItem = {
      id: "dyn-2",
      kind: "dynamicSystem",
      name: "S1",
      pExpr: "x",
      qExpr: "-y",
      showDirectionField: true,
      mode: "quiver",
      density: 12,
      scale: 0.75,
      color: "#ec4899",
      colorByMagnitude: true,
      rampId: "viridis",
      showTrajectories: true,
      trajectoryLineWidth: 2.0,
      showTrajectoryArrows: true,
      showNullclineX: false,
      nullclineXColor: "#0ea5e9",
      showNullclineY: false,
      nullclineYColor: "#f59e0b",
      nullclineLineWidth: 1.4,
      showEquilibria: true,
      solver: { ...DEFAULT_ODE_SOLVER_SYSTEM },
      initialConditions: [
        {
          id: "ic-a",
          label: "C₁",
          x: 1,
          y: 1,
          color: "#06b6d4",
          visible: true,
        },
      ],
      visible: true,
    };

    const result = migrateVisualizationItems([plainQuiver, legacyDyn]);
    assert.equal(result.length, 2);
    assert.equal(result[0], plainQuiver);
    assert.equal(result[1].kind, "quiver");
    assert.equal((result[1] as QuiverFieldItem).dynamicalSystem?.enabled, true);
    assert.equal(
      (result[1] as QuiverFieldItem).dynamicalSystem?.initialConditions[0].x,
      1,
    );
  });
});
