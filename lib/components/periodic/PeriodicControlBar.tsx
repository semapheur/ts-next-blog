"use client";

import { PlotSegmented, PlotSelect } from "lib/components/plot/PlotUiPrimitives";
import {
  DUMBBELL_DATASETS,
  DUMBBELL_DATASET_BY_ID,
  HEATMAP_DATASETS,
  HEATMAP_DATASET_BY_ID,
  HISTOGRAM_DATASETS,
  HISTOGRAM_DATASET_BY_ID,
  SCATTER_LINE_DATASETS,
  SCATTER_LINE_DATASET_BY_ID,
} from "lib/periodic/benchmarkDatasets";
import type {
  DumbbellDatasetId,
  HeatmapDatasetId,
  HeatmapLayout,
  HeatmapPaletteId,
  HistogramDatasetId,
  ScaleType,
  ScatterLineDatasetId,
  VisualizationConfig,
  VisualizationMode,
} from "lib/periodic/types";

const MODE_OPTIONS: Array<{ value: VisualizationMode; label: string }> = [
  { value: "categories", label: "Categories" },
  { value: "heatmap", label: "Heatmap" },
  { value: "histogram", label: "Histogram" },
  { value: "scatter-line", label: "Scatter / Line" },
  { value: "dumbbell", label: "Dumbbell" },
];

const PALETTE_OPTIONS: Array<{ value: HeatmapPaletteId; label: string }> = [
  { value: "Viridis", label: "Viridis" },
  { value: "Plasma", label: "Plasma" },
  { value: "YlGnBu", label: "YlGnBu" },
  { value: "RdBu", label: "RdBu (Diverging)" },
  { value: "Coolwarm", label: "Coolwarm (Diverging)" },
];

const SCALE_OPTIONS: Array<{ value: ScaleType; label: string }> = [
  { value: "linear", label: "Linear" },
  { value: "log", label: "Log" },
  { value: "diverging", label: "Diverging" },
];

const LAYOUT_LABELS: Record<HeatmapLayout, string> = {
  single: "Single",
  "diagonal-2": "Diagonal (2-way)",
  "quad-4": "Quad (4-way)",
};

const BIN_COUNT_OPTIONS = [
  { value: "4", label: "4 bins" },
  { value: "6", label: "6 bins" },
  { value: "8", label: "8 bins" },
  { value: "9", label: "9 bins" },
  { value: "12", label: "12 bins" },
  { value: "16", label: "16 bins" },
];

const HEATMAP_GROUPS = [
  {
    label: "Element Properties",
    options: HEATMAP_DATASETS.filter(
      (d) =>
        d.id !== "melting_error_models" &&
        d.id !== "melting_vs_boiling" &&
        d.id !== "atomic_profile_quad",
    ).map((d) => ({ value: d.id, label: d.label })),
  },
  {
    label: "Split & Synthetic Benchmarks",
    options: HEATMAP_DATASETS.filter(
      (d) =>
        d.id === "melting_error_models" ||
        d.id === "melting_vs_boiling" ||
        d.id === "atomic_profile_quad",
    ).map((d) => ({ value: d.id, label: d.label })),
  },
];

export function createDefaultConfigForMode(
  mode: VisualizationMode,
): VisualizationConfig {
  switch (mode) {
    case "categories":
      return { mode: "categories" };
    case "heatmap": {
      const ds = HEATMAP_DATASET_BY_ID.electronegativity;
      return {
        mode: "heatmap",
        datasetId: ds.id,
        layout: ds.defaultLayout,
        scaleType: ds.defaultColorScale.scaleType,
        palette: ds.defaultColorScale.palette,
        symmetric: ds.defaultColorScale.symmetric,
        center: ds.defaultColorScale.center,
        palette_range: ds.defaultColorScale.palette_range,
        domainMode: ds.defaultColorScale.domainMode,
      };
    }
    case "histogram": {
      const ds = HISTOGRAM_DATASET_BY_ID.emission_spectra;
      return {
        mode: "histogram",
        datasetId: ds.id,
        binCount: ds.defaultBins,
        yScale: "linear",
      };
    }
    case "scatter-line": {
      const ds = SCATTER_LINE_DATASET_BY_ID.ionization_ladder;
      return {
        mode: "scatter-line",
        datasetId: ds.id,
        variant: ds.defaultVariant,
        visibleSeriesIds: ds.series.map((s) => s.id),
        yScale: "log",
      };
    }
    case "dumbbell": {
      const ds = DUMBBELL_DATASET_BY_ID.melting_point_models;
      return {
        mode: "dumbbell",
        datasetId: ds.id,
        colorByError: true,
        visibleModelIds: ds.models.map((m) => m.id),
      };
    }
  }
}

export default function PeriodicControlBar({
  config,
  onChangeConfig,
  legendOpen,
  onToggleLegend,
  hasCategoryFilter,
  onResetAll,
}: {
  config: VisualizationConfig;
  onChangeConfig: (next: VisualizationConfig) => void;
  legendOpen: boolean;
  onToggleLegend: () => void;
  hasCategoryFilter: boolean;
  onResetAll: () => void;
}) {
  const handleModeChange = (nextMode: VisualizationMode) => {
    if (nextMode === config.mode) return;
    onChangeConfig(createDefaultConfigForMode(nextMode));
  };

  const handleHeatmapDatasetChange = (id: HeatmapDatasetId) => {
    if (config.mode !== "heatmap") return;
    const ds = HEATMAP_DATASET_BY_ID[id];
    onChangeConfig({
      mode: "heatmap",
      datasetId: ds.id,
      layout: ds.defaultLayout,
      scaleType: ds.defaultColorScale.scaleType,
      palette: ds.defaultColorScale.palette,
      symmetric: ds.defaultColorScale.symmetric,
      center: ds.defaultColorScale.center,
      palette_range: ds.defaultColorScale.palette_range,
      domainMode: ds.defaultColorScale.domainMode,
    });
  };

  const handleHistogramDatasetChange = (id: HistogramDatasetId) => {
    const ds = HISTOGRAM_DATASET_BY_ID[id];
    onChangeConfig({
      mode: "histogram",
      datasetId: ds.id,
      binCount: ds.defaultBins,
      yScale: config.mode === "histogram" ? config.yScale : "linear",
    });
  };

  const handleScatterDatasetChange = (id: ScatterLineDatasetId) => {
    const ds = SCATTER_LINE_DATASET_BY_ID[id];
    onChangeConfig({
      mode: "scatter-line",
      datasetId: ds.id,
      variant: ds.defaultVariant,
      visibleSeriesIds: ds.series.map((s) => s.id),
      yScale: id === "ionization_ladder" ? "log" : "linear",
    });
  };

  const handleDumbbellDatasetChange = (id: DumbbellDatasetId) => {
    const ds = DUMBBELL_DATASET_BY_ID[id];
    onChangeConfig({
      mode: "dumbbell",
      datasetId: ds.id,
      colorByError: config.mode === "dumbbell" ? config.colorByError : true,
      visibleModelIds: ds.models.map((m) => m.id),
    });
  };

  const isReversed =
    config.mode === "heatmap" &&
    config.palette_range[0] > config.palette_range[1];

  const heatmapDataset =
    config.mode === "heatmap" ? HEATMAP_DATASET_BY_ID[config.datasetId] : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-text/12 dark:border-white/12 bg-primary/95 px-2.5 py-1.5 text-text">
      <div className="flex flex-wrap items-center gap-2">
        <PlotSegmented
          value={config.mode}
          options={MODE_OPTIONS}
          onChange={handleModeChange}
          ariaLabel="Periodic table visualization mode"
          size="xs"
          variant="solid"
          fullWidth={false}
        />

        {config.mode === "heatmap" && heatmapDataset && (
          <>
            <PlotSelect
              value={config.datasetId}
              groups={HEATMAP_GROUPS}
              onChange={handleHeatmapDatasetChange}
              ariaLabel="Heatmap dataset"
              size="xs"
              triggerClassName="max-w-[230px]"
            />

            {heatmapDataset.allowedLayouts.length > 1 && (
              <PlotSelect
                value={config.layout}
                options={heatmapDataset.allowedLayouts.map((l) => ({
                  value: l,
                  label: LAYOUT_LABELS[l],
                }))}
                onChange={(layout) =>
                  onChangeConfig({ ...config, layout })
                }
                ariaLabel="Heatmap segment layout"
                size="xs"
              />
            )}

            <PlotSelect
              value={config.palette}
              options={PALETTE_OPTIONS}
              onChange={(palette) =>
                onChangeConfig({ ...config, palette })
              }
              ariaLabel="Color palette"
              size="xs"
            />

            <PlotSelect
              value={config.scaleType}
              options={SCALE_OPTIONS}
              onChange={(scaleType) =>
                onChangeConfig({
                  ...config,
                  scaleType,
                  symmetric:
                    scaleType === "diverging" ? config.symmetric : false,
                })
              }
              ariaLabel="Numeric scale type"
              size="xs"
            />

            {config.layout !== "single" && (
              <PlotSelect
                value={config.domainMode}
                options={[
                  { value: "shared", label: "Shared domain" },
                  { value: "per-segment", label: "Per-segment" },
                ]}
                onChange={(domainMode) =>
                  onChangeConfig({ ...config, domainMode })
                }
                ariaLabel="Split heatmap domain mode"
                size="xs"
              />
            )}

            {config.scaleType === "diverging" && (
              <button
                type="button"
                aria-pressed={config.symmetric}
                onClick={() =>
                  onChangeConfig({
                    ...config,
                    symmetric: !config.symmetric,
                  })
                }
                className={`rounded-sm border px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
                  config.symmetric
                    ? "border-secondary bg-secondary text-white"
                    : "border-text/20 dark:border-white/20 bg-primary text-text/80 hover:border-text/35"
                }`}
              >
                Symmetric ±
              </button>
            )}

            <button
              type="button"
              aria-pressed={isReversed}
              title="Toggle palette_range between [0, 1] and [1, 0]"
              onClick={() =>
                onChangeConfig({
                  ...config,
                  palette_range: isReversed ? [0, 1] : [1, 0],
                })
              }
              className={`rounded-sm border px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
                isReversed
                  ? "border-secondary bg-secondary text-white"
                  : "border-text/20 dark:border-white/20 bg-primary text-text/80 hover:border-text/35"
              }`}
            >
              {isReversed ? "Range [1,0]" : "Range [0,1]"}
            </button>
          </>
        )}

        {config.mode === "histogram" && (
          <>
            <PlotSelect
              value={config.datasetId}
              options={HISTOGRAM_DATASETS.map((d) => ({
                value: d.id,
                label: d.label,
              }))}
              onChange={handleHistogramDatasetChange}
              ariaLabel="Histogram dataset"
              size="xs"
              triggerClassName="max-w-[230px]"
            />
            <PlotSelect
              value={String(config.binCount)}
              options={BIN_COUNT_OPTIONS}
              onChange={(val) =>
                onChangeConfig({
                  ...config,
                  binCount: Number.parseInt(val, 10) || 8,
                })
              }
              ariaLabel="Histogram bin count"
              size="xs"
            />
            <PlotSegmented
              value={config.yScale}
              options={[
                { value: "linear", label: "Linear Y" },
                { value: "log", label: "Log Y" },
              ]}
              onChange={(yScale) => onChangeConfig({ ...config, yScale })}
              ariaLabel="Histogram y-axis scale"
              size="xs"
              fullWidth={false}
            />
          </>
        )}

        {config.mode === "scatter-line" && (
          <>
            <PlotSelect
              value={config.datasetId}
              options={SCATTER_LINE_DATASETS.map((d) => ({
                value: d.id,
                label: d.label,
              }))}
              onChange={handleScatterDatasetChange}
              ariaLabel="Scatter and line dataset"
              size="xs"
              triggerClassName="max-w-[240px]"
            />
            <PlotSegmented
              value={config.variant}
              options={[
                { value: "scatter", label: "Scatter" },
                { value: "line", label: "Line" },
                { value: "both", label: "Both" },
              ]}
              onChange={(variant) => onChangeConfig({ ...config, variant })}
              ariaLabel="Plot geometry"
              size="xs"
              fullWidth={false}
            />
            <PlotSegmented
              value={config.yScale}
              options={[
                { value: "linear", label: "Linear Y" },
                { value: "log", label: "Log Y" },
              ]}
              onChange={(yScale) => onChangeConfig({ ...config, yScale })}
              ariaLabel="Scatter y-axis scale"
              size="xs"
              fullWidth={false}
            />
          </>
        )}

        {config.mode === "dumbbell" && (
          <>
            <PlotSelect
              value={config.datasetId}
              options={DUMBBELL_DATASETS.map((d) => ({
                value: d.id,
                label: d.label,
              }))}
              onChange={handleDumbbellDatasetChange}
              ariaLabel="Dumbbell dataset"
              size="xs"
              triggerClassName="max-w-[280px]"
            />
            <button
              type="button"
              aria-pressed={config.colorByError}
              onClick={() =>
                onChangeConfig({
                  ...config,
                  colorByError: !config.colorByError,
                })
              }
              className={`rounded-sm border px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
                config.colorByError
                  ? "border-secondary bg-secondary text-white"
                  : "border-text/20 dark:border-white/20 bg-primary text-text/80 hover:border-text/35"
              }`}
            >
              Color by error
            </button>
          </>
        )}
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        {(config.mode !== "categories" || hasCategoryFilter) && (
          <button
            type="button"
            onClick={onResetAll}
            className="rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-0.5 text-[10.5px] font-medium text-text/75 hover:border-text/35 hover:text-text transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
          >
            Reset
          </button>
        )}
        <button
          type="button"
          aria-expanded={legendOpen}
          onClick={onToggleLegend}
          className="inline-flex items-center gap-1 rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-0.5 text-[10.5px] font-medium text-text/85 hover:border-text/35 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
        >
          <span>{legendOpen ? "Hide legend" : "Show legend"}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className={`h-2.5 w-2.5 transition-transform duration-150 ${
              legendOpen ? "rotate-180" : ""
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2.5 4.5 6 8l3.5-3.5" />
          </svg>
        </button>
      </div>
    </div>
  );
}
