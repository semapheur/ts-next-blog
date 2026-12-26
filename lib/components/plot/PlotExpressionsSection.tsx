"use client";

import { useState, type ReactNode } from "react";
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
import {
  DEFAULT_QUIVER_SETTINGS,
  DEFAULT_STREAMLINE_SETTINGS,
} from "lib/graphing/streamlines";
import type {
  AngleUnit,
  PolarVisualizationItem,
  StreamlineDirection,
  VectorFieldMode,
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
  PlotMoveButtons,
  PlotNumField,
  PlotRemoveButton,
  PlotSection,
  PlotSegmented,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

type ExprInputMode = "canvas" | "raw";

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
  onMoveItem?: (id: string, direction: "up" | "down") => void;
  onAddTangent?: (functionId: string) => void;
  onAddIntegral?: (functionId: string) => void;
  visibleHeatmapIds?: string[];
  supportsHeatmap?: boolean;
  supportsColormapRamps?: boolean;
  legendById?: Map<string, CodomainLegendMeta>;
  params?: ParameterStoreController;
}

interface SharedRowActions {
  canMoveUp: boolean;
  canMoveDown: boolean;
  open: boolean;
  inputMode: ExprInputMode;
  onToggleExpanded: () => void;
  onUpdate: (patch: Record<string, unknown>) => void;
  onRemove: () => void;
  onMove?: (direction: "up" | "down") => void;
  params?: ParameterStoreController;
}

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

function LabeledExpressionRow({
  prefix,
  prefixClassName = "shrink-0 font-mono text-[10.5px] text-text/60",
  indented = false,
  ...fieldProps
}: {
  prefix: string;
  prefixClassName?: string;
  indented?: boolean;
} & Parameters<typeof ExpressionField>[0]) {
  return (
    <div className={`flex items-center gap-1.5 ${indented ? "pl-6" : ""}`}>
      <span className={prefixClassName}>{prefix}</span>
      <ExpressionField {...fieldProps} />
    </div>
  );
}

function TexPreview({ math }: { math: string }) {
  return (
    <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
      <Tex math={math} errorColor="#dc2626" />
    </div>
  );
}

function RampPreviewBar({
  rampId,
  legend,
  rangePrefix,
}: {
  rampId: RampId;
  legend?: CodomainLegendMeta;
  rangePrefix?: string;
}) {
  const rampDef = getRampDef(rampId);
  return (
    <div className="pl-6 flex flex-col gap-0.5">
      <div
        aria-hidden="true"
        className="h-1.5 rounded-[0.15rem] opacity-90"
        style={{ background: rampCss(rampDef) }}
      />
      {legend && (
        <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/60">
          <span>
            {rangePrefix ? `${rangePrefix} ` : ""}[{formatValue(legend.min, 3)},{" "}
            {formatValue(legend.max, 3)}]
          </span>
          <span>{rampDef.name}</span>
        </div>
      )}
    </div>
  );
}

function SliderControl({
  label,
  valueText,
  min,
  max,
  step,
  value,
  defaultValue,
  onChange,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  defaultValue: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
      <span className="flex justify-between">
        <span>{label}</span>
        <span className="font-mono tabular-nums">{valueText}</span>
      </span>
      <Slider
        min={min}
        max={max}
        step={step}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onChange}
      />
    </label>
  );
}

function CheckboxControl({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[11px] text-text/80">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-secondary"
      />
      <span>{label}</span>
    </label>
  );
}

function ExpressionRowShell({
  name,
  color,
  visible,
  title,
  monoTitle = false,
  titleSuffix,
  expand,
  actions,
  error,
  rowParams = [],
  children,
}: {
  name: string;
  color: string;
  visible: boolean;
  title: string;
  monoTitle?: boolean;
  titleSuffix?: ReactNode;
  expand?: { closedLabel?: string; openLabel?: string };
  actions: SharedRowActions;
  error?: string | null;
  rowParams?: string[];
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <PlotColorSwatch
            color={color}
            label={`Color for ${name}`}
            onChange={(nextColor) => actions.onUpdate({ color: nextColor })}
          />
          <span
            className={`truncate text-xs font-medium text-text/90 ${
              monoTitle ? "font-mono" : ""
            }`}
          >
            {title}
          </span>
          {titleSuffix}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {actions.onMove && (
            <PlotMoveButtons
              canMoveUp={actions.canMoveUp}
              canMoveDown={actions.canMoveDown}
              onMoveUp={() => actions.onMove!("up")}
              onMoveDown={() => actions.onMove!("down")}
              label={name}
            />
          )}
          {expand && (
            <PlotExpandButton
              expanded={actions.open}
              onToggle={actions.onToggleExpanded}
              closedLabel={expand.closedLabel}
              openLabel={expand.openLabel}
            />
          )}
          <PlotVisibilityButton
            visible={visible}
            label={`Toggle ${name} visibility`}
            onToggle={() => actions.onUpdate({ visible: !visible })}
          />
          <PlotRemoveButton
            onClick={actions.onRemove}
            label={`Remove ${name}`}
          />
        </div>
      </div>

      {children}

      {error && (
        <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {actions.params && rowParams.length > 0 && (
        <div className="pl-6">
          <InlineParameterSliders
            paramNames={rowParams}
            params={actions.params}
          />
        </div>
      )}
    </div>
  );
}

function SingleCurveRow({
  item,
  compiled,
  angleUnit,
  angleStep,
  actions,
  onAddTangent,
  onAddIntegral,
}: {
  item: Extract<Plot2dExprItem, { kind: "function" | "polar" }>;
  compiled?: CompiledExprEntry;
  angleUnit: AngleUnit;
  angleStep: number;
  actions: SharedRowActions;
  onAddTangent?: (functionId: string) => void;
  onAddIntegral?: (functionId: string) => void;
}) {
  const isPolar = item.kind === "polar";
  const argLabel = isPolar ? "θ" : "x";
  const rowParams = actions.params
    ? extractParametersFromExpression(
        item.expression,
        isPolar ? "polar2d" : "real2d",
      )
    : [];
  const showTex = actions.inputMode === "raw" && Boolean(compiled?.tex);
  const showQuickActions = Boolean(onAddTangent || onAddIntegral);

  return (
    <ExpressionRowShell
      name={item.name}
      color={item.color}
      visible={item.visible}
      title={`${item.name}(${argLabel})`}
      monoTitle={true}
      expand={isPolar ? { closedLabel: "Range", openLabel: "Done" } : undefined}
      actions={actions}
      error={compiled?.error}
      rowParams={rowParams}
    >
      <LabeledExpressionRow
        prefix="="
        prefixClassName="shrink-0 font-mono text-[11px] text-text/60"
        indented={true}
        mode={actions.inputMode}
        ariaLabel={`${item.name}(${argLabel}) expression`}
        keyboardLabel={`${item.name}(${argLabel})`}
        value={item.expression}
        onChange={(expression) => actions.onUpdate({ expression })}
        placeholder={isPolar ? "e.g. a*cos(3*theta)" : "e.g. a*sin(x)"}
        hasError={Boolean(compiled?.error)}
      />

      {!compiled?.error && (showTex || showQuickActions) && (
        <div className="flex items-center justify-between gap-2 pl-6 text-xs text-text/80">
          {showTex && compiled?.tex ? (
            <div className="min-w-0 overflow-x-auto text-[11px] text-text/75">
              <Tex math={compiled.tex} errorColor="#dc2626" />
            </div>
          ) : (
            <span />
          )}
          {showQuickActions && (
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
                  {isPolar ? "+ Sector" : "+ Integral"}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {isPolar && actions.open && (
        <div className="flex gap-2 pl-6 pt-0.5">
          <PlotNumField
            label={`θ min (${angleUnit})`}
            value={item.thetaMin}
            step={angleStep}
            onChange={(thetaMin) => actions.onUpdate({ thetaMin })}
          />
          <PlotNumField
            label={`θ max (${angleUnit})`}
            value={item.thetaMax}
            step={angleStep}
            onChange={(thetaMax) => actions.onUpdate({ thetaMax })}
          />
        </div>
      )}
    </ExpressionRowShell>
  );
}

function ParametricRow({
  item,
  compiled,
  actions,
}: {
  item: Extract<Plot2dExprItem, { kind: "parametric" }>;
  compiled?: CompiledParamEntry;
  actions: SharedRowActions;
}) {
  const rowParams = actions.params
    ? extractParametersFromExpressions([
        { expr: item.xExpr, context: "parametric2d" },
        { expr: item.yExpr, context: "parametric2d" },
      ])
    : [];

  return (
    <ExpressionRowShell
      name={item.name}
      color={item.color}
      visible={item.visible}
      title={`${item.name}(t)`}
      titleSuffix={
        <span className="text-[10.5px] text-text/50">Parametric</span>
      }
      expand={{}}
      actions={actions}
      error={compiled?.error}
      rowParams={rowParams}
    >
      {!compiled?.error &&
        !actions.open &&
        compiled?.xTex &&
        compiled?.yTex && (
          <TexPreview math={`(${compiled.xTex},\\; ${compiled.yTex})`} />
        )}

      {actions.open && (
        <div className="flex flex-col gap-1.5 pl-6">
          <LabeledExpressionRow
            prefix="x(t)"
            prefixClassName="w-7 shrink-0 font-mono text-[10.5px] text-text/60"
            mode={actions.inputMode}
            ariaLabel={`${item.name} x(t)`}
            keyboardLabel={`${item.name} x(t)`}
            value={item.xExpr}
            onChange={(xExpr) => actions.onUpdate({ xExpr })}
          />
          <LabeledExpressionRow
            prefix="y(t)"
            prefixClassName="w-7 shrink-0 font-mono text-[10.5px] text-text/60"
            mode={actions.inputMode}
            ariaLabel={`${item.name} y(t)`}
            keyboardLabel={`${item.name} y(t)`}
            value={item.yExpr}
            onChange={(yExpr) => actions.onUpdate({ yExpr })}
          />
          <div className="flex gap-2">
            <PlotNumField
              label="t min"
              value={item.tMin}
              step={0.5}
              onChange={(tMin) => actions.onUpdate({ tMin })}
            />
            <PlotNumField
              label="t max"
              value={item.tMax}
              step={0.5}
              onChange={(tMax) => actions.onUpdate({ tMax })}
            />
          </div>
          <SliderControl
            label="Samples"
            valueText={`${item.samples}`}
            min={60}
            max={1600}
            step={20}
            value={item.samples}
            defaultValue={400}
            onChange={(samples) => actions.onUpdate({ samples })}
          />
        </div>
      )}
    </ExpressionRowShell>
  );
}

function ContourRow({
  item,
  compiled,
  legend,
  supportsColormapRamps,
  actions,
}: {
  item: Extract<Plot2dExprItem, { kind: "contour" }>;
  compiled?: CompiledExprEntry;
  legend?: CodomainLegendMeta;
  supportsColormapRamps: boolean;
  actions: SharedRowActions;
}) {
  const useColormap = Boolean(item.useColormap);
  const rampId: RampId = item.rampId ?? "viridis";
  const rowParams = actions.params
    ? extractParametersFromExpression(item.expression, "scalar2d")
    : [];

  return (
    <ExpressionRowShell
      name={item.name}
      color={item.color}
      visible={item.visible}
      title={`Contour ${item.name}`}
      expand={{}}
      actions={actions}
      error={compiled?.error}
      rowParams={rowParams}
    >
      {!compiled?.error && !actions.open && compiled?.tex && (
        <TexPreview math={`f(x,y) = ${compiled.tex}`} />
      )}

      {supportsColormapRamps && useColormap && (
        <RampPreviewBar rampId={rampId} legend={legend} />
      )}

      {actions.open && (
        <div className="flex flex-col gap-2 pl-6">
          <LabeledExpressionRow
            prefix="f="
            mode={actions.inputMode}
            ariaLabel={`Contour scalar field for ${item.name}`}
            keyboardLabel={`Contour ${item.name}`}
            value={item.expression}
            onChange={(expression) => actions.onUpdate({ expression })}
            hasError={Boolean(compiled?.error)}
          />
          <div className="grid grid-cols-2 gap-2">
            <SliderControl
              label="Levels"
              valueText={`${item.levels}`}
              min={2}
              max={24}
              step={1}
              value={item.levels}
              defaultValue={10}
              onChange={(levels) => actions.onUpdate({ levels })}
            />
            <SliderControl
              label="Line width"
              valueText={`${item.lineWidth.toFixed(1)} px`}
              min={0.6}
              max={5}
              step={0.1}
              value={item.lineWidth}
              defaultValue={1.5}
              onChange={(lineWidth) => actions.onUpdate({ lineWidth })}
            />
          </div>

          {supportsColormapRamps && (
            <>
              <CheckboxControl
                label="Use colormap ramp"
                checked={useColormap}
                onChange={(checked) =>
                  actions.onUpdate({ useColormap: checked, rampId })
                }
              />
              {useColormap && (
                <RampSelect
                  label="Contour ramp"
                  value={rampId}
                  onChange={(nextRampId: RampId) =>
                    actions.onUpdate({ rampId: nextRampId })
                  }
                />
              )}
            </>
          )}
        </div>
      )}
    </ExpressionRowShell>
  );
}

function VectorFieldRow({
  item,
  compiled,
  legend,
  supportsColormapRamps,
  actions,
}: {
  item: Extract<Plot2dExprItem, { kind: "quiver" }>;
  compiled?: CompiledQuiverEntry;
  legend?: CodomainLegendMeta;
  supportsColormapRamps: boolean;
  actions: SharedRowActions;
}) {
  const vfMode: VectorFieldMode = item.mode ?? "quiver";
  const isStream = vfMode === "streamlines";
  const rampId: RampId = item.rampId ?? "plasma";
  const normalize = item.normalize ?? DEFAULT_QUIVER_SETTINGS.normalize;
  const headSize = item.headSize ?? DEFAULT_QUIVER_SETTINGS.headSize;
  const streamDensity =
    item.streamDensity ?? DEFAULT_STREAMLINE_SETTINGS.streamDensity;
  const streamMaxLength =
    item.streamMaxLength ?? DEFAULT_STREAMLINE_SETTINGS.streamMaxLength;
  const streamStepSize =
    item.streamStepSize ?? DEFAULT_STREAMLINE_SETTINGS.streamStepSize;
  const streamDirection: StreamlineDirection =
    item.streamDirection ?? DEFAULT_STREAMLINE_SETTINGS.streamDirection;
  const streamShowArrows =
    item.streamShowArrows ?? DEFAULT_STREAMLINE_SETTINGS.streamShowArrows;
  const streamArrowSize =
    item.streamArrowSize ?? DEFAULT_STREAMLINE_SETTINGS.streamArrowSize;
  const streamArrowSpacing =
    item.streamArrowSpacing ?? DEFAULT_STREAMLINE_SETTINGS.streamArrowSpacing;
  const streamLineWidth =
    item.streamLineWidth ?? DEFAULT_STREAMLINE_SETTINGS.streamLineWidth;
  const streamColorByMagnitude =
    item.streamColorByMagnitude ??
    DEFAULT_STREAMLINE_SETTINGS.streamColorByMagnitude;
  const activeColorByMag = isStream
    ? streamColorByMagnitude
    : item.colorByMagnitude;
  const rowParams = actions.params
    ? extractParametersFromExpressions([
        { expr: item.pExpr, context: "scalar2d" },
        { expr: item.qExpr, context: "scalar2d" },
      ])
    : [];

  return (
    <ExpressionRowShell
      name={item.name}
      color={item.color}
      visible={item.visible}
      title={`${isStream ? "Streamlines" : "Quiver"} ${item.name}`}
      expand={{}}
      actions={actions}
      error={compiled?.error}
      rowParams={rowParams}
    >
      {!compiled?.error &&
        !actions.open &&
        compiled?.pTex &&
        compiled?.qTex && (
          <TexPreview
            math={`\\mathbf{F} = (${compiled.pTex},\\; ${compiled.qTex})`}
          />
        )}

      {supportsColormapRamps && activeColorByMag && (
        <RampPreviewBar rampId={rampId} legend={legend} rangePrefix="‖F‖" />
      )}

      {actions.open && (
        <div className="flex flex-col gap-2 pl-6">
          <PlotSegmented<VectorFieldMode>
            size="xs"
            ariaLabel={`Visualization mode for ${item.name}`}
            value={vfMode}
            onChange={(mode) => actions.onUpdate({ mode })}
            options={[
              { value: "quiver", label: "Quiver" },
              { value: "streamlines", label: "Streamlines" },
            ]}
          />

          <div className="flex flex-col gap-1.5">
            <LabeledExpressionRow
              prefix="P="
              prefixClassName="w-6 shrink-0 font-mono text-[10.5px] text-text/70"
              mode={actions.inputMode}
              ariaLabel={`Vector field P(x,y) for ${item.name}`}
              keyboardLabel={`${item.name} P(x,y)`}
              value={item.pExpr}
              onChange={(pExpr) => actions.onUpdate({ pExpr })}
            />
            <LabeledExpressionRow
              prefix="Q="
              prefixClassName="w-6 shrink-0 font-mono text-[10.5px] text-text/70"
              mode={actions.inputMode}
              ariaLabel={`Vector field Q(x,y) for ${item.name}`}
              keyboardLabel={`${item.name} Q(x,y)`}
              value={item.qExpr}
              onChange={(qExpr) => actions.onUpdate({ qExpr })}
            />
          </div>

          {!isStream ? (
            <>
              <CheckboxControl
                label="Normalize vector lengths"
                checked={normalize}
                onChange={(checked) => actions.onUpdate({ normalize: checked })}
              />
              <div className="grid grid-cols-2 gap-2">
                <SliderControl
                  label="Density"
                  valueText={`${item.density}`}
                  min={4}
                  max={32}
                  step={1}
                  value={item.density}
                  defaultValue={DEFAULT_QUIVER_SETTINGS.density}
                  onChange={(density) => actions.onUpdate({ density })}
                />
                <SliderControl
                  label="Arrow length"
                  valueText={`${item.scale.toFixed(2)}×`}
                  min={0.3}
                  max={1.8}
                  step={0.05}
                  value={item.scale}
                  defaultValue={DEFAULT_QUIVER_SETTINGS.scale}
                  onChange={(scale) => actions.onUpdate({ scale })}
                />
              </div>
              <SliderControl
                label="Arrowhead size"
                valueText={`${headSize.toFixed(2)}×`}
                min={0.3}
                max={2.2}
                step={0.05}
                value={headSize}
                defaultValue={DEFAULT_QUIVER_SETTINGS.headSize}
                onChange={(nextHeadSize) =>
                  actions.onUpdate({ headSize: nextHeadSize })
                }
              />
              <CheckboxControl
                label="Color arrows by magnitude"
                checked={item.colorByMagnitude}
                onChange={(checked) =>
                  actions.onUpdate({ colorByMagnitude: checked })
                }
              />
              {supportsColormapRamps && item.colorByMagnitude && (
                <RampSelect
                  label="Magnitude ramp"
                  value={rampId}
                  onChange={(nextRampId: RampId) =>
                    actions.onUpdate({ rampId: nextRampId })
                  }
                />
              )}
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                <span className="text-[10.5px] text-text/65">
                  Integration direction
                </span>
                <PlotSegmented<StreamlineDirection>
                  size="xs"
                  ariaLabel={`Streamline integration direction for ${item.name}`}
                  value={streamDirection}
                  onChange={(nextDir) =>
                    actions.onUpdate({ streamDirection: nextDir })
                  }
                  options={[
                    { value: "forward", label: "Forward" },
                    { value: "backward", label: "Backward" },
                    { value: "both", label: "Both" },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <SliderControl
                  label="Density"
                  valueText={`${streamDensity}`}
                  min={4}
                  max={22}
                  step={1}
                  value={streamDensity}
                  defaultValue={DEFAULT_STREAMLINE_SETTINGS.streamDensity}
                  onChange={(nextDensity) =>
                    actions.onUpdate({ streamDensity: nextDensity })
                  }
                />
                <SliderControl
                  label="Max length"
                  valueText={`${Math.round(streamMaxLength)} px`}
                  min={60}
                  max={720}
                  step={20}
                  value={streamMaxLength}
                  defaultValue={DEFAULT_STREAMLINE_SETTINGS.streamMaxLength}
                  onChange={(nextLen) =>
                    actions.onUpdate({ streamMaxLength: nextLen })
                  }
                />
                <SliderControl
                  label="Step size"
                  valueText={`${streamStepSize.toFixed(1)} px`}
                  min={2}
                  max={16}
                  step={0.5}
                  value={streamStepSize}
                  defaultValue={DEFAULT_STREAMLINE_SETTINGS.streamStepSize}
                  onChange={(nextStep) =>
                    actions.onUpdate({ streamStepSize: nextStep })
                  }
                />
                <SliderControl
                  label="Line width"
                  valueText={`${streamLineWidth.toFixed(1)} px`}
                  min={0.6}
                  max={4.0}
                  step={0.1}
                  value={streamLineWidth}
                  defaultValue={DEFAULT_STREAMLINE_SETTINGS.streamLineWidth}
                  onChange={(nextWidth) =>
                    actions.onUpdate({ streamLineWidth: nextWidth })
                  }
                />
              </div>

              <CheckboxControl
                label="Show flow arrowheads"
                checked={streamShowArrows}
                onChange={(checked) =>
                  actions.onUpdate({ streamShowArrows: checked })
                }
              />

              {streamShowArrows && (
                <div className="grid grid-cols-2 gap-2 pl-2 border-l border-text/12 dark:border-white/12">
                  <SliderControl
                    label="Arrow size"
                    valueText={`${streamArrowSize.toFixed(2)}×`}
                    min={0.4}
                    max={2.2}
                    step={0.05}
                    value={streamArrowSize}
                    defaultValue={DEFAULT_STREAMLINE_SETTINGS.streamArrowSize}
                    onChange={(nextSize) =>
                      actions.onUpdate({ streamArrowSize: nextSize })
                    }
                  />
                  <SliderControl
                    label="Spacing"
                    valueText={`${Math.round(streamArrowSpacing)} px`}
                    min={40}
                    max={220}
                    step={5}
                    value={streamArrowSpacing}
                    defaultValue={
                      DEFAULT_STREAMLINE_SETTINGS.streamArrowSpacing
                    }
                    onChange={(nextSpacing) =>
                      actions.onUpdate({ streamArrowSpacing: nextSpacing })
                    }
                  />
                </div>
              )}

              <CheckboxControl
                label="Color streamlines by magnitude"
                checked={streamColorByMagnitude}
                onChange={(checked) =>
                  actions.onUpdate({ streamColorByMagnitude: checked })
                }
              />

              {supportsColormapRamps && streamColorByMagnitude && (
                <RampSelect
                  label="Magnitude ramp"
                  value={rampId}
                  onChange={(nextRampId: RampId) =>
                    actions.onUpdate({ rampId: nextRampId })
                  }
                />
              )}
            </>
          )}
        </div>
      )}
    </ExpressionRowShell>
  );
}

function HeatmapRow({
  item,
  compiled,
  legend,
  isObscured,
  supportsColormapRamps,
  actions,
}: {
  item: Extract<Plot2dExprItem, { kind: "heatmap" }>;
  compiled?: CompiledExprEntry;
  legend?: CodomainLegendMeta;
  isObscured: boolean;
  supportsColormapRamps: boolean;
  actions: SharedRowActions;
}) {
  const heatmapRampId: RampId =
    item.colormap === "grayscale"
      ? "greys"
      : (getRampDef(item.colormap).id as RampId);
  const rowParams = actions.params
    ? extractParametersFromExpression(item.expression, "scalar2d")
    : [];

  return (
    <ExpressionRowShell
      name={item.name}
      color={item.color}
      visible={item.visible}
      title={`Heatmap ${item.name}`}
      titleSuffix={
        isObscured ? (
          <span className="text-[10px] text-amber-600 dark:text-amber-400">
            obscured
          </span>
        ) : undefined
      }
      expand={{}}
      actions={actions}
      error={compiled?.error}
      rowParams={rowParams}
    >
      {!compiled?.error && !actions.open && compiled?.tex && (
        <TexPreview math={`f(x,y) = ${compiled.tex}`} />
      )}

      {supportsColormapRamps && (
        <RampPreviewBar rampId={heatmapRampId} legend={legend} />
      )}

      {actions.open && (
        <div className="flex flex-col gap-2 pl-6">
          <LabeledExpressionRow
            prefix="f="
            mode={actions.inputMode}
            ariaLabel={`Heatmap scalar field for ${item.name}`}
            keyboardLabel={`Heatmap ${item.name}`}
            value={item.expression}
            onChange={(expression) => actions.onUpdate({ expression })}
            hasError={Boolean(compiled?.error)}
          />
          <RampSelect
            label="Colormap"
            value={heatmapRampId}
            onChange={(colormap: RampId) => actions.onUpdate({ colormap })}
          />
          <SliderControl
            label="Opacity"
            valueText={`${Math.round(item.opacity * 100)}%`}
            min={0.1}
            max={1}
            step={0.05}
            value={item.opacity}
            defaultValue={0.55}
            onChange={(opacity) => actions.onUpdate({ opacity })}
          />
        </div>
      )}
    </ExpressionRowShell>
  );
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
  onMoveItem,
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

      {items.map((item, idx) => {
        const actions: SharedRowActions = {
          canMoveUp: idx > 0,
          canMoveDown: idx < items.length - 1,
          open: expandedIds.has(item.id),
          inputMode,
          onToggleExpanded: () => onToggleExpanded(item.id),
          onUpdate: (patch) => onUpdateItem(item.id, patch),
          onRemove: () => onRemoveItem(item.id),
          onMove: onMoveItem
            ? (direction) => onMoveItem(item.id, direction)
            : undefined,
          params,
        };

        switch (item.kind) {
          case "function":
            return (
              <SingleCurveRow
                key={item.id}
                item={item}
                compiled={realCompiledMap.get(item.id)}
                angleUnit={angleUnit}
                angleStep={angleStep}
                actions={actions}
                onAddTangent={onAddTangent}
                onAddIntegral={onAddIntegral}
              />
            );
          case "polar":
            return (
              <SingleCurveRow
                key={item.id}
                item={item}
                compiled={polarCompiledMap.get(item.id)}
                angleUnit={angleUnit}
                angleStep={angleStep}
                actions={actions}
                onAddTangent={onAddTangent}
                onAddIntegral={onAddIntegral}
              />
            );
          case "parametric":
            return (
              <ParametricRow
                key={item.id}
                item={item}
                compiled={paramCompiledMap.get(item.id)}
                actions={actions}
              />
            );
          case "contour":
            return (
              <ContourRow
                key={item.id}
                item={item}
                compiled={scalarCompiledMap.get(item.id)}
                legend={legendById?.get(item.id)}
                supportsColormapRamps={supportsColormapRamps}
                actions={actions}
              />
            );
          case "quiver":
            return (
              <VectorFieldRow
                key={item.id}
                item={item}
                compiled={quiverCompiledMap.get(item.id)}
                legend={legendById?.get(item.id)}
                supportsColormapRamps={supportsColormapRamps}
                actions={actions}
              />
            );
          case "heatmap":
            return (
              <HeatmapRow
                key={item.id}
                item={item}
                compiled={scalarCompiledMap.get(item.id)}
                legend={legendById?.get(item.id)}
                isObscured={item.visible && visibleHeatmapIds[0] !== item.id}
                supportsColormapRamps={supportsColormapRamps}
                actions={actions}
              />
            );
        }
      })}
    </PlotSection>
  );
}
