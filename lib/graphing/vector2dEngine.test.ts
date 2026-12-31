import assert from "node:assert/strict"
import test from "node:test"
import { LIGHT_THEME_PALETTE, type ViewTransform } from "./types"
import {
  arithRefId,
  buildVector2DScenePrimitives,
  computeMatrixFromPreset,
  getSelectableVectorRefs,
  hitTestVectorHandle,
  makeDefaultVector2DItem,
  makeDefaultVectorArithmeticOp,
  makeDefaultVectorMatrixTransform,
  matrixDeterminant,
  matrixRank,
  projectVector2DPrimitivesToScreen,
  resolveVectorSystem,
  txRefId,
  vecRefId,
  vectorAngleRad,
  vectorMagnitude,
} from "./vector2dEngine"

const near = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b} (diff=${Math.abs(a - b)})`)

test("defaults show arrow and name only with clean components and magnitudes", () => {
  const u = makeDefaultVector2DItem("u", 0)
  assert.equal(u.showCoords, false)
  assert.equal(u.showMagnitude, false)
  assert.equal(u.showDirection, false)
  assert.equal(u.components.enabled, false)
  near(vectorMagnitude(3, -4), 5)
  near(vectorAngleRad(0, -2)!, -Math.PI / 2)
  assert.equal(vectorAngleRad(0, 0), null)
})

test("free-vector add/sub handles multiple operands, negation, and translated origins", () => {
  const u = { ...makeDefaultVector2DItem("u", 0), originX: 2, originY: -1, vx: 3, vy: 1 }
  const v = { ...makeDefaultVector2DItem("v", 1), originX: -4, originY: 3, vx: 1, vy: 2 }
  const w = { ...makeDefaultVector2DItem("w", 2), originX: 0, originY: 0, vx: -2, vy: 4 }
  const op = makeDefaultVectorArithmeticOp("sum1", "addsub", vecRefId("u"), vecRefId("v"))
  op.operands = [
    { refId: vecRefId("u"), sign: 1 },
    { refId: vecRefId("v"), sign: -1 },
    { refId: vecRefId("w"), sign: 1 },
  ]
  op.resultOriginX = 1
  op.resultOriginY = -2
  u.arithmetic = [op]

  const sys = resolveVectorSystem([u, v, w])
  const res = sys.arithmetic.get("sum1")!
  // u - v + w = (3 - 1 - 2, 1 - 2 + 4) = (0, 3)
  near(res.sumVx, 0)
  near(res.sumVy, 3)
  near(res.sumMagnitude, 3)
  near(res.sumAngleRad!, Math.PI / 2)

  const outRef = sys.refs.get(arithRefId("sum1"))!
  near(outRef.originX, 1)
  near(outRef.originY, -2)
  near(outRef.vx, 0)
  near(outRef.vy, 3)
})

test("dot product computes scalar, angle, bidirectional projections, and zero-vector guard", () => {
  const a = { ...makeDefaultVector2DItem("a", 0), vx: 3, vy: 4 }
  const b = { ...makeDefaultVector2DItem("b", 1), vx: 2, vy: 0 }
  const z = { ...makeDefaultVector2DItem("z", 2), vx: 0, vy: 0 }

  const dotAB = makeDefaultVectorArithmeticOp("dotAB", "dot", vecRefId("a"), vecRefId("b"))
  dotAB.projectionDirection = "a-on-b"
  const dotBA = makeDefaultVectorArithmeticOp("dotBA", "dot", vecRefId("a"), vecRefId("b"))
  dotBA.projectionDirection = "b-on-a"
  const dotAZ = makeDefaultVectorArithmeticOp("dotAZ", "dot", vecRefId("a"), vecRefId("z"))
  a.arithmetic = [dotAB, dotBA, dotAZ]

  const sys = resolveVectorSystem([a, b, z])
  const rAB = sys.arithmetic.get("dotAB")!
  near(rAB.dot!, 6)
  near(rAB.angleBetweenRad!, Math.acos(6 / 10))
  near(rAB.projScalar!, 3)
  near(rAB.projVx!, 3)
  near(rAB.projVy!, 0)
  assert.equal(rAB.dotDegenerate, false)

  const rBA = sys.arithmetic.get("dotBA")!
  near(rBA.projScalar!, 6 / 5)
  near(rBA.projVx!, 6 * (3 / 25))
  near(rBA.projVy!, 6 * (4 / 25))

  const rAZ = sys.arithmetic.get("dotAZ")!
  assert.equal(rAZ.dotDegenerate, true)
  assert.equal(rAZ.angleBetweenRad, null)
  assert.equal(rAZ.projScalar, null)
  assert.ok(rAZ.dotNote)
})

test("wedge product computes signed bivector area and flags parallel, antiparallel, and zero cases", () => {
  const a = { ...makeDefaultVector2DItem("a", 0), vx: 3, vy: 1 }
  const b = { ...makeDefaultVector2DItem("b", 1), vx: 1, vy: 2 }
  const par = { ...makeDefaultVector2DItem("p", 2), vx: 6, vy: 2 }
  const anti = { ...makeDefaultVector2DItem("n", 3), vx: -6, vy: -2 }
  const z = { ...makeDefaultVector2DItem("z", 4), vx: 0, vy: 0 }

  const wPos = makeDefaultVectorArithmeticOp("wPos", "wedge", vecRefId("a"), vecRefId("b"))
  const wNeg = makeDefaultVectorArithmeticOp("wNeg", "wedge", vecRefId("b"), vecRefId("a"))
  const wPar = makeDefaultVectorArithmeticOp("wPar", "wedge", vecRefId("a"), vecRefId("p"))
  const wAnti = makeDefaultVectorArithmeticOp("wAnti", "wedge", vecRefId("a"), vecRefId("n"))
  const wZero = makeDefaultVectorArithmeticOp("wZero", "wedge", vecRefId("a"), vecRefId("z"))
  a.arithmetic = [wPos, wNeg, wPar, wAnti, wZero]

  const sys = resolveVectorSystem([a, b, par, anti, z])
  const pos = sys.arithmetic.get("wPos")!
  near(pos.bivector!, 5) // 3*2 - 1*1 = 5
  near(pos.absArea!, 5)
  assert.equal(pos.orientation, "positive")
  assert.equal(pos.wedgeDegenerate, false)

  const neg = sys.arithmetic.get("wNeg")!
  near(neg.bivector!, -5)
  assert.equal(neg.orientation, "negative")

  const pRes = sys.arithmetic.get("wPar")!
  assert.equal(pRes.wedgeDegenerate, true)
  assert.equal(pRes.orientation, "zero")
  assert.match(pRes.wedgeNote ?? "", /parallel/i)

  const aRes = sys.arithmetic.get("wAnti")!
  assert.equal(aRes.wedgeDegenerate, true)
  assert.match(aRes.wedgeNote ?? "", /antiparallel/i)

  const zRes = sys.arithmetic.get("wZero")!
  assert.equal(zRes.wedgeDegenerate, true)
  assert.match(zRes.wedgeNote ?? "", /zero/i)

  // Negative bivector emits hatched triangles (sign === -1) in shared geometry
  const prims = buildVector2DScenePrimitives({
    vectors: [a, b],
    resolved: resolveVectorSystem([a, { ...b }]),
    transform: { scaleX: 40, scaleY: 40, offsetX: 400, offsetY: 300 },
    bounds: { xMin: -10, xMax: 10, yMin: -7.5, yMax: 7.5 },
    theme: LIGHT_THEME_PALETTE,
    angleUnit: "deg",
  })
  assert.ok(prims.triangles.some((t) => t.sign === -1))
  assert.ok(prims.triangles.some((t) => t.sign === 1))
})

test("matrix presets, origin transform option, and singular matrix diagnostics work analytically", () => {
  // 90 deg rotation
  const rot = computeMatrixFromPreset("rotation", {
    angleRad: Math.PI / 2,
    scaleX: 1,
    scaleY: 1,
    shearX: 0,
    shearY: 0,
    reflectionAxis: "x",
    projectionAxis: "x",
  })
  near(rot.m00, 0)
  near(rot.m01, -1)
  near(rot.m10, 1)
  near(rot.m11, 0)

  // Reflection across y = x (theta = pi/4)
  const refl = computeMatrixFromPreset("reflection", {
    angleRad: Math.PI / 4,
    scaleX: 1,
    scaleY: 1,
    shearX: 0,
    shearY: 0,
    reflectionAxis: "line",
    projectionAxis: "x",
  })
  near(refl.m00, 0)
  near(refl.m01, 1)
  near(refl.m10, 1)
  near(refl.m11, 0)

  // Orthogonal projection onto x-axis is singular rank 1
  const projX = computeMatrixFromPreset("projection", {
    angleRad: 0,
    scaleX: 1,
    scaleY: 1,
    shearX: 0,
    shearY: 0,
    reflectionAxis: "x",
    projectionAxis: "x",
  })
  near(matrixDeterminant(projX.m00, projX.m01, projX.m10, projX.m11), 0)
  assert.equal(matrixRank(projX.m00, projX.m01, projX.m10, projX.m11), 1)
  assert.equal(matrixRank(0, 0, 0, 0), 0)

  // Origin transform off vs on
  const u = { ...makeDefaultVector2DItem("u", 0), originX: 2, originY: 1, vx: 3, vy: 4 }
  const txFixed = makeDefaultVectorMatrixTransform("tx1", vecRefId("u"))
  Object.assign(txFixed, rot, { transformOrigin: false })
  const txMove = makeDefaultVectorMatrixTransform("tx2", vecRefId("u"))
  Object.assign(txMove, rot, { transformOrigin: true })
  u.transformations = [txFixed, txMove]

  const sys = resolveVectorSystem([u])
  const r1 = sys.refs.get(txRefId("tx1", vecRefId("u")))!
  near(r1.originX, 2)
  near(r1.originY, 1)
  near(r1.vx, -4)
  near(r1.vy, 3)

  const r2 = sys.refs.get(txRefId("tx2", vecRefId("u")))!
  near(r2.originX, -1)
  near(r2.originY, 2)
  near(r2.vx, -4)
  near(r2.vy, 3)

  // Singular matrix note
  const txSing = makeDefaultVectorMatrixTransform("txS", vecRefId("u"))
  Object.assign(txSing, projX)
  u.transformations.push(txSing)
  const sys2 = resolveVectorSystem([u])
  assert.equal(sys2.transforms.get("txS")!.isSingular, true)
  assert.equal(sys2.transforms.get("txS")!.rank, 1)
  assert.match(sys2.transforms.get("txS")!.note ?? "", /singular/i)
})

test("chained DAG resolution works and rejects cycles cleanly", () => {
  const u = { ...makeDefaultVector2DItem("u", 0), vx: 2, vy: 0 }
  const v = { ...makeDefaultVector2DItem("v", 1), vx: 0, vy: 2 }

  // sum = u + v = (2, 2)
  const sumOp = makeDefaultVectorArithmeticOp("sum", "addsub", vecRefId("u"), vecRefId("v"))
  // tx = 90° rotation of sum -> (-2, 2)
  const rotTx = makeDefaultVectorMatrixTransform("rot", arithRefId("sum"))
  Object.assign(
    rotTx,
    computeMatrixFromPreset("rotation", {
      angleRad: Math.PI / 2,
      scaleX: 1,
      scaleY: 1,
      shearX: 0,
      shearY: 0,
      reflectionAxis: "x",
      projectionAxis: "x",
    }),
  )
  u.arithmetic = [sumOp]
  u.transformations = [rotTx]

  const sys = resolveVectorSystem([u, v])
  const chained = sys.refs.get(txRefId("rot", arithRefId("sum")))!
  near(chained.vx, -2)
  near(chained.vy, 2)

  // sum cannot depend on rot(sum) or itself
  const selectable = getSelectableVectorRefs(sys, arithRefId("sum")).map((o) => o.refId)
  assert.ok(selectable.includes(vecRefId("u")))
  assert.ok(selectable.includes(vecRefId("v")))
  assert.equal(selectable.includes(arithRefId("sum")), false)
  assert.equal(selectable.includes(txRefId("rot", arithRefId("sum"))), false)

  // Defensive cycle guard
  sumOp.operands = [
    { refId: vecRefId("u"), sign: 1 },
    { refId: txRefId("rot", arithRefId("sum")), sign: 1 },
  ]
  const cycSys = resolveVectorSystem([u, v])
  assert.equal(cycSys.arithmetic.get("sum")!.cyclic, true)
})

test("hitTestVectorHandle and screen projection remain exact under nonuniform axis scaling", () => {
  const u = { ...makeDefaultVector2DItem("u", 0), originX: 1, originY: -1, vx: 2, vy: 3 }
  const transform: ViewTransform = { scaleX: 80, scaleY: 20, offsetX: 300, offsetY: 250 }
  // Tip world = (3, 2) -> screen = (540, 210); Origin world = (1, -1) -> screen = (380, 270)
  const tipHit = hitTestVectorHandle(544, 213, [u], transform)
  assert.equal(tipHit?.vectorId, "u")
  assert.equal(tipHit?.part, "tip")

  const origHit = hitTestVectorHandle(377, 274, [u], transform)
  assert.equal(origHit?.vectorId, "u")
  assert.equal(origHit?.part, "origin")

  assert.equal(hitTestVectorHandle(100, 100, [u], transform), null)

  // World -> screen projection parity
  const sys = resolveVectorSystem([u])
  const wp = buildVector2DScenePrimitives({
    vectors: [u],
    resolved: sys,
    transform,
    bounds: { xMin: -5, xMax: 5, yMin: -10, yMax: 10 },
    theme: LIGHT_THEME_PALETTE,
    angleUnit: "rad",
  })
  const sp = projectVector2DPrimitivesToScreen(wp, transform)
  assert.equal(sp.strokes.length, wp.strokes.length)
  assert.equal(sp.markers.length, wp.markers.length)
  assert.equal(sp.labels.length, wp.labels.length)
  assert.ok(sp.markers.some((m) => Math.abs(m.cx - 540) < 1e-6 && Math.abs(m.cy - 210) < 1e-6))
  assert.ok(sp.markers.some((m) => Math.abs(m.cx - 380) < 1e-6 && Math.abs(m.cy - 270) < 1e-6))
})
