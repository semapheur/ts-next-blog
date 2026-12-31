import {
  buildSamplingGrid,
  compileUnivariateOperator,
  formatOperatorLabel,
  isIntegerOrder,
  mergeSortedSamples,
  OPERATOR_COMPUTE_LIMITS,
  selectAdaptiveRefinementXs,
  type CompiledUnivariateOperator,
  type OperatorComputeBackend,
  type OperatorComputeStatus,
} from "./univariateCalculus";
import {
  compileOperatorGpuPlan,
  evaluateOperatorOnWebGpu,
  isWebGpuComputeAvailable,
} from "./univariateGpuCompute";
import type {
  OperatorWorkerRequest,
  OperatorWorkerResponse,
} from "./univariateWorkerProtocol";

const CHUNK_SIZE = 16;

function quantizeX(x: number): number {
  if (!Number.isFinite(x)) return Number.NaN;
  if (x === 0) return 0;
  return Number(x.toPrecision(11));
}

function createYieldFn(): () => Promise<void> {
  if (typeof MessageChannel !== "undefined") {
    return () =>
      new Promise<void>((resolve) => {
        const mc = new MessageChannel();
        mc.port1.onmessage = () => {
          mc.port1.close();
          mc.port2.close();
          resolve();
        };
        mc.port2.postMessage(null);
      });
  }
  return () => new Promise<void>((resolve) => setTimeout(resolve, 0));
}

const yieldLoop = createYieldFn();

export class UnivariateWorkerRuntime {
  private cancelledRequests = new Set<number>();
  private activeSlotRequest = new Map<string, number>();
  private compiledCache = new Map<string, CompiledUnivariateOperator>();
  private pointCache = new Map<string, Map<number, number>>();
  private emit: (
    msg: OperatorWorkerResponse,
    transfer?: Transferable[],
  ) => void;

  constructor(
    emit: (msg: OperatorWorkerResponse, transfer?: Transferable[]) => void,
  ) {
    this.emit = emit;
  }

  public handleMessage(msg: OperatorWorkerRequest): void {
    if (msg.type === "cancel") {
      this.cancelledRequests.add(msg.requestId);
      if (this.cancelledRequests.size > 256) {
        const oldest = this.cancelledRequests.values().next().value;
        if (oldest !== undefined) this.cancelledRequests.delete(oldest);
      }
      return;
    }

    if (msg.type === "invalidate") {
      if (msg.specKey) {
        this.pointCache.delete(msg.specKey);
        for (const k of this.compiledCache.keys()) {
          if (k.startsWith(`${msg.specKey}@@`)) {
            this.compiledCache.delete(k);
          }
        }
      } else {
        this.pointCache.clear();
        this.compiledCache.clear();
      }
      return;
    }

    if (msg.type === "evaluate") {
      this.activeSlotRequest.set(msg.slotId, msg.requestId);
      void this.runEvaluate(msg);
    }
  }

  private isCancelled(requestId: number, slotId: string): boolean {
    if (this.cancelledRequests.has(requestId)) return true;
    const latest = this.activeSlotRequest.get(slotId);
    return latest !== undefined && latest !== requestId;
  }

  private getCompiledCached(
    specKey: string,
    expression: string,
    fnName: string,
    op: Parameters<typeof compileUnivariateOperator>[2],
    paramValues: Record<string, number> | undefined,
    subIntervals: number,
  ): CompiledUnivariateOperator {
    const cacheKey = `${specKey}@@sub=${subIntervals}`;
    const hit = this.compiledCache.get(cacheKey);
    if (hit) {
      // Refresh LRU position
      this.compiledCache.delete(cacheKey);
      this.compiledCache.set(cacheKey, hit);
      return hit;
    }
    const compiled = compileUnivariateOperator(
      expression,
      fnName,
      op,
      paramValues,
      {
        subIntervals,
      },
    );
    if (this.compiledCache.size >= OPERATOR_COMPUTE_LIMITS.maxCachedSpecs * 2) {
      const oldest = this.compiledCache.keys().next().value;
      if (oldest !== undefined) this.compiledCache.delete(oldest);
    }
    this.compiledCache.set(cacheKey, compiled);
    return compiled;
  }

  private getSpecPointCache(specKey: string): Map<number, number> {
    let map = this.pointCache.get(specKey);
    if (map) {
      this.pointCache.delete(specKey);
      this.pointCache.set(specKey, map);
      return map;
    }
    if (this.pointCache.size >= OPERATOR_COMPUTE_LIMITS.maxCachedSpecs) {
      const oldest = this.pointCache.keys().next().value;
      if (oldest !== undefined) this.pointCache.delete(oldest);
    }
    map = new Map<number, number>();
    this.pointCache.set(specKey, map);
    return map;
  }

  private setSpecCachedPoint(
    cache: Map<number, number>,
    x: number,
    y: number,
  ): void {
    const qx = quantizeX(x);
    if (!Number.isFinite(qx)) return;
    if (cache.size >= OPERATOR_COMPUTE_LIMITS.maxCachedPointsPerSpec) {
      cache.clear();
    }
    cache.set(qx, y);
  }

  private getSpecCachedPoint(
    cache: Map<number, number>,
    x: number,
  ): number | undefined {
    const qx = quantizeX(x);
    if (!Number.isFinite(qx)) return undefined;
    return cache.get(qx);
  }

  private postResult(
    req: Extract<OperatorWorkerRequest, { type: "evaluate" }>,
    compiled: CompiledUnivariateOperator,
    xs: Float64Array,
    ys: Float64Array,
    status: OperatorComputeStatus,
    progress: number,
    isPartial: boolean,
    elapsedMs: number,
    evaluations: number,
    backend: OperatorComputeBackend = "worker-f64",
  ): void {
    const xsCopy = xs.slice();
    const ysCopy = ys.slice();
    this.emit(
      {
        type: "result",
        requestId: req.requestId,
        slotId: req.slotId,
        specKey: req.specKey,
        xMin: req.xMin,
        xMax: req.xMax,
        ok: compiled.ok,
        status,
        progress,
        backend,
        isPartial,
        xs: xsCopy.buffer,
        ys: ysCopy.buffer,
        label: compiled.label,
        shortLabel: compiled.shortLabel,
        tex: compiled.tex,
        isInteger: compiled.isInteger,
        effectiveDirection: compiled.effectiveDirection,
        basePointValues: compiled.basePointValues,
        usedSymbolic: compiled.usedSymbolic,
        error: compiled.error,
        warning: compiled.warning,
        elapsedMs,
        evaluations,
      },
      [xsCopy.buffer, ysCopy.buffer],
    );
  }

  private async runEvaluate(
    req: Extract<OperatorWorkerRequest, { type: "evaluate" }>,
  ): Promise<void> {
    const tStart = performance.now();
    let evaluations = 0;

    // Yield once before heavy work so burst updates supersede cleanly
    await yieldLoop();
    if (this.isCancelled(req.requestId, req.slotId)) {
      this.emit({
        type: "cancelled",
        requestId: req.requestId,
        slotId: req.slotId,
      });
      return;
    }

    const intOrd = isIntegerOrder(req.op.order);
    const compiledFine = this.getCompiledCached(
      req.specKey,
      req.expression,
      req.fnName,
      req.op,
      req.paramValues,
      OPERATOR_COMPUTE_LIMITS.pass2SubIntervals,
    );

    if (!compiledFine.ok || !compiledFine.evaluator) {
      const labels = formatOperatorLabel(req.fnName, req.op);
      const emptyX = new Float64Array(0);
      const emptyY = new Float64Array(0);
      this.postResult(
        req,
        {
          ...compiledFine,
          label: compiledFine.label || labels.label,
          shortLabel: compiledFine.shortLabel || labels.shortLabel,
          tex: compiledFine.tex || labels.tex,
        },
        emptyX,
        emptyY,
        "error",
        1,
        false,
        performance.now() - tStart,
        0,
      );
      return;
    }

    const isFastSymbolic =
      intOrd &&
      req.op.kind === "derivative" &&
      compiledFine.usedSymbolic &&
      !req.forceProgressive;

    const includeBaseClusters = !intOrd || req.op.kind === "integral";
    const fineCache = this.getSpecPointCache(req.specKey);

    // Optional WebGPU Compute acceleration (runs inside Worker, zero main-thread blocking)
    if (
      req.allowWebGpuCompute &&
      !req.forceProgressive &&
      isWebGpuComputeAvailable()
    ) {
      const plan = compileOperatorGpuPlan(
        req.expression,
        req.op,
        req.paramValues,
      );
      if (plan) {
        const countGpu = Math.min(
          OPERATOR_COMPUTE_LIMITS.pass2Points,
          Math.max(140, Math.round(req.viewportWidthPx * 0.45)),
        );
        let curXs: Float64Array = buildSamplingGrid(
          req.xMin,
          req.xMax,
          countGpu,
          req.op.basePoint,
          includeBaseClusters,
        );
        const baseDerivs = compiledFine.basePointValues.map((bp) => bp.value);
        const gpuYs = await evaluateOperatorOnWebGpu(plan, curXs, {
          subIntervals: OPERATOR_COMPUTE_LIMITS.pass2SubIntervals,
          baseDerivs,
        });
        if (this.isCancelled(req.requestId, req.slotId)) {
          this.emit({
            type: "cancelled",
            requestId: req.requestId,
            slotId: req.slotId,
          });
          return;
        }
        if (gpuYs) {
          let curYs: Float64Array = gpuYs;
          const refineXs = selectAdaptiveRefinementXs(
            curXs,
            curYs,
            req.ySpanHint,
            Math.min(
              120,
              OPERATOR_COMPUTE_LIMITS.maxTotalPoints - curXs.length,
            ),
          );
          if (refineXs.length > 0) {
            const refineYs = await evaluateOperatorOnWebGpu(plan, refineXs, {
              subIntervals: OPERATOR_COMPUTE_LIMITS.pass2SubIntervals,
              baseDerivs,
            });
            if (this.isCancelled(req.requestId, req.slotId)) {
              this.emit({
                type: "cancelled",
                requestId: req.requestId,
                slotId: req.slotId,
              });
              return;
            }
            if (refineYs) {
              const merged = mergeSortedSamples(
                curXs,
                curYs,
                refineXs,
                refineYs,
              );
              curXs = merged.xs;
              curYs = merged.ys;
            }
          }
          for (let i = 0; i < curXs.length; i++) {
            this.setSpecCachedPoint(fineCache, curXs[i], curYs[i]);
          }
          this.postResult(
            req,
            compiledFine,
            curXs,
            curYs,
            "complete",
            1,
            false,
            performance.now() - tStart,
            curXs.length,
            "webgpu-compute",
          );
          return;
        }
      }
    }

    // Pass 1: Fast progressive coarse preview for integrals & fractional operators
    if (!isFastSymbolic) {
      const compiledCoarse = this.getCompiledCached(
        req.specKey,
        req.expression,
        req.fnName,
        req.op,
        req.paramValues,
        OPERATOR_COMPUTE_LIMITS.pass1SubIntervals,
      );
      const evalCoarse = compiledCoarse.evaluator ?? compiledFine.evaluator;
      const count1 = Math.min(
        OPERATOR_COMPUTE_LIMITS.pass1Points,
        Math.max(48, Math.round(req.viewportWidthPx / 12)),
      );
      const xs1 = buildSamplingGrid(
        req.xMin,
        req.xMax,
        count1,
        req.op.basePoint,
        includeBaseClusters,
      );
      const ys1 = new Float64Array(xs1.length);

      for (let i = 0; i < xs1.length; i += CHUNK_SIZE) {
        if (this.isCancelled(req.requestId, req.slotId)) {
          this.emit({
            type: "cancelled",
            requestId: req.requestId,
            slotId: req.slotId,
          });
          return;
        }
        const end = Math.min(xs1.length, i + CHUNK_SIZE);
        for (let j = i; j < end; j++) {
          const cachedY = this.getSpecCachedPoint(fineCache, xs1[j]);
          if (cachedY !== undefined) {
            ys1[j] = cachedY;
          } else {
            ys1[j] = evalCoarse(xs1[j]);
            evaluations++;
          }
        }
        if (end < xs1.length) {
          await yieldLoop();
        }
      }

      if (this.isCancelled(req.requestId, req.slotId)) {
        this.emit({
          type: "cancelled",
          requestId: req.requestId,
          slotId: req.slotId,
        });
        return;
      }

      this.postResult(
        req,
        compiledCoarse,
        xs1,
        ys1,
        "progressive",
        0.35,
        true,
        performance.now() - tStart,
        evaluations,
      );
    }

    // Pass 2: Full-accuracy quadrature / symbolic + cached reuse
    const evalFine = compiledFine.evaluator;
    const count2 = Math.min(
      OPERATOR_COMPUTE_LIMITS.pass2Points,
      Math.max(140, Math.round(req.viewportWidthPx * 0.45)),
    );
    let curXs: Float64Array = buildSamplingGrid(
      req.xMin,
      req.xMax,
      count2,
      req.op.basePoint,
      includeBaseClusters,
    );
    let curYs: Float64Array = new Float64Array(curXs.length);
    let lastProgressPostMs = performance.now();

    for (let i = 0; i < curXs.length; i += CHUNK_SIZE) {
      if (this.isCancelled(req.requestId, req.slotId)) {
        this.emit({
          type: "cancelled",
          requestId: req.requestId,
          slotId: req.slotId,
        });
        return;
      }
      if (
        evaluations >= OPERATOR_COMPUTE_LIMITS.maxEvaluationsPerJob ||
        performance.now() - tStart > OPERATOR_COMPUTE_LIMITS.maxJobWallMs
      ) {
        // Fill remaining uncomputed entries cleanly with NaN on budget limit
        for (let k = i; k < curXs.length; k++) {
          const hit = this.getSpecCachedPoint(fineCache, curXs[k]);
          curYs[k] = hit !== undefined ? hit : Number.NaN;
        }
        break;
      }
      const end = Math.min(curXs.length, i + CHUNK_SIZE);
      for (let j = i; j < end; j++) {
        const hit = this.getSpecCachedPoint(fineCache, curXs[j]);
        if (hit !== undefined) {
          curYs[j] = hit;
        } else {
          const val = evalFine(curXs[j]);
          curYs[j] = val;
          this.setSpecCachedPoint(fineCache, curXs[j], val);
          evaluations++;
        }
      }
      if (end < curXs.length) {
        await yieldLoop();
        const now = performance.now();
        if (!isFastSymbolic && now - lastProgressPostMs > 160 && i > 0) {
          const frac = 0.35 + 0.45 * (end / curXs.length);
          this.emit({
            type: "progress",
            requestId: req.requestId,
            slotId: req.slotId,
            specKey: req.specKey,
            progress: Math.min(0.8, Number(frac.toFixed(2))),
            evaluations,
          });
          lastProgressPostMs = now;
        }
      }
    }

    // Adaptive refinement passes around steep gradients, boundaries, and poles
    for (
      let pass = 0;
      pass < OPERATOR_COMPUTE_LIMITS.maxAdaptivePasses;
      pass++
    ) {
      if (this.isCancelled(req.requestId, req.slotId)) {
        this.emit({
          type: "cancelled",
          requestId: req.requestId,
          slotId: req.slotId,
        });
        return;
      }
      const remainingEvalBudget =
        OPERATOR_COMPUTE_LIMITS.maxEvaluationsPerJob - evaluations;
      const remainingPointBudget =
        OPERATOR_COMPUTE_LIMITS.maxTotalPoints - curXs.length;
      const elapsed = performance.now() - tStart;
      if (
        remainingEvalBudget < 12 ||
        remainingPointBudget < 12 ||
        elapsed > OPERATOR_COMPUTE_LIMITS.maxJobWallMs * 0.85
      ) {
        break;
      }

      const refineMax = Math.min(
        remainingEvalBudget,
        remainingPointBudget,
        pass === 0 ? 110 : 70,
      );
      const addXs = selectAdaptiveRefinementXs(
        curXs,
        curYs,
        req.ySpanHint,
        refineMax,
      );
      if (addXs.length === 0) break;

      const addYs = new Float64Array(addXs.length);
      for (let i = 0; i < addXs.length; i += CHUNK_SIZE) {
        if (this.isCancelled(req.requestId, req.slotId)) {
          this.emit({
            type: "cancelled",
            requestId: req.requestId,
            slotId: req.slotId,
          });
          return;
        }
        const end = Math.min(addXs.length, i + CHUNK_SIZE);
        for (let j = i; j < end; j++) {
          const hit = this.getSpecCachedPoint(fineCache, addXs[j]);
          if (hit !== undefined) {
            addYs[j] = hit;
          } else {
            const val = evalFine(addXs[j]);
            addYs[j] = val;
            this.setSpecCachedPoint(fineCache, addXs[j], val);
            evaluations++;
          }
        }
        if (end < addXs.length) {
          await yieldLoop();
        }
      }

      const merged = mergeSortedSamples(curXs, curYs, addXs, addYs);
      curXs = merged.xs;
      curYs = merged.ys;
    }

    if (this.isCancelled(req.requestId, req.slotId)) {
      this.emit({
        type: "cancelled",
        requestId: req.requestId,
        slotId: req.slotId,
      });
      return;
    }

    this.postResult(
      req,
      compiledFine,
      curXs,
      curYs,
      "complete",
      1,
      false,
      performance.now() - tStart,
      evaluations,
    );
  }
}
