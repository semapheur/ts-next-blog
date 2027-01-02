"use client";

import Slider from "lib/components/Slider";
import {
  PLOT_EXPORT_FORMATS,
  type PlotExportFormat,
} from "lib/graphing/plotExport";
import type { AxisScaling2D } from "lib/graphing/axisScaling";
import type { AxisLayout, SnappingConfig } from "lib/graphing/types";
import { AxisScalingControls2D } from "./AxisScalingControls";
import { PlotSection, PlotSegmented } from "./PlotUiPrimitives";

interface PlotDisplaySettingsSectionProps {
  title?: string;
  defaultOpen?: boolean;
  axisLayout?: AxisLayout;
  onAxisLayoutChange?: (layout: AxisLayout) => void;
  showMinorGrid?: boolean;
  onToggleMinorGrid?: (show: boolean) => void;
  showColormapLegend?: boolean;
  onToggleColormapLegend?: (show: boolean) => void;
  colormapLegendCount?: number;
  showCrosshair?: boolean;
  onToggleCrosshair?: (show: boolean) => void;
  snapping?: SnappingConfig;
  onChangeSnapping?: (patch: Partial<SnappingConfig>) => void;
  showSnapCoordsToggle?: boolean;
  onExport?: (format: PlotExportFormat) => void | Promise<void>;
  axisScaling?: AxisScaling2D;
  onChangeAxisScaling?: (next: AxisScaling2D) => void;
  axisScalingDisabled?: boolean;
  axisScalingNotice?: string | null;
}

export default function PlotDisplaySettingsSection({
  title = "Display & Snapping",
  defaultOpen = true,
  axisLayout,
  onAxisLayoutChange,
  showMinorGrid,
  onToggleMinorGrid,
  showColormapLegend,
  onToggleColormapLegend,
  colormapLegendCount = 0,
  showCrosshair,
  onToggleCrosshair,
  snapping,
  onChangeSnapping,
  showSnapCoordsToggle = true,
  onExport,
  axisScaling,
  onChangeAxisScaling,
  axisScalingDisabled = false,
  axisScalingNotice = null,
}: PlotDisplaySettingsSectionProps) {
  return (
    <PlotSection title={title} defaultOpen={defaultOpen}>
      {axisLayout && onAxisLayoutChange && (
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-text/70">Axes layout</span>
          <PlotSegmented<AxisLayout>
            ariaLabel="Axes layout"
            value={axisLayout}
            onChange={onAxisLayoutChange}
            size="xs"
            options={[
              { value: "cross", label: "Cross axis" },
              { value: "border", label: "Border axis" },
            ]}
          />
        </div>
      )}

      {axisScaling && onChangeAxisScaling && (
        <AxisScalingControls2D
          scaling={axisScaling}
          disabled={axisScalingDisabled}
          notice={axisScalingNotice}
          onChange={onChangeAxisScaling}
        />
      )}

      {(onToggleMinorGrid || onToggleColormapLegend || onToggleCrosshair) && (
        <div className="flex flex-col gap-1.5 text-xs">
          {onToggleMinorGrid && showMinorGrid !== undefined && (
            <label className="flex cursor-pointer items-center gap-2 text-text/80">
              <input
                type="checkbox"
                checked={showMinorGrid}
                onChange={(e) => onToggleMinorGrid(e.target.checked)}
                className="accent-secondary"
              />
              <span>Subgrid</span>
            </label>
          )}

          {onToggleCrosshair && showCrosshair !== undefined && (
            <label className="flex cursor-pointer items-center gap-2 text-text/80">
              <input
                type="checkbox"
                checked={showCrosshair}
                onChange={(e) => onToggleCrosshair(e.target.checked)}
                className="accent-secondary"
              />
              <span>Pointer crosshair</span>
            </label>
          )}

          {onToggleColormapLegend && showColormapLegend !== undefined && (
            <>
              <label className="flex cursor-pointer items-center justify-between gap-2 text-text/80">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showColormapLegend}
                    onChange={(e) => onToggleColormapLegend(e.target.checked)}
                    className="accent-secondary"
                  />
                  <span>Colormap legend &amp; codomain</span>
                </span>
                {colormapLegendCount > 0 && (
                  <span className="font-mono text-[10.5px] tabular-nums text-text/55">
                    {colormapLegendCount}
                  </span>
                )}
              </label>
              {showColormapLegend && colormapLegendCount === 0 && (
                <p className="pl-5 text-[10.5px] leading-snug text-text/50">
                  Add a contour or quiver plot with a color ramp to display its
                  live codomain range.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {snapping && onChangeSnapping && (
        <div className="flex flex-col gap-2 pt-0.5">
          <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-text/80">
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={snapping.enabled}
                onChange={(e) =>
                  onChangeSnapping({ enabled: e.target.checked })
                }
                className="accent-secondary"
              />
              <span>Snap pointer to curve</span>
            </span>
            <span className="font-mono text-[10.5px] tabular-nums text-text/60">
              {snapping.thresholdPx} px
            </span>
          </label>
          <Slider
            min={6}
            max={60}
            step={1}
            value={snapping.thresholdPx}
            defaultValue={22}
            disabled={!snapping.enabled}
            onValueChange={(thresholdPx) => onChangeSnapping({ thresholdPx })}
          />
          {showSnapCoordsToggle && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-text/80">
              <input
                type="checkbox"
                checked={snapping.showCoords}
                onChange={(e) =>
                  onChangeSnapping({ showCoords: e.target.checked })
                }
                className="accent-secondary"
              />
              <span>Show snapped coordinates</span>
            </label>
          )}
        </div>
      )}

      {onExport && (
        <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
          <span className="text-[11px] text-text/70">Export plot view</span>
          <div className="grid grid-cols-4 gap-1">
            {PLOT_EXPORT_FORMATS.map((item) => (
              <button
                key={item.format}
                type="button"
                onClick={() => void onExport(item.format)}
                title={`Export current plot as .${item.extension}`}
                className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-1 text-[11px] font-mono font-medium text-text/80 hover:bg-text/5 hover:text-text dark:hover:bg-white/10 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
              >
                .{item.extension}
              </button>
            ))}
          </div>
        </div>
      )}
    </PlotSection>
  );
}
