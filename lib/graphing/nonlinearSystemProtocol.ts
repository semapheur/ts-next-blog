import type { NonlinearSystemResult } from "./nonlinearSystemEngine"
import type { NonlinearSystemItem, WorldBounds } from "./types"

export interface NonlinearWorkerSolveRequest {
  type: "solve"
  requestId: number
  systemId: string
  solverKey: string
  item: NonlinearSystemItem
  bounds: WorldBounds
  paramValues?: Record<string, number>
}

export interface NonlinearWorkerCancelRequest {
  type: "cancel"
  requestId: number
}

export type NonlinearWorkerRequest =
  | NonlinearWorkerSolveRequest
  | NonlinearWorkerCancelRequest

export interface NonlinearWorkerResultResponse {
  type: "result"
  requestId: number
  systemId: string
  solverKey: string
  result: NonlinearSystemResult
}

export interface NonlinearWorkerCancelledResponse {
  type: "cancelled"
  requestId: number
  systemId: string
}

export interface NonlinearWorkerErrorResponse {
  type: "error"
  requestId: number
  systemId: string
  solverKey: string
  message: string
}

export type NonlinearWorkerResponse =
  | NonlinearWorkerResultResponse
  | NonlinearWorkerCancelledResponse
  | NonlinearWorkerErrorResponse
