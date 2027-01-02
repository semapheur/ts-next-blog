import type { Bounds3D, Vec3 } from "./plot3dTypes"
import type { ViewTransform, WorldBounds } from "./types"

// ============================================================================
// Types & Defaults
// ============================================================================

export type AxisScaleMode = "linear" | "log" | "symlog" | "asinh" | "power"

export interface AxisScaleConfig {
  mode: AxisScaleMode
  /** Positive logarithmic base (≠ 1) used by `log` and `symlog` modes. */
  base: number
  /** Linear region half-width (> 0) around zero used by `symlog`. */
  linthresh: number
  /** Scale (> 0) controlling the linear-to-log transition used by `asinh`. */
  asinhScale: number
  /** Positive exponent (> 0) used by signed `power` scaling: sign(x) * |x|^p. */
  exponent: number
}

export interface AxisScaling2D {
  x: AxisScaleConfig
  y: AxisScaleConfig
  /** Transform vectors, tangents, and field arrows via the local Jacobian. */
  jacobianVectors: boolean
}

export interface AxisScaling3D {
  x: AxisScaleConfig
  y: AxisScaleConfig
  z: AxisScaleConfig
  /** Transform 3D vectors, tangents, and field arrows via the local Jacobian. */
  jacobianVectors: boolean
}

export interface ScaledTick {
  /** Original mathematical coordinate value. */
  mathValue: number
  /** Transformed display-space coordinate u = T(mathValue). */
  displayValue: number
  /** Formatted label text in mathematical coordinates. */
  label: string
  /** True for major labeled ticks/gridlines, false for minor subdivisions. */
  major: boolean
}

export interface AxisRangeShiftResult {
  min: number
  max: number
  shifted: boolean
  notice: string | null
}

export const DEFAULT_AXIS_SCALE_CONFIG: AxisScaleConfig = {
  mode: "linear",
  base: 10,
  linthresh: 1,
  asinhScale: 1,
  exponent: 1,
}

export const DEFAULT_AXIS_SCALING_2D: AxisScaling2D = {
  x: { ...DEFAULT_AXIS_SCALE_CONFIG },
  y: { ...DEFAULT_AXIS_SCALE_CONFIG },
  jacobianVectors: true,
}

export const DEFAULT_AXIS_SCALING_3D: AxisScaling3D = {
  x: { ...DEFAULT_AXIS_SCALE_CONFIG },
  y: { ...DEFAULT_AXIS_SCALE_CONFIG },
  z: { ...DEFAULT_AXIS_SCALE_CONFIG },
  jacobianVectors: true,
}

export const AXIS_SCALE_STORAGE_KEYS = {
  gpu2d: "plot-axis-scaling-gpu-2d-v1",
  svg2d: "plot-axis-scaling-svg-2d-v1",
  gpu3d: "plot-axis-scaling-gpu-3d-v1",
} as const

const MAX_SAFE_MAG = 1e300
const MAX_DISPLAY_EXP = 300
const MIN_POSITIVE_BASE_DIST = 1e-4

// ============================================================================
// Validation & Sanitization
// ============================================================================

export function validateAxisScaleConfig(cfg: AxisScaleConfig): string | null {
  if (cfg.mode === "log" || cfg.mode === "symlog") {
    if (!Number.isFinite(cfg.base) || cfg.base <= 0 || Math.abs(cfg.base - 1) < MIN_POSITIVE_BASE_DIST) {
      return "Base must be positive and not equal to 1."
    }
  }
  if (cfg.mode === "symlog") {
    if (!Number.isFinite(cfg.linthresh) || cfg.linthresh <= 0) {
      return "Linear threshold must be greater than 0."
    }
  }
  if (cfg.mode === "asinh") {
    if (!Number.isFinite(cfg.asinhScale) || cfg.asinhScale <= 0) {
      return "Asinh scale must be greater than 0."
    }
  }
  if (cfg.mode === "power") {
    if (!Number.isFinite(cfg.exponent) || cfg.exponent <= 0 || cfg.exponent > 12) {
      return "Exponent must be in (0, 12]."
    }
  }
  return null
}

export function sanitizeAxisScaleConfig(
  raw: Partial<AxisScaleConfig> | undefined | null,
): AxisScaleConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AXIS_SCALE_CONFIG }
  const mode: AxisScaleMode =
    raw.mode === "log" ||
    raw.mode === "symlog" ||
    raw.mode === "asinh" ||
    raw.mode === "power"
      ? raw.mode
      : "linear"
  let base = typeof raw.base === "number" && Number.isFinite(raw.base) ? raw.base : 10
  if (base <= 0 || Math.abs(base - 1) < MIN_POSITIVE_BASE_DIST) base = 10
  const linthresh =
    typeof raw.linthresh === "number" && Number.isFinite(raw.linthresh) && raw.linthresh > 0
      ? raw.linthresh
      : 1
  const asinhScale =
    typeof raw.asinhScale === "number" && Number.isFinite(raw.asinhScale) && raw.asinhScale > 0
      ? raw.asinhScale
      : 1
  const exponent =
    typeof raw.exponent === "number" &&
    Number.isFinite(raw.exponent) &&
    raw.exponent > 0 &&
    raw.exponent <= 12
      ? raw.exponent
      : 1
  return { mode, base, linthresh, asinhScale, exponent }
}

export function isLinearAxis(cfg: AxisScaleConfig | undefined): boolean {
  return !cfg || cfg.mode === "linear"
}

export function isAnyAxisNonlinear2D(scaling: AxisScaling2D | undefined): boolean {
  if (!scaling) return false
  return !isLinearAxis(scaling.x) || !isLinearAxis(scaling.y)
}

export function isAnyAxisNonlinear3D(scaling: AxisScaling3D | undefined): boolean {
  if (!scaling) return false
  return !isLinearAxis(scaling.x) || !isLinearAxis(scaling.y) || !isLinearAxis(scaling.z)
}

export function hasLogAxis2D(scaling: AxisScaling2D | undefined): boolean {
  if (!scaling) return false
  return scaling.x.mode === "log" || scaling.y.mode === "log"
}

export function hasLogAxis3D(scaling: AxisScaling3D | undefined): boolean {
  if (!scaling) return false
  return scaling.x.mode === "log" || scaling.y.mode === "log" || scaling.z.mode === "log"
}

export function isValidMathValue(x: number, cfg: AxisScaleConfig | undefined): boolean {
  if (!Number.isFinite(x)) return false
  if (!cfg || cfg.mode === "linear") return true
  if (cfg.mode === "log") return x > 0
  return true
}

// ============================================================================
// Forward, Inverse, and Derivative Transformations
// ============================================================================

function safeBase(cfg: AxisScaleConfig): { base: number; lnB: number } {
  const b = Number.isFinite(cfg.base) && cfg.base > 0 && Math.abs(cfg.base - 1) >= MIN_POSITIVE_BASE_DIST
    ? cfg.base
    : 10
  return { base: b, lnB: Math.log(b) }
}

function clampFinite(v: number): number {
  if (!Number.isFinite(v)) return v > 0 ? MAX_SAFE_MAG : v < 0 ? -MAX_SAFE_MAG : NaN
  if (v > MAX_SAFE_MAG) return MAX_SAFE_MAG
  if (v < -MAX_SAFE_MAG) return -MAX_SAFE_MAG
  return v
}

/**
 * Forward coordinate transform: mathematical coordinate `x` -> display-space `u = T(x)`.
 * Returns `NaN` for invalid domains (such as `x <= 0` in `log` mode).
 */
export function mathToDisplay(x: number, cfg: AxisScaleConfig | undefined): number {
  if (!Number.isFinite(x)) return NaN
  if (!cfg || cfg.mode === "linear") return x

  switch (cfg.mode) {
    case "log": {
      if (x <= 0) return NaN
      const { lnB } = safeBase(cfg)
      return Math.log(x) / lnB
    }
    case "symlog": {
      const t = Math.max(1e-12, cfg.linthresh > 0 && Number.isFinite(cfg.linthresh) ? cfg.linthresh : 1)
      const { lnB } = safeBase(cfg)
      // C¹-smooth symlog: linear slope 1/(t*lnB) inside [-t, t], log_base outside
      const invLnB = 1 / lnB
      const ax = Math.abs(x)
      if (ax <= t) {
        return (x / t) * invLnB
      }
      return Math.sign(x) * (invLnB + Math.log(ax / t) / lnB)
    }
    case "asinh": {
      const s = Math.max(1e-12, cfg.asinhScale > 0 && Number.isFinite(cfg.asinhScale) ? cfg.asinhScale : 1)
      return Math.asinh(x / s)
    }
    case "power": {
      const p = cfg.exponent > 0 && Number.isFinite(cfg.exponent) ? cfg.exponent : 1
      if (x === 0) return 0
      const r = Math.pow(Math.abs(x), p)
      return Number.isFinite(r) ? Math.sign(x) * r : NaN
    }
  }
}

/**
 * Inverse coordinate transform: display-space `u` -> mathematical coordinate `x = T⁻¹(u)`.
 */
export function displayToMath(u: number, cfg: AxisScaleConfig | undefined): number {
  if (!Number.isFinite(u)) return NaN
  if (!cfg || cfg.mode === "linear") return u

  switch (cfg.mode) {
    case "log": {
      const { base, lnB } = safeBase(cfg)
      const exp = u * lnB
      if (exp > MAX_DISPLAY_EXP * Math.LN10) return MAX_SAFE_MAG
      if (exp < -MAX_DISPLAY_EXP * Math.LN10) return 0
      return clampFinite(Math.pow(base, u))
    }
    case "symlog": {
      const t = Math.max(1e-12, cfg.linthresh > 0 && Number.isFinite(cfg.linthresh) ? cfg.linthresh : 1)
      const { base, lnB } = safeBase(cfg)
      const invLnB = 1 / lnB
      const au = Math.abs(u)
      const thresholdU = Math.abs(invLnB)
      if (au <= thresholdU) {
        return (u / invLnB) * t
      }
      const logPart = (au - thresholdU) * (lnB < 0 ? -1 : 1)
      const exp = logPart * lnB
      if (exp > MAX_DISPLAY_EXP * Math.LN10) return Math.sign(u) * MAX_SAFE_MAG
      if (exp < -MAX_DISPLAY_EXP * Math.LN10) return 0
      return clampFinite(Math.sign(u) * t * Math.pow(base, logPart))
    }
    case "asinh": {
      const s = Math.max(1e-12, cfg.asinhScale > 0 && Number.isFinite(cfg.asinhScale) ? cfg.asinhScale : 1)
      if (Math.abs(u) > 700) return Math.sign(u) * MAX_SAFE_MAG
      return clampFinite(s * Math.sinh(u))
    }
    case "power": {
      const p = cfg.exponent > 0 && Number.isFinite(cfg.exponent) ? cfg.exponent : 1
      if (u === 0) return 0
      const r = Math.pow(Math.abs(u), 1 / p)
      return clampFinite(Math.sign(u) * r)
    }
  }
}

/**
 * Local derivative dT/dx for Jacobian vector & tangent transformations.
 * Safely clamps singularities (e.g. x → 0 for power p < 1).
 */
export function axisDerivative(x: number, cfg: AxisScaleConfig | undefined): number {
  if (!Number.isFinite(x)) return NaN
  if (!cfg || cfg.mode === "linear") return 1

  switch (cfg.mode) {
    case "log": {
      if (x <= 0) return NaN
      const { lnB } = safeBase(cfg)
      return clampFinite(1 / (Math.max(1e-300, x) * lnB))
    }
    case "symlog": {
      const t = Math.max(1e-12, cfg.linthresh > 0 && Number.isFinite(cfg.linthresh) ? cfg.linthresh : 1)
      const { lnB } = safeBase(cfg)
      const denom = Math.max(t, Math.abs(x)) * lnB
      return 1 / denom
    }
    case "asinh": {
      const s = Math.max(1e-12, cfg.asinhScale > 0 && Number.isFinite(cfg.asinhScale) ? cfg.asinhScale : 1)
      return 1 / Math.hypot(s, x)
    }
    case "power": {
      const p = cfg.exponent > 0 && Number.isFinite(cfg.exponent) ? cfg.exponent : 1
      if (Math.abs(p - 1) < 1e-12) return 1
      const ax = Math.max(1e-6, Math.abs(x))
      const d = p * Math.pow(ax, p - 1)
      if (!Number.isFinite(d)) return 1e6
      return Math.max(-1e6, Math.min(1e6, d))
    }
  }
}

// ============================================================================
// Coordinate Pair / Triple & Bounds Helpers
// ============================================================================

export function mathToDisplay2D(
  x: number,
  y: number,
  scaling: AxisScaling2D | undefined,
): { x: number; y: number } {
  if (!scaling) return { x, y }
  return {
    x: mathToDisplay(x, scaling.x),
    y: mathToDisplay(y, scaling.y),
  }
}

export function displayToMath2D(
  u: number,
  v: number,
  scaling: AxisScaling2D | undefined,
): { x: number; y: number } {
  if (!scaling) return { x: u, y: v }
  return {
    x: displayToMath(u, scaling.x),
    y: displayToMath(v, scaling.y),
  }
}

export function mathToDisplay3D(p: Vec3, scaling: AxisScaling3D | undefined): Vec3 {
  if (!scaling) return p
  return {
    x: mathToDisplay(p.x, scaling.x),
    y: mathToDisplay(p.y, scaling.y),
    z: mathToDisplay(p.z, scaling.z),
  }
}

export function displayToMath3D(p: Vec3, scaling: AxisScaling3D | undefined): Vec3 {
  if (!scaling) return p
  return {
    x: displayToMath(p.x, scaling.x),
    y: displayToMath(p.y, scaling.y),
    z: displayToMath(p.z, scaling.z),
  }
}

export function mathBoundsToDisplayBounds3D(
  b: Bounds3D,
  scaling: AxisScaling3D | undefined,
): Bounds3D {
  if (!scaling || !isAnyAxisNonlinear3D(scaling)) return b
  const safeMap = (val: number, cfg: AxisScaleConfig, fallback: number) => {
    const r = mathToDisplay(val, cfg)
    return Number.isFinite(r) ? r : fallback
  }
  const x0 = safeMap(b.xMin, scaling.x, -1)
  const x1 = safeMap(b.xMax, scaling.x, 2)
  const y0 = safeMap(b.yMin, scaling.y, -1)
  const y1 = safeMap(b.yMax, scaling.y, 2)
  const z0 = safeMap(b.zMin, scaling.z, -1)
  const z1 = safeMap(b.zMax, scaling.z, 2)
  return {
    xMin: Math.min(x0, x1),
    xMax: Math.max(x0, x1),
    yMin: Math.min(y0, y1),
    yMax: Math.max(y0, y1),
    zMin: Math.min(z0, z1),
    zMax: Math.max(z0, z1),
  }
}

export function displayBoundsToMathBounds3D(
  db: Bounds3D,
  scaling: AxisScaling3D | undefined,
): Bounds3D {
  if (!scaling || !isAnyAxisNonlinear3D(scaling)) return db
  const x0 = displayToMath(db.xMin, scaling.x)
  const x1 = displayToMath(db.xMax, scaling.x)
  const y0 = displayToMath(db.yMin, scaling.y)
  const y1 = displayToMath(db.yMax, scaling.y)
  const z0 = displayToMath(db.zMin, scaling.z)
  const z1 = displayToMath(db.zMax, scaling.z)
  return {
    xMin: Math.min(x0, x1),
    xMax: Math.max(x0, x1),
    yMin: Math.min(y0, y1),
    yMax: Math.max(y0, y1),
    zMin: Math.min(z0, z1),
    zMax: Math.max(z0, z1),
  }
}

export function transformDirection2D(
  x: number,
  y: number,
  vx: number,
  vy: number,
  scaling: AxisScaling2D | undefined,
): { dx: number; dy: number; valid: boolean } {
  if (!scaling || !isAnyAxisNonlinear2D(scaling)) {
    return { dx: vx, dy: vy, valid: Number.isFinite(vx) && Number.isFinite(vy) }
  }
  if (!isValidMathValue(x, scaling.x) || !isValidMathValue(y, scaling.y)) {
    return { dx: NaN, dy: NaN, valid: false }
  }
  if (scaling.jacobianVectors) {
    const jx = axisDerivative(x, scaling.x)
    const jy = axisDerivative(y, scaling.y)
    const dx = jx * vx
    const dy = jy * vy
    return { dx, dy, valid: Number.isFinite(dx) && Number.isFinite(dy) }
  }
  const p0 = mathToDisplay2D(x, y, scaling)
  const p1 = mathToDisplay2D(x + vx, y + vy, scaling)
  const dx = p1.x - p0.x
  const dy = p1.y - p0.y
  return { dx, dy, valid: Number.isFinite(dx) && Number.isFinite(dy) }
}

export function transformDirection3D(
  p: Vec3,
  v: Vec3,
  scaling: AxisScaling3D | undefined,
): { dir: Vec3; valid: boolean } {
  if (!scaling || !isAnyAxisNonlinear3D(scaling)) {
    return { dir: v, valid: Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z) }
  }
  if (
    !isValidMathValue(p.x, scaling.x) ||
    !isValidMathValue(p.y, scaling.y) ||
    !isValidMathValue(p.z, scaling.z)
  ) {
    return { dir: { x: NaN, y: NaN, z: NaN }, valid: false }
  }
  if (scaling.jacobianVectors) {
    const jx = axisDerivative(p.x, scaling.x)
    const jy = axisDerivative(p.y, scaling.y)
    const jz = axisDerivative(p.z, scaling.z)
    const dir: Vec3 = { x: jx * v.x, y: jy * v.y, z: jz * v.z }
    return { dir, valid: Number.isFinite(dir.x) && Number.isFinite(dir.y) && Number.isFinite(dir.z) }
  }
  const d0 = mathToDisplay3D(p, scaling)
  const d1 = mathToDisplay3D({ x: p.x + v.x, y: p.y + v.y, z: p.z + v.z }, scaling)
  const dir: Vec3 = { x: d1.x - d0.x, y: d1.y - d0.y, z: d1.z - d0.z }
  return { dir, valid: Number.isFinite(dir.x) && Number.isFinite(dir.y) && Number.isFinite(dir.z) }
}

// ============================================================================
// Viewport Range Auto-Shifting (Log Domain Safety)
// ============================================================================

export function sanitizeAxisRangeForMode(
  min: number,
  max: number,
  nextCfg: AxisScaleConfig,
  axisLabel = "Axis",
): AxisRangeShiftResult {
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  if (nextCfg.mode === "log") {
    const { base, lnB } = safeBase(nextCfg)
    const b = lnB > 0 ? base : 10
    if (lo > 0 && Number.isFinite(lo) && Number.isFinite(hi) && hi > lo) {
      return { min: lo, max: hi, shifted: false, notice: null }
    }
    const newMax =
      hi > 0 && Number.isFinite(hi)
        ? Math.pow(b, Math.ceil(Math.log(hi) / Math.log(b)))
        : Math.pow(b, 2)
    const newMin = Math.max(1e-6, Math.min(Math.pow(b, -1), newMax / Math.pow(b, 3)))
    const safeMin = newMin < newMax ? newMin : newMax / Math.pow(b, 2)
    return {
      min: safeMin,
      max: newMax,
      shifted: true,
      notice: `${axisLabel} shifted to [${formatScaledTick(safeMin, nextCfg)}, ${formatScaledTick(newMax, nextCfg)}] for logarithmic scale.`,
    }
  }
  return { min: lo, max: hi, shifted: false, notice: null }
}

/**
 * Remaps a 2D display-space ViewTransform when axis scaling changes so the
 * visible mathematical region stays anchored (and auto-shifts into a clean
 * positive decade range when entering `log` mode from `<= 0`).
 */
export function remapViewTransformForAxisChange(
  transform: ViewTransform,
  width: number,
  height: number,
  prevScaling: AxisScaling2D,
  nextScaling: AxisScaling2D,
): { transform: ViewTransform; shiftedAxes: Array<"x" | "y">; notices: string[] } {
  const w = Math.max(100, width)
  const h = Math.max(100, height)
  const prevDMinX = -transform.offsetX / transform.scaleX
  const prevDMaxX = (w - transform.offsetX) / transform.scaleX
  const prevDMinY = (transform.offsetY - h) / transform.scaleY
  const prevDMaxY = transform.offsetY / transform.scaleY

  const mathX0 = displayToMath(prevDMinX, prevScaling.x)
  const mathX1 = displayToMath(prevDMaxX, prevScaling.x)
  const mathY0 = displayToMath(prevDMinY, prevScaling.y)
  const mathY1 = displayToMath(prevDMaxY, prevScaling.y)

  const rx = sanitizeAxisRangeForMode(mathX0, mathX1, nextScaling.x, "X")
  const ry = sanitizeAxisRangeForMode(mathY0, mathY1, nextScaling.y, "Y")

  let nx0 = mathToDisplay(rx.min, nextScaling.x)
  let nx1 = mathToDisplay(rx.max, nextScaling.x)
  let ny0 = mathToDisplay(ry.min, nextScaling.y)
  let ny1 = mathToDisplay(ry.max, nextScaling.y)

  if (!Number.isFinite(nx0) || !Number.isFinite(nx1) || Math.abs(nx1 - nx0) < 1e-6) {
    nx0 = -1
    nx1 = 2
  }
  if (!Number.isFinite(ny0) || !Number.isFinite(ny1) || Math.abs(ny1 - ny0) < 1e-6) {
    ny0 = -1
    ny1 = 2
  }

  const dMinX = Math.min(nx0, nx1)
  const dMaxX = Math.max(nx0, nx1)
  const dMinY = Math.min(ny0, ny1)
  const dMaxY = Math.max(ny0, ny1)

  const scaleX = Math.max(2, Math.min(1e6, w / (dMaxX - dMinX)))
  const scaleY = Math.max(2, Math.min(1e6, h / (dMaxY - dMinY)))

  const shiftedAxes: Array<"x" | "y"> = []
  const notices: string[] = []
  if (rx.shifted && rx.notice) { shiftedAxes.push("x"); notices.push(rx.notice) }
  if (ry.shifted && ry.notice) { shiftedAxes.push("y"); notices.push(ry.notice) }

  return {
    transform: {
      scaleX,
      scaleY,
      offsetX: -dMinX * scaleX,
      offsetY: dMaxY * scaleY,
      axisScaling: isAnyAxisNonlinear2D(nextScaling) ? nextScaling : undefined,
    },
    shiftedAxes,
    notices,
  }
}

/**
 * Remaps 3D mathematical Bounds3D when 3D axis scaling changes, auto-shifting
 * non-positive axes into a clean positive decade range on entering `log`.
 */
export function remapBounds3DForAxisChange(
  bounds: Bounds3D,
  nextScaling: AxisScaling3D,
): { bounds: Bounds3D; shiftedAxes: Array<"x" | "y" | "z">; notices: string[] } {
  const rx = sanitizeAxisRangeForMode(bounds.xMin, bounds.xMax, nextScaling.x, "X")
  const ry = sanitizeAxisRangeForMode(bounds.yMin, bounds.yMax, nextScaling.y, "Y")
  const rz = sanitizeAxisRangeForMode(bounds.zMin, bounds.zMax, nextScaling.z, "Z")

  const shiftedAxes: Array<"x" | "y" | "z"> = []
  const notices: string[] = []
  if (rx.shifted && rx.notice) { shiftedAxes.push("x"); notices.push(rx.notice) }
  if (ry.shifted && ry.notice) { shiftedAxes.push("y"); notices.push(ry.notice) }
  if (rz.shifted && rz.notice) { shiftedAxes.push("z"); notices.push(rz.notice) }

  return {
    bounds: {
      xMin: rx.min,
      xMax: rx.max,
      yMin: ry.min,
      yMax: ry.max,
      zMin: rz.min,
      zMax: rz.max,
    },
    shiftedAxes,
    notices,
  }
}

// ============================================================================
// Formatting & Smart Tick / Subgrid Generation
// ============================================================================

const SUPERSCRIPTS: Record<string, string> = {
  "-": "⁻",
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
}

function toSuperscript(n: number): string {
  return String(n)
    .split("")
    .map((ch) => SUPERSCRIPTS[ch] ?? ch)
    .join("")
}

export function niceStep(minWorldLength: number): number {
  const safe = Math.max(1e-12, Math.abs(minWorldLength))
  const exp = Math.floor(Math.log10(safe))
  const f = safe / Math.pow(10, exp)
  let nice = 1
  if (f <= 1) nice = 1
  else if (f <= 2) nice = 2
  else if (f <= 2.5) nice = 2.5
  else if (f <= 5) nice = 5
  else nice = 10
  return nice * Math.pow(10, exp)
}

export function formatScaledTick(value: number, cfg?: AxisScaleConfig): string {
  if (!Number.isFinite(value)) return "—"
  if (Math.abs(value) < 1e-12) return "0"

  if (cfg && (cfg.mode === "log" || cfg.mode === "symlog")) {
    const { base, lnB } = safeBase(cfg)
    const av = Math.abs(value)
    const sign = value < 0 ? "−" : ""
    const isBase10 = Math.abs(base - 10) < 1e-6
    const isBase2 = Math.abs(base - 2) < 1e-6
    const isBaseE = Math.abs(base - Math.E) < 1e-4
    const exp = Math.log(av) / lnB
    const roundedExp = Math.round(exp)
    if (Math.abs(exp - roundedExp) < 1e-3 && (Math.abs(roundedExp) >= 3 || (!isBase10 && Math.abs(roundedExp) >= 2))) {
      if (isBase10) return `${sign}10${toSuperscript(roundedExp)}`
      if (isBase2) return `${sign}2${toSuperscript(roundedExp)}`
      if (isBaseE) return `${sign}e${toSuperscript(roundedExp)}`
    }
  }

  const av = Math.abs(value)
  if (av >= 1e5 || (av > 0 && av < 1e-3)) {
    return value.toExponential(1).replace(/\.0e/, "e")
  }
  const fixed = av >= 100 ? value.toFixed(0) : av >= 10 ? value.toFixed(1) : av >= 1 ? value.toFixed(2) : value.toFixed(3)
  return fixed.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "")
}

/**
 * Computes major labeled ticks and minor subgrid ticks in transformed display
 * space while keeping tick values and labels strictly in original math coordinates.
 */
export function computeScaledAxisTicks(
  dMin: number,
  dMax: number,
  pixelSpan: number,
  cfg: AxisScaleConfig,
  minPixelSpacing = 68,
): ScaledTick[] {
  const lo = Math.min(dMin, dMax)
  const hi = Math.max(dMin, dMax)
  const spanD = hi - lo
  if (!Number.isFinite(spanD) || spanD <= 1e-12 || pixelSpan <= 0) return []

  const pxPerD = pixelSpan / spanD
  const out: ScaledTick[] = []
  const pushMajor = (mathVal: number, displayVal: number) => {
    if (!Number.isFinite(mathVal) || !Number.isFinite(displayVal)) return
    if (displayVal < lo - 1e-6 || displayVal > hi + 1e-6) return
    out.push({
      mathValue: Math.abs(mathVal) < 1e-12 ? 0 : mathVal,
      displayValue: displayVal,
      label: formatScaledTick(mathVal, cfg),
      major: true,
    })
  }
  const pushMinor = (mathVal: number, displayVal: number) => {
    if (!Number.isFinite(mathVal) || !Number.isFinite(displayVal)) return
    if (displayVal < lo - 1e-6 || displayVal > hi + 1e-6) return
    out.push({
      mathValue: mathVal,
      displayValue: displayVal,
      label: "",
      major: false,
    })
  }

  // Linear fast-path
  if (cfg.mode === "linear") {
    const major = niceStep(minPixelSpacing / pxPerD)
    const minor = major / 5
    const start = Math.ceil(lo / major) * major
    const count = Math.min(60, Math.floor((hi - start) / major) + 1)
    for (let i = 0; i < count; i++) {
      const v = start + i * major
      pushMajor(v, v)
    }
    const mStart = Math.ceil(lo / minor) * minor
    const mCount = Math.min(200, Math.floor((hi - mStart) / minor) + 1)
    for (let i = 0; i < mCount; i++) {
      const v = mStart + i * minor
      if (Math.abs(v / major - Math.round(v / major)) < 1e-4) continue
      pushMinor(v, v)
    }
    return out
  }

  // Logarithmic decades & minor subdivisions
  if (cfg.mode === "log") {
    const { base } = safeBase(cfg)
    const kMin = Math.floor(lo)
    const kMax = Math.ceil(hi)
    const stride = Math.max(1, Math.ceil(minPixelSpacing / Math.max(1e-6, pxPerD)))
    const isBase10 = Math.abs(base - 10) < 1e-6
    const maxDecades = 120

    // Major decade ticks
    const firstK = Math.floor(kMin / stride) * stride
    let emitted = 0
    for (let k = firstK; k <= kMax && emitted < maxDecades; k += stride) {
      const mathV = Math.pow(base, k)
      pushMajor(mathV, k)
      emitted++
    }

    // Minor subdivisions when decades are wide enough
    if (stride === 1 && pxPerD >= 36 && kMax - kMin <= 40) {
      const subFactors = isBase10
        ? [2, 3, 4, 5, 6, 7, 8, 9]
        : base > 2.5
          ? Array.from({ length: Math.min(8, Math.floor(base) - 1) }, (_, idx) => idx + 2)
          : [1.5]
      for (let k = kMin; k < kMax; k++) {
        for (const m of subFactors) {
          const mathV = m * Math.pow(base, k)
          const dV = mathToDisplay(mathV, cfg)
          pushMinor(mathV, dV)
        }
      }
    }

    // If zoomed deep inside a single decade, add linear-like subdivisions
    if (out.filter((t) => t.major).length < 2) {
      const mathLo = displayToMath(lo, cfg)
      const mathHi = displayToMath(hi, cfg)
      if (Number.isFinite(mathLo) && Number.isFinite(mathHi) && mathHi > mathLo) {
        const step = niceStep((mathHi - mathLo) / Math.max(2, pixelSpan / minPixelSpacing))
        const first = Math.ceil(mathLo / step) * step
        for (let v = first, cnt = 0; v <= mathHi && cnt < 40; v += step, cnt++) {
          if (v > 0) pushMajor(v, mathToDisplay(v, cfg))
        }
      }
    }
    return out
  }

  // Symlog: 0 + linear-region ticks + outer logarithmic decades
  if (cfg.mode === "symlog") {
    const t = Math.max(1e-12, cfg.linthresh > 0 ? cfg.linthresh : 1)
    const { base } = safeBase(cfg)
    const isBase10 = Math.abs(base - 10) < 1e-6

    const candidates: Array<{ m: number; d: number; major: boolean }> = []
    const dZero = 0
    if (dZero >= lo && dZero <= hi) candidates.push({ m: 0, d: dZero, major: true })

    // Linear region inside [-t, t]
    const dPosT = mathToDisplay(t, cfg)
    const linPx = dPosT * pxPerD
    if (linPx >= 28) {
      const subStep = niceStep(t / Math.max(1, Math.min(4, Math.floor(linPx / 46))))
      for (let v = subStep; v < t * (1 - 1e-6); v += subStep) {
        candidates.push({ m: v, d: mathToDisplay(v, cfg), major: true })
        candidates.push({ m: -v, d: mathToDisplay(-v, cfg), major: true })
      }
    }

    // Outer decade ticks ±t * base^k (k = 0..max)
    const mathAbsMax = Math.max(Math.abs(displayToMath(lo, cfg)), Math.abs(displayToMath(hi, cfg)))
    const maxK = Number.isFinite(mathAbsMax) && mathAbsMax > t
      ? Math.min(200, Math.ceil(Math.log(mathAbsMax / t) / Math.log(Math.max(1.01, base))))
      : 0
    const stride = Math.max(1, Math.ceil(minPixelSpacing / Math.max(1e-6, pxPerD)))
    for (let k = 0; k <= maxK; k += stride) {
      const mag = t * Math.pow(base, k)
      for (const sgn of [1, -1]) {
        const mv = sgn * mag
        const dv = mathToDisplay(mv, cfg)
        if (dv >= lo - 1e-6 && dv <= hi + 1e-6) {
          candidates.push({ m: mv, d: dv, major: true })
        }
      }
      if (stride === 1 && pxPerD >= 42 && maxK <= 30 && isBase10) {
        for (const sub of [2, 3, 4, 5, 6, 7, 8, 9]) {
          const magSub = sub * t * Math.pow(base, k)
          for (const sgn of [1, -1]) {
            const mv = sgn * magSub
            const dv = mathToDisplay(mv, cfg)
            if (dv >= lo - 1e-6 && dv <= hi + 1e-6) {
              candidates.push({ m: mv, d: dv, major: false })
            }
          }
        }
      }
    }

    // Sort and filter overlapping major labels
    const majors = candidates.filter((c) => c.major).sort((a, b) => a.d - b.d)
    const keptMajors: typeof majors = []
    // Always prioritize keeping 0 if visible
    const zeroTick = majors.find((c) => c.m === 0)
    if (zeroTick) keptMajors.push(zeroTick)
    for (const c of majors) {
      if (c.m === 0) continue
      const collides = keptMajors.some((k) => Math.abs(k.d - c.d) * pxPerD < minPixelSpacing * 0.78)
      if (!collides) keptMajors.push(c)
    }
    for (const k of keptMajors) pushMajor(k.m, k.d)
    for (const c of candidates) {
      if (!c.major) pushMinor(c.m, c.d)
    }
    return out
  }

  // Asinh & Power: adaptive nicely rounded mathematical ticks inverted through display space
  const countTarget = Math.max(3, Math.min(18, Math.floor(pixelSpan / minPixelSpacing)))
  const rawStepD = spanD / countTarget
  const candidates: Array<{ m: number; d: number }> = []
  if (lo <= 0 && hi >= 0) {
    candidates.push({ m: 0, d: 0 })
  }
  for (let i = 0; i <= countTarget; i++) {
    const dCenter = lo + i * rawStepD
    const mCenter = displayToMath(dCenter, cfg)
    const mEdge = displayToMath(dCenter + rawStepD * 0.5, cfg)
    if (!Number.isFinite(mCenter) || !Number.isFinite(mEdge)) continue
    const localStep = niceStep(Math.max(1e-12, Math.abs(mEdge - mCenter)))
    const snapped = Math.round(mCenter / localStep) * localStep
    const sd = mathToDisplay(snapped, cfg)
    if (!Number.isFinite(sd) || sd < lo - 1e-6 || sd > hi + 1e-6) continue
    candidates.push({ m: snapped, d: sd })
  }
  candidates.sort((a, b) => a.d - b.d)
  const kept: typeof candidates = []
  const zeroC = candidates.find((c) => Math.abs(c.m) < 1e-12)
  if (zeroC) kept.push(zeroC)
  for (const c of candidates) {
    if (Math.abs(c.m) < 1e-12) continue
    const collides = kept.some((k) => Math.abs(k.d - c.d) * pxPerD < minPixelSpacing * 0.72)
    if (!collides) kept.push(c)
  }
  kept.sort((a, b) => a.d - b.d)
  for (const k of kept) pushMajor(k.m, k.d)

  // Add subtle midpoint minor ticks between adjacent kept majors
  for (let i = 0; i < kept.length - 1; i++) {
    const dMid = 0.5 * (kept[i].d + kept[i + 1].d)
    if ((kept[i + 1].d - kept[i].d) * pxPerD >= 42) {
      pushMinor(displayToMath(dMid, cfg), dMid)
    }
  }
  return out
}

// ============================================================================
// Persistence Helpers (localStorage with safe linear fallback)
// ============================================================================

export function loadAxisScaling2D(storageKey: string): AxisScaling2D {
  if (typeof window === "undefined" || !window.localStorage) {
    return {
      x: { ...DEFAULT_AXIS_SCALE_CONFIG },
      y: { ...DEFAULT_AXIS_SCALE_CONFIG },
      jacobianVectors: true,
    }
  }
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) {
      return {
        x: { ...DEFAULT_AXIS_SCALE_CONFIG },
        y: { ...DEFAULT_AXIS_SCALE_CONFIG },
        jacobianVectors: true,
      }
    }
    const parsed = JSON.parse(raw) as Partial<AxisScaling2D>
    return {
      x: sanitizeAxisScaleConfig(parsed.x),
      y: sanitizeAxisScaleConfig(parsed.y),
      jacobianVectors: parsed.jacobianVectors !== false,
    }
  } catch {
    return {
      x: { ...DEFAULT_AXIS_SCALE_CONFIG },
      y: { ...DEFAULT_AXIS_SCALE_CONFIG },
      jacobianVectors: true,
    }
  }
}

export function saveAxisScaling2D(storageKey: string, scaling: AxisScaling2D): void {
  if (typeof window === "undefined" || !window.localStorage) return
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(scaling))
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function loadAxisScaling3D(storageKey: string): AxisScaling3D {
  if (typeof window === "undefined" || !window.localStorage) {
    return {
      x: { ...DEFAULT_AXIS_SCALE_CONFIG },
      y: { ...DEFAULT_AXIS_SCALE_CONFIG },
      z: { ...DEFAULT_AXIS_SCALE_CONFIG },
      jacobianVectors: true,
    }
  }
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) {
      return {
        x: { ...DEFAULT_AXIS_SCALE_CONFIG },
        y: { ...DEFAULT_AXIS_SCALE_CONFIG },
        z: { ...DEFAULT_AXIS_SCALE_CONFIG },
        jacobianVectors: true,
      }
    }
    const parsed = JSON.parse(raw) as Partial<AxisScaling3D>
    return {
      x: sanitizeAxisScaleConfig(parsed.x),
      y: sanitizeAxisScaleConfig(parsed.y),
      z: sanitizeAxisScaleConfig(parsed.z),
      jacobianVectors: parsed.jacobianVectors !== false,
    }
  } catch {
    return {
      x: { ...DEFAULT_AXIS_SCALE_CONFIG },
      y: { ...DEFAULT_AXIS_SCALE_CONFIG },
      z: { ...DEFAULT_AXIS_SCALE_CONFIG },
      jacobianVectors: true,
    }
  }
}

export function saveAxisScaling3D(storageKey: string, scaling: AxisScaling3D): void {
  if (typeof window === "undefined" || !window.localStorage) return
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(scaling))
  } catch {
    // Ignore storage quota/privacy errors
  }
}

/** Convenience helper for 2D WorldBounds in display space. */
export function getDisplayBounds2D(
  t: ViewTransform,
  width: number,
  height: number,
): WorldBounds {
  return {
    xMin: -t.offsetX / t.scaleX,
    xMax: (width - t.offsetX) / t.scaleX,
    yMin: (t.offsetY - height) / t.scaleY,
    yMax: t.offsetY / t.scaleY,
  }
}

/**
 * Transform an interleaved 3D surface triangle vertex buffer
 * `[px, py, pz, nx, ny, nz, r, g, b, a, bx, by, bz]` (stride 13)
 * into display space. Drops triangles with any invalid vertex (e.g., `<= 0`
 * on a logarithmic axis) and transforms normals via inverse-transpose of
 * the local diagonal Jacobian.
 */
export function mapSurfaceVertices3D(
  verts: Float32Array,
  scaling: AxisScaling3D,
): Float32Array {
  if (!isAnyAxisNonlinear3D(scaling) || verts.length < 39) return verts
  const stride = 13
  const triCount = Math.floor(verts.length / (stride * 3))
  const out = new Float32Array(triCount * stride * 3)
  let outLen = 0

  for (let t = 0; t < triCount; t++) {
    const base = t * stride * 3
    let valid = true
    const px = [0, 0, 0]
    const py = [0, 0, 0]
    const pz = [0, 0, 0]
    const dx = [0, 0, 0]
    const dy = [0, 0, 0]
    const dz = [0, 0, 0]

    for (let k = 0; k < 3; k++) {
      const i = base + k * stride
      const x = verts[i]
      const y = verts[i + 1]
      const z = verts[i + 2]
      const u = mathToDisplay(x, scaling.x)
      const v = mathToDisplay(y, scaling.y)
      const w = mathToDisplay(z, scaling.z)
      if (!Number.isFinite(u) || !Number.isFinite(v) || !Number.isFinite(w)) {
        valid = false
        break
      }
      px[k] = x
      py[k] = y
      pz[k] = z
      dx[k] = u
      dy[k] = v
      dz[k] = w
    }
    if (!valid) continue

    for (let k = 0; k < 3; k++) {
      const i = base + k * stride
      const sx = axisDerivative(px[k], scaling.x)
      const sy = axisDerivative(py[k], scaling.y)
      const sz = axisDerivative(pz[k], scaling.z)
      const inx = verts[i + 3]
      const iny = verts[i + 4]
      const inz = verts[i + 5]
      const tx = Number.isFinite(sx) && Math.abs(sx) > 1e-9 ? inx / sx : inx
      const ty = Number.isFinite(sy) && Math.abs(sy) > 1e-9 ? iny / sy : iny
      const tz = Number.isFinite(sz) && Math.abs(sz) > 1e-9 ? inz / sz : inz
      const nlen = Math.hypot(tx, ty, tz)
      const nx = nlen > 1e-9 && Number.isFinite(nlen) ? tx / nlen : 0
      const ny = nlen > 1e-9 && Number.isFinite(nlen) ? ty / nlen : 0
      const nz = nlen > 1e-9 && Number.isFinite(nlen) ? tz / nlen : 1

      out[outLen++] = dx[k]
      out[outLen++] = dy[k]
      out[outLen++] = dz[k]
      out[outLen++] = nx
      out[outLen++] = ny
      out[outLen++] = nz
      out[outLen++] = verts[i + 6]
      out[outLen++] = verts[i + 7]
      out[outLen++] = verts[i + 8]
      out[outLen++] = verts[i + 9]
      out[outLen++] = verts[i + 10]
      out[outLen++] = verts[i + 11]
      out[outLen++] = verts[i + 12]
    }
  }

  return outLen === out.length ? out : out.subarray(0, outLen)
}

/**
 * Transform an interleaved 3D line segment vertex buffer
 * `[px, py, pz, r, g, b, a]` (stride 7) into display space.
 * Drops segments with any invalid endpoint (e.g., `<= 0` on a log axis).
 */
export function mapLineVertices3D(
  verts: Float32Array,
  scaling: AxisScaling3D,
): Float32Array {
  if (!isAnyAxisNonlinear3D(scaling) || verts.length < 14) return verts
  const stride = 7
  const segCount = Math.floor(verts.length / (stride * 2))
  const out = new Float32Array(segCount * stride * 2)
  let outLen = 0

  for (let s = 0; s < segCount; s++) {
    const i0 = s * stride * 2
    const i1 = i0 + stride
    const u0 = mathToDisplay(verts[i0], scaling.x)
    const v0 = mathToDisplay(verts[i0 + 1], scaling.y)
    const w0 = mathToDisplay(verts[i0 + 2], scaling.z)
    const u1 = mathToDisplay(verts[i1], scaling.x)
    const v1 = mathToDisplay(verts[i1 + 1], scaling.y)
    const w1 = mathToDisplay(verts[i1 + 2], scaling.z)
    if (
      !Number.isFinite(u0) ||
      !Number.isFinite(v0) ||
      !Number.isFinite(w0) ||
      !Number.isFinite(u1) ||
      !Number.isFinite(v1) ||
      !Number.isFinite(w1)
    ) {
      continue
    }
    out[outLen++] = u0
    out[outLen++] = v0
    out[outLen++] = w0
    out[outLen++] = verts[i0 + 3]
    out[outLen++] = verts[i0 + 4]
    out[outLen++] = verts[i0 + 5]
    out[outLen++] = verts[i0 + 6]
    out[outLen++] = u1
    out[outLen++] = v1
    out[outLen++] = w1
    out[outLen++] = verts[i1 + 3]
    out[outLen++] = verts[i1 + 4]
    out[outLen++] = verts[i1 + 5]
    out[outLen++] = verts[i1 + 6]
  }

  return outLen === out.length ? out : out.subarray(0, outLen)
}

/**
 * Transform pickable surface triangle array (9 floats/tri) and parallel
 * metadata (4 floats/tri) into display space, dropping invalid triangles.
 */
export function mapPickableTris3D(
  tris: Float32Array,
  meta: Float32Array,
  scaling: AxisScaling3D,
): { tris: Float32Array; meta: Float32Array } {
  if (!isAnyAxisNonlinear3D(scaling) || tris.length < 9) {
    return { tris, meta }
  }
  const triCount = Math.floor(tris.length / 9)
  const outTris = new Float32Array(triCount * 9)
  const hasMeta = meta.length >= triCount * 4
  const outMeta = new Float32Array(hasMeta ? triCount * 4 : 0)
  let tLen = 0
  let mLen = 0

  for (let t = 0; t < triCount; t++) {
    const b = t * 9
    const ax = mathToDisplay(tris[b], scaling.x)
    const ay = mathToDisplay(tris[b + 1], scaling.y)
    const az = mathToDisplay(tris[b + 2], scaling.z)
    const bx = mathToDisplay(tris[b + 3], scaling.x)
    const by = mathToDisplay(tris[b + 4], scaling.y)
    const bz = mathToDisplay(tris[b + 5], scaling.z)
    const cx = mathToDisplay(tris[b + 6], scaling.x)
    const cy = mathToDisplay(tris[b + 7], scaling.y)
    const cz = mathToDisplay(tris[b + 8], scaling.z)
    if (
      !Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az) ||
      !Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(bz) ||
      !Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(cz)
    ) {
      continue
    }
    outTris[tLen++] = ax
    outTris[tLen++] = ay
    outTris[tLen++] = az
    outTris[tLen++] = bx
    outTris[tLen++] = by
    outTris[tLen++] = bz
    outTris[tLen++] = cx
    outTris[tLen++] = cy
    outTris[tLen++] = cz
    if (hasMeta) {
      const mb = t * 4
      outMeta[mLen++] = meta[mb]
      outMeta[mLen++] = meta[mb + 1]
      outMeta[mLen++] = meta[mb + 2]
      outMeta[mLen++] = meta[mb + 3]
    }
  }

  return {
    tris: tLen === outTris.length ? outTris : outTris.subarray(0, tLen),
    meta: hasMeta
      ? mLen === outMeta.length
        ? outMeta
        : outMeta.subarray(0, mLen)
      : meta,
  }
}

