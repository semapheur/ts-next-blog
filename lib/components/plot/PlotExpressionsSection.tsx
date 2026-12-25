"use client";

import { useState } from "react";
import CanvasMathInput from "lib/components/math/CanvasMathInput";
import InlineParameterSliders from "lib/components/math/InlineParameterSliders";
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
  extractParametersFromExpression,
  extractParametersFromExpressions,
  type ParameterStoreController,
} from "lib/mathEditor/mathParameters";
import {
  PlotAddMenu,
  PlotColorSwatch,
  PlotExpandButton,
  PlotNumField,
  PlotRemoveButton,
  PlotSection,
  PlotSegmented,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

type ExprInputMode = "canvas" | "raw";

function ExpressionField({
  mode,
  value,
  onChange,
  ariaLabel,
  keyboardLabel,
  placeholder,
  hasError = false,
}: {
  mode: ExprInputMode;
  value: string;
  onChange: (next: string) => void;
  ariaLabel: string;
  keyboardLabel: string;
  placeholder?: string;
  hasError?: boolean;
}) {
  if (mode === "raw") {
    return (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        className={`min-w-0 flex-1 rounded-sm border bg-primary px-2 py-1 font-mono text-xs text-text focus:border-secondary focus:outline-none transition-colors ${
          hasError
            ? "border-red-500/70 dark:border-red-400/70"
            : "border-text/20 dark:border-white/20"
        }`}
      />
    );
  }
  return (
    <CanvasMathInput
      ariaLabel={ariaLabel}
      keyboardLabel={keyboardLabel}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      hasError={hasError}
      compact={true}
    />
  );
}

export type Plot2dExprItem =
  | VisualizationItem
  | PolarVisualizationItem
  | SvgContourPlotItem
  | SvgQuiverFieldItem;

export type Plot2dAddKind =
  "function" | "polar" | "parametric" | "contour" | "quiver" | "heatmap";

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
  params?: ParameterStoreController;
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
  params,
}: PlotExpressionsSectionProps) {
  const [inputMode, setInputMode] = useState<ExprInputMode>("canvas");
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
      <div className="flex items-center justify-between gap-2 pb-0.5">
        <span className="text-[10.5px] font-medium text-text/55">
          Input mode
        </span>
        <PlotSegmented<ExprInputMode>
          size="xs"
          fullWidth={false}
          ariaLabel="Expression input mode"
          value={inputMode}
          onChange={setInputMode}
          options={[
            {
              value: "canvas",
              label: "Canvas",
              title: "Interactive 2D mathematical canvas editor",
            },
            {
              value: "raw",
              label: "Raw",
              title: "Plain text mathjs expression input",
            },
          ]}
        />
      </div>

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
          const rowParams = params
            ? extractParametersFromExpression(item.expression, "real2d")
            : [];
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
                <ExpressionField
                  mode={inputMode}
                  ariaLabel={`${item.name}(x) expression`}
                  keyboardLabel={`${item.name}(x)`}
                  value={item.expression}
                  onChange={(expression) =>
                    onUpdateItem(item.id, { expression })
                  }
                  placeholder="e.g. a*sin(x)"
                  hasError={Boolean(compiled?.error)}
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
                ((inputMode === "raw" && compiled?.tex) ||
                  onAddTangent ||
                  onAddIntegral) && (
                  <div className="flex items-center justify-between gap-2 pl-6 text-xs text-text/80">
                    {inputMode === "raw" && compiled?.tex ? (
                      <div className="min-w-0 overflow-x-auto text-[11px] text-text/75">
                        <Tex math={compiled.tex} errorColor="#dc2626" />
                      </div>
                    ) : (
                      <span />
                    )}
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

              {params && rowParams.length > 0 && (
                <div className="pl-6">
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                </div>
              )}
            </div>
          );
        }

        if (item.kind === "polar") {
          const compiled = polarCompiledMap.get(item.id);
          const rowParams = params
            ? extractParametersFromExpression(item.expression, "polar2d")
            : [];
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
                <ExpressionField
                  mode={inputMode}
                  ariaLabel={`${item.name}(θ) expression`}
                  keyboardLabel={`${item.name}(θ)`}
                  value={item.expression}
                  onChange={(expression) =>
                    onUpdateItem(item.id, { expression })
                  }
                  placeholder="e.g. a*cos(3*theta)"
                  hasError={Boolean(compiled?.error)}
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
                ((inputMode === "raw" && compiled?.tex) ||
                  onAddTangent ||
                  onAddIntegral) && (
                  <div className="flex items-center justify-between gap-2 pl-6 text-xs text-text/80">
                    {inputMode === "raw" && compiled?.tex ? (
                      <div className="min-w-0 overflow-x-auto text-[11px] text-text/75">
                        <Tex math={compiled.tex} errorColor="#dc2626" />
                      </div>
                    ) : (
                      <span />
                    )}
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

              {params && rowParams.length > 0 && (
                <div className="pl-6">
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                </div>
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
          const rowParams = params
            ? extractParametersFromExpressions([
                { expr: item.xExpr, context: "parametric2d" },
                { expr: item.yExpr, context: "parametric2d" },
              ])
            : [];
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
                !open &&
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

              {params && rowParams.length > 0 && (
                <div className="pl-6">
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                </div>
              )}

              {open && (
                <div className="flex flex-col gap-1.5 pl-6">
                  <div className="flex items-center gap-1.5">
                    <span className="w-7 shrink-0 font-mono text-[10.5px] text-text/60">
                      x(t)
                    </span>
                    <ExpressionField
                      mode={inputMode}
                      ariaLabel={`${item.name} x(t)`}
                      keyboardLabel={`${item.name} x(t)`}
                      value={item.xExpr}
                      onChange={(xExpr) => onUpdateItem(item.id, { xExpr })}
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-7 shrink-0 font-mono text-[10.5px] text-text/60">
                      y(t)
                    </span>
                    <ExpressionField
                      mode={inputMode}
                      ariaLabel={`${item.name} y(t)`}
                      keyboardLabel={`${item.name} y(t)`}
                      value={item.yExpr}
                      onChange={(yExpr) => onUpdateItem(item.id, { yExpr })}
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
          const rowParams = params
            ? extractParametersFromExpression(item.expression, "scalar2d")
            : [];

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
                !open &&
                compiled?.tex && (
                  <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                    <Tex
                      math={`f(x,y) = ${compiled.tex}`}
                      errorColor="#dc2626"
                    />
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

              {params && rowParams.length > 0 && (
                <div className="pl-6">
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                </div>
              )}

              {open && (
                <div className="flex flex-col gap-2 pl-6">
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 font-mono text-[10.5px] text-text/60">
                      f=
                    </span>
                    <ExpressionField
                      mode={inputMode}
                      ariaLabel={`Contour scalar field for ${item.name}`}
                      keyboardLabel={`Contour ${item.name}`}
                      value={item.expression}
                      onChange={(expression) =>
                        onUpdateItem(item.id, { expression })
                      }
                      hasError={Boolean(compiled?.error)}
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
          const rowParams = params
            ? extractParametersFromExpressions([
                { expr: item.pExpr, context: "scalar2d" },
                { expr: item.qExpr, context: "scalar2d" },
              ])
            : [];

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
                !open &&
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

              {params && rowParams.length > 0 && (
                <div className="pl-6">
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                </div>
              )}

              {open && (
                <div className="flex flex-col gap-2 pl-6">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-6 shrink-0 font-mono text-[10.5px] text-text/70">
                        P=
                      </span>
                      <ExpressionField
                        mode={inputMode}
                        ariaLabel={`Quiver P(x,y) for ${item.name}`}
                        keyboardLabel={`${item.name} P(x,y)`}
                        value={item.pExpr}
                        onChange={(pExpr) => onUpdateItem(item.id, { pExpr })}
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-6 shrink-0 font-mono text-[10.5px] text-text/70">
                        Q=
                      </span>
                      <ExpressionField
                        mode={inputMode}
                        ariaLabel={`Quiver Q(x,y) for ${item.name}`}
                        keyboardLabel={`${item.name} Q(x,y)`}
                        value={item.qExpr}
                        onChange={(qExpr) => onUpdateItem(item.id, { qExpr })}
                      />
                    </div>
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
        const heatmapParams = params
          ? extractParametersFromExpression(item.expression, "scalar2d")
          : [];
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
              !open &&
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

            {params && heatmapParams.length > 0 && (
              <div className="pl-6">
                <InlineParameterSliders
                  paramNames={heatmapParams}
                  params={params}
                />
              </div>
            )}

            {open && (
              <div className="flex flex-col gap-2 pl-6">
                <div className="flex items-center gap-1.5">
                  <span className="shrink-0 font-mono text-[10.5px] text-text/60">
                    f=
                  </span>
                  <ExpressionField
                    mode={inputMode}
                    ariaLabel={`Heatmap scalar field for ${item.name}`}
                    keyboardLabel={`Heatmap ${item.name}`}
                    value={item.expression}
                    onChange={(expression) =>
                      onUpdateItem(item.id, { expression })
                    }
                    hasError={Boolean(compiled?.error)}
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
