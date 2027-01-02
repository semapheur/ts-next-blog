"use client";

import Slider from "lib/components/Slider";
import type { Pde3DItem, PdeSolutionField } from "lib/graphing/pdeTypes";

const SPEEDS = [0.25, 0.5, 1, 2, 4];

export interface PdePlaybackBarProps {
  item: Pde3DItem;
  solution?: PdeSolutionField;
  onUpdatePlayback: (patch: Partial<Pde3DItem["playback"]>) => void;
}

export default function PdePlaybackBar({
  item,
  solution,
  onUpdatePlayback,
}: PdePlaybackBarProps) {
  const snaps = solution?.snapshots ?? [];
  const tStart = snaps.length > 0 ? snaps[0].time : item.domain.tStart;
  const tEnd = snaps.length > 0 ? snaps[snaps.length - 1].time : item.domain.tEnd;
  const tSpan = Math.max(1e-6, tEnd - tStart);
  const currentTime = Math.max(tStart, Math.min(tEnd, item.playback.currentTime));

  const stepBy = (dir: -1 | 1) => {
    if (snaps.length >= 2) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < snaps.length; i++) {
        const d = Math.abs(snaps[i].time - currentTime);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const nextIdx = Math.max(0, Math.min(snaps.length - 1, bestIdx + dir));
      onUpdatePlayback({ playing: false, currentTime: snaps[nextIdx].time });
      return;
    }
    const step = tSpan / 40;
    onUpdatePlayback({
      playing: false,
      currentTime: Math.max(tStart, Math.min(tEnd, currentTime + dir * step)),
    });
  };

  return (
    <div
      className="pointer-events-auto flex items-center gap-2 rounded-lg border border-text/15 bg-background/90 px-3 py-1.5 text-[11px] text-text shadow-lg backdrop-blur-md"
      role="region"
      aria-label={`PDE time playback for ${item.name}`}
    >
      <span className="max-w-[110px] truncate font-semibold text-text/80">
        {item.name}
      </span>

      <div className="flex items-center gap-1">
        <button
          type="button"
          title="Restart (t₀)"
          onClick={() => onUpdatePlayback({ currentTime: tStart })}
          className="rounded px-1.5 py-0.5 hover:bg-text/10 cursor-pointer"
        >
          ⏮
        </button>
        <button
          type="button"
          title="Step back"
          onClick={() => stepBy(-1)}
          className="rounded px-1.5 py-0.5 hover:bg-text/10 cursor-pointer"
        >
          ◀
        </button>
        <button
          type="button"
          title={item.playback.playing ? "Pause" : "Play"}
          onClick={() => {
            if (!item.playback.playing && currentTime >= tEnd - 1e-6) {
              onUpdatePlayback({ playing: true, currentTime: tStart });
            } else {
              onUpdatePlayback({ playing: !item.playback.playing });
            }
          }}
          className="rounded bg-secondary px-2 py-0.5 font-semibold text-white hover:opacity-90 cursor-pointer"
        >
          {item.playback.playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          title="Step forward"
          onClick={() => stepBy(1)}
          className="rounded px-1.5 py-0.5 hover:bg-text/10 cursor-pointer"
        >
          ▶
        </button>
      </div>

      <div className="w-36 sm:w-48">
        <Slider
          value={currentTime}
          min={tStart}
          max={tEnd}
          step={Math.max(1e-4, tSpan / 200)}
          onValueChange={(t) => onUpdatePlayback({ currentTime: t })}
        />
      </div>

      <span className="w-24 text-right font-mono text-[10px] text-text/70 tabular-nums">
        t={currentTime.toFixed(2)}/{tEnd.toFixed(2)}
      </span>

      <select
        aria-label="Playback speed"
        value={item.playback.speed}
        onChange={(e) => onUpdatePlayback({ speed: Number(e.target.value) })}
        className="rounded border border-text/15 bg-background px-1 py-0.5 font-mono text-[10px] text-text"
      >
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}×
          </option>
        ))}
      </select>

      <label className="flex items-center gap-1 text-[10px] text-text/70 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={item.playback.loop}
          onChange={(e) => onUpdatePlayback({ loop: e.target.checked })}
          className="h-3 w-3 accent-secondary cursor-pointer"
        />
        Loop
      </label>
    </div>
  );
}
