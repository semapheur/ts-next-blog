"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  isWebGpuOdeComputeAvailable,
  runBasinSliceGpu3D,
  runFtleSliceGpu3D,
} from "./plot3dDynamicsGpu"
import type {
  BasinSliceResult3D,
  BifurcationSweepResult3D,
  DetectedAttractor3D,
  FtleSliceResult3D,
  LyapunovResult3D,
} from "./plot3dDynamicsEngine"
import type {
  Dynamics3DWorkerJob,
  Dynamics3DWorkerResponse,
} from "./plot3dDynamicsWorkerProtocol"

export interface Dynamics3DJobStatus {
  running: boolean
  fraction: number
  label: string
  error: string | null
  backend: "gpu" | "worker" | null
}

export interface Dynamics3DItemResults {
  basinSlice?: BasinSliceResult3D
  ftleSlice?: FtleSliceResult3D
  attractors?: DetectedAttractor3D[]
  lyapunov?: LyapunovResult3D
  bifurcation?: BifurcationSweepResult3D
  status: Partial<Record<Dynamics3DWorkerJob["kind"], Dynamics3DJobStatus>>
}

const EMPTY_RESULTS: Dynamics3DItemResults = { status: {} }

/**
 * Manages progressive Web Worker + WebGPU compute jobs for 3D dynamical ODE analyses
 * (basins of attraction, FTLE slices, attractors, Lyapunov spectrum, bifurcation sweeps).
 */
export function usePlot3dDynamicsJobs() {
  const workerRef = useRef<Worker | null>(null)
  const genRef = useRef(0)
  const activeGenByKeyRef = useRef(new Map<string, number>())
  const jobKindByGenRef = useRef(new Map<number, { itemId: string; kind: Dynamics3DWorkerJob["kind"] }>())

  const [resultsByItem, setResultsByItem] = useState<Map<string, Dynamics3DItemResults>>(() => new Map())
  const [gpuAvailable] = useState<boolean>(() => isWebGpuOdeComputeAvailable())

  const updateItem = useCallback(
    (itemId: string, updater: (prev: Dynamics3DItemResults) => Dynamics3DItemResults) => {
      setResultsByItem((prev) => {
        const next = new Map(prev)
        const cur = next.get(itemId) ?? EMPTY_RESULTS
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
        new URL("../workers/plot3dDynamics.worker.ts", import.meta.url),
      )
      worker.onmessage = (ev: MessageEvent<Dynamics3DWorkerResponse>) => {
        const msg = ev.data
        const key = `${msg.itemId}:${msg.kind}`
        if (activeGenByKeyRef.current.get(key) !== msg.gen) return

        if (msg.type === "progress") {
          updateItem(msg.itemId, (cur) => ({
            ...cur,
            basinSlice: msg.basinSlice ?? cur.basinSlice,
            ftleSlice: msg.ftleSlice ?? cur.ftleSlice,
            bifurcation: msg.bifurcation ?? cur.bifurcation,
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
          jobKindByGenRef.current.delete(msg.gen)
          updateItem(msg.itemId, (cur) => ({
            ...cur,
            basinSlice: msg.basinSlice ?? cur.basinSlice,
            ftleSlice: msg.ftleSlice ?? cur.ftleSlice,
            attractors: msg.attractors ?? cur.attractors,
            lyapunov: msg.lyapunov ?? cur.lyapunov,
            bifurcation: msg.bifurcation ?? cur.bifurcation,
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
          jobKindByGenRef.current.delete(msg.gen)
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

  const cancelJob = useCallback(
    (itemId: string, kind: Dynamics3DWorkerJob["kind"]) => {
      const key = `${itemId}:${kind}`
      const gen = activeGenByKeyRef.current.get(key)
      if (gen !== undefined) {
        activeGenByKeyRef.current.delete(key)
        jobKindByGenRef.current.delete(gen)
        workerRef.current?.postMessage({ type: "cancel", gen })
      }
      updateItem(itemId, (cur) => ({
        ...cur,
        status: {
          ...cur.status,
          [kind]: {
            running: false,
            fraction: 0,
            label: "Cancelled",
            error: null,
            backend: cur.status[kind]?.backend ?? null,
          },
        },
      }))
    },
    [updateItem],
  )

  const runJob = useCallback(
    (job: Dynamics3DWorkerJob, preferredBackend: "auto" | "worker" | "gpu" = "auto") => {
      const key = `${job.itemId}:${job.kind}`
      const gen = ++genRef.current
      activeGenByKeyRef.current.set(key, gen)
      jobKindByGenRef.current.set(gen, { itemId: job.itemId, kind: job.kind })

      updateItem(job.itemId, (cur) => ({
        ...cur,
        status: {
          ...cur.status,
          [job.kind]: {
            running: true,
            fraction: 0.05,
            label:
              preferredBackend !== "worker" && (job.kind === "basinSlice" || job.kind === "ftleSlice") && gpuAvailable
                ? "Running WebGPU compute…"
                : "Computing in worker…",
            error: null,
            backend:
              preferredBackend !== "worker" && (job.kind === "basinSlice" || job.kind === "ftleSlice") && gpuAvailable
                ? "gpu"
                : "worker",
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
                error: "Background worker unavailable in this environment",
                backend: "worker",
              },
            },
          }))
          return
        }
        worker.postMessage({ type: "run", gen, job })
      }

      if (preferredBackend !== "worker" && gpuAvailable && job.kind === "basinSlice") {
        void runBasinSliceGpu3D(
          job.pExpr,
          job.qExpr,
          job.rExpr,
          job.params,
          job.bounds,
          job.equilibria,
          job.config,
        ).then((res) => {
          if (activeGenByKeyRef.current.get(key) !== gen) return
          if (res) {
            jobKindByGenRef.current.delete(gen)
            updateItem(job.itemId, (cur) => ({
              ...cur,
              basinSlice: res,
              status: {
                ...cur.status,
                basinSlice: {
                  running: false,
                  fraction: 1,
                  label: "Ready",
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

      if (preferredBackend !== "worker" && gpuAvailable && job.kind === "ftleSlice") {
        void runFtleSliceGpu3D(
          job.pExpr,
          job.qExpr,
          job.rExpr,
          job.params,
          job.bounds,
          job.axis,
          job.offset,
          job.resolution,
          job.horizon,
        ).then((res) => {
          if (activeGenByKeyRef.current.get(key) !== gen) return
          if (res) {
            jobKindByGenRef.current.delete(gen)
            updateItem(job.itemId, (cur) => ({
              ...cur,
              ftleSlice: res,
              status: {
                ...cur.status,
                ftleSlice: {
                  running: false,
                  fraction: 1,
                  label: "Ready",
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

  return {
    resultsByItem,
    gpuAvailable,
    runJob,
    cancelJob,
  }
}
