import type { EquilibriumAnalysis3D } from "./plot3dOdeEngine"
import type {
  BasinSliceResult3D,
  BifurcationSweepResult3D,
  DetectedAttractor3D,
  FtleSliceResult3D,
  LyapunovResult3D,
} from "./plot3dDynamicsEngine"
import type {
  Attractors3DConfig,
  Basins3DConfig,
  Bifurcation3DConfig,
  Bounds3D,
  Dynamics3DSliceAxis,
  Poincare3DConfig,
  Vec3,
} from "./plot3dTypes"

export type Dynamics3DWorkerJob =
  | {
      kind: "basinSlice"
      itemId: string
      pExpr: string
      qExpr: string
      rExpr: string
      params: Record<string, number>
      bounds: Bounds3D
      equilibria: EquilibriumAnalysis3D[]
      config: Basins3DConfig
      progressive: boolean
    }
  | {
      kind: "ftleSlice"
      itemId: string
      pExpr: string
      qExpr: string
      rExpr: string
      params: Record<string, number>
      bounds: Bounds3D
      axis: Dynamics3DSliceAxis
      offset: number
      resolution: number
      horizon: number
      progressive: boolean
    }
  | {
      kind: "attractors"
      itemId: string
      pExpr: string
      qExpr: string
      rExpr: string
      params: Record<string, number>
      bounds: Bounds3D
      equilibria: EquilibriumAnalysis3D[]
      seeds: Vec3[]
      config: Attractors3DConfig
    }
  | {
      kind: "lyapunov"
      itemId: string
      pExpr: string
      qExpr: string
      rExpr: string
      params: Record<string, number>
      start: Vec3
      horizon: number
      transientTime: number
      renormInterval: number
      fullSpectrum: boolean
    }
  | {
      kind: "bifurcation"
      itemId: string
      pExpr: string
      qExpr: string
      rExpr: string
      params: Record<string, number>
      bounds: Bounds3D
      seed: Vec3
      config: Bifurcation3DConfig
      poincareConfig?: Poincare3DConfig
    }

export type Dynamics3DWorkerRequest =
  | { type: "run"; gen: number; job: Dynamics3DWorkerJob }
  | { type: "cancel"; gen?: number }

export type Dynamics3DWorkerResponse =
  | {
      type: "progress"
      gen: number
      itemId: string
      kind: Dynamics3DWorkerJob["kind"]
      fraction: number
      label: string
      basinSlice?: BasinSliceResult3D
      ftleSlice?: FtleSliceResult3D
      bifurcation?: BifurcationSweepResult3D
    }
  | {
      type: "done"
      gen: number
      itemId: string
      kind: Dynamics3DWorkerJob["kind"]
      basinSlice?: BasinSliceResult3D
      ftleSlice?: FtleSliceResult3D
      attractors?: DetectedAttractor3D[]
      lyapunov?: LyapunovResult3D
      bifurcation?: BifurcationSweepResult3D
    }
  | {
      type: "error"
      gen: number
      itemId: string
      kind: Dynamics3DWorkerJob["kind"]
      message: string
    }
