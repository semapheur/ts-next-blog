"use client";

import type { TooltipPayload } from "lib/periodic/types";

export default function PeriodicTooltip({
  payload,
  anchorRect,
}: {
  payload: TooltipPayload | null;
  anchorRect: DOMRect | null;
}) {
  if (!payload || !anchorRect) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const tooltipWidth = 280;
  const estHeight = 190 + payload.rows.length * 18 + payload.badges.length * 36;

  let left = anchorRect.right + 10;
  if (left + tooltipWidth > vw - 12) {
    left = Math.max(12, anchorRect.left - tooltipWidth - 10);
  }
  let top = anchorRect.top;
  if (top + estHeight > vh - 12) {
    top = Math.max(12, vh - estHeight - 12);
  }

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ left, top, width: tooltipWidth }}
      className="pointer-events-none fixed z-50 rounded-sm border border-text/20 dark:border-white/20 bg-primary p-2.5 text-xs text-text shadow-lg"
    >
      <div className="flex items-baseline justify-between gap-2 border-b border-text/12 dark:border-white/12 pb-1.5">
        <div className="min-w-0">
          <div className="truncate font-semibold text-text">
            {payload.element.atomicNumber !== null
              ? `${payload.element.atomicNumber} · `
              : ""}
            {payload.element.name}{" "}
            <span className="font-mono text-text/70">
              ({payload.element.symbol})
            </span>
          </div>
          <div className="text-[10.5px] text-text/60">
            {payload.subtitle}
            {payload.provenance === "synthetic" && " · Synthetic model data"}
            {payload.provenance === "mixed" && " · Experimental + Synthetic"}
          </div>
        </div>
      </div>

      {payload.rows.length > 0 && (
        <dl className="mt-1.5 flex flex-col gap-1">
          {payload.rows.map((row) => (
            <div
              key={row.label}
              className="flex items-baseline justify-between gap-3 text-[11px]"
            >
              <dt className="flex min-w-0 items-center gap-1.5 text-text/70 truncate">
                {row.accentColor && (
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: row.accentColor }}
                  />
                )}
                <span className="truncate">{row.label}</span>
              </dt>
              <dd className="shrink-0 font-mono text-[11px] font-medium text-text tabular-nums">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {payload.badges.length > 0 && (
        <div className="mt-2 flex flex-col gap-1 border-t border-text/12 dark:border-white/12 pt-1.5">
          {payload.badges.map((badge) => (
            <div
              key={badge.id}
              className="text-[10.5px] leading-snug text-text/80"
            >
              <span className="font-mono font-semibold text-secondary mr-1">
                [{badge.symbol}]
              </span>
              <span className="font-medium">{badge.title}:</span>{" "}
              <span className="text-text/70">{badge.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
