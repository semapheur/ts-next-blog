"use client";

import Slider from "lib/components/Slider";
import {
  DISCRETE_STABILITY_COLORS,
  formatDiscreteLyapunovReadout,
  type BasinLegendEntry,
  type DiscreteLyapunovResult,
  type DiscreteOrbitResult,
  type DiscreteStabilityCategory,
  type PeriodicOrbitAnalysis,
} from "lib/graphing/discreteMapEngine";
import type { OdeInitialCondition } from "lib/graphing/types";
import {
  PlotColorSwatch,
  PlotExpandButton,
  PlotNumField,
  PlotRemoveButton,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

export function DiscreteStabilityIcon({
  category,
  size = 11,
}: {
  category: DiscreteStabilityCategory;
  size?: number;
}) {
  const color = DISCRETE_STABILITY_COLORS[category];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      aria-hidden="true"
      className="shrink-0"
    >
      {category === "sink" && (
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
      {category === "source" && (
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
          fillOpacity="0.22"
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

export function DiscreteMapAnimationBar({
  itemId,
  maxSteps,
  speed,
  animState,
  onTogglePlay,
  onStep,
  onReset,
  onScrub,
  onChangeSpeed,
}: {
  itemId: string;
  maxSteps: number;
  speed: number;
  animState?: { playing: boolean; step: number };
  onTogglePlay?: (itemId: string) => void;
  onStep?: (itemId: string) => void;
  onReset?: (itemId: string) => void;
  onScrub?: (itemId: string, step: number) => void;
  onChangeSpeed: (speed: number) => void;
}) {
  const playing = animState?.playing ?? false;
  const shown = animState ? Math.min(maxSteps, animState.step) : maxSteps;

  return (
    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium text-text/65">
          Iteration animation
        </span>
        <span className="font-mono text-[10px] tabular-nums text-text/65">
          n = {shown} / {maxSteps}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onTogglePlay?.(itemId)}
          className={`rounded-sm border px-2 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            playing
              ? "border-secondary/60 bg-secondary/10 text-secondary dark:border-indigo-400/60 dark:bg-indigo-500/20 dark:text-indigo-200"
              : "border-text/20 dark:border-white/20 text-text/85 hover:bg-text/5 dark:hover:bg-white/10"
          }`}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          onClick={() => onStep?.(itemId)}
          title="Advance by 1 iteration"
          className="rounded-sm border border-text/20 dark:border-white/20 px-2 py-1 text-[10.5px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
        >
          +1 Step
        </button>
        <button
          type="button"
          onClick={() => onReset?.(itemId)}
          title="Show full orbit"
          className="rounded-sm border border-text/20 dark:border-white/20 px-2 py-1 text-[10.5px] font-medium text-text/75 hover:bg-text/5 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Reset
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="flex flex-col gap-0.5 text-[10px] text-text/65">
          <span className="flex justify-between">
            <span>Revealed</span>
            <span className="font-mono tabular-nums">{shown}</span>
          </span>
          <Slider
            min={0}
            max={Math.max(1, maxSteps)}
            step={1}
            value={shown}
            defaultValue={maxSteps}
            onValueChange={(v) => onScrub?.(itemId, Math.round(v))}
          />
        </label>
        <label className="flex flex-col gap-0.5 text-[10px] text-text/65">
          <span className="flex justify-between">
            <span>Rate</span>
            <span className="font-mono tabular-nums">{Math.round(speed)}/s</span>
          </span>
          <Slider
            min={1}
            max={120}
            step={1}
            value={speed}
            defaultValue={24}
            onValueChange={onChangeSpeed}
          />
        </label>
      </div>
    </div>
  );
}

export function DiscreteMapInitialConditionsSection({
  itemId,
  initialConditions,
  orbits,
  lyapunovs,
  showLyapunov,
  selectedIC,
  onSelectIC,
  onAddIC,
  onUpdateIC,
  onRemoveIC,
}: {
  itemId: string;
  initialConditions: OdeInitialCondition[];
  orbits?: Map<string, DiscreteOrbitResult>;
  lyapunovs?: Map<string, DiscreteLyapunovResult>;
  showLyapunov: boolean;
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
          Use IC mode on the canvas or + Add IC to iterate an orbit.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {initialConditions.map((ic) => {
            const isSel =
              selectedIC?.itemId === itemId && selectedIC?.icId === ic.id;
            const orbit = orbits?.get(`${itemId}:${ic.id}`);
            const ly = lyapunovs?.get(`${itemId}:${ic.id}`);
            const isWarning =
              orbit &&
              (orbit.termination === "escaped" ||
                orbit.termination === "nonfinite");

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
                        onSelectIC?.(
                          isSel ? null : { itemId, icId: ic.id },
                        )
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

                {showLyapunov && ic.visible && ly && (
                  <div className="mt-1 font-mono text-[9.5px] tabular-nums text-text/70 truncate">
                    {formatDiscreteLyapunovReadout(ly)}
                  </div>
                )}

                {isSel && (
                  <div className="mt-2 pt-2 border-t border-text/10 dark:border-white/10 flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label="x₀"
                        value={Number(ic.x.toFixed(4))}
                        step={0.05}
                        onChange={(x) => onUpdateIC?.(itemId, ic.id, { x })}
                      />
                      <PlotNumField
                        label="y₀"
                        value={Number(ic.y.toFixed(4))}
                        step={0.05}
                        onChange={(y) => onUpdateIC?.(itemId, ic.id, { y })}
                      />
                    </div>
                    {orbit && (
                      <div
                        className={`flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums ${
                          isWarning
                            ? "text-amber-700 dark:text-amber-300"
                            : "text-text/60"
                        }`}
                      >
                        <span className="font-sans">
                          {orbit.termination === "escaped"
                            ? `Escaped at n=${orbit.escapedAtStep ?? orbit.stepsTaken}`
                            : orbit.termination === "nonfinite"
                              ? `Undefined at n=${orbit.escapedAtStep ?? orbit.stepsTaken}`
                              : "Bounded orbit"}
                        </span>
                        <span>{orbit.stepsTaken} steps</span>
                      </div>
                    )}
                    {showLyapunov && ly && ly.valid && (
                      <div className="rounded-sm bg-text/3 dark:bg-white/4 px-2 py-1 text-[10px] font-mono tabular-nums space-y-0.5">
                        <div className="flex justify-between gap-2">
                          <span className="text-text/55">λ₁ · λ₂</span>
                          <span className="text-text/90">
                            {ly.lambda1?.toFixed(4)} · {ly.lambda2?.toFixed(4)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-text/55">D_KY · regime</span>
                          <span className="text-text/90">
                            {ly.kaplanYorkeDim?.toFixed(3) ?? "—"} · {ly.regime}
                          </span>
                        </div>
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

function fmtNum(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return "—";
  const c = Math.abs(v) < 1e-9 ? 0 : v;
  const a = Math.abs(c);
  if (a >= 10000 || (a > 0 && a < 1e-4)) return c.toExponential(2);
  return c.toFixed(digits);
}

function fmtMultiplier(m: { re: number; im: number; abs: number }): string {
  if (Math.abs(m.im) > 1e-5) {
    return `${fmtNum(m.re, 3)} ± ${fmtNum(Math.abs(m.im), 3)}i (|μ|=${fmtNum(m.abs, 3)})`;
  }
  return `${fmtNum(m.re, 3)} (|μ|=${fmtNum(m.abs, 3)})`;
}

export function DiscreteMapPeriodicSection({
  itemId,
  periodic,
  selectedPeriodicOrbit,
  onSelectPeriodicOrbit,
}: {
  itemId: string;
  periodic: PeriodicOrbitAnalysis[];
  selectedPeriodicOrbit?: { itemId: string; orbitId: string } | null;
  onSelectPeriodicOrbit?: (
    target: { itemId: string; orbitId: string } | null,
  ) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
      <span className="text-[10.5px] font-medium text-text/65">
        Fixed &amp; periodic points ({periodic.length})
      </span>
      {periodic.length === 0 ? (
        <p className="text-[10.5px] text-text/55 leading-snug">
          No fixed or periodic orbits found in the current view.
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          {periodic.map((orbit) => {
            const isSel =
              selectedPeriodicOrbit?.itemId === itemId &&
              selectedPeriodicOrbit?.orbitId === orbit.id;
            return (
              <div
                key={orbit.id}
                className={`rounded-sm border px-2 py-1 transition-colors ${
                  isSel
                    ? "border-secondary/60 bg-secondary/4 dark:border-indigo-400/50 dark:bg-indigo-500/10"
                    : "border-text/12 dark:border-white/12"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onSelectPeriodicOrbit?.(
                      isSel ? null : { itemId, orbitId: orbit.id },
                    )
                  }
                  className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <DiscreteStabilityIcon category={orbit.category} />
                    <span className="truncate text-[11px] font-medium text-text/90">
                      {orbit.label} · p={orbit.period} · {orbit.subtype}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-text/55">
                    ({fmtNum(orbit.points[0].x, 2)}, {fmtNum(orbit.points[0].y, 2)})
                  </span>
                </button>

                {isSel && (
                  <div className="mt-1.5 pt-1.5 border-t border-text/10 dark:border-white/10 space-y-1 text-[10px] font-mono tabular-nums">
                    <div className="flex justify-between gap-2">
                      <span className="text-text/55">μ₁</span>
                      <span className="text-text/95">
                        {fmtMultiplier(orbit.multipliers[0])}
                      </span>
                    </div>
                    {Math.abs(orbit.multipliers[0].im) <= 1e-5 && (
                      <div className="flex justify-between gap-2">
                        <span className="text-text/55">μ₂</span>
                        <span className="text-text/95">
                          {fmtMultiplier(orbit.multipliers[1])}
                        </span>
                      </div>
                    )}
                    <div className="pt-0.5">
                      <span className="text-[9.5px] text-text/55">
                        Jacobian DF^{orbit.period}
                      </span>
                      <div className="mt-0.5 grid grid-cols-2 gap-x-2 gap-y-0.5 rounded-sm bg-text/3 dark:bg-white/4 px-2 py-1 text-center">
                        <span>{fmtNum(orbit.jacobian[0][0], 3)}</span>
                        <span>{fmtNum(orbit.jacobian[0][1], 3)}</span>
                        <span>{fmtNum(orbit.jacobian[1][0], 3)}</span>
                        <span>{fmtNum(orbit.jacobian[1][1], 3)}</span>
                      </div>
                    </div>
                    {orbit.points.length > 1 && (
                      <div className="pt-0.5 text-[9.5px] text-text/65 space-y-0.5">
                        <span className="text-text/50">Cycle coordinates</span>
                        {orbit.points.map((pt, idx) => (
                          <div key={idx} className="flex justify-between">
                            <span>k={idx}</span>
                            <span>
                              ({fmtNum(pt.x, 4)}, {fmtNum(pt.y, 4)})
                            </span>
                          </div>
                        ))}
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

export function DiscreteMapBasinLegend({
  entries,
  isObscured,
}: {
  entries: BasinLegendEntry[];
  isObscured: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 pl-5 pt-0.5">
      {isObscured && (
        <span className="text-[10px] text-amber-700 dark:text-amber-300">
          Another visible heatmap above this item takes priority.
        </span>
      )}
      {entries.length > 0 && (
        <div className="flex flex-col gap-0.5">
          {entries.map((e) => (
            <div
              key={e.key}
              className="flex items-center justify-between gap-2 text-[10px]"
            >
              <span className="flex items-center gap-1.5 min-w-0 text-text/75">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border border-black/15 dark:border-white/20"
                  style={{ backgroundColor: e.color }}
                />
                <span className="truncate">{e.label}</span>
              </span>
              <span className="font-mono tabular-nums text-text/55 shrink-0">
                {(e.fraction * 100).toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
