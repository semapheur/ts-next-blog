import { compile } from "mathjs"
import {
  buildAttractorDensityHeatmap,
  buildBasinTexture,
  computeDiscreteLyapunov,
  findPeriodicOrbits,
  sampleDiscreteAttractor,
} from "./discreteMapEngine"
import type { Scalar2DEvaluator } from "./mathEngine"
import type {
  DiscreteMapWorkerRequest,
  DiscreteMapWorkerResponse,
} from "./discreteMapWorkerProtocol"

function compileDiscreteMap(
  xExpr: string,
  yExpr: string,
  params: Record<string, number>,
): { f: Scalar2DEvaluator; g: Scalar2DEvaluator } | null {
  try {
    const nx = xExpr.trim().replaceAll("π", "pi").replaceAll("−", "-").replaceAll("·", "*")
    const ny = yExpr.trim().replaceAll("π", "pi").replaceAll("−", "-").replaceAll("·", "*")
    if (!nx || !ny) return null
    const fx = compile(nx)
    const fy = compile(ny)
    const scope: Record<string, number> = {
      pi: Math.PI,
      e: Math.E,
      tau: Math.PI * 2,
      ...params,
      x: 0,
      y: 0,
    }
    const makeEval = (c: { evaluate: (s: Record<string, number>) => unknown }): Scalar2DEvaluator => {
      return (x: number, y: number) => {
        scope.x = x
        scope.y = y
        try {
          const v = c.evaluate(scope)
          return typeof v === "number" && Number.isFinite(v) ? v : Number.NaN
        } catch {
          return Number.NaN
        }
      }
    }
    return { f: makeEval(fx), g: makeEval(fy) }
  } catch {
    return null
  }
}

export class DiscreteMapWorkerRuntime {
  private activeGenByKey = new Map<string, number>()

  constructor(
    private readonly emit: (msg: DiscreteMapWorkerResponse, transfer?: Transferable[]) => void,
  ) {}

  handleMessage(req: DiscreteMapWorkerRequest): void {
    if (req.type === "cancel") {
      const cur = this.activeGenByKey.get(req.key)
      if (req.gen === undefined || cur === req.gen) {
        this.activeGenByKey.delete(req.key)
      }
      return
    }

    const gen = req.gen
    const job = req.job
    const key = `${job.itemId}:${job.kind}`
    this.activeGenByKey.set(key, gen)
    const isCancelled = () => this.activeGenByKey.get(key) !== gen

    try {
      const compiled = compileDiscreteMap(job.xExpr, job.yExpr, job.params)
      if (!compiled) {
        if (!isCancelled()) {
          this.emit({
            type: "error",
            gen,
            itemId: job.itemId,
            kind: job.kind,
            message: "Invalid discrete map expression",
          })
        }
        return
      }
      const { f, g } = compiled

      if (job.kind === "basins") {
        const targetW = Math.max(24, Math.min(280, Math.round(job.width)))
        const targetH = Math.max(24, Math.min(280, Math.round(job.height)))
        const coarseW = Math.max(24, Math.min(56, Math.round(targetW * 0.45)))
        const coarseH = Math.max(24, Math.round((coarseW * targetH) / Math.max(1, targetW)))
        const passes =
          job.progressive && targetW > 64
            ? [
                { w: coarseW, h: coarseH, iters: Math.min(job.maxIterations, 40) },
                { w: targetW, h: targetH, iters: job.maxIterations },
              ]
            : [{ w: targetW, h: targetH, iters: job.maxIterations }]

        for (let i = 0; i < passes.length; i++) {
          if (isCancelled()) return
          const p = passes[i]
          const isFinal = i === passes.length - 1
          const basin = buildBasinTexture(
            f,
            g,
            job.bounds,
            p.w,
            p.h,
            job.periodicOrbits,
            job.escapeRadius,
            p.iters,
            job.opacity,
            job.attractorReferencePoints,
          )
          if (isCancelled()) return
          const transfer: Transferable[] = [basin.data.buffer]
          if (isFinal) {
            this.emit({ type: "done", gen, itemId: job.itemId, kind: job.kind, basin }, transfer)
          } else {
            this.emit(
              {
                type: "progress",
                gen,
                itemId: job.itemId,
                kind: job.kind,
                fraction: (i + 1) / passes.length,
                label: `Refining ${p.w}×${p.h} → ${targetW}×${targetH}`,
                basin,
              },
              transfer,
            )
          }
        }
        return
      }

      if (job.kind === "attractor") {
        const cloud = sampleDiscreteAttractor(
          f,
          g,
          job.initialConditions,
          job.bounds,
          job.iterations,
          job.transient,
          job.escapeRadius,
          job.maxPointsCap,
        )
        if (isCancelled()) return
        const attractorHeatmap = job.buildHeatmap
          ? buildAttractorDensityHeatmap(
              cloud.points,
              job.bounds,
              job.heatmapWidth,
              job.heatmapHeight,
              job.rampId,
              job.heatmapOpacity,
            )
          : undefined
        if (isCancelled()) return
        const transfer: Transferable[] = attractorHeatmap ? [attractorHeatmap.data.buffer] : []
        this.emit(
          {
            type: "done",
            gen,
            itemId: job.itemId,
            kind: job.kind,
            attractorCloud: cloud,
            attractorHeatmap,
          },
          transfer,
        )
        return
      }

      if (job.kind === "periodic") {
        const periodic = findPeriodicOrbits(
          f,
          g,
          job.bounds,
          job.maxPeriod,
          job.escapeRadius,
          job.extraSeeds,
        )
        if (!isCancelled()) {
          this.emit({ type: "done", gen, itemId: job.itemId, kind: job.kind, periodic })
        }
        return
      }

      if (job.kind === "lyapunov") {
        const lyapunov = computeDiscreteLyapunov(
          f,
          g,
          job.x0,
          job.y0,
          job.transient,
          job.sampleSteps,
          job.escapeRadius,
        )
        if (!isCancelled()) {
          this.emit({ type: "done", gen, itemId: job.itemId, kind: job.kind, lyapunov })
        }
      }
    } catch (err) {
      if (!isCancelled()) {
        this.emit({
          type: "error",
          gen,
          itemId: job.itemId,
          kind: job.kind,
          message: err instanceof Error ? err.message : "Discrete map computation failed",
        })
      }
    }
  }
}
