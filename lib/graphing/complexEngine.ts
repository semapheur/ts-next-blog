import {
  parse,
  type ConstantNode,
  type FunctionNode,
  type MathNode,
  type OperatorNode,
  type ParenthesisNode,
  type SymbolNode,
} from "mathjs";
import type {
  Complex,
  ComplexColorSpace,
  ComplexFunctionMeta,
} from "./complexTypes";

export type ComplexEvaluator = (z: Complex) => Complex;

export interface CompiledComplexExpression {
  ok: boolean;
  expression: string;
  evaluator: ComplexEvaluator | null;
  wgslExpr: string;
  glslExpr: string;
  tex: string;
  meta: ComplexFunctionMeta;
  error: string | null;
}

// ============================================================================
// Overflow-Safe CPU Complex Arithmetic (principal branch arg ∈ (-π, π])
// ============================================================================

export function cMake(re: number, im = 0): Complex {
  return { re, im };
}

export function cIsFinite(z: Complex): boolean {
  return Number.isFinite(z.re) && Number.isFinite(z.im);
}

export function cAbs(z: Complex): number {
  const ax = Math.abs(z.re);
  const ay = Math.abs(z.im);
  const m = Math.max(ax, ay);
  if (!Number.isFinite(m)) return Number.POSITIVE_INFINITY;
  if (m === 0) return 0;
  const rx = ax / m;
  const ry = ay / m;
  return m * Math.sqrt(rx * rx + ry * ry);
}

export function cArg(z: Complex): number {
  if (!cIsFinite(z)) return Number.NaN;
  return Math.atan2(z.im, z.re);
}

export function cAdd(a: Complex, b: Complex): Complex {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cSub(a: Complex, b: Complex): Complex {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cNeg(z: Complex): Complex {
  return { re: -z.re, im: -z.im };
}

export function cMul(a: Complex, b: Complex): Complex {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

export function cDiv(a: Complex, b: Complex): Complex {
  const br = Math.abs(b.re);
  const bi = Math.abs(b.im);
  if (br === 0 && bi === 0) return { re: Number.NaN, im: Number.NaN };
  if (!Number.isFinite(br) || !Number.isFinite(bi)) {
    return cIsFinite(a) ? { re: 0, im: 0 } : { re: Number.NaN, im: Number.NaN };
  }
  // Smith's algorithm avoids intermediate overflow/underflow
  if (br >= bi) {
    const r = b.im / b.re;
    const den = b.re + b.im * r;
    return {
      re: (a.re + a.im * r) / den,
      im: (a.im - a.re * r) / den,
    };
  }
  const r = b.re / b.im;
  const den = b.im + b.re * r;
  return {
    re: (a.re * r + a.im) / den,
    im: (a.im * r - a.re) / den,
  };
}

export function cConj(z: Complex): Complex {
  return { re: z.re, im: -z.im };
}

export function cReciprocal(z: Complex): Complex {
  return cDiv({ re: 1, im: 0 }, z);
}

export function cSquare(z: Complex): Complex {
  return { re: z.re * z.re - z.im * z.im, im: 2 * z.re * z.im };
}

export function cExp(z: Complex): Complex {
  if (!cIsFinite(z)) return { re: Number.NaN, im: Number.NaN };
  if (z.re > 709)
    return { re: Number.POSITIVE_INFINITY, im: Number.POSITIVE_INFINITY };
  if (z.re < -745) return { re: 0, im: 0 };
  const e = Math.exp(z.re);
  return { re: e * Math.cos(z.im), im: e * Math.sin(z.im) };
}

export function cLog(z: Complex): Complex {
  const r = cAbs(z);
  if (!Number.isFinite(r) || r === 0) {
    return {
      re: r === 0 ? Number.NEGATIVE_INFINITY : Number.NaN,
      im: Number.NaN,
    };
  }
  return { re: Math.log(r), im: Math.atan2(z.im, z.re) };
}

export function cSqrt(z: Complex): Complex {
  if (!cIsFinite(z)) return { re: Number.NaN, im: Number.NaN };
  const r = cAbs(z);
  if (r === 0) return { re: 0, im: 0 };
  if (z.re >= 0) {
    const t = Math.sqrt(0.5 * (r + z.re));
    return { re: t, im: (0.5 * z.im) / t };
  }
  const t = Math.sqrt(0.5 * (r - z.re));
  return { re: Math.abs(0.5 * z.im) / t, im: z.im < 0 ? -t : t };
}

export function cPow(a: Complex, b: Complex): Complex {
  if (!cIsFinite(a) || !cIsFinite(b)) return { re: Number.NaN, im: Number.NaN };
  // Fast exact integer power for real integer exponents (avoids branch noise)
  if (Math.abs(b.im) === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 32) {
    let n = b.re;
    if (n === 0) return { re: 1, im: 0 };
    let base = a;
    if (n < 0) {
      base = cReciprocal(a);
      n = -n;
    }
    let acc: Complex = { re: 1, im: 0 };
    while (n > 0) {
      if ((n & 1) === 1) acc = cMul(acc, base);
      n >>= 1;
      if (n > 0) base = cSquare(base);
    }
    return acc;
  }
  const ar = cAbs(a);
  if (ar === 0) {
    if (b.re > 0) return { re: 0, im: 0 };
    return { re: Number.NaN, im: Number.NaN };
  }
  return cExp(cMul(cLog(a), b));
}

export function cNthRoot(z: Complex, n: Complex): Complex {
  return cPow(z, cReciprocal(n));
}

export function cSin(z: Complex): Complex {
  const cy = Math.cosh(z.im);
  const sy = Math.sinh(z.im);
  return { re: Math.sin(z.re) * cy, im: Math.cos(z.re) * sy };
}

export function cCos(z: Complex): Complex {
  const cy = Math.cosh(z.im);
  const sy = Math.sinh(z.im);
  return { re: Math.cos(z.re) * cy, im: -Math.sin(z.re) * sy };
}

export function cTan(z: Complex): Complex {
  return cDiv(cSin(z), cCos(z));
}

export function cSec(z: Complex): Complex {
  return cReciprocal(cCos(z));
}

export function cCsc(z: Complex): Complex {
  return cReciprocal(cSin(z));
}

export function cCot(z: Complex): Complex {
  return cDiv(cCos(z), cSin(z));
}

export function cSinh(z: Complex): Complex {
  return {
    re: Math.sinh(z.re) * Math.cos(z.im),
    im: Math.cosh(z.re) * Math.sin(z.im),
  };
}

export function cCosh(z: Complex): Complex {
  return {
    re: Math.cosh(z.re) * Math.cos(z.im),
    im: Math.sinh(z.re) * Math.sin(z.im),
  };
}

export function cTanh(z: Complex): Complex {
  return cDiv(cSinh(z), cCosh(z));
}

export function cSech(z: Complex): Complex {
  return cReciprocal(cCosh(z));
}

export function cCsch(z: Complex): Complex {
  return cReciprocal(cSinh(z));
}

export function cCoth(z: Complex): Complex {
  return cDiv(cCosh(z), cSinh(z));
}

const I_UNIT: Complex = { re: 0, im: 1 };

export function cAsin(z: Complex): Complex {
  // -i * log(i*z + sqrt(1 - z^2))
  const s = cSqrt(cSub({ re: 1, im: 0 }, cSquare(z)));
  const w = cLog(cAdd(cMul(I_UNIT, z), s));
  return { re: w.im, im: -w.re };
}

export function cAcos(z: Complex): Complex {
  const s = cAsin(z);
  return { re: Math.PI * 0.5 - s.re, im: -s.im };
}

export function cAtan(z: Complex): Complex {
  // (i/2) * (log(1 - i*z) - log(1 + i*z))
  const iz = cMul(I_UNIT, z);
  const diff = cSub(
    cLog(cSub({ re: 1, im: 0 }, iz)),
    cLog(cAdd({ re: 1, im: 0 }, iz)),
  );
  return { re: -0.5 * diff.im, im: 0.5 * diff.re };
}

export function cAsinh(z: Complex): Complex {
  return cLog(cAdd(z, cSqrt(cAdd(cSquare(z), { re: 1, im: 0 }))));
}

export function cAcosh(z: Complex): Complex {
  const p = cSqrt(cAdd(z, { re: 1, im: 0 }));
  const m = cSqrt(cSub(z, { re: 1, im: 0 }));
  return cLog(cAdd(z, cMul(p, m)));
}

export function cAtanh(z: Complex): Complex {
  const num = cLog(cAdd({ re: 1, im: 0 }, z));
  const den = cLog(cSub({ re: 1, im: 0 }, z));
  const d = cSub(num, den);
  return { re: 0.5 * d.re, im: 0.5 * d.im };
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
};

interface UnaryDef {
  gpu: string;
  cpu: (a: Complex) => Complex;
  nonHolo?: boolean;
  branch?: string;
}

interface BinaryDef {
  gpu: string;
  cpu: (a: Complex, b: Complex) => Complex;
  branch?: string;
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
};

const BINARY_FUNCTIONS: Record<string, BinaryDef> = {
  pow: { gpu: "c_pow", cpu: cPow, branch: "pow (non-integer exponent branch)" },
  nthRoot: { gpu: "c_nthRoot", cpu: cNthRoot, branch: "nthRoot branch cut" },
};

function fmtFloat(n: number): string {
  if (!Number.isFinite(n)) return "0.0";
  const s = n.toString();
  if (s.includes(".") || s.includes("e") || s.includes("E")) return s;
  return `${s}.0`;
}

function isIntegerLiteralNode(node: MathNode): number | null {
  if (node.type === "ConstantNode") {
    const v = Number((node as ConstantNode).value);
    if (Number.isInteger(v) && Math.abs(v) <= 16) return v;
  }
  if (
    node.type === "OperatorNode" &&
    (node as OperatorNode).fn === "unaryMinus" &&
    (node as OperatorNode).args.length === 1
  ) {
    const inner = isIntegerLiteralNode((node as OperatorNode).args[0]);
    if (inner !== null) return -inner;
  }
  return null;
}

export interface ComplexFractalSymbolContext {
  c: Complex;
  p: Complex;
  a: Complex;
  z_prev: Complex;
}

export type ComplexFractalStepEvaluator = (
  z: Complex,
  ctx: ComplexFractalSymbolContext,
) => Complex;

export type ComplexFractalFastStepEvaluator = (
  zRe: number,
  zIm: number,
  cRe: number,
  cIm: number,
  pRe: number,
  pIm: number,
  aRe: number,
  aIm: number,
  zpRe: number,
  zpIm: number,
  out: Float64Array,
) => void;

export interface CompiledComplexFractalExpression {
  ok: boolean;
  expression: string;
  evaluator: ComplexFractalStepEvaluator | null;
  fastEvaluator: ComplexFractalFastStepEvaluator | null;
  wgslExpr: string;
  glslExpr: string;
  tex: string;
  usesPrevState: boolean;
  usesPixelParamC: boolean;
  meta: ComplexFunctionMeta;
  error: string | null;
}

const OP_Z = 0;
const OP_C = 1;
const OP_P = 2;
const OP_A = 3;
const OP_ZPREV = 4;
const OP_X = 5;
const OP_Y = 6;
const OP_CONST = 7;
const OP_NEG = 8;
const OP_ADD = 9;
const OP_SUB = 10;
const OP_MUL = 11;
const OP_DIV = 12;
const OP_SQUARE = 13;
const OP_POWI = 14;
const OP_POW = 15;
const OP_RECIP = 16;
const OP_NTHROOT = 17;
const OP_EXP = 18;
const OP_LOG = 19;
const OP_LOG2 = 20;
const OP_LOG10 = 21;
const OP_SQRT = 22;
const OP_SIN = 23;
const OP_COS = 24;
const OP_TAN = 25;
const OP_SEC = 26;
const OP_CSC = 27;
const OP_COT = 28;
const OP_SINH = 29;
const OP_COSH = 30;
const OP_TANH = 31;
const OP_SECH = 32;
const OP_CSCH = 33;
const OP_COTH = 34;
const OP_ASIN = 35;
const OP_ACOS = 36;
const OP_ATAN = 37;
const OP_ASINH = 38;
const OP_ACOSH = 39;
const OP_ATANH = 40;
const OP_CONJ = 41;
const OP_ABS = 42;
const OP_ARG = 43;
const OP_RE = 44;
const OP_IM = 45;

const VM_UNARY_OP: Record<string, number> = {
  exp: OP_EXP,
  log: OP_LOG,
  ln: OP_LOG,
  log2: OP_LOG2,
  log10: OP_LOG10,
  sqrt: OP_SQRT,
  sin: OP_SIN,
  cos: OP_COS,
  tan: OP_TAN,
  sec: OP_SEC,
  csc: OP_CSC,
  cot: OP_COT,
  sinh: OP_SINH,
  cosh: OP_COSH,
  tanh: OP_TANH,
  sech: OP_SECH,
  csch: OP_CSCH,
  coth: OP_COTH,
  asin: OP_ASIN,
  acos: OP_ACOS,
  atan: OP_ATAN,
  asinh: OP_ASINH,
  acosh: OP_ACOSH,
  atanh: OP_ATANH,
  conj: OP_CONJ,
  abs: OP_ABS,
  arg: OP_ARG,
  re: OP_RE,
  Re: OP_RE,
  im: OP_IM,
  Im: OP_IM,
  square: OP_SQUARE,
  reciprocal: OP_RECIP,
};

function scalarAbs(re: number, im: number): number {
  const ax = Math.abs(re);
  const ay = Math.abs(im);
  const m = ax >= ay ? ax : ay;
  if (!Number.isFinite(m)) return Number.POSITIVE_INFINITY;
  if (m === 0) return 0;
  const rx = ax / m;
  const ry = ay / m;
  return m * Math.sqrt(rx * rx + ry * ry);
}

function divInto(
  ar: number,
  ai: number,
  br: number,
  bi: number,
  sRe: Float64Array,
  sIm: Float64Array,
  idx: number,
): void {
  const brA = Math.abs(br);
  const biA = Math.abs(bi);
  if (brA === 0 && biA === 0) {
    sRe[idx] = Number.NaN;
    sIm[idx] = Number.NaN;
    return;
  }
  if (!Number.isFinite(brA) || !Number.isFinite(biA)) {
    if (Number.isFinite(ar) && Number.isFinite(ai)) {
      sRe[idx] = 0;
      sIm[idx] = 0;
    } else {
      sRe[idx] = Number.NaN;
      sIm[idx] = Number.NaN;
    }
    return;
  }
  if (brA >= biA) {
    const r = bi / br;
    const den = br + bi * r;
    sRe[idx] = (ar + ai * r) / den;
    sIm[idx] = (ai - ar * r) / den;
  } else {
    const r = br / bi;
    const den = bi + br * r;
    sRe[idx] = (ar * r + ai) / den;
    sIm[idx] = (ai * r - ar) / den;
  }
}

function sqrtInto(
  re: number,
  im: number,
  sRe: Float64Array,
  sIm: Float64Array,
  idx: number,
): void {
  if (!Number.isFinite(re) || !Number.isFinite(im)) {
    sRe[idx] = Number.NaN;
    sIm[idx] = Number.NaN;
    return;
  }
  const r = scalarAbs(re, im);
  if (r === 0) {
    sRe[idx] = 0;
    sIm[idx] = 0;
    return;
  }
  if (re >= 0) {
    const t = Math.sqrt(0.5 * (r + re));
    sRe[idx] = t;
    sIm[idx] = (0.5 * im) / t;
  } else {
    const t = Math.sqrt(0.5 * (r - re));
    sRe[idx] = Math.abs(0.5 * im) / t;
    sIm[idx] = im < 0 ? -t : t;
  }
}

function powiInto(
  ar: number,
  ai: number,
  nRaw: number,
  sRe: Float64Array,
  sIm: Float64Array,
  idx: number,
): void {
  let n = nRaw;
  if (n === 0) {
    sRe[idx] = 1;
    sIm[idx] = 0;
    return;
  }
  let br = ar;
  let bi = ai;
  if (n < 0) {
    divInto(1, 0, ar, ai, sRe, sIm, idx);
    br = sRe[idx];
    bi = sIm[idx];
    n = -n;
  }
  let accR = 1;
  let accI = 0;
  while (n > 0) {
    if ((n & 1) === 1) {
      const nr = accR * br - accI * bi;
      accI = accR * bi + accI * br;
      accR = nr;
    }
    n >>= 1;
    if (n > 0) {
      const nr = br * br - bi * bi;
      bi = 2 * br * bi;
      br = nr;
    }
  }
  sRe[idx] = accR;
  sIm[idx] = accI;
}

function powInto(
  ar: number,
  ai: number,
  br: number,
  bi: number,
  sRe: Float64Array,
  sIm: Float64Array,
  idx: number,
): void {
  if (
    !Number.isFinite(ar) ||
    !Number.isFinite(ai) ||
    !Number.isFinite(br) ||
    !Number.isFinite(bi)
  ) {
    sRe[idx] = Number.NaN;
    sIm[idx] = Number.NaN;
    return;
  }
  if (bi === 0 && Number.isInteger(br) && Math.abs(br) <= 32) {
    powiInto(ar, ai, br, sRe, sIm, idx);
    return;
  }
  const r = scalarAbs(ar, ai);
  if (r === 0) {
    if (br > 0) {
      sRe[idx] = 0;
      sIm[idx] = 0;
    } else {
      sRe[idx] = Number.NaN;
      sIm[idx] = Number.NaN;
    }
    return;
  }
  const lr = Math.log(r);
  const li = Math.atan2(ai, ar);
  const pr = lr * br - li * bi;
  const pi = lr * bi + li * br;
  if (pr > 709) {
    sRe[idx] = Number.POSITIVE_INFINITY;
    sIm[idx] = Number.POSITIVE_INFINITY;
    return;
  }
  if (pr < -745) {
    sRe[idx] = 0;
    sIm[idx] = 0;
    return;
  }
  const e = Math.exp(pr);
  sRe[idx] = e * Math.cos(pi);
  sIm[idx] = e * Math.sin(pi);
}

function createFastVmEvaluator(
  opsArr: number[],
  constsArr: number[],
): ComplexFractalFastStepEvaluator {
  const ops = new Int32Array(opsArr);
  const consts = new Float64Array(constsArr);
  const opsLen = ops.length;
  const sRe = new Float64Array(128);
  const sIm = new Float64Array(128);

  return (zRe, zIm, cRe, cIm, pRe, pIm, aRe, aIm, zpRe, zpIm, out) => {
    let sp = 0;
    let pc = 0;
    while (pc < opsLen) {
      const op = ops[pc++];
      switch (op) {
        case OP_Z:
          sRe[sp] = zRe;
          sIm[sp++] = zIm;
          break;
        case OP_C:
          sRe[sp] = cRe;
          sIm[sp++] = cIm;
          break;
        case OP_P:
          sRe[sp] = pRe;
          sIm[sp++] = pIm;
          break;
        case OP_A:
          sRe[sp] = aRe;
          sIm[sp++] = aIm;
          break;
        case OP_ZPREV:
          sRe[sp] = zpRe;
          sIm[sp++] = zpIm;
          break;
        case OP_X:
          sRe[sp] = zRe;
          sIm[sp++] = 0;
          break;
        case OP_Y:
          sRe[sp] = zIm;
          sIm[sp++] = 0;
          break;
        case OP_CONST: {
          const ci = ops[pc++] * 2;
          sRe[sp] = consts[ci];
          sIm[sp++] = consts[ci + 1];
          break;
        }
        case OP_NEG:
          sRe[sp - 1] = -sRe[sp - 1];
          sIm[sp - 1] = -sIm[sp - 1];
          break;
        case OP_ADD:
          sp--;
          sRe[sp - 1] += sRe[sp];
          sIm[sp - 1] += sIm[sp];
          break;
        case OP_SUB:
          sp--;
          sRe[sp - 1] -= sRe[sp];
          sIm[sp - 1] -= sIm[sp];
          break;
        case OP_MUL: {
          sp--;
          const ar = sRe[sp - 1];
          const ai = sIm[sp - 1];
          const br = sRe[sp];
          const bi = sIm[sp];
          sRe[sp - 1] = ar * br - ai * bi;
          sIm[sp - 1] = ar * bi + ai * br;
          break;
        }
        case OP_DIV:
          sp--;
          divInto(sRe[sp - 1], sIm[sp - 1], sRe[sp], sIm[sp], sRe, sIm, sp - 1);
          break;
        case OP_SQUARE: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          sRe[sp - 1] = r * r - i * i;
          sIm[sp - 1] = 2 * r * i;
          break;
        }
        case OP_POWI: {
          const exp = ops[pc++];
          powiInto(sRe[sp - 1], sIm[sp - 1], exp, sRe, sIm, sp - 1);
          break;
        }
        case OP_POW:
          sp--;
          powInto(sRe[sp - 1], sIm[sp - 1], sRe[sp], sIm[sp], sRe, sIm, sp - 1);
          break;
        case OP_NTHROOT: {
          sp--;
          divInto(1, 0, sRe[sp], sIm[sp], sRe, sIm, sp);
          powInto(sRe[sp - 1], sIm[sp - 1], sRe[sp], sIm[sp], sRe, sIm, sp - 1);
          break;
        }
        case OP_RECIP:
          divInto(1, 0, sRe[sp - 1], sIm[sp - 1], sRe, sIm, sp - 1);
          break;
        case OP_CONJ:
          sIm[sp - 1] = -sIm[sp - 1];
          break;
        case OP_ABS:
          sRe[sp - 1] = scalarAbs(sRe[sp - 1], sIm[sp - 1]);
          sIm[sp - 1] = 0;
          break;
        case OP_RE:
          sIm[sp - 1] = 0;
          break;
        case OP_IM:
          sRe[sp - 1] = sIm[sp - 1];
          sIm[sp - 1] = 0;
          break;
        case OP_ARG: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          sRe[sp - 1] =
            Number.isFinite(r) && Number.isFinite(i)
              ? Math.atan2(i, r)
              : Number.NaN;
          sIm[sp - 1] = 0;
          break;
        }
        case OP_SQRT:
          sqrtInto(sRe[sp - 1], sIm[sp - 1], sRe, sIm, sp - 1);
          break;
        case OP_EXP: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          if (!Number.isFinite(r) || !Number.isFinite(i)) {
            sRe[sp - 1] = Number.NaN;
            sIm[sp - 1] = Number.NaN;
          } else if (r > 709) {
            sRe[sp - 1] = Number.POSITIVE_INFINITY;
            sIm[sp - 1] = Number.POSITIVE_INFINITY;
          } else if (r < -745) {
            sRe[sp - 1] = 0;
            sIm[sp - 1] = 0;
          } else {
            const e = Math.exp(r);
            sRe[sp - 1] = e * Math.cos(i);
            sIm[sp - 1] = e * Math.sin(i);
          }
          break;
        }
        case OP_LOG:
        case OP_LOG2:
        case OP_LOG10: {
          const r0 = sRe[sp - 1];
          const i0 = sIm[sp - 1];
          const mag = scalarAbs(r0, i0);
          if (!Number.isFinite(mag) || mag === 0) {
            sRe[sp - 1] = mag === 0 ? Number.NEGATIVE_INFINITY : Number.NaN;
            sIm[sp - 1] = Number.NaN;
          } else {
            let lr = Math.log(mag);
            let li = Math.atan2(i0, r0);
            if (op === OP_LOG2) {
              lr /= Math.LN2;
              li /= Math.LN2;
            } else if (op === OP_LOG10) {
              lr /= Math.LN10;
              li /= Math.LN10;
            }
            sRe[sp - 1] = lr;
            sIm[sp - 1] = li;
          }
          break;
        }
        case OP_SIN: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          sRe[sp - 1] = Math.sin(r) * Math.cosh(i);
          sIm[sp - 1] = Math.cos(r) * Math.sinh(i);
          break;
        }
        case OP_COS: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          sRe[sp - 1] = Math.cos(r) * Math.cosh(i);
          sIm[sp - 1] = -Math.sin(r) * Math.sinh(i);
          break;
        }
        case OP_TAN: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          const cy = Math.cosh(i);
          const sy = Math.sinh(i);
          const sr = Math.sin(r);
          const cr = Math.cos(r);
          divInto(sr * cy, cr * sy, cr * cy, -sr * sy, sRe, sIm, sp - 1);
          break;
        }
        case OP_SEC: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          divInto(
            1,
            0,
            Math.cos(r) * Math.cosh(i),
            -Math.sin(r) * Math.sinh(i),
            sRe,
            sIm,
            sp - 1,
          );
          break;
        }
        case OP_CSC: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          divInto(
            1,
            0,
            Math.sin(r) * Math.cosh(i),
            Math.cos(r) * Math.sinh(i),
            sRe,
            sIm,
            sp - 1,
          );
          break;
        }
        case OP_COT: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          const cy = Math.cosh(i);
          const sy = Math.sinh(i);
          const sr = Math.sin(r);
          const cr = Math.cos(r);
          divInto(cr * cy, -sr * sy, sr * cy, cr * sy, sRe, sIm, sp - 1);
          break;
        }
        case OP_SINH: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          sRe[sp - 1] = Math.sinh(r) * Math.cos(i);
          sIm[sp - 1] = Math.cosh(r) * Math.sin(i);
          break;
        }
        case OP_COSH: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          sRe[sp - 1] = Math.cosh(r) * Math.cos(i);
          sIm[sp - 1] = Math.sinh(r) * Math.sin(i);
          break;
        }
        case OP_TANH: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          const sh = Math.sinh(r);
          const ch = Math.cosh(r);
          const ci = Math.cos(i);
          const si = Math.sin(i);
          divInto(sh * ci, ch * si, ch * ci, sh * si, sRe, sIm, sp - 1);
          break;
        }
        case OP_SECH: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          divInto(
            1,
            0,
            Math.cosh(r) * Math.cos(i),
            Math.sinh(r) * Math.sin(i),
            sRe,
            sIm,
            sp - 1,
          );
          break;
        }
        case OP_CSCH: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          divInto(
            1,
            0,
            Math.sinh(r) * Math.cos(i),
            Math.cosh(r) * Math.sin(i),
            sRe,
            sIm,
            sp - 1,
          );
          break;
        }
        case OP_COTH: {
          const r = sRe[sp - 1];
          const i = sIm[sp - 1];
          const sh = Math.sinh(r);
          const ch = Math.cosh(r);
          const ci = Math.cos(i);
          const si = Math.sin(i);
          divInto(ch * ci, sh * si, sh * ci, ch * si, sRe, sIm, sp - 1);
          break;
        }
        case OP_ASIN: {
          const res = cAsin({ re: sRe[sp - 1], im: sIm[sp - 1] });
          sRe[sp - 1] = res.re;
          sIm[sp - 1] = res.im;
          break;
        }
        case OP_ACOS: {
          const res = cAcos({ re: sRe[sp - 1], im: sIm[sp - 1] });
          sRe[sp - 1] = res.re;
          sIm[sp - 1] = res.im;
          break;
        }
        case OP_ATAN: {
          const res = cAtan({ re: sRe[sp - 1], im: sIm[sp - 1] });
          sRe[sp - 1] = res.re;
          sIm[sp - 1] = res.im;
          break;
        }
        case OP_ASINH: {
          const res = cAsinh({ re: sRe[sp - 1], im: sIm[sp - 1] });
          sRe[sp - 1] = res.re;
          sIm[sp - 1] = res.im;
          break;
        }
        case OP_ACOSH: {
          const res = cAcosh({ re: sRe[sp - 1], im: sIm[sp - 1] });
          sRe[sp - 1] = res.re;
          sIm[sp - 1] = res.im;
          break;
        }
        case OP_ATANH: {
          const res = cAtanh({ re: sRe[sp - 1], im: sIm[sp - 1] });
          sRe[sp - 1] = res.re;
          sIm[sp - 1] = res.im;
          break;
        }
      }
    }
    const rr = sRe[0];
    const ri = sIm[0];
    if (!Number.isFinite(rr) || !Number.isFinite(ri)) {
      out[0] = Number.NaN;
      out[1] = Number.NaN;
    } else {
      out[0] = rr;
      out[1] = ri;
    }
  };
}

function emptyMeta(): ComplexFunctionMeta {
  return {
    usesNonHolomorphic: false,
    nonHolomorphicOps: [],
    branchSources: [],
    hasDivision: false,
  };
}

function compileComplexInternal(
  expression: string,
  paramValues: Record<string, number> | undefined,
  allowFractalSymbols: boolean,
): {
  ok: boolean;
  expression: string;
  evalWithCtx: ComplexFractalStepEvaluator | null;
  fastEval: ComplexFractalFastStepEvaluator | null;
  wgslExpr: string;
  glslExpr: string;
  tex: string;
  usesPrevState: boolean;
  usesPixelParamC: boolean;
  meta: ComplexFunctionMeta;
  error: string | null;
} {
  const trimmed = expression
    .trim()
    .replaceAll("−", "-")
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("π", "pi");
  const baseMeta = emptyMeta();
  if (!trimmed) {
    return {
      ok: false,
      expression: trimmed,
      evalWithCtx: null,
      fastEval: null,
      wgslExpr: "",
      glslExpr: "",
      tex: "",
      usesPrevState: false,
      usesPixelParamC: false,
      meta: baseMeta,
      error: "Expression is required",
    };
  }

  let ast: MathNode;
  try {
    ast = parse(trimmed);
  } catch (err) {
    return {
      ok: false,
      expression: trimmed,
      evalWithCtx: null,
      fastEval: null,
      wgslExpr: "",
      glslExpr: "",
      tex: "",
      usesPrevState: false,
      usesPixelParamC: false,
      meta: baseMeta,
      error: err instanceof Error ? err.message : "Invalid expression syntax",
    };
  }

  const nonHoloSet = new Set<string>();
  const branchSet = new Set<string>();
  let hasDivision = false;
  let usesPrevState = false;
  let usesPixelParamC = false;

  const bcOps: number[] = [];
  const bcConsts: number[] = [];
  const emitConst = (re: number, im: number) => {
    const idx = bcConsts.length >> 1;
    bcConsts.push(re, im);
    bcOps.push(OP_CONST, idx);
  };

  type BuiltNode = {
    wgsl: string;
    glsl: string;
    evalFn: (z: Complex, ctx: ComplexFractalSymbolContext) => Complex;
  };

  const compileNode = (node: MathNode): BuiltNode => {
    switch (node.type) {
      case "ParenthesisNode":
        return compileNode((node as ParenthesisNode).content);

      case "ConstantNode": {
        const val = Number((node as ConstantNode).value);
        if (!Number.isFinite(val)) {
          throw new Error("Unsupported non-numeric literal");
        }
        emitConst(val, 0);
        const f = fmtFloat(val);
        return {
          wgsl: `vec2f(${f}, 0.0)`,
          glsl: `vec2(${f}, 0.0)`,
          evalFn: () => ({ re: val, im: 0 }),
        };
      }

      case "SymbolNode": {
        const name = (node as SymbolNode).name;
        if (name === "z") {
          bcOps.push(OP_Z);
          return {
            wgsl: "z",
            glsl: "z",
            evalFn: (z) => z,
          };
        }
        if (allowFractalSymbols) {
          if (name === "c") {
            usesPixelParamC = true;
            bcOps.push(OP_C);
            return {
              wgsl: "c",
              glsl: "c",
              evalFn: (_z, ctx) => ctx.c,
            };
          }
          if (name === "p") {
            bcOps.push(OP_P);
            return {
              wgsl: "p",
              glsl: "p",
              evalFn: (_z, ctx) => ctx.p,
            };
          }
          if (name === "a") {
            bcOps.push(OP_A);
            return {
              wgsl: "a",
              glsl: "a",
              evalFn: (_z, ctx) => ctx.a,
            };
          }
          if (name === "z_prev" || name === "zprev") {
            usesPrevState = true;
            bcOps.push(OP_ZPREV);
            return {
              wgsl: "z_prev",
              glsl: "z_prev",
              evalFn: (_z, ctx) => ctx.z_prev,
            };
          }
        }
        if (name === "x") {
          nonHoloSet.add("x");
          bcOps.push(OP_X);
          return {
            wgsl: "vec2f(z.x, 0.0)",
            glsl: "vec2(z.x, 0.0)",
            evalFn: (z) => ({ re: z.re, im: 0 }),
          };
        }
        if (name === "y") {
          nonHoloSet.add("y");
          bcOps.push(OP_Y);
          return {
            wgsl: "vec2f(z.y, 0.0)",
            glsl: "vec2(z.y, 0.0)",
            evalFn: (z) => ({ re: z.im, im: 0 }),
          };
        }
        const c = CONSTANTS[name];
        if (c) {
          emitConst(c.re, c.im);
          const re = fmtFloat(c.re);
          const im = fmtFloat(c.im);
          return {
            wgsl: `vec2f(${re}, ${im})`,
            glsl: `vec2(${re}, ${im})`,
            evalFn: () => c,
          };
        }
        if (
          paramValues &&
          Object.prototype.hasOwnProperty.call(paramValues, name)
        ) {
          const raw = paramValues[name];
          const val = Number.isFinite(raw) ? raw : 0;
          emitConst(val, 0);
          const f = fmtFloat(val);
          return {
            wgsl: `vec2f(${f}, 0.0)`,
            glsl: `vec2(${f}, 0.0)`,
            evalFn: () => ({ re: val, im: 0 }),
          };
        }
        throw new Error(
          allowFractalSymbols
            ? `Unknown symbol "${name}" (use z, c, p, a, z_prev, i, pi, e, tau, phi)`
            : `Unknown symbol "${name}" (use z, x, y, i, pi, e, tau, phi)`,
        );
      }

      case "OperatorNode": {
        const opNode = node as OperatorNode;
        const args = opNode.args;
        if (opNode.fn === "unaryPlus" && args.length === 1) {
          return compileNode(args[0]);
        }
        if (opNode.fn === "unaryMinus" && args.length === 1) {
          const a = compileNode(args[0]);
          bcOps.push(OP_NEG);
          return {
            wgsl: `(-(${a.wgsl}))`,
            glsl: `(-(${a.glsl}))`,
            evalFn: (z, ctx) => cNeg(a.evalFn(z, ctx)),
          };
        }
        if (args.length !== 2) {
          throw new Error(`Unsupported operator "${opNode.op}"`);
        }
        if (opNode.fn === "pow") {
          const a = compileNode(args[0]);
          const intExp = isIntegerLiteralNode(args[1]);
          if (intExp === 2) {
            bcOps.push(OP_SQUARE);
            return {
              wgsl: `c_square(${a.wgsl})`,
              glsl: `c_square(${a.glsl})`,
              evalFn: (z, ctx) => cSquare(a.evalFn(z, ctx)),
            };
          }
          if (intExp !== null) {
            if (intExp < 0) hasDivision = true;
            bcOps.push(OP_POWI, intExp);
            return {
              wgsl: `c_powi(${a.wgsl}, ${intExp})`,
              glsl: `c_powi(${a.glsl}, ${intExp})`,
              evalFn: (z, ctx) => cPow(a.evalFn(z, ctx), { re: intExp, im: 0 }),
            };
          }
          const b = compileNode(args[1]);
          bcOps.push(OP_POW);
          branchSet.add("non-integer power branch");
          return {
            wgsl: `c_pow(${a.wgsl}, ${b.wgsl})`,
            glsl: `c_pow(${a.glsl}, ${b.glsl})`,
            evalFn: (z, ctx) => cPow(a.evalFn(z, ctx), b.evalFn(z, ctx)),
          };
        }
        const a = compileNode(args[0]);
        const b = compileNode(args[1]);
        switch (opNode.fn) {
          case "add":
            bcOps.push(OP_ADD);
            return {
              wgsl: `(${a.wgsl} + ${b.wgsl})`,
              glsl: `(${a.glsl} + ${b.glsl})`,
              evalFn: (z, ctx) => cAdd(a.evalFn(z, ctx), b.evalFn(z, ctx)),
            };
          case "subtract":
            bcOps.push(OP_SUB);
            return {
              wgsl: `(${a.wgsl} - ${b.wgsl})`,
              glsl: `(${a.glsl} - ${b.glsl})`,
              evalFn: (z, ctx) => cSub(a.evalFn(z, ctx), b.evalFn(z, ctx)),
            };
          case "multiply":
            bcOps.push(OP_MUL);
            return {
              wgsl: `c_mul(${a.wgsl}, ${b.wgsl})`,
              glsl: `c_mul(${a.glsl}, ${b.glsl})`,
              evalFn: (z, ctx) => cMul(a.evalFn(z, ctx), b.evalFn(z, ctx)),
            };
          case "divide":
            hasDivision = true;
            bcOps.push(OP_DIV);
            return {
              wgsl: `c_div(${a.wgsl}, ${b.wgsl})`,
              glsl: `c_div(${a.glsl}, ${b.glsl})`,
              evalFn: (z, ctx) => cDiv(a.evalFn(z, ctx), b.evalFn(z, ctx)),
            };
          default:
            throw new Error(`Unsupported operator "${opNode.op}"`);
        }
      }

      case "FunctionNode": {
        const fnNode = node as FunctionNode;
        const fnName = fnNode.fn.name;
        const unary = UNARY_FUNCTIONS[fnName];
        if (unary) {
          if (fnNode.args.length !== 1) {
            throw new Error(`Function "${fnName}" expects 1 argument`);
          }
          if (unary.nonHolo) nonHoloSet.add(fnName);
          if (unary.branch) branchSet.add(unary.branch);
          if (
            fnName === "reciprocal" ||
            fnName === "tan" ||
            fnName === "sec" ||
            fnName === "csc" ||
            fnName === "cot" ||
            fnName === "tanh" ||
            fnName === "sech" ||
            fnName === "csch" ||
            fnName === "coth"
          ) {
            hasDivision = true;
          }
          const arg = compileNode(fnNode.args[0]);
          bcOps.push(VM_UNARY_OP[fnName]);
          return {
            wgsl: `${unary.gpu}(${arg.wgsl})`,
            glsl: `${unary.gpu}(${arg.glsl})`,
            evalFn: (z, ctx) => unary.cpu(arg.evalFn(z, ctx)),
          };
        }
        const binary = BINARY_FUNCTIONS[fnName];
        if (binary) {
          if (fnNode.args.length !== 2) {
            throw new Error(`Function "${fnName}" expects 2 arguments`);
          }
          if (binary.branch) branchSet.add(binary.branch);
          const a = compileNode(fnNode.args[0]);
          const b = compileNode(fnNode.args[1]);
          bcOps.push(fnName === "nthRoot" ? OP_NTHROOT : OP_POW);
          return {
            wgsl: `${binary.gpu}(${a.wgsl}, ${b.wgsl})`,
            glsl: `${binary.gpu}(${a.glsl}, ${b.glsl})`,
            evalFn: (z, ctx) => binary.cpu(a.evalFn(z, ctx), b.evalFn(z, ctx)),
          };
        }
        throw new Error(`Unsupported function "${fnName}"`);
      }

      default:
        throw new Error(`Unsupported syntax (${node.type})`);
    }
  };

  let built: BuiltNode;
  try {
    built = compileNode(ast);
  } catch (err) {
    return {
      ok: false,
      expression: trimmed,
      evalWithCtx: null,
      fastEval: null,
      wgslExpr: "",
      glslExpr: "",
      tex: "",
      usesPrevState: false,
      usesPixelParamC: false,
      meta: baseMeta,
      error:
        err instanceof Error ? err.message : "Unsupported complex expression",
    };
  }

  let tex = trimmed;
  try {
    tex = ast
      .toTex({ parenthesis: "auto" })
      .replaceAll("z\\_prev", "z_{n-1}")
      .replaceAll("zprev", "z_{n-1}");
  } catch {
    tex = trimmed;
  }

  const fastEval = createFastVmEvaluator(bcOps, bcConsts);
  const evalWithCtx: ComplexFractalStepEvaluator = (z, ctx) => {
    try {
      const out = built.evalFn(z, ctx);
      if (!Number.isFinite(out.re) || !Number.isFinite(out.im)) {
        return { re: Number.NaN, im: Number.NaN };
      }
      return out;
    } catch {
      return { re: Number.NaN, im: Number.NaN };
    }
  };

  return {
    ok: true,
    expression: trimmed,
    evalWithCtx,
    fastEval,
    wgslExpr: built.wgsl,
    glslExpr: built.glsl,
    tex,
    usesPrevState,
    usesPixelParamC,
    meta: {
      usesNonHolomorphic: nonHoloSet.size > 0,
      nonHolomorphicOps: Array.from(nonHoloSet),
      branchSources: Array.from(branchSet),
      hasDivision,
    },
    error: null,
  };
}

const ZERO_FRACTAL_CTX: ComplexFractalSymbolContext = {
  c: { re: 0, im: 0 },
  p: { re: 0, im: 0 },
  a: { re: 1, im: 0 },
  z_prev: { re: 0, im: 0 },
};

export function compileComplexExpression(
  expression: string,
  paramValues?: Record<string, number>,
): CompiledComplexExpression {
  const res = compileComplexInternal(expression, paramValues, false);
  const evaluator: ComplexEvaluator | null = res.evalWithCtx
    ? (z) => res.evalWithCtx!(z, ZERO_FRACTAL_CTX)
    : null;
  return {
    ok: res.ok,
    expression: res.expression,
    evaluator,
    wgslExpr: res.wgslExpr,
    glslExpr: res.glslExpr,
    tex: res.tex,
    meta: res.meta,
    error: res.error,
  };
}

export function compileComplexFractalExpression(
  expression: string,
  paramValues?: Record<string, number>,
): CompiledComplexFractalExpression {
  const res = compileComplexInternal(expression, paramValues, true);
  return {
    ok: res.ok,
    expression: res.expression,
    evaluator: res.evalWithCtx,
    fastEvaluator: res.fastEval,
    wgslExpr: res.wgslExpr,
    glslExpr: res.glslExpr,
    tex: res.tex,
    usesPrevState: res.usesPrevState,
    usesPixelParamC: res.usesPixelParamC,
    meta: res.meta,
    error: res.error,
  };
}

// ============================================================================
// Derivatives & Cauchy-Riemann Evaluation (CPU)
// ============================================================================

export interface CauchyRiemannCheck {
  finite: boolean;
  derivative: Complex | null;
  ux: number;
  uy: number;
  vx: number;
  vy: number;
  residual: number;
  conformal: boolean;
  status: "conformal" | "critical" | "non-holomorphic" | "uncertain";
}

export function evalComplexDerivative(
  fn: ComplexEvaluator,
  z: Complex,
  step?: number,
): Complex {
  const h = step ?? Math.max(1e-6, Math.min(1e-3, 1e-5 * (1 + cAbs(z))));
  const fp = fn({ re: z.re + h, im: z.im });
  const fm = fn({ re: z.re - h, im: z.im });
  if (!cIsFinite(fp) || !cIsFinite(fm))
    return { re: Number.NaN, im: Number.NaN };
  const inv = 0.5 / h;
  return { re: (fp.re - fm.re) * inv, im: (fp.im - fm.im) * inv };
}

export function evaluateCauchyRiemann(
  fn: ComplexEvaluator,
  z: Complex,
  derivThreshold = 0.08,
  crTolerance = 0.05,
): CauchyRiemannCheck {
  const h = Math.max(1e-5, Math.min(1e-3, 1e-4 * (1 + cAbs(z))));
  const fxp = fn({ re: z.re + h, im: z.im });
  const fxm = fn({ re: z.re - h, im: z.im });
  const fyp = fn({ re: z.re, im: z.im + h });
  const fym = fn({ re: z.re, im: z.im - h });

  if (
    !cIsFinite(fxp) ||
    !cIsFinite(fxm) ||
    !cIsFinite(fyp) ||
    !cIsFinite(fym)
  ) {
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
    };
  }

  const inv = 0.5 / h;
  const ux = (fxp.re - fxm.re) * inv;
  const vx = (fxp.im - fxm.im) * inv;
  const uy = (fyp.re - fym.re) * inv;
  const vy = (fyp.im - fym.im) * inv;

  const jacNorm = Math.max(1, Math.hypot(ux, vx, uy, vy));
  const residual = Math.hypot(ux - vy, uy + vx) / jacNorm;
  const derivative = { re: 0.5 * (ux + vy), im: 0.5 * (vx - uy) };
  const dMag = cAbs(derivative);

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
    };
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
    };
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
    };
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
  };
}

// ============================================================================
// Formatting & Color Conversion Helpers (CPU reference + hue legend)
// ============================================================================

export function formatRealFixed(val: number, precision = 4): string {
  if (!Number.isFinite(val))
    return Number.isNaN(val) ? "undef" : val > 0 ? "+∞" : "−∞";
  if (Math.abs(val) < Math.pow(10, -(precision + 2)))
    return (0).toFixed(precision);
  if (Math.abs(val) >= 1e5 || (Math.abs(val) > 0 && Math.abs(val) < 1e-4)) {
    return val.toExponential(Math.max(1, precision - 1));
  }
  return val.toFixed(precision);
}

export function formatComplexRect(z: Complex, precision = 4): string {
  if (!cIsFinite(z)) return "undefined";
  const r = Math.abs(z.re) < Math.pow(10, -(precision + 2)) ? 0 : z.re;
  const im = Math.abs(z.im) < Math.pow(10, -(precision + 2)) ? 0 : z.im;
  const sign = im < 0 ? " − " : " + ";
  return `${formatRealFixed(r, precision)}${sign}${formatRealFixed(Math.abs(im), precision)}i`;
}

export function formatComplexAngle(
  rad: number,
  unit: "rad" | "deg",
  precision = 3,
): string {
  if (!Number.isFinite(rad)) return "undef";
  if (unit === "deg") {
    return `${((rad * 180) / Math.PI).toFixed(Math.max(1, precision - 1))}°`;
  }
  return `${rad.toFixed(precision)} rad`;
}

export function formatComplexPolar(
  z: Complex,
  unit: "rad" | "deg",
  precision = 4,
): string {
  if (!cIsFinite(z)) return "undefined";
  const r = cAbs(z);
  const theta = cArg(z);
  if (r === 0) return `${formatRealFixed(0, precision)} ∠ undef`;
  if (unit === "deg") {
    return `${formatRealFixed(r, precision)} ∠ ${((theta * 180) / Math.PI).toFixed(Math.max(1, precision - 1))}°`;
  }
  return `${formatRealFixed(r, precision)} · e^(${theta.toFixed(Math.max(2, precision - 1))}i)`;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function linearToSrgb(x: number): number {
  const c = clamp01(x);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function oklabToLinearSrgb(
  L: number,
  a: number,
  b: number,
): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Gamut-mapped OKLCH to sRGB in [0, 1]^3 via binary chroma bisection. */
export function oklchToSrgb(
  L: number,
  C: number,
  hRad: number,
): [number, number, number] {
  const cosH = Math.cos(hRad);
  const sinH = Math.sin(hRad);
  let rgb = oklabToLinearSrgb(L, C * cosH, C * sinH);
  if (
    rgb[0] >= 0 &&
    rgb[0] <= 1 &&
    rgb[1] >= 0 &&
    rgb[1] <= 1 &&
    rgb[2] >= 0 &&
    rgb[2] <= 1
  ) {
    return [linearToSrgb(rgb[0]), linearToSrgb(rgb[1]), linearToSrgb(rgb[2])];
  }
  let lo = 0;
  let hi = C;
  for (let i = 0; i < 10; i++) {
    const mid = 0.5 * (lo + hi);
    const test = oklabToLinearSrgb(L, mid * cosH, mid * sinH);
    if (
      test[0] >= 0 &&
      test[0] <= 1 &&
      test[1] >= 0 &&
      test[1] <= 1 &&
      test[2] >= 0 &&
      test[2] <= 1
    ) {
      lo = mid;
      rgb = test;
    } else {
      hi = mid;
    }
  }
  rgb = oklabToLinearSrgb(L, lo * cosH, lo * sinH);
  return [linearToSrgb(rgb[0]), linearToSrgb(rgb[1]), linearToSrgb(rgb[2])];
}

export function hslToSrgb(
  h: number,
  s: number,
  l: number,
): [number, number, number] {
  const hh = ((h % 1) + 1) % 1;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hh * 6) % 2) - 1));
  const m = l - c * 0.5;
  let r = 0;
  let g = 0;
  let b = 0;
  const sector = Math.floor(hh * 6);
  if (sector === 0) [r, g, b] = [c, x, 0];
  else if (sector === 1) [r, g, b] = [x, c, 0];
  else if (sector === 2) [r, g, b] = [0, c, x];
  else if (sector === 3) [r, g, b] = [0, x, c];
  else if (sector === 4) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [clamp01(r + m), clamp01(g + m), clamp01(b + m)];
}

export function hsvToSrgb(
  h: number,
  s: number,
  v: number,
): [number, number, number] {
  const hh = ((h % 1) + 1) % 1;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh * 6) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  const sector = Math.floor(hh * 6);
  if (sector === 0) [r, g, b] = [c, x, 0];
  else if (sector === 1) [r, g, b] = [x, c, 0];
  else if (sector === 2) [r, g, b] = [0, c, x];
  else if (sector === 3) [r, g, b] = [0, x, c];
  else if (sector === 4) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [clamp01(r + m), clamp01(g + m), clamp01(b + m)];
}

export function buildHueLegendGradientCss(
  colorSpace: ComplexColorSpace,
  hueRotationDeg: number,
  invertHue: boolean,
  oklchLightness = 0.72,
  oklchChroma = 0.145,
): string {
  const stops: string[] = [];
  const count = 24;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    // Map arg from -π to +π
    const rawH = invertHue ? 1 - t : t;
    const h = (((rawH - 0.5 + hueRotationDeg / 360) % 1) + 1) % 1;
    let rgb: [number, number, number];
    if (colorSpace === "oklch") {
      rgb = oklchToSrgb(oklchLightness, oklchChroma, h * Math.PI * 2);
    } else if (colorSpace === "hsl") {
      rgb = hslToSrgb(h, 0.85, 0.56);
    } else {
      rgb = hsvToSrgb(h, 0.88, 0.94);
    }
    const r = Math.round(rgb[0] * 255);
    const g = Math.round(rgb[1] * 255);
    const b = Math.round(rgb[2] * 255);
    stops.push(`rgb(${r},${g},${b}) ${(t * 100).toFixed(1)}%`);
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}
