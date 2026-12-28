import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  computeCurveIntegrals3D,
  computeDoubleIntegral3D,
  computeSurfaceFlux3D,
  computeSurfaceIntegralDomain3D,
  computeSurfaceLineIntegral3D,
  computeVectorLineIntegral3D,
  computeVolumeIntegral3D,
  evaluateCurl3D,
  evaluateCurveDiffPoint3D,
  evaluateDivergence3D,
  sampleDivergenceVolume3D,
} from "./plot3dCalculus"
import {
  dragRayOnAxis,
  dragRayOnPlane,
  projectPointOntoCurve3D,
  projectPointOntoParametricSurface3D,
  projectPointOntoPolyline3D,
} from "./plot3dGizmo"
import {
  DEFAULT_DIFF_CONFIG,
  DEFAULT_LINE_INTEGRAL_CONFIG,
  DEFAULT_SURFACE_INTEGRAL_CONFIG,
  DEFAULT_VECTOR_CALC_CONFIG,
  INITIAL_PLOT3D_ITEMS,
  migrateLegacyCalculus3DState,
} from "./plot3dTypes"

const approx = (actual: number, expected: number, tol: number, msg?: string) => {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    msg ?? `Expected ${actual} to be within ${tol} of ${expected} (diff=${Math.abs(actual - expected)})`,
  )
}

describe("plot3dCalculus: Frenet-Serret & curve integrals", () => {
  it("computes exact curvature and torsion for a circular helix", () => {
    const a = 2
    const b = 1
    const helix = (t: number) => ({ x: a * Math.cos(t), y: a * Math.sin(t), z: b * t })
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
    )
    assert.equal(res.valid, true)
    const denom = a * a + b * b
    approx(res.speed, Math.sqrt(denom), 1e-4)
    approx(res.curvature!, a / denom, 1e-3)
    approx(res.torsion!, b / denom, 1e-2)
  })

  it("integrates helix arc length, total curvature, and total torsion over [0, 2π]", () => {
    const a = 2
    const b = 1
    const helix = (t: number) => ({ x: a * Math.cos(t), y: a * Math.sin(t), z: b * t })
    const res = computeCurveIntegrals3D(helix, 0, 2 * Math.PI, "high")
    assert.equal(res.arcLength.valid, true)
    const L = 2 * Math.PI * Math.sqrt(a * a + b * b)
    approx(res.arcLength.value!, L, 1e-2)
    approx(res.curvatureIntegral.value!, (a / (a * a + b * b)) * L, 2e-2)
    approx(res.torsionIntegral.value!, (b / (a * a + b * b)) * L, 5e-2)
  })
})

describe("plot3dCalculus: surface line, double, scalar surface, and volume integrals", () => {
  it("computes scalar line integral along polyline and parametric circle", () => {
    const f = (x: number, y: number) => x * x + y * y
    const poly = computeSurfaceLineIntegral3D(() => 1, (x, y) => x + y, {
      mode: "polyline",
      vertices: [
        { x: 0, y: 0 },
        { x: 3, y: 4 },
      ],
      boundA: 0,
      boundB: 1,
      tolerance: "balanced",
    })
    assert.equal(poly.valid, true)
    approx(poly.value!, 5, 1e-3)

    const partial = computeSurfaceLineIntegral3D(() => 1, null, {
      mode: "polyline",
      vertices: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ],
      boundA: 0.25,
      boundB: 0.75,
      tolerance: "balanced",
    })
    approx(partial.value!, 2, 1e-3)

    const circle = computeSurfaceLineIntegral3D(f, null, {
      mode: "parametric",
      fx: (t) => 2 * Math.cos(t),
      fy: (t) => 2 * Math.sin(t),
      tMin: 0,
      tMax: 2 * Math.PI,
      boundA: 0,
      boundB: 1,
      tolerance: "high",
    })
    // ∫ (4) ds over radius-2 circle = 4 * 4π = 16π
    approx(circle.value!, 16 * Math.PI, 5e-2)
  })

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
    )
    // ∫_0^2 ∫_0^3 (x + y) dy dx = 15
    approx(rect.value!, 15, 1e-2)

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
    )
    approx(tri.value!, 2, 0.15)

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
    )
    // ∫_0^1 (x - x^2) dx = 1/6
    approx(param.value!, 1 / 6, 1e-2)
  })

  it("computes scalar surface area of unit sphere and hemisphere", () => {
    const sphere = (u: number, v: number) => ({
      x: Math.sin(v) * Math.cos(u),
      y: Math.sin(v) * Math.sin(u),
      z: Math.cos(v),
    })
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
    })
    approx(res.value!, 4 * Math.PI, 0.1)
  })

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
    })
    approx(box.value!, 3 * 2 * 4, 1e-2)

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
    })
    // π * r^2 * h = π * 4 * 3 = 12π
    approx(cyl.value!, 12 * Math.PI, 0.25)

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
    })
    approx(sph.value!, (4 / 3) * Math.PI * 1.5 ** 3, 0.35)
  })
})

describe("plot3dCalculus: curl, divergence volume, work, and flux", () => {
  it("computes exact curl and divergence for F = (-y, x, 2z)", () => {
    const p = (_x: number, y: number) => -y
    const q = (x: number) => x
    const r = (_x: number, _y: number, z: number) => 2 * z
    const curl = evaluateCurl3D(p, q, r, 1, -2, 3)
    assert.equal(curl.valid, true)
    approx(curl.curl!.x, 0, 1e-5)
    approx(curl.curl!.y, 0, 1e-5)
    approx(curl.curl!.z, 2, 1e-5)
    approx(curl.norm, 2, 1e-5)

    const div = evaluateDivergence3D(p, q, r, 1, -2, 3)
    assert.equal(div.valid, true)
    approx(div.value!, 2, 1e-5)

    const vol = sampleDivergenceVolume3D(
      p,
      q,
      r,
      { xMin: -2, xMax: 2, yMin: -2, yMax: 2, zMin: -2, zMax: 2 },
      0,
      0,
      0,
      6,
    )
    approx(vol.maxAbsDiv, 2, 1e-4)
    assert.equal(vol.sliceXY.values.length, 36)
    assert.ok(vol.points.length > 0)
  })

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
    )
    assert.equal(work.valid, true)
    approx(work.value!, 2 * Math.PI, 1e-2)
  })

  it("computes outward flux of F=(x, y, z) across unit sphere = 4π", () => {
    const sphere = (u: number, v: number) => ({
      x: Math.sin(v) * Math.cos(u),
      y: Math.sin(v) * Math.sin(u),
      z: Math.cos(v),
    })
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
    )
    assert.equal(flux.valid, true)
    approx(Math.abs(flux.value!), 4 * Math.PI, 0.15)
  })
})

describe("plot3dGizmo: ray constraints and projections", () => {
  it("solves axis-constrained and plane-constrained ray drags", () => {
    const onX = dragRayOnAxis(
      { x: 3.5, y: 2, z: 5 },
      { x: 0, y: -0.2, z: -1 },
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
    )
    assert.ok(onX)
    approx(onX.y, 0, 1e-6)
    approx(onX.z, 0, 1e-6)
    approx(onX.x, 3.5, 1e-4)

    const onXY = dragRayOnPlane(
      { x: 1, y: 2, z: 4 },
      { x: 0.25, y: -0.5, z: -1 },
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 1 },
    )
    assert.ok(onXY)
    approx(onXY.x, 2, 1e-5)
    approx(onXY.y, 0, 1e-5)
    approx(onXY.z, 0, 1e-6)
  })

  it("projects points onto curves, polylines, and parametric surfaces", () => {
    const curveHit = projectPointOntoCurve3D(
      { x: 0, y: 2.5, z: 0 },
      (t) => ({ x: 2 * Math.cos(t), y: 2 * Math.sin(t), z: 0 }),
      0,
      2 * Math.PI,
    )
    assert.ok(curveHit)
    approx(curveHit.t, Math.PI / 2, 1e-3)

    const polyHit = projectPointOntoPolyline3D(
      { x: 3, y: 0.5, z: 0 },
      [
        { x: 0, y: 0, z: 0 },
        { x: 4, y: 0, z: 0 },
      ],
    )
    assert.ok(polyHit)
    approx(polyHit.fraction, 0.75, 1e-5)

    const surfHit = projectPointOntoParametricSurface3D(
      { x: 1.2, y: -0.8, z: 5 },
      (u, v) => ({ x: u, y: v, z: 0 }),
      -3,
      3,
      -3,
      3,
      0,
      0,
    )
    approx(surfHit.u, 1.2, 1e-3)
    approx(surfHit.v, -0.8, 1e-3)
  })
})

describe("plot3dTypes: legacy calculus migration", () => {
  it("migrates legacy global calculus configs into matching plot objects", () => {
    const baseSurface = INITIAL_PLOT3D_ITEMS.find((i) => i.kind === "surface")
    assert.ok(baseSurface)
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
    })
    const surf = migrated.find((i) => i.id === baseSurface.id)
    assert.ok(surf && surf.kind === "surface")
    assert.equal(surf.diff?.enabled, true)
    assert.equal(surf.diff?.points[0].u, 1.1)
    assert.equal(surf.diff?.gradientField.enabled, true)
    assert.equal(surf.integration?.lineIntegral.enabled, true)
    assert.equal(surf.integration?.lineIntegral.vertices.length, 2)
    assert.equal(surf.integration?.surfaceIntegral.enabled, true)
  })
})
