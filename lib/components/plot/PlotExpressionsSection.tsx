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
import {
  DEFAULT_BIVARIATE_GRADIENT_FIELD,
  DEFAULT_VECTOR_FIELD_CURL,
  DEFAULT_VECTOR_FIELD_DIVERGENCE,
  formatDiffNum,
  isBivariateDiffEnabled,
  type BivariateDiffResult,
  type VectorFieldInspectResult,
} from "lib/graphing/bivariateCalculus";
import { fromBivariateDiffResult } from "./ScalarInspectionInfo";
import type { HoveredCriticalPoint } from "./CriticalPointsPanel";
import type { CriticalPoint3D } from "lib/graphing/plot3dTypes";
import type {
  BivariateIntegrationBounds,
  BivariateIntegrationHandle,
  BivariateIntegrationResult,
} from "lib/graphing/bivariateIntegration";
import {
  ScalarDifferentiationPanel,
  ScalarIntegrationPanel,
} from "./ScalarCalculusPanels";
import {
  DEFAULT_DYNAMIC_SYSTEM_SETTINGS,
  DEFAULT_ODE_SOLVER_SCALAR,
  ODE_IC_COLORS,
  resolveRealFunctionOde,
  resolveVectorFieldDynamicalSystem,
  DEFAULT_SCALAR_ODE_SETTINGS,
  type EquilibriumAnalysis,
  type OdeIntegrationResult,
} from "lib/graphing/odeEngine";
import {
  DEFAULT_DISCRETE_ATTRACTOR,
  DEFAULT_DISCRETE_BASINS,
  DEFAULT_DISCRETE_MAP_SETTINGS,
  DEFAULT_DISCRETE_PERIODIC,
  DISCRETE_ATTRACTOR_PRESETS_2D,
  type BasinLegendEntry,
  type DiscreteAttractorPreset2D,
  type DiscreteLyapunovResult,
  type DiscreteOrbitResult,
  type PeriodicOrbitAnalysis,
} from "lib/graphing/discreteMapEngine";
import type { DiscreteMapJobStatus } from "lib/graphing/useDiscreteMapJobs";
import {
  OdeEquilibriaSection,
  OdeInitialConditionsSection,
  OdeSolverSection,
} from "./PlotOdeControls";
import {
  clampOdeOrder,
  formatDerivativeLabel,
  type HigherOrderOdeIntegrationResult,
  type ParsedHigherOrderOde,
} from "lib/graphing/higherOrderOdeEngine";
import { HigherOrderOdeControlsBody } from "./PlotHigherOrderOdeControls";
import {
  DiscreteMapAnimationBar,
  DiscreteMapBasinLegend,
  DiscreteMapInitialConditionsSection,
  DiscreteMapPeriodicSection,
} from "./PlotDiscreteMapControls";
import type {
  AngleUnit,
  BivariateGradientFieldConfig,
  BivariateInspectionPoint,
  DerivativeResult,
  DiscreteMapAttractorMode,
  DiscreteMapItem,
  ExtremumItem,
  ExtremumPoint,
  HigherOrderOdeInitialCondition,
  HigherOrderOdeItem,
  InflectionItem,
  InflectionPoint,
  IntegralItem,
  IntegralResult,
  IntersectionItem,
  IntersectionPoint,
  OdeInitialCondition,
  OdeSolverConfig,
  PolarVisualizationItem,
  RealFunctionItem,
  RealFunctionOdeConfig,
  RootItem,
  RootPoint,
  StreamlineDirection,
  TangentItem,
  UnivariateCalculusOperatorItem,
  Vector2DItem,
  VectorFieldCurlConfig,
  VectorFieldDivergenceConfig,
  VectorFieldDynamicalSystemConfig,
  VectorFieldMode,
  VectorFieldScalarOverlayConfig,
  VisualizationItem,
} from "lib/graphing/types";
import type { CompiledUnivariateOperator } from "lib/graphing/univariateCalculus";
import {
  resolveVectorSystem,
  vectorMagnitude,
  type ResolvedVectorSystem,
} from "lib/graphing/vector2dEngine";
import { UnivariateOperatorControls } from "./UnivariateOperatorControls";
import { Vector2DControls } from "./Vector2DControls";
import {
  splitImplicitEquation,
  type NonlinearSystemResult,
} from "lib/graphing/nonlinearSystemEngine";
import { NonlinearSystemControls } from "./NonlinearSystemControls";
import {
  extractParametersFromExpression,
  extractParametersFromExpressions,
  type ParameterStoreController,
} from "lib/mathEditor/mathParameters";
import { replaceLatexGreekCommands } from "lib/mathEditor/mathCatalog";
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
  | "function"
  | "polar"
  | "parametric"
  | "contour"
  | "quiver"
  | "heatmap"
  | "discreteMap"
  | "higherOrderOde"
  | "vector"
  | "nonlinearSystem";

export interface Plot2dAddOptions {
  /** When adding a function y(x), interpret the expression as a differential equation y'(x) = f(x, y). */
  isOde?: boolean;
}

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
  isConstant?: boolean;
  constantValue?: number;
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
  onAddItem: (kind: Plot2dAddKind, options?: Plot2dAddOptions) => void;
  onUpdateItem: (id: string, patch: Record<string, unknown>) => void;
  onRemoveItem: (id: string) => void;
  onMoveItem?: (id: string, direction: "up" | "down") => void;
  onAddTangent?: (functionId: string) => void;
  onAddIntegral?: (functionId: string) => void;
  realCalculus?: RealFunctionCalculusProps;
  visibleHeatmapIds?: string[];
  supportsHeatmap?: boolean;
  supportsColormapRamps?: boolean;
  legendById?: Map<string, CodomainLegendMeta>;
  params?: ParameterStoreController;
  inspectionResults?: Map<string, BivariateDiffResult>;
  vectorFieldInspectionResults?: Map<string, VectorFieldInspectResult>;
  selectedInspectionPoint?: { functionId: string; pointId: string } | null;
  onSelectInspectionPoint?: (
    target: { functionId: string; pointId: string } | null,
  ) => void;
  onAddInspectionPoint?: (functionId: string) => void;
  onUpdateInspectionPoint?: (
    functionId: string,
    pointId: string,
    patch: Partial<BivariateInspectionPoint>,
  ) => void;
  onRemoveInspectionPoint?: (functionId: string, pointId: string) => void;
  criticalPoints?: Map<string, CriticalPoint3D[]>;
  hoveredCriticalPoint?: HoveredCriticalPoint | null;
  onHoverCriticalPoint?: (cp: HoveredCriticalPoint | null) => void;
  odeResults?: Map<string, OdeIntegrationResult>;
  odeEquilibria?: Map<string, EquilibriumAnalysis[]>;
  selectedOdeIC?: { itemId: string; icId: string } | null;
  onSelectOdeIC?: (target: { itemId: string; icId: string } | null) => void;
  onAddOdeIC?: (itemId: string) => void;
  onUpdateOdeIC?: (
    itemId: string,
    icId: string,
    patch: Partial<OdeInitialCondition>,
  ) => void;
  onRemoveOdeIC?: (itemId: string, icId: string) => void;
  selectedEquilibrium?: { itemId: string; eqIndex: number } | null;
  onSelectEquilibrium?: (
    target: { itemId: string; eqIndex: number } | null,
  ) => void;
  discreteMapOrbits?: Map<string, DiscreteOrbitResult>;
  discreteMapLyapunovs?: Map<string, DiscreteLyapunovResult>;
  discreteMapPeriodic?: Map<string, PeriodicOrbitAnalysis[]>;
  discreteMapBasinLegends?: Map<string, BasinLegendEntry[]>;
  discreteMapBasinStatus?: Map<string, DiscreteMapJobStatus>;
  onApplyDiscretePreset?: (
    itemId: string,
    preset: DiscreteAttractorPreset2D,
  ) => void;
  discreteMapAnimations?: Map<string, { playing: boolean; step: number }>;
  onToggleDiscreteAnimation?: (itemId: string) => void;
  onStepDiscreteAnimation?: (itemId: string) => void;
  onResetDiscreteAnimation?: (itemId: string) => void;
  onScrubDiscreteAnimation?: (itemId: string, step: number) => void;
  selectedPeriodicOrbit?: { itemId: string; orbitId: string } | null;
  onSelectPeriodicOrbit?: (
    target: { itemId: string; orbitId: string } | null,
  ) => void;
  higherOrderOdeParsed?: Map<string, ParsedHigherOrderOde>;
  higherOrderOdeResults?: Map<string, HigherOrderOdeIntegrationResult>;
  onAddHigherOrderOdeIC?: (itemId: string) => void;
  onUpdateHigherOrderOdeIC?: (
    itemId: string,
    icId: string,
    patch: Partial<HigherOrderOdeInitialCondition>,
  ) => void;
  onRemoveHigherOrderOdeIC?: (itemId: string, icId: string) => void;
  integrationResults?: Map<string, BivariateIntegrationResult>;
  selectedIntegrationHandle?: BivariateIntegrationHandle | null;
  onSelectIntegrationHandle?: (
    handle: BivariateIntegrationHandle | null,
  ) => void;
  getDefaultIntegrationBounds?: () => BivariateIntegrationBounds;
  vectorSystem?: ResolvedVectorSystem;
  nonlinearResults?: Map<string, NonlinearSystemResult>;
  onResolveNonlinearSystem?: (systemId: string) => void;
  nonlinearParamValues?: Record<string, number>;
}

export interface RealFunctionCalculusProps {
  allRealFunctions: RealFunctionItem[];
  tangents: TangentItem[];
  tangentResults: Map<string, DerivativeResult>;
  onUpdateTangent: (id: string, patch: Partial<TangentItem>) => void;
  onRemoveTangent: (id: string) => void;
  integrals: IntegralItem[];
  integralResults: Map<string, IntegralResult>;
  onUpdateIntegral: (id: string, patch: Partial<IntegralItem>) => void;
  onRemoveIntegral: (id: string) => void;
  extremaItems: ExtremumItem[];
  inflectionItems: InflectionItem[];
  rootItems: RootItem[];
  intersectionItems: IntersectionItem[];
  extremaResults: Map<string, ExtremumPoint[]>;
  inflectionResults: Map<string, InflectionPoint[]>;
  rootResults: Map<string, RootPoint[]>;
  intersectionResults: Map<string, IntersectionPoint[]>;
  onToggleExtremum: (functionId: string) => void;
  onToggleInflection: (functionId: string) => void;
  onToggleRoot: (functionId: string) => void;
  onAddIntersection: (functionIdA: string, functionIdB: string) => void;
  onUpdateExtremum: (id: string, patch: Partial<ExtremumItem>) => void;
  onRemoveExtremum: (id: string) => void;
  onUpdateInflection: (id: string, patch: Partial<InflectionItem>) => void;
  onRemoveInflection: (id: string) => void;
  onUpdateRoot: (id: string, patch: Partial<RootItem>) => void;
  onRemoveRoot: (id: string) => void;
  onUpdateIntersection: (id: string, patch: Partial<IntersectionItem>) => void;
  onRemoveIntersection: (id: string) => void;
  operatorResults?: Map<string, CompiledUnivariateOperator>;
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
        onChange={(e) =>
          onChange(
            replaceLatexGreekCommands(e.target.value, { onlyDelimited: true }),
          )
        }
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (!text || !text.includes("\\")) return;
          const converted = replaceLatexGreekCommands(text);
          if (converted === text) return;
          e.preventDefault();
          const el = e.currentTarget;
          const start = el.selectionStart ?? value.length;
          const end = el.selectionEnd ?? value.length;
          onChange(value.slice(0, start) + converted + value.slice(end));
        }}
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

function RowParameterSliders({
  paramNames,
  params,
  indented = false,
}: {
  paramNames: string[];
  params?: ParameterStoreController;
  indented?: boolean;
}) {
  if (!params || paramNames.length === 0) return null;
  return (
    <div className={indented ? "pl-6" : undefined}>
      <InlineParameterSliders paramNames={paramNames} params={params} />
    </div>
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
    </div>
  );
}

function RealFunctionCalculusControls({
  item,
  calc,
  onAddTangent,
  onAddIntegral,
  onUpdateOperators,
}: {
  item: Extract<Plot2dExprItem, { kind: "function" }>;
  calc: RealFunctionCalculusProps;
  onAddTangent?: (functionId: string) => void;
  onAddIntegral?: (functionId: string) => void;
  onUpdateOperators: (next: UnivariateCalculusOperatorItem[]) => void;
}) {
  const fnTangents = calc.tangents.filter((t) => t.functionId === item.id);
  const fnIntegrals = calc.integrals.filter((i) => i.functionId === item.id);

  return (
    <div className="flex flex-col gap-2.5 pl-6 pt-1.5 border-t border-text/10 dark:border-white/10">
      <UnivariateOperatorControls
        item={item}
        operatorResults={calc.operatorResults}
        onUpdateOperators={onUpdateOperators}
      />

      {/* Tangents & Derivatives */}
      <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-wider text-text/55">
            Tangents &amp; Derivatives ({fnTangents.length})
          </span>
          {onAddTangent && (
            <button
              type="button"
              onClick={() => onAddTangent(item.id)}
              className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer"
            >
              + Add
            </button>
          )}
        </div>

        {fnTangents.length === 0 ? (
          <p className="text-[10.5px] text-text/50">
            Click + Add or use Tangent mode on this curve.
          </p>
        ) : (
          <div className="divide-y divide-text/10 dark:divide-white/10 rounded-sm border border-text/12 dark:border-white/12 px-2">
            {fnTangents.map((tan) => {
              const deriv = calc.tangentResults.get(tan.id);
              return (
                <div key={tan.id} className="py-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.enabled}
                        onChange={(e) =>
                          calc.onUpdateTangent(tan.id, {
                            enabled: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>x = {formatValue(tan.x, 3)}</span>
                    </label>
                    <PlotRemoveButton
                      onClick={() => calc.onRemoveTangent(tan.id)}
                      label="Remove tangent"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="w-24 shrink-0">
                      <PlotNumField
                        label="x ="
                        inline
                        value={tan.x}
                        step={0.1}
                        onChange={(x) => calc.onUpdateTangent(tan.id, { x })}
                      />
                    </div>
                    <div className="min-w-0 text-right font-mono text-[10.5px] tabular-nums text-text/80">
                      {deriv?.y !== null && deriv?.y !== undefined ? (
                        <span>y={formatValue(deriv.y, 3)}</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          y undef
                        </span>
                      )}
                      <span className="mx-1 text-text/30">·</span>
                      {deriv?.differentiable && deriv.slope !== null ? (
                        <span className="font-semibold text-text">
                          {item.name}′={formatValue(deriv.slope, 4)}
                        </span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          {deriv?.reason ?? "Derivative undefined"}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] tabular-nums">
                    <span className="text-text/75">
                      {deriv?.secondDifferentiable &&
                      deriv.secondDerivative !== null ? (
                        <>
                          {item.name}″={formatValue(deriv.secondDerivative, 4)}
                        </>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          {deriv?.secondReason ?? `${item.name}″ undef`}
                        </span>
                      )}
                    </span>
                    {deriv?.concavity === "convex" && (
                      <span className="font-sans text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        Convex (concave up)
                      </span>
                    )}
                    {deriv?.concavity === "concave" && (
                      <span className="font-sans text-[10px] font-medium text-sky-600 dark:text-sky-400">
                        Concave (concave down)
                      </span>
                    )}
                    {deriv?.concavity === "inconclusive" && (
                      <span className="font-sans text-[10px] font-medium text-amber-600 dark:text-amber-400">
                        Inconclusive ({item.name}″ = 0)
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-text/75">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.showLine}
                        onChange={(e) =>
                          calc.onUpdateTangent(tan.id, {
                            showLine: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>Line</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.showCoords}
                        onChange={(e) =>
                          calc.onUpdateTangent(tan.id, {
                            showCoords: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>Coords</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.showDerivative}
                        onChange={(e) =>
                          calc.onUpdateTangent(tan.id, {
                            showDerivative: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>f′(x)</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Definite Integrals */}
      <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-wider text-text/55">
            Definite Integrals ({fnIntegrals.length})
          </span>
          {onAddIntegral && (
            <button
              type="button"
              onClick={() => onAddIntegral(item.id)}
              className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer"
            >
              + Add
            </button>
          )}
        </div>

        {fnIntegrals.length === 0 ? (
          <p className="text-[10.5px] text-text/50">
            Click + Add or use Integral mode on this curve.
          </p>
        ) : (
          <>
            <div className="flex items-center gap-3 text-[10px] text-text/65">
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-xs bg-emerald-600/45 border border-emerald-700/50"
                />
                Positive
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-xs bg-red-600/35 border border-red-700/50"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(-45deg, transparent, transparent 2px, rgba(185,28,28,0.45) 2px, rgba(185,28,28,0.45) 3.5px)",
                  }}
                />
                Negative (hatched)
              </span>
            </div>
            <div className="divide-y divide-text/10 dark:divide-white/10 rounded-sm border border-text/12 dark:border-white/12 px-2">
              {fnIntegrals.map((intItem) => {
                const res = calc.integralResults.get(intItem.id);
                return (
                  <div key={intItem.id} className="py-1.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex min-w-0 items-center gap-1.5 text-xs font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={intItem.enabled}
                          onChange={(e) =>
                            calc.onUpdateIntegral(intItem.id, {
                              enabled: e.target.checked,
                            })
                          }
                          className="accent-secondary"
                        />
                        <div className="min-w-0 overflow-x-auto">
                          <Tex
                            math={`I = \\int_{${formatValue(intItem.a, 2)}}^{${formatValue(intItem.b, 2)}} ${item.name}(x)\\,dx`}
                            errorColor="#dc2626"
                            className="text-xs"
                          />
                        </div>
                      </label>
                      <PlotRemoveButton
                        onClick={() => calc.onRemoveIntegral(intItem.id)}
                        label="Remove integral"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label="a ="
                        inline
                        value={intItem.a}
                        step={0.1}
                        onChange={(a) =>
                          calc.onUpdateIntegral(intItem.id, { a })
                        }
                      />
                      <PlotNumField
                        label="b ="
                        inline
                        value={intItem.b}
                        step={0.1}
                        onChange={(b) =>
                          calc.onUpdateIntegral(intItem.id, { b })
                        }
                      />
                    </div>
                    {res?.valid ? (
                      <div className="grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                        <div>
                          <span className="text-[10px] text-text/60 block">
                            Signed integral
                          </span>
                          <span className="font-mono font-semibold">
                            {formatValue(res.signed ?? 0, 5)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-text/60 block">
                            Geometric area
                          </span>
                          <span className="font-mono font-semibold">
                            {formatValue(res.area ?? 0, 5)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[10.5px] text-amber-600 dark:text-amber-400">
                        {res?.warning ?? "Interval cannot be integrated"}
                      </p>
                    )}
                    <div className="flex gap-3 text-[10.5px] text-text/75">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={intItem.showSigned}
                          onChange={(e) =>
                            calc.onUpdateIntegral(intItem.id, {
                              showSigned: e.target.checked,
                            })
                          }
                          className="accent-secondary"
                        />
                        <span>Label I</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={intItem.showArea}
                          onChange={(e) =>
                            calc.onUpdateIntegral(intItem.id, {
                              showArea: e.target.checked,
                            })
                          }
                          className="accent-secondary"
                        />
                        <span>Label area</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Critical Points */}
      <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
        {(() => {
          const extItem = calc.extremaItems.find(
            (e) => e.functionId === item.id,
          );
          const infItem = calc.inflectionItems.find(
            (f) => f.functionId === item.id,
          );
          const rootItem = calc.rootItems.find((r) => r.functionId === item.id);
          const fnIntersections = calc.intersectionItems.filter(
            (x) => x.functionIdA === item.id || x.functionIdB === item.id,
          );
          const extPts = extItem?.enabled
            ? (calc.extremaResults.get(extItem.id) ?? [])
            : [];
          const infPts = infItem?.enabled
            ? (calc.inflectionResults.get(infItem.id) ?? [])
            : [];
          const rPts = rootItem?.enabled
            ? (calc.rootResults.get(rootItem.id) ?? [])
            : [];
          const existingOtherIds = new Set(
            fnIntersections.map((x) =>
              x.functionIdA === item.id ? x.functionIdB : x.functionIdA,
            ),
          );
          const availableOtherFns = calc.allRealFunctions.filter(
            (f) => f.id !== item.id && !existingOtherIds.has(f.id),
          );
          return (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider text-text/55">
                  Critical Points
                </span>
                {availableOtherFns.length > 0 && (
                  <select
                    aria-label={`Add intersection for ${item.name}`}
                    value=""
                    onChange={(e) => {
                      const otherId = e.target.value;
                      if (otherId) calc.onAddIntersection(item.id, otherId);
                    }}
                    className="rounded-sm border border-text/20 dark:border-white/20 bg-transparent px-1.5 py-0.5 text-[10px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <option value="">+ Intersect with…</option>
                    {availableOtherFns.map((f) => (
                      <option key={f.id} value={f.id}>
                        {item.name} ∩ {f.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {/* Stationary points & extrema */}
                <div className="rounded-sm border border-text/12 dark:border-white/12 px-2 py-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(extItem?.enabled)}
                        onChange={() => calc.onToggleExtremum(item.id)}
                        className="accent-secondary"
                      />
                      <span>
                        Stationary / Extrema
                        {extItem?.enabled ? ` (${extPts.length})` : ""}
                      </span>
                    </label>
                    {extItem && (
                      <div className="flex items-center gap-1.5">
                        <label className="flex items-center gap-1 text-[10.5px] text-text/70 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={extItem.showCoords}
                            onChange={(e) =>
                              calc.onUpdateExtremum(extItem.id, {
                                showCoords: e.target.checked,
                              })
                            }
                            className="accent-secondary"
                          />
                          <span>Labels</span>
                        </label>
                        <PlotRemoveButton
                          onClick={() => calc.onRemoveExtremum(extItem.id)}
                          label="Remove stationary points and extrema"
                        />
                      </div>
                    )}
                  </div>
                  {extItem?.enabled &&
                    (extPts.length === 0 ? (
                      <p className="pl-4 text-[10.5px] text-text/50">
                        None in visible range.
                      </p>
                    ) : (
                      <ul className="space-y-0.5 pl-4 font-mono text-[10.5px] tabular-nums text-text/80 max-h-36 overflow-y-auto">
                        {extPts.map((pt, idx) => (
                          <li
                            key={`${extItem.id}-${idx}`}
                            className="leading-snug"
                          >
                            <span
                              className={
                                pt.kind === "max"
                                  ? "text-amber-600 dark:text-amber-400"
                                  : pt.kind === "min"
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-amber-700 dark:text-amber-300"
                              }
                            >
                              {pt.kind === "max"
                                ? "▲ max"
                                : pt.kind === "min"
                                  ? "▼ min"
                                  : "◇ stationary"}
                            </span>
                            {pt.degenerate ? (
                              <span className="text-[9.5px] text-amber-600 dark:text-amber-400">
                                {" "}
                                (deg.)
                              </span>
                            ) : pt.stationary === false ? (
                              <span className="text-[9.5px] text-text/50">
                                {" "}
                                (corner)
                              </span>
                            ) : null}{" "}
                            ({formatValue(pt.x, 3)}, {formatValue(pt.y, 3)})
                            {pt.stationary && (
                              <span className="block text-[9.5px] text-text/55">
                                {item.name}′=
                                {pt.firstDerivative !== null &&
                                pt.firstDerivative !== undefined
                                  ? formatValue(pt.firstDerivative, 3)
                                  : "undef"}
                                {" · "}
                                {item.name}″=
                                {pt.secondDerivative !== null &&
                                pt.secondDerivative !== undefined
                                  ? formatValue(pt.secondDerivative, 3)
                                  : "undef"}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    ))}
                </div>

                {/* Inflection points */}
                <div className="rounded-sm border border-text/12 dark:border-white/12 px-2 py-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(infItem?.enabled)}
                        onChange={() => calc.onToggleInflection(item.id)}
                        className="accent-secondary"
                      />
                      <span>
                        Inflections
                        {infItem?.enabled ? ` (${infPts.length})` : ""}
                      </span>
                    </label>
                    {infItem && (
                      <div className="flex items-center gap-1.5">
                        <label className="flex items-center gap-1 text-[10.5px] text-text/70 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={infItem.showCoords}
                            onChange={(e) =>
                              calc.onUpdateInflection(infItem.id, {
                                showCoords: e.target.checked,
                              })
                            }
                            className="accent-secondary"
                          />
                          <span>Labels</span>
                        </label>
                        <PlotRemoveButton
                          onClick={() => calc.onRemoveInflection(infItem.id)}
                          label="Remove inflection points"
                        />
                      </div>
                    )}
                  </div>
                  {infItem?.enabled &&
                    (infPts.length === 0 ? (
                      <p className="pl-4 text-[10.5px] text-text/50">
                        None in visible range.
                      </p>
                    ) : (
                      <ul className="space-y-0.5 pl-4 font-mono text-[10.5px] tabular-nums text-text/80 max-h-36 overflow-y-auto">
                        {infPts.map((pt, idx) => (
                          <li
                            key={`${infItem.id}-${idx}`}
                            className="leading-snug"
                          >
                            <span className="text-violet-600 dark:text-violet-400">
                              ✕ inflect
                            </span>{" "}
                            ({formatValue(pt.x, 3)}, {formatValue(pt.y, 3)})
                            <span className="block text-[9.5px] text-text/55">
                              {pt.transition === "concave-to-convex"
                                ? "− → +"
                                : "+ → −"}
                              {" · "}
                              {item.name}′=
                              {pt.firstDerivative !== null
                                ? formatValue(pt.firstDerivative, 3)
                                : "undef"}
                              {" · "}
                              {pt.secondDerivativeDefined &&
                              pt.secondDerivative !== null ? (
                                <>
                                  {item.name}″=
                                  {formatValue(pt.secondDerivative, 3)}
                                </>
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400">
                                  {item.name}″ undef
                                </span>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ))}
                </div>

                {/* Roots */}
                <div className="rounded-sm border border-text/12 dark:border-white/12 px-2 py-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(rootItem?.enabled)}
                        onChange={() => calc.onToggleRoot(item.id)}
                        className="accent-secondary"
                      />
                      <span>
                        Roots{rootItem?.enabled ? ` (${rPts.length})` : ""}
                      </span>
                    </label>
                    {rootItem && (
                      <div className="flex items-center gap-1.5">
                        <label className="flex items-center gap-1 text-[10.5px] text-text/70 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rootItem.showCoords}
                            onChange={(e) =>
                              calc.onUpdateRoot(rootItem.id, {
                                showCoords: e.target.checked,
                              })
                            }
                            className="accent-secondary"
                          />
                          <span>Labels</span>
                        </label>
                        <PlotRemoveButton
                          onClick={() => calc.onRemoveRoot(rootItem.id)}
                          label="Remove roots"
                        />
                      </div>
                    )}
                  </div>
                  {rootItem?.enabled &&
                    (rPts.length === 0 ? (
                      <p className="pl-4 text-[10.5px] text-text/50">
                        None in visible range.
                      </p>
                    ) : (
                      <ul className="flex flex-wrap gap-x-2.5 gap-y-0.5 pl-4 font-mono text-[10.5px] tabular-nums text-text/80 max-h-28 overflow-y-auto">
                        {rPts.map((pt, idx) => (
                          <li key={`${rootItem.id}-${idx}`}>
                            ({formatValue(pt.x, 3)}, 0)
                          </li>
                        ))}
                      </ul>
                    ))}
                </div>

                {/* Intersections involving this curve */}
                {fnIntersections.map((xItem) => {
                  const otherId =
                    xItem.functionIdA === item.id
                      ? xItem.functionIdB
                      : xItem.functionIdA;
                  const otherFn = calc.allRealFunctions.find(
                    (f) => f.id === otherId,
                  );
                  const pts = xItem.enabled
                    ? (calc.intersectionResults.get(xItem.id) ?? [])
                    : [];
                  return (
                    <div
                      key={xItem.id}
                      className="rounded-sm border border-text/12 dark:border-white/12 px-2 py-1.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={xItem.enabled}
                            onChange={(e) =>
                              calc.onUpdateIntersection(xItem.id, {
                                enabled: e.target.checked,
                              })
                            }
                            className="accent-secondary"
                          />
                          <span>
                            {item.name} ∩ {otherFn?.name ?? "g"}
                            {xItem.enabled ? ` (${pts.length})` : ""}
                          </span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <label className="flex items-center gap-1 text-[10.5px] text-text/70 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={xItem.showCoords}
                              onChange={(e) =>
                                calc.onUpdateIntersection(xItem.id, {
                                  showCoords: e.target.checked,
                                })
                              }
                              className="accent-secondary"
                            />
                            <span>Labels</span>
                          </label>
                          <PlotRemoveButton
                            onClick={() => calc.onRemoveIntersection(xItem.id)}
                            label="Remove intersection"
                          />
                        </div>
                      </div>
                      {xItem.enabled &&
                        (pts.length === 0 ? (
                          <p className="pl-4 text-[10.5px] text-text/50">
                            None in visible range.
                          </p>
                        ) : (
                          <ul className="space-y-0.5 pl-4 font-mono text-[10.5px] tabular-nums text-text/80 max-h-28 overflow-y-auto">
                            {pts.map((pt, idx) => (
                              <li key={`${xItem.id}-${idx}`}>
                                ({formatValue(pt.x, 3)}, {formatValue(pt.y, 3)})
                              </li>
                            ))}
                          </ul>
                        ))}
                    </div>
                  );
                })}
              </div>
            </>
          );
        })()}
      </div>
    </div>
  );
}

function SingleCurveRow({
  item,
  compiled,
  scalarCompiled,
  angleUnit,
  angleStep,
  actions,
  onAddTangent,
  onAddIntegral,
  realCalculus,
  odeResults,
  selectedOdeIC,
  onSelectOdeIC,
  onAddOdeIC,
  onUpdateOdeIC,
  onRemoveOdeIC,
}: {
  item: Extract<Plot2dExprItem, { kind: "function" | "polar" }>;
  compiled?: CompiledExprEntry;
  scalarCompiled?: CompiledExprEntry;
  angleUnit: AngleUnit;
  angleStep: number;
  actions: SharedRowActions;
  onAddTangent?: (functionId: string) => void;
  onAddIntegral?: (functionId: string) => void;
  realCalculus?: RealFunctionCalculusProps;
  odeResults?: Map<string, OdeIntegrationResult>;
  selectedOdeIC?: { itemId: string; icId: string } | null;
  onSelectOdeIC?: (target: { itemId: string; icId: string } | null) => void;
  onAddOdeIC?: (itemId: string) => void;
  onUpdateOdeIC?: (
    itemId: string,
    icId: string,
    patch: Partial<OdeInitialCondition>,
  ) => void;
  onRemoveOdeIC?: (itemId: string, icId: string) => void;
}) {
  const isPolar = item.kind === "polar";
  const isOde = !isPolar && Boolean(item.ode?.enabled);
  const effectiveCompiled = isOde ? scalarCompiled : compiled;
  const odeConfig: RealFunctionOdeConfig | null = !isPolar
    ? resolveRealFunctionOde(item.ode)
    : null;
  const argLabel = isPolar ? "θ" : "x";
  const rowParams = actions.params
    ? extractParametersFromExpression(
        item.expression,
        isPolar ? "polar2d" : isOde ? "scalar2d" : "real2d",
      )
    : [];
  const showTex =
    actions.inputMode === "raw" && Boolean(effectiveCompiled?.tex);
  const showQuickActions = !isOde && Boolean(onAddTangent || onAddIntegral);

  let calcBadgeCount = 0;
  if (!isPolar && !isOde && realCalculus) {
    calcBadgeCount += realCalculus.tangents.filter(
      (t) => t.functionId === item.id,
    ).length;
    calcBadgeCount += realCalculus.integrals.filter(
      (i) => i.functionId === item.id,
    ).length;
    calcBadgeCount += realCalculus.extremaItems.filter(
      (e) => e.functionId === item.id && e.enabled,
    ).length;
    calcBadgeCount += realCalculus.inflectionItems.filter(
      (f) => f.functionId === item.id && f.enabled,
    ).length;
    calcBadgeCount += realCalculus.rootItems.filter(
      (r) => r.functionId === item.id && r.enabled,
    ).length;
    calcBadgeCount += realCalculus.intersectionItems.filter(
      (x) =>
        (x.functionIdA === item.id || x.functionIdB === item.id) && x.enabled,
    ).length;
    calcBadgeCount += item.operators?.length ?? 0;
  }

  const updateOde = (patch: Partial<RealFunctionOdeConfig>) => {
    if (!odeConfig) return;
    actions.onUpdate({ ode: { ...odeConfig, ...patch } });
  };

  const handleModeChange = (nextMode: "explicit" | "ode") => {
    if (!odeConfig) return;
    const enableOde = nextMode === "ode";
    if (enableOde === isOde) return;
    if (enableOde) {
      const hasIcs = odeConfig.initialConditions.length > 0;
      const defaultIcId = `ic-${item.id}-1`;
      const initialConditions = hasIcs
        ? odeConfig.initialConditions
        : [
            {
              id: defaultIcId,
              label: "C₁",
              x: 0,
              y: 1,
              color: ODE_IC_COLORS[0],
              visible: true,
            },
          ];
      actions.onUpdate({
        ode: { ...odeConfig, enabled: true, initialConditions },
      });
      if (!hasIcs) {
        onSelectOdeIC?.({ itemId: item.id, icId: defaultIcId });
      }
      if (!actions.open) {
        actions.onToggleExpanded();
      }
    } else {
      actions.onUpdate({ ode: { ...odeConfig, enabled: false } });
    }
  };

  return (
    <ExpressionRowShell
      name={item.name}
      color={item.color}
      visible={item.visible}
      title={isOde ? `${item.name}′(x)` : `${item.name}(${argLabel})`}
      titleSuffix={
        isOde ? (
          <span className="text-[10.5px] text-text/50">ODE</span>
        ) : undefined
      }
      monoTitle={true}
      expand={
        isPolar
          ? { closedLabel: "Range", openLabel: "Done" }
          : isOde
            ? {
                closedLabel:
                  odeConfig && odeConfig.initialConditions.length > 0
                    ? `ODE (${odeConfig.initialConditions.length})`
                    : "ODE",
                openLabel: "Done",
              }
            : realCalculus
              ? {
                  closedLabel:
                    calcBadgeCount > 0
                      ? `Calculus (${calcBadgeCount})`
                      : "Calculus",
                  openLabel: "Done",
                }
              : { closedLabel: "Options", openLabel: "Done" }
      }
      actions={actions}
      error={effectiveCompiled?.error}
    >
      <LabeledExpressionRow
        prefix={isOde ? "y'=" : "="}
        prefixClassName={
          isOde
            ? "w-6 shrink-0 font-mono text-[10.5px] text-text/70"
            : "shrink-0 font-mono text-[11px] text-text/60"
        }
        indented={true}
        mode={actions.inputMode}
        ariaLabel={
          isOde
            ? `Differential equation dy/dx = f(x,y) for ${item.name}`
            : `${item.name}(${argLabel}) expression`
        }
        keyboardLabel={
          isOde ? `${item.name} dy/dx` : `${item.name}(${argLabel})`
        }
        value={item.expression}
        onChange={(expression) => actions.onUpdate({ expression })}
        placeholder={
          isPolar
            ? "e.g. a*cos(3*theta)"
            : isOde
              ? "e.g. x - y"
              : "e.g. a*sin(x)"
        }
        hasError={Boolean(effectiveCompiled?.error)}
      />

      <RowParameterSliders
        paramNames={rowParams}
        params={actions.params}
        indented={true}
      />

      {!effectiveCompiled?.error &&
        isOde &&
        effectiveCompiled?.tex &&
        !actions.open && (
          <TexPreview math={`\\frac{dy}{dx} = ${effectiveCompiled.tex}`} />
        )}

      {!effectiveCompiled?.error && (showTex || showQuickActions) && (
        <div className="flex items-center justify-between gap-2 pl-6 text-xs text-text/80">
          {showTex && effectiveCompiled?.tex ? (
            <div className="min-w-0 overflow-x-auto text-[11px] text-text/75">
              <Tex
                math={
                  isOde
                    ? `\\frac{dy}{dx} = ${effectiveCompiled.tex}`
                    : effectiveCompiled.tex
                }
                errorColor="#dc2626"
              />
            </div>
          ) : (
            <span />
          )}
          {showQuickActions && (
            <div className="flex items-center gap-2 shrink-0">
              {onAddTangent && (
                <button
                  type="button"
                  onClick={() => {
                    onAddTangent(item.id);
                    if (!isPolar && realCalculus && !actions.open) {
                      actions.onToggleExpanded();
                    }
                  }}
                  className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline whitespace-nowrap cursor-pointer"
                >
                  + Tangent
                </button>
              )}
              {onAddIntegral && (
                <button
                  type="button"
                  onClick={() => {
                    onAddIntegral(item.id);
                    if (!isPolar && realCalculus && !actions.open) {
                      actions.onToggleExpanded();
                    }
                  }}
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

      {!isPolar && item.kind === "function" && odeConfig && actions.open && (
        <div className="flex items-center justify-between gap-2 pl-6 pt-0.5">
          <span className="text-[10.5px] font-medium text-text/55">Mode</span>
          <PlotSegmented<"explicit" | "ode">
            size="xs"
            fullWidth={false}
            ariaLabel={`Function mode for ${item.name}`}
            value={isOde ? "ode" : "explicit"}
            onChange={handleModeChange}
            options={[
              {
                value: "explicit",
                label: "y(x)",
                title: "Explicit function y = f(x)",
              },
              {
                value: "ode",
                label: "y′(x) ODE",
                title: "First-order differential equation y′(x) = f(x, y)",
              },
            ]}
          />
        </div>
      )}

      {!isPolar &&
        item.kind === "function" &&
        isOde &&
        odeConfig &&
        actions.open && (
          <div className="flex flex-col gap-2 pl-6">
            <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
              <div className="flex items-center justify-between gap-2">
                <CheckboxControl
                  label="Slope field"
                  checked={odeConfig.showSlopeField}
                  onChange={(showSlopeField) => updateOde({ showSlopeField })}
                />
                {odeConfig.showSlopeField && (
                  <PlotColorSwatch
                    color={odeConfig.slopeColor}
                    label={`Slope field color for ${item.name}`}
                    onChange={(slopeColor) => updateOde({ slopeColor })}
                  />
                )}
              </div>
              {odeConfig.showSlopeField && (
                <div className="flex flex-col gap-1.5 pl-5">
                  <SliderControl
                    label="Density"
                    valueText={`${Math.round(odeConfig.slopeDensity)}`}
                    min={8}
                    max={34}
                    step={1}
                    value={odeConfig.slopeDensity}
                    defaultValue={DEFAULT_SCALAR_ODE_SETTINGS.slopeDensity}
                    onChange={(slopeDensity) => updateOde({ slopeDensity })}
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <SliderControl
                      label="Length"
                      valueText={`${Math.round(odeConfig.slopeLength * 100)}%`}
                      min={0.3}
                      max={1}
                      step={0.05}
                      value={odeConfig.slopeLength}
                      defaultValue={DEFAULT_SCALAR_ODE_SETTINGS.slopeLength}
                      onChange={(slopeLength) => updateOde({ slopeLength })}
                    />
                    <SliderControl
                      label="Width"
                      valueText={`${odeConfig.slopeLineWidth.toFixed(1)}px`}
                      min={0.6}
                      max={3}
                      step={0.1}
                      value={odeConfig.slopeLineWidth}
                      defaultValue={DEFAULT_SCALAR_ODE_SETTINGS.slopeLineWidth}
                      onChange={(slopeLineWidth) =>
                        updateOde({ slopeLineWidth })
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <CheckboxControl
                label="Solution curves"
                checked={odeConfig.showSolutions}
                onChange={(showSolutions) => updateOde({ showSolutions })}
              />
              {odeConfig.showSolutions && (
                <div className="pl-5">
                  <SliderControl
                    label="Curve width"
                    valueText={`${odeConfig.solutionLineWidth.toFixed(1)}px`}
                    min={1}
                    max={4.5}
                    step={0.1}
                    value={odeConfig.solutionLineWidth}
                    defaultValue={DEFAULT_SCALAR_ODE_SETTINGS.solutionLineWidth}
                    onChange={(solutionLineWidth) =>
                      updateOde({ solutionLineWidth })
                    }
                  />
                </div>
              )}
            </div>

            <OdeInitialConditionsSection
              itemId={item.id}
              initialConditions={odeConfig.initialConditions}
              defaultDirection={odeConfig.solver.direction}
              coordLabels={["x₀", "y₀"]}
              results={odeResults}
              selectedIC={selectedOdeIC}
              onSelectIC={onSelectOdeIC}
              onAddIC={onAddOdeIC}
              onUpdateIC={onUpdateOdeIC}
              onRemoveIC={onRemoveOdeIC}
            />

            <OdeSolverSection
              solver={odeConfig.solver}
              isScalar={true}
              onChange={(patch) =>
                updateOde({ solver: { ...odeConfig.solver, ...patch } })
              }
            />
          </div>
        )}

      {!isPolar &&
        !isOde &&
        item.kind === "function" &&
        realCalculus &&
        actions.open && (
          <RealFunctionCalculusControls
            item={item}
            calc={realCalculus}
            onAddTangent={onAddTangent}
            onAddIntegral={onAddIntegral}
            onUpdateOperators={(operators) => actions.onUpdate({ operators })}
          />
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
    >
      {!compiled?.error &&
        !actions.open &&
        compiled?.xTex &&
        compiled?.yTex && (
          <TexPreview math={`(${compiled.xTex},\\; ${compiled.yTex})`} />
        )}

      {!actions.open && (
        <RowParameterSliders
          paramNames={rowParams}
          params={actions.params}
          indented={true}
        />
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
          <RowParameterSliders paramNames={rowParams} params={actions.params} />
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

interface VectorFieldControlsProps {
  name: string;
  mode: VectorFieldMode;
  density: number;
  scale: number;
  normalize: boolean;
  headSize: number;
  colorByMagnitude: boolean;
  rampId: RampId;
  color?: string;
  showUniformColorPicker?: boolean;
  streamDensity: number;
  streamMaxLength: number;
  streamStepSize: number;
  streamDirection: StreamlineDirection;
  streamShowArrows: boolean;
  streamArrowSize: number;
  streamArrowSpacing: number;
  streamLineWidth: number;
  streamColorByMagnitude: boolean;
  supportsColormapRamps: boolean;
  onChange: (patch: Partial<BivariateGradientFieldConfig>) => void;
}

function VectorFieldControls({
  name,
  mode,
  density,
  scale,
  normalize,
  headSize,
  colorByMagnitude,
  rampId,
  color,
  showUniformColorPicker = false,
  streamDensity,
  streamMaxLength,
  streamStepSize,
  streamDirection,
  streamShowArrows,
  streamArrowSize,
  streamArrowSpacing,
  streamLineWidth,
  streamColorByMagnitude,
  supportsColormapRamps,
  onChange,
}: VectorFieldControlsProps) {
  const isStream = mode === "streamlines";
  const activeColorByMag = isStream ? streamColorByMagnitude : colorByMagnitude;

  return (
    <div className="flex flex-col gap-2">
      <PlotSegmented<VectorFieldMode>
        size="xs"
        ariaLabel={`Visualization mode for ${name}`}
        value={mode}
        onChange={(nextMode) => onChange({ mode: nextMode })}
        options={[
          { value: "quiver", label: "Quiver" },
          { value: "streamlines", label: "Streamlines" },
        ]}
      />

      {!isStream ? (
        <>
          <CheckboxControl
            label="Normalize vector lengths"
            checked={normalize}
            onChange={(checked) => onChange({ normalize: checked })}
          />
          <div className="grid grid-cols-2 gap-2">
            <SliderControl
              label="Density"
              valueText={`${density}`}
              min={4}
              max={32}
              step={1}
              value={density}
              defaultValue={DEFAULT_QUIVER_SETTINGS.density}
              onChange={(nextDensity) => onChange({ density: nextDensity })}
            />
            <SliderControl
              label="Arrow length"
              valueText={`${scale.toFixed(2)}×`}
              min={0.3}
              max={1.8}
              step={0.05}
              value={scale}
              defaultValue={DEFAULT_QUIVER_SETTINGS.scale}
              onChange={(nextScale) => onChange({ scale: nextScale })}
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
            onChange={(nextHeadSize) => onChange({ headSize: nextHeadSize })}
          />
          <CheckboxControl
            label="Color arrows by magnitude"
            checked={colorByMagnitude}
            onChange={(checked) => onChange({ colorByMagnitude: checked })}
          />
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-[10.5px] text-text/65">
              Integration direction
            </span>
            <PlotSegmented<StreamlineDirection>
              size="xs"
              ariaLabel={`Streamline integration direction for ${name}`}
              value={streamDirection}
              onChange={(nextDir) => onChange({ streamDirection: nextDir })}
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
                onChange({ streamDensity: nextDensity })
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
              onChange={(nextLen) => onChange({ streamMaxLength: nextLen })}
            />
            <SliderControl
              label="Step size"
              valueText={`${streamStepSize.toFixed(1)} px`}
              min={2}
              max={16}
              step={0.5}
              value={streamStepSize}
              defaultValue={DEFAULT_STREAMLINE_SETTINGS.streamStepSize}
              onChange={(nextStep) => onChange({ streamStepSize: nextStep })}
            />
            <SliderControl
              label="Line width"
              valueText={`${streamLineWidth.toFixed(1)} px`}
              min={0.6}
              max={4.0}
              step={0.1}
              value={streamLineWidth}
              defaultValue={DEFAULT_STREAMLINE_SETTINGS.streamLineWidth}
              onChange={(nextWidth) => onChange({ streamLineWidth: nextWidth })}
            />
          </div>

          <CheckboxControl
            label="Show flow arrowheads"
            checked={streamShowArrows}
            onChange={(checked) => onChange({ streamShowArrows: checked })}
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
                onChange={(nextSize) => onChange({ streamArrowSize: nextSize })}
              />
              <SliderControl
                label="Spacing"
                valueText={`${Math.round(streamArrowSpacing)} px`}
                min={40}
                max={220}
                step={5}
                value={streamArrowSpacing}
                defaultValue={DEFAULT_STREAMLINE_SETTINGS.streamArrowSpacing}
                onChange={(nextSpacing) =>
                  onChange({ streamArrowSpacing: nextSpacing })
                }
              />
            </div>
          )}

          <CheckboxControl
            label="Color streamlines by magnitude"
            checked={streamColorByMagnitude}
            onChange={(checked) =>
              onChange({ streamColorByMagnitude: checked })
            }
          />
        </>
      )}

      {supportsColormapRamps && activeColorByMag ? (
        <RampSelect
          label="Magnitude ramp"
          value={rampId}
          onChange={(nextRampId: RampId) => onChange({ rampId: nextRampId })}
        />
      ) : (
        showUniformColorPicker &&
        color && (
          <div className="flex items-center justify-between text-[11px] text-text/75">
            <span>Field color</span>
            <PlotColorSwatch
              color={color}
              label={`Color for ${name} field`}
              onChange={(nextColor) => onChange({ color: nextColor })}
            />
          </div>
        )
      )}
    </div>
  );
}

function BivariateFunctionRow({
  item,
  compiled,
  legend,
  supportsHeatmap,
  supportsColormapRamps,
  actions,
  inspectionResults,
  selectedInspectionPoint,
  onSelectInspectionPoint,
  onAddInspectionPoint,
  onUpdateInspectionPoint,
  onRemoveInspectionPoint,
  criticalPoints,
  hoveredCriticalPoint,
  onHoverCriticalPoint,
  integrationResult,
  selectedIntegrationHandle,
  onSelectIntegrationHandle,
  defaultIntegrationBounds,
}: {
  item: Extract<Plot2dExprItem, { kind: "contour" }>;
  compiled?: CompiledExprEntry;
  legend?: CodomainLegendMeta;
  supportsHeatmap: boolean;
  supportsColormapRamps: boolean;
  actions: SharedRowActions;
  inspectionResults?: Map<string, BivariateDiffResult>;
  selectedInspectionPoint?: { functionId: string; pointId: string } | null;
  onSelectInspectionPoint?: (
    target: { functionId: string; pointId: string } | null,
  ) => void;
  onAddInspectionPoint?: (functionId: string) => void;
  onUpdateInspectionPoint?: (
    functionId: string,
    pointId: string,
    patch: Partial<BivariateInspectionPoint>,
  ) => void;
  onRemoveInspectionPoint?: (functionId: string, pointId: string) => void;
  criticalPoints?: Map<string, CriticalPoint3D[]>;
  hoveredCriticalPoint?: HoveredCriticalPoint | null;
  onHoverCriticalPoint?: (cp: HoveredCriticalPoint | null) => void;
  integrationResult?: BivariateIntegrationResult;
  selectedIntegrationHandle?: BivariateIntegrationHandle | null;
  onSelectIntegrationHandle?: (
    handle: BivariateIntegrationHandle | null,
  ) => void;
  defaultIntegrationBounds?: BivariateIntegrationBounds;
}) {
  const showContours = item.showContours !== false;
  const showHeatmap = supportsHeatmap && Boolean(item.showHeatmap);
  const heatmapColormap = item.heatmapColormap ?? item.rampId ?? "viridis";
  const heatmapRampId: RampId =
    heatmapColormap === "grayscale"
      ? "greys"
      : (getRampDef(heatmapColormap).id as RampId);
  const heatmapOpacity = item.heatmapOpacity ?? 0.6;
  const useColormap = Boolean(item.useColormap);
  const rampId: RampId = item.rampId ?? heatmapRampId;
  const gf: BivariateGradientFieldConfig = {
    ...DEFAULT_BIVARIATE_GRADIENT_FIELD,
    ...(item.gradientField ?? {}),
  };
  const inspectionPoints = item.inspectionPoints ?? [];

  const rowParams = actions.params
    ? extractParametersFromExpression(item.expression, "scalar2d")
    : [];

  const showRampBar =
    supportsColormapRamps &&
    ((showHeatmap && heatmapRampId) || (showContours && useColormap));
  const previewRampId = showHeatmap ? heatmapRampId : rampId;

  return (
    <ExpressionRowShell
      name={item.name}
      color={item.color}
      visible={item.visible}
      title={`Function f(x,y) ${item.name}`}
      expand={{}}
      actions={actions}
      error={compiled?.error}
    >
      {!compiled?.error && !actions.open && compiled?.tex && (
        <TexPreview math={`f(x,y) = ${compiled.tex}`} />
      )}

      {!actions.open && (
        <RowParameterSliders
          paramNames={rowParams}
          params={actions.params}
          indented={true}
        />
      )}

      {showRampBar && <RampPreviewBar rampId={previewRampId} legend={legend} />}

      {actions.open && (
        <div className="flex flex-col gap-2.5 pl-6">
          <LabeledExpressionRow
            prefix="f="
            mode={actions.inputMode}
            ariaLabel={`Two-variable function f(x,y) for ${item.name}`}
            keyboardLabel={`Function f(x,y) ${item.name}`}
            value={item.expression}
            onChange={(expression) => actions.onUpdate({ expression })}
            hasError={Boolean(compiled?.error)}
          />
          <RowParameterSliders paramNames={rowParams} params={actions.params} />

          {/* Visualization layers */}
          <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
            <span className="text-[10px] uppercase tracking-wider text-text/55">
              Layers
            </span>

            <CheckboxControl
              label="Contour lines f(x,y) = c"
              checked={showContours}
              onChange={(checked) =>
                actions.onUpdate({ showContours: checked })
              }
            />
            {showContours && (
              <div className="flex flex-col gap-1.5 pl-2 border-l border-text/12 dark:border-white/12">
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
                      label={
                        showHeatmap
                          ? "Match heatmap color ramp"
                          : "Use colormap ramp"
                      }
                      checked={useColormap}
                      onChange={(checked) =>
                        actions.onUpdate({
                          useColormap: checked,
                          rampId:
                            checked && showHeatmap ? heatmapRampId : rampId,
                        })
                      }
                    />
                    {useColormap && !showHeatmap && (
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

            {supportsHeatmap && (
              <>
                <CheckboxControl
                  label="Heatmap"
                  checked={showHeatmap}
                  onChange={(checked) => {
                    const patch: Record<string, unknown> = {
                      showHeatmap: checked,
                      heatmapColormap: heatmapRampId,
                      heatmapOpacity,
                    };
                    if (checked) {
                      // Default contours to matching the heatmap color ramp when both are enabled
                      patch.useColormap = true;
                      patch.rampId = heatmapRampId;
                    }
                    actions.onUpdate(patch);
                  }}
                />
                {showHeatmap && (
                  <div className="flex flex-col gap-1.5 pl-2 border-l border-text/12 dark:border-white/12">
                    <RampSelect
                      label="Colormap"
                      value={heatmapRampId}
                      onChange={(nextRamp: RampId) => {
                        const patch: Record<string, unknown> = {
                          heatmapColormap: nextRamp,
                        };
                        if (useColormap && rampId === heatmapRampId) {
                          patch.rampId = nextRamp;
                        }
                        actions.onUpdate(patch);
                      }}
                    />
                    <SliderControl
                      label="Opacity"
                      valueText={`${Math.round(heatmapOpacity * 100)}%`}
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={heatmapOpacity}
                      defaultValue={0.6}
                      onChange={(opacity) =>
                        actions.onUpdate({ heatmapOpacity: opacity })
                      }
                    />
                  </div>
                )}
              </>
            )}
          </div>

          {/* Unified Differentiation Panel */}
          <ScalarDifferentiationPanel
            itemId={item.id}
            enabled={isBivariateDiffEnabled(item)}
            onToggleEnabled={(next) => {
              if (
                next &&
                !gf.enabled &&
                !item.detectCriticalPoints &&
                inspectionPoints.length === 0
              ) {
                actions.onUpdate({
                  diffEnabled: true,
                  detectCriticalPoints: true,
                });
              } else {
                actions.onUpdate({ diffEnabled: next });
              }
            }}
            gradientFieldEnabled={gf.enabled}
            onToggleGradientField={(enabled) =>
              actions.onUpdate({
                ...(enabled ? { diffEnabled: true } : {}),
                gradientField: { ...gf, enabled },
              })
            }
            gradientFieldControls={
              <VectorFieldControls
                name={`∇${item.name}`}
                mode={gf.mode}
                density={gf.density}
                scale={gf.scale}
                normalize={gf.normalize}
                headSize={gf.headSize}
                colorByMagnitude={gf.colorByMagnitude}
                rampId={gf.rampId}
                color={gf.color}
                showUniformColorPicker={true}
                streamDensity={gf.streamDensity}
                streamMaxLength={gf.streamMaxLength}
                streamStepSize={gf.streamStepSize}
                streamDirection={gf.streamDirection}
                streamShowArrows={gf.streamShowArrows}
                streamArrowSize={gf.streamArrowSize}
                streamArrowSpacing={gf.streamArrowSpacing}
                streamLineWidth={gf.streamLineWidth}
                streamColorByMagnitude={gf.streamColorByMagnitude}
                supportsColormapRamps={supportsColormapRamps}
                onChange={(patch) =>
                  actions.onUpdate({
                    diffEnabled: true,
                    gradientField: { ...gf, ...patch },
                  })
                }
              />
            }
            detectCriticalPoints={Boolean(item.detectCriticalPoints)}
            onToggleCriticalPoints={(detectCriticalPoints) =>
              actions.onUpdate({
                ...(detectCriticalPoints ? { diffEnabled: true } : {}),
                detectCriticalPoints,
              })
            }
            criticalPoints={criticalPoints?.get(item.id) ?? []}
            hoveredCriticalPoint={hoveredCriticalPoint}
            onHoverCriticalPoint={onHoverCriticalPoint}
            inspectionPoints={inspectionPoints.map((pt) => {
              const isSel =
                selectedInspectionPoint?.functionId === item.id &&
                selectedInspectionPoint?.pointId === pt.id;
              const res = inspectionResults?.get(`${item.id}:${pt.id}`);
              return {
                id: pt.id,
                label: pt.label,
                x: pt.x,
                y: pt.y,
                color: pt.color,
                visible: pt.visible,
                selected: isSel,
                info: res ? fromBivariateDiffResult(res) : null,
              };
            })}
            onAddInspectionPoint={
              onAddInspectionPoint
                ? () => onAddInspectionPoint(item.id)
                : undefined
            }
            onSelectInspectionPoint={(pointId, currentlySelected) =>
              onSelectInspectionPoint?.(
                currentlySelected ? null : { functionId: item.id, pointId },
              )
            }
            onChangeInspectionCoords={(pointId, patch) =>
              onUpdateInspectionPoint?.(item.id, pointId, patch)
            }
            onChangeInspectionColor={(pointId, color) =>
              onUpdateInspectionPoint?.(item.id, pointId, { color })
            }
            onToggleInspectionVisible={(pointId, visible) =>
              onUpdateInspectionPoint?.(item.id, pointId, { visible })
            }
            onRemoveInspectionPoint={(pointId) =>
              onRemoveInspectionPoint?.(item.id, pointId)
            }
            collapseUnselectedInspectionPoints={true}
            emptyInspectionHint="Use Inspect mode on the canvas or + Add point to evaluate f, ∇f, Hessian, and ∇²f."
          />

          {/* Unified Integration Panel (Line, Double, Surface) */}
          <ScalarIntegrationPanel
            integration={item.integration}
            defaultBounds={defaultIntegrationBounds}
            lineResult={integrationResult?.line}
            doubleResult={integrationResult?.double}
            surfaceResult={integrationResult?.surface}
            onChange={(integration) => actions.onUpdate({ integration })}
            selectedLineVertexIndex={
              selectedIntegrationHandle?.kind === "lineVertex" &&
              selectedIntegrationHandle.itemId === item.id
                ? selectedIntegrationHandle.index
                : null
            }
            selectedDoubleVertexIndex={
              selectedIntegrationHandle?.kind === "doublePolyVertex" &&
              selectedIntegrationHandle.itemId === item.id
                ? selectedIntegrationHandle.index
                : null
            }
            selectedSurfaceVertexIndex={
              selectedIntegrationHandle?.kind === "surfacePolyVertex" &&
              selectedIntegrationHandle.itemId === item.id
                ? selectedIntegrationHandle.index
                : null
            }
            onSelectVertex={(kind, index) =>
              onSelectIntegrationHandle?.({
                kind:
                  kind === "line"
                    ? "lineVertex"
                    : kind === "double"
                      ? "doublePolyVertex"
                      : "surfacePolyVertex",
                itemId: item.id,
                index,
              })
            }
            show3dSurfaceOptions={false}
          />
        </div>
      )}
    </ExpressionRowShell>
  );
}

function VectorFieldScalarOverlaySection({
  toggleLabel,
  contourLabel,
  symbolText,
  colorAriaLabel,
  config,
  defaults,
  legend,
  supportsHeatmap,
  isHeatmapObscured,
  supportsColormapRamps,
  onChange,
}: {
  toggleLabel: string;
  contourLabel: string;
  symbolText: string;
  colorAriaLabel: string;
  config: VectorFieldScalarOverlayConfig;
  defaults: VectorFieldScalarOverlayConfig;
  legend?: CodomainLegendMeta;
  supportsHeatmap: boolean;
  isHeatmapObscured: boolean;
  supportsColormapRamps: boolean;
  onChange: (patch: Partial<VectorFieldScalarOverlayConfig>) => void;
}) {
  const showHeatmap = supportsHeatmap && config.showHeatmap;
  const hmRampId: RampId =
    config.heatmapColormap === "grayscale"
      ? "greys"
      : (getRampDef(config.heatmapColormap).id as RampId);

  return (
    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
      <CheckboxControl
        label={toggleLabel}
        checked={config.enabled}
        onChange={(enabled) => onChange({ enabled })}
      />
      {config.enabled && (
        <div className="flex flex-col gap-1.5 pl-2 border-l border-text/12 dark:border-white/12">
          <CheckboxControl
            label={contourLabel}
            checked={config.showContours}
            onChange={(showContours) => onChange({ showContours })}
          />
          {config.showContours && (
            <div className="flex flex-col gap-1.5 pl-2 border-l border-text/12 dark:border-white/12">
              <div className="grid grid-cols-2 gap-2">
                <SliderControl
                  label="Levels"
                  valueText={`${config.levels}`}
                  min={2}
                  max={24}
                  step={1}
                  value={config.levels}
                  defaultValue={defaults.levels}
                  onChange={(levels) => onChange({ levels })}
                />
                <SliderControl
                  label="Line width"
                  valueText={`${config.lineWidth.toFixed(1)} px`}
                  min={0.6}
                  max={5}
                  step={0.1}
                  value={config.lineWidth}
                  defaultValue={defaults.lineWidth}
                  onChange={(lineWidth) => onChange({ lineWidth })}
                />
              </div>
              {supportsColormapRamps && (
                <>
                  <CheckboxControl
                    label={
                      showHeatmap
                        ? "Match heatmap color ramp"
                        : "Use colormap ramp"
                    }
                    checked={config.useColormap}
                    onChange={(checked) =>
                      onChange({
                        useColormap: checked,
                        rampId:
                          checked && showHeatmap ? hmRampId : config.rampId,
                      })
                    }
                  />
                  {config.useColormap && !showHeatmap && (
                    <RampSelect
                      label="Contour ramp"
                      value={config.rampId}
                      onChange={(nextRampId: RampId) =>
                        onChange({ rampId: nextRampId })
                      }
                    />
                  )}
                </>
              )}
              {!config.useColormap && (
                <div className="flex items-center justify-between text-[11px] text-text/75">
                  <span>Contour color</span>
                  <PlotColorSwatch
                    color={config.color}
                    label={colorAriaLabel}
                    onChange={(color) => onChange({ color })}
                  />
                </div>
              )}
              {legend?.isConstant && (
                <p className="text-[10.5px] text-text/55 leading-snug">
                  Constant in view: {symbolText} ≈{" "}
                  {formatValue(legend.constantValue ?? 0, 3)} (no contour
                  crossings).
                </p>
              )}
            </div>
          )}

          {supportsHeatmap && (
            <>
              <div className="flex items-center justify-between gap-2">
                <CheckboxControl
                  label="Heatmap"
                  checked={showHeatmap}
                  onChange={(checked) => {
                    const patch: Partial<VectorFieldScalarOverlayConfig> = {
                      showHeatmap: checked,
                      heatmapColormap: hmRampId,
                      heatmapOpacity: config.heatmapOpacity,
                    };
                    if (checked) {
                      patch.useColormap = true;
                      patch.rampId = hmRampId;
                    }
                    onChange(patch);
                  }}
                />
                {showHeatmap && isHeatmapObscured && (
                  <span className="text-[10px] text-amber-600 dark:text-amber-400">
                    obscured
                  </span>
                )}
              </div>
              {showHeatmap && (
                <div className="flex flex-col gap-1.5 pl-2 border-l border-text/12 dark:border-white/12">
                  <RampSelect
                    label="Colormap"
                    value={hmRampId}
                    onChange={(nextRamp: RampId) => {
                      const patch: Partial<VectorFieldScalarOverlayConfig> = {
                        heatmapColormap: nextRamp,
                      };
                      if (config.useColormap && config.rampId === hmRampId) {
                        patch.rampId = nextRamp;
                      }
                      onChange(patch);
                    }}
                  />
                  <SliderControl
                    label="Opacity"
                    valueText={`${Math.round(config.heatmapOpacity * 100)}%`}
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={config.heatmapOpacity}
                    defaultValue={defaults.heatmapOpacity}
                    onChange={(heatmapOpacity) => onChange({ heatmapOpacity })}
                  />
                </div>
              )}
            </>
          )}

          <CheckboxControl
            label="Center range at 0"
            checked={config.symmetricRange}
            onChange={(symmetricRange) => onChange({ symmetricRange })}
          />
        </div>
      )}
    </div>
  );
}

function VectorFieldInspectionSection({
  itemId,
  inspectionPoints,
  vectorFieldInspectionResults,
  selectedInspectionPoint,
  onSelectInspectionPoint,
  onAddInspectionPoint,
  onUpdateInspectionPoint,
  onRemoveInspectionPoint,
}: {
  itemId: string;
  inspectionPoints: BivariateInspectionPoint[];
  vectorFieldInspectionResults?: Map<string, VectorFieldInspectResult>;
  selectedInspectionPoint?: { functionId: string; pointId: string } | null;
  onSelectInspectionPoint?: (
    target: { functionId: string; pointId: string } | null,
  ) => void;
  onAddInspectionPoint?: (functionId: string) => void;
  onUpdateInspectionPoint?: (
    functionId: string,
    pointId: string,
    patch: Partial<BivariateInspectionPoint>,
  ) => void;
  onRemoveInspectionPoint?: (functionId: string, pointId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium text-text/65">
          Inspection points ({inspectionPoints.length})
        </span>
        {onAddInspectionPoint && (
          <button
            type="button"
            onClick={() => onAddInspectionPoint(itemId)}
            className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10.5px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0"
          >
            + Add point
          </button>
        )}
      </div>

      {inspectionPoints.length === 0 ? (
        <p className="text-[10.5px] text-text/55 leading-snug">
          Use Inspect mode on the canvas or + Add point to evaluate F, ‖F‖, ∇·F,
          and (∇×F)z.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {inspectionPoints.map((pt) => {
            const isSel =
              selectedInspectionPoint?.functionId === itemId &&
              selectedInspectionPoint?.pointId === pt.id;
            const res = vectorFieldInspectionResults?.get(`${itemId}:${pt.id}`);
            const divHint =
              res?.divergence === null || res?.divergence === undefined
                ? null
                : res.divergence > 1e-6
                  ? "source"
                  : res.divergence < -1e-6
                    ? "sink"
                    : "zero";
            const curlHint =
              res?.curl === null || res?.curl === undefined
                ? null
                : res.curl > 1e-6
                  ? "CCW"
                  : res.curl < -1e-6
                    ? "CW"
                    : "zero";

            return (
              <div
                key={pt.id}
                className={`rounded-sm border px-2 py-1.5 transition-colors ${
                  isSel
                    ? "border-secondary/60 bg-secondary/4 dark:border-indigo-400/50 dark:bg-indigo-500/10"
                    : "border-text/12 dark:border-white/12"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <PlotColorSwatch
                      color={pt.color}
                      label={`Color for ${pt.label}`}
                      onChange={(color) =>
                        onUpdateInspectionPoint?.(itemId, pt.id, { color })
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onSelectInspectionPoint?.(
                          isSel ? null : { functionId: itemId, pointId: pt.id },
                        )
                      }
                      className="flex min-w-0 items-center gap-1.5 text-left cursor-pointer"
                    >
                      <span className="text-[11.5px] font-semibold text-text/90">
                        {pt.label}
                      </span>
                      <span className="truncate font-mono text-[10px] tabular-nums text-text/55">
                        ({pt.x.toFixed(2)}, {pt.y.toFixed(2)})
                      </span>
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <PlotExpandButton
                      expanded={isSel}
                      onToggle={() =>
                        onSelectInspectionPoint?.(
                          isSel ? null : { functionId: itemId, pointId: pt.id },
                        )
                      }
                    />
                    <PlotVisibilityButton
                      visible={pt.visible}
                      label={`Toggle ${pt.label} visibility`}
                      onToggle={() =>
                        onUpdateInspectionPoint?.(itemId, pt.id, {
                          visible: !pt.visible,
                        })
                      }
                    />
                    <PlotRemoveButton
                      onClick={() => onRemoveInspectionPoint?.(itemId, pt.id)}
                      label={`Remove ${pt.label}`}
                    />
                  </div>
                </div>

                {isSel && (
                  <div className="mt-2 pt-2 border-t border-text/10 dark:border-white/10 flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label="x"
                        value={Number(pt.x.toFixed(4))}
                        step={0.1}
                        onChange={(x) =>
                          onUpdateInspectionPoint?.(itemId, pt.id, { x })
                        }
                      />
                      <PlotNumField
                        label="y"
                        value={Number(pt.y.toFixed(4))}
                        step={0.1}
                        onChange={(y) =>
                          onUpdateInspectionPoint?.(itemId, pt.id, { y })
                        }
                      />
                    </div>

                    {res?.valid ? (
                      <div className="space-y-1 text-[10.5px] font-mono tabular-nums pt-1 border-t border-text/10 dark:border-white/10">
                        <div className="flex justify-between gap-2">
                          <span className="text-text/55">P(x, y)</span>
                          <span>{formatDiffNum(res.p, 4)}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-text/55">Q(x, y)</span>
                          <span>{formatDiffNum(res.q, 4)}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-text/55">F = (P, Q)</span>
                          <span className="text-text/95">
                            ({formatDiffNum(res.p, 3)},{" "}
                            {formatDiffNum(res.q, 3)})
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-text/55">‖F‖</span>
                          <span className="text-text/95">
                            {formatDiffNum(res.mag, 4)}
                          </span>
                        </div>
                        <div className="pt-1 border-t border-text/10 dark:border-white/10 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-text/55">∇·F</span>
                            <span className="flex items-center gap-1.5">
                              <span>{formatDiffNum(res.divergence, 4)}</span>
                              {divHint && (
                                <span
                                  className={`text-[10px] font-sans font-medium ${
                                    divHint === "source"
                                      ? "text-rose-700 dark:text-rose-300"
                                      : divHint === "sink"
                                        ? "text-sky-700 dark:text-sky-300"
                                        : "text-text/55"
                                  }`}
                                >
                                  {divHint}
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-text/55">(∇×F)z</span>
                            <span className="flex items-center gap-1.5">
                              <span>{formatDiffNum(res.curl, 4)}</span>
                              {curlHint && (
                                <span
                                  className={`text-[10px] font-sans font-medium ${
                                    curlHint === "CCW"
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : curlHint === "CW"
                                        ? "text-violet-700 dark:text-violet-300"
                                        : "text-text/55"
                                  }`}
                                >
                                  {curlHint}
                                </span>
                              )}
                            </span>
                          </div>
                          {res.note && (
                            <p className="font-sans text-[10px] text-amber-700 dark:text-amber-300">
                              {res.note}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
                        {res?.note ?? "Undefined at this point"}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function VectorFieldRow({
  item,
  coordMode,
  compiled,
  legend,
  divLegend,
  curlLegend,
  supportsHeatmap,
  isDivHeatmapObscured,
  isCurlHeatmapObscured,
  supportsColormapRamps,
  actions,
  vectorFieldInspectionResults,
  selectedInspectionPoint,
  onSelectInspectionPoint,
  onAddInspectionPoint,
  onUpdateInspectionPoint,
  onRemoveInspectionPoint,
  odeResults,
  odeEquilibria,
  selectedOdeIC,
  onSelectOdeIC,
  onAddOdeIC,
  onUpdateOdeIC,
  onRemoveOdeIC,
  selectedEquilibrium,
  onSelectEquilibrium,
}: {
  item: Extract<Plot2dExprItem, { kind: "quiver" }>;
  coordMode: "cartesian" | "polar";
  compiled?: CompiledQuiverEntry;
  legend?: CodomainLegendMeta;
  divLegend?: CodomainLegendMeta;
  curlLegend?: CodomainLegendMeta;
  supportsHeatmap: boolean;
  isDivHeatmapObscured: boolean;
  isCurlHeatmapObscured: boolean;
  supportsColormapRamps: boolean;
  actions: SharedRowActions;
  vectorFieldInspectionResults?: Map<string, VectorFieldInspectResult>;
  selectedInspectionPoint?: { functionId: string; pointId: string } | null;
  onSelectInspectionPoint?: (
    target: { functionId: string; pointId: string } | null,
  ) => void;
  onAddInspectionPoint?: (functionId: string) => void;
  onUpdateInspectionPoint?: (
    functionId: string,
    pointId: string,
    patch: Partial<BivariateInspectionPoint>,
  ) => void;
  onRemoveInspectionPoint?: (functionId: string, pointId: string) => void;
  odeResults?: Map<string, OdeIntegrationResult>;
  odeEquilibria?: Map<string, EquilibriumAnalysis[]>;
  selectedOdeIC?: { itemId: string; icId: string } | null;
  onSelectOdeIC?: (target: { itemId: string; icId: string } | null) => void;
  onAddOdeIC?: (itemId: string) => void;
  onUpdateOdeIC?: (
    itemId: string,
    icId: string,
    patch: Partial<OdeInitialCondition>,
  ) => void;
  onRemoveOdeIC?: (itemId: string, icId: string) => void;
  selectedEquilibrium?: { itemId: string; eqIndex: number } | null;
  onSelectEquilibrium?: (
    target: { itemId: string; eqIndex: number } | null,
  ) => void;
}) {
  const inspectionPoints = item.inspectionPoints ?? [];
  const vfMode: VectorFieldMode = item.mode ?? "quiver";
  const isStream = vfMode === "streamlines";
  const rampId: RampId = item.rampId ?? "plasma";
  const streamColorByMagnitude =
    item.streamColorByMagnitude ??
    DEFAULT_STREAMLINE_SETTINGS.streamColorByMagnitude;
  const activeColorByMag = isStream
    ? streamColorByMagnitude
    : item.colorByMagnitude;

  const dynSys = resolveVectorFieldDynamicalSystem(item.dynamicalSystem);
  const dynSysActive = coordMode === "cartesian" && dynSys.enabled;
  const showDirField = !dynSysActive || dynSys.showDirectionField;
  const updateDynSys = (patch: Partial<VectorFieldDynamicalSystemConfig>) =>
    actions.onUpdate({ dynamicalSystem: { ...dynSys, ...patch } });
  const handleToggleDynSys = (enabled: boolean) => {
    if (enabled) {
      let nextIcs = dynSys.initialConditions;
      let seedIcId: string | null = null;
      if (nextIcs.length === 0) {
        seedIcId = `${item.id}-ic-1`;
        nextIcs = [
          {
            id: seedIcId,
            label: "C₁",
            x: 1.5,
            y: 0.5,
            color: ODE_IC_COLORS[0],
            visible: true,
          },
        ];
      }
      updateDynSys({ enabled: true, initialConditions: nextIcs });
      if (seedIcId) {
        onSelectOdeIC?.({ itemId: item.id, icId: seedIcId });
      }
    } else {
      updateDynSys({ enabled: false });
      if (selectedOdeIC?.itemId === item.id) {
        onSelectOdeIC?.(null);
      }
      if (selectedEquilibrium?.itemId === item.id) {
        onSelectEquilibrium?.(null);
      }
    }
  };
  const equilibria = dynSysActive ? (odeEquilibria?.get(item.id) ?? []) : [];

  const div: VectorFieldDivergenceConfig = {
    ...DEFAULT_VECTOR_FIELD_DIVERGENCE,
    ...(item.divergence ?? {}),
  };
  const showDivHeatmap = supportsHeatmap && div.showHeatmap;
  const divHmRampId: RampId =
    div.heatmapColormap === "grayscale"
      ? "greys"
      : (getRampDef(div.heatmapColormap).id as RampId);
  const showDivRampBar =
    supportsColormapRamps &&
    div.enabled &&
    ((showDivHeatmap && divHmRampId) || (div.showContours && div.useColormap));
  const divPreviewRampId = showDivHeatmap ? divHmRampId : div.rampId;
  const updateDiv = (patch: Partial<VectorFieldDivergenceConfig>) =>
    actions.onUpdate({ divergence: { ...div, ...patch } });

  const curl: VectorFieldCurlConfig = {
    ...DEFAULT_VECTOR_FIELD_CURL,
    ...(item.curl ?? {}),
  };
  const showCurlHeatmap = supportsHeatmap && curl.showHeatmap;
  const curlHmRampId: RampId =
    curl.heatmapColormap === "grayscale"
      ? "greys"
      : (getRampDef(curl.heatmapColormap).id as RampId);
  const showCurlRampBar =
    supportsColormapRamps &&
    curl.enabled &&
    ((showCurlHeatmap && curlHmRampId) ||
      (curl.showContours && curl.useColormap));
  const curlPreviewRampId = showCurlHeatmap ? curlHmRampId : curl.rampId;
  const updateCurl = (patch: Partial<VectorFieldCurlConfig>) =>
    actions.onUpdate({ curl: { ...curl, ...patch } });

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
      title={`${isStream ? "Streamlines" : "Quiver"}${dynSysActive ? " (ODE)" : ""} ${item.name}`}
      expand={{}}
      actions={actions}
      error={compiled?.error}
    >
      {!compiled?.error &&
        !actions.open &&
        compiled?.pTex &&
        compiled?.qTex && (
          <TexPreview
            math={
              dynSysActive
                ? `x'=${compiled.pTex},\\; y'=${compiled.qTex}`
                : `\\mathbf{F} = (${compiled.pTex},\\; ${compiled.qTex})`
            }
          />
        )}

      {!actions.open && (
        <RowParameterSliders
          paramNames={rowParams}
          params={actions.params}
          indented={true}
        />
      )}

      {supportsColormapRamps && showDirField && activeColorByMag && (
        <RampPreviewBar rampId={rampId} legend={legend} rangePrefix="‖F‖" />
      )}

      {showDivRampBar && (
        <RampPreviewBar
          rampId={divPreviewRampId}
          legend={divLegend}
          rangePrefix="∇·F"
        />
      )}

      {showCurlRampBar && (
        <RampPreviewBar
          rampId={curlPreviewRampId}
          legend={curlLegend}
          rangePrefix="(∇×F)z"
        />
      )}

      {actions.open && (
        <div className="flex flex-col gap-2 pl-6">
          <div className="flex flex-col gap-1.5">
            <LabeledExpressionRow
              prefix={dynSysActive ? "x'=" : "P="}
              prefixClassName="w-6 shrink-0 font-mono text-[10.5px] text-text/70"
              mode={actions.inputMode}
              ariaLabel={
                dynSysActive
                  ? `Dynamical system dx/dt = f(x,y) for ${item.name}`
                  : `Vector field P(x,y) for ${item.name}`
              }
              keyboardLabel={
                dynSysActive ? `${item.name} dx/dt` : `${item.name} P(x,y)`
              }
              value={item.pExpr}
              onChange={(pExpr) => actions.onUpdate({ pExpr })}
            />
            <LabeledExpressionRow
              prefix={dynSysActive ? "y'=" : "Q="}
              prefixClassName="w-6 shrink-0 font-mono text-[10.5px] text-text/70"
              mode={actions.inputMode}
              ariaLabel={
                dynSysActive
                  ? `Dynamical system dy/dt = g(x,y) for ${item.name}`
                  : `Vector field Q(x,y) for ${item.name}`
              }
              keyboardLabel={
                dynSysActive ? `${item.name} dy/dt` : `${item.name} Q(x,y)`
              }
              value={item.qExpr}
              onChange={(qExpr) => actions.onUpdate({ qExpr })}
            />
          </div>

          <RowParameterSliders paramNames={rowParams} params={actions.params} />

          {dynSysActive ? (
            <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
              <CheckboxControl
                label="Direction field"
                checked={dynSys.showDirectionField}
                onChange={(showDirectionField) =>
                  updateDynSys({ showDirectionField })
                }
              />
              {dynSys.showDirectionField && (
                <div className="pl-2 flex flex-col gap-2">
                  <VectorFieldControls
                    name={item.name}
                    mode={vfMode}
                    density={item.density}
                    scale={item.scale}
                    normalize={
                      item.normalize ?? DEFAULT_QUIVER_SETTINGS.normalize
                    }
                    headSize={item.headSize ?? DEFAULT_QUIVER_SETTINGS.headSize}
                    colorByMagnitude={item.colorByMagnitude}
                    rampId={rampId}
                    streamDensity={
                      item.streamDensity ??
                      DEFAULT_STREAMLINE_SETTINGS.streamDensity
                    }
                    streamMaxLength={
                      item.streamMaxLength ??
                      DEFAULT_STREAMLINE_SETTINGS.streamMaxLength
                    }
                    streamStepSize={
                      item.streamStepSize ??
                      DEFAULT_STREAMLINE_SETTINGS.streamStepSize
                    }
                    streamDirection={
                      item.streamDirection ??
                      DEFAULT_STREAMLINE_SETTINGS.streamDirection
                    }
                    streamShowArrows={
                      item.streamShowArrows ??
                      DEFAULT_STREAMLINE_SETTINGS.streamShowArrows
                    }
                    streamArrowSize={
                      item.streamArrowSize ??
                      DEFAULT_STREAMLINE_SETTINGS.streamArrowSize
                    }
                    streamArrowSpacing={
                      item.streamArrowSpacing ??
                      DEFAULT_STREAMLINE_SETTINGS.streamArrowSpacing
                    }
                    streamLineWidth={
                      item.streamLineWidth ??
                      DEFAULT_STREAMLINE_SETTINGS.streamLineWidth
                    }
                    streamColorByMagnitude={streamColorByMagnitude}
                    supportsColormapRamps={supportsColormapRamps}
                    onChange={(patch) => actions.onUpdate(patch)}
                  />
                </div>
              )}
            </div>
          ) : (
            <VectorFieldControls
              name={item.name}
              mode={vfMode}
              density={item.density}
              scale={item.scale}
              normalize={item.normalize ?? DEFAULT_QUIVER_SETTINGS.normalize}
              headSize={item.headSize ?? DEFAULT_QUIVER_SETTINGS.headSize}
              colorByMagnitude={item.colorByMagnitude}
              rampId={rampId}
              streamDensity={
                item.streamDensity ?? DEFAULT_STREAMLINE_SETTINGS.streamDensity
              }
              streamMaxLength={
                item.streamMaxLength ??
                DEFAULT_STREAMLINE_SETTINGS.streamMaxLength
              }
              streamStepSize={
                item.streamStepSize ??
                DEFAULT_STREAMLINE_SETTINGS.streamStepSize
              }
              streamDirection={
                item.streamDirection ??
                DEFAULT_STREAMLINE_SETTINGS.streamDirection
              }
              streamShowArrows={
                item.streamShowArrows ??
                DEFAULT_STREAMLINE_SETTINGS.streamShowArrows
              }
              streamArrowSize={
                item.streamArrowSize ??
                DEFAULT_STREAMLINE_SETTINGS.streamArrowSize
              }
              streamArrowSpacing={
                item.streamArrowSpacing ??
                DEFAULT_STREAMLINE_SETTINGS.streamArrowSpacing
              }
              streamLineWidth={
                item.streamLineWidth ??
                DEFAULT_STREAMLINE_SETTINGS.streamLineWidth
              }
              streamColorByMagnitude={streamColorByMagnitude}
              supportsColormapRamps={supportsColormapRamps}
              onChange={(patch) => actions.onUpdate(patch)}
            />
          )}

          {coordMode === "cartesian" && (
            <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
              <CheckboxControl
                label="Dynamical System (x' = f, y' = g)"
                checked={dynSys.enabled}
                onChange={handleToggleDynSys}
              />

              {dynSys.enabled && (
                <div className="flex flex-col gap-2 pl-2 border-l border-text/12 dark:border-white/12">
                  <CheckboxControl
                    label="Phase trajectories"
                    checked={dynSys.showTrajectories}
                    onChange={(showTrajectories) =>
                      updateDynSys({ showTrajectories })
                    }
                  />
                  {dynSys.showTrajectories && (
                    <div className="flex flex-col gap-1.5 pl-4">
                      <CheckboxControl
                        label="Flow arrows"
                        checked={dynSys.showTrajectoryArrows}
                        onChange={(showTrajectoryArrows) =>
                          updateDynSys({ showTrajectoryArrows })
                        }
                      />
                      <SliderControl
                        label="Line width"
                        valueText={`${dynSys.trajectoryLineWidth.toFixed(1)}px`}
                        min={1}
                        max={4.5}
                        step={0.1}
                        value={dynSys.trajectoryLineWidth}
                        defaultValue={
                          DEFAULT_DYNAMIC_SYSTEM_SETTINGS.trajectoryLineWidth
                        }
                        onChange={(trajectoryLineWidth) =>
                          updateDynSys({ trajectoryLineWidth })
                        }
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <CheckboxControl
                      label="x-nullcline (x'=0)"
                      checked={dynSys.showNullclineX}
                      onChange={(showNullclineX) =>
                        updateDynSys({ showNullclineX })
                      }
                    />
                    {dynSys.showNullclineX && (
                      <PlotColorSwatch
                        color={dynSys.nullclineXColor}
                        label={`x-nullcline color for ${item.name}`}
                        onChange={(nullclineXColor) =>
                          updateDynSys({ nullclineXColor })
                        }
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <CheckboxControl
                      label="y-nullcline (y'=0)"
                      checked={dynSys.showNullclineY}
                      onChange={(showNullclineY) =>
                        updateDynSys({ showNullclineY })
                      }
                    />
                    {dynSys.showNullclineY && (
                      <PlotColorSwatch
                        color={dynSys.nullclineYColor}
                        label={`y-nullcline color for ${item.name}`}
                        onChange={(nullclineYColor) =>
                          updateDynSys({ nullclineYColor })
                        }
                      />
                    )}
                  </div>

                  {(dynSys.showNullclineX || dynSys.showNullclineY) && (
                    <div className="pl-4">
                      <SliderControl
                        label="Nullcline width"
                        valueText={`${dynSys.nullclineLineWidth.toFixed(1)}px`}
                        min={0.8}
                        max={3.5}
                        step={0.1}
                        value={dynSys.nullclineLineWidth}
                        defaultValue={
                          DEFAULT_DYNAMIC_SYSTEM_SETTINGS.nullclineLineWidth
                        }
                        onChange={(nullclineLineWidth) =>
                          updateDynSys({ nullclineLineWidth })
                        }
                      />
                    </div>
                  )}

                  <CheckboxControl
                    label="Equilibrium points"
                    checked={dynSys.showEquilibria}
                    onChange={(showEquilibria) =>
                      updateDynSys({ showEquilibria })
                    }
                  />

                  <OdeInitialConditionsSection
                    itemId={item.id}
                    initialConditions={dynSys.initialConditions}
                    defaultDirection={dynSys.solver.direction}
                    coordLabels={["x₀", "y₀"]}
                    results={odeResults}
                    selectedIC={selectedOdeIC}
                    onSelectIC={onSelectOdeIC}
                    onAddIC={onAddOdeIC}
                    onUpdateIC={onUpdateOdeIC}
                    onRemoveIC={onRemoveOdeIC}
                  />

                  {dynSys.showEquilibria && (
                    <OdeEquilibriaSection
                      itemId={item.id}
                      equilibria={equilibria}
                      selectedEquilibrium={selectedEquilibrium}
                      onSelectEquilibrium={onSelectEquilibrium}
                    />
                  )}

                  <OdeSolverSection
                    solver={dynSys.solver}
                    isScalar={false}
                    onChange={(patch) =>
                      updateDynSys({ solver: { ...dynSys.solver, ...patch } })
                    }
                  />
                </div>
              )}
            </div>
          )}

          <VectorFieldScalarOverlaySection
            toggleLabel="Divergence ∇·F(x,y)"
            contourLabel="Contour lines ∇·F = c"
            symbolText="∇·F"
            colorAriaLabel={`Divergence contour color for ${item.name}`}
            config={div}
            defaults={DEFAULT_VECTOR_FIELD_DIVERGENCE}
            legend={divLegend}
            supportsHeatmap={supportsHeatmap}
            isHeatmapObscured={isDivHeatmapObscured}
            supportsColormapRamps={supportsColormapRamps}
            onChange={updateDiv}
          />

          <VectorFieldScalarOverlaySection
            toggleLabel="Curl (∇×F)z (signed)"
            contourLabel="Contour lines (∇×F)z = c"
            symbolText="(∇×F)z"
            colorAriaLabel={`Curl contour color for ${item.name}`}
            config={curl}
            defaults={DEFAULT_VECTOR_FIELD_CURL}
            legend={curlLegend}
            supportsHeatmap={supportsHeatmap}
            isHeatmapObscured={isCurlHeatmapObscured}
            supportsColormapRamps={supportsColormapRamps}
            onChange={updateCurl}
          />

          <VectorFieldInspectionSection
            itemId={item.id}
            inspectionPoints={inspectionPoints}
            vectorFieldInspectionResults={vectorFieldInspectionResults}
            selectedInspectionPoint={selectedInspectionPoint}
            onSelectInspectionPoint={onSelectInspectionPoint}
            onAddInspectionPoint={onAddInspectionPoint}
            onUpdateInspectionPoint={onUpdateInspectionPoint}
            onRemoveInspectionPoint={onRemoveInspectionPoint}
          />
        </div>
      )}
    </ExpressionRowShell>
  );
}

function HigherOrderOdeRow({
  item,
  parsed,
  actions,
  results,
  selectedIC,
  onSelectIC,
  onAddIC,
  onUpdateIC,
  onRemoveIC,
}: {
  item: HigherOrderOdeItem;
  parsed?: ParsedHigherOrderOde;
  actions: SharedRowActions;
  results?: Map<string, HigherOrderOdeIntegrationResult>;
  selectedIC?: { itemId: string; icId: string } | null;
  onSelectIC?: (target: { itemId: string; icId: string } | null) => void;
  onAddIC?: (itemId: string) => void;
  onUpdateIC?: (
    itemId: string,
    icId: string,
    patch: Partial<HigherOrderOdeInitialCondition>,
  ) => void;
  onRemoveIC?: (itemId: string, icId: string) => void;
}) {
  const effectiveOrder = parsed?.hasExplicitLhs
    ? parsed.order
    : clampOdeOrder(item.order);
  const lhsLabel = formatDerivativeLabel(effectiveOrder);
  const rowParams = parsed?.parameters ?? [];
  const modeLabel =
    item.viewMode === "phase"
      ? "Phase"
      : item.viewMode === "both"
        ? "Both"
        : `Order ${effectiveOrder}`;

  return (
    <ExpressionRowShell
      name={item.name}
      color={item.color}
      visible={item.visible}
      title={`${lhsLabel} = F(x, …)`}
      titleSuffix={
        <span className="rounded-sm bg-text/8 dark:bg-white/10 px-1 py-px text-[9.5px] font-mono text-text/65">
          {modeLabel}
        </span>
      }
      expand={{
        closedLabel:
          item.initialConditions.length > 0
            ? `ODE (${item.initialConditions.length})`
            : "ODE",
        openLabel: "Done",
      }}
      actions={actions}
      error={parsed?.error}
    >
      <LabeledExpressionRow
        prefix={parsed?.hasExplicitLhs ? "" : `${lhsLabel}=`}
        prefixClassName={
          parsed?.hasExplicitLhs
            ? "hidden"
            : "min-w-8 shrink-0 font-mono text-[10.5px] text-text/70"
        }
        indented={true}
        mode="raw"
        ariaLabel={`Higher-order ODE expression for ${item.name}`}
        keyboardLabel={`${item.name} ODE`}
        value={item.rhsExpr}
        onChange={(rhsExpr) => actions.onUpdate({ rhsExpr })}
        placeholder="e.g. -0.15*y' - sin(y) or y'' = -y"
        hasError={Boolean(parsed?.error)}
      />

      <RowParameterSliders
        paramNames={rowParams}
        params={actions.params}
        indented={true}
      />

      {!parsed?.error && parsed?.tex && <TexPreview math={parsed.tex} />}

      {actions.open && (
        <HigherOrderOdeControlsBody
          item={item}
          parsed={parsed}
          results={results}
          selectedIC={selectedIC}
          onSelectIC={onSelectIC}
          onAddIC={onAddIC}
          onUpdateIC={onUpdateIC}
          onRemoveIC={onRemoveIC}
          onUpdateItem={(patch) =>
            actions.onUpdate(patch as Record<string, unknown>)
          }
        />
      )}
    </ExpressionRowShell>
  );
}

function DiscreteMapRow({
  item,
  compiled,
  actions,
  supportsHeatmap,
  supportsColormapRamps,
  legend,
  isHeatmapObscured,
  orbits,
  lyapunovs,
  periodic,
  basinLegend,
  basinStatus,
  onApplyPreset,
  animState,
  onToggleAnimation,
  onStepAnimation,
  onResetAnimation,
  onScrubAnimation,
  selectedIC,
  onSelectIC,
  onAddIC,
  onUpdateIC,
  onRemoveIC,
  selectedPeriodicOrbit,
  onSelectPeriodicOrbit,
}: {
  item: DiscreteMapItem;
  compiled?: CompiledQuiverEntry;
  actions: SharedRowActions;
  supportsHeatmap: boolean;
  supportsColormapRamps: boolean;
  legend?: CodomainLegendMeta;
  isHeatmapObscured: boolean;
  orbits?: Map<string, DiscreteOrbitResult>;
  lyapunovs?: Map<string, DiscreteLyapunovResult>;
  periodic?: PeriodicOrbitAnalysis[];
  basinLegend?: BasinLegendEntry[];
  basinStatus?: DiscreteMapJobStatus;
  onApplyPreset?: (itemId: string, preset: DiscreteAttractorPreset2D) => void;
  animState?: { playing: boolean; step: number };
  onToggleAnimation?: (itemId: string) => void;
  onStepAnimation?: (itemId: string) => void;
  onResetAnimation?: (itemId: string) => void;
  onScrubAnimation?: (itemId: string, step: number) => void;
  selectedIC?: { itemId: string; icId: string } | null;
  onSelectIC?: (target: { itemId: string; icId: string } | null) => void;
  onAddIC?: (itemId: string) => void;
  onUpdateIC?: (
    itemId: string,
    icId: string,
    patch: Partial<OdeInitialCondition>,
  ) => void;
  onRemoveIC?: (itemId: string, icId: string) => void;
  selectedPeriodicOrbit?: { itemId: string; orbitId: string } | null;
  onSelectPeriodicOrbit?: (
    target: { itemId: string; orbitId: string } | null,
  ) => void;
}) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const rowParams = actions.params
    ? extractParametersFromExpressions([
        { expr: item.xExpr, context: "scalar2d" },
        { expr: item.yExpr, context: "scalar2d" },
      ])
    : [];
  const attr = { ...DEFAULT_DISCRETE_ATTRACTOR, ...item.attractor };
  const periodicCfg = { ...DEFAULT_DISCRETE_PERIODIC, ...item.periodic };
  const basinCfg = { ...DEFAULT_DISCRETE_BASINS, ...item.basins };
  const effectiveAttractorMode: DiscreteMapAttractorMode = supportsHeatmap
    ? attr.renderMode
    : "cloud";

  return (
    <ExpressionRowShell
      name={item.name}
      color={item.color}
      visible={item.visible}
      title={`Discrete Map ${item.name}`}
      expand={{}}
      actions={actions}
      error={compiled?.error}
    >
      {!compiled?.error &&
        !actions.open &&
        compiled?.pTex &&
        compiled?.qTex && (
          <TexPreview
            math={`x_{n+1} = ${compiled.pTex},\\; y_{n+1} = ${compiled.qTex}`}
          />
        )}

      {!actions.open && (
        <RowParameterSliders
          paramNames={rowParams}
          params={actions.params}
          indented={true}
        />
      )}

      {actions.open && (
        <div className="flex flex-col gap-2 pl-6">
          <LabeledExpressionRow
            prefix="xₙ₊₁="
            prefixClassName="w-8 shrink-0 font-mono text-[10px] text-text/70"
            mode={actions.inputMode}
            ariaLabel={`Discrete map x_{n+1} = f(x, y) for ${item.name}`}
            keyboardLabel={`${item.name} x_{n+1}`}
            value={item.xExpr}
            onChange={(xExpr) => actions.onUpdate({ xExpr })}
            hasError={Boolean(compiled?.error)}
          />
          <LabeledExpressionRow
            prefix="yₙ₊₁="
            prefixClassName="w-8 shrink-0 font-mono text-[10px] text-text/70"
            mode={actions.inputMode}
            ariaLabel={`Discrete map y_{n+1} = g(x, y) for ${item.name}`}
            keyboardLabel={`${item.name} y_{n+1}`}
            value={item.yExpr}
            onChange={(yExpr) => actions.onUpdate({ yExpr })}
            hasError={Boolean(compiled?.error)}
          />

          <RowParameterSliders paramNames={rowParams} params={actions.params} />

          {onApplyPreset && (
            <div className="flex flex-col border-t border-text/10 dark:border-white/10 pt-1.5">
              <button
                type="button"
                onClick={() => setPresetsOpen((v) => !v)}
                aria-expanded={presetsOpen}
                className="flex w-full items-center justify-between gap-2 text-left text-[11px] font-medium text-text/80 hover:text-text cursor-pointer"
              >
                <span className="flex items-center gap-1">
                  <span className="inline-block w-3 text-left text-[9px] text-text/50">
                    {presetsOpen ? "▾" : "▸"}
                  </span>
                  <span>Strange attractor presets</span>
                </span>
                <span className="font-mono text-[10px] tabular-nums text-text/45">
                  {DISCRETE_ATTRACTOR_PRESETS_2D.length}
                </span>
              </button>

              {presetsOpen && (
                <div className="mt-1.5 grid grid-cols-1 gap-1 pl-2 border-l border-text/10 dark:border-white/10">
                  {DISCRETE_ATTRACTOR_PRESETS_2D.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.summary}
                      onClick={() => onApplyPreset(item.id, preset)}
                      className="flex items-baseline justify-between gap-2 rounded-sm border border-text/12 dark:border-white/12 px-2 py-1 text-left hover:border-secondary/60 hover:bg-secondary/5 dark:hover:bg-indigo-500/10 cursor-pointer transition-colors"
                    >
                      <span className="text-[11px] font-medium text-text/90 truncate">
                        {preset.name}
                      </span>
                      <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-text/50 max-w-[55%] truncate">
                        {preset.paramLabel}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
            <PlotNumField
              label="Iter N"
              value={item.iterations}
              step={20}
              min={1}
              max={10000}
              onChange={(iterations) =>
                actions.onUpdate({
                  iterations: Math.max(1, Math.round(iterations)),
                })
              }
            />
            <PlotNumField
              label="Transient"
              value={item.transient}
              step={20}
              min={0}
              max={5000}
              onChange={(transient) =>
                actions.onUpdate({
                  transient: Math.max(0, Math.round(transient)),
                })
              }
            />
            <PlotNumField
              label="Escape R"
              value={item.escapeRadius}
              step={10}
              min={2}
              max={10000}
              onChange={(escapeRadius) =>
                actions.onUpdate({ escapeRadius: Math.max(2, escapeRadius) })
              }
            />
          </div>

          <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
            <div className="flex items-center justify-between gap-2">
              <CheckboxControl
                label="Orbits"
                checked={item.showOrbits}
                onChange={(showOrbits) => actions.onUpdate({ showOrbits })}
              />
              {item.showOrbits && (
                <PlotSegmented<"points" | "connected">
                  size="xs"
                  fullWidth={false}
                  ariaLabel={`Orbit style for ${item.name}`}
                  value={item.connectLines ? "connected" : "points"}
                  onChange={(mode) =>
                    actions.onUpdate({ connectLines: mode === "connected" })
                  }
                  options={[
                    { value: "points", label: "Points" },
                    { value: "connected", label: "Connected" },
                  ]}
                />
              )}
            </div>
            {item.showOrbits && (
              <div className="grid grid-cols-2 gap-1.5 pl-5">
                <SliderControl
                  label="Point size"
                  valueText={`${item.pointSize.toFixed(1)}px`}
                  min={1.2}
                  max={6}
                  step={0.2}
                  value={item.pointSize}
                  defaultValue={DEFAULT_DISCRETE_MAP_SETTINGS.pointSize}
                  onChange={(pointSize) => actions.onUpdate({ pointSize })}
                />
                {item.connectLines && (
                  <SliderControl
                    label="Line width"
                    valueText={`${item.lineWidth.toFixed(1)}px`}
                    min={0.6}
                    max={3.5}
                    step={0.1}
                    value={item.lineWidth}
                    defaultValue={DEFAULT_DISCRETE_MAP_SETTINGS.lineWidth}
                    onChange={(lineWidth) => actions.onUpdate({ lineWidth })}
                  />
                )}
              </div>
            )}
          </div>

          <DiscreteMapAnimationBar
            itemId={item.id}
            maxSteps={item.iterations}
            speed={item.animationSpeed}
            animState={animState}
            onTogglePlay={onToggleAnimation}
            onStep={onStepAnimation}
            onReset={onResetAnimation}
            onScrub={onScrubAnimation}
            onChangeSpeed={(animationSpeed) =>
              actions.onUpdate({ animationSpeed })
            }
          />

          <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
            <div className="flex items-center justify-between gap-2">
              <CheckboxControl
                label="Strange attractor"
                checked={attr.enabled}
                onChange={(enabled) =>
                  actions.onUpdate({ attractor: { ...attr, enabled } })
                }
              />
              {attr.enabled && supportsHeatmap && (
                <PlotSegmented<DiscreteMapAttractorMode>
                  size="xs"
                  fullWidth={false}
                  ariaLabel={`Attractor visualization mode for ${item.name}`}
                  value={effectiveAttractorMode}
                  onChange={(renderMode) =>
                    actions.onUpdate({ attractor: { ...attr, renderMode } })
                  }
                  options={[
                    { value: "cloud", label: "Cloud" },
                    { value: "density", label: "Density" },
                  ]}
                />
              )}
            </div>

            {attr.enabled && (
              <div className="flex flex-col gap-1.5 pl-5">
                <div className="grid grid-cols-2 gap-1.5">
                  <PlotNumField
                    label="Samples"
                    value={attr.iterations}
                    step={500}
                    min={200}
                    max={25000}
                    onChange={(iterations) =>
                      actions.onUpdate({
                        attractor: {
                          ...attr,
                          iterations: Math.max(200, Math.round(iterations)),
                        },
                      })
                    }
                  />
                  <PlotNumField
                    label="Burn-in"
                    value={attr.transient}
                    step={20}
                    min={0}
                    max={2000}
                    onChange={(transient) =>
                      actions.onUpdate({
                        attractor: {
                          ...attr,
                          transient: Math.max(0, Math.round(transient)),
                        },
                      })
                    }
                  />
                </div>

                {effectiveAttractorMode === "cloud" ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <SliderControl
                      label="Dot size"
                      valueText={`${attr.pointSize.toFixed(1)}px`}
                      min={0.7}
                      max={3.5}
                      step={0.1}
                      value={attr.pointSize}
                      defaultValue={DEFAULT_DISCRETE_ATTRACTOR.pointSize}
                      onChange={(pointSize) =>
                        actions.onUpdate({
                          attractor: { ...attr, pointSize },
                        })
                      }
                    />
                    <SliderControl
                      label="Opacity"
                      valueText={`${Math.round(attr.pointOpacity * 100)}%`}
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={attr.pointOpacity}
                      defaultValue={DEFAULT_DISCRETE_ATTRACTOR.pointOpacity}
                      onChange={(pointOpacity) =>
                        actions.onUpdate({
                          attractor: { ...attr, pointOpacity },
                        })
                      }
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {isHeatmapObscured && (
                      <span className="text-[10px] text-amber-700 dark:text-amber-300">
                        Another visible heatmap above this item takes priority.
                      </span>
                    )}
                    {supportsColormapRamps && (
                      <RampSelect
                        label="Density ramp"
                        value={attr.rampId}
                        onChange={(rampId: RampId) =>
                          actions.onUpdate({ attractor: { ...attr, rampId } })
                        }
                      />
                    )}
                    <SliderControl
                      label="Density opacity"
                      valueText={`${Math.round(attr.heatmapOpacity * 100)}%`}
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={attr.heatmapOpacity}
                      defaultValue={DEFAULT_DISCRETE_ATTRACTOR.heatmapOpacity}
                      onChange={(heatmapOpacity) =>
                        actions.onUpdate({
                          attractor: { ...attr, heatmapOpacity },
                        })
                      }
                    />
                    <RampPreviewBar
                      rampId={attr.rampId}
                      legend={legend}
                      rangePrefix="hits"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
            <div className="flex items-center justify-between gap-2">
              <CheckboxControl
                label="Periodic orbits"
                checked={periodicCfg.enabled}
                onChange={(enabled) =>
                  actions.onUpdate({ periodic: { ...periodicCfg, enabled } })
                }
              />
              {periodicCfg.enabled && (
                <CheckboxControl
                  label="Labels"
                  checked={periodicCfg.showLabels}
                  onChange={(showLabels) =>
                    actions.onUpdate({
                      periodic: { ...periodicCfg, showLabels },
                    })
                  }
                />
              )}
            </div>
            {periodicCfg.enabled && (
              <div className="flex flex-col gap-1.5 pl-5">
                <SliderControl
                  label="Max period p"
                  valueText={`1..${Math.round(periodicCfg.maxPeriod)}`}
                  min={1}
                  max={6}
                  step={1}
                  value={periodicCfg.maxPeriod}
                  defaultValue={DEFAULT_DISCRETE_PERIODIC.maxPeriod}
                  onChange={(maxPeriod) =>
                    actions.onUpdate({
                      periodic: {
                        ...periodicCfg,
                        maxPeriod: Math.max(
                          1,
                          Math.min(6, Math.round(maxPeriod)),
                        ),
                      },
                    })
                  }
                />
                <DiscreteMapPeriodicSection
                  itemId={item.id}
                  periodic={periodic ?? []}
                  selectedPeriodicOrbit={selectedPeriodicOrbit}
                  onSelectPeriodicOrbit={onSelectPeriodicOrbit}
                />
              </div>
            )}
          </div>

          {supportsHeatmap && (
            <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
              <CheckboxControl
                label="Basins of attraction"
                checked={basinCfg.enabled}
                onChange={(enabled) =>
                  actions.onUpdate({ basins: { ...basinCfg, enabled } })
                }
              />
              {basinCfg.enabled && (
                <div className="flex flex-col gap-1.5 pl-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] text-text/65">Grid</span>
                    <PlotSegmented<"80" | "120" | "180">
                      size="xs"
                      fullWidth={false}
                      ariaLabel={`Basin grid resolution for ${item.name}`}
                      value={
                        basinCfg.resolution <= 96
                          ? "80"
                          : basinCfg.resolution <= 150
                            ? "120"
                            : "180"
                      }
                      onChange={(v) =>
                        actions.onUpdate({
                          basins: { ...basinCfg, resolution: Number(v) },
                        })
                      }
                      options={[
                        { value: "80", label: "Low" },
                        { value: "120", label: "Med" },
                        { value: "180", label: "High" },
                      ]}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <PlotNumField
                      label="Max steps"
                      value={basinCfg.maxIterations}
                      step={10}
                      min={15}
                      max={250}
                      onChange={(maxIterations) =>
                        actions.onUpdate({
                          basins: {
                            ...basinCfg,
                            maxIterations: Math.max(
                              15,
                              Math.round(maxIterations),
                            ),
                          },
                        })
                      }
                    />
                    <SliderControl
                      label="Opacity"
                      valueText={`${Math.round(basinCfg.opacity * 100)}%`}
                      min={0.15}
                      max={0.95}
                      step={0.05}
                      value={basinCfg.opacity}
                      defaultValue={DEFAULT_DISCRETE_BASINS.opacity}
                      onChange={(opacity) =>
                        actions.onUpdate({ basins: { ...basinCfg, opacity } })
                      }
                    />
                  </div>
                  {basinStatus &&
                    (basinStatus.running ||
                      basinStatus.error ||
                      basinStatus.backend) && (
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[10px] tabular-nums text-text/55">
                            {basinStatus.running
                              ? basinStatus.label ||
                                `${Math.round(basinStatus.fraction * 100)}%`
                              : basinStatus.backend
                                ? `Compute: ${basinStatus.backend === "gpu" ? "WebGPU" : "Worker"}`
                                : ""}
                          </span>
                        </div>
                        {basinStatus.running && (
                          <div className="h-1 w-full overflow-hidden rounded-sm bg-text/10 dark:bg-white/10">
                            <div
                              className="h-full bg-secondary transition-all duration-150"
                              style={{
                                width: `${Math.max(5, Math.min(100, Math.round(basinStatus.fraction * 100)))}%`,
                              }}
                            />
                          </div>
                        )}
                        {basinStatus.error && (
                          <p className="text-[10px] text-rose-600 dark:text-rose-400 leading-snug">
                            {basinStatus.error}
                          </p>
                        )}
                      </div>
                    )}
                  <DiscreteMapBasinLegend
                    entries={basinLegend ?? []}
                    isObscured={isHeatmapObscured}
                  />
                </div>
              )}
            </div>
          )}

          <div className="pt-1 border-t border-text/10 dark:border-white/10">
            <CheckboxControl
              label="Lyapunov exponents (λ₁, λ₂)"
              checked={item.showLyapunov}
              onChange={(showLyapunov) => actions.onUpdate({ showLyapunov })}
            />
          </div>

          <DiscreteMapInitialConditionsSection
            itemId={item.id}
            initialConditions={item.initialConditions}
            orbits={orbits}
            lyapunovs={lyapunovs}
            showLyapunov={item.showLyapunov}
            selectedIC={selectedIC}
            onSelectIC={onSelectIC}
            onAddIC={onAddIC}
            onUpdateIC={onUpdateIC}
            onRemoveIC={onRemoveIC}
          />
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
    >
      {!compiled?.error && !actions.open && compiled?.tex && (
        <TexPreview math={`f(x,y) = ${compiled.tex}`} />
      )}

      {!actions.open && (
        <RowParameterSliders
          paramNames={rowParams}
          params={actions.params}
          indented={true}
        />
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
          <RowParameterSliders paramNames={rowParams} params={actions.params} />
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
  realCalculus,
  visibleHeatmapIds = [],
  supportsHeatmap = false,
  supportsColormapRamps = false,
  legendById,
  params,
  inspectionResults,
  vectorFieldInspectionResults,
  selectedInspectionPoint,
  onSelectInspectionPoint,
  onAddInspectionPoint,
  onUpdateInspectionPoint,
  onRemoveInspectionPoint,
  criticalPoints,
  hoveredCriticalPoint,
  onHoverCriticalPoint,
  odeResults,
  odeEquilibria,
  selectedOdeIC,
  onSelectOdeIC,
  onAddOdeIC,
  onUpdateOdeIC,
  onRemoveOdeIC,
  selectedEquilibrium,
  onSelectEquilibrium,
  discreteMapOrbits,
  discreteMapLyapunovs,
  discreteMapPeriodic,
  discreteMapBasinLegends,
  discreteMapBasinStatus,
  onApplyDiscretePreset,
  discreteMapAnimations,
  onToggleDiscreteAnimation,
  onStepDiscreteAnimation,
  onResetDiscreteAnimation,
  onScrubDiscreteAnimation,
  selectedPeriodicOrbit,
  onSelectPeriodicOrbit,
  higherOrderOdeParsed,
  higherOrderOdeResults,
  onAddHigherOrderOdeIC,
  onUpdateHigherOrderOdeIC,
  onRemoveHigherOrderOdeIC,
  integrationResults,
  selectedIntegrationHandle,
  onSelectIntegrationHandle,
  getDefaultIntegrationBounds,
  vectorSystem,
  nonlinearResults,
  onResolveNonlinearSystem,
  nonlinearParamValues,
}: PlotExpressionsSectionProps) {
  const [inputMode, setInputMode] = useState<ExprInputMode>("canvas");
  const angleStep = angleUnit === "deg" ? 15 : 0.25;
  const vectorItems = items.filter(
    (it): it is Vector2DItem => it.kind === "vector",
  );
  const effectiveVectorSystem =
    vectorSystem ??
    (vectorItems.length > 0 ? resolveVectorSystem(vectorItems) : undefined);

  const addOptions: Array<{ kind: Plot2dAddKind; label: string }> = [
    coordMode === "polar"
      ? { kind: "polar", label: "Polar r(θ)" }
      : { kind: "function", label: "Function y(x)" },
    { kind: "parametric", label: "Parametric (x(t), y(t))" },
    { kind: "contour", label: "Function f(x,y)" },
    { kind: "quiver", label: "Vector field (P, Q)" },
    ...(coordMode === "cartesian"
      ? [
          { kind: "vector" as Plot2dAddKind, label: "Vector (v)" },
          {
            kind: "nonlinearSystem" as Plot2dAddKind,
            label: "Equation System",
          },
          {
            kind: "higherOrderOde" as Plot2dAddKind,
            label: "Higher-Order ODE",
          },
          { kind: "discreteMap" as Plot2dAddKind, label: "Discrete Map" },
        ]
      : []),
  ];

  return (
    <PlotSection
      title={title}
      defaultOpen={true}
      summary={items.length}
      right={
        <PlotAddMenu
          options={addOptions}
          onSelect={(kind) => onAddItem(kind)}
          optionToggle={
            coordMode === "cartesian"
              ? {
                  targetKind: "function",
                  label: "y′(x) ODE",
                  title:
                    "Interpret the new function expression as a differential equation y′(x) = f(x, y)",
                  onSelectWithToggle: (checked) =>
                    onAddItem("function", { isOde: checked }),
                }
              : undefined
          }
        />
      }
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
                scalarCompiled={scalarCompiledMap.get(item.id)}
                angleUnit={angleUnit}
                angleStep={angleStep}
                actions={actions}
                onAddTangent={onAddTangent}
                onAddIntegral={onAddIntegral}
                realCalculus={realCalculus}
                odeResults={odeResults}
                selectedOdeIC={selectedOdeIC}
                onSelectOdeIC={onSelectOdeIC}
                onAddOdeIC={onAddOdeIC}
                onUpdateOdeIC={onUpdateOdeIC}
                onRemoveOdeIC={onRemoveOdeIC}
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
              <BivariateFunctionRow
                key={item.id}
                item={item}
                compiled={scalarCompiledMap.get(item.id)}
                legend={legendById?.get(item.id)}
                supportsHeatmap={supportsHeatmap}
                supportsColormapRamps={supportsColormapRamps}
                actions={actions}
                inspectionResults={inspectionResults}
                selectedInspectionPoint={selectedInspectionPoint}
                onSelectInspectionPoint={onSelectInspectionPoint}
                onAddInspectionPoint={onAddInspectionPoint}
                onUpdateInspectionPoint={onUpdateInspectionPoint}
                onRemoveInspectionPoint={onRemoveInspectionPoint}
                criticalPoints={criticalPoints}
                hoveredCriticalPoint={hoveredCriticalPoint}
                onHoverCriticalPoint={onHoverCriticalPoint}
                integrationResult={integrationResults?.get(item.id)}
                selectedIntegrationHandle={selectedIntegrationHandle}
                onSelectIntegrationHandle={onSelectIntegrationHandle}
                defaultIntegrationBounds={getDefaultIntegrationBounds?.()}
              />
            );
          case "quiver":
            return (
              <VectorFieldRow
                key={item.id}
                item={item}
                coordMode={coordMode}
                compiled={quiverCompiledMap.get(item.id)}
                legend={legendById?.get(item.id)}
                divLegend={
                  legendById?.get(`${item.id}:div`) ??
                  legendById?.get(`${item.id}:div:contour`)
                }
                curlLegend={
                  legendById?.get(`${item.id}:curl`) ??
                  legendById?.get(`${item.id}:curl:contour`)
                }
                supportsHeatmap={supportsHeatmap}
                isDivHeatmapObscured={
                  supportsHeatmap &&
                  item.visible &&
                  Boolean(
                    item.divergence?.enabled && item.divergence?.showHeatmap,
                  ) &&
                  visibleHeatmapIds[0] !== `${item.id}:div`
                }
                isCurlHeatmapObscured={
                  supportsHeatmap &&
                  item.visible &&
                  Boolean(item.curl?.enabled && item.curl?.showHeatmap) &&
                  visibleHeatmapIds[0] !== `${item.id}:curl`
                }
                supportsColormapRamps={supportsColormapRamps}
                actions={actions}
                vectorFieldInspectionResults={vectorFieldInspectionResults}
                selectedInspectionPoint={selectedInspectionPoint}
                onSelectInspectionPoint={onSelectInspectionPoint}
                onAddInspectionPoint={onAddInspectionPoint}
                onUpdateInspectionPoint={onUpdateInspectionPoint}
                onRemoveInspectionPoint={onRemoveInspectionPoint}
                odeResults={odeResults}
                odeEquilibria={odeEquilibria}
                selectedOdeIC={selectedOdeIC}
                onSelectOdeIC={onSelectOdeIC}
                onAddOdeIC={onAddOdeIC}
                onUpdateOdeIC={onUpdateOdeIC}
                onRemoveOdeIC={onRemoveOdeIC}
                selectedEquilibrium={selectedEquilibrium}
                onSelectEquilibrium={onSelectEquilibrium}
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
          case "higherOrderOde":
            return (
              <HigherOrderOdeRow
                key={item.id}
                item={item}
                parsed={higherOrderOdeParsed?.get(item.id)}
                actions={actions}
                results={higherOrderOdeResults}
                selectedIC={selectedOdeIC}
                onSelectIC={onSelectOdeIC}
                onAddIC={onAddHigherOrderOdeIC}
                onUpdateIC={onUpdateHigherOrderOdeIC}
                onRemoveIC={onRemoveHigherOrderOdeIC}
              />
            );
          case "discreteMap": {
            const hmKey = item.basins?.enabled
              ? `${item.id}:basins`
              : item.attractor?.enabled &&
                  item.attractor?.renderMode === "density"
                ? `${item.id}:density`
                : null;
            return (
              <DiscreteMapRow
                key={item.id}
                item={item}
                compiled={quiverCompiledMap.get(item.id)}
                actions={actions}
                supportsHeatmap={supportsHeatmap}
                supportsColormapRamps={supportsColormapRamps}
                legend={legendById?.get(`${item.id}:density`)}
                isHeatmapObscured={
                  supportsHeatmap &&
                  item.visible &&
                  hmKey !== null &&
                  visibleHeatmapIds[0] !== hmKey
                }
                orbits={discreteMapOrbits}
                lyapunovs={discreteMapLyapunovs}
                periodic={discreteMapPeriodic?.get(item.id)}
                basinLegend={discreteMapBasinLegends?.get(item.id)}
                basinStatus={discreteMapBasinStatus?.get(item.id)}
                onApplyPreset={onApplyDiscretePreset}
                animState={discreteMapAnimations?.get(item.id)}
                onToggleAnimation={onToggleDiscreteAnimation}
                onStepAnimation={onStepDiscreteAnimation}
                onResetAnimation={onResetDiscreteAnimation}
                onScrubAnimation={onScrubDiscreteAnimation}
                selectedIC={selectedOdeIC}
                onSelectIC={onSelectOdeIC}
                onAddIC={onAddOdeIC}
                onUpdateIC={onUpdateOdeIC}
                onRemoveIC={onRemoveOdeIC}
                selectedPeriodicOrbit={selectedPeriodicOrbit}
                onSelectPeriodicOrbit={onSelectPeriodicOrbit}
              />
            );
          }
          case "vector": {
            const expanded = expandedIds.has(item.id);
            const mag = vectorMagnitude(item.vx, item.vy);
            const sys =
              effectiveVectorSystem ?? resolveVectorSystem(vectorItems);
            return (
              <div
                key={item.id}
                className="flex flex-col gap-1 border-b border-text/10 dark:border-white/10 py-1.5 last:border-b-0"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <PlotVisibilityButton
                      visible={item.visible}
                      onToggle={() =>
                        onUpdateItem(item.id, { visible: !item.visible })
                      }
                      label={`Toggle vector ${item.name} visibility`}
                    />
                    <PlotColorSwatch
                      color={item.color}
                      onChange={(color) => onUpdateItem(item.id, { color })}
                      label={`Color for vector ${item.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => onToggleExpanded(item.id)}
                      className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left cursor-pointer"
                    >
                      <span className="truncate font-mono text-xs font-semibold text-text">
                        {item.name}
                      </span>
                      <span className="truncate font-mono text-[10.5px] tabular-nums text-text/55">
                        ({Number(item.vx.toFixed(2))},{" "}
                        {Number(item.vy.toFixed(2))}) · |{item.name}|=
                        {Number(mag.toFixed(2))}
                      </span>
                    </button>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {onMoveItem && (
                      <PlotMoveButtons
                        canMoveUp={idx > 0}
                        canMoveDown={idx < items.length - 1}
                        onMoveUp={() => onMoveItem(item.id, "up")}
                        onMoveDown={() => onMoveItem(item.id, "down")}
                        label={item.name}
                      />
                    )}
                    <PlotExpandButton
                      expanded={expanded}
                      onToggle={() => onToggleExpanded(item.id)}
                    />
                    <PlotRemoveButton
                      onClick={() => onRemoveItem(item.id)}
                      label={`Remove vector ${item.name}`}
                    />
                  </div>
                </div>
                {expanded && (
                  <div className="pl-1">
                    <Vector2DControls
                      item={item}
                      allVectors={vectorItems}
                      resolvedSystem={sys}
                      angleUnit={angleUnit}
                      onUpdate={(patch) => onUpdateItem(item.id, patch)}
                    />
                  </div>
                )}
              </div>
            );
          }
          case "nonlinearSystem": {
            const expanded = expandedIds.has(item.id);
            const sysRes = nonlinearResults?.get(item.id);
            const activeCount = item.equations.filter((e) => e.enabled).length;
            const exactCount = sysRes
              ? sysRes.solutions.filter(
                  (s) => s.classification !== "near-minimum",
                ).length
              : 0;
            const statusSummary = !sysRes
              ? `${activeCount} eq`
              : sysRes.status === "solving"
                ? "solving…"
                : sysRes.diagnostics.coincidentCurveDetected && exactCount === 0
                  ? `${activeCount} eq · curve`
                  : `${activeCount} eq · ${exactCount} sol`;
            const sysParams = params
              ? extractParametersFromExpressions(
                  item.equations.flatMap((eq) => {
                    const split = splitImplicitEquation(eq.rawExpr);
                    const out: Array<{ expr: string; context: "scalar2d" }> =
                      [];
                    if (split.lhs)
                      out.push({ expr: split.lhs, context: "scalar2d" });
                    if (split.rhs)
                      out.push({ expr: split.rhs, context: "scalar2d" });
                    return out;
                  }),
                )
              : [];
            return (
              <div
                key={item.id}
                className="flex flex-col gap-1 border-b border-text/10 dark:border-white/10 py-1.5 last:border-b-0"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <PlotVisibilityButton
                      visible={item.visible}
                      onToggle={() =>
                        onUpdateItem(item.id, { visible: !item.visible })
                      }
                      label={`Toggle equation system ${item.name} visibility`}
                    />
                    <PlotColorSwatch
                      color={item.visualization.highlightColor}
                      onChange={(highlightColor) =>
                        onUpdateItem(item.id, {
                          color: highlightColor,
                          visualization: {
                            ...item.visualization,
                            highlightColor,
                          },
                        })
                      }
                      label={`Solution highlight color for ${item.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => onToggleExpanded(item.id)}
                      className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left cursor-pointer"
                    >
                      <span className="truncate font-mono text-xs font-semibold text-text">
                        {item.name}
                      </span>
                      <span className="truncate font-mono text-[10.5px] tabular-nums text-text/55">
                        {statusSummary}
                      </span>
                    </button>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {onMoveItem && (
                      <PlotMoveButtons
                        canMoveUp={idx > 0}
                        canMoveDown={idx < items.length - 1}
                        onMoveUp={() => onMoveItem(item.id, "up")}
                        onMoveDown={() => onMoveItem(item.id, "down")}
                        label={item.name}
                      />
                    )}
                    <PlotExpandButton
                      expanded={expanded}
                      onToggle={() => onToggleExpanded(item.id)}
                    />
                    <PlotRemoveButton
                      onClick={() => onRemoveItem(item.id)}
                      label={`Remove equation system ${item.name}`}
                    />
                  </div>
                </div>
                {!expanded && (
                  <RowParameterSliders
                    paramNames={sysParams}
                    params={params}
                    indented={true}
                  />
                )}
                {expanded && (
                  <div className="pl-1">
                    <NonlinearSystemControls
                      item={item}
                      result={sysRes}
                      paramValues={nonlinearParamValues}
                      params={params}
                      onUpdate={(patch) => onUpdateItem(item.id, patch)}
                      onResolveNow={onResolveNonlinearSystem}
                      supportsHeatmap={supportsHeatmap}
                    />
                  </div>
                )}
              </div>
            );
          }
        }
      })}
    </PlotSection>
  );
}
