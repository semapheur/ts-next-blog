"use client";

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type {
  BasinSliceResult3D,
  BifurcationSweepResult3D,
  FtleSliceResult3D,
  LyapunovResult3D,
  PoincareCrossing3D,
} from "lib/graphing/plot3dDynamicsEngine";
import {
  BASIN_DIVERGENT_HEX,
  BASIN_PALETTE_HEX,
  BASIN_UNCLASSIFIED_HEX,
} from "lib/graphing/plot3dDynamicsEngine";
import type { Dynamics3DTrayView } from "lib/components/plot/Plot3DDynamicalSystemControls";
import type { Vec3 } from "lib/graphing/plot3dTypes";

function viridisColor(tRaw: number): string {
  const t = Math.max(0, Math.min(1, tRaw));
  const r = Math.round(255 * Math.min(1, Math.max(0, -0.35 + 1.9 * t * t)));
  const g = Math.round(255 * Math.min(1, Math.max(0, 0.1 + 0.85 * Math.sin(t * Math.PI * 0.92))));
  const b = Math.round(255 * Math.min(1, Math.max(0, 0.35 + 0.65 * Math.cos(t * Math.PI * 0.72))));
  return `rgb(${r},${g},${b})`;
}

export interface Plot3DDynamicsTrayProps {
  open: boolean;
  onClose: () => void;
  view: Dynamics3DTrayView;
  onChangeView: (view: Dynamics3DTrayView) => void;
  sliceKind: "basin" | "ftle";
  onChangeSliceKind: (kind: "basin" | "ftle") => void;
  itemName: string;
  poincareCrossings: PoincareCrossing3D[];
  onSelectPoincareWorld?: (world: Vec3 | null) => void;
  bifurcation?: BifurcationSweepResult3D;
  onJumpParameter?: (paramName: string, value: number) => void;
  lyapunov?: LyapunovResult3D;
  basinSlice?: BasinSliceResult3D;
  ftleSlice?: FtleSliceResult3D;
}

export function Plot3DDynamicsTray({
  open,
  onClose,
  view,
  onChangeView,
  sliceKind,
  onChangeSliceKind,
  itemName,
  poincareCrossings,
  onSelectPoincareWorld,
  bifurcation,
  onJumpParameter,
  lyapunov,
  basinSlice,
  ftleSlice,
}: Plot3DDynamicsTrayProps) {
  const [height, setHeight] = useState(215);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const dragRef = useRef<{ startY: number; startH: number } | null>(null);

  if (!open) return null;

  const onResizeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startH: height };
  };
  const onResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    setHeight(Math.max(150, Math.min(440, dragRef.current.startH + dy)));
  };
  const onResizeUp = () => {
    dragRef.current = null;
  };

  return (
    <section
      aria-label="3D dynamical analysis 2D tray"
      style={{ height }}
      className="relative flex shrink-0 flex-col border-t border-text/15 dark:border-white/15 bg-primary text-text z-20"
    >
      {/* Top resize handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize analysis tray"
        onPointerDown={onResizeDown}
        onPointerMove={onResizeMove}
        onPointerUp={onResizeUp}
        onPointerCancel={onResizeUp}
        className="h-1.5 w-full cursor-row-resize hover:bg-secondary/25 transition-colors shrink-0"
      />

      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 border-b border-text/10 dark:border-white/10 px-3 pb-1 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="truncate text-[11px] font-semibold text-text/85">
            {itemName}
          </span>
          <div role="tablist" className="flex items-center gap-0.5">
            {(
              [
                { id: "poincare", label: "Poincaré Map" },
                { id: "bifurcation", label: "Bifurcation" },
                { id: "lyapunov", label: "Lyapunov" },
                { id: "slice", label: "2D Slice" },
              ] as Array<{ id: Dynamics3DTrayView; label: string }>
            ).map((tab) => {
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setHoverInfo(null);
                    onChangeView(tab.id);
                  }}
                  className={`border-b-2 px-2 py-0.5 text-[11px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    active
                      ? "border-secondary text-text"
                      : "border-transparent text-text/55 hover:text-text/85"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          {view === "slice" && (
            <div className="flex items-center gap-1 border-l border-text/12 dark:border-white/12 pl-2">
              <button
                type="button"
                onClick={() => onChangeSliceKind("basin")}
                className={`px-1.5 py-0.5 text-[10.5px] cursor-pointer rounded-sm ${
                  sliceKind === "basin"
                    ? "bg-secondary/15 text-text font-medium"
                    : "text-text/55 hover:text-text/85"
                }`}
              >
                Basin
              </button>
              <button
                type="button"
                onClick={() => onChangeSliceKind("ftle")}
                className={`px-1.5 py-0.5 text-[10.5px] cursor-pointer rounded-sm ${
                  sliceKind === "ftle"
                    ? "bg-secondary/15 text-text font-medium"
                    : "text-text/55 hover:text-text/85"
                }`}
              >
                FTLE
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {hoverInfo && (
            <span className="font-mono text-[10.5px] tabular-nums text-text/75">
              {hoverInfo}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close analysis tray"
            className="rounded-sm px-1.5 py-0.5 text-[11px] text-text/55 hover:bg-text/10 hover:text-text cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Content area */}
      <div className="flex-1 min-h-0 w-full overflow-hidden px-3 py-1.5">
        {view === "poincare" && (
          <PoincareMapChart
            crossings={poincareCrossings}
            onHover={setHoverInfo}
            onSelectWorld={onSelectPoincareWorld}
          />
        )}
        {view === "bifurcation" && (
          <BifurcationChart
            data={bifurcation}
            onHover={setHoverInfo}
            onJumpParameter={onJumpParameter}
          />
        )}
        {view === "lyapunov" && (
          <LyapunovConvergenceChart data={lyapunov} onHover={setHoverInfo} />
        )}
        {view === "slice" && sliceKind === "basin" && (
          <BasinSliceChart data={basinSlice} onHover={setHoverInfo} />
        )}
        {view === "slice" && sliceKind === "ftle" && (
          <FtleSliceChart data={ftleSlice} onHover={setHoverInfo} />
        )}
      </div>
    </section>
  );
}

function PoincareMapChart({
  crossings,
  onHover,
  onSelectWorld,
}: {
  crossings: PoincareCrossing3D[];
  onHover: (s: string | null) => void;
  onSelectWorld?: (w: Vec3 | null) => void;
}) {
  if (crossings.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-[11.5px] text-text/50">
        No Poincaré plane crossings recorded yet. Enable the section plane and ensure trajectories intersect it.
      </div>
    );
  }
  const uVals = crossings.map((c) => c.u);
  const vVals = crossings.map((c) => c.v);
  const uMin = Math.min(...uVals, -1);
  const uMax = Math.max(...uVals, 1);
  const vMin = Math.min(...vVals, -1);
  const vMax = Math.max(...vVals, 1);
  const uPad = Math.max(0.2, (uMax - uMin) * 0.12);
  const vPad = Math.max(0.2, (vMax - vMin) * 0.12);
  const x0 = uMin - uPad, x1 = uMax + uPad;
  const y0 = vMin - vPad, y1 = vMax + vPad;

  const W = 720, H = 160, padL = 44, padR = 16, padT = 10, padB = 24;
  const sx = (u: number) => padL + ((u - x0) / Math.max(1e-6, x1 - x0)) * (W - padL - padR);
  const sy = (v: number) => padT + (1 - (v - y0) / Math.max(1e-6, y1 - y0)) * (H - padT - padB);

  return (
    <div className="flex h-full w-full items-center gap-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" preserveAspectRatio="none">
        <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke="currentColor" strokeOpacity="0.22" />
        <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="currentColor" strokeOpacity="0.22" />
        {x0 < 0 && x1 > 0 && (
          <line x1={sx(0)} y1={padT} x2={sx(0)} y2={H - padB} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 3" />
        )}
        {y0 < 0 && y1 > 0 && (
          <line x1={padL} y1={sy(0)} x2={W - padR} y2={sy(0)} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 3" />
        )}
        {crossings.map((c, i) => (
          <circle
            key={`${c.icId}-${i}`}
            cx={sx(c.u)}
            cy={sy(c.v)}
            r={3.2}
            fill={c.color}
            fillOpacity={0.85}
            className="cursor-pointer"
            onPointerEnter={() => {
              onHover(`${c.icLabel}: u=${c.u.toFixed(3)}, v=${c.v.toFixed(3)}, t=${c.t.toFixed(2)}`);
              onSelectWorld?.(c.world);
            }}
            onPointerLeave={() => {
              onHover(null);
              onSelectWorld?.(null);
            }}
          />
        ))}
        <text x={padL - 6} y={padT + 8} textAnchor="end" fontSize="9" fill="currentColor" fillOpacity="0.55">
          {y1.toFixed(1)}
        </text>
        <text x={padL - 6} y={H - padB} textAnchor="end" fontSize="9" fill="currentColor" fillOpacity="0.55">
          {y0.toFixed(1)}
        </text>
        <text x={W / 2} y={H - 5} textAnchor="middle" fontSize="9.5" fill="currentColor" fillOpacity="0.65">
          u (section plane) — {crossings.length} crossings
        </text>
      </svg>
    </div>
  );
}

function BifurcationChart({
  data,
  onHover,
  onJumpParameter,
}: {
  data?: BifurcationSweepResult3D;
  onHover: (s: string | null) => void;
  onJumpParameter?: (paramName: string, value: number) => void;
}) {
  if (!data || (data.samples.length === 0 && data.eqBranches.length === 0)) {
    return (
      <div className="flex h-full items-center justify-center text-[11.5px] text-text/50">
        No bifurcation sweep data yet. Configure a parameter range in the Bifurcation tab and click Run sweep.
      </div>
    );
  }
  const allY = [
    ...data.samples.map((s) => s.value),
    ...data.eqBranches.map((e) => e.value),
  ];
  const yMin = Math.min(...allY, -1);
  const yMax = Math.max(...allY, 1);
  const pMin = data.paramMin;
  const pMax = Math.max(pMin + 1e-6, data.paramMax);
  const hasLle = data.lyapunovCurve.length > 0;
  const W = 760;
  const H = 160;
  const padL = 44, padR = 14, padT = 8, padB = 22;
  const splitY = hasLle ? 104 : H - padB;
  const sx = (p: number) => padL + ((p - pMin) / (pMax - pMin)) * (W - padL - padR);
  const sy = (y: number) => padT + (1 - (y - yMin) / Math.max(1e-6, yMax - yMin)) * (splitY - padT - 4);

  let lleMin = -0.5, lleMax = 0.5;
  if (hasLle) {
    lleMin = Math.min(-0.1, ...data.lyapunovCurve.map((l) => l.lle));
    lleMax = Math.max(0.1, ...data.lyapunovCurve.map((l) => l.lle));
  }
  const syL = (l: number) =>
    splitY + 10 + (1 - (l - lleMin) / Math.max(1e-6, lleMax - lleMin)) * (H - padB - splitY - 12);

  return (
    <div className="flex h-full w-full flex-col">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-full w-full cursor-crosshair"
        onClick={(e) => {
          if (!onJumpParameter) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const frac = Math.max(0, Math.min(1, (px - padL) / (W - padL - padR)));
          onJumpParameter(data.parameterName, pMin + frac * (pMax - pMin));
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const frac = Math.max(0, Math.min(1, (px - padL) / (W - padL - padR)));
          const p = pMin + frac * (pMax - pMin);
          onHover(`${data.parameterName} = ${p.toFixed(3)} · click to apply`);
        }}
        onPointerLeave={() => onHover(null)}
      >
        <line x1={padL} y1={padT} x2={padL} y2={splitY} stroke="currentColor" strokeOpacity="0.22" />
        <line x1={padL} y1={splitY} x2={W - padR} y2={splitY} stroke="currentColor" strokeOpacity="0.22" />
        {/* Equilibrium branches */}
        {data.eqBranches.map((pt, i) => (
          <circle
            key={`eq-${i}`}
            cx={sx(pt.param)}
            cy={sy(pt.value)}
            r={pt.category === "stable" ? 2.1 : 1.7}
            fill={pt.category === "stable" ? "#059669" : "none"}
            stroke={pt.category === "stable" ? "#059669" : "#ea580c"}
            strokeWidth={0.9}
          />
        ))}
        {/* Observable samples */}
        {data.samples.map((s, i) => (
          <circle key={`s-${i}`} cx={sx(s.param)} cy={sy(s.value)} r={1.6} fill="#2563eb" fillOpacity={0.7} />
        ))}
        {/* Optional Lyapunov curve */}
        {hasLle && (
          <>
            <line
              x1={padL}
              y1={syL(0)}
              x2={W - padR}
              y2={syL(0)}
              stroke="currentColor"
              strokeOpacity="0.3"
              strokeDasharray="3 3"
            />
            <polyline
              fill="none"
              stroke="#7c3aed"
              strokeWidth={1.4}
              points={data.lyapunovCurve.map((l) => `${sx(l.param).toFixed(1)},${syL(l.lle).toFixed(1)}`).join(" ")}
            />
            <text x={padL - 5} y={syL(0) + 3} textAnchor="end" fontSize="8.5" fill="currentColor" fillOpacity="0.5">
              λ=0
            </text>
          </>
        )}
        <text x={W / 2} y={H - 4} textAnchor="middle" fontSize="9" fill="currentColor" fillOpacity="0.6">
          {data.parameterName} ∈ [{pMin.toFixed(2)}, {pMax.toFixed(2)}] · {data.note}
        </text>
      </svg>
    </div>
  );
}

function LyapunovConvergenceChart({
  data,
  onHover,
}: {
  data?: LyapunovResult3D;
  onHover: (s: string | null) => void;
}) {
  if (!data || data.series.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-[11.5px] text-text/50">
        No Lyapunov estimate computed yet. Open the Lyapunov tab and click Compute.
      </div>
    );
  }
  const hasFull = data.series.some((s) => s.l2 !== undefined);
  const allVals = data.series.flatMap((s) =>
    hasFull ? [s.l1, s.l2 ?? 0, s.l3 ?? 0] : [s.l1],
  );
  const yMin = Math.min(-0.2, ...allVals);
  const yMax = Math.max(0.2, ...allVals);
  const tMax = Math.max(1, data.series[data.series.length - 1].t);
  const W = 740, H = 158, padL = 44, padR = 16, padT = 10, padB = 24;
  const sx = (t: number) => padL + (t / tMax) * (W - padL - padR);
  const sy = (v: number) => padT + (1 - (v - yMin) / Math.max(1e-6, yMax - yMin)) * (H - padT - padB);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-full w-full"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const frac = Math.max(0, Math.min(1, (((e.clientX - rect.left) / rect.width) * W - padL) / (W - padL - padR)));
        const idx = Math.min(data.series.length - 1, Math.round(frac * (data.series.length - 1)));
        const pt = data.series[idx];
        onHover(
          `t=${pt.t.toFixed(1)} · λ₁=${pt.l1.toFixed(4)}` +
            (pt.l2 !== undefined ? ` · λ₂=${pt.l2.toFixed(4)} · λ₃=${pt.l3?.toFixed(4)}` : ""),
        );
      }}
      onPointerLeave={() => onHover(null)}
    >
      <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke="currentColor" strokeOpacity="0.22" />
      <line x1={padL} y1={sy(0)} x2={W - padR} y2={sy(0)} stroke="currentColor" strokeOpacity="0.28" strokeDasharray="3 3" />
      <polyline
        fill="none"
        stroke="#ea580c"
        strokeWidth={1.8}
        points={data.series.map((p) => `${sx(p.t).toFixed(1)},${sy(p.l1).toFixed(1)}`).join(" ")}
      />
      {hasFull && (
        <>
          <polyline
            fill="none"
            stroke="#0284c7"
            strokeWidth={1.4}
            points={data.series.map((p) => `${sx(p.t).toFixed(1)},${sy(p.l2 ?? 0).toFixed(1)}`).join(" ")}
          />
          <polyline
            fill="none"
            stroke="#475569"
            strokeWidth={1.4}
            points={data.series.map((p) => `${sx(p.t).toFixed(1)},${sy(p.l3 ?? 0).toFixed(1)}`).join(" ")}
          />
        </>
      )}
      <text x={padL - 5} y={padT + 8} textAnchor="end" fontSize="9" fill="currentColor" fillOpacity="0.55">
        {yMax.toFixed(2)}
      </text>
      <text x={padL - 5} y={H - padB} textAnchor="end" fontSize="9" fill="currentColor" fillOpacity="0.55">
        {yMin.toFixed(2)}
      </text>
      <text x={W / 2} y={H - 5} textAnchor="middle" fontSize="9.5" fill="currentColor" fillOpacity="0.6">
        t ∈ [0, {tMax.toFixed(1)}] · {data.note}
      </text>
    </svg>
  );
}

function BasinSliceChart({
  data,
  onHover,
}: {
  data?: BasinSliceResult3D;
  onHover: (s: string | null) => void;
}) {
  const cells = useMemo(() => {
    if (!data) return [];
    const res = data.resolution;
    const out: Array<{ row: number; col: number; color: string; code: number }> = [];
    for (let r = 0; r < res; r++) {
      for (let c = 0; c < res; c++) {
        const code = data.labels[r * res + c];
        const color =
          code === -2
            ? BASIN_DIVERGENT_HEX
            : code === -1
              ? BASIN_UNCLASSIFIED_HEX
              : BASIN_PALETTE_HEX[code % BASIN_PALETTE_HEX.length];
        out.push({ row: r, col: c, color, code });
      }
    }
    return out;
  }, [data]);

  if (!data) {
    return (
      <div className="flex h-full items-center justify-center text-[11.5px] text-text/50">
        No basin slice computed yet. Open the Basins tab and click Compute basins.
      </div>
    );
  }
  const { frame, resolution: res } = data;
  const W = 520, H = 158, padL = 44, padR = 16, padT = 6, padB = 22;
  const cw = (W - padL - padR) / res;
  const ch = (H - padT - padB) / res;

  return (
    <div className="flex h-full w-full items-center gap-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full flex-1" preserveAspectRatio="xMidYMid meet">
        {cells.map((cell) => (
          <rect
            key={`${cell.row}-${cell.col}`}
            x={padL + cell.col * cw}
            y={padT + (res - 1 - cell.row) * ch}
            width={cw + 0.3}
            height={ch + 0.3}
            fill={cell.color}
            fillOpacity={cell.code === -1 ? 0.55 : 0.88}
            onPointerEnter={() => {
              const u = frame.uMin + (cell.col / Math.max(1, res - 1)) * (frame.uMax - frame.uMin);
              const v = frame.vMin + (cell.row / Math.max(1, res - 1)) * (frame.vMax - frame.vMin);
              const name =
                cell.code === -2 ? "Divergent" : cell.code === -1 ? "Unclassified" : `Basin E${cell.code + 1}`;
              onHover(`${frame.uLabel}=${u.toFixed(2)}, ${frame.vLabel}=${v.toFixed(2)} → ${name}`);
            }}
            onPointerLeave={() => onHover(null)}
          />
        ))}
        <text x={W / 2} y={H - 5} textAnchor="middle" fontSize="9.5" fill="currentColor" fillOpacity="0.6">
          {frame.uLabel}–{frame.vLabel} slice @ {frame.offset.toFixed(2)} · {data.note}
        </text>
      </svg>
    </div>
  );
}

function FtleSliceChart({
  data,
  onHover,
}: {
  data?: FtleSliceResult3D;
  onHover: (s: string | null) => void;
}) {
  if (!data) {
    return (
      <div className="flex h-full items-center justify-center text-[11.5px] text-text/50">
        No FTLE slice computed yet. Open the Lyapunov tab and click Compute FTLE slice.
      </div>
    );
  }
  const { frame, resolution: res, values, minVal, maxVal } = data;
  const span = Math.max(1e-6, maxVal - minVal);
  const W = 520, H = 158, padL = 44, padR = 16, padT = 6, padB = 22;
  const cw = (W - padL - padR) / res;
  const ch = (H - padT - padB) / res;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet">
      {Array.from({ length: res * res }, (_, idx) => {
        const r = Math.floor(idx / res);
        const c = idx % res;
        const val = values[idx];
        const fill = Number.isFinite(val) ? viridisColor((val - minVal) / span) : "rgba(100,116,139,0.25)";
        return (
          <rect
            key={idx}
            x={padL + c * cw}
            y={padT + (res - 1 - r) * ch}
            width={cw + 0.3}
            height={ch + 0.3}
            fill={fill}
            onPointerEnter={() => {
              const u = frame.uMin + (c / Math.max(1, res - 1)) * (frame.uMax - frame.uMin);
              const v = frame.vMin + (r / Math.max(1, res - 1)) * (frame.vMax - frame.vMin);
              onHover(
                `${frame.uLabel}=${u.toFixed(2)}, ${frame.vLabel}=${v.toFixed(2)} · FTLE=${
                  Number.isFinite(val) ? val.toFixed(3) : "escaped"
                }`,
              );
            }}
            onPointerLeave={() => onHover(null)}
          />
        );
      })}
      <text x={W / 2} y={H - 5} textAnchor="middle" fontSize="9.5" fill="currentColor" fillOpacity="0.6">
        FTLE [{minVal.toFixed(2)}, {maxVal.toFixed(2)}] · {data.note}
      </text>
    </svg>
  );
}
