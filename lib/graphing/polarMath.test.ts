import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
  buildPolarSectorTriangles,
  cartesianToPolar,
  compilePolarFunction,
  computePolarDerivative,
  computePolarSectorArea,
  computePolarTicks,
  convertAngle,
  findClosestPolarSnapPoint,
  formatDualCoords,
  normalizeAngle,
  polarToCartesian,
  samplePolarCurve,
  unwrapAngleNear,
} from "./polarMath"
import { DARK_THEME_PALETTE, type ViewTransform } from "./types"

const VIEW: ViewTransform = {
  scaleX: 70,
  scaleY: 70,
  offsetX: 400,
  offsetY: 300,
}

describe("polar coordinate conversions & angle helpers", () => {
  it("converts Cartesian to polar and back in rad and deg", () => {
    const pRad = cartesianToPolar(0, 2, "rad")
    assert.ok(Math.abs(pRad.r - 2) < 1e-9)
    assert.ok(Math.abs(pRad.theta - Math.PI / 2) < 1e-9)

    const backRad = polarToCartesian(pRad.r, pRad.theta, "rad")
    assert.ok(Math.abs(backRad.x) < 1e-9)
    assert.ok(Math.abs(backRad.y - 2) < 1e-9)

    const pDeg = cartesianToPolar(-1, -1, "deg")
    assert.ok(Math.abs(pDeg.r - Math.SQRT2) < 1e-9)
    assert.ok(Math.abs(pDeg.theta - 225) < 1e-9)

    const backDeg = polarToCartesian(pDeg.r, pDeg.theta, "deg")
    assert.ok(Math.abs(backDeg.x + 1) < 1e-9)
    assert.ok(Math.abs(backDeg.y + 1) < 1e-9)
  })

  it("normalizes and unwraps angles smoothly across seam", () => {
    assert.ok(Math.abs(normalizeAngle(-Math.PI / 2, "rad") - 1.5 * Math.PI) < 1e-9)
    assert.ok(Math.abs(normalizeAngle(-30, "deg") - 330) < 1e-9)
    assert.ok(Math.abs(convertAngle(180, "deg", "rad") - Math.PI) < 1e-9)

    // Unwrapping 0.05 rad near 6.2 rad should stay above 2π instead of jumping down
    const unwrapped = unwrapAngleNear(0.05, 6.2, "rad")
    assert.ok(Math.abs(unwrapped - (Math.PI * 2 + 0.05)) < 1e-9)
    const unwrappedDeg = unwrapAngleNear(5, 355, "deg")
    assert.ok(Math.abs(unwrappedDeg - 365) < 1e-9)
  })

  it("formats dual (r, θ) · (x, y) callouts in rad and deg", () => {
    const radText = formatDualCoords(0, 2, "rad")
    assert.match(radText, /r=2/)
    assert.match(radText, /θ=1\.57/)
    assert.match(radText, /\(0, 2\)/)

    const degText = formatDualCoords(0, 2, "deg")
    assert.match(degText, /θ=90°/)
    assert.match(degText, /\(0, 2\)/)
  })
})

describe("compilePolarFunction", () => {
  it("accepts theta and θ and evaluates in radians", () => {
    const c1 = compilePolarFunction("2 * cos(3 * theta)")
    assert.equal(c1.ok, true)
    assert.ok(c1.evaluator)
    assert.ok(Math.abs(c1.evaluator(0) - 2) < 1e-9)
    assert.ok(Math.abs(c1.evaluator(Math.PI / 3) + 2) < 1e-9)

    const c2 = compilePolarFunction("1 + sin(θ)")
    assert.equal(c2.ok, true)
    assert.ok(c2.evaluator)
    assert.ok(Math.abs(c2.evaluator(Math.PI / 2) - 2) < 1e-9)
  })

  it("rejects unknown variables and malformed syntax", () => {
    const badVar = compilePolarFunction("2 * cos(x)")
    assert.equal(badVar.ok, false)
    assert.match(badVar.error ?? "", /Unknown symbol/)

    const badSyntax = compilePolarFunction("2 * cos(")
    assert.equal(badSyntax.ok, false)
  })
})

describe("samplePolarCurve", () => {
  it("samples rose curve smoothly and handles negative-r lobes", () => {
    const c = compilePolarFunction("2 * cos(3 * theta)")
    assert.ok(c.evaluator)
    const segs = samplePolarCurve(
      c.evaluator,
      0,
      Math.PI * 2,
      VIEW,
      800,
      600,
      [0.2, 0.4, 0.9, 1],
    )
    assert.ok(segs.length > 100)
    // Verify points lie inside circle of radius 2 * scaleX + margin
    for (const s of segs) {
      assert.ok(Number.isFinite(s.x1) && Number.isFinite(s.y1))
      assert.ok(Math.hypot(s.x1 - VIEW.offsetX, s.y1 - VIEW.offsetY) <= 145)
    }
  })

  it("clips polar asymptote r = sec(theta) cleanly without cross-pole spikes", () => {
    const c = compilePolarFunction("sec(theta)")
    assert.ok(c.evaluator)
    const segs = samplePolarCurve(
      c.evaluator,
      0,
      Math.PI * 2,
      VIEW,
      800,
      600,
      [0.2, 0.4, 0.9, 1],
    )
    assert.ok(segs.length > 20)
    // sec(theta) is the vertical line x = 1 (screen x = 400 + 70 = 470)
    for (const s of segs) {
      assert.ok(s.y1 >= -25 && s.y1 <= 625)
      assert.ok(s.y2 >= -25 && s.y2 <= 625)
      assert.ok(Math.abs(s.x1 - 470) < 2)
      assert.ok(Math.abs(s.x2 - 470) < 2)
    }
  })
})

describe("findClosestPolarSnapPoint", () => {
  it("snaps within pixel threshold and releases beyond threshold", () => {
    const c = compilePolarFunction("2")
    assert.ok(c.evaluator)
    const curves = [
      {
        id: "circle",
        color: "#2563eb",
        thetaMinRad: 0,
        thetaMaxRad: Math.PI * 2,
        fn: c.evaluator,
      },
    ]
    // Point near (2, 0) -> screen (540, 300)
    const hit = findClosestPolarSnapPoint(curves, 548, 302, "deg", VIEW, 20)
    assert.ok(hit)
    assert.equal(hit.functionId, "circle")
    assert.ok(Math.abs(hit.x - 2) < 0.05)
    assert.ok(Math.abs((hit.r ?? 0) - 2) < 0.05)

    // Far away -> null
    const miss = findClosestPolarSnapPoint(curves, 700, 100, "deg", VIEW, 20)
    assert.equal(miss, null)
  })
})

describe("computePolarDerivative", () => {
  it("computes exact circle tangent slopes including vertical tangent at θ = 0", () => {
    const circle = compilePolarFunction("2")
    assert.ok(circle.evaluator)

    // Vertical tangent at theta = 0
    const d0 = computePolarDerivative(circle.evaluator, 0, "rad")
    assert.equal(d0.differentiable, true)
    assert.equal(d0.vertical, true)
    assert.equal(d0.slope, null)

    // Horizontal tangent at theta = π/2
    const d90 = computePolarDerivative(circle.evaluator, 90, "deg")
    assert.equal(d90.differentiable, true)
    assert.equal(d90.vertical, false)
    assert.ok(Math.abs(d90.slope ?? 99) < 1e-6)

    // Slope -1 at theta = π/4
    const d45 = computePolarDerivative(circle.evaluator, Math.PI / 4, "rad")
    assert.equal(d45.differentiable, true)
    assert.ok(Math.abs((d45.slope ?? 0) + 1) < 1e-5)
  })

  it("flags cardioid cusp at r = 1 + cos(theta), θ = π", () => {
    const cardioid = compilePolarFunction("1 + cos(theta)")
    assert.ok(cardioid.evaluator)
    const cusp = computePolarDerivative(cardioid.evaluator, Math.PI, "rad")
    assert.equal(cusp.differentiable, false)
  })
})

describe("polar sector area & fan triangles", () => {
  it("matches exact area for circle (πR²) and cardioid (1.5πa²)", () => {
    const circle = compilePolarFunction("3")
    assert.ok(circle.evaluator)
    const areaCircle = computePolarSectorArea(circle.evaluator, 0, 360, "deg")
    assert.equal(areaCircle.valid, true)
    assert.ok(Math.abs((areaCircle.area ?? 0) - 9 * Math.PI) < 1e-4)

    const cardioid = compilePolarFunction("2 * (1 + cos(theta))")
    assert.ok(cardioid.evaluator)
    const areaCardioid = computePolarSectorArea(
      cardioid.evaluator,
      0,
      Math.PI * 2,
      "rad",
    )
    assert.equal(areaCardioid.valid, true)
    assert.ok(Math.abs((areaCardioid.area ?? 0) - 6 * Math.PI) < 1e-4)
  })

  it("flags poles in sector area integration (r = sec(theta) across π/2)", () => {
    const sec = compilePolarFunction("sec(theta)")
    assert.ok(sec.evaluator)
    const res = computePolarSectorArea(sec.evaluator, 0, Math.PI, "rad")
    assert.equal(res.valid, false)
    assert.ok(res.warning)
  })

  it("separates r >= 0 and r < 0 sector triangles and clips to viewport", () => {
    const rose = compilePolarFunction("2 * cos(3 * theta)")
    assert.ok(rose.evaluator)
    const tris = buildPolarSectorTriangles(
      rose.evaluator,
      0,
      Math.PI,
      "rad",
      VIEW,
      [0, 1, 0, 0.3],
      [1, 0, 0, 0.3],
      800,
      600,
    )
    assert.ok(tris.length > 0)
    assert.equal(tris.length % 3, 0)
    assert.ok(tris.some((v) => v.sign > 0))
    assert.ok(tris.some((v) => v.sign < 0))
    for (const v of tris) {
      assert.ok(v.x >= -25 && v.x <= 825)
      assert.ok(v.y >= -25 && v.y <= 625)
    }
  })
})

describe("computePolarTicks", () => {
  it("emits concentric radial labels and spoke labels in both rad and deg", () => {
    const radLabels = computePolarTicks(VIEW, 800, 600, "rad", DARK_THEME_PALETTE)
    assert.ok(radLabels.some((l) => l.text === "π/2"))
    assert.ok(radLabels.some((l) => l.text === "π"))
    assert.ok(radLabels.some((l) => l.text === "1"))

    const degLabels = computePolarTicks(VIEW, 800, 600, "deg", DARK_THEME_PALETTE)
    assert.ok(degLabels.some((l) => l.text === "90°"))
    assert.ok(degLabels.some((l) => l.text === "180°"))
  })
})
