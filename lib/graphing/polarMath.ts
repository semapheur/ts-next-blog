import { compile, parse, type MathNode } from "mathjs";
import {
  formatTickLabel,
  formatValue,
  niceGridUnit,
  worldToScreen,
  type CompiledResult,
  type ScalarEvaluator,
} from "./mathEngine";
import type {
  AngleUnit,
  FillTriangleVertex,
  PolarDerivativeResult,
  PolarIntegralResult,
  RGBA,
  SnapHit,
  StrokeSegmentInstance,
  TextCallout,
  ThemePalette,
  ViewTransform,
} from "./types";

const TWO_PI = Math.PI * 2;
const DEG_PER_RAD = 180 / Math.PI;
const RAD_PER_DEG = Math.PI / 180;

const ALLOWED_CONSTANTS = new Set([
  "pi",
  "e",
  "tau",
  "phi",
  "i",
  "E",
  "LN2",
  "LN10",
  "LOG2E",
  "LOG10E",
  "SQRT1_2",
  "SQRT2",
]);

export function degToRad(deg: number): number {
  return deg * RAD_PER_DEG;
}

export function radToDeg(rad: number): number {
  return rad * DEG_PER_RAD;
}

export function toRadians(angle: number, unit: AngleUnit): number {
  return unit === "deg" ? angle * RAD_PER_DEG : angle;
}

export function fromRadians(angleRad: number, unit: AngleUnit): number {
  return unit === "deg" ? angleRad * DEG_PER_RAD : angleRad;
}

export function convertAngle(
  angle: number,
  from: AngleUnit,
  to: AngleUnit,
): number {
  if (from === to) return angle;
  return from === "rad" ? radToDeg(angle) : degToRad(angle);
}

export function normalizeAngle(angle: number, unit: AngleUnit): number {
  const period = unit === "deg" ? 360 : TWO_PI;
  let a = angle % period;
  if (a < 0) a += period;
  if (Math.abs(a - period) < 1e-12) return 0;
  return a;
}

export function unwrapAngleNear(
  targetAngle: number,
  referenceAngle: number,
  unit: AngleUnit,
): number {
  const period = unit === "deg" ? 360 : TWO_PI;
  const delta = targetAngle - referenceAngle;
  return targetAngle - Math.round(delta / period) * period;
}

export function cartesianToPolar(
  x: number,
  y: number,
  unit: AngleUnit,
): { r: number; theta: number } {
  const r = Math.hypot(x, y);
  const thetaRad = Math.atan2(y, x);
  return {
    r,
    theta: normalizeAngle(fromRadians(thetaRad, unit), unit),
  };
}

export function polarToCartesian(
  r: number,
  theta: number,
  unit: AngleUnit,
): { x: number; y: number } {
  const rad = toRadians(theta, unit);
  return {
    x: r * Math.cos(rad),
    y: r * Math.sin(rad),
  };
}

export function formatAngle(angle: number, unit: AngleUnit): string {
  if (!Number.isFinite(angle)) return "—";
  if (unit === "deg") {
    const rounded =
      Math.abs(angle - Math.round(angle)) < 0.05
        ? Math.round(angle).toString()
        : formatValue(angle, 1);
    return `${rounded}°`;
  }
  return formatValue(angle, 2);
}

export function formatDualCoords(
  x: number,
  y: number,
  unit: AngleUnit,
  overridePolar?: { r: number; theta: number },
): string {
  const p = overridePolar ?? cartesianToPolar(x, y, unit);
  return `r=${formatValue(p.r, 2)} θ=${formatAngle(p.theta, unit)} · (${formatValue(x, 2)}, ${formatValue(y, 2)})`;
}

function toFiniteReal(val: unknown): number {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : Number.NaN;
  }
  if (typeof val === "bigint") {
    const n = Number(val);
    return Number.isFinite(n) ? n : Number.NaN;
  }
  if (val && typeof val === "object") {
    const maybeComplex = val as { re?: number; im?: number };
    if (
      typeof maybeComplex.re === "number" &&
      typeof maybeComplex.im === "number"
    ) {
      if (
        Math.abs(maybeComplex.im) < 1e-9 &&
        Number.isFinite(maybeComplex.re)
      ) {
        return maybeComplex.re;
      }
      return Number.NaN;
    }
  }
  return Number.NaN;
}

function validateThetaVariables(ast: MathNode): string | null {
  let unknown: string | null = null;
  const fnNames = new Set<string>();
  ast.traverse((node, _path, parent) => {
    if (unknown) return;
    if (
      parent &&
      parent.type === "FunctionNode" &&
      (parent as { fn?: MathNode }).fn === node
    ) {
      if (node.type === "SymbolNode") {
        fnNames.add((node as unknown as { name: string }).name);
      }
      return;
    }
    if (node.type === "SymbolNode") {
      const name = (node as unknown as { name: string }).name;
      if (
        name !== "theta" &&
        !ALLOWED_CONSTANTS.has(name) &&
        !fnNames.has(name)
      ) {
        unknown = name;
      }
    }
  });
  return unknown ? `Unknown symbol "${unknown}"` : null;
}

/**
 * Compiles a polar expression r(theta) via mathjs.
 * Accepts both `theta` and `θ`. The returned evaluator always accepts an angle
 * in **radians**, so polar geometry, derivatives, and area integrals stay
 * mathematically invariant across rad/deg display toggles.
 */
export function compilePolarFunction(
  expression: string,
): CompiledResult<ScalarEvaluator> {
  const normalized = expression.trim().replaceAll("θ", "theta");
  if (!normalized) {
    return {
      ok: false,
      evaluator: null,
      tex: "",
      error: "Expression is required",
    };
  }
  try {
    const ast = parse(normalized);
    const varError = validateThetaVariables(ast);
    if (varError) {
      return { ok: false, evaluator: null, tex: "", error: varError };
    }
    const compiled = compile(normalized);
    let tex = normalized;
    try {
      tex = ast.toTex({ parenthesis: "auto" });
    } catch {
      tex = normalized;
    }
    const scope = { theta: 0 };
    const evaluator: ScalarEvaluator = (thetaRad: number) => {
      scope.theta = thetaRad;
      try {
        return toFiniteReal(compiled.evaluate(scope));
      } catch {
        return Number.NaN;
      }
    };
    return { ok: true, evaluator, tex, error: null };
  } catch (err) {
    return {
      ok: false,
      evaluator: null,
      tex: "",
      error: err instanceof Error ? err.message : "Invalid expression",
    };
  }
}

/** Evaluates a polar expression with an angle supplied in the given unit. */
export function evaluatePolarInUnit(
  fn: ScalarEvaluator,
  angle: number,
  unit: AngleUnit,
): number {
  return fn(toRadians(angle, unit));
}

// ============================================================================
// Exact 2D Segment & Triangle Clipping (Liang-Barsky / Sutherland-Hodgman)
// ============================================================================

export function clipSegmentRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): [number, number, number, number] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;

  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };

  if (
    !clip(-dx, x1 - minX) ||
    !clip(dx, maxX - x1) ||
    !clip(-dy, y1 - minY) ||
    !clip(dy, maxY - y1)
  ) {
    return null;
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

interface Pt2 {
  x: number;
  y: number;
}

function clipPolyEdge(
  pts: Pt2[],
  inside: (p: Pt2) => boolean,
  intersect: (a: Pt2, b: Pt2) => Pt2,
): Pt2[] {
  if (pts.length === 0) return [];
  const out: Pt2[] = [];
  let prev = pts[pts.length - 1];
  let prevIn = inside(prev);
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const currIn = inside(curr);
    if (currIn) {
      if (!prevIn) out.push(intersect(prev, curr));
      out.push(curr);
    } else if (prevIn) {
      out.push(intersect(prev, curr));
    }
    prev = curr;
    prevIn = currIn;
  }
  return out;
}

function clipTriangleToRect(
  a: Pt2,
  b: Pt2,
  c: Pt2,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): Pt2[] {
  let poly: Pt2[] = [a, b, c];
  poly = clipPolyEdge(
    poly,
    (p) => p.x >= minX,
    (p, q) => {
      const t = (minX - p.x) / (q.x - p.x || 1e-12);
      return { x: minX, y: p.y + t * (q.y - p.y) };
    },
  );
  poly = clipPolyEdge(
    poly,
    (p) => p.x <= maxX,
    (p, q) => {
      const t = (maxX - p.x) / (q.x - p.x || 1e-12);
      return { x: maxX, y: p.y + t * (q.y - p.y) };
    },
  );
  poly = clipPolyEdge(
    poly,
    (p) => p.y >= minY,
    (p, q) => {
      const t = (minY - p.y) / (q.y - p.y || 1e-12);
      return { x: p.x + t * (q.x - p.x), y: minY };
    },
  );
  poly = clipPolyEdge(
    poly,
    (p) => p.y <= maxY,
    (p, q) => {
      const t = (maxY - p.y) / (q.y - p.y || 1e-12);
      return { x: p.x + t * (q.x - p.x), y: maxY };
    },
  );
  return poly;
}

// ============================================================================
// Polar Ticks & Labels
// ============================================================================

const RAD_SPOKE_LABELS = [
  "0",
  "π/6",
  "π/3",
  "π/2",
  "2π/3",
  "5π/6",
  "π",
  "7π/6",
  "4π/3",
  "3π/2",
  "5π/3",
  "11π/6",
];

export function computePolarTicks(
  transform: ViewTransform,
  width: number,
  height: number,
  unit: AngleUnit,
  theme: ThemePalette,
): TextCallout[] {
  if (width <= 0 || height <= 0) return [];
  const labels: TextCallout[] = [];
  const scaleAvg = Math.sqrt(transform.scaleX * transform.scaleY);
  const majorR = niceGridUnit(68 / scaleAvg);

  const origin = worldToScreen(0, 0, transform);
  const corners = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
  const cornerRadii = corners.map((c) => {
    const wx = (c.x - transform.offsetX) / transform.scaleX;
    const wy = (transform.offsetY - c.y) / transform.scaleY;
    return Math.hypot(wx, wy);
  });
  const maxR = Math.max(...cornerRadii);
  const originInside =
    origin.x >= 0 && origin.x <= width && origin.y >= 0 && origin.y <= height;
  let minR = 0;
  if (!originInside) {
    const cx = Math.max(0, Math.min(width, origin.x));
    const cy = Math.max(0, Math.min(height, origin.y));
    minR = Math.hypot(
      (cx - transform.offsetX) / transform.scaleX,
      (transform.offsetY - cy) / transform.scaleY,
    );
  }

  // Concentric radial ring labels along the positive x-axis (clamped vertically if off-screen)
  const startK = Math.max(1, Math.floor(minR / majorR));
  const endK = Math.min(startK + 80, Math.ceil(maxR / majorR));
  const clampedY = Math.max(18, Math.min(height - 16, origin.y));
  for (let k = startK; k <= endK; k++) {
    const r = k * majorR;
    const px = origin.x + r * transform.scaleX;
    if (px >= 28 && px <= width - 28) {
      labels.push({
        text: formatTickLabel(r, majorR),
        x: px,
        y: clampedY + (clampedY > height - 30 ? -12 : 12),
        alignX: "center",
        alignY: clampedY > height - 30 ? "bottom" : "top",
        color: theme.labelText,
        bg: theme.labelBg,
        fontSizePx: 10.5,
      });
    }
  }

  // Angular spoke labels placed neatly inside the viewport border along each 30° ray
  const padX = 24;
  const padY = 18;
  const minX = padX;
  const maxX = Math.max(padX + 1, width - padX);
  const minY = padY;
  const maxY = Math.max(padY + 1, height - padY);

  // Prefer placing labels on the largest ring comfortably inside the viewport when centered
  const ringPxCandidates = [
    Math.min(
      origin.x - minX,
      maxX - origin.x,
      origin.y - minY,
      maxY - origin.y,
    ),
  ];
  const useRingRadius = originInside && ringPxCandidates[0] > 90;
  const ringWorld = useRingRadius
    ? Math.max(
        majorR,
        Math.floor(ringPxCandidates[0] / scaleAvg / majorR) * majorR,
      )
    : 0;

  for (let i = 0; i < 12; i++) {
    const deg = i * 30;
    const rad = degToRad(deg);
    const dirX = Math.cos(rad);
    const dirY = Math.sin(rad);
    const text = unit === "deg" ? `${deg}°` : RAD_SPOKE_LABELS[i];

    let lx = 0;
    let ly = 0;
    let ok = false;

    if (useRingRadius) {
      const p = worldToScreen(dirX * ringWorld, dirY * ringWorld, transform);
      const nudge = 16;
      const px = p.x + dirX * nudge;
      const py = p.y - dirY * nudge + (i === 0 ? -14 : 0);
      if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
        lx = px;
        ly = py;
        ok = true;
      }
    }

    if (!ok) {
      // Intersect ray from origin with inset viewport box
      const farWorld = maxR * 1.5 + 10;
      const far = worldToScreen(dirX * farWorld, dirY * farWorld, transform);
      const seg = clipSegmentRect(
        origin.x,
        origin.y,
        far.x,
        far.y,
        minX,
        minY,
        maxX,
        maxY,
      );
      if (seg) {
        lx = seg[2];
        ly = seg[3];
        // Avoid duplicating right on top of the pole if pole sits near an edge
        if (Math.hypot(lx - origin.x, ly - origin.y) > 36) {
          ok = true;
        }
      }
    }

    if (ok) {
      // Skip 0° if it sits right over a radial tick label along +x
      if (i === 0 && !useRingRadius && Math.abs(ly - clampedY) < 22) continue;
      labels.push({
        text,
        x: lx,
        y: ly,
        alignX: "center",
        alignY: "middle",
        color: theme.axis,
        bg: theme.labelBg,
        fontSizePx: 11,
      });
    }
  }

  return labels;
}

// ============================================================================
// Adaptive Polar Curve Sampling (with Asymptote Clipping)
// ============================================================================

function polarPointScreen(
  fn: ScalarEvaluator,
  thetaRad: number,
  transform: ViewTransform,
): { r: number; x: number; y: number; sx: number; sy: number } | null {
  const r = fn(thetaRad);
  if (!Number.isFinite(r)) return null;
  const x = r * Math.cos(thetaRad);
  const y = r * Math.sin(thetaRad);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const sx = transform.offsetX + x * transform.scaleX;
  const sy = transform.offsetY - y * transform.scaleY;
  if (!Number.isFinite(sx) || !Number.isFinite(sy)) return null;
  return { r, x, y, sx, sy };
}

/**
 * Adaptively samples a polar curve r(theta) over [thetaMinRad, thetaMaxRad]
 * and clips every emitted segment to the padded viewport so polar asymptotes
 * (such as r = sec(theta) or r = tan(theta)) break cleanly without spikes.
 */
export function samplePolarCurve(
  fn: ScalarEvaluator,
  thetaMinRad: number,
  thetaMaxRad: number,
  transform: ViewTransform,
  width: number,
  height: number,
  color: RGBA,
  halfWidth = 1.25,
): StrokeSegmentInstance[] {
  if (
    !Number.isFinite(thetaMinRad) ||
    !Number.isFinite(thetaMaxRad) ||
    thetaMaxRad <= thetaMinRad ||
    width <= 0 ||
    height <= 0
  ) {
    return [];
  }

  const span = thetaMaxRad - thetaMinRad;
  const baseSteps = Math.max(
    96,
    Math.min(720, Math.ceil((span / TWO_PI) * 240)),
  );
  const dTheta = span / baseSteps;
  const pad = 24;
  const minX = -pad;
  const minY = -pad;
  const maxX = width + pad;
  const maxY = height + pad;
  const segments: StrokeSegmentInstance[] = [];
  const maxScreenSpan = Math.hypot(width, height) * 1.25;

  const emitClipped = (
    p1: { sx: number; sy: number },
    p2: { sx: number; sy: number },
  ) => {
    const clipped = clipSegmentRect(
      p1.sx,
      p1.sy,
      p2.sx,
      p2.sy,
      minX,
      minY,
      maxX,
      maxY,
    );
    if (!clipped) return;
    const [x1, y1, x2, y2] = clipped;
    if (Math.hypot(x2 - x1, y2 - y1) < 0.05) return;
    segments.push({ x1, y1, x2, y2, halfWidth, color });
  };

  const subdivide = (
    t0: number,
    p0: ReturnType<typeof polarPointScreen>,
    t1: number,
    p1: ReturnType<typeof polarPointScreen>,
    depth: number,
  ) => {
    const tm = (t0 + t1) * 0.5;
    const pm = polarPointScreen(fn, tm, transform);

    // Discontinuity / missing branch handling
    if (!p0 || !p1) {
      if (depth > 0 && (p0 || p1 || pm)) {
        subdivide(t0, p0, tm, pm, depth - 1);
        subdivide(tm, pm, t1, p1, depth - 1);
      }
      return;
    }

    const r0Abs = Math.abs(p0.r);
    const r1Abs = Math.abs(p1.r);
    const distPx = Math.hypot(p1.sx - p0.sx, p1.sy - p0.sy);
    const bothOutsideSameSide =
      (p0.sx < minX && p1.sx < minX) ||
      (p0.sx > maxX && p1.sx > maxX) ||
      (p0.sy < minY && p1.sy < minY) ||
      (p0.sy > maxY && p1.sy > maxY);

    if (!pm) {
      if (depth > 0) {
        subdivide(t0, p0, tm, pm, depth - 1);
        subdivide(tm, pm, t1, p1, depth - 1);
      }
      return;
    }

    // Detect likely polar asymptote (huge radius jump)
    const rJump = Math.abs(p1.r - p0.r);
    const isPoleJump =
      distPx > maxScreenSpan * 0.45 &&
      rJump > Math.max(12, Math.min(r0Abs, r1Abs) * 1.5);

    if (isPoleJump) {
      if (depth <= 0) {
        // Drop the cross-asymptote jump completely
        return;
      }
      subdivide(t0, p0, tm, pm, depth - 1);
      subdivide(tm, pm, t1, p1, depth - 1);
      return;
    }

    if (bothOutsideSameSide && distPx < maxScreenSpan && depth <= 2) {
      // Nothing visible inside viewport
      if (
        (pm.sx < minX && p0.sx < minX) ||
        (pm.sx > maxX && p0.sx > maxX) ||
        (pm.sy < minY && p0.sy < minY) ||
        (pm.sy > maxY && p0.sy > maxY)
      ) {
        return;
      }
    }

    // Midpoint deviation from straight chord in screen pixels
    const mx = (p0.sx + p1.sx) * 0.5;
    const my = (p0.sy + p1.sy) * 0.5;
    const deviation = Math.hypot(pm.sx - mx, pm.sy - my);

    if (depth > 0 && (deviation > 0.75 || distPx > 28)) {
      subdivide(t0, p0, tm, pm, depth - 1);
      subdivide(tm, pm, t1, p1, depth - 1);
      return;
    }

    // Guard against final un-resolved pole jump
    if (
      distPx > maxScreenSpan &&
      Math.abs(pm.r) > Math.max(r0Abs, r1Abs) * 1.8
    ) {
      return;
    }

    emitClipped(p0, pm);
    emitClipped(pm, p1);
  };

  let prevT = thetaMinRad;
  let prevP = polarPointScreen(fn, prevT, transform);
  for (let i = 1; i <= baseSteps; i++) {
    const currT = i === baseSteps ? thetaMaxRad : thetaMinRad + i * dTheta;
    const currP = polarPointScreen(fn, currT, transform);
    subdivide(prevT, prevP, currT, currP, 5);
    prevT = currT;
    prevP = currP;
  }

  return segments;
}

// ============================================================================
// Polar Pointer Snapping
// ============================================================================

export interface CompiledPolarCurve {
  id: string;
  color: string;
  thetaMinRad: number;
  thetaMaxRad: number;
  fn: ScalarEvaluator;
}

export function findClosestPolarSnapPoint(
  curves: CompiledPolarCurve[],
  screenX: number,
  screenY: number,
  unit: AngleUnit,
  transform: ViewTransform,
  thresholdPx: number,
): SnapHit | null {
  let best: SnapHit | null = null;
  let bestDist = thresholdPx;
  const phi = (Math.sqrt(5) - 1) * 0.5;

  const distAt = (fn: ScalarEvaluator, thetaRad: number): number => {
    const r = fn(thetaRad);
    if (!Number.isFinite(r)) return Number.POSITIVE_INFINITY;
    const sx = transform.offsetX + r * Math.cos(thetaRad) * transform.scaleX;
    const sy = transform.offsetY - r * Math.sin(thetaRad) * transform.scaleY;
    return Math.hypot(sx - screenX, sy - screenY);
  };

  for (const curve of curves) {
    const { thetaMinRad, thetaMaxRad, fn } = curve;
    if (thetaMaxRad <= thetaMinRad) continue;
    const span = thetaMaxRad - thetaMinRad;
    const steps = Math.max(
      120,
      Math.min(600, Math.ceil((span / TWO_PI) * 240)),
    );
    const dt = span / steps;

    let minT = thetaMinRad;
    let minD = Number.POSITIVE_INFINITY;
    let prevD = distAt(fn, thetaMinRad);
    if (prevD < minD) {
      minD = prevD;
      minT = thetaMinRad;
    }

    const candidates: number[] = [];
    let prevPrevD = Number.POSITIVE_INFINITY;
    for (let i = 1; i <= steps; i++) {
      const t = i === steps ? thetaMaxRad : thetaMinRad + i * dt;
      const d = distAt(fn, t);
      if (d < minD) {
        minD = d;
        minT = t;
      }
      if (
        i >= 2 &&
        prevD <= prevPrevD &&
        prevD <= d &&
        prevD < bestDist * 2.5
      ) {
        candidates.push(thetaMinRad + (i - 1) * dt);
      }
      prevPrevD = prevD;
      prevD = d;
    }

    if (candidates.length === 0 && minD < bestDist * 2.5) {
      candidates.push(minT);
    }

    for (const seed of candidates) {
      // Golden-section refinement in [seed - dt, seed + dt]
      let a = Math.max(thetaMinRad, seed - dt);
      let b = Math.min(thetaMaxRad, seed + dt);
      let c = b - phi * (b - a);
      let d = a + phi * (b - a);
      let fc = distAt(fn, c);
      let fd = distAt(fn, d);
      for (let iter = 0; iter < 18; iter++) {
        if (fc < fd) {
          b = d;
          d = c;
          fd = fc;
          c = b - phi * (b - a);
          fc = distAt(fn, c);
        } else {
          a = c;
          c = d;
          fc = fd;
          d = a + phi * (b - a);
          fd = distAt(fn, d);
        }
      }
      const bestT = (a + b) * 0.5;
      const r = fn(bestT);
      if (!Number.isFinite(r)) continue;
      const x = r * Math.cos(bestT);
      const y = r * Math.sin(bestT);
      const sx = transform.offsetX + x * transform.scaleX;
      const sy = transform.offsetY - y * transform.scaleY;
      const dist = Math.hypot(sx - screenX, sy - screenY);
      if (dist <= bestDist) {
        bestDist = dist;
        best = {
          functionId: curve.id,
          x,
          y,
          screenX: sx,
          screenY: sy,
          distancePx: dist,
          color: curve.color,
          r,
          theta: fromRadians(bestT, unit),
        };
      }
    }
  }

  return best;
}

// ============================================================================
// Polar Derivatives & Tangent Lines
// ============================================================================

export function computePolarDerivative(
  fn: ScalarEvaluator,
  theta: number,
  unit: AngleUnit,
): PolarDerivativeResult {
  const thetaRad = toRadians(theta, unit);
  const r = fn(thetaRad);
  if (!Number.isFinite(r)) {
    return {
      r: null,
      theta,
      x: null,
      y: null,
      drDtheta: null,
      dxDtheta: null,
      dyDtheta: null,
      slope: null,
      vertical: false,
      differentiable: false,
      reason: "Undefined at θ",
    };
  }

  const x = r * Math.cos(thetaRad);
  const y = r * Math.sin(thetaRad);
  const h = 1e-5;
  const rPlus = fn(thetaRad + h);
  const rMinus = fn(thetaRad - h);
  const rPlus2 = fn(thetaRad + h * 0.5);
  const rMinus2 = fn(thetaRad - h * 0.5);

  if (
    !Number.isFinite(rPlus) ||
    !Number.isFinite(rMinus) ||
    !Number.isFinite(rPlus2) ||
    !Number.isFinite(rMinus2)
  ) {
    return {
      r,
      theta,
      x,
      y,
      drDtheta: null,
      dxDtheta: null,
      dyDtheta: null,
      slope: null,
      vertical: false,
      differentiable: false,
      reason: "Non-differentiable point",
    };
  }

  const dLeft = (r - rMinus) / h;
  const dRight = (rPlus - r) / h;
  const dFine = (rPlus2 - rMinus2) / h;
  const dCoarse = (rPlus - rMinus) / (2 * h);

  // Detect jump discontinuities / sharp cusps
  const scaleRef = Math.max(1, Math.abs(dFine));
  if (Math.abs(dLeft - dRight) > Math.max(25, scaleRef * 3.5)) {
    return {
      r,
      theta,
      x,
      y,
      drDtheta: null,
      dxDtheta: null,
      dyDtheta: null,
      slope: null,
      vertical: false,
      differentiable: false,
      reason: "Cusp / discontinuity",
    };
  }

  if (Math.abs(dFine) > 1e5) {
    return {
      r,
      theta,
      x,
      y,
      drDtheta: null,
      dxDtheta: null,
      dyDtheta: null,
      slope: null,
      vertical: false,
      differentiable: false,
      reason: "Asymptote / infinite r′",
    };
  }

  // Richardson extrapolation for accurate r'(theta)
  const drDtheta = (4 * dFine - dCoarse) / 3;
  const cosT = Math.cos(thetaRad);
  const sinT = Math.sin(thetaRad);
  const dxDtheta = drDtheta * cosT - r * sinT;
  const dyDtheta = drDtheta * sinT + r * cosT;
  const speed = Math.hypot(dxDtheta, dyDtheta);

  if (speed < 1e-6) {
    return {
      r,
      theta,
      x,
      y,
      drDtheta,
      dxDtheta,
      dyDtheta,
      slope: null,
      vertical: false,
      differentiable: false,
      reason: "Stationary / cusp",
    };
  }

  if (Math.abs(dxDtheta) < 1e-5 * Math.max(1, speed)) {
    return {
      r,
      theta,
      x,
      y,
      drDtheta,
      dxDtheta,
      dyDtheta,
      slope: null,
      vertical: true,
      differentiable: true,
    };
  }

  return {
    r,
    theta,
    x,
    y,
    drDtheta,
    dxDtheta,
    dyDtheta,
    slope: dyDtheta / dxDtheta,
    vertical: false,
    differentiable: true,
  };
}

// ============================================================================
// Polar Sector Area Integrals (A = ½ ∫ r(θ)² dθ) & Clipped Fan Geometry
// ============================================================================

function safeRadiusSquared(fn: ScalarEvaluator, thetaRad: number): number {
  const r = fn(thetaRad);
  if (!Number.isFinite(r)) return Number.NaN;
  const sq = 0.5 * r * r;
  return Number.isFinite(sq) ? sq : Number.NaN;
}

function simpson(g: (t: number) => number, a: number, b: number): number {
  const m = (a + b) * 0.5;
  return ((b - a) / 6) * (g(a) + 4 * g(m) + g(b));
}

function adaptiveSimpson(
  g: (t: number) => number,
  a: number,
  b: number,
  eps: number,
  whole: number,
  depth: number,
): number {
  const m = (a + b) * 0.5;
  const left = simpson(g, a, m);
  const right = simpson(g, m, b);
  const delta = left + right - whole;
  if (depth <= 0 || Math.abs(delta) <= 15 * eps) {
    return left + right + delta / 15;
  }
  return (
    adaptiveSimpson(g, a, m, eps * 0.5, left, depth - 1) +
    adaptiveSimpson(g, m, b, eps * 0.5, right, depth - 1)
  );
}

function detectPolarPole(
  fn: ScalarEvaluator,
  t0: number,
  t1: number,
  r0: number,
  r1: number,
): boolean {
  if (!Number.isFinite(r0) || !Number.isFinite(r1)) return true;
  const maxAbs = Math.max(Math.abs(r0), Math.abs(r1));
  if (maxAbs > 1e5) return true;
  if (Math.abs(r1 - r0) < 20) return false;
  // Narrow down with bisection to distinguish steep finite curves from real poles
  let a = t0;
  let b = t1;
  let peak = maxAbs;
  for (let i = 0; i < 14; i++) {
    const m = (a + b) * 0.5;
    const rm = fn(m);
    if (!Number.isFinite(rm) || Math.abs(rm) > 1e5) return true;
    peak = Math.max(peak, Math.abs(rm));
    const ra = Math.abs(fn(a));
    const rb = Math.abs(fn(b));
    if (ra > rb) b = m;
    else a = m;
  }
  return peak > Math.max(500, maxAbs * 10);
}

export function computePolarSectorArea(
  fn: ScalarEvaluator,
  thetaA: number,
  thetaB: number,
  unit: AngleUnit,
): PolarIntegralResult {
  const aRad = toRadians(thetaA, unit);
  const bRad = toRadians(thetaB, unit);
  if (!Number.isFinite(aRad) || !Number.isFinite(bRad)) {
    return {
      valid: false,
      signed: null,
      area: null,
      warning: "Invalid bounds",
    };
  }
  if (Math.abs(bRad - aRad) < 1e-12) {
    return { valid: true, signed: 0, area: 0 };
  }

  const sign = bRad >= aRad ? 1 : -1;
  const lo = Math.min(aRad, bRad);
  const hi = Math.max(aRad, bRad);
  const panels = Math.max(
    48,
    Math.min(240, Math.ceil(((hi - lo) / TWO_PI) * 96)),
  );
  const h = (hi - lo) / panels;
  const g = (t: number) => safeRadiusSquared(fn, t);

  let total = 0;
  let prevT = lo;
  let prevR = fn(lo);
  for (let i = 1; i <= panels; i++) {
    const currT = i === panels ? hi : lo + i * h;
    const currR = fn(currT);
    if (detectPolarPole(fn, prevT, currT, prevR, currR)) {
      return {
        valid: false,
        signed: null,
        area: null,
        warning: "Divergent / pole in sector",
      };
    }
    const whole = simpson(g, prevT, currT);
    const val = adaptiveSimpson(g, prevT, currT, 1e-6, whole, 10);
    if (!Number.isFinite(val)) {
      return {
        valid: false,
        signed: null,
        area: null,
        warning: "Divergent / pole in sector",
      };
    }
    total += val;
    prevT = currT;
    prevR = currR;
  }

  return {
    valid: true,
    signed: sign * total,
    area: Math.abs(total),
  };
}

/**
 * Generates adaptively subdivided pole-to-curve fan triangles clipped against
 * the viewport so polar sectors (including negative-r lobes and poles such as
 * r = sec(theta)) render cleanly with zero drift or jitter.
 */
export function buildPolarSectorTriangles(
  fn: ScalarEvaluator,
  thetaA: number,
  thetaB: number,
  unit: AngleUnit,
  transform: ViewTransform,
  positiveColor: RGBA,
  negativeColor: RGBA,
  viewportWidth: number,
  viewportHeight: number,
): FillTriangleVertex[] {
  const aRad = toRadians(thetaA, unit);
  const bRad = toRadians(thetaB, unit);
  if (
    !Number.isFinite(aRad) ||
    !Number.isFinite(bRad) ||
    Math.abs(bRad - aRad) < 1e-12 ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return [];
  }

  const forward = bRad >= aRad;
  const lo = Math.min(aRad, bRad);
  const hi = Math.max(aRad, bRad);
  const origin = worldToScreen(0, 0, transform);
  const pad = 24;
  const minX = -pad;
  const minY = -pad;
  const maxX = viewportWidth + pad;
  const maxY = viewportHeight + pad;
  const maxScreenSpan = Math.hypot(viewportWidth, viewportHeight) * 1.4;

  const tris: FillTriangleVertex[] = [];

  const pushFanTri = (p1: Pt2, p2: Pt2, isNeg: boolean) => {
    const poly = clipTriangleToRect(origin, p1, p2, minX, minY, maxX, maxY);
    if (poly.length < 3) return;
    const sign = isNeg ? -1 : 1;
    const color = isNeg ? negativeColor : positiveColor;
    for (let i = 1; i < poly.length - 1; i++) {
      tris.push(
        { x: poly[0].x, y: poly[0].y, sign, color },
        { x: poly[i].x, y: poly[i].y, sign, color },
        { x: poly[i + 1].x, y: poly[i + 1].y, sign, color },
      );
    }
  };

  const emitSector = (
    t0: number,
    p0: ReturnType<typeof polarPointScreen>,
    t1: number,
    p1: ReturnType<typeof polarPointScreen>,
    depth: number,
  ) => {
    const tm = (t0 + t1) * 0.5;
    const pm = polarPointScreen(fn, tm, transform);

    if (!p0 || !p1 || !pm) {
      if (depth > 0 && (p0 || p1 || pm)) {
        emitSector(t0, p0, tm, pm, depth - 1);
        emitSector(tm, pm, t1, p1, depth - 1);
      }
      return;
    }

    // Split cleanly across r = 0 sign changes so negative-r lobes hatch sharply
    if (depth > 0 && ((p0.r >= 0 && p1.r < 0) || (p0.r < 0 && p1.r >= 0))) {
      emitSector(t0, p0, tm, pm, depth - 1);
      emitSector(tm, pm, t1, p1, depth - 1);
      return;
    }

    // Guard against polar asymptote jumps
    const edgePx = Math.hypot(p1.sx - p0.sx, p1.sy - p0.sy);
    const rJump = Math.abs(p1.r - p0.r);
    if (edgePx > maxScreenSpan * 0.4 && rJump > 12) {
      if (depth > 0) {
        emitSector(t0, p0, tm, pm, depth - 1);
        emitSector(tm, pm, t1, p1, depth - 1);
      }
      return;
    }

    const mx = (p0.sx + p1.sx) * 0.5;
    const my = (p0.sy + p1.sy) * 0.5;
    const deviation = Math.hypot(pm.sx - mx, pm.sy - my);
    if (depth > 0 && (deviation > 1.2 || edgePx > 32)) {
      emitSector(t0, p0, tm, pm, depth - 1);
      emitSector(tm, pm, t1, p1, depth - 1);
      return;
    }

    const negLeft = forward ? pm.r < 0 : pm.r >= 0;
    pushFanTri({ x: p0.sx, y: p0.sy }, { x: pm.sx, y: pm.sy }, negLeft);
    pushFanTri({ x: pm.sx, y: pm.sy }, { x: p1.sx, y: p1.sy }, negLeft);
  };

  const baseSteps = Math.max(
    48,
    Math.min(360, Math.ceil(((hi - lo) / TWO_PI) * 160)),
  );
  const dt = (hi - lo) / baseSteps;
  let prevT = lo;
  let prevP = polarPointScreen(fn, prevT, transform);
  for (let i = 1; i <= baseSteps; i++) {
    const currT = i === baseSteps ? hi : lo + i * dt;
    const currP = polarPointScreen(fn, currT, transform);
    emitSector(prevT, prevP, currT, currP, 5);
    prevT = currT;
    prevP = currP;
  }

  return tris;
}
