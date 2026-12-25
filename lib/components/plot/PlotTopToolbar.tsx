"use client";

import {
  PLOT_EXPORT_FORMATS,
  type PlotExportFormat,
} from "lib/graphing/plotExport";
import type { ProjectionMode3D } from "lib/graphing/plot3dTypes";
import type { AngleUnit, AxisLayout } from "lib/graphing/types";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PlotSegmented } from "./PlotUiPrimitives";

export interface ToolbarModeOption<T extends string = string> {
  id: T;
  label: string;
  title?: string;
}

interface PlotTopToolbarProps {
  panelOpen: boolean;
  onTogglePanel: () => void;
  onToggleToolbar: () => void;
  leadingSlot?: ReactNode;
  subSelectorSlot?: ReactNode;
  modeOptions: ToolbarModeOption[];
  activeMode: string;
  onModeChange: (mode: string) => void;
  axisLayout?: AxisLayout;
  onAxisLayoutChange?: (layout: AxisLayout) => void;
  projectionMode?: ProjectionMode3D;
  onProjectionModeChange?: (mode: ProjectionMode3D) => void;
  angleUnit?: AngleUnit;
  onAngleUnitChange?: (unit: AngleUnit) => void;
  showCrosshair?: boolean;
  onToggleCrosshair?: () => void;
  snappingEnabled?: boolean;
  onToggleSnapping?: () => void;
  showLegend?: boolean;
  onToggleLegend?: () => void;
  onFitView?: () => void;
  onResetView?: () => void;
  onExport?: (format: PlotExportFormat) => void | Promise<void>;
}

export default function PlotTopToolbar({
  panelOpen,
  onTogglePanel,
  onToggleToolbar,
  leadingSlot,
  subSelectorSlot,
  modeOptions,
  activeMode,
  onModeChange,
  axisLayout,
  onAxisLayoutChange,
  projectionMode,
  onProjectionModeChange,
  angleUnit,
  onAngleUnitChange,
  showCrosshair,
  onToggleCrosshair,
  snappingEnabled,
  onToggleSnapping,
  showLegend,
  onToggleLegend,
  onFitView,
  onResetView,
  onExport,
}: PlotTopToolbarProps) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exportMenuOpen]);

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-primary">
      <div className="flex flex-1 min-w-0 items-center gap-2 overflow-x-auto">
        {!panelOpen && (
          <button
            type="button"
            onClick={onTogglePanel}
            aria-expanded={false}
            aria-label="Expand controls panel"
            className="inline-flex items-center gap-1 rounded-sm border border-text/20 dark:border-white/20 px-2 py-1 text-xs font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
              <path d="M6 2.5v11" />
            </svg>
            <span>Controls</span>
          </button>
        )}

        {leadingSlot}
        {subSelectorSlot}

        {modeOptions.length > 0 && (
          <PlotSegmented
            ariaLabel="Interaction mode"
            value={activeMode}
            onChange={onModeChange}
            size="xs"
            variant="accent"
            fullWidth={false}
            options={modeOptions.map((m) => ({
              value: m.id,
              label: m.label,
              title: m.title,
            }))}
          />
        )}

        {axisLayout && onAxisLayoutChange && (
          <PlotSegmented<AxisLayout>
            ariaLabel="Axis layout"
            value={axisLayout}
            onChange={onAxisLayoutChange}
            size="xs"
            variant="subtle"
            fullWidth={false}
            options={[
              { value: "cross", label: "Cross axis" },
              { value: "border", label: "Border axis" },
            ]}
          />
        )}

        {projectionMode && onProjectionModeChange && (
          <PlotSegmented<ProjectionMode3D>
            ariaLabel="3D projection mode"
            value={projectionMode}
            onChange={onProjectionModeChange}
            size="xs"
            variant="subtle"
            fullWidth={false}
            options={[
              {
                value: "orthographic",
                label: "Ortho",
                title: "Orthographic projection (default)",
              },
              {
                value: "perspective",
                label: "Persp",
                title: "Perspective projection",
              },
            ]}
          />
        )}

        {angleUnit && onAngleUnitChange && (
          <PlotSegmented<AngleUnit>
            ariaLabel="Angle unit"
            value={angleUnit}
            onChange={onAngleUnitChange}
            size="xs"
            variant="solid"
            fullWidth={false}
            options={[
              { value: "rad", label: "Rad" },
              { value: "deg", label: "Deg" },
            ]}
          />
        )}

        {onToggleSnapping !== undefined && snappingEnabled !== undefined && (
          <button
            type="button"
            onClick={onToggleSnapping}
            aria-pressed={snappingEnabled}
            className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 rounded-sm border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
              snappingEnabled
                ? "border-secondary/60 text-secondary bg-secondary/10 dark:border-indigo-400/60 dark:text-indigo-200 dark:bg-indigo-500/20"
                : "border-text/20 text-text/70 hover:bg-text/5 dark:border-white/20 dark:hover:bg-white/10"
            }`}
          >
            Snap
          </button>
        )}

        {onToggleCrosshair !== undefined && showCrosshair !== undefined && (
          <button
            type="button"
            onClick={onToggleCrosshair}
            aria-pressed={showCrosshair}
            className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 rounded-sm border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
              showCrosshair
                ? "border-secondary/60 text-secondary bg-secondary/10 dark:border-indigo-400/60 dark:text-indigo-200 dark:bg-indigo-500/20"
                : "border-text/20 text-text/70 hover:bg-text/5 dark:border-white/20 dark:hover:bg-white/10"
            }`}
          >
            Crosshair
          </button>
        )}

        {onToggleLegend !== undefined && showLegend !== undefined && (
          <button
            type="button"
            onClick={onToggleLegend}
            aria-pressed={showLegend}
            className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 rounded-sm border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
              showLegend
                ? "border-secondary/60 text-secondary bg-secondary/10 dark:border-indigo-400/60 dark:text-indigo-200 dark:bg-indigo-500/20"
                : "border-text/20 text-text/70 hover:bg-text/5 dark:border-white/20 dark:hover:bg-white/10"
            }`}
          >
            Legend
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0 pl-1.5 border-l border-text/10 dark:border-white/10">
        {onFitView && (
          <button
            type="button"
            onClick={onFitView}
            className="px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 rounded-sm border border-text/20 dark:border-white/20 text-text/80 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
          >
            Fit
          </button>
        )}
        {onResetView && (
          <button
            type="button"
            onClick={onResetView}
            className="px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 rounded-sm border border-text/20 dark:border-white/20 text-text/80 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
          >
            Reset
          </button>
        )}
        {onExport && (
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              title="Export plot view as SVG or raster image"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 rounded-sm border border-text/20 dark:border-white/20 text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 14 14"
                className="h-3 w-3 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M7 2v7" />
                <path d="m4.2 6.5 2.8 2.8 2.8-2.8" />
                <path d="M2.5 11.5h9" />
              </svg>
              <span>Export</span>
            </button>

            {exportMenuOpen && (
              <div
                role="menu"
                aria-label="Export format"
                className="absolute right-0 top-full mt-1 z-40 w-36 rounded-md border border-text/15 dark:border-white/15 bg-primary py-1 shadow-md"
              >
                {PLOT_EXPORT_FORMATS.map((item) => (
                  <button
                    key={item.format}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportMenuOpen(false);
                      void onExport(item.format);
                    }}
                    className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <span>{item.format.toUpperCase()}</span>
                    <span className="font-mono text-[10.5px] text-text/55">
                      .{item.extension}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={onToggleToolbar}
          aria-expanded={true}
          aria-label="Hide toolbar"
          title="Hide toolbar"
          className="inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-[11px] font-medium text-text/65 hover:bg-text/10 hover:text-text dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className="h-3 w-3 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2.5 7.5 6 4l3.5 3.5" />
          </svg>
          <span>Hide</span>
        </button>
      </div>
    </div>
  );
}
