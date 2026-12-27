"use client";

import { useState } from "react";
import {
  EQUILIBRIUM_COLORS,
  formatEigenvaluePair,
  formatTerminationNote,
  type EquilibriumAnalysis,
  type EquilibriumCategory,
  type OdeIntegrationResult,
} from "lib/graphing/odeEngine";
import type {
  OdeDirection,
  OdeInitialCondition,
  OdeSolverConfig,
  OdeSolverMethod,
} from "lib/graphing/types";
import {
  PlotColorSwatch,
  PlotExpandButton,
  PlotNumField,
  PlotRemoveButton,
  PlotSegmented,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

export function EquilibriumShapeIcon({
  category,
  size = 11,
}: {
  category: EquilibriumCategory;
  size?: number;
}) {
  const color = EQUILIBRIUM_COLORS[category];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      aria-hidden="true"
      className="shrink-0"
    >
      {category === "stable" && (
        <circle
          cx="6"
          cy="6"
          r="4.2"
          fill={color}
          stroke="currentColor"
          strokeWidth="0.6"
          strokeOpacity="0.2"
        />
      )}
      {category === "unstable" && (
        <circle
          cx="6"
          cy="6"
          r="4.1"
          fill="none"
          stroke={color}
          strokeWidth="2.1"
        />
      )}
      {category === "saddle" && (
        <polygon
          points="6,1.3 10.7,6 6,10.7 1.3,6"
          fill={color}
          fillOpacity="0.2"
          stroke={color}
          strokeWidth="1.8"
        />
      )}
      {category === "nonhyperbolic" && (
        <rect
          x="2.1"
          y="2.1"
          width="7.8"
          height="7.8"
          fill="none"
          stroke={color}
          strokeWidth="1.9"
        />
      )}
    </svg>
  );
}

export function OdeSolverSection({
  solver,
  isScalar,
  onChange,
}: {
  solver: OdeSolverConfig;
  isScalar: boolean;
  onChange: (patch: Partial<OdeSolverConfig>) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center justify-between gap-2 text-left cursor-pointer group"
      >
        <span className="text-[10.5px] font-medium text-text/65 group-hover:text-text/90">
          Solver
        </span>
        <span className="font-mono text-[10px] tabular-nums text-text/55">
          {solver.method === "rk45" ? "RK45" : "RK4"} · {solver.direction} ·{" "}
          {isScalar ? "Δx" : "T"}={solver.tMax} {open ? "▾" : "▸"}
        </span>
      </button>

      {open && (
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-text/65">Method</span>
            <PlotSegmented<OdeSolverMethod>
              size="xs"
              fullWidth={false}
              ariaLabel="ODE integration method"
              value={solver.method}
              onChange={(method) => onChange({ method })}
              options={[
                {
                  value: "rk45",
                  label: "RK45",
                  title: "Adaptive Dormand-Prince RK45 solver",
                },
                {
                  value: "rk4",
                  label: "RK4",
                  title: "Fixed-step classical 4th-order Runge-Kutta",
                },
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-text/65">Direction</span>
            <PlotSegmented<OdeDirection>
              size="xs"
              fullWidth={false}
              ariaLabel="Default integration direction"
              value={solver.direction}
              onChange={(direction) => onChange({ direction })}
              options={[
                { value: "forward", label: "Fwd" },
                { value: "backward", label: "Bwd" },
                { value: "both", label: "Both" },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <PlotNumField
              label={isScalar ? "Span Δx" : "Span T"}
              value={solver.tMax}
              step={1}
              min={0.2}
              max={500}
              onChange={(tMax) => onChange({ tMax })}
            />
            <PlotNumField
              label="Max steps"
              value={solver.maxSteps}
              step={100}
              min={50}
              max={20000}
              onChange={(maxSteps) =>
                onChange({ maxSteps: Math.round(maxSteps) })
              }
            />
          </div>

          {solver.method === "rk45" ? (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                <PlotNumField
                  label="rtol"
                  value={solver.rtol}
                  step={1e-5}
                  min={1e-10}
                  max={1e-1}
                  onChange={(rtol) => onChange({ rtol })}
                />
                <PlotNumField
                  label="atol"
                  value={solver.atol}
                  step={1e-7}
                  min={1e-12}
                  max={1e-1}
                  onChange={(atol) => onChange({ atol })}
                />
              </div>
              <PlotNumField
                label="Max step"
                value={solver.maxStep}
                step={0.05}
                min={0.001}
                max={5}
                onChange={(maxStep) => onChange({ maxStep })}
              />
            </>
          ) : (
            <PlotNumField
              label="Step size h"
              value={solver.fixedStep}
              step={0.01}
              min={0.0005}
              max={2}
              onChange={(fixedStep) => onChange({ fixedStep })}
            />
          )}
        </div>
      )}
    </div>
  );
}

export function OdeInitialConditionsSection({
  itemId,
  initialConditions,
  defaultDirection,
  coordLabels,
  results,
  selectedIC,
  onSelectIC,
  onAddIC,
  onUpdateIC,
  onRemoveIC,
}: {
  itemId: string;
  initialConditions: OdeInitialCondition[];
  defaultDirection: OdeDirection;
  coordLabels: [string, string];
  results?: Map<string, OdeIntegrationResult>;
  selectedIC?: { itemId: string; icId: string } | null;
  onSelectIC?: (target: { itemId: string; icId: string } | null) => void;
  onAddIC?: (itemId: string) => void;
  onUpdateIC?: (
    itemId: string,
    icId: string,
    patch: Partial<OdeInitialCondition>,
  ) => void;
  onRemoveIC?: (itemId: string, icId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium text-text/65">
          Initial conditions ({initialConditions.length})
        </span>
        {onAddIC && (
          <button
            type="button"
            onClick={() => onAddIC(itemId)}
            className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10.5px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0"
          >
            + Add IC
          </button>
        )}
      </div>

      {initialConditions.length === 0 ? (
        <p className="text-[10.5px] text-text/55 leading-snug">
          Use IC mode on the canvas or + Add IC to integrate a curve.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {initialConditions.map((ic) => {
            const isSel =
              selectedIC?.itemId === itemId && selectedIC?.icId === ic.id;
            const res = results?.get(`${itemId}:${ic.id}`);
            const dir = ic.direction ?? defaultDirection;
            const termText = res
              ? formatTerminationNote(res.termination)
              : null;
            const isWarning =
              res &&
              (res.termination === "singularity" ||
                res.termination === "stiff" ||
                res.termination === "maxSteps");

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
                        onUpdateIC?.(itemId, ic.id, { color })
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onSelectIC?.(isSel ? null : { itemId, icId: ic.id })
                      }
                      className="flex min-w-0 items-center gap-1.5 text-left cursor-pointer"
                    >
                      <span className="text-[11.5px] font-semibold text-text/90">
                        {ic.label}
                      </span>
                      <span className="truncate font-mono text-[10px] tabular-nums text-text/55">
                        ({ic.x.toFixed(2)}, {ic.y.toFixed(2)})
                      </span>
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <PlotExpandButton
                      expanded={isSel}
                      onToggle={() =>
                        onSelectIC?.(isSel ? null : { itemId, icId: ic.id })
                      }
                    />
                    <PlotVisibilityButton
                      visible={ic.visible}
                      label={`Toggle ${ic.label} visibility`}
                      onToggle={() =>
                        onUpdateIC?.(itemId, ic.id, { visible: !ic.visible })
                      }
                    />
                    <PlotRemoveButton
                      onClick={() => onRemoveIC?.(itemId, ic.id)}
                      label={`Remove ${ic.label}`}
                    />
                  </div>
                </div>

                {isSel && (
                  <div className="mt-2 pt-2 border-t border-text/10 dark:border-white/10 flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label={coordLabels[0]}
                        value={Number(ic.x.toFixed(4))}
                        step={0.1}
                        onChange={(x) => onUpdateIC?.(itemId, ic.id, { x })}
                      />
                      <PlotNumField
                        label={coordLabels[1]}
                        value={Number(ic.y.toFixed(4))}
                        step={0.1}
                        onChange={(y) => onUpdateIC?.(itemId, ic.id, { y })}
                      />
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
                          onUpdateIC?.(itemId, ic.id, { direction })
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
                        <span className="font-sans">{termText}</span>
                        <span>{res?.stepsTaken ?? 0} steps</span>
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
  );
}

function fmtEqNum(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return "—";
  const c = Math.abs(v) < 1e-9 ? 0 : v;
  const a = Math.abs(c);
  if (a >= 10000 || (a > 0 && a < 1e-4)) return c.toExponential(2);
  return c.toFixed(digits);
}

export function OdeEquilibriaSection({
  itemId,
  equilibria,
  selectedEquilibrium,
  onSelectEquilibrium,
}: {
  itemId: string;
  equilibria: EquilibriumAnalysis[];
  selectedEquilibrium?: { itemId: string; eqIndex: number } | null;
  onSelectEquilibrium?: (
    target: { itemId: string; eqIndex: number } | null,
  ) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
      <span className="text-[10.5px] font-medium text-text/65">
        Equilibria ({equilibria.length})
      </span>
      {equilibria.length === 0 ? (
        <p className="text-[10.5px] text-text/55 leading-snug">
          No isolated equilibria detected in the current view.
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          {equilibria.map((eq, idx) => {
            const isSel =
              selectedEquilibrium?.itemId === itemId &&
              selectedEquilibrium?.eqIndex === idx;
            return (
              <div
                key={`${eq.x.toFixed(3)}_${eq.y.toFixed(3)}_${idx}`}
                className={`rounded-sm border px-2 py-1 transition-colors ${
                  isSel
                    ? "border-secondary/60 bg-secondary/4 dark:border-indigo-400/50 dark:bg-indigo-500/10"
                    : "border-text/12 dark:border-white/12"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onSelectEquilibrium?.(
                      isSel ? null : { itemId, eqIndex: idx },
                    )
                  }
                  className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <EquilibriumShapeIcon category={eq.category} />
                    <span className="truncate text-[11px] font-medium text-text/90">
                      {eq.subtype}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-text/55">
                    ({fmtEqNum(eq.x, 2)}, {fmtEqNum(eq.y, 2)})
                  </span>
                </button>

                {isSel && (
                  <div className="mt-1.5 pt-1.5 border-t border-text/10 dark:border-white/10 space-y-1 text-[10.5px] font-mono tabular-nums">
                    <div className="flex justify-between gap-2">
                      <span className="text-text/55">λ</span>
                      <span className="text-text/95">
                        {formatEigenvaluePair(eq)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-text/55">tr(J) · det(J)</span>
                      <span>
                        {fmtEqNum(eq.trace, 3)} · {fmtEqNum(eq.det, 3)}
                      </span>
                    </div>
                    <div className="pt-0.5">
                      <span className="text-[10px] text-text/55">
                        Jacobian J
                      </span>
                      <div className="mt-0.5 grid grid-cols-2 gap-x-2 gap-y-0.5 rounded-sm bg-text/3 dark:bg-white/4 px-2 py-1 text-center">
                        <span>{fmtEqNum(eq.jacobian.j11, 3)}</span>
                        <span>{fmtEqNum(eq.jacobian.j12, 3)}</span>
                        <span>{fmtEqNum(eq.jacobian.j21, 3)}</span>
                        <span>{fmtEqNum(eq.jacobian.j22, 3)}</span>
                      </div>
                    </div>
                    <div className="flex justify-between gap-2 text-text/55">
                      <span>‖F‖ residual</span>
                      <span>{eq.residual.toExponential(1)}</span>
                    </div>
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
