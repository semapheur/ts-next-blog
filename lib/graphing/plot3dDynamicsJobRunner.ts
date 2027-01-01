import { compile } from "mathjs"
import {
  computeBasinSliceCpu3D,
  computeBifurcationStep3D,
  computeFtleSliceCpu3D,
  computeLyapunovTrajectory3D,
  detectAndClassifyAttractors3D,
  formatFiniteTimeNote,
  type BifurcationEqPoint,
  type BifurcationSamplePoint,
} from "./plot3dDynamicsEngine"
import type { Scalar3DEvaluator } from "./plot3dOdeEngine"
import type {
  Dynamics3DWorkerRequest,
  Dynamics3DWorkerResponse,
} from "./plot3dDynamicsWorkerProtocol"

function compileVectorField(
  pExpr: string,
  qExpr: string,
  rExpr: string,
  params: Record<string, number>,
): { pFn: Scalar3DEvaluator; qFn: Scalar3DEvaluator; rFn: Scalar3DEvaluator } | null {
  try {
    const pC = compile(pExpr)
    const qC = compile(qExpr)
    const rC = compile(rExpr)
    const scope: Record<string, number> = { ...params, x: 0, y: 0, z: 0 }
    const makeFn = (compiled: { evaluate: (s: Record<string, number>) => unknown }): Scalar3DEvaluator => {
      return (x: number, y: number, z: number) => {
        scope.x = x
        scope.y = y
        scope.z = z
        try {
          const v = compiled.evaluate(scope)
          return typeof v === "number" && Number.isFinite(v) ? v : Number.NaN
        } catch {
          return Number.NaN
        }
      }
    }
    return { pFn: makeFn(pC), qFn: makeFn(qC), rFn: makeFn(rC) }
  } catch {
    return null
  }
}

export class Plot3dDynamicsWorkerRuntime {
  private activeGen = 0
  private cancelledGen = -1

  constructor(private readonly emit: (msg: Dynamics3DWorkerResponse) => void) {}

  handleMessage(req: Dynamics3DWorkerRequest): void {
    if (req.type === "cancel") {
      this.cancelledGen = req.gen ?? this.activeGen
      return
    }
    this.activeGen = req.gen
    const gen = req.gen
    const job = req.job
    const isCancelled = () => this.cancelledGen >= gen || this.activeGen !== gen

    try {
      if (job.kind === "basinSlice") {
        const fns = compileVectorField(job.pExpr, job.qExpr, job.rExpr, job.params)
        if (!fns) {
          this.emit({ type: "error", gen, itemId: job.itemId, kind: job.kind, message: "Invalid vector field expressions" })
          return
        }
        const targetRes = Math.max(10, Math.min(72, Math.round(job.config.resolution)))
        const passes = job.progressive && targetRes > 18 ? [14, targetRes] : [targetRes]
        for (let p = 0; p < passes.length; p++) {
          if (isCancelled()) return
          const res = passes[p]
          const isFinal = p === passes.length - 1
          const result = computeBasinSliceCpu3D(
            fns.pFn,
            fns.qFn,
            fns.rFn,
            job.bounds,
            job.equilibria,
            { ...job.config, adaptiveRefinement: isFinal ? job.config.adaptiveRefinement : false },
            res,
          )
          if (isCancelled()) return
          if (isFinal) {
            this.emit({ type: "done", gen, itemId: job.itemId, kind: job.kind, basinSlice: result })
          } else {
            this.emit({
              type: "progress",
              gen,
              itemId: job.itemId,
              kind: job.kind,
              fraction: (p + 1) / passes.length,
              label: `Refining ${res}² → ${targetRes}²`,
              basinSlice: result,
            })
          }
        }
        return
      }

      if (job.kind === "ftleSlice") {
        const fns = compileVectorField(job.pExpr, job.qExpr, job.rExpr, job.params)
        if (!fns) {
          this.emit({ type: "error", gen, itemId: job.itemId, kind: job.kind, message: "Invalid vector field expressions" })
          return
        }
        const targetRes = Math.max(10, Math.min(64, Math.round(job.resolution)))
        const passes = job.progressive && targetRes > 16 ? [12, targetRes] : [targetRes]
        for (let p = 0; p < passes.length; p++) {
          if (isCancelled()) return
          const res = passes[p]
          const isFinal = p === passes.length - 1
          const result = computeFtleSliceCpu3D(
            fns.pFn,
            fns.qFn,
            fns.rFn,
            job.bounds,
            job.axis,
            job.offset,
            res,
            job.horizon,
          )
          if (isCancelled()) return
          if (isFinal) {
            this.emit({ type: "done", gen, itemId: job.itemId, kind: job.kind, ftleSlice: result })
          } else {
            this.emit({
              type: "progress",
              gen,
              itemId: job.itemId,
              kind: job.kind,
              fraction: (p + 1) / passes.length,
              label: `Refining FTLE ${res}² → ${targetRes}²`,
              ftleSlice: result,
            })
          }
        }
        return
      }

      if (job.kind === "attractors") {
        const fns = compileVectorField(job.pExpr, job.qExpr, job.rExpr, job.params)
        if (!fns) {
          this.emit({ type: "error", gen, itemId: job.itemId, kind: job.kind, message: "Invalid vector field expressions" })
          return
        }
        const attractors = detectAndClassifyAttractors3D(
          fns.pFn,
          fns.qFn,
          fns.rFn,
          job.bounds,
          job.equilibria,
          job.seeds,
          job.config,
        )
        if (!isCancelled()) {
          this.emit({ type: "done", gen, itemId: job.itemId, kind: job.kind, attractors })
        }
        return
      }

      if (job.kind === "lyapunov") {
        const fns = compileVectorField(job.pExpr, job.qExpr, job.rExpr, job.params)
        if (!fns) {
          this.emit({ type: "error", gen, itemId: job.itemId, kind: job.kind, message: "Invalid vector field expressions" })
          return
        }
        const lyapunov = computeLyapunovTrajectory3D(fns.pFn, fns.qFn, fns.rFn, job.start, {
          horizon: job.horizon,
          transientTime: job.transientTime,
          renormInterval: job.renormInterval,
          fullSpectrum: job.fullSpectrum,
        })
        if (!isCancelled()) {
          this.emit({ type: "done", gen, itemId: job.itemId, kind: job.kind, lyapunov })
        }
        return
      }

      if (job.kind === "bifurcation") {
        const cfg = job.config
        const total = Math.max(4, Math.min(120, Math.round(cfg.steps)))
        const pMin = cfg.paramMin
        const pMax = cfg.paramMax
        const samples: BifurcationSamplePoint[] = []
        const eqBranches: BifurcationEqPoint[] = []
        const lyapunovCurve: Array<{ param: number; lle: number }> = []
        let seed = job.seed

        const pCompiled = compile(job.pExpr)
        const qCompiled = compile(job.qExpr)
        const rCompiled = compile(job.rExpr)

        const buildField = (paramVal: number) => {
          const scope: Record<string, number> = {
            ...job.params,
            [cfg.parameterName]: paramVal,
            x: 0,
            y: 0,
            z: 0,
          }
          const makeFn = (compiled: { evaluate: (s: Record<string, number>) => unknown }): Scalar3DEvaluator => {
            return (x: number, y: number, z: number) => {
              scope.x = x
              scope.y = y
              scope.z = z
              try {
                const v = compiled.evaluate(scope)
                return typeof v === "number" && Number.isFinite(v) ? v : Number.NaN
              } catch {
                return Number.NaN
              }
            }
          }
          return { pFn: makeFn(pCompiled), qFn: makeFn(qCompiled), rFn: makeFn(rCompiled) }
        }

        const emitEvery = Math.max(1, Math.floor(total / 12))
        for (let i = 0; i < total; i++) {
          if (isCancelled()) return
          const t = total > 1 ? i / (total - 1) : 0
          const paramVal = pMin + t * (pMax - pMin)
          const stepRes = computeBifurcationStep3D(
            buildField,
            paramVal,
            job.bounds,
            cfg,
            seed,
            job.poincareConfig,
          )
          samples.push(...stepRes.samples)
          eqBranches.push(...stepRes.eqBranches)
          if (stepRes.lle !== null && Number.isFinite(stepRes.lle)) {
            lyapunovCurve.push({ param: paramVal, lle: stepRes.lle })
          }
          seed = stepRes.nextSeed

          const payload = {
            parameterName: cfg.parameterName,
            paramMin: pMin,
            paramMax: pMax,
            observable: cfg.observable,
            samples: [...samples],
            eqBranches: [...eqBranches],
            lyapunovCurve: [...lyapunovCurve],
            stepsCompleted: i + 1,
            totalSteps: total,
            note: `${formatFiniteTimeNote(cfg.transientTime + cfg.sampleTime)} · Sweep ${i + 1}/${total}`,
          }
          if (i === total - 1) {
            this.emit({ type: "done", gen, itemId: job.itemId, kind: job.kind, bifurcation: payload })
          } else if (i % emitEvery === 0) {
            this.emit({
              type: "progress",
              gen,
              itemId: job.itemId,
              kind: job.kind,
              fraction: (i + 1) / total,
              label: `Sweeping ${cfg.parameterName} = ${paramVal.toFixed(2)}`,
              bifurcation: payload,
            })
          }
        }
      }
    } catch (err) {
      if (!isCancelled()) {
        this.emit({
          type: "error",
          gen,
          itemId: job.itemId,
          kind: job.kind,
          message: err instanceof Error ? err.message : "Analysis computation failed",
        })
      }
    }
  }
}
