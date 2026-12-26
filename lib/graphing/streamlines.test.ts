import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildQuiverSegmentsWithRange,
  sampleQuiverVectors,
} from "./mathEngine";
import {
  buildStreamlineSegmentsWithRange,
  computeStreamlines,
  type StreamlineOptions,
} from "./streamlines";
import type { ViewTransform } from "./types";

const baseOpts: StreamlineOptions = {
  density: 10,
  maxLengthPx: 300,
  stepSizePx: 5,
  direction: "both",
  showArrows: true,
  arrowSize: 1.0,
  arrowSpacingPx: 80,
  lineWidth: 1.5,
  colorByMagnitude: true,
  rampId: "plasma",
};

const tDefault: ViewTransform = {
  scaleX: 50,
  scaleY: 50,
  offsetX: 320,
  offsetY: 240,
};

describe("viewport-adaptive quiver fields", () => {
  it("normalizes arrow lengths when requested while keeping magnitude coloring", () => {
    const pFn = (_x: number, y: number) => -y;
    const qFn = (x: number) => x;
    const raw = buildQuiverSegmentsWithRange(
      pFn,
      qFn,
      tDefault,
      640,
      480,
      12,
      1.0,
      [0.1, 0.2, 0.3, 0.9],
      true,
      "plasma",
      { normalize: false, headSize: 1.0 },
    );
    const norm = buildQuiverSegmentsWithRange(
      pFn,
      qFn,
      tDefault,
      640,
      480,
      12,
      1.0,
      [0.1, 0.2, 0.3, 0.9],
      true,
      "plasma",
      { normalize: true, headSize: 1.0 },
    );
    assert.ok(raw && norm);
    assert.equal(raw.segments.length, norm.segments.length);

    // Shaft segments are every 3rd segment starting at index 0
    const shaftLens = (segs: typeof raw.segments) =>
      segs
        .filter((_, idx) => idx % 3 === 0)
        .map((s) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1));

    const rawLens = shaftLens(raw.segments);
    const normLens = shaftLens(norm.segments);
    assert.ok(Math.max(...rawLens) - Math.min(...rawLens) > 5);
    assert.ok(Math.max(...normLens) - Math.min(...normLens) < 1e-6);

    // Magnitude coloring still varies across normalized arrows
    const uniqueColors = new Set(
      norm.segments
        .filter((_, idx) => idx % 3 === 0)
        .map((s) => `${s.color[0].toFixed(2)},${s.color[1].toFixed(2)}`),
    );
    assert.ok(uniqueColors.size >= 4);
  });

  it("scales arrowhead length and keeps density consistent across zoom levels", () => {
    const pFn = () => 1;
    const qFn = () => 0.5;
    const small = buildQuiverSegmentsWithRange(
      pFn,
      qFn,
      tDefault,
      640,
      480,
      12,
      1.0,
      [0, 0, 0, 1],
      false,
      "viridis",
      { normalize: true, headSize: 0.5 },
    )!;
    const large = buildQuiverSegmentsWithRange(
      pFn,
      qFn,
      tDefault,
      640,
      480,
      12,
      1.0,
      [0, 0, 0, 1],
      false,
      "viridis",
      { normalize: true, headSize: 1.8 },
    )!;
    const headLenSmall = Math.hypot(
      small.segments[1].x2 - small.segments[1].x1,
      small.segments[1].y2 - small.segments[1].y1,
    );
    const headLenLarge = Math.hypot(
      large.segments[1].x2 - large.segments[1].x1,
      large.segments[1].y2 - large.segments[1].y1,
    );
    assert.ok(headLenLarge > headLenSmall * 1.8);

    const zoomedOut = sampleQuiverVectors(
      pFn,
      qFn,
      { ...tDefault, scaleX: 1, scaleY: 1 },
      640,
      480,
      12,
    )!;
    const zoomedIn = sampleQuiverVectors(
      pFn,
      qFn,
      { ...tDefault, scaleX: 800, scaleY: 800 },
      640,
      480,
      12,
    )!;
    // Consistent arrow count across 800x zoom change
    assert.ok(
      zoomedOut.vectors.length > 20 && zoomedOut.vectors.length < 400,
      `zoomedOut count=${zoomedOut.vectors.length}`,
    );
    assert.ok(
      Math.abs(zoomedOut.vectors.length - zoomedIn.vectors.length) <
        Math.max(zoomedOut.vectors.length, zoomedIn.vectors.length) * 0.5,
    );
  });
});

describe("RK4 screen-space adaptive streamlines", () => {
  it("traces smooth vortex orbits accurately and supports forward/backward/both", () => {
    const pFn = (_x: number, y: number) => -y;
    const qFn = (x: number) => x;
    const both = computeStreamlines(pFn, qFn, tDefault, 640, 480, baseOpts)!;
    assert.ok(both.streamlines.length >= 6);
    // Verify circular orbit radius stays nearly constant (RK4 accuracy)
    const orbit = both.streamlines.find((s) => s.points.length >= 20);
    assert.ok(orbit);
    const radii = orbit.points.map((p) =>
      Math.hypot(p.x - tDefault.offsetX, p.y - tDefault.offsetY),
    );
    const rMin = Math.min(...radii);
    const rMax = Math.max(...radii);
    assert.ok(
      (rMax - rMin) / Math.max(1, rMax) < 0.06,
      `drift ${rMin}..${rMax}`,
    );

    const fwd = computeStreamlines(pFn, qFn, tDefault, 640, 480, {
      ...baseOpts,
      direction: "forward",
      maxLengthPx: 140,
    })!;
    const bwd = computeStreamlines(pFn, qFn, tDefault, 640, 480, {
      ...baseOpts,
      direction: "backward",
      maxLengthPx: 140,
    })!;
    assert.ok(fwd.streamlines.length > 0 && bwd.streamlines.length > 0);
    // Both forward and backward keep arrowheads oriented along forward (+F) flow
    const ar = bwd.streamlines.flatMap((s) => s.arrows)[0];
    assert.ok(ar);
    // At (x, y) in world coords, screen velocity for (-y, x) is (-y, -x)
    const wx = (ar.x - tDefault.offsetX) / tDefault.scaleX;
    const wy = (tDefault.offsetY - ar.y) / tDefault.scaleY;
    const expectedDx = -wy;
    const expectedDy = -wx;
    const dot = ar.dx * expectedDx + ar.dy * expectedDy;
    assert.ok(dot > 0, `expected forward arrow alignment, got dot=${dot}`);
  });

  it("terminates cleanly at singularities, near-zero regions, and viewport boundaries", () => {
    // Singularity at origin: 1 / (x^2 + y^2)
    const sing = computeStreamlines(
      (x, y) => {
        const r2 = x * x + y * y;
        return r2 < 0.01 ? Number.NaN : x / r2;
      },
      (x, y) => {
        const r2 = x * x + y * y;
        return r2 < 0.01 ? Number.NaN : y / r2;
      },
      tDefault,
      640,
      480,
      { ...baseOpts, maxLengthPx: 400 },
    )!;
    assert.ok(sing.streamlines.length > 0);
    for (const s of sing.streamlines) {
      for (const p of s.points) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
        assert.ok(p.x >= -6 && p.x <= 646 && p.y >= -6 && p.y <= 486);
      }
    }

    // Zero field returns null gracefully
    const zero = computeStreamlines(
      () => 0,
      () => 0,
      tDefault,
      640,
      480,
      baseOpts,
    );
    assert.equal(zero, null);
  });

  it("keeps screen-space density consistent across large zoom changes and emits GPU segments", () => {
    const pFn = (x: number, y: number) => Math.sin(y);
    const qFn = (x: number, y: number) => Math.cos(x);
    const s1 = computeStreamlines(
      pFn,
      qFn,
      { ...tDefault, scaleX: 10, scaleY: 10 },
      640,
      480,
      baseOpts,
    )!;
    const s2 = computeStreamlines(
      pFn,
      qFn,
      { ...tDefault, scaleX: 250, scaleY: 250 },
      640,
      480,
      baseOpts,
    )!;
    assert.equal(s1.sepPx, s2.sepPx);
    assert.ok(s1.streamlines.length > 5 && s2.streamlines.length > 5);

    const builtUniform = buildStreamlineSegmentsWithRange(
      pFn,
      qFn,
      tDefault,
      640,
      480,
      [0.2, 0.4, 0.8, 1],
      { ...baseOpts, colorByMagnitude: false, lineWidth: 2.4 },
    )!;
    const builtRamp = buildStreamlineSegmentsWithRange(
      pFn,
      qFn,
      tDefault,
      640,
      480,
      [0.2, 0.4, 0.8, 1],
      { ...baseOpts, colorByMagnitude: true, lineWidth: 2.4 },
    )!;
    assert.ok(builtUniform.segments.length > 0);
    assert.ok(Math.abs(builtUniform.segments[0].halfWidth - 1.2) < 1e-6);
    const rampColors = new Set(
      builtRamp.segments.map(
        (s) => `${s.color[0].toFixed(2)},${s.color[1].toFixed(2)}`,
      ),
    );
    assert.ok(rampColors.size >= 4);
  });
});
