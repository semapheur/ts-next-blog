"use client";

import { memo, type FocusEvent, type PointerEvent } from "react";
import { CATEGORY_BY_ID } from "lib/periodic/elementRegistry";
import type {
  ComputedDumbbellTile,
  ComputedHeatmapTile,
  ComputedHistogramTile,
  ComputedScatterSeriesTile,
} from "lib/periodic/scaleEngine";
import type {
  HeatmapLayout,
  PeriodicElement,
  TileBadge,
  VisualizationConfig,
} from "lib/periodic/types";
import {
  DumbbellTileRenderer,
  HeatmapTileRenderer,
  HistogramTileRenderer,
  ScatterLineTileRenderer,
} from "./TileRenderers";

export type CategoryHighlightState = "normal" | "highlighted" | "dimmed";

export interface PeriodicElementTileProps {
  element: PeriodicElement;
  config: VisualizationConfig;
  highlightState: CategoryHighlightState;
  isSelected: boolean;
  badges: TileBadge[];
  heatmapTile?: ComputedHeatmapTile;
  histogramTile?: ComputedHistogramTile;
  histogramMaxCount?: number;
  scatterSeries?: ComputedScatterSeriesTile[];
  scatterXDomain?: [number, number] | null;
  scatterYDomain?: [number, number] | null;
  dumbbellTile?: ComputedDumbbellTile;
  dumbbellXDomain?: [number, number] | null;
  onInspect: (element: PeriodicElement, rect: DOMRect) => void;
  onInspectLeave: (element: PeriodicElement) => void;
  onPinElement: (element: PeriodicElement) => void;
}

export const PeriodicElementTile = memo(function PeriodicElementTile({
  element,
  config,
  highlightState,
  isSelected,
  badges,
  heatmapTile,
  histogramTile,
  histogramMaxCount = 1,
  scatterSeries,
  scatterXDomain = null,
  scatterYDomain = null,
  dumbbellTile,
  dumbbellXDomain = null,
  onInspect,
  onInspectLeave,
  onPinElement,
}: PeriodicElementTileProps) {
  const category = CATEGORY_BY_ID[element.categoryId];
  const isChartMode =
    !element.isPlaceholderRange &&
    (config.mode === "histogram" ||
      config.mode === "scatter-line" ||
      config.mode === "dumbbell");
  const isHeatmap = !element.isPlaceholderRange && config.mode === "heatmap";
  const heatmapLayout: HeatmapLayout =
    config.mode === "heatmap" ? config.layout : "single";
  const isMultiSplitHeatmap = isHeatmap && heatmapLayout !== "single";

  const handlePointerEnter = (e: PointerEvent<HTMLButtonElement>) => {
    onInspect(element, e.currentTarget.getBoundingClientRect());
  };

  const handleFocus = (e: FocusEvent<HTMLButtonElement>) => {
    onInspect(element, e.currentTarget.getBoundingClientRect());
  };

  const handlePointerLeave = () => {
    onInspectLeave(element);
  };

  const handleBlur = () => {
    onInspectLeave(element);
  };

  // Theme-aware background & text styling per visualization mode
  const tileStyle: React.CSSProperties = {
    gridColumn: element.xpos,
    gridRow: element.ypos,
  };

  let singleTextColor: string | undefined;
  if (element.isPlaceholderRange || config.mode === "categories") {
    tileStyle.backgroundColor = `rgb(var(${category.cssVar}))`;
  } else if (isHeatmap && heatmapLayout === "single" && heatmapTile) {
    singleTextColor = heatmapTile.primaryTextCss ?? undefined;
    if (!heatmapTile.segments[0]?.fillCss) {
      tileStyle.backgroundColor = "rgb(var(--color-primary))";
    }
  } else if (isHeatmap) {
    tileStyle.backgroundColor = "rgb(var(--color-primary))";
  }

  const dimClasses =
    highlightState === "dimmed"
      ? "opacity-20 saturate-40"
      : "opacity-100";

  const borderClasses =
    highlightState === "highlighted"
      ? "z-20 ring-2 ring-secondary border-secondary shadow-sm"
      : isSelected
        ? "z-10 ring-1 ring-text/60 border-text/60 dark:border-white/60"
        : "border-text/18 dark:border-white/15 hover:border-text/65 dark:hover:border-white/65 hover:z-10";

  const primaryBadge = badges[0];
  const badgeAria =
    badges.length > 0
      ? `, caveat: ${badges.map((b) => b.title).join("; ")}`
      : "";

  const ariaLabel = element.isPlaceholderRange
    ? `${element.number} ${element.name}, ${category.label}`
    : `${element.atomicNumber} ${element.name} (${element.symbol}), ${category.label}${badgeAria}`;

  return (
    <button
      type="button"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onClick={() => onPinElement(element)}
      aria-label={ariaLabel}
      aria-pressed={isSelected}
      style={tileStyle}
      className={`@container relative overflow-hidden rounded-[3px] border text-left transition-[opacity,border-color,box-shadow,filter] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary focus-visible:z-20 ${
        isChartMode ? "bg-primary/95" : ""
      } ${dimClasses} ${borderClasses}`}
    >
      {/* Background visualization layer */}
      {isHeatmap && heatmapTile && (
        <HeatmapTileRenderer tile={heatmapTile} layout={heatmapLayout} />
      )}

      {/* Placeholder range marker (La-Lu, Ac-Lr) */}
      {element.isPlaceholderRange ? (
        <div className="relative z-10 flex size-full flex-col items-center justify-center p-0.5 text-center text-text">
          <span className="font-mono text-[clamp(0.45rem,14cqw,0.68rem)] font-medium opacity-75 leading-none tabular-nums">
            {element.number}
          </span>
          <span className="mt-0.5 font-semibold text-[clamp(0.5rem,20cqw,0.85rem)] leading-none">
            {element.symbol}
          </span>
        </div>
      ) : isChartMode ? (
        /* Chart layout: compact header + bottom plot canvas */
        <div className="relative z-10 flex size-full flex-col justify-between p-[3px]">
          <div className="flex items-baseline justify-between gap-0.5 leading-none text-text">
            <span className="font-mono text-[clamp(0.42rem,14cqw,0.65rem)] font-semibold opacity-70 tabular-nums">
              {element.atomicNumber}
            </span>
            <span className="font-bold text-[clamp(0.52rem,22cqw,0.88rem)] tracking-tight">
              {element.symbol}
            </span>
            {primaryBadge ? (
              <span
                aria-hidden="true"
                className="rounded-[2px] border border-secondary/35 bg-primary/90 px-0.5 font-mono text-[8px] font-bold leading-tight text-secondary"
              >
                {primaryBadge.symbol}
              </span>
            ) : (
              <span className="w-2" aria-hidden="true" />
            )}
          </div>

          <div className="relative min-h-0 flex-1 pt-0.5">
            {config.mode === "histogram" && histogramTile && (
              <HistogramTileRenderer
                tile={histogramTile}
                maxBinCount={histogramMaxCount}
                yScale={config.yScale}
              />
            )}
            {config.mode === "scatter-line" && scatterSeries && (
              <ScatterLineTileRenderer
                seriesList={scatterSeries}
                xDomain={scatterXDomain}
                yDomain={scatterYDomain}
                yScale={config.yScale}
                variant={config.variant}
              />
            )}
            {config.mode === "dumbbell" && dumbbellTile && (
              <DumbbellTileRenderer
                tile={dumbbellTile}
                xDomain={dumbbellXDomain}
              />
            )}
          </div>
        </div>
      ) : (
        /* Categories or Heatmap layout: centered symbol + top-left number + bottom name */
        <div
          className="relative z-10 flex size-full flex-col justify-between p-[3px]"
          style={singleTextColor ? { color: singleTextColor } : undefined}
        >
          <div className="flex items-start justify-between gap-0.5">
            <span
              className={`@[2.5rem]:visible invisible font-mono text-[clamp(0.45rem,15cqw,0.7rem)] font-bold leading-none tabular-nums ${
                isMultiSplitHeatmap
                  ? "rounded-[2px] bg-primary/85 px-0.5 py-[1px] text-text shadow-2xs"
                  : singleTextColor
                    ? ""
                    : "text-text/85"
              }`}
            >
              {element.atomicNumber}
            </span>
            {primaryBadge && (
              <span
                aria-hidden="true"
                className="rounded-[2px] border border-secondary/40 bg-primary/90 px-0.5 font-mono text-[8.5px] font-bold leading-tight text-secondary shadow-2xs"
              >
                {primaryBadge.symbol}
              </span>
            )}
          </div>

          <span
            className={`mx-auto my-auto font-semibold leading-none tracking-tight text-[clamp(0.45rem,0.35rem+24cqw,1.25rem)] ${
              isMultiSplitHeatmap
                ? "rounded-[2px] bg-primary/82 px-1 py-[1px] text-text shadow-2xs"
                : singleTextColor
                  ? ""
                  : "text-text"
            }`}
          >
            {element.symbol}
          </span>

          <span
            className={`@[3.1rem]:visible invisible mx-auto max-w-full truncate text-center text-[clamp(0.4rem,13cqw,0.62rem)] leading-none ${
              isMultiSplitHeatmap
                ? "rounded-[2px] bg-primary/85 px-0.5 py-[1px] text-text/90"
                : singleTextColor
                  ? "opacity-85"
                  : "text-text/80"
            }`}
          >
            {element.name}
          </span>
        </div>
      )}
    </button>
  );
});
