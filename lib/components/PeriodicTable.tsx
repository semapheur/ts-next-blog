"use client";

import { useCallback, useMemo, useState } from "react";
import BohrAtom from "lib/components/BohrAtom";
import PeriodicControlBar from "lib/components/periodic/PeriodicControlBar";
import {
  PeriodicElementTile,
  type CategoryHighlightState,
} from "lib/components/periodic/PeriodicElementTile";
import PeriodicLegend from "lib/components/periodic/PeriodicLegend";
import PeriodicTooltip from "lib/components/periodic/PeriodicTooltip";
import SpectralLines from "lib/components/SpectralLines";
import {
  DUMBBELL_DATASET_BY_ID,
  HEATMAP_DATASET_BY_ID,
  HISTOGRAM_DATASET_BY_ID,
  SCATTER_LINE_DATASET_BY_ID,
} from "lib/periodic/benchmarkDatasets";
import {
  CATEGORY_BY_ID,
  ELEMENTS,
  formatPropertyValue,
  PROPERTIES,
  PROPERTY_BY_ID,
} from "lib/periodic/elementRegistry";
import {
  computeSharedDumbbellScale,
  computeSharedHeatmapScale,
  computeSharedHistogramScale,
  computeSharedScatterScale,
  type SharedDumbbellScale,
  type SharedHeatmapScale,
  type SharedHistogramScale,
  type SharedScatterScale,
} from "lib/periodic/scaleEngine";
import type {
  ElementCategoryId,
  PeriodicElement,
  TileBadge,
  TooltipPayload,
  VisualizationConfig,
} from "lib/periodic/types";

function formatSignedValue(
  value: number | null | undefined,
  unit: string,
  precision = 1,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Missing";
  }
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const formatted = Math.abs(value).toFixed(precision);
  return unit ? `${sign}${formatted} ${unit}` : `${sign}${formatted}`;
}

function ElementInfo({
  element,
  isPinned,
}: {
  element: PeriodicElement | undefined;
  isPinned: boolean;
}) {
  if (!element || element.isPlaceholderRange) {
    return (
      <div className="col-span-4 row-span-2 flex flex-col items-center justify-center rounded-sm border border-dashed border-text/15 dark:border-white/15 bg-primary/40 px-4 text-center text-text/65">
        <p className="text-xs font-medium text-text/80">
          Interactive Periodic Table Inspector
        </p>
        <p className="mt-1 max-w-md text-[11px] leading-snug text-text/60">
          Hover or focus any element tile for live atomic shell geometry,
          optical emission spectra, and per-dataset measurements. Click a tile
          to pin it here.
        </p>
      </div>
    );
  }

  const category = CATEGORY_BY_ID[element.categoryId];
  const ie1 = PROPERTY_BY_ID.first_ionization_energy.getValue(element);
  const covalentR = PROPERTY_BY_ID.covalent_radius.getValue(element);
  const description =
    element.year_discovered === null
      ? "Theoretical / unconfirmed"
      : typeof element.year_discovered === "string"
        ? "Known since ancient times"
        : `Discovered in ${element.year_discovered}${
            element.discovered_by ? ` by ${element.discovered_by}` : ""
          }`;

  return (
    <>
      <div className="col-span-3 flex flex-col justify-center px-2 text-text">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h1 className="text-[clamp(0.95rem,0.9cqw+0.85rem,1.65rem)] font-semibold leading-tight tracking-tight">
            <span className="font-mono tabular-nums">
              {element.atomicNumber}
            </span>{" "}
            — {element.name}
          </h1>
          <span className="inline-flex items-center gap-1.5 text-xs text-text/75">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-[2px] border border-text/25"
              style={{ backgroundColor: `rgb(var(${category.cssVar}))` }}
            />
            {category.label}
          </span>
          {isPinned && (
            <span className="font-mono text-[10px] uppercase tracking-wider text-secondary">
              [Pinned]
            </span>
          )}
        </div>
        <p className="truncate text-[11.5px] text-text/65 italic">
          {description}
        </p>
      </div>

      {element.shells && element.atomicNumber !== null ? (
        <BohrAtom
          number={element.atomicNumber}
          symbol={element.symbol}
          shells={element.shells}
          className="row-span-2 h-full"
        />
      ) : (
        <div className="row-span-2 flex items-center justify-center text-xs text-text/45">
          No shell model
        </div>
      )}

      <div className="col-span-3 grid grid-cols-4 items-center gap-2 px-2 text-text">
        <section className="flex flex-col">
          <h2 className="text-[10px] uppercase tracking-wider text-text/60">
            Mass <span className="normal-case">(u)</span>
          </h2>
          <strong className="font-mono text-[clamp(0.8rem,1.2cqw,1.1rem)] font-semibold tabular-nums">
            {element.atomic_mass !== null
              ? element.atomic_mass.toFixed(3)
              : "—"}
          </strong>
        </section>

        <section className="flex flex-col">
          <h2 className="text-[10px] uppercase tracking-wider text-text/60">
            Density <span className="normal-case">(g/cm³)</span>
          </h2>
          <strong className="font-mono text-[clamp(0.8rem,1.2cqw,1.1rem)] font-semibold tabular-nums">
            {element.density !== null
              ? element.density < 0.01
                ? element.density.toExponential(2)
                : element.density.toFixed(3)
              : "—"}
          </strong>
        </section>

        <section className="flex flex-col">
          <h2 className="text-[10px] uppercase tracking-wider text-text/60">
            Melt / IE₁
          </h2>
          <strong className="font-mono text-[clamp(0.75rem,1.05cqw,1rem)] font-semibold tabular-nums">
            {element.melt !== null ? `${element.melt.toFixed(1)} K` : "—"}
            {" / "}
            {ie1 !== null ? `${ie1.toFixed(2)} eV` : "—"}
          </strong>
          {covalentR !== null && (
            <span className="font-mono text-[10px] text-text/55 tabular-nums">
              r_cov: {covalentR.toFixed(2)} Å
            </span>
          )}
        </section>

        <section className="flex flex-col">
          <h2 className="text-[10px] uppercase tracking-wider text-text/60">
            Emission spectra
          </h2>
          <SpectralLines
            wavelengths={element.emission_wavelengths_nm ?? []}
            name={element.name}
            width="100%"
            height="1.75rem"
            preserveAspectRatio="none"
          />
        </section>
      </div>
    </>
  );
}

export default function PeriodicTable() {
  const [config, setConfig] = useState<VisualizationConfig>({
    mode: "categories",
  });
  const [legendOpen, setLegendOpen] = useState(true);
  const [hoveredCategory, setHoveredCategory] =
    useState<ElementCategoryId | null>(null);
  const [lockedCategories, setLockedCategories] = useState<ElementCategoryId[]>(
    [],
  );

  const [pinnedElement, setPinnedElement] = useState<
    PeriodicElement | undefined
  >(undefined);
  const [hoveredTile, setHoveredTile] = useState<{
    element: PeriodicElement;
    rect: DOMRect;
  } | null>(null);

  const inspectedElement = useMemo(() => {
    if (hoveredTile && !hoveredTile.element.isPlaceholderRange) {
      return hoveredTile.element;
    }
    return pinnedElement;
  }, [hoveredTile, pinnedElement]);

  // Shared visualization scales computed purely from config + registry
  const heatmapScale: SharedHeatmapScale | null = useMemo(() => {
    if (config.mode !== "heatmap") return null;
    const ds = HEATMAP_DATASET_BY_ID[config.datasetId];
    const activeCount =
      config.layout === "single"
        ? 1
        : config.layout === "diagonal-2"
          ? Math.min(2, ds.segments.length)
          : Math.min(4, ds.segments.length);
    return computeSharedHeatmapScale(ELEMENTS, ds, activeCount, {
      palette: config.palette,
      scaleType: config.scaleType,
      symmetric: config.symmetric,
      center: config.center,
      palette_range: config.palette_range,
      domainMode: config.domainMode,
    });
  }, [config]);

  const histogramScale: SharedHistogramScale | null = useMemo(() => {
    if (config.mode !== "histogram") return null;
    const ds = HISTOGRAM_DATASET_BY_ID[config.datasetId];
    return computeSharedHistogramScale(
      ELEMENTS,
      ds,
      config.binCount,
      config.yScale,
    );
  }, [config]);

  const scatterScale: SharedScatterScale | null = useMemo(() => {
    if (config.mode !== "scatter-line") return null;
    const ds = SCATTER_LINE_DATASET_BY_ID[config.datasetId];
    return computeSharedScatterScale(
      ELEMENTS,
      ds,
      config.visibleSeriesIds,
      config.yScale,
    );
  }, [config]);

  const dumbbellScale: SharedDumbbellScale | null = useMemo(() => {
    if (config.mode !== "dumbbell") return null;
    const ds = DUMBBELL_DATASET_BY_ID[config.datasetId];
    return computeSharedDumbbellScale(
      ELEMENTS,
      ds,
      config.visibleModelIds,
      config.colorByError,
    );
  }, [config]);

  const activeHighlightCategories = useMemo<ElementCategoryId[] | null>(() => {
    if (hoveredCategory !== null) return [hoveredCategory];
    if (lockedCategories.length > 0) return lockedCategories;
    return null;
  }, [hoveredCategory, lockedCategories]);

  const handleToggleCategoryLock = useCallback((cat: ElementCategoryId) => {
    setLockedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  }, []);

  const handleInspect = useCallback(
    (element: PeriodicElement, rect: DOMRect) => {
      setHoveredTile({ element, rect });
    },
    [],
  );

  const handleInspectLeave = useCallback((element: PeriodicElement) => {
    setHoveredTile((prev) =>
      prev?.element.number === element.number ? null : prev,
    );
  }, []);

  const handlePinElement = useCallback((element: PeriodicElement) => {
    if (element.isPlaceholderRange) return;
    setPinnedElement((prev) =>
      prev?.number === element.number ? undefined : element,
    );
  }, []);

  const handleResetAll = useCallback(() => {
    setConfig({ mode: "categories" });
    setHoveredCategory(null);
    setLockedCategories([]);
  }, []);

  // Build active tooltip payload for hovered/focused tile
  const tooltipPayload: TooltipPayload | null = useMemo(() => {
    if (!hoveredTile) return null;
    const el = hoveredTile.element;
    const category = CATEGORY_BY_ID[el.categoryId];

    if (el.isPlaceholderRange) {
      return {
        element: el,
        title: el.name,
        subtitle: `${category.label} series range (${el.number})`,
        rows: [
          {
            label: "Series",
            value: `${el.number} (${el.symbol})`,
          },
        ],
        badges: [],
      };
    }

    if (config.mode === "categories") {
      return {
        element: el,
        title: el.name,
        subtitle: category.label,
        provenance: "experimental",
        rows: PROPERTIES.map((prop) => ({
          label: prop.label,
          value: formatPropertyValue(
            prop.getValue(el),
            prop.unit,
            prop.precision,
          ),
        })),
        badges: [],
      };
    }

    if (config.mode === "heatmap" && heatmapScale) {
      const ds = HEATMAP_DATASET_BY_ID[config.datasetId];
      const tile = heatmapScale.tilesByElementKey.get(String(el.number));
      const badges = ds.getBadges ? ds.getBadges(el) : [];
      const rows: TooltipPayload["rows"] = [];

      if (ds.id === "melting_error_models") {
        rows.push({
          label: "Experimental melt",
          value: formatPropertyValue(el.melt, "K", 1),
        });
      }

      if (tile) {
        tile.segments.forEach((seg) => {
          rows.push({
            label: seg.label,
            value:
              ds.id === "melting_error_models"
                ? formatSignedValue(seg.rawValue, seg.unit, seg.precision)
                : formatPropertyValue(seg.rawValue, seg.unit, seg.precision),
            accentColor: seg.fillCss ?? undefined,
          });
        });
      }

      return {
        element: el,
        title: el.name,
        subtitle: `${category.label} · ${ds.label}`,
        provenance: ds.provenance,
        rows,
        badges,
      };
    }

    if (config.mode === "histogram" && histogramScale) {
      const ds = HISTOGRAM_DATASET_BY_ID[config.datasetId];
      const tile = histogramScale.tilesByElementKey.get(String(el.number));
      const samples = tile?.samples ?? [];
      const minS = samples.length > 0 ? Math.min(...samples) : null;
      const maxS = samples.length > 0 ? Math.max(...samples) : null;
      const nonEmptyBins = tile ? tile.counts.filter((c) => c > 0).length : 0;

      return {
        element: el,
        title: el.name,
        subtitle: `${category.label} · ${ds.label}`,
        provenance: ds.provenance,
        rows: [
          {
            label: "Sample count",
            value: samples.length > 0 ? `${samples.length}` : "Missing",
          },
          {
            label: "Min / Max",
            value:
              minS !== null && maxS !== null
                ? `${minS.toFixed(1)} – ${maxS.toFixed(1)} ${ds.xUnit}`
                : "Missing",
          },
          {
            label: "Populated bins",
            value:
              samples.length > 0 ? `${nonEmptyBins} / ${config.binCount}` : "0",
          },
        ],
        badges: [],
      };
    }

    if (config.mode === "scatter-line" && scatterScale) {
      const ds = SCATTER_LINE_DATASET_BY_ID[config.datasetId];
      const seriesList =
        scatterScale.tilesByElementKey.get(String(el.number)) ?? [];

      return {
        element: el,
        title: el.name,
        subtitle: `${category.label} · ${ds.label}`,
        provenance: ds.provenance,
        rows: seriesList.map((s) => {
          if (s.points.length === 0) {
            return {
              label: s.label,
              value: "Missing",
              accentColor: s.color,
            };
          }
          const ys = s.points.map((p) => p.y);
          const minY = Math.min(...ys);
          const maxY = Math.max(...ys);
          const yText =
            s.points.length === 1
              ? `${minY.toFixed(2)}${ds.yUnit ? ` ${ds.yUnit}` : ""}`
              : `${minY.toFixed(1)}–${maxY.toFixed(1)}${
                  ds.yUnit ? ` ${ds.yUnit}` : ""
                } (${s.points.length} pts)`;
          return {
            label: s.label,
            value: yText,
            accentColor: s.color,
          };
        }),
        badges: [],
      };
    }

    if (config.mode === "dumbbell" && dumbbellScale) {
      const ds = DUMBBELL_DATASET_BY_ID[config.datasetId];
      const tile = dumbbellScale.tilesByElementKey.get(String(el.number));
      const badges = ds.getBadges ? ds.getBadges(el) : [];
      const rows: TooltipPayload["rows"] = [
        {
          label: ds.referenceLabel,
          value: formatPropertyValue(tile?.reference, ds.unit, 1),
        },
      ];

      if (tile) {
        tile.entries.forEach((entry) => {
          const predStr = formatPropertyValue(entry.predicted, ds.unit, 1);
          const errStr = formatSignedValue(entry.error, ds.unit, 1);
          rows.push({
            label: entry.shortLabel,
            value:
              entry.predicted !== null ? `${predStr} (${errStr})` : "Missing",
            accentColor: entry.dotColorCss,
          });
        });
      }

      return {
        element: el,
        title: el.name,
        subtitle: `${category.label} · ${ds.label}`,
        provenance: ds.provenance,
        rows,
        badges,
      };
    }

    return null;
  }, [
    hoveredTile,
    config,
    heatmapScale,
    histogramScale,
    scatterScale,
    dumbbellScale,
  ]);

  const heatmapBadgesGetter = useMemo(() => {
    if (config.mode === "heatmap") {
      return HEATMAP_DATASET_BY_ID[config.datasetId].getBadges;
    }
    if (config.mode === "dumbbell") {
      return DUMBBELL_DATASET_BY_ID[config.datasetId].getBadges;
    }
    return undefined;
  }, [config]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden p-1.5">
      <PeriodicControlBar
        config={config}
        onChangeConfig={setConfig}
        legendOpen={legendOpen}
        onToggleLegend={() => setLegendOpen((v) => !v)}
        hasCategoryFilter={lockedCategories.length > 0}
        onResetAll={handleResetAll}
      />

      <PeriodicLegend
        open={legendOpen}
        config={config}
        onChangeConfig={setConfig}
        hoveredCategory={hoveredCategory}
        lockedCategories={lockedCategories}
        onHoverCategory={setHoveredCategory}
        onToggleCategoryLock={handleToggleCategoryLock}
        onClearCategoryLock={() => setLockedCategories([])}
        heatmapScale={heatmapScale}
        histogramScale={histogramScale}
        scatterScale={scatterScale}
        dumbbellScale={dumbbellScale}
      />

      <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
        <div className="grid h-full min-h-[430px] min-w-[780px] grid-cols-[repeat(18,minmax(0,1fr))] grid-rows-[repeat(10,minmax(0,1fr))] gap-1">
          <div className="@container col-span-10 col-start-3 row-span-3 grid h-full grid-cols-4 grid-rows-[auto_1fr] gap-y-1 rounded-sm border border-text/10 dark:border-white/10 bg-primary/50 p-1.5">
            <ElementInfo
              element={inspectedElement}
              isPinned={
                Boolean(pinnedElement) &&
                inspectedElement?.number === pinnedElement?.number
              }
            />
          </div>

          {ELEMENTS.map((element) => {
            const key = String(element.number);
            let highlightState: CategoryHighlightState = "normal";
            if (activeHighlightCategories !== null) {
              highlightState = activeHighlightCategories.includes(
                element.categoryId,
              )
                ? "highlighted"
                : "dimmed";
            }

            const badges: TileBadge[] = heatmapBadgesGetter
              ? heatmapBadgesGetter(element)
              : [];

            return (
              <PeriodicElementTile
                key={`${element.name}-${key}`}
                element={element}
                config={config}
                highlightState={highlightState}
                isSelected={pinnedElement?.number === element.number}
                badges={badges}
                heatmapTile={heatmapScale?.tilesByElementKey.get(key)}
                histogramTile={histogramScale?.tilesByElementKey.get(key)}
                histogramMaxCount={histogramScale?.maxBinCount}
                scatterSeries={scatterScale?.tilesByElementKey.get(key)}
                scatterXDomain={scatterScale?.xDomain}
                scatterYDomain={scatterScale?.yDomain}
                dumbbellTile={dumbbellScale?.tilesByElementKey.get(key)}
                dumbbellXDomain={dumbbellScale?.xDomain}
                onInspect={handleInspect}
                onInspectLeave={handleInspectLeave}
                onPinElement={handlePinElement}
              />
            );
          })}
        </div>
      </div>

      <PeriodicTooltip
        payload={tooltipPayload}
        anchorRect={hoveredTile?.rect ?? null}
      />
    </div>
  );
}
