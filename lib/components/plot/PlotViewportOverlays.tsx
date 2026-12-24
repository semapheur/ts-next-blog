"use client";

import { formatValue } from "lib/graphing/mathEngine";
import { getRampDef, rampCss } from "lib/graphing/ramp";
import type { ColormapLegendEntry } from "lib/graphing/types";

export function PlotModeHintBanner({ hint }: { hint: string }) {
  return (
    <div className="pointer-events-none absolute top-2.5 left-2.5 max-w-[min(28rem,calc(100%-1.5rem))] rounded-sm border border-text/15 dark:border-white/15 bg-primary/88 px-2.5 py-1 text-[11.5px] text-text/85 shadow-xs backdrop-blur-sm">
      {hint}
    </div>
  );
}

export function PlotColormapLegendOverlay({
  legends,
}: {
  legends: ColormapLegendEntry[];
}) {
  if (legends.length === 0) return null;

  return (
    <aside
      aria-label="Colormap legend"
      className="pointer-events-auto absolute top-2.5 right-2.5 w-56 shrink-0 rounded-md border border-text/15 dark:border-white/15 bg-primary/90 px-2.5 py-2 shadow-sm backdrop-blur-sm"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-text/10 dark:border-white/10 pb-1">
        <span className="text-[10.5px] font-semibold uppercase tracking-wide text-text/70">
          Colormap Legend
        </span>
        <span className="font-mono text-[10px] tabular-nums text-text/50">
          codomain
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {legends.map((leg) => {
          const rampDef = getRampDef(leg.rampId);
          const mid = (leg.min + leg.max) * 0.5;
          return (
            <div key={leg.id} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span className="truncate font-medium text-text/85">
                  {leg.name} · {leg.codomainLabel}
                </span>
                <span className="shrink-0 text-[10px] text-text/55">
                  {rampDef.name}
                  {leg.reverse ? " (rev)" : ""}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="h-2 w-full rounded-[0.15rem] border border-text/15 dark:border-white/15"
                style={{ background: rampCss(rampDef, Boolean(leg.reverse)) }}
              />
              <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/75">
                <span>{formatValue(leg.min, 3)}</span>
                <span>{formatValue(mid, 3)}</span>
                <span>{formatValue(leg.max, 3)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
