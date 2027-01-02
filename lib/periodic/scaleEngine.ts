import type {
  ColorScaleSpec,
  DumbbellDatasetDefinition,
  HeatmapDatasetDefinition,
  HeatmapPaletteId,
  HistogramDatasetDefinition,
  PeriodicElement,
  ScaleType,
  ScatterLineDatasetDefinition,
  ScatterLinePoint,
} from "./types";

export type RgbTuple = [number, number, number];

const PALETTES: Record<HeatmapPaletteId, RgbTuple[]> = {
  Viridis: [
    [68, 1, 84],
    [59, 82, 139],
    [33, 145, 140],
    [94, 201, 98],
    [253, 231, 37],
  ],
  Plasma: [
    [13, 8, 135],
    [126, 3, 168],
    [204, 71, 120],
    [248, 149, 64],
    [240, 249, 33],
  ],
  YlGnBu: [
    [255, 255, 217],
    [127, 205, 187],
    [29, 145, 192],
    [34, 94, 168],
    [8, 29, 88],
  ],
  // ColorBrewer 11-stop RdBu: 0 = deep red, 0.5 = neutral light, 1 = deep blue
  RdBu: [
    [103, 0, 31],
    [178, 24, 43],
    [214, 96, 77],
    [244, 165, 130],
    [253, 219, 199],
    [247, 247, 247],
    [209, 229, 240],
    [146, 197, 222],
    [67, 147, 195],
    [33, 102, 172],
    [5, 48, 97],
  ],
  Coolwarm: [
    [59, 76, 192],
    [123, 159, 249],
    [226, 226, 226],
    [244, 152, 122],
    [180, 4, 38],
  ],
};

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0, Math.min(1, v));
}

export function applyPaletteRange(
  tNorm: number,
  paletteRange: [number, number] = [0, 1],
): number {
  const t = clamp01(tNorm);
  const [start, end] = paletteRange;
  return clamp01(start + t * (end - start));
}

export function samplePaletteRgb(
  palette: HeatmapPaletteId,
  tNorm: number,
  paletteRange: [number, number] = [0, 1],
): RgbTuple {
  const stops = PALETTES[palette] ?? PALETTES.Viridis;
  const pos = applyPaletteRange(tNorm, paletteRange) * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.max(0, Math.floor(pos)));
  const frac = pos - idx;
  const a = stops[idx];
  const b = stops[idx + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * frac),
    Math.round(a[1] + (b[1] - a[1]) * frac),
    Math.round(a[2] + (b[2] - a[2]) * frac),
  ];
}

export function rgbToCss(rgb: RgbTuple): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function buildGradientCss(
  palette: HeatmapPaletteId,
  paletteRange: [number, number] = [0, 1],
  steps = 11,
): string {
  const stops: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const pct = (t * 100).toFixed(1);
    stops.push(`${rgbToCss(samplePaletteRgb(palette, t, paletteRange))} ${pct}%`);
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

export function relativeLuminance(rgb: RgbTuple): number {
  const linearize = (ch: number) => {
    const s = ch / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * linearize(rgb[0]) +
    0.7152 * linearize(rgb[1]) +
    0.0722 * linearize(rgb[2])
  );
}

export function pickContrastTextCss(rgb: RgbTuple): string {
  return relativeLuminance(rgb) > 0.34 ? "#18181b" : "#f8fafc";
}

export function computeNumericDomain(
  values: Array<number | null | undefined>,
  scaleType: ScaleType,
  symmetric = false,
  center = 0,
): [number, number] | null {
  const valid = values.filter((v): v is number => {
    if (typeof v !== "number" || !Number.isFinite(v)) return false;
    if (scaleType === "log" && v <= 0) return false;
    return true;
  });

  if (valid.length === 0) return null;

  if (symmetric || scaleType === "diverging") {
    let minVal = Infinity;
    let maxVal = -Infinity;
    let maxAbs = 0;
    for (const v of valid) {
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
      const d = Math.abs(v - center);
      if (d > maxAbs) maxAbs = d;
    }
    if (symmetric) {
      const span = maxAbs > 0 ? maxAbs : 1;
      return [center - span, center + span];
    }
    if (minVal === maxVal) {
      return [minVal - 1, maxVal + 1];
    }
    return [minVal, maxVal];
  }

  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const v of valid) {
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  if (scaleType === "log") {
    if (minVal === maxVal) {
      return [minVal * 0.5, maxVal * 2];
    }
    return [minVal, maxVal];
  }

  if (minVal === maxVal) {
    return [minVal - 0.5, maxVal + 0.5];
  }
  return [minVal, maxVal];
}

export function normalizeScalarValue(
  value: number | null | undefined,
  domain: [number, number] | null,
  scaleType: ScaleType,
  symmetric = false,
  center = 0,
): number | null {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value) ||
    domain === null
  ) {
    return null;
  }
  const [minVal, maxVal] = domain;

  if (scaleType === "log") {
    if (value <= 0 || minVal <= 0 || maxVal <= 0) return null;
    const lo = Math.log10(minVal);
    const hi = Math.log10(maxVal);
    if (Math.abs(hi - lo) < 1e-12) return 0.5;
    return clamp01((Math.log10(value) - lo) / (hi - lo));
  }

  if (scaleType === "diverging") {
    if (symmetric) {
      const half = Math.max(Math.abs(maxVal - center), Math.abs(center - minVal));
      if (half < 1e-12) return 0.5;
      return clamp01(0.5 + ((value - center) / (2 * half)));
    }
    if (value <= center) {
      const denom = center - minVal;
      if (denom <= 1e-12) return 0.5;
      return clamp01(0.5 * ((value - minVal) / denom));
    }
    const denom = maxVal - center;
    if (denom <= 1e-12) return 0.5;
    return clamp01(0.5 + 0.5 * ((value - center) / denom));
  }

  const span = maxVal - minVal;
  if (Math.abs(span) < 1e-12) return 0.5;
  return clamp01((value - minVal) / span);
}

export interface ComputedHeatmapSegment {
  segmentId: string;
  label: string;
  unit: string;
  precision: number;
  rawValue: number | null;
  normalized: number | null;
  fillCss: string | null;
  rgb: RgbTuple | null;
}

export interface ComputedHeatmapTile {
  segments: ComputedHeatmapSegment[];
  primaryTextCss: string | null;
}

export interface SharedHeatmapScale {
  segmentDomains: Array<[number, number] | null>;
  segmentValidCounts: number[];
  tilesByElementKey: Map<string, ComputedHeatmapTile>;
}

export function computeSharedHeatmapScale(
  elements: PeriodicElement[],
  dataset: HeatmapDatasetDefinition,
  activeSegmentCount: number,
  colorScale: ColorScaleSpec,
): SharedHeatmapScale {
  const segments = dataset.segments.slice(0, activeSegmentCount);
  const perSegValues: Array<Array<number | null>> = segments.map((seg) =>
    elements.map((el) => seg.getValue(el)),
  );

  let segmentDomains: Array<[number, number] | null>;
  if (colorScale.domainMode === "shared") {
    const allValues = perSegValues.flat();
    const sharedDomain = computeNumericDomain(
      allValues,
      colorScale.scaleType,
      colorScale.symmetric,
      colorScale.center,
    );
    segmentDomains = segments.map(() => sharedDomain);
  } else {
    segmentDomains = perSegValues.map((vals) =>
      computeNumericDomain(
        vals,
        colorScale.scaleType,
        colorScale.symmetric,
        colorScale.center,
      ),
    );
  }

  const segmentValidCounts = perSegValues.map(
    (vals) =>
      vals.filter((v) => typeof v === "number" && Number.isFinite(v)).length,
  );

  const tilesByElementKey = new Map<string, ComputedHeatmapTile>();
  elements.forEach((el, elemIdx) => {
    const key = String(el.number);
    const segResults: ComputedHeatmapSegment[] = segments.map((seg, segIdx) => {
      const rawValue = perSegValues[segIdx][elemIdx];
      const domain = segmentDomains[segIdx];
      const normalized = normalizeScalarValue(
        rawValue,
        domain,
        colorScale.scaleType,
        colorScale.symmetric,
        colorScale.center,
      );
      if (normalized === null) {
        return {
          segmentId: seg.id,
          label: seg.label,
          unit: seg.unit,
          precision: seg.precision,
          rawValue,
          normalized: null,
          fillCss: null,
          rgb: null,
        };
      }
      const rgb = samplePaletteRgb(
        colorScale.palette,
        normalized,
        colorScale.palette_range,
      );
      return {
        segmentId: seg.id,
        label: seg.label,
        unit: seg.unit,
        precision: seg.precision,
        rawValue,
        normalized,
        fillCss: rgbToCss(rgb),
        rgb,
      };
    });

    // Determine legible text color over single-segment fills or average luminance for multi-segment
    const validRgbs = segResults
      .map((s) => s.rgb)
      .filter((r): r is RgbTuple => r !== null);
    let primaryTextCss: string | null = null;
    if (validRgbs.length === segResults.length && validRgbs.length > 0) {
      const avgLum =
        validRgbs.reduce((acc, r) => acc + relativeLuminance(r), 0) /
        validRgbs.length;
      primaryTextCss = avgLum > 0.34 ? "#18181b" : "#f8fafc";
    }

    tilesByElementKey.set(key, {
      segments: segResults,
      primaryTextCss,
    });
  });

  return {
    segmentDomains,
    segmentValidCounts,
    tilesByElementKey,
  };
}

export interface ComputedHistogramTile {
  counts: number[];
  sampleCount: number;
  samples: number[];
}

export interface SharedHistogramScale {
  xDomain: [number, number] | null;
  binEdges: number[];
  maxBinCount: number;
  yScale: "linear" | "log";
  tilesByElementKey: Map<string, ComputedHistogramTile>;
}

export function computeSharedHistogramScale(
  elements: PeriodicElement[],
  dataset: HistogramDatasetDefinition,
  rawBinCount: number,
  yScale: "linear" | "log",
): SharedHistogramScale {
  const binCount = Math.max(3, Math.min(20, Math.round(rawBinCount)));
  const rawSamplesPerElem = elements.map((el) => dataset.getSamples(el));

  let xDomain: [number, number] | null = dataset.fixedXDomain ?? null;
  if (!xDomain) {
    const flatSamples = rawSamplesPerElem
      .filter((s): s is number[] => s !== null)
      .flat();
    xDomain = computeNumericDomain(flatSamples, "linear", false, 0);
  }

  const binEdges: number[] = [];
  if (xDomain) {
    const [xMin, xMax] = xDomain;
    const span = Math.max(1e-9, xMax - xMin);
    for (let i = 0; i <= binCount; i++) {
      binEdges.push(xMin + (i / binCount) * span);
    }
  }

  const tilesByElementKey = new Map<string, ComputedHistogramTile>();
  let maxBinCount = 0;

  elements.forEach((el, idx) => {
    const key = String(el.number);
    const samples = rawSamplesPerElem[idx];
    if (!samples || samples.length === 0 || !xDomain) {
      tilesByElementKey.set(key, {
        counts: new Array(binCount).fill(0),
        sampleCount: 0,
        samples: [],
      });
      return;
    }

    const [xMin, xMax] = xDomain;
    const span = Math.max(1e-9, xMax - xMin);
    const counts = new Array<number>(binCount).fill(0);

    for (const v of samples) {
      if (!Number.isFinite(v)) continue;
      const frac = (v - xMin) / span;
      let binIdx = Math.floor(frac * binCount);
      if (binIdx < 0) binIdx = 0;
      if (binIdx >= binCount) binIdx = binCount - 1;
      counts[binIdx] += 1;
      if (counts[binIdx] > maxBinCount) maxBinCount = counts[binIdx];
    }

    tilesByElementKey.set(key, {
      counts,
      sampleCount: samples.length,
      samples,
    });
  });

  return {
    xDomain,
    binEdges,
    maxBinCount: Math.max(1, maxBinCount),
    yScale,
    tilesByElementKey,
  };
}

export interface ComputedScatterSeriesTile {
  seriesId: string;
  label: string;
  color: string;
  dashed: boolean;
  points: ScatterLinePoint[];
}

export interface SharedScatterScale {
  xDomain: [number, number] | null;
  yDomain: [number, number] | null;
  yScale: "linear" | "log";
  tilesByElementKey: Map<string, ComputedScatterSeriesTile[]>;
}

export function computeSharedScatterScale(
  elements: PeriodicElement[],
  dataset: ScatterLineDatasetDefinition,
  visibleSeriesIds: string[],
  yScale: "linear" | "log",
): SharedScatterScale {
  const activeSeries = dataset.series.filter((s) =>
    visibleSeriesIds.includes(s.id),
  );

  const allX: number[] = [];
  const allY: number[] = [];

  const rawByElement: Array<ComputedScatterSeriesTile[]> = elements.map((el) =>
    activeSeries.map((s) => {
      const pts = (s.getPoints(el) ?? []).filter(
        (p) =>
          Number.isFinite(p.x) &&
          Number.isFinite(p.y) &&
          (yScale !== "log" || p.y > 0),
      );
      for (const p of pts) {
        allX.push(p.x);
        allY.push(p.y);
      }
      return {
        seriesId: s.id,
        label: s.label,
        color: s.color,
        dashed: Boolean(s.dashed),
        points: pts,
      };
    }),
  );

  const xDomain = computeNumericDomain(allX, "linear", false, 0);
  const yDomain = computeNumericDomain(allY, yScale, false, 0);

  const tilesByElementKey = new Map<string, ComputedScatterSeriesTile[]>();
  elements.forEach((el, idx) => {
    tilesByElementKey.set(String(el.number), rawByElement[idx]);
  });

  return {
    xDomain,
    yDomain,
    yScale,
    tilesByElementKey,
  };
}

export interface ComputedDumbbellEntry {
  modelId: string;
  label: string;
  shortLabel: string;
  color: string;
  predicted: number | null;
  error: number | null;
  lineColorCss: string;
  dotColorCss: string;
}

export interface ComputedDumbbellTile {
  reference: number | null;
  entries: ComputedDumbbellEntry[];
}

export interface SharedDumbbellScale {
  xDomain: [number, number] | null;
  maxAbsError: number;
  tilesByElementKey: Map<string, ComputedDumbbellTile>;
}

export function computeSharedDumbbellScale(
  elements: PeriodicElement[],
  dataset: DumbbellDatasetDefinition,
  visibleModelIds: string[],
  colorByError: boolean,
): SharedDumbbellScale {
  const activeModels = dataset.models.filter((m) =>
    visibleModelIds.includes(m.id),
  );

  const allTemps: number[] = [];
  let maxAbsError = 0;

  const rawRows = elements.map((el) => {
    const reference = dataset.getReference(el);
    if (reference !== null && Number.isFinite(reference)) {
      allTemps.push(reference);
    }
    const entries = activeModels.map((model) => {
      const predicted = model.getPredicted(el);
      if (predicted !== null && Number.isFinite(predicted)) {
        allTemps.push(predicted);
      }
      const error =
        reference !== null && predicted !== null
          ? Number((predicted - reference).toFixed(2))
          : null;
      if (error !== null && Math.abs(error) > maxAbsError) {
        maxAbsError = Math.abs(error);
      }
      return { model, predicted, error };
    });
    return { el, reference, entries };
  });

  const safeMaxErr = maxAbsError > 0 ? maxAbsError : 1;
  const xDomain = computeNumericDomain(allTemps, "linear", false, 0);

  const tilesByElementKey = new Map<string, ComputedDumbbellTile>();
  for (const row of rawRows) {
    const resolvedEntries: ComputedDumbbellEntry[] = row.entries.map(
      ({ model, predicted, error }) => {
        let dotColorCss = model.color;
        let lineColorCss = model.color;
        if (colorByError && error !== null) {
          const norm = clamp01(0.5 + error / (2 * safeMaxErr));
          // Reversed RdBu [1, 0]: negative = blue, 0 = neutral, positive = red
          const rgb = samplePaletteRgb("RdBu", norm, [1, 0]);
          const css = rgbToCss(rgb);
          dotColorCss = css;
          lineColorCss = css;
        }
        return {
          modelId: model.id,
          label: model.label,
          shortLabel: model.shortLabel,
          color: model.color,
          predicted,
          error,
          lineColorCss,
          dotColorCss,
        };
      },
    );

    tilesByElementKey.set(String(row.el.number), {
      reference: row.reference,
      entries: resolvedEntries,
    });
  }

  return {
    xDomain,
    maxAbsError: safeMaxErr,
    tilesByElementKey,
  };
}
