import {
  getIonizationEnergiesEv,
  PROPERTIES,
  PROPERTY_BY_ID,
  toFiniteOrNull,
} from "./elementRegistry";
import type {
  DumbbellDatasetDefinition,
  DumbbellDatasetId,
  HeatmapDatasetDefinition,
  HeatmapDatasetId,
  HistogramDatasetDefinition,
  HistogramDatasetId,
  PeriodicElement,
  ScatterLineDatasetDefinition,
  ScatterLineDatasetId,
  TileBadge,
} from "./types";

function getMeltingPointBadges(el: PeriodicElement): TileBadge[] {
  const badges: TileBadge[] = [];
  if (el.isPlaceholderRange || el.atomicNumber === null) return badges;

  if (el.atomicNumber === 2) {
    badges.push({
      id: "he-pressure",
      symbol: "P*",
      severity: "caution",
      title: "High-pressure melting point",
      message:
        "Helium solidifies at 0.95 K only under ~25 bar external pressure; it remains liquid down to 0 K at 1 atm.",
    });
  } else if (el.atomicNumber === 6 || el.atomicNumber === 33) {
    badges.push({
      id: "sublimation-1atm",
      symbol: "Δ",
      severity: "caution",
      title: "Sublimes at 1 atm",
      message:
        "Reported melting temperature corresponds to high-pressure triple-point conditions; element sublimes at standard atmospheric pressure.",
    });
  } else if (el.melt === null || !Number.isFinite(el.melt)) {
    badges.push({
      id: "missing-exp-melt",
      symbol: "?",
      severity: "info",
      title: "Unmeasured experimental melting point",
      message:
        "Experimental melting point is unavailable (short-lived radioisotope or theoretical element); signed errors cannot be computed.",
    });
  } else if (el.atomicNumber >= 85) {
    badges.push({
      id: "radioactive-estimate",
      symbol: "!",
      severity: "caution",
      title: "High experimental uncertainty",
      message:
        "Short-lived heavy radioisotope with sparse bulk measurements; reference melting value carries elevated uncertainty.",
    });
  }
  return badges;
}

/**
 * Deterministic synthetic melting point models (K).
 * Error = Predicted - Experimental (K):
 *   > 0 => overestimation (red in reversed RdBu)
 *   < 0 => underestimation (blue in reversed RdBu)
 *   = 0 => exact match (neutral)
 */
const ZERO_ERROR_OVERRIDES: Record<string, Record<number, number>> = {
  model_a: { 14: 0, 26: 0 }, // Si, Fe exact in Model A
  model_b: { 29: 0, 74: 0 }, // Cu, W exact in Model B
  model_c: { 6: 0, 47: 0, 79: 0 }, // C, Ag, Au exact in Model C
};

export function predictSyntheticMeltingPoint(
  el: PeriodicElement,
  modelId: "model_a" | "model_b" | "model_c",
): number | null {
  if (el.isPlaceholderRange || el.atomicNumber === null) return null;
  const expMelt = toFiniteOrNull(el.melt);
  if (expMelt === null) return null;

  const exactOverride = ZERO_ERROR_OVERRIDES[modelId]?.[el.atomicNumber];
  if (exactOverride !== undefined) {
    return expMelt + exactOverride;
  }

  const z = el.atomicNumber;
  const xpos = el.xpos;
  const period = el.period ?? 1;
  const scale = Math.max(25, Math.min(480, 0.16 * expMelt + 20));

  let rawOffset = 0;
  if (modelId === "model_a") {
    // Linear Valence Model: tends to underestimate refractory d-block & overestimate s-block
    const dBlockBias = el.block === "d" ? -0.45 : el.block === "s" ? 0.35 : 0.05;
    rawOffset =
      scale * (dBlockBias + 0.52 * Math.sin(z * 0.43 + xpos * 0.31));
  } else if (modelId === "model_b") {
    // Crystal Lattice Model: tends to overestimate covalent/p-block & underestimate heavy f-block
    const blockBias = el.block === "p" ? 0.32 : el.block === "f" ? -0.42 : -0.05;
    rawOffset =
      scale * (blockBias + 0.48 * Math.cos(z * 0.37 - period * 0.55));
  } else {
    // Ensemble Net: tighter symmetric residual with occasional outliers on halides/noble gases
    const outlier =
      el.categoryId === "noble-gas" || el.categoryId === "diatomic-nonmetal"
        ? 0.45
        : 0.25;
    rawOffset = scale * outlier * Math.sin(z * 0.71 + period * 0.9);
  }

  // Clamp predicted melting temperature physically >= 0.5 K when experimental is small
  const predicted = Math.max(0.5, Number((expMelt + rawOffset).toFixed(1)));
  return predicted;
}

export function getMeltingPointError(
  el: PeriodicElement,
  modelId: "model_a" | "model_b" | "model_c",
): number | null {
  const expMelt = toFiniteOrNull(el.melt);
  const pred = predictSyntheticMeltingPoint(el, modelId);
  if (expMelt === null || pred === null) return null;
  return Number((pred - expMelt).toFixed(2));
}

export function getMeanMeltingPointError(el: PeriodicElement): number | null {
  const errs = [
    getMeltingPointError(el, "model_a"),
    getMeltingPointError(el, "model_b"),
    getMeltingPointError(el, "model_c"),
  ].filter((v): v is number => v !== null);
  if (errs.length === 0) return null;
  const mean = errs.reduce((a, b) => a + b, 0) / errs.length;
  return Number(mean.toFixed(2));
}

const PROPERTY_HEATMAP_DATASETS: HeatmapDatasetDefinition[] = PROPERTIES.map(
  (prop) => ({
    id: prop.id,
    label: `${prop.label}${prop.unit ? ` (${prop.unit})` : ""}`,
    description: prop.description,
    provenance: prop.provenance,
    defaultLayout: "single",
    allowedLayouts: ["single"],
    split_labels: [prop.label],
    segments: [
      {
        id: prop.id,
        label: prop.label,
        unit: prop.unit,
        precision: prop.precision,
        provenance: prop.provenance,
        getValue: prop.getValue,
      },
    ],
    defaultColorScale: {
      palette: prop.defaultPalette,
      scaleType: prop.defaultScale,
      symmetric: false,
      center: 0,
      palette_range: [0, 1],
      domainMode: "shared",
    },
    getBadges:
      prop.id === "melt" ? getMeltingPointBadges : undefined,
  }),
);

export const HEATMAP_DATASETS: HeatmapDatasetDefinition[] = [
  ...PROPERTY_HEATMAP_DATASETS,
  {
    id: "melting_error_models",
    label: "Melting point model errors (Synthetic 3-model)",
    description:
      "Signed prediction error (Predicted − Experimental in K) across three synthetic models. Blue = underestimated (< 0 K), neutral = exact (0 K), red = overestimated (> 0 K).",
    provenance: "synthetic",
    defaultLayout: "quad-4",
    allowedLayouts: ["quad-4", "diagonal-2"],
    split_labels: [
      "Model A: Linear Valence (K)",
      "Model B: Crystal Lattice (K)",
      "Model C: Ensemble Net (K)",
      "Mean Error (K)",
    ],
    segments: [
      {
        id: "err_model_a",
        label: "Model A Error (Synthetic)",
        unit: "K",
        precision: 1,
        provenance: "synthetic",
        getValue: (el) => getMeltingPointError(el, "model_a"),
      },
      {
        id: "err_model_b",
        label: "Model B Error (Synthetic)",
        unit: "K",
        precision: 1,
        provenance: "synthetic",
        getValue: (el) => getMeltingPointError(el, "model_b"),
      },
      {
        id: "err_model_c",
        label: "Model C Error (Synthetic)",
        unit: "K",
        precision: 1,
        provenance: "synthetic",
        getValue: (el) => getMeltingPointError(el, "model_c"),
      },
      {
        id: "err_mean",
        label: "Mean Model Error (Synthetic)",
        unit: "K",
        precision: 1,
        provenance: "synthetic",
        getValue: (el) => getMeanMeltingPointError(el),
      },
    ],
    defaultColorScale: {
      palette: "RdBu",
      scaleType: "diverging",
      symmetric: true,
      center: 0,
      palette_range: [1, 0],
      domainMode: "shared",
    },
    getBadges: getMeltingPointBadges,
  },
  {
    id: "melting_vs_boiling",
    label: "Melting vs. boiling point (2-way split)",
    description:
      "Diagonal split comparing experimental normal melting point (top-left) and boiling point (bottom-right) in Kelvin.",
    provenance: "experimental",
    defaultLayout: "diagonal-2",
    allowedLayouts: ["diagonal-2"],
    split_labels: ["Melting point (K)", "Boiling point (K)"],
    segments: [
      {
        id: "melt",
        label: "Melting point",
        unit: "K",
        precision: 1,
        provenance: "experimental",
        getValue: PROPERTY_BY_ID.melt.getValue,
      },
      {
        id: "boil",
        label: "Boiling point",
        unit: "K",
        precision: 1,
        provenance: "experimental",
        getValue: PROPERTY_BY_ID.boil.getValue,
      },
    ],
    defaultColorScale: {
      palette: "Plasma",
      scaleType: "linear",
      symmetric: false,
      center: 0,
      palette_range: [0, 1],
      domainMode: "shared",
    },
    getBadges: getMeltingPointBadges,
  },
  {
    id: "atomic_profile_quad",
    label: "Atomic profile (4-segment split)",
    description:
      "Four-quadrant comparison of Atomic radius, Covalent radius, Electronegativity, and First ionization energy.",
    provenance: "experimental",
    defaultLayout: "quad-4",
    allowedLayouts: ["quad-4"],
    split_labels: [
      "Atomic r (Å)",
      "Covalent r (Å)",
      "χ (Pauling)",
      "IE₁ (eV)",
    ],
    segments: [
      {
        id: "atomic_radius",
        label: "Atomic radius",
        unit: "Å",
        precision: 2,
        provenance: "experimental",
        getValue: PROPERTY_BY_ID.atomic_radius.getValue,
      },
      {
        id: "covalent_radius",
        label: "Covalent radius",
        unit: "Å",
        precision: 2,
        provenance: "experimental",
        getValue: PROPERTY_BY_ID.covalent_radius.getValue,
      },
      {
        id: "electronegativity",
        label: "Electronegativity",
        unit: "Pauling",
        precision: 2,
        provenance: "experimental",
        getValue: PROPERTY_BY_ID.electronegativity.getValue,
      },
      {
        id: "first_ionization_energy",
        label: "First ionization energy",
        unit: "eV",
        precision: 2,
        provenance: "experimental",
        getValue: PROPERTY_BY_ID.first_ionization_energy.getValue,
      },
    ],
    defaultColorScale: {
      palette: "Viridis",
      scaleType: "linear",
      symmetric: false,
      center: 0,
      palette_range: [0, 1],
      domainMode: "per-segment",
    },
  },
];

export const HEATMAP_DATASET_BY_ID: Record<
  HeatmapDatasetId,
  HeatmapDatasetDefinition
> = Object.fromEntries(HEATMAP_DATASETS.map((d) => [d.id, d])) as Record<
  HeatmapDatasetId,
  HeatmapDatasetDefinition
>;

export const HISTOGRAM_DATASETS: HistogramDatasetDefinition[] = [
  {
    id: "emission_spectra",
    label: "Emission wavelengths (nm)",
    xLabel: "Wavelength",
    xUnit: "nm",
    yLabel: "Lines",
    provenance: "experimental",
    description:
      "Observed optical emission line counts across shared 380–750 nm spectral bins.",
    defaultBins: 8,
    fixedXDomain: [380, 750],
    getSamples: (el) => {
      if (
        el.isPlaceholderRange ||
        !Array.isArray(el.emission_wavelengths_nm)
      ) {
        return null;
      }
      const vals = el.emission_wavelengths_nm.filter(
        (v): v is number => typeof v === "number" && Number.isFinite(v),
      );
      return vals.length > 0 ? vals : null;
    },
  },
  {
    id: "ionization_ladder_hist",
    label: "Ionization energies distribution (eV)",
    xLabel: "Ionization energy",
    xUnit: "eV",
    yLabel: "Levels",
    provenance: "experimental",
    description:
      "Histogram of measured successive ionization potentials converted to eV on a shared global axis.",
    defaultBins: 8,
    getSamples: getIonizationEnergiesEv,
  },
  {
    id: "melting_residual_trials_synthetic",
    label: "Synthetic thermal trial spread (K)",
    xLabel: "Residual ΔT",
    xUnit: "K",
    yLabel: "Trials",
    provenance: "synthetic",
    description:
      "Synthetic 12-sample ensemble residual spread (ΔT in K) generated for distribution shape comparison.",
    defaultBins: 9,
    fixedXDomain: [-250, 250],
    getSamples: (el) => {
      if (el.isPlaceholderRange || el.atomicNumber === null) return null;
      const melt = toFiniteOrNull(el.melt);
      if (melt === null) return null;
      const z = el.atomicNumber;
      const spread = 35 + ((z * 19) % 95);
      const bias = 40 * Math.sin(z * 0.41);
      const samples: number[] = [];
      for (let k = 0; k < 12; k++) {
        const u = Math.sin(z * 1.7 + k * 2.3);
        const residual = Math.max(-245, Math.min(245, bias + spread * u));
        samples.push(Number(residual.toFixed(1)));
      }
      return samples;
    },
  },
];

export const HISTOGRAM_DATASET_BY_ID: Record<
  HistogramDatasetId,
  HistogramDatasetDefinition
> = Object.fromEntries(HISTOGRAM_DATASETS.map((d) => [d.id, d])) as Record<
  HistogramDatasetId,
  HistogramDatasetDefinition
>;

export const SCATTER_LINE_DATASETS: ScatterLineDatasetDefinition[] = [
  {
    id: "ionization_ladder",
    label: "Successive ionization energies (eV)",
    xLabel: "Order k",
    xUnit: "",
    yLabel: "Energy",
    yUnit: "eV",
    provenance: "mixed",
    description:
      "Measured successive ionization potentials (eV) paired with a synthetic monotonic shell-screening baseline.",
    defaultVariant: "both",
    series: [
      {
        id: "exp_ie",
        label: "Experimental IEₖ",
        color: "#0284c7",
        provenance: "experimental",
        getPoints: (el) => {
          const vals = getIonizationEnergiesEv(el);
          if (!vals) return null;
          return vals.slice(0, 10).map((y, idx) => ({ x: idx + 1, y }));
        },
      },
      {
        id: "syn_screening",
        label: "Synthetic Screening Baseline",
        color: "#d97706",
        dashed: true,
        provenance: "synthetic",
        getPoints: (el) => {
          const vals = getIonizationEnergiesEv(el);
          if (!vals) return null;
          const ie1 = vals[0];
          const count = Math.min(10, vals.length);
          const pts: Array<{ x: number; y: number }> = [];
          for (let k = 1; k <= count; k++) {
            pts.push({
              x: k,
              y: Number((ie1 * k ** 1.45).toFixed(2)),
            });
          }
          return pts;
        },
      },
    ],
  },
  {
    id: "emission_peaks",
    label: "Optical emission line progression (nm)",
    xLabel: "Line index",
    xUnit: "",
    yLabel: "Wavelength",
    yUnit: "nm",
    provenance: "experimental",
    description:
      "Sorted visible emission wavelengths (380–750 nm) plotted across shared line index and wavelength axes.",
    defaultVariant: "scatter",
    series: [
      {
        id: "emission_nm",
        label: "Emission λ (nm)",
        color: "#7c3aed",
        provenance: "experimental",
        getPoints: (el) => {
          if (
            el.isPlaceholderRange ||
            !Array.isArray(el.emission_wavelengths_nm)
          ) {
            return null;
          }
          const sorted = el.emission_wavelengths_nm
            .filter(
              (v): v is number => typeof v === "number" && Number.isFinite(v),
            )
            .slice()
            .sort((a, b) => a - b);
          if (sorted.length === 0) return null;
          return sorted.map((y, idx) => ({ x: idx + 1, y }));
        },
      },
    ],
  },
  {
    id: "thermal_response_synthetic",
    label: "Synthetic temperature response curves (K)",
    xLabel: "Temperature",
    xUnit: "K",
    yLabel: "Normalized index",
    yUnit: "a.u.",
    provenance: "synthetic",
    description:
      "Explicitly synthetic multi-series temperature curves (100–2500 K) modeling cohesive stability vs thermal conductivity.",
    defaultVariant: "line",
    series: [
      {
        id: "cohesive_index",
        label: "Synthetic Cohesive Stability",
        color: "#059669",
        provenance: "synthetic",
        getPoints: (el) => {
          if (el.isPlaceholderRange || el.atomicNumber === null) return null;
          const melt = toFiniteOrNull(el.melt);
          if (melt === null) return null;
          const temps = [100, 500, 1000, 1500, 2000, 2500];
          const charT = Math.max(180, melt);
          return temps.map((t) => ({
            x: t,
            y: Number(Math.max(0.05, Math.exp(-t / (1.8 * charT))).toFixed(3)),
          }));
        },
      },
      {
        id: "phonon_scatter",
        label: "Synthetic Phonon Resistance",
        color: "#e11d48",
        dashed: true,
        provenance: "synthetic",
        getPoints: (el) => {
          if (el.isPlaceholderRange || el.atomicNumber === null) return null;
          const mass = toFiniteOrNull(el.atomic_mass);
          const melt = toFiniteOrNull(el.melt);
          if (mass === null || melt === null) return null;
          const temps = [100, 500, 1000, 1500, 2000, 2500];
          const slope = 0.25 + 0.55 * Math.min(1, 50 / Math.max(10, mass));
          return temps.map((t) => ({
            x: t,
            y: Number(
              Math.min(1.2, 0.1 + slope * (t / 2500) + 0.08 * Math.sin(melt * 0.01)).toFixed(3),
            ),
          }));
        },
      },
    ],
  },
];

export const SCATTER_LINE_DATASET_BY_ID: Record<
  ScatterLineDatasetId,
  ScatterLineDatasetDefinition
> = Object.fromEntries(SCATTER_LINE_DATASETS.map((d) => [d.id, d])) as Record<
  ScatterLineDatasetId,
  ScatterLineDatasetDefinition
>;

export const DUMBBELL_DATASETS: DumbbellDatasetDefinition[] = [
  {
    id: "melting_point_models",
    label: "Melting point: Experimental vs. 3 Synthetic Models (K)",
    unit: "K",
    referenceLabel: "Experimental melt (K)",
    provenance: "mixed",
    description:
      "Vertical tick marks experimental melting temperature; horizontal lanes compare three synthetic models with connecting residual lines.",
    getReference: (el) =>
      el.isPlaceholderRange ? null : toFiniteOrNull(el.melt),
    models: [
      {
        id: "model_a",
        label: "Model A — Linear Valence (Synthetic)",
        shortLabel: "Model A",
        color: "#0284c7",
        provenance: "synthetic",
        description: "Synthetic linear valence predictor.",
        getPredicted: (el) => predictSyntheticMeltingPoint(el, "model_a"),
      },
      {
        id: "model_b",
        label: "Model B — Crystal Lattice (Synthetic)",
        shortLabel: "Model B",
        color: "#7c3aed",
        provenance: "synthetic",
        description: "Synthetic crystal lattice predictor.",
        getPredicted: (el) => predictSyntheticMeltingPoint(el, "model_b"),
      },
      {
        id: "model_c",
        label: "Model C — Ensemble Net (Synthetic)",
        shortLabel: "Model C",
        color: "#d97706",
        provenance: "synthetic",
        description: "Synthetic ensemble melting predictor.",
        getPredicted: (el) => predictSyntheticMeltingPoint(el, "model_c"),
      },
    ],
    getBadges: getMeltingPointBadges,
  },
];

export const DUMBBELL_DATASET_BY_ID: Record<
  DumbbellDatasetId,
  DumbbellDatasetDefinition
> = Object.fromEntries(DUMBBELL_DATASETS.map((d) => [d.id, d])) as Record<
  DumbbellDatasetId,
  DumbbellDatasetDefinition
>;
