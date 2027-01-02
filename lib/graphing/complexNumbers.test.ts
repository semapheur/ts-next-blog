import assert from "node:assert/strict"
import test from "node:test"
import {
  cAbs,
  cCos,
  cCosh,
  cIsFinite,
  cSin,
  cSinh,
  cTan,
  cTanh,
} from "./complexEngine"
import {
  buildComplexNumbers2DGeometry,
  buildComplexNumbers3DBaseGeometry,
} from "./complexNumberGeometry"
import {
  cAcosBranch,
  cAcoshBranch,
  cAsinBranch,
  cAsinhBranch,
  cAtanBranch,
  cAtanhBranch,
  cLogBranch,
  cNthRootBranch,
  complexFromPolar,
  complexToPolar,
  computeAllNthRoots,
  cPowBranch,
  cSqrtBranch,
  evaluateComplexExpressionWithEnv,
  evaluateComplexOperation,
  formatComplexExponential,
  makeNextComplexLabel,
  resolveAllComplexNumbers,
  sanitizeComplexLabel,
} from "./complexNumbers"
import {
  DEFAULT_COMPLEX_NUMBERS,
  DEFAULT_COMPLEX_NUMBERS_GUIDE_CONFIG,
  DEFAULT_COMPLEX_OPERATION_CONFIG,
  type Complex,
  type ComplexNumberObject,
} from "./complexTypes"
import { DEFAULT_BOUNDS_3D } from "./plot3dTypes"
import { LIGHT_THEME_PALETTE } from "./types"

function assertComplexClose(
  actual: Complex | null,
  expected: Complex,
  eps = 1e-6,
  msg?: string,
) {
  assert.ok(actual, msg ?? "expected non-null complex result")
  assert.ok(
    Math.abs(actual.re - expected.re) <= eps &&
      Math.abs(actual.im - expected.im) <= eps,
    `${msg ? `${msg}: ` : ""}got (${actual.re}, ${actual.im}), expected (${expected.re}, ${expected.im})`,
  )
}

test("polar and exponential conversions round-trip in rad and deg", () => {
  const zRad = complexFromPolar(2, Math.PI / 3, "rad")
  assertComplexClose(zRad, { re: 1, im: Math.sqrt(3) }, 1e-9)
  const pRad = complexToPolar(zRad, "rad")
  assert.ok(Math.abs(pRad.r - 2) < 1e-9)
  assert.ok(Math.abs(pRad.theta - Math.PI / 3) < 1e-9)

  const zDeg = complexFromPolar(4, -90, "deg")
  assertComplexClose(zDeg, { re: 0, im: -4 }, 1e-9)
  const pDeg = complexToPolar(zDeg, "deg")
  assert.ok(Math.abs(pDeg.r - 4) < 1e-9)
  assert.ok(Math.abs(pDeg.theta - -90) < 1e-9)

  const expStr = formatComplexExponential({ re: 0, im: 3 }, "deg", 3)
  assert.match(expStr, /3\.000 .*90\.00°i/)
})

test("label sanitization protects reserved math functions and generates unique IDs", () => {
  assert.equal(sanitizeComplexLabel("sin"), "sin_num")
  assert.equal(sanitizeComplexLabel("123"), "z_123")
  assert.equal(sanitizeComplexLabel("  w_1! "), "w_1")

  const next = makeNextComplexLabel([
    {
      id: "a",
      label: "z1",
      value: { re: 1, im: 0 },
      inputForm: "cartesian",
      color: "#000",
      showVector: true,
      visible: true,
      linked: null,
    },
    {
      id: "b",
      label: "z2",
      value: { re: 0, im: 1 },
      inputForm: "cartesian",
      color: "#000",
      showVector: true,
      visible: true,
      linked: null,
    },
  ])
  assert.equal(next, "z3")
})

test("multi-valued log, sqrt, fractional pow, and nth roots across branches", () => {
  const z = { re: -1, im: 0 }
  assertComplexClose(cLogBranch(z, 0), { re: 0, im: Math.PI }, 1e-9)
  assertComplexClose(cLogBranch(z, 1), { re: 0, im: 3 * Math.PI }, 1e-9)
  assertComplexClose(cLogBranch(z, -1), { re: 0, im: -Math.PI }, 1e-9)

  const s0 = cSqrtBranch({ re: 0, im: 2 }, 0)
  const s1 = cSqrtBranch({ re: 0, im: 2 }, 1)
  assertComplexClose(s0, { re: 1, im: 1 }, 1e-9)
  assertComplexClose(s1, { re: -1, im: -1 }, 1e-9)

  // Fractional power i^(1/2) on branches k=0 and k=1
  const p0 = cPowBranch({ re: 0, im: 1 }, { re: 0.5, im: 0 }, 0)
  const p1 = cPowBranch({ re: 0, im: 1 }, { re: 0.5, im: 0 }, 1)
  assertComplexClose(p0, { re: Math.SQRT1_2, im: Math.SQRT1_2 }, 1e-9)
  assertComplexClose(p1, { re: -Math.SQRT1_2, im: -Math.SQRT1_2 }, 1e-9)

  // Cube roots of 8
  const roots = computeAllNthRoots({ re: 8, im: 0 }, 3)
  assert.equal(roots.length, 3)
  assertComplexClose(roots[0], { re: 2, im: 0 }, 1e-9)
  assertComplexClose(roots[1], { re: -1, im: Math.sqrt(3) }, 1e-9)
  assertComplexClose(roots[2], { re: -1, im: -Math.sqrt(3) }, 1e-9)
  assertComplexClose(cNthRootBranch({ re: 8, im: 0 }, 3, 4), roots[1], 1e-9)
})

test("inverse trig and hyperbolic branches invert forward functions cleanly", () => {
  const z: Complex = { re: 0.8, im: -0.6 }
  for (const k of [-1, 0, 1]) {
    assertComplexClose(cSin(cAsinBranch(z, k)), z, 1e-6, `asin k=${k}`)
    assertComplexClose(cCos(cAcosBranch(z, k)), z, 1e-6, `acos k=${k}`)
    assertComplexClose(cTan(cAtanBranch(z, k)), z, 1e-6, `atan k=${k}`)
    assertComplexClose(cSinh(cAsinhBranch(z, k)), z, 1e-6, `asinh k=${k}`)
    assertComplexClose(cCosh(cAcoshBranch(z, k)), z, 1e-6, `acosh k=${k}`)
    assertComplexClose(cTanh(cAtanhBranch(z, k)), z, 1e-6, `atanh k=${k}`)
  }
})

test("expression parser handles named operands, polar r∠θ syntax, singularities, and overflow", () => {
  const env: Record<string, Complex | null> = {
    z1: { re: 3, im: 4 },
    z2: { re: 1, im: -2 },
    z10: { re: 5, im: 0 },
  }

  const add = evaluateComplexExpressionWithEnv("z1 + z2 * i", env, 0, "rad")
  assert.equal(add.error, null)
  assertComplexClose(add.value, { re: 5, im: 5 }, 1e-9)

  // Polar syntax r∠θ in deg
  const pol = evaluateComplexExpressionWithEnv("2∠60", env, 0, "deg")
  assert.equal(pol.error, null)
  assertComplexClose(pol.value, { re: 1, im: Math.sqrt(3) }, 1e-9)

  // Singularity checks
  const divZero = evaluateComplexExpressionWithEnv("1 / 0", env, 0, "rad")
  assert.ok(divZero.error)
  assert.equal(divZero.value, null)

  const indet = evaluateComplexExpressionWithEnv("0 / 0", env, 0, "rad")
  assert.ok(indet.error)
  assert.equal(indet.value, null)

  const logZero = evaluateComplexExpressionWithEnv("log(0)", env, 0, "rad")
  assert.ok(logZero.error)
  assert.equal(logZero.value, null)

  const overflow = evaluateComplexExpressionWithEnv("exp(800)", env, 0, "rad")
  assert.ok(overflow.error)
  assert.equal(overflow.value, null)
})

test("linked complex numbers resolve out-of-order DAG dependencies and isolate cycles/errors", () => {
  const objs: ComplexNumberObject[] = [
    // Linked placed before its dependencies
    {
      id: "c_chain",
      label: "w",
      value: { re: 0, im: 0 },
      inputForm: "cartesian",
      color: "#111",
      showVector: true,
      visible: true,
      linked: {
        mode: "expression",
        op: "add",
        operandAId: "a",
        operandBId: "b",
        exponent: { re: 2, im: 0 },
        rootDegree: 3,
        branchK: 0,
        expression: "z1 + z2",
      },
    },
    {
      id: "a",
      label: "z1",
      value: { re: 2, im: 1 },
      inputForm: "cartesian",
      color: "#222",
      showVector: true,
      visible: true,
      linked: null,
    },
    {
      id: "b",
      label: "z2",
      value: { re: -1, im: 3 },
      inputForm: "cartesian",
      color: "#333",
      showVector: true,
      visible: true,
      linked: null,
    },
    // Self/mutual cycle
    {
      id: "cyc1",
      label: "u1",
      value: { re: 0, im: 0 },
      inputForm: "cartesian",
      color: "#444",
      showVector: true,
      visible: true,
      linked: {
        mode: "expression",
        op: "add",
        operandAId: "cyc2",
        operandBId: "a",
        exponent: { re: 2, im: 0 },
        rootDegree: 3,
        branchK: 0,
        expression: "u2 + 1",
      },
    },
    {
      id: "cyc2",
      label: "u2",
      value: { re: 0, im: 0 },
      inputForm: "cartesian",
      color: "#555",
      showVector: true,
      visible: true,
      linked: {
        mode: "expression",
        op: "add",
        operandAId: "cyc1",
        operandBId: "a",
        exponent: { re: 2, im: 0 },
        rootDegree: 3,
        branchK: 0,
        expression: "u1 + 1",
      },
    },
  ]

  const map = resolveAllComplexNumbers(objs, "rad")
  const wRes = map.get("c_chain")
  assert.ok(wRes)
  assert.equal(wRes.error, null)
  assertComplexClose(wRes.value, { re: 1, im: 4 }, 1e-9)

  // Cycle reported cleanly without breaking independent/DAG numbers
  const c1 = map.get("cyc1")
  const c2 = map.get("cyc2")
  assert.ok(c1?.error && /Circular/i.test(c1.error))
  assert.ok(c2?.error && /Circular/i.test(c2.error))
  const aVal = map.get("a")!.value
  assert.ok(aVal && cIsFinite(aVal))
})

test("evaluateComplexOperation handles arithmetic, scalar outputs, and geometric 2D/3D overlays", () => {
  const map = resolveAllComplexNumbers(DEFAULT_COMPLEX_NUMBERS, "rad")
  const resolvedList = DEFAULT_COMPLEX_NUMBERS.map((o) => map.get(o.id)!)

  // 1. Addition
  const addEval = evaluateComplexOperation(
    { ...DEFAULT_COMPLEX_OPERATION_CONFIG, op: "add" },
    map,
    "rad",
  )
  assert.equal(addEval.error, null)
  assertComplexClose(addEval.value, { re: 1, im: 2.5 }, 1e-9)

  // 2. Conjugate
  const conjEval = evaluateComplexOperation(
    { ...DEFAULT_COMPLEX_OPERATION_CONFIG, op: "conj" },
    map,
    "rad",
  )
  assertComplexClose(conjEval.value, { re: 2, im: -1 }, 1e-9)

  // 3. Modulus (real scalar)
  const absEval = evaluateComplexOperation(
    { ...DEFAULT_COMPLEX_OPERATION_CONFIG, op: "abs" },
    map,
    "rad",
  )
  assert.ok(absEval.realScalar !== null)
  assert.ok(Math.abs(absEval.realScalar - cAbs({ re: 2, im: 1 })) < 1e-9)

  // 4. n-th roots with allRoots + intermediate powers
  const rootOpConfig = {
    ...DEFAULT_COMPLEX_OPERATION_CONFIG,
    op: "nthRoot" as const,
    rootDegree: 4,
    branchK: 2,
  }
  const rootEval = evaluateComplexOperation(rootOpConfig, map, "rad")
  assert.equal(rootEval.allRoots.length, 4)
  assertComplexClose(rootEval.value, rootEval.allRoots[2], 1e-9)

  // 5. 2D and 3D overlays generate finite segments and markers
  const overlay2d = buildComplexNumbers2DGeometry({
    resolvedNumbers: resolvedList,
    resolvedMap: map,
    selectedId: DEFAULT_COMPLEX_NUMBERS[0].id,
    opConfig: rootOpConfig,
    opEval: rootEval,
    guides: {
      ...DEFAULT_COMPLEX_NUMBERS_GUIDE_CONFIG,
      showAllRoots: true,
    },
    transform: { offsetX: 400, offsetY: 300, scaleX: 60, scaleY: 60 },
    width: 800,
    height: 600,
    angleUnit: "rad",
    palette: LIGHT_THEME_PALETTE,
  })
  assert.ok(overlay2d.strokes.length > 0)
  assert.ok(overlay2d.markers.length > 0)
  assert.ok(
    overlay2d.strokes.every(
      (s) =>
        Number.isFinite(s.x1) &&
        Number.isFinite(s.y1) &&
        Number.isFinite(s.x2) &&
        Number.isFinite(s.y2),
    ),
  )

  const overlay3d = buildComplexNumbers3DBaseGeometry({
    resolvedNumbers: resolvedList,
    resolvedMap: map,
    selectedId: DEFAULT_COMPLEX_NUMBERS[0].id,
    opConfig: rootOpConfig,
    opEval: rootEval,
    guides: {
      ...DEFAULT_COMPLEX_NUMBERS_GUIDE_CONFIG,
      showAllRoots: true,
    },
    bounds: DEFAULT_BOUNDS_3D,
    zBase: 0,
    palette: LIGHT_THEME_PALETTE,
  })
  assert.ok(overlay3d.accentSegments.length > 0)
  assert.ok(overlay3d.markers.length > 0)
  assert.ok(
    overlay3d.accentSegments.every(
      (s) =>
        Number.isFinite(s.a.x) &&
        Number.isFinite(s.a.y) &&
        Number.isFinite(s.a.z) &&
        Number.isFinite(s.b.x) &&
        Number.isFinite(s.b.y) &&
        Number.isFinite(s.b.z),
    ),
  )
})
