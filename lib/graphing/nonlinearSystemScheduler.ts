import {
  buildNonlinearSystemSolverKey,
  getEffectiveSearchBounds,
  normalizeNonlinearEquation,
  resolveNonlinearSystemSolver,
  type NonlinearSystemResult,
} from "./nonlinearSystemEngine"
import { NonlinearSystemWorkerRuntime } from "./nonlinearSystemJobRunner"
import type {
  NonlinearWorkerRequest,
  NonlinearWorkerResponse,
} from "./nonlinearSystemProtocol"
import type { NonlinearSystemItem, WorldBounds } from "./types"

const VIEWPORT_DEBOUNCE_MS = 120
const EDIT_DEBOUNCE_MS = 90

interface WorkerChannel {
  postMessage(msg: NonlinearWorkerRequest): void
  terminate(): void
}

export interface NonlinearSchedulerOptions {
  /** Disable Web Worker spawning (e.g. Node unit tests); uses in-process fallback. */
  disableWorkers?: boolean
}

/**
 * Non-blocking scheduler shared by GPU and SVG 2D workspaces.
 * - Solver keys exclude visual styling so restyling/toggling labels triggers zero recompute.
 * - Debounces viewport pan/zoom and rapid typing.
 * - Cancels obsolete in-flight requests and discards stale responses.
 */
export class NonlinearSystemScheduler {
  private worker: WorkerChannel | null = null
  private nextRequestId = 1
  private latestRequestBySystem = new Map<string, number>()
  private latestSolverKeyBySystem = new Map<string, string>()
  private lastEqSigBySystem = new Map<string, string>()
  private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private resultsBySystem = new Map<string, NonlinearSystemResult>()
  private listeners = new Set<(map: Map<string, NonlinearSystemResult>) => void>()
  private options: NonlinearSchedulerOptions
  private disposed = false

  constructor(options: NonlinearSchedulerOptions = {}) {
    this.options = options
  }

  public subscribe(
    listener: (map: Map<string, NonlinearSystemResult>) => void,
  ): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  public getResultsSnapshot(): Map<string, NonlinearSystemResult> {
    return new Map(this.resultsBySystem)
  }

  private notify(): void {
    if (this.listeners.size === 0 || this.disposed) return
    const snap = this.getResultsSnapshot()
    for (const cb of this.listeners) cb(snap)
  }

  private ensureWorker(): WorkerChannel {
    if (this.worker) return this.worker
    const canSpawn =
      !this.options.disableWorkers &&
      typeof window !== "undefined" &&
      typeof Worker !== "undefined"

    if (canSpawn) {
      try {
        const w = new Worker(
          new URL("../workers/nonlinearSystem.worker.ts", import.meta.url),
          { type: "module" },
        )
        w.onmessage = (ev: MessageEvent<NonlinearWorkerResponse>) => {
          this.handleResponse(ev.data)
        }
        w.onerror = (err) => {
          console.warn("Nonlinear system worker error:", err?.message ?? err)
        }
        this.worker = {
          postMessage: (msg) => w.postMessage(msg),
          terminate: () => w.terminate(),
        }
        return this.worker
      } catch {
        // Fallback below
      }
    }

    const runtime = new NonlinearSystemWorkerRuntime((msg) => {
      this.handleResponse(msg)
    })
    this.worker = {
      postMessage: (msg) => {
        if (msg.type === "cancel") {
          runtime.handleMessage(msg)
          return
        }
        queueMicrotask(() => {
          if (!this.disposed) runtime.handleMessage(msg)
        })
      },
      terminate: () => {},
    }
    return this.worker
  }

  private cancelInFlight(systemId: string): void {
    const timer = this.debounceTimers.get(systemId)
    if (timer !== undefined) {
      clearTimeout(timer)
      this.debounceTimers.delete(systemId)
    }
    const prevId = this.latestRequestBySystem.get(systemId)
    if (prevId !== undefined && this.worker) {
      this.worker.postMessage({ type: "cancel", requestId: prevId })
    }
  }

  public syncSystems(
    systems: NonlinearSystemItem[],
    viewportBounds: WorldBounds,
    paramValues?: Record<string, number>,
  ): void {
    if (this.disposed) return

    const activeIds = new Set(systems.map((s) => s.id))
    let changed = false

    for (const id of Array.from(this.resultsBySystem.keys())) {
      if (!activeIds.has(id)) {
        this.cancelInFlight(id)
        this.resultsBySystem.delete(id)
        this.latestRequestBySystem.delete(id)
        this.latestSolverKeyBySystem.delete(id)
        this.lastEqSigBySystem.delete(id)
        changed = true
      }
    }

    for (const item of systems) {
      const solver = resolveNonlinearSystemSolver(item.solver)
      const searchBounds = getEffectiveSearchBounds(solver, viewportBounds)
      const solverKey = buildNonlinearSystemSolverKey(
        item,
        searchBounds,
        paramValues,
      )
      const prevKey = this.latestSolverKeyBySystem.get(item.id)
      if (prevKey === solverKey) {
        // Only visual styling changed (or nothing changed): zero solver recompute!
        continue
      }

      const eqSig = item.equations
        .filter((e) => e.enabled)
        .map((e) => `${e.id}:${e.rawExpr.trim()}`)
        .join("||")
      const prevEqSig = this.lastEqSigBySystem.get(item.id)
      const isFirst = prevKey === undefined

      if (!solver.autoSolve && !isFirst) {
        // Manual re-solve mode: keep previous result displayed until user triggers resolveNow
        continue
      }

      this.lastEqSigBySystem.set(item.id, eqSig)
      const delayMs = isFirst ? 0 : prevEqSig !== eqSig ? EDIT_DEBOUNCE_MS : VIEWPORT_DEBOUNCE_MS
      this.scheduleSolve(item, searchBounds, solverKey, paramValues, delayMs)
      changed = true
    }

    if (changed) this.notify()
  }

  public resolveNow(
    item: NonlinearSystemItem,
    viewportBounds: WorldBounds,
    paramValues?: Record<string, number>,
  ): void {
    if (this.disposed) return
    const solver = resolveNonlinearSystemSolver(item.solver)
    const searchBounds = getEffectiveSearchBounds(solver, viewportBounds)
    const solverKey = buildNonlinearSystemSolverKey(
      item,
      searchBounds,
      paramValues,
    )
    this.scheduleSolve(item, searchBounds, solverKey, paramValues, 0)
    this.notify()
  }

  private scheduleSolve(
    item: NonlinearSystemItem,
    searchBounds: WorldBounds,
    solverKey: string,
    paramValues: Record<string, number> | undefined,
    delayMs: number,
  ): void {
    this.cancelInFlight(item.id)
    this.latestSolverKeyBySystem.set(item.id, solverKey)

    const existing = this.resultsBySystem.get(item.id)
    const normEqs = existing
      ? existing.normalizedEquations
      : item.equations.map((eq) => {
          const n = normalizeNonlinearEquation(eq, paramValues)
          return {
            id: n.id,
            label: n.label,
            rawExpr: n.rawExpr,
            residualExpr: n.residualExpr,
            lhsExpr: n.lhsExpr,
            rhsExpr: n.rhsExpr,
            tex: n.tex,
            ok: n.ok,
            error: n.error,
          }
        })

    // Preserve previous solutions while solving so curves/markers don't flicker
    this.resultsBySystem.set(item.id, {
      systemId: item.id,
      solverKey,
      systemClass: existing?.systemClass ?? "determined",
      status: "solving",
      searchBounds,
      solutions: existing?.solutions ?? [],
      continuousSegments: existing?.continuousSegments ?? [],
      unresolvedBoxes: existing?.unresolvedBoxes ?? [],
      diagnostics: existing?.diagnostics ?? {
        evaluatedCells: 0,
        subdividedCells: 0,
        candidateCount: 0,
        mergedDuplicates: 0,
        elapsedMs: 0,
        equationCount: item.equations.length,
        enabledCount: item.equations.filter((e) => e.enabled).length,
        validCount: 0,
        coincidentCurveDetected: false,
        hitMaxSolutions: false,
        hitCellLimit: false,
        warnings: [],
        equationErrors: {},
      },
      normalizedEquations: normEqs,
    })

    const dispatch = () => {
      this.debounceTimers.delete(item.id)
      if (this.disposed) return
      if (this.latestSolverKeyBySystem.get(item.id) !== solverKey) return
      const requestId = this.nextRequestId++
      this.latestRequestBySystem.set(item.id, requestId)
      this.ensureWorker().postMessage({
        type: "solve",
        requestId,
        systemId: item.id,
        solverKey,
        item,
        bounds: searchBounds,
        paramValues,
      })
    }

    if (delayMs <= 0) {
      dispatch()
    } else {
      const timer = setTimeout(dispatch, delayMs)
      this.debounceTimers.set(item.id, timer)
    }
  }

  private handleResponse(msg: NonlinearWorkerResponse): void {
    if (this.disposed) return
    if (msg.type === "cancelled") return
    const latestId = this.latestRequestBySystem.get(msg.systemId)
    const latestKey = this.latestSolverKeyBySystem.get(msg.systemId)
    if (latestId !== msg.requestId) return

    if (msg.type === "error") {
      if (latestKey !== msg.solverKey) return
      const prev = this.resultsBySystem.get(msg.systemId)
      if (prev) {
        this.resultsBySystem.set(msg.systemId, {
          ...prev,
          status: "error",
          diagnostics: {
            ...prev.diagnostics,
            warnings: [...prev.diagnostics.warnings, msg.message],
          },
        })
        this.notify()
      }
      return
    }

    if (latestKey !== msg.solverKey) return
    this.resultsBySystem.set(msg.systemId, msg.result)
    this.notify()
  }

  public dispose(): void {
    this.disposed = true
    for (const timer of this.debounceTimers.values()) clearTimeout(timer)
    this.debounceTimers.clear()
    this.worker?.terminate()
    this.worker = null
    this.resultsBySystem.clear()
    this.listeners.clear()
  }
}
