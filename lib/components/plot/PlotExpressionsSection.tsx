"use client";

import RampSelect from "lib/components/RampSelect";
import Slider from "lib/components/Slider";
import Tex from "lib/components/Tex";
import type {
  SvgContourPlotItem,
  SvgQuiverFieldItem,
} from "lib/controller/svg2dPlotController";
import { formatValue } from "lib/graphing/mathEngine";
import { getRampDef, rampCss, type RampId } from "lib/graphing/ramp";
import type {
  AngleUnit,
  PolarVisualizationItem,
  VisualizationItem,
} from "lib/graphing/types";
import {
  PlotAddMenu,
  PlotColorSwatch,
  PlotExpandButton,
  PlotNumField,
  PlotRemoveButton,
  PlotSection,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

export type Plot2dExprItem =
  | VisualizationItem
  | PolarVisualizationItem
  | SvgContourPlotItem
  | SvgQuiverFieldItem;

export type Plot2dAddKind =
  | "function"
  | "polar"
  | "parametric"
  | "contour"
  | "quiver"
  | "heatmap";

export interface CompiledExprEntry {
  tex?: string;
  error: string | null;
}

export interface CompiledParamEntry {
  xTex?: string;
  yTex?: string;
  error: string | null;
}

export interface CompiledQuiverEntry {
  pTex?: string;
  qTex?: string;
  error: string | null;
}

export interface CodomainLegendMeta {
  id: string;
  min: number;
  max: number;
  codomainLabel: string;
  rampId: RampId;
}

interface PlotExpressionsSectionProps {
  title?: string;
  coordMode: "cartesian" | "polar";
  angleUnit: AngleUnit;
  items: Plot2dExprItem[];
  realCompiledMap: Map<string, CompiledExprEntry>;
  polarCompiledMap: Map<string, CompiledExprEntry>;
  paramCompiledMap: Map<string, CompiledParamEntry>;
  scalarCompiledMap: Map<string, CompiledExprEntry>;
  quiverCompiledMap: Map<string, CompiledQuiverEntry>;
  expandedIds: Set<string>;
  onToggleExpanded: (id: string) => void;
  onAddItem: (kind: Plot2dAddKind) => void;
  onUpdateItem: (id: string, patch: Record<string, unknown>) => void;
  onRemoveItem: (id: string) => void;
  onAddTangent?: (functionId: string) => void;
  onAddIntegral?: (functionId: string) => void;
  visibleHeatmapIds?: string[];
  supportsHeatmap?: boolean;
  supportsColormapRamps?: boolean;
  legendById?: Map<string, CodomainLegendMeta>;
}

export default function PlotExpressionsSection({
  title = "Expressions",
  coordMode,
  angleUnit,
  items,
  realCompiledMap,
  polarCompiledMap,
  paramCompiledMap,
  scalarCompiledMap,
  quiverCompiledMap,
  expandedIds,
  onToggleExpanded,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
  onAddTangent,
  onAddIntegral,
  visibleHeatmapIds = [],
  supportsHeatmap = false,
  supportsColormapRamps = false,
  legendById,
}: PlotExpressionsSectionProps) {
  const angleStep = angleUnit === "deg" ? 15 : 0.25;

  const addOptions: Array<{ kind: Plot2dAddKind; label: string }> = [
    coordMode === "polar"
      ? { kind: "polar", label: "Polar r(θ)" }
      : { kind: "function", label: "Function y(x)" },
    { kind: "parametric", label: "Parametric (x(t), y(t))" },
    { kind: "contour", label: "Contour f(x, y)" },
    { kind: "quiver", label: "Vector field (P, Q)" },
    ...(supportsHeatmap
      ? [{ kind: "heatmap" as const, label: "Heatmap f(x, y)" }]
      : []),
  ];

  return (
    <PlotSection
      title={title}
      defaultOpen={true}
      summary={items.length}
      right={<PlotAddMenu options={addOptions} onSelect={onAddItem} />}
    >
      {items.length === 0 && (
        <p className="text-[11px] text-text/55">
          No expressions yet. Use + Add to plot a curve or field.
        </p>
      )}

      {items.map((item) => {
        const open = expandedIds.has(item.id);
        const isHiddenHeatmap =
          item.kind === "heatmap" &&
          item.visible &&
          visibleHeatmapIds[0] !== item.id;

        if (item.kind === "function") {
          const compiled = realCompiledMap.get(item.id);
          return (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center gap-1.5">
                <PlotColorSwatch
                  color={item.color}
                  label={`Color for ${item.name}`}
                  onChange={(color) => onUpdateItem(item.id, { color })}
                />
                <span className="shrink-0 font-mono text-[11px] text-text/65">
                  {item.name}(x)=
                </span>
                <input
                  type="text"
                  aria-label={`${item.name}(x) expression`}
                  value={item.expression}
                  onChange={(e) =>
                    onUpdateItem(item.id, { expression: e.target.value })
                  }
                  placeholder="e.g. sin(x)"
                  className="min-w-0 flex-1 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                />
                <PlotVisibilityButton
                  visible={item.visible}
                  label={`Toggle ${item.name} visibility`}
                  onToggle={() =>
                    onUpdateItem(item.id, { visible: !item.visible })
                  }
                />
                <PlotRemoveButton
                  onClick={() => onRemoveItem(item.id)}
                  label={`Remove ${item.name}`}
                />
              </div>

              {compiled?.error ? (
                <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                  {compiled.error}
                </p>
              ) : (
                (compiled?.tex || onAddTangent || onAddIntegral) && (
                  <div className="flex items-center justify-between gap-2 pl-6 text-xs text-text/80">
                    <div className="min-w-0 overflow-x-auto">
                      {compiled?.tex && (
                        <Tex
                          math={`${item.name}(x) = ${compiled.tex}`}
                          errorColor="#dc2626"
                        />
                      )}
                    </div>
                    {(onAddTangent || onAddIntegral) && (
                      <div className="flex items-center gap-2 shrink-0">
                        {onAddTangent && (
                          <button
                            type="button"
                            onClick={() => onAddTangent(item.id)}
                            className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline whitespace-nowrap cursor-pointer"
                          >
                            + Tangent
                          </button>
                        )}
                        {onAddIntegral && (
                          <button
                            type="button"
                            onClick={() => onAddIntegral(item.id)}
                            className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline whitespace-nowrap cursor-pointer"
                          >
                            + Integral
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          );
        }

        if (item.kind === "polar") {
          const compiled = polarCompiledMap.get(item.id);
          return (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center gap-1.5">
                <PlotColorSwatch
                  color={item.color}
                  label={`Color for ${item.name}`}
                  onChange={(color) => onUpdateItem(item.id, { color })}
                />
                <span className="shrink-0 font-mono text-[11px] text-text/65">
                  {item.name}=
                </span>
                <input
                  type="text"
                  aria-label={`${item.name}(θ) expression`}
                  value={item.expression}
                  onChange={(e) =>
                    onUpdateItem(item.id, { expression: e.target.value })
                  }
                  placeholder="e.g. 2*cos(3*theta)"
                  className="min-w-0 flex-1 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                />
                <PlotExpandButton
                  expanded={open}
                  onToggle={() => onToggleExpanded(item.id)}
                  closedLabel="Range"
                  openLabel="Done"
                />
                <PlotVisibilityButton
                  visible={item.visible}
                  label={`Toggle ${item.name} visibility`}
                  onToggle={() =>
                    onUpdateItem(item.id, { visible: !item.visible })
                  }
                />
                <PlotRemoveButton
                  onClick={() => onRemoveItem(item.id)}
                  label={`Remove ${item.name}`}
                />
              </div>

              {compiled?.error ? (
                <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                  {compiled.error}
                </p>
              ) : (
                (compiled?.tex || onAddTangent || onAddIntegral) && (
                  <div className="flex items-center justify-between gap-2 pl-6 text-xs text-text/80">
                    <div className="min-w-0 overflow-x-auto">
                      {compiled?.tex && (
                        <Tex
                          math={`${item.name}(\\theta) = ${compiled.tex}`}
                          errorColor="#dc2626"
                        />
                      )}
                    </div>
                    {(onAddTangent || onAddIntegral) && (
                      <div className="flex items-center gap-2 shrink-0">
                        {onAddTangent && (
                          <button
                            type="button"
                            onClick={() => onAddTangent(item.id)}
                            className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline whitespace-nowrap cursor-pointer"
                          >
                            + Tangent
                          </button>
                        )}
                        {onAddIntegral && (
                          <button
                            type="button"
                            onClick={() => onAddIntegral(item.id)}
                            className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline whitespace-nowrap cursor-pointer"
                          >
                            + Sector
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}

              {open && (
                <div className="flex gap-2 pl-6 pt-0.5">
                  <PlotNumField
                    label={`θ min (${angleUnit})`}
                    value={item.thetaMin}
                    step={angleStep}
                    onChange={(thetaMin) => onUpdateItem(item.id, { thetaMin })}
                  />
                  <PlotNumField
                    label={`θ max (${angleUnit})`}
                    value={item.thetaMax}
                    step={angleStep}
                    onChange={(thetaMax) => onUpdateItem(item.id, { thetaMax })}
                  />
                </div>
              )}
            </div>
          );
        }

        if (item.kind === "parametric") {
          const compiled = paramCompiledMap.get(item.id);
          return (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <PlotColorSwatch
                    color={item.color}
                    label={`Color for ${item.name}`}
                    onChange={(color) => onUpdateItem(item.id, { color })}
                  />
                  <span className="truncate text-xs font-medium text-text/90">
                    {item.name}(t)
                  </span>
                  <span className="text-[10.5px] text-text/50">Parametric</span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <PlotExpandButton
                    expanded={open}
                    onToggle={() => onToggleExpanded(item.id)}
                  />
                  <PlotVisibilityButton
                    visible={item.visible}
                    label={`Toggle ${item.name} visibility`}
                    onToggle={() =>
                      onUpdateItem(item.id, { visible: !item.visible })
                    }
                  />
                  <PlotRemoveButton
                    onClick={() => onRemoveItem(item.id)}
                    label={`Remove ${item.name}`}
                  />
                </div>
              </div>

              {compiled?.error ? (
                <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                  {compiled.error}
                </p>
              ) : (
                compiled?.xTex &&
                compiled?.yTex && (
                  <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                    <Tex
                      math={`(${compiled.xTex},\\; ${compiled.yTex})`}
                      errorColor="#dc2626"
                    />
                  </div>
                )
              )}

              {open && (
                <div className="flex flex-col gap-1.5 pl-6">
                  <div className="flex items-center gap-1.5">
                    <span className="w-7 shrink-0 font-mono text-[10.5px] text-text/60">
                      x(t)
                    </span>
                    <input
                      type="text"
                      aria-label={`${item.name} x(t)`}
                      value={item.xExpr}
                      onChange={(e) =>
                        onUpdateItem(item.id, { xExpr: e.target.value })
                      }
                      className="min-w-0 flex-1 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-7 shrink-0 font-mono text-[10.5px] text-text/60">
                      y(t)
                    </span>
                    <input
                      type="text"
                      aria-label={`${item.name} y(t)`}
                      value={item.yExpr}
                      onChange={(e) =>
                        onUpdateItem(item.id, { yExpr: e.target.value })
                      }
                      className="min-w-0 flex-1 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <PlotNumField
                      label="t min"
                      value={item.tMin}
                      step={0.5}
                      onChange={(tMin) => onUpdateItem(item.id, { tMin })}
                    />
                    <PlotNumField
                      label="t max"
                      value={item.tMax}
                      step={0.5}
                      onChange={(tMax) => onUpdateItem(item.id, { tMax })}
                    />
                  </div>
                  <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
                    <span className="flex justify-between">
                      <span>Samples</span>
                      <span className="font-mono tabular-nums">
                        {item.samples}
                      </span>
                    </span>
                    <Slider
                      min={60}
                      max={1600}
                      step={20}
                      value={item.samples}
                      defaultValue={400}
                      onValueChange={(samples) =>
                        onUpdateItem(item.id, { samples })
                      }
                    />
                  </label>
                </div>
              )}
            </div>
          );
        }

        if (item.kind === "contour") {
          const compiled = scalarCompiledMap.get(item.id);
          const useColormap = Boolean(item.useColormap);
          const rampId: RampId = item.rampId ?? "viridis";
          const rampDef = getRampDef(rampId);
          const legend = legendById?.get(item.id);

          return (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <PlotColorSwatch
                    color={item.color}
                    label={`Color for ${item.name}`}
                    onChange={(color) => onUpdateItem(item.id, { color })}
                  />
                  <span className="truncate text-xs font-medium text-text/90">
                    Contour {item.name}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <PlotExpandButton
                    expanded={open}
                    onToggle={() => onToggleExpanded(item.id)}
                  />
                  <PlotVisibilityButton
                    visible={item.visible}
                    label={`Toggle ${item.name} visibility`}
                    onToggle={() =>
                      onUpdateItem(item.id, { visible: !item.visible })
                    }
                  />
                  <PlotRemoveButton
                    onClick={() => onRemoveItem(item.id)}
                    label={`Remove ${item.name}`}
                  />
                </div>
              </div>

              {compiled?.error ? (
                <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                  {compiled.error}
                </p>
              ) : (
                compiled?.tex && (
                  <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                    <Tex math={`f(x,y) = ${compiled.tex}`} errorColor="#dc2626" />
                  </div>
                )
              )}

              {supportsColormapRamps && useColormap && (
                  <div className="pl-6 flex flex-col gap-0.5">
                    <div
                      aria-hidden="true"
                      className="h-1.5 rounded-[0.15rem] opacity-90"
                      style={{ background: rampCss(rampDef) }}
                    />
                    {legend && (
                      <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/60">
                        <span>
                          [{formatValue(legend.min, 3)},{" "}
                          {formatValue(legend.max, 3)}]
                        </span>
                        <span>{rampDef.name}</span>
                      </div>
                    )}
                  </div>
                )}

              {open && (
                <div className="flex flex-col gap-2 pl-6">
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 font-mono text-[10.5px] text-text/60">
                      f=
                    </span>
                    <input
                      type="text"
                      aria-label={`Contour scalar field for ${item.name}`}
                      value={item.expression}
                      onChange={(e) =>
                        onUpdateItem(item.id, { expression: e.target.value })
                      }
                      className="min-w-0 flex-1 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[10.5px] text-text/70">
                    <label className="flex flex-col gap-0.5">
                      <span className="flex justify-between">
                        <span>Levels</span>
                        <span className="font-mono tabular-nums">
                          {item.levels}
                        </span>
                      </span>
                      <Slider
                        min={2}
                        max={24}
                        step={1}
                        value={item.levels}
                        defaultValue={10}
                        onValueChange={(levels) =>
                          onUpdateItem(item.id, { levels })
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="flex justify-between">
                        <span>Line width</span>
                        <span className="font-mono tabular-nums">
                          {item.lineWidth.toFixed(1)} px
                        </span>
                      </span>
                      <Slider
                        min={0.6}
                        max={5}
                        step={0.1}
                        value={item.lineWidth}
                        defaultValue={1.5}
                        onValueChange={(lineWidth) =>
                          onUpdateItem(item.id, { lineWidth })
                        }
                      />
                    </label>
                  </div>

                  {supportsColormapRamps && (
                    <>
                      <label className="flex cursor-pointer items-center gap-2 text-[11px] text-text/80">
                        <input
                          type="checkbox"
                          checked={useColormap}
                          onChange={(e) =>
                            onUpdateItem(item.id, {
                              useColormap: e.target.checked,
                              rampId,
                            })
                          }
                          className="accent-secondary"
                        />
                        <span>Use colormap ramp</span>
                      </label>
                      {useColormap && (
                        <RampSelect
                          label="Contour ramp"
                          value={rampId}
                          onChange={(nextRampId: RampId) =>
                            onUpdateItem(item.id, { rampId: nextRampId })
                          }
                        />
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        }

        if (item.kind === "quiver") {
          const compiled = quiverCompiledMap.get(item.id);
          const rampId: RampId = item.rampId ?? "plasma";
          const rampDef = getRampDef(rampId);
          const legend = legendById?.get(item.id);

          return (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <PlotColorSwatch
                    color={item.color}
                    label={`Color for ${item.name}`}
                    onChange={(color) => onUpdateItem(item.id, { color })}
                  />
                  <span className="truncate text-xs font-medium text-text/90">
                    Quiver {item.name}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <PlotExpandButton
                    expanded={open}
                    onToggle={() => onToggleExpanded(item.id)}
                  />
                  <PlotVisibilityButton
                    visible={item.visible}
                    label={`Toggle ${item.name} visibility`}
                    onToggle={() =>
                      onUpdateItem(item.id, { visible: !item.visible })
                    }
                  />
                  <PlotRemoveButton
                    onClick={() => onRemoveItem(item.id)}
                    label={`Remove ${item.name}`}
                  />
                </div>
              </div>

              {compiled?.error ? (
                <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                  {compiled.error}
                </p>
              ) : (
                compiled?.pTex &&
                compiled?.qTex && (
                  <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                    <Tex
                      math={`\\mathbf{F} = (${compiled.pTex},\\; ${compiled.qTex})`}
                      errorColor="#dc2626"
                    />
                  </div>
                )
              )}

              {supportsColormapRamps && item.colorByMagnitude && (
                  <div className="pl-6 flex flex-col gap-0.5">
                    <div
                      aria-hidden="true"
                      className="h-1.5 rounded-[0.15rem] opacity-90"
                      style={{ background: rampCss(rampDef) }}
                    />
                    {legend && (
                      <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/60">
                        <span>
                          ‖F‖ [{formatValue(legend.min, 3)},{" "}
                          {formatValue(legend.max, 3)}]
                        </span>
                        <span>{rampDef.name}</span>
                      </div>
                    )}
                  </div>
                )}

              {open && (
                <div className="flex flex-col gap-2 pl-6">
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="text-[10.5px] text-text/70 space-y-0.5">
                      <span>P(x, y)</span>
                      <input
                        type="text"
                        aria-label={`Quiver P(x,y) for ${item.name}`}
                        value={item.pExpr}
                        onChange={(e) =>
                          onUpdateItem(item.id, { pExpr: e.target.value })
                        }
                        className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                      />
                    </label>
                    <label className="text-[10.5px] text-text/70 space-y-0.5">
                      <span>Q(x, y)</span>
                      <input
                        type="text"
                        aria-label={`Quiver Q(x,y) for ${item.name}`}
                        value={item.qExpr}
                        onChange={(e) =>
                          onUpdateItem(item.id, { qExpr: e.target.value })
                        }
                        className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[10.5px] text-text/70">
                    <label className="flex flex-col gap-0.5">
                      <span className="flex justify-between">
                        <span>Density</span>
                        <span className="font-mono tabular-nums">
                          {item.density}
                        </span>
                      </span>
                      <Slider
                        min={6}
                        max={28}
                        step={1}
                        value={item.density}
                        defaultValue={14}
                        onValueChange={(density) =>
                          onUpdateItem(item.id, { density })
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="flex justify-between">
                        <span>Arrow scale</span>
                        <span className="font-mono tabular-nums">
                          {item.scale.toFixed(2)}×
                        </span>
                      </span>
                      <Slider
                        min={0.3}
                        max={1.8}
                        step={0.05}
                        value={item.scale}
                        defaultValue={0.9}
                        onValueChange={(scale) =>
                          onUpdateItem(item.id, { scale })
                        }
                      />
                    </label>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-[11px] text-text/80">
                    <input
                      type="checkbox"
                      checked={item.colorByMagnitude}
                      onChange={(e) =>
                        onUpdateItem(item.id, {
                          colorByMagnitude: e.target.checked,
                        })
                      }
                      className="accent-secondary"
                    />
                    <span>Color arrows by magnitude</span>
                  </label>

                  {supportsColormapRamps && item.colorByMagnitude && (
                    <RampSelect
                      label="Magnitude ramp"
                      value={rampId}
                      onChange={(nextRampId: RampId) =>
                        onUpdateItem(item.id, { rampId: nextRampId })
                      }
                    />
                  )}
                </div>
              )}
            </div>
          );
        }

        // Heatmap item (GPU plotter)
        const compiled = scalarCompiledMap.get(item.id);
        const heatmapRampId: RampId =
          item.colormap === "grayscale"
            ? "greys"
            : (getRampDef(item.colormap).id as RampId);
        const heatmapRampDef = getRampDef(heatmapRampId);
        const heatmapLegend = legendById?.get(item.id);
        return (
          <div
            key={item.id}
            className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <PlotColorSwatch
                  color={item.color}
                  label={`Color for ${item.name}`}
                  onChange={(color) => onUpdateItem(item.id, { color })}
                />
                <span className="truncate text-xs font-medium text-text/90">
                  Heatmap {item.name}
                </span>
                {isHiddenHeatmap && (
                  <span className="text-[10px] text-amber-600 dark:text-amber-400">
                    obscured
                  </span>
                )}
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <PlotExpandButton
                  expanded={open}
                  onToggle={() => onToggleExpanded(item.id)}
                />
                <PlotVisibilityButton
                  visible={item.visible}
                  label={`Toggle ${item.name} visibility`}
                  onToggle={() =>
                    onUpdateItem(item.id, { visible: !item.visible })
                  }
                />
                <PlotRemoveButton
                  onClick={() => onRemoveItem(item.id)}
                  label={`Remove ${item.name}`}
                />
              </div>
            </div>

            {compiled?.error ? (
              <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                {compiled.error}
              </p>
            ) : (
              compiled?.tex && (
                <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                  <Tex math={`f(x,y) = ${compiled.tex}`} errorColor="#dc2626" />
                </div>
              )
            )}

            {supportsColormapRamps && (
              <div className="pl-6 flex flex-col gap-0.5">
                <div
                  aria-hidden="true"
                  className="h-1.5 rounded-[0.15rem] opacity-90"
                  style={{ background: rampCss(heatmapRampDef) }}
                />
                {heatmapLegend && (
                  <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/60">
                    <span>
                      [{formatValue(heatmapLegend.min, 3)},{" "}
                      {formatValue(heatmapLegend.max, 3)}]
                    </span>
                    <span>{heatmapRampDef.name}</span>
                  </div>
                )}
              </div>
            )}

            {open && (
              <div className="flex flex-col gap-2 pl-6">
                <div className="flex items-center gap-1.5">
                  <span className="shrink-0 font-mono text-[10.5px] text-text/60">
                    f=
                  </span>
                  <input
                    type="text"
                    aria-label={`Heatmap scalar field for ${item.name}`}
                    value={item.expression}
                    onChange={(e) =>
                      onUpdateItem(item.id, { expression: e.target.value })
                    }
                    className="min-w-0 flex-1 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                  />
                </div>
                <RampSelect
                  label="Colormap"
                  value={heatmapRampId}
                  onChange={(colormap: RampId) =>
                    onUpdateItem(item.id, { colormap })
                  }
                />
                <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
                  <span className="flex justify-between">
                    <span>Opacity</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(item.opacity * 100)}%
                    </span>
                  </span>
                  <Slider
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={item.opacity}
                    defaultValue={0.55}
                    onValueChange={(opacity) =>
                      onUpdateItem(item.id, { opacity })
                    }
                  />
                </label>
              </div>
            )}
          </div>
        );
      })}
    </PlotSection>
  );
}
