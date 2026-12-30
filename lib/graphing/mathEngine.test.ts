import test from "node:test";
import assert from "node:assert/strict";
import {
  buildContourSegments,
  buildContourSegmentsWithRange,
  buildIntegralFillTriangles,
  buildQuiverSegmentsWithRange,
  compileParametricFunction,
  compileRealFunction,
  compileScalarField,
  computeAxisTicks,
  computeDefiniteIntegral,
  computeDerivative,
  detectNearestAxis2D,
  findClosestSnapPoint,
  findExtrema,
  findInflections,
  findIntersections,
  findRoots,
  getAxisScreenPositions2D,
  niceGridUnit,
  sampleColormap,
  sampleRealFunction,
  scaleTransformAxisAtPoint,
} from "./mathEngine";
import {
  buildColoredContourBatches,
  compileSvgSceneItems,
  computeSvgCalculusSummary,
  computeSvgColormapLegends,
  type SvgSceneState,
} from "../controller/svg2dPlotController";
import type { ViewTransform } from "./types";

const defaultTransform: ViewTransform = {
  scaleX: 80,
  scaleY: 80,
  offsetX: 400,
  offsetY: 300,
};

test("niceGridUnit chooses clean 1-2-5 multiples without returning zero", () => {
  assert.equal(niceGridUnit(0.2), 0.2);
  assert.equal(niceGridUnit(0.5), 0.5);
  assert.equal(niceGridUnit(1.0), 1);
  assert.equal(niceGridUnit(2.0), 2);
  assert.equal(niceGridUnit(5.0), 5);
  assert.equal(niceGridUnit(7.2), 10);
  assert.ok(niceGridUnit(0.002) > 0);
});

test("expression validation compiles valid mathjs expressions and rejects invalid ones", () => {
  const realOk = compileRealFunction("sin(x) + 0.5 * x^2");
  assert.equal(realOk.ok, true);
  assert.ok(Math.abs(realOk.evaluator!(0) - 0) < 1e-12);

  const realBad = compileRealFunction("sin(x + )");
  assert.equal(realBad.ok, false);
  assert.ok(realBad.error);

  const unknownSym = compileRealFunction("foo(x) + bar");
  assert.equal(unknownSym.ok, false);

  const paramOk = compileParametricFunction("cos(t) * 2");
  assert.equal(paramOk.ok, true);
  assert.ok(Math.abs(paramOk.evaluator!(0) - 2) < 1e-12);

  const fieldOk = compileScalarField("x^2 - y^2");
  assert.equal(fieldOk.ok, true);
  assert.equal(fieldOk.evaluator!(3, 2), 5);
});

test("computeAxisTicks keeps cross-axis labels on axes and clamps to border when panned out", () => {
  // Origin visible in center
  const centered = computeAxisTicks(defaultTransform, 800, 600, "cross");
  assert.ok(centered.ticks.length > 0);
  assert.equal(
    centered.ticks.filter((t) => t.axis === "x").every((t) => !t.clamped),
    true,
  );
  assert.equal(
    centered.ticks.filter((t) => t.axis === "y").every((t) => !t.clamped),
    true,
  );

  // Pan origin far above and far left of viewport
  const pannedOut: ViewTransform = {
    scaleX: 80,
    scaleY: 80,
    offsetX: -500,
    offsetY: -400,
  };
  const clamped = computeAxisTicks(pannedOut, 800, 600, "cross");
  assert.equal(
    clamped.ticks
      .filter((t) => t.axis === "x")
      .every((t) => t.clamped && t.alignY === "top"),
    true,
  );
  assert.equal(
    clamped.ticks
      .filter((t) => t.axis === "y")
      .every((t) => t.clamped && t.alignX === "left"),
    true,
  );

  // Border layout always anchors X bottom and Y left
  const border = computeAxisTicks(defaultTransform, 800, 600, "border");
  assert.equal(
    border.ticks
      .filter((t) => t.axis === "x")
      .every((t) => t.clamped && t.alignY === "bottom"),
    true,
  );
  assert.equal(
    border.ticks
      .filter((t) => t.axis === "y")
      .every((t) => t.clamped && t.alignX === "left"),
    true,
  );
});

test("sampleRealFunction splits segments across vertical asymptotes", () => {
  const inv = compileRealFunction("1 / x").evaluator!;
  const segs = sampleRealFunction(
    inv,
    defaultTransform,
    800,
    600,
    [1, 0, 0, 1],
  );
  // No single segment should jump directly from negative x to positive x across the pole
  const crossesPole = segs.some((s) => s.x1 < 400 && s.x2 > 400);
  assert.equal(crossesPole, false);
  assert.ok(segs.length > 50);
});

test("findClosestSnapPoint chooses closest visible curve and releases beyond threshold", () => {
  const sinFn = compileRealFunction("sin(x)").evaluator!;
  const lineFn = compileRealFunction("x").evaluator!;
  const fns = [
    { id: "sin", evaluator: sinFn, color: "#2563eb", visible: true },
    { id: "line", evaluator: lineFn, color: "#d97706", visible: true },
  ];

  // Near (pi/2, 1) which is on sin(x), far from y = x
  const sx = (Math.PI / 2) * defaultTransform.scaleX + defaultTransform.offsetX;
  const sy = defaultTransform.offsetY - 1 * defaultTransform.scaleY;
  const hit = findClosestSnapPoint(fns, sx, sy + 6, defaultTransform, 20);
  assert.ok(hit);
  assert.equal(hit.functionId, "sin");
  assert.ok(Math.abs(hit.y - Math.sin(hit.x)) < 1e-4);

  // Far away -> null
  const miss = findClosestSnapPoint(fns, sx, sy + 120, defaultTransform, 20);
  assert.equal(miss, null);

  // Hidden function ignored
  const hiddenHit = findClosestSnapPoint(
    [{ ...fns[0], visible: false }],
    sx,
    sy + 4,
    defaultTransform,
    20,
  );
  assert.equal(hiddenHit, null);
});

test("computeDerivative returns accurate slopes and rejects corners and poles", () => {
  const quad = compileRealFunction("x^2").evaluator!;
  const dQuad = computeDerivative(quad, 3);
  assert.equal(dQuad.differentiable, true);
  assert.ok(Math.abs((dQuad.slope ?? 0) - 6) < 1e-3);

  const absFn = compileRealFunction("abs(x)").evaluator!;
  const dCorner = computeDerivative(absFn, 0);
  assert.equal(dCorner.differentiable, false);

  const inv = compileRealFunction("1 / x").evaluator!;
  const dPole = computeDerivative(inv, 0);
  assert.equal(dPole.differentiable, false);

  const sqrtFn = compileRealFunction("sqrt(x)").evaluator!;
  const dNeg = computeDerivative(sqrtFn, -2);
  assert.equal(dNeg.differentiable, false);
});

test("computeDefiniteIntegral distinguishes signed integral from geometric area and flags poles", () => {
  const sinFn = compileRealFunction("sin(x)").evaluator!;
  const posOnly = computeDefiniteIntegral(sinFn, 0, Math.PI);
  assert.equal(posOnly.valid, true);
  assert.ok(Math.abs((posOnly.signed ?? 0) - 2) < 1e-3);
  assert.ok(Math.abs((posOnly.area ?? 0) - 2) < 1e-3);

  const fullPeriod = computeDefiniteIntegral(sinFn, 0, 2 * Math.PI);
  assert.equal(fullPeriod.valid, true);
  assert.ok(Math.abs(fullPeriod.signed ?? 1) < 1e-3);
  assert.ok(Math.abs((fullPeriod.area ?? 0) - 4) < 1e-2);

  // Reversed bounds flip signed integral while keeping geometric area positive
  const sq = compileRealFunction("x^2").evaluator!;
  const rev = computeDefiniteIntegral(sq, 2, 0);
  assert.equal(rev.valid, true);
  assert.ok(Math.abs((rev.signed ?? 0) + 8 / 3) < 1e-3);
  assert.ok(Math.abs((rev.area ?? 0) - 8 / 3) < 1e-3);

  // Non-integrable pole 1/x across [-1, 1]
  const inv = compileRealFunction("1 / x").evaluator!;
  const bad = computeDefiniteIntegral(inv, -1, 1);
  assert.equal(bad.valid, false);

  // Undefined domain sqrt(x) across [-1, 2]
  const sqrtFn = compileRealFunction("sqrt(x)").evaluator!;
  const badDomain = computeDefiniteIntegral(sqrtFn, -1, 2);
  assert.equal(badDomain.valid, false);
});

test("buildIntegralFillTriangles separates positive and negative signs cleanly", () => {
  const sinFn = compileRealFunction("sin(x)").evaluator!;
  const tris = buildIntegralFillTriangles(
    sinFn,
    0,
    2 * Math.PI,
    defaultTransform,
    [0, 1, 0, 0.3],
    [1, 0, 0, 0.3],
    120,
  );
  assert.ok(tris.length > 0);
  assert.equal(
    tris.some((v) => v.sign > 0),
    true,
  );
  assert.equal(
    tris.some((v) => v.sign < 0),
    true,
  );
});

test("findRoots detects sign-change and tangent roots while ignoring poles", () => {
  const sinFn = compileRealFunction("sin(x)").evaluator!;
  const sinRoots = findRoots(sinFn, -3.5, 3.5);
  assert.equal(sinRoots.length, 3);
  assert.ok(Math.abs(sinRoots[0].x + Math.PI) < 1e-4);
  assert.ok(Math.abs(sinRoots[1].x) < 1e-4);
  assert.ok(Math.abs(sinRoots[2].x - Math.PI) < 1e-4);

  // Even-multiplicity tangent root at x = 0
  const sq = compileRealFunction("x^2").evaluator!;
  const sqRoots = findRoots(sq, -2, 2);
  assert.equal(sqRoots.length, 1);
  assert.ok(Math.abs(sqRoots[0].x) < 1e-3);

  // Pole of 1/x must NOT produce a false root
  const inv = compileRealFunction("1 / x").evaluator!;
  const invRoots = findRoots(inv, -3, 3);
  assert.equal(invRoots.length, 0);
});

test("findExtrema locates smooth minima/maxima and sharp corner minima", () => {
  const sinFn = compileRealFunction("sin(x)").evaluator!;
  const sinExt = findExtrema(sinFn, -4, 4);
  assert.equal(sinExt.length, 2);
  const minPt = sinExt.find((e) => e.kind === "min");
  const maxPt = sinExt.find((e) => e.kind === "max");
  assert.ok(
    minPt &&
      Math.abs(minPt.x + Math.PI / 2) < 1e-3 &&
      Math.abs(minPt.y + 1) < 1e-4,
  );
  assert.ok(
    maxPt &&
      Math.abs(maxPt.x - Math.PI / 2) < 1e-3 &&
      Math.abs(maxPt.y - 1) < 1e-4,
  );

  // Sharp corner minimum of |x - 1|
  const corner = compileRealFunction("abs(x - 1)").evaluator!;
  const cornerExt = findExtrema(corner, -2, 4);
  assert.equal(cornerExt.length, 1);
  assert.equal(cornerExt[0].kind, "min");
  assert.ok(
    Math.abs(cornerExt[0].x - 1) < 1e-3 && Math.abs(cornerExt[0].y) < 1e-3,
  );

  // Pole 1/x should not report false extrema
  const inv = compileRealFunction("1 / x").evaluator!;
  assert.equal(findExtrema(inv, -3, 3).length, 0);
});

test("findIntersections finds crossings between two functions accurately", () => {
  const sinFn = compileRealFunction("sin(x)").evaluator!;
  const quadFn = compileRealFunction("0.25 * x^2 - 1").evaluator!;
  const hits = findIntersections(sinFn, quadFn, -4, 4);
  assert.equal(hits.length, 2);
  for (const h of hits) {
    assert.ok(Math.abs(Math.sin(h.x) - (0.25 * h.x * h.x - 1)) < 1e-4);
  }

  // Tangent intersection: x^2 and y = 0 touch at (0, 0)
  const sq = compileRealFunction("x^2").evaluator!;
  const zero = compileRealFunction("0").evaluator!;
  const tanHits = findIntersections(sq, zero, -2, 2);
  assert.equal(tanHits.length, 1);
  assert.ok(Math.abs(tanHits[0].x) < 1e-3 && Math.abs(tanHits[0].y) < 1e-3);
});

test("sampleRealFunction renders zoomed-out tan(x) edge-to-edge with no truncated spikes or cross-pole lines", () => {
  const tanFn = compileRealFunction("tan(x)").evaluator!;
  const width = 1400;
  const height = 760;
  // Match screenshot view: x in [-100, 80], y in [-55, 40]
  const scaleX = width / 180;
  const scaleY = height / 95;
  const transform: ViewTransform = {
    scaleX,
    scaleY,
    offsetX: 100 * scaleX,
    offsetY: 40 * scaleY,
  };

  const t0 = performance.now();
  const segs = sampleRealFunction(
    tanFn,
    transform,
    width,
    height,
    [0.1, 0.4, 0.9, 1],
    1.65,
    2,
  );
  const elapsedMs = performance.now() - t0;
  assert.ok(
    elapsedMs < 200,
    `Expected fast sampling, got ${elapsedMs.toFixed(1)}ms`,
  );
  assert.ok(segs.length > 500);

  // Every segment must be finite and vertically clipped close to viewport
  for (const s of segs) {
    assert.ok(Number.isFinite(s.x1) && Number.isFinite(s.y1));
    assert.ok(Number.isFinite(s.x2) && Number.isFinite(s.y2));
    assert.ok(s.y1 >= -40 && s.y1 <= height + 40);
    assert.ok(s.y2 >= -40 && s.y2 <= height + 40);
    // No segment should jump across an asymptote k*pi + pi/2
    const wx1 = (s.x1 - transform.offsetX) / transform.scaleX;
    const wx2 = (s.x2 - transform.offsetX) / transform.scaleX;
    const p1 = Math.floor((wx1 - Math.PI / 2) / Math.PI);
    const p2 = Math.floor((wx2 - Math.PI / 2) / Math.PI);
    assert.equal(
      p1,
      p2,
      `Segment crossed asymptote between x=${wx1.toFixed(3)} and x=${wx2.toFixed(3)}`,
    );
  }

  // Every complete visible period must reach BOTH top (<= 0) and bottom (>= height) viewport edges
  const firstK = Math.ceil((-95 - Math.PI / 2) / Math.PI);
  const lastK = Math.floor((75 - Math.PI / 2) / Math.PI);
  for (let k = firstK; k < lastK; k++) {
    const leftPole = Math.PI / 2 + k * Math.PI;
    const rightPole = leftPole + Math.PI;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const s of segs) {
      const wxMid =
        ((s.x1 + s.x2) * 0.5 - transform.offsetX) / transform.scaleX;
      if (wxMid > leftPole && wxMid < rightPole) {
        minY = Math.min(minY, s.y1, s.y2);
        maxY = Math.max(maxY, s.y1, s.y2);
      }
    }
    assert.ok(
      minY <= 0,
      `Branch k=${k} truncated before top edge (minY=${minY.toFixed(1)})`,
    );
    assert.ok(
      maxY >= height,
      `Branch k=${k} truncated before bottom edge (maxY=${maxY.toFixed(1)})`,
    );
  }
});

test("sampleRealFunction handles 1/x, 1/x^2, floor(x), sign(x), sqrt(x), and sin(1/x) cleanly", () => {
  const width = 900;
  const height = 600;
  const transform: ViewTransform = {
    scaleX: 75,
    scaleY: 75,
    offsetX: 450,
    offsetY: 300,
  };

  // 1/x reaches top & bottom edges and never crosses x=0
  const inv = compileRealFunction("1 / x").evaluator!;
  const invSegs = sampleRealFunction(
    inv,
    transform,
    width,
    height,
    [1, 0, 0, 1],
    1.65,
    2,
  );
  assert.equal(
    invSegs.some((s) => s.x1 < 450 && s.x2 > 450),
    false,
  );
  assert.ok(Math.min(...invSegs.map((s) => Math.min(s.y1, s.y2))) <= 0);
  assert.ok(Math.max(...invSegs.map((s) => Math.max(s.y1, s.y2))) >= height);

  // 1/x^2 reaches top edge on both sides and never bridges across x=0
  const invSq = compileRealFunction("1 / (x^2)").evaluator!;
  const invSqSegs = sampleRealFunction(
    invSq,
    transform,
    width,
    height,
    [1, 0, 0, 1],
    1.65,
    2,
  );
  assert.equal(
    invSqSegs.some((s) => s.x1 < 450 && s.x2 > 450),
    false,
  );
  const leftMinY = Math.min(
    ...invSqSegs.filter((s) => s.x2 <= 450).map((s) => Math.min(s.y1, s.y2)),
  );
  const rightMinY = Math.min(
    ...invSqSegs.filter((s) => s.x1 >= 450).map((s) => Math.min(s.y1, s.y2)),
  );
  assert.ok(
    leftMinY <= 0,
    `Left branch of 1/x^2 truncated (minY=${leftMinY.toFixed(1)})`,
  );
  assert.ok(
    rightMinY <= 0,
    `Right branch of 1/x^2 truncated (minY=${rightMinY.toFixed(1)})`,
  );

  // floor(x) has NO vertical connector lines crossing integer jumps
  const floorFn = compileRealFunction("floor(x)").evaluator!;
  const floorSegs = sampleRealFunction(
    floorFn,
    transform,
    width,
    height,
    [0, 1, 0, 1],
    1.65,
    2,
  );
  assert.ok(floorSegs.length > 20);
  for (const s of floorSegs) {
    assert.ok(
      Math.abs(s.y2 - s.y1) < 2,
      `floor(x) drew a jump connector dy=${(s.y2 - s.y1).toFixed(2)}`,
    );
  }
  // Check left side reaches close to x=1 (within 0.01 world units)
  const leftOfOne = floorSegs.filter(
    (s) => (s.x2 - transform.offsetX) / transform.scaleX < 1,
  );
  const maxLeftX = Math.max(
    ...leftOfOne.map((s) => (s.x2 - transform.offsetX) / transform.scaleX),
  );
  assert.ok(
    maxLeftX > 0.99,
    `floor(x) left branch stopped too early at x=${maxLeftX.toFixed(4)}`,
  );

  // sign(x) has NO vertical connector across x=0
  const signFn = compileRealFunction("sign(x)").evaluator!;
  const signSegs = sampleRealFunction(
    signFn,
    transform,
    width,
    height,
    [0, 1, 1, 1],
    1.65,
    2,
  );
  assert.ok(signSegs.length > 10);
  for (const s of signSegs) {
    assert.ok(
      Math.abs(s.y2 - s.y1) < 2,
      `sign(x) drew a jump connector dy=${(s.y2 - s.y1).toFixed(2)}`,
    );
  }

  // sqrt(x) approaches x=0 accurately without NaN
  const sqrtFn = compileRealFunction("sqrt(x)").evaluator!;
  const sqrtSegs = sampleRealFunction(
    sqrtFn,
    transform,
    width,
    height,
    [1, 1, 0, 1],
    1.65,
    2,
  );
  assert.ok(sqrtSegs.length > 10);
  const minSqrtX = Math.min(
    ...sqrtSegs.map((s) => (s.x1 - transform.offsetX) / transform.scaleX),
  );
  assert.ok(
    minSqrtX >= -1e-4 && minSqrtX < 0.01,
    `sqrt(x) started at x=${minSqrtX.toFixed(5)}`,
  );

  // Steep continuous curve 20*sin(x) stays connected without spurious gaps near x=0
  const steepFn = compileRealFunction("20 * sin(x)").evaluator!;
  const steepSegs = sampleRealFunction(
    steepFn,
    transform,
    width,
    height,
    [0.5, 0.5, 1, 1],
    1.65,
    2,
  );
  const nearZero = steepSegs.filter((s) => Math.abs((s.x1 - 450) / 75) < 0.25);
  assert.ok(nearZero.length > 5);

  // sin(1/x) essential singularity stays bounded and finite
  const oscFn = compileRealFunction("sin(1 / x)").evaluator!;
  const oscSegs = sampleRealFunction(
    oscFn,
    transform,
    width,
    height,
    [1, 0.5, 0, 1],
    1.65,
    2,
  );
  assert.ok(oscSegs.length > 50 && oscSegs.length <= 24000);
  for (const s of oscSegs) {
    assert.ok(
      Number.isFinite(s.x1) &&
        Number.isFinite(s.y1) &&
        Number.isFinite(s.x2) &&
        Number.isFinite(s.y2),
    );
  }
});

test("buildIntegralFillTriangles aligns positive and negative fills tightly at poles without drift or jitter", () => {
  const inv = compileRealFunction("1 / x").evaluator!;
  const t: ViewTransform = {
    scaleX: 280,
    scaleY: 280,
    offsetX: 380,
    offsetY: 380,
  };
  const height = 760;

  // Sweep negative bound across multiple grid phases to ensure zero drift/jitter at x=0
  for (const a of [-0.75, -0.71, -0.7, -0.69, -0.67, -0.53]) {
    const tris = buildIntegralFillTriangles(
      inv,
      a,
      3.8,
      t,
      [0, 1, 0, 0.3],
      [1, 0, 0, 0.3],
      180,
      height,
    );
    const negXs = tris
      .filter((v) => v.sign < 0)
      .map((v) => (v.x - t.offsetX) / t.scaleX);
    const posXs = tris
      .filter((v) => v.sign > 0)
      .map((v) => (v.x - t.offsetX) / t.scaleX);
    assert.ok(negXs.length > 0 && posXs.length > 0);
    const negMaxX = Math.max(...negXs);
    const posMinX = Math.min(...posXs);
    assert.ok(
      Math.abs(negMaxX) < 1e-4,
      `a=${a}: negative fill drifted from x=0 to ${negMaxX.toFixed(6)}`,
    );
    assert.ok(
      Math.abs(posMinX) < 1e-4,
      `a=${a}: positive fill drifted from x=0 to ${posMinX.toFixed(6)}`,
    );
    assert.ok(
      Math.abs(posMinX - negMaxX) < 1e-4,
      `a=${a}: gap/overlap between neg (${negMaxX}) and pos (${posMinX})`,
    );
    // Pole integral must be flagged invalid
    assert.equal(computeDefiniteIntegral(inv, a, 3.8).valid, false);
  }

  // tan(x) across pi/2
  const tanFn = compileRealFunction("tan(x)").evaluator!;
  const tanTris = buildIntegralFillTriangles(
    tanFn,
    0,
    3,
    t,
    [0, 1, 0, 0.3],
    [1, 0, 0, 0.3],
    180,
    height,
  );
  const tanPosMax = Math.max(
    ...tanTris
      .filter((v) => v.sign > 0)
      .map((v) => (v.x - t.offsetX) / t.scaleX),
  );
  const tanNegMin = Math.min(
    ...tanTris
      .filter((v) => v.sign < 0)
      .map((v) => (v.x - t.offsetX) / t.scaleX),
  );
  assert.ok(
    Math.abs(tanPosMax - Math.PI / 2) < 1e-4,
    `tan posMax=${tanPosMax}`,
  );
  assert.ok(
    Math.abs(tanNegMin - Math.PI / 2) < 1e-4,
    `tan negMin=${tanNegMin}`,
  );

  // sign(x) across x=0: crisp vertical boundary with full height -1 and +1
  const signFn = compileRealFunction("sign(x)").evaluator!;
  const signTris = buildIntegralFillTriangles(
    signFn,
    -2,
    2,
    t,
    [0, 1, 0, 0.3],
    [1, 0, 0, 0.3],
    180,
    height,
  );
  const sNeg = signTris.filter((v) => v.sign < 0);
  const sPos = signTris.filter((v) => v.sign > 0);
  const sNegMaxX = Math.max(...sNeg.map((v) => (v.x - t.offsetX) / t.scaleX));
  const sPosMinX = Math.min(...sPos.map((v) => (v.x - t.offsetX) / t.scaleX));
  assert.ok(Math.abs(sNegMaxX) < 1e-4, `sign negMaxX=${sNegMaxX}`);
  assert.ok(Math.abs(sPosMinX) < 1e-4, `sign posMinX=${sPosMinX}`);
  // No intermediate slanted y values between -1 and 0 or 0 and +1
  for (const v of sNeg) {
    const wy = (t.offsetY - v.y) / t.scaleY;
    assert.ok(
      Math.abs(wy) < 1e-6 || Math.abs(wy + 1) < 1e-6,
      `Unexpected sign neg y=${wy}`,
    );
  }
  for (const v of sPos) {
    const wy = (t.offsetY - v.y) / t.scaleY;
    assert.ok(
      Math.abs(wy) < 1e-6 || Math.abs(wy - 1) < 1e-6,
      `Unexpected sign pos y=${wy}`,
    );
  }
});

test("buildContourSegments applies the bilinear asymptotic decider on 4-crossing saddle cells", () => {
  // Single cell covering [-1, 1] x [-1, 1] for f(x, y) = x * y + 0.1:
  // vTL = -0.9, vTR = +1.1, vBR = -0.9, vBL = +1.1, bilinear saddle value fSaddle = 0.1.
  // With 2 levels (L0 = -0.2333 < 0.1 and L1 = +0.4333 > 0.1):
  // - L0 hyperbola branches must stay strictly in Q2 (top-left) and Q4 (bottom-right).
  // - L1 hyperbola branches must stay strictly in Q1 (top-right) and Q3 (bottom-left).
  const saddleFn = compileScalarField("x * y + 0.1").evaluator!;
  const t: ViewTransform = {
    scaleX: 100,
    scaleY: 100,
    offsetX: 100,
    offsetY: 100,
  };
  const segs = buildContourSegments(
    saddleFn,
    t,
    200,
    200,
    2,
    [0, 0, 0, 1],
    1,
    1,
    1,
  );
  assert.equal(segs.length, 4);
  let q1 = 0;
  let q2 = 0;
  let q3 = 0;
  let q4 = 0;
  for (const s of segs) {
    const inQ1 = s.x1 > 100 && s.y1 < 100 && s.x2 > 100 && s.y2 < 100;
    const inQ2 = s.x1 < 100 && s.y1 < 100 && s.x2 < 100 && s.y2 < 100;
    const inQ3 = s.x1 < 100 && s.y1 > 100 && s.x2 < 100 && s.y2 > 100;
    const inQ4 = s.x1 > 100 && s.y1 > 100 && s.x2 > 100 && s.y2 > 100;
    assert.ok(
      inQ1 || inQ2 || inQ3 || inQ4,
      `Saddle segment crossed quadrant boundary: (${s.x1},${s.y1})->(${s.x2},${s.y2})`,
    );
    if (inQ1) q1++;
    if (inQ2) q2++;
    if (inQ3) q3++;
    if (inQ4) q4++;
  }
  assert.equal(q1, 1);
  assert.equal(q2, 1);
  assert.equal(q3, 1);
  assert.equal(q4, 1);
});

test("buildColoredContourBatches and colormap legend preserve range and continuous loops when zoomed far out", () => {
  const periodicFn = compileScalarField("sin(x) * cos(y)").evaluator!;
  const width = 1400;
  const height = 740;
  // Match zoomed-out recording domain: x in [-130, 130], y in [-68, 68]
  const scaleX = width / 260;
  const scaleY = height / 136;
  const zoomedOut: ViewTransform = {
    scaleX,
    scaleY,
    offsetX: width * 0.5,
    offsetY: height * 0.5,
  };

  const t0 = performance.now();
  const batches = buildColoredContourBatches(
    periodicFn,
    zoomedOut,
    width,
    height,
    14,
    1.7,
    "#10b981",
    true,
    "viridis",
    "high",
  );
  const elapsedMs = performance.now() - t0;
  assert.ok(
    elapsedMs < 1200,
    `Expected linear-time high-quality contours, got ${elapsedMs.toFixed(1)}ms`,
  );
  assert.equal(batches.length, 14);
  for (const b of batches) {
    assert.ok(
      b.d.includes("Z"),
      "Expected chained closed contour loops in zoomed-out periodic field",
    );
  }

  // Verify codomain range in legend does not collapse to zero at [-130, 130]
  const scene: SvgSceneState = {
    coordMode: "cartesian",
    axisLayout: "cross",
    angleUnit: "rad",
    showMinorGrid: true,
    mode: "pan",
    snapping: { enabled: true, thresholdPx: 18, showCoords: true },
    realFunctions: [],
    polarFunctions: [],
    parametricCurves: [],
    contourPlots: [
      {
        id: "c1",
        kind: "contour",
        name: "f1",
        expression: "sin(x) * cos(y)",
        levels: 14,
        color: "#10b981",
        useColormap: true,
        rampId: "viridis",
        lineWidth: 1.7,
        visible: true,
      },
    ],
    quiverFields: [],
    tangents: [],
    polarTangents: [],
    integrals: [],
    polarIntegrals: [],
    extrema: [],
    inflections: [],
    roots: [],
    intersections: [],
    polarExtrema: [],
  };
  const compiled = compileSvgSceneItems(scene);
  const legends = computeSvgColormapLegends(compiled, zoomedOut, width, height);
  assert.equal(legends.length, 1);
  assert.ok(
    legends[0].min < -0.92,
    `Expected legend min near -1, got ${legends[0].min}`,
  );
  assert.ok(
    legends[0].max > 0.92,
    `Expected legend max near +1, got ${legends[0].max}`,
  );

  // Localized contour feature zoomed far out ([-100, 100] x [-60, 60]) triggers active-box refinement
  const localizedFn = compileScalarField("exp(-(x^2 + y^2))").evaluator!;
  const farLocalized: ViewTransform = {
    scaleX: 1200 / 200,
    scaleY: 720 / 120,
    offsetX: 600,
    offsetY: 360,
  };
  const locBatches = buildColoredContourBatches(
    localizedFn,
    farLocalized,
    1200,
    720,
    8,
    1.5,
    "#3b82f6",
    true,
    "viridis",
    "high",
  );
  assert.equal(locBatches.length, 8);
  for (const b of locBatches) {
    assert.ok(
      b.d.includes("Z"),
      "Expected closed contour ring after localized sub-grid refinement",
    );
  }
});

test("sampleColormap, buildContourSegmentsWithRange, and buildQuiverSegmentsWithRange support RampId", () => {
  assert.deepEqual(sampleColormap(0, "grayscale"), sampleColormap(0, "greys"));
  assert.deepEqual(sampleColormap(1, "grayscale"), sampleColormap(1, "greys"));
  assert.notDeepEqual(
    sampleColormap(0.5, "turbo"),
    sampleColormap(0.5, "viridis"),
  );

  const scalar = (x: number, y: number) => Math.sin(x) * Math.cos(y);
  const contourRes = buildContourSegmentsWithRange(
    scalar,
    defaultTransform,
    600,
    400,
    8,
    [0.1, 0.2, 0.3, 0.9],
    1.0,
    40,
    28,
    { rampId: "plasma" },
  );
  assert.ok(contourRes && contourRes.segments.length > 0);
  assert.ok(contourRes.min < -0.5 && contourRes.max > 0.5);
  const uniqueColors = new Set(
    contourRes.segments.map(
      (s) =>
        `${s.color[0].toFixed(2)},${s.color[1].toFixed(2)},${s.color[2].toFixed(2)}`,
    ),
  );
  assert.ok(
    uniqueColors.size >= 3,
    `Expected multiple ramp colors on contour segments, got ${uniqueColors.size}`,
  );

  const quiverPlasma = buildQuiverSegmentsWithRange(
    (_x, y) => -y,
    (x) => x,
    defaultTransform,
    600,
    400,
    10,
    0.9,
    [0, 0, 0, 0.9],
    true,
    "plasma",
  );
  const quiverTurbo = buildQuiverSegmentsWithRange(
    (_x, y) => -y,
    (x) => x,
    defaultTransform,
    600,
    400,
    10,
    0.9,
    [0, 0, 0, 0.9],
    true,
    "turbo",
  );
  assert.ok(quiverPlasma && quiverTurbo);
  assert.ok(quiverPlasma.maxMag > quiverPlasma.minMag);
  assert.notDeepEqual(
    quiverPlasma.segments[0].color,
    quiverTurbo.segments[0].color,
  );
});

test("getAxisScreenPositions2D, detectNearestAxis2D, and scaleTransformAxisAtPoint support 2D Ctrl+Scroll axis scaling", () => {
  // Cross layout centered at origin
  const cross = getAxisScreenPositions2D(defaultTransform, 800, 600, "cross");
  assert.equal(cross.xAxisY, 300);
  assert.equal(cross.yAxisX, 400);
  assert.equal(
    detectNearestAxis2D(
      { x: 180, y: 312 },
      defaultTransform,
      800,
      600,
      "cross",
    ),
    "x",
  );
  assert.equal(
    detectNearestAxis2D(
      { x: 410, y: 120 },
      defaultTransform,
      800,
      600,
      "cross",
    ),
    "y",
  );

  // Cross layout clamps off-screen origin to viewport edges
  const offscreen: ViewTransform = {
    scaleX: 80,
    scaleY: 80,
    offsetX: -500,
    offsetY: 900,
  };
  const clamped = getAxisScreenPositions2D(offscreen, 800, 600, "cross");
  assert.equal(clamped.yAxisX, 0);
  assert.equal(clamped.xAxisY, 600);
  assert.equal(
    detectNearestAxis2D({ x: 400, y: 585 }, offscreen, 800, 600, "cross"),
    "x",
  );
  assert.equal(
    detectNearestAxis2D({ x: 12, y: 200 }, offscreen, 800, 600, "cross"),
    "y",
  );

  // Border layout anchors X to bottom and Y to left
  const border = getAxisScreenPositions2D(defaultTransform, 800, 600, "border");
  assert.equal(border.xAxisY, 600);
  assert.equal(border.yAxisX, 0);
  assert.equal(
    detectNearestAxis2D(
      { x: 450, y: 580 },
      defaultTransform,
      800,
      600,
      "border",
    ),
    "x",
  );
  assert.equal(
    detectNearestAxis2D(
      { x: 18, y: 250 },
      defaultTransform,
      800,
      600,
      "border",
    ),
    "y",
  );

  // Pointer-anchored X scaling leaves Y untouched and keeps world X under cursor fixed
  const sx = 520;
  const sy = 210;
  const wxBefore = (sx - defaultTransform.offsetX) / defaultTransform.scaleX;
  const scaledX = scaleTransformAxisAtPoint(defaultTransform, "x", sx, sy, 1.5);
  assert.equal(scaledX.scaleX, defaultTransform.scaleX * 1.5);
  assert.equal(scaledX.scaleY, defaultTransform.scaleY);
  assert.equal(scaledX.offsetY, defaultTransform.offsetY);
  const wxAfter = (sx - scaledX.offsetX) / scaledX.scaleX;
  assert.ok(Math.abs(wxAfter - wxBefore) < 1e-12);

  // Pointer-anchored Y scaling leaves X untouched and keeps world Y under cursor fixed
  const wyBefore = (defaultTransform.offsetY - sy) / defaultTransform.scaleY;
  const scaledY = scaleTransformAxisAtPoint(defaultTransform, "y", sx, sy, 0.5);
  assert.equal(scaledY.scaleY, defaultTransform.scaleY * 0.5);
  assert.equal(scaledY.scaleX, defaultTransform.scaleX);
  assert.equal(scaledY.offsetX, defaultTransform.offsetX);
  const wyAfter = (scaledY.offsetY - sy) / scaledY.scaleY;
  assert.ok(Math.abs(wyAfter - wyBefore) < 1e-12);

  // Clamping respects minScale and maxScale bounds
  assert.equal(
    scaleTransformAxisAtPoint(defaultTransform, "x", sx, sy, 1e-6).scaleX,
    2,
  );
  assert.equal(
    scaleTransformAxisAtPoint(defaultTransform, "y", sx, sy, 1e8).scaleY,
    1e6,
  );
  const summary = computeSvgCalculusSummary(
    {
      coordMode: "cartesian",
      axisLayout: "cross",
      angleUnit: "rad",
      showMinorGrid: true,
      mode: "pan",
      snapping: { enabled: true, thresholdPx: 18, showCoords: true },
      realFunctions: [
        {
          id: "fn-a",
          kind: "function",
          name: "f",
          expression: "x^2 - 1",
          color: "#2563eb",
          visible: true,
        },
        {
          id: "fn-b",
          kind: "function",
          name: "g",
          expression: "3",
          color: "#dc2626",
          visible: true,
        },
      ],
      polarFunctions: [],
      parametricCurves: [],
      contourPlots: [],
      quiverFields: [],
      tangents: [],
      polarTangents: [],
      integrals: [],
      polarIntegrals: [],
      extrema: [
        { id: "ex-1", functionId: "fn-a", enabled: true, showCoords: true },
      ],
      inflections: [],
      roots: [
        { id: "rt-1", functionId: "fn-a", enabled: true, showCoords: true },
      ],
      intersections: [
        {
          id: "ix-1",
          functionIdA: "fn-a",
          functionIdB: "fn-b",
          enabled: true,
          showCoords: true,
        },
      ],
      polarExtrema: [],
    },
    compileSvgSceneItems({
      coordMode: "cartesian",
      axisLayout: "cross",
      angleUnit: "rad",
      showMinorGrid: true,
      mode: "pan",
      snapping: { enabled: true, thresholdPx: 18, showCoords: true },
      realFunctions: [
        {
          id: "fn-a",
          kind: "function",
          name: "f",
          expression: "x^2 - 1",
          color: "#2563eb",
          visible: true,
        },
        {
          id: "fn-b",
          kind: "function",
          name: "g",
          expression: "3",
          color: "#dc2626",
          visible: true,
        },
      ],
      polarFunctions: [],
      parametricCurves: [],
      contourPlots: [],
      quiverFields: [],
      tangents: [],
      polarTangents: [],
      integrals: [],
      polarIntegrals: [],
      extrema: [],
      inflections: [],
      roots: [],
      intersections: [],
      polarExtrema: [],
    }),
    defaultTransform,
    800,
    600,
  );
  assert.equal(summary.extrema.get("ex-1")?.length, 1);
  assert.equal(summary.extrema.get("ex-1")?.[0].kind, "min");
  assert.equal(summary.roots.get("rt-1")?.length, 2);
  assert.equal(summary.intersections.get("ix-1")?.length, 2);
});

test("computeDerivative computes second derivative and concavity with discontinuity guards", () => {
  const quad = compileRealFunction("x^2").evaluator!;
  const q1 = computeDerivative(quad, 1);
  assert.equal(q1.differentiable, true);
  assert.equal(q1.secondDifferentiable, true);
  assert.ok(
    q1.secondDerivative !== null && Math.abs(q1.secondDerivative - 2) < 1e-3,
  );
  assert.equal(q1.concavity, "convex");

  const negQuad = compileRealFunction("-x^2").evaluator!;
  const nq = computeDerivative(negQuad, 0.5);
  assert.equal(nq.secondDifferentiable, true);
  assert.ok(
    nq.secondDerivative !== null && Math.abs(nq.secondDerivative + 2) < 1e-3,
  );
  assert.equal(nq.concavity, "concave");

  const cubic = compileRealFunction("x^3").evaluator!;
  const c0 = computeDerivative(cubic, 0);
  assert.equal(c0.secondDifferentiable, true);
  assert.equal(c0.secondDerivative, 0);
  assert.equal(c0.concavity, "inconclusive");

  const line = compileRealFunction("2*x + 3").evaluator!;
  const l0 = computeDerivative(line, 1.5);
  assert.equal(l0.secondDifferentiable, true);
  assert.equal(l0.concavity, "inconclusive");

  const corner = compileRealFunction("abs(x)").evaluator!;
  const ab0 = computeDerivative(corner, 0);
  assert.equal(ab0.differentiable, false);
  assert.equal(ab0.secondDifferentiable, false);
  assert.equal(ab0.concavity, "undefined");

  // x * |x| is C^1 at 0 with a jump in f'' from -2 to +2
  const xAbs = compileRealFunction("x * abs(x)").evaluator!;
  const xa0 = computeDerivative(xAbs, 0);
  assert.equal(xa0.differentiable, true);
  assert.equal(xa0.secondDifferentiable, false);
  assert.equal(xa0.concavity, "undefined");
});

test("findExtrema distinguishes degenerate stationary points and findInflections detects smooth and undefined-f'' inflections", () => {
  const cubic = compileRealFunction("x^3").evaluator!;
  const cubicCrit = findExtrema(cubic, -2, 2);
  assert.equal(cubicCrit.length, 1);
  assert.equal(cubicCrit[0].kind, "stationary");
  assert.equal(cubicCrit[0].degenerate, true);
  assert.ok(Math.abs(cubicCrit[0].x) < 1e-3);

  const cubicInf = findInflections(cubic, -2, 2);
  assert.equal(cubicInf.length, 1);
  assert.ok(Math.abs(cubicInf[0].x) < 1e-3);
  assert.equal(cubicInf[0].secondDerivativeDefined, true);
  assert.equal(cubicInf[0].transition, "concave-to-convex");

  // x^4 at 0: degenerate local min, NOT an inflection point
  const quartic = compileRealFunction("x^4").evaluator!;
  const qCrit = findExtrema(quartic, -2, 2);
  assert.equal(qCrit.length, 1);
  assert.equal(qCrit[0].kind, "min");
  assert.equal(qCrit[0].degenerate, true);
  assert.equal(findInflections(quartic, -2, 2).length, 0);

  // sin(x) on [-4, 4] has inflections at -pi, 0, pi
  const sinFn = compileRealFunction("sin(x)").evaluator!;
  const sinInf = findInflections(sinFn, -4, 4);
  assert.equal(sinInf.length, 3);
  assert.ok(Math.abs(sinInf[0].x + Math.PI) < 1e-2);
  assert.ok(Math.abs(sinInf[1].x) < 1e-2);
  assert.ok(Math.abs(sinInf[2].x - Math.PI) < 1e-2);

  // cbrt(x): vertical tangent & undefined f'' at 0, still continuous concavity flip
  const cbrtFn = compileRealFunction("cbrt(x)").evaluator!;
  const cbrtInf = findInflections(cbrtFn, -2, 2);
  assert.equal(cbrtInf.length, 1);
  assert.ok(Math.abs(cbrtInf[0].x) < 2e-2);
  assert.equal(cbrtInf[0].secondDerivativeDefined, false);
  assert.equal(cbrtInf[0].transition, "convex-to-concave");

  // x * |x|: continuous with f'' jumping from -2 to +2 at 0
  const xAbsFn = compileRealFunction("x * abs(x)").evaluator!;
  const xAbsInf = findInflections(xAbsFn, -2, 2);
  assert.equal(xAbsInf.length, 1);
  assert.ok(Math.abs(xAbsInf[0].x) < 2e-2);
  assert.equal(xAbsInf[0].secondDerivativeDefined, false);
  assert.equal(xAbsInf[0].transition, "concave-to-convex");

  // Poles and step jumps must never be reported as inflection points
  const invFn = compileRealFunction("1 / x").evaluator!;
  assert.equal(findInflections(invFn, -3, 3).length, 0);

  const stepFn = (x: number) => (x < 0 ? -1 : x > 0 ? 1 : 0);
  assert.equal(findInflections(stepFn, -2, 2).length, 0);
});

test("compileSvgSceneItems routes ODE-mode RealFunctionItems into scalarOdes and separates explicit y(x)", () => {
  const baseState: SvgSceneState = {
    coordMode: "cartesian",
    axisLayout: "cross",
    angleUnit: "rad",
    showMinorGrid: true,
    mode: "pan",
    snapping: { enabled: true, thresholdPx: 18, showCoords: true },
    realFunctions: [
      {
        id: "fn-explicit",
        kind: "function",
        name: "f",
        expression: "sin(x)",
        color: "#2563eb",
        visible: true,
      },
      {
        id: "fn-ode",
        kind: "function",
        name: "g",
        expression: "x - y",
        ode: {
          enabled: true,
          showSlopeField: true,
          slopeDensity: 18,
          slopeLength: 0.72,
          slopeLineWidth: 1.25,
          slopeColor: "#64748b",
          showSolutions: true,
          solutionLineWidth: 2,
          solver: {
            method: "rk45",
            rtol: 1e-5,
            atol: 1e-7,
            maxStep: 0.25,
            minStep: 1e-6,
            fixedStep: 0.04,
            maxSteps: 1000,
            tMax: 10,
            direction: "both",
          },
          initialConditions: [
            {
              id: "ic-1",
              label: "C₁",
              x: 0,
              y: 1,
              color: "#d97706",
              visible: true,
            },
          ],
        },
        color: "#d97706",
        visible: true,
      },
    ],
    polarFunctions: [],
    parametricCurves: [],
    contourPlots: [],
    quiverFields: [],
    tangents: [],
    polarTangents: [],
    integrals: [],
    polarIntegrals: [],
    extrema: [],
    inflections: [],
    roots: [],
    intersections: [],
    polarExtrema: [],
  };

  const compiled = compileSvgSceneItems(baseState);
  assert.deepEqual(
    compiled.real.map((e) => e.item.id),
    ["fn-explicit"],
  );
  assert.deepEqual(
    compiled.scalarOdes.map((e) => e.item.id),
    ["fn-ode"],
  );
  assert.equal(compiled.scalarOdes[0].error, null);
  assert.ok(compiled.scalarOdes[0].fn);
  assert.equal(compiled.scalarOdes[0].fn!(3, 1), 2);

  // Toggling ode.enabled off moves the function back into explicit real functions
  const toggled = compileSvgSceneItems({
    ...baseState,
    realFunctions: [
      {
        ...baseState.realFunctions[1],
        expression: "x^2",
        ode: { ...baseState.realFunctions[1].ode!, enabled: false },
      },
    ],
  });
  assert.equal(toggled.real.length, 1);
  assert.equal(toggled.scalarOdes.length, 0);
  assert.equal(toggled.real[0].fn!(3), 9);
});
