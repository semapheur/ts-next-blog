"use client";

import type { CriticalPoint3D } from "lib/graphing/plot3dTypes";

export interface HoveredCriticalPoint {
  itemId: string;
  cpId: string;
}

export interface CriticalPointsPanelProps {
  itemId: string;
  enabled: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  points: CriticalPoint3D[];
  hoveredCriticalPoint?: HoveredCriticalPoint | null;
  onHoverCriticalPoint?: (cp: HoveredCriticalPoint | null) => void;
  toggleLabel?: string;
}

/**
 * Shared critical-point toggle and scrollable list used identically
 * for scalar functions f(x, y) in both 2D and 3D plot panels.
 */
export default function CriticalPointsPanel({
  itemId,
  enabled,
  onToggleEnabled,
  points,
  hoveredCriticalPoint,
  onHoverCriticalPoint,
  toggleLabel,
}: CriticalPointsPanelProps) {
  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-1.5 text-[11px] text-text/85 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggleEnabled(e.target.checked)}
          className="h-3 w-3 accent-secondary cursor-pointer"
        />
        <span>{toggleLabel ?? `Critical points (${points.length})`}</span>
      </label>

      {enabled && (
        <div className="flex flex-col gap-1 pl-2 border-l border-text/10 dark:border-white/10">
          {points.length > 0 ? (
            <div
              className="flex flex-col gap-0.5 max-h-44 overflow-y-auto pr-0.5 font-mono tabular-nums text-[10px] text-text/75"
              onMouseLeave={() => onHoverCriticalPoint?.(null)}
            >
              {points.map((cp) => {
                const isHovered =
                  hoveredCriticalPoint?.itemId === itemId &&
                  hoveredCriticalPoint?.cpId === cp.id;
                return (
                  <div
                    key={cp.id}
                    title={cp.note}
                    onMouseEnter={() =>
                      onHoverCriticalPoint?.({ itemId, cpId: cp.id })
                    }
                    onMouseLeave={() => onHoverCriticalPoint?.(null)}
                    className={`shrink-0 flex items-center justify-between gap-2 px-1.5 py-0.5 rounded transition-colors cursor-default ${
                      isHovered
                        ? "bg-amber-400/20 ring-1 ring-amber-400/80 text-text dark:bg-amber-400/20 dark:ring-amber-300/80"
                        : "hover:bg-text/5 dark:hover:bg-white/5"
                    }`}
                  >
                    <span className="flex items-center gap-1 min-w-0">
                      <span
                        className={
                          cp.kind === "max"
                            ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                            : cp.kind === "min"
                              ? "text-blue-600 dark:text-blue-400 font-semibold"
                              : cp.kind === "saddle"
                                ? "text-amber-600 dark:text-amber-400 font-semibold"
                                : "text-text/60 font-semibold"
                        }
                      >
                        {cp.kind}
                      </span>
                      {cp.reason === "undefined-gradient" && (
                        <span className="text-[9px] text-text/55">
                          ∇f undef
                        </span>
                      )}
                    </span>
                    <span className="shrink-0">
                      ({cp.x.toFixed(2)}, {cp.y.toFixed(2)}, {cp.z.toFixed(2)})
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-[10px] text-text/50">
              No critical points detected in visible domain.
            </div>
          )}
          <div className="text-[9.5px] leading-tight text-text/45">
            Numerical estimate (not guaranteed exhaustive)
          </div>
        </div>
      )}
    </div>
  );
}
