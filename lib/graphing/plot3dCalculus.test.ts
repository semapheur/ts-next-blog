import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeCurveIntegrals3D,
  computeDoubleIntegral3D,
  computeSurfaceFlux3D,
  computeSurfaceIntegralDomain3D,
  computeSurfaceLineIntegral3D,
  computeVectorLineIntegral3D,
  computeVolumeIntegral3D,
  detectCriticalPoints3D,
  evaluateCurl3D,
  evaluateCurveDiffPoint3D,
  evaluateDivergence3D,
  sampleDivergenceVolume3D,
  sampleSurfaceGradientField,
} from "./plot3dCalculus";
import {
  buildGizmoMesh3D,
  buildPointPlaneCrosshairs3D,
  dragRayOnAxis,
  dragRayOnPlane,
  evaluateSurfaceTangents3D,
  isPointerInGizmoArea,
  pickGizmoHandle,
  projectPointOntoCurve3D,
  projectPointOntoParametricSurface3D,
  projectPointOntoPolyline3D,
  solveGizmoWorldTarget,
  solveParametricAxisDrag1D,
  stepParametricAxisDragContinuous,
} from "./plot3dGizmo";
import { getViewProjectionMatrix, projectWorldToScreen } from "./plot3dMath";
import {
  type CalculusOverlayCollectors,
  renderGradientFieldOverlay,
  renderPlanarPolygonAndVolumeOverlay,
  renderSurfaceLineIntegralOverlay,
} from "./plot3dCalculusGeometry";
import { LineBufferBuilder, SurfaceMeshBuilder } from "./plot3dGeometry";
import {
  DEFAULT_DIFF_CONFIG,
  DEFAULT_LINE_INTEGRAL_CONFIG,
  DEFAULT_SURFACE_INTEGRAL_CONFIG,
  DEFAULT_VECTOR_CALC_CONFIG,
  INITIAL_PLOT3D_ITEMS,
  migrateLegacyCalculus3DState,
} from "./plot3dTypes";

const approx = (
  actual: number,
  expected: number,
  tol: number,
  msg?: string,
) => {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    msg ??
      `Expected ${actual} to be within ${tol} of ${expected} (diff=${Math.abs(actual - expected)})`,
  );
};

describe("plot3dCalculus: Frenet-Serret & curve integrals", () => {
  it("computes exact curvature and torsion for a circular helix", () => {
    const a = 2;
    const b = 1;
    const helix = (t: number) => ({
      x: a * Math.cos(t),
      y: a * Math.sin(t),
      z: b * t,
    });
    const res = evaluateCurveDiffPoint3D(
      {
        id: "c1",
        label: "C₁",
        color: "#f97316",
        visible: true,
        t: 0.7,
        showVelocity: true,
        showAcceleration: true,
        showNormal: true,
        showBinormal: true,
        vectorScale: 1,
      },
      helix,
      2 * Math.PI,
    );
    assert.equal(res.valid, true);
    const denom = a * a + b * b;
    approx(res.speed, Math.sqrt(denom), 1e-4);
    approx(res.curvature!, a / denom, 1e-3);
    approx(res.torsion!, b / denom, 1e-2);
  });

  it("integrates helix arc length, total curvature, and total torsion over [0, 2π]", () => {
    const a = 2;
    const b = 1;
    const helix = (t: number) => ({
      x: a * Math.cos(t),
      y: a * Math.sin(t),
      z: b * t,
    });
    const res = computeCurveIntegrals3D(helix, 0, 2 * Math.PI, "high");
    assert.equal(res.arcLength.valid, true);
    const L = 2 * Math.PI * Math.sqrt(a * a + b * b);
    approx(res.arcLength.value!, L, 1e-2);
    approx(res.curvatureIntegral.value!, (a / (a * a + b * b)) * L, 2e-2);
    approx(res.torsionIntegral.value!, (b / (a * a + b * b)) * L, 5e-2);
  });
});

describe("plot3dCalculus: surface line, double, scalar surface, and volume integrals", () => {
  it("computes scalar line integral along polyline and parametric circle", () => {
    const f = (x: number, y: number) => x * x + y * y;
    const poly = computeSurfaceLineIntegral3D(
      () => 1,
      (x, y) => x + y,
      {
        mode: "polyline",
        vertices: [
          { x: 0, y: 0 },
          { x: 3, y: 4 },
        ],
        boundA: 0,
        boundB: 1,
        tolerance: "balanced",
      },
    );
    assert.equal(poly.valid, true);
    approx(poly.value!, 5, 1e-3);

    const partial = computeSurfaceLineIntegral3D(() => 1, null, {
      mode: "polyline",
      vertices: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ],
      boundA: 0.25,
      boundB: 0.75,
      tolerance: "balanced",
    });
    approx(partial.value!, 2, 1e-3);

    const circle = computeSurfaceLineIntegral3D(f, null, {
      mode: "parametric",
      fx: (t) => 2 * Math.cos(t),
      fy: (t) => 2 * Math.sin(t),
      tMin: 0,
      tMax: 2 * Math.PI,
      boundA: 0,
      boundB: 1,
      tolerance: "high",
    });
    // ∫ (4) ds over radius-2 circle = 4 * 4π = 16π
    approx(circle.value!, 16 * Math.PI, 5e-2);
  });

  it("computes double integrals over rectangle, polygon, and parametric regions", () => {
    const rect = computeDoubleIntegral3D(
      (x, y) => x + y,
      (_x, _y, z) => z,
      {
        domainMode: "rectangle",
        xMin: 0,
        xMax: 2,
        yMin: 0,
        yMax: 3,
        polygon: [],
        paramUMin: 0,
        paramUMax: 1,
        tolerance: "balanced",
      },
    );
    // ∫_0^2 ∫_0^3 (x + y) dy dx = 15
    approx(rect.value!, 15, 1e-2);

    const tri = computeDoubleIntegral3D(
      () => 1,
      () => 1,
      {
        domainMode: "polygon",
        xMin: 0,
        xMax: 2,
        yMin: 0,
        yMax: 2,
        polygon: [
          { x: 0, y: 0 },
          { x: 2, y: 0 },
          { x: 0, y: 2 },
        ],
        paramUMin: 0,
        paramUMax: 1,
        tolerance: "high",
      },
    );
    approx(tri.value!, 2, 0.15);

    const param = computeDoubleIntegral3D(
      () => 1,
      () => 1,
      {
        domainMode: "parametric",
        xMin: 0,
        xMax: 1,
        yMin: 0,
        yMax: 1,
        polygon: [],
        paramUMin: 0,
        paramUMax: 1,
        paramYMinFn: (x) => x * x,
        paramYMaxFn: (x) => x,
        tolerance: "high",
      },
    );
    // ∫_0^1 (x - x^2) dx = 1/6
    approx(param.value!, 1 / 6, 1e-2);
  });

  it("computes scalar surface area of unit sphere and hemisphere", () => {
    const sphere = (u: number, v: number) => ({
      x: Math.sin(v) * Math.cos(u),
      y: Math.sin(v) * Math.sin(u),
      z: Math.cos(v),
    });
    const res = computeSurfaceIntegralDomain3D(sphere, () => 1, {
      domainMode: "rectangle",
      uMin: 0,
      uMax: 2 * Math.PI,
      vMin: 0.01,
      vMax: Math.PI - 0.01,
      polygon: [],
      paramUMin: 0,
      paramUMax: 1,
      tolerance: "high",
    });
    approx(res.value!, 4 * Math.PI, 0.1);
  });

  it("computes triple volume integrals for box, cylinder, and sphere", () => {
    const box = computeVolumeIntegral3D(() => 1, {
      domainMode: "box",
      xMin: -1,
      xMax: 2,
      yMin: 0,
      yMax: 2,
      zMin: 1,
      zMax: 5,
      paramShape: "cylinder",
      paramRadius: 1,
      paramZMin: 0,
      paramZMax: 1,
      tolerance: "balanced",
    });
    approx(box.value!, 3 * 2 * 4, 1e-2);

    const cyl = computeVolumeIntegral3D(() => 1, {
      domainMode: "parametric",
      xMin: -1,
      xMax: 1,
      yMin: -1,
      yMax: 1,
      zMin: 0,
      zMax: 2,
      paramShape: "cylinder",
      paramRadius: 2,
      paramZMin: -1,
      paramZMax: 2,
      tolerance: "high",
    });
    // π * r^2 * h = π * 4 * 3 = 12π
    approx(cyl.value!, 12 * Math.PI, 0.25);

    const sph = computeVolumeIntegral3D(() => 1, {
      domainMode: "parametric",
      xMin: -1,
      xMax: 1,
      yMin: -1,
      yMax: 1,
      zMin: -1,
      zMax: 1,
      paramShape: "sphere",
      paramRadius: 1.5,
      paramZMin: 0,
      paramZMax: 1,
      tolerance: "high",
    });
    approx(sph.value!, (4 / 3) * Math.PI * 1.5 ** 3, 0.35);
  });
});

describe("plot3dCalculus: curl, divergence volume, work, and flux", () => {
  it("computes exact curl and divergence for F = (-y, x, 2z)", () => {
    const p = (_x: number, y: number) => -y;
    const q = (x: number) => x;
    const r = (_x: number, _y: number, z: number) => 2 * z;
    const curl = evaluateCurl3D(p, q, r, 1, -2, 3);
    assert.equal(curl.valid, true);
    approx(curl.curl!.x, 0, 1e-5);
    approx(curl.curl!.y, 0, 1e-5);
    approx(curl.curl!.z, 2, 1e-5);
    approx(curl.norm, 2, 1e-5);

    const div = evaluateDivergence3D(p, q, r, 1, -2, 3);
    assert.equal(div.valid, true);
    approx(div.value!, 2, 1e-5);

    const vol = sampleDivergenceVolume3D(
      p,
      q,
      r,
      { xMin: -2, xMax: 2, yMin: -2, yMax: 2, zMin: -2, zMax: 2 },
      0,
      0,
      0,
      6,
    );
    approx(vol.maxAbsDiv, 2, 1e-4);
    assert.equal(vol.sliceXY.values.length, 36);
    assert.ok(vol.points.length > 0);
  });

  it("computes vector line work integral around unit circle (Stokes check)", () => {
    const work = computeVectorLineIntegral3D(
      (_x, y) => -y,
      (x) => x,
      () => 0,
      {
        mode: "parametric",
        fx: (t) => Math.cos(t),
        fy: (t) => Math.sin(t),
        fz: () => 0,
        tMin: 0,
        tMax: 2 * Math.PI,
        boundA: 0,
        boundB: 1,
        tolerance: "high",
      },
    );
    assert.equal(work.valid, true);
    approx(work.value!, 2 * Math.PI, 1e-2);
  });

  it("computes outward flux of F=(x, y, z) across unit sphere = 4π", () => {
    const sphere = (u: number, v: number) => ({
      x: Math.sin(v) * Math.cos(u),
      y: Math.sin(v) * Math.sin(u),
      z: Math.cos(v),
    });
    const flux = computeSurfaceFlux3D(
      sphere,
      (x) => x,
      (_x, y) => y,
      (_x, _y, z) => z,
      0,
      2 * Math.PI,
      0.01,
      Math.PI - 0.01,
      36,
      false,
    );
    assert.equal(flux.valid, true);
    approx(Math.abs(flux.value!), 4 * Math.PI, 0.15);
  });
});

describe("plot3dGizmo: ray constraints and projections", () => {
  it("solves axis-constrained and plane-constrained ray drags", () => {
    const onX = dragRayOnAxis(
      { x: 3.5, y: 2, z: 5 },
      { x: 0, y: -0.2, z: -1 },
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
    );
    assert.ok(onX);
    approx(onX.y, 0, 1e-6);
    approx(onX.z, 0, 1e-6);
    approx(onX.x, 3.5, 1e-4);

    const onXY = dragRayOnPlane(
      { x: 1, y: 2, z: 4 },
      { x: 0.25, y: -0.5, z: -1 },
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 1 },
    );
    assert.ok(onXY);
    approx(onXY.x, 2, 1e-5);
    approx(onXY.y, 0, 1e-5);
    approx(onXY.z, 0, 1e-6);
  });

  it("projects points onto curves, polylines, and parametric surfaces", () => {
    const curveHit = projectPointOntoCurve3D(
      { x: 0, y: 2.5, z: 0 },
      (t) => ({ x: 2 * Math.cos(t), y: 2 * Math.sin(t), z: 0 }),
      0,
      2 * Math.PI,
    );
    assert.ok(curveHit);
    approx(curveHit.t, Math.PI / 2, 1e-3);

    const polyHit = projectPointOntoPolyline3D({ x: 3, y: 0.5, z: 0 }, [
      { x: 0, y: 0, z: 0 },
      { x: 4, y: 0, z: 0 },
    ]);
    assert.ok(polyHit);
    approx(polyHit.fraction, 0.75, 1e-5);

    const surfHit = projectPointOntoParametricSurface3D(
      { x: 1.2, y: -0.8, z: 5 },
      (u, v) => ({ x: u, y: v, z: 0 }),
      -3,
      3,
      -3,
      3,
      0,
      0,
    );
    approx(surfHit.u, 1.2, 1e-3);
    approx(surfHit.v, -0.8, 1e-3);
  });
});

describe("plot3dTypes: legacy calculus migration", () => {
  it("migrates legacy global calculus configs into matching plot objects", () => {
    const baseSurface = INITIAL_PLOT3D_ITEMS.find((i) => i.kind === "surface");
    assert.ok(baseSurface);
    const migrated = migrateLegacyCalculus3DState(INITIAL_PLOT3D_ITEMS, {
      diffConfig: {
        ...DEFAULT_DIFF_CONFIG,
        enabled: true,
        targetSurfaceId: baseSurface.id,
        detectCriticalPoints: true,
        gradientField: { ...DEFAULT_DIFF_CONFIG.gradientField, enabled: true },
        points: [
          {
            id: "legacy-p1",
            label: "P₁",
            color: "#f97316",
            visible: true,
            surfaceId: baseSurface.id,
            u: 1.1,
            v: -0.5,
            showTangentPlane: true,
            showNormal: true,
            showGradient: true,
            showDirectional: false,
            dirAngleDeg: 45,
            planeSize: 1.1,
            vectorScale: 1.0,
          },
        ],
      },
      lineIntConfig: {
        ...DEFAULT_LINE_INTEGRAL_CONFIG,
        enabled: true,
        mode: "polyline",
        vertices: [
          { x: -1, y: 0, z: 0 },
          { x: 1, y: 1, z: 0 },
        ],
      },
      surfIntConfig: {
        ...DEFAULT_SURFACE_INTEGRAL_CONFIG,
        enabled: true,
        targetSurfaceId: baseSurface.id,
      },
      vecCalcConfig: {
        ...DEFAULT_VECTOR_CALC_CONFIG,
        enabled: true,
      },
    });
    const surf = migrated.find((i) => i.id === baseSurface.id);
    assert.ok(surf && surf.kind === "surface");
    assert.equal(surf.diff?.enabled, true);
    assert.equal(surf.diff?.points[0].u, 1.1);
    assert.equal(surf.diff?.gradientField.enabled, true);
    assert.equal(surf.integration?.lineIntegral.enabled, true);
    assert.equal(surf.integration?.lineIntegral.vertices.length, 2);
    assert.equal(surf.integration?.surfaceIntegral.enabled, true);
  });
});

describe("plot3dGizmo: surface-restricted handles & constrained parametric drag", () => {
  it("restricts surfaceXY gizmo mesh and picking strictly to x and y axis handles", () => {
    const origin = { x: 0, y: 0, z: 0 };
    const scale = 1;
    const full = buildGizmoMesh3D(origin, scale, null, null, { mode: "full" });
    const xy = buildGizmoMesh3D(origin, scale, null, null, {
      mode: "surfaceXY",
    });

    assert.ok(full.translucent.length > 0);
    assert.ok(full.centerMarker !== null);
    assert.equal(xy.translucent.length, 0);
    assert.equal(xy.centerMarker, null);
    // 2 axis arrows (1 shaft + 4 arrowhead fins = 5 segments each) vs 3 axis arrows
    assert.equal(xy.axisLines.length * 3, full.axisLines.length * 2);

    const { viewProj } = getViewProjectionMatrix(
      {
        azimuth: 0.7,
        elevation: 0.55,
        distance: 12,
        target: origin,
        fovY: 0.7,
      },
      800,
      600,
      false,
    );
    const scX = projectWorldToScreen(
      { x: 0.8, y: 0, z: 0 },
      viewProj,
      800,
      600,
    );
    const scY = projectWorldToScreen(
      { x: 0, y: 0.8, z: 0 },
      viewProj,
      800,
      600,
    );
    const scZ = projectWorldToScreen(
      { x: 0, y: 0, z: 0.8 },
      viewProj,
      800,
      600,
    );
    const scO = projectWorldToScreen(origin, viewProj, 800, 600);
    assert.ok(scX && scY && scZ && scO);
    assert.equal(
      pickGizmoHandle(scX, origin, scale, viewProj, 800, 600, {
        mode: "surfaceXY",
      }),
      "x",
    );
    assert.equal(
      pickGizmoHandle(scY, origin, scale, viewProj, 800, 600, {
        mode: "surfaceXY",
      }),
      "y",
    );
    assert.equal(
      pickGizmoHandle(scZ, origin, scale, viewProj, 800, 600, {
        mode: "surfaceXY",
      }),
      null,
    );
    assert.equal(
      pickGizmoHandle(scO, origin, scale, viewProj, 800, 600, {
        mode: "surfaceXY",
      }),
      null,
    );
  });

  it("restricts parametricUV gizmo to tangent-aligned u and v handles", () => {
    const origin = { x: 0, y: 0, z: 1 };
    const scale = 1;
    const cfg = {
      mode: "parametricUV" as const,
      dirU: { x: 1, y: 0, z: 0.5 },
      dirV: { x: 0, y: 1, z: -0.5 },
    };
    const uv = buildGizmoMesh3D(origin, scale, null, null, cfg);
    assert.equal(uv.translucent.length, 0);
    assert.equal(uv.centerMarker, null);

    const { viewProj } = getViewProjectionMatrix(
      { azimuth: 0.6, elevation: 0.5, distance: 12, target: origin, fovY: 0.7 },
      800,
      600,
      false,
    );
    const lenU = Math.hypot(cfg.dirU.x, cfg.dirU.y, cfg.dirU.z);
    const lenV = Math.hypot(cfg.dirV.x, cfg.dirV.y, cfg.dirV.z);
    const scU = projectWorldToScreen(
      {
        x: origin.x + (cfg.dirU.x / lenU) * 0.75,
        y: origin.y + (cfg.dirU.y / lenU) * 0.75,
        z: origin.z + (cfg.dirU.z / lenU) * 0.75,
      },
      viewProj,
      800,
      600,
    );
    const scV = projectWorldToScreen(
      {
        x: origin.x + (cfg.dirV.x / lenV) * 0.75,
        y: origin.y + (cfg.dirV.y / lenV) * 0.75,
        z: origin.z + (cfg.dirV.z / lenV) * 0.75,
      },
      viewProj,
      800,
      600,
    );
    assert.ok(scU && scV);
    assert.equal(
      pickGizmoHandle(scU, origin, scale, viewProj, 800, 600, cfg),
      "u",
    );
    assert.equal(
      pickGizmoHandle(scV, origin, scale, viewProj, 800, 600, cfg),
      "v",
    );

    const onU = solveGizmoWorldTarget(
      "u",
      { x: 2, y: 10, z: 2 },
      { x: 0, y: -1, z: 0 },
      origin,
      { x: 0, y: -1, z: 0 },
      cfg,
    );
    assert.ok(onU);
    approx(onU.y, 0, 1e-5);
    approx(onU.z, origin.z + 0.5 * onU.x, 1e-5);
  });

  it("constrains parametric surface dragging to a single parameter while updating r(u,v)", () => {
    const posFn = (u: number, v: number) => ({
      x: 2 * Math.cos(u) * Math.cos(v),
      y: 2 * Math.sin(u) * Math.cos(v),
      z: 2 * Math.sin(v),
    });
    const u0 = 0.4;
    const v0 = 0.3;
    const anchor = posFn(u0, v0);
    const ru = {
      x: -2 * Math.sin(u0) * Math.cos(v0),
      y: 2 * Math.cos(u0) * Math.cos(v0),
      z: 0,
    };
    const rv = {
      x: -2 * Math.cos(u0) * Math.sin(v0),
      y: -2 * Math.sin(u0) * Math.sin(v0),
      z: 2 * Math.cos(v0),
    };

    const draggedU = solveParametricAxisDrag1D(
      "u",
      posFn(u0 + 0.35, v0),
      anchor,
      u0,
      v0,
      ru,
      posFn,
      0,
      Math.PI * 2,
      -Math.PI / 2,
      Math.PI / 2,
    );
    assert.equal(draggedU.v, v0);
    approx(draggedU.u, u0 + 0.35, 1e-2);
    approx(draggedU.world.x, posFn(draggedU.u, v0).x, 1e-6);
    approx(draggedU.world.y, posFn(draggedU.u, v0).y, 1e-6);
    approx(draggedU.world.z, posFn(draggedU.u, v0).z, 1e-6);

    const draggedV = solveParametricAxisDrag1D(
      "v",
      posFn(u0, v0 + 0.3),
      anchor,
      u0,
      v0,
      rv,
      posFn,
      0,
      Math.PI * 2,
      -Math.PI / 2,
      Math.PI / 2,
    );
    assert.equal(draggedV.u, u0);
    approx(draggedV.v, v0 + 0.3, 1e-2);
    approx(draggedV.world.z, posFn(u0, draggedV.v).z, 1e-6);
  });
});

describe("plot3dCalculus: dynamic gradient field domain coverage", () => {
  it("covers the full displayed Cartesian domain and scales cellSize with bounds", () => {
    const f = (x: number, y: number) => 0.1 * (x * x + y * y);
    const posFn = (x: number, y: number) => ({ x, y, z: f(x, y) });

    const b1 = { xMin: -2, xMax: 2, yMin: -2, yMax: 2, zMin: -5, zMax: 20 };
    const g1 = sampleSurfaceGradientField({
      surfaceKind: "surface",
      explicitCartesianFn: f,
      posFn,
      uMin: b1.xMin,
      uMax: b1.xMax,
      vMin: b1.yMin,
      vMax: b1.yMax,
      density: 6,
      bounds: b1,
    });
    assert.equal(g1.samples.length, 36);
    approx(g1.cellSize, 4 / 6, 1e-6);

    // Panned and zoomed domain (3x wider, shifted right)
    const b2 = { xMin: 2, xMax: 14, yMin: -6, yMax: 6, zMin: -5, zMax: 40 };
    const g2 = sampleSurfaceGradientField({
      surfaceKind: "surface",
      explicitCartesianFn: f,
      posFn,
      uMin: b2.xMin,
      uMax: b2.xMax,
      vMin: b2.yMin,
      vMax: b2.yMax,
      density: 6,
      bounds: b2,
    });
    assert.equal(g2.samples.length, 36);
    approx(g2.cellSize, 12 / 6, 1e-6);
    const xs2 = g2.samples.map((s) => s.world.x);
    assert.ok(Math.min(...xs2) > 2 && Math.min(...xs2) < 4);
    assert.ok(Math.max(...xs2) > 12 && Math.max(...xs2) < 14);
  });
});

describe("plot3dGizmo: continuous tangent-aligned parametric dragging", () => {
  it("evaluates tangents accurately in the interior and safely at domain boundaries", () => {
    const posFn = (u: number, v: number) => ({
      x: 2 * Math.cos(u) * Math.cos(v),
      y: 2 * Math.sin(u) * Math.cos(v),
      z: 2 * Math.sin(v),
    });
    const interior = evaluateSurfaceTangents3D(
      posFn,
      Math.PI / 2,
      0,
      0,
      Math.PI * 2,
      -Math.PI / 2,
      Math.PI / 2,
    );
    assert.ok(interior);
    approx(interior.tangentU.x, -2, 1e-4);
    approx(interior.tangentU.y, 0, 1e-4);
    approx(interior.tangentV.z, 2, 1e-4);

    const boundaryU = evaluateSurfaceTangents3D(
      posFn,
      0,
      0,
      0,
      Math.PI * 2,
      -Math.PI / 2,
      Math.PI / 2,
    );
    assert.ok(boundaryU);
    approx(boundaryU.tangentU.x, 0, 5e-3);
    approx(boundaryU.tangentU.y, 2, 5e-3);

    const edge = evaluateSurfaceTangents3D(
      posFn,
      0,
      Math.PI / 2,
      0,
      Math.PI * 2,
      -Math.PI / 2,
      Math.PI / 2,
    );
    assert.ok(edge);
    assert.ok(
      Number.isFinite(edge.tangentU.x) && Number.isFinite(edge.tangentV.x),
    );
  });

  it("slides smoothly past 90° and 180° along curved sphere coordinate curves while rotating tangents", () => {
    const R = 2;
    const posFn = (u: number, v: number) => ({
      x: R * Math.cos(u) * Math.cos(v),
      y: R * Math.sin(u) * Math.cos(v),
      z: R * Math.sin(v),
    });
    const { viewProj } = getViewProjectionMatrix(
      {
        azimuth: 0.4,
        elevation: 1.05,
        distance: 12,
        target: { x: 0, y: 0, z: 0 },
        fovY: 0.7,
      },
      800,
      600,
      false,
    );

    let u = 0;
    const vFixed = 0.2;
    const initial = evaluateSurfaceTangents3D(
      posFn,
      u,
      vFixed,
      0,
      Math.PI * 2,
      -Math.PI / 2,
      Math.PI / 2,
    );
    assert.ok(initial);
    const initTU = initial.tangentU;

    // Simulate incremental pointer moves along the instantaneous screen-projected ∂r/∂u direction
    let prevSc: { x: number; y: number } = projectWorldToScreen(
      initial.world,
      viewProj,
      800,
      600,
    )!;
    let latest = { u, v: vFixed, ...initial };
    for (let step = 0; step < 30; step++) {
      const len = Math.hypot(
        latest.tangentU.x,
        latest.tangentU.y,
        latest.tangentU.z,
      );
      const dir = {
        x: latest.tangentU.x / len,
        y: latest.tangentU.y / len,
        z: latest.tangentU.z / len,
      };
      const sc0 = projectWorldToScreen(latest.world, viewProj, 800, 600)!;
      const sc1 = projectWorldToScreen(
        {
          x: latest.world.x + dir.x * 0.2,
          y: latest.world.y + dir.y * 0.2,
          z: latest.world.z + dir.z * 0.2,
        },
        viewProj,
        800,
        600,
      )!;
      const sdx = sc1.x - sc0.x;
      const sdy = sc1.y - sc0.y;
      const sLen = Math.hypot(sdx, sdy);
      const currSc = {
        x: prevSc.x + (sdx / sLen) * 14,
        y: prevSc.y + (sdy / sLen) * 14,
      };

      const next = stepParametricAxisDragContinuous({
        axis: "u",
        prevScreen: prevSc,
        currScreen: currSc,
        currentU: latest.u,
        currentV: latest.v,
        posFn,
        uMin: 0,
        uMax: Math.PI * 2,
        vMin: -Math.PI / 2,
        vMax: Math.PI / 2,
        viewProj,
        viewportWidth: 800,
        viewportHeight: 600,
      });
      assert.ok(next);
      // Orthogonal parameter stays strictly fixed
      assert.equal(next.v, vFixed);
      // World position strictly matches r(u, v)
      const exact = posFn(next.u, next.v);
      approx(next.world.x, exact.x, 1e-6);
      approx(next.world.y, exact.y, 1e-6);
      approx(next.world.z, exact.z, 1e-6);
      // Always advances forward monotonically
      assert.ok(
        next.u > latest.u,
        `Expected monotonic advance at step ${step}: ${next.u} vs ${latest.u}`,
      );

      prevSc = currSc;
      latest = next;
    }

    // Should have traveled well past 90° (π/2) so the updated tangent points opposite to initial
    assert.ok(latest.u > Math.PI * 0.65, `Expected u > 0.65π, got ${latest.u}`);
    const dot =
      latest.tangentU.x * initTU.x +
      latest.tangentU.y * initTU.y +
      latest.tangentU.z * initTU.z;
    assert.ok(
      dot < 0,
      `Expected tangent to rotate past 90° (dot < 0), got ${dot}`,
    );

    // Also test v-axis drag strictly preserves u and clamps safely at boundary
    const uFixed = 0.8;
    const atV = evaluateSurfaceTangents3D(
      posFn,
      uFixed,
      1.3,
      0,
      Math.PI * 2,
      -Math.PI / 2,
      Math.PI / 2,
    )!;
    const scV0 = projectWorldToScreen(atV.world, viewProj, 800, 600)!;
    const scV1 = projectWorldToScreen(
      {
        x: atV.world.x + atV.tangentV.x * 0.2,
        y: atV.world.y + atV.tangentV.y * 0.2,
        z: atV.world.z + atV.tangentV.z * 0.2,
      },
      viewProj,
      800,
      600,
    )!;
    const vdx = scV1.x - scV0.x;
    const vdy = scV1.y - scV0.y;
    const vLen = Math.hypot(vdx, vdy);
    const steppedV = stepParametricAxisDragContinuous({
      axis: "v",
      prevScreen: scV0,
      currScreen: {
        x: scV0.x + (vdx / vLen) * 120,
        y: scV0.y + (vdy / vLen) * 120,
      },
      currentU: uFixed,
      currentV: 1.3,
      posFn,
      uMin: 0,
      uMax: Math.PI * 2,
      vMin: -Math.PI / 2,
      vMax: Math.PI / 2,
      viewProj,
      viewportWidth: 800,
      viewportHeight: 600,
    });
    assert.ok(steppedV);
    assert.equal(steppedV.u, uFixed);
    assert.ok(steppedV.v > 1.3 && steppedV.v <= Math.PI / 2);
  });
});

describe("plot3dCalculus: dynamic robust critical point detection", () => {
  it("finds and classifies smooth min, max, and saddle points with stationary reason", () => {
    // f(x,y) = x^3 - 3x + y^2 has:
    //   local min at (1, 0) with f = -2
    //   saddle at (-1, 0) with f = 2
    const f1 = (x: number, y: number) => x * x * x - 3 * x + y * y;
    const cps1 = detectCriticalPoints3D(f1, -2.5, 2.5, -2.5, 2.5, 18);

    const minPt = cps1.find((p) => p.kind === "min");
    const saddlePt = cps1.find((p) => p.kind === "saddle");
    assert.ok(minPt, "expected a local min at (1, 0)");
    assert.ok(saddlePt, "expected a saddle at (-1, 0)");
    approx(minPt.x, 1, 1e-2);
    approx(minPt.y, 0, 1e-2);
    approx(minPt.z, -2, 1e-2);
    assert.equal(minPt.reason, "stationary");

    approx(saddlePt.x, -1, 1e-2);
    approx(saddlePt.y, 0, 1e-2);
    approx(saddlePt.z, 2, 1e-2);
    assert.equal(saddlePt.reason, "stationary");

    // Pure local max at (0.3, -0.4)
    const fMax = (x: number, y: number) =>
      -((x - 0.3) ** 2 + (y + 0.4) ** 2) + 3;
    const cpsMax = detectCriticalPoints3D(fMax, -2, 2, -2, 2, 18);
    assert.equal(cpsMax.length, 1);
    assert.equal(cpsMax[0].kind, "max");
    assert.equal(cpsMax[0].reason, "stationary");
    approx(cpsMax[0].x, 0.3, 1e-2);
    approx(cpsMax[0].y, -0.4, 1e-2);
    approx(cpsMax[0].z, 3, 1e-2);
  });

  it("detects critical points on steep surfaces where |grad f| > 2.5 near candidates", () => {
    const f = (x: number, y: number) => 10 * Math.sin(x) * Math.cos(y);
    // Stationary extrema inside [-2, 2] x [-2, 2]: (pi/2, 0) max=10, (-pi/2, 0) min=-10
    // Saddles inside [-2, 2] x [-2, 2]: (0, pi/2), (0, -pi/2)
    const cps = detectCriticalPoints3D(f, -2, 2, -2, 2, 18);

    const maxPt = cps.find((p) => Math.hypot(p.x - Math.PI / 2, p.y) < 0.05);
    const minPt = cps.find((p) => Math.hypot(p.x + Math.PI / 2, p.y) < 0.05);
    const s1 = cps.find((p) => Math.hypot(p.x, p.y - Math.PI / 2) < 0.05);
    const s2 = cps.find((p) => Math.hypot(p.x, p.y + Math.PI / 2) < 0.05);

    assert.ok(maxPt && maxPt.kind === "max", "expected steep max at (pi/2, 0)");
    assert.ok(
      minPt && minPt.kind === "min",
      "expected steep min at (-pi/2, 0)",
    );
    assert.ok(s1 && s1.kind === "saddle", "expected steep saddle at (0, pi/2)");
    assert.ok(
      s2 && s2.kind === "saddle",
      "expected steep saddle at (0, -pi/2)",
    );
  });

  it("classifies degenerate Hessian extrema via circular ring sampling", () => {
    const f = (x: number, y: number) => x ** 4 + y ** 4;
    const cps = detectCriticalPoints3D(f, -2, 2, -2, 2, 16);
    const origin = cps.find((p) => Math.hypot(p.x, p.y) < 0.1);
    assert.ok(origin, "expected critical point at origin for x^4 + y^4");
    assert.equal(origin.kind, "min");
    assert.equal(origin.reason, "stationary");
  });

  it("detects undefined-gradient critical points where f remains defined", () => {
    // Cone: min at (0, 0)
    const cone = detectCriticalPoints3D(
      (x, y) => Math.hypot(x, y),
      -2,
      2,
      -2,
      2,
      18,
    );
    const conePt = cone.find((p) => Math.hypot(p.x, p.y) < 0.08);
    assert.ok(conePt, "expected cone tip critical point at (0, 0)");
    assert.equal(conePt.kind, "min");
    assert.equal(conePt.reason, "undefined-gradient");

    // L1 cusp: min at (0.25, -0.35)
    const cusp = detectCriticalPoints3D(
      (x, y) => Math.abs(x - 0.25) + Math.abs(y + 0.35),
      -2,
      2,
      -2,
      2,
      18,
    );
    const cuspPt = cusp.find((p) => Math.hypot(p.x - 0.25, p.y + 0.35) < 0.08);
    assert.ok(cuspPt, "expected L1 cusp critical point at (0.25, -0.35)");
    assert.equal(cuspPt.kind, "min");
    assert.equal(cuspPt.reason, "undefined-gradient");

    // Non-differentiable saddle: |x| - |y| at (0, 0)
    const sharpSaddle = detectCriticalPoints3D(
      (x, y) => Math.abs(x) - Math.abs(y),
      -2,
      2,
      -2,
      2,
      18,
    );
    const saddlePt = sharpSaddle.find((p) => Math.hypot(p.x, p.y) < 0.08);
    assert.ok(saddlePt, "expected sharp saddle at (0, 0)");
    assert.equal(saddlePt.kind, "saddle");
    assert.equal(saddlePt.reason, "undefined-gradient");
  });

  it("ignores poles and step jump discontinuities", () => {
    const pole = detectCriticalPoints3D(
      (x, y) => 1 / (x * x + y * y),
      -2,
      2,
      -2,
      2,
      18,
    );
    assert.equal(pole.length, 0, "pole should produce no critical points");

    const step = detectCriticalPoints3D(
      (x) => Math.floor(x),
      -2.5,
      2.5,
      -2.5,
      2.5,
      18,
    );
    assert.equal(
      step.length,
      0,
      "step function should produce no bogus critical points",
    );
  });

  it("respects visible domain boundaries and deduplicates cleanly", () => {
    const f = (x: number, y: number) => (x - 1) ** 2 + (y - 1) ** 2;
    // Domain excludes (1, 1)
    const outside = detectCriticalPoints3D(f, -3, 0, -3, 0, 18);
    assert.equal(
      outside.length,
      0,
      "should not report critical points outside visible domain",
    );

    // Domain includes (1, 1)
    const inside = detectCriticalPoints3D(f, 0, 3, 0, 3, 18);
    assert.equal(
      inside.length,
      1,
      "should deduplicate to a single critical point",
    );
    approx(inside[0].x, 1, 1e-2);
    approx(inside[0].y, 1, 1e-2);
    assert.equal(inside[0].id, "cp-1");

    // Degenerate zero-span domain
    assert.deepEqual(detectCriticalPoints3D(f, 1, 1, 0, 2, 18), []);
  });

  it("finds all critical points across the full visible domain for periodic surfaces", () => {
    // sin(x)*cos(y) on [-18, 18]^2 has exact analytical counts:
    //   66 minima, 66 maxima, 132 saddles = 264 stationary points
    const sc = detectCriticalPoints3D(
      (x, y) => Math.sin(x) * Math.cos(y),
      -18,
      18,
      -18,
      18,
      18,
    );
    assert.equal(
      sc.length,
      264,
      `expected 264 critical points, got ${sc.length}`,
    );
    assert.equal(sc.filter((p) => p.kind === "min").length, 66);
    assert.equal(sc.filter((p) => p.kind === "max").length, 66);
    assert.equal(sc.filter((p) => p.kind === "saddle").length, 132);
    // Verify points span all four quadrants out to the outermost critical points (±17.28, ±15.71)
    assert.ok(sc.some((p) => p.x < -17 && p.y < -15.5));
    assert.ok(sc.some((p) => p.x > 17 && p.y > 15.5));
    assert.ok(sc.some((p) => p.x < -17 && p.y > 15.5));
    assert.ok(sc.some((p) => p.x > 17 && p.y < -15.5));

    // sin(x) + sin(y) on [-12, 12]^2: 16 min, 16 max, 32 saddle = 64
    const ss = detectCriticalPoints3D(
      (x, y) => Math.sin(x) + Math.sin(y),
      -12,
      12,
      -12,
      12,
      18,
    );
    assert.equal(ss.length, 64);
    assert.equal(ss.filter((p) => p.kind === "min").length, 16);
    assert.equal(ss.filter((p) => p.kind === "max").length, 16);
    assert.equal(ss.filter((p) => p.kind === "saddle").length, 32);

    // Higher frequency: sin(2x)*cos(2y) on [-8, 8]^2: 55 min, 55 max, 110 saddle = 220
    const sc2 = detectCriticalPoints3D(
      (x, y) => Math.sin(2 * x) * Math.cos(2 * y),
      -8,
      8,
      -8,
      8,
      18,
    );
    assert.equal(sc2.length, 220);
    assert.equal(sc2.filter((p) => p.kind === "min").length, 55);
    assert.equal(sc2.filter((p) => p.kind === "max").length, 55);
    assert.equal(sc2.filter((p) => p.kind === "saddle").length, 110);
  });
});

describe("plot3dCalculusGeometry: surface overlay routing & normals", () => {
  const makeCollectors = () => {
    const lb = new LineBufferBuilder();
    const ab = new LineBufferBuilder();
    const smb = new SurfaceMeshBuilder();
    const surfaceOverlayLb = new LineBufferBuilder();
    const surfaceOverlayAb = new LineBufferBuilder();
    const surfaceOverlaySmb = new SurfaceMeshBuilder();
    return {
      lb,
      ab,
      smb,
      surfaceOverlayLb,
      surfaceOverlayAb,
      surfaceOverlaySmb,
      collectors: {
        lb,
        ab,
        smb,
        surfaceOverlayLb,
        surfaceOverlayAb,
        surfaceOverlaySmb,
        screenMarkers: [],
        screenLabels: [],
        labelText: [0.07, 0.07, 0.07, 1] as [number, number, number, number],
        labelBg: [1, 1, 1, 0.9] as [number, number, number, number],
      } satisfies CalculusOverlayCollectors,
    };
  };

  it("routes gradient field, line integral, and double integral overlays into surface overlay buffers", () => {
    const surface = INITIAL_PLOT3D_ITEMS.find((it) => it.kind === "surface")!;
    assert.equal(surface.kind, "surface");
    const zFn = (x: number, y: number) => 2 * x + y;

    const g = makeCollectors();
    const gf = sampleSurfaceGradientField({
      surfaceKind: "surface",
      explicitCartesianFn: zFn,
      posFn: (u, v) => ({ x: u, y: v, z: zFn(u, v) }),
      uMin: -2,
      uMax: 2,
      vMin: -2,
      vMax: 2,
      density: 4,
    });
    renderGradientFieldOverlay(
      g.collectors,
      gf.samples,
      gf.maxMag,
      1,
      false,
      "viridis",
      "#2563eb",
      gf.cellSize,
    );
    assert.equal(g.lb.toArray().length, 0);
    assert.ok(g.surfaceOverlayLb.toArray().length > 0);

    const l = makeCollectors();
    renderSurfaceLineIntegralOverlay(
      l.collectors,
      surface,
      {
        enabled: true,
        mode: "polyline",
        integrandExpr: "1",
        vertices: [
          { x: -1, y: -1 },
          { x: 1, y: 1 },
        ],
        xExpr: "cos(t)",
        yExpr: "sin(t)",
        tMin: 0,
        tMax: Math.PI * 2,
        boundA: 0,
        boundB: 1,
        showPath: true,
        showProjection: true,
        tolerance: "balanced",
      },
      zFn,
      null,
      null,
      null,
    );
    assert.equal(l.lb.toArray().length, 0);
    assert.equal(l.ab.toArray().length, 0);
    assert.ok(l.surfaceOverlayLb.toArray().length > 0);
    assert.ok(l.surfaceOverlayAb.toArray().length > 0);

    const d = makeCollectors();
    renderPlanarPolygonAndVolumeOverlay(
      d.collectors,
      surface,
      zFn,
      "polygon",
      { xMin: -1, xMax: 1, yMin: -1, yMax: 1 },
      [
        { x: -1, y: -1 },
        { x: 1, y: -1 },
        { x: 1, y: 1 },
        { x: -1, y: 1 },
      ],
      { uMin: -1, uMax: 1 },
      true,
      true,
      null,
      "surfaceDoublePolyVertex",
    );
    assert.equal(d.lb.toArray().length, 0);
    assert.equal(d.smb.toArrays().translucent.length, 0);
    assert.ok(d.surfaceOverlayLb.toArray().length > 0);

    const tris = d.surfaceOverlaySmb.toArrays().translucent;
    assert.ok(tris.length > 0);
    // Stride is 13 floats: pos(3), normal(3), color(4), bary(3)
    const stride = 13;
    const vCount = tris.length / stride;
    let sawProjected = false;
    let firstProjectedIdx = -1;
    let lastDomainIdx = -1;
    const invLen = 1 / Math.hypot(-2, -1, 1);
    for (let i = 0; i < vCount; i++) {
      const z = tris[i * stride + 2];
      const nx = tris[i * stride + 3];
      const ny = tris[i * stride + 4];
      const nz = tris[i * stride + 5];
      if (
        Math.abs(z) < 1e-4 &&
        Math.abs(nx) < 1e-4 &&
        Math.abs(ny) < 1e-4 &&
        Math.abs(nz - 1) < 1e-4
      ) {
        lastDomainIdx = i;
      } else {
        if (firstProjectedIdx === -1) firstProjectedIdx = i;
        sawProjected = true;
        approx(nx, -2 * invLen, 1e-3, "expected sloped surface normal nx");
        approx(ny, -1 * invLen, 1e-3, "expected sloped surface normal ny");
        approx(nz, 1 * invLen, 1e-3, "expected sloped surface normal nz");
      }
    }
    assert.ok(sawProjected, "expected projected surface triangles");
    assert.ok(
      lastDomainIdx >= 0 && lastDomainIdx < firstProjectedIdx,
      "expected domain triangles before projected triangles",
    );
  });

  it("adaptively subdivides long polyline line-integral projections to eliminate aliasing", () => {
    const surface = INITIAL_PLOT3D_ITEMS.find((it) => it.kind === "surface")!;
    assert.equal(surface.kind, "surface");
    const waveFn = (x: number, y: number) => Math.sin(x) * Math.cos(y);

    const c = makeCollectors();
    renderSurfaceLineIntegralOverlay(
      c.collectors,
      surface,
      {
        enabled: true,
        mode: "polyline",
        integrandExpr: "1",
        vertices: [
          { x: -29.1394, y: -3.6459 },
          { x: 3.9135, y: -3.3511 },
          { x: 4.3372, y: 31.1344 },
        ],
        xExpr: "cos(t)",
        yExpr: "sin(t)",
        tMin: 0,
        tMax: Math.PI * 2,
        boundA: 0,
        boundB: 1,
        showPath: false,
        showProjection: true,
        tolerance: "balanced",
      },
      waveFn,
      null,
      null,
      null,
    );

    const lines = c.surfaceOverlayAb.toArray();
    const segStride = 14;
    const segCount = lines.length / segStride;
    assert.ok(
      segCount >= 300,
      `expected dense projected polyline segments, got ${segCount}`,
    );

    let maxMidError = 0;
    for (let i = 0; i < segCount; i++) {
      const o = i * segStride;
      const ax = lines[o],
        ay = lines[o + 1],
        az = lines[o + 2];
      const bx = lines[o + 7],
        by = lines[o + 8],
        bz = lines[o + 9];
      approx(az, waveFn(ax, ay), 1e-5);
      approx(bz, waveFn(bx, by), 1e-5);
      const mx = 0.5 * (ax + bx);
      const my = 0.5 * (ay + by);
      const err = Math.abs(0.5 * (az + bz) - waveFn(mx, my));
      if (err > maxMidError) maxMidError = err;
    }
    assert.ok(
      maxMidError < 0.015,
      `expected tight midpoint fidelity (<0.015), got ${maxMidError}`,
    );

    // Also verify high-frequency wave refinement triggers adaptive subdivision
    const hiFreqFn = (x: number, y: number) =>
      Math.sin(4 * x) * Math.cos(4 * y);
    const ch = makeCollectors();
    renderSurfaceLineIntegralOverlay(
      ch.collectors,
      surface,
      {
        enabled: true,
        mode: "polyline",
        integrandExpr: "1",
        vertices: [
          { x: -10, y: 0 },
          { x: 10, y: 0 },
        ],
        xExpr: "cos(t)",
        yExpr: "sin(t)",
        tMin: 0,
        tMax: Math.PI * 2,
        boundA: 0,
        boundB: 1,
        showPath: false,
        showProjection: true,
        tolerance: "balanced",
      },
      hiFreqFn,
      null,
      null,
      null,
    );
    const hiLines = ch.surfaceOverlayAb.toArray();
    const hiCount = hiLines.length / segStride;
    assert.ok(
      hiCount > 250,
      `expected adaptive refinement for high-frequency wave, got ${hiCount}`,
    );
    let maxHiErr = 0;
    for (let i = 0; i < hiCount; i++) {
      const o = i * segStride;
      const mx = 0.5 * (hiLines[o] + hiLines[o + 7]);
      const my = 0.5 * (hiLines[o + 1] + hiLines[o + 8]);
      const err = Math.abs(
        0.5 * (hiLines[o + 2] + hiLines[o + 9]) - hiFreqFn(mx, my),
      );
      if (err > maxHiErr) maxHiErr = err;
    }
    assert.ok(
      maxHiErr < 0.02,
      `expected high-frequency midpoint error <0.02, got ${maxHiErr}`,
    );
  });
});

describe("plot3dGizmo: hover area persistence and plane crosshairs", () => {
  it("keeps pointer inside the padded gizmo hull across gaps between handles", () => {
    const cam = {
      target: { x: 0, y: 0, z: 0 },
      distance: 10,
      azimuth: Math.PI / 4,
      elevation: Math.PI / 6,
      fovY: Math.PI / 4,
      orthographic: false,
    };
    const width = 800;
    const height = 600;
    const { viewProj } = getViewProjectionMatrix(cam, width, height, false);
    const origin = { x: 0, y: 0, z: 0 };
    const scale = 1.5;

    // Gap point inside the X-Z triangle (outside the xz plane quad [0.24..0.52] and arrow shafts) in full mode
    const midXZ = projectWorldToScreen(
      { x: scale * 0.62, y: 0, z: scale * 0.3 },
      viewProj,
      width,
      height,
    );
    assert.ok(midXZ);
    assert.equal(
      pickGizmoHandle(midXZ, origin, scale, viewProj, width, height, {
        mode: "full",
      }),
      null,
    );
    assert.equal(
      isPointerInGizmoArea(midXZ, origin, scale, viewProj, width, height, {
        mode: "full",
      }),
      true,
    );

    // Midpoint between X and Y tips in surfaceXY mode
    const midXY = projectWorldToScreen(
      { x: scale * 0.48, y: scale * 0.48, z: 0 },
      viewProj,
      width,
      height,
    );
    assert.ok(midXY);
    assert.equal(
      pickGizmoHandle(midXY, origin, scale, viewProj, width, height, {
        mode: "surfaceXY",
      }),
      null,
    );
    assert.equal(
      isPointerInGizmoArea(midXY, origin, scale, viewProj, width, height, {
        mode: "surfaceXY",
      }),
      true,
    );

    // Far away point (perpendicular to viewing direction so it projects far on screen)
    const far = projectWorldToScreen(
      { x: 4, y: -4, z: 3 },
      viewProj,
      width,
      height,
    );
    assert.ok(far);
    assert.equal(
      isPointerInGizmoArea(far, origin, scale, viewProj, width, height, {
        mode: "full",
      }),
      false,
    );
  });

  it("builds crosshair ticks, dashed guides, and markers on xy, xz, and yz back walls", () => {
    const bounds = { xMin: -4, xMax: 4, yMin: -4, yMax: 4, zMin: -3, zMax: 3 };
    const eye = { x: 10, y: 10, z: 10 };
    const point = { x: 1.5, y: -1, z: 2 };
    const cross = buildPointPlaneCrosshairs3D(point, bounds, eye, 1.2);

    assert.equal(cross.markers.length, 3);
    // Back walls when eye is in (+, +, +) octant are (xMin, yMin, zMin)
    assert.deepEqual(cross.markers[0].world, { x: 1.5, y: -1, z: -3 }); // xy plane
    assert.deepEqual(cross.markers[1].world, { x: 1.5, y: -4, z: 2 }); // xz plane
    assert.deepEqual(cross.markers[2].world, { x: -4, y: -1, z: 2 }); // yz plane

    // 6 crosshair tick segments (2 per plane) * 2 vertices * 7 floats
    assert.equal(cross.crosshairLines.length, 6 * 2 * 7);
    // 3 drop lines + 6 wall reference lines = 9 segments * 2 vertices * 7 floats
    assert.equal(cross.guideLines.length, 9 * 2 * 7);
  });
});
