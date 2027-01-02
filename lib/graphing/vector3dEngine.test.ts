import assert from "node:assert/strict"
import test from "node:test"
import { LineBufferBuilder, SurfaceMeshBuilder } from "./plot3dGeometry"
import { DEFAULT_BOUNDS_3D, type Plot3DSceneData } from "./plot3dTypes"
import { LIGHT_THEME_PALETTE } from "./types"
import {
  applyMatrix3x3,
  arith3RefId,
  buildVector3DSceneGeometry,
  computeMatrix3x3FromPreset,
  fromVector3DSpherical,
  getSelectableVector3DRefs,
  isZeroVector3D,
  makeDefaultVector3DArithmeticOp,
  makeDefaultVector3DItem,
  makeDefaultVector3DMatrixTransform,
  matrix3x3Det,
  matrix3x3Rank,
  resolveVector3DSystem,
  vec3RefId,
  vector3DMagnitude,
  vector3DSpherical,
  wouldCreateVector3DCycle,
} from "./vector3dEngine"

function approx(actual: number, expected: number, eps = 1e-6, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    msg ?? `expected ${actual} ≈ ${expected} (|diff|=${Math.abs(actual - expected)})`,
  )
}

test("magnitude, zero check, and spherical round-trip", () => {
  assert.equal(isZeroVector3D(0, 0, 0), true)
  assert.equal(isZeroVector3D(1, 0, 0), false)
  approx(vector3DMagnitude(3, 4, 12), 13)

  const sp0 = vector3DSpherical(0, 0, 0)
  assert.equal(sp0.azimuthRad, null)
  assert.equal(sp0.elevationRad, null)

  const src = { x: 2.3, y: -1.7, z: 3.1 }
  const mag = vector3DMagnitude(src.x, src.y, src.z)
  const { azimuthRad, elevationRad } = vector3DSpherical(src.x, src.y, src.z)
  assert.ok(azimuthRad !== null && elevationRad !== null)
  const round = fromVector3DSpherical(mag, azimuthRad, elevationRad)
  approx(round.x, src.x)
  approx(round.y, src.y)
  approx(round.z, src.z)
})

test("addsub, dot, projection, and cross product DAG chaining", () => {
  const u = { ...makeDefaultVector3DItem("u", 0), name: "u", vx: 1, vy: 0, vz: 0 }
  const v = { ...makeDefaultVector3DItem("v", 1), name: "v", vx: 0, vy: 2, vz: 0 }

  const addOp = makeDefaultVector3DArithmeticOp("op-add", "addsub", vec3RefId("u"), vec3RefId("v"), 0)
  const dotOp = makeDefaultVector3DArithmeticOp("op-dot", "dot", vec3RefId("u"), vec3RefId("v"), 1)
  const crossOp = makeDefaultVector3DArithmeticOp("op-cross", "cross", vec3RefId("u"), vec3RefId("v"), 2)

  // Chain cross product (0,0,2) into addsub with u (1,0,0) -> (1,0,2)
  const chainAdd = {
    ...makeDefaultVector3DArithmeticOp("op-chain", "addsub", vec3RefId("u"), arith3RefId("op-cross"), 3),
    label: "u+c",
  }

  // Transform the cross product by scaling Z by 3 -> (0,0,6)
  const tx = {
    ...makeDefaultVector3DMatrixTransform("tx-1", arith3RefId("op-cross"), 0),
    preset: "scale" as const,
    ...computeMatrix3x3FromPreset("scale", {
      rotationAxis: "z",
      axisX: 0, axisY: 0, axisZ: 1,
      angleRad: 0,
      scaleX: 1, scaleY: 1, scaleZ: 3,
      shearXY: 0, shearXZ: 0, shearYZ: 0,
      reflectionPlane: "xy",
      projectionPlane: "xy",
    }),
  }

  u.arithmetic = [addOp, dotOp, crossOp, chainAdd]
  u.transformations = [tx]

  const sys = resolveVector3DSystem([u, v])

  const rAdd = sys.arithmetic.get("op-add")!
  approx(rAdd.sumVx, 1)
  approx(rAdd.sumVy, 2)
  approx(rAdd.sumVz, 0)
  approx(rAdd.sumMagnitude, Math.hypot(1, 2))

  const rDot = sys.arithmetic.get("op-dot")!
  approx(rDot.dot!, 0)
  approx(rDot.angleBetweenRad!, Math.PI / 2)
  approx(rDot.projScalar!, 0)

  const rCross = sys.arithmetic.get("op-cross")!
  approx(rCross.crossVx!, 0)
  approx(rCross.crossVy!, 0)
  approx(rCross.crossVz!, 2)
  approx(rCross.crossArea!, 2)
  assert.equal(rCross.crossDegenerate, false)

  const rChain = sys.arithmetic.get("op-chain")!
  approx(rChain.sumVx, 1)
  approx(rChain.sumVy, 0)
  approx(rChain.sumVz, 2)

  const rTx = sys.transforms.get("tx-1")!
  assert.equal(rTx.rank, 3)
  approx(rTx.det, 3)
  approx(rTx.targets[0].transformedVx, 0)
  approx(rTx.targets[0].transformedVy, 0)
  approx(rTx.targets[0].transformedVz, 6)
})

test("cycle detection blocks self-referential arithmetic", () => {
  const u = makeDefaultVector3DItem("u", 0)
  const opA = {
    ...makeDefaultVector3DArithmeticOp("a", "addsub", arith3RefId("b"), vec3RefId("u"), 0),
    label: "A",
  }
  const opB = {
    ...makeDefaultVector3DArithmeticOp("b", "cross", arith3RefId("a"), vec3RefId("u"), 1),
    label: "B",
  }
  u.arithmetic = [opA, opB]
  const sys = resolveVector3DSystem([u])
  assert.equal(wouldCreateVector3DCycle(arith3RefId("b"), arith3RefId("a"), sys.dependencies), true)
  assert.equal(sys.arithmetic.get("a")!.cyclic, true)
  assert.equal(sys.arithmetic.get("b")!.cyclic, true)

  const selectableForA = getSelectableVector3DRefs(sys, arith3RefId("a"))
  assert.equal(selectableForA.some((o) => o.refId === arith3RefId("b")), false)
})

test("3x3 matrix presets, determinants, and ranks", () => {
  const baseParams = {
    rotationAxis: "z" as const,
    axisX: 0, axisY: 0, axisZ: 1,
    angleRad: Math.PI / 2,
    scaleX: 2, scaleY: 3, scaleZ: 4,
    shearXY: 1, shearXZ: 0, shearYZ: 0,
    reflectionPlane: "xy" as const,
    projectionPlane: "xy" as const,
  }

  const rotZ = computeMatrix3x3FromPreset("rotation", baseParams)
  approx(matrix3x3Det(rotZ), 1)
  assert.equal(matrix3x3Rank(rotZ), 3)
  const pRot = applyMatrix3x3(rotZ, 1, 0, 2)
  approx(pRot.x, 0)
  approx(pRot.y, 1)
  approx(pRot.z, 2)

  const refl = computeMatrix3x3FromPreset("reflection", baseParams)
  approx(matrix3x3Det(refl), -1)
  assert.equal(matrix3x3Rank(refl), 3)

  const proj = computeMatrix3x3FromPreset("projection", baseParams)
  approx(matrix3x3Det(proj), 0)
  assert.equal(matrix3x3Rank(proj), 2)

  const zero = {
    m00: 0, m01: 0, m02: 0,
    m10: 0, m11: 0, m12: 0,
    m20: 0, m21: 0, m22: 0,
  }
  assert.equal(matrix3x3Rank(zero), 0)

  const rank1 = {
    m00: 1, m01: 2, m02: 3,
    m10: 2, m11: 4, m12: 6,
    m20: -1, m21: -2, m22: -3,
  }
  assert.equal(matrix3x3Rank(rank1), 1)
})

test("buildVector3DSceneGeometry emits finite clipped geometry", () => {
  const u = {
    ...makeDefaultVector3DItem("u", 0),
    vx: 2, vy: 1, vz: 1,
    showComponentsLabel: true,
    showMagnitudeLabel: true,
    components: {
      enabled: true,
      showArrows: true,
      showGuides: true,
      showLabels: true,
      projectToAxes: true,
      projectToXY: true,
    },
  }
  const v = { ...makeDefaultVector3DItem("v", 1), vx: -1, vy: 2, vz: 0.5 }
  u.arithmetic = [
    makeDefaultVector3DArithmeticOp("op-add", "addsub", vec3RefId("u"), vec3RefId("v"), 0),
    makeDefaultVector3DArithmeticOp("op-dot", "dot", vec3RefId("u"), vec3RefId("v"), 1),
    makeDefaultVector3DArithmeticOp("op-cross", "cross", vec3RefId("u"), vec3RefId("v"), 2),
  ]
  u.transformations = [
    { ...makeDefaultVector3DMatrixTransform("tx-1", vec3RefId("u"), 0), showBasis: true, showGrid: true },
  ]

  const sys = resolveVector3DSystem([u, v])
  const lb = new LineBufferBuilder()
  const smb = new SurfaceMeshBuilder()
  const screenMarkers: Plot3DSceneData["screenMarkers"] = []
  const screenLabels: Plot3DSceneData["screenLabels"] = []

  const res = buildVector3DSceneGeometry({
    vectors: [u, v],
    resolved: sys,
    bounds: DEFAULT_BOUNDS_3D,
    angleUnit: "deg",
    palette: LIGHT_THEME_PALETTE,
    lineBuilder: lb,
    surfaceBuilder: smb,
    screenMarkers,
    screenLabels,
    selectedHandle: { kind: "vector3dTip", itemId: "u" },
  })

  const lines = lb.toArray()
  const { translucent } = smb.toArrays()
  assert.ok(lines.length > 0, "expected line vertices")
  assert.ok(translucent.length > 0, "expected translucent vertices for dot sector / cross parallelogram")
  assert.equal(res.drewTranslucent, true)
  assert.ok(screenMarkers.length >= 4, "expected origin/tip markers")
  assert.ok(screenLabels.length >= 2, "expected vector labels")
  for (let i = 0; i < lines.length; i++) {
    assert.ok(Number.isFinite(lines[i]), `line vertex[${i}] not finite`)
  }
  for (let i = 0; i < translucent.length; i++) {
    assert.ok(Number.isFinite(translucent[i]), `translucent vertex[${i}] not finite`)
  }
})
