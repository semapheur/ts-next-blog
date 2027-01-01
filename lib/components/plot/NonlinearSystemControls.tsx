"use client";

import InlineParameterSliders from "lib/components/math/InlineParameterSliders";
import RampSelect from "lib/components/RampSelect";
import Slider from "lib/components/Slider";
import Tex from "lib/components/Tex";
import {
  formatScientific,
  formatSolutionCoord,
  makeDefaultNonlinearEquation,
  normalizeNonlinearEquation,
  resolveNonlinearSystemSolver,
  resolveNonlinearSystemVisualization,
  solutionClassificationLabel,
  solutionGlyph,
  splitImplicitEquation,
  type NonlinearSolutionEntry,
  type NonlinearSystemResult,
} from "lib/graphing/nonlinearSystemEngine";
import {
  extractParametersFromExpressions,
  type ParameterStoreController,
} from "lib/mathEditor/mathParameters";
import type {
  EquationLineStyle,
  NonlinearEquationEntry,
  NonlinearSolverDomainMode,
  NonlinearSystemItem,
  NonlinearSystemSolverConfig,
  NonlinearSystemVisualizationConfig,
} from "lib/graphing/types";
import { useState } from "react";
import {
  PlotColorSwatch,
  PlotNumField,
  PlotRemoveButton,
  PlotSection,
  PlotSegmented,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

export interface NonlinearSystemControlsProps {
  item: NonlinearSystemItem;
  result?: NonlinearSystemResult;
  paramValues?: Record<string, number>;
  params?: ParameterStoreController;
  onUpdate: (patch: Partial<NonlinearSystemItem>) => void;
  onResolveNow?: (systemId: string) => void;
  supportsHeatmap?: boolean;
}

const LINE_STYLE_OPTIONS: Array<{ value: EquationLineStyle; label: string }> = [
  { value: "solid", label: "Solid" },
  { value: "dashed", label: "Dash" },
  { value: "dotted", label: "Dot" },
];

const DOMAIN_MODE_OPTIONS: Array<{
  value: NonlinearSolverDomainMode;
  label: string;
}> = [
  { value: "viewport", label: "Viewport" },
  { value: "fixed", label: "Fixed box" },
];

export function NonlinearSystemControls({
  item,
  result,
  paramValues,
  params,
  onUpdate,
  onResolveNow,
  supportsHeatmap = true,
}: NonlinearSystemControlsProps) {
  const [expandedEqId, setExpandedEqId] = useState<string | null>(null);
  const equationParams = params
    ? extractParametersFromExpressions(
        item.equations.flatMap((eq) => {
          const split = splitImplicitEquation(eq.rawExpr);
          const out: Array<{ expr: string; context: "scalar2d" }> = [];
          if (split.lhs) out.push({ expr: split.lhs, context: "scalar2d" });
          if (split.rhs) out.push({ expr: split.rhs, context: "scalar2d" });
          return out;
        }),
      )
    : [];
  const solver = resolveNonlinearSystemSolver(item.solver);
  const vis = resolveNonlinearSystemVisualization(item.visualization);

  const patchSolver = (patch: Partial<NonlinearSystemSolverConfig>) => {
    onUpdate({
      solver: {
        ...solver,
        ...patch,
        fixedBounds: {
          ...solver.fixedBounds,
          ...(patch.fixedBounds ?? {}),
        },
      },
    });
  };

  const patchVis = (patch: Partial<NonlinearSystemVisualizationConfig>) => {
    onUpdate({ visualization: { ...vis, ...patch } });
  };

  const updateEquation = (
    eqId: string,
    patch: Partial<NonlinearEquationEntry>,
  ) => {
    onUpdate({
      equations: item.equations.map((eq) =>
        eq.id === eqId ? { ...eq, ...patch } : eq,
      ),
    });
  };

  const addEquation = () => {
    const nextEq = makeDefaultNonlinearEquation(item.equations.length, "y = x");
    onUpdate({ equations: [...item.equations, nextEq] });
  };

  const removeEquation = (eqId: string) => {
    onUpdate({
      equations: item.equations.filter((eq) => eq.id !== eqId),
    });
  };

  const solutions = result?.solutions ?? [];
  const exactCount = solutions.filter(
    (s) => s.classification !== "near-minimum",
  ).length;
  const nearMinCount = solutions.length - exactCount;
  const pinnedSolution: NonlinearSolutionEntry | null = item.pinnedSolutionId
    ? (solutions.find((s) => s.id === item.pinnedSolutionId) ?? null)
    : null;

  const statusSummary = (() => {
    if (!result) return "Pending";
    if (result.status === "solving") return "Solving…";
    if (result.systemClass === "empty") return "No equations";
    if (result.systemClass === "invalid") return "Invalid";
    if (result.systemClass === "underdetermined") return "1D curve";
    if (result.diagnostics.coincidentCurveDetected && exactCount === 0) {
      return "━ Shared curve";
    }
    const base = `${exactCount} zero${exactCount === 1 ? "" : "s"}`;
    return nearMinCount > 0 ? `${base} · ${nearMinCount} approx` : base;
  })();

  return (
    <div className="flex flex-col border-t border-text/10 dark:border-white/10 -mx-2.5 mt-1">
      {/* 1. Equations */}
      <PlotSection
        title="Equations"
        defaultOpen={true}
        summary={`${item.equations.filter((e) => e.enabled).length}/${item.equations.length}`}
      >
        <div className="flex flex-col gap-2">
          {item.equations.length === 0 && (
            <p className="text-[11px] text-text/55">
              Add one or more equations in x and y (for example, x^2 + y^2 = 4).
            </p>
          )}
          {item.equations.map((eq) => {
            const norm = normalizeNonlinearEquation(eq, paramValues);
            const styleOpen = expandedEqId === eq.id;
            return (
              <div
                key={eq.id}
                className="flex flex-col gap-1 border-b border-text/10 dark:border-white/10 pb-2 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={eq.enabled}
                    aria-label={`Enable ${eq.label} in solver`}
                    title={
                      eq.enabled
                        ? "Active constraint in solver"
                        : "Excluded from solver"
                    }
                    onChange={(e) =>
                      updateEquation(eq.id, { enabled: e.target.checked })
                    }
                    className="h-3.5 w-3.5 shrink-0 accent-secondary cursor-pointer"
                  />
                  <PlotColorSwatch
                    color={eq.color}
                    label={`${eq.label} color`}
                    onChange={(color) => updateEquation(eq.id, { color })}
                  />
                  <span className="shrink-0 font-mono text-[10.5px] text-text/65 tabular-nums">
                    {eq.label}
                  </span>
                  <input
                    type="text"
                    value={eq.rawExpr}
                    aria-label={`${eq.label} expression`}
                    placeholder="f(x, y) = g(x, y)"
                    spellCheck={false}
                    onChange={(e) =>
                      updateEquation(eq.id, { rawExpr: e.target.value })
                    }
                    className={`min-w-0 flex-1 rounded-sm border bg-primary px-1.5 py-0.5 font-mono text-[11px] text-text focus-visible:outline-none ${
                      norm.ok
                        ? "border-text/20 dark:border-white/20 focus-visible:border-secondary"
                        : "border-red-500/70 focus-visible:border-red-500"
                    } ${eq.enabled ? "" : "opacity-60"}`}
                  />
                  <PlotVisibilityButton
                    visible={eq.visible}
                    label={`Toggle ${eq.label} curve`}
                    onToggle={() =>
                      updateEquation(eq.id, { visible: !eq.visible })
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setExpandedEqId(styleOpen ? null : eq.id)}
                    aria-expanded={styleOpen}
                    title="Curve styling"
                    className="shrink-0 rounded-sm px-1 py-0.5 text-[10.5px] text-text/60 hover:bg-text/10 hover:text-text dark:hover:bg-white/10 cursor-pointer transition-colors"
                  >
                    {styleOpen ? "Less" : "Style"}
                  </button>
                  <PlotRemoveButton
                    label={`Remove ${eq.label}`}
                    onClick={() => removeEquation(eq.id)}
                  />
                </div>

                {norm.ok && norm.tex && (
                  <div className="pl-6 text-[11px] text-text/75 overflow-x-auto">
                    <Tex errorColor="#dc2626">{norm.tex}</Tex>
                  </div>
                )}
                {!norm.ok && norm.error && (
                  <p className="pl-6 text-[10.5px] text-red-600 dark:text-red-400">
                    {norm.error}
                  </p>
                )}

                {styleOpen && (
                  <div className="pl-6 pt-1 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] text-text/65 shrink-0">
                        Line style
                      </span>
                      <PlotSegmented
                        value={eq.lineStyle}
                        options={LINE_STYLE_OPTIONS}
                        onChange={(lineStyle) =>
                          updateEquation(eq.id, { lineStyle })
                        }
                        ariaLabel={`${eq.label} line style`}
                        size="xs"
                        fullWidth={false}
                      />
                    </div>
                    <label className="flex items-center gap-2 text-[10.5px] text-text/65">
                      <span className="shrink-0">Width</span>
                      <Slider
                        value={eq.lineWidth}
                        defaultValue={1.9}
                        min={0.8}
                        max={4.5}
                        step={0.1}
                        onValueChange={(lineWidth) =>
                          updateEquation(eq.id, { lineWidth })
                        }
                      />
                      <span className="w-7 text-right font-mono tabular-nums text-text/80">
                        {eq.lineWidth.toFixed(1)}
                      </span>
                    </label>
                  </div>
                )}
              </div>
            );
          })}

          {params && equationParams.length > 0 && (
            <InlineParameterSliders
              paramNames={equationParams}
              params={params}
            />
          )}

          <button
            type="button"
            onClick={addEquation}
            className="self-start rounded-sm border border-text/20 dark:border-white/20 px-2 py-0.5 text-[11px] font-medium text-text/80 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
          >
            + Add equation
          </button>
        </div>
      </PlotSection>

      {/* 2. Solutions */}
      <PlotSection title="Solutions" defaultOpen={true} summary={statusSummary}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text/70">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={vis.showSolutionMarkers}
              onChange={(e) =>
                patchVis({ showSolutionMarkers: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-secondary cursor-pointer"
            />
            <span>Markers</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={vis.showCoordinateLabels}
              onChange={(e) =>
                patchVis({ showCoordinateLabels: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-secondary cursor-pointer"
            />
            <span>Labels</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={vis.showSharedCurves}
              onChange={(e) => patchVis({ showSharedCurves: e.target.checked })}
              className="h-3.5 w-3.5 accent-secondary cursor-pointer"
            />
            <span>Shared curves</span>
          </label>
        </div>

        {result && result.diagnostics.warnings.length > 0 && (
          <div className="flex flex-col gap-0.5 text-[10.5px] text-amber-700 dark:text-amber-400">
            {result.diagnostics.warnings.map((w, idx) => (
              <p key={idx}>⚠ {w}</p>
            ))}
          </div>
        )}

        {result &&
          result.systemClass === "determined" &&
          solutions.length === 0 &&
          !result.diagnostics.coincidentCurveDetected &&
          result.status !== "solving" && (
            <p className="text-[11px] text-text/60">
              No solutions detected within the current search domain (tolerance{" "}
              <span className="font-mono tabular-nums">
                {solver.residualTol.toExponential(0)}
              </span>
              ). Search is bounded and does not rule out solutions outside this
              region.
            </p>
          )}

        {result &&
          result.systemClass === "overdetermined" &&
          exactCount === 0 &&
          nearMinCount === 0 &&
          !result.diagnostics.coincidentCurveDetected &&
          result.status !== "solving" && (
            <p className="text-[11px] text-text/60">
              No point satisfies all {result.diagnostics.validCount} equations
              simultaneously inside the search domain. Enable near-minima in
              Solver to inspect least-squares approximations.
            </p>
          )}

        {result && result.diagnostics.coincidentCurveDetected && (
          <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
            ━ Continuous shared curve verified (
            {result.continuousSegments.length} segments). Toggle &ldquo;Shared
            curves&rdquo; to highlight.
          </p>
        )}

        {solutions.length > 0 && (
          <div className="flex flex-col divide-y divide-text/10 dark:divide-white/10 border-t border-text/10 dark:border-white/10 max-h-48 overflow-y-auto">
            {solutions.map((sol) => {
              const pinned = item.pinnedSolutionId === sol.id;
              const glyph = solutionGlyph(sol.classification);
              return (
                <button
                  key={sol.id}
                  type="button"
                  onClick={() =>
                    onUpdate({ pinnedSolutionId: pinned ? null : sol.id })
                  }
                  className={`flex items-center justify-between gap-2 px-1.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer ${
                    pinned
                      ? "bg-secondary/12 text-text"
                      : "hover:bg-text/5 dark:hover:bg-white/6 text-text/85"
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0 font-mono tabular-nums">
                    <span
                      aria-hidden="true"
                      className={
                        sol.classification === "near-minimum"
                          ? "text-red-600 dark:text-red-400"
                          : sol.classification === "singular" ||
                              sol.classification === "tangential"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {glyph}
                    </span>
                    <span className="truncate">
                      ({formatSolutionCoord(sol.x)},{" "}
                      {formatSolutionCoord(sol.y)})
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-text/55 tabular-nums">
                    ‖F‖ {formatScientific(sol.residualNorm, 1)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {result && (
          <p className="text-[10px] font-mono tabular-nums text-text/50">
            {result.diagnostics.evaluatedCells} cells ·{" "}
            {result.diagnostics.candidateCount} seeds ·{" "}
            {result.diagnostics.elapsedMs.toFixed(1)} ms
            {result.unresolvedBoxes.length > 0
              ? ` · ${result.unresolvedBoxes.length} unresolved`
              : ""}
          </p>
        )}
      </PlotSection>

      {/* 3. Solver */}
      <PlotSection title="Solver" defaultOpen={false}>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-text/65">Search domain</span>
            <PlotSegmented
              value={solver.domainMode}
              options={DOMAIN_MODE_OPTIONS}
              onChange={(domainMode) => patchSolver({ domainMode })}
              ariaLabel="Solver search domain mode"
              size="xs"
              fullWidth={false}
            />
          </div>

          {solver.domainMode === "fixed" && (
            <div className="grid grid-cols-2 gap-1.5">
              <PlotNumField
                label="x min"
                value={solver.fixedBounds.xMin}
                step={0.5}
                onChange={(xMin) =>
                  patchSolver({
                    fixedBounds: { ...solver.fixedBounds, xMin },
                  })
                }
              />
              <PlotNumField
                label="x max"
                value={solver.fixedBounds.xMax}
                step={0.5}
                onChange={(xMax) =>
                  patchSolver({
                    fixedBounds: { ...solver.fixedBounds, xMax },
                  })
                }
              />
              <PlotNumField
                label="y min"
                value={solver.fixedBounds.yMin}
                step={0.5}
                onChange={(yMin) =>
                  patchSolver({
                    fixedBounds: { ...solver.fixedBounds, yMin },
                  })
                }
              />
              <PlotNumField
                label="y max"
                value={solver.fixedBounds.yMax}
                step={0.5}
                onChange={(yMax) =>
                  patchSolver({
                    fixedBounds: { ...solver.fixedBounds, yMax },
                  })
                }
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-text/75 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={solver.autoSolve}
                onChange={(e) => patchSolver({ autoSolve: e.target.checked })}
                className="h-3.5 w-3.5 accent-secondary cursor-pointer"
              />
              <span>Auto re-solve</span>
            </label>
            {onResolveNow && (
              <button
                type="button"
                onClick={() => onResolveNow(item.id)}
                className="rounded-sm border border-text/20 dark:border-white/20 px-2 py-0.5 text-[11px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
              >
                Re-solve
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[10.5px] text-text/65">
              <span>Residual tol</span>
              <select
                value={String(solver.residualTol)}
                onChange={(e) =>
                  patchSolver({ residualTol: Number(e.target.value) })
                }
                className="rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-1 font-mono text-[11px] tabular-nums text-text focus-visible:border-secondary focus-visible:outline-none"
              >
                <option value="0.0001">1e-4</option>
                <option value="0.00001">1e-5</option>
                <option value="0.000001">1e-6</option>
                <option value="1e-8">1e-8</option>
                <option value="1e-10">1e-10</option>
              </select>
            </label>
            <PlotNumField
              label="Spatial tol"
              value={solver.spatialTol}
              min={1e-6}
              max={0.5}
              step={0.001}
              onChange={(spatialTol) =>
                patchSolver({ spatialTol: Math.max(1e-6, spatialTol) })
              }
            />
            <PlotNumField
              label="Max iterations"
              value={solver.maxIterations}
              min={4}
              max={150}
              step={5}
              onChange={(v) =>
                patchSolver({
                  maxIterations: Math.max(4, Math.min(150, Math.round(v))),
                })
              }
            />
            <PlotNumField
              label="Subdiv depth"
              value={solver.maxSubdivisionDepth}
              min={1}
              max={8}
              step={1}
              onChange={(v) =>
                patchSolver({
                  maxSubdivisionDepth: Math.max(1, Math.min(8, Math.round(v))),
                })
              }
            />
            <PlotNumField
              label="Max cells"
              value={solver.maxCells}
              min={100}
              max={8000}
              step={200}
              onChange={(v) =>
                patchSolver({
                  maxCells: Math.max(100, Math.min(8000, Math.round(v))),
                })
              }
            />
            <PlotNumField
              label="Max solutions"
              value={solver.maxSolutions}
              min={1}
              max={200}
              step={4}
              onChange={(v) =>
                patchSolver({
                  maxSolutions: Math.max(1, Math.min(200, Math.round(v))),
                })
              }
            />
          </div>

          <label className="flex items-start gap-1.5 text-[11px] text-text/75 cursor-pointer select-none pt-0.5">
            <input
              type="checkbox"
              checked={solver.includeNearMinima}
              onChange={(e) =>
                patchSolver({ includeNearMinima: e.target.checked })
              }
              className="mt-0.5 h-3.5 w-3.5 accent-secondary cursor-pointer"
            />
            <span>
              Include near-minima (opt-in least-squares approximations for
              overdetermined or inconsistent systems)
            </span>
          </label>
        </div>
      </PlotSection>

      {/* 4. Visualization */}
      <PlotSection title="Visualization" defaultOpen={false}>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-text/75">Solution accent</span>
            <PlotColorSwatch
              color={vis.highlightColor}
              label="Solution highlight color"
              onChange={(highlightColor) => patchVis({ highlightColor })}
            />
          </div>

          <label className="flex items-center gap-2 text-[10.5px] text-text/65">
            <span className="w-16 shrink-0">Marker size</span>
            <Slider
              value={vis.markerSize}
              defaultValue={6}
              min={3.5}
              max={11}
              step={0.5}
              onValueChange={(markerSize) => patchVis({ markerSize })}
            />
            <span className="w-7 text-right font-mono tabular-nums text-text/80">
              {vis.markerSize.toFixed(1)}
            </span>
          </label>

          {vis.showSharedCurves && (
            <label className="flex items-center gap-2 text-[10.5px] text-text/65">
              <span className="w-16 shrink-0">Curve width</span>
              <Slider
                value={vis.sharedCurveWidth}
                defaultValue={3.5}
                min={1.5}
                max={7}
                step={0.5}
                onValueChange={(sharedCurveWidth) =>
                  patchVis({ sharedCurveWidth })
                }
              />
              <span className="w-7 text-right font-mono tabular-nums text-text/80">
                {vis.sharedCurveWidth.toFixed(1)}
              </span>
            </label>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text/75 pt-1 border-t border-text/10 dark:border-white/10">
            {supportsHeatmap && (
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={vis.showResidualHeatmap}
                  onChange={(e) =>
                    patchVis({ showResidualHeatmap: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-secondary cursor-pointer"
                />
                <span>Residual heatmap</span>
              </label>
            )}
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={vis.showResidualContours}
                onChange={(e) =>
                  patchVis({ showResidualContours: e.target.checked })
                }
                className="h-3.5 w-3.5 accent-secondary cursor-pointer"
              />
              <span>Residual contours</span>
            </label>
          </div>

          {(vis.showResidualHeatmap || vis.showResidualContours) && (
            <div className="flex flex-col gap-1.5">
              <RampSelect
                value={vis.residualColormap}
                label="Residual colormap"
                onChange={(residualColormap) => patchVis({ residualColormap })}
              />
              <label className="flex items-center gap-1.5 text-[11px] text-text/70 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={vis.residualLogScale}
                  onChange={(e) =>
                    patchVis({ residualLogScale: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-secondary cursor-pointer"
                />
                <span>Log scale log₁₀(1 + ‖F‖₂)</span>
              </label>
              {vis.showResidualHeatmap && (
                <label className="flex items-center gap-2 text-[10.5px] text-text/65">
                  <span className="w-16 shrink-0">Opacity</span>
                  <Slider
                    value={vis.residualOpacity}
                    defaultValue={0.38}
                    min={0.08}
                    max={0.9}
                    step={0.02}
                    onValueChange={(residualOpacity) =>
                      patchVis({ residualOpacity })
                    }
                  />
                  <span className="w-8 text-right font-mono tabular-nums text-text/80">
                    {Math.round(vis.residualOpacity * 100)}%
                  </span>
                </label>
              )}
              {vis.showResidualContours && (
                <label className="flex items-center gap-2 text-[10.5px] text-text/65">
                  <span className="w-16 shrink-0">Levels</span>
                  <Slider
                    value={vis.residualContourLevels}
                    defaultValue={10}
                    min={3}
                    max={24}
                    step={1}
                    onValueChange={(residualContourLevels) =>
                      patchVis({ residualContourLevels })
                    }
                  />
                  <span className="w-7 text-right font-mono tabular-nums text-text/80">
                    {vis.residualContourLevels}
                  </span>
                </label>
              )}
            </div>
          )}
        </div>
      </PlotSection>

      {/* 5. Inspection */}
      <PlotSection
        title="Inspection"
        defaultOpen={Boolean(pinnedSolution)}
        summary={
          pinnedSolution
            ? `${solutionGlyph(pinnedSolution.classification)} (${formatSolutionCoord(pinnedSolution.x, 2)}, ${formatSolutionCoord(pinnedSolution.y, 2)})`
            : "None selected"
        }
      >
        {!pinnedSolution ? (
          <p className="text-[11px] text-text/60">
            Click a solution marker on the canvas or a row in Solutions to
            inspect its residuals, Jacobian, and conditioning.
          </p>
        ) : (
          <div className="flex flex-col gap-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-text/90">
                {solutionGlyph(pinnedSolution.classification)}{" "}
                {solutionClassificationLabel(pinnedSolution.classification)}
              </span>
              <button
                type="button"
                onClick={() => onUpdate({ pinnedSolutionId: null })}
                className="text-[10.5px] text-text/60 hover:text-text underline-offset-2 hover:underline cursor-pointer"
              >
                Clear pin
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10.5px] tabular-nums">
              <span className="text-text/60">x</span>
              <span className="text-right text-text">
                {formatSolutionCoord(pinnedSolution.x, 6)}
              </span>
              <span className="text-text/60">y</span>
              <span className="text-right text-text">
                {formatSolutionCoord(pinnedSolution.y, 6)}
              </span>
              <span className="text-text/60">‖F‖₂ norm</span>
              <span className="text-right text-text">
                {formatScientific(pinnedSolution.residualNorm, 3)}
              </span>
              <span className="text-text/60">max |Fᵢ|</span>
              <span className="text-right text-text">
                {formatScientific(pinnedSolution.maxAbsResidual, 3)}
              </span>
              {pinnedSolution.determinant !== null && (
                <>
                  <span className="text-text/60">det(J)</span>
                  <span className="text-right text-text">
                    {formatScientific(pinnedSolution.determinant, 3)}
                  </span>
                </>
              )}
              <span className="text-text/60">σ₁, σ₂</span>
              <span className="text-right text-text">
                {formatScientific(pinnedSolution.singularValues[0], 1)},{" "}
                {formatScientific(pinnedSolution.singularValues[1], 1)}
              </span>
              <span className="text-text/60">cond(J)</span>
              <span className="text-right text-text">
                {Number.isFinite(pinnedSolution.conditionNumber)
                  ? formatScientific(pinnedSolution.conditionNumber, 2)
                  : "∞ (singular)"}
              </span>
              <span className="text-text/60">Solver</span>
              <span className="text-right text-text">
                {pinnedSolution.method === "newton"
                  ? "Newton"
                  : pinnedSolution.method === "levenberg-marquardt"
                    ? "LM"
                    : "Seed"}{" "}
                · {pinnedSolution.iterations} it ·{" "}
                {pinnedSolution.converged ? "converged" : "stopped"}
              </span>
            </div>

            <div className="border-t border-text/10 dark:border-white/10 pt-1.5">
              <div className="text-[10.5px] text-text/60 mb-1">
                Residuals Fᵢ(x, y)
              </div>
              <div className="flex flex-col gap-0.5 font-mono text-[10.5px] tabular-nums">
                {pinnedSolution.residuals.map((rv, i) => (
                  <div
                    key={pinnedSolution.equationIds[i] ?? i}
                    className="flex justify-between gap-2"
                  >
                    <span className="text-text/70">
                      {pinnedSolution.equationLabels[i] ?? `E${i + 1}`}
                    </span>
                    <span className="text-text">{formatScientific(rv, 3)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-text/10 dark:border-white/10 pt-1.5">
              <div className="text-[10.5px] text-text/60 mb-1">
                Jacobian J(x, y) = [∂Fᵢ/∂x, ∂Fᵢ/∂y]
              </div>
              <div className="flex flex-col gap-0.5 font-mono text-[10.5px] tabular-nums">
                {pinnedSolution.jacobian.map((row, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-[2.2rem_1fr_1fr] gap-2"
                  >
                    <span className="text-text/65">
                      {pinnedSolution.equationLabels[i] ?? `E${i + 1}`}
                    </span>
                    <span className="text-right text-text">
                      {formatScientific(row[0], 2)}
                    </span>
                    <span className="text-right text-text">
                      {formatScientific(row[1], 2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </PlotSection>
    </div>
  );
}
