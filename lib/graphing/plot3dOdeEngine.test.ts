import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  analyzeEquilibrium3D,
  computeEigenvalues3x3,
  computeOde3DFlowArrows,
  DEFAULT_ODE_SOLVER_SYSTEM,
  extractNullsurfaceMesh3D,
  findEquilibria3D,
  formatEigenvalueTriplet3D,
  integrateDynamicSystem3D,
} from "./plot3dOdeEngine"

const approx = (actual: number, expected: number, tol: number, msg?: string) => {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    msg ?? `Expected ${actual} to be within ${tol} of ${expected} (diff=${Math.abs(actual - expected)})`,
  )
}

describe("plot3dOdeEngine: integration & flow arrows", () => {
  const bounds = { xMin: -5, xMax: 5, yMin: -5, yMax: 5, zMin: -5, zMax: 5 }

  it("integrates a 3D damped spiral accurately with RK45 and RK4", () => {
    // x' = -0.2x - y, y' = x - 0.2y, z' = -0.5z
    const p = (x: number, y: number) => -0.2 * x - y
    const q = (x: number, y: number) => x - 0.2 * y
    const r = (_x: number, _y: number, z: number) => -0.5 * z

    const res45 = integrateDynamicSystem3D(
      p,
      q,
      r,
      2,
      0,
      3,
      { ...DEFAULT_ODE_SOLVER_SYSTEM, method: "rk45", direction: "forward", tMax: 4 },
      bounds,
    )
    assert.equal(res45.termination, "span")
    const end45 = res45.points[res45.points.length - 1]
    approx(end45.x, 2 * Math.exp(-0.2 * 4) * Math.cos(4), 1e-3)
    approx(end45.y, 2 * Math.exp(-0.2 * 4) * Math.sin(4), 1e-3)
    approx(end45.z, 3 * Math.exp(-0.5 * 4), 1e-3)

    const res4 = integrateDynamicSystem3D(
      p,
      q,
      r,
      2,
      0,
      3,
      { ...DEFAULT_ODE_SOLVER_SYSTEM, method: "rk4", fixedStep: 0.02, direction: "forward", tMax: 4 },
      bounds,
    )
    const end4 = res4.points[res4.points.length - 1]
    approx(end4.x, 2 * Math.exp(-0.2 * 4) * Math.cos(4), 1e-3)
    approx(end4.z, 3 * Math.exp(-0.5 * 4), 1e-3)

    const both = integrateDynamicSystem3D(
      p,
      q,
      r,
      1.5,
      0,
      1,
      { ...DEFAULT_ODE_SOLVER_SYSTEM, method: "rk45", direction: "both", tMax: 2 },
      bounds,
    )
    assert.ok(both.points[0].t < 0 && both.points[both.points.length - 1].t > 0)

    const arrows = computeOde3DFlowArrows(res45.points, bounds, 5)
    assert.ok(arrows.length >= 2 && arrows.length <= 5)
    for (const a of arrows) {
      approx(Math.hypot(a.direction.x, a.direction.y, a.direction.z), 1, 1e-5)
    }
  })

  it("handles singular initial conditions safely", () => {
    const res = integrateDynamicSystem3D(
      () => Number.NaN,
      () => 0,
      () => 0,
      0,
      0,
      0,
      DEFAULT_ODE_SOLVER_SYSTEM,
      bounds,
    )
    assert.equal(res.termination, "singularity")
    assert.equal(res.stepsTaken, 0)
  })
})

describe("plot3dOdeEngine: Marching Tetrahedra nullsurfaces", () => {
  it("extracts zero-level sphere and plane meshes with valid unit normals", () => {
    const bounds = { xMin: -3, xMax: 3, yMin: -3, yMax: 3, zMin: -3, zMax: 3 }
    const sphere = extractNullsurfaceMesh3D(
      (x, y, z) => x * x + y * y + z * z - 4,
      bounds,
      14,
      "#ef4444",
      0.25,
    )
    assert.ok(sphere.length > 0 && sphere.length % (3 * 13) === 0)
    // Verify vertices lie near r = 2 and normals are unit length
    const vCount = sphere.length / 13
    for (let i = 0; i < vCount; i += 7) {
      const o = i * 13
      const r = Math.hypot(sphere[o], sphere[o + 1], sphere[o + 2])
      approx(r, 2, 0.25)
      const nLen = Math.hypot(sphere[o + 3], sphere[o + 4], sphere[o + 5])
      approx(nLen, 1, 1e-3)
    }

    const plane = extractNullsurfaceMesh3D((_x, _y, z) => z, bounds, 10, "#3b82f6", 0.2)
    assert.ok(plane.length > 0)
    approx(plane[2], 0, 1e-12)
  })
})

describe("plot3dOdeEngine: 3x3 eigenvalues & equilibrium analysis", () => {
  it("computes exact real and complex-conjugate eigenvalues for 3x3 matrices", () => {
    const diag = computeEigenvalues3x3({
      j11: -3, j12: 0, j13: 0,
      j21: 0, j22: -1, j23: 0,
      j31: 0, j32: 0, j33: 2,
    })
    approx(diag.trace, -2, 1e-9)
    approx(diag.det, 6, 1e-9)
    approx(diag.eigenvalues[0].re, -3, 1e-6)
    approx(diag.eigenvalues[1].re, -1, 1e-6)
    approx(diag.eigenvalues[2].re, 2, 1e-6)

    const spiral = computeEigenvalues3x3({
      j11: -1, j12: -2, j13: 0,
      j21: 2, j22: -1, j23: 0,
      j31: 0, j32: 0, j33: -4,
    })
    approx(spiral.eigenvalues[0].re, -4, 1e-6)
    approx(spiral.eigenvalues[1].re, -1, 1e-6)
    approx(spiral.eigenvalues[1].im, 2, 1e-6)
    approx(spiral.eigenvalues[2].re, -1, 1e-6)
    approx(spiral.eigenvalues[2].im, -2, 1e-6)
  })

  it("classifies stable focus-node, unstable node, saddle-focus, and finds all 3 Lorenz equilibria", () => {
    const bounds = { xMin: -5, xMax: 5, yMin: -5, yMax: 5, zMin: -5, zMax: 5 }

    const stable = analyzeEquilibrium3D(
      (x, y) => -x - 2 * y,
      (x, y) => 2 * x - y,
      (_x, _y, z) => -3 * z,
      0, 0, 0,
    )
    assert.ok(stable)
    assert.equal(stable.category, "stable")
    assert.equal(stable.subtype, "Stable focus-node")
    assert.ok(formatEigenvalueTriplet3D(stable).includes("i"))

    const unstable = analyzeEquilibrium3D(
      (x) => 2 * x,
      (_x, y) => 3 * y,
      (_x, _y, z) => 4 * z,
      0, 0, 0,
    )
    assert.ok(unstable)
    assert.equal(unstable.category, "unstable")
    assert.equal(unstable.subtype, "Unstable node")

    const saddleFocus = analyzeEquilibrium3D(
      (x, y) => -x - 2 * y,
      (x, y) => 2 * x - y,
      (_x, _y, z) => 2 * z,
      0, 0, 0,
    )
    assert.ok(saddleFocus)
    assert.equal(saddleFocus.category, "saddle")
    assert.equal(saddleFocus.subtype, "Saddle-focus")

    // Scaled Lorenz (σ=10, ρ=28, β=8/3) in standard box (scale coords down by 10x)
    const sigma = 10
    const rho = 28
    const beta = 8 / 3
    const eqs = findEquilibria3D(
      (x, y) => sigma * (y - x),
      (x, y, z) => x * (rho - 10 * z) - y,
      (x, y, z) => 10 * x * y - beta * z,
      bounds,
      5,
    )
    assert.equal(eqs.length, 3, `expected 3 scaled Lorenz equilibria, got ${eqs.length}`)
    const origin = eqs.find((e) => Math.hypot(e.x, e.y, e.z) < 0.05)
    assert.ok(origin && origin.category === "saddle")
  })
})
