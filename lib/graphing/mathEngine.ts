import { compile, parse, type EvalFunction, type MathNode } from "mathjs";
import {
  computeScaledAxisTicks,
  displayToMath,
  displayToMath2D,
  getDisplayBounds2D,
  isAnyAxisNonlinear2D,
  isLinearAxis,
  mathToDisplay,
  mathToDisplay2D,
  transformDirection2D,
  type AxisScaling2D,
} from "./axisScaling";
import { getRampDef, makeRamp, type RampId } from "./ramp";
import type {
  AxisLayout,
  ConcavityKind,
  DerivativeResult,
  ExtremumPoint,
  FillTriangleVertex,
  HeatmapColormap,
  InflectionPoint,
  IntegralResult,
  IntersectionPoint,
  RGBA,
  RootPoint,
  SnapHit,
  StrokeSegmentInstance,
  TickLabelItem,
  ViewTransform,
  WorldBounds,
} from "./types";

export type ScalarEvaluator = (x: number) => number;
export type Scalar2DEvaluator = (x: number, y: number) => number;

export interface CompiledResult<T> {
  ok: boolean;
  evaluator: T | null;
  tex: string;
  error: string | null;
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
    // Reject complex numbers with non-negligible imaginary part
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

function validateVariables(
  ast: MathNode,
  allowedVars: Set<string>,
  paramValues?: Record<string, number>,
): string | null {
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
        !allowedVars.has(name) &&
        !ALLOWED_CONSTANTS.has(name) &&
        !fnNames.has(name) &&
        !(
          paramValues && Object.prototype.hasOwnProperty.call(paramValues, name)
        )
      ) {
        unknown = name;
      }
    }
  });
  return unknown ? `Unknown symbol "${unknown}"` : null;
}

function safeCompile(
  expression: string,
  allowedVars: string[],
  paramValues?: Record<string, number>,
): { compiled: EvalFunction | null; tex: string; error: string | null } {
  const trimmed = expression.trim();
  if (!trimmed) {
    return { compiled: null, tex: "", error: "Expression is required" };
  }
  try {
    const ast = parse(trimmed);
    const varError = validateVariables(ast, new Set(allowedVars), paramValues);
    if (varError) {
      return { compiled: null, tex: "", error: varError };
    }
    const compiled = compile(trimmed);
    let tex = trimmed;
    try {
      tex = ast.toTex({ parenthesis: "auto" });
    } catch {
      tex = trimmed;
    }
    return { compiled, tex, error: null };
  } catch (err) {
    return {
      compiled: null,
      tex: "",
      error: err instanceof Error ? err.message : "Invalid expression",
    };
  }
}

export function compileRealFunction(
  expression: string,
  paramValues?: Record<string, number>,
): CompiledResult<ScalarEvaluator> {
  const { compiled, tex, error } = safeCompile(expression, ["x"], paramValues);
  if (!compiled || error) {
    return { ok: false, evaluator: null, tex, error };
  }
  const scope: Record<string, number> = { ...(paramValues ?? {}), x: 0 };
  const evaluator: ScalarEvaluator = (x: number) => {
    scope.x = x;
    try {
      return toFiniteReal(compiled.evaluate(scope));
    } catch {
      return Number.NaN;
    }
  };
  return { ok: true, evaluator, tex, error: null };
}

export function compileParametricFunction(
  expression: string,
  paramValues?: Record<string, number>,
): CompiledResult<ScalarEvaluator> {
  const { compiled, tex, error } = safeCompile(expression, ["t"], paramValues);
  if (!compiled || error) {
    return { ok: false, evaluator: null, tex, error };
  }
  const scope: Record<string, number> = { ...(paramValues ?? {}), t: 0 };
  const evaluator: ScalarEvaluator = (t: number) => {
    scope.t = t;
    try {
      return toFiniteReal(compiled.evaluate(scope));
    } catch {
      return Number.NaN;
    }
  };
  return { ok: true, evaluator, tex, error: null };
}

export function compileScalarField(
  expression: string,
  paramValues?: Record<string, number>,
): CompiledResult<Scalar2DEvaluator> {
  const { compiled, tex, error } = safeCompile(
    expression,
    ["x", "y"],
    paramValues,
  );
  if (!compiled || error) {
    return { ok: false, evaluator: null, tex, error };
  }
  const scope: Record<string, number> = { ...(paramValues ?? {}), x: 0, y: 0 };
  const evaluator: Scalar2DEvaluator = (x: number, y: number) => {
    scope.x = x;
    scope.y = y;
    try {
      return toFiniteReal(compiled.evaluate(scope));
    } catch {
      return Number.NaN;
    }
  };
  return { ok: true, evaluator, tex, error: null };
}

export function worldToScreen(
  wx: number,
  wy: number,
  t: ViewTransform,
): { x: number; y: number } {
  if (t.axisScaling && isAnyAxisNonlinear2D(t.axisScaling)) {
    const d = mathToDisplay2D(wx, wy, t.axisScaling);
    return {
      x: d.x * t.scaleX + t.offsetX,
      y: -d.y * t.scaleY + t.offsetY,
    };
  }
  return {
    x: wx * t.scaleX + t.offsetX,
    y: -wy * t.scaleY + t.offsetY,
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  t: ViewTransform,
): { x: number; y: number } {
  const dx = (sx - t.offsetX) / t.scaleX;
  const dy = (t.offsetY - sy) / t.scaleY;
  if (t.axisScaling && isAnyAxisNonlinear2D(t.axisScaling)) {
    return displayToMath2D(dx, dy, t.axisScaling);
  }
  return { x: dx, y: dy };
}

export function getWorldBounds(
  t: ViewTransform,
  width: number,
  height: number,
): WorldBounds {
  const db = getDisplayBounds2D(t, width, height);
  if (t.axisScaling && isAnyAxisNonlinear2D(t.axisScaling)) {
    const xMin = displayToMath(db.xMin, t.axisScaling.x);
    const xMax = displayToMath(db.xMax, t.axisScaling.x);
    const yMin = displayToMath(db.yMin, t.axisScaling.y);
    const yMax = displayToMath(db.yMax, t.axisScaling.y);
    return {
      xMin: Math.min(xMin, xMax),
      xMax: Math.max(xMin, xMax),
      yMin: Math.min(yMin, yMax),
      yMax: Math.max(yMin, yMax),
    };
  }
  return db;
}

export function zoomAtPoint(
  t: ViewTransform,
  screenX: number,
  screenY: number,
  factor: number,
  minScale = 2,
  maxScale = 1e6,
): ViewTransform {
  // Keep zoom anchored in display space so the mathematical coordinate under the cursor stays pinned
  const dispX = (screenX - t.offsetX) / t.scaleX;
  const dispY = (t.offsetY - screenY) / t.scaleY;
  const scaleX = Math.max(minScale, Math.min(maxScale, t.scaleX * factor));
  const scaleY = Math.max(minScale, Math.min(maxScale, t.scaleY * factor));
  return {
    scaleX,
    scaleY,
    offsetX: screenX - dispX * scaleX,
    offsetY: screenY + dispY * scaleY,
    ...(t.axisScaling ? { axisScaling: t.axisScaling } : {}),
  };
}

export type Axis2D = "x" | "y";

/**
 * Returns the screen-space Y position of the horizontal X/Re axis and X position
 * of the vertical Y/Im axis, matching computeTicks clamping for cross & border layouts.
 */
export function getAxisScreenPositions2D(
  t: ViewTransform,
  width: number,
  height: number,
  axisLayout: "cross" | "border",
): { xAxisY: number; yAxisX: number } {
  const edgePad = 14;
  if (axisLayout === "border") {
    return { xAxisY: height, yAxisX: 0 };
  }
  const scaling = t.axisScaling;
  const hasLogX = scaling?.x.mode === "log";
  const hasLogY = scaling?.y.mode === "log";
  const dispZeroX = !hasLogX && scaling ? mathToDisplay(0, scaling.x) : 0;
  const dispZeroY = !hasLogY && scaling ? mathToDisplay(0, scaling.y) : 0;
  const originX = hasLogX ? -1 : dispZeroX * t.scaleX + t.offsetX;
  const originY = hasLogY ? height + 1 : t.offsetY - dispZeroY * t.scaleY;
  let xAxisY = originY;
  if (originY < edgePad + 4) {
    xAxisY = 0;
  } else if (originY > height - 26) {
    xAxisY = height;
  }
  let yAxisX = originX;
  if (originX < 44) {
    yAxisX = 0;
  } else if (originX > width - edgePad - 4) {
    yAxisX = width;
  }
  return { xAxisY, yAxisX };
}

/**
 * Detects whether the pointer is closer to the horizontal (x) or vertical (y) 2D axis.
 */
export function detectNearestAxis2D(
  pointer: { x: number; y: number },
  t: ViewTransform,
  width: number,
  height: number,
  axisLayout: "cross" | "border",
): Axis2D {
  const { xAxisY, yAxisX } = getAxisScreenPositions2D(
    t,
    width,
    height,
    axisLayout,
  );
  const distToXAxis = Math.abs(pointer.y - xAxisY);
  const distToYAxis = Math.abs(pointer.x - yAxisX);
  return distToXAxis <= distToYAxis ? "x" : "y";
}

/**
 * Scales only the selected 2D axis anchored at the pointer coordinate, preserving
 * the other axis scale/offset and the aspect ratio of the plot viewport.
 */
export function scaleTransformAxisAtPoint(
  t: ViewTransform,
  axis: Axis2D,
  screenX: number,
  screenY: number,
  factor: number,
  minScale = 2,
  maxScale = 1e6,
): ViewTransform {
  const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
  if (axis === "x") {
    const dispX = (screenX - t.offsetX) / t.scaleX;
    const scaleX = Math.max(
      minScale,
      Math.min(maxScale, t.scaleX * safeFactor),
    );
    return {
      scaleX,
      scaleY: t.scaleY,
      offsetX: screenX - dispX * scaleX,
      offsetY: t.offsetY,
      ...(t.axisScaling ? { axisScaling: t.axisScaling } : {}),
    };
  }
  const dispY = (t.offsetY - screenY) / t.scaleY;
  const scaleY = Math.max(minScale, Math.min(maxScale, t.scaleY * safeFactor));
  return {
    scaleX: t.scaleX,
    scaleY,
    offsetX: t.offsetX,
    offsetY: screenY + dispY * scaleY,
    ...(t.axisScaling ? { axisScaling: t.axisScaling } : {}),
  };
}

export function niceGridUnit(minWorldLength: number): number {
  if (!Number.isFinite(minWorldLength) || minWorldLength <= 0) return 1;
  const exp = Math.floor(Math.log10(minWorldLength));
  const pow10 = 10 ** exp;
  const normalized = minWorldLength / pow10;
  if (normalized <= 1) return pow10;
  if (normalized <= 2) return 2 * pow10;
  if (normalized <= 5) return 5 * pow10;
  return 10 * pow10;
}

export function formatTickLabel(value: number, step: number): string {
  if (Math.abs(value) < step * 1e-6) return "0";
  const abs = Math.abs(value);
  if (abs >= 1e5 || (abs > 0 && abs < 1e-4)) {
    return value.toExponential(1).replace(/\.0e/, "e");
  }
  const decimals = Math.max(
    0,
    Math.min(6, Math.ceil(-Math.log10(step) + 1e-9)),
  );
  const fixed = value.toFixed(decimals);
  return fixed.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

export function formatValue(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.abs(value) < 1e-10 ? 0 : value;
  const abs = Math.abs(rounded);
  if (abs >= 1e6 || (abs > 0 && abs < 1e-4)) {
    return rounded.toExponential(Math.max(1, digits - 1));
  }
  const s = rounded.toFixed(digits);
  return s.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

export function computeAxisTicks(
  t: ViewTransform,
  width: number,
  height: number,
  axisLayout: AxisLayout,
  minPixelSpacing = 68,
): { majorX: number; majorY: number; ticks: TickLabelItem[] } {
  const majorX = niceGridUnit(minPixelSpacing / t.scaleX);
  const majorY = niceGridUnit(minPixelSpacing / t.scaleY);
  const bounds = getWorldBounds(t, width, height);
  const ticks: TickLabelItem[] = [];

  const edgePad = 8;
  const tickLen = 5;
  const originX = t.offsetX;
  const originY = t.offsetY;

  const xStart = Math.ceil(bounds.xMin / majorX) * majorX;
  const xCount = Math.min(60, Math.floor((bounds.xMax - xStart) / majorX) + 1);

  const yStart = Math.ceil(bounds.yMin / majorY) * majorY;
  const yCount = Math.min(60, Math.floor((bounds.yMax - yStart) / majorY) + 1);

  // Determine X-axis tick label anchor Y coordinate and clamping state
  let xAxisY = originY;
  let xClamped = false;
  let xAlignY: "top" | "bottom" = "top";
  let xLabelY = originY + 8;
  let xTickY1 = originY - tickLen;
  let xTickY2 = originY + tickLen;

  if (axisLayout === "border") {
    xAxisY = height;
    xClamped = true;
    xAlignY = "bottom";
    xLabelY = height - 8;
    xTickY1 = height - tickLen;
    xTickY2 = height;
  } else {
    if (originY < edgePad + 4) {
      xAxisY = 0;
      xClamped = true;
      xAlignY = "top";
      xLabelY = edgePad;
      xTickY1 = 0;
      xTickY2 = tickLen;
    } else if (originY > height - 26) {
      xAxisY = height;
      xClamped = true;
      xAlignY = "bottom";
      xLabelY = height - edgePad;
      xTickY1 = height - tickLen;
      xTickY2 = height;
    }
  }

  // Determine Y-axis tick label anchor X coordinate and clamping state
  let yAxisX = originX;
  let yClamped = false;
  let yAlignX: "left" | "right" = "right";
  let yLabelX = originX - 8;
  let yTickX1 = originX - tickLen;
  let yTickX2 = originX + tickLen;

  if (axisLayout === "border") {
    yAxisX = 0;
    yClamped = true;
    yAlignX = "left";
    yLabelX = 8;
    yTickX1 = 0;
    yTickX2 = tickLen;
  } else {
    if (originX < 44) {
      yAxisX = 0;
      yClamped = true;
      yAlignX = "left";
      yLabelX = edgePad;
      yTickX1 = 0;
      yTickX2 = tickLen;
    } else if (originX > width - edgePad - 4) {
      yAxisX = width;
      yClamped = true;
      yAlignX = "right";
      yLabelX = width - edgePad;
      yTickX1 = width - tickLen;
      yTickX2 = width;
    }
  }

  const originVisible = axisLayout === "cross" && !xClamped && !yClamped;

  if (t.axisScaling && isAnyAxisNonlinear2D(t.axisScaling)) {
    const db = getDisplayBounds2D(t, width, height);
    const xTicks = computeScaledAxisTicks(
      db.xMin,
      db.xMax,
      width,
      t.axisScaling.x,
      minPixelSpacing,
    );
    const yTicks = computeScaledAxisTicks(
      db.yMin,
      db.yMax,
      height,
      t.axisScaling.y,
      minPixelSpacing,
    );
    const zeroXInView =
      t.axisScaling.x.mode !== "log" &&
      originX >= 44 &&
      originX <= width - edgePad - 4;
    const zeroYInView =
      t.axisScaling.y.mode !== "log" &&
      originY >= edgePad + 4 &&
      originY <= height - 26;
    const effXClamped = axisLayout === "border" || !zeroYInView;
    const effYClamped = axisLayout === "border" || !zeroXInView;
    const effXLabelY =
      axisLayout === "border"
        ? height - 8
        : zeroYInView
          ? originY + 8
          : originY < edgePad + 4
            ? edgePad
            : height - edgePad;
    const effXAlignY: "top" | "bottom" =
      axisLayout === "border"
        ? "bottom"
        : zeroYInView || originY < edgePad + 4
          ? "top"
          : "bottom";
    const effXTickY1 =
      axisLayout === "border"
        ? height - tickLen
        : zeroYInView
          ? originY - tickLen
          : originY < edgePad + 4
            ? 0
            : height - tickLen;
    const effXTickY2 =
      axisLayout === "border"
        ? height
        : zeroYInView
          ? originY + tickLen
          : originY < edgePad + 4
            ? tickLen
            : height;
    const effYLabelX =
      axisLayout === "border"
        ? 8
        : zeroXInView
          ? originX - 8
          : originX < 44
            ? edgePad
            : width - edgePad;
    const effYAlignX: "left" | "right" =
      axisLayout === "border"
        ? "left"
        : zeroXInView
          ? "right"
          : originX < 44
            ? "left"
            : "right";
    const effYTickX1 =
      axisLayout === "border"
        ? 0
        : zeroXInView
          ? originX - tickLen
          : originX < 44
            ? 0
            : width - tickLen;
    const effYTickX2 =
      axisLayout === "border"
        ? tickLen
        : zeroXInView
          ? originX + tickLen
          : originX < 44
            ? tickLen
            : width;
    const effOriginVisible =
      axisLayout === "cross" && !effXClamped && !effYClamped;

    for (const tk of xTicks) {
      if (!tk.major) continue;
      if (tk.mathValue === 0 && effOriginVisible) continue;
      const sx = tk.displayValue * t.scaleX + t.offsetX;
      if (sx < 14 || sx > width - 14) continue;
      if (effYClamped && axisLayout === "border" && sx < 38) continue;
      ticks.push({
        text: tk.label,
        value: tk.mathValue,
        x: sx,
        y: effXLabelY,
        axis: "x",
        alignX: "center",
        alignY: effXAlignY,
        clamped: effXClamped,
        tickX1: sx,
        tickY1: effXTickY1,
        tickX2: sx,
        tickY2: effXTickY2,
      });
    }
    for (const tk of yTicks) {
      if (!tk.major) continue;
      if (tk.mathValue === 0 && effOriginVisible) continue;
      const sy = t.offsetY - tk.displayValue * t.scaleY;
      if (sy < 12 || sy > height - 12) continue;
      if (effXClamped && axisLayout === "border" && sy > height - 26) continue;
      ticks.push({
        text: tk.label,
        value: tk.mathValue,
        x: effYLabelX,
        y: sy,
        axis: "y",
        alignX: effYAlignX,
        alignY: "middle",
        clamped: effYClamped,
        tickX1: effYTickX1,
        tickY1: sy,
        tickX2: effYTickX2,
        tickY2: sy,
      });
    }
    return { majorX, majorY, ticks };
  }

  for (let i = 0; i < xCount; i++) {
    const val = xStart + i * majorX;
    const isZero = Math.abs(val) < majorX * 1e-6;
    if (isZero && originVisible) continue;
    const sx = val * t.scaleX + t.offsetX;
    if (sx < 14 || sx > width - 14) continue;
    // Avoid colliding with border Y labels on bottom-left corner
    if (axisLayout === "border" && sx < 38) continue;

    ticks.push({
      text: formatTickLabel(val, majorX),
      value: val,
      x: sx,
      y: xLabelY,
      axis: "x",
      alignX: "center",
      alignY: xAlignY,
      clamped: xClamped,
      tickX1: sx,
      tickY1: xTickY1,
      tickX2: sx,
      tickY2: xTickY2,
    });
  }

  for (let i = 0; i < yCount; i++) {
    const val = yStart + i * majorY;
    const isZero = Math.abs(val) < majorY * 1e-6;
    if (isZero && originVisible) continue;
    const sy = t.offsetY - val * t.scaleY;
    if (sy < 12 || sy > height - 12) continue;
    if (axisLayout === "border" && sy > height - 26) continue;

    ticks.push({
      text: formatTickLabel(val, majorY),
      value: val,
      x: yLabelX,
      y: sy,
      axis: "y",
      alignX: yAlignX,
      alignY: "middle",
      clamped: yClamped,
      tickX1: yTickX1,
      tickY1: sy,
      tickX2: yTickX2,
      tickY2: sy,
    });
  }

  // Keep origin Axis Y/X lines referenced so unused warnings never occur
  void xAxisY;
  void yAxisX;

  return { majorX, majorY, ticks };
}

/**
 * Clip a screen-space segment to vertical bounds [minY, maxY] using exact
 * linear interpolation so extreme off-screen values never distort SDF strokes.
 */
function clipSegmentY(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  minY: number,
  maxY: number,
): [number, number, number, number] | null {
  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2)
  ) {
    return null;
  }
  let t0 = 0;
  let t1 = 1;
  const dy = y2 - y1;
  if (Math.abs(dy) < 1e-12) {
    if (y1 < minY || y1 > maxY) return null;
    return [x1, y1, x2, y2];
  }
  const rMin = (minY - y1) / dy;
  const rMax = (maxY - y1) / dy;
  if (dy > 0) {
    if (rMin > t0) t0 = rMin;
    if (rMax < t1) t1 = rMax;
  } else {
    if (rMax > t0) t0 = rMax;
    if (rMin < t1) t1 = rMin;
  }
  if (t0 > t1) return null;
  return [x1 + t0 * (x2 - x1), y1 + t0 * dy, x1 + t1 * (x2 - x1), y1 + t1 * dy];
}

function evalScreenY(
  fn: ScalarEvaluator,
  wx: number,
  t: ViewTransform,
): { wy: number; sy: number; finite: boolean } {
  if (!Number.isFinite(wx)) {
    return { wy: Number.NaN, sy: Number.NaN, finite: false };
  }
  const wy = fn(wx);
  if (!Number.isFinite(wy)) {
    return { wy: Number.NaN, sy: Number.NaN, finite: false };
  }
  const nonlinearY =
    t.axisScaling !== undefined && !isLinearAxis(t.axisScaling.y);
  const dy = nonlinearY ? mathToDisplay(wy, t.axisScaling!.y) : wy;
  if (!Number.isFinite(dy) || Math.abs(dy) > 1e12) {
    return { wy: Number.NaN, sy: Number.NaN, finite: false };
  }
  const sy = t.offsetY - dy * t.scaleY;
  if (!Number.isFinite(sy)) {
    return { wy: Number.NaN, sy: Number.NaN, finite: false };
  }
  return { wy, sy, finite: true };
}

function screenXToMathX(sx: number, t: ViewTransform): number {
  const dx = (sx - t.offsetX) / t.scaleX;
  return t.axisScaling && isAnyAxisNonlinear2D(t.axisScaling)
    ? displayToMath(dx, t.axisScaling.x)
    : dx;
}

/**
 * Sample a real-valued function across [xMin, xMax] in screen space using
 * adaptive subdivision to:
 *  - Extend vertical-asymptote branches (e.g. tan(x), 1/x, 1/x^2) consistently
 *    to the viewport edges without truncated mid-screen spikes or cross-pole lines.
 *  - Split jump discontinuities (e.g. floor(x), sign(x)) cleanly at sub-pixel
 *    precision without drawing false vertical connectors.
 *  - Approach domain boundaries (e.g. sqrt(x), log(x)) accurately.
 *  - Keep steep continuous segments unbroken and clipped cleanly to the viewport.
 */
export function sampleRealFunction(
  fn: ScalarEvaluator,
  t: ViewTransform,
  width: number,
  height: number,
  color: RGBA,
  halfWidth = 1.4,
  stepPx = 1.5,
  dashPeriod?: number,
): StrokeSegmentInstance[] {
  const segments: StrokeSegmentInstance[] = [];
  if (
    width <= 0 ||
    height <= 0 ||
    !Number.isFinite(t.scaleX) ||
    !Number.isFinite(t.scaleY) ||
    t.scaleX <= 0 ||
    t.scaleY <= 0
  ) {
    return segments;
  }

  const effectiveStep = Math.max(1, Math.min(3, stepPx));
  const count = Math.max(64, Math.ceil(width / effectiveStep));
  const padPx = Math.max(20, Math.ceil(halfWidth * 4 + 12));
  const minY = -padPx;
  const maxY = height + padPx;
  const subdivideThresholdPx = Math.max(10, Math.min(18, height * 0.03));
  const maxDepth = 18;
  const maxSegments = 24000;
  const maxEvalsPerInterval = 96;
  const jumpDropPx = Math.max(4, halfWidth * 2.5);

  // Golden-ratio jittered interior fractions across (0, 1) to avoid phase locking
  // with periodic functions during high-frequency sub-pixel sampling.
  const ENV_COUNT = 21;
  const envFracs: number[] = [];
  for (let k = 0; k < ENV_COUNT; k++) {
    const jitter = (((k + 1) * 0.6180339887498949) % 1) - 0.5;
    envFracs.push((k + 0.5 + jitter * 0.55) / ENV_COUNT);
  }

  const emitClipped = (x0: number, sy0: number, x1: number, sy1: number) => {
    if (segments.length >= maxSegments) return;
    const clipped = clipSegmentY(x0, sy0, x1, sy1, minY, maxY);
    if (!clipped) return;
    const seg: StrokeSegmentInstance = {
      x1: clipped[0],
      y1: clipped[1],
      x2: clipped[2],
      y2: clipped[3],
      halfWidth,
      color,
    };
    if (dashPeriod !== undefined && dashPeriod > 0) {
      seg.dashPeriod = dashPeriod;
    }
    segments.push(seg);
  };

  let evalsRemaining = maxEvalsPerInterval;

  const isSameSideOffscreen = (sy0: number, sy1: number) =>
    (sy0 < minY && sy1 < minY) || (sy0 > maxY && sy1 > maxY);

  const isOppositeOffscreen = (sy0: number, sy1: number) =>
    (sy0 < minY && sy1 > maxY) || (sy0 > maxY && sy1 < minY);

  const isOneInOneOut = (sy0: number, sy1: number) => {
    const in0 = sy0 >= minY && sy0 <= maxY;
    const in1 = sy1 >= minY && sy1 <= maxY;
    return in0 !== in1;
  };

  const computeOscillatoryEnvelope = (
    sx0: number,
    sy0: number,
    sx1: number,
    sy1: number,
  ): { envMinSy: number; envMaxSy: number } | null => {
    const spanSx = sx1 - sx0;
    let envMinSy = Math.min(sy0, sy1);
    let envMaxSy = Math.max(sy0, sy1);
    let prevSampleSy = sy0;
    let totalVar = 0;
    let lastDir = 0;
    let reversals = 0;

    for (let k = 0; k < ENV_COUNT; k++) {
      const spx = sx0 + envFracs[k] * spanSx;
      const s = evalScreenY(fn, screenXToMathX(spx, t), t);
      if (!s.finite) return null;
      if (isOppositeOffscreen(prevSampleSy, s.sy)) return null;
      const d = s.sy - prevSampleSy;
      totalVar += Math.abs(d);
      if (Math.abs(d) > 0.8) {
        const dir = d > 0 ? 1 : -1;
        if (lastDir !== 0 && dir !== lastDir) reversals++;
        lastDir = dir;
      }
      if (s.sy < envMinSy) envMinSy = s.sy;
      if (s.sy > envMaxSy) envMaxSy = s.sy;
      prevSampleSy = s.sy;
    }

    if (isOppositeOffscreen(prevSampleSy, sy1)) return null;
    const dEnd = sy1 - prevSampleSy;
    totalVar += Math.abs(dEnd);
    if (Math.abs(dEnd) > 0.8) {
      const dir = dEnd > 0 ? 1 : -1;
      if (lastDir !== 0 && dir !== lastDir) reversals++;
    }

    const spanY = envMaxSy - envMinSy;
    if (reversals < 2 || totalVar <= spanY * 1.2 + 2) {
      return null;
    }

    return { envMinSy, envMaxSy };
  };

  const emitOscillatoryEnvelope = (
    sx0: number,
    sy0: number,
    sx1: number,
    sy1: number,
    envMinSy: number,
    envMaxSy: number,
  ) => {
    if (isSameSideOffscreen(envMinSy, envMaxSy)) return;
    const spanY = envMaxSy - envMinSy;
    if (spanY <= 0.25) {
      emitClipped(sx0, sy0, sx1, sy1);
      return;
    }
    const sxMid = 0.5 * (sx0 + sx1);
    emitClipped(sx0, sy0, sxMid, envMinSy);
    emitClipped(sxMid, envMinSy, sxMid, envMaxSy);
    emitClipped(sxMid, envMaxSy, sx1, sy1);
  };

  const sampleInterval = (
    sx0: number,
    wx0: number,
    sy0: number,
    fin0: boolean,
    sx1: number,
    wx1: number,
    sy1: number,
    fin1: boolean,
    depth: number,
    forceSubdivide = false,
  ) => {
    if (segments.length >= maxSegments) return;

    // Both outside domain / non-finite
    if (!fin0 && !fin1) return;

    // Finite-to-nonfinite transition (domain boundary or exact hit on a pole)
    if (fin0 !== fin1) {
      if (depth >= maxDepth || evalsRemaining <= 0) return;
      evalsRemaining -= 1;
      const smx = 0.5 * (sx0 + sx1);
      const wmx = screenXToMathX(smx, t);
      const mid = evalScreenY(fn, wmx, t);
      if (fin0) {
        if (mid.finite) {
          sampleInterval(
            sx0,
            wx0,
            sy0,
            true,
            smx,
            wmx,
            mid.sy,
            true,
            depth + 1,
          );
          sampleInterval(
            smx,
            wmx,
            mid.sy,
            true,
            sx1,
            wx1,
            sy1,
            false,
            depth + 1,
          );
        } else {
          sampleInterval(
            sx0,
            wx0,
            sy0,
            true,
            smx,
            wmx,
            Number.NaN,
            false,
            depth + 1,
          );
        }
      } else {
        if (mid.finite) {
          sampleInterval(
            sx0,
            wx0,
            sy0,
            false,
            smx,
            wmx,
            mid.sy,
            true,
            depth + 1,
          );
          sampleInterval(
            smx,
            wmx,
            mid.sy,
            true,
            sx1,
            wx1,
            sy1,
            true,
            depth + 1,
          );
        } else {
          sampleInterval(
            smx,
            wmx,
            Number.NaN,
            false,
            sx1,
            wx1,
            sy1,
            true,
            depth + 1,
          );
        }
      }
      return;
    }

    // Both finite and far outside the viewport on the SAME side
    if (!forceSubdivide && isSameSideOffscreen(sy0, sy1)) return;

    const dyPx = Math.abs(sy1 - sy0);
    const needsSubdivide =
      forceSubdivide ||
      isOppositeOffscreen(sy0, sy1) ||
      isOneInOneOut(sy0, sy1) ||
      dyPx > subdivideThresholdPx;

    if (!needsSubdivide) {
      emitClipped(sx0, sy0, sx1, sy1);
      return;
    }

    if (depth >= maxDepth || evalsRemaining <= 0) {
      // Opposite sides of viewport without resolving continuity -> vertical asymptote
      if (isOppositeOffscreen(sy0, sy1)) return;

      // One endpoint inside and one past the edge -> check monotonicity in screen space
      // so valid asymptote branches exit smoothly to the viewport boundary without gaps.
      if (isOneInOneOut(sy0, sy1)) {
        const probe = evalScreenY(fn, screenXToMathX(0.5 * (sx0 + sx1), t), t);
        if (!probe.finite) return;
        const loY = Math.min(sy0, sy1);
        const hiY = Math.max(sy0, sy1);
        if (probe.sy > loY && probe.sy < hiY) {
          emitClipped(sx0, sy0, sx1, sy1);
        }
        return;
      }

      // Both inside viewport with large remaining jump at max depth:
      // distinguish true step discontinuities (floor, sign) from steep continuous
      // transitions (e.g. power axis p > 1 near x = 0, cbrt(x)).
      if (dyPx > jumpDropPx) {
        const probeFracs = [0.05, 0.25, 0.5, 0.75, 0.95];
        const loY = Math.min(sy0, sy1);
        const hiY = Math.max(sy0, sy1);
        const margin = Math.max(1.2, 0.04 * dyPx);
        const spanSx = sx1 - sx0;
        const chain: Array<{ sx: number; sy: number }> = [{ sx: sx0, sy: sy0 }];
        let intermediateCount = 0;
        let allFinite = true;

        for (let k = 0; k < probeFracs.length; k++) {
          const psx = sx0 + probeFracs[k] * spanSx;
          const probe = evalScreenY(fn, screenXToMathX(psx, t), t);
          if (!probe.finite) {
            allFinite = false;
            break;
          }
          if (probe.sy > loY + margin && probe.sy < hiY - margin) {
            intermediateCount++;
          }
          chain.push({ sx: psx, sy: probe.sy });
        }

        if (allFinite && intermediateCount >= 2) {
          chain.push({ sx: sx1, sy: sy1 });
          for (let k = 1; k < chain.length; k++) {
            emitClipped(
              chain[k - 1].sx,
              chain[k - 1].sy,
              chain[k].sx,
              chain[k].sy,
            );
          }
        }
        return;
      }

      emitClipped(sx0, sy0, sx1, sy1);
      return;
    }

    evalsRemaining -= 1;
    const smx = 0.5 * (sx0 + sx1);
    const wmx = screenXToMathX(smx, t);
    const mid = evalScreenY(fn, wmx, t);

    if (!mid.finite) {
      // Direct hit on pole or gap inside the interval: trace both sides cleanly
      sampleInterval(
        sx0,
        wx0,
        sy0,
        true,
        smx,
        wmx,
        Number.NaN,
        false,
        depth + 1,
      );
      sampleInterval(
        smx,
        wmx,
        Number.NaN,
        false,
        sx1,
        wx1,
        sy1,
        true,
        depth + 1,
      );
      return;
    }

    // If a sharp spike appeared at the midpoint between two finite values, keep subdividing
    const midOutsideRange =
      mid.sy < Math.min(sy0, sy1) - subdivideThresholdPx * 0.5 ||
      mid.sy > Math.max(sy0, sy1) + subdivideThresholdPx * 0.5;

    sampleInterval(
      sx0,
      wx0,
      sy0,
      true,
      smx,
      wmx,
      mid.sy,
      true,
      depth + 1,
      midOutsideRange,
    );
    sampleInterval(
      smx,
      wmx,
      mid.sy,
      true,
      sx1,
      wx1,
      sy1,
      true,
      depth + 1,
      midOutsideRange,
    );
  };

  let prevSx = 0;
  let prevWx = screenXToMathX(0, t);
  let prev = evalScreenY(fn, prevWx, t);
  let prevDyPx = 0;
  let prevColWasOscillatory = false;

  for (let i = 1; i <= count; i++) {
    if (segments.length >= maxSegments) break;
    const sx = (i / count) * width;
    const wx = screenXToMathX(sx, t);
    const curr = evalScreenY(fn, wx, t);

    const dyPx = prev.finite && curr.finite ? curr.sy - prev.sy : 0;
    // Catch symmetric even-order poles (e.g. 1/x^2) where consecutive samples sit
    // at nearly the same height on opposite sides after a steep climb/drop.
    const steepTurnaround =
      prev.finite &&
      curr.finite &&
      Math.abs(prevDyPx) > subdivideThresholdPx * 0.7 &&
      ((prevDyPx < 0 && dyPx >= -2) || (prevDyPx > 0 && dyPx <= 2)) &&
      Math.abs(curr.sy - prev.sy) < subdivideThresholdPx;

    let forceColumnSubdivide = steepTurnaround;
    let handledColumn = false;

    if (
      prev.finite &&
      curr.finite &&
      (!isSameSideOffscreen(prev.sy, curr.sy) || prevColWasOscillatory)
    ) {
      if (prevColWasOscillatory || i === 1) {
        const env = computeOscillatoryEnvelope(prevSx, prev.sy, sx, curr.sy);
        if (env) {
          emitOscillatoryEnvelope(
            prevSx,
            prev.sy,
            sx,
            curr.sy,
            env.envMinSy,
            env.envMaxSy,
          );
          prevColWasOscillatory = true;
          handledColumn = true;
        }
      }

      if (!handledColumn) {
        const spanSx = sx - prevSx;
        const p1 = evalScreenY(
          fn,
          screenXToMathX(prevSx + 0.23 * spanSx, t),
          t,
        );
        const p2 = evalScreenY(
          fn,
          screenXToMathX(prevSx + 0.51 * spanSx, t),
          t,
        );
        const p3 = evalScreenY(
          fn,
          screenXToMathX(prevSx + 0.79 * spanSx, t),
          t,
        );

        if (!p1.finite || !p2.finite || !p3.finite) {
          forceColumnSubdivide = true;
        } else {
          const ptsSy = [prev.sy, p1.sy, p2.sy, p3.sy, curr.sy];
          let min5 = ptsSy[0];
          let max5 = ptsSy[0];
          let lastDir = 0;
          let rev5 = 0;
          let hasOppOff = false;
          for (let k = 1; k < ptsSy.length; k++) {
            if (isOppositeOffscreen(ptsSy[k - 1], ptsSy[k])) hasOppOff = true;
            if (ptsSy[k] < min5) min5 = ptsSy[k];
            if (ptsSy[k] > max5) max5 = ptsSy[k];
            const d = ptsSy[k] - ptsSy[k - 1];
            if (Math.abs(d) > 1.5) {
              const dir = d > 0 ? 1 : -1;
              if (lastDir !== 0 && dir !== lastDir) rev5++;
              lastDir = dir;
            }
          }
          const segMin = Math.min(prev.sy, curr.sy);
          const segMax = Math.max(prev.sy, curr.sy);
          if (min5 < segMin - 2 || max5 > segMax + 2) {
            forceColumnSubdivide = true;
          }
          if (!hasOppOff && rev5 >= 2) {
            const env = computeOscillatoryEnvelope(
              prevSx,
              prev.sy,
              sx,
              curr.sy,
            );
            if (env) {
              emitOscillatoryEnvelope(
                prevSx,
                prev.sy,
                sx,
                curr.sy,
                env.envMinSy,
                env.envMaxSy,
              );
              prevColWasOscillatory = true;
              handledColumn = true;
            }
          }
        }
      }
    }

    if (!handledColumn) {
      const colStartIdx = segments.length;
      evalsRemaining = maxEvalsPerInterval;
      sampleInterval(
        prevSx,
        prevWx,
        prev.sy,
        prev.finite,
        sx,
        wx,
        curr.sy,
        curr.finite,
        0,
        forceColumnSubdivide,
      );

      if (
        evalsRemaining <= 0 &&
        prev.finite &&
        curr.finite &&
        segments.length - colStartIdx > 12
      ) {
        const env = computeOscillatoryEnvelope(prevSx, prev.sy, sx, curr.sy);
        if (env) {
          segments.length = colStartIdx;
          emitOscillatoryEnvelope(
            prevSx,
            prev.sy,
            sx,
            curr.sy,
            env.envMinSy,
            env.envMaxSy,
          );
          prevColWasOscillatory = true;
        } else {
          prevColWasOscillatory = false;
        }
      } else {
        prevColWasOscillatory = false;
      }
    }

    prevSx = sx;
    prevWx = wx;
    prev = curr;
    prevDyPx = dyPx;
  }

  return segments;
}

export function sampleParametricCurve(
  xFn: ScalarEvaluator,
  yFn: ScalarEvaluator,
  tMin: number,
  tMax: number,
  samples: number,
  transform: ViewTransform,
  color: RGBA,
  halfWidth = 1.4,
): StrokeSegmentInstance[] {
  const segments: StrokeSegmentInstance[] = [];
  if (!Number.isFinite(tMin) || !Number.isFinite(tMax) || tMax === tMin) {
    return segments;
  }
  const n = Math.max(16, Math.min(4000, Math.round(samples)));
  let prevX = 0;
  let prevY = 0;
  let prevValid = false;

  for (let i = 0; i <= n; i++) {
    const u = tMin + ((tMax - tMin) * i) / n;
    const wx = xFn(u);
    const wy = yFn(u);
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) {
      prevValid = false;
      continue;
    }
    const p = worldToScreen(wx, wy, transform);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      prevValid = false;
      continue;
    }
    if (prevValid) {
      const dist = Math.hypot(p.x - prevX, p.y - prevY);
      if (dist < 4000) {
        segments.push({
          x1: prevX,
          y1: prevY,
          x2: p.x,
          y2: p.y,
          halfWidth,
          color,
        });
      }
    }
    prevX = p.x;
    prevY = p.y;
    prevValid = true;
  }
  return segments;
}

const RAMP_SAMPLER_CACHE = new Map<
  string,
  (t: number) => [number, number, number]
>();

export function normalizeRampId(colormap: HeatmapColormap | string): RampId {
  if (colormap === "grayscale") return "greys";
  return getRampDef(colormap).id as RampId;
}

export function sampleColormap(
  t: number,
  colormap: HeatmapColormap,
  reverse = false,
): [number, number, number] {
  const id = normalizeRampId(colormap);
  const key = `${id}:${reverse ? 1 : 0}`;
  let sampler = RAMP_SAMPLER_CACHE.get(key);
  if (!sampler) {
    sampler = makeRamp(getRampDef(id), reverse);
    RAMP_SAMPLER_CACHE.set(key, sampler);
  }
  return sampler(t);
}

export function buildHeatmapTexture(
  fn: Scalar2DEvaluator,
  bounds: WorldBounds,
  cols: number,
  rows: number,
  colormap: HeatmapColormap,
  opacity: number,
  rangeOverride?: { min: number; max: number },
  axisScaling?: AxisScaling2D,
): {
  width: number;
  height: number;
  data: Uint8Array;
  min: number;
  max: number;
} {
  const values = new Float32Array(cols * rows);
  let rawMin = Number.POSITIVE_INFINITY;
  let rawMax = Number.NEGATIVE_INFINITY;
  const nonlinear =
    axisScaling !== undefined && isAnyAxisNonlinear2D(axisScaling);
  const dXMin = nonlinear
    ? mathToDisplay(bounds.xMin, axisScaling!.x)
    : bounds.xMin;
  const dXMax = nonlinear
    ? mathToDisplay(bounds.xMax, axisScaling!.x)
    : bounds.xMax;
  const dYMin = nonlinear
    ? mathToDisplay(bounds.yMin, axisScaling!.y)
    : bounds.yMin;
  const dYMax = nonlinear
    ? mathToDisplay(bounds.yMax, axisScaling!.y)
    : bounds.yMax;

  for (let row = 0; row < rows; row++) {
    // Row 0 corresponds to top of viewport (yMax) so texture Y matches screen Y
    const dy = dYMax - ((dYMax - dYMin) * (row + 0.5)) / rows;
    const wy = nonlinear ? displayToMath(dy, axisScaling!.y) : dy;
    for (let col = 0; col < cols; col++) {
      const dx = dXMin + ((dXMax - dXMin) * (col + 0.5)) / cols;
      const wx = nonlinear ? displayToMath(dx, axisScaling!.x) : dx;
      const z =
        Number.isFinite(wx) && Number.isFinite(wy) ? fn(wx, wy) : Number.NaN;
      values[row * cols + col] = z;
      if (Number.isFinite(z)) {
        if (z < rawMin) rawMin = z;
        if (z > rawMax) rawMax = z;
      }
    }
  }

  const min =
    rangeOverride && Number.isFinite(rangeOverride.min)
      ? rangeOverride.min
      : rawMin;
  const max =
    rangeOverride && Number.isFinite(rangeOverride.max)
      ? rangeOverride.max
      : rawMax;
  const data = new Uint8Array(cols * rows * 4);
  const span = max > min ? max - min : 1;
  const alphaByte = Math.round(Math.max(0, Math.min(1, opacity)) * 255);

  for (let i = 0; i < values.length; i++) {
    const z = values[i];
    const off = i * 4;
    if (!Number.isFinite(z)) {
      data[off + 3] = 0;
      continue;
    }
    const norm = Math.max(0, Math.min(1, (z - min) / span));
    const [r, g, b] = sampleColormap(norm, colormap);
    data[off] = r;
    data[off + 1] = g;
    data[off + 2] = b;
    data[off + 3] = alphaByte;
  }

  return { width: cols, height: rows, data, min, max };
}

/**
 * Marching-squares contour extraction over the visible viewport.
 * Produces crisp, anti-aliased stroke segments at evenly spaced levels using
 * viewport-adaptive resolution and the bilinear asymptotic decider for saddles.
 */
export interface ContourBuildResult {
  segments: StrokeSegmentInstance[];
  min: number;
  max: number;
}

export function buildContourSegmentsWithRange(
  fn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  levels: number,
  color: RGBA,
  halfWidth = 1.0,
  cols?: number,
  rows?: number,
  ramp?: { rampId: RampId; reverse?: boolean },
  rangeOverride?: { min: number; max: number },
): ContourBuildResult | null {
  if (width <= 0 || height <= 0) return null;
  const gridCols =
    cols ?? Math.max(120, Math.min(260, Math.round(width / 4.5)));
  const gridRows =
    rows ?? Math.max(88, Math.min(180, Math.round(height / 4.5)));

  const db = getDisplayBounds2D(transform, width, height);
  const nonlinear =
    transform.axisScaling !== undefined &&
    isAnyAxisNonlinear2D(transform.axisScaling);
  const grid = new Float32Array((gridCols + 1) * (gridRows + 1));
  let rawMin = Number.POSITIVE_INFINITY;
  let rawMax = Number.NEGATIVE_INFINITY;

  for (let r = 0; r <= gridRows; r++) {
    const dy = db.yMax - ((db.yMax - db.yMin) * r) / gridRows;
    const wy = nonlinear ? displayToMath(dy, transform.axisScaling!.y) : dy;
    for (let c = 0; c <= gridCols; c++) {
      const dx = db.xMin + ((db.xMax - db.xMin) * c) / gridCols;
      const wx = nonlinear ? displayToMath(dx, transform.axisScaling!.x) : dx;
      const z =
        Number.isFinite(wx) && Number.isFinite(wy) ? fn(wx, wy) : Number.NaN;
      grid[r * (gridCols + 1) + c] = z;
      if (Number.isFinite(z)) {
        if (z < rawMin) rawMin = z;
        if (z > rawMax) rawMax = z;
      }
    }
  }

  const min =
    rangeOverride && Number.isFinite(rangeOverride.min)
      ? rangeOverride.min
      : rawMin;
  const max =
    rangeOverride && Number.isFinite(rangeOverride.max)
      ? rangeOverride.max
      : rawMax;

  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return null;
  }

  const numLevels = Math.max(2, Math.min(28, Math.round(levels)));
  const span = max - min;
  const levelVals = new Float64Array(numLevels);
  const levelColors: RGBA[] = new Array(numLevels);
  const levelHws = new Float64Array(numLevels);

  for (let l = 0; l < numLevels; l++) {
    const frac = (l + 1) / (numLevels + 1);
    const level = min + span * frac;
    const isZero = Math.abs(level) < span / (numLevels * 4);
    levelVals[l] = level;
    if (ramp) {
      const [r, g, b] = sampleColormap(frac, ramp.rampId, ramp.reverse);
      levelColors[l] = [
        r / 255,
        g / 255,
        b / 255,
        isZero ? Math.min(1, color[3] * 1.12) : color[3],
      ];
    } else {
      levelColors[l] = isZero
        ? [color[0], color[1], color[2], Math.min(1, color[3] * 1.15)]
        : color;
    }
    levelHws[l] = isZero ? halfWidth * 1.4 : halfWidth;
  }

  const segments: StrokeSegmentInstance[] = [];
  const cellW = width / gridCols;
  const cellH = height / gridRows;

  const interp = (v1: number, v2: number, level: number) => {
    const denom = v2 - v1;
    if (Math.abs(denom) < 1e-12) return 0.5;
    return Math.max(0, Math.min(1, (level - v1) / denom));
  };

  for (let r = 0; r < gridRows; r++) {
    const y0 = r * cellH;
    const y1 = y0 + cellH;
    for (let c = 0; c < gridCols; c++) {
      const idx = r * (gridCols + 1) + c;
      const vTL = grid[idx];
      const vTR = grid[idx + 1];
      const vBR = grid[idx + gridCols + 2];
      const vBL = grid[idx + gridCols + 1];
      if (
        !Number.isFinite(vTL) ||
        !Number.isFinite(vTR) ||
        !Number.isFinite(vBR) ||
        !Number.isFinite(vBL)
      ) {
        continue;
      }

      const cellMin = Math.min(vTL, vTR, vBR, vBL);
      const cellMax = Math.max(vTL, vTR, vBR, vBL);
      if (cellMax <= cellMin) continue;

      const lStart = Math.max(
        0,
        Math.floor(((cellMin - min) / span) * (numLevels + 1)) - 1,
      );
      const lEnd = Math.min(
        numLevels - 1,
        Math.ceil(((cellMax - min) / span) * (numLevels + 1)) - 1,
      );
      if (lEnd < lStart) continue;

      const x0 = c * cellW;
      const x1 = x0 + cellW;

      for (let l = lStart; l <= lEnd; l++) {
        const level = levelVals[l];
        if (cellMax < level || cellMin >= level) continue;

        const bTL = vTL < level;
        const bTR = vTR < level;
        const bBR = vBR < level;
        const bBL = vBL < level;

        const pts: Array<[number, number]> = [];
        if (bTL !== bTR) {
          pts.push([x0 + interp(vTL, vTR, level) * cellW, y0]);
        }
        if (bTR !== bBR) {
          pts.push([x1, y0 + interp(vTR, vBR, level) * cellH]);
        }
        if (bBR !== bBL) {
          pts.push([x0 + interp(vBL, vBR, level) * cellW, y1]);
        }
        if (bBL !== bTL) {
          pts.push([x0, y0 + interp(vTL, vBL, level) * cellH]);
        }

        const segColor = levelColors[l];
        const hw = levelHws[l];

        if (pts.length === 2) {
          segments.push({
            x1: pts[0][0],
            y1: pts[0][1],
            x2: pts[1][0],
            y2: pts[1][1],
            halfWidth: hw,
            color: segColor,
          });
        } else if (pts.length === 4) {
          // Exact bilinear asymptotic decider for 4-crossing saddle topology
          const denom = vTL - vTR + vBR - vBL;
          const fSaddle =
            Math.abs(denom) > 1e-12
              ? (vTL * vBR - vTR * vBL) / denom
              : 0.25 * (vTL + vTR + vBR + vBL);
          if (fSaddle < level === bTL) {
            segments.push({
              x1: pts[0][0],
              y1: pts[0][1],
              x2: pts[1][0],
              y2: pts[1][1],
              halfWidth: hw,
              color: segColor,
            });
            segments.push({
              x1: pts[2][0],
              y1: pts[2][1],
              x2: pts[3][0],
              y2: pts[3][1],
              halfWidth: hw,
              color: segColor,
            });
          } else {
            segments.push({
              x1: pts[0][0],
              y1: pts[0][1],
              x2: pts[3][0],
              y2: pts[3][1],
              halfWidth: hw,
              color: segColor,
            });
            segments.push({
              x1: pts[1][0],
              y1: pts[1][1],
              x2: pts[2][0],
              y2: pts[2][1],
              halfWidth: hw,
              color: segColor,
            });
          }
        }
      }
    }
  }

  return { segments, min, max };
}

export function buildContourSegments(
  fn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  levels: number,
  color: RGBA,
  halfWidth = 1.0,
  cols?: number,
  rows?: number,
  ramp?: { rampId: RampId; reverse?: boolean },
): StrokeSegmentInstance[] {
  return (
    buildContourSegmentsWithRange(
      fn,
      transform,
      width,
      height,
      levels,
      color,
      halfWidth,
      cols,
      rows,
      ramp,
    )?.segments ?? []
  );
}

export interface QuiverOptions {
  /** Render all vectors with uniform length while preserving magnitude coloring */
  normalize?: boolean;
  /** Multiplier for arrowhead wing length (default 1.0) */
  headSize?: number;
}

export interface QuiverSampledVector {
  wx: number;
  wy: number;
  sx: number;
  sy: number;
  /** Unit direction X in screen space (accounts for anisotropic zoom) */
  dx: number;
  /** Unit direction Y in screen space (inverted Y & anisotropic zoom) */
  dy: number;
  /** True mathematical magnitude ||F(wx, wy)|| */
  mag: number;
}

export interface QuiverSampleResult {
  vectors: QuiverSampledVector[];
  cellSpacingPx: number;
  minMag: number;
  maxMag: number;
}

export interface QuiverBuildResult {
  segments: StrokeSegmentInstance[];
  minMag: number;
  maxMag: number;
}

const MAX_QUIVER_CELLS = 1400;

function snapPow2(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  return Math.pow(2, Math.round(Math.log2(value)));
}

/**
 * Samples a 2D vector field on a viewport-adaptive, world-anchored grid so
 * quiver arrows stay visually consistent across zoom levels, stay anchored in
 * world space while panning, and never generate off-screen geometry.
 */
export function sampleQuiverVectors(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  density: number,
): QuiverSampleResult | null {
  if (width <= 0 || height <= 0) return null;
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

  const bounds = getWorldBounds(transform, width, height);
  const targetCols = Math.max(4, Math.min(36, density));
  // Target consistent pixel cell spacing relative to a 720px reference viewport
  const targetCellPx = Math.max(20, Math.min(150, 720 / targetCols));

  let stepX = snapPow2(targetCellPx / sxAbs);
  let stepY = snapPow2(targetCellPx / syAbs);

  // Keep total visible arrow count bounded for predictable performance
  const estCols = (bounds.xMax - bounds.xMin) / stepX;
  const estRows = (bounds.yMax - bounds.yMin) / stepY;
  while (estCols * estRows > MAX_QUIVER_CELLS && (stepX < 1e9 || stepY < 1e9)) {
    const pxX = stepX * sxAbs;
    const pxY = stepY * syAbs;
    if (pxX <= pxY) stepX *= 2;
    else stepY *= 2;
    if (
      ((bounds.xMax - bounds.xMin) / stepX) *
        ((bounds.yMax - bounds.yMin) / stepY) <=
      MAX_QUIVER_CELLS
    ) {
      break;
    }
  }

  const cellSpacingPx = Math.min(stepX * sxAbs, stepY * syAbs);
  const marginPx = cellSpacingPx * 0.55;

  const db = getDisplayBounds2D(transform, width, height);
  const nonlinear =
    transform.axisScaling !== undefined &&
    isAnyAxisNonlinear2D(transform.axisScaling);
  const ixStart = Math.floor(db.xMin / stepX) - 1;
  const ixEnd = Math.ceil(db.xMax / stepX) + 1;
  const iyStart = Math.floor(db.yMin / stepY) - 1;
  const iyEnd = Math.ceil(db.yMax / stepY) + 1;

  const vectors: QuiverSampledVector[] = [];
  let maxMag = 0;
  let minMag = Number.POSITIVE_INFINITY;

  for (let iy = iyStart; iy <= iyEnd; iy++) {
    const dy = (iy + 0.5) * stepY;
    const wy = nonlinear ? displayToMath(dy, transform.axisScaling!.y) : dy;
    for (let ix = ixStart; ix <= ixEnd; ix++) {
      const dx = (ix + 0.5) * stepX;
      const wx = nonlinear ? displayToMath(dx, transform.axisScaling!.x) : dx;
      if (!Number.isFinite(wx) || !Number.isFinite(wy)) continue;
      const p = {
        x: dx * transform.scaleX + transform.offsetX,
        y: -dy * transform.scaleY + transform.offsetY,
      };
      if (
        p.x < -marginPx ||
        p.x > width + marginPx ||
        p.y < -marginPx ||
        p.y > height + marginPx
      ) {
        continue;
      }
      const vx = pFn(wx, wy);
      const vy = qFn(wx, wy);
      if (!Number.isFinite(vx) || !Number.isFinite(vy)) continue;
      const mag = Math.hypot(vx, vy);
      if (!Number.isFinite(mag) || mag < 1e-8) continue;

      const td = transformDirection2D(wx, wy, vx, vy, transform.axisScaling);
      if (!td.valid) continue;

      // Transform direction into screen space (handles inverted Y and anisotropic zoom)
      const svx = td.dx * transform.scaleX;
      const svy = -td.dy * transform.scaleY;
      const sMag = Math.hypot(svx, svy);
      if (!Number.isFinite(sMag) || sMag < 1e-10) continue;

      vectors.push({
        wx,
        wy,
        sx: p.x,
        sy: p.y,
        dx: svx / sMag,
        dy: svy / sMag,
        mag,
      });
      if (mag > maxMag) maxMag = mag;
      if (mag < minMag) minMag = mag;
    }
  }

  if (maxMag === 0 || vectors.length === 0) return null;
  return {
    vectors,
    cellSpacingPx,
    minMag: Number.isFinite(minMag) ? minMag : 0,
    maxMag,
  };
}

export function buildQuiverSegmentsWithRange(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  density: number,
  scaleFactor: number,
  color: RGBA,
  colorByMagnitude: boolean,
  rampId: RampId = "viridis",
  options?: QuiverOptions,
): QuiverBuildResult | null {
  const sampled = sampleQuiverVectors(
    pFn,
    qFn,
    transform,
    width,
    height,
    density,
  );
  if (!sampled) return null;

  const { vectors, cellSpacingPx, minMag, maxMag } = sampled;
  const normalize = Boolean(options?.normalize);
  const headScale = Math.max(0.25, Math.min(2.5, options?.headSize ?? 1.0));
  const safeScale = Math.max(0.2, scaleFactor);
  const maxLenPx = cellSpacingPx * 0.78 * safeScale;
  const normLenPx = Math.max(8, cellSpacingPx * 0.72 * safeScale);
  const segments: StrokeSegmentInstance[] = [];
  const headAngle = 0.52;
  const cos = Math.cos(headAngle);
  const sin = Math.sin(headAngle);
  const hw = 1.0;

  for (const vec of vectors) {
    const normMag = Math.min(1, vec.mag / maxMag);
    const len = normalize ? normLenPx : Math.max(6, normMag * maxLenPx);
    const half = len * 0.5;
    const x1 = vec.sx - vec.dx * half;
    const y1 = vec.sy - vec.dy * half;
    const x2 = vec.sx + vec.dx * half;
    const y2 = vec.sy + vec.dy * half;

    let arrowColor = color;
    if (colorByMagnitude) {
      const [r, g, b] = sampleColormap(normMag, rampId);
      arrowColor = [r / 255, g / 255, b / 255, color[3]];
    }

    segments.push({ x1, y1, x2, y2, halfWidth: hw, color: arrowColor });

    const baseHead = Math.min(8.5, Math.max(4, len * 0.34));
    const headLen = Math.max(2.5, Math.min(len * 0.65, baseHead * headScale));
    segments.push({
      x1: x2,
      y1: y2,
      x2: x2 - headLen * (vec.dx * cos - vec.dy * sin),
      y2: y2 - headLen * (vec.dx * sin + vec.dy * cos),
      halfWidth: hw,
      color: arrowColor,
    });
    segments.push({
      x1: x2,
      y1: y2,
      x2: x2 - headLen * (vec.dx * cos + vec.dy * sin),
      y2: y2 - headLen * (-vec.dx * sin + vec.dy * cos),
      halfWidth: hw,
      color: arrowColor,
    });
  }

  return {
    segments,
    minMag,
    maxMag,
  };
}

export function buildQuiverSegments(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  density: number,
  scaleFactor: number,
  color: RGBA,
  colorByMagnitude: boolean,
  rampId: RampId = "viridis",
  options?: QuiverOptions,
): StrokeSegmentInstance[] {
  return (
    buildQuiverSegmentsWithRange(
      pFn,
      qFn,
      transform,
      width,
      height,
      density,
      scaleFactor,
      color,
      colorByMagnitude,
      rampId,
      options,
    )?.segments ?? []
  );
}

export function findClosestSnapPoint(
  functions: Array<{
    id: string;
    evaluator: ScalarEvaluator;
    color: string;
    visible: boolean;
    label?: string;
  }>,
  screenX: number,
  screenY: number,
  transform: ViewTransform,
  thresholdPx: number,
): SnapHit | null {
  if (thresholdPx <= 0) return null;
  const sxMin = screenX - thresholdPx;
  const sxMax = screenX + thresholdPx;
  const nonlinear = isAnyAxisNonlinear2D(transform.axisScaling);
  const centerWorldX = screenXToMathX(screenX, transform);

  let best: SnapHit | null = null;

  for (const fn of functions) {
    if (!fn.visible) continue;
    // Coarse scan across ±thresholdPx in screen X (uniform in display space)
    const samples = 24;
    let localBestDist = Number.POSITIVE_INFINITY;
    let localBestSx = screenX;
    let localBestX = centerWorldX;
    let localBestY = Number.NaN;

    for (let i = 0; i <= samples; i++) {
      const sx = sxMin + ((sxMax - sxMin) * i) / samples;
      const wx = screenXToMathX(sx, transform);
      if (!Number.isFinite(wx)) continue;
      const wy = fn.evaluator(wx);
      if (!Number.isFinite(wy)) continue;
      const p = worldToScreen(wx, wy, transform);
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const d = Math.hypot(p.x - screenX, p.y - screenY);
      if (d < localBestDist) {
        localBestDist = d;
        localBestSx = sx;
        localBestX = wx;
        localBestY = wy;
      }
    }

    if (!Number.isFinite(localBestY)) continue;

    // Golden-section refinement around local minimum
    let lo = nonlinear
      ? localBestSx - (2 * thresholdPx) / samples
      : localBestX -
        Math.max(thresholdPx / transform.scaleX, 1e-6) * (2 / samples);
    let hi = nonlinear
      ? localBestSx + (2 * thresholdPx) / samples
      : localBestX +
        Math.max(thresholdPx / transform.scaleX, 1e-6) * (2 / samples);
    const phi = (Math.sqrt(5) - 1) / 2;
    const toMathX = (v: number) =>
      nonlinear ? screenXToMathX(v, transform) : v;
    const distAt = (v: number) => {
      const wx = toMathX(v);
      if (!Number.isFinite(wx)) return Number.POSITIVE_INFINITY;
      const wy = fn.evaluator(wx);
      if (!Number.isFinite(wy)) return Number.POSITIVE_INFINITY;
      const p = worldToScreen(wx, wy, transform);
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y))
        return Number.POSITIVE_INFINITY;
      return Math.hypot(p.x - screenX, p.y - screenY);
    };

    let x1 = hi - phi * (hi - lo);
    let x2 = lo + phi * (hi - lo);
    let d1 = distAt(x1);
    let d2 = distAt(x2);
    for (let iter = 0; iter < 12; iter++) {
      if (d1 < d2) {
        hi = x2;
        x2 = x1;
        d2 = d1;
        x1 = hi - phi * (hi - lo);
        d1 = distAt(x1);
      } else {
        lo = x1;
        x1 = x2;
        d1 = d2;
        x2 = lo + phi * (hi - lo);
        d2 = distAt(x2);
      }
    }

    const refinedX = nonlinear
      ? screenXToMathX((lo + hi) * 0.5, transform)
      : (lo + hi) * 0.5;
    if (!Number.isFinite(refinedX)) continue;
    const refinedY = fn.evaluator(refinedX);
    if (!Number.isFinite(refinedY)) continue;
    const screenPt = worldToScreen(refinedX, refinedY, transform);
    if (!Number.isFinite(screenPt.x) || !Number.isFinite(screenPt.y)) continue;
    const distPx = Math.hypot(screenPt.x - screenX, screenPt.y - screenY);

    if (distPx <= thresholdPx && (!best || distPx < best.distancePx)) {
      best = {
        functionId: fn.id,
        x: refinedX,
        y: refinedY,
        screenX: screenPt.x,
        screenY: screenPt.y,
        distancePx: distPx,
        color: fn.color,
        ...(fn.label ? { label: fn.label } : {}),
      };
    }
  }

  return best;
}

/**
 * Estimate raw second derivative f''(x) using a central finite difference.
 */
function rawSecondDerivative(
  fn: ScalarEvaluator,
  x: number,
  h: number,
): number {
  const yL = fn(x - h);
  const yC = fn(x);
  const yR = fn(x + h);
  if (!Number.isFinite(yL) || !Number.isFinite(yC) || !Number.isFinite(yR)) {
    return Number.NaN;
  }
  return (yR - 2 * yC + yL) / (h * h);
}

function classifyConcavity(
  d2: number,
  y: number,
  slope: number,
): { value: number; concavity: ConcavityKind } {
  const zeroTol = Math.max(1e-4, Math.abs(y) * 1e-6, Math.abs(slope) * 1e-6);
  if (Math.abs(d2) <= zeroTol) {
    return {
      value: Math.abs(d2) < 1e-8 ? 0 : d2,
      concavity: "inconclusive",
    };
  }
  return {
    value: d2,
    concavity: d2 > 0 ? "convex" : "concave",
  };
}

/**
 * Compute numerical first derivative f'(x), second derivative f''(x), and local
 * concavity classification with guards for undefined points, jump discontinuities,
 * corners/cusps, vertical tangents, and jumps in f''.
 */
export function computeDerivative(
  fn: ScalarEvaluator,
  x: number,
): DerivativeResult {
  const undefSecond = (secondReason: string) => ({
    secondDerivative: null,
    secondDifferentiable: false,
    concavity: "undefined" as ConcavityKind,
    secondReason,
  });

  const y = fn(x);
  if (!Number.isFinite(y)) {
    return {
      y: null,
      differentiable: false,
      slope: null,
      reason: "Undefined at point",
      ...undefSecond("Undefined at point"),
    };
  }

  const h = Math.max(1e-6, Math.abs(x) * 1e-6);
  const yL = fn(x - h);
  const yR = fn(x + h);

  if (!Number.isFinite(yL) || !Number.isFinite(yR)) {
    return {
      y,
      differentiable: false,
      slope: null,
      reason: "Endpoint or undefined neighborhood",
      ...undefSecond("Endpoint or undefined neighborhood"),
    };
  }

  const leftSlope = (y - yL) / h;
  const rightSlope = (yR - y) / h;
  const centralSlope = (yR - yL) / (2 * h);

  if (
    !Number.isFinite(leftSlope) ||
    !Number.isFinite(rightSlope) ||
    !Number.isFinite(centralSlope)
  ) {
    return {
      y,
      differentiable: false,
      slope: null,
      reason: "Derivative undefined",
      ...undefSecond("Second derivative undefined"),
    };
  }

  // Vertical tangent or pole check
  const h2 = h * 8;
  const yL2 = fn(x - h2);
  const yR2 = fn(x + h2);
  const wideSlope =
    Number.isFinite(yL2) && Number.isFinite(yR2)
      ? (yR2 - yL2) / (2 * h2)
      : Number.NaN;

  if (Math.abs(centralSlope) > 1e4) {
    return {
      y,
      differentiable: false,
      slope: null,
      reason: "Vertical tangent or pole",
      ...undefSecond("Vertical tangent or pole"),
    };
  }

  // Jump discontinuity check: one-sided jump much larger than step size
  if (Math.abs(yR - yL) > Math.max(1e-2, h * 1e4)) {
    return {
      y,
      differentiable: false,
      slope: null,
      reason: "Discontinuity",
      ...undefSecond("Discontinuity"),
    };
  }

  // Corner / cusp check: left and right slopes disagree meaningfully
  const maxMag = Math.max(1, Math.abs(leftSlope), Math.abs(rightSlope));
  const slopeGap = Math.abs(rightSlope - leftSlope) / maxMag;
  if (slopeGap > 0.15) {
    return {
      y,
      differentiable: false,
      slope: null,
      reason: "Non-differentiable corner",
      ...undefSecond("Non-differentiable corner"),
    };
  }

  // Stability check against wider step
  if (Number.isFinite(wideSlope)) {
    const refineMag = Math.max(1, Math.abs(centralSlope), Math.abs(wideSlope));
    if (Math.abs(centralSlope - wideSlope) / refineMag > 0.25) {
      return {
        y,
        differentiable: false,
        slope: null,
        reason: "Derivative unstable at point",
        ...undefSecond("Second derivative unstable"),
      };
    }
  }

  // Second derivative f''(x) using optimal O(eps^(1/4)) central step size
  const hd = Math.max(1e-4, Math.abs(x) * 1e-4);
  const d2 = rawSecondDerivative(fn, x, hd);
  const d2Wide = rawSecondDerivative(fn, x, hd * 3);
  if (!Number.isFinite(d2) || Math.abs(d2) > 1e5) {
    return {
      y,
      differentiable: true,
      slope: centralSlope,
      ...undefSecond("Second derivative undefined"),
    };
  }

  // One-sided second derivative check catches curvature jumps like x * |x| at 0
  const yLm2 = fn(x - 2 * hd);
  const yLm1 = fn(x - hd);
  const yRp1 = fn(x + hd);
  const yRp2 = fn(x + 2 * hd);
  if (
    !Number.isFinite(yLm2) ||
    !Number.isFinite(yLm1) ||
    !Number.isFinite(yRp1) ||
    !Number.isFinite(yRp2)
  ) {
    return {
      y,
      differentiable: true,
      slope: centralSlope,
      ...undefSecond("Endpoint or undefined neighborhood"),
    };
  }
  const leftD2 = (y - 2 * yLm1 + yLm2) / (hd * hd);
  const rightD2 = (yRp2 - 2 * yRp1 + y) / (hd * hd);
  if (!Number.isFinite(leftD2) || !Number.isFinite(rightD2)) {
    return {
      y,
      differentiable: true,
      slope: centralSlope,
      ...undefSecond("Second derivative undefined"),
    };
  }
  const sideMag = Math.max(1, Math.abs(leftD2), Math.abs(rightD2));
  if (Math.abs(rightD2 - leftD2) / sideMag > 0.35) {
    return {
      y,
      differentiable: true,
      slope: centralSlope,
      ...undefSecond("Second derivative discontinuous"),
    };
  }
  if (Number.isFinite(d2Wide)) {
    const wideMag = Math.max(1, Math.abs(d2), Math.abs(d2Wide));
    if (Math.abs(d2 - d2Wide) / wideMag > 0.35) {
      return {
        y,
        differentiable: true,
        slope: centralSlope,
        ...undefSecond("Second derivative unstable"),
      };
    }
  }

  const classified = classifyConcavity(d2, y, centralSlope);
  return {
    y,
    differentiable: true,
    slope: centralSlope,
    secondDerivative: classified.value,
    secondDifferentiable: true,
    concavity: classified.concavity,
  };
}

function adaptiveSimpson(
  fn: ScalarEvaluator,
  a: number,
  b: number,
  tol: number,
  maxDepth: number,
): number {
  const simpson = (
    x0: number,
    x1: number,
    f0: number,
    fm: number,
    f1: number,
  ) => ((x1 - x0) / 6) * (f0 + 4 * fm + f1);

  const recurse = (
    x0: number,
    x1: number,
    f0: number,
    fm: number,
    f1: number,
    whole: number,
    eps: number,
    depth: number,
  ): number => {
    const mid = 0.5 * (x0 + x1);
    const lm = 0.5 * (x0 + mid);
    const rm = 0.5 * (mid + x1);
    const flm = fn(lm);
    const frm = fn(rm);
    if (!Number.isFinite(flm) || !Number.isFinite(frm)) {
      return Number.NaN;
    }
    const left = simpson(x0, mid, f0, flm, fm);
    const right = simpson(mid, x1, fm, frm, f1);
    if (depth <= 0 || Math.abs(left + right - whole) <= 15 * eps) {
      return left + right + (left + right - whole) / 15;
    }
    const sL = recurse(x0, mid, f0, flm, fm, left, eps * 0.5, depth - 1);
    if (!Number.isFinite(sL)) return Number.NaN;
    const sR = recurse(mid, x1, fm, frm, f1, right, eps * 0.5, depth - 1);
    if (!Number.isFinite(sR)) return Number.NaN;
    return sL + sR;
  };

  const mid = 0.5 * (a + b);
  const fa = fn(a);
  const fm = fn(mid);
  const fb = fn(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fm) || !Number.isFinite(fb)) {
    return Number.NaN;
  }
  return recurse(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), tol, maxDepth);
}

/**
 * Compute both the signed definite integral I = ∫_a^b f(x) dx and total
 * geometric area ∫_{min(a,b)}^{max(a,b)} |f(x)| dx, detecting undefined
 * sub-intervals and pole singularities gracefully.
 */
export function computeDefiniteIntegral(
  fn: ScalarEvaluator,
  a: number,
  b: number,
): IntegralResult {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return {
      valid: false,
      signed: null,
      area: null,
      warning: "Invalid bounds",
    };
  }
  if (Math.abs(b - a) < 1e-12) {
    const val = fn(a);
    if (!Number.isFinite(val)) {
      return {
        valid: false,
        signed: null,
        area: null,
        warning: "Undefined at bound",
      };
    }
    return { valid: true, signed: 0, area: 0 };
  }

  const sign = a <= b ? 1 : -1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const panels = 48;
  const step = (hi - lo) / panels;

  // Probe dense samples first to detect poles / undefined domains
  const sampleVals: number[] = [];
  let maxFiniteAbs = 0;
  for (let i = 0; i <= panels * 2; i++) {
    const x = lo + ((hi - lo) * i) / (panels * 2);
    // Nudge exact panel endpoints slightly inward only if testing? No, check directly
    const y = fn(x);
    if (!Number.isFinite(y)) {
      return {
        valid: false,
        signed: null,
        area: null,
        warning: "Undefined or pole inside interval",
      };
    }
    sampleVals.push(y);
    if (Math.abs(y) > maxFiniteAbs) maxFiniteAbs = Math.abs(y);
  }

  if (maxFiniteAbs > 1e6) {
    return {
      valid: false,
      signed: null,
      area: null,
      warning: "Singularity / non-integrable peak",
    };
  }

  // Detect hidden poles (e.g. 1/(x - 0.501) between coarse sample points)
  let signedSum = 0;
  let areaSum = 0;
  const absFn: ScalarEvaluator = (x) => Math.abs(fn(x));
  const tolPerPanel = 1e-6 / panels;

  for (let i = 0; i < panels; i++) {
    const x0 = lo + i * step;
    const x1 = x0 + step;
    const pMid = 0.5 * (x0 + x1);
    const f0 = fn(x0);
    const fm = fn(pMid);
    const f1 = fn(x1);
    // Detect poles/discontinuities on any sign-changing panel via bounded bisection:
    // for a continuous root |f| shrinks toward 0, whereas for a pole |f| blows up.
    if ((f0 > 0 && f1 < 0) || (f0 < 0 && f1 > 0)) {
      let bLo = x0;
      let bHi = x1;
      let fLo = f0;
      let fHi = f1;
      for (let k = 0; k < 18; k++) {
        const bMid = 0.5 * (bLo + bHi);
        const fMid = fn(bMid);
        if (!Number.isFinite(fMid) || Math.abs(fMid) > 1e5) {
          return {
            valid: false,
            signed: null,
            area: null,
            warning: "Pole or discontinuity inside interval",
          };
        }
        if ((fLo > 0 && fMid > 0) || (fLo < 0 && fMid < 0)) {
          bLo = bMid;
          fLo = fMid;
        } else {
          bHi = bMid;
          fHi = fMid;
        }
        if (Math.abs(fLo) < 1e-4 && Math.abs(fHi) < 1e-4) break;
      }
      if (
        Math.max(Math.abs(fLo), Math.abs(fHi)) >
        Math.max(Math.abs(f0), Math.abs(f1)) * 4 + 25
      ) {
        return {
          valid: false,
          signed: null,
          area: null,
          warning: "Possible pole or discontinuity",
        };
      }
    }
    if (Math.abs(fm) > 1e6) {
      return {
        valid: false,
        signed: null,
        area: null,
        warning: "Singularity / non-integrable peak",
      };
    }

    const panelSigned = adaptiveSimpson(fn, x0, x1, tolPerPanel, 10);
    const panelArea = adaptiveSimpson(absFn, x0, x1, tolPerPanel, 10);
    if (
      !Number.isFinite(panelSigned) ||
      !Number.isFinite(panelArea) ||
      panelArea > 1e7
    ) {
      return {
        valid: false,
        signed: null,
        area: null,
        warning: "Non-integrable interval",
      };
    }
    signedSum += panelSigned;
    areaSum += panelArea;
  }

  return {
    valid: true,
    signed: sign * signedSum,
    area: areaSum,
  };
}

/**
 * Build screen-space triangles filling the region between y = f(x) and y = 0
 * over [min(a,b), max(a,b)] using adaptive bisection to:
 *  - Pin vertical asymptotes (e.g. 1/x, tan(x), 1/x^2) to their exact x-coordinate
 *    so positive and negative fills meet cleanly without gaps, drift, or jitter
 *    as integration bounds move.
 *  - Split jump discontinuities (e.g. floor(x), sign(x)) vertically at the exact
 *    jump coordinate instead of drawing slanted ramps.
 *  - Refine smooth root crossings accurately so positive/negative shading never
 *    bleeds across the x-axis.
 */
export function buildIntegralFillTriangles(
  fn: ScalarEvaluator,
  a: number,
  b: number,
  transform: ViewTransform,
  positiveColor: RGBA,
  negativeColor: RGBA,
  samples = 180,
  viewportHeight?: number,
): FillTriangleVertex[] {
  if (
    !Number.isFinite(a) ||
    !Number.isFinite(b) ||
    !Number.isFinite(transform.scaleX) ||
    !Number.isFinite(transform.scaleY) ||
    transform.scaleX <= 0 ||
    transform.scaleY <= 0 ||
    Math.abs(b - a) < 1e-12
  ) {
    return [];
  }

  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const n = Math.max(24, Math.min(480, Math.round(samples)));
  const tris: FillTriangleVertex[] = [];

  const scaling = transform.axisScaling;
  const nonlinear = isAnyAxisNonlinear2D(scaling);
  const dispZeroY = nonlinear && scaling ? mathToDisplay(0, scaling.y) : 0;
  const yAxisSy = Number.isFinite(dispZeroY)
    ? transform.offsetY - dispZeroY * transform.scaleY
    : viewportHeight !== undefined
      ? viewportHeight
      : transform.offsetY;
  const screenPad = 36;
  const minFillSy =
    viewportHeight !== undefined
      ? Math.min(-screenPad, yAxisSy - 2)
      : Math.min(-screenPad, yAxisSy - Math.max(800, Math.abs(yAxisSy) + 400));
  const maxFillSy =
    viewportHeight !== undefined
      ? Math.max(viewportHeight + screenPad, yAxisSy + 2)
      : Math.max(yAxisSy + Math.max(800, Math.abs(yAxisSy) + 400), 1200);

  const maxDepth = 24;
  const maxTriangles = 36000; // 6000 quads max
  const maxEvalsPerInterval = 240;
  const subdivideDyPx = 12;
  const rootLinearDyPx = 8;
  const jumpSplitDyPx = 4;

  const evalVal = (wx: number): { wy: number; sy: number; finite: boolean } => {
    if (nonlinear && scaling) {
      const dx = mathToDisplay(wx, scaling.x);
      if (!Number.isFinite(dx)) {
        return { wy: Number.NaN, sy: Number.NaN, finite: false };
      }
    }
    const wy = fn(wx);
    if (!Number.isFinite(wy)) {
      return { wy: Number.NaN, sy: Number.NaN, finite: false };
    }
    const dy =
      nonlinear && scaling && !isLinearAxis(scaling.y)
        ? mathToDisplay(wy, scaling.y)
        : wy;
    if (!Number.isFinite(dy) || Math.abs(dy) > 1e12) {
      return { wy: Number.NaN, sy: Number.NaN, finite: false };
    }
    const sy = transform.offsetY - dy * transform.scaleY;
    if (!Number.isFinite(sy)) {
      return { wy: Number.NaN, sy: Number.NaN, finite: false };
    }
    return { wy, sy, finite: true };
  };

  const clampFillSy = (sy: number, signVal: number): number => {
    if (signVal >= 0) {
      return Math.max(minFillSy, Math.min(yAxisSy, sy));
    }
    return Math.min(maxFillSy, Math.max(yAxisSy, sy));
  };

  const isClippedOffscreen = (sy: number, signVal: number): boolean =>
    signVal >= 0 ? sy <= minFillSy : sy >= maxFillSy;

  const pushQuadScreen = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    signVal: number,
  ) => {
    if (tris.length >= maxTriangles) return;
    if (Math.abs(x1 - x0) < 1e-12) return;
    const dx0 = nonlinear && scaling ? mathToDisplay(x0, scaling.x) : x0;
    const dx1 = nonlinear && scaling ? mathToDisplay(x1, scaling.x) : x1;
    if (!Number.isFinite(dx0) || !Number.isFinite(dx1)) return;
    const sy0 = clampFillSy(y0, signVal);
    const sy1 = clampFillSy(y1, signVal);
    if (Math.abs(sy0 - yAxisSy) < 1e-6 && Math.abs(sy1 - yAxisSy) < 1e-6)
      return;
    const sx0 = dx0 * transform.scaleX + transform.offsetX;
    const sx1 = dx1 * transform.scaleX + transform.offsetX;
    const col = signVal >= 0 ? positiveColor : negativeColor;
    tris.push(
      { x: sx0, y: yAxisSy, sign: signVal, color: col },
      { x: sx0, y: sy0, sign: signVal, color: col },
      { x: sx1, y: sy1, sign: signVal, color: col },
      { x: sx0, y: yAxisSy, sign: signVal, color: col },
      { x: sx1, y: sy1, sign: signVal, color: col },
      { x: sx1, y: yAxisSy, sign: signVal, color: col },
    );
  };

  const pushVerticalCap = (x0: number, x1: number, signVal: number) => {
    const capSy = signVal >= 0 ? minFillSy : maxFillSy;
    pushQuadScreen(x0, capSy, x1, capSy, signVal);
  };

  let evalsRemaining = maxEvalsPerInterval;

  const fillInterval = (
    x0: number,
    v0: { wy: number; sy: number; finite: boolean },
    x1: number,
    v1: { wy: number; sy: number; finite: boolean },
    depth: number,
    forceSubdivide = false,
  ) => {
    if (tris.length >= maxTriangles) return;
    if (!v0.finite && !v1.finite) return;

    // Finite-to-nonfinite transition (e.g. exact hit on 1/0, log(0), or sqrt domain edge)
    if (v0.finite !== v1.finite) {
      if (depth >= maxDepth || evalsRemaining <= 0) {
        const fin = v0.finite ? v0 : v1;
        const sgn = fin.wy >= 0 ? 1 : -1;
        if (isClippedOffscreen(fin.sy, sgn)) {
          pushVerticalCap(x0, x1, sgn);
        } else if (Math.abs(fin.wy) > 0) {
          pushQuadScreen(x0, fin.sy, x1, fin.sy, sgn);
        }
        return;
      }
      evalsRemaining -= 1;
      const xm = 0.5 * (x0 + x1);
      const vm = evalVal(xm);
      if (v0.finite) {
        if (vm.finite) {
          fillInterval(x0, v0, xm, vm, depth + 1);
          fillInterval(xm, vm, x1, v1, depth + 1);
        } else {
          fillInterval(x0, v0, xm, vm, depth + 1);
        }
      } else {
        if (vm.finite) {
          fillInterval(x0, v0, xm, vm, depth + 1);
          fillInterval(xm, vm, x1, v1, depth + 1);
        } else {
          fillInterval(xm, vm, x1, v1, depth + 1);
        }
      }
      return;
    }

    const y0 = v0.wy;
    const y1 = v1.wy;
    const oppositeSigns = (y0 > 0 && y1 < 0) || (y0 < 0 && y1 > 0);

    // Opposite signs: bisect to distinguish true roots, vertical asymptotes, and jumps
    if (oppositeSigns) {
      const s0 = y0 > 0 ? 1 : -1;
      const s1 = y1 > 0 ? 1 : -1;
      const bothPastCap =
        isClippedOffscreen(v0.sy, s0) && isClippedOffscreen(v1.sy, s1);
      const dxClose =
        Math.abs(x1 - x0) <= 1e-7 * Math.max(1, Math.abs(0.5 * (x0 + x1)));

      if (depth >= maxDepth || evalsRemaining <= 0 || dxClose) {
        const xm = 0.5 * (x0 + x1);
        if (bothPastCap) {
          // Vertical asymptote pole pinned accurately to xm: zero gap, zero slant
          pushVerticalCap(x0, xm, s0);
          pushVerticalCap(xm, x1, s1);
        } else if (Math.abs(v1.sy - v0.sy) > jumpSplitDyPx) {
          // Jump discontinuity across zero (e.g. sign(x), floor(x)): crisp vertical wall at xm
          pushQuadScreen(x0, v0.sy, xm, v0.sy, s0);
          pushQuadScreen(xm, v1.sy, x1, v1.sy, s1);
        } else {
          const tRoot = y0 / (y0 - y1);
          const xRoot = x0 + tRoot * (x1 - x0);
          pushQuadScreen(x0, v0.sy, xRoot, yAxisSy, s0);
          pushQuadScreen(xRoot, yAxisSy, x1, v1.sy, s1);
        }
        return;
      }

      // Smooth linear root crossing once the bracket is small in screen space
      if (
        !bothPastCap &&
        Math.abs(v1.sy - v0.sy) <= rootLinearDyPx &&
        Math.abs(y0 - y1) < 1
      ) {
        const tRoot = y0 / (y0 - y1);
        const xRoot = x0 + tRoot * (x1 - x0);
        pushQuadScreen(x0, v0.sy, xRoot, yAxisSy, s0);
        pushQuadScreen(xRoot, yAxisSy, x1, v1.sy, s1);
        return;
      }

      evalsRemaining -= 1;
      const xm = 0.5 * (x0 + x1);
      const vm = evalVal(xm);
      fillInterval(x0, v0, xm, vm, depth + 1);
      fillInterval(xm, vm, x1, v1, depth + 1);
      return;
    }

    // Same sign (or zero at an endpoint)
    if (y0 === 0 && y1 === 0) return;
    const signVal = y0 + y1 >= 0 ? 1 : -1;

    // Both endpoints past the same off-screen ceiling -> solid cap unless suspicious
    if (
      !forceSubdivide &&
      isClippedOffscreen(v0.sy, signVal) &&
      isClippedOffscreen(v1.sy, signVal)
    ) {
      pushVerticalCap(x0, x1, signVal);
      return;
    }

    const c0 = clampFillSy(v0.sy, signVal);
    const c1 = clampFillSy(v1.sy, signVal);
    const dyPx = Math.abs(c1 - c0);
    const needsSubdivide = forceSubdivide || dyPx > subdivideDyPx;

    if (!needsSubdivide) {
      pushQuadScreen(x0, v0.sy, x1, v1.sy, signVal);
      return;
    }

    const dxClose =
      Math.abs(x1 - x0) <= 1e-7 * Math.max(1, Math.abs(0.5 * (x0 + x1)));
    if (depth >= maxDepth || evalsRemaining <= 0 || dxClose) {
      const xm = 0.5 * (x0 + x1);
      if (dyPx > jumpSplitDyPx) {
        // Same-sign jump discontinuity (e.g. floor(x) between 1 and 2)
        pushQuadScreen(x0, v0.sy, xm, v0.sy, signVal);
        pushQuadScreen(xm, v1.sy, x1, v1.sy, signVal);
      } else {
        pushQuadScreen(x0, v0.sy, x1, v1.sy, signVal);
      }
      return;
    }

    evalsRemaining -= 1;
    const xm = 0.5 * (x0 + x1);
    const vm = evalVal(xm);
    const midSpike =
      vm.finite &&
      ((signVal >= 0 && vm.sy < Math.min(v0.sy, v1.sy) - 0.5 * subdivideDyPx) ||
        (signVal < 0 && vm.sy > Math.max(v0.sy, v1.sy) + 0.5 * subdivideDyPx));
    fillInterval(x0, v0, xm, vm, depth + 1, midSpike);
    fillInterval(xm, vm, x1, v1, depth + 1, midSpike);
  };

  let prevX = lo;
  let prev = evalVal(lo);
  let prevDyPx = 0;

  for (let i = 1; i <= n; i++) {
    if (tris.length >= maxTriangles) break;
    const x = i === n ? hi : lo + ((hi - lo) * i) / n;
    const curr = evalVal(x);

    const dyPx = prev.finite && curr.finite ? curr.sy - prev.sy : 0;
    // Detect symmetric even-order poles (e.g. 1/x^2) bridging at similar height
    const steepTurnaround =
      prev.finite &&
      curr.finite &&
      Math.abs(prevDyPx) > subdivideDyPx * 0.65 &&
      ((prevDyPx < 0 && dyPx >= -2) || (prevDyPx > 0 && dyPx <= 2)) &&
      Math.abs(curr.sy - prev.sy) < subdivideDyPx;

    evalsRemaining = maxEvalsPerInterval;
    fillInterval(prevX, prev, x, curr, 0, steepTurnaround);

    prevX = x;
    prev = curr;
    prevDyPx = dyPx;
  }

  return tris;
}

function goldenSectionOpt(
  fn: ScalarEvaluator,
  loInit: number,
  hiInit: number,
  maximize: boolean,
  iterations = 30,
): { x: number; y: number } | null {
  const phi = (Math.sqrt(5) - 1) / 2;
  let lo = loInit;
  let hi = hiInit;
  const score = (x: number) => {
    const y = fn(x);
    if (!Number.isFinite(y)) return Number.POSITIVE_INFINITY;
    return maximize ? -y : y;
  };
  let x1 = hi - phi * (hi - lo);
  let x2 = lo + phi * (hi - lo);
  let s1 = score(x1);
  let s2 = score(x2);
  for (let i = 0; i < iterations; i++) {
    if (s1 < s2) {
      hi = x2;
      x2 = x1;
      s2 = s1;
      x1 = hi - phi * (hi - lo);
      s1 = score(x1);
    } else {
      lo = x1;
      x1 = x2;
      s1 = s2;
      x2 = lo + phi * (hi - lo);
      s2 = score(x2);
    }
  }
  const x = 0.5 * (lo + hi);
  const y = fn(x);
  if (!Number.isFinite(y)) return null;
  return { x, y };
}

function bisectRoot(
  fn: ScalarEvaluator,
  loInit: number,
  hiInit: number,
  fLoInit: number,
  iterations = 52,
): number | null {
  let lo = loInit;
  let hi = hiInit;
  let fLo = fLoInit;
  for (let i = 0; i < iterations; i++) {
    const mid = 0.5 * (lo + hi);
    const fMid = fn(mid);
    if (!Number.isFinite(fMid)) return null;
    if (Math.abs(fMid) < 1e-12) return mid;
    if ((fLo > 0 && fMid > 0) || (fLo < 0 && fMid < 0)) {
      lo = mid;
      fLo = fMid;
    } else {
      hi = mid;
    }
    if (hi - lo < 1e-11 * Math.max(1, Math.abs(mid))) break;
  }
  const x = 0.5 * (lo + hi);
  const fx = fn(x);
  if (!Number.isFinite(fx)) return null;
  return Math.abs(fx) < 1e-4 ? x : null;
}

/**
 * Find visible roots f(x) = 0 on [xMin, xMax], handling sign-change roots,
 * even-multiplicity tangent roots (e.g. x^2 at 0), and rejecting poles like 1/x.
 */
export function findRoots(
  fn: ScalarEvaluator,
  xMin: number,
  xMax: number,
  samples = 520,
  maxResults = 40,
): RootPoint[] {
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin) {
    return [];
  }
  const n = Math.max(64, Math.min(1200, Math.round(samples)));
  const span = xMax - xMin;
  const step = span / n;
  const xs = new Float64Array(n + 1);
  const ys = new Float64Array(n + 1);

  for (let i = 0; i <= n; i++) {
    const x = xMin + step * i;
    xs[i] = x;
    const y = fn(x);
    ys[i] = Number.isFinite(y) ? y : Number.NaN;
  }

  const dedupeEps = Math.max(1e-5, span * 1.5e-3);
  const raw: number[] = [];
  const addRoot = (x: number) => {
    if (!Number.isFinite(x) || x < xMin - 1e-9 || x > xMax + 1e-9) return;
    const clampedX = Math.abs(x) < 1e-10 ? 0 : x;
    if (raw.some((r) => Math.abs(r - clampedX) < dedupeEps)) return;
    raw.push(clampedX);
  };

  for (let i = 0; i < n; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const y0 = ys[i];
    const y1 = ys[i + 1];

    if (Number.isFinite(y0) && Math.abs(y0) < 1e-10) {
      addRoot(x0);
      continue;
    }

    if (Number.isFinite(y0) && Number.isFinite(y1)) {
      // Sign change -> bisection with pole rejection
      if ((y0 > 0 && y1 < 0) || (y0 < 0 && y1 > 0)) {
        const root = bisectRoot(fn, x0, x1, y0);
        if (root !== null) {
          const check = Math.abs(fn(root));
          const neighborScale = Math.max(Math.abs(y0), Math.abs(y1));
          if (check < 1e-4 && neighborScale < 1e5) {
            addRoot(root);
          }
        }
      }
    }

    // Even-multiplicity tangent root candidate (e.g. x^2 = 0)
    if (i > 0) {
      const ym = ys[i - 1];
      if (Number.isFinite(ym) && Number.isFinite(y0) && Number.isFinite(y1)) {
        const am = Math.abs(ym);
        const a0 = Math.abs(y0);
        const a1 = Math.abs(y1);
        if (a0 <= am && a0 <= a1 && (a0 < am || a0 < a1) && a0 < 0.25) {
          const opt = goldenSectionOpt(
            (x) => Math.abs(fn(x)),
            xs[i - 1],
            x1,
            false,
            28,
          );
          if (opt && Number.isFinite(opt.y) && opt.y < 1e-5) {
            addRoot(opt.x);
          }
        }
      }
    }
  }

  if (Number.isFinite(ys[n]) && Math.abs(ys[n]) < 1e-10) {
    addRoot(xs[n]);
  }

  raw.sort((a, b) => a - b);
  return raw.slice(0, maxResults).map((x) => ({ x }));
}

/**
 * Find visible critical points on [xMin, xMax]:
 * - Smooth local minima/maxima (f'(x) = 0, classified with f''(x))
 * - Degenerate stationary points (f'(x) = 0, f''(x) = 0, e.g., x^3 or x^4 at 0)
 * - Sharp corner local minima/maxima (e.g., |x|), while rejecting poles & jumps.
 */
export function findExtrema(
  fn: ScalarEvaluator,
  xMin: number,
  xMax: number,
  samples = 520,
  maxResults = 40,
): ExtremumPoint[] {
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin) {
    return [];
  }
  const n = Math.max(64, Math.min(1200, Math.round(samples)));
  const span = xMax - xMin;
  const step = span / n;
  const xs = new Float64Array(n + 1);
  const ys = new Float64Array(n + 1);

  for (let i = 0; i <= n; i++) {
    const x = xMin + step * i;
    xs[i] = x;
    const y = fn(x);
    ys[i] = Number.isFinite(y) ? y : Number.NaN;
  }

  const dedupeEps = Math.max(1e-5, span * 2e-3);
  const results: ExtremumPoint[] = [];

  const addCritical = (
    x: number,
    y: number,
    kind: "min" | "max" | "stationary",
  ) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (Math.abs(y) > 1e5) return;
    if (x < xMin + step * 0.25 || x > xMax - step * 0.25) return;
    const cleanX = Math.abs(x) < 1e-10 ? 0 : x;
    const cleanY = Math.abs(y) < 1e-10 ? 0 : y;
    if (results.some((r) => Math.abs(r.x - cleanX) < dedupeEps)) return;

    // Continuity sanity guard to avoid reporting poles or jump discontinuities
    const eps = Math.max(1e-6, step * 0.05);
    const yL = fn(x - eps);
    const yR = fn(x + eps);
    if (!Number.isFinite(yL) || !Number.isFinite(yR)) return;
    const maxJump = Math.max(0.25, Math.abs(y) * 0.35 + step * 25);
    if (Math.abs(yL - y) > maxJump || Math.abs(yR - y) > maxJump) return;

    if (kind === "min" && (yL < y - 1e-6 || yR < y - 1e-6)) return;
    if (kind === "max" && (yL > y + 1e-6 || yR > y + 1e-6)) return;

    const deriv = computeDerivative(fn, x);
    const isSmoothStationary =
      deriv.differentiable &&
      deriv.slope !== null &&
      Math.abs(deriv.slope) <= Math.max(1e-2, Math.abs(y) * 1e-3 + 5e-3);
    const d1 =
      deriv.differentiable && deriv.slope !== null
        ? Math.abs(deriv.slope) < 1e-4
          ? 0
          : deriv.slope
        : null;
    const d2 =
      deriv.secondDifferentiable && deriv.secondDerivative !== null
        ? Math.abs(deriv.secondDerivative) < 1e-4
          ? 0
          : deriv.secondDerivative
        : null;
    const isDegenerate =
      isSmoothStationary &&
      deriv.secondDifferentiable &&
      deriv.concavity === "inconclusive";

    if (kind === "stationary") {
      if (!isSmoothStationary) return;
      if (deriv.secondDifferentiable && deriv.concavity === "convex") {
        results.push({
          x: cleanX,
          y: cleanY,
          kind: "min",
          stationary: true,
          firstDerivative: d1,
          secondDerivative: d2,
          degenerate: false,
        });
      } else if (deriv.secondDifferentiable && deriv.concavity === "concave") {
        results.push({
          x: cleanX,
          y: cleanY,
          kind: "max",
          stationary: true,
          firstDerivative: d1,
          secondDerivative: d2,
          degenerate: false,
        });
      } else if (isDegenerate) {
        results.push({
          x: cleanX,
          y: cleanY,
          kind: "stationary",
          stationary: true,
          firstDerivative: d1,
          secondDerivative: d2,
          degenerate: true,
        });
      }
      return;
    }

    results.push({
      x: cleanX,
      y: cleanY,
      kind,
      stationary: isSmoothStationary,
      firstDerivative: isSmoothStationary ? d1 : null,
      secondDerivative: isSmoothStationary ? d2 : null,
      degenerate: isDegenerate,
    });
  };

  // Pass 1: Local minima & maxima (smooth + sharp corners)
  for (let i = 1; i < n; i++) {
    const ym = ys[i - 1];
    const y0 = ys[i];
    const y1 = ys[i + 1];
    if (!Number.isFinite(ym) || !Number.isFinite(y0) || !Number.isFinite(y1)) {
      continue;
    }

    const isMin = y0 <= ym && y0 <= y1 && (y0 < ym || y0 < y1);
    const isMax = y0 >= ym && y0 >= y1 && (y0 > ym || y0 > y1);
    if (!isMin && !isMax) continue;

    const opt = goldenSectionOpt(fn, xs[i - 1], xs[i + 1], isMax, 30);
    if (opt) {
      addCritical(opt.x, opt.y, isMax ? "max" : "min");
    }
  }

  // Pass 2: Degenerate / saddle stationary points where f'(x) = 0 without changing sign (e.g., x^3 at 0)
  const fastSlope = (x: number): number => {
    const h = Math.max(1e-5, Math.abs(x) * 1e-5);
    const yL = fn(x - h);
    const yR = fn(x + h);
    if (!Number.isFinite(yL) || !Number.isFinite(yR)) return Number.NaN;
    const s = (yR - yL) / (2 * h);
    return Number.isFinite(s) && Math.abs(s) < 1e4 ? s : Number.NaN;
  };

  const slopes = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {
    slopes[i] = Number.isFinite(ys[i]) ? fastSlope(xs[i]) : Number.NaN;
  }
  const slopeZeroTol = Math.max(1e-3, step * 0.2);
  for (let i = 1; i < n; i++) {
    const sL = slopes[i - 1];
    const s0 = slopes[i];
    const sR = slopes[i + 1];
    if (!Number.isFinite(sL) || !Number.isFinite(s0) || !Number.isFinite(sR)) {
      continue;
    }
    const aL = Math.abs(sL);
    const a0 = Math.abs(s0);
    const aR = Math.abs(sR);
    if (
      a0 <= aL &&
      a0 <= aR &&
      (a0 < aL || a0 < aR) &&
      a0 <= Math.max(0.25, slopeZeroTol)
    ) {
      const opt = goldenSectionOpt(
        (x) => Math.abs(fastSlope(x)),
        xs[i - 1],
        xs[i + 1],
        false,
        28,
      );
      if (opt && Number.isFinite(opt.y) && opt.y <= 1e-3) {
        const yOpt = fn(opt.x);
        if (Number.isFinite(yOpt)) {
          addCritical(opt.x, yOpt, "stationary");
        }
      }
    }
  }

  results.sort((a, b) => a.x - b.x);
  return results.slice(0, maxResults);
}

/**
 * Find visible inflection points on [xMin, xMax] where concavity changes sign.
 * Covers both smooth zero-crossings of f''(x) and undefined-f'' points where f
 * remains continuous and concavity flips sign (e.g., cbrt(x), x*|x| at 0), while
 * rejecting even-multiplicity touches (e.g., x^4), poles (1/x), and jump steps.
 */
export function findInflections(
  fn: ScalarEvaluator,
  xMin: number,
  xMax: number,
  samples = 520,
  maxResults = 40,
): InflectionPoint[] {
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin) {
    return [];
  }
  const n = Math.max(64, Math.min(1200, Math.round(samples)));
  const span = xMax - xMin;
  const step = span / n;
  const xs = new Float64Array(n + 1);
  const ys = new Float64Array(n + 1);
  const d2s = new Float64Array(n + 1);

  const evalD2 = (x: number): number => {
    const h = Math.max(1e-4, Math.abs(x) * 1e-4);
    const v = rawSecondDerivative(fn, x, h);
    if (!Number.isFinite(v) || Math.abs(v) > 1e6) return Number.NaN;
    return v;
  };

  let maxAbsY = 1;
  for (let i = 0; i <= n; i++) {
    const x = xMin + step * i;
    xs[i] = x;
    const y = fn(x);
    if (Number.isFinite(y) && Math.abs(y) < 1e5) {
      ys[i] = y;
      if (Math.abs(y) > maxAbsY) maxAbsY = Math.abs(y);
      d2s[i] = evalD2(x);
    } else {
      ys[i] = Number.NaN;
      d2s[i] = Number.NaN;
    }
  }

  const zeroTol = Math.max(1e-4, maxAbsY * 1e-6);
  const dedupeEps = Math.max(1e-4, span * 2.5e-3);
  const results: InflectionPoint[] = [];

  const signOf = (v: number): -1 | 0 | 1 => {
    if (!Number.isFinite(v)) return 0;
    if (Math.abs(v) <= zeroTol) return 0;
    return v > 0 ? 1 : -1;
  };

  const verifyAndAdd = (xc: number) => {
    if (!Number.isFinite(xc)) return;
    if (xc < xMin + step * 0.25 || xc > xMax - step * 0.25) return;
    const cleanX = Math.abs(xc) < 1e-10 ? 0 : xc;
    if (results.some((r) => Math.abs(r.x - cleanX) < dedupeEps)) return;

    const yc = fn(cleanX);
    if (!Number.isFinite(yc) || Math.abs(yc) > 1e5) return;
    const cleanY = Math.abs(yc) < 1e-10 ? 0 : yc;

    // Continuity guard: reject poles and finite step jumps (e.g., 1/x, sign(x))
    const eps1 = Math.max(1e-4, Math.min(1e-2, step * 0.2));
    const eps2 = eps1 * 0.25;
    const yL1 = fn(cleanX - eps1);
    const yR1 = fn(cleanX + eps1);
    const yL2 = fn(cleanX - eps2);
    const yR2 = fn(cleanX + eps2);
    if (
      !Number.isFinite(yL1) ||
      !Number.isFinite(yR1) ||
      !Number.isFinite(yL2) ||
      !Number.isFinite(yR2)
    ) {
      return;
    }
    const jump1 = Math.abs(yR1 - yL1);
    const jump2 = Math.abs(yR2 - yL2);
    const maxJump = Math.max(0.25, Math.abs(yc) * 0.35 + eps1 * 40);
    if (jump1 > maxJump) return;
    if (jump2 > Math.max(1e-2, jump1 * 0.92)) return;

    // Strictly one-sided concavity sign-change verification
    const sideH = Math.max(2e-3, Math.min(0.05, span * 1e-3));
    const sh = sideH * 0.25;
    const d2L = rawSecondDerivative(fn, cleanX - sideH, sh);
    const d2R = rawSecondDerivative(fn, cleanX + sideH, sh);
    if (!Number.isFinite(d2L) || !Number.isFinite(d2R)) return;
    const sideTol = Math.max(1e-4, Math.abs(yc) * 1e-6);
    if (Math.abs(d2L) <= sideTol || Math.abs(d2R) <= sideTol) return;
    if ((d2L > 0 && d2R > 0) || (d2L < 0 && d2R < 0)) return;

    const deriv = computeDerivative(fn, cleanX);
    const firstDerivative =
      deriv.differentiable && deriv.slope !== null
        ? Math.abs(deriv.slope) < 1e-4
          ? 0
          : deriv.slope
        : null;
    const secondDerivativeDefined =
      deriv.secondDifferentiable && deriv.secondDerivative !== null;
    const secondDerivative = secondDerivativeDefined
      ? Math.abs(deriv.secondDerivative!) < 1e-3
        ? 0
        : deriv.secondDerivative!
      : null;

    results.push({
      x: cleanX,
      y: cleanY,
      secondDerivativeDefined,
      firstDerivative,
      secondDerivative,
      transition: d2L < 0 ? "concave-to-convex" : "convex-to-concave",
    });
  };

  const bisectSignFlip = (aInit: number, bInit: number, sA: -1 | 1): number => {
    let a = aInit;
    let b = bInit;
    for (let k = 0; k < 34; k++) {
      const m = 0.5 * (a + b);
      const v = evalD2(m);
      if (!Number.isFinite(v)) {
        // Undefined f'' (e.g., cbrt(x)): probe slightly left/right to bracket
        const gap = (b - a) * 0.1;
        const vL = evalD2(m - gap);
        if (Number.isFinite(vL) && Math.abs(vL) > zeroTol) {
          if ((vL > 0 ? 1 : -1) === sA) a = m - gap;
          else b = m - gap;
        } else {
          return m;
        }
        continue;
      }
      if (Math.abs(v) <= zeroTol * 0.25) return m;
      const sM = v > 0 ? 1 : -1;
      if (sM === sA) a = m;
      else b = m;
      if (b - a < 1e-8) return 0.5 * (a + b);
    }
    return 0.5 * (a + b);
  };

  let prevSign: -1 | 0 | 1 = 0;
  let prevIdx = -1;
  for (let i = 0; i <= n; i++) {
    const s = signOf(d2s[i]);
    if (s === 0) continue;
    if (prevSign !== 0 && s !== prevSign) {
      // Allow narrow zero or undefined bridge (covers cbrt(x), x*|x|, x^3 plateaus)
      if (i - prevIdx <= 4) {
        const xc = bisectSignFlip(xs[prevIdx], xs[i], prevSign);
        verifyAndAdd(xc);
      }
    }
    prevSign = s;
    prevIdx = i;
  }

  results.sort((a, b) => a.x - b.x);
  return results.slice(0, maxResults);
}

/**
 * Find visible intersection points of f(x) and g(x) on [xMin, xMax].
 */
export function findIntersections(
  fnA: ScalarEvaluator,
  fnB: ScalarEvaluator,
  xMin: number,
  xMax: number,
  samples = 520,
  maxResults = 40,
): IntersectionPoint[] {
  const diff: ScalarEvaluator = (x) => {
    const a = fnA(x);
    const b = fnB(x);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return Number.NaN;
    return a - b;
  };
  const roots = findRoots(diff, xMin, xMax, samples, maxResults);
  const out: IntersectionPoint[] = [];
  for (const r of roots) {
    const yA = fnA(r.x);
    const yB = fnB(r.x);
    if (!Number.isFinite(yA) || !Number.isFinite(yB)) continue;
    if (Math.abs(yA - yB) > 1e-3) continue;
    const y = 0.5 * (yA + yB);
    out.push({
      x: Math.abs(r.x) < 1e-10 ? 0 : r.x,
      y: Math.abs(y) < 1e-10 ? 0 : y,
    });
  }
  return out;
}
