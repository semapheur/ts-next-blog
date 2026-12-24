"use client";

import Tex from "lib/components/Tex";
import type { SvgPolarExtremumPoint } from "lib/controller/svg2dPlotController";
import { formatValue } from "lib/graphing/mathEngine";
import { formatAngle } from "lib/graphing/polarMath";
import type {
  AngleUnit,
  DerivativeResult,
  ExtremumItem,
  ExtremumPoint,
  IntegralItem,
  IntegralResult,
  IntersectionItem,
  IntersectionPoint,
  PolarDerivativeResult,
  PolarFunctionItem,
  PolarIntegralItem,
  PolarIntegralResult,
  PolarTangentItem,
  RealFunctionItem,
  RootItem,
  RootPoint,
  TangentItem,
} from "lib/graphing/types";
import {
  PlotNumField,
  PlotRemoveButton,
  PlotSection,
} from "./PlotUiPrimitives";

interface PlotTangentsSectionProps {
  coordMode: "cartesian" | "polar";
  angleUnit: AngleUnit;
  realFunctions: RealFunctionItem[];
  polarFunctions: PolarFunctionItem[];
  tangents: TangentItem[];
  polarTangents: PolarTangentItem[];
  tangentResults: Map<string, DerivativeResult>;
  polarTangentResults: Map<string, PolarDerivativeResult>;
  onUpdateTangent: (id: string, patch: Partial<TangentItem>) => void;
  onRemoveTangent: (id: string) => void;
  onUpdatePolarTangent: (id: string, patch: Partial<PolarTangentItem>) => void;
  onRemovePolarTangent: (id: string) => void;
  onQuickAdd?: () => void;
  showOverlayToggles?: boolean;
}

export function PlotTangentsSection({
  coordMode,
  angleUnit,
  realFunctions,
  polarFunctions,
  tangents,
  polarTangents,
  tangentResults,
  polarTangentResults,
  onUpdateTangent,
  onRemoveTangent,
  onUpdatePolarTangent,
  onRemovePolarTangent,
  onQuickAdd,
  showOverlayToggles = true,
}: PlotTangentsSectionProps) {
  const count =
    coordMode === "polar" ? polarTangents.length : tangents.length;
  const angleStep = angleUnit === "deg" ? 5 : 0.1;

  return (
    <PlotSection
      title={
        coordMode === "polar"
          ? "Polar Tangents & Derivatives"
          : "Tangents & Derivatives"
      }
      defaultOpen={true}
      summary={count}
      right={
        onQuickAdd ? (
          <button
            type="button"
            onClick={onQuickAdd}
            className="text-[11px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer whitespace-nowrap"
          >
            + Add
          </button>
        ) : undefined
      }
    >
      {coordMode === "cartesian" ? (
        tangents.length === 0 ? (
          <p className="text-[11px] text-text/55">
            Switch to Tangent mode and click a curve, or use + Tangent above.
          </p>
        ) : (
          <div className="divide-y divide-text/10 dark:divide-white/10">
            {tangents.map((tan) => {
              const fn = realFunctions.find((f) => f.id === tan.functionId);
              const deriv = tangentResults.get(tan.id);
              return (
                <div
                  key={tan.id}
                  className="py-2 first:pt-0 last:pb-0 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex min-w-0 items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.enabled}
                        onChange={(e) =>
                          onUpdateTangent(tan.id, { enabled: e.target.checked })
                        }
                        className="accent-secondary"
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: fn?.color ?? "#666" }}
                      />
                      <span className="truncate">
                        {fn?.name ?? "f"}(x) = {fn?.expression ?? "—"}
                      </span>
                    </label>
                    <PlotRemoveButton
                      onClick={() => onRemoveTangent(tan.id)}
                      label="Remove tangent"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="w-28 shrink-0">
                      <PlotNumField
                        label="x ="
                        inline
                        value={tan.x}
                        step={0.1}
                        onChange={(x) => onUpdateTangent(tan.id, { x })}
                      />
                    </div>
                    <div className="min-w-0 text-right font-mono text-[11px] tabular-nums text-text/80">
                      {deriv?.y !== null && deriv?.y !== undefined ? (
                        <span>y={formatValue(deriv.y, 3)}</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          y undef
                        </span>
                      )}
                      <span className="mx-1.5 text-text/30">·</span>
                      {deriv?.differentiable && deriv.slope !== null ? (
                        <span className="font-semibold text-text">
                          {fn?.name ?? "f"}′={formatValue(deriv.slope, 4)}
                        </span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          {deriv?.reason ?? "Derivative undefined"}
                        </span>
                      )}
                    </div>
                  </div>

                  {showOverlayToggles && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-text/75">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tan.showLine}
                          onChange={(e) =>
                            onUpdateTangent(tan.id, {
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
                            onUpdateTangent(tan.id, {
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
                            onUpdateTangent(tan.id, {
                              showDerivative: e.target.checked,
                            })
                          }
                          className="accent-secondary"
                        />
                        <span>f′(x)</span>
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : polarTangents.length === 0 ? (
        <p className="text-[11px] text-text/55">
          Switch to Tangent mode and click an r(θ) curve, or use + Tangent above.
        </p>
      ) : (
        <div className="divide-y divide-text/10 dark:divide-white/10">
          {polarTangents.map((tan) => {
            const fn = polarFunctions.find((f) => f.id === tan.functionId);
            const deriv = polarTangentResults.get(tan.id);
            return (
              <div
                key={tan.id}
                className="py-2 first:pt-0 last:pb-0 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex min-w-0 items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tan.enabled}
                      onChange={(e) =>
                        onUpdatePolarTangent(tan.id, {
                          enabled: e.target.checked,
                        })
                      }
                      className="accent-secondary"
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: fn?.color ?? "#666" }}
                    />
                    <span className="truncate">
                      {fn?.name ?? "r"}(θ) = {fn?.expression ?? "—"}
                    </span>
                  </label>
                  <PlotRemoveButton
                    onClick={() => onRemovePolarTangent(tan.id)}
                    label="Remove polar tangent"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="w-32 shrink-0">
                    <PlotNumField
                      label={`θ (${angleUnit})=`}
                      inline
                      value={tan.theta}
                      step={angleStep}
                      onChange={(theta) =>
                        onUpdatePolarTangent(tan.id, { theta })
                      }
                    />
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-text/80">
                    {deriv?.r !== null && deriv?.r !== undefined ? (
                      <span>r={formatValue(deriv.r, 3)}</span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">
                        r undef
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-2 font-mono text-[11px] tabular-nums text-text/75">
                  <span>
                    {deriv?.x !== null &&
                    deriv?.x !== undefined &&
                    deriv?.y !== null &&
                    deriv?.y !== undefined
                      ? `(${formatValue(deriv.x, 2)}, ${formatValue(deriv.y, 2)})`
                      : "—"}
                  </span>
                  {deriv?.differentiable ? (
                    <span className="font-semibold text-text">
                      {deriv.drDtheta !== null
                        ? `r′=${formatValue(deriv.drDtheta, 2)} `
                        : ""}
                      {deriv.vertical
                        ? "dy/dx=vertical"
                        : deriv.slope !== null
                          ? `dy/dx=${formatValue(deriv.slope, 3)}`
                          : ""}
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400">
                      {deriv?.reason ?? "Derivative undefined"}
                    </span>
                  )}
                </div>

                {showOverlayToggles && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-text/75">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.showLine}
                        onChange={(e) =>
                          onUpdatePolarTangent(tan.id, {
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
                          onUpdatePolarTangent(tan.id, {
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
                          onUpdatePolarTangent(tan.id, {
                            showDerivative: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>Slope</span>
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PlotSection>
  );
}

interface PlotIntegralsSectionProps {
  coordMode: "cartesian" | "polar";
  angleUnit: AngleUnit;
  realFunctions: RealFunctionItem[];
  polarFunctions: PolarFunctionItem[];
  integrals: IntegralItem[];
  polarIntegrals: PolarIntegralItem[];
  integralResults: Map<string, IntegralResult>;
  polarIntegralResults: Map<string, PolarIntegralResult>;
  onUpdateIntegral: (id: string, patch: Partial<IntegralItem>) => void;
  onRemoveIntegral: (id: string) => void;
  onUpdatePolarIntegral: (id: string, patch: Partial<PolarIntegralItem>) => void;
  onRemovePolarIntegral: (id: string) => void;
  onQuickAdd?: () => void;
  showOverlayToggles?: boolean;
}

export function PlotIntegralsSection({
  coordMode,
  angleUnit,
  realFunctions,
  polarFunctions,
  integrals,
  polarIntegrals,
  integralResults,
  polarIntegralResults,
  onUpdateIntegral,
  onRemoveIntegral,
  onUpdatePolarIntegral,
  onRemovePolarIntegral,
  onQuickAdd,
  showOverlayToggles = true,
}: PlotIntegralsSectionProps) {
  const count =
    coordMode === "polar" ? polarIntegrals.length : integrals.length;
  const unitSuffix = angleUnit === "deg" ? "°" : " rad";
  const angleStep = angleUnit === "deg" ? 5 : 0.1;

  return (
    <PlotSection
      title={
        coordMode === "polar" ? "Sector Areas (½∫r²dθ)" : "Definite Integrals"
      }
      defaultOpen={true}
      summary={count}
      right={
        onQuickAdd ? (
          <button
            type="button"
            onClick={onQuickAdd}
            className="text-[11px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer whitespace-nowrap"
          >
            + Add
          </button>
        ) : undefined
      }
    >
      <div className="flex items-center gap-3 text-[10.5px] text-text/65">
        <span className="inline-flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-[2px] bg-emerald-600/45 border border-emerald-700/50"
          />
          {coordMode === "polar" ? "r ≥ 0" : "Positive"}
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-[2px] bg-red-600/35 border border-red-700/50"
            style={{
              backgroundImage:
                "repeating-linear-gradient(-45deg, transparent, transparent 2px, rgba(185,28,28,0.45) 2px, rgba(185,28,28,0.45) 3.5px)",
            }}
          />
          {coordMode === "polar" ? "r < 0 / reverse" : "Negative (hatched)"}
        </span>
      </div>

      {coordMode === "cartesian" ? (
        integrals.length === 0 ? (
          <p className="text-[11px] text-text/55">
            Switch to Integral mode and click a curve, or use + Integral above.
          </p>
        ) : (
          <div className="divide-y divide-text/10 dark:divide-white/10">
            {integrals.map((item) => {
              const fn = realFunctions.find((f) => f.id === item.functionId);
              const res = integralResults.get(item.id);
              return (
                <div
                  key={item.id}
                  className="py-2 first:pt-0 last:pb-0 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex min-w-0 items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          onUpdateIntegral(item.id, {
                            enabled: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: fn?.color ?? "#666" }}
                      />
                      <div className="min-w-0 overflow-x-auto">
                        <Tex
                          math={`I = \\int_{${formatValue(item.a, 2)}}^{${formatValue(item.b, 2)}} ${fn?.name ?? "f"}(x)\\,dx`}
                          errorColor="#dc2626"
                          className="text-xs"
                        />
                      </div>
                    </label>
                    <PlotRemoveButton
                      onClick={() => onRemoveIntegral(item.id)}
                      label="Remove integral"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <PlotNumField
                      label="a ="
                      inline
                      value={item.a}
                      step={0.1}
                      onChange={(a) => onUpdateIntegral(item.id, { a })}
                    />
                    <PlotNumField
                      label="b ="
                      inline
                      value={item.b}
                      step={0.1}
                      onChange={(b) => onUpdateIntegral(item.id, { b })}
                    />
                  </div>

                  {res?.valid ? (
                    <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                      <div>
                        <span className="text-[10.5px] text-text/60 block">
                          Signed integral
                        </span>
                        <span className="font-mono font-semibold">
                          {formatValue(res.signed ?? 0, 5)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10.5px] text-text/60 block">
                          Geometric area
                        </span>
                        <span className="font-mono font-semibold">
                          {formatValue(res.area ?? 0, 5)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      {res?.warning ?? "Interval cannot be integrated"}
                    </p>
                  )}

                  {showOverlayToggles && (
                    <div className="flex gap-3 text-[11px] text-text/75">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.showSigned}
                          onChange={(e) =>
                            onUpdateIntegral(item.id, {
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
                          checked={item.showArea}
                          onChange={(e) =>
                            onUpdateIntegral(item.id, {
                              showArea: e.target.checked,
                            })
                          }
                          className="accent-secondary"
                        />
                        <span>Label area</span>
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : polarIntegrals.length === 0 ? (
        <p className="text-[11px] text-text/55">
          Switch to Integral mode and click an r(θ) curve, or use + Sector
          above.
        </p>
      ) : (
        <div className="divide-y divide-text/10 dark:divide-white/10">
          {polarIntegrals.map((item) => {
            const fn = polarFunctions.find((f) => f.id === item.functionId);
            const res = polarIntegralResults.get(item.id);
            return (
              <div
                key={item.id}
                className="py-2 first:pt-0 last:pb-0 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex min-w-0 items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        onUpdatePolarIntegral(item.id, {
                          enabled: e.target.checked,
                        })
                      }
                      className="accent-secondary"
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: fn?.color ?? "#666" }}
                    />
                    <div className="min-w-0 overflow-x-auto">
                      <Tex
                        math={`A = \\tfrac{1}{2}\\int_{${formatValue(item.a, 2)}}^{${formatValue(item.b, 2)}} ${fn?.name ?? "r"}(\\theta)^2\\,d\\theta`}
                        errorColor="#dc2626"
                        className="text-xs"
                      />
                    </div>
                  </label>
                  <PlotRemoveButton
                    onClick={() => onRemovePolarIntegral(item.id)}
                    label="Remove polar sector"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <PlotNumField
                    label={`θ₁${unitSuffix}`}
                    inline
                    value={item.a}
                    step={angleStep}
                    onChange={(a) => onUpdatePolarIntegral(item.id, { a })}
                  />
                  <PlotNumField
                    label={`θ₂${unitSuffix}`}
                    inline
                    value={item.b}
                    step={angleStep}
                    onChange={(b) => onUpdatePolarIntegral(item.id, { b })}
                  />
                </div>

                {res?.valid ? (
                  <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-[10.5px] text-text/60 block">
                        Signed sweep
                      </span>
                      <span className="font-mono font-semibold">
                        {formatValue(res.signed ?? 0, 5)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10.5px] text-text/60 block">
                        Sector area
                      </span>
                      <span className="font-mono font-semibold">
                        {formatValue(res.area ?? 0, 5)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    {res?.warning ?? "Sector cannot be integrated"}
                  </p>
                )}

                {showOverlayToggles && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-text/75">
                    <div className="flex gap-3">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.showArea}
                          onChange={(e) =>
                            onUpdatePolarIntegral(item.id, {
                              showArea: e.target.checked,
                            })
                          }
                          className="accent-secondary"
                        />
                        <span>Label area</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.showBoundary}
                          onChange={(e) =>
                            onUpdatePolarIntegral(item.id, {
                              showBoundary: e.target.checked,
                            })
                          }
                          className="accent-secondary"
                        />
                        <span>Rays</span>
                      </label>
                    </div>
                    <span className="font-mono tabular-nums text-text/55">
                      {formatAngle(item.a, angleUnit)} →{" "}
                      {formatAngle(item.b, angleUnit)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PlotSection>
  );
}

interface PerFunctionCriticalProps {
  mode: "per-function";
  coordMode: "cartesian" | "polar";
  angleUnit: AngleUnit;
  realFunctions: RealFunctionItem[];
  polarFunctions: PolarFunctionItem[];
  extrema: ExtremumItem[];
  polarExtrema: ExtremumItem[];
  cartesianExtremaPts: Map<string, ExtremumPoint[]>;
  polarExtremaPts: Map<string, SvgPolarExtremumPoint[]>;
  onToggleFunctionExtremum: (functionId: string) => void;
}

interface TrackedCriticalProps {
  mode: "tracked";
  realFunctions: RealFunctionItem[];
  extremaItems: ExtremumItem[];
  rootItems: RootItem[];
  intersectionItems: IntersectionItem[];
  extremaResults: Map<string, ExtremumPoint[]>;
  rootResults: Map<string, RootPoint[]>;
  intersectionResults: Map<string, IntersectionPoint[]>;
  onUpdateExtremum: (id: string, patch: Partial<ExtremumItem>) => void;
  onRemoveExtremum: (id: string) => void;
  onUpdateRoot: (id: string, patch: Partial<RootItem>) => void;
  onRemoveRoot: (id: string) => void;
  onUpdateIntersection: (
    id: string,
    patch: Partial<IntersectionItem>,
  ) => void;
  onRemoveIntersection: (id: string) => void;
}

export type PlotCriticalPointsSectionProps =
  | PerFunctionCriticalProps
  | TrackedCriticalProps;

export function PlotCriticalPointsSection(
  props: PlotCriticalPointsSectionProps,
) {
  if (props.mode === "per-function") {
    const {
      coordMode,
      angleUnit,
      realFunctions,
      polarFunctions,
      extrema,
      polarExtrema,
      cartesianExtremaPts,
      polarExtremaPts,
      onToggleFunctionExtremum,
    } = props;

    return (
      <PlotSection title="Critical Points" defaultOpen={true}>
        {coordMode === "cartesian" ? (
          realFunctions.length === 0 ? (
            <p className="text-[11px] text-text/55">
              Add a function to inspect extrema.
            </p>
          ) : (
            realFunctions.map((fn) => {
              const cfg = extrema.find((e) => e.functionId === fn.id);
              const enabled = Boolean(cfg?.enabled);
              const pts = enabled ? (cartesianExtremaPts.get(fn.id) ?? []) : [];
              return (
                <div
                  key={fn.id}
                  className="flex flex-col gap-1 border-b border-text/10 dark:border-white/10 pb-2 last:border-b-0 last:pb-0"
                >
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px]">
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => onToggleFunctionExtremum(fn.id)}
                        className="accent-secondary"
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: fn.color }}
                      />
                      <span className="truncate font-medium text-text/85">
                        {fn.name}(x) = {fn.expression}
                      </span>
                    </span>
                    {enabled && (
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-text/55">
                        {pts.length}
                      </span>
                    )}
                  </label>
                  {enabled && (
                    <div className="flex flex-col gap-0.5 pl-6 font-mono text-[10.5px] tabular-nums text-text/75">
                      {pts.length === 0 ? (
                        <span className="text-text/45">
                          None visible in current view
                        </span>
                      ) : (
                        pts.map((pt, idx) => (
                          <span key={`${pt.kind}-${idx}`}>
                            <span
                              className={
                                pt.kind === "max"
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }
                            >
                              {pt.kind === "max" ? "▲ max" : "▼ min"}
                            </span>{" "}
                            ({formatValue(pt.x, 3)}, {formatValue(pt.y, 3)})
                          </span>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )
        ) : polarFunctions.length === 0 ? (
          <p className="text-[11px] text-text/55">
            Add a polar curve to inspect radial extrema.
          </p>
        ) : (
          polarFunctions.map((fn) => {
            const cfg = polarExtrema.find((e) => e.functionId === fn.id);
            const enabled = Boolean(cfg?.enabled);
            const pts = enabled ? (polarExtremaPts.get(fn.id) ?? []) : [];
            return (
              <div
                key={fn.id}
                className="flex flex-col gap-1 border-b border-text/10 dark:border-white/10 pb-2 last:border-b-0 last:pb-0"
              >
                <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px]">
                  <span className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => onToggleFunctionExtremum(fn.id)}
                      className="accent-secondary"
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: fn.color }}
                    />
                    <span className="truncate font-medium text-text/85">
                      {fn.name}(θ) = {fn.expression}
                    </span>
                  </span>
                  {enabled && (
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-text/55">
                      {pts.length}
                    </span>
                  )}
                </label>
                {enabled && (
                  <div className="flex flex-col gap-0.5 pl-6 font-mono text-[10.5px] tabular-nums text-text/75">
                    {pts.length === 0 ? (
                      <span className="text-text/45">
                        No radial extrema found
                      </span>
                    ) : (
                      pts.slice(0, 12).map((pt, idx) => (
                        <span key={`${pt.kind}-${idx}`}>
                          <span
                            className={
                              pt.kind === "max"
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }
                          >
                            {pt.kind === "max" ? "▲ max" : "▼ min"}
                          </span>{" "}
                          r={formatValue(pt.r, 2)}, θ=
                          {formatAngle(pt.theta, angleUnit)}
                        </span>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </PlotSection>
    );
  }

  // Tracked mode (GPU extrema + roots + intersections)
  const {
    realFunctions,
    extremaItems,
    rootItems,
    intersectionItems,
    extremaResults,
    rootResults,
    intersectionResults,
    onUpdateExtremum,
    onRemoveExtremum,
    onUpdateRoot,
    onRemoveRoot,
    onUpdateIntersection,
    onRemoveIntersection,
  } = props;
  const total =
    extremaItems.length + rootItems.length + intersectionItems.length;

  return (
    <PlotSection title="Critical Points" defaultOpen={true} summary={total}>
      {total === 0 ? (
        <p className="text-[11px] text-text/55">
          Use Extrema, Roots, or Intersect in the toolbar and click a curve.
        </p>
      ) : (
        <div className="divide-y divide-text/10 dark:divide-white/10">
          {extremaItems.map((item) => {
            const fn = realFunctions.find((f) => f.id === item.functionId);
            const pts = extremaResults.get(item.id) ?? [];
            return (
              <div
                key={item.id}
                className="py-2 first:pt-0 last:pb-0 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        onUpdateExtremum(item.id, { enabled: e.target.checked })
                      }
                      className="accent-secondary"
                    />
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0"
                      style={{
                        backgroundColor: fn?.color ?? "#666",
                        clipPath: "polygon(50% 0%, 100% 100%, 0% 100%)",
                      }}
                    />
                    <span>{fn?.name ?? "f"} extrema</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <label className="flex items-center gap-1 text-[11px] text-text/70 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.showCoords}
                        onChange={(e) =>
                          onUpdateExtremum(item.id, {
                            showCoords: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>Labels</span>
                    </label>
                    <PlotRemoveButton
                      onClick={() => onRemoveExtremum(item.id)}
                      label="Remove extrema"
                    />
                  </div>
                </div>
                {pts.length === 0 ? (
                  <p className="pl-5 text-[11px] text-text/55">
                    None in visible range.
                  </p>
                ) : (
                  <ul className="space-y-0.5 pl-5 font-mono text-[10.5px] tabular-nums text-text/80">
                    {pts.map((pt, idx) => (
                      <li key={`${item.id}-${idx}`}>
                        {pt.kind === "max" ? "▲ Max" : "▼ Min"} (
                        {formatValue(pt.x, 3)}, {formatValue(pt.y, 3)})
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}

          {rootItems.map((item) => {
            const fn = realFunctions.find((f) => f.id === item.functionId);
            const pts = rootResults.get(item.id) ?? [];
            return (
              <div
                key={item.id}
                className="py-2 first:pt-0 last:pb-0 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        onUpdateRoot(item.id, { enabled: e.target.checked })
                      }
                      className="accent-secondary"
                    />
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0"
                      style={{ backgroundColor: fn?.color ?? "#666" }}
                    />
                    <span>{fn?.name ?? "f"} roots</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <label className="flex items-center gap-1 text-[11px] text-text/70 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.showCoords}
                        onChange={(e) =>
                          onUpdateRoot(item.id, {
                            showCoords: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>Labels</span>
                    </label>
                    <PlotRemoveButton
                      onClick={() => onRemoveRoot(item.id)}
                      label="Remove roots"
                    />
                  </div>
                </div>
                {pts.length === 0 ? (
                  <p className="pl-5 text-[11px] text-text/55">
                    None in visible range.
                  </p>
                ) : (
                  <ul className="flex flex-wrap gap-x-3 gap-y-0.5 pl-5 font-mono text-[10.5px] tabular-nums text-text/80">
                    {pts.map((pt, idx) => (
                      <li key={`${item.id}-${idx}`}>
                        ({formatValue(pt.x, 3)}, 0)
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}

          {intersectionItems.map((item) => {
            const fnA = realFunctions.find((f) => f.id === item.functionIdA);
            const fnB = realFunctions.find((f) => f.id === item.functionIdB);
            const pts = intersectionResults.get(item.id) ?? [];
            return (
              <div
                key={item.id}
                className="py-2 first:pt-0 last:pb-0 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        onUpdateIntersection(item.id, {
                          enabled: e.target.checked,
                        })
                      }
                      className="accent-secondary"
                    />
                    <span className="inline-flex items-center gap-0.5 shrink-0">
                      <span
                        className="inline-block h-2 w-2 rotate-45"
                        style={{ backgroundColor: fnA?.color ?? "#666" }}
                      />
                      <span
                        className="inline-block h-2 w-2 rotate-45"
                        style={{ backgroundColor: fnB?.color ?? "#666" }}
                      />
                    </span>
                    <span>
                      {fnA?.name ?? "f"} ∩ {fnB?.name ?? "g"}
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <label className="flex items-center gap-1 text-[11px] text-text/70 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.showCoords}
                        onChange={(e) =>
                          onUpdateIntersection(item.id, {
                            showCoords: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>Labels</span>
                    </label>
                    <PlotRemoveButton
                      onClick={() => onRemoveIntersection(item.id)}
                      label="Remove intersection"
                    />
                  </div>
                </div>
                {pts.length === 0 ? (
                  <p className="pl-5 text-[11px] text-text/55">
                    None in visible range.
                  </p>
                ) : (
                  <ul className="space-y-0.5 pl-5 font-mono text-[10.5px] tabular-nums text-text/80">
                    {pts.map((pt, idx) => (
                      <li key={`${item.id}-${idx}`}>
                        ({formatValue(pt.x, 3)}, {formatValue(pt.y, 3)})
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PlotSection>
  );
}
