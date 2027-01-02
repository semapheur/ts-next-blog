"use client";

import { useState } from "react";
import ComplexNumbersPanel from "lib/components/ComplexNumbersPanel";
import CanvasMathInput from "lib/components/math/CanvasMathInput";
import InlineParameterSliders from "lib/components/math/InlineParameterSliders";
import RampSelect from "lib/components/RampSelect";
import { PlotSegmented } from "lib/components/plot/PlotUiPrimitives";
import Slider from "lib/components/Slider";
import Tex from "lib/components/Tex";
import {
  getMeshResolutionRange3D,
  snapPowerOf2Exp3D,
} from "lib/graphing/plot3dMath";
import {
  extractParametersFromExpression,
  type ParameterStoreController,
} from "lib/mathEditor/mathParameters";
import {
  cAbs,
  cArg,
  cIsFinite,
  formatComplexAngle,
  formatComplexPolar,
  formatComplexRect,
  formatRealFixed,
  type CompiledComplexExpression,
  type ComplexEvaluator,
} from "lib/graphing/complexEngine";
import {
  COMPLEX_FRACTAL_CATEGORY_LABELS,
  COMPLEX_FRACTAL_PRESETS,
  FRACTAL_RESERVED_SYMBOLS,
  getFractalPresetById,
  type CompiledComplexFractal,
} from "lib/graphing/complexFractals";
import {
  DEFAULT_COMPLEX_FEATURE_CONFIG,
  DEFAULT_COMPLEX_INSPECTION_CONFIG,
  DEFAULT_COMPLEX_INTEGRATION_CONFIG,
  DEFAULT_COMPLEX_PRESETS,
  DEFAULT_COMPLEX_RENDER_CONFIG,
  type Complex,
  type ComplexColorSpace,
  type ComplexConformalityOverlayMode,
  type ComplexContourItem,
  type ComplexContourResult,
  type ComplexContourTool,
  type ComplexDomainGridMode,
  type ComplexFeature,
  type ComplexFeatureConfig,
  type ComplexFractalCategory,
  type ComplexFractalConfig,
  type ComplexFractalHeightMode,
  type ComplexFractalInteriorMode,
  type ComplexFractalMethod,
  type ComplexFractalRootColorMode,
  type ComplexInspectionConfig,
  type ComplexIntegrationConfig,
  type ComplexModulusMode,
  type ComplexNumberObject,
  type ComplexNumbersGuideConfig,
  type ComplexOperationConfig,
  type ComplexOperationEvaluation,
  type ComplexPinPoint,
  type ComplexRenderConfig,
  type ComplexTransformedPattern,
  type ComplexWorkspaceMode,
  type ResolvedComplexNumber,
} from "lib/graphing/complexTypes";
import {
  DEFAULT_BOUNDS_3D,
  DEFAULT_COMPLEX_3D_CONFIG,
  type Bounds3D,
  type Complex3DConfig,
  type ComplexDimension,
  type ComplexHeightMode,
  type DomainMode3D,
} from "lib/graphing/plot3dTypes";
import type { AngleUnit } from "lib/graphing/types";

interface ComplexControlsPanelProps {
  expression: string;
  compiled: CompiledComplexExpression;
  activeEvaluator: ComplexEvaluator | null;
  angleUnit: AngleUnit;
  renderConfig: ComplexRenderConfig;
  featureConfig: ComplexFeatureConfig;
  features: ComplexFeature[];
  selectedFeatureId: string | null;
  inspectionConfig: ComplexInspectionConfig;
  pins: ComplexPinPoint[];
  contours: ComplexContourItem[];
  selectedContourId: string | null;
  contourTool: ComplexContourTool;
  hasDraftVertices: boolean;
  integrationConfig: ComplexIntegrationConfig;
  contourResults: Map<string, ComplexContourResult>;
  onExpressionChange: (expr: string) => void;
  onUpdateRender: (patch: Partial<ComplexRenderConfig>) => void;
  onUpdateFeatureConfig: (patch: Partial<ComplexFeatureConfig>) => void;
  onSelectFeature: (id: string | null) => void;
  onUpdateInspectionConfig: (patch: Partial<ComplexInspectionConfig>) => void;
  onRemovePin: (id: string) => void;
  onClearPins: () => void;
  onSetContourTool: (tool: ComplexContourTool) => void;
  onFinishContourDraft: () => void;
  onCancelContourDraft: () => void;
  onAddQuickContour: (kind: "circle" | "polygon" | "polyline") => void;
  onSelectContour: (id: string | null) => void;
  onUpdateContour: (id: string, patch: Partial<ComplexContourItem>) => void;
  onReverseContour: (id: string) => void;
  onDuplicateContour: (id: string) => void;
  onRemoveContour: (id: string) => void;
  onRemoveContourVertex: (id: string, index: number) => void;
  onUpdateIntegrationConfig: (patch: Partial<ComplexIntegrationConfig>) => void;
  onEnterContourMode: () => void;
  complexDim?: ComplexDimension;
  complex3dConfig?: Complex3DConfig;
  onUpdateComplex3d?: (patch: Partial<Complex3DConfig>) => void;
  domainMode3d?: DomainMode3D;
  bounds3d?: Bounds3D;
  activeBounds3d?: Bounds3D;
  onChangeDomainMode3d?: (mode: DomainMode3D) => void;
  onUpdateBounds3d?: (patch: Partial<Bounds3D>) => void;
  params?: ParameterStoreController;
  complexMode?: ComplexWorkspaceMode;
  onChangeComplexMode?: (mode: ComplexWorkspaceMode) => void;
  fractalConfig?: ComplexFractalConfig;
  compiledFractal?: CompiledComplexFractal;
  onUpdateFractal?: (patch: Partial<ComplexFractalConfig>) => void;
  onSelectFractalPreset?: (presetId: string) => void;
  onResetFractalView?: () => void;
  complexNumbers?: ComplexNumberObject[];
  resolvedComplexNumbers?: ResolvedComplexNumber[];
  resolvedComplexMap?: Map<string, ResolvedComplexNumber>;
  selectedComplexNumberId?: string | null;
  complexOpConfig?: ComplexOperationConfig;
  complexOpEval?: ComplexOperationEvaluation | null;
  complexNumbersGuides?: ComplexNumbersGuideConfig;
  onSelectComplexNumber?: (id: string | null) => void;
  onAddComplexNumber?: (initial?: Partial<ComplexNumberObject>) => void;
  onUpdateComplexNumber?: (
    id: string,
    patch: Partial<ComplexNumberObject>,
  ) => void;
  onRemoveComplexNumber?: (id: string) => void;
  onUnlinkComplexNumber?: (id: string) => void;
  onUpdateComplexOpConfig?: (patch: Partial<ComplexOperationConfig>) => void;
  onUpdateComplexNumbersGuides?: (
    patch: Partial<ComplexNumbersGuideConfig>,
  ) => void;
  onSaveComplexOpIndependent?: () => void;
  onSaveComplexOpLinked?: () => void;
}

function Section({
  title,
  defaultOpen = false,
  summary,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  summary?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-text/12 dark:border-white/12">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-text/3 dark:hover:bg-white/4 focus-visible:outline-2 focus-visible:outline-secondary"
      >
        <span className="text-xs font-semibold uppercase tracking-wider text-text/75">
          {title}
        </span>
        <span className="flex items-center gap-2 text-[11px] text-text/50 tabular-nums shrink-0">
          {summary && <span>{summary}</span>}
          <span aria-hidden="true">{open ? "−" : "+"}</span>
        </span>
      </button>
      {open && (
        <div className="px-3.5 pb-3.5 pt-0.5 space-y-2.5">{children}</div>
      )}
    </div>
  );
}

function SliderRow({
  label,
  value,
  defaultValue,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  defaultValue?: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <div className="flex items-center justify-between text-[11px] text-text/75 mb-0.5">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-text/90">
          {format ? format(value) : value.toFixed(2)}
        </span>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onChange}
        className="w-full h-1.5 accent-secondary cursor-pointer"
      />
    </label>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs text-text/85 cursor-pointer select-none">
      <span className="min-w-0">
        {label}
        {hint && (
          <span className="ml-1.5 text-[11px] text-text/50">{hint}</span>
        )}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 accent-secondary shrink-0"
      />
    </label>
  );
}

function NumField({
  label,
  value,
  step = 0.2,
  precision = 3,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  precision?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-[10px] font-mono text-text/60">{label}</span>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? Number(value.toFixed(precision)) : 0}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="w-full min-w-0 rounded-sm border border-text/18 dark:border-white/18 bg-primary px-1.5 py-1 text-[11px] font-mono tabular-nums text-text focus:border-secondary focus:outline-none"
      />
    </label>
  );
}

export default function ComplexControlsPanel({
  expression,
  compiled,
  activeEvaluator,
  angleUnit,
  renderConfig,
  featureConfig,
  features,
  selectedFeatureId,
  inspectionConfig,
  pins,
  contours,
  selectedContourId,
  contourTool,
  hasDraftVertices,
  integrationConfig,
  contourResults,
  onExpressionChange,
  onUpdateRender,
  onUpdateFeatureConfig,
  onSelectFeature,
  onUpdateInspectionConfig,
  onRemovePin,
  onClearPins,
  onSetContourTool,
  onFinishContourDraft,
  onCancelContourDraft,
  onAddQuickContour,
  onSelectContour,
  onUpdateContour,
  onReverseContour,
  onDuplicateContour,
  onRemoveContour,
  onRemoveContourVertex,
  onUpdateIntegrationConfig,
  onEnterContourMode,
  complexDim = "2d",
  complex3dConfig,
  onUpdateComplex3d,
  domainMode3d = "dynamic",
  bounds3d = DEFAULT_BOUNDS_3D,
  activeBounds3d = DEFAULT_BOUNDS_3D,
  onChangeDomainMode3d,
  onUpdateBounds3d,
  params,
  complexMode = "domain",
  onChangeComplexMode,
  fractalConfig,
  compiledFractal,
  onUpdateFractal,
  onSelectFractalPreset,
  onResetFractalView,
  complexNumbers,
  resolvedComplexNumbers,
  resolvedComplexMap,
  selectedComplexNumberId,
  complexOpConfig,
  complexOpEval,
  complexNumbersGuides,
  onSelectComplexNumber,
  onAddComplexNumber,
  onUpdateComplexNumber,
  onRemoveComplexNumber,
  onUnlinkComplexNumber,
  onUpdateComplexOpConfig,
  onUpdateComplexNumbersGuides,
  onSaveComplexOpIndependent,
  onSaveComplexOpLinked,
}: ComplexControlsPanelProps) {
  const [exprInputMode, setExprInputMode] = useState<"canvas" | "raw">(
    "canvas",
  );
  const [fractalInputMode, setFractalInputMode] = useState<"canvas" | "raw">(
    "raw",
  );
  const [showCustomDerivs, setShowCustomDerivs] = useState(false);
  const complexParamNames = params
    ? extractParametersFromExpression(expression, "complex")
    : [];
  const fractalParamNames =
    params && fractalConfig
      ? extractParametersFromExpression(
          fractalConfig.formula,
          "complex",
        ).filter((name) => !FRACTAL_RESERVED_SYMBOLS.has(name))
      : [];
  const activeFractalPreset = fractalConfig
    ? getFractalPresetById(fractalConfig.presetId)
    : null;
  const prec = inspectionConfig.precision;
  const selectedFeature =
    features.find((f) => f.id === selectedFeatureId) ?? null;
  const selectedContour =
    contours.find((c) => c.id === selectedContourId) ?? null;
  const selectedResult = selectedContour
    ? (contourResults.get(selectedContour.id) ?? null)
    : null;

  const counts = {
    zero: features.filter((f) => f.kind === "zero").length,
    pole: features.filter((f) => f.kind === "pole").length,
    critical: features.filter((f) => f.kind === "critical").length,
    singularity: features.filter(
      (f) => f.kind === "singularity" || f.kind === "branch",
    ).length,
  };

  const isFractal =
    complexMode === "fractal" &&
    Boolean(fractalConfig && compiledFractal && onUpdateFractal);
  const isNumbers =
    complexMode === "numbers" &&
    Boolean(
      complexNumbers &&
      resolvedComplexNumbers &&
      resolvedComplexMap &&
      complexOpConfig &&
      complexOpEval &&
      complexNumbersGuides,
    );

  return (
    <div className="divide-y-0 text-text">
      {/* Top-level Complex Workspace Mode Toggle */}
      {onChangeComplexMode && (
        <div className="border-b border-text/12 dark:border-white/12 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text/70 whitespace-nowrap">
            Mode
          </span>
          <PlotSegmented<ComplexWorkspaceMode>
            size="xs"
            fullWidth={false}
            ariaLabel="Complex workspace mode"
            value={complexMode}
            onChange={onChangeComplexMode}
            options={[
              {
                value: "domain",
                label: "Domain",
                title: "Phase/modulus domain coloring of f(z)",
              },
              {
                value: "fractal",
                label: "Fractal",
                title:
                  "Escape-time and root-finding fractals in the complex plane",
              },
              {
                value: "numbers",
                label: "Numbers",
                title: "Interactive complex numbers and geometric arithmetic",
              },
            ]}
          />
        </div>
      )}

      {isNumbers &&
      complexNumbers &&
      resolvedComplexNumbers &&
      resolvedComplexMap &&
      complexOpConfig &&
      complexOpEval &&
      complexNumbersGuides &&
      onSelectComplexNumber &&
      onAddComplexNumber &&
      onUpdateComplexNumber &&
      onRemoveComplexNumber &&
      onUnlinkComplexNumber &&
      onUpdateComplexOpConfig &&
      onUpdateComplexNumbersGuides &&
      onSaveComplexOpIndependent &&
      onSaveComplexOpLinked ? (
        <ComplexNumbersPanel
          numbers={complexNumbers}
          resolvedNumbers={resolvedComplexNumbers}
          resolvedMap={resolvedComplexMap}
          selectedId={selectedComplexNumberId ?? null}
          opConfig={complexOpConfig}
          opEval={complexOpEval}
          guides={complexNumbersGuides}
          angleUnit={angleUnit}
          precision={prec}
          onSelectNumber={onSelectComplexNumber}
          onAddNumber={onAddComplexNumber}
          onUpdateNumber={onUpdateComplexNumber}
          onRemoveNumber={onRemoveComplexNumber}
          onUnlinkNumber={onUnlinkComplexNumber}
          onUpdateOpConfig={onUpdateComplexOpConfig}
          onUpdateGuides={onUpdateComplexNumbersGuides}
          onSaveResultAsIndependent={onSaveComplexOpIndependent}
          onSaveResultAsLinked={onSaveComplexOpLinked}
          onUpdatePrecision={(p) => onUpdateInspectionConfig({ precision: p })}
        />
      ) : isFractal && fractalConfig && compiledFractal && onUpdateFractal ? (
        <>
          {/* 1F. Collapsible Fractal Presets */}
          <Section
            title="Fractal Presets"
            defaultOpen={true}
            summary={activeFractalPreset?.name ?? "Custom"}
          >
            <div className="space-y-3">
              {(
                [
                  "mandelbrot",
                  "julia",
                  "rootFinding",
                ] as ComplexFractalCategory[]
              ).map((cat) => {
                const presets = COMPLEX_FRACTAL_PRESETS.filter(
                  (p) => p.category === cat,
                );
                return (
                  <div key={cat} className="space-y-1">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-text/55">
                      {COMPLEX_FRACTAL_CATEGORY_LABELS[cat]}
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      {presets.map((preset) => {
                        const active = fractalConfig.presetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            title={preset.description}
                            onClick={() => onSelectFractalPreset?.(preset.id)}
                            className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm border text-left transition-colors focus-visible:outline-2 focus-visible:outline-secondary ${
                              active
                                ? "border-secondary bg-secondary/10 text-secondary dark:border-indigo-400/70 dark:text-indigo-200 dark:bg-indigo-500/20"
                                : "border-text/15 dark:border-white/15 text-text/85 hover:bg-text/5 dark:hover:bg-white/10"
                            }`}
                          >
                            <span className="text-[11px] font-medium truncate">
                              {preset.name}
                            </span>
                            <span className="text-[10px] font-mono text-text/55 shrink-0 truncate max-w-[48%]">
                              {preset.formulaLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {activeFractalPreset && (
              <div className="rounded-sm border border-text/14 dark:border-white/14 bg-primary/50 p-2.5 space-y-1 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-text/90">
                    {activeFractalPreset.name}
                  </span>
                  <span className="font-mono text-[10px] text-text/60">
                    {activeFractalPreset.formulaLabel}
                  </span>
                </div>
                <p className="text-text/75 leading-snug">
                  {activeFractalPreset.description}
                </p>
                <p className="text-[10.5px] text-text/60 leading-snug">
                  {activeFractalPreset.characteristics}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5 text-[10.5px] font-mono tabular-nums text-text/60">
              <span>
                [{fractalConfig.recommendedViewport.xMin.toFixed(2)},{" "}
                {fractalConfig.recommendedViewport.xMax.toFixed(2)}] × [
                {fractalConfig.recommendedViewport.yMin.toFixed(2)},{" "}
                {fractalConfig.recommendedViewport.yMax.toFixed(2)}]
              </span>
              {onResetFractalView && (
                <button
                  type="button"
                  onClick={onResetFractalView}
                  className="font-sans text-[11px] font-medium text-secondary hover:underline shrink-0"
                >
                  Reset View
                </button>
              )}
            </div>
          </Section>

          {/* 2F. Iteration / Root Formula & Parameters */}
          <Section
            title="Iteration & Parameters"
            defaultOpen={true}
            summary={
              fractalConfig.method === "escapeTime"
                ? `N≤${fractalConfig.maxIterations}`
                : `${fractalConfig.method} · N≤${fractalConfig.maxIterations}`
            }
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium text-text/55">
                  {fractalConfig.method === "escapeTime"
                    ? "Iteration step zₙ₊₁"
                    : "Root target f(z) = 0"}
                </span>
                <PlotSegmented<"canvas" | "raw">
                  size="xs"
                  fullWidth={false}
                  ariaLabel="Fractal formula input mode"
                  value={fractalInputMode}
                  onChange={setFractalInputMode}
                  options={[
                    { value: "canvas", label: "Canvas" },
                    { value: "raw", label: "Raw" },
                  ]}
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-mono text-text/60 shrink-0">
                  {fractalConfig.method === "escapeTime" ? "zₙ₊₁ =" : "f(z) ="}
                </span>
                {fractalInputMode === "canvas" ? (
                  <CanvasMathInput
                    ariaLabel="Fractal formula expression"
                    keyboardLabel={
                      fractalConfig.method === "escapeTime" ? "z_{n+1}" : "f(z)"
                    }
                    value={fractalConfig.formula}
                    onChange={(val) =>
                      onUpdateFractal({
                        formula: val,
                        presetId: null,
                        usesPrevState: /\b(z_prev|zprev)\b/.test(val),
                        ...(fractalConfig.method !== "escapeTime"
                          ? { derivFormula: "", secondDerivFormula: "" }
                          : {}),
                      })
                    }
                    placeholder="z^2 + c"
                    hasError={Boolean(compiledFractal.error)}
                    compact={true}
                  />
                ) : (
                  <input
                    type="text"
                    value={fractalConfig.formula}
                    onChange={(e) => {
                      const val = e.target.value;
                      onUpdateFractal({
                        formula: val,
                        presetId: null,
                        usesPrevState: /\b(z_prev|zprev)\b/.test(val),
                        ...(fractalConfig.method !== "escapeTime"
                          ? { derivFormula: "", secondDerivFormula: "" }
                          : {}),
                      });
                    }}
                    spellCheck={false}
                    aria-label="Fractal formula expression"
                    className={`w-full min-w-0 rounded-sm border bg-primary px-2 py-1 text-xs font-mono text-text focus:border-secondary focus:outline-none ${
                      compiledFractal.error
                        ? "border-red-500/70 dark:border-red-400/70"
                        : "border-text/20 dark:border-white/20"
                    }`}
                    placeholder="z^2 + c"
                  />
                )}
              </div>

              {compiledFractal.error ? (
                <p className="text-[11px] text-red-600 dark:text-red-400">
                  {compiledFractal.error}
                </p>
              ) : (
                fractalInputMode === "raw" &&
                compiledFractal.stepCompiled.tex && (
                  <div className="overflow-x-auto py-1 text-xs text-text/85">
                    <Tex errorColor="#ef4444">
                      {`${fractalConfig.method === "escapeTime" ? "z_{n+1}" : "f(z)"} = ${compiledFractal.stepCompiled.tex}`}
                    </Tex>
                  </div>
                )
              )}

              {params && fractalParamNames.length > 0 && (
                <InlineParameterSliders
                  paramNames={fractalParamNames}
                  params={params}
                />
              )}
            </div>

            <div>
              <span className="block text-[11px] text-text/65 mb-1">
                Iteration method
              </span>
              <div className="grid grid-cols-4 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
                {(
                  [
                    { id: "escapeTime", label: "Escape" },
                    { id: "newton", label: "Newton" },
                    { id: "nova", label: "Nova" },
                    { id: "halley", label: "Halley" },
                  ] as Array<{ id: ComplexFractalMethod; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={fractalConfig.method === m.id}
                    onClick={() =>
                      onUpdateFractal({
                        method: m.id,
                        planeRole:
                          m.id === "escapeTime"
                            ? fractalConfig.usePixelAsC
                              ? "parameter"
                              : "dynamical"
                            : m.id === "nova"
                              ? "parameter"
                              : "rootFinding",
                        heightMode:
                          m.id === "escapeTime"
                            ? "smoothEscape"
                            : "convergence",
                      })
                    }
                    className={`px-1.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      fractalConfig.method === m.id
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] text-text/65 mb-1">
                Plane role (pixel z)
              </span>
              <div className="grid grid-cols-2 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
                <button
                  type="button"
                  aria-pressed={fractalConfig.usePixelAsC}
                  onClick={() =>
                    onUpdateFractal({
                      usePixelAsC: true,
                      planeRole: "parameter",
                    })
                  }
                  className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    fractalConfig.usePixelAsC
                      ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                      : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                  }`}
                >
                  c = pixel (Parameter)
                </button>
                <button
                  type="button"
                  aria-pressed={!fractalConfig.usePixelAsC}
                  onClick={() =>
                    onUpdateFractal({
                      usePixelAsC: false,
                      planeRole:
                        fractalConfig.method === "escapeTime"
                          ? "dynamical"
                          : "rootFinding",
                    })
                  }
                  className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    !fractalConfig.usePixelAsC
                      ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                      : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                  }`}
                >
                  z₀ = pixel (Dynamical)
                </button>
              </div>
            </div>

            {!fractalConfig.usePixelAsC ? (
              <div className="grid grid-cols-2 gap-1.5">
                <NumField
                  label="Re(c)"
                  value={fractalConfig.c.re}
                  step={0.01}
                  precision={4}
                  onChange={(re) =>
                    onUpdateFractal({ c: { ...fractalConfig.c, re } })
                  }
                />
                <NumField
                  label="Im(c)"
                  value={fractalConfig.c.im}
                  step={0.01}
                  precision={4}
                  onChange={(im) =>
                    onUpdateFractal({ c: { ...fractalConfig.c, im } })
                  }
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                <NumField
                  label="Re(z₀)"
                  value={fractalConfig.z0.re}
                  step={0.05}
                  precision={4}
                  onChange={(re) =>
                    onUpdateFractal({ z0: { ...fractalConfig.z0, re } })
                  }
                />
                <NumField
                  label="Im(z₀)"
                  value={fractalConfig.z0.im}
                  step={0.05}
                  precision={4}
                  onChange={(im) =>
                    onUpdateFractal({ z0: { ...fractalConfig.z0, im } })
                  }
                />
              </div>
            )}

            {(/\bp\b/.test(fractalConfig.formula) ||
              fractalConfig.usesPrevState) && (
              <div className="grid grid-cols-2 gap-1.5">
                <NumField
                  label={
                    fractalConfig.usesPrevState ? "Re(p) memory" : "Re(p) power"
                  }
                  value={fractalConfig.p.re}
                  step={0.1}
                  precision={4}
                  onChange={(re) =>
                    onUpdateFractal({ p: { ...fractalConfig.p, re } })
                  }
                />
                <NumField
                  label={
                    fractalConfig.usesPrevState ? "Im(p) memory" : "Im(p) power"
                  }
                  value={fractalConfig.p.im}
                  step={0.05}
                  precision={4}
                  onChange={(im) =>
                    onUpdateFractal({ p: { ...fractalConfig.p, im } })
                  }
                />
              </div>
            )}

            {fractalConfig.method !== "escapeTime" && (
              <div className="grid grid-cols-2 gap-1.5">
                <NumField
                  label="Re(a) relaxation"
                  value={fractalConfig.relaxation.re}
                  step={0.05}
                  precision={4}
                  onChange={(re) =>
                    onUpdateFractal({
                      relaxation: { ...fractalConfig.relaxation, re },
                    })
                  }
                />
                <NumField
                  label="Im(a) relaxation"
                  value={fractalConfig.relaxation.im}
                  step={0.05}
                  precision={4}
                  onChange={(im) =>
                    onUpdateFractal({
                      relaxation: { ...fractalConfig.relaxation, im },
                    })
                  }
                />
              </div>
            )}

            <SliderRow
              label="Max iterations"
              value={fractalConfig.maxIterations}
              min={16}
              max={600}
              step={4}
              format={(v) => `${Math.round(v)}`}
              onChange={(v) =>
                onUpdateFractal({ maxIterations: Math.round(v) })
              }
            />

            {fractalConfig.method === "escapeTime" ? (
              <SliderRow
                label="Escape radius"
                value={Math.min(64, fractalConfig.escapeRadius)}
                min={2}
                max={64}
                step={1}
                format={(v) => v.toFixed(0)}
                onChange={(v) => onUpdateFractal({ escapeRadius: v })}
              />
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <NumField
                    label="Tolerance (log₁₀)"
                    value={Math.log10(
                      Math.max(1e-9, fractalConfig.convergenceTolerance),
                    )}
                    step={0.5}
                    precision={2}
                    onChange={(exp) =>
                      onUpdateFractal({
                        convergenceTolerance: Math.pow(
                          10,
                          Math.max(-9, Math.min(-1, exp)),
                        ),
                      })
                    }
                  />
                  <NumField
                    label="Divergence radius"
                    value={fractalConfig.escapeRadius}
                    step={100}
                    precision={0}
                    onChange={(v) =>
                      onUpdateFractal({ escapeRadius: Math.max(4, v) })
                    }
                  />
                </div>
                <div className="pt-1 border-t border-text/10 dark:border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-text/65">
                      {compiledFractal.hasExplicitDeriv
                        ? "Using explicit analytic derivatives"
                        : "Using finite-difference f'(z), f''(z)"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCustomDerivs((v) => !v)}
                      className="text-secondary hover:underline"
                    >
                      {showCustomDerivs ? "Hide" : "Edit f', f''"}
                    </button>
                  </div>
                  {showCustomDerivs && (
                    <div className="space-y-1.5">
                      <label className="block">
                        <span className="text-[10px] font-mono text-text/60">
                          f&apos;(z) (optional — blank for central difference)
                        </span>
                        <input
                          type="text"
                          value={fractalConfig.derivFormula}
                          onChange={(e) =>
                            onUpdateFractal({ derivFormula: e.target.value })
                          }
                          spellCheck={false}
                          placeholder="auto finite difference"
                          className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-[11px] font-mono text-text focus:border-secondary focus:outline-none"
                        />
                      </label>
                      {fractalConfig.method === "halley" && (
                        <label className="block">
                          <span className="text-[10px] font-mono text-text/60">
                            f&apos;&apos;(z) (optional — blank for central
                            difference)
                          </span>
                          <input
                            type="text"
                            value={fractalConfig.secondDerivFormula}
                            onChange={(e) =>
                              onUpdateFractal({
                                secondDerivFormula: e.target.value,
                              })
                            }
                            spellCheck={false}
                            placeholder="auto finite difference"
                            className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-[11px] font-mono text-text focus:border-secondary focus:outline-none"
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </Section>

          {/* 3F. Fractal Coloring */}
          <Section
            title="Fractal Coloring"
            defaultOpen={true}
            summary={
              fractalConfig.method === "escapeTime"
                ? fractalConfig.colorRamp
                : fractalConfig.rootColorMode === "basinHue"
                  ? "Basin hue"
                  : fractalConfig.colorRamp
            }
          >
            {fractalConfig.method !== "escapeTime" && (
              <div>
                <span className="block text-[11px] text-text/65 mb-1">
                  Root basin palette
                </span>
                <div className="grid grid-cols-2 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
                  {(
                    [
                      { id: "basinHue", label: "Distinct root hues" },
                      { id: "rampByRoot", label: "Color ramp" },
                    ] as Array<{
                      id: ComplexFractalRootColorMode;
                      label: string;
                    }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={fractalConfig.rootColorMode === opt.id}
                      onClick={() => onUpdateFractal({ rootColorMode: opt.id })}
                      className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                        fractalConfig.rootColorMode === opt.id
                          ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                          : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(fractalConfig.method === "escapeTime" ||
              fractalConfig.rootColorMode === "rampByRoot") && (
              <>
                <RampSelect
                  value={fractalConfig.colorRamp}
                  reverse={fractalConfig.reverseRamp}
                  onChange={(colorRamp) => onUpdateFractal({ colorRamp })}
                />
                <ToggleRow
                  label="Reverse color ramp"
                  checked={fractalConfig.reverseRamp}
                  onChange={(reverseRamp) => onUpdateFractal({ reverseRamp })}
                />
              </>
            )}

            {fractalConfig.method === "escapeTime" ? (
              <>
                <SliderRow
                  label="Color cycles"
                  value={fractalConfig.colorCycles}
                  defaultValue={1.5}
                  min={0.25}
                  max={8}
                  step={0.25}
                  onChange={(colorCycles) => onUpdateFractal({ colorCycles })}
                />
                <ToggleRow
                  label="Smooth escape shading"
                  checked={fractalConfig.smoothColoring}
                  onChange={(smoothColoring) =>
                    onUpdateFractal({ smoothColoring })
                  }
                />
                <div>
                  <span className="block text-[11px] text-text/65 mb-1">
                    Bounded interior fill
                  </span>
                  <div className="grid grid-cols-3 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
                    {(
                      [
                        { id: "black", label: "Black" },
                        { id: "slate", label: "Slate" },
                        { id: "finalArg", label: "Final arg" },
                      ] as Array<{
                        id: ComplexFractalInteriorMode;
                        label: string;
                      }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={fractalConfig.interiorMode === m.id}
                        onClick={() => onUpdateFractal({ interiorMode: m.id })}
                        className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                          fractalConfig.interiorMode === m.id
                            ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                            : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <ToggleRow
                  label="Convergence-speed shading"
                  checked={fractalConfig.convergenceShading}
                  onChange={(convergenceShading) =>
                    onUpdateFractal({ convergenceShading })
                  }
                />
                {fractalConfig.convergenceShading && (
                  <SliderRow
                    label="Shading depth"
                    value={fractalConfig.convergenceStrength}
                    defaultValue={0.65}
                    min={0}
                    max={1}
                    step={0.02}
                    onChange={(convergenceStrength) =>
                      onUpdateFractal({ convergenceStrength })
                    }
                  />
                )}
              </>
            )}

            <div className="pt-1 border-t border-text/10 dark:border-white/10">
              <span className="block text-[11px] text-text/65 mb-1">
                Domain grid overlay
              </span>
              <div className="grid grid-cols-3 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
                {(
                  [
                    { id: "none", label: "None" },
                    { id: "cartesian", label: "Cartesian" },
                    { id: "polar", label: "Polar" },
                  ] as Array<{ id: ComplexDomainGridMode; label: string }>
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={renderConfig.domainGrid === g.id}
                    onClick={() => onUpdateRender({ domainGrid: g.id })}
                    className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                      renderConfig.domainGrid === g.id
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </Section>
        </>
      ) : (
        /* 1. Complex Expression & Presets (Domain Coloring Mode) */
        <Section title="Complex Function" defaultOpen={true} summary="f(z)">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-medium text-text/55">
                Input mode
              </span>
              <PlotSegmented<"canvas" | "raw">
                size="xs"
                fullWidth={false}
                ariaLabel="Complex expression input mode"
                value={exprInputMode}
                onChange={setExprInputMode}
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

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-mono text-text/60 shrink-0">
                f(z) =
              </span>
              {exprInputMode === "canvas" ? (
                <CanvasMathInput
                  ariaLabel="Complex function expression"
                  keyboardLabel="f(z)"
                  value={expression}
                  onChange={onExpressionChange}
                  placeholder="(z^2 - 1) / (z^2 + 1)"
                  hasError={Boolean(compiled.error)}
                  compact={true}
                />
              ) : (
                <input
                  type="text"
                  value={expression}
                  onChange={(e) => onExpressionChange(e.target.value)}
                  spellCheck={false}
                  aria-label="Complex function expression"
                  className={`w-full min-w-0 rounded-sm border bg-primary px-2 py-1 text-xs font-mono text-text focus:border-secondary focus:outline-none ${
                    compiled.error
                      ? "border-red-500/70 dark:border-red-400/70"
                      : "border-text/20 dark:border-white/20"
                  }`}
                  placeholder="(z^2 - 1) / (z^2 + 1)"
                />
              )}
            </div>

            {compiled.error ? (
              <p className="text-[11px] text-red-600 dark:text-red-400">
                {compiled.error}
              </p>
            ) : (
              exprInputMode === "raw" &&
              compiled.tex && (
                <div className="overflow-x-auto py-1 text-xs text-text/85">
                  <Tex errorColor="#ef4444">{`f(z) = ${compiled.tex}`}</Tex>
                </div>
              )
            )}

            {params && complexParamNames.length > 0 && (
              <InlineParameterSliders
                paramNames={complexParamNames}
                params={params}
              />
            )}

            {compiled.ok && compiled.meta.usesNonHolomorphic && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Contains non-holomorphic operation(s):{" "}
                {compiled.meta.nonHolomorphicOps.join(", ")}.
              </p>
            )}
            {compiled.ok && compiled.meta.branchSources.length > 0 && (
              <p className="text-[11px] text-text/60">
                Principal branch: arg ∈ (−π, π]. Cuts:{" "}
                {compiled.meta.branchSources.join(", ")}.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1">
            {DEFAULT_COMPLEX_PRESETS.map((preset) => {
              const active = expression.trim() === preset.expression;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => onExpressionChange(preset.expression)}
                  className={`px-2 py-1 text-[11px] font-mono rounded-sm border text-left truncate transition-colors focus-visible:outline-2 focus-visible:outline-secondary ${
                    active
                      ? "border-secondary bg-secondary/10 text-secondary dark:border-indigo-400/70 dark:text-indigo-200 dark:bg-indigo-500/20"
                      : "border-text/15 dark:border-white/15 text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {/* 1b. 3D Complex Surface Relief Controls */}
      {!isNumbers &&
        complexDim === "3d" &&
        complex3dConfig &&
        onUpdateComplex3d && (
          <Section
            title="3D Height & Surface"
            defaultOpen={true}
            summary={
              isFractal && fractalConfig
                ? fractalConfig.heightMode
                : complex3dConfig.heightMode === "abs"
                  ? "|f(z)|"
                  : complex3dConfig.heightMode === "logAbs"
                    ? "log|f|"
                    : complex3dConfig.heightMode === "re"
                      ? "Re(f)"
                      : "Im(f)"
            }
          >
            {isFractal && fractalConfig && onUpdateFractal ? (
              <div
                role="group"
                aria-label="Fractal 3D height mapping"
                className="grid grid-cols-2 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden"
              >
                {(fractalConfig.method === "escapeTime"
                  ? ([
                      { id: "smoothEscape", label: "Smooth escape N" },
                      { id: "logEscape", label: "log(1 + N)" },
                    ] as Array<{ id: ComplexFractalHeightMode; label: string }>)
                  : ([
                      { id: "convergence", label: "Convergence speed" },
                      { id: "basin", label: "Root basin height" },
                    ] as Array<{ id: ComplexFractalHeightMode; label: string }>)
                ).map((opt) => {
                  const active = fractalConfig.heightMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateFractal({ heightMode: opt.id })}
                      className={`px-1.5 py-1 text-[11px] font-mono whitespace-nowrap transition-colors ${
                        active
                          ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                          : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                role="group"
                aria-label="3D height mapping"
                className="grid grid-cols-4 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden"
              >
                {(
                  [
                    { id: "logAbs", label: "log|f|" },
                    { id: "abs", label: "|f(z)|" },
                    { id: "re", label: "Re(f)" },
                    { id: "im", label: "Im(f)" },
                  ] as Array<{ id: ComplexHeightMode; label: string }>
                ).map((opt) => {
                  const active = complex3dConfig.heightMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateComplex3d({ heightMode: opt.id })}
                      className={`px-1.5 py-1 text-[11px] font-mono whitespace-nowrap transition-colors ${
                        active
                          ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                          : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            <SliderRow
              label="Height scale"
              value={complex3dConfig.heightScale}
              defaultValue={DEFAULT_COMPLEX_3D_CONFIG.heightScale}
              min={0.1}
              max={2.5}
              step={0.05}
              format={(v) => `${v.toFixed(2)}×`}
              onChange={(v) => onUpdateComplex3d({ heightScale: v })}
            />
            <SliderRow
              label="Pole clamp ceiling"
              value={complex3dConfig.clampMax}
              defaultValue={DEFAULT_COMPLEX_3D_CONFIG.clampMax}
              min={1.0}
              max={8.0}
              step={0.25}
              format={(v) => `±${v.toFixed(2)}`}
              onChange={(v) => onUpdateComplex3d({ clampMax: v })}
            />
            {(() => {
              const resRange = getMeshResolutionRange3D(activeBounds3d);
              const expValue = snapPowerOf2Exp3D(
                complex3dConfig.resolution,
                resRange.minExp,
                resRange.maxExp,
              );
              const defaultExp = snapPowerOf2Exp3D(
                resRange.recommended,
                resRange.minExp,
                resRange.maxExp,
              );
              return (
                <SliderRow
                  label="Mesh resolution"
                  value={expValue}
                  defaultValue={defaultExp}
                  min={resRange.minExp}
                  max={resRange.maxExp}
                  step={1}
                  format={(exp) => {
                    const n = 1 << Math.round(exp);
                    return `${n}×${n}`;
                  }}
                  onChange={(exp) =>
                    onUpdateComplex3d({ resolution: 1 << Math.round(exp) })
                  }
                />
              );
            })()}
            <SliderRow
              label="Surface opacity"
              value={complex3dConfig.opacity}
              defaultValue={DEFAULT_COMPLEX_3D_CONFIG.opacity}
              min={0.2}
              max={1}
              step={0.02}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => onUpdateComplex3d({ opacity: v })}
            />

            <div
              role="group"
              aria-label="Complex 3D render style"
              className="grid grid-cols-2 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden"
            >
              {(
                [
                  { id: "colormap", label: "Shaded color" },
                  { id: "wireframe", label: "Wireframe overlay" },
                ] as Array<{ id: "colormap" | "wireframe"; label: string }>
              ).map((st) => {
                const active = complex3dConfig.renderStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateComplex3d({ renderStyle: st.id })}
                    className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>

            <ToggleRow
              label="Surface height contours"
              checked={complex3dConfig.surfaceContours}
              onChange={(v) => onUpdateComplex3d({ surfaceContours: v })}
            />
            <ToggleRow
              label="Projected XY contours"
              checked={complex3dConfig.projectedContoursXY}
              onChange={(v) => onUpdateComplex3d({ projectedContoursXY: v })}
            />
            {(complex3dConfig.surfaceContours ||
              complex3dConfig.projectedContoursXY) && (
              <SliderRow
                label="Contour interval"
                value={complex3dConfig.contourInterval}
                defaultValue={DEFAULT_COMPLEX_3D_CONFIG.contourInterval}
                min={0.15}
                max={2.0}
                step={0.05}
                onChange={(v) => onUpdateComplex3d({ contourInterval: v })}
              />
            )}
          </Section>
        )}

      {complexDim === "3d" && onChangeDomainMode3d && onUpdateBounds3d && (
        <Section
          title="Axes & Bounds"
          defaultOpen={true}
          summary={domainMode3d === "dynamic" ? "Dynamic" : "Custom"}
        >
          <div
            role="group"
            aria-label="Complex 3D plot domain mode"
            className="grid grid-cols-2 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden"
          >
            {(
              [
                { id: "dynamic", label: "Dynamic" },
                { id: "custom", label: "Custom" },
              ] as Array<{ id: DomainMode3D; label: string }>
            ).map((dm) => {
              const active = domainMode3d === dm.id;
              return (
                <button
                  key={dm.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeDomainMode3d(dm.id)}
                  className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                      : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                  }`}
                >
                  {dm.label}
                </button>
              );
            })}
          </div>

          {domainMode3d === "dynamic" ? (
            <div className="space-y-1.5">
              <p className="text-[11px] text-text/60 leading-snug">
                Bounds follow camera zoom and pan automatically with a fixed
                aspect ratio.
              </p>
              <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums text-text/80 pt-0.5">
                <div>
                  <div className="text-text/50">x</div>
                  <div>
                    [{activeBounds3d.xMin.toFixed(1)},{" "}
                    {activeBounds3d.xMax.toFixed(1)}]
                  </div>
                </div>
                <div>
                  <div className="text-text/50">y</div>
                  <div>
                    [{activeBounds3d.yMin.toFixed(1)},{" "}
                    {activeBounds3d.yMax.toFixed(1)}]
                  </div>
                </div>
                <div>
                  <div className="text-text/50">z</div>
                  <div>
                    [{activeBounds3d.zMin.toFixed(1)},{" "}
                    {activeBounds3d.zMax.toFixed(1)}]
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateBounds3d(activeBounds3d);
                  onChangeDomainMode3d("custom");
                }}
                className="text-[11px] text-secondary hover:underline"
              >
                Lock current bounds as custom
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                <NumField
                  label="x min"
                  value={bounds3d.xMin}
                  onChange={(v) =>
                    onUpdateBounds3d({ xMin: Math.min(v, bounds3d.xMax - 0.5) })
                  }
                />
                <NumField
                  label="x max"
                  value={bounds3d.xMax}
                  onChange={(v) =>
                    onUpdateBounds3d({ xMax: Math.max(v, bounds3d.xMin + 0.5) })
                  }
                />
                <NumField
                  label="y min"
                  value={bounds3d.yMin}
                  onChange={(v) =>
                    onUpdateBounds3d({ yMin: Math.min(v, bounds3d.yMax - 0.5) })
                  }
                />
                <NumField
                  label="y max"
                  value={bounds3d.yMax}
                  onChange={(v) =>
                    onUpdateBounds3d({ yMax: Math.max(v, bounds3d.yMin + 0.5) })
                  }
                />
                <NumField
                  label="z min"
                  value={bounds3d.zMin}
                  onChange={(v) =>
                    onUpdateBounds3d({ zMin: Math.min(v, bounds3d.zMax - 0.5) })
                  }
                />
                <NumField
                  label="z max"
                  value={bounds3d.zMax}
                  onChange={(v) =>
                    onUpdateBounds3d({ zMax: Math.max(v, bounds3d.zMin + 0.5) })
                  }
                />
              </div>
              <button
                type="button"
                onClick={() => onUpdateBounds3d(DEFAULT_BOUNDS_3D)}
                className="text-[11px] text-secondary hover:underline"
              >
                Reset default bounds
              </button>
            </div>
          )}
        </Section>
      )}

      {/* 2. Domain Coloring & Color Space (Domain Mode Only) */}
      {!isFractal && !isNumbers && (
        <>
          <Section
            title="Color Mapping"
            defaultOpen={true}
            summary={renderConfig.colorSpace.toUpperCase()}
          >
            <div
              role="group"
              aria-label="Color space"
              className="grid grid-cols-3 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden"
            >
              {(
                [
                  { id: "oklch", label: "OKLCH" },
                  { id: "hsl", label: "HSL" },
                  { id: "hsv", label: "HSV" },
                ] as Array<{ id: ComplexColorSpace; label: string }>
              ).map((cs) => {
                const active = renderConfig.colorSpace === cs.id;
                return (
                  <button
                    key={cs.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateRender({ colorSpace: cs.id })}
                    className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {cs.label}
                  </button>
                );
              })}
            </div>

            <SliderRow
              label="Hue rotation"
              value={renderConfig.hueRotationDeg}
              defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.hueRotationDeg}
              min={-180}
              max={180}
              step={1}
              format={(v) => `${Math.round(v)}°`}
              onChange={(v) => onUpdateRender({ hueRotationDeg: v })}
            />

            {renderConfig.colorSpace === "oklch" && (
              <>
                <SliderRow
                  label="Perceptual lightness (L)"
                  value={renderConfig.oklchLightness}
                  defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.oklchLightness}
                  min={0.35}
                  max={0.88}
                  step={0.01}
                  onChange={(v) => onUpdateRender({ oklchLightness: v })}
                />
                <SliderRow
                  label="Chroma (C, gamut-mapped)"
                  value={renderConfig.oklchChroma}
                  defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.oklchChroma}
                  min={0.02}
                  max={0.24}
                  step={0.005}
                  format={(v) => v.toFixed(3)}
                  onChange={(v) => onUpdateRender({ oklchChroma: v })}
                />
              </>
            )}

            <ToggleRow
              label="Invert hue direction"
              checked={renderConfig.invertHue}
              onChange={(v) => onUpdateRender({ invertHue: v })}
            />
            <ToggleRow
              label="Show hue legend"
              checked={renderConfig.showHueLegend}
              onChange={(v) => onUpdateRender({ showHueLegend: v })}
            />
          </Section>

          {/* 3. Modulus Visualization & Contours */}
          <Section
            title="Modulus & Contours"
            defaultOpen={false}
            summary={renderConfig.modulusMode}
          >
            <div
              role="group"
              aria-label="Modulus mode"
              className="grid grid-cols-3 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden"
            >
              {(
                [
                  { id: "off", label: "Off" },
                  { id: "continuous", label: "Gradient" },
                  { id: "bands", label: "Log bands" },
                ] as Array<{ id: ComplexModulusMode; label: string }>
              ).map((m) => {
                const active = renderConfig.modulusMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateRender({ modulusMode: m.id })}
                    className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {renderConfig.modulusMode !== "off" && (
              <>
                <SliderRow
                  label={
                    renderConfig.modulusMode === "bands"
                      ? "Band frequency"
                      : "Gradient slope"
                  }
                  value={renderConfig.bandFrequency}
                  defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.bandFrequency}
                  min={0.25}
                  max={4}
                  step={0.05}
                  onChange={(v) => onUpdateRender({ bandFrequency: v })}
                />
                {renderConfig.modulusMode === "bands" && (
                  <SliderRow
                    label="Band contrast"
                    value={renderConfig.modulusContrast}
                    defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.modulusContrast}
                    min={0.05}
                    max={1}
                    step={0.02}
                    onChange={(v) => onUpdateRender({ modulusContrast: v })}
                  />
                )}
                <SliderRow
                  label="Modulation intensity"
                  value={renderConfig.modulusIntensity}
                  defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.modulusIntensity}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(v) => onUpdateRender({ modulusIntensity: v })}
                />
                <ToggleRow
                  label="Invert modulus shading"
                  checked={renderConfig.invertModulus}
                  onChange={(v) => onUpdateRender({ invertModulus: v })}
                />
              </>
            )}

            <div className="pt-1 border-t border-text/10 dark:border-white/10 space-y-2">
              <ToggleRow
                label="Constant |f(z)| contours"
                checked={renderConfig.showModulusContours}
                onChange={(v) => onUpdateRender({ showModulusContours: v })}
              />
              {renderConfig.showModulusContours && (
                <SliderRow
                  label="Modulus contour step (log₂)"
                  value={renderConfig.modulusContourSpacing}
                  defaultValue={
                    DEFAULT_COMPLEX_RENDER_CONFIG.modulusContourSpacing
                  }
                  min={0.25}
                  max={3}
                  step={0.05}
                  onChange={(v) => onUpdateRender({ modulusContourSpacing: v })}
                />
              )}
              <ToggleRow
                label="Constant arg(f(z)) contours"
                checked={renderConfig.showArgumentContours}
                onChange={(v) => onUpdateRender({ showArgumentContours: v })}
              />
              {renderConfig.showArgumentContours && (
                <SliderRow
                  label="Argument divisions"
                  value={renderConfig.argumentContourDivisions}
                  defaultValue={
                    DEFAULT_COMPLEX_RENDER_CONFIG.argumentContourDivisions
                  }
                  min={4}
                  max={36}
                  step={2}
                  format={(v) => `${Math.round(v)}`}
                  onChange={(v) =>
                    onUpdateRender({ argumentContourDivisions: v })
                  }
                />
              )}
            </div>
          </Section>

          {/* 4. Conformal Grid, Checkerboard & Derivative Modulation */}
          <Section
            title="Grids & Distortion"
            defaultOpen={false}
            summary={renderConfig.transformedPattern}
          >
            <div>
              <span className="block text-[11px] text-text/65 mb-1">
                Domain grid (input z-plane)
              </span>
              <div className="grid grid-cols-3 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
                {(
                  [
                    { id: "none", label: "None" },
                    { id: "cartesian", label: "Cartesian" },
                    { id: "polar", label: "Polar" },
                  ] as Array<{ id: ComplexDomainGridMode; label: string }>
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={renderConfig.domainGrid === g.id}
                    onClick={() => onUpdateRender({ domainGrid: g.id })}
                    className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                      renderConfig.domainGrid === g.id
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] text-text/65 mb-1">
                Transformed pattern (output w-plane)
              </span>
              <div className="grid grid-cols-2 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
                {(
                  [
                    { id: "none", label: "None" },
                    { id: "cartesian", label: "Re/Im grid" },
                    { id: "polar", label: "Polar grid" },
                    { id: "checkerboard", label: "Checkerboard" },
                  ] as Array<{ id: ComplexTransformedPattern; label: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={renderConfig.transformedPattern === p.id}
                    onClick={() => onUpdateRender({ transformedPattern: p.id })}
                    className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                      renderConfig.transformedPattern === p.id
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {renderConfig.transformedPattern !== "none" && (
              <>
                <SliderRow
                  label="Spacing (Δ)"
                  value={renderConfig.gridSpacing}
                  defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.gridSpacing}
                  min={0.1}
                  max={2.5}
                  step={0.05}
                  onChange={(v) => onUpdateRender({ gridSpacing: v })}
                />
                <SliderRow
                  label="Pattern density"
                  value={renderConfig.patternDensity}
                  defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.patternDensity}
                  min={0.25}
                  max={4}
                  step={0.05}
                  onChange={(v) => onUpdateRender({ patternDensity: v })}
                />
                <SliderRow
                  label="Contrast"
                  value={renderConfig.patternContrast}
                  defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.patternContrast}
                  min={0.05}
                  max={1}
                  step={0.02}
                  onChange={(v) => onUpdateRender({ patternContrast: v })}
                />
                <SliderRow
                  label="Opacity"
                  value={renderConfig.patternOpacity}
                  defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.patternOpacity}
                  min={0.05}
                  max={1}
                  step={0.02}
                  onChange={(v) => onUpdateRender({ patternOpacity: v })}
                />
                {renderConfig.transformedPattern === "polar" && (
                  <>
                    <ToggleRow
                      label="Logarithmic radial spacing"
                      checked={renderConfig.polarRadialLog}
                      onChange={(v) => onUpdateRender({ polarRadialLog: v })}
                    />
                    <SliderRow
                      label="Angular divisions"
                      value={renderConfig.polarAngularDivisions}
                      defaultValue={
                        DEFAULT_COMPLEX_RENDER_CONFIG.polarAngularDivisions
                      }
                      min={4}
                      max={36}
                      step={2}
                      format={(v) => `${Math.round(v)}`}
                      onChange={(v) =>
                        onUpdateRender({ polarAngularDivisions: v })
                      }
                    />
                  </>
                )}
                {renderConfig.transformedPattern === "checkerboard" && (
                  <div className="grid grid-cols-2 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
                    {(["lightness", "saturation"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        aria-pressed={renderConfig.checkerStyle === st}
                        onClick={() => onUpdateRender({ checkerStyle: st })}
                        className={`px-2 py-1 text-[11px] font-medium capitalize ${
                          renderConfig.checkerStyle === st
                            ? "bg-secondary text-white"
                            : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            <div className="pt-1 border-t border-text/10 dark:border-white/10 space-y-2">
              <ToggleRow
                label="Derivative saturation |f'(z)|"
                checked={renderConfig.derivativeModulation}
                onChange={(v) => onUpdateRender({ derivativeModulation: v })}
              />
              {renderConfig.derivativeModulation && (
                <>
                  <SliderRow
                    label="Low |f'| threshold"
                    value={renderConfig.derivLowThreshold}
                    defaultValue={
                      DEFAULT_COMPLEX_RENDER_CONFIG.derivLowThreshold
                    }
                    min={0.01}
                    max={2}
                    step={0.01}
                    onChange={(v) => onUpdateRender({ derivLowThreshold: v })}
                  />
                  <SliderRow
                    label="High |f'| threshold"
                    value={renderConfig.derivHighThreshold}
                    defaultValue={
                      DEFAULT_COMPLEX_RENDER_CONFIG.derivHighThreshold
                    }
                    min={1}
                    max={40}
                    step={0.5}
                    format={(v) => v.toFixed(1)}
                    onChange={(v) => onUpdateRender({ derivHighThreshold: v })}
                  />
                  <SliderRow
                    label="Attenuation strength"
                    value={renderConfig.derivStrength}
                    defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.derivStrength}
                    min={0}
                    max={1}
                    step={0.02}
                    onChange={(v) => onUpdateRender({ derivStrength: v })}
                  />
                  <SliderRow
                    label="Transition smoothness"
                    value={renderConfig.derivSmoothness}
                    defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.derivSmoothness}
                    min={0.1}
                    max={3}
                    step={0.05}
                    onChange={(v) => onUpdateRender({ derivSmoothness: v })}
                  />
                  <p className="text-[11px] text-text/55">
                    Magnitude |f&prime;(z)| highlights local scaling only; use
                    Conformality for Cauchy-Riemann checks.
                  </p>
                </>
              )}
            </div>
          </Section>

          {/* 5. Zeros, Poles, Singularities & Conformality */}
          <Section
            title="Features & Conformality"
            defaultOpen={false}
            summary={
              features.length > 0 ? `${features.length} found` : "opt-in"
            }
          >
            <div className="space-y-1.5">
              <ToggleRow
                label="Zeros  f(z) = 0"
                hint={`● ${counts.zero}`}
                checked={featureConfig.showZeros}
                onChange={(v) => onUpdateFeatureConfig({ showZeros: v })}
              />
              <ToggleRow
                label="Poles  (estimated order)"
                hint={`✕ ${counts.pole}`}
                checked={featureConfig.showPoles}
                onChange={(v) => onUpdateFeatureConfig({ showPoles: v })}
              />
              <ToggleRow
                label="Critical points  f'(z) = 0"
                hint={`◆ ${counts.critical}`}
                checked={featureConfig.showCritical}
                onChange={(v) => onUpdateFeatureConfig({ showCritical: v })}
              />
              <ToggleRow
                label="Singularities & branch pts"
                hint={`▲ ${counts.singularity}`}
                checked={featureConfig.showSingularities}
                onChange={(v) =>
                  onUpdateFeatureConfig({ showSingularities: v })
                }
              />
            </div>

            {(featureConfig.showZeros ||
              featureConfig.showPoles ||
              featureConfig.showCritical ||
              featureConfig.showSingularities) && (
              <div className="space-y-2 pt-1 border-t border-text/10 dark:border-white/10">
                <SliderRow
                  label="Scan resolution"
                  value={featureConfig.gridResolution}
                  defaultValue={DEFAULT_COMPLEX_FEATURE_CONFIG.gridResolution}
                  min={12}
                  max={34}
                  step={2}
                  format={(v) => `${Math.round(v)}×${Math.round(v)}`}
                  onChange={(v) => onUpdateFeatureConfig({ gridResolution: v })}
                />
                {features.length > 0 && (
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                    {features.map((f) => {
                      const active = f.id === selectedFeatureId;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => onSelectFeature(active ? null : f.id)}
                          className={`flex w-full items-center justify-between gap-2 px-2 py-1 text-[11px] rounded-sm border text-left transition-colors ${
                            active
                              ? "border-secondary bg-secondary/10"
                              : "border-text/12 dark:border-white/12 hover:bg-text/5 dark:hover:bg-white/5"
                          }`}
                        >
                          <span className="font-medium capitalize truncate">
                            {f.kind}
                            {f.order !== null ? ` (m=${f.order})` : ""}
                          </span>
                          <span className="font-mono tabular-nums text-text/75 shrink-0">
                            {formatComplexRect(f.z, 2)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {selectedFeature && (
                  <div className="border border-text/15 dark:border-white/15 bg-primary/60 p-2 text-[11px] space-y-0.5">
                    <div className="flex items-center justify-between font-medium capitalize">
                      <span>{selectedFeature.kind}</span>
                      <span className="text-text/60">
                        {selectedFeature.confidence}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums">
                      z = {formatComplexRect(selectedFeature.z, prec)}
                    </div>
                    <div className="text-text/70">{selectedFeature.note}</div>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-text/10 dark:border-white/10 space-y-2">
              <ToggleRow
                label="Conformality overlay (C-R)"
                checked={renderConfig.conformalityEnabled}
                onChange={(v) => onUpdateRender({ conformalityEnabled: v })}
              />
              {renderConfig.conformalityEnabled && (
                <>
                  <div className="grid grid-cols-3 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
                    {(
                      [
                        { id: "mask", label: "Regions" },
                        { id: "scale", label: "|f'|" },
                        { id: "rotation", label: "arg f'" },
                      ] as Array<{
                        id: ComplexConformalityOverlayMode;
                        label: string;
                      }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={renderConfig.conformalityMode === m.id}
                        onClick={() =>
                          onUpdateRender({ conformalityMode: m.id })
                        }
                        className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                          renderConfig.conformalityMode === m.id
                            ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                            : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <SliderRow
                    label="Derivative threshold |f'|"
                    value={renderConfig.conformalityThreshold}
                    defaultValue={
                      DEFAULT_COMPLEX_RENDER_CONFIG.conformalityThreshold
                    }
                    min={0.005}
                    max={1}
                    step={0.005}
                    format={(v) => v.toFixed(3)}
                    onChange={(v) =>
                      onUpdateRender({ conformalityThreshold: v })
                    }
                  />
                  <SliderRow
                    label="C-R residual tolerance"
                    value={renderConfig.crTolerance}
                    defaultValue={DEFAULT_COMPLEX_RENDER_CONFIG.crTolerance}
                    min={0.005}
                    max={0.25}
                    step={0.005}
                    format={(v) => v.toFixed(3)}
                    onChange={(v) => onUpdateRender({ crTolerance: v })}
                  />
                  <SliderRow
                    label="Overlay opacity"
                    value={renderConfig.conformalityOpacity}
                    defaultValue={
                      DEFAULT_COMPLEX_RENDER_CONFIG.conformalityOpacity
                    }
                    min={0.1}
                    max={0.95}
                    step={0.02}
                    onChange={(v) => onUpdateRender({ conformalityOpacity: v })}
                  />
                  <p className="text-[11px] text-text/60">
                    Green conformal · Amber critical · Red non-holomorphic ·
                    Slate uncertain.
                  </p>
                </>
              )}
            </div>
          </Section>

          {/* 6. Inspection & Precision */}
          <Section
            title="Inspection & Pins"
            defaultOpen={false}
            summary={pins.length > 0 ? `${pins.length} pinned` : `${prec} dp`}
          >
            <SliderRow
              label="Decimal precision"
              value={inspectionConfig.precision}
              defaultValue={DEFAULT_COMPLEX_INSPECTION_CONFIG.precision}
              min={2}
              max={8}
              step={1}
              format={(v) => `${Math.round(v)} digits`}
              onChange={(v) =>
                onUpdateInspectionConfig({ precision: Math.round(v) })
              }
            />
            <ToggleRow
              label="Show polar form |f|·e^(iθ)"
              checked={inspectionConfig.showPolar}
              onChange={(v) => onUpdateInspectionConfig({ showPolar: v })}
            />
            <ToggleRow
              label="Show derivative f'(z)"
              checked={inspectionConfig.showDerivative}
              onChange={(v) => onUpdateInspectionConfig({ showDerivative: v })}
            />

            {pins.length > 0 ? (
              <div className="space-y-1.5 pt-1 border-t border-text/10 dark:border-white/10">
                <div className="flex items-center justify-between text-[11px] text-text/60">
                  <span>Pinned points</span>
                  <button
                    type="button"
                    onClick={onClearPins}
                    className="underline hover:text-text"
                  >
                    Clear all
                  </button>
                </div>
                {pins.map((pin) => {
                  const w: Complex | null = activeEvaluator
                    ? activeEvaluator(pin.z)
                    : null;
                  return (
                    <div
                      key={pin.id}
                      className="border border-text/12 dark:border-white/12 p-2 text-[11px] font-mono tabular-nums space-y-0.5"
                    >
                      <div className="flex items-center justify-between font-sans font-medium">
                        <span>{pin.label}</span>
                        <button
                          type="button"
                          onClick={() => onRemovePin(pin.id)}
                          className="text-text/50 hover:text-red-600"
                          aria-label={`Remove ${pin.label}`}
                        >
                          Remove
                        </button>
                      </div>
                      <div>z = {formatComplexRect(pin.z, prec)}</div>
                      <div>
                        f ={" "}
                        {w && cIsFinite(w)
                          ? formatComplexRect(w, prec)
                          : "undefined"}
                      </div>
                      {inspectionConfig.showPolar && w && cIsFinite(w) && (
                        <div className="text-text/70">
                          {formatComplexPolar(w, angleUnit, prec)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-text/55">
                Switch to Inspect/Pin mode and click the complex plane to pin
                points.
              </p>
            )}
          </Section>

          {/* 7. Interactive Contour Integration */}
          <Section
            title="Contour Integration"
            defaultOpen={false}
            summary={contours.length > 0 ? `${contours.length}` : "none"}
          >
            <div className="grid grid-cols-4 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden">
              {(
                [
                  { id: "select", label: "Edit" },
                  { id: "polyline", label: "Line" },
                  { id: "polygon", label: "Poly" },
                  { id: "circle", label: "Circle" },
                ] as Array<{ id: ComplexContourTool; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={contourTool === t.id}
                  onClick={() => {
                    onSetContourTool(t.id);
                    onEnterContourMode();
                  }}
                  className={`px-1.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    contourTool === t.id
                      ? "bg-secondary text-white"
                      : "text-text/75 hover:bg-text/5 dark:hover:bg-white/10"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {hasDraftVertices && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onFinishContourDraft}
                  className="flex-1 px-2 py-1 text-[11px] font-medium bg-secondary text-white rounded-sm hover:opacity-90"
                >
                  Finish path
                </button>
                <button
                  type="button"
                  onClick={onCancelContourDraft}
                  className="px-2 py-1 text-[11px] font-medium border border-text/20 dark:border-white/20 rounded-sm hover:bg-text/5 dark:hover:bg-white/10"
                >
                  Cancel
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => onAddQuickContour("circle")}
                className="px-2 py-1 text-[11px] border border-text/15 dark:border-white/15 rounded-sm hover:bg-text/5 dark:hover:bg-white/10"
              >
                + Circle
              </button>
              <button
                type="button"
                onClick={() => onAddQuickContour("polygon")}
                className="px-2 py-1 text-[11px] border border-text/15 dark:border-white/15 rounded-sm hover:bg-text/5 dark:hover:bg-white/10"
              >
                + Polygon
              </button>
              <button
                type="button"
                onClick={() => onAddQuickContour("polyline")}
                className="px-2 py-1 text-[11px] border border-text/15 dark:border-white/15 rounded-sm hover:bg-text/5 dark:hover:bg-white/10"
              >
                + Polyline
              </button>
            </div>

            {contours.length > 0 && (
              <div className="space-y-1">
                {contours.map((c) => {
                  const active = c.id === selectedContourId;
                  return (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1 text-[11px] rounded-sm border ${
                        active
                          ? "border-secondary bg-secondary/10"
                          : "border-text/12 dark:border-white/12"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectContour(c.id)}
                        className="flex-1 min-w-0 text-left truncate"
                      >
                        <span className="font-medium">{c.name}</span>
                        <span className="ml-1.5 text-text/55">
                          {c.kind} · {c.orientation.toUpperCase()}
                        </span>
                      </button>
                      <input
                        type="checkbox"
                        aria-label={`Show ${c.name}`}
                        checked={c.visible}
                        onChange={(e) =>
                          onUpdateContour(c.id, { visible: e.target.checked })
                        }
                        className="h-3 w-3 accent-secondary shrink-0"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {selectedContour && (
              <div className="border border-text/15 dark:border-white/15 p-2.5 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold">{selectedContour.name}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onReverseContour(selectedContour.id)}
                      className="px-1.5 py-0.5 border border-text/15 dark:border-white/15 rounded-sm hover:bg-text/5 dark:hover:bg-white/10"
                    >
                      Reverse
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateContour(selectedContour.id)}
                      className="px-1.5 py-0.5 border border-text/15 dark:border-white/15 rounded-sm hover:bg-text/5 dark:hover:bg-white/10"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveContour(selectedContour.id)}
                      className="px-1.5 py-0.5 border border-red-500/30 text-red-600 dark:text-red-400 rounded-sm hover:bg-red-500/10"
                    >
                      Del
                    </button>
                  </div>
                </div>

                {selectedContour.kind === "circle" ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    <label className="block">
                      <span className="text-text/60">Re(c)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={Number(selectedContour.center.re.toFixed(3))}
                        onChange={(e) =>
                          onUpdateContour(selectedContour.id, {
                            center: {
                              ...selectedContour.center,
                              re: Number(e.target.value) || 0,
                            },
                          })
                        }
                        className="w-full px-1 py-0.5 border border-text/20 dark:border-white/20 bg-primary font-mono tabular-nums"
                      />
                    </label>
                    <label className="block">
                      <span className="text-text/60">Im(c)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={Number(selectedContour.center.im.toFixed(3))}
                        onChange={(e) =>
                          onUpdateContour(selectedContour.id, {
                            center: {
                              ...selectedContour.center,
                              im: Number(e.target.value) || 0,
                            },
                          })
                        }
                        className="w-full px-1 py-0.5 border border-text/20 dark:border-white/20 bg-primary font-mono tabular-nums"
                      />
                    </label>
                    <label className="block">
                      <span className="text-text/60">Radius</span>
                      <input
                        type="number"
                        step="0.1"
                        min="0.05"
                        value={Number(selectedContour.radius.toFixed(3))}
                        onChange={(e) =>
                          onUpdateContour(selectedContour.id, {
                            radius: Math.max(
                              0.05,
                              Number(e.target.value) || 0.05,
                            ),
                          })
                        }
                        className="w-full px-1 py-0.5 border border-text/20 dark:border-white/20 bg-primary font-mono tabular-nums"
                      />
                    </label>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                      {selectedContour.vertices.map((v, idx) => (
                        <div
                          key={`${selectedContour.id}-v-${idx}`}
                          className="flex items-center justify-between font-mono tabular-nums"
                        >
                          <span>
                            v{idx}: {formatComplexRect(v, 2)}
                          </span>
                          {selectedContour.vertices.length >
                            (selectedContour.kind === "polygon" ? 3 : 2) && (
                            <button
                              type="button"
                              onClick={() =>
                                onRemoveContourVertex(selectedContour.id, idx)
                              }
                              className="text-text/50 hover:text-red-600 font-sans"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <p className="text-[10px] text-text/55">
                      Ctrl+click edge to add · Alt+click vertex to delete
                    </p>
                  </div>
                )}

                {/* Integration result readout */}
                {selectedResult && (
                  <div className="pt-2 border-t border-text/12 dark:border-white/12 space-y-1 font-mono tabular-nums">
                    <div className="flex items-center justify-between font-sans font-medium">
                      <span>∫ f(z) dz</span>
                      <span
                        className={
                          selectedResult.valid
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-amber-700 dark:text-amber-400"
                        }
                      >
                        {selectedResult.valid
                          ? "Converged"
                          : selectedResult.nearSingularity
                            ? "Near singularity"
                            : "Unconverged"}
                      </span>
                    </div>

                    {selectedResult.valid && selectedResult.value ? (
                      <>
                        <div>
                          Re(I) ={" "}
                          {formatRealFixed(selectedResult.value.re, prec)}
                        </div>
                        <div>
                          Im(I) ={" "}
                          {formatRealFixed(selectedResult.value.im, prec)}
                        </div>
                        <div>
                          |I| ={" "}
                          {formatRealFixed(cAbs(selectedResult.value), prec)}
                        </div>
                        <div>
                          arg(I) ={" "}
                          {formatComplexAngle(
                            cArg(selectedResult.value),
                            angleUnit,
                            prec,
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="font-sans text-text/70">
                        Result withheld until convergence is established.
                      </div>
                    )}

                    {selectedResult.errorEstimate !== null && (
                      <div className="text-text/65">
                        Est. err ≈{" "}
                        {selectedResult.errorEstimate.toExponential(1)} (
                        {selectedResult.evaluations} evals)
                      </div>
                    )}

                    {selectedResult.deltaArg !== null && (
                      <div className="text-text/80 pt-1 border-t border-text/10 dark:border-white/10">
                        Δarg ={" "}
                        {formatComplexAngle(
                          selectedResult.deltaArg,
                          angleUnit,
                          2,
                        )}{" "}
                        · W ≈ {selectedResult.windingNumber?.toFixed(2)}
                      </div>
                    )}
                    {selectedResult.argumentPrincipleNote && (
                      <div className="font-sans text-text/65">
                        {selectedResult.argumentPrincipleNote}
                      </div>
                    )}
                    {selectedResult.residueEstimate && (
                      <div className="text-text/80">
                        2πi·ΣRes ≈{" "}
                        {formatComplexRect(
                          selectedResult.residueEstimate,
                          prec,
                        )}
                        {selectedResult.residueComparisonError !== null &&
                          ` (Δ=${selectedResult.residueComparisonError.toExponential(1)})`}
                      </div>
                    )}
                    {selectedResult.residueNote && (
                      <div className="font-sans text-text/60">
                        {selectedResult.residueNote}
                      </div>
                    )}
                    {selectedResult.warnings.map((w, i) => (
                      <div
                        key={i}
                        className="font-sans text-amber-700 dark:text-amber-300"
                      >
                        {w}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="pt-1 border-t border-text/10 dark:border-white/10 space-y-2">
              <ToggleRow
                label="Closed-loop winding & residue checks"
                checked={integrationConfig.computeClosedAnalysis}
                onChange={(v) =>
                  onUpdateIntegrationConfig({ computeClosedAnalysis: v })
                }
              />
              <SliderRow
                label="Max subdivision depth"
                value={integrationConfig.maxDepth}
                defaultValue={DEFAULT_COMPLEX_INTEGRATION_CONFIG.maxDepth}
                min={6}
                max={16}
                step={1}
                format={(v) => `${Math.round(v)}`}
                onChange={(v) =>
                  onUpdateIntegrationConfig({ maxDepth: Math.round(v) })
                }
              />
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
