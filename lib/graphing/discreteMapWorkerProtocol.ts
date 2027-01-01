import type {
  AttractorCloudResult,
  AttractorDensityHeatmapResult,
  DiscreteBasinResult,
  DiscreteLyapunovResult,
  PeriodicOrbitAnalysis,
} from "./discreteMapEngine"
import type { OdeInitialCondition, RampId, WorldBounds } from "./types"

export type DiscreteMapJobKind = "basins" | "attractor" | "periodic" | "lyapunov"

export type DiscreteMapWorkerJob =
  | {
      kind: "basins"
      itemId: string
      xExpr: string
      yExpr: string
      params: Record<string, number>
      bounds: WorldBounds
      width: number
      height: number
      periodicOrbits: PeriodicOrbitAnalysis[]
      escapeRadius: number
      maxIterations: number
      opacity: number
      attractorReferencePoints: Array<{ x: number; y: number }>
      progressive: boolean
    }
  | {
      kind: "attractor"
      itemId: string
      xExpr: string
      yExpr: string
      params: Record<string, number>
      initialConditions: OdeInitialCondition[]
      bounds: WorldBounds
      iterations: number
      transient: number
      escapeRadius: number
      maxPointsCap: number
      buildHeatmap: boolean
      heatmapWidth: number
      heatmapHeight: number
      rampId: RampId
      heatmapOpacity: number
    }
  | {
      kind: "periodic"
      itemId: string
      xExpr: string
      yExpr: string
      params: Record<string, number>
      bounds: WorldBounds
      maxPeriod: number
      escapeRadius: number
      extraSeeds: Array<{ x: number; y: number }>
    }
  | {
      kind: "lyapunov"
      itemId: string
      xExpr: string
      yExpr: string
      params: Record<string, number>
      x0: number
      y0: number
      transient: number
      sampleSteps: number
      escapeRadius: number
    }

export type DiscreteMapWorkerRequest =
  | { type: "run"; gen: number; job: DiscreteMapWorkerJob }
  | { type: "cancel"; key: string; gen?: number }

export type DiscreteMapWorkerResponse =
  | {
      type: "progress"
      gen: number
      itemId: string
      kind: DiscreteMapJobKind
      fraction: number
      label: string
      basin?: DiscreteBasinResult
    }
  | {
      type: "done"
      gen: number
      itemId: string
      kind: DiscreteMapJobKind
      basin?: DiscreteBasinResult
      attractorCloud?: AttractorCloudResult
      attractorHeatmap?: AttractorDensityHeatmapResult
      periodic?: PeriodicOrbitAnalysis[]
      lyapunov?: DiscreteLyapunovResult
    }
  | {
      type: "error"
      gen: number
      itemId: string
      kind: DiscreteMapJobKind
      message: string
    }
