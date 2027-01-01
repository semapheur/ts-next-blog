import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  buildNonlinearSystemCurveSets,
  buildNonlinearSystemScenePrimitives,
  buildNonlinearSystemSolverKey,
  hitTestNonlinearSolution,
  makeDefaultNonlinearEquation,
  makeDefaultNonlinearSystemItem,
  projectNonlinearPrimitivesToScreen,
  solveNonlinearSystem,
  splitImplicitEquation,
} from "./nonlinearSystemEngine"
import { NonlinearSystemScheduler } from "./nonlinearSystemScheduler"
import type { ViewTransform, WorldBounds } from "./types"

const DEFAULT_BOUNDS: WorldBounds = {
  xMin: -4,
  xMax: 4,
  yMin: -4,
  yMax: 4,
}

describe("nonlinearSystemEngine", () => {
  it("uses confirmed defaults on newly created systems", () => {
    const sys = makeDefaultNonlinearSystemItem("sys-1", 0)
    assert.equal(sys.solver.domainMode, "viewport")
    assert.equal(sys.solver.autoSolve, true)
    assert.equal(sys.solver.includeNearMinima, false)
    assert.equal(sys.visualization.showSolutionMarkers, true)
    assert.equal(sys.visualization.showCoordinateLabels, false)
    assert.equal(sys.visualization.showSharedCurves, false)
    assert.equal(sys.visualization.showResidualHeatmap, false)
    assert.equal(sys.visualization.showResidualContours, false)
    assert.equal(sys.equations.length, 2)
  })

  it("normalizes implicit equations and validates malformed inputs", () => {
    assert.deepEqual(splitImplicitEquation("x^2 + y^2 = 4"), {
      lhs: "x^2 + y^2",
      rhs: "4",
      error: null,
    })
    assert.deepEqual(splitImplicitEquation("x^2 + y^2 - 4"), {
      lhs: "x^2 + y^2 - 4",
      rhs: null,
      error: null,
    })
    assert.ok(splitImplicitEquation("x = y = 1").error)
    assert.ok(splitImplicitEquation("x =").error)
    assert.ok(splitImplicitEquation("   ").error)
  })

  it("solves default circle-parabola system to high accuracy", () => {
    const sys = makeDefaultNonlinearSystemItem("sys-cp", 0)
    const res = solveNonlinearSystem(sys, DEFAULT_BOUNDS)
    assert.equal(res.systemClass, "determined")
    // x^2 = y + 1 => y^2 + y - 3 = 0 => y = (-1 + sqrt(13))/2 (the negative branch has x^2 < 0)
    const yPos = (-1 + Math.sqrt(13)) / 2
    const xPos = Math.sqrt(yPos + 1)
    assert.equal(res.solutions.length, 2)
    const sortedX = res.solutions.map((s) => s.x).sort((a, b) => a - b)
    assert.ok(Math.abs(sortedX[0] + xPos) < 1e-4)
    assert.ok(Math.abs(sortedX[1] - xPos) < 1e-4)
    for (const sol of res.solutions) {
      assert.ok(sol.maxAbsResidual <= sys.solver.residualTol)
      assert.ok(Math.abs(sol.y - yPos) < 1e-4)
      assert.equal(sol.classification, "isolated")
    }

    // 4-root variant: x^2 + y^2 = 4 and y = x^2 - 2.5
    const sys4 = makeDefaultNonlinearSystemItem("sys-cp4", 0)
    sys4.equations = [
      makeDefaultNonlinearEquation(0, "x^2 + y^2 = 4"),
      makeDefaultNonlinearEquation(1, "y = x^2 - 2.5"),
    ]
    const res4 = solveNonlinearSystem(sys4, DEFAULT_BOUNDS)
    assert.equal(res4.solutions.length, 4)
  })

  it("solves transcendental systems accurately", () => {
    const sys = makeDefaultNonlinearSystemItem("sys-tr", 0)
    sys.equations = [
      makeDefaultNonlinearEquation(0, "sin(x) = y"),
      makeDefaultNonlinearEquation(1, "x = y"),
    ]
    const res = solveNonlinearSystem(sys, {
      xMin: -3,
      xMax: 3,
      yMin: -3,
      yMax: 3,
    })
    assert.ok(res.solutions.some((s) => Math.hypot(s.x, s.y) < 1e-3))
  })

  it("handles tangential/singular intersections gracefully", () => {
    const sys = makeDefaultNonlinearSystemItem("sys-tan", 0)
    sys.equations = [
      makeDefaultNonlinearEquation(0, "y = x^2"),
      makeDefaultNonlinearEquation(1, "y = 0"),
    ]
    const res = solveNonlinearSystem(sys, DEFAULT_BOUNDS)
    assert.equal(res.solutions.length, 1)
    assert.ok(Math.hypot(res.solutions[0].x, res.solutions[0].y) < 1e-2)
    assert.ok(
      res.solutions[0].classification === "tangential" ||
        res.solutions[0].classification === "singular",
    )
  })

  it("reports zero exact solutions for inconsistent systems", () => {
    const sys = makeDefaultNonlinearSystemItem("sys-inc", 0)
    sys.equations = [
      makeDefaultNonlinearEquation(0, "x^2 + y^2 = 1"),
      makeDefaultNonlinearEquation(1, "x^2 + y^2 = 4"),
    ]
    const res = solveNonlinearSystem(sys, DEFAULT_BOUNDS)
    assert.equal(res.solutions.length, 0)
    assert.equal(res.diagnostics.coincidentCurveDetected, false)
  })

  it("detects coincident and shared continuous solution curves", () => {
    const sys = makeDefaultNonlinearSystemItem("sys-coinc", 0)
    sys.equations = [
      makeDefaultNonlinearEquation(0, "x^2 + y^2 = 1"),
      makeDefaultNonlinearEquation(1, "2*(x^2 + y^2) = 2"),
    ]
    const res = solveNonlinearSystem(sys, {
      xMin: -2,
      xMax: 2,
      yMin: -2,
      yMax: 2,
    })
    assert.equal(res.diagnostics.coincidentCurveDetected, true)
    assert.ok(res.continuousSegments.length > 20)
    assert.equal(res.solutions.length, 0)

    // Shared branch: x^2 - y^2 = 0 and x - y = 0 => y = x is continuous
    const sysBranch = makeDefaultNonlinearSystemItem("sys-branch", 0)
    sysBranch.equations = [
      makeDefaultNonlinearEquation(0, "x^2 - y^2 = 0"),
      makeDefaultNonlinearEquation(1, "x - y = 0"),
    ]
    const resBranch = solveNonlinearSystem(sysBranch, {
      xMin: -2,
      xMax: 2,
      yMin: -2,
      yMax: 2,
    })
    assert.equal(resBranch.diagnostics.coincidentCurveDetected, true)
    for (const s of resBranch.continuousSegments) {
      const mx = 0.5 * (s.x1 + s.x2)
      const my = 0.5 * (s.y1 + s.y2)
      assert.ok(Math.abs(mx - my) < 0.05)
    }
  })

  it("handles underdetermined and overdetermined systems (strict vs near-minima)", () => {
    const under = makeDefaultNonlinearSystemItem("sys-u", 0)
    under.equations = [makeDefaultNonlinearEquation(0, "x^2 + y^2 = 4")]
    const uRes = solveNonlinearSystem(under, DEFAULT_BOUNDS)
    assert.equal(uRes.systemClass, "underdetermined")
    assert.ok(uRes.continuousSegments.length > 20)

    // Consistent overdetermined system meeting at (1, 0)
    const overOk = makeDefaultNonlinearSystemItem("sys-ok", 0)
    overOk.equations = [
      makeDefaultNonlinearEquation(0, "x + y = 1"),
      makeDefaultNonlinearEquation(1, "x - y = 1"),
      makeDefaultNonlinearEquation(2, "x^2 + y^2 = 1"),
    ]
    const okRes = solveNonlinearSystem(overOk, DEFAULT_BOUNDS)
    assert.equal(okRes.systemClass, "overdetermined")
    assert.equal(okRes.solutions.length, 1)
    assert.ok(Math.hypot(okRes.solutions[0].x - 1, okRes.solutions[0].y) < 1e-4)

    // Inconsistent overdetermined system: strict returns 0, near-minima opt-in returns approx
    const overBad = makeDefaultNonlinearSystemItem("sys-bad", 0)
    overBad.equations = [
      makeDefaultNonlinearEquation(0, "y = 0"),
      makeDefaultNonlinearEquation(1, "y = 0.2"),
      makeDefaultNonlinearEquation(2, "x = 0"),
    ]
    const strictRes = solveNonlinearSystem(overBad, DEFAULT_BOUNDS)
    assert.equal(strictRes.solutions.length, 0)

    overBad.solver.includeNearMinima = true
    const approxRes = solveNonlinearSystem(overBad, DEFAULT_BOUNDS)
    assert.ok(approxRes.solutions.length >= 1)
    assert.equal(approxRes.solutions[0].classification, "near-minimum")
    assert.ok(Math.hypot(approxRes.solutions[0].x, approxRes.solutions[0].y - 0.1) < 0.05)
  })

  it("handles discontinuities and closely spaced solutions", () => {
    const disc = makeDefaultNonlinearSystemItem("sys-disc", 0)
    disc.equations = [
      makeDefaultNonlinearEquation(0, "y = 1/x"),
      makeDefaultNonlinearEquation(1, "y = x"),
    ]
    const dRes = solveNonlinearSystem(disc, DEFAULT_BOUNDS)
    assert.ok(dRes.solutions.some((s) => Math.hypot(s.x - 1, s.y - 1) < 1e-3))
    assert.ok(dRes.solutions.some((s) => Math.hypot(s.x + 1, s.y + 1) < 1e-3))
    assert.ok(dRes.unresolvedBoxes.length > 0)

    const close = makeDefaultNonlinearSystemItem("sys-close", 0)
    close.equations = [
      makeDefaultNonlinearEquation(0, "(x - 1)^2 + y^2 = 0.04"),
      makeDefaultNonlinearEquation(1, "y = 0"),
    ]
    const cRes = solveNonlinearSystem(close, {
      xMin: 0,
      xMax: 2,
      yMin: -1,
      yMax: 1,
    })
    assert.equal(cRes.solutions.length, 2)
    const xs = cRes.solutions.map((s) => s.x).sort((a, b) => a - b)
    assert.ok(Math.abs(xs[0] - 0.8) < 1e-3)
    assert.ok(Math.abs(xs[1] - 1.2) < 1e-3)
  })

  it("excludes visual styling from solver cache key and supports scheduler updates", async () => {
    const sys = makeDefaultNonlinearSystemItem("sys-cache", 0)
    const keyA = buildNonlinearSystemSolverKey(sys, DEFAULT_BOUNDS)
    const styled = {
      ...sys,
      color: "#dc2626",
      visualization: {
        ...sys.visualization,
        showCoordinateLabels: true,
        showResidualHeatmap: true,
        residualOpacity: 0.8,
        markerSize: 9,
      },
      equations: sys.equations.map((e) => ({
        ...e,
        color: "#000000",
        lineWidth: 4,
        lineStyle: "dashed" as const,
      })),
    }
    const keyB = buildNonlinearSystemSolverKey(styled, DEFAULT_BOUNDS)
    assert.equal(keyA, keyB)

    const scheduler = new NonlinearSystemScheduler({ disableWorkers: true })
    const observed: number[] = []
    scheduler.subscribe((map) => {
      const r = map.get(sys.id)
      if (r && r.status === "complete") observed.push(r.solutions.length)
    })
    scheduler.syncSystems([sys], DEFAULT_BOUNDS)
    await new Promise((r) => setTimeout(r, 25))
    assert.equal(observed[0], 2)

    // Restyle only: no additional solve dispatched
    const countBefore = observed.length
    scheduler.syncSystems([styled], DEFAULT_BOUNDS)
    await new Promise((r) => setTimeout(r, 25))
    assert.equal(observed.length, countBefore)
    scheduler.dispose()
  })

  it("hit-tests and projects solution markers consistently under nonuniform scaling", () => {
    const sys = makeDefaultNonlinearSystemItem("sys-proj", 0)
    const res = solveNonlinearSystem(sys, DEFAULT_BOUNDS)
    const map = new Map([[sys.id, res]])
    const transform: ViewTransform = {
      scaleX: 120,
      scaleY: 45,
      offsetX: 400,
      offsetY: 300,
    }
    const target = res.solutions[0]
    const sx = target.x * transform.scaleX + transform.offsetX
    const sy = -target.y * transform.scaleY + transform.offsetY
    const hit = hitTestNonlinearSolution(sx + 3, sy - 2, [sys], map, transform)
    assert.ok(hit)
    assert.equal(hit.solutionId, target.id)

    const curveSets = buildNonlinearSystemCurveSets(sys, DEFAULT_BOUNDS, undefined, 40, 30)
    const worldPrims = buildNonlinearSystemScenePrimitives(sys, res, curveSets, {
      hoveredSolutionId: target.id,
      pinnedSolutionId: target.id,
      labelBg: [1, 1, 1, 0.9],
      labelText: [0, 0, 0, 1],
      isDark: false,
    })
    const screenPrims = projectNonlinearPrimitivesToScreen(worldPrims, transform)
    assert.equal(screenPrims.markers.length, worldPrims.markers.length)
    assert.ok(screenPrims.markers.some((m) => Math.hypot(m.cx - sx, m.cy - sy) < 1e-6))
  })
})
