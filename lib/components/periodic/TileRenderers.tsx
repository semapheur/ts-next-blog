"use client";

import { memo, useId } from "react";
import type {
  ComputedDumbbellTile,
  ComputedHeatmapTile,
  ComputedHistogramTile,
  ComputedScatterSeriesTile,
} from "lib/periodic/scaleEngine";
import type { HeatmapLayout } from "lib/periodic/types";

export const HeatmapTileRenderer = memo(function HeatmapTileRenderer({
  tile,
  layout,
}: {
  tile: ComputedHeatmapTile;
  layout: HeatmapLayout;
}) {
  const uid = useId().replaceAll(":", "");
  const patternId = `missing-${uid}`;
  const segs = tile.segments;

  if (layout === "single") {
    const seg = segs[0];
    if (!seg || seg.fillCss === null) {
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full"
        >
          <defs>
            <pattern
              id={patternId}
              width="8"
              height="8"
              patternTransform="rotate(45)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                stroke="currentColor"
                strokeOpacity="0.18"
                strokeWidth="2"
              />
            </pattern>
          </defs>
          <rect
            width="100"
            height="100"
            fill={`url(#${patternId})`}
            className="text-text"
          />
        </svg>
      );
    }
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ backgroundColor: seg.fillCss }}
      />
    );
  }

  if (layout === "diagonal-2") {
    const s0 = segs[0];
    const s1 = segs[1];
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full"
      >
        <defs>
          <pattern
            id={patternId}
            width="8"
            height="8"
            patternTransform="rotate(45)"
            patternUnits="userSpaceOnUse"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="8"
              stroke="currentColor"
              strokeOpacity="0.22"
              strokeWidth="2"
            />
          </pattern>
        </defs>
        <polygon
          points="0,0 100,0 0,100"
          fill={s0?.fillCss ?? `url(#${patternId})`}
          className="text-text"
        />
        <polygon
          points="100,0 100,100 0,100"
          fill={s1?.fillCss ?? `url(#${patternId})`}
          className="text-text"
        />
        <line
          x1="100"
          y1="0"
          x2="0"
          y2="100"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }

  // quad-4: top-left (0), top-right (1), bottom-left (2), bottom-right (3)
  const coords: Array<[number, number]> = [
    [0, 0],
    [50, 0],
    [0, 50],
    [50, 50],
  ];

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 size-full"
    >
      <defs>
        <pattern
          id={patternId}
          width="8"
          height="8"
          patternTransform="rotate(45)"
          patternUnits="userSpaceOnUse"
        >
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="8"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="2"
          />
        </pattern>
      </defs>
      {coords.map(([x, y], idx) => {
        const seg = segs[idx];
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width="50"
            height="50"
            fill={seg?.fillCss ?? `url(#${patternId})`}
            className="text-text"
          />
        );
      })}
      <line
        x1="50"
        y1="0"
        x2="50"
        y2="100"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1="0"
        y1="50"
        x2="100"
        y2="50"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
});

export const HistogramTileRenderer = memo(function HistogramTileRenderer({
  tile,
  maxBinCount,
  yScale,
}: {
  tile: ComputedHistogramTile;
  maxBinCount: number;
  yScale: "linear" | "log";
}) {
  const n = tile.counts.length;
  if (n === 0 || tile.sampleCount === 0) {
    return (
      <div className="pointer-events-none flex size-full items-end justify-center pb-1 text-[9px] font-mono text-text/35">
        —
      </div>
    );
  }

  const barW = 100 / n;
  const maxLog = Math.log10(Math.max(2, maxBinCount + 1));

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 60"
      preserveAspectRatio="none"
      className="pointer-events-none block size-full"
    >
      <line
        x1="2"
        y1="58"
        x2="98"
        y2="58"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      {tile.counts.map((count, i) => {
        if (count <= 0) return null;
        const frac =
          yScale === "log"
            ? Math.log10(count + 1) / maxLog
            : count / Math.max(1, maxBinCount);
        const h = Math.max(3, frac * 52);
        const x = i * barW + barW * 0.1;
        const w = Math.max(1.5, barW * 0.8);
        return (
          <rect
            key={i}
            x={x}
            y={58 - h}
            width={w}
            height={h}
            rx="0.8"
            fill="rgb(var(--color-secondary))"
            fillOpacity="0.85"
          />
        );
      })}
    </svg>
  );
});

export const ScatterLineTileRenderer = memo(function ScatterLineTileRenderer({
  seriesList,
  xDomain,
  yDomain,
  yScale,
  variant,
}: {
  seriesList: ComputedScatterSeriesTile[];
  xDomain: [number, number] | null;
  yDomain: [number, number] | null;
  yScale: "linear" | "log";
  variant: "scatter" | "line" | "both";
}) {
  const hasAny = seriesList.some((s) => s.points.length > 0);
  if (!hasAny || !xDomain || !yDomain) {
    return (
      <div className="pointer-events-none flex size-full items-end justify-center pb-1 text-[9px] font-mono text-text/35">
        —
      </div>
    );
  }

  const [xMin, xMax] = xDomain;
  const [yMin, yMax] = yDomain;
  const xSpan = Math.max(1e-9, xMax - xMin);
  const yLogMin = yScale === "log" ? Math.log10(Math.max(1e-6, yMin)) : yMin;
  const yLogMax = yScale === "log" ? Math.log10(Math.max(1e-6, yMax)) : yMax;
  const ySpan = Math.max(1e-9, yLogMax - yLogMin);

  const mapX = (x: number) => 6 + ((x - xMin) / xSpan) * 88;
  const mapY = (y: number) => {
    const val = yScale === "log" ? Math.log10(Math.max(1e-6, y)) : y;
    return 54 - ((val - yLogMin) / ySpan) * 48;
  };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 60"
      preserveAspectRatio="none"
      className="pointer-events-none block size-full"
    >
      <line
        x1="4"
        y1="54"
        x2="96"
        y2="54"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      {seriesList.map((series) => {
        if (series.points.length === 0) return null;
        const coords = series.points.map((p) => ({
          px: mapX(p.x),
          py: mapY(p.y),
        }));
        const poly = coords.map((c) => `${c.px.toFixed(1)},${c.py.toFixed(1)}`).join(" ");
        return (
          <g key={series.seriesId}>
            {(variant === "line" || variant === "both") && coords.length >= 2 && (
              <polyline
                fill="none"
                stroke={series.color}
                strokeWidth="1.6"
                strokeDasharray={series.dashed ? "3 2" : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                points={poly}
              />
            )}
            {(variant === "scatter" || variant === "both" || coords.length === 1) &&
              coords.map((c, idx) => (
                <circle
                  key={idx}
                  cx={c.px}
                  cy={c.py}
                  r="2.4"
                  fill={series.color}
                />
              ))}
          </g>
        );
      })}
    </svg>
  );
});

export const DumbbellTileRenderer = memo(function DumbbellTileRenderer({
  tile,
  xDomain,
}: {
  tile: ComputedDumbbellTile;
  xDomain: [number, number] | null;
}) {
  if (
    tile.reference === null ||
    !xDomain ||
    tile.entries.length === 0
  ) {
    return (
      <div className="pointer-events-none flex size-full items-end justify-center pb-1 text-[9px] font-mono text-text/35">
        —
      </div>
    );
  }

  const [xMin, xMax] = xDomain;
  const xSpan = Math.max(1e-9, xMax - xMin);
  const mapX = (val: number) => 8 + ((val - xMin) / xSpan) * 84;
  const refX = mapX(tile.reference);
  const laneCount = tile.entries.length;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 60"
      preserveAspectRatio="none"
      className="pointer-events-none block size-full"
    >
      {/* Experimental reference vertical tick */}
      <line
        x1={refX}
        y1="6"
        x2={refX}
        y2="54"
        stroke="currentColor"
        strokeOpacity="0.65"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
      {tile.entries.map((entry, idx) => {
        const y = 12 + ((idx + 0.5) / laneCount) * 38;
        if (entry.predicted === null) return null;
        const predX = mapX(entry.predicted);
        return (
          <g key={entry.modelId}>
            <line
              x1="6"
              y1={y}
              x2="94"
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.1"
              strokeWidth="0.8"
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={refX}
              y1={y}
              x2={predX}
              y2={y}
              stroke={entry.lineColorCss}
              strokeWidth="1.8"
              vectorEffect="non-scaling-stroke"
            />
            <circle cx={predX} cy={y} r="3.4" fill={entry.dotColorCss} />
          </g>
        );
      })}
    </svg>
  );
});
