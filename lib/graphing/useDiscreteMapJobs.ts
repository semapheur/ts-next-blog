"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type {
  AttractorCloudResult,
  AttractorDensityHeatmapResult,
  DiscreteBasinResult,
  DiscreteLyapunovResult,
  PeriodicOrbitAnalysis,
} from "./discreteMapEngine"
import {
  isWebGpuDiscreteComputeAvailable,
  runDiscreteBasinGpu,
} from "./discreteMapGpu"
import type {
  DiscreteMapJobKind,
  DiscreteMapWorkerJob,
  DiscreteMapWorkerResponse,
} from "./discreteMapWorkerProtocol"

export interface DiscreteMapJobStatus {
  running: boolean
  fraction: number
  label: string
  error: string | null
  backend: "gpu" | "worker" | null
}

export interface DiscreteMapItemAsyncResults {
  basin?: DiscreteBasinResult
  attractorCloud?: AttractorCloudResult
  attractorHeatmap?: AttractorDensityHeatmapResult
  periodic?: PeriodicOrbitAnalysis[]
  lyapunov?: DiscreteLyapunovResult
  status: Partial<Record<DiscreteMapJobKind, DiscreteMapJobStatus>>
}

const EMPTY_ITEM_RESULTS: DiscreteMapItemAsyncResults = { status: {} }

/**
 * Manages non-blocking 2D discrete map computations using WebGPU compute shaders
 * (for massively parallel basins of attraction) with progressive Web Worker fallback,
 * plus off-main-thread Web Worker execution for attractor sampling, density heatmaps,
 * periodic orbit search, and Lyapunov spectrum estimation.
 */
export function useDiscreteMapJobs() {
  const workerRef = useRef<Worker | null>(null)
  const genRef = useRef(0)
  const activeGenByKeyRef = useRef(new Map<string, number>())
  const lastSigByKeyRef = useRef(new Map<string, string>())
  const [gpuAvailable] = useState<boolean>(() => isWebGpuDiscreteComputeAvailable())

  const [resultsByItem, setResultsByItem] = useState<
    Map<string, DiscreteMapItemAsyncResults>
  >(() => new Map())

  const updateItem = useCallback(
    (
      itemId: string,
      updater: (prev: DiscreteMapItemAsyncResults) => DiscreteMapItemAsyncResults,
    ) => {
      setResultsByItem((prev) => {
        const next = new Map(prev)
        const cur = next.get(itemId) ?? EMPTY_ITEM_RESULTS
        next.set(itemId, updater(cur))
        return next
      })
    },
    [],
  )

  const ensureWorker = useCallback((): Worker | null => {
    if (typeof window === "undefined" || typeof Worker === "undefined") return null
    if (workerRef.current) return workerRef.current
    try {
      const worker = new Worker(
        new URL("../workers/discreteMap.worker.ts", import.meta.url),
      )
      worker.onmessage = (ev: MessageEvent<DiscreteMapWorkerResponse>) => {
        const msg = ev.data
        const key = `${msg.itemId}:${msg.kind}`
        if (activeGenByKeyRef.current.get(key) !== msg.gen) return

        if (msg.type === "progress") {
          updateItem(msg.itemId, (cur) => ({
            ...cur,
            basin: msg.basin ?? cur.basin,
            status: {
              ...cur.status,
              [msg.kind]: {
                running: true,
                fraction: msg.fraction,
                label: msg.label,
                error: null,
                backend: "worker",
              },
            },
          }))
        } else if (msg.type === "done") {
          updateItem(msg.itemId, (cur) => ({
            ...cur,
            basin: msg.basin ?? cur.basin,
            attractorCloud: msg.attractorCloud ?? cur.attractorCloud,
            attractorHeatmap:
              msg.kind === "attractor"
                ? msg.attractorHeatmap
                : cur.attractorHeatmap,
            periodic: msg.periodic ?? cur.periodic,
            lyapunov: msg.lyapunov ?? cur.lyapunov,
            status: {
              ...cur.status,
              [msg.kind]: {
                running: false,
                fraction: 1,
                label: "Ready",
                error: null,
                backend: "worker",
              },
            },
          }))
        } else if (msg.type === "error") {
          updateItem(msg.itemId, (cur) => ({
            ...cur,
            status: {
              ...cur.status,
              [msg.kind]: {
                running: false,
                fraction: 0,
                label: "",
                error: msg.message,
                backend: "worker",
              },
            },
          }))
        }
      }
      workerRef.current = worker
      return worker
    } catch {
      return null
    }
  }, [updateItem])

  useEffect(() => {
    return () => {
      workerRef.current?.terminate()
      workerRef.current = null
    }
  }, [])

  const runJob = useCallback(
    (job: DiscreteMapWorkerJob, signature: string) => {
      const key = `${job.itemId}:${job.kind}`
      if (lastSigByKeyRef.current.get(key) === signature) return
      lastSigByKeyRef.current.set(key, signature)

      const gen = ++genRef.current
      activeGenByKeyRef.current.set(key, gen)

      const preferGpu = job.kind === "basins" && gpuAvailable
      updateItem(job.itemId, (cur) => ({
        ...cur,
        status: {
          ...cur.status,
          [job.kind]: {
            running: true,
            fraction: 0.05,
            label: preferGpu ? "WebGPU compute…" : "Computing in worker…",
            error: null,
            backend: preferGpu ? "gpu" : "worker",
          },
        },
      }))

      const dispatchWorker = () => {
        if (activeGenByKeyRef.current.get(key) !== gen) return
        const worker = ensureWorker()
        if (!worker) {
          updateItem(job.itemId, (cur) => ({
            ...cur,
            status: {
              ...cur.status,
              [job.kind]: {
                running: false,
                fraction: 0,
                label: "",
                error: "Background worker unavailable",
                backend: "worker",
              },
            },
          }))
          return
        }
        worker.postMessage({ type: "run", gen, job })
      }

      if (preferGpu && job.kind === "basins") {
        void runDiscreteBasinGpu(
          job.xExpr,
          job.yExpr,
          job.params,
          job.bounds,
          job.width,
          job.height,
          job.periodicOrbits,
          job.escapeRadius,
          job.maxIterations,
          job.opacity,
          job.attractorReferencePoints,
        ).then((res) => {
          if (activeGenByKeyRef.current.get(key) !== gen) return
          if (res) {
            updateItem(job.itemId, (cur) => ({
              ...cur,
              basin: res,
              status: {
                ...cur.status,
                basins: {
                  running: false,
                  fraction: 1,
                  label: "WebGPU",
                  error: null,
                  backend: "gpu",
                },
              },
            }))
          } else {
            dispatchWorker()
          }
        })
        return
      }

      dispatchWorker()
    },
    [ensureWorker, gpuAvailable, updateItem],
  )

  const clearItemResults = useCallback((itemIdsToKeep: Set<string>) => {
    for (const key of Array.from(lastSigByKeyRef.current.keys())) {
      const id = key.split(":")[0]
      if (!itemIdsToKeep.has(id)) {
        lastSigByKeyRef.current.delete(key)
        const gen = activeGenByKeyRef.current.get(key)
        if (gen !== undefined) {
          activeGenByKeyRef.current.delete(key)
          workerRef.current?.postMessage({ type: "cancel", key, gen })
        }
      }
    }
    setResultsByItem((prev) => {
      let changed = false
      for (const id of prev.keys()) {
        if (!itemIdsToKeep.has(id)) {
          changed = true
          break
        }
      }
      if (!changed) return prev
      const next = new Map<string, DiscreteMapItemAsyncResults>()
      for (const [id, val] of prev.entries()) {
        if (itemIdsToKeep.has(id)) next.set(id, val)
      }
      return next
    })
  }, [])

  return {
    resultsByItem,
    gpuAvailable,
    runJob,
    clearItemResults,
  }
}
