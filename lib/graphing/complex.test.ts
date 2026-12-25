import assert from "node:assert/strict"
import test from "node:test"
import { detectComplexFeatures } from "./complexAnalysis"
import {
  buildContourStrokesAndArrows,
  findContourEdgeInsertion,
  hitTestContour,
  insertContourVertex,
  integrateContour,
  isPointInsideClosedContour,
  normalizePolygonOrientation,
  removeContourVertex,
  reverseContour,
  translateContour,
} from "./complexContour"
import {
  cAbs,
  cAdd,
  cArg,
  cCos,
  cDiv,
  cExp,
  cLog,
  cMul,
  cPow,
  cSin,
  cSqrt,
  cSub,
  compileComplexExpression,
  evaluateCauchyRiemann,
  hslToSrgb,
  hsvToSrgb,
  oklchToSrgb,
} from "./complexEngine"
import {
  COMPLEX_UNIFORM_FLOATS,
  buildComplexGlslFragment,
  buildComplexWgslShader,
  packComplexUniforms,
} from "./complexShaders"
import {
  DEFAULT_COMPLEX_FEATURE_CONFIG,
  DEFAULT_COMPLEX_INTEGRATION_CONFIG,
  DEFAULT_COMPLEX_RENDER_CONFIG,
  type ComplexContourItem,
} from "./complexTypes"
import { DARK_THEME_PALETTE, type PlotSceneData } from "./types"

function assertNear(actual: number, expected: number, eps = 1e-6, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    msg ?? `expected ${actual} to be within ${eps} of ${expected}`,
  )
}

test("complex arithmetic & principal branch conventions", () => {
  const a = { re: 3, im: 4 }
  assertNear(cAbs(a), 5, 1e-12)
  assertNear(cArg({ re: -1, im: 0 }), Math.PI, 1e-12)
  assertNear(cArg({ re: 0, im: -2 }), -Math.PI / 2, 1e-12)

  // Overflow-safe Smith division
  const big = { re: 1e200, im: 1e200 }
  const d = cDiv(big, big)
  assertNear(d.re, 1, 1e-12)
  assertNear(d.im, 0, 1e-12)

  // sqrt(-1) = i, log(-1) = i*pi
  const sq = cSqrt({ re: -1, im: 0 })
  assertNear(sq.re, 0, 1e-12)
  assertNear(sq.im, 1, 1e-12)

  const lg = cLog({ re: -1, im: 0 })
  assertNear(lg.re, 0, 1e-12)
  assertNear(lg.im, Math.PI, 1e-12)

  // Euler identity e^(i*pi) + 1 = 0
  const eu = cAdd(cExp({ re: 0, im: Math.PI }), { re: 1, im: 0 })
  assertNear(eu.re, 0, 1e-12)
  assertNear(eu.im, 0, 1e-12)

  // sin^2(z) + cos^2(z) = 1
  const z = { re: 0.7, im: -1.1 }
  const id = cAdd(cPow(cSin(z), { re: 2, im: 0 }), cPow(cCos(z), { re: 2, im: 0 }))
  assertNear(id.re, 1, 1e-10)
  assertNear(id.im, 0, 1e-10)

  // (1 + i)^3 = -2 + 2i
  const p = cPow({ re: 1, im: 1 }, { re: 3, im: 0 })
  assertNear(p.re, -2, 1e-12)
  assertNear(p.im, 2, 1e-12)

  // 1/0 returns NaN
  const inf = cDiv({ re: 1, im: 0 }, { re: 0, im: 0 })
  assert.ok(Number.isNaN(inf.re) && Number.isNaN(inf.im))
  assert.ok(Number.isFinite(cSub(cMul(a, a), { re: -7, im: 24 }).re))
})

test("compileComplexExpression validates AST and emits WGSL/GLSL parity", () => {
  const rational = compileComplexExpression("(z^2 - 1) / (z^2 + 1)")
  assert.equal(rational.ok, true)
  assert.equal(rational.meta.usesNonHolomorphic, false)
  assert.equal(rational.meta.hasDivision, true)
  assert.ok(rational.wgslExpr.includes("c_div"))
  assert.ok(rational.glslExpr.includes("c_div"))
  assert.ok(rational.evaluator)
  const atZero = rational.evaluator({ re: 0, im: 0 })
  assertNear(atZero.re, -1, 1e-12)
  assertNear(atZero.im, 0, 1e-12)

  const imp = compileComplexExpression("2z + i")
  assert.equal(imp.ok, true)
  const vImp = imp.evaluator!({ re: 1, im: 2 })
  assertNear(vImp.re, 2, 1e-12)
  assertNear(vImp.im, 5, 1e-12)

  const consts = compileComplexExpression("exp(i * tau) + e - e + pi - pi + phi - phi")
  assert.equal(consts.ok, true)
  assertNear(consts.evaluator!({ re: 0, im: 0 }).re, 1, 1e-10)

  const branch = compileComplexExpression("sqrt(z^2 - 1)")
  assert.equal(branch.ok, true)
  assert.ok(branch.meta.branchSources.length > 0)

  const nonHolo = compileComplexExpression("conj(z) * z")
  assert.equal(nonHolo.ok, true)
  assert.equal(nonHolo.meta.usesNonHolomorphic, true)
  assert.ok(nonHolo.meta.nonHolomorphicOps.includes("conj"))

  const badSym = compileComplexExpression("foo(z) + bar")
  assert.equal(badSym.ok, false)
  assert.ok(badSym.error && badSym.error.length > 0)

  const badFn = compileComplexExpression("unsupportedFn(z)")
  assert.equal(badFn.ok, false)
  assert.ok(badFn.error?.includes("Unsupported"))
})

test("compileComplexExpression supports scoped dynamic parameters for CPU and WGSL/GLSL", () => {
  const withoutScope = compileComplexExpression("a * z + b")
  assert.equal(withoutScope.ok, false)
  assert.ok(withoutScope.error?.includes("Unknown symbol"))

  const withScope = compileComplexExpression("a * z + b", { a: 2, b: -1.5 })
  assert.equal(withScope.ok, true)
  assert.ok(withScope.evaluator)
  const val = withScope.evaluator({ re: 3, im: 4 })
  assertNear(val.re, 4.5, 1e-12)
  assertNear(val.im, 8, 1e-12)
  assert.ok(withScope.wgslExpr.includes("vec2f(2.0, 0.0)"))
  assert.ok(withScope.wgslExpr.includes("vec2f(-1.5, 0.0)"))
  assert.ok(withScope.glslExpr.includes("vec2(2.0, 0.0)"))
  assert.ok(withScope.glslExpr.includes("vec2(-1.5, 0.0)"))
  assert.ok(withScope.tex.includes("a"))
  assert.ok(withScope.tex.includes("b"))

  const wgsl2d = buildComplexWgslShader(withScope.wgslExpr)
  const glsl2d = buildComplexGlslFragment(withScope.glslExpr)
  assert.ok(wgsl2d.includes(withScope.wgslExpr))
  assert.ok(glsl2d.includes(withScope.glslExpr))
})

test("color conversions stay in [0,1]^3 and OKLCH holds perceptual lightness", () => {
  const relLum = (rgb: [number, number, number]) =>
    0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]

  const lums: number[] = []
  for (let i = 0; i < 12; i++) {
    const h = i / 12
    const ok = oklchToSrgb(0.72, 0.145, h * Math.PI * 2)
    const hsl = hslToSrgb(h, 0.85, 0.56)
    const hsv = hsvToSrgb(h, 0.88, 0.94)
    for (const c of [...ok, ...hsl, ...hsv]) {
      assert.ok(c >= 0 && c <= 1, `channel out of gamut: ${c}`)
    }
    lums.push(relLum(ok))
  }
  // Spread across OKLCH hue cycle should stay far tighter than raw HSV
  const okSpread = Math.max(...lums) - Math.min(...lums)
  assert.ok(okSpread < 0.25, `OKLCH luminance spread too wide: ${okSpread}`)
})

test("Cauchy-Riemann conformality distinguishes conformal, critical, and non-holomorphic", () => {
  const sq = compileComplexExpression("z^2").evaluator!
  const conf = evaluateCauchyRiemann(sq, { re: 1, im: 1 })
  assert.equal(conf.status, "conformal")
  assert.equal(conf.conformal, true)
  assertNear(conf.derivative!.re, 2, 1e-4)
  assertNear(conf.derivative!.im, 2, 1e-4)

  const crit = evaluateCauchyRiemann(sq, { re: 0, im: 0 })
  assert.equal(crit.status, "critical")
  assert.equal(crit.conformal, false)

  const conj = compileComplexExpression("conj(z)").evaluator!
  const nh = evaluateCauchyRiemann(conj, { re: 1, im: 0.5 })
  assert.equal(nh.status, "non-holomorphic")
  assert.equal(nh.conformal, false)

  const absFn = compileComplexExpression("abs(z)").evaluator!
  assert.equal(evaluateCauchyRiemann(absFn, { re: 1, im: 2 }).status, "non-holomorphic")
})

test("feature detection finds zeros, poles, critical points and is conservative on singularities", () => {
  const bounds = { xMin: -2.6, xMax: 2.6, yMin: -2.6, yMax: 2.6 }
  const cfg = {
    ...DEFAULT_COMPLEX_FEATURE_CONFIG,
    showZeros: true,
    showPoles: true,
    showCritical: true,
    showSingularities: true,
    gridResolution: 24,
  }

  // (z^2 - 1) / (z^2 + 1) -> zeros at ±1, simple poles at ±i
  const rat = compileComplexExpression("(z^2 - 1) / (z^2 + 1)")
  const ratFeatures = detectComplexFeatures(rat.evaluator!, bounds, cfg, rat.meta)
  const zeros = ratFeatures.filter((f) => f.kind === "zero")
  const poles = ratFeatures.filter((f) => f.kind === "pole")
  assert.ok(
    zeros.some((z) => cAbs(cSub(z.z, { re: 1, im: 0 })) < 0.05) &&
      zeros.some((z) => cAbs(cSub(z.z, { re: -1, im: 0 })) < 0.05),
    "expected zeros near ±1",
  )
  assert.ok(
    poles.some((p) => cAbs(cSub(p.z, { re: 0, im: 1 })) < 0.08 && p.order === 1) &&
      poles.some((p) => cAbs(cSub(p.z, { re: 0, im: -1 })) < 0.08 && p.order === 1),
    "expected simple poles near ±i",
  )

  // z^3 - 1 -> critical point at 0
  const cub = compileComplexExpression("z^3 - 1")
  const cubFeatures = detectComplexFeatures(cub.evaluator!, bounds, cfg, cub.meta)
  assert.ok(
    cubFeatures.some(
      (f) => f.kind === "critical" && cAbs(f.z) < 0.05,
    ),
    "expected critical point at origin for z^3 - 1",
  )

  // sin(z)/z -> removable singularity at 0, MUST NOT be classified as a pole
  const sinc = compileComplexExpression("sin(z) / z")
  const sincFeatures = detectComplexFeatures(
    sinc.evaluator!,
    { xMin: -2, xMax: 2, yMin: -2, yMax: 2 },
    cfg,
    sinc.meta,
  )
  assert.equal(
    sincFeatures.some((f) => f.kind === "pole" && cAbs(f.z) < 0.25),
    false,
    "removable singularity sin(z)/z at 0 must not be labeled a pole",
  )

  // exp(1/z) -> essential singularity at 0, MUST NOT be labeled a pole
  const ess = compileComplexExpression("exp(1/z)")
  const essFeatures = detectComplexFeatures(
    ess.evaluator!,
    { xMin: -1.5, xMax: 1.5, yMin: -1.5, yMax: 1.5 },
    cfg,
    ess.meta,
  )
  assert.equal(
    essFeatures.some((f) => f.kind === "pole" && cAbs(f.z) < 0.2),
    false,
    "essential singularity exp(1/z) at 0 must not be labeled a pole",
  )
})

test("contour integration matches Cauchy, residue, orientation, and singularity guards", () => {
  const cfg = DEFAULT_COMPLEX_INTEGRATION_CONFIG

  // ∮ 1/z dz = 2πi (CCW) and -2πi (CW)
  const invZ = compileComplexExpression("1 / z")
  const unitCcw: ComplexContourItem = {
    id: "c1",
    name: "Unit CCW",
    kind: "circle",
    vertices: [],
    center: { re: 0, im: 0 },
    radius: 1,
    orientation: "ccw",
    color: "#38bdf8",
    visible: true,
  }
  const rCcw = integrateContour(invZ.evaluator!, unitCcw, cfg, invZ.meta)
  assert.equal(rCcw.valid, true)
  assertNear(rCcw.value!.re, 0, 1e-4)
  assertNear(rCcw.value!.im, Math.PI * 2, 1e-4)
  assertNear(rCcw.windingNumber!, -1, 1e-3)

  const unitCw = reverseContour(unitCcw)
  const rCw = integrateContour(invZ.evaluator!, unitCw, cfg, invZ.meta)
  assert.equal(rCw.valid, true)
  assertNear(rCw.value!.re, 0, 1e-4)
  assertNear(rCw.value!.im, -Math.PI * 2, 1e-4)

  // Cauchy theorem: ∮ (z^2 - 1) dz = 0 on closed polygon
  const poly = compileComplexExpression("z^2 - 1")
  const sqPoly: ComplexContourItem = {
    id: "p1",
    name: "Square",
    kind: "polygon",
    vertices: [
      { re: -1, im: -1 },
      { re: 1, im: -1 },
      { re: 1, im: 1 },
      { re: -1, im: 1 },
    ],
    center: { re: 0, im: 0 },
    radius: 1,
    orientation: "ccw",
    color: "#f59e0b",
    visible: true,
  }
  const norm = normalizePolygonOrientation(sqPoly)
  assert.equal(isPointInsideClosedContour(norm, { re: 0, im: 0 }), true)
  const rPoly = integrateContour(poly.evaluator!, norm, cfg, poly.meta)
  assert.equal(rPoly.valid, true)
  assertNear(rPoly.value!.re, 0, 1e-5)
  assertNear(rPoly.value!.im, 0, 1e-5)

  // Open polyline: ∫_0^{1+i} z dz = (1+i)^2 / 2 = i
  const idFn = compileComplexExpression("z")
  const line: ComplexContourItem = {
    id: "l1",
    name: "Line",
    kind: "polyline",
    vertices: [
      { re: 0, im: 0 },
      { re: 1, im: 0.2 },
      { re: 1, im: 1 },
    ],
    center: { re: 0, im: 0 },
    radius: 1,
    orientation: "ccw",
    color: "#a78bfa",
    visible: true,
  }
  const rLine = integrateContour(idFn.evaluator!, line, cfg, idFn.meta)
  assert.equal(rLine.valid, true)
  assertNear(rLine.value!.re, 0, 1e-5)
  assertNear(rLine.value!.im, 1, 1e-5)

  // Contour passing directly through singularity z=0 of 1/z is flagged invalid
  const badCircle: ComplexContourItem = {
    ...unitCcw,
    id: "bad",
    center: { re: 1, im: 0 },
    radius: 1,
  }
  const rBad = integrateContour(invZ.evaluator!, badCircle, cfg, invZ.meta)
  assert.equal(rBad.valid, false)
  assert.equal(rBad.nearSingularity, true)
  assert.equal(rBad.value, null)

  // Residue comparison on (z^2-1)/(z^2+1) enclosing +i (Res = i) => 2πi * i = -2π
  const rat = compileComplexExpression("(z^2 - 1) / (z^2 + 1)")
  const aroundI: ComplexContourItem = {
    id: "ri",
    name: "Around +i",
    kind: "circle",
    vertices: [],
    center: { re: 0, im: 1 },
    radius: 0.5,
    orientation: "ccw",
    color: "#34d399",
    visible: true,
  }
  const rRes = integrateContour(rat.evaluator!, aroundI, cfg, rat.meta, [
    {
      id: "pole-i",
      kind: "pole",
      z: { re: 0, im: 1 },
      order: 1,
      confidence: "verified",
      valueAbs: Number.POSITIVE_INFINITY,
      windingNumber: -1,
      note: "simple pole",
    },
  ])
  assert.equal(rRes.valid, true)
  assertNear(rRes.value!.re, -Math.PI * 2, 1e-3)
  assertNear(rRes.value!.im, 0, 1e-3)
  assert.ok(rRes.residueEstimate !== null)
  assert.ok(rRes.residueComparisonError !== null && rRes.residueComparisonError < 1e-2)

  // Helper smoke checks: translate, hitTest, strokes & arrows
  const moved = translateContour(aroundI, { re: 1, im: 0 })
  assertNear(moved.center.re, 1, 1e-12)
  const tf = { scaleX: 100, scaleY: 100, offsetX: 400, offsetY: 300 }
  const hit = hitTestContour([unitCcw], 500, 300, tf, 14)
  assert.equal(hit?.kind, "radius")
  const strokes = buildContourStrokesAndArrows(unitCcw, tf, true)
  assert.ok(strokes.length > 50)

  // Reversing a polyline flips both its integral and arrow chevron direction
  const lineRev = reverseContour(line)
  const rLineRev = integrateContour(idFn.evaluator!, lineRev, cfg, idFn.meta)
  assert.equal(rLineRev.valid, true)
  assertNear(rLineRev.value!.re, 0, 1e-5)
  assertNear(rLineRev.value!.im, -1, 1e-5)
  const lineFwdStrokes = buildContourStrokesAndArrows(line, tf, true)
  const lineRevStrokes = buildContourStrokesAndArrows(lineRev, tf, true)
  // First segment has 1 body stroke + 2 chevron arms; chevron tail x shifts from left of tip to right of tip
  assert.ok(lineFwdStrokes[1].x2 < lineFwdStrokes[1].x1)
  // After reversing, the former last segment comes first and points back toward the start
  const revSegLastChevron = lineRevStrokes[lineRevStrokes.length - 1]
  assert.ok(revSegLastChevron.x2 > revSegLastChevron.x1)

  // Reversing a polygon flips its arrow chevron directions and integral sign
  const polyRev = reverseContour(norm)
  const rPolyRev = integrateContour(invZ.evaluator!, polyRev, cfg, invZ.meta)
  const rPolyFwd = integrateContour(invZ.evaluator!, norm, cfg, invZ.meta)
  assert.equal(rPolyFwd.valid, true)
  assert.equal(rPolyRev.valid, true)
  assertNear(rPolyFwd.value!.im, Math.PI * 2, 1e-4)
  assertNear(rPolyRev.value!.im, -Math.PI * 2, 1e-4)
  const polyFwdStrokes = buildContourStrokesAndArrows(norm, tf, true)
  const polyRevStrokes = buildContourStrokesAndArrows(polyRev, tf, true)
  // On the bottom edge (-1,-1) <-> (1,-1), forward chevron points right (x2 < x1), reversed points left (x2 > x1)
  assert.ok(polyFwdStrokes[1].x2 < polyFwdStrokes[1].x1)
  const revBottomArrow = polyRevStrokes.find(
    (s, idx) => idx % 3 === 1 && Math.abs(s.y1 - 400) < 1,
  )
  assert.ok(revBottomArrow && revBottomArrow.x2 > revBottomArrow.x1)
})

test("shader generators and uniform packer produce valid entry points", () => {
  const compiled = compileComplexExpression("(z^2 - 1) / (z^2 + 1)")
  const wgsl = buildComplexWgslShader(compiled.wgslExpr)
  const glsl = buildComplexGlslFragment(compiled.glslExpr)

  assert.ok(wgsl.includes("fn vs_main("))
  assert.ok(wgsl.includes("fn fs_main("))
  assert.ok(wgsl.includes("fn eval_f(z: vec2f) -> vec2f"))
  assert.ok(wgsl.includes(compiled.wgslExpr))
  assert.ok(wgsl.includes("chRing") && wgsl.includes("chRay"))

  assert.ok(glsl.includes("void main()"))
  assert.ok(glsl.includes("vec2 eval_f(vec2 z)"))
  assert.ok(glsl.includes(compiled.glslExpr))
  assert.ok(glsl.includes("chRing") && glsl.includes("chRay"))

  const mockScene: PlotSceneData = {
    transform: { scaleX: 90, scaleY: 90, offsetX: 400, offsetY: 300 },
    coordSystem: "complex",
    angleUnit: "rad",
    axisLayout: "cross",
    theme: DARK_THEME_PALETTE,
    showCrosshair: true,
    pointerScreen: { x: 420, y: 280 },
    pointerWorld: { x: 20 / 90, y: 20 / 90 },
    snapHit: null,
    heatmap: null,
    integralTriangles: [],
    strokes: [],
    markers: [],
    labels: [],
  }
  const packed = packComplexUniforms(
    mockScene,
    800,
    600,
    1,
    1,
    DEFAULT_COMPLEX_RENDER_CONFIG,
    false,
  )
  assert.equal(packed.length, COMPLEX_UNIFORM_FLOATS)
  assert.equal(packed[0], 800)
  assert.equal(packed[1], 600)
  assert.equal(packed[12], 0) // oklch
  assert.equal(packed[15], 2) // bands
})

test("contour vertex insertion and deletion helpers handle edges, closing edge, and minimum counts", () => {
  const tf = { scaleX: 100, scaleY: 100, offsetX: 400, offsetY: 300 }
  const poly: ComplexContourItem = {
    id: "poly",
    name: "Square",
    kind: "polygon",
    vertices: [
      { re: -1, im: -1 },
      { re: 1, im: -1 },
      { re: 1, im: 1 },
      { re: -1, im: 1 },
    ],
    center: { re: 0, im: 0 },
    radius: 1,
    orientation: "ccw",
    color: "#f59e0b",
    visible: true,
  }
  const line: ComplexContourItem = {
    id: "line",
    name: "Open",
    kind: "polyline",
    vertices: [
      { re: -1, im: 0 },
      { re: 1, im: 0 },
    ],
    center: { re: 0, im: 0 },
    radius: 1,
    orientation: "ccw",
    color: "#a78bfa",
    visible: true,
  }
  const circle: ComplexContourItem = {
    id: "circ",
    name: "Circle",
    kind: "circle",
    vertices: [],
    center: { re: 0, im: 0 },
    radius: 1,
    orientation: "ccw",
    color: "#38bdf8",
    visible: true,
  }

  // Click midpoint of polygon closing edge (-1, 1) -> (-1, -1) at screen (300, 300)
  const closeHit = findContourEdgeInsertion([poly, circle], 300, 300, tf, null, 14)
  assert.ok(closeHit)
  assert.equal(closeHit.contourId, "poly")
  assert.equal(closeHit.insertIndex, 4)
  assertNear(closeHit.point.re, -1, 1e-12)
  assertNear(closeHit.point.im, 0, 1e-12)

  const polyWithExtra = insertContourVertex(poly, closeHit.insertIndex, closeHit.point)
  assert.equal(polyWithExtra.vertices.length, 5)
  assertNear(polyWithExtra.vertices[4].re, -1, 1e-12)
  assertNear(polyWithExtra.vertices[4].im, 0, 1e-12)

  // Clicking directly on an existing vertex does NOT insert a duplicate
  const dupHit = findContourEdgeInsertion([poly], 300, 200, tf, null, 14)
  assert.equal(dupHit, null)

  // Clicking midpoint of open polyline at screen (400, 302) inserts at index 1
  const lineHit = findContourEdgeInsertion([line], 400, 302, tf, null, 14)
  assert.ok(lineHit)
  assert.equal(lineHit.contourId, "line")
  assert.equal(lineHit.insertIndex, 1)
  assertNear(lineHit.point.re, 0, 1e-12)
  assertNear(lineHit.point.im, 0, 1e-12)

  // Overlapping edges prefer the currently selected contour
  const dupLine: ComplexContourItem = { ...line, id: "line2", name: "Open 2" }
  const selHit = findContourEdgeInsertion([line, dupLine], 400, 300, tf, "line", 14)
  assert.equal(selHit?.contourId, "line")

  // Circles are unaffected by insert/remove helpers
  assert.equal(insertContourVertex(circle, 0, { re: 0, im: 0 }).vertices.length, 0)
  assert.equal(removeContourVertex(circle, 0), circle)

  // Polygon deletion removes down to 3 vertices and refuses to go below 3
  const p3 = removeContourVertex(poly, 1)
  assert.equal(p3.vertices.length, 3)
  assert.equal(removeContourVertex(p3, 0).vertices.length, 3)

  // Polyline deletion removes down to 2 vertices and refuses to go below 2
  const l3 = insertContourVertex(line, 1, { re: 0, im: 0.5 })
  assert.equal(l3.vertices.length, 3)
  const l2 = removeContourVertex(l3, 1)
  assert.equal(l2.vertices.length, 2)
  assert.equal(removeContourVertex(l2, 0).vertices.length, 2)
})
