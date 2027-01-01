import { solveNonlinearSystem } from "./nonlinearSystemEngine"
import type {
  NonlinearWorkerRequest,
  NonlinearWorkerResponse,
} from "./nonlinearSystemProtocol"

/**
 * Shared runtime invoked inside the Web Worker (and as an async fallback in
 * Node/non-worker environments). Tracks cancelled requestIds so obsolete
 * solves stop cleanly without posting stale results.
 */
export class NonlinearSystemWorkerRuntime {
  private cancelledIds = new Set<number>()
  private latestBySystem = new Map<string, number>()
  private post: (msg: NonlinearWorkerResponse) => void

  constructor(post: (msg: NonlinearWorkerResponse) => void) {
    this.post = post
  }

  public handleMessage(msg: NonlinearWorkerRequest): void {
    if (msg.type === "cancel") {
      this.cancelledIds.add(msg.requestId)
      return
    }

    const prevId = this.latestBySystem.get(msg.systemId)
    if (prevId !== undefined && prevId !== msg.requestId) {
      this.cancelledIds.add(prevId)
    }
    this.latestBySystem.set(msg.systemId, msg.requestId)

    const isCancelled = () =>
      this.cancelledIds.has(msg.requestId) ||
      this.latestBySystem.get(msg.systemId) !== msg.requestId

    if (isCancelled()) {
      this.cancelledIds.delete(msg.requestId)
      this.post({
        type: "cancelled",
        requestId: msg.requestId,
        systemId: msg.systemId,
      })
      return
    }

    try {
      const result = solveNonlinearSystem(msg.item, msg.bounds, {
        paramValues: msg.paramValues,
        shouldCancel: isCancelled,
      })
      if (isCancelled()) {
        this.cancelledIds.delete(msg.requestId)
        this.post({
          type: "cancelled",
          requestId: msg.requestId,
          systemId: msg.systemId,
        })
        return
      }
      this.post({
        type: "result",
        requestId: msg.requestId,
        systemId: msg.systemId,
        solverKey: msg.solverKey,
        result,
      })
    } catch (err) {
      if (isCancelled()) {
        this.cancelledIds.delete(msg.requestId)
        this.post({
          type: "cancelled",
          requestId: msg.requestId,
          systemId: msg.systemId,
        })
        return
      }
      this.post({
        type: "error",
        requestId: msg.requestId,
        systemId: msg.systemId,
        solverKey: msg.solverKey,
        message: err instanceof Error ? err.message : "Nonlinear solver error",
      })
    } finally {
      this.cancelledIds.delete(msg.requestId)
    }
  }
}
