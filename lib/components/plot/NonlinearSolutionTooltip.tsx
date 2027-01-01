"use client"

import {
  formatScientific,
  formatSolutionCoord,
  solutionClassificationLabel,
  solutionGlyph,
  type NonlinearSolutionHit,
} from "lib/graphing/nonlinearSystemEngine"

export interface NonlinearSolutionTooltipProps {
  hit: NonlinearSolutionHit | null
  containerWidth: number
  containerHeight: number
  isPinned?: boolean
}

/**
 * Compact floating on-canvas readout shown when hovering a nonlinear system
 * solution marker. Clamps itself inside the plot container bounds.
 */
export function NonlinearSolutionTooltip({
  hit,
  containerWidth,
  containerHeight,
  isPinned = false,
}: NonlinearSolutionTooltipProps) {
  if (!hit) return null

  const tooltipW = 208
  const tooltipH = 88
  const pad = 10
  let left = hit.screenX + 14
  let top = hit.screenY - tooltipH - 10
  if (left + tooltipW + pad > containerWidth) {
    left = Math.max(pad, hit.screenX - tooltipW - 14)
  }
  if (top < pad) {
    top = Math.min(Math.max(pad, containerHeight - tooltipH - pad), hit.screenY + 14)
  }

  const sol = hit.solution
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute z-30 w-[208px] rounded-sm border border-text/20 dark:border-white/20 bg-primary/95 px-2.5 py-2 text-[11px] text-text shadow-md backdrop-blur-xs"
      style={{ left, top }}
    >
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-text/10 dark:border-white/10">
        <span className="truncate font-medium">
          <span
            aria-hidden="true"
            className={
              sol.classification === "near-minimum"
                ? "text-red-600 dark:text-red-400 mr-1"
                : sol.classification === "singular" ||
                    sol.classification === "tangential"
                  ? "text-amber-600 dark:text-amber-400 mr-1"
                  : "text-emerald-600 dark:text-emerald-400 mr-1"
            }
          >
            {solutionGlyph(sol.classification)}
          </span>
          {solutionClassificationLabel(sol.classification)}
        </span>
      </div>
      <div className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 font-mono text-[10.5px] tabular-nums">
        <span className="text-text/60">(x, y)</span>
        <span className="text-right">
          ({formatSolutionCoord(sol.x, 4)}, {formatSolutionCoord(sol.y, 4)})
        </span>
        <span className="text-text/60">‖F‖₂</span>
        <span className="text-right">{formatScientific(sol.residualNorm, 2)}</span>
        <span className="text-text/60">cond(J)</span>
        <span className="text-right">
          {Number.isFinite(sol.conditionNumber)
            ? formatScientific(sol.conditionNumber, 1)
            : "∞"}
        </span>
      </div>
      {!isPinned && (
        <div className="mt-1 text-[10px] text-text/50">
          Click to pin & inspect
        </div>
      )}
    </div>
  )
}
