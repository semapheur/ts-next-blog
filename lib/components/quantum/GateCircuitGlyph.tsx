"use client";

import { useState } from "react";
import Slider from "lib/components/Slider";
import { PlotNumField } from "lib/components/plot/PlotUiPrimitives";
import {
  formatAngleValue,
  GATE_DEFINITION_MAP,
  PI_FRACTION_PRESETS,
  type GateKind,
  type GateParamField,
  type GateParams,
} from "lib/quantum/blochMath";

export function GateCircuitGlyph({
  kind,
  compact = false,
}: {
  kind: GateKind;
  compact?: boolean;
}) {
  const def = GATE_DEFINITION_MAP[kind];
  const [imgFailed, setImgFailed] = useState(false);

  if (def.svgPath && !imgFailed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center ${
          compact ? "h-4 min-w-[30px]" : "h-5 min-w-[38px]"
        }`}
      >
        {/* Static circuit SVGs use black strokes from dvisvgm; invert in dark theme */}
        <img
          src={def.svgPath}
          alt={`${def.name} circuit symbol`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${compact ? "h-3.5" : "h-4.5"} w-auto max-w-[44px] object-contain dark:invert select-none`}
        />
      </span>
    );
  }

  const label = def.shortLabel;
  const w = label.length >= 4 ? 46 : label.length >= 3 ? 40 : 34;

  return (
    <svg
      aria-label={`${def.name} circuit symbol`}
      viewBox={`0 0 ${w} 20`}
      className={`${compact ? "h-4" : "h-5"} w-auto shrink-0 text-text select-none`}
      fill="none"
    >
      <line
        x1="1"
        y1="10"
        x2="7"
        y2="10"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <line
        x1={w - 7}
        y1="10"
        x2={w - 1}
        y2="10"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <rect
        x="7"
        y="2"
        width={w - 14}
        height="16"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.2"
        fill="rgb(var(--color-primary))"
      />
      <text
        x={w / 2}
        y="10.5"
        textAnchor="middle"
        dominantBaseline="central"
        fill="currentColor"
        fontSize={label.length >= 4 ? "7.5" : "8.5"}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        fontWeight="600"
      >
        {label}
      </text>
    </svg>
  );
}

export function GateParamEditor({
  fields,
  params,
  angleUnit,
  onChange,
}: {
  fields: GateParamField[];
  params: GateParams;
  angleUnit: "rad" | "deg";
  onChange: (patch: Partial<GateParams>) => void;
}) {
  if (fields.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      {fields.map((field) => {
        const rawVal = params[field.key];

        if (field.kind === "angle") {
          const isDeg = angleUnit === "deg";
          const displayVal = isDeg ? (rawVal * 180) / Math.PI : rawVal;
          const min = isDeg ? -360 : -2 * Math.PI;
          const max = isDeg ? 360 : 2 * Math.PI;
          const step = isDeg ? 5 : Math.PI / 24;

          return (
            <div key={field.key} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="text-text/75">
                  {field.label}{" "}
                  <span className="font-mono text-text/55">({field.symbol})</span>
                </span>
                <span className="font-mono text-[10.5px] text-text/70 tabular-nums">
                  {formatAngleValue(rawVal, angleUnit, 3)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Slider
                    value={Math.max(min, Math.min(max, displayVal))}
                    min={min}
                    max={max}
                    step={step}
                    onValueChange={(next) =>
                      onChange({
                        [field.key]: isDeg ? (next * Math.PI) / 180 : next,
                      })
                    }
                  />
                </div>
                <div className="w-20 shrink-0">
                  <PlotNumField
                    label=""
                    value={Number(displayVal.toFixed(4))}
                    step={isDeg ? 15 : 0.1}
                    onChange={(next) =>
                      onChange({
                        [field.key]: isDeg ? (next * Math.PI) / 180 : next,
                      })
                    }
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {PI_FRACTION_PRESETS.map((preset) => {
                  const active = Math.abs(rawVal - preset.value) < 1e-4;
                  const presetText =
                    isDeg && preset.value !== 0
                      ? `${Math.round((preset.value * 180) / Math.PI)}°`
                      : preset.label;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onChange({ [field.key]: preset.value })}
                      className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? "border-secondary bg-secondary/15 text-secondary font-semibold"
                          : "border-text/15 dark:border-white/15 text-text/65 hover:border-text/30 hover:text-text"
                      }`}
                    >
                      {presetText}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        }

        if (field.kind === "int") {
          const min = field.min ?? 0;
          const max = field.max ?? 10;
          return (
            <div key={field.key} className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-text/75">
                {field.label}{" "}
                <span className="font-mono text-text/55">({field.symbol})</span>
              </span>
              <div className="flex items-center gap-1.5">
                <div className="w-28">
                  <Slider
                    value={Math.round(rawVal)}
                    min={min}
                    max={max}
                    step={1}
                    onValueChange={(next) =>
                      onChange({ [field.key]: Math.round(next) })
                    }
                  />
                </div>
                <span className="w-8 text-right font-mono text-[11px] tabular-nums text-text">
                  {Math.round(rawVal)}
                </span>
              </div>
            </div>
          );
        }

        const min = field.min ?? -4;
        const max = field.max ?? 4;
        const step = field.step ?? 0.1;
        return (
          <div key={field.key} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 text-[10.5px]">
              <span className="text-text/75">
                {field.label}{" "}
                <span className="font-mono text-text/55">({field.symbol})</span>
              </span>
              <span className="font-mono text-[10.5px] tabular-nums text-text/70">
                {rawVal.toFixed(3)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <Slider
                  value={Math.max(min, Math.min(max, rawVal))}
                  min={min}
                  max={max}
                  step={step}
                  onValueChange={(next) => onChange({ [field.key]: next })}
                />
              </div>
              <div className="w-20 shrink-0">
                <PlotNumField
                  label=""
                  value={Number(rawVal.toFixed(3))}
                  step={step}
                  onChange={(next) => onChange({ [field.key]: next })}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
