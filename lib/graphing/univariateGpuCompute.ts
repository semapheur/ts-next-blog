import { derivative, gamma, parse, type MathNode } from "mathjs";
import type { UnivariateCalculusOperatorItem } from "./types";
import {
  isIntegerOrder,
  resizeIntegrationConstants,
} from "./univariateCalculus";

// Minimal structural WebGPU compute interfaces (no @webgpu/types dependency needed)
interface GpuDeviceLike {
  createShaderModule(desc: { code: string }): unknown;
  createComputePipelineAsync(desc: {
    layout: "auto";
    compute: { module: unknown; entryPoint: string };
  }): Promise<unknown>;
  createBuffer(desc: {
    size: number;
    usage: number;
    mappedAtCreation?: boolean;
  }): GpuBufferLike;
  createBindGroup(desc: {
    layout: unknown;
    entries: Array<{ binding: number; resource: { buffer: GpuBufferLike } }>;
  }): unknown;
  createCommandEncoder(): {
    beginComputePass(): {
      setPipeline(p: unknown): void;
      setBindGroup(index: number, bg: unknown): void;
      dispatchWorkgroups(x: number): void;
      end(): void;
    };
    copyBufferToBuffer(
      src: GpuBufferLike,
      srcOffset: number,
      dst: GpuBufferLike,
      dstOffset: number,
      size: number,
    ): void;
    finish(): unknown;
  };
  queue: {
    writeBuffer(
      buf: GpuBufferLike,
      offset: number,
      data: ArrayBufferView,
    ): void;
    submit(cmds: unknown[]): void;
  };
  pushErrorScope?(filter: "validation" | "out-of-memory"): void;
  popErrorScope?(): Promise<{ message?: string } | null>;
  lost?: Promise<{ message?: string }>;
}

interface GpuBufferLike {
  getMappedRange(offset?: number, size?: number): ArrayBuffer;
  mapAsync(mode: number): Promise<void>;
  unmap(): void;
  destroy(): void;
}

interface GpuPipelineLike {
  getBindGroupLayout(index: number): unknown;
}

const GPU_USAGE_MAP_READ = 0x0001;
const GPU_USAGE_COPY_SRC = 0x0004;
const GPU_USAGE_COPY_DST = 0x0008;
const GPU_USAGE_UNIFORM = 0x0040;
const GPU_USAGE_STORAGE = 0x0080;
const GPU_MAP_READ = 0x0001;

const MAX_GPU_SUPPORTED_ORDER = 4;
const MAX_SYMBOLIC_TEXT_LEN = 320;
const MAX_SYMBOLIC_TIME_MS = 35;
const MAX_CACHED_PIPELINES = 16;

let cachedDevicePromise: Promise<GpuDeviceLike | null> | null = null;
const pipelineCache = new Map<string, GpuPipelineLike>();

export function isWebGpuComputeAvailable(): boolean {
  if (typeof navigator === "undefined") return false;
  const gpu = (navigator as unknown as { gpu?: { requestAdapter?: unknown } })
    .gpu;
  return Boolean(gpu && typeof gpu.requestAdapter === "function");
}

async function getSharedComputeDevice(): Promise<GpuDeviceLike | null> {
  if (!isWebGpuComputeAvailable()) return null;
  if (cachedDevicePromise) return cachedDevicePromise;

  cachedDevicePromise = (async () => {
    try {
      const gpu = (
        navigator as unknown as {
          gpu: {
            requestAdapter: () => Promise<{
              requestDevice: () => Promise<GpuDeviceLike>;
            } | null>;
          };
        }
      ).gpu;
      const adapter = await gpu.requestAdapter();
      if (!adapter) return null;
      const device = await adapter.requestDevice();
      device.lost?.then(() => {
        pipelineCache.clear();
        cachedDevicePromise = null;
      });
      return device;
    } catch {
      return null;
    }
  })();

  return cachedDevicePromise;
}

function fmtWgslFloat(n: number): string | null {
  if (!Number.isFinite(n)) return null;
  if (Object.is(n, -0) || n === 0) return "0.0";
  const s = n.toString();
  if (/[.eE]/.test(s)) {
    if (!s.includes(".") && /[eE]/.test(s)) {
      return s.replace(/([eE])/, ".0$1");
    }
    return s;
  }
  return `${s}.0`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function translateNode1DWgsl(
  node: any,
  params: Record<string, number>,
): string | null {
  if (!node) return null;

  if (node.isParenthesisNode) {
    const inner = translateNode1DWgsl(node.content, params);
    return inner ? `(${inner})` : null;
  }

  if (node.isConstantNode) {
    return fmtWgslFloat(Number(node.value));
  }

  if (node.isSymbolNode) {
    const name = String(node.name);
    if (name === "x") return "x";
    if (name === "pi" || name === "PI") return "3.141592653589793";
    if (name === "e" || name === "E") return "2.718281828459045";
    if (name === "tau" || name === "TAU") return "6.283185307179586";
    if (name === "phi" || name === "PHI") return "1.618033988749895";
    if (Object.prototype.hasOwnProperty.call(params, name)) {
      const lit = fmtWgslFloat(params[name]);
      return lit ? `(${lit})` : null;
    }
    return null;
  }

  if (node.isOperatorNode) {
    const op = String(node.op);
    const args: unknown[] = node.args ?? [];
    if (args.length === 1) {
      const a = translateNode1DWgsl(args[0], params);
      if (!a) return null;
      if (op === "+") return `(${a})`;
      if (op === "-") return `(-(${a}))`;
      return null;
    }
    if (args.length === 2) {
      const a = translateNode1DWgsl(args[0], params);
      const b = translateNode1DWgsl(args[1], params);
      if (!a || !b) return null;
      if (op === "+" || op === "-" || op === "*") {
        return `((${a}) ${op} (${b}))`;
      }
      if (op === "/") return `s_div(${a}, ${b})`;
      if (op === "^") return `s_pow(${a}, ${b})`;
      if (op === "%") return `s_mod(${a}, ${b})`;
      return null;
    }
    return null;
  }

  if (node.isFunctionNode) {
    const name = String(node.fn?.name ?? "").toLowerCase();
    const rawArgs: unknown[] = node.args ?? [];
    const args: string[] = [];
    for (const arg of rawArgs) {
      const t = translateNode1DWgsl(arg, params);
      if (!t) return null;
      args.push(t);
    }

    if (args.length === 1) {
      const a = args[0];
      switch (name) {
        case "sin":
        case "cos":
        case "sinh":
        case "cosh":
        case "tanh":
        case "exp":
        case "abs":
        case "floor":
        case "ceil":
        case "round":
          return `${name}(${a})`;
        case "tan":
          return `s_div(sin(${a}), cos(${a}))`;
        case "sec":
          return `s_div(1.0, cos(${a}))`;
        case "csc":
          return `s_div(1.0, sin(${a}))`;
        case "cot":
          return `s_div(cos(${a}), sin(${a}))`;
        case "sign":
          return `s_sign(${a})`;
        case "asin":
          return `s_asin(${a})`;
        case "acos":
          return `s_acos(${a})`;
        case "atan":
          return `atan(${a})`;
        case "asinh":
          return `s_asinh(${a})`;
        case "acosh":
          return `s_acosh(${a})`;
        case "atanh":
          return `s_atanh(${a})`;
        case "expm1":
          return `(exp(${a}) - 1.0)`;
        case "log":
        case "ln":
          return `s_log(${a})`;
        case "log2":
          return `s_log2(${a})`;
        case "log10":
          return `(s_log(${a}) * 0.4342944819032518)`;
        case "sqrt":
          return `s_sqrt(${a})`;
        case "cbrt":
          return `s_cbrt(${a})`;
        default:
          return null;
      }
    }

    if (args.length === 2) {
      const [a, b] = args;
      switch (name) {
        case "atan2":
          return `atan2(${a}, ${b})`;
        case "mod":
          return `s_mod(${a}, ${b})`;
        case "min":
          return `min(${a}, ${b})`;
        case "max":
          return `max(${a}, ${b})`;
        case "pow":
          return `s_pow(${a}, ${b})`;
        case "nthroot":
          return `s_pow(${a}, s_div(1.0, ${b}))`;
        case "hypot":
          return `length(vec2f(${a}, ${b}))`;
        case "log":
          return `s_div(s_log(${a}), s_log(${b}))`;
        default:
          return null;
      }
    }

    if (args.length === 3 && name === "clamp") {
      return `clamp(${args[0]}, ${args[1]}, ${args[2]})`;
    }

    return null;
  }

  return null;
}

export interface OperatorGpuComputePlan {
  shaderKey: string;
  wgslBaseExpr: string;
  wgslDerivExpr: string;
  kind: "derivative" | "integral";
  isInteger: boolean;
  m: number;
  alpha: number;
  beta: number;
  basePoint: number;
  directionMode: 0 | 1 | 2; // 0 = left, 1 = right, 2 = both
  frameworkMode: 0 | 1; // 0 = caputo, 1 = riemann-liouville
  prefactorInvGamma: number;
  dirSignDeriv: number;
  constants: number[];
  gammaTerms: number[];
}

function safeGammaNumber(x: number): number {
  if (!Number.isFinite(x)) return Number.NaN;
  if (x <= 0 && Math.abs(x - Math.round(x)) < 1e-12) return Number.NaN;
  try {
    const g = gamma(x);
    return typeof g === "number" && Number.isFinite(g) ? g : Number.NaN;
  } catch {
    return Number.NaN;
  }
}

/**
 * Compile an expression + operator specification into a WGSL compute plan when
 * expressible cleanly in WebGPU WGSL (order <= 6, symbolic derivatives when needed).
 * Returns null if Web Worker f64 should handle it instead.
 */
export function compileOperatorGpuPlan(
  expression: string,
  op: UnivariateCalculusOperatorItem,
  paramValues?: Record<string, number>,
): OperatorGpuComputePlan | null {
  const trimmed = expression.trim();
  if (!trimmed) return null;
  if (
    !Number.isFinite(op.order) ||
    op.order <= 0 ||
    op.order > MAX_GPU_SUPPORTED_ORDER
  ) {
    return null;
  }
  if (!Number.isFinite(op.basePoint)) return null;

  const intOrd = isIntegerOrder(op.order);
  const m = intOrd ? Math.round(op.order) : Math.ceil(op.order);
  const scope: Record<string, number> = {};
  if (paramValues) {
    for (const key of Object.keys(paramValues).sort()) {
      const v = paramValues[key];
      if (Number.isFinite(v)) scope[key] = v;
    }
  }

  let baseAst: MathNode;
  try {
    baseAst = parse(trimmed);
  } catch {
    return null;
  }

  const wgslBaseExpr = translateNode1DWgsl(baseAst, scope);
  if (!wgslBaseExpr) return null;

  let wgslDerivExpr = wgslBaseExpr;
  if (op.kind === "derivative") {
    const tDerivStart = performance.now();
    try {
      let node: MathNode = baseAst;
      for (let k = 1; k <= m; k++) {
        if (performance.now() - tDerivStart > MAX_SYMBOLIC_TIME_MS) return null;
        node = derivative(node, "x");
        const s = node.toString();
        if (!s || s.length > MAX_SYMBOLIC_TEXT_LEN) return null;
      }
      const translatedDeriv = translateNode1DWgsl(node, scope);
      if (!translatedDeriv) return null;
      wgslDerivExpr = translatedDeriv;
    } catch {
      return null;
    }
  }

  const alpha = op.order;
  const beta = m - alpha;

  let directionMode: 0 | 1 | 2 = op.direction === "right" ? 1 : 0;
  if (op.kind === "integral" && intOrd && op.direction === "both") {
    directionMode = 2;
  }

  let prefactorInvGamma = 1;
  if (op.kind === "integral" && intOrd) {
    let fact = 1;
    for (let k = 2; k <= m - 1; k++) fact *= k;
    prefactorInvGamma = 1 / fact;
  } else if (op.kind === "integral" && !intOrd) {
    const g = safeGammaNumber(alpha + 1);
    if (!Number.isFinite(g) || g === 0) return null;
    prefactorInvGamma = 1 / g;
  } else if (op.kind === "derivative" && !intOrd) {
    const g = safeGammaNumber(beta + 1);
    if (!Number.isFinite(g) || g === 0) return null;
    prefactorInvGamma = 1 / g;
  }

  const gammaTerms = new Array<number>(MAX_GPU_SUPPORTED_ORDER).fill(0);
  if (op.kind === "derivative" && !intOrd) {
    for (let k = 0; k < m; k++) {
      const g = safeGammaNumber(k - alpha + 1);
      if (!Number.isFinite(g) || g === 0) return null;
      gammaTerms[k] = 1 / g;
    }
  }

  const constants =
    op.kind === "integral" && intOrd
      ? resizeIntegrationConstants(op.constants, m)
      : [];

  const dirSignDeriv = op.direction === "right" && m % 2 === 1 ? -1 : 1;
  const frameworkMode: 0 | 1 = op.framework === "riemann-liouville" ? 1 : 0;

  return {
    shaderKey: `${wgslBaseExpr}@@${wgslDerivExpr}`,
    wgslBaseExpr,
    wgslDerivExpr,
    kind: op.kind,
    isInteger: intOrd,
    m,
    alpha,
    beta,
    basePoint: op.basePoint,
    directionMode,
    frameworkMode,
    prefactorInvGamma,
    dirSignDeriv,
    constants,
    gammaTerms,
  };
}

function buildOperatorWgslShader(
  wgslBaseExpr: string,
  wgslDerivExpr: string,
): string {
  return /* wgsl */ `
struct OperatorUniforms {
  count: u32,
  opKind: u32,       // 0 = integer deriv, 1 = integer integ, 2 = frac integ, 3 = frac deriv
  mOrder: u32,
  dirMode: u32,      // 0 = left (x >= a), 1 = right (x <= a), 2 = both
  frameworkMode: u32,// 0 = caputo, 1 = riemann-liouville
  subIntervals: u32,
  pad0: u32,
  pad1: u32,
  scalars0: vec4f,   // basePoint a, alpha, beta, prefactorInvGamma
  scalars1: vec4f,   // dirSignDeriv, 0, 0, 0
  consts0: vec4f,    // c0..c3
  consts1: vec4f,    // c4..c5, unused
  rlTerms0: vec4f,   // f^(k)(a)*dirSignK/Gamma(k-alpha+1) for k=0..3
  rlTerms1: vec4f,   // k=4..5
};

@group(0) @binding(0) var<uniform> u: OperatorUniforms;
@group(0) @binding(1) var<storage, read> xs: array<f32>;
@group(0) @binding(2) var<storage, read_write> ys: array<f32>;

const GL16_NODES = array<f32, 16>(
  -0.9894009349916499, -0.9445750230732326, -0.8656312023878318,
  -0.7554044083550030, -0.6178762444026438, -0.4580167776572274,
  -0.2816035507792589, -0.0950125098376374,  0.0950125098376374,
   0.2816035507792589,  0.4580167776572274,  0.6178762444026438,
   0.7554044083550030,  0.8656312023878318,  0.9445750230732326,
   0.9894009349916499
);

const GL16_WEIGHTS = array<f32, 16>(
  0.0271524594117541, 0.0622535239386479, 0.0951585116824928,
  0.1246289712555339, 0.1495959888165767, 0.1691565193950025,
  0.1826034150449236, 0.1894506104550685, 0.1894506104550685,
  0.1826034150449236, 0.1691565193950025, 0.1495959888165767,
  0.1246289712555339, 0.0951585116824928, 0.0622535239386479,
  0.0271524594117541
);

fn s_nan() -> f32 {
  return bitcast<f32>(0x7fc00000u);
}

fn s_is_bad(v: f32) -> bool {
  return !(abs(v) < 1.0e15);
}

fn s_sign(v: f32) -> f32 {
  if (v > 0.0) { return 1.0; }
  if (v < 0.0) { return -1.0; }
  return 0.0;
}

fn s_div(a: f32, b: f32) -> f32 {
  if (abs(b) < 1.0e-30) { return 1.0e20; }
  return a / b;
}

fn s_mod(a: f32, b: f32) -> f32 {
  if (abs(b) < 1.0e-30) { return 1.0e20; }
  return a - b * floor(a / b);
}

fn s_log(v: f32) -> f32 {
  if (v <= 0.0) { return 1.0e20; }
  return log(v);
}

fn s_log2(v: f32) -> f32 {
  if (v <= 0.0) { return 1.0e20; }
  return log2(v);
}

fn s_sqrt(v: f32) -> f32 {
  if (v < 0.0) { return 1.0e20; }
  return sqrt(v);
}

fn s_cbrt(v: f32) -> f32 {
  if (v == 0.0) { return 0.0; }
  return s_sign(v) * pow(abs(v), 1.0 / 3.0);
}

fn s_asin(v: f32) -> f32 {
  if (abs(v) > 1.0) { return 1.0e20; }
  return asin(clamp(v, -1.0, 1.0));
}

fn s_acos(v: f32) -> f32 {
  if (abs(v) > 1.0) { return 1.0e20; }
  return acos(clamp(v, -1.0, 1.0));
}

fn s_asinh(v: f32) -> f32 {
  return log(v + sqrt(v * v + 1.0));
}

fn s_acosh(v: f32) -> f32 {
  if (v < 1.0) { return 1.0e20; }
  return log(v + sqrt(max(0.0, v * v - 1.0)));
}

fn s_atanh(v: f32) -> f32 {
  if (abs(v) >= 1.0) { return 1.0e20; }
  return 0.5 * log((1.0 + v) / (1.0 - v));
}

fn s_pow(a: f32, b: f32) -> f32 {
  if (a == 0.0) {
    if (b == 0.0) { return 1.0; }
    if (b > 0.0) { return 0.0; }
    return 1.0e20;
  }
  if (a > 0.0) {
    return pow(a, b);
  }
  let rb = round(b);
  if (abs(b - rb) < 1.0e-5) {
    let p = pow(-a, rb);
    let parity = abs(s_mod(rb, 2.0));
    return select(p, -p, parity > 0.5);
  }
  return 1.0e20;
}

fn eval_base(x: f32) -> f32 {
  return ${wgslBaseExpr};
}

fn eval_deriv_m(x: f32) -> f32 {
  let b = eval_base(x);
  if (s_is_bad(b)) { return 1.0e20; }
  return ${wgslDerivExpr};
}

fn get_const(k: u32) -> f32 {
  switch (k) {
    case 0u: { return u.consts0.x; }
    case 1u: { return u.consts0.y; }
    case 2u: { return u.consts0.z; }
    case 3u: { return u.consts0.w; }
    case 4u: { return u.consts1.x; }
    case 5u: { return u.consts1.y; }
    default: { return 0.0; }
  }
}

fn get_rl_term(k: u32) -> f32 {
  switch (k) {
    case 0u: { return u.rlTerms0.x; }
    case 1u: { return u.rlTerms0.y; }
    case 2u: { return u.rlTerms0.z; }
    case 3u: { return u.rlTerms0.w; }
    case 4u: { return u.rlTerms1.x; }
    case 5u: { return u.rlTerms1.y; }
    default: { return 0.0; }
  }
}

fn integrate_rl(x: f32, diff: f32, orderFrac: f32, useDerivM: bool) -> f32 {
  let subs = clamp(u.subIntervals, 1u, 12u);
  let invM = 1.0 / f32(subs);
  let invOrd = 1.0 / max(orderFrac, 1.0e-6);
  var total: f32 = 0.0;
  var prevV: f32 = 0.0;
  var prevU: f32 = 0.0;
  var hasPrev = false;

  for (var sub: u32 = 0u; sub < subs; sub = sub + 1u) {
    let a = f32(sub) * invM;
    let b = f32(sub + 1u) * invM;
    if (sub > 0u) {
      let tBnd = x - diff * pow(a, invOrd);
      let vBnd = select(eval_base(tBnd), eval_deriv_m(tBnd), useDerivM);
      if (s_is_bad(vBnd)) { return s_nan(); }
    }
    let mid = 0.5 * (a + b);
    let halfW = 0.5 * (b - a);
    var subSum: f32 = 0.0;
    for (var i: u32 = 0u; i < 16u; i = i + 1u) {
      let uu = mid + halfW * GL16_NODES[i];
      let t = x - diff * pow(uu, invOrd);
      let v = select(eval_base(t), eval_deriv_m(t), useDerivM);
      if (s_is_bad(v)) { return s_nan(); }
      if (hasPrev && prevV * v < 0.0) {
        let jump = abs(v - prevV);
        let du = abs(uu - prevU);
        if (du > 0.0 && jump > 40.0 && jump / du > 2000.0) {
          let uMid = 0.5 * (prevU + uu);
          let tMid = x - diff * pow(uMid, invOrd);
          let vMid = select(eval_base(tMid), eval_deriv_m(tMid), useDerivM);
          if (s_is_bad(vMid) || abs(vMid) > max(abs(prevV), abs(v)) * 1.2) {
            return s_nan();
          }
        }
      }
      prevV = v;
      prevU = uu;
      hasPrev = true;
      subSum += GL16_WEIGHTS[i] * v;
    }
    total += halfW * subSum;
  }
  return total;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let idx = gid.x;
  if (idx >= u.count) { return; }

  let x = xs[idx];
  if (s_is_bad(x)) {
    ys[idx] = s_nan();
    return;
  }

  // Case 0: Integer derivative D^m f(x)
  if (u.opKind == 0u) {
    let val = eval_deriv_m(x);
    ys[idx] = select(val, s_nan(), s_is_bad(val));
    return;
  }

  let a = u.scalars0.x;
  let alpha = u.scalars0.y;
  let beta = u.scalars0.z;
  let preInvGamma = u.scalars0.w;
  let diff = x - a;

  if (u.dirMode == 0u && diff < -1.0e-6) {
    ys[idx] = s_nan();
    return;
  }
  if (u.dirMode == 1u && diff > 1.0e-6) {
    ys[idx] = s_nan();
    return;
  }
  let dist = abs(diff);

  // Case 1: Integer antiderivative I_a^m f(x) with Taylor constants
  if (u.opKind == 1u) {
    var poly: f32 = 0.0;
    var powDiff: f32 = 1.0;
    var fact: f32 = 1.0;
    for (var k: u32 = 0u; k < u.mOrder; k = k + 1u) {
      if (k > 0u) {
        powDiff *= diff;
        fact *= f32(k);
      }
      poly += get_const(k) * powDiff / fact;
    }
    if (dist <= 1.0e-6) {
      let atA = eval_base(a);
      let pPlus = eval_base(a + 1.0e-5);
      let pMinus = eval_base(a - 1.0e-5);
      if (s_is_bad(atA) && s_is_bad(pPlus) && s_is_bad(pMinus)) {
        ys[idx] = s_nan();
      } else {
        ys[idx] = poly;
      }
      return;
    }
    let subs = clamp(max(u.subIntervals, u32(ceil(dist * 0.5))), 4u, 12u);
    let invM = 1.0 / f32(subs);
    var total: f32 = 0.0;
    for (var sub: u32 = 0u; sub < subs; sub = sub + 1u) {
      let sa = f32(sub) * invM;
      let sb = f32(sub + 1u) * invM;
      let mid = 0.5 * (sa + sb);
      let halfW = 0.5 * (sb - sa);
      var subSum: f32 = 0.0;
      for (var i: u32 = 0u; i < 16u; i = i + 1u) {
        let s = mid + halfW * GL16_NODES[i];
        let t = a + diff * s;
        let ft = eval_base(t);
        if (s_is_bad(ft)) {
          ys[idx] = s_nan();
          return;
        }
        let weight = select(pow(max(0.0, 1.0 - s), f32(u.mOrder - 1u)), 1.0, u.mOrder == 1u);
        subSum += GL16_WEIGHTS[i] * weight * ft;
      }
      total += halfW * subSum;
    }
    let cauchy = pow(diff, f32(u.mOrder)) * preInvGamma * total;
    let res = cauchy + poly;
    ys[idx] = select(res, s_nan(), s_is_bad(res));
    return;
  }

  // Case 2: Fractional Riemann-Liouville integral I_a^alpha f(x)
  if (u.opKind == 2u) {
    if (dist <= 1.0e-6) {
      let probe = eval_base(a + select(1.0e-5, -1.0e-5, u.dirMode == 1u));
      let atA = eval_base(a);
      if (s_is_bad(atA) && s_is_bad(probe)) {
        ys[idx] = s_nan();
      } else {
        ys[idx] = 0.0;
      }
      return;
    }
    let pref = pow(dist, alpha) * preInvGamma;
    if (s_is_bad(pref)) {
      ys[idx] = s_nan();
      return;
    }
    let integ = integrate_rl(x, diff, alpha, false);
    let res = pref * integ;
    ys[idx] = select(res, s_nan(), s_is_bad(res));
    return;
  }

  // Case 3: Fractional derivative D^alpha f(x) (Caputo or RL)
  if (dist <= 1.0e-6) {
    if (u.frameworkMode == 0u) {
      let probe = eval_deriv_m(a + select(1.0e-4, -1.0e-4, u.dirMode == 1u));
      ys[idx] = select(0.0, s_nan(), s_is_bad(probe));
      return;
    } else {
      for (var k: u32 = 0u; k < u.mOrder; k = k + 1u) {
        if (abs(get_rl_term(k)) > 1.0e-7 && f32(k) - alpha < 0.0) {
          ys[idx] = s_nan();
          return;
        }
      }
      ys[idx] = 0.0;
      return;
    }
  }

  let pref = pow(dist, beta) * preInvGamma;
  if (s_is_bad(pref)) {
    ys[idx] = s_nan();
    return;
  }
  let integCaputo = integrate_rl(x, diff, beta, true);
  let caputoPart = u.scalars1.x * pref * integCaputo;
  if (s_is_bad(caputoPart)) {
    ys[idx] = s_nan();
    return;
  }

  if (u.frameworkMode == 0u) {
    ys[idx] = caputoPart;
    return;
  }

  var boundarySum: f32 = 0.0;
  for (var k: u32 = 0u; k < u.mOrder; k = k + 1u) {
    let coeff = get_rl_term(k);
    if (abs(coeff) > 0.0) {
      let term = coeff * pow(dist, f32(k) - alpha);
      if (s_is_bad(term)) {
        ys[idx] = s_nan();
        return;
      }
      boundarySum += term;
    }
  }
  let total = boundarySum + caputoPart;
  ys[idx] = select(total, s_nan(), s_is_bad(total));
}
`;
}

/**
 * Evaluate sample grid `xs` using an optional WebGPU compute kernel.
 * Returns null if WebGPU is unavailable, aborted, or encounters validation errors
 * so the caller transparently falls back to Web Worker f64 computation.
 */
export async function evaluateOperatorOnWebGpu(
  plan: OperatorGpuComputePlan,
  xs: Float64Array,
  options: {
    subIntervals: number;
    baseDerivs?: Array<number | null>;
    signal?: AbortSignal;
  },
): Promise<Float64Array | null> {
  if (xs.length === 0 || options.signal?.aborted) return null;

  // For RL fractional derivative, require valid base point f^(k)(a) values
  if (
    plan.kind === "derivative" &&
    !plan.isInteger &&
    plan.frameworkMode === 1
  ) {
    if (!options.baseDerivs || options.baseDerivs.length < plan.m) return null;
    for (let k = 0; k < plan.m; k++) {
      const v = options.baseDerivs[k];
      if (v === null || v === undefined || !Number.isFinite(v)) {
        return null;
      }
    }
  }

  const device = await getSharedComputeDevice();
  if (!device || options.signal?.aborted) return null;

  let xBuf: GpuBufferLike | null = null;
  let yBuf: GpuBufferLike | null = null;
  let readBuf: GpuBufferLike | null = null;
  let uBuf: GpuBufferLike | null = null;

  try {
    let pipeline = pipelineCache.get(plan.shaderKey);
    if (!pipeline) {
      device.pushErrorScope?.("validation");
      const code = buildOperatorWgslShader(
        plan.wgslBaseExpr,
        plan.wgslDerivExpr,
      );
      const module = device.createShaderModule({ code });
      const created = (await device.createComputePipelineAsync({
        layout: "auto",
        compute: { module, entryPoint: "main" },
      })) as GpuPipelineLike;
      const err = await device.popErrorScope?.();
      if (err) return null;
      if (pipelineCache.size >= MAX_CACHED_PIPELINES) {
        const oldest = pipelineCache.keys().next().value;
        if (oldest) pipelineCache.delete(oldest);
      }
      pipelineCache.set(plan.shaderKey, created);
      pipeline = created;
    }

    if (options.signal?.aborted) return null;

    const count = xs.length;
    const byteLen = Math.max(4, count * 4);
    const xF32 = new Float32Array(count);
    for (let i = 0; i < count; i++) xF32[i] = xs[i];

    // Pack 128-byte uniform struct matching WGSL OperatorUniforms
    const uBufData = new ArrayBuffer(128);
    const uU32 = new Uint32Array(uBufData);
    const uF32 = new Float32Array(uBufData);

    const opKind =
      plan.kind === "derivative"
        ? plan.isInteger
          ? 0
          : 3
        : plan.isInteger
          ? 1
          : 2;

    uU32[0] = count;
    uU32[1] = opKind;
    uU32[2] = plan.m;
    uU32[3] = plan.directionMode;
    uU32[4] = plan.frameworkMode;
    uU32[5] = Math.max(1, Math.min(12, Math.round(options.subIntervals)));
    uU32[6] = 0;
    uU32[7] = 0;

    // scalars0 (vec4f @ byte 32 -> float index 8)
    uF32[8] = plan.basePoint;
    uF32[9] = plan.alpha;
    uF32[10] = plan.beta;
    uF32[11] = plan.prefactorInvGamma;

    // scalars1 (vec4f @ byte 48 -> float index 12)
    uF32[12] = plan.dirSignDeriv;
    uF32[13] = 0;
    uF32[14] = 0;
    uF32[15] = 0;

    // consts0..1 (float indices 16..23)
    for (let k = 0; k < 6; k++) {
      uF32[16 + k] = plan.constants[k] ?? 0;
    }

    // rlTerms0..1 (float indices 24..31)
    const dirRight = plan.directionMode === 1;
    for (let k = 0; k < plan.m && k < 6; k++) {
      const fk = options.baseDerivs?.[k] ?? 0;
      const dirSignK = dirRight && k % 2 === 1 ? -1 : 1;
      uF32[24 + k] = fk * dirSignK * plan.gammaTerms[k];
    }

    xBuf = device.createBuffer({
      size: byteLen,
      usage: GPU_USAGE_STORAGE | GPU_USAGE_COPY_DST,
    });
    yBuf = device.createBuffer({
      size: byteLen,
      usage: GPU_USAGE_STORAGE | GPU_USAGE_COPY_SRC,
    });
    readBuf = device.createBuffer({
      size: byteLen,
      usage: GPU_USAGE_MAP_READ | GPU_USAGE_COPY_DST,
    });
    uBuf = device.createBuffer({
      size: 128,
      usage: GPU_USAGE_UNIFORM | GPU_USAGE_COPY_DST,
    });

    device.queue.writeBuffer(xBuf, 0, xF32);
    device.queue.writeBuffer(uBuf, 0, uU32);

    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uBuf } },
        { binding: 1, resource: { buffer: xBuf } },
        { binding: 2, resource: { buffer: yBuf } },
      ],
    });

    device.pushErrorScope?.("validation");
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil(count / 64));
    pass.end();
    encoder.copyBufferToBuffer(yBuf, 0, readBuf, 0, byteLen);
    device.queue.submit([encoder.finish()]);

    const dispatchErr = await device.popErrorScope?.();
    if (dispatchErr || options.signal?.aborted) return null;

    await readBuf.mapAsync(GPU_MAP_READ);
    if (options.signal?.aborted) {
      readBuf.unmap();
      return null;
    }

    const mapped = new Float32Array(readBuf.getMappedRange(0, byteLen));
    const out = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const v = mapped[i];
      out[i] = Number.isFinite(v) && Math.abs(v) < 1e15 ? v : Number.NaN;
    }
    readBuf.unmap();
    return out;
  } catch {
    return null;
  } finally {
    try {
      xBuf?.destroy();
      yBuf?.destroy();
      readBuf?.destroy();
      uBuf?.destroy();
    } catch {
      // ignore buffer cleanup failures on lost device
    }
  }
}
