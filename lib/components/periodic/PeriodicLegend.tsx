"use client";

import {
  DUMBBELL_DATASET_BY_ID,
  HEATMAP_DATASET_BY_ID,
  HISTOGRAM_DATASET_BY_ID,
  SCATTER_LINE_DATASET_BY_ID,
} from "lib/periodic/benchmarkDatasets";
import { ELEMENT_CATEGORIES } from "lib/periodic/elementRegistry";
import {
  buildGradientCss,
  type SharedDumbbellScale,
  type SharedHeatmapScale,
  type SharedHistogramScale,
  type SharedScatterScale,
} from "lib/periodic/scaleEngine";
import type { ElementCategoryId, VisualizationConfig } from "lib/periodic/types";

function formatDomainNum(n: number): string {
  const abs = Math.abs(n);
  if (abs === 0) return "0";
  if (abs < 0.01 || abs >= 10000) return n.toExponential(1);
  if (abs >= 100) return n.toFixed(0);
  if (abs >= 10) return n.toFixed(1);
  return n.toFixed(2);
}

function SplitLayoutMiniDiagram({
  layout,
  labels,
}: {
  layout: "diagonal-2" | "quad-4";
  labels: string[];
}) {
  if (layout === "diagonal-2") {
    return (
      <div className="flex items-center gap-2 text-[10.5px] text-text/80">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-5 w-5 shrink-0 rounded-[2px] border border-text/30 dark:border-white/30"
        >
          <polygon points="0,0 24,0 0,24" fill="currentColor" fillOpacity="0.22" />
          <polygon points="24,0 24,24 0,24" fill="currentColor" fillOpacity="0.06" />
          <line x1="24" y1="0" x2="0" y2="24" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
        </svg>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-tight">
          <span>
            <strong className="font-mono text-[9.5px] uppercase text-text/60">TL:</strong>{" "}
            {labels[0] ?? "Segment 1"}
          </span>
          <span>
            <strong className="font-mono text-[9.5px] uppercase text-text/60">BR:</strong>{" "}
            {labels[1] ?? "Segment 2"}
          </span>
        </div>
      </div>
    );
  }

  const posTags = ["TL", "TR", "BL", "BR"];
  return (
    <div className="flex items-center gap-2 text-[10.5px] text-text/80">
      <div
        aria-hidden="true"
        className="grid h-5 w-5 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-[2px] border border-text/30 dark:border-white/30"
      >
        <span className="border-r border-b border-text/25 bg-text/20" />
        <span className="border-b border-text/25 bg-text/10" />
        <span className="border-r border-text/25 bg-text/10" />
        <span className="bg-text/5" />
      </div>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 leading-tight">
        {labels.slice(0, 4).map((lbl, idx) => (
          <span key={lbl}>
            <strong className="font-mono text-[9.5px] text-text/60">
              {posTags[idx]}:
            </strong>{" "}
            {lbl}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function PeriodicLegend({
  open,
  config,
  onChangeConfig,
  hoveredCategory,
  lockedCategories,
  onHoverCategory,
  onToggleCategoryLock,
  onClearCategoryLock,
  heatmapScale,
  histogramScale,
  scatterScale,
  dumbbellScale,
}: {
  open: boolean;
  config: VisualizationConfig;
  onChangeConfig: (next: VisualizationConfig) => void;
  hoveredCategory: ElementCategoryId | null;
  lockedCategories: ElementCategoryId[];
  onHoverCategory: (cat: ElementCategoryId | null) => void;
  onToggleCategoryLock: (cat: ElementCategoryId) => void;
  onClearCategoryLock: () => void;
  heatmapScale: SharedHeatmapScale | null;
  histogramScale: SharedHistogramScale | null;
  scatterScale: SharedScatterScale | null;
  dumbbellScale: SharedDumbbellScale | null;
}) {
  if (!open) return null;

  const hasLocked = lockedCategories.length > 0;

  return (
    <div className="flex flex-col gap-1.5 rounded-sm border border-text/12 dark:border-white/12 bg-primary/90 px-2.5 py-2 text-text">
      {/* Category Legend (always interactive, independent of active visualization mode) */}
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-text/55">
          Families
        </span>
        {ELEMENT_CATEGORIES.map((cat) => {
          const isLocked = lockedCategories.includes(cat.id);
          const isHovered = hoveredCategory === cat.id;
          const dimmedByOther =
            (hoveredCategory !== null && hoveredCategory !== cat.id) ||
            (hasLocked && !isLocked && hoveredCategory === null);

          return (
            <button
              key={cat.id}
              type="button"
              title={`${cat.label} — hover to highlight, click to lock`}
              aria-pressed={isLocked}
              onPointerEnter={() => onHoverCategory(cat.id)}
              onPointerLeave={() => onHoverCategory(null)}
              onFocus={() => onHoverCategory(cat.id)}
              onBlur={() => onHoverCategory(null)}
              onClick={() => onToggleCategoryLock(cat.id)}
              className={`inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 text-[10.5px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
                isLocked
                  ? "border-secondary bg-text/6 dark:bg-white/10 font-semibold text-text shadow-2xs"
                  : isHovered
                    ? "border-text/45 dark:border-white/45 bg-text/5 dark:bg-white/8 text-text"
                    : "border-text/12 dark:border-white/12 text-text/85 hover:border-text/30"
              } ${dimmedByOther ? "opacity-50" : "opacity-100"}`}
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-text/25 dark:border-white/25"
                style={{ backgroundColor: `rgb(var(${cat.cssVar}))` }}
              />
              <span className="whitespace-nowrap">{cat.shortLabel}</span>
            </button>
          );
        })}
        {hasLocked && (
          <button
            type="button"
            onClick={onClearCategoryLock}
            className="ml-1 rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10px] font-medium text-text/75 hover:border-text/40 hover:text-text cursor-pointer"
          >
            Clear filter
          </button>
        )}
      </div>

      {/* Mode-specific Legend */}
      {config.mode === "heatmap" && heatmapScale && (
        <HeatmapLegendContent config={config} scale={heatmapScale} />
      )}

      {config.mode === "histogram" && histogramScale && (
        <HistogramLegendContent config={config} scale={histogramScale} />
      )}

      {config.mode === "scatter-line" && scatterScale && (
        <ScatterLegendContent
          config={config}
          scale={scatterScale}
          onChangeConfig={onChangeConfig}
        />
      )}

      {config.mode === "dumbbell" && dumbbellScale && (
        <DumbbellLegendContent
          config={config}
          scale={dumbbellScale}
          onChangeConfig={onChangeConfig}
        />
      )}
    </div>
  );
}

function HeatmapLegendContent({
  config,
  scale,
}: {
  config: Extract<VisualizationConfig, { mode: "heatmap" }>;
  scale: SharedHeatmapScale;
}) {
  const ds = HEATMAP_DATASET_BY_ID[config.datasetId];
  const gradientCss = buildGradientCss(config.palette, config.palette_range);
  const firstDomain = scale.segmentDomains[0];
  const unit = ds.segments[0]?.unit ?? "";

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-text/10 dark:border-white/10 pt-1.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <span className="font-semibold text-text">{ds.label}</span>
          {ds.provenance === "synthetic" && (
            <span className="ml-1.5 font-mono text-[10px] text-secondary font-medium">
              [Synthetic]
            </span>
          )}
        </div>

        {/* Continuous / Diverging Color Bar */}
        {config.domainMode === "shared" && firstDomain ? (
          <div className="flex items-center gap-2 font-mono text-[10.5px] tabular-nums">
            <span className="text-text/75">
              {formatDomainNum(firstDomain[0])}
              {unit ? ` ${unit}` : ""}
            </span>
            <div
              aria-label="Heatmap color scale"
              className="h-3 w-36 rounded-[2px] border border-text/20 dark:border-white/20"
              style={{ background: gradientCss }}
            />
            {config.scaleType === "diverging" && (
              <span className="text-text/60 text-[10px]">
                (0 {unit})
              </span>
            )}
            <span className="text-text/75">
              {formatDomainNum(firstDomain[1])}
              {unit ? ` ${unit}` : ""}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tabular-nums text-text/75">
            <div
              className="h-3 w-24 rounded-[2px] border border-text/20 dark:border-white/20"
              style={{ background: gradientCss }}
            />
            {ds.segments.map((seg, i) => {
              const dom = scale.segmentDomains[i];
              if (!dom) return null;
              return (
                <span key={seg.id}>
                  {seg.label}: [{formatDomainNum(dom[0])}, {formatDomainNum(dom[1])}]
                  {seg.unit ? ` ${seg.unit}` : ""}
                </span>
              );
            })}
          </div>
        )}

        {ds.id === "melting_error_models" && (
          <span className="text-[10.5px] text-text/70">
            Blue &lt; 0 K (underestimated) · Neutral = 0 K · Red &gt; 0 K (overestimated)
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {config.layout !== "single" && (
          <SplitLayoutMiniDiagram
            layout={config.layout}
            labels={ds.split_labels}
          />
        )}

        <div className="flex items-center gap-1.5 text-[10.5px] text-text/70">
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="h-3.5 w-3.5 shrink-0 rounded-[2px] border border-text/25 dark:border-white/25 text-text"
          >
            <defs>
              <pattern
                id="legend-missing-hatch"
                width="4"
                height="4"
                patternTransform="rotate(45)"
                patternUnits="userSpaceOnUse"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="4"
                  stroke="currentColor"
                  strokeOpacity="0.35"
                  strokeWidth="1.5"
                />
              </pattern>
            </defs>
            <rect width="16" height="16" fill="url(#legend-missing-hatch)" />
          </svg>
          <span>Missing / N/A (≠ 0)</span>
        </div>
      </div>
    </div>
  );
}

function HistogramLegendContent({
  config,
  scale,
}: {
  config: Extract<VisualizationConfig, { mode: "histogram" }>;
  scale: SharedHistogramScale;
}) {
  const ds = HISTOGRAM_DATASET_BY_ID[config.datasetId];
  const xDom = scale.xDomain;
  const binWidth =
    xDom && config.binCount > 0 ? (xDom[1] - xDom[0]) / config.binCount : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-text/10 dark:border-white/10 pt-1.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <span className="font-semibold text-text">{ds.label}</span>
          {ds.provenance === "synthetic" && (
            <span className="ml-1.5 font-mono text-[10px] text-secondary font-medium">
              [Synthetic]
            </span>
          )}
        </div>
        {xDom && (
          <span className="font-mono text-[10.5px] text-text/75 tabular-nums">
            Shared X ({ds.xLabel}): [{formatDomainNum(xDom[0])}, {formatDomainNum(xDom[1])}]{" "}
            {ds.xUnit}
            {binWidth !== null && ` · Δbin = ${formatDomainNum(binWidth)} ${ds.xUnit}`}
          </span>
        )}
        <span className="font-mono text-[10.5px] text-text/75 tabular-nums">
          Shared Y ({ds.yLabel}): 0–{scale.maxBinCount} ({scale.yScale})
        </span>
      </div>
      <span className="text-[10.5px] text-text/65">{ds.description}</span>
    </div>
  );
}

function ScatterLegendContent({
  config,
  scale,
  onChangeConfig,
}: {
  config: Extract<VisualizationConfig, { mode: "scatter-line" }>;
  scale: SharedScatterScale;
  onChangeConfig: (next: VisualizationConfig) => void;
}) {
  const ds = SCATTER_LINE_DATASET_BY_ID[config.datasetId];

  const toggleSeries = (seriesId: string) => {
    const exists = config.visibleSeriesIds.includes(seriesId);
    const next = exists
      ? config.visibleSeriesIds.filter((id) => id !== seriesId)
      : [...config.visibleSeriesIds, seriesId];
    if (next.length === 0) return;
    onChangeConfig({ ...config, visibleSeriesIds: next });
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-text/10 dark:border-white/10 pt-1.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold text-text">{ds.label}</span>
        {scale.xDomain && scale.yDomain && (
          <span className="font-mono text-[10.5px] text-text/75 tabular-nums">
            X: [{formatDomainNum(scale.xDomain[0])}, {formatDomainNum(scale.xDomain[1])}]
            {ds.xUnit ? ` ${ds.xUnit}` : ""} · Y: [{formatDomainNum(scale.yDomain[0])},{" "}
            {formatDomainNum(scale.yDomain[1])}]
            {ds.yUnit ? ` ${ds.yUnit}` : ""} ({scale.yScale})
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {ds.series.map((s) => {
          const active = config.visibleSeriesIds.includes(s.id);
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={active}
              onClick={() => toggleSeries(s.id)}
              className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10.5px] transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
                active
                  ? "border-text/20 dark:border-white/20 bg-primary text-text opacity-100"
                  : "border-text/10 dark:border-white/10 text-text/50 opacity-55"
              }`}
            >
              <span
                aria-hidden="true"
                className="inline-block h-0.5 w-3.5"
                style={{
                  backgroundColor: s.dashed ? "transparent" : s.color,
                  borderTop: s.dashed ? `2px dashed ${s.color}` : undefined,
                }}
              />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DumbbellLegendContent({
  config,
  scale,
  onChangeConfig,
}: {
  config: Extract<VisualizationConfig, { mode: "dumbbell" }>;
  scale: SharedDumbbellScale;
  onChangeConfig: (next: VisualizationConfig) => void;
}) {
  const ds = DUMBBELL_DATASET_BY_ID[config.datasetId];

  const toggleModel = (modelId: string) => {
    const exists = config.visibleModelIds.includes(modelId);
    const next = exists
      ? config.visibleModelIds.filter((id) => id !== modelId)
      : [...config.visibleModelIds, modelId];
    if (next.length === 0) return;
    onChangeConfig({ ...config, visibleModelIds: next });
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-text/10 dark:border-white/10 pt-1.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold text-text">{ds.label}</span>
        {scale.xDomain && (
          <span className="font-mono text-[10.5px] text-text/75 tabular-nums">
            Shared axis: [{formatDomainNum(scale.xDomain[0])},{" "}
            {formatDomainNum(scale.xDomain[1])}] {ds.unit}
          </span>
        )}
        <span className="inline-flex items-center gap-1 text-[10.5px] text-text/80">
          <span className="inline-block h-3 w-0.5 bg-text/80" aria-hidden="true" />
          Experimental ref tick
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {ds.models.map((m, idx) => {
          const active = config.visibleModelIds.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              onClick={() => toggleModel(m.id)}
              className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10.5px] transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
                active
                  ? "border-text/20 dark:border-white/20 bg-primary text-text opacity-100"
                  : "border-text/10 dark:border-white/10 text-text/50 opacity-55"
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: m.color }}
              />
              <span>
                Lane {idx + 1}: {m.shortLabel}
              </span>
            </button>
          );
        })}

        {config.colorByError && (
          <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-text/75">
            <span>−{formatDomainNum(scale.maxAbsError)} K</span>
            <div
              className="h-2.5 w-20 rounded-[2px] border border-text/20 dark:border-white/20"
              style={{ background: buildGradientCss("RdBu", [1, 0]) }}
            />
            <span>+{formatDomainNum(scale.maxAbsError)} K</span>
          </div>
        )}
      </div>
    </div>
  );
}
