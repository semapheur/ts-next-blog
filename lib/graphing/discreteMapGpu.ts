import { parse, type MathNode } from "mathjs";
import {
  BASIN_ATTRACTOR_PALETTE,
  BASIN_BOUNDED_COLOR,
  BASIN_ESCAPE_COLOR,
  BASIN_UNRESOLVED_COLOR,
  type BasinLegendEntry,
  type DiscreteBasinResult,
  type PeriodicOrbitAnalysis,
} from "./discreteMapEngine";
import type { WorldBounds } from "./types";

// Minimal structural WebGPU compute interfaces (no @webgpu/types dependency needed)
interface GpuDeviceLike {
  createShaderModule(desc: { code: string }): unknown;
  createComputePipelineAsync(desc: {
    layout: "auto";
    compute: { module: unknown; entryPoint: string };
  }): Promise<GpuPipelineLike>;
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

let cachedDevicePromise: Promise<GpuDeviceLike | null> | null = null;
const pipelineCache = new Map<string, GpuPipelineLike>();

export function isWebGpuDiscreteComputeAvailable(): boolean {
  if (typeof navigator === "undefined") return false;
  const gpu = (navigator as unknown as { gpu?: { requestAdapter?: unknown } })
    .gpu;
  return Boolean(gpu && typeof gpu.requestAdapter === "function");
}

async function getDiscreteComputeDevice(): Promise<GpuDeviceLike | null> {
  if (!isWebGpuDiscreteComputeAvailable()) return null;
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
      return await adapter.requestDevice();
    } catch {
      return null;
    }
  })();
  return cachedDevicePromise;
}

const SUPPORTED_WGSL_FUNCS = new Set([
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "exp",
  "log",
  "sqrt",
  "abs",
  "sign",
  "floor",
  "ceil",
  "round",
  "min",
  "max",
  "pow",
]);

function formatWgslFloat(val: number): string {
  if (!Number.isFinite(val)) return "0.0";
  const s = val.toString();
  if (s.includes(".") || s.includes("e") || s.includes("E")) return s;
  return `${s}.0`;
}

/**
 * Safely transpiles a mathjs scalar expression of `(x, y)` and numeric parameters
 * (including Unicode Greek symbols) into a WGSL `f32` expression string.
 * Returns `null` if any construct is unsupported in WGSL.
 */
export function transpile2DExprToWgsl(
  expr: string,
  params: Record<string, number>,
): string | null {
  const normalized = expr
    .trim()
    .replaceAll("π", "pi")
    .replaceAll("−", "-")
    .replaceAll("·", "*");
  if (!normalized) return null;
  let ast: MathNode;
  try {
    ast = parse(normalized);
  } catch {
    return null;
  }

  const visit = (node: MathNode): string | null => {
    const n = node as unknown as {
      type: string;
      value?: unknown;
      name?: string;
      op?: string;
      fn?: string;
      args?: MathNode[];
      content?: MathNode;
    };

    switch (n.type) {
      case "ConstantNode": {
        const v = Number(n.value);
        if (!Number.isFinite(v)) return null;
        return formatWgslFloat(v);
      }
      case "SymbolNode": {
        const name = n.name ?? "";
        if (name === "x" || name === "y") return name;
        if (name === "pi" || name === "PI") return "3.14159265";
        if (name === "e" || name === "E") return "2.71828183";
        if (name === "tau") return "6.2831853";
        if (
          Object.prototype.hasOwnProperty.call(params, name) &&
          Number.isFinite(params[name])
        ) {
          return formatWgslFloat(params[name]);
        }
        return null;
      }
      case "ParenthesisNode": {
        if (!n.content) return null;
        const inner = visit(n.content);
        return inner ? `(${inner})` : null;
      }
      case "OperatorNode": {
        const args = n.args ?? [];
        if (n.fn === "unaryMinus" && args.length === 1) {
          const a = visit(args[0]);
          return a ? `(-(${a}))` : null;
        }
        if (n.fn === "unaryPlus" && args.length === 1) {
          return visit(args[0]);
        }
        if (args.length === 2) {
          const l = visit(args[0]);
          const r = visit(args[1]);
          if (!l || !r) return null;
          if (n.op === "+" || n.op === "-" || n.op === "*" || n.op === "/") {
            return `((${l}) ${n.op} (${r}))`;
          }
          if (n.op === "^") {
            // Preserve integer exponents with fast multiplication for common squares/cubes
            if (r === "2.0") return `((${l}) * (${l}))`;
            if (r === "3.0") return `((${l}) * (${l}) * (${l}))`;
            return `pow(${l}, ${r})`;
          }
        }
        return null;
      }
      case "FunctionNode": {
        const fname = (n.name ?? "").toLowerCase();
        const mapped = fname === "ln" ? "log" : fname;
        const args = n.args ?? [];
        if (!SUPPORTED_WGSL_FUNCS.has(mapped)) return null;
        const compiledArgs: string[] = [];
        for (const a of args) {
          const c = visit(a);
          if (!c) return null;
          compiledArgs.push(c);
        }
        if (mapped === "pow" && compiledArgs.length !== 2) return null;
        if ((mapped === "min" || mapped === "max") && compiledArgs.length !== 2)
          return null;
        if (
          mapped !== "pow" &&
          mapped !== "min" &&
          mapped !== "max" &&
          compiledArgs.length !== 1
        )
          return null;
        return `${mapped}(${compiledArgs.join(", ")})`;
      }
      default:
        return null;
    }
  };

  return visit(ast);
}

function buildDiscreteBasinShader(xWgsl: string, yWgsl: string): string {
  return `
struct BasinParams {
  w: u32,
  h: u32,
  maxIter: u32,
  sinkCount: u32,
  sinkPtCount: u32,
  refPtCount: u32,
  _pad0: u32,
  _pad1: u32,
  xMin: f32,
  xMax: f32,
  yMin: f32,
  yMax: f32,
  rEscSq: f32,
  sinkTolSq: f32,
  refTolSq: f32,
  _pad2: f32,
};

@group(0) @binding(0) var<uniform> params: BasinParams;
// (x, y, sinkIdx, 0)
@group(0) @binding(1) var<storage, read> sinkPts: array<vec4<f32>>;
// (x, y)
@group(0) @binding(2) var<storage, read> refPts: array<vec2<f32>>;
// Output per pixel: vec4(code, escapeStepOr0, 0, 0)
// code: 0 = escaped, 1 = bounded, 2 = unresolved, 10 + sinkIdx = converged sink
@group(0) @binding(3) var<storage, read_write> outBuf: array<vec2<i32>>;

fn stepMap(p: vec2<f32>) -> vec2<f32> {
  let x = p.x;
  let y = p.y;
  return vec2<f32>(${xWgsl}, ${yWgsl});
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  let total = params.w * params.h;
  if (idx >= total) { return; }

  let row = idx / params.w;
  let col = idx % params.w;
  let wx = params.xMin + ((f32(col) + 0.5) / f32(params.w)) * (params.xMax - params.xMin);
  let wy = params.yMax - ((f32(row) + 0.5) / f32(params.h)) * (params.yMax - params.yMin);

  var p = vec2<f32>(wx, wy);
  if (!(abs(p.x) < 1e15 && abs(p.y) < 1e15) || dot(p, p) > params.rEscSq) {
    outBuf[idx] = vec2<i32>(0, 0);
    return;
  }

  var prev = p;
  for (var k: u32 = 1u; k <= params.maxIter; k = k + 1u) {
    let next = stepMap(p);
    if (!(abs(next.x) < 1e15 && abs(next.y) < 1e15) || dot(next, next) > params.rEscSq) {
      outBuf[idx] = vec2<i32>(0, i32(k));
      return;
    }
    prev = p;
    p = next;

    if (params.sinkPtCount > 0u && k >= 4u) {
      for (var s: u32 = 0u; s < params.sinkPtCount; s = s + 1u) {
        let sp = sinkPts[s];
        let d = p - sp.xy;
        if (dot(d, d) <= params.sinkTolSq) {
          outBuf[idx] = vec2<i32>(10 + i32(sp.z), i32(k));
          return;
        }
      }
    }
  }

  let stepD = p - prev;
  var nearAttractor = dot(stepD, stepD) < (params.sinkTolSq * 0.5);
  if (!nearAttractor && params.refPtCount > 0u) {
    for (var r: u32 = 0u; r < params.refPtCount; r = r + 1u) {
      let d = p - refPts[r];
      if (dot(d, d) <= params.refTolSq) {
        nearAttractor = true;
        break;
      }
    }
  }

  if (nearAttractor || (params.sinkCount == 0u && params.refPtCount == 0u)) {
    outBuf[idx] = vec2<i32>(1, i32(params.maxIter));
  } else {
    outBuf[idx] = vec2<i32>(2, i32(params.maxIter));
  }
}
`;
}

function hexToRgbBytes(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length === 3) {
    return [
      Number.parseInt(clean[0] + clean[0], 16) || 0,
      Number.parseInt(clean[1] + clean[1], 16) || 0,
      Number.parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return [59, 130, 246];
  }
  return [r, g, b];
}

/**
 * Computes 2D discrete-map basins of attraction on a WebGPU compute shader.
 * Returns `null` if WebGPU is unavailable, expression transpilation fails, or shader validation fails.
 */
export async function runDiscreteBasinGpu(
  xExpr: string,
  yExpr: string,
  params: Record<string, number>,
  bounds: WorldBounds,
  width: number,
  height: number,
  periodicOrbits: PeriodicOrbitAnalysis[],
  escapeRadius: number,
  maxIterations: number,
  opacity: number,
  attractorReferencePoints: Array<{ x: number; y: number }> = [],
): Promise<DiscreteBasinResult | null> {
  const xWgsl = transpile2DExprToWgsl(xExpr, params);
  const yWgsl = transpile2DExprToWgsl(yExpr, params);
  if (!xWgsl || !yWgsl) return null;

  const device = await getDiscreteComputeDevice();
  if (!device) return null;

  const cacheKey = `${xWgsl}|${yWgsl}`;
  let pipeline = pipelineCache.get(cacheKey);
  if (!pipeline) {
    try {
      device.pushErrorScope?.("validation");
      const code = buildDiscreteBasinShader(xWgsl, yWgsl);
      const moduleObj = device.createShaderModule({ code });
      pipeline = await device.createComputePipelineAsync({
        layout: "auto",
        compute: { module: moduleObj, entryPoint: "main" },
      });
      const err = await device.popErrorScope?.();
      if (err) return null;
      if (pipelineCache.size >= 16) {
        const firstKey = pipelineCache.keys().next().value;
        if (firstKey) pipelineCache.delete(firstKey);
      }
      pipelineCache.set(cacheKey, pipeline);
    } catch {
      return null;
    }
  }

  const w = Math.max(24, Math.min(320, Math.round(width)));
  const h = Math.max(24, Math.min(320, Math.round(height)));
  const total = w * h;
  const maxIter = Math.max(12, Math.min(400, Math.floor(maxIterations)));
  const rEsc = Math.max(1, escapeRadius);
  const rEscSq = rEsc * rEsc;
  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;
  const minSpan = Math.max(1e-3, Math.min(spanX, spanY));
  const sinkTol = Math.max(1e-3, Math.min(0.08, minSpan * 0.012));
  const sinkTolSq = sinkTol * sinkTol;
  const refTolSq = Math.max(sinkTolSq * 4, Math.pow(minSpan * 0.035, 2));

  const sinks = periodicOrbits.filter((o) => o.category === "sink");
  const sinkEntries: number[] = [];
  sinks.forEach((s, sIdx) => {
    for (const pt of s.points) {
      sinkEntries.push(pt.x, pt.y, sIdx, 0);
    }
  });
  const sinkPtCount = sinkEntries.length / 4;
  const sinkArr = new Float32Array(Math.max(4, sinkEntries.length));
  if (sinkEntries.length > 0) sinkArr.set(sinkEntries);

  const refEntries: number[] = [];
  if (attractorReferencePoints.length > 0) {
    const stride = Math.max(
      1,
      Math.floor(attractorReferencePoints.length / 240),
    );
    for (let i = 0; i < attractorReferencePoints.length; i += stride) {
      refEntries.push(
        attractorReferencePoints[i].x,
        attractorReferencePoints[i].y,
      );
    }
  }
  const refPtCount = refEntries.length / 2;
  const refArr = new Float32Array(Math.max(4, refEntries.length));
  if (refEntries.length > 0) refArr.set(refEntries);

  const uniformData = new ArrayBuffer(64);
  const uView = new Uint32Array(uniformData);
  const fView = new Float32Array(uniformData);
  uView[0] = w;
  uView[1] = h;
  uView[2] = maxIter;
  uView[3] = sinks.length;
  uView[4] = sinkPtCount;
  uView[5] = refPtCount;
  fView[8] = bounds.xMin;
  fView[9] = bounds.xMax;
  fView[10] = bounds.yMin;
  fView[11] = bounds.yMax;
  fView[12] = rEscSq;
  fView[13] = sinkTolSq;
  fView[14] = refTolSq;

  const outBytes = total * 8;
  let uniformBuf: GpuBufferLike | null = null;
  let sinkBuf: GpuBufferLike | null = null;
  let refBuf: GpuBufferLike | null = null;
  let outBuf: GpuBufferLike | null = null;
  let readBuf: GpuBufferLike | null = null;

  try {
    uniformBuf = device.createBuffer({
      size: 64,
      usage: GPU_USAGE_UNIFORM | GPU_USAGE_COPY_DST,
    });
    sinkBuf = device.createBuffer({
      size: sinkArr.byteLength,
      usage: GPU_USAGE_STORAGE | GPU_USAGE_COPY_DST,
    });
    refBuf = device.createBuffer({
      size: refArr.byteLength,
      usage: GPU_USAGE_STORAGE | GPU_USAGE_COPY_DST,
    });
    outBuf = device.createBuffer({
      size: outBytes,
      usage: GPU_USAGE_STORAGE | GPU_USAGE_COPY_SRC,
    });
    readBuf = device.createBuffer({
      size: outBytes,
      usage: GPU_USAGE_MAP_READ | GPU_USAGE_COPY_DST,
    });

    device.queue.writeBuffer(uniformBuf, 0, new Uint8Array(uniformData));
    device.queue.writeBuffer(sinkBuf, 0, sinkArr);
    device.queue.writeBuffer(refBuf, 0, refArr);

    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: { buffer: sinkBuf } },
        { binding: 2, resource: { buffer: refBuf } },
        { binding: 3, resource: { buffer: outBuf } },
      ],
    });

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil(total / 64));
    pass.end();
    encoder.copyBufferToBuffer(outBuf, 0, readBuf, 0, outBytes);
    device.queue.submit([encoder.finish()]);

    await readBuf.mapAsync(GPU_MAP_READ);
    const raw = new Int32Array(readBuf.getMappedRange(0, outBytes)).slice();
    readBuf.unmap();

    const sinkRgb = sinks.map((_, i) =>
      hexToRgbBytes(
        BASIN_ATTRACTOR_PALETTE[i % BASIN_ATTRACTOR_PALETTE.length],
      ),
    );
    const boundedRgb = hexToRgbBytes(BASIN_BOUNDED_COLOR);
    const escapeRgb = hexToRgbBytes(BASIN_ESCAPE_COLOR);
    const unresolvedRgb = hexToRgbBytes(BASIN_UNRESOLVED_COLOR);

    const data = new Uint8Array(total * 4);
    const clampedOpacity = Math.max(0.08, Math.min(0.95, opacity));
    const baseAlpha = Math.round(255 * clampedOpacity);

    const sinkCounts = new Uint32Array(sinks.length);
    let boundedCount = 0;
    let escapedCount = 0;
    let unresolvedCount = 0;

    for (let i = 0; i < total; i++) {
      const code = raw[i * 2];
      const step = raw[i * 2 + 1];
      const o = i * 4;
      if (code === 0) {
        escapedCount++;
        const speedShade = 0.72 + 0.28 * (1 - Math.min(1, step / maxIter));
        data[o] = Math.round(escapeRgb[0] * speedShade);
        data[o + 1] = Math.round(escapeRgb[1] * speedShade);
        data[o + 2] = Math.round(escapeRgb[2] * speedShade);
        data[o + 3] = Math.round(baseAlpha * 0.42);
      } else if (code >= 10) {
        const sIdx = code - 10;
        if (sIdx >= 0 && sIdx < sinks.length) {
          sinkCounts[sIdx]++;
          const rgb = sinkRgb[sIdx];
          data[o] = rgb[0];
          data[o + 1] = rgb[1];
          data[o + 2] = rgb[2];
          data[o + 3] = baseAlpha;
        }
      } else if (code === 1) {
        boundedCount++;
        data[o] = boundedRgb[0];
        data[o + 1] = boundedRgb[1];
        data[o + 2] = boundedRgb[2];
        data[o + 3] = baseAlpha;
      } else {
        unresolvedCount++;
        data[o] = unresolvedRgb[0];
        data[o + 1] = unresolvedRgb[1];
        data[o + 2] = unresolvedRgb[2];
        data[o + 3] = Math.round(baseAlpha * 0.65);
      }
    }

    const legend: BasinLegendEntry[] = [];
    for (let i = 0; i < sinks.length; i++) {
      if (sinkCounts[i] === 0) continue;
      legend.push({
        key: sinks[i].id,
        label: `${sinks[i].label} (p=${sinks[i].period})`,
        color: BASIN_ATTRACTOR_PALETTE[i % BASIN_ATTRACTOR_PALETTE.length],
        fraction: sinkCounts[i] / Math.max(1, total),
        kind: "attractor",
      });
    }
    if (boundedCount > 0) {
      legend.push({
        key: "bounded",
        label: "Bounded attractor",
        color: BASIN_BOUNDED_COLOR,
        fraction: boundedCount / Math.max(1, total),
        kind: "bounded",
      });
    }
    if (escapedCount > 0) {
      legend.push({
        key: "escaped",
        label: "Escaped (divergent)",
        color: BASIN_ESCAPE_COLOR,
        fraction: escapedCount / Math.max(1, total),
        kind: "escaped",
      });
    }
    if (unresolvedCount > 0) {
      legend.push({
        key: "unresolved",
        label: "Unresolved",
        color: BASIN_UNRESOLVED_COLOR,
        fraction: unresolvedCount / Math.max(1, total),
        kind: "unresolved",
      });
    }

    return {
      width: w,
      height: h,
      data,
      opacity: clampedOpacity,
      legend,
      bounds: { ...bounds },
    };
  } catch {
    return null;
  } finally {
    uniformBuf?.destroy();
    sinkBuf?.destroy();
    refBuf?.destroy();
    outBuf?.destroy();
    readBuf?.destroy();
  }
}
