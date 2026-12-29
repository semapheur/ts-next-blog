"use client";

import { useState, type ReactNode } from "react";
import {
  CALC_POINT_COLORS_3D,
  ensureItemCalculusDefaults3D,
  type Bounds3D,
  type CriticalPoint3D,
  type CurveDiffPointResult3D,
  type CurveIntegralsResult3D,
  type DiffPointResult3D,
  type ExplicitSurface3DItem,
  type IntegralResult3D,
  type ParametricCurve3DItem,
  type ParametricSurface3DItem,
  type PlanarDomainMode,
  type Plot3DItem,
  type Point2D,
  type QuadratureTolerancePreset,
  type SelectedHandle3D,
  type VectorField3DItem,
  type VectorFieldDiffPointResult3D,
  type VectorVolumeQuantity,
  type VolumeDomainMode,
} from "../../graphing/plot3dTypes";
import { PlotNumField, PlotSegmented } from "./PlotUiPrimitives";
import ScalarInspectionInfo, {
  fromSurfaceDiffPointResult,
} from "./ScalarInspectionInfo";
import CriticalPointsPanel from "./CriticalPointsPanel";

export interface PerItemCalculusResults3D {
  diffPoints: Map<string, DiffPointResult3D>;
  gradientFieldMax: Map<string, number>;
  criticalPoints: Map<string, CriticalPoint3D[]>;
  surfaceLineInt: Map<string, IntegralResult3D>;
  surfaceDoubleInt: Map<string, IntegralResult3D>;
  surfaceScalarInt: Map<string, IntegralResult3D>;
  paramVolumeInt: Map<string, IntegralResult3D>;
  curveDiffPoints: Map<string, CurveDiffPointResult3D>;
  curveIntegrals: Map<string, CurveIntegralsResult3D>;
  vfDiffPoints: Map<string, VectorFieldDiffPointResult3D>;
  vfLineInt: Map<string, IntegralResult3D>;
  vfFluxInt: Map<string, IntegralResult3D>;
  vfVolumeInt: Map<string, IntegralResult3D>;
  vfDivMaxAbs: Map<string, number>;
  vfCurlMax: Map<string, number>;
}

function SubAccordion({
  title,
  summary,
  enabled,
  onToggleEnabled,
  children,
  defaultOpen = false,
}: {
  title: string;
  summary?: string;
  enabled: boolean;
  onToggleEnabled: (next: boolean) => void;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen || enabled);
  return (
    <div className="border-t border-text/10 dark:border-white/10 pt-1.5">
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 items-center gap-1 text-[11px] font-medium text-text/85 hover:text-text cursor-pointer"
        >
          <span className="inline-block w-3 text-left text-[9px] text-text/50">
            {open ? "▾" : "▸"}
          </span>
          <span className="truncate">{title}</span>
          {summary && (
            <span className="text-[10px] font-mono text-text/50 whitespace-nowrap">
              · {summary}
            </span>
          )}
        </button>
        <input
          type="checkbox"
          aria-label={`Enable ${title}`}
          checked={enabled}
          onChange={(e) => {
            onToggleEnabled(e.target.checked);
            if (e.target.checked) setOpen(true);
          }}
          className="h-3.5 w-3.5 accent-secondary cursor-pointer shrink-0"
        />
      </div>
      {open && (
        <div className="mt-1.5 flex flex-col gap-2 pl-2">{children}</div>
      )}
    </div>
  );
}

function CheckRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-1.5 text-[11px] text-text/80 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3 w-3 accent-secondary cursor-pointer shrink-0"
      />
      <span className="truncate">{label}</span>
    </label>
  );
}

function RangeRow({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const fmt = format ?? ((v: number) => v.toFixed(2));
  return (
    <label className="flex flex-col gap-0.5 text-[10.5px] text-text/75">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate">{label}</span>
        <span className="font-mono tabular-nums text-text/85">
          {fmt(value)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1 accent-secondary cursor-pointer"
      />
    </label>
  );
}

function ToleranceSelect({
  value,
  onChange,
}: {
  value: QuadratureTolerancePreset;
  onChange: (v: QuadratureTolerancePreset) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10.5px] text-text/60">Accuracy</span>
      <PlotSegmented<QuadratureTolerancePreset>
        ariaLabel="Numerical integration accuracy"
        value={value}
        onChange={onChange}
        size="xs"
        fullWidth={false}
        options={[
          { value: "fast", label: "Fast" },
          { value: "balanced", label: "Bal." },
          { value: "high", label: "High" },
        ]}
      />
    </div>
  );
}

function IntegralReadout({
  label,
  result,
}: {
  label: string;
  result?: IntegralResult3D;
}) {
  if (!result) return null;
  if (!result.valid || result.value === null) {
    return (
      <div className="text-[10.5px] text-amber-700 dark:text-amber-300 font-mono">
        {label}: {result.warning ?? "Undefined"}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-0.5 border-t border-text/10 dark:border-white/10 pt-1">
      <div className="flex items-baseline justify-between gap-2 text-[11px] font-mono tabular-nums">
        <span className="text-text/65">{label}</span>
        <span className="text-text font-medium">
          {result.value.toFixed(5)}
          {result.errorEstimate !== null && (
            <span className="ml-1 text-[10px] text-text/50">
              ±{result.errorEstimate.toExponential(1)}
            </span>
          )}
        </span>
      </div>
      {result.warning && (
        <p className="text-[10px] text-amber-700 dark:text-amber-300">
          {result.warning}
        </p>
      )}
    </div>
  );
}

function RawExprRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <label className="flex items-center gap-1.5 text-[10.5px]">
      <span className="shrink-0 font-mono text-text/60 min-w-[2.2rem]">
        {label}
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 font-mono text-[11px] text-text focus:outline-none focus:border-secondary"
      />
    </label>
  );
}

function isHandleSelected(
  selected: SelectedHandle3D | null,
  target: SelectedHandle3D,
): boolean {
  if (
    !selected ||
    selected.kind !== target.kind ||
    selected.itemId !== target.itemId
  ) {
    return false;
  }
  if ("pointId" in selected && "pointId" in target)
    return selected.pointId === target.pointId;
  if ("index" in selected && "index" in target)
    return selected.index === target.index;
  if ("bound" in selected && "bound" in target)
    return selected.bound === target.bound;
  if ("corner" in selected && "corner" in target)
    return selected.corner === target.corner;
  return false;
}

function PolygonVerticesEditor({
  vertices,
  onChange,
  onSelectIndex,
  labels = ["x", "y"],
}: {
  vertices: Point2D[];
  onChange: (next: Point2D[]) => void;
  onSelectIndex?: (index: number) => void;
  labels?: [string, string];
}) {
  return (
    <div className="flex flex-col gap-1">
      {vertices.map((v, idx) => (
        <div
          key={idx}
          className="grid grid-cols-[auto_1fr_1fr_auto] gap-1 items-end"
        >
          <button
            type="button"
            onClick={() => onSelectIndex?.(idx)}
            title={`Select vertex ${idx + 1} gizmo`}
            className="pb-1 text-[10px] font-mono text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
          >
            V{idx + 1}
          </button>
          <PlotNumField
            label={labels[0]}
            value={v.x}
            step={0.2}
            onChange={(x) =>
              onChange(vertices.map((p, i) => (i === idx ? { ...p, x } : p)))
            }
          />
          <PlotNumField
            label={labels[1]}
            value={v.y}
            step={0.2}
            onChange={(y) =>
              onChange(vertices.map((p, i) => (i === idx ? { ...p, y } : p)))
            }
          />
          <button
            type="button"
            disabled={vertices.length <= 2}
            onClick={() => onChange(vertices.filter((_, i) => i !== idx))}
            className="pb-1 text-xs text-text/45 hover:text-red-500 disabled:opacity-30 cursor-pointer"
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          const last = vertices[vertices.length - 1] ?? { x: 0, y: 0 };
          onChange([...vertices, { x: last.x + 0.5, y: last.y + 0.5 }]);
        }}
        className="self-start text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
      >
        + Add vertex
      </button>
    </div>
  );
}

// ============================================================================
// 1. Explicit Scalar Surface z = f(x, y)
// ============================================================================

export function SurfaceCalculusSections3D({
  item: rawItem,
  results,
  selectedHandle,
  onSelectHandle,
  hoveredCriticalPoint,
  onHoverCriticalPoint,
  onUpdateItem,
}: {
  item: ExplicitSurface3DItem;
  results: PerItemCalculusResults3D;
  selectedHandle: SelectedHandle3D | null;
  onSelectHandle: (h: SelectedHandle3D | null) => void;
  hoveredCriticalPoint?: { itemId: string; cpId: string } | null;
  onHoverCriticalPoint?: (cp: { itemId: string; cpId: string } | null) => void;
  onUpdateItem: (id: string, patch: Partial<Plot3DItem>) => void;
}) {
  const item = ensureItemCalculusDefaults3D(rawItem);
  const diff = item.diff!;
  const integ = item.integration!;
  const cps = results.criticalPoints.get(item.id) ?? [];

  const updateDiff = (patch: Partial<typeof diff>) =>
    onUpdateItem(item.id, { diff: { ...diff, ...patch } });
  const updateInt = (patch: Partial<typeof integ>) =>
    onUpdateItem(item.id, { integration: { ...integ, ...patch } });

  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <SubAccordion
        title="Differentiation"
        summary={
          diff.enabled
            ? `${diff.points.length} pt${diff.points.length === 1 ? "" : "s"}`
            : "Off"
        }
        enabled={diff.enabled}
        onToggleEnabled={(enabled) => updateDiff({ enabled })}
      >
        <CheckRow
          label="Gradient field"
          checked={diff.gradientField.enabled}
          onChange={(enabled) =>
            updateDiff({ gradientField: { ...diff.gradientField, enabled } })
          }
        />
        {diff.gradientField.enabled && (
          <div className="grid grid-cols-2 gap-2 pl-2 border-l border-text/10 dark:border-white/10">
            <RangeRow
              label="Density"
              value={diff.gradientField.density}
              min={4}
              max={14}
              step={1}
              format={(v) => `${Math.round(v)}×${Math.round(v)}`}
              onChange={(v) =>
                updateDiff({
                  gradientField: {
                    ...diff.gradientField,
                    density: Math.round(v),
                  },
                })
              }
            />
            <RangeRow
              label="Scale"
              value={diff.gradientField.scale}
              min={0.25}
              max={1.8}
              step={0.05}
              onChange={(scale) =>
                updateDiff({ gradientField: { ...diff.gradientField, scale } })
              }
            />
          </div>
        )}

        <CriticalPointsPanel
          itemId={item.id}
          enabled={diff.detectCriticalPoints}
          onToggleEnabled={(detectCriticalPoints) =>
            updateDiff({ detectCriticalPoints })
          }
          points={cps}
          hoveredCriticalPoint={hoveredCriticalPoint}
          onHoverCriticalPoint={onHoverCriticalPoint}
        />

        <div className="flex items-center justify-between pt-1 border-t border-text/10 dark:border-white/10">
          <span className="text-[10.5px] text-text/60">Inspection points</span>
          <button
            type="button"
            onClick={() => {
              const idx = diff.points.length + 1;
              const id = `${item.id}-dp-${Date.now()}`;
              const color =
                CALC_POINT_COLORS_3D[(idx - 1) % CALC_POINT_COLORS_3D.length];
              updateDiff({
                enabled: true,
                points: [
                  ...diff.points,
                  {
                    id,
                    label: `P${idx}`,
                    color,
                    visible: true,
                    surfaceId: item.id,
                    u: 0.5 * (item.uMin + item.uMax),
                    v: 0.5 * (item.vMin + item.vMax),
                    showTangentPlane: true,
                    showNormal: true,
                    showGradient: true,
                    showDirectional: true,
                    dirAngleDeg: 0,
                    planeSize: 0.9,
                    vectorScale: 1.0,
                  },
                ],
              });
              onSelectHandle({
                kind: "surfaceDiffPoint",
                itemId: item.id,
                pointId: id,
              });
            }}
            className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
          >
            + Add point
          </button>
        </div>

        {diff.points.map((pt) => {
          const isSel = isHandleSelected(selectedHandle, {
            kind: "surfaceDiffPoint",
            itemId: item.id,
            pointId: pt.id,
          });
          const res = results.diffPoints.get(`${item.id}:${pt.id}`);
          const patchPt = (patch: Partial<typeof pt>) =>
            updateDiff({
              points: diff.points.map((p) =>
                p.id === pt.id ? { ...p, ...patch } : p,
              ),
            });
          return (
            <div
              key={pt.id}
              className={`flex flex-col gap-1.5 rounded-sm border p-1.5 ${
                isSel
                  ? "border-secondary/60 bg-secondary/5"
                  : "border-text/10 dark:border-white/10"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onSelectHandle({
                      kind: "surfaceDiffPoint",
                      itemId: item.id,
                      pointId: pt.id,
                    })
                  }
                  className="flex items-center gap-1.5 text-[11px] font-medium text-text cursor-pointer"
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: pt.color }}
                  />
                  <span>{pt.label}</span>
                  {isSel && (
                    <span className="text-[9.5px] font-mono text-secondary dark:text-indigo-300">
                      gizmo
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateDiff({
                      points: diff.points.filter((p) => p.id !== pt.id),
                    })
                  }
                  className="text-xs text-text/45 hover:text-red-500 cursor-pointer"
                >
                  ×
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <PlotNumField
                  label="x"
                  value={pt.u}
                  step={0.1}
                  onChange={(u) => patchPt({ u })}
                />
                <PlotNumField
                  label="y"
                  value={pt.v}
                  step={0.1}
                  onChange={(v) => patchPt({ v })}
                />
              </div>
              <RangeRow
                label="Direction angle"
                value={pt.dirAngleDeg}
                min={0}
                max={360}
                step={5}
                format={(v) => `${Math.round(v)}°`}
                onChange={(dirAngleDeg) => patchPt({ dirAngleDeg })}
              />
              <div className="grid grid-cols-2 gap-1">
                <CheckRow
                  label="Gradient"
                  checked={pt.showGradient}
                  onChange={(showGradient) => patchPt({ showGradient })}
                />
                <CheckRow
                  label="Directional"
                  checked={pt.showDirectional}
                  onChange={(showDirectional) => patchPt({ showDirectional })}
                />
                <CheckRow
                  label="Tangent plane"
                  checked={pt.showTangentPlane}
                  onChange={(showTangentPlane) => patchPt({ showTangentPlane })}
                />
                <CheckRow
                  label="Normal"
                  checked={pt.showNormal}
                  onChange={(showNormal) => patchPt({ showNormal })}
                />
              </div>
              {res &&
                (!res.valid || res.gradient2d ? (
                  <ScalarInspectionInfo
                    data={fromSurfaceDiffPointResult(res, pt.dirAngleDeg)}
                  />
                ) : (
                  <div className="font-mono tabular-nums text-[10px] text-text/75 flex flex-col gap-0.5 pt-0.5 border-t border-text/10 dark:border-white/10">
                    {res.directionalDerivative !== null && (
                      <div>Dᵤf = {res.directionalDerivative.toFixed(4)}</div>
                    )}
                  </div>
                ))}
            </div>
          );
        })}
      </SubAccordion>

      <SubAccordion
        title="Integration"
        summary={
          integ.lineIntegral.enabled ||
          integ.doubleIntegral.enabled ||
          integ.surfaceIntegral.enabled
            ? "On"
            : "Off"
        }
        enabled={
          integ.lineIntegral.enabled ||
          integ.doubleIntegral.enabled ||
          integ.surfaceIntegral.enabled
        }
        onToggleEnabled={(on) =>
          updateInt({
            doubleIntegral: { ...integ.doubleIntegral, enabled: on },
          })
        }
      >
        {/* Line Integral */}
        <div className="flex flex-col gap-1.5">
          <CheckRow
            label="Line integral ∫ f ds"
            checked={integ.lineIntegral.enabled}
            onChange={(enabled) =>
              updateInt({ lineIntegral: { ...integ.lineIntegral, enabled } })
            }
          />
          {integ.lineIntegral.enabled && (
            <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
              <PlotSegmented<"polyline" | "parametric">
                ariaLabel="Surface line integral path mode"
                value={integ.lineIntegral.mode}
                onChange={(mode) =>
                  updateInt({ lineIntegral: { ...integ.lineIntegral, mode } })
                }
                size="xs"
                options={[
                  { value: "polyline", label: "Polyline" },
                  { value: "parametric", label: "Parametric" },
                ]}
              />
              <RawExprRow
                label="f="
                value={integ.lineIntegral.integrandExpr}
                onChange={(integrandExpr) =>
                  updateInt({
                    lineIntegral: { ...integ.lineIntegral, integrandExpr },
                  })
                }
              />
              {integ.lineIntegral.mode === "polyline" ? (
                <PolygonVerticesEditor
                  vertices={integ.lineIntegral.vertices}
                  onChange={(vertices) =>
                    updateInt({
                      lineIntegral: { ...integ.lineIntegral, vertices },
                    })
                  }
                  onSelectIndex={(index) =>
                    onSelectHandle({
                      kind: "surfaceLineVertex",
                      itemId: item.id,
                      index,
                    })
                  }
                />
              ) : (
                <div className="flex flex-col gap-1">
                  <RawExprRow
                    label="x(t)"
                    value={integ.lineIntegral.xExpr}
                    onChange={(xExpr) =>
                      updateInt({
                        lineIntegral: { ...integ.lineIntegral, xExpr },
                      })
                    }
                  />
                  <RawExprRow
                    label="y(t)"
                    value={integ.lineIntegral.yExpr}
                    onChange={(yExpr) =>
                      updateInt({
                        lineIntegral: { ...integ.lineIntegral, yExpr },
                      })
                    }
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <PlotNumField
                      label="t min"
                      value={integ.lineIntegral.tMin}
                      step={0.5}
                      onChange={(tMin) =>
                        updateInt({
                          lineIntegral: { ...integ.lineIntegral, tMin },
                        })
                      }
                    />
                    <PlotNumField
                      label="t max"
                      value={integ.lineIntegral.tMax}
                      step={0.5}
                      onChange={(tMax) =>
                        updateInt({
                          lineIntegral: { ...integ.lineIntegral, tMax },
                        })
                      }
                    />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <RangeRow
                  label="Start A"
                  value={integ.lineIntegral.boundA}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(boundA) =>
                    updateInt({
                      lineIntegral: { ...integ.lineIntegral, boundA },
                    })
                  }
                />
                <RangeRow
                  label="End B"
                  value={integ.lineIntegral.boundB}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(boundB) =>
                    updateInt({
                      lineIntegral: { ...integ.lineIntegral, boundB },
                    })
                  }
                />
              </div>
              <div className="flex gap-3">
                <CheckRow
                  label="XY path"
                  checked={integ.lineIntegral.showPath}
                  onChange={(showPath) =>
                    updateInt({
                      lineIntegral: { ...integ.lineIntegral, showPath },
                    })
                  }
                />
                <CheckRow
                  label="Projection"
                  checked={integ.lineIntegral.showProjection}
                  onChange={(showProjection) =>
                    updateInt({
                      lineIntegral: { ...integ.lineIntegral, showProjection },
                    })
                  }
                />
              </div>
              <ToleranceSelect
                value={integ.lineIntegral.tolerance}
                onChange={(tolerance) =>
                  updateInt({
                    lineIntegral: { ...integ.lineIntegral, tolerance },
                  })
                }
              />
              <IntegralReadout
                label="∫ f ds ≈"
                result={results.surfaceLineInt.get(item.id)}
              />
            </div>
          )}
        </div>

        {/* Double Integral */}
        <div className="flex flex-col gap-1.5 border-t border-text/10 dark:border-white/10 pt-1.5">
          <CheckRow
            label="Double integral ∬ f dA"
            checked={integ.doubleIntegral.enabled}
            onChange={(enabled) =>
              updateInt({
                doubleIntegral: { ...integ.doubleIntegral, enabled },
              })
            }
          />
          {integ.doubleIntegral.enabled && (
            <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
              <RawExprRow
                label="f="
                value={integ.doubleIntegral.integrandExpr}
                onChange={(integrandExpr) =>
                  updateInt({
                    doubleIntegral: { ...integ.doubleIntegral, integrandExpr },
                  })
                }
              />
              <PlotSegmented<PlanarDomainMode>
                ariaLabel="Double integral domain mode"
                value={integ.doubleIntegral.domainMode}
                onChange={(domainMode) =>
                  updateInt({
                    doubleIntegral: { ...integ.doubleIntegral, domainMode },
                  })
                }
                size="xs"
                options={[
                  { value: "rectangle", label: "Rect" },
                  { value: "polygon", label: "Polygon" },
                  { value: "parametric", label: "Param." },
                ]}
              />
              {integ.doubleIntegral.domainMode === "rectangle" && (
                <div className="grid grid-cols-2 gap-1.5">
                  <PlotNumField
                    label="x min"
                    value={integ.doubleIntegral.xMin}
                    step={0.25}
                    onChange={(xMin) =>
                      updateInt({
                        doubleIntegral: { ...integ.doubleIntegral, xMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="x max"
                    value={integ.doubleIntegral.xMax}
                    step={0.25}
                    onChange={(xMax) =>
                      updateInt({
                        doubleIntegral: { ...integ.doubleIntegral, xMax },
                      })
                    }
                  />
                  <PlotNumField
                    label="y min"
                    value={integ.doubleIntegral.yMin}
                    step={0.25}
                    onChange={(yMin) =>
                      updateInt({
                        doubleIntegral: { ...integ.doubleIntegral, yMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="y max"
                    value={integ.doubleIntegral.yMax}
                    step={0.25}
                    onChange={(yMax) =>
                      updateInt({
                        doubleIntegral: { ...integ.doubleIntegral, yMax },
                      })
                    }
                  />
                </div>
              )}
              {integ.doubleIntegral.domainMode === "polygon" && (
                <PolygonVerticesEditor
                  vertices={integ.doubleIntegral.polygon}
                  onChange={(polygon) =>
                    updateInt({
                      doubleIntegral: { ...integ.doubleIntegral, polygon },
                    })
                  }
                  onSelectIndex={(index) =>
                    onSelectHandle({
                      kind: "surfaceDoublePolyVertex",
                      itemId: item.id,
                      index,
                    })
                  }
                />
              )}
              {integ.doubleIntegral.domainMode === "parametric" && (
                <div className="flex flex-col gap-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    <PlotNumField
                      label="u min"
                      value={integ.doubleIntegral.paramUMin}
                      step={0.25}
                      onChange={(paramUMin) =>
                        updateInt({
                          doubleIntegral: {
                            ...integ.doubleIntegral,
                            paramUMin,
                          },
                        })
                      }
                    />
                    <PlotNumField
                      label="u max"
                      value={integ.doubleIntegral.paramUMax}
                      step={0.25}
                      onChange={(paramUMax) =>
                        updateInt({
                          doubleIntegral: {
                            ...integ.doubleIntegral,
                            paramUMax,
                          },
                        })
                      }
                    />
                  </div>
                  <RawExprRow
                    label="y₁(u)"
                    value={integ.doubleIntegral.paramYMinExpr}
                    onChange={(paramYMinExpr) =>
                      updateInt({
                        doubleIntegral: {
                          ...integ.doubleIntegral,
                          paramYMinExpr,
                        },
                      })
                    }
                  />
                  <RawExprRow
                    label="y₂(u)"
                    value={integ.doubleIntegral.paramYMaxExpr}
                    onChange={(paramYMaxExpr) =>
                      updateInt({
                        doubleIntegral: {
                          ...integ.doubleIntegral,
                          paramYMaxExpr,
                        },
                      })
                    }
                  />
                </div>
              )}
              <div className="flex gap-3">
                <CheckRow
                  label="Domain"
                  checked={integ.doubleIntegral.showDomain}
                  onChange={(showDomain) =>
                    updateInt({
                      doubleIntegral: { ...integ.doubleIntegral, showDomain },
                    })
                  }
                />
                <CheckRow
                  label="Surface region"
                  checked={integ.doubleIntegral.showVolumeUnderSurface}
                  onChange={(showVolumeUnderSurface) =>
                    updateInt({
                      doubleIntegral: {
                        ...integ.doubleIntegral,
                        showVolumeUnderSurface,
                      },
                    })
                  }
                />
              </div>
              <ToleranceSelect
                value={integ.doubleIntegral.tolerance}
                onChange={(tolerance) =>
                  updateInt({
                    doubleIntegral: { ...integ.doubleIntegral, tolerance },
                  })
                }
              />
              <IntegralReadout
                label="∬ f dA ≈"
                result={results.surfaceDoubleInt.get(item.id)}
              />
            </div>
          )}
        </div>

        {/* Scalar Surface Integral */}
        <div className="flex flex-col gap-1.5 border-t border-text/10 dark:border-white/10 pt-1.5">
          <CheckRow
            label="Surface integral ∬ f dS"
            checked={integ.surfaceIntegral.enabled}
            onChange={(enabled) =>
              updateInt({
                surfaceIntegral: { ...integ.surfaceIntegral, enabled },
              })
            }
          />
          {integ.surfaceIntegral.enabled && (
            <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
              <RawExprRow
                label="f="
                value={integ.surfaceIntegral.integrandExpr}
                onChange={(integrandExpr) =>
                  updateInt({
                    surfaceIntegral: {
                      ...integ.surfaceIntegral,
                      integrandExpr,
                    },
                  })
                }
              />
              <PlotSegmented<PlanarDomainMode>
                ariaLabel="Surface integral domain mode"
                value={integ.surfaceIntegral.domainMode}
                onChange={(domainMode) =>
                  updateInt({
                    surfaceIntegral: { ...integ.surfaceIntegral, domainMode },
                  })
                }
                size="xs"
                options={[
                  { value: "rectangle", label: "Rect" },
                  { value: "polygon", label: "Polygon" },
                  { value: "parametric", label: "Param." },
                ]}
              />
              {integ.surfaceIntegral.domainMode === "rectangle" && (
                <div className="grid grid-cols-2 gap-1.5">
                  <PlotNumField
                    label="u min"
                    value={integ.surfaceIntegral.uMin}
                    step={0.25}
                    onChange={(uMin) =>
                      updateInt({
                        surfaceIntegral: { ...integ.surfaceIntegral, uMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="u max"
                    value={integ.surfaceIntegral.uMax}
                    step={0.25}
                    onChange={(uMax) =>
                      updateInt({
                        surfaceIntegral: { ...integ.surfaceIntegral, uMax },
                      })
                    }
                  />
                  <PlotNumField
                    label="v min"
                    value={integ.surfaceIntegral.vMin}
                    step={0.25}
                    onChange={(vMin) =>
                      updateInt({
                        surfaceIntegral: { ...integ.surfaceIntegral, vMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="v max"
                    value={integ.surfaceIntegral.vMax}
                    step={0.25}
                    onChange={(vMax) =>
                      updateInt({
                        surfaceIntegral: { ...integ.surfaceIntegral, vMax },
                      })
                    }
                  />
                </div>
              )}
              {integ.surfaceIntegral.domainMode === "polygon" && (
                <PolygonVerticesEditor
                  vertices={integ.surfaceIntegral.polygon}
                  labels={["u", "v"]}
                  onChange={(polygon) =>
                    updateInt({
                      surfaceIntegral: { ...integ.surfaceIntegral, polygon },
                    })
                  }
                  onSelectIndex={(index) =>
                    onSelectHandle({
                      kind: "surfaceScalarPolyVertex",
                      itemId: item.id,
                      index,
                    })
                  }
                />
              )}
              {integ.surfaceIntegral.domainMode === "parametric" && (
                <div className="flex flex-col gap-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    <PlotNumField
                      label="u min"
                      value={integ.surfaceIntegral.paramUMin}
                      step={0.25}
                      onChange={(paramUMin) =>
                        updateInt({
                          surfaceIntegral: {
                            ...integ.surfaceIntegral,
                            paramUMin,
                          },
                        })
                      }
                    />
                    <PlotNumField
                      label="u max"
                      value={integ.surfaceIntegral.paramUMax}
                      step={0.25}
                      onChange={(paramUMax) =>
                        updateInt({
                          surfaceIntegral: {
                            ...integ.surfaceIntegral,
                            paramUMax,
                          },
                        })
                      }
                    />
                  </div>
                  <RawExprRow
                    label="v₁(u)"
                    value={integ.surfaceIntegral.paramVMinExpr}
                    onChange={(paramVMinExpr) =>
                      updateInt({
                        surfaceIntegral: {
                          ...integ.surfaceIntegral,
                          paramVMinExpr,
                        },
                      })
                    }
                  />
                  <RawExprRow
                    label="v₂(u)"
                    value={integ.surfaceIntegral.paramVMaxExpr}
                    onChange={(paramVMaxExpr) =>
                      updateInt({
                        surfaceIntegral: {
                          ...integ.surfaceIntegral,
                          paramVMaxExpr,
                        },
                      })
                    }
                  />
                </div>
              )}
              <CheckRow
                label="Highlight region"
                checked={integ.surfaceIntegral.showRegionOverlay}
                onChange={(showRegionOverlay) =>
                  updateInt({
                    surfaceIntegral: {
                      ...integ.surfaceIntegral,
                      showRegionOverlay,
                    },
                  })
                }
              />
              <ToleranceSelect
                value={integ.surfaceIntegral.tolerance}
                onChange={(tolerance) =>
                  updateInt({
                    surfaceIntegral: { ...integ.surfaceIntegral, tolerance },
                  })
                }
              />
              <IntegralReadout
                label="∬ f dS ≈"
                result={results.surfaceScalarInt.get(item.id)}
              />
            </div>
          )}
        </div>
      </SubAccordion>
    </div>
  );
}

// ============================================================================
// 2. Parametric Surface r(u, v)
// ============================================================================

export function ParametricSurfaceCalculusSections3D({
  item: rawItem,
  results,
  selectedHandle,
  onSelectHandle,
  onUpdateItem,
}: {
  item: ParametricSurface3DItem;
  results: PerItemCalculusResults3D;
  selectedHandle: SelectedHandle3D | null;
  onSelectHandle: (h: SelectedHandle3D | null) => void;
  onUpdateItem: (id: string, patch: Partial<Plot3DItem>) => void;
}) {
  const item = ensureItemCalculusDefaults3D(rawItem);
  const diff = item.diff!;
  const integ = item.integration!;

  const updateDiff = (patch: Partial<typeof diff>) =>
    onUpdateItem(item.id, { diff: { ...diff, ...patch } });
  const updateInt = (patch: Partial<typeof integ>) =>
    onUpdateItem(item.id, { integration: { ...integ, ...patch } });

  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <SubAccordion
        title="Differentiation"
        summary={
          diff.enabled
            ? `${diff.points.length} pt${diff.points.length === 1 ? "" : "s"}`
            : "Off"
        }
        enabled={diff.enabled}
        onToggleEnabled={(enabled) => updateDiff({ enabled })}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] text-text/60">Inspection points</span>
          <button
            type="button"
            onClick={() => {
              const idx = diff.points.length + 1;
              const id = `${item.id}-dp-${Date.now()}`;
              updateDiff({
                enabled: true,
                points: [
                  ...diff.points,
                  {
                    id,
                    label: `P${idx}`,
                    color:
                      CALC_POINT_COLORS_3D[
                        (idx - 1) % CALC_POINT_COLORS_3D.length
                      ],
                    visible: true,
                    surfaceId: item.id,
                    u: 0.5 * (item.uMin + item.uMax),
                    v: 0.5 * (item.vMin + item.vMax),
                    showTangentPlane: true,
                    showNormal: true,
                    showGradient: true,
                    showDirectional: true,
                    dirAngleDeg: 0,
                    planeSize: 0.85,
                    vectorScale: 1.0,
                  },
                ],
              });
              onSelectHandle({
                kind: "paramSurfaceDiffPoint",
                itemId: item.id,
                pointId: id,
              });
            }}
            className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
          >
            + Add point
          </button>
        </div>

        {diff.points.map((pt) => {
          const isSel = isHandleSelected(selectedHandle, {
            kind: "paramSurfaceDiffPoint",
            itemId: item.id,
            pointId: pt.id,
          });
          const res = results.diffPoints.get(`${item.id}:${pt.id}`);
          const patchPt = (patch: Partial<typeof pt>) =>
            updateDiff({
              points: diff.points.map((p) =>
                p.id === pt.id ? { ...p, ...patch } : p,
              ),
            });
          return (
            <div
              key={pt.id}
              className={`flex flex-col gap-1.5 rounded-sm border p-1.5 ${
                isSel
                  ? "border-secondary/60 bg-secondary/5"
                  : "border-text/10 dark:border-white/10"
              }`}
            >
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    onSelectHandle({
                      kind: "paramSurfaceDiffPoint",
                      itemId: item.id,
                      pointId: pt.id,
                    })
                  }
                  className="flex items-center gap-1.5 text-[11px] font-medium text-text cursor-pointer"
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: pt.color }}
                  />
                  <span>{pt.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateDiff({
                      points: diff.points.filter((p) => p.id !== pt.id),
                    })
                  }
                  className="text-xs text-text/45 hover:text-red-500 cursor-pointer"
                >
                  ×
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <PlotNumField
                  label="u"
                  value={pt.u}
                  step={0.15}
                  onChange={(u) => patchPt({ u })}
                />
                <PlotNumField
                  label="v"
                  value={pt.v}
                  step={0.15}
                  onChange={(v) => patchPt({ v })}
                />
              </div>
              <RangeRow
                label="Parameter angle"
                value={pt.dirAngleDeg}
                min={0}
                max={360}
                step={5}
                format={(v) => `${Math.round(v)}°`}
                onChange={(dirAngleDeg) => patchPt({ dirAngleDeg })}
              />
              <div className="grid grid-cols-2 gap-1">
                <CheckRow
                  label="rᵤ, rᵥ tangents"
                  checked={pt.showGradient}
                  onChange={(showGradient) => patchPt({ showGradient })}
                />
                <CheckRow
                  label="Directional"
                  checked={pt.showDirectional}
                  onChange={(showDirectional) => patchPt({ showDirectional })}
                />
                <CheckRow
                  label="Tangent plane"
                  checked={pt.showTangentPlane}
                  onChange={(showTangentPlane) => patchPt({ showTangentPlane })}
                />
                <CheckRow
                  label="Normal"
                  checked={pt.showNormal}
                  onChange={(showNormal) => patchPt({ showNormal })}
                />
              </div>
              {res?.valid && res.directionalDerivative !== null && (
                <div className="font-mono tabular-nums text-[10px] text-text/75 pt-0.5 border-t border-text/10 dark:border-white/10">
                  Dᵤz = {res.directionalDerivative.toFixed(4)}
                </div>
              )}
            </div>
          );
        })}
      </SubAccordion>

      <SubAccordion
        title="Integration"
        summary={
          integ.surfaceIntegral.enabled || integ.volumeIntegral.enabled
            ? "On"
            : "Off"
        }
        enabled={integ.surfaceIntegral.enabled || integ.volumeIntegral.enabled}
        onToggleEnabled={(on) =>
          updateInt({
            surfaceIntegral: { ...integ.surfaceIntegral, enabled: on },
          })
        }
      >
        <CheckRow
          label="Surface integral ∬ f dS"
          checked={integ.surfaceIntegral.enabled}
          onChange={(enabled) =>
            updateInt({
              surfaceIntegral: { ...integ.surfaceIntegral, enabled },
            })
          }
        />
        {integ.surfaceIntegral.enabled && (
          <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
            <RawExprRow
              label="f="
              value={integ.surfaceIntegral.integrandExpr}
              onChange={(integrandExpr) =>
                updateInt({
                  surfaceIntegral: { ...integ.surfaceIntegral, integrandExpr },
                })
              }
            />
            <div className="grid grid-cols-2 gap-1.5">
              <PlotNumField
                label="u min"
                value={integ.surfaceIntegral.uMin}
                step={0.25}
                onChange={(uMin) =>
                  updateInt({
                    surfaceIntegral: { ...integ.surfaceIntegral, uMin },
                  })
                }
              />
              <PlotNumField
                label="u max"
                value={integ.surfaceIntegral.uMax}
                step={0.25}
                onChange={(uMax) =>
                  updateInt({
                    surfaceIntegral: { ...integ.surfaceIntegral, uMax },
                  })
                }
              />
              <PlotNumField
                label="v min"
                value={integ.surfaceIntegral.vMin}
                step={0.25}
                onChange={(vMin) =>
                  updateInt({
                    surfaceIntegral: { ...integ.surfaceIntegral, vMin },
                  })
                }
              />
              <PlotNumField
                label="v max"
                value={integ.surfaceIntegral.vMax}
                step={0.25}
                onChange={(vMax) =>
                  updateInt({
                    surfaceIntegral: { ...integ.surfaceIntegral, vMax },
                  })
                }
              />
            </div>
            <ToleranceSelect
              value={integ.surfaceIntegral.tolerance}
              onChange={(tolerance) =>
                updateInt({
                  surfaceIntegral: { ...integ.surfaceIntegral, tolerance },
                })
              }
            />
            <IntegralReadout
              label="∬ f dS ≈"
              result={results.surfaceScalarInt.get(item.id)}
            />
          </div>
        )}

        <div className="border-t border-text/10 dark:border-white/10 pt-1.5 flex flex-col gap-1.5">
          <CheckRow
            label="Volume integral ∭ g dV"
            checked={integ.volumeIntegral.enabled}
            onChange={(enabled) =>
              updateInt({
                volumeIntegral: { ...integ.volumeIntegral, enabled },
              })
            }
          />
          {integ.volumeIntegral.enabled && (
            <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
              <RawExprRow
                label="g="
                value={integ.volumeIntegral.integrandExpr}
                onChange={(integrandExpr) =>
                  updateInt({
                    volumeIntegral: { ...integ.volumeIntegral, integrandExpr },
                  })
                }
              />
              <PlotSegmented<VolumeDomainMode>
                ariaLabel="Volume integral domain mode"
                value={integ.volumeIntegral.domainMode}
                onChange={(domainMode) =>
                  updateInt({
                    volumeIntegral: { ...integ.volumeIntegral, domainMode },
                  })
                }
                size="xs"
                options={[
                  { value: "box", label: "Box" },
                  { value: "parametric", label: "Custom shape" },
                ]}
              />
              {integ.volumeIntegral.domainMode === "box" ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <PlotNumField
                    label="x min"
                    value={integ.volumeIntegral.xMin}
                    step={0.25}
                    onChange={(xMin) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, xMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="x max"
                    value={integ.volumeIntegral.xMax}
                    step={0.25}
                    onChange={(xMax) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, xMax },
                      })
                    }
                  />
                  <PlotNumField
                    label="y min"
                    value={integ.volumeIntegral.yMin}
                    step={0.25}
                    onChange={(yMin) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, yMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="y max"
                    value={integ.volumeIntegral.yMax}
                    step={0.25}
                    onChange={(yMax) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, yMax },
                      })
                    }
                  />
                  <PlotNumField
                    label="z min"
                    value={integ.volumeIntegral.zMin}
                    step={0.25}
                    onChange={(zMin) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, zMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="z max"
                    value={integ.volumeIntegral.zMax}
                    step={0.25}
                    onChange={(zMax) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, zMax },
                      })
                    }
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <PlotSegmented<"cylinder" | "sphere">
                    ariaLabel="Volume parametric shape"
                    value={integ.volumeIntegral.paramShape}
                    onChange={(paramShape) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, paramShape },
                      })
                    }
                    size="xs"
                    options={[
                      { value: "sphere", label: "Sphere" },
                      { value: "cylinder", label: "Cylinder" },
                    ]}
                  />
                  <PlotNumField
                    label="Radius"
                    value={integ.volumeIntegral.paramRadius}
                    step={0.2}
                    onChange={(paramRadius) =>
                      updateInt({
                        volumeIntegral: {
                          ...integ.volumeIntegral,
                          paramRadius: Math.max(0.1, paramRadius),
                        },
                      })
                    }
                  />
                  {integ.volumeIntegral.paramShape === "cylinder" && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label="z min"
                        value={integ.volumeIntegral.paramZMin}
                        step={0.25}
                        onChange={(paramZMin) =>
                          updateInt({
                            volumeIntegral: {
                              ...integ.volumeIntegral,
                              paramZMin,
                            },
                          })
                        }
                      />
                      <PlotNumField
                        label="z max"
                        value={integ.volumeIntegral.paramZMax}
                        step={0.25}
                        onChange={(paramZMax) =>
                          updateInt({
                            volumeIntegral: {
                              ...integ.volumeIntegral,
                              paramZMax,
                            },
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              )}
              <ToleranceSelect
                value={integ.volumeIntegral.tolerance}
                onChange={(tolerance) =>
                  updateInt({
                    volumeIntegral: { ...integ.volumeIntegral, tolerance },
                  })
                }
              />
              <IntegralReadout
                label="∭ g dV ≈"
                result={results.paramVolumeInt.get(item.id)}
              />
            </div>
          )}
        </div>
      </SubAccordion>
    </div>
  );
}

// ============================================================================
// 3. Parametric Curve r(t)
// ============================================================================

export function CurveCalculusSections3D({
  item: rawItem,
  results,
  selectedHandle,
  onSelectHandle,
  onUpdateItem,
}: {
  item: ParametricCurve3DItem;
  results: PerItemCalculusResults3D;
  selectedHandle: SelectedHandle3D | null;
  onSelectHandle: (h: SelectedHandle3D | null) => void;
  onUpdateItem: (id: string, patch: Partial<Plot3DItem>) => void;
}) {
  const item = ensureItemCalculusDefaults3D(rawItem);
  const diff = item.diff!;
  const integ = item.integration!;
  const curveInts = results.curveIntegrals.get(item.id);

  const updateDiff = (patch: Partial<typeof diff>) =>
    onUpdateItem(item.id, { diff: { ...diff, ...patch } });
  const updateInt = (patch: Partial<typeof integ>) =>
    onUpdateItem(item.id, { integration: { ...integ, ...patch } });

  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <SubAccordion
        title="Differentiation"
        summary={
          diff.enabled
            ? `${diff.points.length} pt${diff.points.length === 1 ? "" : "s"}`
            : "Off"
        }
        enabled={diff.enabled}
        onToggleEnabled={(enabled) => updateDiff({ enabled })}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] text-text/60">Frenet probes</span>
          <button
            type="button"
            onClick={() => {
              const idx = diff.points.length + 1;
              const id = `${item.id}-cdp-${Date.now()}`;
              updateDiff({
                enabled: true,
                points: [
                  ...diff.points,
                  {
                    id,
                    label: `C${idx}`,
                    color:
                      CALC_POINT_COLORS_3D[
                        (idx - 1) % CALC_POINT_COLORS_3D.length
                      ],
                    visible: true,
                    t: 0.5 * (item.tMin + item.tMax),
                    showVelocity: true,
                    showAcceleration: true,
                    showNormal: true,
                    showBinormal: false,
                    vectorScale: 0.7,
                  },
                ],
              });
              onSelectHandle({
                kind: "curveDiffPoint",
                itemId: item.id,
                pointId: id,
              });
            }}
            className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
          >
            + Add point
          </button>
        </div>

        {diff.points.map((pt) => {
          const isSel = isHandleSelected(selectedHandle, {
            kind: "curveDiffPoint",
            itemId: item.id,
            pointId: pt.id,
          });
          const res = results.curveDiffPoints.get(`${item.id}:${pt.id}`);
          const patchPt = (patch: Partial<typeof pt>) =>
            updateDiff({
              points: diff.points.map((p) =>
                p.id === pt.id ? { ...p, ...patch } : p,
              ),
            });
          return (
            <div
              key={pt.id}
              className={`flex flex-col gap-1.5 rounded-sm border p-1.5 ${
                isSel
                  ? "border-secondary/60 bg-secondary/5"
                  : "border-text/10 dark:border-white/10"
              }`}
            >
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    onSelectHandle({
                      kind: "curveDiffPoint",
                      itemId: item.id,
                      pointId: pt.id,
                    })
                  }
                  className="flex items-center gap-1.5 text-[11px] font-medium text-text cursor-pointer"
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: pt.color }}
                  />
                  <span>{pt.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateDiff({
                      points: diff.points.filter((p) => p.id !== pt.id),
                    })
                  }
                  className="text-xs text-text/45 hover:text-red-500 cursor-pointer"
                >
                  ×
                </button>
              </div>
              <RangeRow
                label="t"
                value={pt.t}
                min={item.tMin}
                max={item.tMax}
                step={Math.max(0.01, (item.tMax - item.tMin) / 200)}
                onChange={(t) => patchPt({ t })}
              />
              <div className="grid grid-cols-2 gap-1">
                <CheckRow
                  label="Velocity r'"
                  checked={pt.showVelocity}
                  onChange={(showVelocity) => patchPt({ showVelocity })}
                />
                <CheckRow
                  label="Accel. r''"
                  checked={pt.showAcceleration}
                  onChange={(showAcceleration) => patchPt({ showAcceleration })}
                />
                <CheckRow
                  label="Normal N"
                  checked={pt.showNormal}
                  onChange={(showNormal) => patchPt({ showNormal })}
                />
                <CheckRow
                  label="Binormal B"
                  checked={pt.showBinormal}
                  onChange={(showBinormal) => patchPt({ showBinormal })}
                />
              </div>
              {res?.valid && (
                <div className="font-mono tabular-nums text-[10px] text-text/75 flex flex-col gap-0.5 pt-0.5 border-t border-text/10 dark:border-white/10">
                  <div>‖v‖ = {res.speed.toFixed(4)}</div>
                  <div>
                    κ ={" "}
                    {res.curvature !== null ? res.curvature.toFixed(4) : "—"} ·
                    τ = {res.torsion !== null ? res.torsion.toFixed(4) : "—"}
                  </div>
                  {res.note && (
                    <div className="text-amber-700 dark:text-amber-300">
                      {res.note}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </SubAccordion>

      <SubAccordion
        title="Integration"
        summary={
          integ.enabled
            ? `[${integ.tA.toFixed(1)}, ${integ.tB.toFixed(1)}]`
            : "Off"
        }
        enabled={integ.enabled}
        onToggleEnabled={(enabled) => updateInt({ enabled })}
      >
        <div className="grid grid-cols-2 gap-2">
          <RangeRow
            label="Start tₐ"
            value={integ.tA}
            min={item.tMin}
            max={item.tMax}
            step={Math.max(0.01, (item.tMax - item.tMin) / 200)}
            onChange={(tA) => updateInt({ tA })}
          />
          <RangeRow
            label="End tᵦ"
            value={integ.tB}
            min={item.tMin}
            max={item.tMax}
            step={Math.max(0.01, (item.tMax - item.tMin) / 200)}
            onChange={(tB) => updateInt({ tB })}
          />
        </div>
        <CheckRow
          label="Highlight segment"
          checked={integ.highlightSegment}
          onChange={(highlightSegment) => updateInt({ highlightSegment })}
        />
        <ToleranceSelect
          value={integ.tolerance}
          onChange={(tolerance) => updateInt({ tolerance })}
        />
        <div className="flex flex-col gap-1">
          <IntegralReadout
            label="Arc length ∫ ds"
            result={curveInts?.arcLength}
          />
          <IntegralReadout
            label="Curvature ∫ κ ds"
            result={curveInts?.curvatureIntegral}
          />
          <IntegralReadout
            label="Torsion ∫ τ ds"
            result={curveInts?.torsionIntegral}
          />
        </div>
      </SubAccordion>
    </div>
  );
}

// ============================================================================
// 4. Vector Field F(x, y, z)
// ============================================================================

export function VectorFieldCalculusSections3D({
  item: rawItem,
  allSurfaces,
  activeBounds,
  results,
  selectedHandle,
  onSelectHandle,
  onUpdateItem,
}: {
  item: VectorField3DItem;
  allSurfaces: Array<ExplicitSurface3DItem | ParametricSurface3DItem>;
  activeBounds: Bounds3D;
  results: PerItemCalculusResults3D;
  selectedHandle: SelectedHandle3D | null;
  onSelectHandle: (h: SelectedHandle3D | null) => void;
  onUpdateItem: (id: string, patch: Partial<Plot3DItem>) => void;
}) {
  const item = ensureItemCalculusDefaults3D(rawItem);
  const diff = item.diff!;
  const integ = item.integration!;

  const updateDiff = (patch: Partial<typeof diff>) =>
    onUpdateItem(item.id, { diff: { ...diff, ...patch } });
  const updateInt = (patch: Partial<typeof integ>) =>
    onUpdateItem(item.id, { integration: { ...integ, ...patch } });

  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <SubAccordion
        title="Differentiation"
        summary={
          diff.enabled
            ? `${diff.points.length} pt${diff.points.length === 1 ? "" : "s"}`
            : "Off"
        }
        enabled={diff.enabled}
        onToggleEnabled={(enabled) => updateDiff({ enabled })}
      >
        <CheckRow
          label="Divergence heatmap"
          checked={diff.showDivergenceHeatmap}
          onChange={(showDivergenceHeatmap) =>
            updateDiff({ showDivergenceHeatmap })
          }
        />
        {diff.showDivergenceHeatmap && (
          <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
            <div className="flex gap-3">
              <CheckRow
                label="Slice planes"
                checked={diff.showDivSlices}
                onChange={(showDivSlices) => updateDiff({ showDivSlices })}
              />
              <CheckRow
                label="Sample pts"
                checked={diff.showDivPoints}
                onChange={(showDivPoints) => updateDiff({ showDivPoints })}
              />
            </div>
            <RangeRow
              label="X slice"
              value={diff.divSliceX}
              min={activeBounds.xMin}
              max={activeBounds.xMax}
              step={0.1}
              onChange={(divSliceX) => updateDiff({ divSliceX })}
            />
            <RangeRow
              label="Y slice"
              value={diff.divSliceY}
              min={activeBounds.yMin}
              max={activeBounds.yMax}
              step={0.1}
              onChange={(divSliceY) => updateDiff({ divSliceY })}
            />
            <RangeRow
              label="Z slice"
              value={diff.divSliceZ}
              min={activeBounds.zMin}
              max={activeBounds.zMax}
              step={0.1}
              onChange={(divSliceZ) => updateDiff({ divSliceZ })}
            />
            <RangeRow
              label="Slice opacity"
              value={diff.divOpacity}
              min={0.1}
              max={0.8}
              step={0.05}
              onChange={(divOpacity) => updateDiff({ divOpacity })}
            />
          </div>
        )}

        <CheckRow
          label="Curl vector field (∇×F)"
          checked={diff.showCurlField}
          onChange={(showCurlField) => updateDiff({ showCurlField })}
        />
        {diff.showCurlField && (
          <div className="grid grid-cols-2 gap-2 pl-2 border-l border-text/10 dark:border-white/10">
            <RangeRow
              label="Density"
              value={diff.curlDensity}
              min={2}
              max={6}
              step={1}
              format={(v) => `${Math.round(v)}³`}
              onChange={(v) => updateDiff({ curlDensity: Math.round(v) })}
            />
            <RangeRow
              label="Scale"
              value={diff.curlScale}
              min={0.25}
              max={1.8}
              step={0.05}
              onChange={(curlScale) => updateDiff({ curlScale })}
            />
          </div>
        )}

        <div className="flex items-center justify-between pt-1 border-t border-text/10 dark:border-white/10">
          <span className="text-[10.5px] text-text/60">Inspection points</span>
          <button
            type="button"
            onClick={() => {
              const idx = diff.points.length + 1;
              const id = `${item.id}-vdp-${Date.now()}`;
              updateDiff({
                enabled: true,
                points: [
                  ...diff.points,
                  {
                    id,
                    label: `F${idx}`,
                    color:
                      CALC_POINT_COLORS_3D[
                        (idx - 1) % CALC_POINT_COLORS_3D.length
                      ],
                    visible: true,
                    position: { x: 0, y: 0, z: 0 },
                    showField: true,
                    showCurl: true,
                    showDivergence: true,
                    vectorScale: 0.85,
                  },
                ],
              });
              onSelectHandle({
                kind: "vectorFieldDiffPoint",
                itemId: item.id,
                pointId: id,
              });
            }}
            className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
          >
            + Add probe
          </button>
        </div>

        {diff.points.map((pt) => {
          const isSel = isHandleSelected(selectedHandle, {
            kind: "vectorFieldDiffPoint",
            itemId: item.id,
            pointId: pt.id,
          });
          const res = results.vfDiffPoints.get(`${item.id}:${pt.id}`);
          const patchPt = (patch: Partial<typeof pt>) =>
            updateDiff({
              points: diff.points.map((p) =>
                p.id === pt.id ? { ...p, ...patch } : p,
              ),
            });
          return (
            <div
              key={pt.id}
              className={`flex flex-col gap-1.5 rounded-sm border p-1.5 ${
                isSel
                  ? "border-secondary/60 bg-secondary/5"
                  : "border-text/10 dark:border-white/10"
              }`}
            >
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    onSelectHandle({
                      kind: "vectorFieldDiffPoint",
                      itemId: item.id,
                      pointId: pt.id,
                    })
                  }
                  className="flex items-center gap-1.5 text-[11px] font-medium text-text cursor-pointer"
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: pt.color }}
                  />
                  <span>{pt.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateDiff({
                      points: diff.points.filter((p) => p.id !== pt.id),
                    })
                  }
                  className="text-xs text-text/45 hover:text-red-500 cursor-pointer"
                >
                  ×
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                <PlotNumField
                  label="x"
                  value={pt.position.x}
                  step={0.2}
                  onChange={(x) => patchPt({ position: { ...pt.position, x } })}
                />
                <PlotNumField
                  label="y"
                  value={pt.position.y}
                  step={0.2}
                  onChange={(y) => patchPt({ position: { ...pt.position, y } })}
                />
                <PlotNumField
                  label="z"
                  value={pt.position.z}
                  step={0.2}
                  onChange={(z) => patchPt({ position: { ...pt.position, z } })}
                />
              </div>
              <div className="flex gap-3">
                <CheckRow
                  label="F"
                  checked={pt.showField}
                  onChange={(showField) => patchPt({ showField })}
                />
                <CheckRow
                  label="∇×F"
                  checked={pt.showCurl}
                  onChange={(showCurl) => patchPt({ showCurl })}
                />
                <CheckRow
                  label="∇·F"
                  checked={pt.showDivergence}
                  onChange={(showDivergence) => patchPt({ showDivergence })}
                />
              </div>
              {res?.valid && (
                <div className="font-mono tabular-nums text-[10px] text-text/75 flex flex-col gap-0.5 pt-0.5 border-t border-text/10 dark:border-white/10">
                  {res.divergence !== null && (
                    <div>∇·F = {res.divergence.toFixed(4)}</div>
                  )}
                  {res.curl && (
                    <div>
                      ∇×F = ({res.curl.x.toFixed(2)}, {res.curl.y.toFixed(2)},{" "}
                      {res.curl.z.toFixed(2)})
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </SubAccordion>

      <SubAccordion
        title="Integration"
        summary={
          integ.lineIntegral.enabled ||
          integ.fluxIntegral.enabled ||
          integ.volumeIntegral.enabled
            ? "On"
            : "Off"
        }
        enabled={
          integ.lineIntegral.enabled ||
          integ.fluxIntegral.enabled ||
          integ.volumeIntegral.enabled
        }
        onToggleEnabled={(on) =>
          updateInt({ fluxIntegral: { ...integ.fluxIntegral, enabled: on } })
        }
      >
        {/* Work / Circulation Line Integral */}
        <CheckRow
          label="Line integral ∫ F·dr"
          checked={integ.lineIntegral.enabled}
          onChange={(enabled) =>
            updateInt({ lineIntegral: { ...integ.lineIntegral, enabled } })
          }
        />
        {integ.lineIntegral.enabled && (
          <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
            <PlotSegmented<"polyline" | "parametric">
              ariaLabel="Vector field line integral mode"
              value={integ.lineIntegral.mode}
              onChange={(mode) =>
                updateInt({ lineIntegral: { ...integ.lineIntegral, mode } })
              }
              size="xs"
              options={[
                { value: "polyline", label: "Polyline" },
                { value: "parametric", label: "Parametric" },
              ]}
            />
            {integ.lineIntegral.mode === "polyline" ? (
              <div className="flex flex-col gap-1">
                {integ.lineIntegral.vertices.map((v, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-[auto_1fr_1fr_1fr_auto] gap-1 items-end"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onSelectHandle({
                          kind: "vectorFieldLineVertex",
                          itemId: item.id,
                          index: idx,
                        })
                      }
                      className="pb-1 text-[10px] font-mono text-secondary dark:text-indigo-300 cursor-pointer"
                    >
                      P{idx + 1}
                    </button>
                    <PlotNumField
                      label="x"
                      value={v.x}
                      step={0.2}
                      onChange={(x) =>
                        updateInt({
                          lineIntegral: {
                            ...integ.lineIntegral,
                            vertices: integ.lineIntegral.vertices.map((p, i) =>
                              i === idx ? { ...p, x } : p,
                            ),
                          },
                        })
                      }
                    />
                    <PlotNumField
                      label="y"
                      value={v.y}
                      step={0.2}
                      onChange={(y) =>
                        updateInt({
                          lineIntegral: {
                            ...integ.lineIntegral,
                            vertices: integ.lineIntegral.vertices.map((p, i) =>
                              i === idx ? { ...p, y } : p,
                            ),
                          },
                        })
                      }
                    />
                    <PlotNumField
                      label="z"
                      value={v.z}
                      step={0.2}
                      onChange={(z) =>
                        updateInt({
                          lineIntegral: {
                            ...integ.lineIntegral,
                            vertices: integ.lineIntegral.vertices.map((p, i) =>
                              i === idx ? { ...p, z } : p,
                            ),
                          },
                        })
                      }
                    />
                    <button
                      type="button"
                      disabled={integ.lineIntegral.vertices.length <= 2}
                      onClick={() =>
                        updateInt({
                          lineIntegral: {
                            ...integ.lineIntegral,
                            vertices: integ.lineIntegral.vertices.filter(
                              (_, i) => i !== idx,
                            ),
                          },
                        })
                      }
                      className="pb-1 text-xs text-text/45 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const last = integ.lineIntegral.vertices[
                      integ.lineIntegral.vertices.length - 1
                    ] ?? { x: 0, y: 0, z: 0 };
                    updateInt({
                      lineIntegral: {
                        ...integ.lineIntegral,
                        vertices: [
                          ...integ.lineIntegral.vertices,
                          { x: last.x + 0.6, y: last.y + 0.4, z: last.z },
                        ],
                      },
                    });
                  }}
                  className="self-start text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  + Add vertex
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <RawExprRow
                  label="x(t)"
                  value={integ.lineIntegral.xExpr}
                  onChange={(xExpr) =>
                    updateInt({
                      lineIntegral: { ...integ.lineIntegral, xExpr },
                    })
                  }
                />
                <RawExprRow
                  label="y(t)"
                  value={integ.lineIntegral.yExpr}
                  onChange={(yExpr) =>
                    updateInt({
                      lineIntegral: { ...integ.lineIntegral, yExpr },
                    })
                  }
                />
                <RawExprRow
                  label="z(t)"
                  value={integ.lineIntegral.zExpr}
                  onChange={(zExpr) =>
                    updateInt({
                      lineIntegral: { ...integ.lineIntegral, zExpr },
                    })
                  }
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <PlotNumField
                    label="t min"
                    value={integ.lineIntegral.tMin}
                    step={0.5}
                    onChange={(tMin) =>
                      updateInt({
                        lineIntegral: { ...integ.lineIntegral, tMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="t max"
                    value={integ.lineIntegral.tMax}
                    step={0.5}
                    onChange={(tMax) =>
                      updateInt({
                        lineIntegral: { ...integ.lineIntegral, tMax },
                      })
                    }
                  />
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <RangeRow
                label="Start A"
                value={integ.lineIntegral.boundA}
                min={0}
                max={1}
                step={0.02}
                onChange={(boundA) =>
                  updateInt({ lineIntegral: { ...integ.lineIntegral, boundA } })
                }
              />
              <RangeRow
                label="End B"
                value={integ.lineIntegral.boundB}
                min={0}
                max={1}
                step={0.02}
                onChange={(boundB) =>
                  updateInt({ lineIntegral: { ...integ.lineIntegral, boundB } })
                }
              />
            </div>
            <ToleranceSelect
              value={integ.lineIntegral.tolerance}
              onChange={(tolerance) =>
                updateInt({
                  lineIntegral: { ...integ.lineIntegral, tolerance },
                })
              }
            />
            <IntegralReadout
              label="∫ F·dr ≈"
              result={results.vfLineInt.get(item.id)}
            />
          </div>
        )}

        {/* Flux Surface Integral */}
        <div className="border-t border-text/10 dark:border-white/10 pt-1.5 flex flex-col gap-1.5">
          <CheckRow
            label="Surface flux ∬ F·n dS"
            checked={integ.fluxIntegral.enabled}
            onChange={(enabled) =>
              updateInt({ fluxIntegral: { ...integ.fluxIntegral, enabled } })
            }
          />
          {integ.fluxIntegral.enabled && (
            <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
              <PlotSegmented<"custom" | "linked">
                ariaLabel="Flux surface source"
                value={integ.fluxIntegral.surfaceSource}
                onChange={(surfaceSource) =>
                  updateInt({
                    fluxIntegral: { ...integ.fluxIntegral, surfaceSource },
                  })
                }
                size="xs"
                options={[
                  { value: "custom", label: "Parametric" },
                  { value: "linked", label: "Linked surf" },
                ]}
              />
              {integ.fluxIntegral.surfaceSource === "linked" ? (
                <select
                  value={
                    integ.fluxIntegral.linkedSurfaceId ??
                    allSurfaces[0]?.id ??
                    ""
                  }
                  onChange={(e) =>
                    updateInt({
                      fluxIntegral: {
                        ...integ.fluxIntegral,
                        linkedSurfaceId: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-[11px] font-mono text-text"
                >
                  {allSurfaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="flex flex-col gap-1">
                  <RawExprRow
                    label="x(u,v)"
                    value={integ.fluxIntegral.xExpr}
                    onChange={(xExpr) =>
                      updateInt({
                        fluxIntegral: { ...integ.fluxIntegral, xExpr },
                      })
                    }
                  />
                  <RawExprRow
                    label="y(u,v)"
                    value={integ.fluxIntegral.yExpr}
                    onChange={(yExpr) =>
                      updateInt({
                        fluxIntegral: { ...integ.fluxIntegral, yExpr },
                      })
                    }
                  />
                  <RawExprRow
                    label="z(u,v)"
                    value={integ.fluxIntegral.zExpr}
                    onChange={(zExpr) =>
                      updateInt({
                        fluxIntegral: { ...integ.fluxIntegral, zExpr },
                      })
                    }
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <PlotNumField
                      label="u min"
                      value={integ.fluxIntegral.uMin}
                      step={0.25}
                      onChange={(uMin) =>
                        updateInt({
                          fluxIntegral: { ...integ.fluxIntegral, uMin },
                        })
                      }
                    />
                    <PlotNumField
                      label="u max"
                      value={integ.fluxIntegral.uMax}
                      step={0.25}
                      onChange={(uMax) =>
                        updateInt({
                          fluxIntegral: { ...integ.fluxIntegral, uMax },
                        })
                      }
                    />
                    <PlotNumField
                      label="v min"
                      value={integ.fluxIntegral.vMin}
                      step={0.25}
                      onChange={(vMin) =>
                        updateInt({
                          fluxIntegral: { ...integ.fluxIntegral, vMin },
                        })
                      }
                    />
                    <PlotNumField
                      label="v max"
                      value={integ.fluxIntegral.vMax}
                      step={0.25}
                      onChange={(vMax) =>
                        updateInt({
                          fluxIntegral: { ...integ.fluxIntegral, vMax },
                        })
                      }
                    />
                  </div>
                </div>
              )}
              <div className="flex gap-3">
                <CheckRow
                  label="Show normals"
                  checked={integ.fluxIntegral.showNormals}
                  onChange={(showNormals) =>
                    updateInt({
                      fluxIntegral: { ...integ.fluxIntegral, showNormals },
                    })
                  }
                />
                <CheckRow
                  label="Flip orient."
                  checked={integ.fluxIntegral.flipOrientation}
                  onChange={(flipOrientation) =>
                    updateInt({
                      fluxIntegral: { ...integ.fluxIntegral, flipOrientation },
                    })
                  }
                />
              </div>
              <ToleranceSelect
                value={integ.fluxIntegral.tolerance}
                onChange={(tolerance) =>
                  updateInt({
                    fluxIntegral: { ...integ.fluxIntegral, tolerance },
                  })
                }
              />
              <IntegralReadout
                label="Φ = ∬ F·n dS ≈"
                result={results.vfFluxInt.get(item.id)}
              />
            </div>
          )}
        </div>

        {/* Volume Integral */}
        <div className="border-t border-text/10 dark:border-white/10 pt-1.5 flex flex-col gap-1.5">
          <CheckRow
            label="Volume integral ∭ q dV"
            checked={integ.volumeIntegral.enabled}
            onChange={(enabled) =>
              updateInt({
                volumeIntegral: { ...integ.volumeIntegral, enabled },
              })
            }
          />
          {integ.volumeIntegral.enabled && (
            <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
              <PlotSegmented<VectorVolumeQuantity>
                ariaLabel="Vector field volume integrand"
                value={integ.volumeIntegral.quantity}
                onChange={(quantity) =>
                  updateInt({
                    volumeIntegral: { ...integ.volumeIntegral, quantity },
                  })
                }
                size="xs"
                options={[
                  { value: "divergence", label: "∇·F" },
                  { value: "magnitude", label: "‖F‖" },
                  { value: "custom", label: "Custom" },
                ]}
              />
              {integ.volumeIntegral.quantity === "custom" && (
                <RawExprRow
                  label="q="
                  value={integ.volumeIntegral.integrandExpr}
                  onChange={(integrandExpr) =>
                    updateInt({
                      volumeIntegral: {
                        ...integ.volumeIntegral,
                        integrandExpr,
                      },
                    })
                  }
                />
              )}
              <PlotSegmented<VolumeDomainMode>
                ariaLabel="Volume domain shape"
                value={integ.volumeIntegral.domainMode}
                onChange={(domainMode) =>
                  updateInt({
                    volumeIntegral: { ...integ.volumeIntegral, domainMode },
                  })
                }
                size="xs"
                options={[
                  { value: "box", label: "Box" },
                  { value: "parametric", label: "Custom shape" },
                ]}
              />
              {integ.volumeIntegral.domainMode === "box" ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <PlotNumField
                    label="x min"
                    value={integ.volumeIntegral.xMin}
                    step={0.25}
                    onChange={(xMin) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, xMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="x max"
                    value={integ.volumeIntegral.xMax}
                    step={0.25}
                    onChange={(xMax) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, xMax },
                      })
                    }
                  />
                  <PlotNumField
                    label="y min"
                    value={integ.volumeIntegral.yMin}
                    step={0.25}
                    onChange={(yMin) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, yMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="y max"
                    value={integ.volumeIntegral.yMax}
                    step={0.25}
                    onChange={(yMax) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, yMax },
                      })
                    }
                  />
                  <PlotNumField
                    label="z min"
                    value={integ.volumeIntegral.zMin}
                    step={0.25}
                    onChange={(zMin) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, zMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="z max"
                    value={integ.volumeIntegral.zMax}
                    step={0.25}
                    onChange={(zMax) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, zMax },
                      })
                    }
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <PlotSegmented<"cylinder" | "sphere">
                    ariaLabel="Volume parametric shape"
                    value={integ.volumeIntegral.paramShape}
                    onChange={(paramShape) =>
                      updateInt({
                        volumeIntegral: { ...integ.volumeIntegral, paramShape },
                      })
                    }
                    size="xs"
                    options={[
                      { value: "sphere", label: "Sphere" },
                      { value: "cylinder", label: "Cylinder" },
                    ]}
                  />
                  <PlotNumField
                    label="Radius"
                    value={integ.volumeIntegral.paramRadius}
                    step={0.2}
                    onChange={(paramRadius) =>
                      updateInt({
                        volumeIntegral: {
                          ...integ.volumeIntegral,
                          paramRadius: Math.max(0.1, paramRadius),
                        },
                      })
                    }
                  />
                  {integ.volumeIntegral.paramShape === "cylinder" && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label="z min"
                        value={integ.volumeIntegral.paramZMin}
                        step={0.25}
                        onChange={(paramZMin) =>
                          updateInt({
                            volumeIntegral: {
                              ...integ.volumeIntegral,
                              paramZMin,
                            },
                          })
                        }
                      />
                      <PlotNumField
                        label="z max"
                        value={integ.volumeIntegral.paramZMax}
                        step={0.25}
                        onChange={(paramZMax) =>
                          updateInt({
                            volumeIntegral: {
                              ...integ.volumeIntegral,
                              paramZMax,
                            },
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              )}
              <ToleranceSelect
                value={integ.volumeIntegral.tolerance}
                onChange={(tolerance) =>
                  updateInt({
                    volumeIntegral: { ...integ.volumeIntegral, tolerance },
                  })
                }
              />
              <IntegralReadout
                label={
                  integ.volumeIntegral.quantity === "divergence"
                    ? "∭ ∇·F dV ≈"
                    : integ.volumeIntegral.quantity === "magnitude"
                      ? "∭ ‖F‖ dV ≈"
                      : "∭ q dV ≈"
                }
                result={results.vfVolumeInt.get(item.id)}
              />
            </div>
          )}
        </div>
      </SubAccordion>
    </div>
  );
}
