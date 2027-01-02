import assert from "node:assert/strict"
import test from "node:test"
import {
  DEFAULT_AXIS_SCALE_CONFIG,
  DEFAULT_AXIS_SCALING_2D,
  DEFAULT_AXIS_SCALING_3D,
  axisDerivative,
  computeScaledAxisTicks,
  displayToMath,
  displayToMath2D,
  displayToMath3D,
  isAnyAxisNonlinear2D,
  isAnyAxisNonlinear3D,
  mapLineVertices3D,
  mapPickableTris3D,
  mapSurfaceVertices3D,
  mathBoundsToDisplayBounds3D,
  mathToDisplay,
  mathToDisplay2D,
  mathToDisplay3D,
  remapBounds3DForAxisChange,
  remapViewTransformForAxisChange,
  sanitizeAxisRangeForMode,
  transformDirection2D,
  transformDirection3D,
  validateAxisScaleConfig,
  type AxisScaleConfig,
  type AxisScaling2D,
  type AxisScaling3D,
} from "./axisScaling"
import {
  buildContourSegmentsWithRange,
  buildHeatmapTexture,
  sampleQuiverVectors,
  sampleRealFunction,
  screenToWorld,
  worldToScreen,
  zoomAtPoint,
} from "./mathEngine"
import { buildAxesAndGrid3D } from "./plot3dGeometry"
import { LIGHT_THEME_PALETTE, type ViewTransform } from "./types"

function cfg(partial: Partial<AxisScaleConfig>): AxisScaleConfig {
  return { ...DEFAULT_AXIS_SCALE_CONFIG, ...partial }
}

function approxEqual(actual: number, expected: number, tol = 1e-6, msg?: string) {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= tol,
    `${msg ?? "approxEqual failed"}: expected ${expected}, got ${actual} (tol=${tol})`,
  )
}

test("linear mode is identity for forward, inverse, and derivative", () => {
  const c = cfg({ mode: "linear" })
  for (const x of [-1e6, -3.5, 0, 1, 42.25, 1e6]) {
    approxEqual(mathToDisplay(x, c), x, 1e-9)
    approxEqual(displayToMath(x, c), x, 1e-9)
    approxEqual(axisDerivative(x, c), 1, 1e-9)
  }
  assert.equal(isAnyAxisNonlinear2D(DEFAULT_AXIS_SCALING_2D), false)
  assert.equal(isAnyAxisNonlinear3D(DEFAULT_AXIS_SCALING_3D), false)
})

test("logarithmic mode supports base 10, base 2, base e, and custom bases", () => {
  for (const base of [10, 2, Math.E, 3]) {
    const c = cfg({ mode: "log", base })
    assert.equal(validateAxisScaleConfig(c), null)
    for (const x of [1e-12, 0.01, 0.5, 1, base, base * base, 1e9]) {
      const u = mathToDisplay(x, c)
      approxEqual(u, Math.log(x) / Math.log(base), 1e-8)
      const inv = displayToMath(u, c)
      assert.ok(Math.abs(inv - x) / Math.max(1e-12, x) < 1e-7)
      const d = axisDerivative(x, c)
      assert.ok(Math.abs(d - 1 / (x * Math.log(base))) / Math.max(1e-12, d) < 1e-7)
    }
    // Invalid domain <= 0 must return NaN
    assert.ok(Number.isNaN(mathToDisplay(0, c)))
    assert.ok(Number.isNaN(mathToDisplay(-5, c)))
    assert.ok(Number.isNaN(axisDerivative(0, c)))
    assert.ok(Number.isNaN(axisDerivative(-2, c)))
  }

  assert.notEqual(validateAxisScaleConfig(cfg({ mode: "log", base: 1 })), null)
  assert.notEqual(validateAxisScaleConfig(cfg({ mode: "log", base: -2 })), null)
  assert.notEqual(validateAxisScaleConfig(cfg({ mode: "log", base: 0 })), null)
})

test("symlog mode handles negatives, zero crossings, and C1 continuity at ±linthresh", () => {
  const lt = 2
  const c = cfg({ mode: "symlog", base: 10, linthresh: lt })
  for (const x of [-1e6, -100, -lt, -0.5, 0, 0.5, lt, 100, 1e6]) {
    const u = mathToDisplay(x, c)
    assert.ok(Number.isFinite(u))
    const inv = displayToMath(u, c)
    assert.ok(Math.abs(inv - x) <= Math.max(1e-6, Math.abs(x) * 1e-7))
  }
  // Odd symmetry
  approxEqual(mathToDisplay(-25, c), -mathToDisplay(25, c), 1e-9)
  approxEqual(mathToDisplay(0, c), 0, 1e-12)

  // C1 derivative continuity at x = +linthresh and x = -linthresh
  const eps = 1e-7
  const dLeft = axisDerivative(lt - eps, c)
  const dRight = axisDerivative(lt + eps, c)
  approxEqual(dLeft, dRight, 1e-4, "symlog derivative continuity at +linthresh")
  approxEqual(axisDerivative(-lt - eps, c), axisDerivative(-lt + eps, c), 1e-4, "symlog derivative continuity at -linthresh")
})

test("asinh mode is smooth near zero and log-like for large magnitudes", () => {
  const c = cfg({ mode: "asinh", asinhScale: 2 })
  for (const x of [-1e6, -50, -2, -0.1, 0, 0.1, 2, 50, 1e6]) {
    const u = mathToDisplay(x, c)
    const inv = displayToMath(u, c)
    assert.ok(Math.abs(inv - x) <= Math.max(1e-6, Math.abs(x) * 1e-7))
  }
  approxEqual(mathToDisplay(0, c), 0, 1e-12)
  approxEqual(mathToDisplay(-15, c), -mathToDisplay(15, c), 1e-9)
  // Near zero: slope ~ 1/s
  approxEqual(axisDerivative(0, c), 0.5, 1e-6)
  // Far from zero: slope ~ 1 / |x|
  const far = 1e4
  approxEqual(axisDerivative(far, c) * far, 1, 1e-4)
})

test("signed power mode preserves negatives and handles p=0.5, 2, 3 safely", () => {
  for (const p of [0.5, 2, 3]) {
    const c = cfg({ mode: "power", exponent: p })
    for (const x of [-100, -4, -1, 0, 1, 4, 100]) {
      const u = mathToDisplay(x, c)
      assert.equal(Math.sign(u), Math.sign(x))
      const inv = displayToMath(u, c)
      approxEqual(inv, x, Math.max(1e-6, Math.abs(x) * 1e-6))
    }
    const d0 = axisDerivative(0, c)
    assert.ok(Number.isFinite(d0) && d0 >= 0, `power derivative finite at 0 for p=${p}`)
  }
})

test("sanitizeAxisRangeForMode auto-shifts non-positive log ranges to positive decade range", () => {
  const log10 = cfg({ mode: "log", base: 10 })
  const res = sanitizeAxisRangeForMode(-10, 10, log10, "X")
  assert.equal(res.shifted, true)
  assert.ok(res.min > 0 && res.max > res.min)
  assert.ok(res.notice && res.notice.length > 0)

  const ok = sanitizeAxisRangeForMode(1, 100, log10, "X")
  assert.equal(ok.shifted, false)
  approxEqual(ok.min, 1, 1e-9)
  approxEqual(ok.max, 100, 1e-9)

  const b3 = remapBounds3DForAxisChange(
    { xMin: -5, xMax: 5, yMin: -5, yMax: 5, zMin: -5, zMax: 5 },
    {
      x: log10,
      y: cfg({ mode: "linear" }),
      z: cfg({ mode: "symlog", base: 10, linthresh: 1 }),
      jacobianVectors: true,
    },
  )
  assert.deepEqual(b3.shiftedAxes, ["x"])
  assert.ok(b3.bounds.xMin > 0)
  approxEqual(b3.bounds.yMin, -5)
  approxEqual(b3.bounds.zMin, -5)
})

test("mixed-axis 2D & 3D transforms round-trip accurately", () => {
  const s2: AxisScaling2D = {
    x: cfg({ mode: "log", base: 10 }),
    y: cfg({ mode: "symlog", base: 10, linthresh: 1 }),
    jacobianVectors: true,
  }
  const d2 = mathToDisplay2D(100, -10, s2)
  const m2 = displayToMath2D(d2.x, d2.y, s2)
  approxEqual(m2.x, 100, 1e-6)
  approxEqual(m2.y, -10, 1e-6)

  const s3: AxisScaling3D = {
    x: cfg({ mode: "log", base: 10 }),
    y: cfg({ mode: "linear" }),
    z: cfg({ mode: "symlog", base: 10, linthresh: 1 }),
    jacobianVectors: true,
  }
  const p = { x: 10, y: -3.5, z: -25 }
  const d3 = mathToDisplay3D(p, s3)
  const m3 = displayToMath3D(d3, s3)
  approxEqual(m3.x, p.x, 1e-6)
  approxEqual(m3.y, p.y, 1e-6)
  approxEqual(m3.z, p.z, 1e-6)

  const db = mathBoundsToDisplayBounds3D(
    { xMin: 1, xMax: 100, yMin: -4, yMax: 4, zMin: -10, zMax: 10 },
    s3,
  )
  approxEqual(db.xMin, 0, 1e-9)
  approxEqual(db.xMax, 2, 1e-9)
  approxEqual(db.yMin, -4, 1e-9)
  approxEqual(db.zMax, mathToDisplay(10, s3.z), 1e-9)
})

test("transformDirection2D and 3D respect jacobianVectors toggle", () => {
  const s2Jac: AxisScaling2D = {
    x: cfg({ mode: "log", base: 10 }),
    y: cfg({ mode: "linear" }),
    jacobianVectors: true,
  }
  const s2Dir: AxisScaling2D = { ...s2Jac, jacobianVectors: false }

  const vJac = transformDirection2D(10, 0, 10, 1, s2Jac)
  // d(log10 x)/dx at x=10 is 1/(10*ln(10)) -> 10 * d = 1/ln(10)
  approxEqual(vJac.dx, 1 / Math.LN10, 1e-7)
  approxEqual(vJac.dy, 1, 1e-7)

  const vDir = transformDirection2D(10, 0, 10, 1, s2Dir)
  // Direct endpoint: log10(20) - log10(10) = log10(2)
  approxEqual(vDir.dx, Math.log10(2), 1e-7)
  approxEqual(vDir.dy, 1, 1e-7)

  const s3Jac: AxisScaling3D = {
    x: cfg({ mode: "log", base: 10 }),
    y: cfg({ mode: "linear" }),
    z: cfg({ mode: "power", exponent: 2 }),
    jacobianVectors: true,
  }
  const v3 = transformDirection3D(
    { x: 10, y: 0, z: 2 },
    { x: 10, y: 1, z: 1 },
    s3Jac,
  )
  assert.equal(v3.valid, true)
  approxEqual(v3.dir.x, 1 / Math.LN10, 1e-7)
  approxEqual(v3.dir.y, 1, 1e-7)
  approxEqual(v3.dir.z, 4, 1e-7) // d(z^2)/dz at z=2 is 4
})

test("computeScaledAxisTicks emits decades and minor subdivisions for log and zero for symlog/asinh/power", () => {
  const log10 = cfg({ mode: "log", base: 10 })
  const logTicks = computeScaledAxisTicks(0, 3, 600, log10, 70)
  const majorLog = logTicks.filter((t) => t.major).map((t) => t.mathValue)
  assert.ok(majorLog.includes(1) && majorLog.includes(10) && majorLog.includes(100) && majorLog.includes(1000))
  const minorLog = logTicks.filter((t) => !t.major)
  assert.ok(minorLog.length >= 16, "expected 2..9 minor log subdivisions across decades")

  const symlog = cfg({ mode: "symlog", base: 10, linthresh: 1 })
  const symTicks = computeScaledAxisTicks(-3, 3, 600, symlog, 70)
  assert.ok(symTicks.some((t) => t.major && Math.abs(t.mathValue) < 1e-9), "symlog should include 0")

  const asinh = cfg({ mode: "asinh", asinhScale: 1 })
  const asinhTicks = computeScaledAxisTicks(-4, 4, 600, asinh, 70)
  assert.ok(asinhTicks.some((t) => t.major && Math.abs(t.mathValue) < 1e-9), "asinh should include 0")

  const power = cfg({ mode: "power", exponent: 2 })
  const powerTicks = computeScaledAxisTicks(-100, 100, 600, power, 70)
  assert.ok(powerTicks.some((t) => t.major && Math.abs(t.mathValue) < 1e-9), "power should include 0")
})

test("zoomAtPoint and remapViewTransformForAxisChange pin math coordinate under cursor", () => {
  const scaling: AxisScaling2D = {
    x: cfg({ mode: "log", base: 10 }),
    y: cfg({ mode: "asinh", asinhScale: 1 }),
    jacobianVectors: true,
  }
  const t: ViewTransform = {
    scaleX: 120,
    scaleY: 80,
    offsetX: 100,
    offsetY: 300,
    axisScaling: scaling,
  }
  const sx = 340
  const sy = 180
  const before = screenToWorld(sx, sy, t)
  const zoomed = zoomAtPoint(t, sx, sy, 2)
  const after = screenToWorld(sx, sy, zoomed)
  assert.equal(zoomed.axisScaling, scaling)
  approxEqual(after.x, before.x, 1e-6)
  approxEqual(after.y, before.y, 1e-6)

  const roundTrip = worldToScreen(before.x, before.y, t)
  approxEqual(roundTrip.x, sx, 1e-6)
  approxEqual(roundTrip.y, sy, 1e-6)

  const linearT: ViewTransform = { scaleX: 50, scaleY: 50, offsetX: 400, offsetY: 300 }
  const remapped = remapViewTransformForAxisChange(
    linearT,
    800,
    600,
    DEFAULT_AXIS_SCALING_2D,
    scaling,
  )
  assert.ok(remapped.shiftedAxes.includes("x"))
  const left = screenToWorld(0, 300, remapped.transform)
  assert.ok(Number.isFinite(left.x) && left.x > 0)
})

test("sampleRealFunction splits cleanly on log axis domain boundaries and preserves math evaluation", () => {
  const scaling: AxisScaling2D = {
    x: cfg({ mode: "log", base: 10 }),
    y: cfg({ mode: "linear" }),
    jacobianVectors: true,
  }
  const t: ViewTransform = {
    scaleX: 150,
    scaleY: 60,
    offsetX: 200,
    offsetY: 300,
    axisScaling: scaling,
  }
  const evalX = (x: number) => Math.log10(x)
  const segs = sampleRealFunction(evalX, t, 800, 600, [0, 0, 1, 1])
  assert.ok(segs.length > 50)
  for (const s of segs) {
    assert.ok(
      Number.isFinite(s.x1) && Number.isFinite(s.y1) && Number.isFinite(s.x2) && Number.isFinite(s.y2),
    )
    // Check mathematical accuracy: on log10 X vs linear Y, y = log10(x) is a straight line
    const w1 = screenToWorld(s.x1, s.y1, t)
    approxEqual(w1.y, Math.log10(w1.x), 1e-2)
  }
})

test("buildHeatmapTexture, buildContourSegmentsWithRange, and sampleQuiverVectors work under nonlinear axes", () => {
  const scaling: AxisScaling2D = {
    x: cfg({ mode: "log", base: 10 }),
    y: cfg({ mode: "symlog", base: 10, linthresh: 1 }),
    jacobianVectors: true,
  }
  const fn = (x: number, y: number) => Math.log10(Math.max(1e-6, x)) + y * 0.1
  const hm = buildHeatmapTexture(
    fn,
    { xMin: 1, xMax: 100, yMin: -10, yMax: 10 },
    32,
    24,
    "viridis",
    0.8,
    undefined,
    scaling,
  )
  assert.equal(hm.data.length, 32 * 24 * 4)
  assert.ok(Number.isFinite(hm.min) && Number.isFinite(hm.max) && hm.max > hm.min)

  const t: ViewTransform = {
    scaleX: 200,
    scaleY: 80,
    offsetX: 100,
    offsetY: 250,
    axisScaling: scaling,
  }
  const cnt = buildContourSegmentsWithRange(fn, t, 600, 400, 6, [0, 0, 0, 1])
  assert.ok(cnt !== null && cnt.segments.length > 0)

  const qv = sampleQuiverVectors(
    (x, _y) => x,
    (_x, y) => y,
    t,
    600,
    400,
    10,
  )
  assert.ok(qv !== null && qv.vectors.length > 0)
  for (const v of qv.vectors) {
    assert.ok(Number.isFinite(v.sx) && Number.isFinite(v.sy) && Number.isFinite(v.dx) && Number.isFinite(v.dy))
  }
})

test("3D buffer mappers drop invalid log vertices/segments and transform normals via inverse Jacobian", () => {
  const s3: AxisScaling3D = {
    x: cfg({ mode: "log", base: 10 }),
    y: cfg({ mode: "linear" }),
    z: cfg({ mode: "linear" }),
    jacobianVectors: true,
  }
  // 2 triangles: first valid (x > 0), second has x = 0 (invalid in log)
  const surf = new Float32Array([
    // tri 1 (valid)
    1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0,
    10, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0,
    10, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1,
    // tri 2 (invalid x=0)
    0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0,
    10, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0,
    10, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1,
  ])
  const mappedSurf = mapSurfaceVertices3D(surf, s3)
  assert.equal(mappedSurf.length, 39, "should keep only the valid triangle")
  approxEqual(mappedSurf[0], 0, 1e-9) // log10(1) = 0
  approxEqual(mappedSurf[13], 1, 1e-9) // log10(10) = 1

  const lines = new Float32Array([
    1, 0, 0, 1, 1, 1, 1,
    100, 2, 3, 1, 1, 1, 1,
    -1, 0, 0, 1, 1, 1, 1,
    10, 0, 0, 1, 1, 1, 1,
  ])
  const mappedLines = mapLineVertices3D(lines, s3)
  assert.equal(mappedLines.length, 14, "should drop segment with negative log x")
  approxEqual(mappedLines[0], 0, 1e-9)
  approxEqual(mappedLines[7], 2, 1e-9)

  const pick = mapPickableTris3D(
    new Float32Array([1, 0, 0, 10, 0, 0, 10, 1, 0, -2, 0, 0, 10, 0, 0, 10, 1, 0]),
    new Float32Array([1, 2, 3, 0, 4, 5, 6, 0]),
    s3,
  )
  assert.equal(pick.tris.length, 9)
  assert.equal(pick.meta.length, 4)

  const axes = buildAxesAndGrid3D(
    { xMin: 1, xMax: 1000, yMin: -5, yMax: 5, zMin: -10, zMax: 10 },
    "cartesian",
    "border",
    "rad",
    LIGHT_THEME_PALETTE,
    { x: 10, y: 10, z: 10 },
    s3,
  )
  assert.ok(axes.gridLines.length > 0)
  assert.ok(axes.axisLines.length > 0)
  assert.ok(axes.labels.some((l) => l.text === "10" || l.text === "100"))
})
