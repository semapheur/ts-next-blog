"use client";

import { useState } from "react";
import CanvasMathInput from "lib/components/math/CanvasMathInput";
import InlineParameterSliders from "lib/components/math/InlineParameterSliders";
import RampSelect from "lib/components/RampSelect";
import Slider from "lib/components/Slider";
import type { MathExprContextKind } from "lib/mathEditor/mathCatalog";
import {
  extractParametersFromExpression,
  extractParametersFromExpressions,
  type ParameterStoreController,
} from "lib/mathEditor/mathParameters";
import {
  formatCoordReadout3D,
  getMeshResolutionRange3D,
  snapPowerOf2Exp3D,
} from "lib/graphing/plot3dMath";
import {
  DEFAULT_BOUNDS_3D,
  DEFAULT_DIFF_CONFIG,
  DEFAULT_LINE_INTEGRAL_CONFIG,
  DEFAULT_SURFACE_INTEGRAL_CONFIG,
  DEFAULT_VECTOR_CALC_CONFIG,
  PLOT3D_PRESETS,
  type Bounds3D,
  type CoordSystem3D,
  type CriticalPoint3D,
  type DifferentialAnalysisConfig,
  type DifferentialProbeResult,
  type DivergenceProbeResult,
  type DomainMode3D,
  type ExplicitSurface3DItem,
  type IntegralResult3D,
  type LineIntegralConfig,
  type ParametricCurve3DItem,
  type ParametricSurface3DItem,
  type PinnedPoint3D,
  type Plot3DItem,
  type SurfaceIntegralConfig,
  type SurfaceRenderStyle3D,
  type VectorCalculusConfig,
  type VectorField3DItem,
} from "lib/graphing/plot3dTypes";
import type { AngleUnit } from "lib/graphing/types";

interface Plot3dControlsPanelProps {
  coordSystem3d: CoordSystem3D;
  angleUnit: AngleUnit;
  domainMode: DomainMode3D;
  bounds: Bounds3D;
  activeBounds: Bounds3D;
  items: Plot3DItem[];
  selectedItemId: string | null;
  itemErrors: Map<string, string>;
  diffConfig: DifferentialAnalysisConfig;
  diffProbe: DifferentialProbeResult | null;
  criticalPoints: CriticalPoint3D[];
  lineIntConfig: LineIntegralConfig;
  lineIntResult: IntegralResult3D | null;
  surfIntConfig: SurfaceIntegralConfig;
  surfIntResult: IntegralResult3D | null;
  vecCalcConfig: VectorCalculusConfig;
  fluxResult: IntegralResult3D | null;
  divergenceProbe: DivergenceProbeResult | null;
  pins: PinnedPoint3D[];
  onChangeDomainMode: (mode: DomainMode3D) => void;
  onUpdateBounds: (patch: Partial<Bounds3D>) => void;
  onSelectItem: (id: string | null) => void;
  onAddItem: (kind: Plot3DItem["kind"]) => void;
  onUpdateItem: (id: string, patch: Record<string, unknown>) => void;
  onRemoveItem: (id: string) => void;
  onUpdateDiffConfig: (patch: Partial<DifferentialAnalysisConfig>) => void;
  onUpdateLineIntConfig: (patch: Partial<LineIntegralConfig>) => void;
  onAddLineVertex: () => void;
  onRemoveLineVertex: (idx: number) => void;
  onUpdateLineVertex: (idx: number, axis: "x" | "y" | "z", val: number) => void;
  onUpdateSurfIntConfig: (patch: Partial<SurfaceIntegralConfig>) => void;
  onUpdateVecCalcConfig: (patch: Partial<VectorCalculusConfig>) => void;
  onRemovePin: (id: string) => void;
  onClearPins: () => void;
  params?: ParameterStoreController;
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
        <span className="flex items-center gap-2 text-[11px] font-mono text-text/50 tabular-nums shrink-0">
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
  defaultValue: number;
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
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-[10px] font-mono text-text/60">{label}</span>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? Number(value.toFixed(3)) : 0}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="w-full min-w-0 rounded-sm border border-text/18 dark:border-white/18 bg-primary px-1.5 py-1 text-[11px] font-mono tabular-nums text-text focus:border-secondary focus:outline-none"
      />
    </label>
  );
}

function kindTag(kind: Plot3DItem["kind"]): string {
  switch (kind) {
    case "surface":
      return "Surf";
    case "parametricSurface":
      return "Param";
    case "curve":
      return "Curve";
    case "quiver":
      return "Field";
    case "vector":
      return "Vec";
    case "pde":
      return "PDE";
  }
}

export default function Plot3dControlsPanel({
  coordSystem3d,
  angleUnit,
  domainMode,
  bounds,
  activeBounds,
  items,
  selectedItemId,
  itemErrors,
  diffConfig,
  diffProbe,
  criticalPoints,
  lineIntConfig,
  lineIntResult,
  surfIntConfig,
  surfIntResult,
  vecCalcConfig,
  fluxResult,
  divergenceProbe,
  pins,
  onChangeDomainMode,
  onUpdateBounds,
  onSelectItem,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
  onUpdateDiffConfig,
  onUpdateLineIntConfig,
  onAddLineVertex,
  onRemoveLineVertex,
  onUpdateLineVertex,
  onUpdateSurfIntConfig,
  onUpdateVecCalcConfig,
  onRemovePin,
  onClearPins,
  params,
}: Plot3dControlsPanelProps) {
  const selected =
    items.find((it) => it.id === selectedItemId) ?? items[0] ?? null;
  const explicitSurfaces = items.filter(
    (it): it is ExplicitSurface3DItem => it.kind === "surface",
  );
  const surfacesAll = items.filter(
    (it): it is ExplicitSurface3DItem | ParametricSurface3DItem =>
      it.kind === "surface" || it.kind === "parametricSurface",
  );
  const vectorFields = items.filter(
    (it): it is VectorField3DItem => it.kind === "quiver",
  );

  const coordLabels =
    coordSystem3d === "cylindrical"
      ? { c1: "r", c2: "θ", c3: "z", lhs: "z(r, θ)" }
      : coordSystem3d === "spherical"
        ? { c1: "ρ", c2: "θ", c3: "φ", lhs: "ρ(θ, φ)" }
        : { c1: "x", c2: "y", c3: "z", lhs: "z(x, y)" };

  const presets = PLOT3D_PRESETS[coordSystem3d];

  const isSurface =
    selected?.kind === "surface" || selected?.kind === "parametricSurface";

  return (
    <div className="divide-y-0 text-text">
      {/* 1. Plots List & Editor */}
      <Section title="Plots" defaultOpen={true} summary={`${items.length}`}>
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onAddItem("surface")}
            className="px-2 py-1 text-[11px] font-medium border border-text/18 dark:border-white/18 rounded-sm hover:bg-text/5 dark:hover:bg-white/10 transition-colors"
          >
            + Surface
          </button>
          <button
            type="button"
            onClick={() => onAddItem("parametricSurface")}
            className="px-2 py-1 text-[11px] font-medium border border-text/18 dark:border-white/18 rounded-sm hover:bg-text/5 dark:hover:bg-white/10 transition-colors"
          >
            + Param. surf
          </button>
          <button
            type="button"
            onClick={() => onAddItem("curve")}
            className="px-2 py-1 text-[11px] font-medium border border-text/18 dark:border-white/18 rounded-sm hover:bg-text/5 dark:hover:bg-white/10 transition-colors"
          >
            + Curve 3D
          </button>
          <button
            type="button"
            onClick={() => onAddItem("quiver")}
            className="px-2 py-1 text-[11px] font-medium border border-text/18 dark:border-white/18 rounded-sm hover:bg-text/5 dark:hover:bg-white/10 transition-colors"
          >
            + Vector field
          </button>
        </div>

        <div className="space-y-1">
          {items.map((item) => {
            const active = selected?.id === item.id;
            const err = itemErrors.get(item.id);
            return (
              <div
                key={item.id}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-sm border transition-colors ${
                  active
                    ? "border-secondary bg-secondary/8 dark:bg-indigo-500/15"
                    : "border-text/12 dark:border-white/12 hover:bg-text/4 dark:hover:bg-white/6"
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.visible}
                  aria-label={`Toggle ${item.name} visibility`}
                  onChange={(e) =>
                    onUpdateItem(item.id, { visible: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-secondary shrink-0"
                />
                <button
                  type="button"
                  onClick={() => onSelectItem(item.id)}
                  className="flex-1 min-w-0 text-left flex items-center gap-1.5"
                >
                  <span className="text-[11px] font-mono font-semibold text-text/90 shrink-0">
                    {item.name}
                  </span>
                  <span className="text-[10px] font-mono text-text/50 shrink-0">
                    {kindTag(item.kind)}
                  </span>
                  {err && (
                    <span className="text-[10px] text-red-600 dark:text-red-400 truncate">
                      err
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  aria-label={`Remove ${item.name}`}
                  className="px-1 text-xs text-text/45 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>

        {/* Selected item expression editor */}
        {selected?.kind === "surface" && (
          <div className="space-y-2 pt-1 border-t border-text/10 dark:border-white/10">
            {coordSystem3d === "cylindrical" && (
              <div className="grid grid-cols-2 border border-text/18 dark:border-white/18 rounded-sm overflow-hidden">
                {(["z", "r"] as const).map((solveFor) => {
                  const active =
                    (selected.cylindricalSolveFor ?? "z") === solveFor;
                  return (
                    <button
                      key={solveFor}
                      type="button"
                      onClick={() =>
                        onUpdateItem(selected.id, {
                          cylindricalSolveFor: solveFor,
                        })
                      }
                      className={`py-1 text-[11px] font-mono ${
                        active
                          ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                          : "text-text/70 hover:bg-text/5"
                      }`}
                    >
                      {solveFor === "z" ? "z = f(r, θ)" : "r = f(θ, z)"}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono text-text/60 shrink-0">
                {coordSystem3d === "cylindrical" &&
                selected.cylindricalSolveFor === "r"
                  ? "r ="
                  : coordSystem3d === "spherical"
                    ? "ρ ="
                    : "z ="}
              </span>
              <CanvasMathInput
                ariaLabel={`Surface ${selected.name} expression`}
                keyboardLabel={`3D ${selected.name}`}
                value={selected.expression}
                onChange={(expression) =>
                  onUpdateItem(selected.id, { expression })
                }
                hasError={Boolean(itemErrors.get(selected.id))}
                compact={true}
              />
            </div>

            {params &&
              (() => {
                const ctx: MathExprContextKind =
                  coordSystem3d === "cylindrical"
                    ? selected.cylindricalSolveFor === "r"
                      ? "surface3d_cylindrical_r"
                      : "surface3d_cylindrical_z"
                    : coordSystem3d === "spherical"
                      ? "surface3d_spherical"
                      : "surface3d_cartesian";
                const rowParams = extractParametersFromExpression(
                  selected.expression,
                  ctx,
                );
                return rowParams.length > 0 ? (
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                ) : null;
              })()}

            {itemErrors.get(selected.id) && (
              <p className="text-[11px] text-red-600 dark:text-red-400">
                {itemErrors.get(selected.id)}
              </p>
            )}

            <div className="grid grid-cols-2 gap-1">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    onUpdateItem(selected.id, {
                      expression: p.expr,
                      ...("solveFor" in p
                        ? { cylindricalSolveFor: p.solveFor }
                        : {}),
                    })
                  }
                  className="px-2 py-1 text-[10px] font-mono rounded-sm border border-text/15 dark:border-white/15 text-left truncate text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <NumField
                label={
                  coordSystem3d === "cylindrical"
                    ? selected.cylindricalSolveFor === "r"
                      ? "θ min"
                      : "r min"
                    : coordSystem3d === "spherical"
                      ? "θ min"
                      : "x min"
                }
                value={selected.uMin}
                onChange={(v) => onUpdateItem(selected.id, { uMin: v })}
              />
              <NumField
                label={
                  coordSystem3d === "cylindrical"
                    ? selected.cylindricalSolveFor === "r"
                      ? "θ max"
                      : "r max"
                    : coordSystem3d === "spherical"
                      ? "θ max"
                      : "x max"
                }
                value={selected.uMax}
                onChange={(v) => onUpdateItem(selected.id, { uMax: v })}
              />
              <NumField
                label={
                  coordSystem3d === "cylindrical"
                    ? selected.cylindricalSolveFor === "r"
                      ? "z min"
                      : "θ min"
                    : coordSystem3d === "spherical"
                      ? "φ min"
                      : "y min"
                }
                value={selected.vMin}
                onChange={(v) => onUpdateItem(selected.id, { vMin: v })}
              />
              <NumField
                label={
                  coordSystem3d === "cylindrical"
                    ? selected.cylindricalSolveFor === "r"
                      ? "z max"
                      : "θ max"
                    : coordSystem3d === "spherical"
                      ? "φ max"
                      : "y max"
                }
                value={selected.vMax}
                onChange={(v) => onUpdateItem(selected.id, { vMax: v })}
              />
            </div>
          </div>
        )}

        {selected?.kind === "parametricSurface" && (
          <div className="space-y-2 pt-1 border-t border-text/10 dark:border-white/10">
            {(
              [
                { key: "comp1Expr", label: `${coordLabels.c1}(u,v) =` },
                { key: "comp2Expr", label: `${coordLabels.c2}(u,v) =` },
                { key: "comp3Expr", label: `${coordLabels.c3}(u,v) =` },
              ] as const
            ).map((row) => (
              <div key={row.key} className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono text-text/60 shrink-0 w-16">
                  {row.label}
                </span>
                <CanvasMathInput
                  ariaLabel={`${selected.name} ${row.label}`}
                  keyboardLabel={`${selected.name} ${row.label}`}
                  value={selected[row.key]}
                  onChange={(val) =>
                    onUpdateItem(selected.id, { [row.key]: val })
                  }
                  compact={true}
                />
              </div>
            ))}
            {params &&
              (() => {
                const rowParams = extractParametersFromExpressions([
                  { expr: selected.comp1Expr, context: "parametric3d_surface" },
                  { expr: selected.comp2Expr, context: "parametric3d_surface" },
                  { expr: selected.comp3Expr, context: "parametric3d_surface" },
                ]);
                return rowParams.length > 0 ? (
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                ) : null;
              })()}
            {itemErrors.get(selected.id) && (
              <p className="text-[11px] text-red-600 dark:text-red-400">
                {itemErrors.get(selected.id)}
              </p>
            )}
            <div className="grid grid-cols-2 gap-1.5">
              <NumField
                label="u min"
                value={selected.uMin}
                onChange={(v) => onUpdateItem(selected.id, { uMin: v })}
              />
              <NumField
                label="u max"
                value={selected.uMax}
                onChange={(v) => onUpdateItem(selected.id, { uMax: v })}
              />
              <NumField
                label="v min"
                value={selected.vMin}
                onChange={(v) => onUpdateItem(selected.id, { vMin: v })}
              />
              <NumField
                label="v max"
                value={selected.vMax}
                onChange={(v) => onUpdateItem(selected.id, { vMax: v })}
              />
            </div>
            <ToggleRow
              label="Flip normal orientation"
              checked={selected.flipNormal}
              onChange={(v) => onUpdateItem(selected.id, { flipNormal: v })}
            />
          </div>
        )}

        {selected?.kind === "curve" && (
          <div className="space-y-2 pt-1 border-t border-text/10 dark:border-white/10">
            {(
              [
                { key: "comp1Expr", label: `${coordLabels.c1}(t) =` },
                { key: "comp2Expr", label: `${coordLabels.c2}(t) =` },
                { key: "comp3Expr", label: `${coordLabels.c3}(t) =` },
              ] as const
            ).map((row) => (
              <div key={row.key} className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono text-text/60 shrink-0 w-14">
                  {row.label}
                </span>
                <CanvasMathInput
                  ariaLabel={`${selected.name} ${row.label}`}
                  keyboardLabel={`${selected.name} ${row.label}`}
                  value={selected[row.key]}
                  onChange={(val) =>
                    onUpdateItem(selected.id, { [row.key]: val })
                  }
                  compact={true}
                />
              </div>
            ))}
            {params &&
              (() => {
                const rowParams = extractParametersFromExpressions([
                  { expr: selected.comp1Expr, context: "parametric3d_curve" },
                  { expr: selected.comp2Expr, context: "parametric3d_curve" },
                  { expr: selected.comp3Expr, context: "parametric3d_curve" },
                ]);
                return rowParams.length > 0 ? (
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                ) : null;
              })()}
            {itemErrors.get(selected.id) && (
              <p className="text-[11px] text-red-600 dark:text-red-400">
                {itemErrors.get(selected.id)}
              </p>
            )}
            <div className="grid grid-cols-2 gap-1.5">
              <NumField
                label="t min"
                value={selected.tMin}
                onChange={(v) => onUpdateItem(selected.id, { tMin: v })}
              />
              <NumField
                label="t max"
                value={selected.tMax}
                onChange={(v) => onUpdateItem(selected.id, { tMax: v })}
              />
            </div>
            <SliderRow
              label="Samples"
              value={selected.samples}
              defaultValue={220}
              min={40}
              max={600}
              step={20}
              format={(v) => `${Math.round(v)}`}
              onChange={(v) =>
                onUpdateItem(selected.id, { samples: Math.round(v) })
              }
            />
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-text/75">Color</span>
              <input
                type="color"
                value={selected.color}
                onChange={(e) =>
                  onUpdateItem(selected.id, { color: e.target.value })
                }
                className="h-5 w-8 cursor-pointer rounded-sm border border-text/20 bg-transparent"
              />
            </div>
          </div>
        )}

        {selected?.kind === "quiver" && (
          <div className="space-y-2 pt-1 border-t border-text/10 dark:border-white/10">
            {(
              [
                { key: "pExpr", label: "P =" },
                { key: "qExpr", label: "Q =" },
                { key: "rExpr", label: "R =" },
              ] as const
            ).map((row) => (
              <div key={row.key} className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono text-text/60 shrink-0 w-7">
                  {row.label}
                </span>
                <CanvasMathInput
                  ariaLabel={`${selected.name} ${row.label}`}
                  keyboardLabel={`${selected.name} ${row.label}`}
                  value={selected[row.key]}
                  onChange={(val) =>
                    onUpdateItem(selected.id, { [row.key]: val })
                  }
                  compact={true}
                />
              </div>
            ))}
            {params &&
              (() => {
                const rowParams = extractParametersFromExpressions([
                  { expr: selected.pExpr, context: "scalar3d" },
                  { expr: selected.qExpr, context: "scalar3d" },
                  { expr: selected.rExpr, context: "scalar3d" },
                ]);
                return rowParams.length > 0 ? (
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                ) : null;
              })()}
            {itemErrors.get(selected.id) && (
              <p className="text-[11px] text-red-600 dark:text-red-400">
                {itemErrors.get(selected.id)}
              </p>
            )}
            <SliderRow
              label="Grid density"
              value={selected.density}
              defaultValue={5}
              min={3}
              max={9}
              step={1}
              format={(v) => `${Math.round(v)}³`}
              onChange={(v) =>
                onUpdateItem(selected.id, { density: Math.round(v) })
              }
            />
            <SliderRow
              label="Arrow scale"
              value={selected.scale}
              defaultValue={0.85}
              min={0.2}
              max={2.2}
              step={0.05}
              onChange={(v) => onUpdateItem(selected.id, { scale: v })}
            />
            <ToggleRow
              label="Color by magnitude"
              checked={selected.colorByMagnitude}
              onChange={(v) =>
                onUpdateItem(selected.id, { colorByMagnitude: v })
              }
            />
            <ToggleRow
              label="Color by divergence sign"
              checked={selected.showDivergenceColors}
              onChange={(v) =>
                onUpdateItem(selected.id, { showDivergenceColors: v })
              }
            />
            {selected.colorByMagnitude && !selected.showDivergenceColors && (
              <div className="space-y-1.5 pl-2 border-l border-text/12 dark:border-white/12">
                <RampSelect
                  label="Magnitude ramp"
                  value={selected.colormap ?? "plasma"}
                  reverse={Boolean(selected.reverseColormap)}
                  onChange={(colormap) =>
                    onUpdateItem(selected.id, { colormap })
                  }
                />
                <ToggleRow
                  label="Reverse ramp"
                  checked={Boolean(selected.reverseColormap)}
                  onChange={(reverseColormap) =>
                    onUpdateItem(selected.id, { reverseColormap })
                  }
                />
              </div>
            )}
            {!selected.colorByMagnitude && !selected.showDivergenceColors && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-text/75">Vector color</span>
                <input
                  type="color"
                  value={selected.color}
                  onChange={(e) =>
                    onUpdateItem(selected.id, { color: e.target.value })
                  }
                  className="h-5 w-8 cursor-pointer rounded-sm border border-text/20 bg-transparent"
                />
              </div>
            )}
          </div>
        )}
      </Section>

      {/* 2. Surface Styling & Contours */}
      {isSurface && selected && (
        <Section
          title="Surface & Contours"
          defaultOpen={true}
          summary={selected.renderStyle}
        >
          <div
            role="group"
            aria-label="Surface render style"
            className="grid grid-cols-3 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden"
          >
            {(
              [
                { id: "colormap", label: "Colormap" },
                { id: "solid", label: "Solid" },
                { id: "wireframe", label: "Wireframe" },
              ] as Array<{ id: SurfaceRenderStyle3D; label: string }>
            ).map((st) => {
              const active = selected.renderStyle === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onUpdateItem(selected.id, { renderStyle: st.id })
                  }
                  className={`px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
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

          {selected.renderStyle === "colormap" && (
            <div className="space-y-1.5">
              <RampSelect
                value={selected.colormap}
                reverse={Boolean(selected.reverseColormap)}
                onChange={(colormap) => onUpdateItem(selected.id, { colormap })}
              />
              <ToggleRow
                label="Reverse ramp"
                checked={Boolean(selected.reverseColormap)}
                onChange={(reverseColormap) =>
                  onUpdateItem(selected.id, { reverseColormap })
                }
              />
            </div>
          )}

          {selected.renderStyle !== "colormap" && (
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-text/75">Surface color</span>
              <input
                type="color"
                value={selected.color}
                onChange={(e) =>
                  onUpdateItem(selected.id, { color: e.target.value })
                }
                className="h-5 w-8 cursor-pointer rounded-sm border border-text/20 bg-transparent"
              />
            </div>
          )}

          <SliderRow
            label="Opacity"
            value={selected.opacity}
            defaultValue={0.92}
            min={0.15}
            max={1}
            step={0.02}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => onUpdateItem(selected.id, { opacity: v })}
          />

          {selected.kind === "surface" &&
            (() => {
              const resRange = getMeshResolutionRange3D(activeBounds);
              const expValue = snapPowerOf2Exp3D(
                selected.resolution,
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
                    onUpdateItem(selected.id, {
                      resolution: 1 << Math.round(exp),
                    })
                  }
                />
              );
            })()}

          <div className="space-y-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
            <ToggleRow
              label="Surface contours"
              checked={selected.surfaceContours.enabled}
              onChange={(v) =>
                onUpdateItem(selected.id, {
                  surfaceContours: { ...selected.surfaceContours, enabled: v },
                })
              }
            />
            {selected.surfaceContours.enabled && (
              <div className="space-y-1.5 pl-2 border-l border-text/12 dark:border-white/12">
                <SliderRow
                  label="Interval"
                  value={selected.surfaceContours.interval}
                  defaultValue={0.4}
                  min={0.1}
                  max={2.0}
                  step={0.05}
                  onChange={(v) =>
                    onUpdateItem(selected.id, {
                      surfaceContours: {
                        ...selected.surfaceContours,
                        interval: v,
                      },
                    })
                  }
                />
                <ToggleRow
                  label="Use colormap ramp"
                  checked={Boolean(selected.surfaceContours.useColormap)}
                  onChange={(useColormap) =>
                    onUpdateItem(selected.id, {
                      surfaceContours: {
                        ...selected.surfaceContours,
                        useColormap,
                        colormap:
                          selected.surfaceContours.colormap ??
                          selected.colormap,
                      },
                    })
                  }
                />
                {selected.surfaceContours.useColormap ? (
                  <div className="space-y-1.5">
                    <RampSelect
                      label="Contour ramp"
                      value={
                        selected.surfaceContours.colormap ?? selected.colormap
                      }
                      reverse={Boolean(
                        selected.surfaceContours.reverseColormap,
                      )}
                      onChange={(colormap) =>
                        onUpdateItem(selected.id, {
                          surfaceContours: {
                            ...selected.surfaceContours,
                            colormap,
                          },
                        })
                      }
                    />
                    <ToggleRow
                      label="Reverse ramp"
                      checked={Boolean(
                        selected.surfaceContours.reverseColormap,
                      )}
                      onChange={(reverseColormap) =>
                        onUpdateItem(selected.id, {
                          surfaceContours: {
                            ...selected.surfaceContours,
                            reverseColormap,
                          },
                        })
                      }
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-text/70">Color</span>
                    <input
                      type="color"
                      value={selected.surfaceContours.color}
                      onChange={(e) =>
                        onUpdateItem(selected.id, {
                          surfaceContours: {
                            ...selected.surfaceContours,
                            color: e.target.value,
                          },
                        })
                      }
                      className="h-5 w-8 cursor-pointer rounded-sm border border-text/20 bg-transparent"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="text-[11px] text-text/65 pt-1">
              Projected contours
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(["xy", "xz", "yz"] as const).map((plane) => {
                const active = selected.projectedContours[plane];
                return (
                  <button
                    key={plane}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdateItem(selected.id, {
                        projectedContours: {
                          ...selected.projectedContours,
                          [plane]: !active,
                        },
                      })
                    }
                    className={`py-1 text-[11px] font-mono uppercase rounded-sm border transition-colors ${
                      active
                        ? "border-secondary bg-secondary/12 text-secondary font-semibold dark:border-indigo-400/70 dark:text-indigo-200 dark:bg-indigo-500/20"
                        : "border-text/15 dark:border-white/15 text-text/65 hover:bg-text/5"
                    }`}
                  >
                    {plane}
                  </button>
                );
              })}
            </div>
            {(selected.projectedContours.xy ||
              selected.projectedContours.xz ||
              selected.projectedContours.yz) && (
              <div className="space-y-1.5 pl-2 border-l border-text/12 dark:border-white/12">
                <SliderRow
                  label="Proj. interval"
                  value={selected.projectedContours.interval}
                  defaultValue={0.4}
                  min={0.1}
                  max={2.0}
                  step={0.05}
                  onChange={(v) =>
                    onUpdateItem(selected.id, {
                      projectedContours: {
                        ...selected.projectedContours,
                        interval: v,
                      },
                    })
                  }
                />
                <ToggleRow
                  label="Use colormap ramp"
                  checked={Boolean(selected.projectedContours.useColormap)}
                  onChange={(useColormap) =>
                    onUpdateItem(selected.id, {
                      projectedContours: {
                        ...selected.projectedContours,
                        useColormap,
                        colormap:
                          selected.projectedContours.colormap ??
                          selected.colormap,
                      },
                    })
                  }
                />
                {selected.projectedContours.useColormap ? (
                  <div className="space-y-1.5">
                    <RampSelect
                      label="Proj. contour ramp"
                      value={
                        selected.projectedContours.colormap ?? selected.colormap
                      }
                      reverse={Boolean(
                        selected.projectedContours.reverseColormap,
                      )}
                      onChange={(colormap) =>
                        onUpdateItem(selected.id, {
                          projectedContours: {
                            ...selected.projectedContours,
                            colormap,
                          },
                        })
                      }
                    />
                    <ToggleRow
                      label="Reverse ramp"
                      checked={Boolean(
                        selected.projectedContours.reverseColormap,
                      )}
                      onChange={(reverseColormap) =>
                        onUpdateItem(selected.id, {
                          projectedContours: {
                            ...selected.projectedContours,
                            reverseColormap,
                          },
                        })
                      }
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-text/70">Proj. color</span>
                    <input
                      type="color"
                      value={selected.projectedContours.color}
                      onChange={(e) =>
                        onUpdateItem(selected.id, {
                          projectedContours: {
                            ...selected.projectedContours,
                            color: e.target.value,
                          },
                        })
                      }
                      className="h-5 w-8 cursor-pointer rounded-sm border border-text/20 bg-transparent"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </Section>
      )}

      {/* 3. Axes & Bounds */}
      <Section
        title="Axes & Bounds"
        defaultOpen={true}
        summary={domainMode === "dynamic" ? "Dynamic" : "Custom"}
      >
        <div
          role="group"
          aria-label="Plot domain mode"
          className="grid grid-cols-2 border border-text/20 dark:border-white/20 rounded-sm overflow-hidden"
        >
          {(
            [
              { id: "dynamic", label: "Dynamic" },
              { id: "custom", label: "Custom" },
            ] as Array<{ id: DomainMode3D; label: string }>
          ).map((dm) => {
            const active = domainMode === dm.id;
            return (
              <button
                key={dm.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeDomainMode(dm.id)}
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

        {domainMode === "dynamic" ? (
          <div className="space-y-1.5">
            <p className="text-[11px] text-text/60 leading-snug">
              Bounds follow camera zoom and pan automatically with a fixed
              aspect ratio.
            </p>
            <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums text-text/80 pt-0.5">
              <div>
                <div className="text-text/50">x</div>
                <div>
                  [{activeBounds.xMin.toFixed(1)},{" "}
                  {activeBounds.xMax.toFixed(1)}]
                </div>
              </div>
              <div>
                <div className="text-text/50">y</div>
                <div>
                  [{activeBounds.yMin.toFixed(1)},{" "}
                  {activeBounds.yMax.toFixed(1)}]
                </div>
              </div>
              <div>
                <div className="text-text/50">z</div>
                <div>
                  [{activeBounds.zMin.toFixed(1)},{" "}
                  {activeBounds.zMax.toFixed(1)}]
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onUpdateBounds(activeBounds);
                onChangeDomainMode("custom");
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
                value={bounds.xMin}
                onChange={(v) =>
                  onUpdateBounds({ xMin: Math.min(v, bounds.xMax - 0.5) })
                }
              />
              <NumField
                label="x max"
                value={bounds.xMax}
                onChange={(v) =>
                  onUpdateBounds({ xMax: Math.max(v, bounds.xMin + 0.5) })
                }
              />
              <NumField
                label="y min"
                value={bounds.yMin}
                onChange={(v) =>
                  onUpdateBounds({ yMin: Math.min(v, bounds.yMax - 0.5) })
                }
              />
              <NumField
                label="y max"
                value={bounds.yMax}
                onChange={(v) =>
                  onUpdateBounds({ yMax: Math.max(v, bounds.yMin + 0.5) })
                }
              />
              <NumField
                label="z min"
                value={bounds.zMin}
                onChange={(v) =>
                  onUpdateBounds({ zMin: Math.min(v, bounds.zMax - 0.5) })
                }
              />
              <NumField
                label="z max"
                value={bounds.zMax}
                onChange={(v) =>
                  onUpdateBounds({ zMax: Math.max(v, bounds.zMin + 0.5) })
                }
              />
            </div>
            <button
              type="button"
              onClick={() => onUpdateBounds(DEFAULT_BOUNDS_3D)}
              className="text-[11px] text-secondary hover:underline"
            >
              Reset default bounds
            </button>
          </div>
        )}
      </Section>

      {/* 4. Differential Calculus */}
      <Section
        title="Differential Calculus"
        defaultOpen={false}
        summary={diffConfig.enabled ? "On" : "Off"}
      >
        <ToggleRow
          label="Enable analysis"
          checked={diffConfig.enabled}
          onChange={(v) => onUpdateDiffConfig({ enabled: v })}
        />
        {diffConfig.enabled && (
          <div className="space-y-2">
            {explicitSurfaces.length > 0 && (
              <label className="block text-[11px] text-text/75">
                Target surface
                <select
                  value={diffConfig.targetSurfaceId ?? explicitSurfaces[0].id}
                  onChange={(e) =>
                    onUpdateDiffConfig({ targetSurfaceId: e.target.value })
                  }
                  className="mt-0.5 w-full rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-1 text-xs font-mono text-text"
                >
                  {explicitSurfaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}: {s.expression}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="grid grid-cols-2 gap-1.5">
              <NumField
                label="probe x"
                value={diffConfig.probeX}
                onChange={(v) => onUpdateDiffConfig({ probeX: v })}
              />
              <NumField
                label="probe y"
                value={diffConfig.probeY}
                onChange={(v) => onUpdateDiffConfig({ probeY: v })}
              />
              <NumField
                label="dir dx"
                value={diffConfig.dirX}
                onChange={(v) => onUpdateDiffConfig({ dirX: v })}
              />
              <NumField
                label="dir dy"
                value={diffConfig.dirY}
                onChange={(v) => onUpdateDiffConfig({ dirY: v })}
              />
            </div>
            <ToggleRow
              label="Show gradient ∇f"
              checked={diffConfig.showGradient}
              onChange={(v) => onUpdateDiffConfig({ showGradient: v })}
            />
            <ToggleRow
              label="Show directional D_u f"
              checked={diffConfig.showDirectional}
              onChange={(v) => onUpdateDiffConfig({ showDirectional: v })}
            />
            <ToggleRow
              label="Show tangent plane"
              checked={diffConfig.showTangentPlane}
              onChange={(v) => onUpdateDiffConfig({ showTangentPlane: v })}
            />
            <ToggleRow
              label="Detect critical points"
              checked={diffConfig.detectCriticalPoints}
              onChange={(v) => onUpdateDiffConfig({ detectCriticalPoints: v })}
            />

            {diffProbe?.valid && diffProbe.gradient && (
              <div className="pt-1.5 border-t border-text/10 dark:border-white/10 space-y-1 text-[11px] font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-text/60">∇f</span>
                  <span>
                    ({diffProbe.gradient.gx.toFixed(3)},{" "}
                    {diffProbe.gradient.gy.toFixed(3)})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text/60">|∇f|</span>
                  <span>{diffProbe.gradient.norm.toFixed(4)}</span>
                </div>
                {diffProbe.directionalDerivative !== null && (
                  <div className="flex justify-between">
                    <span className="text-text/60">D_u f</span>
                    <span>{diffProbe.directionalDerivative.toFixed(4)}</span>
                  </div>
                )}
                {diffProbe.hessian && (
                  <div className="flex justify-between">
                    <span className="text-text/60">det(H)</span>
                    <span>{diffProbe.hessian.det.toFixed(3)}</span>
                  </div>
                )}
              </div>
            )}
            {diffProbe && !diffProbe.valid && diffProbe.note && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                {diffProbe.note}
              </p>
            )}

            {diffConfig.detectCriticalPoints && criticalPoints.length > 0 && (
              <div className="pt-1.5 border-t border-text/10 dark:border-white/10 space-y-1 max-h-40 overflow-y-auto">
                <div className="text-[10px] uppercase tracking-wider text-text/55">
                  Critical points ({criticalPoints.length})
                </div>
                {criticalPoints.map((cp) => (
                  <button
                    key={cp.id}
                    type="button"
                    onClick={() =>
                      onUpdateDiffConfig({ probeX: cp.x, probeY: cp.y })
                    }
                    className="w-full flex items-center justify-between text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-sm hover:bg-text/5 dark:hover:bg-white/8"
                  >
                    <span
                      className={
                        cp.kind === "max"
                          ? "text-emerald-700 dark:text-emerald-300"
                          : cp.kind === "min"
                            ? "text-sky-700 dark:text-sky-300"
                            : cp.kind === "saddle"
                              ? "text-amber-700 dark:text-amber-300"
                              : "text-text/60"
                      }
                    >
                      {cp.kind}
                    </span>
                    <span className="text-text/80">
                      ({cp.x.toFixed(2)}, {cp.y.toFixed(2)}, {cp.z.toFixed(2)})
                    </span>
                  </button>
                ))}
              </div>
            )}
            <SliderRow
              label="Critical search grid"
              value={diffConfig.criticalGridSize}
              defaultValue={DEFAULT_DIFF_CONFIG.criticalGridSize}
              min={8}
              max={28}
              step={2}
              format={(v) => `${Math.round(v)}×${Math.round(v)}`}
              onChange={(v) =>
                onUpdateDiffConfig({ criticalGridSize: Math.round(v) })
              }
            />
          </div>
        )}
      </Section>

      {/* 5. Integral Calculus */}
      <Section
        title="Integral Calculus"
        defaultOpen={false}
        summary={lineIntConfig.enabled || surfIntConfig.enabled ? "On" : "Off"}
      >
        {/* Line Integral */}
        <ToggleRow
          label="Scalar line integral ∫_C f ds"
          checked={lineIntConfig.enabled}
          onChange={(v) => onUpdateLineIntConfig({ enabled: v })}
        />
        {lineIntConfig.enabled && (
          <div className="space-y-2 pl-2 border-l border-text/12 dark:border-white/12">
            <div className="grid grid-cols-2 border border-text/18 dark:border-white/18 rounded-sm overflow-hidden">
              {(["polyline", "parametric"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateLineIntConfig({ mode: m })}
                  className={`py-1 text-[11px] capitalize ${
                    lineIntConfig.mode === m
                      ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                      : "text-text/70 hover:bg-text/5"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono text-text/60 shrink-0">
                f =
              </span>
              <CanvasMathInput
                ariaLabel="Line integral integrand"
                keyboardLabel="Line integral f"
                value={lineIntConfig.integrandExpr}
                onChange={(integrandExpr) =>
                  onUpdateLineIntConfig({ integrandExpr })
                }
                compact={true}
              />
            </div>
            {params &&
              (() => {
                const rowParams = extractParametersFromExpression(
                  lineIntConfig.integrandExpr,
                  "scalar3d",
                );
                return rowParams.length > 0 ? (
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                ) : null;
              })()}

            {lineIntConfig.mode === "polyline" ? (
              <div className="space-y-1">
                {lineIntConfig.vertices.map((pt, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1 items-end"
                  >
                    <NumField
                      label={`P${idx + 1} x`}
                      value={pt.x}
                      onChange={(v) => onUpdateLineVertex(idx, "x", v)}
                    />
                    <NumField
                      label="y"
                      value={pt.y}
                      onChange={(v) => onUpdateLineVertex(idx, "y", v)}
                    />
                    <NumField
                      label="z"
                      value={pt.z}
                      onChange={(v) => onUpdateLineVertex(idx, "z", v)}
                    />
                    <button
                      type="button"
                      disabled={lineIntConfig.vertices.length <= 2}
                      onClick={() => onRemoveLineVertex(idx)}
                      className="pb-1.5 text-xs text-text/45 hover:text-red-500 disabled:opacity-30"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={onAddLineVertex}
                  className="text-[11px] text-secondary hover:underline"
                >
                  + Add vertex (or click in Edit mode)
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                {(["xExpr", "yExpr", "zExpr"] as const).map((k) => (
                  <div key={k} className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-text/60 w-9 shrink-0">
                      {k[0]}(t)=
                    </span>
                    <CanvasMathInput
                      ariaLabel={`Line integral path ${k[0]}(t)`}
                      keyboardLabel={`Path ${k[0]}(t)`}
                      value={lineIntConfig[k]}
                      onChange={(val) => onUpdateLineIntConfig({ [k]: val })}
                      compact={true}
                    />
                  </div>
                ))}
                {params &&
                  (() => {
                    const rowParams = extractParametersFromExpressions([
                      {
                        expr: lineIntConfig.xExpr,
                        context: "parametric3d_curve",
                      },
                      {
                        expr: lineIntConfig.yExpr,
                        context: "parametric3d_curve",
                      },
                      {
                        expr: lineIntConfig.zExpr,
                        context: "parametric3d_curve",
                      },
                    ]);
                    return rowParams.length > 0 ? (
                      <InlineParameterSliders
                        paramNames={rowParams}
                        params={params}
                      />
                    ) : null;
                  })()}
                <div className="grid grid-cols-2 gap-1.5">
                  <NumField
                    label="t min"
                    value={lineIntConfig.tMin}
                    onChange={(v) => onUpdateLineIntConfig({ tMin: v })}
                  />
                  <NumField
                    label="t max"
                    value={lineIntConfig.tMax}
                    onChange={(v) => onUpdateLineIntConfig({ tMax: v })}
                  />
                </div>
              </div>
            )}

            <SliderRow
              label="Subdivisions"
              value={lineIntConfig.subdivisions}
              defaultValue={DEFAULT_LINE_INTEGRAL_CONFIG.subdivisions}
              min={16}
              max={256}
              step={8}
              format={(v) => `${Math.round(v)}`}
              onChange={(v) =>
                onUpdateLineIntConfig({ subdivisions: Math.round(v) })
              }
            />

            {lineIntResult?.valid && lineIntResult.value !== null && (
              <div className="text-[11px] font-mono tabular-nums flex justify-between pt-0.5">
                <span className="text-text/65">∫_C f ds ≈</span>
                <span className="text-text font-medium">
                  {lineIntResult.value.toFixed(5)}
                  {lineIntResult.errorEstimate !== null && (
                    <span className="text-text/50 ml-1">
                      ±{lineIntResult.errorEstimate.toExponential(1)}
                    </span>
                  )}
                </span>
              </div>
            )}
            {lineIntResult?.warning && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                {lineIntResult.warning}
              </p>
            )}
          </div>
        )}

        {/* Surface Integral */}
        <div className="pt-2 border-t border-text/10 dark:border-white/10">
          <ToggleRow
            label="Scalar surface integral ∬_S f dS"
            checked={surfIntConfig.enabled}
            onChange={(v) => onUpdateSurfIntConfig({ enabled: v })}
          />
        </div>
        {surfIntConfig.enabled && (
          <div className="space-y-2 pl-2 border-l border-text/12 dark:border-white/12">
            {surfacesAll.length > 0 && (
              <select
                value={surfIntConfig.targetSurfaceId ?? surfacesAll[0].id}
                onChange={(e) =>
                  onUpdateSurfIntConfig({ targetSurfaceId: e.target.value })
                }
                className="w-full rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-1 text-xs font-mono text-text"
              >
                {surfacesAll.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({kindTag(s.kind)})
                  </option>
                ))}
              </select>
            )}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono text-text/60 shrink-0">
                f =
              </span>
              <CanvasMathInput
                ariaLabel="Surface integral integrand"
                keyboardLabel="Surface integral f"
                value={surfIntConfig.integrandExpr}
                onChange={(integrandExpr) =>
                  onUpdateSurfIntConfig({ integrandExpr })
                }
                compact={true}
              />
            </div>
            {params &&
              (() => {
                const rowParams = extractParametersFromExpression(
                  surfIntConfig.integrandExpr,
                  "scalar3d",
                );
                return rowParams.length > 0 ? (
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                ) : null;
              })()}
            <div className="grid grid-cols-2 gap-1.5">
              <NumField
                label="u min"
                value={surfIntConfig.uMin}
                onChange={(v) => onUpdateSurfIntConfig({ uMin: v })}
              />
              <NumField
                label="u max"
                value={surfIntConfig.uMax}
                onChange={(v) => onUpdateSurfIntConfig({ uMax: v })}
              />
              <NumField
                label="v min"
                value={surfIntConfig.vMin}
                onChange={(v) => onUpdateSurfIntConfig({ vMin: v })}
              />
              <NumField
                label="v max"
                value={surfIntConfig.vMax}
                onChange={(v) => onUpdateSurfIntConfig({ vMax: v })}
              />
            </div>
            <ToggleRow
              label="Highlight region on surface"
              checked={surfIntConfig.showRegionOverlay}
              onChange={(v) => onUpdateSurfIntConfig({ showRegionOverlay: v })}
            />
            <SliderRow
              label="Grid resolution"
              value={surfIntConfig.resolution}
              defaultValue={DEFAULT_SURFACE_INTEGRAL_CONFIG.resolution}
              min={8}
              max={48}
              step={2}
              format={(v) => `${Math.round(v)}×${Math.round(v)}`}
              onChange={(v) =>
                onUpdateSurfIntConfig({ resolution: Math.round(v) })
              }
            />
            {surfIntResult?.valid && surfIntResult.value !== null && (
              <div className="text-[11px] font-mono tabular-nums flex justify-between">
                <span className="text-text/65">∬_S f dS ≈</span>
                <span className="text-text font-medium">
                  {surfIntResult.value.toFixed(5)}
                  {surfIntResult.errorEstimate !== null && (
                    <span className="text-text/50 ml-1">
                      ±{surfIntResult.errorEstimate.toExponential(1)}
                    </span>
                  )}
                </span>
              </div>
            )}
            {surfIntResult?.warning && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                {surfIntResult.warning}
              </p>
            )}
          </div>
        )}
      </Section>

      {/* 6. Vector Calculus */}
      <Section
        title="Vector Calculus"
        defaultOpen={false}
        summary={vecCalcConfig.enabled ? "On" : "Off"}
      >
        <ToggleRow
          label="Enable divergence & flux"
          checked={vecCalcConfig.enabled}
          onChange={(v) => onUpdateVecCalcConfig({ enabled: v })}
        />
        {vecCalcConfig.enabled && (
          <div className="space-y-2">
            {vectorFields.length === 0 ? (
              <button
                type="button"
                onClick={() => onAddItem("quiver")}
                className="text-[11px] text-secondary hover:underline"
              >
                + Add a vector field to compute divergence & flux
              </button>
            ) : (
              <label className="block text-[11px] text-text/75">
                Vector field F
                <select
                  value={vecCalcConfig.targetFieldId ?? vectorFields[0].id}
                  onChange={(e) =>
                    onUpdateVecCalcConfig({ targetFieldId: e.target.value })
                  }
                  className="mt-0.5 w-full rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-1 text-xs font-mono text-text"
                >
                  {vectorFields.map((vf) => (
                    <option key={vf.id} value={vf.id}>
                      {vf.name}: ({vf.pExpr}, {vf.qExpr}, {vf.rExpr})
                    </option>
                  ))}
                </select>
              </label>
            )}
            {surfacesAll.length > 0 && (
              <label className="block text-[11px] text-text/75">
                Oriented surface S
                <select
                  value={vecCalcConfig.targetSurfaceId ?? surfacesAll[0].id}
                  onChange={(e) =>
                    onUpdateVecCalcConfig({ targetSurfaceId: e.target.value })
                  }
                  className="mt-0.5 w-full rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-1 text-xs font-mono text-text"
                >
                  {surfacesAll.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({kindTag(s.kind)})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <ToggleRow
              label="Show surface normals"
              checked={vecCalcConfig.showNormals}
              onChange={(v) => onUpdateVecCalcConfig({ showNormals: v })}
            />
            <ToggleRow
              label="Flip flux orientation (−n)"
              checked={vecCalcConfig.flipOrientation}
              onChange={(v) => onUpdateVecCalcConfig({ flipOrientation: v })}
            />
            <ToggleRow
              label="Color surface by ∇·F"
              checked={vecCalcConfig.showDivergenceOnSurface}
              onChange={(v) =>
                onUpdateVecCalcConfig({ showDivergenceOnSurface: v })
              }
            />
            {vecCalcConfig.showNormals && (
              <SliderRow
                label="Normal density"
                value={vecCalcConfig.normalDensity}
                defaultValue={DEFAULT_VECTOR_CALC_CONFIG.normalDensity}
                min={3}
                max={12}
                step={1}
                format={(v) => `${Math.round(v)}×${Math.round(v)}`}
                onChange={(v) =>
                  onUpdateVecCalcConfig({ normalDensity: Math.round(v) })
                }
              />
            )}
            <SliderRow
              label="Flux resolution"
              value={vecCalcConfig.fluxResolution}
              defaultValue={DEFAULT_VECTOR_CALC_CONFIG.fluxResolution}
              min={8}
              max={40}
              step={2}
              format={(v) => `${Math.round(v)}×${Math.round(v)}`}
              onChange={(v) =>
                onUpdateVecCalcConfig({ fluxResolution: Math.round(v) })
              }
            />

            {fluxResult?.valid && fluxResult.value !== null && (
              <div className="pt-1.5 border-t border-text/10 dark:border-white/10 text-[11px] font-mono tabular-nums flex justify-between">
                <span className="text-text/65">Φ = ∬ F·n dS ≈</span>
                <span className="text-text font-medium">
                  {fluxResult.value.toFixed(5)}
                  {fluxResult.errorEstimate !== null && (
                    <span className="text-text/50 ml-1">
                      ±{fluxResult.errorEstimate.toExponential(1)}
                    </span>
                  )}
                </span>
              </div>
            )}
            {divergenceProbe?.valid && divergenceProbe.value !== null && (
              <div className="text-[11px] font-mono tabular-nums flex justify-between">
                <span className="text-text/65">∇·F at probe</span>
                <span className="text-text font-medium">
                  {divergenceProbe.value.toFixed(4)}
                </span>
              </div>
            )}
          </div>
        )}
      </Section>

      {/* 7. Inspection & Pins */}
      <Section
        title="Pinned Points"
        defaultOpen={false}
        summary={`${pins.length}`}
      >
        {pins.length === 0 ? (
          <p className="text-[11px] text-text/55">
            Switch to Inspect / Pick mode and click a surface or curve to pin
            coordinates.
          </p>
        ) : (
          <div className="space-y-1.5">
            {pins.map((pin) => (
              <div
                key={pin.id}
                className="flex items-start justify-between gap-2 text-[11px] font-mono tabular-nums border-b border-text/8 dark:border-white/8 pb-1"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-text/90">
                    {pin.label}
                    {pin.plotName && (
                      <span className="ml-1.5 font-normal text-text/55">
                        · {pin.plotName}
                      </span>
                    )}
                  </div>
                  <div className="text-text/70 truncate">
                    {formatCoordReadout3D(pin.world, coordSystem3d, angleUnit)}
                  </div>
                  {pin.normal && (
                    <div className="text-[10px] text-text/50">
                      n = ({pin.normal.x.toFixed(2)}, {pin.normal.y.toFixed(2)},{" "}
                      {pin.normal.z.toFixed(2)})
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onRemovePin(pin.id)}
                  className="text-text/45 hover:text-red-500 shrink-0"
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={onClearPins}
              className="text-[11px] text-secondary hover:underline"
            >
              Clear all pins
            </button>
          </div>
        )}
      </Section>
    </div>
  );
}
