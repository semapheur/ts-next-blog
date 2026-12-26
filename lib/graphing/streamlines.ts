import type { RampId } from "./ramp";
import {
  getWorldBounds,
  sampleColormap,
  screenToWorld,
  type Scalar2DEvaluator,
} from "./mathEngine";
import type {
  RGBA,
  StreamlineDirection,
  StrokeSegmentInstance,
  ViewTransform,
} from "./types";

export const DEFAULT_QUIVER_SETTINGS = {
  density: 14,
  scale: 0.9,
  normalize: false,
  headSize: 1.0,
  colorByMagnitude: true,
} as const;

export const DEFAULT_STREAMLINE_SETTINGS = {
  streamDensity: 10,
  streamMaxLength: 320,
  streamStepSize: 5,
  streamDirection: "both" as StreamlineDirection,
  streamShowArrows: true,
  streamArrowSize: 1.0,
  streamArrowSpacing: 95,
  streamLineWidth: 1.4,
  streamColorByMagnitude: true,
} as const;

export interface StreamlineOptions {
  density: number;
  maxLengthPx: number;
  stepSizePx: number;
  direction: StreamlineDirection;
  showArrows: boolean;
  arrowSize: number;
  arrowSpacingPx: number;
  lineWidth: number;
  colorByMagnitude: boolean;
  rampId?: RampId;
}

export interface StreamlinePoint {
  /** Screen X (CSS px) */
  x: number;
  /** Screen Y (CSS px) */
  y: number;
  /** True mathematical field magnitude ||F(x, y)|| */
  mag: number;
}

export interface StreamlineArrow {
  /** Screen X of arrow tip (CSS px) */
  x: number;
  /** Screen Y of arrow tip (CSS px) */
  y: number;
  /** Unit screen-space forward flow direction X */
  dx: number;
  /** Unit screen-space forward flow direction Y */
  dy: number;
  /** True mathematical field magnitude ||F|| at arrow */
  mag: number;
}

export interface StreamlineCurve {
  id: number;
  /** Points ordered consistently along forward (+F) flow direction */
  points: StreamlinePoint[];
  /** Flow arrowheads placed at regular screen-space arc-length intervals */
  arrows: StreamlineArrow[];
  lengthPx: number;
  closed: boolean;
}

export interface StreamlineComputeResult {
  streamlines: StreamlineCurve[];
  minMag: number;
  maxMag: number;
  /** Screen-space minimum separation (px) used for spacing enforcement */
  sepPx: number;
}

export interface StreamlineSegmentBuildResult {
  segments: StrokeSegmentInstance[];
  minMag: number;
  maxMag: number;
  streamlineCount: number;
}

interface SpatialCellEntry {
  x: number;
  y: number;
  id: number;
  order: number;
}

class ScreenSpaceHashGrid {
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;
  readonly #buckets: SpatialCellEntry[][];

  constructor(width: number, height: number, cellSize: number) {
    this.cellSize = Math.max(8, cellSize);
    this.cols = Math.max(1, Math.ceil(width / this.cellSize) + 2);
    this.rows = Math.max(1, Math.ceil(height / this.cellSize) + 2);
    this.#buckets = Array.from({ length: this.cols * this.rows }, () => []);
  }

  #cellCoords(x: number, y: number): { cx: number; cy: number } {
    return {
      cx: Math.max(
        0,
        Math.min(this.cols - 1, Math.floor(x / this.cellSize) + 1),
      ),
      cy: Math.max(
        0,
        Math.min(this.rows - 1, Math.floor(y / this.cellSize) + 1),
      ),
    };
  }

  insert(x: number, y: number, id: number, order: number): void {
    const { cx, cy } = this.#cellCoords(x, y);
    this.#buckets[cy * this.cols + cx].push({ x, y, id, order });
  }

  /**
   * Returns true if any committed sample is within `radius` px.
   * When `ignoreId` is supplied, samples from that same streamline are ignored.
   */
  hasNeighborWithin(
    x: number,
    y: number,
    radius: number,
    ignoreId = -1,
  ): boolean {
    const r2 = radius * radius;
    const { cx, cy } = this.#cellCoords(x, y);
    const span = Math.max(1, Math.ceil(radius / this.cellSize));
    const x0 = Math.max(0, cx - span);
    const x1 = Math.min(this.cols - 1, cx + span);
    const y0 = Math.max(0, cy - span);
    const y1 = Math.min(this.rows - 1, cy + span);

    for (let gy = y0; gy <= y1; gy++) {
      const rowOffset = gy * this.cols;
      for (let gx = x0; gx <= x1; gx++) {
        const bucket = this.#buckets[rowOffset + gx];
        for (let i = 0; i < bucket.length; i++) {
          const entry = bucket[i];
          if (entry.id === ignoreId) continue;
          const dx = entry.x - x;
          const dy = entry.y - y;
          if (dx * dx + dy * dy < r2) return true;
        }
      }
    }
    return false;
  }
}

interface ScreenVelSample {
  dx: number;
  dy: number;
  mag: number;
}

const MAX_STREAMLINES = 340;
const MAX_STEPS_PER_BRANCH = 240;
const MAX_TOTAL_SEGMENTS = 14000;
const ABSOLUTE_SINGULARITY_CAP = 1e12;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Computes evenly spaced, viewport-adaptive RK4 streamlines in screen space.
 *
 * Integrating with respect to normalized screen-space arc length keeps step
 * accuracy, curvature smoothness, and minimum line separation visually
 * consistent across arbitrary zoom levels and anisotropic axis scaling.
 */
export function computeStreamlines(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  options: StreamlineOptions,
): StreamlineComputeResult | null {
  if (width <= 8 || height <= 8) return null;
  const sxAbs = Math.abs(transform.scaleX);
  const syAbs = Math.abs(transform.scaleY);
  if (
    !Number.isFinite(sxAbs) ||
    !Number.isFinite(syAbs) ||
    sxAbs <= 0 ||
    syAbs <= 0
  ) {
    return null;
  }

  const density = clamp(options.density, 3, 24);
  // Screen-space separation (px): adapts total streamline count to visible area
  const sepPx = clamp(320 / density, 14, 80);
  const sepTestPx = sepPx * 0.62;
  const selfSepPx = sepPx * 0.48;
  const stepPx = clamp(options.stepSizePx, 1.5, 20);
  const maxLenPx = clamp(options.maxLengthPx, 30, 1200);
  const maxSteps = Math.min(
    MAX_STEPS_PER_BRANCH,
    Math.max(8, Math.ceil(maxLenPx / stepPx)),
  );
  const minAcceptLenPx = Math.max(10, Math.min(24, stepPx * 2.5));
  const padPx = 4;

  // Pre-scan visible domain to establish magnitude range & singularity/zero thresholds
  const probeCols = 24;
  const probeRows = Math.max(
    12,
    Math.round((probeCols * height) / Math.max(1, width)),
  );
  const bounds = getWorldBounds(transform, width, height);
  const probeMags: number[] = [];
  let refMaxMag = 0;
  for (let r = 0; r < probeRows; r++) {
    const wy =
      bounds.yMax - ((bounds.yMax - bounds.yMin) * (r + 0.5)) / probeRows;
    for (let c = 0; c < probeCols; c++) {
      const wx =
        bounds.xMin + ((bounds.xMax - bounds.xMin) * (c + 0.5)) / probeCols;
      const vx = pFn(wx, wy);
      const vy = qFn(wx, wy);
      if (!Number.isFinite(vx) || !Number.isFinite(vy)) continue;
      const m = Math.hypot(vx, vy);
      if (!Number.isFinite(m) || m > ABSOLUTE_SINGULARITY_CAP) continue;
      if (m > 0) {
        probeMags.push(m);
        if (m > refMaxMag) refMaxMag = m;
      }
    }
  }
  if (probeMags.length === 0 || refMaxMag <= 1e-12) return null;

  probeMags.sort((a, b) => a - b);
  const medianMag = probeMags[Math.floor(probeMags.length * 0.5)];
  const zeroEps = Math.max(1e-8, Math.min(medianMag * 0.01, refMaxMag * 1e-4));
  // Reject extreme spikes near poles/singularities relative to typical field strength
  const singularityCap = Math.min(
    ABSOLUTE_SINGULARITY_CAP,
    Math.max(refMaxMag * 1e3, medianMag * 1e5, 1e6),
  );

  const sampleUnitScreen = (sx: number, sy: number): ScreenVelSample | null => {
    const world = screenToWorld(sx, sy, transform);
    if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) return null;
    const vx = pFn(world.x, world.y);
    const vy = qFn(world.x, world.y);
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) return null;
    const mag = Math.hypot(vx, vy);
    if (!Number.isFinite(mag) || mag < zeroEps || mag > singularityCap)
      return null;
    // Map world velocity into screen coordinates (inverted Y, anisotropic scale)
    const svx = vx * transform.scaleX;
    const svy = -vy * transform.scaleY;
    const sMag = Math.hypot(svx, svy);
    if (!Number.isFinite(sMag) || sMag < 1e-10) return null;
    return { dx: svx / sMag, dy: svy / sMag, mag };
  };

  const rk4Step = (
    sx: number,
    sy: number,
    sign: 1 | -1,
    hMag: number,
  ): { x: number; y: number; dx: number; dy: number; mag: number } | null => {
    const h = hMag * sign;
    const k1 = sampleUnitScreen(sx, sy);
    if (!k1) return null;

    const k2 = sampleUnitScreen(sx + 0.5 * h * k1.dx, sy + 0.5 * h * k1.dy);
    if (!k2) return null;

    const k3 = sampleUnitScreen(sx + 0.5 * h * k2.dx, sy + 0.5 * h * k2.dy);
    if (!k3) return null;

    const k4 = sampleUnitScreen(sx + h * k3.dx, sy + h * k3.dy);
    if (!k4) return null;

    const mx = (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx) / 6;
    const my = (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy) / 6;
    const mLen = Math.hypot(mx, my);
    // Opposing RK4 stages indicate a discontinuity, branch cut, or critical point
    if (!Number.isFinite(mLen) || mLen < 0.25) return null;

    const udx = mx / mLen;
    const udy = my / mLen;
    const nx = sx + h * udx;
    const ny = sy + h * udy;
    const endSample = sampleUnitScreen(nx, ny);
    if (!endSample) return null;

    return {
      x: nx,
      y: ny,
      dx: udx,
      dy: udy,
      mag: endSample.mag,
    };
  };

  const grid = new ScreenSpaceHashGrid(width, height, sepPx);
  const streamlines: StreamlineCurve[] = [];
  let totalSegments = 0;
  let globalMinMag = Number.POSITIVE_INFINITY;
  let globalMaxMag = 0;

  // Build viewport-bounded seed candidates ordered center-out for balanced visual coverage
  const seedStep = sepPx * 0.85;
  const seedCols = Math.max(
    1,
    Math.floor((width - seedStep * 0.5) / seedStep) + 1,
  );
  const seedRows = Math.max(
    1,
    Math.floor((height - seedStep * 0.5) / seedStep) + 1,
  );
  const seeds: Array<{ x: number; y: number; dist2: number }> = [];
  const centerX = width * 0.5;
  const centerY = height * 0.5;
  const offX = (width - (seedCols - 1) * seedStep) * 0.5;
  const offY = (height - (seedRows - 1) * seedStep) * 0.5;

  for (let r = 0; r < seedRows; r++) {
    const sy = offY + r * seedStep;
    if (sy < 0 || sy > height) continue;
    for (let c = 0; c < seedCols; c++) {
      // Subtle staggered offset breaks artificial horizontal alignment
      const sx = offX + c * seedStep + (r & 1 ? seedStep * 0.5 : 0);
      if (sx < 0 || sx > width) continue;
      const dx = sx - centerX;
      const dy = sy - centerY;
      seeds.push({ x: sx, y: sy, dist2: dx * dx + dy * dy });
    }
  }
  seeds.sort((a, b) => a.dist2 - b.dist2);

  // Local self-collision check uses recent stride to keep closed orbits clean
  const hitsRecentSelf = (
    pts: StreamlinePoint[],
    nx: number,
    ny: number,
    minGapIdx: number,
    radius: number,
  ): boolean => {
    const limit = pts.length - minGapIdx;
    if (limit <= 0) return false;
    const r2 = radius * radius;
    for (let i = 0; i < limit; i++) {
      const dx = pts[i].x - nx;
      const dy = pts[i].y - ny;
      if (dx * dx + dy * dy < r2) return true;
    }
    return false;
  };

  const traceBranch = (
    startX: number,
    startY: number,
    startMag: number,
    sign: 1 | -1,
    streamId: number,
    budgetLenPx: number,
    originX: number,
    originY: number,
  ): { pts: StreamlinePoint[]; lenPx: number; closed: boolean } => {
    const pts: StreamlinePoint[] = [{ x: startX, y: startY, mag: startMag }];
    let cx = startX;
    let cy = startY;
    let prevDx = 0;
    let prevDy = 0;
    let lenPx = 0;
    let closed = false;

    const branchSteps = Math.min(maxSteps, Math.ceil(budgetLenPx / stepPx));
    for (let step = 0; step < branchSteps; step++) {
      const next = rk4Step(cx, cy, sign, stepPx);
      if (!next) break;

      // Stop on abrupt direction reversal (singularity / cut)
      if (step > 0 && next.dx * prevDx + next.dy * prevDy < -0.45) break;

      // Enforce viewport clipping (avoid generating off-screen geometry)
      if (
        next.x < -padPx ||
        next.x > width + padPx ||
        next.y < -padPx ||
        next.y > height + padPx
      ) {
        // Interpolate the clipped segment to land cleanly on the viewport boundary
        const tCandidates: number[] = [];
        const dx = next.x - cx;
        const dy = next.y - cy;
        if (next.x < -padPx && dx < 0) tCandidates.push((-padPx - cx) / dx);
        if (next.x > width + padPx && dx > 0)
          tCandidates.push((width + padPx - cx) / dx);
        if (next.y < -padPx && dy < 0) tCandidates.push((-padPx - cy) / dy);
        if (next.y > height + padPx && dy > 0)
          tCandidates.push((height + padPx - cy) / dy);
        const tClip =
          tCandidates.length > 0 ? clamp(Math.min(...tCandidates), 0, 1) : 0;
        if (tClip > 0.05) {
          const ex = cx + dx * tClip;
          const ey = cy + dy * tClip;
          pts.push({ x: ex, y: ey, mag: next.mag });
          lenPx += Math.hypot(ex - cx, ey - cy);
        }
        break;
      }

      // Close loop cleanly if returning to the seed origin
      if (step >= 6 && lenPx > sepPx * 1.4) {
        const distOrigin = Math.hypot(next.x - originX, next.y - originY);
        if (distOrigin <= Math.max(stepPx * 0.95, 5)) {
          pts.push({ x: originX, y: originY, mag: startMag });
          lenPx += Math.hypot(originX - cx, originY - cy);
          closed = true;
          break;
        }
      }

      // Prevent overlap with previously committed streamlines
      if (
        step > 0 &&
        grid.hasNeighborWithin(next.x, next.y, sepTestPx, streamId)
      ) {
        break;
      }

      // Prevent tight self-spiraling overlap
      const minGapIdx = Math.max(6, Math.ceil((sepPx * 1.3) / stepPx));
      if (hitsRecentSelf(pts, next.x, next.y, minGapIdx, selfSepPx)) {
        break;
      }

      pts.push({ x: next.x, y: next.y, mag: next.mag });
      lenPx += Math.hypot(next.x - cx, next.y - cy);
      cx = next.x;
      cy = next.y;
      prevDx = next.dx;
      prevDy = next.dy;

      if (lenPx >= budgetLenPx) break;
    }

    return { pts, lenPx, closed };
  };

  let nextId = 1;
  for (let s = 0; s < seeds.length; s++) {
    if (
      streamlines.length >= MAX_STREAMLINES ||
      totalSegments >= MAX_TOTAL_SEGMENTS
    ) {
      break;
    }
    const seed = seeds[s];
    if (grid.hasNeighborWithin(seed.x, seed.y, sepPx)) continue;

    const s0 = sampleUnitScreen(seed.x, seed.y);
    if (!s0) continue;

    const id = nextId++;
    let points: StreamlinePoint[];
    let lengthPx = 0;
    let closed = false;

    if (options.direction === "forward") {
      const fwd = traceBranch(
        seed.x,
        seed.y,
        s0.mag,
        1,
        id,
        maxLenPx,
        seed.x,
        seed.y,
      );
      points = fwd.pts;
      lengthPx = fwd.lenPx;
      closed = fwd.closed;
    } else if (options.direction === "backward") {
      const bwd = traceBranch(
        seed.x,
        seed.y,
        s0.mag,
        -1,
        id,
        maxLenPx,
        seed.x,
        seed.y,
      );
      // Reverse so polyline points are always ordered along forward (+F) flow
      bwd.pts.reverse();
      points = bwd.pts;
      lengthPx = bwd.lenPx;
      closed = bwd.closed;
    } else {
      const halfBudget = maxLenPx * 0.5;
      const fwd = traceBranch(
        seed.x,
        seed.y,
        s0.mag,
        1,
        id,
        halfBudget,
        seed.x,
        seed.y,
      );
      if (fwd.closed) {
        points = fwd.pts;
        lengthPx = fwd.lenPx;
        closed = true;
      } else {
        const bwd = traceBranch(
          seed.x,
          seed.y,
          s0.mag,
          -1,
          id,
          halfBudget,
          seed.x,
          seed.y,
        );
        bwd.pts.reverse();
        // Drop duplicate seed point where backward and forward join
        if (bwd.pts.length > 0) bwd.pts.pop();
        points = bwd.pts.concat(fwd.pts);
        lengthPx = bwd.lenPx + fwd.lenPx;
      }
    }

    if (points.length < 2 || lengthPx < minAcceptLenPx) continue;

    // Commit samples to spatial grid spaced roughly every ~0.35 * sepPx
    const insertStride = Math.max(1, Math.floor((sepPx * 0.35) / stepPx));
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.mag < globalMinMag) globalMinMag = p.mag;
      if (p.mag > globalMaxMag) globalMaxMag = p.mag;
      if (i % insertStride === 0 || i === points.length - 1) {
        grid.insert(p.x, p.y, id, i);
      }
    }

    // Place directional arrowheads along forward (+F) arc length
    const arrows: StreamlineArrow[] = [];
    if (
      options.showArrows &&
      lengthPx >= Math.max(22, 16 * options.arrowSize)
    ) {
      const spacing = clamp(options.arrowSpacingPx, 36, 360);
      let nextArrowDist = Math.min(spacing * 0.5, lengthPx * 0.55);
      let accum = 0;

      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y);
        if (segLen < 1e-4) continue;
        const segStart = accum;
        const segEnd = accum + segLen;
        if (segEnd >= nextArrowDist && nextArrowDist < lengthPx - 6) {
          const t = clamp((nextArrowDist - segStart) / segLen, 0, 1);
          const ax = a.x + (b.x - a.x) * t;
          const ay = a.y + (b.y - a.y) * t;
          // Keep arrowheads visible inside the viewport
          if (ax >= 4 && ax <= width - 4 && ay >= 4 && ay <= height - 4) {
            arrows.push({
              x: ax,
              y: ay,
              dx: (b.x - a.x) / segLen,
              dy: (b.y - a.y) / segLen,
              mag: a.mag + (b.mag - a.mag) * t,
            });
          }
          nextArrowDist += spacing;
        }
        accum = segEnd;
      }
    }

    streamlines.push({ id, points, arrows, lengthPx, closed });
    totalSegments += points.length - 1;
  }

  if (streamlines.length === 0 || globalMaxMag <= 0) return null;

  return {
    streamlines,
    minMag: Number.isFinite(globalMinMag) ? globalMinMag : 0,
    maxMag: globalMaxMag,
    sepPx,
  };
}

/**
 * Generates GPU stroke segments (line bodies + optional flow arrowheads) from
 * computed streamlines. Uses true field magnitude for ramp coloring when enabled.
 */
export function buildStreamlineSegmentsWithRange(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  color: RGBA,
  options: StreamlineOptions,
): StreamlineSegmentBuildResult | null {
  const result = computeStreamlines(
    pFn,
    qFn,
    transform,
    width,
    height,
    options,
  );
  if (!result) return null;

  const { streamlines, minMag, maxMag } = result;
  const rampId: RampId = options.rampId ?? "plasma";
  const halfWidth = Math.max(0.35, options.lineWidth * 0.5);
  const headLen = clamp(6.5 * options.arrowSize, 3.5, 18);
  const headAngle = 0.54;
  const cos = Math.cos(headAngle);
  const sin = Math.sin(headAngle);
  const invMaxMag = maxMag > 0 ? 1 / maxMag : 1;
  const segments: StrokeSegmentInstance[] = [];

  const colorForMag = (mag: number): RGBA => {
    if (!options.colorByMagnitude) return color;
    const t = clamp(mag * invMaxMag, 0, 1);
    const [r, g, b] = sampleColormap(t, rampId);
    return [r / 255, g / 255, b / 255, color[3]];
  };

  for (let s = 0; s < streamlines.length; s++) {
    const curve = streamlines[s];
    const pts = curve.points;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segColor = colorForMag(0.5 * (a.mag + b.mag));
      segments.push({
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        halfWidth,
        color: segColor,
      });
    }

    if (options.showArrows) {
      const arrowHw = Math.max(halfWidth * 1.05, 0.85);
      for (let i = 0; i < curve.arrows.length; i++) {
        const ar = curve.arrows[i];
        const arrowColor = colorForMag(ar.mag);
        segments.push({
          x1: ar.x,
          y1: ar.y,
          x2: ar.x - headLen * (ar.dx * cos - ar.dy * sin),
          y2: ar.y - headLen * (ar.dx * sin + ar.dy * cos),
          halfWidth: arrowHw,
          color: arrowColor,
        });
        segments.push({
          x1: ar.x,
          y1: ar.y,
          x2: ar.x - headLen * (ar.dx * cos + ar.dy * sin),
          y2: ar.y - headLen * (-ar.dx * sin + ar.dy * cos),
          halfWidth: arrowHw,
          color: arrowColor,
        });
      }
    }
  }

  return {
    segments,
    minMag,
    maxMag,
    streamlineCount: streamlines.length,
  };
}
