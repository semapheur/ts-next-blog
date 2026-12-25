"use client";

import Slider from "lib/components/Slider";
import {
  DEFAULT_PARAM_CONFIG,
  formatParamValue,
  type ParameterConfig,
  type ParameterStoreController,
} from "lib/mathEditor/mathParameters";
import { useEffect, useRef, useState } from "react";

interface InlineParameterSlidersProps {
  paramNames: string[];
  params: ParameterStoreController;
  className?: string;
}

export default function InlineParameterSliders({
  paramNames,
  params,
  className = "",
}: InlineParameterSlidersProps) {
  const [editingName, setEditingName] = useState<string | null>(null);
  const [draftMin, setDraftMin] = useState("-5");
  const [draftMax, setDraftMax] = useState("5");
  const [draftStep, setDraftStep] = useState("0.1");
  const [draftError, setDraftError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close popover if active param is no longer in list
  useEffect(() => {
    if (editingName && !paramNames.includes(editingName)) {
      setEditingName(null);
    }
  }, [editingName, paramNames]);

  // Dismiss popover on click outside or Escape
  useEffect(() => {
    if (!editingName) return;
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setEditingName(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditingName(null);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [editingName]);

  if (paramNames.length === 0) return null;

  const openPopover = (name: string) => {
    const spec = params.getSpec(name);
    setDraftMin(String(spec.min));
    setDraftMax(String(spec.max));
    setDraftStep(String(spec.step));
    setDraftError(null);
    setEditingName(name);
  };

  const applyDraft = (name: string) => {
    const min = Number(draftMin);
    const max = Number(draftMax);
    const step = Number(draftStep);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
      setDraftError("Min must be less than max.");
      return;
    }
    if (!Number.isFinite(step) || step <= 0) {
      setDraftError("Step must be positive.");
      return;
    }
    const patch: Partial<ParameterConfig> = { min, max, step };
    params.setConfig(name, patch);
    setDraftError(null);
    setEditingName(null);
  };

  return (
    <div className={`flex flex-col gap-1.5 pt-0.5 ${className}`}>
      {paramNames.map((name) => {
        const spec = params.getSpec(name);
        const isEditing = editingName === name;

        return (
          <div key={name} className="relative flex flex-col gap-0.5">
            <div
              onClickCapture={(e) => {
                if (e.altKey) {
                  e.preventDefault();
                  e.stopPropagation();
                  openPopover(name);
                }
              }}
              title="Alt + Click to configure min, max, and step"
              className="flex flex-col gap-0.5 select-none"
            >
              <div className="flex items-center justify-between text-[10.5px] leading-tight">
                <button
                  type="button"
                  onClick={(e) => {
                    if (e.altKey) {
                      e.preventDefault();
                      openPopover(name);
                    }
                  }}
                  className="font-serif italic font-medium text-text/85 hover:text-secondary cursor-pointer"
                  title="Alt + Click to edit slider range"
                >
                  {name}
                </button>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] tabular-nums text-text/70">
                    {formatParamValue(spec.value, spec.step)}
                  </span>
                  <span className="font-mono text-[9.5px] tabular-nums text-text/40">
                    [{spec.min}, {spec.max}]
                  </span>
                </div>
              </div>
              <Slider
                min={spec.min}
                max={spec.max}
                step={spec.step}
                value={spec.value}
                defaultValue={Math.max(spec.min, Math.min(spec.max, DEFAULT_PARAM_CONFIG.value))}
                onValueChange={(nextVal) => params.setValue(name, nextVal)}
              />
            </div>

            {isEditing && (
              <div
                ref={popoverRef}
                role="dialog"
                aria-label={`Configure parameter ${name}`}
                className="z-40 mt-1 rounded-sm border border-text/20 dark:border-white/20 bg-primary p-2 shadow-md flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold text-text/85">
                    Slider <span className="font-serif italic">{name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      params.resetConfig(name);
                      setDraftMin(String(DEFAULT_PARAM_CONFIG.min));
                      setDraftMax(String(DEFAULT_PARAM_CONFIG.max));
                      setDraftStep(String(DEFAULT_PARAM_CONFIG.step));
                      setDraftError(null);
                    }}
                    className="text-[10px] text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[10px] text-text/70">
                  <label className="flex flex-col gap-0.5">
                    <span>Min</span>
                    <input
                      type="number"
                      step="any"
                      value={draftMin}
                      onChange={(e) => setDraftMin(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") applyDraft(name);
                      }}
                      className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 font-mono text-[11px] text-text focus-visible:border-secondary focus-visible:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span>Max</span>
                    <input
                      type="number"
                      step="any"
                      value={draftMax}
                      onChange={(e) => setDraftMax(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") applyDraft(name);
                      }}
                      className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 font-mono text-[11px] text-text focus-visible:border-secondary focus-visible:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span>Step</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={draftStep}
                      onChange={(e) => setDraftStep(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") applyDraft(name);
                      }}
                      className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 font-mono text-[11px] text-text focus-visible:border-secondary focus-visible:outline-none"
                    />
                  </label>
                </div>

                {draftError && (
                  <p className="text-[10px] text-red-600 dark:text-red-400">
                    {draftError}
                  </p>
                )}

                <div className="flex justify-end gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setEditingName(null)}
                    className="rounded-sm border border-text/15 px-2 py-0.5 text-[10.5px] text-text/75 hover:bg-text/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDraft(name)}
                    className="rounded-sm bg-secondary px-2 py-0.5 text-[10.5px] font-medium text-white hover:opacity-90 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
