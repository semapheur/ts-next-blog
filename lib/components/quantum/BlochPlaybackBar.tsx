"use client";

import Slider from "lib/components/Slider";
import {
  PlotSegmented,
  PlotSelect,
} from "lib/components/plot/PlotUiPrimitives";
import type {
  PlaybackCursorSnapshot,
  SequenceEvaluation,
} from "lib/quantum/blochMath";

const SPEEDS = [0.25, 0.5, 1, 2, 4];

export interface BlochPlaybackBarProps {
  evaluation: SequenceEvaluation;
  cursorSnapshot: PlaybackCursorSnapshot;
  playing: boolean;
  speed: number;
  loop: boolean;
  angleUnit: "rad" | "deg";
  onTogglePlay: () => void;
  onReset: () => void;
  onStepBackward: () => void;
  onStepForward: () => void;
  onScrub: (cursor: number) => void;
  onSpeedChange: (speed: number) => void;
  onLoopChange: (loop: boolean) => void;
  onAngleUnitChange: (unit: "rad" | "deg") => void;
}

export default function BlochPlaybackBar({
  evaluation,
  cursorSnapshot,
  playing,
  speed,
  loop,
  angleUnit,
  onTogglePlay,
  onReset,
  onStepBackward,
  onStepForward,
  onScrub,
  onSpeedChange,
  onLoopChange,
  onAngleUnitChange,
}: BlochPlaybackBarProps) {
  const totalSteps = evaluation.activeSteps.length;
  const cursor = cursorSnapshot.cursor;
  const disabled = totalSteps === 0;

  const statusText =
    totalSteps === 0
      ? "0 / 0 · |ψ₀⟩"
      : cursor <= 0
        ? `0 / ${totalSteps} · |ψ₀⟩`
        : cursor >= totalSteps
          ? `${totalSteps} / ${totalSteps} · Final`
          : `Step ${Math.floor(cursor) + 1}/${totalSteps} (${Math.round(cursorSnapshot.localFraction * 100)}%)`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-text/15 dark:border-white/15 bg-primary px-3 py-1.5 text-xs text-text">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onReset}
          disabled={disabled && cursor === 0}
          title="Reset to initial state |ψ₀⟩"
          aria-label="Reset playback to initial state"
          className="rounded-sm border border-text/15 dark:border-white/15 px-2 py-1 text-[11px] font-medium text-text/80 hover:bg-text/8 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={onStepBackward}
          disabled={disabled || cursor <= 0}
          title="Step backward one gate"
          aria-label="Step backward"
          className="rounded-sm border border-text/15 dark:border-white/15 px-2 py-1 text-[11px] font-mono text-text/80 hover:bg-text/8 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors"
        >
          ◀|
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={disabled}
          title={playing ? "Pause sequence playback" : "Play sequence playback"}
          className="min-w-[60px] rounded-sm bg-secondary px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-opacity"
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          onClick={onStepForward}
          disabled={disabled || cursor >= totalSteps}
          title="Step forward one gate"
          aria-label="Step forward"
          className="rounded-sm border border-text/15 dark:border-white/15 px-2 py-1 text-[11px] font-mono text-text/80 hover:bg-text/8 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors"
        >
          |▶
        </button>
      </div>

      <div className="flex min-w-[160px] flex-1 items-center gap-2.5 max-w-md">
        <div className="min-w-0 flex-1">
          <Slider
            value={cursor}
            min={0}
            max={Math.max(1, totalSteps)}
            step={0.01}
            disabled={disabled}
            onValueChange={onScrub}
          />
        </div>
        <span className="shrink-0 font-mono text-[10.5px] text-text/70 tabular-nums whitespace-nowrap">
          {statusText}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <PlotSelect
          ariaLabel="Playback speed"
          value={String(speed)}
          size="xs"
          mono
          className="shrink-0"
          options={SPEEDS.map((s) => ({
            value: String(s),
            label: `${s}×`,
          }))}
          onChange={(val) => onSpeedChange(Number(val))}
        />

        <label className="flex items-center gap-1 text-[11px] text-text/75 cursor-pointer select-none whitespace-nowrap">
          <input
            type="checkbox"
            checked={loop}
            onChange={(e) => onLoopChange(e.target.checked)}
            className="h-3.5 w-3.5 accent-secondary cursor-pointer"
          />
          <span>Loop</span>
        </label>

        <PlotSegmented<"rad" | "deg">
          ariaLabel="Angle display unit"
          value={angleUnit}
          size="xs"
          fullWidth={false}
          options={[
            { value: "rad", label: "rad" },
            { value: "deg", label: "deg" },
          ]}
          onChange={onAngleUnitChange}
        />
      </div>
    </div>
  );
}
