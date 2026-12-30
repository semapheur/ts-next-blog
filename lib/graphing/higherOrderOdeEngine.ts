import { compile, parse, type EvalFunction, type MathNode } from "mathjs"
import {
  MATH_CONSTANTS_SET,
  RECOGNIZED_FUNCTION_NAMES,
} from "lib/mathEditor/mathCatalog"
import {
  DEFAULT_ODE_SOLVER_SYSTEM,
  ODE_IC_COLORS,
  type OdeFlowArrow,
  type OdeTerminationReason,
} from "./odeEngine"
import type {
  HigherOrderOdeInitialCondition,
  HigherOrderOdeItem,
  OdeDirection,
  OdeSolverConfig,
} from "./types"

export const MAX_HIGHER_ODE_ORDER = 16

export const DEFAULT_HIGHER_ODE_SOLVER: OdeSolverConfig = {
  ...DEFAULT_ODE_SOLVER_SYSTEM,
  tMax: 20,
  maxSteps: 3000,
  maxStep: 0.2,
  fixedStep: 0.025,
}

export const DEFAULT_HIGHER_ODE_SETTINGS = {
  order: 2,
  rhsExpr: "-0.15*y' - sin(y)",
  viewMode: "solution" as const,
  showPhaseArrows: true,
  lineWidth: 2.0,
}

export type HigherOrderRhsEvaluator = (x: number, state: number[]) => number

export interface ParsedHigherOrderOde {
  ok: boolean
  order: number
  /** Rewritten RHS with __u0, __u1, ... symbols suitable for mathjs. */
  rewrittenRhs: string
  /** Original RHS substring (without optional LHS equation prefix). */
  rawRhs: string
  /** Whether the user typed an explicit LHS equation such as y'' = ... */
  hasExplicitLhs: boolean
  /** Highest derivative order referenced on the RHS (null if none). */
  maxRhsOrder: number | null
  /** Suggested order when RHS references a derivative of order >= n. */
  suggestedOrder: number | null
  /** Extracted free parameter names (excluding x, y, derivatives, constants, functions). */
  parameters: string[]
  /** Compiled RHS evaluator F(x, state). */
  evaluator: HigherOrderRhsEvaluator | null
  /** Display LaTeX for the full equation y^(n) = F(...). */
  tex: string
  /** Display LaTeX for the RHS only. */
  rhsTex: string
  error: string | null
}

export interface HigherOrderOdePoint {
  x: number
  /** Full state vector [y, y', ..., y^(n-1)] at x. */
  state: number[]
}

export interface HigherOrderOdeIntegrationResult {
  polylines: HigherOrderOdePoint[][]
  stepsTaken: number
  termination: OdeTerminationReason
}

const ALLOWED_MATH_CONSTANTS = new Set([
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
])

/** Formats the k-th derivative of y as a plain label: y, y', y'', y''', y^(4), ... */
export function formatDerivativeLabel(order: number): string {
  const k = Math.max(0, Math.floor(order))
  if (k === 0) return "y"
  if (k === 1) return "y′"
  if (k === 2) return "y″"
  if (k === 3) return "y‴"
  return `y^(${k})`
}

/** Formats the k-th derivative of y as an IC label at x₀: y(x₀), y′(x₀), y″(x₀), ... */
export function formatDerivativeIcLabel(order: number): string {
  return `${formatDerivativeLabel(order)}(x₀)`
}

/** Formats the k-th derivative of y in LaTeX. */
export function formatDerivativeTex(order: number): string {
  const k = Math.max(0, Math.floor(order))
  if (k === 0) return "y"
  if (k === 1) return "y'"
  if (k === 2) return "y''"
  if (k === 3) return "y'''"
  return `y^{(${k})}`
}

/** Clamps equation order to supported range [1, MAX_HIGHER_ODE_ORDER]. */
export function clampOdeOrder(order: number): number {
  if (!Number.isFinite(order)) return 1
  return Math.max(1, Math.min(MAX_HIGHER_ODE_ORDER, Math.round(order)))
}

/** Resizes an IC state vector to `order`, preserving lower-order entries and zero-padding new ones. */
export function resizeHigherOrderValues(values: number[], order: number): number[] {
  const n = clampOdeOrder(order)
  const out = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    const v = values[i]
    out[i] = typeof v === "number" && Number.isFinite(v) ? v : 0
  }
  return out
}

/** Resizes derivative visibility booleans to length max(0, order - 1). */
export function resizeVisibleDerivatives(
  flags: boolean[] | undefined,
  order: number,
): boolean[] {
  const count = Math.max(0, clampOdeOrder(order) - 1)
  const out = new Array<boolean>(count)
  for (let i = 0; i < count; i++) {
    out[i] = Boolean(flags?.[i])
  }
  return out
}

/** Clamps phase-portrait state indices to valid entries in 0..order-1. */
export function clampPhaseAxes(
  axes: [number, number] | undefined,
  order: number,
): [number, number] {
  const n = clampOdeOrder(order)
  if (n <= 1) return [0, 0]
  const rawX = axes?.[0] ?? 0
  const rawY = axes?.[1] ?? 1
  const xIdx = Math.max(0, Math.min(n - 1, Math.round(rawX)))
  let yIdx = Math.max(0, Math.min(n - 1, Math.round(rawY)))
  if (yIdx === xIdx) {
    yIdx = xIdx === 0 ? 1 : 0
  }
  return [xIdx, yIdx]
}

export function makeDefaultHigherOrderOdeItem(
  id: string,
  name: string,
  color: string,
  icId: string,
): HigherOrderOdeItem {
  return {
    id,
    kind: "higherOrderOde",
    name,
    order: DEFAULT_HIGHER_ODE_SETTINGS.order,
    rhsExpr: DEFAULT_HIGHER_ODE_SETTINGS.rhsExpr,
    viewMode: DEFAULT_HIGHER_ODE_SETTINGS.viewMode,
    visibleDerivatives: [false],
    phaseAxes: [0, 1],
    showPhaseArrows: DEFAULT_HIGHER_ODE_SETTINGS.showPhaseArrows,
    lineWidth: DEFAULT_HIGHER_ODE_SETTINGS.lineWidth,
    solver: { ...DEFAULT_HIGHER_ODE_SOLVER },
    initialConditions: [
      {
        id: icId,
        label: "C₁",
        x0: 0,
        values: [2, 0],
        color: ODE_IC_COLORS[0],
        visible: true,
      },
    ],
    color,
    visible: true,
  }
}

export function normalizeOdeText(raw: string): string {
  return raw
    .replaceAll("‴", "'''")
    .replaceAll("″", "''")
    .replaceAll("′", "'")
    .replaceAll("’", "'")
    .replaceAll("ʼ", "'")
    .replaceAll("−", "-")
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("π", "pi")
    .replaceAll("τ", "tau")
    .trim()
}

/**
 * Splits a raw string into optional explicit derivative LHS and RHS if the user
 * entered a full equation such as `y'' = -y` or `deriv(y, 3) = -y'`.
 */
function splitOptionalEquation(normalized: string): {
  lhs: string | null
  rhs: string
  error: string | null
} {
  let eqCount = 0
  let eqIdx = -1
  let depth = 0
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]
    if (ch === "(") depth++
    else if (ch === ")") depth = Math.max(0, depth - 1)
    else if (ch === "=" && depth === 0) {
      const prev = normalized[i - 1]
      const next = normalized[i + 1]
      if (prev === "!" || prev === "<" || prev === ">" || prev === "=" || next === "=") {
        continue
      }
      eqCount++
      eqIdx = i
    }
  }
  if (eqCount === 0) {
    return { lhs: null, rhs: normalized, error: null }
  }
  if (eqCount > 1) {
    return { lhs: null, rhs: "", error: "Equation may only contain one '=' sign" }
  }
  const lhs = normalized.slice(0, eqIdx).trim()
  const rhs = normalized.slice(eqIdx + 1).trim()
  if (!lhs) {
    return { lhs: null, rhs: "", error: "Missing left-hand side before '='" }
  }
  return { lhs, rhs, error: null }
}

/**
 * Parses a single derivative expression (e.g. `y'`, `y'''`, `y^(4)`, `deriv(y, 2)`).
 * Returns the integer derivative order or an error message.
 */
function parseLhsDerivativeOrder(lhs: string): {
  order: number | null
  error: string | null
} {
  const s = lhs.trim()

  // deriv(y, k)
  const derivMatch = /^deriv\s*\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)$/i.exec(s)
  if (derivMatch) {
    const target = derivMatch[1].trim()
    const orderStr = derivMatch[2].trim()
    if (target !== "y") {
      return { order: null, error: `LHS deriv() must differentiate "y", got "${target}"` }
    }
    if (!/^\d+$/.test(orderStr)) {
      return {
        order: null,
        error: `LHS derivative order must be a positive integer, got "${orderStr}"`,
      }
    }
    const k = Number.parseInt(orderStr, 10)
    if (k < 1) {
      return { order: null, error: "ODE order must be at least 1" }
    }
    if (k > MAX_HIGHER_ODE_ORDER) {
      return {
        order: null,
        error: `ODE order ${k} exceeds maximum supported order (${MAX_HIGHER_ODE_ORDER})`,
      }
    }
    return { order: k, error: null }
  }

  // y^(k)
  const powMatch = /^y\s*\^\s*\(\s*([^)]+?)\s*\)$/.exec(s)
  if (powMatch) {
    const orderStr = powMatch[1].trim()
    if (!/^\d+$/.test(orderStr)) {
      return {
        order: null,
        error: `LHS derivative order in y^(${orderStr}) must be a positive integer`,
      }
    }
    const k = Number.parseInt(orderStr, 10)
    if (k < 1) {
      return { order: null, error: "ODE order must be at least 1" }
    }
    if (k > MAX_HIGHER_ODE_ORDER) {
      return {
        order: null,
        error: `ODE order ${k} exceeds maximum supported order (${MAX_HIGHER_ODE_ORDER})`,
      }
    }
    return { order: k, error: null }
  }

  // Prime notation: y', y'', y''', ...
  const primeMatch = /^y('+)$/.exec(s)
  if (primeMatch) {
    const k = primeMatch[1].length
    if (k > MAX_HIGHER_ODE_ORDER) {
      return {
        order: null,
        error: `ODE order ${k} exceeds maximum supported order (${MAX_HIGHER_ODE_ORDER})`,
      }
    }
    return { order: k, error: null }
  }

  return {
    order: null,
    error: `Invalid left-hand side "${s}". Use y', y'', y^(n), or deriv(y, n).`,
  }
}

/**
 * Rewrites `deriv(y, k)`, `y^(k)`, prime notation `y'`, `y''`, ..., and bare `y`
 * into canonical internal state variables `__u0`, `__u1`, ..., `__u{k}`.
 */
export function rewriteHigherOrderDerivatives(rawRhs: string): {
  rewritten: string
  maxOrder: number | null
  referencedOrders: number[]
  error: string | null
} {
  let maxOrder: number | null = null
  const seenOrders = new Set<number>()
  let error: string | null = null

  const recordOrder = (k: number): string => {
    seenOrders.add(k)
    if (maxOrder === null || k > maxOrder) maxOrder = k
    return `__u${k}`
  }

  const stateToken = (k: number, prevChar: string): string => {
    const tok = recordOrder(k)
    // Preserve implicit multiplication like 2y' -> 2*__u1
    if (prevChar && /[0-9)]/.test(prevChar)) {
      return `*${tok}`
    }
    return tok
  }

  // 1. Replace deriv(target, order) calls carefully scanning balanced parens
  let step1 = ""
  let i = 0
  while (i < rawRhs.length) {
    const tail = rawRhs.slice(i)
    const m = /^deriv\s*\(/i.exec(tail)
    const prevCh = i > 0 ? rawRhs[i - 1] : ""
    if (m && !(prevCh && /[A-Za-z_]/.test(prevCh))) {
      const startArgs = i + m[0].length
      let depth = 1
      let j = startArgs
      let commaIdx = -1
      while (j < rawRhs.length && depth > 0) {
        const ch = rawRhs[j]
        if (ch === "(") depth++
        else if (ch === ")") depth--
        else if (ch === "," && depth === 1 && commaIdx === -1) commaIdx = j
        j++
      }
      if (depth !== 0) {
        error = "Unclosed parenthesis in deriv(y, k)"
        break
      }
      if (commaIdx === -1) {
        error = "deriv(y, k) requires two arguments: deriv(y, order)"
        break
      }
      const target = rawRhs.slice(startArgs, commaIdx).trim()
      const orderStr = rawRhs.slice(commaIdx + 1, j - 1).trim()
      if (target !== "y") {
        error = `deriv() first argument must be "y", got "${target}"`
        break
      }
      if (!/^\d+$/.test(orderStr)) {
        error = `deriv(y, ${orderStr}) order must be a non-negative integer`
        break
      }
      const k = Number.parseInt(orderStr, 10)
      if (k > MAX_HIGHER_ODE_ORDER) {
        error = `Derivative order ${k} exceeds maximum (${MAX_HIGHER_ODE_ORDER})`
        break
      }
      step1 += stateToken(k, prevCh)
      i = j
      continue
    }
    step1 += rawRhs[i]
    i++
  }

  if (error) {
    return { rewritten: "", maxOrder, referencedOrders: [], error }
  }

  // 2. Replace y^(k) parenthesized integer order notation
  const step2 = step1.replace(
    /(?<![A-Za-z_])y\s*\^\s*\(\s*([^)]+?)\s*\)/g,
    (fullMatch, inner: string, offset: number, src: string) => {
      const trimmed = inner.trim()
      const prevCh = offset > 0 ? src[offset - 1] : ""
      if (/^\d+$/.test(trimmed)) {
        const k = Number.parseInt(trimmed, 10)
        if (k > MAX_HIGHER_ODE_ORDER) {
          error = `Derivative order ${k} exceeds maximum (${MAX_HIGHER_ODE_ORDER})`
          return fullMatch
        }
        return stateToken(k, prevCh)
      }
      // Leave non-integer/symbolic exponents like y^(-1) or y^(x) as powers of y
      return fullMatch
    },
  )

  if (error) {
    return { rewritten: "", maxOrder, referencedOrders: [], error }
  }

  // 3. Replace prime notation y', y'', y''', ...
  const step3 = step2.replace(
    /(?<![A-Za-z_])y('+)/g,
    (fullMatch, primes: string, offset: number, src: string) => {
      const k = primes.length
      if (k > MAX_HIGHER_ODE_ORDER) {
        error = `Derivative order ${k} exceeds maximum (${MAX_HIGHER_ODE_ORDER})`
        return fullMatch
      }
      const prevCh = offset > 0 ? src[offset - 1] : ""
      return stateToken(k, prevCh)
    },
  )

  if (error) {
    return { rewritten: "", maxOrder, referencedOrders: [], error }
  }

  // 4. Reject stray primes not attached to y
  if (step3.includes("'")) {
    return {
      rewritten: "",
      maxOrder,
      referencedOrders: [],
      error: "Prime notation (') is only supported on y (e.g. y', y'')",
    }
  }

  // 5. Replace remaining bare y symbols (excluding y(x) function-call confusion)
  const step4 = step3.replace(
    /(?<![A-Za-z_])y(?![A-Za-z0-9_])/g,
    (_m, offset: number, src: string) => {
      const prevCh = offset > 0 ? src[offset - 1] : ""
      return stateToken(0, prevCh)
    },
  )

  const referencedOrders = Array.from(seenOrders).sort((a, b) => a - b)
  return { rewritten: step4, maxOrder, referencedOrders, error: null }
}

/** Formats internal __u{k} symbols back into LaTeX derivatives. */
function replaceInternalSymbolsWithTex(tex: string): string {
  // Handle both mathjs-escaped `\_\_u1` and plain `__u1` forms
  return tex.replace(/(?:\\_|_){2}u\{?(\d+)\}?/g, (_m, digits: string) => {
    const k = Number.parseInt(digits, 10)
    return formatDerivativeTex(k)
  })
}

function extractParamsFromAst(ast: MathNode): string[] {
  const fnPositions = new Set<MathNode>()
  ast.traverse((node, _path, parent) => {
    if (
      parent &&
      parent.type === "FunctionNode" &&
      (parent as unknown as { fn?: MathNode }).fn === node
    ) {
      fnPositions.add(node)
    }
  })

  const found: string[] = []
  const seen = new Set<string>()
  ast.traverse((node) => {
    if (node.type !== "SymbolNode") return
    if (fnPositions.has(node)) return
    const name = (node as unknown as { name: string }).name
    if (!name || seen.has(name)) return
    if (name === "x" || /^__u\d+$/.test(name)) return
    if (MATH_CONSTANTS_SET.has(name) || ALLOWED_MATH_CONSTANTS.has(name)) return
    if (RECOGNIZED_FUNCTION_NAMES.has(name)) return
    seen.add(name)
    found.push(name)
  })
  return found
}

/**
 * Extracts user-defined free parameter names from a higher-order ODE string
 * (excluding x, y, derivatives of y, math constants, and built-in functions).
 */
export function extractHigherOrderOdeParameters(rawExpr: string): string[] {
  const normalized = normalizeOdeText(rawExpr)
  if (!normalized) return []
  const split = splitOptionalEquation(normalized)
  if (split.error || !split.rhs) return []
  const rewritten = rewriteHigherOrderDerivatives(split.rhs)
  if (rewritten.error || !rewritten.rewritten) return []
  try {
    const ast = parse(rewritten.rewritten)
    return extractParamsFromAst(ast)
  } catch {
    return []
  }
}

function toFiniteReal(val: unknown): number {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : Number.NaN
  }
  if (typeof val === "bigint") {
    const n = Number(val)
    return Number.isFinite(n) ? n : Number.NaN
  }
  if (val && typeof val === "object") {
    const c = val as { re?: number; im?: number }
    if (typeof c.re === "number" && typeof c.im === "number") {
      if (Math.abs(c.im) < 1e-9 && Number.isFinite(c.re)) return c.re
      return Number.NaN
    }
  }
  return Number.NaN
}

/**
 * Parses, validates, and compiles an explicit n-th order ODE:
 *   y^(n) = F(x, y, y', ..., y^(n-1))
 */
export function parseAndCompileHigherOrderOde(
  rawExpr: string,
  configuredOrder: number,
  paramValues?: Record<string, number>,
): ParsedHigherOrderOde {
  const fallbackOrder = clampOdeOrder(configuredOrder)
  const fail = (
    error: string,
    opts?: {
      order?: number
      rawRhs?: string
      hasExplicitLhs?: boolean
      maxRhsOrder?: number | null
      suggestedOrder?: number | null
      parameters?: string[]
    },
  ): ParsedHigherOrderOde => ({
    ok: false,
    order: opts?.order ?? fallbackOrder,
    rewrittenRhs: "",
    rawRhs: opts?.rawRhs ?? rawExpr,
    hasExplicitLhs: opts?.hasExplicitLhs ?? false,
    maxRhsOrder: opts?.maxRhsOrder ?? null,
    suggestedOrder: opts?.suggestedOrder ?? null,
    parameters: opts?.parameters ?? [],
    evaluator: null,
    tex: "",
    rhsTex: "",
    error,
  })

  const normalized = normalizeOdeText(rawExpr)
  if (!normalized) {
    return fail("Expression is required")
  }

  const split = splitOptionalEquation(normalized)
  if (split.error) return fail(split.error)

  let effectiveOrder = fallbackOrder
  let hasExplicitLhs = false
  if (split.lhs !== null) {
    hasExplicitLhs = true
    const lhsRes = parseLhsDerivativeOrder(split.lhs)
    if (lhsRes.error || lhsRes.order === null) {
      return fail(lhsRes.error ?? "Invalid equation left-hand side", {
        hasExplicitLhs: true,
        rawRhs: split.rhs,
      })
    }
    effectiveOrder = lhsRes.order
  }

  if (!split.rhs) {
    return fail("Right-hand side expression is required", {
      order: effectiveOrder,
      hasExplicitLhs,
      rawRhs: "",
    })
  }

  const rw = rewriteHigherOrderDerivatives(split.rhs)
  if (rw.error) {
    return fail(rw.error, {
      order: effectiveOrder,
      hasExplicitLhs,
      rawRhs: split.rhs,
      maxRhsOrder: rw.maxOrder,
    })
  }

  if (rw.maxOrder !== null && rw.maxOrder >= effectiveOrder) {
    const suggested = Math.min(MAX_HIGHER_ODE_ORDER, rw.maxOrder + 1)
    return fail(
      `RHS references ${formatDerivativeLabel(rw.maxOrder)}, which requires ODE order ≥ ${rw.maxOrder + 1} (currently ${effectiveOrder}).`,
      {
        order: effectiveOrder,
        hasExplicitLhs,
        rawRhs: split.rhs,
        maxRhsOrder: rw.maxOrder,
        suggestedOrder: rw.maxOrder + 1 <= MAX_HIGHER_ODE_ORDER ? suggested : null,
      },
    )
  }

  let ast: MathNode
  let compiled: EvalFunction
  try {
    ast = parse(rw.rewritten)
    compiled = compile(rw.rewritten)
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Invalid expression syntax", {
      order: effectiveOrder,
      hasExplicitLhs,
      rawRhs: split.rhs,
      maxRhsOrder: rw.maxOrder,
    })
  }

  // Reject function calls with unknown identifiers inside mathjs AST
  const parameters = extractParamsFromAst(ast)
  const scopeTemplate: Record<string, number> = {}
  for (const p of parameters) {
    scopeTemplate[p] =
      paramValues && Object.prototype.hasOwnProperty.call(paramValues, p)
        ? paramValues[p]
        : 1
  }

  // Pre-allocate reusable state keys for zero-allocation evaluation loops
  const stateKeys = new Array<string>(effectiveOrder)
  for (let k = 0; k < effectiveOrder; k++) {
    stateKeys[k] = `__u${k}`
  }

  const evaluator: HigherOrderRhsEvaluator = (x: number, state: number[]) => {
    try {
      const scope: Record<string, number> = { ...scopeTemplate, x }
      for (let k = 0; k < effectiveOrder; k++) {
        scope[stateKeys[k]] = state[k] ?? 0
      }
      return toFiniteReal(compiled.evaluate(scope))
    } catch {
      return Number.NaN
    }
  }

  // Quick smoke validation for unknown function names like foo(x)
  try {
    const testScope: Record<string, number> = { ...scopeTemplate, x: 0.37 }
    for (let k = 0; k < effectiveOrder; k++) testScope[stateKeys[k]] = 0.13 * (k + 1)
    compiled.evaluate(testScope)
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (/Undefined function/i.test(msg)) {
      return fail(msg, {
        order: effectiveOrder,
        hasExplicitLhs,
        rawRhs: split.rhs,
        maxRhsOrder: rw.maxOrder,
        parameters,
      })
    }
  }

  let rhsTex = split.rhs
  try {
    rhsTex = replaceInternalSymbolsWithTex(ast.toTex({ parenthesis: "auto" }))
  } catch {
    rhsTex = split.rhs
  }
  const tex = `${formatDerivativeTex(effectiveOrder)} = ${rhsTex}`

  return {
    ok: true,
    order: effectiveOrder,
    rewrittenRhs: rw.rewritten,
    rawRhs: split.rhs,
    hasExplicitLhs,
    maxRhsOrder: rw.maxOrder,
    suggestedOrder: null,
    parameters,
    evaluator,
    tex,
    rhsTex,
    error: null,
  }
}

function sanitizeHigherSolver(solver: OdeSolverConfig): OdeSolverConfig {
  return {
    method: solver.method === "rk4" ? "rk4" : "rk45",
    rtol: Math.max(1e-10, Math.min(1e-1, Number.isFinite(solver.rtol) ? solver.rtol : 1e-5)),
    atol: Math.max(1e-12, Math.min(1e-1, Number.isFinite(solver.atol) ? solver.atol : 1e-7)),
    maxStep: Math.max(1e-4, Math.min(5, Number.isFinite(solver.maxStep) ? solver.maxStep : 0.2)),
    minStep: Math.max(1e-9, Math.min(0.1, Number.isFinite(solver.minStep) ? solver.minStep : 1e-6)),
    fixedStep: Math.max(1e-4, Math.min(2, Number.isFinite(solver.fixedStep) ? solver.fixedStep : 0.025)),
    maxSteps: Math.max(
      10,
      Math.min(20000, Math.round(Number.isFinite(solver.maxSteps) ? solver.maxSteps : 3000)),
    ),
    tMax: Math.max(0.1, Math.min(500, Number.isFinite(solver.tMax) ? solver.tMax : 20)),
    direction:
      solver.direction === "forward" || solver.direction === "backward"
        ? solver.direction
        : "both",
  }
}

// Dormand-Prince RK45 Butcher tableau coefficients (matching odeEngine.ts)
const A21 = 1 / 5
const A31 = 3 / 40
const A32 = 9 / 40
const A41 = 44 / 45
const A42 = -56 / 15
const A43 = 32 / 9
const A51 = 19372 / 6561
const A52 = -25360 / 2187
const A53 = 64448 / 6561
const A54 = -212 / 729
const A61 = 9017 / 3168
const A62 = -355 / 33
const A63 = 46732 / 5247
const A64 = 49 / 176
const A65 = -5103 / 18656

const B1 = 35 / 384
const B3 = 500 / 1113
const B4 = 125 / 192
const B5 = -2187 / 6784
const B6 = 11 / 84

const E1 = 71 / 57600
const E3 = -71 / 16695
const E4 = 71 / 1920
const E5 = -17253 / 339200
const E6 = 22 / 525
const E7 = -1 / 40

const MAX_DERIV = 1e6
const MAX_STATE = 1e6

function evalStateDerivative(
  rhs: HigherOrderRhsEvaluator,
  x: number,
  u: number[],
  out: number[],
  n: number,
): boolean {
  for (let i = 0; i < n - 1; i++) {
    const v = u[i + 1]
    if (!Number.isFinite(v) || Math.abs(v) > MAX_DERIV) return false
    out[i] = v
  }
  const top = rhs(x, u)
  if (!Number.isFinite(top) || Math.abs(top) > MAX_DERIV) return false
  out[n - 1] = top
  return true
}

function stateWithinLimits(u: number[]): boolean {
  for (let i = 0; i < u.length; i++) {
    if (!Number.isFinite(u[i]) || Math.abs(u[i]) > MAX_STATE) return false
  }
  return true
}

function integrateHigherOrderOneWay(
  rhs: HigherOrderRhsEvaluator,
  order: number,
  x0: number,
  u0: number[],
  dir: 1 | -1,
  s: OdeSolverConfig,
): { points: HigherOrderOdePoint[]; stepsTaken: number; termination: OdeTerminationReason } {
  const n = order
  const u = u0.slice()
  const k1 = new Array<number>(n).fill(0)
  const k2 = new Array<number>(n).fill(0)
  const k3 = new Array<number>(n).fill(0)
  const k4 = new Array<number>(n).fill(0)
  const k5 = new Array<number>(n).fill(0)
  const k6 = new Array<number>(n).fill(0)
  const k7 = new Array<number>(n).fill(0)
  const tmp = new Array<number>(n).fill(0)
  const nextU = new Array<number>(n).fill(0)

  if (!Number.isFinite(x0) || !stateWithinLimits(u)) {
    return { points: [], stepsTaken: 0, termination: "singularity" }
  }
  if (!evalStateDerivative(rhs, x0, u, k1, n)) {
    return {
      points: [{ x: x0, state: u.slice() }],
      stepsTaken: 0,
      termination: "singularity",
    }
  }

  const points: HigherOrderOdePoint[] = [{ x: x0, state: u.slice() }]
  let x = x0
  let traveled = 0
  let stepsTaken = 0
  let hMag =
    s.method === "rk4"
      ? Math.min(s.fixedStep, s.tMax)
      : Math.min(s.maxStep, Math.max(s.minStep * 10, s.tMax / 120))

  while (stepsTaken < s.maxSteps && traveled < s.tMax) {
    const remaining = s.tMax - traveled
    if (remaining <= 1e-12) break
    const stepMag = Math.min(hMag, remaining)
    const h = dir * stepMag

    if (s.method === "rk4") {
      if (!evalStateDerivative(rhs, x, u, k1, n)) {
        return { points, stepsTaken, termination: "singularity" }
      }
      for (let i = 0; i < n; i++) tmp[i] = u[i] + 0.5 * h * k1[i]
      if (!evalStateDerivative(rhs, x + 0.5 * h, tmp, k2, n)) {
        return { points, stepsTaken, termination: "singularity" }
      }
      for (let i = 0; i < n; i++) tmp[i] = u[i] + 0.5 * h * k2[i]
      if (!evalStateDerivative(rhs, x + 0.5 * h, tmp, k3, n)) {
        return { points, stepsTaken, termination: "singularity" }
      }
      for (let i = 0; i < n; i++) tmp[i] = u[i] + h * k3[i]
      if (!evalStateDerivative(rhs, x + h, tmp, k4, n)) {
        return { points, stepsTaken, termination: "singularity" }
      }
      for (let i = 0; i < n; i++) {
        nextU[i] = u[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
      }
      if (!stateWithinLimits(nextU)) {
        return { points, stepsTaken, termination: "singularity" }
      }
      x += h
      for (let i = 0; i < n; i++) u[i] = nextU[i]
      traveled += stepMag
      stepsTaken++
      points.push({ x, state: u.slice() })
      continue
    }

    // Adaptive Dormand-Prince RK45
    let ok = true
    for (let i = 0; i < n; i++) tmp[i] = u[i] + h * A21 * k1[i]
    if (!evalStateDerivative(rhs, x + (1 / 5) * h, tmp, k2, n)) ok = false
    if (ok) {
      for (let i = 0; i < n; i++) tmp[i] = u[i] + h * (A31 * k1[i] + A32 * k2[i])
      if (!evalStateDerivative(rhs, x + (3 / 10) * h, tmp, k3, n)) ok = false
    }
    if (ok) {
      for (let i = 0; i < n; i++) {
        tmp[i] = u[i] + h * (A41 * k1[i] + A42 * k2[i] + A43 * k3[i])
      }
      if (!evalStateDerivative(rhs, x + (4 / 5) * h, tmp, k4, n)) ok = false
    }
    if (ok) {
      for (let i = 0; i < n; i++) {
        tmp[i] = u[i] + h * (A51 * k1[i] + A52 * k2[i] + A53 * k3[i] + A54 * k4[i])
      }
      if (!evalStateDerivative(rhs, x + (8 / 9) * h, tmp, k5, n)) ok = false
    }
    if (ok) {
      for (let i = 0; i < n; i++) {
        tmp[i] =
          u[i] +
          h * (A61 * k1[i] + A62 * k2[i] + A63 * k3[i] + A64 * k4[i] + A65 * k5[i])
      }
      if (!evalStateDerivative(rhs, x + h, tmp, k6, n)) ok = false
    }
    if (ok) {
      for (let i = 0; i < n; i++) {
        nextU[i] =
          u[i] + h * (B1 * k1[i] + B3 * k3[i] + B4 * k4[i] + B5 * k5[i] + B6 * k6[i])
      }
      if (!stateWithinLimits(nextU) || !evalStateDerivative(rhs, x + h, nextU, k7, n)) {
        ok = false
      }
    }

    if (!ok) {
      if (stepMag <= s.minStep * 1.1) {
        return { points, stepsTaken, termination: "singularity" }
      }
      hMag = Math.max(s.minStep, stepMag * 0.4)
      stepsTaken++
      continue
    }

    // Infinity-norm scaled error estimate across all n state components
    let errNorm = 0
    for (let i = 0; i < n; i++) {
      const err =
        Math.abs(h) *
        Math.abs(
          E1 * k1[i] +
            E3 * k3[i] +
            E4 * k4[i] +
            E5 * k5[i] +
            E6 * k6[i] +
            E7 * k7[i],
        )
      const scale = s.atol + s.rtol * Math.max(Math.abs(u[i]), Math.abs(nextU[i]))
      const ratio = err / Math.max(scale, 1e-18)
      if (ratio > errNorm) errNorm = ratio
    }

    if (errNorm <= 1 || stepMag <= s.minStep * 1.01) {
      x += h
      for (let i = 0; i < n; i++) {
        u[i] = nextU[i]
        k1[i] = k7[i]
      }
      traveled += stepMag
      stepsTaken++
      points.push({ x, state: u.slice() })

      if (stepMag <= s.minStep * 1.01 && errNorm > 10) {
        return { points, stepsTaken, termination: "stiff" }
      }
      const factor = errNorm === 0 ? 4.0 : Math.min(4.0, Math.max(0.2, 0.9 * errNorm ** -0.2))
      hMag = Math.min(s.maxStep, Math.max(s.minStep, stepMag * factor))
    } else {
      const factor = Math.max(0.2, Math.min(0.8, 0.9 * errNorm ** -0.25))
      hMag = Math.max(s.minStep, stepMag * factor)
      stepsTaken++
    }
  }

  return {
    points,
    stepsTaken,
    termination: traveled >= s.tMax - 1e-9 ? "span" : "maxSteps",
  }
}

/**
 * Integrates an explicit n-th order ODE rewritten as the state-space system:
 *   u = (y, y', ..., y^(n-1))
 *   du_k/dx = u_{k+1} (k = 0..n-2)
 *   du_{n-1}/dx = F(x, u)
 */
export function integrateHigherOrderOde(
  rhs: HigherOrderRhsEvaluator,
  order: number,
  ic: Pick<HigherOrderOdeInitialCondition, "x0" | "values" | "direction">,
  solver: OdeSolverConfig,
  directionOverride?: OdeDirection,
): HigherOrderOdeIntegrationResult {
  const n = clampOdeOrder(order)
  const u0 = resizeHigherOrderValues(ic.values, n)
  if (!Number.isFinite(ic.x0) || !stateWithinLimits(u0)) {
    return { polylines: [], stepsTaken: 0, termination: "singularity" }
  }
  const s = sanitizeHigherSolver(solver)
  const dirMode = directionOverride ?? ic.direction ?? s.direction

  if (dirMode === "forward") {
    const fwd = integrateHigherOrderOneWay(rhs, n, ic.x0, u0, 1, s)
    return {
      polylines: fwd.points.length >= 2 ? [fwd.points] : [],
      stepsTaken: fwd.stepsTaken,
      termination: fwd.termination,
    }
  }

  if (dirMode === "backward") {
    const bwd = integrateHigherOrderOneWay(rhs, n, ic.x0, u0, -1, s)
    const ordered = bwd.points.slice().reverse()
    return {
      polylines: ordered.length >= 2 ? [ordered] : [],
      stepsTaken: bwd.stepsTaken,
      termination: bwd.termination,
    }
  }

  const bwd = integrateHigherOrderOneWay(rhs, n, ic.x0, u0, -1, s)
  const fwd = integrateHigherOrderOneWay(rhs, n, ic.x0, u0, 1, s)
  const combined: HigherOrderOdePoint[] = []
  for (let i = bwd.points.length - 1; i >= 1; i--) combined.push(bwd.points[i])
  for (let i = 0; i < fwd.points.length; i++) combined.push(fwd.points[i])

  const termOrder: Record<OdeTerminationReason, number> = {
    singularity: 4,
    stiff: 3,
    maxSteps: 2,
    domain: 1,
    span: 0,
    stationary: 0,
  }
  const termination =
    termOrder[fwd.termination] >= termOrder[bwd.termination]
      ? fwd.termination
      : bwd.termination

  return {
    polylines: combined.length >= 2 ? [combined] : [],
    stepsTaken: bwd.stepsTaken + fwd.stepsTaken,
    termination,
  }
}

/**
 * Computes evenly-spaced directional arrowheads along a 2D phase-portrait polyline
 * in screen-proportional arc length so arrows stay crisp regardless of axis scale.
 */
export function computeHigherOrderPhaseArrows(
  points: Array<{ x: number; y: number }>,
  spacingWorld = 1.6,
  headSizeWorld = 0.22,
  maxArrows = 10,
): OdeFlowArrow[] {
  if (points.length < 3 || maxArrows <= 0) return []
  let totalLen = 0
  for (let i = 1; i < points.length; i++) {
    totalLen += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
  }
  if (!Number.isFinite(totalLen) || totalLen < headSizeWorld * 2) return []

  const stepDist = Math.max(spacingWorld, totalLen / (maxArrows + 1))
  let nextDist = stepDist * 0.65
  let accum = 0
  const arrows: OdeFlowArrow[] = []

  for (let i = 1; i < points.length && arrows.length < maxArrows; i++) {
    const a = points[i - 1]
    const b = points[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const segLen = Math.hypot(dx, dy)
    if (segLen < 1e-9) continue
    const ux = dx / segLen
    const uy = dy / segLen
    const px = -uy
    const py = ux
    while (accum + segLen >= nextDist && arrows.length < maxArrows) {
      const t = (nextDist - accum) / segLen
      const cx = a.x + dx * t
      const cy = a.y + dy * t
      const back = headSizeWorld
      const wing = headSizeWorld * 0.58
      arrows.push({
        x: cx,
        y: cy,
        wing1X: cx - ux * back + px * wing,
        wing1Y: cy - uy * back + py * wing,
        wing2X: cx - ux * back - px * wing,
        wing2Y: cy - uy * back - py * wing,
      })
      nextDist += stepDist
    }
    accum += segLen
  }

  return arrows
}
