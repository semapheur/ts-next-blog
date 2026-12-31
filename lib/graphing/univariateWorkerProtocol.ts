import type { UnivariateCalculusOperatorItem } from "./types";
import type {
  BasePointDerivativeReadout,
  OperatorComputeBackend,
  OperatorComputeStatus,
} from "./univariateCalculus";

export interface OperatorWorkerEvaluateRequest {
  type: "evaluate";
  requestId: number;
  slotId: string;
  specKey: string;
  expression: string;
  fnName: string;
  op: UnivariateCalculusOperatorItem;
  paramValues?: Record<string, number>;
  xMin: number;
  xMax: number;
  ySpanHint: number;
  viewportWidthPx: number;
  /** Optional override to force pass1+pass2 even for fast integer symbolic derivs (testing). */
  forceProgressive?: boolean;
  /** Allow worker to offload supported expressions onto WebGPU compute when available. */
  allowWebGpuCompute?: boolean;
}

export interface OperatorWorkerCancelRequest {
  type: "cancel";
  requestId: number;
}

export interface OperatorWorkerInvalidateRequest {
  type: "invalidate";
  specKey?: string;
}

export type OperatorWorkerRequest =
  | OperatorWorkerEvaluateRequest
  | OperatorWorkerCancelRequest
  | OperatorWorkerInvalidateRequest;

export interface OperatorWorkerResultMessage {
  type: "result";
  requestId: number;
  slotId: string;
  specKey: string;
  xMin: number;
  xMax: number;
  ok: boolean;
  status: OperatorComputeStatus;
  progress: number;
  backend: OperatorComputeBackend;
  isPartial: boolean;
  xs: ArrayBuffer;
  ys: ArrayBuffer;
  label: string;
  shortLabel: string;
  tex: string;
  isInteger: boolean;
  effectiveDirection: "left" | "right" | "both" | "full";
  basePointValues: BasePointDerivativeReadout[];
  usedSymbolic: boolean;
  error: string | null;
  warning: string | null;
  elapsedMs: number;
  evaluations: number;
}

export interface OperatorWorkerProgressMessage {
  type: "progress";
  requestId: number;
  slotId: string;
  specKey: string;
  progress: number;
  evaluations: number;
}

export interface OperatorWorkerCancelledMessage {
  type: "cancelled";
  requestId: number;
  slotId: string;
}

export type OperatorWorkerResponse =
  | OperatorWorkerResultMessage
  | OperatorWorkerProgressMessage
  | OperatorWorkerCancelledMessage;
