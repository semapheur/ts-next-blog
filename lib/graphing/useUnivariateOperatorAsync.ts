"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_PARAM_CONFIG,
  extractParametersFromExpression,
} from "lib/mathEditor/mathParameters";
import type { RealFunctionItem } from "./types";
import type { CompiledUnivariateOperator } from "./univariateCalculus";
import {
  UnivariateOperatorScheduler,
  type UnivariateOperatorTaskInput,
} from "./univariateOperatorScheduler";

export interface AsyncUnivariateOperatorsParams {
  active: boolean;
  realFunctions: RealFunctionItem[];
  xMin: number;
  xMax: number;
  ySpanHint: number;
  viewportWidthPx: number;
  paramValues?: Record<string, number>;
  enableWebGpuCompute?: boolean;
}

/**
 * Shared nonblocking React hook used by both Gpu2dPlotApp and Svg2dPlotApp.
 * Offloads all fractional and higher-order calculus evaluation & sampling to
 * pooled Web Workers (plus optional WebGPU compute), yielding 60fps pan/zoom.
 */
export function useUnivariateOperatorsAsync({
  active,
  realFunctions,
  xMin,
  xMax,
  ySpanHint,
  viewportWidthPx,
  paramValues,
  enableWebGpuCompute = true,
}: AsyncUnivariateOperatorsParams): Map<string, CompiledUnivariateOperator> {
  const schedulerRef = useRef<UnivariateOperatorScheduler | null>(null);
  const [results, setResults] = useState<Map<string, CompiledUnivariateOperator>>(
    () => new Map(),
  );

  const tasks = useMemo<UnivariateOperatorTaskInput[]>(() => {
    if (!active) return [];
    const out: UnivariateOperatorTaskInput[] = [];
    for (const fn of realFunctions) {
      if (fn.ode?.enabled) continue;
      const ops = fn.operators ?? [];
      if (ops.length === 0) continue;
      const names = extractParametersFromExpression(fn.expression, "real2d");
      let fnParams: Record<string, number> | undefined;
      if (names.length > 0) {
        fnParams = {};
        for (const n of names) {
          fnParams[n] = paramValues?.[n] ?? DEFAULT_PARAM_CONFIG.value;
        }
      }
      for (const op of ops) {
        out.push({
          slotId: `${fn.id}:${op.id}`,
          functionId: fn.id,
          fnName: fn.name || "f",
          expression: fn.expression,
          op,
          paramValues: fnParams,
        });
      }
    }
    return out;
  }, [active, realFunctions, paramValues]);

  // StrictMode-safe scheduler lifecycle: recreate & subscribe before syncTasks runs
  useEffect(() => {
    const scheduler = new UnivariateOperatorScheduler({
      enableWebGpuCompute,
    });
    schedulerRef.current = scheduler;
    const unsubscribe = scheduler.subscribe((nextMap) => {
      setResults(nextMap);
    });
    return () => {
      unsubscribe();
      scheduler.dispose();
      if (schedulerRef.current === scheduler) {
        schedulerRef.current = null;
      }
    };
  }, [enableWebGpuCompute]);

  useEffect(() => {
    const scheduler = schedulerRef.current;
    if (!scheduler) return;
    scheduler.syncTasks(
      tasks,
      {
        xMin,
        xMax,
        ySpanHint: Math.max(1e-3, Number.isFinite(ySpanHint) ? ySpanHint : 8),
        viewportWidthPx: Math.max(240, Math.round(viewportWidthPx || 800)),
      },
      paramValues,
    );
  }, [tasks, xMin, xMax, ySpanHint, viewportWidthPx, paramValues]);

  return results;
}
