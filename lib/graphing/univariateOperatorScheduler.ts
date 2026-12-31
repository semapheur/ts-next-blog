import {
  buildSampledCurveEvaluator,
  buildUnivariateOperatorKey,
  formatOperatorLabel,
  isIntegerOrder,
  mergeSortedSamples,
  OPERATOR_COMPUTE_LIMITS,
  type CompiledUnivariateOperator,
  type OperatorComputeBackend,
} from "./univariateCalculus";
import { UnivariateWorkerRuntime } from "./univariateOperatorJobRunner";
import type {
  OperatorWorkerEvaluateRequest,
  OperatorWorkerRequest,
  OperatorWorkerResponse,
} from "./univariateWorkerProtocol";
import type { UnivariateCalculusOperatorItem } from "./types";

const WORKER_POOL_SIZE = 2;
const VIEWPORT_DEBOUNCE_MS = 50;

export interface UnivariateOperatorTaskInput {
  slotId: string;
  functionId: string;
  fnName: string;
  expression: string;
  op: UnivariateCalculusOperatorItem;
  paramValues?: Record<string, number>;
}

export interface OperatorSchedulerOptions {
  enableWebGpuCompute?: boolean;
  /** Disable Web Worker spawning (e.g. Node tests); uses in-process async runtime fallback. */
  disableWorkers?: boolean;
}

export interface CachedOperatorSampleEntry {
  slotId: string;
  specKey: string;
  xMin: number;
  xMax: number;
  xs: Float64Array;
  ys: Float64Array;
  compiled: CompiledUnivariateOperator;
}

interface WorkerChannel {
  postMessage(msg: OperatorWorkerRequest): void;
  terminate(): void;
}

function hashSlot(slotId: string): number {
  let h = 2166136261;
  for (let i = 0; i < slotId.length; i++) {
    h ^= slotId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function countSamplesInRange(
  xs: Float64Array,
  xMin: number,
  xMax: number,
): number {
  if (xs.length === 0) return 0;
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < xMin) lo = mid + 1;
    else hi = mid;
  }
  const startIdx = lo;
  lo = 0;
  hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= xMax) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - startIdx);
}

/**
 * Pure non-blocking scheduler: keeps 100% of mathjs AST parsing, symbolic/FD differentiation,
 * quadrature, and optional WebGPU compute inside Web Workers so the main UI thread never stalls.
 */
export class UnivariateOperatorScheduler {
  private workers: WorkerChannel[] | null = null;
  private nextRequestId = 1;
  private latestRequestBySlot = new Map<string, number>();
  private latestSpecBySlot = new Map<string, string>();
  private debounceTimersBySlot = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();
  private cacheBySlot = new Map<string, CachedOperatorSampleEntry>();
  private listeners = new Set<
    (results: Map<string, CompiledUnivariateOperator>) => void
  >();
  private directResolvers = new Map<
    number,
    {
      resolve: (v: CompiledUnivariateOperator) => void;
      reject: (e: unknown) => void;
    }
  >();
  private options: OperatorSchedulerOptions;
  private disposed = false;

  constructor(options: OperatorSchedulerOptions = {}) {
    this.options = options;
  }

  public subscribe(
    listener: (results: Map<string, CompiledUnivariateOperator>) => void,
  ): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getResultsSnapshot(): Map<string, CompiledUnivariateOperator> {
    const out = new Map<string, CompiledUnivariateOperator>();
    for (const [slotId, entry] of this.cacheBySlot.entries()) {
      out.set(slotId, entry.compiled);
    }
    return out;
  }

  public getCachedSamples(
    slotId: string,
  ): CachedOperatorSampleEntry | undefined {
    return this.cacheBySlot.get(slotId);
  }

  private notifyListeners(): void {
    if (this.listeners.size === 0) return;
    const snap = this.getResultsSnapshot();
    for (const cb of this.listeners) {
      cb(snap);
    }
  }

  private ensureWorkers(): WorkerChannel[] {
    if (this.workers) return this.workers;

    const channels: WorkerChannel[] = [];
    const canSpawnWorker =
      !this.options.disableWorkers &&
      typeof window !== "undefined" &&
      typeof Worker !== "undefined";

    if (canSpawnWorker) {
      for (let i = 0; i < WORKER_POOL_SIZE; i++) {
        try {
          const worker = new Worker(
            new URL("../workers/univariateOperator.worker.ts", import.meta.url),
            { type: "module" },
          );
          worker.onmessage = (ev: MessageEvent<OperatorWorkerResponse>) => {
            this.handleWorkerResponse(ev.data);
          };
          worker.onerror = (err) => {
            console.warn(
              "Univariate operator worker error:",
              err?.message ?? err,
            );
          };
          channels.push({
            postMessage: (msg) => worker.postMessage(msg),
            terminate: () => worker.terminate(),
          });
        } catch {
          break;
        }
      }
    }

    // Fallback when Workers are disabled/unavailable (SSR, test runner, or CSP)
    if (channels.length === 0) {
      const runtime = new UnivariateWorkerRuntime((msg) => {
        this.handleWorkerResponse(msg);
      });
      channels.push({
        postMessage: (msg) => runtime.handleMessage(msg),
        terminate: () => {},
      });
    }

    this.workers = channels;
    return channels;
  }

  private pickWorker(slotId: string): WorkerChannel {
    const pool = this.ensureWorkers();
    return pool[hashSlot(slotId) % pool.length];
  }

  private cancelSlotInFlight(slotId: string): void {
    const timer = this.debounceTimersBySlot.get(slotId);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.debounceTimersBySlot.delete(slotId);
    }
    const prevReqId = this.latestRequestBySlot.get(slotId);
    if (prevReqId !== undefined && this.workers) {
      this.pickWorker(slotId).postMessage({
        type: "cancel",
        requestId: prevReqId,
      });
    }
  }

  /**
   * Synchronize active operator slots with React state.
   * Zero heavy math runs synchronously on the main thread.
   */
  public syncTasks(
    tasks: UnivariateOperatorTaskInput[],
    domain: {
      xMin: number;
      xMax: number;
      ySpanHint: number;
      viewportWidthPx: number;
    },
    paramValues?: Record<string, number>,
  ): void {
    if (this.disposed) return;

    const activeIds = new Set(tasks.map((t) => t.slotId));
    let removedAny = false;
    for (const existingSlot of Array.from(this.cacheBySlot.keys())) {
      if (!activeIds.has(existingSlot)) {
        this.cancelSlotInFlight(existingSlot);
        this.cacheBySlot.delete(existingSlot);
        this.latestSpecBySlot.delete(existingSlot);
        this.latestRequestBySlot.delete(existingSlot);
        removedAny = true;
      }
    }
    for (const pendingSlot of Array.from(this.debounceTimersBySlot.keys())) {
      if (!activeIds.has(pendingSlot)) {
        this.cancelSlotInFlight(pendingSlot);
        this.latestSpecBySlot.delete(pendingSlot);
        this.latestRequestBySlot.delete(pendingSlot);
      }
    }

    if (
      !Number.isFinite(domain.xMin) ||
      !Number.isFinite(domain.xMax) ||
      domain.xMax <= domain.xMin
    ) {
      if (removedAny) this.notifyListeners();
      return;
    }

    const paddedSpan = (domain.xMax - domain.xMin) * 0.12;
    const targetXMin = domain.xMin - paddedSpan;
    const targetXMax = domain.xMax + paddedSpan;

    let changedSync = removedAny;

    for (const task of tasks) {
      const scopedParams = task.paramValues ?? paramValues;
      const specKey = buildUnivariateOperatorKey(
        task.expression,
        task.fnName,
        task.op,
        scopedParams,
      );
      const prevSpec = this.latestSpecBySlot.get(task.slotId);
      const existing = this.cacheBySlot.get(task.slotId);
      const specChanged = prevSpec !== specKey;

      if (specChanged) {
        this.cancelSlotInFlight(task.slotId);
        if (prevSpec && this.workers) {
          this.pickWorker(task.slotId).postMessage({
            type: "invalidate",
            specKey: prevSpec,
          });
        }
        this.latestSpecBySlot.set(task.slotId, specKey);
        const labels = formatOperatorLabel(task.fnName, task.op);
        const intOrd = isIntegerOrder(task.op.order);
        const placeholder: CompiledUnivariateOperator = {
          ok: true,
          evaluator: null,
          label: labels.label,
          shortLabel: labels.shortLabel,
          tex: labels.tex,
          isInteger: intOrd,
          effectiveDirection:
            intOrd && task.op.kind === "derivative"
              ? "full"
              : task.op.direction,
          basePointValues: [],
          usedSymbolic: false,
          error: null,
          warning: null,
          status: "computing",
          progress: 0.05,
          backend: "worker-f64",
          isPartial: false,
        };
        this.cacheBySlot.set(task.slotId, {
          slotId: task.slotId,
          specKey,
          xMin: targetXMin,
          xMax: targetXMax,
          xs: new Float64Array(0),
          ys: new Float64Array(0),
          compiled: placeholder,
        });
        changedSync = true;
        this.dispatchTask(
          task,
          specKey,
          targetXMin,
          targetXMax,
          domain,
          scopedParams,
        );
        continue;
      }

      if (
        existing &&
        existing.specKey === specKey &&
        !existing.compiled.isPartial &&
        existing.compiled.status === "complete"
      ) {
        if (!existing.compiled.ok) {
          continue;
        }
        const coversBounds =
          existing.xMin <= domain.xMin + 1e-9 &&
          existing.xMax >= domain.xMax - 1e-9;
        const minDense = Math.max(
          96,
          Math.round(domain.viewportWidthPx * 0.24),
        );
        const inViewSamples = coversBounds
          ? countSamplesInRange(existing.xs, domain.xMin, domain.xMax)
          : 0;
        if (coversBounds && inViewSamples >= minDense) {
          continue;
        }
      }

      const prevTimer = this.debounceTimersBySlot.get(task.slotId);
      if (prevTimer !== undefined) {
        clearTimeout(prevTimer);
      }
      const timer = setTimeout(() => {
        this.debounceTimersBySlot.delete(task.slotId);
        if (this.disposed) return;
        if (this.latestSpecBySlot.get(task.slotId) !== specKey) return;
        this.dispatchTask(
          task,
          specKey,
          targetXMin,
          targetXMax,
          domain,
          scopedParams,
        );
      }, VIEWPORT_DEBOUNCE_MS);
      this.debounceTimersBySlot.set(task.slotId, timer);
    }

    if (changedSync) {
      this.notifyListeners();
    }
  }

  public evaluateSlot(
    task: UnivariateOperatorTaskInput,
    domain: {
      xMin: number;
      xMax: number;
      ySpanHint: number;
      viewportWidthPx: number;
    },
    paramValues?: Record<string, number>,
    extra?: { forceProgressive?: boolean },
  ): Promise<CompiledUnivariateOperator> {
    const scopedParams = task.paramValues ?? paramValues;
    const specKey = buildUnivariateOperatorKey(
      task.expression,
      task.fnName,
      task.op,
      scopedParams,
    );
    this.cancelSlotInFlight(task.slotId);
    this.latestSpecBySlot.set(task.slotId, specKey);
    const requestId = this.dispatchTask(
      task,
      specKey,
      domain.xMin,
      domain.xMax,
      domain,
      scopedParams,
      extra,
    );
    return new Promise<CompiledUnivariateOperator>((resolve, reject) => {
      this.directResolvers.set(requestId, { resolve, reject });
    });
  }

  private dispatchTask(
    task: UnivariateOperatorTaskInput,
    specKey: string,
    xMin: number,
    xMax: number,
    domain: { ySpanHint: number; viewportWidthPx: number },
    paramValues?: Record<string, number>,
    extra?: { forceProgressive?: boolean },
  ): number {
    const requestId = this.nextRequestId++;
    this.latestRequestBySlot.set(task.slotId, requestId);

    const msg: OperatorWorkerEvaluateRequest = {
      type: "evaluate",
      requestId,
      slotId: task.slotId,
      specKey,
      expression: task.expression,
      fnName: task.fnName,
      op: task.op,
      paramValues,
      xMin,
      xMax,
      ySpanHint: domain.ySpanHint,
      viewportWidthPx: domain.viewportWidthPx,
      forceProgressive: extra?.forceProgressive,
      allowWebGpuCompute: this.options.enableWebGpuCompute !== false,
    };
    this.pickWorker(task.slotId).postMessage(msg);
    return requestId;
  }

  private handleWorkerResponse(msg: OperatorWorkerResponse): void {
    if (this.disposed) return;

    if (msg.type === "cancelled") {
      const pending = this.directResolvers.get(msg.requestId);
      if (pending) {
        this.directResolvers.delete(msg.requestId);
        pending.reject(
          new Error("Operator calculation superseded or cancelled"),
        );
      }
      return;
    }

    const latestReqId = this.latestRequestBySlot.get(msg.slotId);
    const latestSpec = this.latestSpecBySlot.get(msg.slotId);
    if (latestReqId !== msg.requestId || latestSpec !== msg.specKey) {
      const pending = this.directResolvers.get(msg.requestId);
      if (pending) {
        this.directResolvers.delete(msg.requestId);
        pending.reject(new Error("Stale operator response discarded"));
      }
      return;
    }

    if (msg.type === "progress") {
      const existing = this.cacheBySlot.get(msg.slotId);
      if (
        existing &&
        existing.specKey === msg.specKey &&
        existing.compiled.status !== "complete"
      ) {
        existing.compiled = {
          ...existing.compiled,
          status: "progressive",
          progress: msg.progress,
          isPartial: existing.xs.length > 0,
        };
        this.notifyListeners();
      }
      return;
    }

    const xs = new Float64Array(msg.xs);
    const ys = new Float64Array(msg.ys);
    const evaluator =
      msg.ok && xs.length > 0 ? buildSampledCurveEvaluator(xs, ys) : null;

    const compiled: CompiledUnivariateOperator = {
      ok: msg.ok,
      evaluator,
      label: msg.label,
      shortLabel: msg.shortLabel,
      tex: msg.tex,
      isInteger: msg.isInteger,
      effectiveDirection: msg.effectiveDirection,
      basePointValues: msg.basePointValues,
      usedSymbolic: msg.usedSymbolic,
      error: msg.error,
      warning: msg.warning,
      status: msg.status,
      progress: msg.progress,
      backend: msg.backend as OperatorComputeBackend,
      isPartial: msg.isPartial,
    };

    this.commitSlotResult(
      msg.requestId,
      msg.slotId,
      msg.specKey,
      msg.xMin,
      msg.xMax,
      xs,
      ys,
      compiled,
    );
  }

  private commitSlotResult(
    requestId: number,
    slotId: string,
    specKey: string,
    xMin: number,
    xMax: number,
    xs: Float64Array,
    ys: Float64Array,
    compiled: CompiledUnivariateOperator,
  ): void {
    if (
      this.latestRequestBySlot.get(slotId) !== requestId ||
      this.latestSpecBySlot.get(slotId) !== specKey
    ) {
      return;
    }

    const prev = this.cacheBySlot.get(slotId);
    let finalXs = xs;
    let finalYs = ys;
    let finalXMin = xMin;
    let finalXMax = xMax;

    if (
      !compiled.isPartial &&
      compiled.ok &&
      prev &&
      prev.specKey === specKey &&
      !prev.compiled.isPartial &&
      prev.xs.length > 0 &&
      prev.xs.length + xs.length <=
        OPERATOR_COMPUTE_LIMITS.maxCachedPointsPerSpec
    ) {
      const merged = mergeSortedSamples(prev.xs, prev.ys, xs, ys);
      finalXs = merged.xs;
      finalYs = merged.ys;
      finalXMin = Math.min(prev.xMin, xMin);
      finalXMax = Math.max(prev.xMax, xMax);
      compiled = {
        ...compiled,
        evaluator: buildSampledCurveEvaluator(finalXs, finalYs),
      };
    }

    this.cacheBySlot.set(slotId, {
      slotId,
      specKey,
      xMin: finalXMin,
      xMax: finalXMax,
      xs: finalXs,
      ys: finalYs,
      compiled,
    });

    this.notifyListeners();

    if (!compiled.isPartial) {
      const pending = this.directResolvers.get(requestId);
      if (pending) {
        this.directResolvers.delete(requestId);
        pending.resolve(compiled);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const t of this.debounceTimersBySlot.values()) {
      clearTimeout(t);
    }
    this.debounceTimersBySlot.clear();
    for (const pending of this.directResolvers.values()) {
      pending.reject(new Error("Scheduler disposed"));
    }
    this.directResolvers.clear();
    if (this.workers) {
      for (const w of this.workers) {
        w.terminate();
      }
      this.workers = null;
    }
    this.cacheBySlot.clear();
    this.listeners.clear();
  }
}
