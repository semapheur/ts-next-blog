"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { NonlinearSystemResult } from "./nonlinearSystemEngine"
import { NonlinearSystemScheduler } from "./nonlinearSystemScheduler"
import type { NonlinearSystemItem, WorldBounds } from "./types"

export interface AsyncNonlinearSystemsParams {
  active: boolean
  systems: NonlinearSystemItem[]
  viewportBounds: WorldBounds
  paramValues?: Record<string, number>
}

export interface AsyncNonlinearSystemsHandle {
  results: Map<string, NonlinearSystemResult>
  resolveSystemNow: (systemId: string) => void
}

/**
 * Shared StrictMode-safe React hook driving off-thread nonlinear algebraic
 * system solving for both Gpu2dPlotApp and Svg2dPlotApp.
 */
export function useNonlinearSystemsAsync({
  active,
  systems,
  viewportBounds,
  paramValues,
}: AsyncNonlinearSystemsParams): AsyncNonlinearSystemsHandle {
  const schedulerRef = useRef<NonlinearSystemScheduler | null>(null)
  const systemsRef = useRef(systems)
  const boundsRef = useRef(viewportBounds)
  const paramsRef = useRef(paramValues)
  systemsRef.current = systems
  boundsRef.current = viewportBounds
  paramsRef.current = paramValues

  const [results, setResults] = useState<Map<string, NonlinearSystemResult>>(
    () => new Map(),
  )

  useEffect(() => {
    const scheduler = new NonlinearSystemScheduler()
    schedulerRef.current = scheduler
    const unsubscribe = scheduler.subscribe((next) => {
      setResults(next)
    })
    return () => {
      unsubscribe()
      scheduler.dispose()
      if (schedulerRef.current === scheduler) {
        schedulerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const scheduler = schedulerRef.current
    if (!scheduler) return
    scheduler.syncSystems(active ? systems : [], viewportBounds, paramValues)
  }, [active, systems, viewportBounds, paramValues])

  const resolveSystemNow = useCallback((systemId: string) => {
    const scheduler = schedulerRef.current
    if (!scheduler) return
    const target = systemsRef.current.find((s) => s.id === systemId)
    if (!target) return
    scheduler.resolveNow(target, boundsRef.current, paramsRef.current)
  }, [])

  return { results, resolveSystemNow }
}
