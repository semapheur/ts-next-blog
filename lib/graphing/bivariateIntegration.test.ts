import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  applyBivariateIntegrationHandleDrag,
  buildBivariateIntegrationOverlayGeometry,
  computeBivariateIntegrals,
  hitTestBivariateIntegrationHandle,
  makeDefaultBivariateIntegration,
  triangulatePolygon2D,
} from "./bivariateIntegration"

const approx = (actual: number, expected: number, tol: number, msg?: string) => {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    msg ?? `Expected ${actual} to be within ${tol} of ${expected} (diff=${Math.abs(actual - expected)})`,
  )
}

describe("bivariateIntegration: 2D scalar integration engine", () => {
  it("computes line, double, and surface integrals for f(x,y)", () => {
    const cfg = makeDefaultBivariateIntegration()
    // f(x, y) = 2x + 3y (linear plane: slope gradient = (2, 3), dS = sqrt(1 + 4 + 9) = sqrt(14) dA)
    const evalF = (x: number, y: number) => 2 * x + 3 * y

    cfg.lineIntegral = {
      ...cfg.lineIntegral,
      enabled: true,
      mode: "polyline",
      integrandExpr: "z",
      vertices: [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
      ],
      boundA: 0,
      boundB: 1,
    }
    // ∫_0^3 (2x) dx = 9
    const lineRes = computeBivariateIntegrals(evalF, cfg)
    assert.equal(lineRes.line?.valid, true)
    approx(lineRes.line!.value!, 9, 1e-4)

    // Parametric unit circle with integrand 1 -> circumference 2π
    cfg.lineIntegral = {
      ...cfg.lineIntegral,
      mode: "parametric",
      integrandExpr: "1",
      xExpr: "cos(t)",
      yExpr: "sin(t)",
      tMin: 0,
      tMax: Math.PI * 2,
      boundA: 0,
      boundB: 1,
    }
    const circleRes = computeBivariateIntegrals(evalF, cfg)
    assert.equal(circleRes.line?.valid, true)
    approx(circleRes.line!.value!, 2 * Math.PI, 1e-4)

    // Double integral on [0, 2] × [0, 3] with integrand x + y: ∫_0^2 ∫_0^3 (x + y) dy dx = 15
    cfg.lineIntegral.enabled = false
    cfg.doubleIntegral = {
      ...cfg.doubleIntegral,
      enabled: true,
      integrandExpr: "x + y",
      domainMode: "rectangle",
      xMin: 0,
      xMax: 2,
      yMin: 0,
      yMax: 3,
      tolerance: "high",
    }
    const dblRes = computeBivariateIntegrals(evalF, cfg)
    assert.equal(dblRes.double?.valid, true)
    approx(dblRes.double!.value!, 15, 1e-2)

    // Surface integral of z = 2x + 3y over [0, 2] × [0, 3] with integrand 1 -> area * sqrt(14) = 6 * sqrt(14)
    cfg.doubleIntegral.enabled = false
    cfg.surfaceIntegral = {
      ...cfg.surfaceIntegral,
      enabled: true,
      integrandExpr: "1",
      domainMode: "rectangle",
      uMin: 0,
      uMax: 2,
      vMin: 0,
      vMax: 3,
      tolerance: "balanced",
    }
    const surfRes = computeBivariateIntegrals(evalF, cfg)
    assert.equal(surfRes.surface?.valid, true)
    approx(surfRes.surface!.value!, 6 * Math.sqrt(14), 1e-2)
  })

  it("builds overlays, hit-tests handles, applies drags, and triangulates concave polygons", () => {
    const cfg = makeDefaultBivariateIntegration()
    cfg.lineIntegral.enabled = true
    cfg.doubleIntegral.enabled = true
    cfg.surfaceIntegral.enabled = true

    const ov = buildBivariateIntegrationOverlayGeometry("c1", cfg)
    assert.ok(ov)
    assert.ok(ov.line && ov.line.basePath.length >= 2)
    assert.ok(ov.double && ov.double.rectCorners.length === 4)
    assert.ok(ov.surface && ov.surface.rectCorners.length === 4)

    const idTransform = (x: number, y: number) => ({ x: x * 50 + 400, y: 300 - y * 50 })
    const bp = ov.line!.boundA!
    const sp = idTransform(bp.x, bp.y)
    const hit = hitTestBivariateIntegrationHandle([ov], idTransform, sp.x, sp.y, 12)
    assert.deepEqual(hit, { kind: "lineBound", itemId: "c1", bound: "a" })

    const draggedVert = applyBivariateIntegrationHandleDrag(
      cfg,
      { kind: "lineVertex", itemId: "c1", index: 0 },
      2.5,
      -1.25,
    )
    assert.deepEqual(draggedVert.lineIntegral.vertices[0], { x: 2.5, y: -1.25 })

    const draggedRect = applyBivariateIntegrationHandleDrag(
      cfg,
      { kind: "doubleRectCorner", itemId: "c1", corner: "maxMax" },
      4.5,
      3.5,
    )
    assert.equal(draggedRect.doubleIntegral.xMax, 4.5)
    assert.equal(draggedRect.doubleIntegral.yMax, 3.5)

    // Non-convex L-shaped polygon should triangulate into 4 triangles with positive total area 3
    const lPoly = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 2 },
      { x: 0, y: 2 },
    ]
    const tris = triangulatePolygon2D(lPoly)
    assert.equal(tris.length, 4)
    const totalArea = tris.reduce(
      (acc, [a, b, c]) => acc + 0.5 * Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)),
      0,
    )
    approx(totalArea, 3, 1e-9)
  })
})
