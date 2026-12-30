"use client"

import { useEffect, useState, type ReactNode } from "react"
import {
  ensureBivariateIntegration,
  hasAnyBivariateIntegrationEnabled,
  type BivariateIntegrationBounds,
} from "../../graphing/bivariateIntegration"
import type {
  CriticalPoint3D,
  ExplicitSurfaceIntegrationConfig3D,
  IntegralResult3D,
  PlanarDomainMode,
  Point2D,
  QuadratureTolerancePreset,
} from "../../graphing/plot3dTypes"
import CriticalPointsPanel, {
  type HoveredCriticalPoint,
} from "./CriticalPointsPanel"
import {
  PlotColorSwatch,
  PlotExpandButton,
  PlotNumField,
  PlotRemoveButton,
  PlotSegmented,
  PlotVisibilityButton,
} from "./PlotUiPrimitives"
import ScalarInspectionInfo, {
  type ScalarInspectionInfoData,
} from "./ScalarInspectionInfo"

// ============================================================================
// Shared Calculus UI Primitives (used identically in 2D and 3D scalar panels)
// ============================================================================

export function ScalarSubAccordion({
  title,
  summary,
  enabled,
  onToggleEnabled,
  children,
  defaultOpen = false,
}: {
  title: string
  summary?: string
  enabled: boolean
  onToggleEnabled: (next: boolean) => void
  children: ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen || enabled)

  useEffect(() => {
    if (enabled) {
      setOpen(true)
    }
  }, [enabled])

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
            onToggleEnabled(e.target.checked)
            if (e.target.checked) setOpen(true)
          }}
          className="h-3.5 w-3.5 accent-secondary cursor-pointer shrink-0"
        />
      </div>
      {open && <div className="mt-1.5 flex flex-col gap-2 pl-2">{children}</div>}
    </div>
  )
}

export function ScalarCheckRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (next: boolean) => void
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
  )
}

export function ScalarRangeRow({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format?: (v: number) => string
  onChange: (v: number) => void
}) {
  const fmt = format ?? ((v: number) => v.toFixed(2))
  return (
    <label className="flex flex-col gap-0.5 text-[10.5px] text-text/75">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate">{label}</span>
        <span className="font-mono tabular-nums text-text/85">{fmt(value)}</span>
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
  )
}

export function ScalarRawExprRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (next: string) => void
}) {
  return (
    <label className="flex items-center gap-1.5 text-[10.5px]">
      <span className="shrink-0 font-mono text-text/60 min-w-[2.2rem]">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 font-mono text-[11px] text-text focus:outline-none focus:border-secondary"
      />
    </label>
  )
}

export function ScalarToleranceSelect({
  value,
  onChange,
}: {
  value: QuadratureTolerancePreset
  onChange: (v: QuadratureTolerancePreset) => void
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
  )
}

export function ScalarIntegralReadout({
  label,
  result,
}: {
  label: string
  result?: IntegralResult3D
}) {
  if (!result) return null
  if (!result.valid || result.value === null) {
    return (
      <div className="text-[10.5px] text-amber-700 dark:text-amber-300 font-mono">
        {label}: {result.warning ?? "Undefined"}
      </div>
    )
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
        <p className="text-[10px] text-amber-700 dark:text-amber-300">{result.warning}</p>
      )}
    </div>
  )
}

export function ScalarPolygonVerticesEditor({
  vertices,
  onChange,
  onSelectIndex,
  selectedIndex = null,
  labels = ["x", "y"],
}: {
  vertices: Point2D[]
  onChange: (next: Point2D[]) => void
  onSelectIndex?: (index: number) => void
  selectedIndex?: number | null
  labels?: [string, string]
}) {
  return (
    <div className="flex flex-col gap-1">
      {vertices.map((v, idx) => {
        const isSel = selectedIndex === idx
        return (
          <div key={idx} className="grid grid-cols-[auto_1fr_1fr_auto] gap-1 items-end">
            <button
              type="button"
              onClick={() => onSelectIndex?.(idx)}
              title={`Select vertex ${idx + 1}`}
              className={`pb-1 text-[10px] font-mono hover:underline cursor-pointer ${
                isSel
                  ? "font-semibold text-secondary dark:text-indigo-300 underline"
                  : "text-text/65 hover:text-secondary dark:hover:text-indigo-300"
              }`}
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
              aria-label={`Remove vertex ${idx + 1}`}
              disabled={vertices.length <= 2}
              onClick={() => onChange(vertices.filter((_, i) => i !== idx))}
              className="pb-1 text-xs text-text/45 hover:text-red-500 disabled:opacity-30 cursor-pointer"
            >
              ×
            </button>
          </div>
        )
      })}
      <button
        type="button"
        onClick={() => {
          const last = vertices[vertices.length - 1] ?? { x: 0, y: 0 }
          const prev = vertices[vertices.length - 2] ?? { x: last.x - 1, y: last.y - 1 }
          onChange([
            ...vertices,
            {
              x: Number((last.x + (last.x - prev.x) * 0.5 + 0.4).toFixed(2)),
              y: Number((last.y + (last.y - prev.y) * 0.5 + 0.4).toFixed(2)),
            },
          ])
        }}
        className="self-start text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
      >
        + Add vertex
      </button>
    </div>
  )
}

// ============================================================================
// Unified Differentiation Panel for Scalar Functions f(x, y) / z = f(x, y)
// ============================================================================

export interface ScalarInspectionPointEntry {
  id: string
  label: string
  x: number
  y: number
  color: string
  visible?: boolean
  selected: boolean
  info?: ScalarInspectionInfoData | null
  /** Optional fallback readout when Hessian/2D gradient data is unavailable (e.g. non-Cartesian 3D surface). */
  directionalFallback?: number | null
  /** Optional 3D directional derivative / tangent plane / normal toggles. */
  directional?: {
    dirAngleDeg: number
    showGradient: boolean
    showDirectional: boolean
    showTangentPlane: boolean
    showNormal: boolean
    onChange: (patch: {
      dirAngleDeg?: number
      showGradient?: boolean
      showDirectional?: boolean
      showTangentPlane?: boolean
      showNormal?: boolean
    }) => void
  }
}

export function ScalarDifferentiationPanel({
  itemId,
  enabled,
  onToggleEnabled,
  gradientFieldEnabled,
  onToggleGradientField,
  gradientFieldControls,
  detectCriticalPoints,
  onToggleCriticalPoints,
  criticalPoints,
  hoveredCriticalPoint,
  onHoverCriticalPoint,
  inspectionPoints,
  onAddInspectionPoint,
  onSelectInspectionPoint,
  onChangeInspectionCoords,
  onChangeInspectionColor,
  onToggleInspectionVisible,
  onRemoveInspectionPoint,
  collapseUnselectedInspectionPoints = false,
  emptyInspectionHint,
  selectedBadgeLabel,
}: {
  itemId: string
  enabled: boolean
  onToggleEnabled: (next: boolean) => void
  gradientFieldEnabled: boolean
  onToggleGradientField: (next: boolean) => void
  gradientFieldControls?: ReactNode
  detectCriticalPoints: boolean
  onToggleCriticalPoints: (next: boolean) => void
  criticalPoints: CriticalPoint3D[]
  hoveredCriticalPoint?: HoveredCriticalPoint | null
  onHoverCriticalPoint?: (cp: HoveredCriticalPoint | null) => void
  inspectionPoints: ScalarInspectionPointEntry[]
  onAddInspectionPoint?: () => void
  onSelectInspectionPoint: (pointId: string, currentlySelected: boolean) => void
  onChangeInspectionCoords: (pointId: string, patch: { x?: number; y?: number }) => void
  onChangeInspectionColor?: (pointId: string, color: string) => void
  onToggleInspectionVisible?: (pointId: string, nextVisible: boolean) => void
  onRemoveInspectionPoint: (pointId: string) => void
  collapseUnselectedInspectionPoints?: boolean
  emptyInspectionHint?: string
  selectedBadgeLabel?: string
}) {
  return (
    <ScalarSubAccordion
      title="Differentiation"
      summary={
        enabled
          ? `${inspectionPoints.length} pt${inspectionPoints.length === 1 ? "" : "s"}`
          : "Off"
      }
      enabled={enabled}
      onToggleEnabled={onToggleEnabled}
    >
      {/* Gradient Field */}
      <div className="flex flex-col gap-1.5">
        <ScalarCheckRow
          label="Gradient field ∇f(x,y)"
          checked={gradientFieldEnabled}
          onChange={onToggleGradientField}
        />
        {gradientFieldEnabled && gradientFieldControls && (
          <div className="pl-2 border-l border-text/10 dark:border-white/10">
            {gradientFieldControls}
          </div>
        )}
      </div>

      {/* Critical Points */}
      <div className="pt-1 border-t border-text/10 dark:border-white/10">
        <CriticalPointsPanel
          itemId={itemId}
          enabled={detectCriticalPoints}
          onToggleEnabled={onToggleCriticalPoints}
          points={criticalPoints}
          hoveredCriticalPoint={hoveredCriticalPoint}
          onHoverCriticalPoint={onHoverCriticalPoint}
        />
      </div>

      {/* Inspection Points */}
      <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] text-text/60">
            Inspection points ({inspectionPoints.length})
          </span>
          {onAddInspectionPoint && (
            <button
              type="button"
              onClick={onAddInspectionPoint}
              className="text-[10.5px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
            >
              + Add point
            </button>
          )}
        </div>

        {inspectionPoints.length === 0 ? (
          emptyInspectionHint ? (
            <p className="text-[10.5px] text-text/55 leading-snug">
              {emptyInspectionHint}
            </p>
          ) : null
        ) : (
          <div className="flex flex-col gap-1.5">
            {inspectionPoints.map((pt) => {
              const showBody = !collapseUnselectedInspectionPoints || pt.selected
              return (
                <div
                  key={pt.id}
                  className={`flex flex-col gap-1.5 rounded-sm border p-1.5 transition-colors ${
                    pt.selected
                      ? "border-secondary/60 bg-secondary/5 dark:border-indigo-400/50 dark:bg-indigo-500/10"
                      : "border-text/10 dark:border-white/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {onChangeInspectionColor ? (
                        <PlotColorSwatch
                          color={pt.color}
                          label={`Color for ${pt.label}`}
                          onChange={(c) => onChangeInspectionColor(pt.id, c)}
                        />
                      ) : (
                        <span
                          className="inline-block h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: pt.color }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectInspectionPoint(pt.id, pt.selected)}
                        className="flex min-w-0 items-center gap-1.5 text-left text-[11px] font-medium text-text cursor-pointer"
                      >
                        <span className="font-semibold">{pt.label}</span>
                        <span className="truncate font-mono text-[10px] tabular-nums text-text/55">
                          ({pt.x.toFixed(2)}, {pt.y.toFixed(2)})
                        </span>
                        {pt.selected && selectedBadgeLabel && (
                          <span className="text-[9.5px] font-mono text-secondary dark:text-indigo-300 shrink-0">
                            {selectedBadgeLabel}
                          </span>
                        )}
                      </button>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {collapseUnselectedInspectionPoints && (
                        <PlotExpandButton
                          expanded={pt.selected}
                          onToggle={() => onSelectInspectionPoint(pt.id, pt.selected)}
                        />
                      )}
                      {onToggleInspectionVisible && pt.visible !== undefined && (
                        <PlotVisibilityButton
                          visible={pt.visible}
                          label={`Toggle ${pt.label} visibility`}
                          onToggle={() =>
                            onToggleInspectionVisible(pt.id, !pt.visible)
                          }
                        />
                      )}
                      <PlotRemoveButton
                        onClick={() => onRemoveInspectionPoint(pt.id)}
                        label={`Remove ${pt.label}`}
                      />
                    </div>
                  </div>

                  {showBody && (
                    <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
                      <div className="grid grid-cols-2 gap-1.5">
                        <PlotNumField
                          label="x"
                          value={Number(pt.x.toFixed(4))}
                          step={0.1}
                          onChange={(x) => onChangeInspectionCoords(pt.id, { x })}
                        />
                        <PlotNumField
                          label="y"
                          value={Number(pt.y.toFixed(4))}
                          step={0.1}
                          onChange={(y) => onChangeInspectionCoords(pt.id, { y })}
                        />
                      </div>

                      {pt.directional && (
                        <>
                          <ScalarRangeRow
                            label="Direction angle"
                            value={pt.directional.dirAngleDeg}
                            min={0}
                            max={360}
                            step={5}
                            format={(v) => `${Math.round(v)}°`}
                            onChange={(dirAngleDeg) =>
                              pt.directional?.onChange({ dirAngleDeg })
                            }
                          />
                          <div className="grid grid-cols-2 gap-1">
                            <ScalarCheckRow
                              label="Gradient"
                              checked={pt.directional.showGradient}
                              onChange={(showGradient) =>
                                pt.directional?.onChange({ showGradient })
                              }
                            />
                            <ScalarCheckRow
                              label="Directional"
                              checked={pt.directional.showDirectional}
                              onChange={(showDirectional) =>
                                pt.directional?.onChange({ showDirectional })
                              }
                            />
                            <ScalarCheckRow
                              label="Tangent plane"
                              checked={pt.directional.showTangentPlane}
                              onChange={(showTangentPlane) =>
                                pt.directional?.onChange({ showTangentPlane })
                              }
                            />
                            <ScalarCheckRow
                              label="Normal"
                              checked={pt.directional.showNormal}
                              onChange={(showNormal) =>
                                pt.directional?.onChange({ showNormal })
                              }
                            />
                          </div>
                        </>
                      )}

                      {pt.info ? (
                        <ScalarInspectionInfo data={pt.info} />
                      ) : pt.directionalFallback !== undefined &&
                        pt.directionalFallback !== null ? (
                        <div className="font-mono tabular-nums text-[10px] text-text/75 flex flex-col gap-0.5 pt-0.5 border-t border-text/10 dark:border-white/10">
                          <div>Dᵤf = {pt.directionalFallback.toFixed(4)}</div>
                        </div>
                      ) : (
                        <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
                          Undefined at this point
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </ScalarSubAccordion>
  )
}

// ============================================================================
// Unified Integration Panel for Scalar Functions f(x, y) / z = f(x, y)
// ============================================================================

export function ScalarIntegrationPanel({
  integration,
  defaultBounds,
  lineResult,
  doubleResult,
  surfaceResult,
  onChange,
  selectedLineVertexIndex = null,
  selectedDoubleVertexIndex = null,
  selectedSurfaceVertexIndex = null,
  onSelectVertex,
  show3dSurfaceOptions = false,
}: {
  integration?: ExplicitSurfaceIntegrationConfig3D
  defaultBounds?: BivariateIntegrationBounds
  lineResult?: IntegralResult3D
  doubleResult?: IntegralResult3D
  surfaceResult?: IntegralResult3D
  onChange: (next: ExplicitSurfaceIntegrationConfig3D) => void
  selectedLineVertexIndex?: number | null
  selectedDoubleVertexIndex?: number | null
  selectedSurfaceVertexIndex?: number | null
  onSelectVertex?: (kind: "line" | "double" | "surface", index: number) => void
  show3dSurfaceOptions?: boolean
}) {
  const anyEnabled = hasAnyBivariateIntegrationEnabled(integration)
  const integ = ensureBivariateIntegration(integration, defaultBounds)

  const updateInt = (patch: Partial<ExplicitSurfaceIntegrationConfig3D>) => {
    onChange({ ...integ, ...patch })
  }

  return (
    <ScalarSubAccordion
      title="Integration"
      summary={anyEnabled ? "On" : "Off"}
      enabled={anyEnabled}
      onToggleEnabled={(on) => {
        if (on) {
          if (!anyEnabled) {
            updateInt({
              doubleIntegral: { ...integ.doubleIntegral, enabled: true },
            })
          }
        } else {
          updateInt({
            lineIntegral: { ...integ.lineIntegral, enabled: false },
            doubleIntegral: { ...integ.doubleIntegral, enabled: false },
            surfaceIntegral: { ...integ.surfaceIntegral, enabled: false },
          })
        }
      }}
    >
      {/* Line Integral */}
      <div className="flex flex-col gap-1.5">
        <ScalarCheckRow
          label="Line integral ∫ f ds"
          checked={integ.lineIntegral.enabled}
          onChange={(enabled) =>
            updateInt({ lineIntegral: { ...integ.lineIntegral, enabled } })
          }
        />
        {integ.lineIntegral.enabled && (
          <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
            <PlotSegmented<"polyline" | "parametric">
              ariaLabel="Line integral path mode"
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
            <ScalarRawExprRow
              label="f="
              value={integ.lineIntegral.integrandExpr}
              onChange={(integrandExpr) =>
                updateInt({ lineIntegral: { ...integ.lineIntegral, integrandExpr } })
              }
            />
            {integ.lineIntegral.mode === "polyline" ? (
              <ScalarPolygonVerticesEditor
                vertices={integ.lineIntegral.vertices}
                selectedIndex={selectedLineVertexIndex}
                onChange={(vertices) =>
                  updateInt({ lineIntegral: { ...integ.lineIntegral, vertices } })
                }
                onSelectIndex={(index) => onSelectVertex?.("line", index)}
              />
            ) : (
              <div className="flex flex-col gap-1">
                <ScalarRawExprRow
                  label="x(t)"
                  value={integ.lineIntegral.xExpr}
                  onChange={(xExpr) =>
                    updateInt({ lineIntegral: { ...integ.lineIntegral, xExpr } })
                  }
                />
                <ScalarRawExprRow
                  label="y(t)"
                  value={integ.lineIntegral.yExpr}
                  onChange={(yExpr) =>
                    updateInt({ lineIntegral: { ...integ.lineIntegral, yExpr } })
                  }
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <PlotNumField
                    label="t min"
                    value={integ.lineIntegral.tMin}
                    step={0.5}
                    onChange={(tMin) =>
                      updateInt({ lineIntegral: { ...integ.lineIntegral, tMin } })
                    }
                  />
                  <PlotNumField
                    label="t max"
                    value={integ.lineIntegral.tMax}
                    step={0.5}
                    onChange={(tMax) =>
                      updateInt({ lineIntegral: { ...integ.lineIntegral, tMax } })
                    }
                  />
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <ScalarRangeRow
                label="Start A"
                value={integ.lineIntegral.boundA}
                min={0}
                max={1}
                step={0.02}
                onChange={(boundA) =>
                  updateInt({ lineIntegral: { ...integ.lineIntegral, boundA } })
                }
              />
              <ScalarRangeRow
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
            <div className="flex gap-3">
              <ScalarCheckRow
                label="XY path"
                checked={integ.lineIntegral.showPath}
                onChange={(showPath) =>
                  updateInt({ lineIntegral: { ...integ.lineIntegral, showPath } })
                }
              />
              {show3dSurfaceOptions && (
                <ScalarCheckRow
                  label="Projection"
                  checked={integ.lineIntegral.showProjection}
                  onChange={(showProjection) =>
                    updateInt({
                      lineIntegral: { ...integ.lineIntegral, showProjection },
                    })
                  }
                />
              )}
            </div>
            <ScalarToleranceSelect
              value={integ.lineIntegral.tolerance}
              onChange={(tolerance) =>
                updateInt({ lineIntegral: { ...integ.lineIntegral, tolerance } })
              }
            />
            <ScalarIntegralReadout label="∫ f ds ≈" result={lineResult} />
          </div>
        )}
      </div>

      {/* Double Integral */}
      <div className="flex flex-col gap-1.5 border-t border-text/10 dark:border-white/10 pt-1.5">
        <ScalarCheckRow
          label="Double integral ∬ f dA"
          checked={integ.doubleIntegral.enabled}
          onChange={(enabled) =>
            updateInt({ doubleIntegral: { ...integ.doubleIntegral, enabled } })
          }
        />
        {integ.doubleIntegral.enabled && (
          <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
            <ScalarRawExprRow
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
                    updateInt({ doubleIntegral: { ...integ.doubleIntegral, xMin } })
                  }
                />
                <PlotNumField
                  label="x max"
                  value={integ.doubleIntegral.xMax}
                  step={0.25}
                  onChange={(xMax) =>
                    updateInt({ doubleIntegral: { ...integ.doubleIntegral, xMax } })
                  }
                />
                <PlotNumField
                  label="y min"
                  value={integ.doubleIntegral.yMin}
                  step={0.25}
                  onChange={(yMin) =>
                    updateInt({ doubleIntegral: { ...integ.doubleIntegral, yMin } })
                  }
                />
                <PlotNumField
                  label="y max"
                  value={integ.doubleIntegral.yMax}
                  step={0.25}
                  onChange={(yMax) =>
                    updateInt({ doubleIntegral: { ...integ.doubleIntegral, yMax } })
                  }
                />
              </div>
            )}
            {integ.doubleIntegral.domainMode === "polygon" && (
              <ScalarPolygonVerticesEditor
                vertices={integ.doubleIntegral.polygon}
                selectedIndex={selectedDoubleVertexIndex}
                onChange={(polygon) =>
                  updateInt({ doubleIntegral: { ...integ.doubleIntegral, polygon } })
                }
                onSelectIndex={(index) => onSelectVertex?.("double", index)}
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
                        doubleIntegral: { ...integ.doubleIntegral, paramUMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="u max"
                    value={integ.doubleIntegral.paramUMax}
                    step={0.25}
                    onChange={(paramUMax) =>
                      updateInt({
                        doubleIntegral: { ...integ.doubleIntegral, paramUMax },
                      })
                    }
                  />
                </div>
                <ScalarRawExprRow
                  label="y₁(u)"
                  value={integ.doubleIntegral.paramYMinExpr}
                  onChange={(paramYMinExpr) =>
                    updateInt({
                      doubleIntegral: { ...integ.doubleIntegral, paramYMinExpr },
                    })
                  }
                />
                <ScalarRawExprRow
                  label="y₂(u)"
                  value={integ.doubleIntegral.paramYMaxExpr}
                  onChange={(paramYMaxExpr) =>
                    updateInt({
                      doubleIntegral: { ...integ.doubleIntegral, paramYMaxExpr },
                    })
                  }
                />
              </div>
            )}
            <div className="flex gap-3">
              <ScalarCheckRow
                label="Domain"
                checked={integ.doubleIntegral.showDomain}
                onChange={(showDomain) =>
                  updateInt({
                    doubleIntegral: { ...integ.doubleIntegral, showDomain },
                  })
                }
              />
              {show3dSurfaceOptions && (
                <ScalarCheckRow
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
              )}
            </div>
            <ScalarToleranceSelect
              value={integ.doubleIntegral.tolerance}
              onChange={(tolerance) =>
                updateInt({
                  doubleIntegral: { ...integ.doubleIntegral, tolerance },
                })
              }
            />
            <ScalarIntegralReadout label="∬ f dA ≈" result={doubleResult} />
          </div>
        )}
      </div>

      {/* Scalar Surface Integral */}
      <div className="flex flex-col gap-1.5 border-t border-text/10 dark:border-white/10 pt-1.5">
        <ScalarCheckRow
          label="Surface integral ∬ f dS"
          checked={integ.surfaceIntegral.enabled}
          onChange={(enabled) =>
            updateInt({ surfaceIntegral: { ...integ.surfaceIntegral, enabled } })
          }
        />
        {integ.surfaceIntegral.enabled && (
          <div className="flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
            <ScalarRawExprRow
              label="f="
              value={integ.surfaceIntegral.integrandExpr}
              onChange={(integrandExpr) =>
                updateInt({
                  surfaceIntegral: { ...integ.surfaceIntegral, integrandExpr },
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
                    updateInt({ surfaceIntegral: { ...integ.surfaceIntegral, uMin } })
                  }
                />
                <PlotNumField
                  label="u max"
                  value={integ.surfaceIntegral.uMax}
                  step={0.25}
                  onChange={(uMax) =>
                    updateInt({ surfaceIntegral: { ...integ.surfaceIntegral, uMax } })
                  }
                />
                <PlotNumField
                  label="v min"
                  value={integ.surfaceIntegral.vMin}
                  step={0.25}
                  onChange={(vMin) =>
                    updateInt({ surfaceIntegral: { ...integ.surfaceIntegral, vMin } })
                  }
                />
                <PlotNumField
                  label="v max"
                  value={integ.surfaceIntegral.vMax}
                  step={0.25}
                  onChange={(vMax) =>
                    updateInt({ surfaceIntegral: { ...integ.surfaceIntegral, vMax } })
                  }
                />
              </div>
            )}
            {integ.surfaceIntegral.domainMode === "polygon" && (
              <ScalarPolygonVerticesEditor
                vertices={integ.surfaceIntegral.polygon}
                labels={["u", "v"]}
                selectedIndex={selectedSurfaceVertexIndex}
                onChange={(polygon) =>
                  updateInt({
                    surfaceIntegral: { ...integ.surfaceIntegral, polygon },
                  })
                }
                onSelectIndex={(index) => onSelectVertex?.("surface", index)}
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
                        surfaceIntegral: { ...integ.surfaceIntegral, paramUMin },
                      })
                    }
                  />
                  <PlotNumField
                    label="u max"
                    value={integ.surfaceIntegral.paramUMax}
                    step={0.25}
                    onChange={(paramUMax) =>
                      updateInt({
                        surfaceIntegral: { ...integ.surfaceIntegral, paramUMax },
                      })
                    }
                  />
                </div>
                <ScalarRawExprRow
                  label="v₁(u)"
                  value={integ.surfaceIntegral.paramVMinExpr}
                  onChange={(paramVMinExpr) =>
                    updateInt({
                      surfaceIntegral: { ...integ.surfaceIntegral, paramVMinExpr },
                    })
                  }
                />
                <ScalarRawExprRow
                  label="v₂(u)"
                  value={integ.surfaceIntegral.paramVMaxExpr}
                  onChange={(paramVMaxExpr) =>
                    updateInt({
                      surfaceIntegral: { ...integ.surfaceIntegral, paramVMaxExpr },
                    })
                  }
                />
              </div>
            )}
            <ScalarCheckRow
              label="Highlight region"
              checked={integ.surfaceIntegral.showRegionOverlay}
              onChange={(showRegionOverlay) =>
                updateInt({
                  surfaceIntegral: { ...integ.surfaceIntegral, showRegionOverlay },
                })
              }
            />
            <ScalarToleranceSelect
              value={integ.surfaceIntegral.tolerance}
              onChange={(tolerance) =>
                updateInt({
                  surfaceIntegral: { ...integ.surfaceIntegral, tolerance },
                })
              }
            />
            <ScalarIntegralReadout label="∬ f dS ≈" result={surfaceResult} />
          </div>
        )}
      </div>
    </ScalarSubAccordion>
  )
}
