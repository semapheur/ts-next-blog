import {
  parse,
  type ConstantNode,
  type FunctionNode,
  type MathNode,
  type OperatorNode,
  type ParenthesisNode,
  type SymbolNode,
} from "mathjs"
import {
  cAbs,
  cAcos,
  cAcosh,
  cAdd,
  cArg,
  cAsin,
  cAsinh,
  cAtan,
  cAtanh,
  cConj,
  cCos,
  cCosh,
  cCot,
  cCoth,
  cCsc,
  cCsch,
  cDiv,
  cExp,
  cIsFinite,
  cLog,
  cMul,
  cNeg,
  cReciprocal,
  cSec,
  cSech,
  cSin,
  cSinh,
  cSqrt,
  cSquare,
  cSub,
  cTan,
  cTanh,
  formatRealFixed,
} from "./complexEngine"
import type {
  Complex,
  ComplexArithmeticOp,
  ComplexNumberObject,
  ComplexOperationConfig,
  ComplexOperationEvaluation,
  ResolvedComplexNumber,
} from "./complexTypes"
import type { AngleUnit } from "./types"

function toRadians(angle: number, unit: AngleUnit): number {
  return unit === "deg" ? (angle * Math.PI) / 180 : angle
}

function fromRadians(rad: number, unit: AngleUnit): number {
  return unit === "deg" ? (rad * 180) / Math.PI : rad
}

// ============================================================================
// Form Conversions & Formatting
// ============================================================================

export function complexFromPolar(
  r: number,
  thetaInUnit: number,
  unit: AngleUnit,
): Complex {
  if (!Number.isFinite(r) || !Number.isFinite(thetaInUnit)) {
    return { re: Number.NaN, im: Number.NaN }
  }
  const rad = toRadians(thetaInUnit, unit)
  return {
    re: r * Math.cos(rad),
    im: r * Math.sin(rad),
  }
}

export function complexToPolar(
  z: Complex,
  unit: AngleUnit,
): { r: number; theta: number; thetaRad: number } {
  if (!cIsFinite(z)) {
    return { r: Number.NaN, theta: Number.NaN, thetaRad: Number.NaN }
  }
  const r = cAbs(z)
  const thetaRad = r === 0 ? 0 : cArg(z)
  return {
    r,
    theta: fromRadians(thetaRad, unit),
    thetaRad,
  }
}

export function formatComplexExponential(
  z: Complex,
  unit: AngleUnit,
  precision = 4,
): string {
  if (!cIsFinite(z)) return "undefined"
  const { r, thetaRad } = complexToPolar(z, unit)
  if (r === 0) return `${formatRealFixed(0, precision)}`
  if (unit === "deg") {
    const deg = (thetaRad * 180) / Math.PI
    return `${formatRealFixed(r, precision)} · e^(${deg.toFixed(Math.max(1, precision - 1))}°i)`
  }
  return `${formatRealFixed(r, precision)} · e^(${thetaRad.toFixed(Math.max(2, precision - 1))}i)`
}

export function sanitizeComplexLabel(raw: string, fallback = "z"): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_]/g, "")
  if (!cleaned) return fallback
  if (/^[0-9]/.test(cleaned)) return `z_${cleaned}`
  const reserved = new Set([
    "i",
    "I",
    "e",
    "E",
    "pi",
    "PI",
    "tau",
    "phi",
    "sin",
    "cos",
    "tan",
    "sec",
    "csc",
    "cot",
    "sinh",
    "cosh",
    "tanh",
    "sech",
    "csch",
    "coth",
    "asin",
    "acos",
    "atan",
    "asinh",
    "acosh",
    "atanh",
    "exp",
    "log",
    "ln",
    "log2",
    "log10",
    "sqrt",
    "conj",
    "abs",
    "arg",
    "re",
    "Re",
    "im",
    "Im",
    "nthRoot",
    "pow",
  ])
  if (reserved.has(cleaned)) return `${cleaned}_num`
  return cleaned
}

export function makeNextComplexLabel(existing: ComplexNumberObject[]): string {
  const used = new Set(existing.map((o) => o.label))
  for (let idx = 1; idx <= existing.length + 10; idx++) {
    const cand = `z${idx}`
    if (!used.has(cand)) return cand
  }
  return `z${existing.length + 1}`
}

// ============================================================================
// Multi-Valued & Branch-Aware Complex Operations
// ============================================================================

export const MULTI_VALUED_OPS = new Set<ComplexArithmeticOp>([
  "pow",
  "nthRoot",
  "sqrt",
  "log",
  "log2",
  "log10",
  "asin",
  "acos",
  "atan",
  "asinh",
  "acosh",
  "atanh",
])

export function isMultiValuedComplexOp(op: ComplexArithmeticOp): boolean {
  return MULTI_VALUED_OPS.has(op)
}

export function cLogBranch(z: Complex, branchK = 0): Complex {
  const r = cAbs(z)
  if (!Number.isFinite(r) || r === 0) {
    return {
      re: r === 0 ? Number.NEGATIVE_INFINITY : Number.NaN,
      im: Number.NaN,
    }
  }
  const arg = Math.atan2(z.im, z.re)
  return {
    re: Math.log(r),
    im: arg + 2 * Math.PI * branchK,
  }
}

export function cSqrtBranch(z: Complex, branchK = 0): Complex {
  const base = cSqrt(z)
  if (!cIsFinite(base)) return base
  // Two sheets: k even -> +sqrt(z), k odd -> -sqrt(z)
  const parity = ((Math.round(branchK) % 2) + 2) % 2
  return parity === 0 ? base : { re: -base.re, im: -base.im }
}

export function cPowBranch(a: Complex, b: Complex, branchK = 0): Complex {
  if (!cIsFinite(a) || !cIsFinite(b)) return { re: Number.NaN, im: Number.NaN }
  if (Math.abs(b.im) < 1e-12 && Number.isInteger(b.re) && Math.abs(b.re) <= 32) {
    let n = b.re
    if (n === 0) return { re: 1, im: 0 }
    let base = a
    if (n < 0) {
      base = cReciprocal(a)
      n = -n
    }
    let acc: Complex = { re: 1, im: 0 }
    while (n > 0) {
      if ((n & 1) === 1) acc = cMul(acc, base)
      n >>= 1
      if (n > 0) base = cSquare(base)
    }
    return acc
  }
  const r = cAbs(a)
  if (r === 0) {
    if (b.re > 0 && Math.abs(b.im) === 0) return { re: 0, im: 0 }
    return { re: Number.NaN, im: Number.NaN }
  }
  return cExp(cMul(cLogBranch(a, branchK), b))
}

export function cNthRootBranch(
  z: Complex,
  n: number,
  branchK = 0,
): Complex {
  if (!cIsFinite(z) || !Number.isFinite(n) || n === 0) {
    return { re: Number.NaN, im: Number.NaN }
  }
  const r = cAbs(z)
  if (r === 0) {
    return n > 0 ? { re: 0, im: 0 } : { re: Number.NaN, im: Number.NaN }
  }
  if (Number.isInteger(n) && Math.abs(n) >= 1) {
    const deg = Math.abs(n)
    const kMod = ((Math.round(branchK) % deg) + deg) % deg
    const theta0 = Math.atan2(z.im, z.re)
    const mag = Math.pow(r, 1 / n)
    const angle = ((theta0 + 2 * Math.PI * kMod) / n)
    return {
      re: mag * Math.cos(angle),
      im: mag * Math.sin(angle),
    }
  }
  return cPowBranch(z, { re: 1 / n, im: 0 }, branchK)
}

export function computeAllNthRoots(z: Complex, degree: number): Complex[] {
  if (!cIsFinite(z) || !Number.isFinite(degree)) return []
  const n = Math.round(degree)
  if (n < 1 || n > 24) return []
  const r = cAbs(z)
  if (r === 0) return [{ re: 0, im: 0 }]
  const theta0 = Math.atan2(z.im, z.re)
  const mag = Math.pow(r, 1 / n)
  const roots: Complex[] = []
  for (let k = 0; k < n; k++) {
    const ang = (theta0 + 2 * Math.PI * k) / n
    roots.push({ re: mag * Math.cos(ang), im: mag * Math.sin(ang) })
  }
  return roots
}

export function cAsinBranch(z: Complex, branchK = 0): Complex {
  const w = cAsin(z)
  if (!cIsFinite(w)) return w
  const k = Math.round(branchK)
  const parity = ((k % 2) + 2) % 2 === 0 ? 1 : -1
  return {
    re: parity * w.re + k * Math.PI,
    im: parity * w.im,
  }
}

export function cAcosBranch(z: Complex, branchK = 0): Complex {
  const w = cAcos(z)
  if (!cIsFinite(w)) return w
  const k = Math.round(branchK)
  const even = ((k % 2) + 2) % 2 === 0
  if (even) {
    return { re: w.re + k * Math.PI, im: w.im }
  }
  return { re: -w.re + (k + 1) * Math.PI, im: -w.im }
}

export function cAtanBranch(z: Complex, branchK = 0): Complex {
  const w = cAtan(z)
  if (!cIsFinite(w)) return w
  return { re: w.re + Math.round(branchK) * Math.PI, im: w.im }
}

export function cAsinhBranch(z: Complex, branchK = 0): Complex {
  const w = cAsinh(z)
  if (!cIsFinite(w)) return w
  const k = Math.round(branchK)
  const parity = ((k % 2) + 2) % 2 === 0 ? 1 : -1
  return {
    re: parity * w.re,
    im: parity * w.im + k * Math.PI,
  }
}

export function cAcoshBranch(z: Complex, branchK = 0): Complex {
  const w = cAcosh(z)
  if (!cIsFinite(w)) return w
  const k = Math.round(branchK)
  const even = ((k % 2) + 2) % 2 === 0
  if (even) {
    return { re: w.re, im: w.im + k * Math.PI }
  }
  return { re: -w.re, im: -w.im + (k + 1) * Math.PI }
}

export function cAtanhBranch(z: Complex, branchK = 0): Complex {
  const w = cAtanh(z)
  if (!cIsFinite(w)) return w
  return { re: w.re, im: w.im + Math.round(branchK) * Math.PI }
}

function isOnNegativeRealCut(z: Complex, eps = 1e-9): boolean {
  return z.re <= eps && Math.abs(z.im) <= eps
}

// ============================================================================
// Branch-Aware Symbolic Expression Evaluator (Named Operands + Polar Syntax)
// ============================================================================

const BUILTIN_CONSTANTS: Record<string, Complex> = {
  i: { re: 0, im: 1 },
  I: { re: 0, im: 1 },
  pi: { re: Math.PI, im: 0 },
  PI: { re: Math.PI, im: 0 },
  e: { re: Math.E, im: 0 },
  E: { re: Math.E, im: 0 },
  tau: { re: Math.PI * 2, im: 0 },
  phi: { re: (1 + Math.sqrt(5)) * 0.5, im: 0 },
}

/** Supports compact `r ∠ θ` or `r < θ` notation inside expressions. */
function preprocessComplexExpressionText(
  raw: string,
  angleUnit: AngleUnit,
): string {
  let s = raw
    .trim()
    .replaceAll("−", "-")
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("π", "pi")
    .replaceAll("∠", "∠")
  if (s.includes("∠")) {
    const idx = s.indexOf("∠")
    const lhs = s.slice(0, idx).trim()
    const rhs = s.slice(idx + 1).trim()
    if (lhs && rhs) {
      const degScale = angleUnit === "deg" ? " * pi / 180" : ""
      s = `(${lhs}) * exp(i * (${rhs})${degScale})`
    }
  }
  return s
}

export interface NamedComplexEvalResult {
  ok: boolean
  value: Complex | null
  referencedLabels: string[]
  isMultiValued: boolean
  warning: string | null
  error: string | null
}

export function evaluateComplexExpressionWithEnv(
  rawExpression: string,
  env: Record<string, Complex | null>,
  branchK = 0,
  angleUnit: AngleUnit = "rad",
): NamedComplexEvalResult {
  const normalized = preprocessComplexExpressionText(rawExpression, angleUnit)
  if (!normalized) {
    return {
      ok: false,
      value: null,
      referencedLabels: [],
      isMultiValued: false,
      warning: null,
      error: "Expression is empty",
    }
  }

  let ast: MathNode
  try {
    ast = parse(normalized)
  } catch (err) {
    return {
      ok: false,
      value: null,
      referencedLabels: [],
      isMultiValued: false,
      warning: null,
      error: err instanceof Error ? err.message : "Invalid complex expression",
    }
  }

  const referencedSet = new Set<string>()
  const branchWarnings = new Set<string>()
  let isMultiValued = false

  const evalAst = (node: MathNode): Complex => {
    switch (node.type) {
      case "ParenthesisNode":
        return evalAst((node as ParenthesisNode).content)

      case "ConstantNode": {
        const val = Number((node as ConstantNode).value)
        if (!Number.isFinite(val)) throw new Error("Non-finite numeric constant")
        return { re: val, im: 0 }
      }

      case "SymbolNode": {
        const name = (node as SymbolNode).name
        if (Object.prototype.hasOwnProperty.call(env, name)) {
          referencedSet.add(name)
          const symVal = env[name]
          if (!symVal || !cIsFinite(symVal)) {
            throw new Error(`Operand "${name}" is undefined or non-finite`)
          }
          return symVal
        }
        if (Object.prototype.hasOwnProperty.call(BUILTIN_CONSTANTS, name)) {
          return BUILTIN_CONSTANTS[name]
        }
        throw new Error(`Unknown symbol "${name}"`)
      }

      case "OperatorNode": {
        const opNode = node as OperatorNode
        const args = opNode.args
        if (args.length === 1) {
          const a = evalAst(args[0])
          if (opNode.fn === "unaryMinus") return cNeg(a)
          if (opNode.fn === "unaryPlus") return a
          throw new Error(`Unsupported unary operator "${opNode.op}"`)
        }
        if (args.length !== 2) {
          throw new Error(`Unsupported operator "${opNode.op}"`)
        }
        const a = evalAst(args[0])
        const b = evalAst(args[1])
        switch (opNode.fn) {
          case "add":
            return cAdd(a, b)
          case "subtract":
            return cSub(a, b)
          case "multiply":
            return cMul(a, b)
          case "divide": {
            if (Math.hypot(b.re, b.im) < 1e-14) {
              throw new Error(
                Math.hypot(a.re, a.im) < 1e-14
                  ? "Indeterminate form 0 / 0"
                  : "Division by zero singularity",
              )
            }
            return cDiv(a, b)
          }
          case "pow": {
            const intExp =
              Math.abs(b.im) < 1e-12 &&
              Number.isInteger(b.re) &&
              Math.abs(b.re) <= 32
            if (!intExp) {
              isMultiValued = true
              if (cAbs(a) < 1e-14 && (b.re <= 0 || Math.abs(b.im) > 0)) {
                throw new Error("Singularity at 0^p for Re(p) ≤ 0")
              }
              if (isOnNegativeRealCut(a)) {
                branchWarnings.add("On principal branch cut (−∞, 0]")
              }
            }
            return cPowBranch(a, b, branchK)
          }
          default:
            throw new Error(`Unsupported operator "${opNode.op}"`)
        }
      }

      case "FunctionNode": {
        const fnNode = node as FunctionNode
        const fnName = fnNode.fn.name
        if (fnNode.args.length === 1) {
          const z = evalAst(fnNode.args[0])
          switch (fnName) {
            case "exp":
              if (z.re > 709) throw new Error("Numerical overflow in exp(z)")
              return cExp(z)
            case "log":
            case "ln":
              isMultiValued = true
              if (cAbs(z) < 1e-14) throw new Error("Logarithm singularity at z = 0")
              if (isOnNegativeRealCut(z)) {
                branchWarnings.add("On principal branch cut (−∞, 0]")
              }
              return cLogBranch(z, branchK)
            case "log2":
              isMultiValued = true
              if (cAbs(z) < 1e-14) throw new Error("Logarithm singularity at z = 0")
              if (isOnNegativeRealCut(z)) {
                branchWarnings.add("On principal branch cut (−∞, 0]")
              }
              return cDiv(cLogBranch(z, branchK), { re: Math.LN2, im: 0 })
            case "log10":
              isMultiValued = true
              if (cAbs(z) < 1e-14) throw new Error("Logarithm singularity at z = 0")
              if (isOnNegativeRealCut(z)) {
                branchWarnings.add("On principal branch cut (−∞, 0]")
              }
              return cDiv(cLogBranch(z, branchK), { re: Math.LN10, im: 0 })
            case "sqrt":
              isMultiValued = true
              if (isOnNegativeRealCut(z) && cAbs(z) > 1e-12) {
                branchWarnings.add("On sqrt branch cut (−∞, 0]")
              }
              return cSqrtBranch(z, branchK)
            case "conj":
              return cConj(z)
            case "abs":
              return { re: cAbs(z), im: 0 }
            case "arg":
              if (cAbs(z) < 1e-14) {
                branchWarnings.add("arg(0) is indeterminate; returning 0")
                return { re: 0, im: 0 }
              }
              if (isOnNegativeRealCut(z)) {
                branchWarnings.add("On arg branch cut (−∞, 0]")
              }
              return { re: cArg(z), im: 0 }
            case "re":
            case "Re":
              return { re: z.re, im: 0 }
            case "im":
            case "Im":
              return { re: z.im, im: 0 }
            case "square":
              return cSquare(z)
            case "reciprocal":
              if (cAbs(z) < 1e-14) throw new Error("Division by zero in reciprocal(0)")
              return cReciprocal(z)
            case "sin":
              return cSin(z)
            case "cos":
              return cCos(z)
            case "tan": {
              const res = cTan(z)
              if (!cIsFinite(res)) throw new Error("Pole singularity in tan(z)")
              return res
            }
            case "sec": {
              const res = cSec(z)
              if (!cIsFinite(res)) throw new Error("Pole singularity in sec(z)")
              return res
            }
            case "csc": {
              const res = cCsc(z)
              if (!cIsFinite(res)) throw new Error("Pole singularity in csc(z)")
              return res
            }
            case "cot": {
              const res = cCot(z)
              if (!cIsFinite(res)) throw new Error("Pole singularity in cot(z)")
              return res
            }
            case "sinh":
              return cSinh(z)
            case "cosh":
              return cCosh(z)
            case "tanh": {
              const res = cTanh(z)
              if (!cIsFinite(res)) throw new Error("Pole singularity in tanh(z)")
              return res
            }
            case "sech": {
              const res = cSech(z)
              if (!cIsFinite(res)) throw new Error("Pole singularity in sech(z)")
              return res
            }
            case "csch": {
              const res = cCsch(z)
              if (!cIsFinite(res)) throw new Error("Pole singularity in csch(z)")
              return res
            }
            case "coth": {
              const res = cCoth(z)
              if (!cIsFinite(res)) throw new Error("Pole singularity in coth(z)")
              return res
            }
            case "asin":
              isMultiValued = true
              if (Math.abs(z.im) < 1e-9 && Math.abs(z.re) > 1) {
                branchWarnings.add("On asin branch cut |Re(z)| > 1")
              }
              return cAsinBranch(z, branchK)
            case "acos":
              isMultiValued = true
              if (Math.abs(z.im) < 1e-9 && Math.abs(z.re) > 1) {
                branchWarnings.add("On acos branch cut |Re(z)| > 1")
              }
              return cAcosBranch(z, branchK)
            case "atan":
              isMultiValued = true
              if (Math.abs(z.re) < 1e-12 && Math.abs(Math.abs(z.im) - 1) < 1e-12) {
                throw new Error("Logarithmic singularity at ±i in atan(z)")
              }
              return cAtanBranch(z, branchK)
            case "asinh":
              isMultiValued = true
              return cAsinhBranch(z, branchK)
            case "acosh":
              isMultiValued = true
              return cAcoshBranch(z, branchK)
            case "atanh":
              isMultiValued = true
              if (Math.abs(z.im) < 1e-12 && Math.abs(Math.abs(z.re) - 1) < 1e-12) {
                throw new Error("Logarithmic singularity at ±1 in atanh(z)")
              }
              return cAtanhBranch(z, branchK)
          }
        } else if (fnNode.args.length === 2) {
          const a = evalAst(fnNode.args[0])
          const b = evalAst(fnNode.args[1])
          if (fnName === "pow") {
            const intExp =
              Math.abs(b.im) < 1e-12 &&
              Number.isInteger(b.re) &&
              Math.abs(b.re) <= 32
            if (!intExp) isMultiValued = true
            return cPowBranch(a, b, branchK)
          }
          if (fnName === "nthRoot") {
            isMultiValued = true
            if (Math.abs(b.im) < 1e-9 && Math.abs(b.re) < 1e-12) {
              throw new Error("Root degree cannot be zero")
            }
            if (isOnNegativeRealCut(a) && cAbs(a) > 1e-12) {
              branchWarnings.add("On principal branch cut (−∞, 0]")
            }
            if (Math.abs(b.im) < 1e-9) {
              return cNthRootBranch(a, b.re, branchK)
            }
            return cPowBranch(a, cReciprocal(b), branchK)
          }
        }
        throw new Error(`Unsupported function "${fnName}"`)
      }

      default:
        throw new Error(`Unsupported syntax (${node.type})`)
    }
  }

  try {
    const res = evalAst(ast)
    if (!cIsFinite(res)) {
      return {
        ok: false,
        value: null,
        referencedLabels: Array.from(referencedSet),
        isMultiValued,
        warning: null,
        error: "Numerical overflow or undefined complex result",
      }
    }
    return {
      ok: true,
      value: res,
      referencedLabels: Array.from(referencedSet),
      isMultiValued,
      warning: branchWarnings.size > 0 ? Array.from(branchWarnings).join(" · ") : null,
      error: null,
    }
  } catch (err) {
    return {
      ok: false,
      value: null,
      referencedLabels: Array.from(referencedSet),
      isMultiValued,
      warning: branchWarnings.size > 0 ? Array.from(branchWarnings).join(" · ") : null,
      error: err instanceof Error ? err.message : "Evaluation failed",
    }
  }
}

// ============================================================================
// Structured Operation & Expression Dependency Graph Resolution
// ============================================================================

export function buildOperationExpressionFromConfig(
  cfg: ComplexOperationConfig,
  idToLabel: Map<string, string>,
): { expr: string; labelText: string } {
  const aLab = idToLabel.get(cfg.operandAId) ?? "z1"
  const bLab = idToLabel.get(cfg.operandBId) ?? "z2"
  const expRe = cfg.exponent.re
  const expIm = cfg.exponent.im
  const expStr =
    Math.abs(expIm) < 1e-12
      ? `${expRe}`
      : `(${expRe} + ${expIm}*i)`

  if (cfg.mode === "expression") {
    return { expr: cfg.expression, labelText: cfg.expression.trim() || "expr" }
  }

  switch (cfg.op) {
    case "add":
      return { expr: `${aLab} + ${bLab}`, labelText: `${aLab} + ${bLab}` }
    case "sub":
      return { expr: `${aLab} - ${bLab}`, labelText: `${aLab} − ${bLab}` }
    case "mul":
      return { expr: `${aLab} * ${bLab}`, labelText: `${aLab} · ${bLab}` }
    case "div":
      return { expr: `${aLab} / ${bLab}`, labelText: `${aLab} / ${bLab}` }
    case "pow":
      return { expr: `(${aLab})^(${expStr})`, labelText: `${aLab}^${expStr}` }
    case "nthRoot": {
      const deg = Math.max(1, Math.round(cfg.rootDegree))
      return { expr: `nthRoot(${aLab}, ${deg})`, labelText: `${deg}√${aLab}` }
    }
    case "conj":
      return { expr: `conj(${aLab})`, labelText: `conj(${aLab})` }
    case "reciprocal":
      return { expr: `1 / (${aLab})`, labelText: `1 / ${aLab}` }
    case "abs":
      return { expr: `abs(${aLab})`, labelText: `|${aLab}|` }
    case "arg":
      return { expr: `arg(${aLab})`, labelText: `arg(${aLab})` }
    default:
      return { expr: `${cfg.op}(${aLab})`, labelText: `${cfg.op}(${aLab})` }
  }
}

export function resolveAllComplexNumbers(
  objects: ComplexNumberObject[],
  angleUnit: AngleUnit = "rad",
): Map<string, ResolvedComplexNumber> {
  const result = new Map<string, ResolvedComplexNumber>()
  const byId = new Map<string, ComplexNumberObject>()
  const byLabel = new Map<string, ComplexNumberObject>()
  const idToLabel = new Map<string, string>()

  for (const obj of objects) {
    byId.set(obj.id, obj)
    byLabel.set(obj.label, obj)
    idToLabel.set(obj.id, obj.label)
  }

  const visiting = new Set<string>()

  const resolveOne = (obj: ComplexNumberObject): ResolvedComplexNumber => {
    const cached = result.get(obj.id)
    if (cached) return cached

    if (!obj.linked) {
      const finite = cIsFinite(obj.value)
      const val = finite ? obj.value : null
      const entry: ResolvedComplexNumber = {
        object: obj,
        value: val,
        finite,
        modulus: val ? cAbs(val) : null,
        argumentRad: val ? (cAbs(val) === 0 ? 0 : cArg(val)) : null,
        error: finite ? null : "Non-finite value",
        warning: null,
        cycleError: false,
        realScalar: null,
      }
      result.set(obj.id, entry)
      return entry
    }

    if (visiting.has(obj.id)) {
      const cycEntry: ResolvedComplexNumber = {
        object: obj,
        value: null,
        finite: false,
        modulus: null,
        argumentRad: null,
        error: "Circular dependency in linked objects",
        warning: null,
        cycleError: true,
        realScalar: null,
      }
      result.set(obj.id, cycEntry)
      return cycEntry
    }

    visiting.add(obj.id)

    const link = obj.linked
    const opCfg: ComplexOperationConfig = {
      mode: link.mode,
      op: link.op ?? "add",
      operandAId: link.operandAId ?? "",
      operandBId: link.operandBId ?? "",
      exponent: link.exponent ?? { re: 2, im: 0 },
      rootDegree: link.rootDegree ?? 3,
      branchK: link.branchK ?? 0,
      expression: link.expression ?? "",
    }
    const { expr } = buildOperationExpressionFromConfig(opCfg, idToLabel)

    // Pre-resolve referenced dependencies cleanly so topological errors propagate
    const env: Record<string, Complex | null> = {}
    for (const candidate of objects) {
      if (candidate.id === obj.id) {
        env[candidate.label] = null
        continue
      }
      // Only resolve eagerly if referenced by ID or mentioned as a whole token in expr text
      const usedById =
        link.operandAId === candidate.id || link.operandBId === candidate.id
      const escapedLabel = candidate.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      const usedByName = new RegExp(`\\b${escapedLabel}\\b`).test(expr)
      if (usedById || usedByName) {
        const dep = resolveOne(candidate)
        if (dep.cycleError) {
          visiting.delete(obj.id)
          const cycEntry: ResolvedComplexNumber = {
            object: obj,
            value: null,
            finite: false,
            modulus: null,
            argumentRad: null,
            error: `Circular dependency involving "${candidate.label}"`,
            warning: null,
            cycleError: true,
            realScalar: null,
          }
          result.set(obj.id, cycEntry)
          return cycEntry
        }
        env[candidate.label] = dep.value
      } else {
        env[candidate.label] = cIsFinite(candidate.value)
          ? candidate.value
          : null
      }
    }

    const ev = evaluateComplexExpressionWithEnv(
      expr,
      env,
      link.branchK ?? 0,
      angleUnit,
    )
    visiting.delete(obj.id)

    const val = ev.ok && ev.value && cIsFinite(ev.value) ? ev.value : null
    const isScalar =
      link.mode === "builder" && (link.op === "abs" || link.op === "arg")
    const entry: ResolvedComplexNumber = {
      object: obj,
      value: val,
      finite: Boolean(val),
      modulus: val ? cAbs(val) : null,
      argumentRad: val ? (cAbs(val) === 0 ? 0 : cArg(val)) : null,
      error: ev.error,
      warning: ev.warning,
      cycleError: false,
      realScalar: isScalar && val ? val.re : null,
    }
    result.set(obj.id, entry)
    return entry
  }

  for (const obj of objects) {
    resolveOne(obj)
  }

  return result
}

export function evaluateComplexOperation(
  cfg: ComplexOperationConfig,
  resolvedMap: Map<string, ResolvedComplexNumber>,
  angleUnit: AngleUnit = "rad",
): ComplexOperationEvaluation {
  const env: Record<string, Complex | null> = {}
  const idToLabel = new Map<string, string>()

  for (const [id, res] of resolvedMap.entries()) {
    idToLabel.set(id, res.object.label)
    env[res.object.label] = res.value
  }

  const { expr, labelText } = buildOperationExpressionFromConfig(cfg, idToLabel)
  const ev = evaluateComplexExpressionWithEnv(expr, env, cfg.branchK, angleUnit)

  const aVal = resolvedMap.get(cfg.operandAId)?.value ?? null
  let allRoots: Complex[] = []
  let intermediatePowers: Complex[] = []

  if (cfg.mode === "builder" && aVal && cIsFinite(aVal)) {
    if (cfg.op === "nthRoot") {
      const deg = Math.round(cfg.rootDegree)
      if (deg >= 1 && deg <= 24) {
        allRoots = computeAllNthRoots(aVal, deg)
      }
    } else if (cfg.op === "sqrt") {
      allRoots = computeAllNthRoots(aVal, 2)
    } else if (
      cfg.op === "pow" &&
      Math.abs(cfg.exponent.im) < 1e-12 &&
      Math.abs(cfg.exponent.re) > 0 &&
      Math.abs(cfg.exponent.re) < 1 &&
      Number.isInteger(1 / Math.abs(cfg.exponent.re))
    ) {
      const deg = Math.round(1 / Math.abs(cfg.exponent.re))
      if (deg >= 2 && deg <= 24) {
        allRoots = computeAllNthRoots(
          cfg.exponent.re > 0 ? aVal : cReciprocal(aVal),
          deg,
        )
      }
    } else if (
      cfg.op === "pow" &&
      Math.abs(cfg.exponent.im) < 1e-12 &&
      Number.isInteger(cfg.exponent.re) &&
      cfg.exponent.re >= 2 &&
      cfg.exponent.re <= 12
    ) {
      const deg = cfg.exponent.re
      let cur = aVal
      intermediatePowers.push(cur)
      for (let p = 2; p <= deg; p++) {
        cur = cMul(cur, aVal)
        if (!cIsFinite(cur)) break
        intermediatePowers.push(cur)
      }
    }
  }

  const isScalarOp =
    cfg.mode === "builder" && (cfg.op === "abs" || cfg.op === "arg")

  return {
    valid: ev.ok && ev.value !== null,
    value: ev.ok ? ev.value : null,
    realScalar:
      isScalarOp && ev.ok && ev.value ? ev.value.re : null,
    labelText,
    allRoots,
    intermediatePowers,
    isMultiValued:
      ev.isMultiValued ||
      (cfg.mode === "builder" && isMultiValuedComplexOp(cfg.op)),
    branchK: cfg.branchK,
    warning: ev.warning,
    error: ev.error,
  }
}
