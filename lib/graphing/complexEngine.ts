import {
  parse,
  type ConstantNode,
  type FunctionNode,
  type MathNode,
  type OperatorNode,
  type ParenthesisNode,
  type SymbolNode,
} from "mathjs"
import type { Complex, ComplexColorSpace, ComplexFunctionMeta } from "./complexTypes"

export type ComplexEvaluator = (z: Complex) => Complex

export interface CompiledComplexExpression {
  ok: boolean
  expression: string
  evaluator: ComplexEvaluator | null
  wgslExpr: string
  glslExpr: string
  tex: string
  meta: ComplexFunctionMeta
  error: string | null
}

// ============================================================================
// Overflow-Safe CPU Complex Arithmetic (principal branch arg ∈ (-π, π])
// ============================================================================

export function cMake(re: number, im = 0): Complex {
  return { re, im }
}

export function cIsFinite(z: Complex): boolean {
  return Number.isFinite(z.re) && Number.isFinite(z.im)
}

export function cAbs(z: Complex): number {
  const ax = Math.abs(z.re)
  const ay = Math.abs(z.im)
  const m = Math.max(ax, ay)
  if (!Number.isFinite(m)) return Number.POSITIVE_INFINITY
  if (m === 0) return 0
  const rx = ax / m
  const ry = ay / m
  return m * Math.sqrt(rx * rx + ry * ry)
}

export function cArg(z: Complex): number {
  if (!cIsFinite(z)) return Number.NaN
  return Math.atan2(z.im, z.re)
}

export function cAdd(a: Complex, b: Complex): Complex {
  return { re: a.re + b.re, im: a.im + b.im }
}

export function cSub(a: Complex, b: Complex): Complex {
  return { re: a.re - b.re, im: a.im - b.im }
}

export function cNeg(z: Complex): Complex {
  return { re: -z.re, im: -z.im }
}

export function cMul(a: Complex, b: Complex): Complex {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  }
}

export function cDiv(a: Complex, b: Complex): Complex {
  const br = Math.abs(b.re)
  const bi = Math.abs(b.im)
  if (br === 0 && bi === 0) return { re: Number.NaN, im: Number.NaN }
  if (!Number.isFinite(br) || !Number.isFinite(bi)) {
    return cIsFinite(a) ? { re: 0, im: 0 } : { re: Number.NaN, im: Number.NaN }
  }
  // Smith's algorithm avoids intermediate overflow/underflow
  if (br >= bi) {
    const r = b.im / b.re
    const den = b.re + b.im * r
    return {
      re: (a.re + a.im * r) / den,
      im: (a.im - a.re * r) / den,
    }
  }
  const r = b.re / b.im
  const den = b.im + b.re * r
  return {
    re: (a.re * r + a.im) / den,
    im: (a.im * r - a.re) / den,
  }
}

export function cConj(z: Complex): Complex {
  return { re: z.re, im: -z.im }
}

export function cReciprocal(z: Complex): Complex {
  return cDiv({ re: 1, im: 0 }, z)
}

export function cSquare(z: Complex): Complex {
  return { re: z.re * z.re - z.im * z.im, im: 2 * z.re * z.im }
}

export function cExp(z: Complex): Complex {
  if (!cIsFinite(z)) return { re: Number.NaN, im: Number.NaN }
  if (z.re > 709) return { re: Number.POSITIVE_INFINITY, im: Number.POSITIVE_INFINITY }
  if (z.re < -745) return { re: 0, im: 0 }
  const e = Math.exp(z.re)
  return { re: e * Math.cos(z.im), im: e * Math.sin(z.im) }
}

export function cLog(z: Complex): Complex {
  const r = cAbs(z)
  if (!Number.isFinite(r) || r === 0) {
    return { re: r === 0 ? Number.NEGATIVE_INFINITY : Number.NaN, im: Number.NaN }
  }
  return { re: Math.log(r), im: Math.atan2(z.im, z.re) }
}

export function cSqrt(z: Complex): Complex {
  if (!cIsFinite(z)) return { re: Number.NaN, im: Number.NaN }
  const r = cAbs(z)
  if (r === 0) return { re: 0, im: 0 }
  if (z.re >= 0) {
    const t = Math.sqrt(0.5 * (r + z.re))
    return { re: t, im: (0.5 * z.im) / t }
  }
  const t = Math.sqrt(0.5 * (r - z.re))
  return { re: Math.abs(0.5 * z.im) / t, im: z.im < 0 ? -t : t }
}

export function cPow(a: Complex, b: Complex): Complex {
  if (!cIsFinite(a) || !cIsFinite(b)) return { re: Number.NaN, im: Number.NaN }
  // Fast exact integer power for real integer exponents (avoids branch noise)
  if (Math.abs(b.im) === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 32) {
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
  const ar = cAbs(a)
  if (ar === 0) {
    if (b.re > 0) return { re: 0, im: 0 }
    return { re: Number.NaN, im: Number.NaN }
  }
  return cExp(cMul(cLog(a), b))
}

export function cNthRoot(z: Complex, n: Complex): Complex {
  return cPow(z, cReciprocal(n))
}

export function cSin(z: Complex): Complex {
  const cy = Math.cosh(z.im)
  const sy = Math.sinh(z.im)
  return { re: Math.sin(z.re) * cy, im: Math.cos(z.re) * sy }
}

export function cCos(z: Complex): Complex {
  const cy = Math.cosh(z.im)
  const sy = Math.sinh(z.im)
  return { re: Math.cos(z.re) * cy, im: -Math.sin(z.re) * sy }
}

export function cTan(z: Complex): Complex {
  return cDiv(cSin(z), cCos(z))
}

export function cSec(z: Complex): Complex {
  return cReciprocal(cCos(z))
}

export function cCsc(z: Complex): Complex {
  return cReciprocal(cSin(z))
}

export function cCot(z: Complex): Complex {
  return cDiv(cCos(z), cSin(z))
}

export function cSinh(z: Complex): Complex {
  return { re: Math.sinh(z.re) * Math.cos(z.im), im: Math.cosh(z.re) * Math.sin(z.im) }
}

export function cCosh(z: Complex): Complex {
  return { re: Math.cosh(z.re) * Math.cos(z.im), im: Math.sinh(z.re) * Math.sin(z.im) }
}

export function cTanh(z: Complex): Complex {
  return cDiv(cSinh(z), cCosh(z))
}

export function cSech(z: Complex): Complex {
  return cReciprocal(cCosh(z))
}

export function cCsch(z: Complex): Complex {
  return cReciprocal(cSinh(z))
}

export function cCoth(z: Complex): Complex {
  return cDiv(cCosh(z), cSinh(z))
}

const I_UNIT: Complex = { re: 0, im: 1 }

export function cAsin(z: Complex): Complex {
  // -i * log(i*z + sqrt(1 - z^2))
  const s = cSqrt(cSub({ re: 1, im: 0 }, cSquare(z)))
  const w = cLog(cAdd(cMul(I_UNIT, z), s))
  return { re: w.im, im: -w.re }
}

export function cAcos(z: Complex): Complex {
  const s = cAsin(z)
  return { re: Math.PI * 0.5 - s.re, im: -s.im }
}

export function cAtan(z: Complex): Complex {
  // (i/2) * (log(1 - i*z) - log(1 + i*z))
  const iz = cMul(I_UNIT, z)
  const diff = cSub(
    cLog(cSub({ re: 1, im: 0 }, iz)),
    cLog(cAdd({ re: 1, im: 0 }, iz)),
  )
  return { re: -0.5 * diff.im, im: 0.5 * diff.re }
}

export function cAsinh(z: Complex): Complex {
  return cLog(cAdd(z, cSqrt(cAdd(cSquare(z), { re: 1, im: 0 }))))
}

export function cAcosh(z: Complex): Complex {
  const p = cSqrt(cAdd(z, { re: 1, im: 0 }))
  const m = cSqrt(cSub(z, { re: 1, im: 0 }))
  return cLog(cAdd(z, cMul(p, m)))
}

export function cAtanh(z: Complex): Complex {
  const num = cLog(cAdd({ re: 1, im: 0 }, z))
  const den = cLog(cSub({ re: 1, im: 0 }, z))
  const d = cSub(num, den)
  return { re: 0.5 * d.re, im: 0.5 * d.im }
}

// ============================================================================
// AST Validation & Dual Codegen (CPU closure + WGSL + GLSL)
// ============================================================================

const CONSTANTS: Record<string, Complex> = {
  i: { re: 0, im: 1 },
  I: { re: 0, im: 1 },
  pi: { re: Math.PI, im: 0 },
  PI: { re: Math.PI, im: 0 },
  e: { re: Math.E, im: 0 },
  E: { re: Math.E, im: 0 },
  tau: { re: Math.PI * 2, im: 0 },
  phi: { re: (1 + Math.sqrt(5)) * 0.5, im: 0 },
}

interface UnaryDef {
  gpu: string
  cpu: (a: Complex) => Complex
  nonHolo?: boolean
  branch?: string
}

interface BinaryDef {
  gpu: string
  cpu: (a: Complex, b: Complex) => Complex
  branch?: string
}

const UNARY_FUNCTIONS: Record<string, UnaryDef> = {
  exp: { gpu: "c_exp", cpu: cExp },
  log: { gpu: "c_log", cpu: cLog, branch: "log (principal cut (−∞, 0])" },
  ln: { gpu: "c_log", cpu: cLog, branch: "ln (principal cut (−∞, 0])" },
  log2: {
    gpu: "c_log2",
    cpu: (z) => cDiv(cLog(z), { re: Math.LN2, im: 0 }),
    branch: "log₂ (principal cut (−∞, 0])",
  },
  log10: {
    gpu: "c_log10",
    cpu: (z) => cDiv(cLog(z), { re: Math.LN10, im: 0 }),
    branch: "log₁₀ (principal cut (−∞, 0])",
  },
  sqrt: { gpu: "c_sqrt", cpu: cSqrt, branch: "sqrt (principal cut (−∞, 0])" },
  sin: { gpu: "c_sin", cpu: cSin },
  cos: { gpu: "c_cos", cpu: cCos },
  tan: { gpu: "c_tan", cpu: cTan },
  sec: { gpu: "c_sec", cpu: cSec },
  csc: { gpu: "c_csc", cpu: cCsc },
  cot: { gpu: "c_cot", cpu: cCot },
  sinh: { gpu: "c_sinh", cpu: cSinh },
  cosh: { gpu: "c_cosh", cpu: cCosh },
  tanh: { gpu: "c_tanh", cpu: cTanh },
  sech: { gpu: "c_sech", cpu: cSech },
  csch: { gpu: "c_csch", cpu: cCsch },
  coth: { gpu: "c_coth", cpu: cCoth },
  asin: { gpu: "c_asin", cpu: cAsin, branch: "asin branch cuts" },
  acos: { gpu: "c_acos", cpu: cAcos, branch: "acos branch cuts" },
  atan: { gpu: "c_atan", cpu: cAtan, branch: "atan branch cuts" },
  asinh: { gpu: "c_asinh", cpu: cAsinh, branch: "asinh branch cuts" },
  acosh: { gpu: "c_acosh", cpu: cAcosh, branch: "acosh branch cuts" },
  atanh: { gpu: "c_atanh", cpu: cAtanh, branch: "atanh branch cuts" },
  conj: { gpu: "c_conj", cpu: cConj, nonHolo: true },
  abs: { gpu: "c_abs", cpu: (z) => ({ re: cAbs(z), im: 0 }), nonHolo: true },
  arg: {
    gpu: "c_arg",
    cpu: (z) => ({ re: cArg(z), im: 0 }),
    nonHolo: true,
    branch: "arg discontinuity along (−∞, 0]",
  },
  re: { gpu: "c_re", cpu: (z) => ({ re: z.re, im: 0 }), nonHolo: true },
  Re: { gpu: "c_re", cpu: (z) => ({ re: z.re, im: 0 }), nonHolo: true },
  im: { gpu: "c_im", cpu: (z) => ({ re: z.im, im: 0 }), nonHolo: true },
  Im: { gpu: "c_im", cpu: (z) => ({ re: z.im, im: 0 }), nonHolo: true },
  square: { gpu: "c_square", cpu: cSquare },
  reciprocal: { gpu: "c_recip", cpu: cReciprocal },
}

const BINARY_FUNCTIONS: Record<string, BinaryDef> = {
  pow: { gpu: "c_pow", cpu: cPow, branch: "pow (non-integer exponent branch)" },
  nthRoot: { gpu: "c_nthRoot", cpu: cNthRoot, branch: "nthRoot branch cut" },
}

function fmtFloat(n: number): string {
  if (!Number.isFinite(n)) return "0.0"
  const s = n.toString()
  if (s.includes(".") || s.includes("e") || s.includes("E")) return s
  return `${s}.0`
}

function isIntegerLiteralNode(node: MathNode): number | null {
  if (node.type === "ConstantNode") {
    const v = Number((node as ConstantNode).value)
    if (Number.isInteger(v) && Math.abs(v) <= 16) return v
  }
  if (
    node.type === "OperatorNode" &&
    (node as OperatorNode).fn === "unaryMinus" &&
    (node as OperatorNode).args.length === 1
  ) {
    const inner = isIntegerLiteralNode((node as OperatorNode).args[0])
    if (inner !== null) return -inner
  }
  return null
}

function emptyMeta(): ComplexFunctionMeta {
  return {
    usesNonHolomorphic: false,
    nonHolomorphicOps: [],
    branchSources: [],
    hasDivision: false,
  }
}

export function compileComplexExpression(
  expression: string,
  paramValues?: Record<string, number>,
): CompiledComplexExpression {
  const trimmed = expression.trim()
  const baseMeta = emptyMeta()
  if (!trimmed) {
    return {
      ok: false,
      expression: trimmed,
      evaluator: null,
      wgslExpr: "",
      glslExpr: "",
      tex: "",
      meta: baseMeta,
      error: "Expression is required",
    }
  }

  let ast: MathNode
  try {
    ast = parse(trimmed)
  } catch (err) {
    return {
      ok: false,
      expression: trimmed,
      evaluator: null,
      wgslExpr: "",
      glslExpr: "",
      tex: "",
      meta: baseMeta,
      error: err instanceof Error ? err.message : "Invalid expression syntax",
    }
  }

  const nonHoloSet = new Set<string>()
  const branchSet = new Set<string>()
  let hasDivision = false

  type BuiltNode = {
    wgsl: string
    glsl: string
    evalFn: (z: Complex) => Complex
  }

  const compileNode = (node: MathNode): BuiltNode => {
    switch (node.type) {
      case "ParenthesisNode":
        return compileNode((node as ParenthesisNode).content)

      case "ConstantNode": {
        const val = Number((node as ConstantNode).value)
        if (!Number.isFinite(val)) {
          throw new Error("Unsupported non-numeric literal")
        }
        const f = fmtFloat(val)
        return {
          wgsl: `vec2f(${f}, 0.0)`,
          glsl: `vec2(${f}, 0.0)`,
          evalFn: () => ({ re: val, im: 0 }),
        }
      }

      case "SymbolNode": {
        const name = (node as SymbolNode).name
        if (name === "z") {
          return {
            wgsl: "z",
            glsl: "z",
            evalFn: (z) => z,
          }
        }
        if (name === "x") {
          nonHoloSet.add("x")
          return {
            wgsl: "vec2f(z.x, 0.0)",
            glsl: "vec2(z.x, 0.0)",
            evalFn: (z) => ({ re: z.re, im: 0 }),
          }
        }
        if (name === "y") {
          nonHoloSet.add("y")
          return {
            wgsl: "vec2f(z.y, 0.0)",
            glsl: "vec2(z.y, 0.0)",
            evalFn: (z) => ({ re: z.im, im: 0 }),
          }
        }
        const c = CONSTANTS[name]
        if (c) {
          const re = fmtFloat(c.re)
          const im = fmtFloat(c.im)
          return {
            wgsl: `vec2f(${re}, ${im})`,
            glsl: `vec2(${re}, ${im})`,
            evalFn: () => c,
          }
        }
        if (paramValues && Object.prototype.hasOwnProperty.call(paramValues, name)) {
          const raw = paramValues[name]
          const val = Number.isFinite(raw) ? raw : 0
          const f = fmtFloat(val)
          return {
            wgsl: `vec2f(${f}, 0.0)`,
            glsl: `vec2(${f}, 0.0)`,
            evalFn: () => ({ re: val, im: 0 }),
          }
        }
        throw new Error(`Unknown symbol "${name}" (use z, x, y, i, pi, e, tau, phi)`)
      }

      case "OperatorNode": {
        const opNode = node as OperatorNode
        const args = opNode.args
        if (opNode.fn === "unaryPlus" && args.length === 1) {
          return compileNode(args[0])
        }
        if (opNode.fn === "unaryMinus" && args.length === 1) {
          const a = compileNode(args[0])
          return {
            wgsl: `(-(${a.wgsl}))`,
            glsl: `(-(${a.glsl}))`,
            evalFn: (z) => cNeg(a.evalFn(z)),
          }
        }
        if (args.length !== 2) {
          throw new Error(`Unsupported operator "${opNode.op}"`)
        }
        const a = compileNode(args[0])
        const b = compileNode(args[1])
        switch (opNode.fn) {
          case "add":
            return {
              wgsl: `(${a.wgsl} + ${b.wgsl})`,
              glsl: `(${a.glsl} + ${b.glsl})`,
              evalFn: (z) => cAdd(a.evalFn(z), b.evalFn(z)),
            }
          case "subtract":
            return {
              wgsl: `(${a.wgsl} - ${b.wgsl})`,
              glsl: `(${a.glsl} - ${b.glsl})`,
              evalFn: (z) => cSub(a.evalFn(z), b.evalFn(z)),
            }
          case "multiply":
            return {
              wgsl: `c_mul(${a.wgsl}, ${b.wgsl})`,
              glsl: `c_mul(${a.glsl}, ${b.glsl})`,
              evalFn: (z) => cMul(a.evalFn(z), b.evalFn(z)),
            }
          case "divide":
            hasDivision = true
            return {
              wgsl: `c_div(${a.wgsl}, ${b.wgsl})`,
              glsl: `c_div(${a.glsl}, ${b.glsl})`,
              evalFn: (z) => cDiv(a.evalFn(z), b.evalFn(z)),
            }
          case "pow": {
            const intExp = isIntegerLiteralNode(args[1])
            if (intExp === 2) {
              return {
                wgsl: `c_square(${a.wgsl})`,
                glsl: `c_square(${a.glsl})`,
                evalFn: (z) => cSquare(a.evalFn(z)),
              }
            }
            if (intExp !== null) {
              if (intExp < 0) hasDivision = true
              return {
                wgsl: `c_powi(${a.wgsl}, ${intExp})`,
                glsl: `c_powi(${a.glsl}, ${intExp})`,
                evalFn: (z) => cPow(a.evalFn(z), { re: intExp, im: 0 }),
              }
            }
            branchSet.add("non-integer power branch")
            return {
              wgsl: `c_pow(${a.wgsl}, ${b.wgsl})`,
              glsl: `c_pow(${a.glsl}, ${b.glsl})`,
              evalFn: (z) => cPow(a.evalFn(z), b.evalFn(z)),
            }
          }
          default:
            throw new Error(`Unsupported operator "${opNode.op}"`)
        }
      }

      case "FunctionNode": {
        const fnNode = node as FunctionNode
        const fnName = fnNode.fn.name
        const unary = UNARY_FUNCTIONS[fnName]
        if (unary) {
          if (fnNode.args.length !== 1) {
            throw new Error(`Function "${fnName}" expects 1 argument`)
          }
          if (unary.nonHolo) nonHoloSet.add(fnName)
          if (unary.branch) branchSet.add(unary.branch)
          if (fnName === "reciprocal" || fnName === "tan" || fnName === "sec" || fnName === "csc" || fnName === "cot" || fnName === "tanh" || fnName === "sech" || fnName === "csch" || fnName === "coth") {
            hasDivision = true
          }
          const arg = compileNode(fnNode.args[0])
          return {
            wgsl: `${unary.gpu}(${arg.wgsl})`,
            glsl: `${unary.gpu}(${arg.glsl})`,
            evalFn: (z) => unary.cpu(arg.evalFn(z)),
          }
        }
        const binary = BINARY_FUNCTIONS[fnName]
        if (binary) {
          if (fnNode.args.length !== 2) {
            throw new Error(`Function "${fnName}" expects 2 arguments`)
          }
          if (binary.branch) branchSet.add(binary.branch)
          const a = compileNode(fnNode.args[0])
          const b = compileNode(fnNode.args[1])
          return {
            wgsl: `${binary.gpu}(${a.wgsl}, ${b.wgsl})`,
            glsl: `${binary.gpu}(${a.glsl}, ${b.glsl})`,
            evalFn: (z) => binary.cpu(a.evalFn(z), b.evalFn(z)),
          }
        }
        throw new Error(`Unsupported function "${fnName}"`)
      }

      default:
        throw new Error(`Unsupported syntax (${node.type})`)
    }
  }

  let built: BuiltNode
  try {
    built = compileNode(ast)
  } catch (err) {
    return {
      ok: false,
      expression: trimmed,
      evaluator: null,
      wgslExpr: "",
      glslExpr: "",
      tex: "",
      meta: baseMeta,
      error: err instanceof Error ? err.message : "Unsupported complex expression",
    }
  }

  let tex = trimmed
  try {
    tex = ast.toTex({ parenthesis: "auto" })
  } catch {
    tex = trimmed
  }

  const evaluator: ComplexEvaluator = (z) => {
    try {
      const out = built.evalFn(z)
      if (!Number.isFinite(out.re) || !Number.isFinite(out.im)) {
        return { re: Number.NaN, im: Number.NaN }
      }
      return out
    } catch {
      return { re: Number.NaN, im: Number.NaN }
    }
  }

  return {
    ok: true,
    expression: trimmed,
    evaluator,
    wgslExpr: built.wgsl,
    glslExpr: built.glsl,
    tex,
    meta: {
      usesNonHolomorphic: nonHoloSet.size > 0,
      nonHolomorphicOps: Array.from(nonHoloSet),
      branchSources: Array.from(branchSet),
      hasDivision,
    },
    error: null,
  }
}

// ============================================================================
// Derivatives & Cauchy-Riemann Evaluation (CPU)
// ============================================================================

export interface CauchyRiemannCheck {
  finite: boolean
  derivative: Complex | null
  ux: number
  uy: number
  vx: number
  vy: number
  residual: number
  conformal: boolean
  status: "conformal" | "critical" | "non-holomorphic" | "uncertain"
}

export function evalComplexDerivative(
  fn: ComplexEvaluator,
  z: Complex,
  step?: number,
): Complex {
  const h = step ?? Math.max(1e-6, Math.min(1e-3, 1e-5 * (1 + cAbs(z))))
  const fp = fn({ re: z.re + h, im: z.im })
  const fm = fn({ re: z.re - h, im: z.im })
  if (!cIsFinite(fp) || !cIsFinite(fm)) return { re: Number.NaN, im: Number.NaN }
  const inv = 0.5 / h
  return { re: (fp.re - fm.re) * inv, im: (fp.im - fm.im) * inv }
}

export function evaluateCauchyRiemann(
  fn: ComplexEvaluator,
  z: Complex,
  derivThreshold = 0.08,
  crTolerance = 0.05,
): CauchyRiemannCheck {
  const h = Math.max(1e-5, Math.min(1e-3, 1e-4 * (1 + cAbs(z))))
  const fxp = fn({ re: z.re + h, im: z.im })
  const fxm = fn({ re: z.re - h, im: z.im })
  const fyp = fn({ re: z.re, im: z.im + h })
  const fym = fn({ re: z.re, im: z.im - h })

  if (!cIsFinite(fxp) || !cIsFinite(fxm) || !cIsFinite(fyp) || !cIsFinite(fym)) {
    return {
      finite: false,
      derivative: null,
      ux: Number.NaN,
      uy: Number.NaN,
      vx: Number.NaN,
      vy: Number.NaN,
      residual: Number.NaN,
      conformal: false,
      status: "uncertain",
    }
  }

  const inv = 0.5 / h
  const ux = (fxp.re - fxm.re) * inv
  const vx = (fxp.im - fxm.im) * inv
  const uy = (fyp.re - fym.re) * inv
  const vy = (fyp.im - fym.im) * inv

  const jacNorm = Math.max(1, Math.hypot(ux, vx, uy, vy))
  const residual = Math.hypot(ux - vy, uy + vx) / jacNorm
  const derivative = { re: 0.5 * (ux + vy), im: 0.5 * (vx - uy) }
  const dMag = cAbs(derivative)

  if (!Number.isFinite(residual) || !Number.isFinite(dMag)) {
    return {
      finite: false,
      derivative: null,
      ux,
      uy,
      vx,
      vy,
      residual,
      conformal: false,
      status: "uncertain",
    }
  }

  if (residual > crTolerance) {
    return {
      finite: true,
      derivative,
      ux,
      uy,
      vx,
      vy,
      residual,
      conformal: false,
      status: "non-holomorphic",
    }
  }

  if (dMag < derivThreshold) {
    return {
      finite: true,
      derivative,
      ux,
      uy,
      vx,
      vy,
      residual,
      conformal: false,
      status: "critical",
    }
  }

  return {
    finite: true,
    derivative,
    ux,
    uy,
    vx,
    vy,
    residual,
    conformal: true,
    status: "conformal",
  }
}

// ============================================================================
// Formatting & Color Conversion Helpers (CPU reference + hue legend)
// ============================================================================

export function formatRealFixed(val: number, precision = 4): string {
  if (!Number.isFinite(val)) return Number.isNaN(val) ? "undef" : val > 0 ? "+∞" : "−∞"
  if (Math.abs(val) < Math.pow(10, -(precision + 2))) return (0).toFixed(precision)
  if (Math.abs(val) >= 1e5 || (Math.abs(val) > 0 && Math.abs(val) < 1e-4)) {
    return val.toExponential(Math.max(1, precision - 1))
  }
  return val.toFixed(precision)
}

export function formatComplexRect(z: Complex, precision = 4): string {
  if (!cIsFinite(z)) return "undefined"
  const r = Math.abs(z.re) < Math.pow(10, -(precision + 2)) ? 0 : z.re
  const im = Math.abs(z.im) < Math.pow(10, -(precision + 2)) ? 0 : z.im
  const sign = im < 0 ? " − " : " + "
  return `${formatRealFixed(r, precision)}${sign}${formatRealFixed(Math.abs(im), precision)}i`
}

export function formatComplexAngle(rad: number, unit: "rad" | "deg", precision = 3): string {
  if (!Number.isFinite(rad)) return "undef"
  if (unit === "deg") {
    return `${((rad * 180) / Math.PI).toFixed(Math.max(1, precision - 1))}°`
  }
  return `${rad.toFixed(precision)} rad`
}

export function formatComplexPolar(
  z: Complex,
  unit: "rad" | "deg",
  precision = 4,
): string {
  if (!cIsFinite(z)) return "undefined"
  const r = cAbs(z)
  const theta = cArg(z)
  if (r === 0) return `${formatRealFixed(0, precision)} ∠ undef`
  if (unit === "deg") {
    return `${formatRealFixed(r, precision)} ∠ ${((theta * 180) / Math.PI).toFixed(Math.max(1, precision - 1))}°`
  }
  return `${formatRealFixed(r, precision)} · e^(${theta.toFixed(Math.max(2, precision - 1))}i)`
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

function linearToSrgb(x: number): number {
  const c = clamp01(x)
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}

function oklabToLinearSrgb(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b
  const l = l_ * l_ * l_
  const m = m_ * m_ * m_
  const s = s_ * s_ * s_
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

/** Gamut-mapped OKLCH to sRGB in [0, 1]^3 via binary chroma bisection. */
export function oklchToSrgb(L: number, C: number, hRad: number): [number, number, number] {
  const cosH = Math.cos(hRad)
  const sinH = Math.sin(hRad)
  let rgb = oklabToLinearSrgb(L, C * cosH, C * sinH)
  if (rgb[0] >= 0 && rgb[0] <= 1 && rgb[1] >= 0 && rgb[1] <= 1 && rgb[2] >= 0 && rgb[2] <= 1) {
    return [linearToSrgb(rgb[0]), linearToSrgb(rgb[1]), linearToSrgb(rgb[2])]
  }
  let lo = 0
  let hi = C
  for (let i = 0; i < 10; i++) {
    const mid = 0.5 * (lo + hi)
    const test = oklabToLinearSrgb(L, mid * cosH, mid * sinH)
    if (test[0] >= 0 && test[0] <= 1 && test[1] >= 0 && test[1] <= 1 && test[2] >= 0 && test[2] <= 1) {
      lo = mid
      rgb = test
    } else {
      hi = mid
    }
  }
  rgb = oklabToLinearSrgb(L, lo * cosH, lo * sinH)
  return [linearToSrgb(rgb[0]), linearToSrgb(rgb[1]), linearToSrgb(rgb[2])]
}

export function hslToSrgb(h: number, s: number, l: number): [number, number, number] {
  const hh = ((h % 1) + 1) % 1
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hh * 6) % 2) - 1))
  const m = l - c * 0.5
  let r = 0
  let g = 0
  let b = 0
  const sector = Math.floor(hh * 6)
  if (sector === 0) [r, g, b] = [c, x, 0]
  else if (sector === 1) [r, g, b] = [x, c, 0]
  else if (sector === 2) [r, g, b] = [0, c, x]
  else if (sector === 3) [r, g, b] = [0, x, c]
  else if (sector === 4) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  return [clamp01(r + m), clamp01(g + m), clamp01(b + m)]
}

export function hsvToSrgb(h: number, s: number, v: number): [number, number, number] {
  const hh = ((h % 1) + 1) % 1
  const c = v * s
  const x = c * (1 - Math.abs(((hh * 6) % 2) - 1))
  const m = v - c
  let r = 0
  let g = 0
  let b = 0
  const sector = Math.floor(hh * 6)
  if (sector === 0) [r, g, b] = [c, x, 0]
  else if (sector === 1) [r, g, b] = [x, c, 0]
  else if (sector === 2) [r, g, b] = [0, c, x]
  else if (sector === 3) [r, g, b] = [0, x, c]
  else if (sector === 4) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  return [clamp01(r + m), clamp01(g + m), clamp01(b + m)]
}

export function buildHueLegendGradientCss(
  colorSpace: ComplexColorSpace,
  hueRotationDeg: number,
  invertHue: boolean,
  oklchLightness = 0.72,
  oklchChroma = 0.145,
): string {
  const stops: string[] = []
  const count = 24
  for (let i = 0; i <= count; i++) {
    const t = i / count
    // Map arg from -π to +π
    const rawH = invertHue ? 1 - t : t
    const h = (((rawH - 0.5 + hueRotationDeg / 360) % 1) + 1) % 1
    let rgb: [number, number, number]
    if (colorSpace === "oklch") {
      rgb = oklchToSrgb(oklchLightness, oklchChroma, h * Math.PI * 2)
    } else if (colorSpace === "hsl") {
      rgb = hslToSrgb(h, 0.85, 0.56)
    } else {
      rgb = hsvToSrgb(h, 0.88, 0.94)
    }
    const r = Math.round(rgb[0] * 255)
    const g = Math.round(rgb[1] * 255)
    const b = Math.round(rgb[2] * 255)
    stops.push(`rgb(${r},${g},${b}) ${(t * 100).toFixed(1)}%`)
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`
}
