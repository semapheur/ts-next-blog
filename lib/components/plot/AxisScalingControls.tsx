"use client";

import {
  DEFAULT_AXIS_SCALE_CONFIG,
  validateAxisScaleConfig,
  type AxisScaleConfig,
  type AxisScaleMode,
  type AxisScaling2D,
  type AxisScaling3D,
} from "lib/graphing/axisScaling";
import { useState } from "react";
import { PlotNumField, PlotSegmented } from "./PlotUiPrimitives";

const MODE_OPTIONS: Array<{ value: AxisScaleMode; label: string }> = [
  { value: "linear", label: "Lin" },
  { value: "log", label: "Log" },
  { value: "symlog", label: "Symlog" },
  { value: "asinh", label: "Asinh" },
  { value: "power", label: "Pow" },
];

type BasePreset = "10" | "2" | "e" | "custom";

function detectBasePreset(base: number): BasePreset {
  if (Math.abs(base - 10) < 1e-6) return "10";
  if (Math.abs(base - 2) < 1e-6) return "2";
  if (Math.abs(base - Math.E) < 1e-4) return "e";
  return "custom";
}

function SingleAxisRow({
  axisLabel,
  accentClass,
  config,
  disabled,
  onChange,
}: {
  axisLabel: string;
  accentClass: string;
  config: AxisScaleConfig;
  disabled?: boolean;
  onChange: (next: AxisScaleConfig) => void;
}) {
  const [customMode, setCustomMode] = useState(
    () => detectBasePreset(config.base) === "custom",
  );
  const preset: BasePreset = customMode
    ? "custom"
    : detectBasePreset(config.base);
  const err = validateAxisScaleConfig(config);

  return (
    <div
      className={`flex flex-col gap-1.5 rounded border border-text/10 dark:border-white/10 bg-text/[0.02] p-1.5 ${
        disabled ? "opacity-50 pointer-events-none" : ""
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={`w-4 shrink-0 text-center font-mono text-[10.5px] font-bold ${accentClass}`}
        >
          {axisLabel}
        </span>
        <div className="min-w-0 flex-1">
          <PlotSegmented<AxisScaleMode>
            ariaLabel={`${axisLabel}-axis scaling mode`}
            size="xs"
            value={config.mode}
            options={MODE_OPTIONS}
            onChange={(mode) => onChange({ ...config, mode })}
          />
        </div>
      </div>

      {(config.mode === "log" || config.mode === "symlog") && (
        <div className="flex flex-col gap-1 pl-5">
          <div className="flex items-center gap-1.5">
            <span className="w-9 shrink-0 text-[10px] text-text/60">Base</span>
            <div className="min-w-0 flex-1">
              <PlotSegmented<BasePreset>
                ariaLabel={`${axisLabel}-axis log base`}
                size="xs"
                value={preset}
                options={[
                  { value: "10", label: "10" },
                  { value: "2", label: "2" },
                  { value: "e", label: "e" },
                  { value: "custom", label: "Custom" },
                ]}
                onChange={(next) => {
                  if (next === "custom") {
                    setCustomMode(true);
                    return;
                  }
                  setCustomMode(false);
                  const base =
                    next === "10" ? 10 : next === "2" ? 2 : Math.E;
                  onChange({ ...config, base });
                }}
              />
            </div>
          </div>
          {preset === "custom" && (
            <div className="w-28 pl-10">
              <PlotNumField
                label=""
                value={config.base}
                step={0.5}
                min={0.01}
                inline
                onChange={(base) => onChange({ ...config, base })}
              />
            </div>
          )}
        </div>
      )}

      {config.mode === "symlog" && (
        <div className="flex items-center gap-1.5 pl-5">
          <span className="w-16 shrink-0 text-[10px] text-text/60">
            Lin thresh
          </span>
          <div className="w-24">
            <PlotNumField
              label=""
              value={config.linthresh}
              step={0.25}
              min={1e-6}
              inline
              onChange={(linthresh) =>
                onChange({ ...config, linthresh: Math.max(1e-6, linthresh) })
              }
            />
          </div>
        </div>
      )}

      {config.mode === "asinh" && (
        <div className="flex items-center gap-1.5 pl-5">
          <span className="w-16 shrink-0 text-[10px] text-text/60">Scale</span>
          <div className="w-24">
            <PlotNumField
              label=""
              value={config.asinhScale}
              step={0.25}
              min={1e-6}
              inline
              onChange={(asinhScale) =>
                onChange({ ...config, asinhScale: Math.max(1e-6, asinhScale) })
              }
            />
          </div>
        </div>
      )}

      {config.mode === "power" && (
        <div className="flex flex-col gap-1 pl-5">
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-[10px] text-text/60">Exp p</span>
            <div className="w-20">
              <PlotNumField
                label=""
                value={config.exponent}
                step={0.1}
                min={0.05}
                max={12}
                inline
                onChange={(exponent) =>
                  onChange({
                    ...config,
                    exponent: Math.max(0.05, Math.min(12, exponent)),
                  })
                }
              />
            </div>
            <div className="flex items-center gap-0.5">
              {[0.5, 2, 3].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onChange({ ...config, exponent: p })}
                  className={`rounded border px-1 py-0.5 font-mono text-[9.5px] cursor-pointer ${
                    Math.abs(config.exponent - p) < 1e-4
                      ? "border-secondary/60 bg-secondary/15 text-secondary"
                      : "border-text/15 text-text/65 hover:bg-text/5"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {err && (
        <div className="pl-5 text-[10px] text-rose-600 dark:text-rose-400">
          {err}
        </div>
      )}
    </div>
  );
}

export interface AxisScalingControls2DProps {
  scaling: AxisScaling2D;
  disabled?: boolean;
  disabledReason?: string;
  notice?: string | null;
  onChange: (next: AxisScaling2D) => void;
}

export function AxisScalingControls2D({
  scaling,
  disabled = false,
  disabledReason = "Available in Cartesian mode.",
  notice,
  onChange,
}: AxisScalingControls2DProps) {
  const isNonlinear =
    scaling.x.mode !== "linear" || scaling.y.mode !== "linear";

  return (
    <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-text/75">
          Axis scaling
        </span>
        {isNonlinear && !disabled && (
          <button
            type="button"
            onClick={() =>
              onChange({
                x: { ...DEFAULT_AXIS_SCALE_CONFIG },
                y: { ...DEFAULT_AXIS_SCALE_CONFIG },
                jacobianVectors: scaling.jacobianVectors,
              })
            }
            className="text-[10px] text-secondary hover:underline cursor-pointer"
          >
            Reset linear
          </button>
        )}
      </div>

      {disabled ? (
        <p className="text-[10.5px] text-text/50">{disabledReason}</p>
      ) : (
        <>
          <SingleAxisRow
            axisLabel="X"
            accentClass="text-rose-600 dark:text-rose-400"
            config={scaling.x}
            onChange={(x) => onChange({ ...scaling, x })}
          />
          <SingleAxisRow
            axisLabel="Y"
            accentClass="text-emerald-600 dark:text-emerald-400"
            config={scaling.y}
            onChange={(y) => onChange({ ...scaling, y })}
          />
          {isNonlinear && (
            <label className="flex cursor-pointer items-center gap-1.5 pt-0.5 text-[10.5px] text-text/75 select-none">
              <input
                type="checkbox"
                checked={scaling.jacobianVectors}
                onChange={(e) =>
                  onChange({ ...scaling, jacobianVectors: e.target.checked })
                }
                className="h-3.5 w-3.5 accent-secondary cursor-pointer"
              />
              <span>Jacobian-aligned vectors &amp; tangents</span>
            </label>
          )}
          {notice && (
            <div className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[10px] text-sky-800 dark:text-sky-200 leading-snug">
              {notice}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export interface AxisScalingControls3DProps {
  scaling: AxisScaling3D;
  disabled?: boolean;
  disabledReason?: string;
  notice?: string | null;
  onChange: (next: AxisScaling3D) => void;
}

export function AxisScalingControls3D({
  scaling,
  disabled = false,
  disabledReason = "Available in Cartesian mode.",
  notice,
  onChange,
}: AxisScalingControls3DProps) {
  const isNonlinear =
    scaling.x.mode !== "linear" ||
    scaling.y.mode !== "linear" ||
    scaling.z.mode !== "linear";

  return (
    <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-text/75">
          Axis scaling
        </span>
        {isNonlinear && !disabled && (
          <button
            type="button"
            onClick={() =>
              onChange({
                x: { ...DEFAULT_AXIS_SCALE_CONFIG },
                y: { ...DEFAULT_AXIS_SCALE_CONFIG },
                z: { ...DEFAULT_AXIS_SCALE_CONFIG },
                jacobianVectors: scaling.jacobianVectors,
              })
            }
            className="text-[10px] text-secondary hover:underline cursor-pointer"
          >
            Reset linear
          </button>
        )}
      </div>

      {disabled ? (
        <p className="text-[10.5px] text-text/50">{disabledReason}</p>
      ) : (
        <>
          <SingleAxisRow
            axisLabel="X"
            accentClass="text-rose-600 dark:text-rose-400"
            config={scaling.x}
            onChange={(x) => onChange({ ...scaling, x })}
          />
          <SingleAxisRow
            axisLabel="Y"
            accentClass="text-emerald-600 dark:text-emerald-400"
            config={scaling.y}
            onChange={(y) => onChange({ ...scaling, y })}
          />
          <SingleAxisRow
            axisLabel="Z"
            accentClass="text-blue-600 dark:text-blue-400"
            config={scaling.z}
            onChange={(z) => onChange({ ...scaling, z })}
          />
          {isNonlinear && (
            <label className="flex cursor-pointer items-center gap-1.5 pt-0.5 text-[10.5px] text-text/75 select-none">
              <input
                type="checkbox"
                checked={scaling.jacobianVectors}
                onChange={(e) =>
                  onChange({ ...scaling, jacobianVectors: e.target.checked })
                }
                className="h-3.5 w-3.5 accent-secondary cursor-pointer"
              />
              <span>Jacobian-aligned vectors &amp; tangents</span>
            </label>
          )}
          {notice && (
            <div className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[10px] text-sky-800 dark:text-sky-200 leading-snug">
              {notice}
            </div>
          )}
        </>
      )}
    </div>
  );
}
