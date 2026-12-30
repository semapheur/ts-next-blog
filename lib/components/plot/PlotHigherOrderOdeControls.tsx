"use client";

import {
  clampOdeOrder,
  clampPhaseAxes,
  formatDerivativeIcLabel,
  formatDerivativeLabel,
  MAX_HIGHER_ODE_ORDER,
  resizeHigherOrderValues,
  resizeVisibleDerivatives,
  type HigherOrderOdeIntegrationResult,
  type ParsedHigherOrderOde,
} from "lib/graphing/higherOrderOdeEngine";
import { formatTerminationNote } from "lib/graphing/odeEngine";
import type {
  HigherOrderOdeInitialCondition,
  HigherOrderOdeItem,
  HigherOrderOdeViewMode,
  OdeDirection,
} from "lib/graphing/types";
import { OdeSolverSection } from "./PlotOdeControls";
import {
  PlotColorSwatch,
  PlotExpandButton,
  PlotNumField,
  PlotRemoveButton,
  PlotSegmented,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

export interface HigherOrderOdeControlsProps {
  item: HigherOrderOdeItem;
  parsed?: ParsedHigherOrderOde;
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
  onUpdateItem: (patch: Partial<HigherOrderOdeItem>) => void;
}

export function HigherOrderOdeControlsBody({
  item,
  parsed,
  results,
  selectedIC,
  onSelectIC,
  onAddIC,
  onUpdateIC,
  onRemoveIC,
  onUpdateItem,
}: HigherOrderOdeControlsProps) {
  const effectiveOrder = parsed?.hasExplicitLhs ? parsed.order : clampOdeOrder(item.order);
  const visDerivs = resizeVisibleDerivatives(item.visibleDerivatives, effectiveOrder);
  const [phaseX, phaseY] = clampPhaseAxes(item.phaseAxes, effectiveOrder);
  const showSolutionOpts = item.viewMode === "solution" || item.viewMode === "both";
  const showPhaseOpts = item.viewMode === "phase" || item.viewMode === "both";

  const handleOrderChange = (nextRaw: number) => {
    const nextOrder = clampOdeOrder(nextRaw);
    if (nextOrder === item.order) return;
    onUpdateItem({
      order: nextOrder,
      visibleDerivatives: resizeVisibleDerivatives(item.visibleDerivatives, nextOrder),
      phaseAxes: clampPhaseAxes(item.phaseAxes, nextOrder),
      initialConditions: item.initialConditions.map((ic) => ({
        ...ic,
        values: resizeHigherOrderValues(ic.values, nextOrder),
      })),
    });
  };

  const toggleDerivative = (derivOrder: number) => {
    const idx = derivOrder - 1;
    const next = visDerivs.slice();
    next[idx] = !next[idx];
    onUpdateItem({ visibleDerivatives: next });
  };

  const stateOptions = Array.from({ length: effectiveOrder }, (_, k) => ({
    value: k,
    label: formatDerivativeLabel(k),
  }));

  return (
    <div className="flex flex-col gap-2 pl-6">
      {/* Order stepper + quick fix suggestion */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-[10.5px] font-medium text-text/65">Order (n)</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Decrease ODE order"
            disabled={effectiveOrder <= 1}
            onClick={() => handleOrderChange(effectiveOrder - 1)}
            className={`flex h-5 w-5 items-center justify-center rounded-sm border border-text/20 dark:border-white/20 text-xs font-medium transition-colors ${
              effectiveOrder <= 1
                ? "opacity-35 cursor-not-allowed"
                : "hover:bg-text/10 dark:hover:bg-white/10 cursor-pointer"
            }`}
          >
            −
          </button>
          <span className="min-w-7 text-center font-mono text-[11px] tabular-nums font-semibold text-text/90">
            {effectiveOrder}
          </span>
          <button
            type="button"
            aria-label="Increase ODE order"
            disabled={effectiveOrder >= MAX_HIGHER_ODE_ORDER}
            onClick={() => handleOrderChange(effectiveOrder + 1)}
            className={`flex h-5 w-5 items-center justify-center rounded-sm border border-text/20 dark:border-white/20 text-xs font-medium transition-colors ${
              effectiveOrder >= MAX_HIGHER_ODE_ORDER
                ? "opacity-35 cursor-not-allowed"
                : "hover:bg-text/10 dark:hover:bg-white/10 cursor-pointer"
            }`}
          >
            +
          </button>
        </div>
      </div>

      {parsed?.suggestedOrder != null && (
        <button
          type="button"
          onClick={() => handleOrderChange(parsed.suggestedOrder!)}
          className="self-start rounded-sm border border-secondary/40 bg-secondary/10 px-2 py-0.5 text-[10.5px] font-medium text-secondary dark:border-indigo-400/40 dark:bg-indigo-500/15 dark:text-indigo-200 hover:bg-secondary/20 cursor-pointer"
        >
          Set order to {parsed.suggestedOrder}
        </button>
      )}

      {/* View mode toggle: Solution | Phase Portrait | Both */}
      <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-medium text-text/65">View</span>
          <PlotSegmented<HigherOrderOdeViewMode>
            size="xs"
            fullWidth={false}
            ariaLabel={`Display mode for ${item.name}`}
            value={item.viewMode}
            onChange={(viewMode) => onUpdateItem({ viewMode })}
            options={[
              { value: "solution", label: "Solution", title: "Plot y(x) and optional derivatives" },
              {
                value: "phase",
                label: "Phase",
                title: "Plot 2D phase portrait projection (uᵢ, uⱼ)",
              },
              {
                value: "both",
                label: "Both",
                title: "Overlay solution curves and phase portrait",
              },
            ]}
          />
        </div>

        {/* Line width */}
        <label className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between text-[10.5px] text-text/65">
            <span>Line width</span>
            <span className="font-mono tabular-nums text-text/75">
              {item.lineWidth.toFixed(1)}px
            </span>
          </div>
          <input
            type="range"
            min={0.8}
            max={4.5}
            step={0.1}
            value={item.lineWidth}
            onChange={(e) => onUpdateItem({ lineWidth: Number(e.target.value) })}
            className="h-1.5 w-full accent-secondary cursor-pointer"
          />
        </label>

        {/* Derivative curves toggles (Solution / Both mode, order >= 2) */}
        {showSolutionOpts && effectiveOrder >= 2 && (
          <div className="flex flex-col gap-1">
            <span className="text-[10.5px] text-text/60">Derivative curves</span>
            <div className="flex flex-wrap gap-1.5">
              {visDerivs.map((checked, idx) => {
                const k = idx + 1;
                return (
                  <label
                    key={k}
                    className={`flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10.5px] font-mono cursor-pointer select-none transition-colors ${
                      checked
                        ? "border-secondary/60 bg-secondary/10 text-secondary dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200"
                        : "border-text/15 dark:border-white/15 text-text/70 hover:bg-text/5 dark:hover:bg-white/5"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDerivative(k)}
                      className="h-3 w-3 accent-secondary cursor-pointer"
                    />
                    <span>{formatDerivativeLabel(k)}(x)</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Phase portrait axis projection selectors */}
        {showPhaseOpts &&
          (effectiveOrder < 2 ? (
            <p className="text-[10px] text-text/55 leading-snug">
              Phase portrait needs order n ≥ 2 (currently displaying (x, y)).
            </p>
          ) : (
            <div className="flex flex-col gap-1.5 rounded-sm border border-text/10 dark:border-white/10 bg-text/2 dark:bg-white/2 p-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium text-text/65">
                  Phase projection
                </span>
                <label className="flex items-center gap-1 text-[10px] text-text/70 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={item.showPhaseArrows}
                    onChange={(e) =>
                      onUpdateItem({ showPhaseArrows: e.target.checked })
                    }
                    className="h-3 w-3 accent-secondary cursor-pointer"
                  />
                  <span>Arrows</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-0.5 text-[10px] text-text/60">
                  <span>Horizontal axis</span>
                  <select
                    value={phaseX}
                    onChange={(e) => {
                      const nextX = Number(e.target.value);
                      const nextY = nextX === phaseY ? phaseX : phaseY;
                      onUpdateItem({ phaseAxes: [nextX, nextY] });
                    }}
                    className="rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 font-mono text-[11px] text-text focus-visible:border-secondary focus-visible:outline-none"
                  >
                    {stateOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-0.5 text-[10px] text-text/60">
                  <span>Vertical axis</span>
                  <select
                    value={phaseY}
                    onChange={(e) => {
                      const nextY = Number(e.target.value);
                      const nextX = nextY === phaseX ? phaseY : phaseX;
                      onUpdateItem({ phaseAxes: [nextX, nextY] });
                    }}
                    className="rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 font-mono text-[11px] text-text focus-visible:border-secondary focus-visible:outline-none"
                  >
                    {stateOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          ))}
      </div>

      {/* Initial conditions vector editor */}
      <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-medium text-text/65">
            Initial conditions ({item.initialConditions.length})
          </span>
          {onAddIC && (
            <button
              type="button"
              onClick={() => onAddIC(item.id)}
              className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10.5px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0"
            >
              + Add IC
            </button>
          )}
        </div>

        {item.initialConditions.length === 0 ? (
          <p className="text-[10.5px] text-text/55 leading-snug">
            Click + Add IC or use IC mode on the canvas to integrate a trajectory.
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {item.initialConditions.map((ic) => {
              const isSel =
                selectedIC?.itemId === item.id && selectedIC?.icId === ic.id;
              const res = results?.get(`${item.id}:${ic.id}`);
              const dir = ic.direction ?? item.solver.direction;
              const values = resizeHigherOrderValues(ic.values, effectiveOrder);
              const termText = res ? formatTerminationNote(res.termination) : null;
              const isWarning =
                res &&
                (res.termination === "singularity" ||
                  res.termination === "stiff" ||
                  res.termination === "maxSteps");

              const previewVec = values
                .slice(0, Math.min(3, values.length))
                .map((v) => Number(v.toFixed(2)))
                .join(", ");
              const previewText = `x₀=${ic.x0.toFixed(2)}, [${previewVec}${
                values.length > 3 ? ", …" : ""
              }]`;

              return (
                <div
                  key={ic.id}
                  className={`rounded-sm border px-2 py-1.5 transition-colors ${
                    isSel
                      ? "border-secondary/60 bg-secondary/4 dark:border-indigo-400/50 dark:bg-indigo-500/10"
                      : "border-text/12 dark:border-white/12"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <PlotColorSwatch
                        color={ic.color}
                        label={`Color for ${ic.label}`}
                        onChange={(color) =>
                          onUpdateIC?.(item.id, ic.id, { color })
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onSelectIC?.(
                            isSel ? null : { itemId: item.id, icId: ic.id },
                          )
                        }
                        className="flex min-w-0 items-center gap-1.5 text-left cursor-pointer"
                      >
                        <span className="text-[11.5px] font-semibold text-text/90">
                          {ic.label}
                        </span>
                        <span className="truncate font-mono text-[10px] tabular-nums text-text/55">
                          {previewText}
                        </span>
                      </button>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <PlotExpandButton
                        expanded={isSel}
                        onToggle={() =>
                          onSelectIC?.(
                            isSel ? null : { itemId: item.id, icId: ic.id },
                          )
                        }
                      />
                      <PlotVisibilityButton
                        visible={ic.visible}
                        label={`Toggle ${ic.label} visibility`}
                        onToggle={() =>
                          onUpdateIC?.(item.id, ic.id, { visible: !ic.visible })
                        }
                      />
                      <PlotRemoveButton
                        onClick={() => onRemoveIC?.(item.id, ic.id)}
                        label={`Remove ${ic.label}`}
                      />
                    </div>
                  </div>

                  {isSel && (
                    <div className="mt-2 pt-2 border-t border-text/10 dark:border-white/10 flex flex-col gap-2">
                      <PlotNumField
                        label="x₀"
                        value={Number(ic.x0.toFixed(4))}
                        step={0.1}
                        onChange={(x0) => onUpdateIC?.(item.id, ic.id, { x0 })}
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        {values.map((val, k) => (
                          <PlotNumField
                            key={k}
                            label={formatDerivativeIcLabel(k)}
                            value={Number(val.toFixed(4))}
                            step={0.1}
                            onChange={(nextVal) => {
                              const nextValues = values.slice();
                              nextValues[k] = nextVal;
                              onUpdateIC?.(item.id, ic.id, {
                                values: nextValues,
                              });
                            }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] text-text/65">
                          Direction
                        </span>
                        <PlotSegmented<OdeDirection>
                          size="xs"
                          fullWidth={false}
                          ariaLabel={`Direction for ${ic.label}`}
                          value={dir}
                          onChange={(direction) =>
                            onUpdateIC?.(item.id, ic.id, { direction })
                          }
                          options={[
                            { value: "forward", label: "Fwd" },
                            { value: "backward", label: "Bwd" },
                            { value: "both", label: "Both" },
                          ]}
                        />
                      </div>
                      {termText && (
                        <div
                          className={`flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums ${
                            isWarning
                              ? "text-amber-700 dark:text-amber-300"
                              : "text-text/55"
                          }`}
                        >
                          <span>{termText}</span>
                          {res && <span>{res.stepsTaken} steps</span>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Shared Solver Section */}
      <OdeSolverSection
        solver={item.solver}
        isScalar={true}
        onChange={(patch) =>
          onUpdateItem({ solver: { ...item.solver, ...patch } })
        }
      />
    </div>
  );
}
