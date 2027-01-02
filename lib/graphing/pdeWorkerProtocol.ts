import type { Pde3DItem, PdeSolutionField } from "./pdeTypes"

export type PdeWorkerRequest =
  | {
      type: "solve"
      gen: number
      itemId: string
      item: Pde3DItem
      paramValues: Record<string, number>
      solverHash: string
    }
  | {
      type: "cancel"
      itemId?: string
      gen?: number
    }

export type PdeWorkerResponse =
  | {
      type: "progress"
      gen: number
      itemId: string
      fraction: number
      label: string
      partial?: PdeSolutionField
    }
  | {
      type: "done"
      gen: number
      itemId: string
      solution: PdeSolutionField
    }
  | {
      type: "error"
      gen: number
      itemId: string
      message: string
    }
