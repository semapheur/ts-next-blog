"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { isPdeGpuEligible, isWebGpuPdeComputeAvailable, runHeatPdeGpu } from "./pdeGpuCompute"
import { computePdeSolverHash, type Pde3DItem, type PdeSolutionField } from "./pdeTypes"
import type { PdeWorkerResponse } from "./pdeWorkerProtocol"

export interface PdeJobStatus {
  running: boolean
  fraction: number
  label: string
  error: string | null
  backend: "gpu" | "worker" | null
}

/**
 * Manages asynchronous PDE solve jobs via Web Worker + optional WebGPU compute acceleration,
 * with per-item generation cancellation, progressive updates, and solution caching by hash.
 */
export function usePdeJobs() {
  const workerRef = useRef<Worker | null>(null)
  const genRef = useRef(0)
  const activeGenByItemRef = useRef(new Map<string, number>())

  const [solutions, setSolutions] = useState<Map<string, PdeSolutionField>>(() => new Map())
  const [statuses, setStatuses] = useState<Map<string, PdeJobStatus>>(() => new Map())
  const [gpuAvailable] = useState<boolean>(() => isWebGpuPdeComputeAvailable())

  const ensureWorker = useCallback((): Worker | null => {
    if (typeof window === "undefined" || typeof Worker === "undefined") return null
    if (workerRef.current) return workerRef.current
    try {
      const worker = new Worker(new URL("../workers/pde.worker.ts", import.meta.url))
      worker.onmessage = (ev: MessageEvent<PdeWorkerResponse>) => {
        const msg = ev.data
        if (activeGenByItemRef.current.get(msg.itemId) !== msg.gen) return

        if (msg.type === "progress") {
          setStatuses((prev) => {
            const next = new Map(prev)
            next.set(msg.itemId, {
              running: true,
              fraction: msg.fraction,
              label: msg.label,
              error: null,
              backend: "worker",
            })
            return next
          })
          if (msg.partial) {
            setSolutions((prev) => {
              const next = new Map(prev)
              next.set(msg.itemId, msg.partial!)
              return next
            })
          }
        } else if (msg.type === "done") {
          setSolutions((prev) => {
            const next = new Map(prev)
            next.set(msg.itemId, msg.solution)
            return next
          })
          setStatuses((prev) => {
            const next = new Map(prev)
            next.set(msg.itemId, {
              running: false,
              fraction: 1,
              label: msg.solution.status,
              error:
                msg.solution.status === "error" ||
                msg.solution.status === "diverged" ||
                msg.solution.status === "unsupported"
                  ? msg.solution.message
                  : null,
              backend: "worker",
            })
            return next
          })
        } else if (msg.type === "error") {
          setStatuses((prev) => {
            const next = new Map(prev)
            next.set(msg.itemId, {
              running: false,
              fraction: 0,
              label: "Error",
              error: msg.message,
              backend: "worker",
            })
            return next
          })
        }
      }
      workerRef.current = worker
      return worker
    } catch {
      return null
    }
  }, [])

  const cancelJob = useCallback((itemId: string) => {
    const cur = activeGenByItemRef.current.get(itemId)
    activeGenByItemRef.current.set(itemId, (cur ?? 0) + 1)
    workerRef.current?.postMessage({ type: "cancel", itemId, gen: cur })
    setStatuses((prev) => {
      const next = new Map(prev)
      next.set(itemId, {
        running: false,
        fraction: 0,
        label: "Cancelled",
        error: null,
        backend: null,
      })
      return next
    })
  }, [])

  const removeItem = useCallback((itemId: string) => {
    activeGenByItemRef.current.delete(itemId)
    setSolutions((prev) => {
      if (!prev.has(itemId)) return prev
      const next = new Map(prev)
      next.delete(itemId)
      return next
    })
    setStatuses((prev) => {
      if (!prev.has(itemId)) return prev
      const next = new Map(prev)
      next.delete(itemId)
      return next
    })
  }, [])

  const runJob = useCallback(
    (item: Pde3DItem, paramValues: Record<string, number>) => {
      const solverHash = computePdeSolverHash(item, paramValues)
      const gen = ++genRef.current
      activeGenByItemRef.current.set(item.id, gen)

      const tryGpu =
        (item.solver.backend === "gpu" || (item.solver.backend === "auto" && item.dimension === 3)) &&
        gpuAvailable &&
        isPdeGpuEligible(item, paramValues)

      setStatuses((prev) => {
        const next = new Map(prev)
        next.set(item.id, {
          running: true,
          fraction: 0,
          label: tryGpu ? "Starting WebGPU…" : "Solving…",
          error: null,
          backend: tryGpu ? "gpu" : "worker",
        })
        return next
      })

      if (tryGpu) {
        runHeatPdeGpu(
          item,
          paramValues,
          () => activeGenByItemRef.current.get(item.id) !== gen,
          (fraction, label) => {
            if (activeGenByItemRef.current.get(item.id) !== gen) return
            setStatuses((prev) => {
              const next = new Map(prev)
              next.set(item.id, { running: true, fraction, label, error: null, backend: "gpu" })
              return next
            })
          },
        )
          .then((sol) => {
            if (activeGenByItemRef.current.get(item.id) !== gen) return
            if (sol) {
              setSolutions((prev) => {
                const next = new Map(prev)
                next.set(item.id, sol)
                return next
              })
              setStatuses((prev) => {
                const next = new Map(prev)
                next.set(item.id, {
                  running: false,
                  fraction: 1,
                  label: sol.status,
                  error: sol.status === "diverged" ? sol.message : null,
                  backend: "gpu",
                })
                return next
              })
              return
            }
            // Fallback to worker
            const worker = ensureWorker()
            worker?.postMessage({ type: "solve", gen, itemId: item.id, item, paramValues, solverHash })
          })
          .catch(() => {
            if (activeGenByItemRef.current.get(item.id) !== gen) return
            const worker = ensureWorker()
            worker?.postMessage({ type: "solve", gen, itemId: item.id, item, paramValues, solverHash })
          })
        return
      }

      const worker = ensureWorker()
      if (!worker) {
        setStatuses((prev) => {
          const next = new Map(prev)
          next.set(item.id, {
            running: false,
            fraction: 0,
            label: "Worker unavailable",
            error: "Background Web Worker could not be initialized.",
            backend: null,
          })
          return next
        })
        return
      }
      worker.postMessage({ type: "solve", gen, itemId: item.id, item, paramValues, solverHash })
    },
    [ensureWorker, gpuAvailable],
  )

  useEffect(() => {
    return () => {
      workerRef.current?.terminate()
      workerRef.current = null
    }
  }, [])

  return { solutions, statuses, gpuAvailable, runJob, cancelJob, removeItem }
}
