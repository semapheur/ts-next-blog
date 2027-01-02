export type ElementCategoryId =
  | "diatomic-nonmetal"
  | "polyatomic-nonmetal"
  | "noble-gas"
  | "alkali-metal"
  | "alkaline-earth-metal"
  | "metalloid"
  | "transition-metal"
  | "post-transition-metal"
  | "lanthanoid"
  | "actinoid"
  | "uncategorized";

export interface ElementCategoryMeta {
  id: ElementCategoryId;
  rawGroupBlock: string | null;
  label: string;
  shortLabel: string;
  cssVar: string;
  lightBg: [number, number, number];
  darkBg: [number, number, number];
  lightBorder: [number, number, number];
  darkBorder: [number, number, number];
}

export interface RawElementRecord {
  name: string;
  appearance: string | null;
  atomic_mass: number | null;
  boil: number | null;
  density: number | null;
  discovered_by: string | null;
  melt: number | null;
  molar_heat: number | null;
  named_by: string | null;
  number: number | string;
  period: number | null;
  group: number | null;
  phase: string | null;
  summary: string | null;
  symbol: string;
  xpos: number;
  ypos: number;
  wxpos: number;
  wypos: number;
  shells: number[] | null;
  electron_configuration: string | null;
  electron_configuration_semantic: string | null;
  electron_affinity: number | null;
  electronegativity_pauling: number | null;
  ionization_energies: number[] | null;
  "cpk-hex"?: string | null;
  block: string | null;
  atomic_mass_string: string | null;
  bonding_type: string | null;
  group_block: string | null;
  year_discovered: number | string | null;
  atomic_radius: number | null;
  van_der_waals_radius: number | null;
  ion_radius: number | string | null;
  oxidation_states: string | null;
  emission_wavelengths_nm: number[] | null;
}

export interface PeriodicElement extends RawElementRecord {
  atomicNumber: number | null;
  categoryId: ElementCategoryId;
  isPlaceholderRange: boolean;
}

export type PropertyId =
  | "atomic_mass"
  | "atomic_radius"
  | "covalent_radius"
  | "electronegativity"
  | "density"
  | "boil"
  | "melt"
  | "first_ionization_energy";

export type ScaleType = "linear" | "log" | "diverging";

export type HeatmapPaletteId =
  | "Viridis"
  | "Plasma"
  | "YlGnBu"
  | "RdBu"
  | "Coolwarm";

export type DataProvenanceKind = "experimental" | "synthetic" | "mixed";

export interface PropertyDefinition {
  id: PropertyId;
  label: string;
  shortLabel: string;
  unit: string;
  precision: number;
  defaultScale: ScaleType;
  defaultPalette: HeatmapPaletteId;
  provenance: DataProvenanceKind;
  description: string;
  getValue: (el: PeriodicElement) => number | null;
}

export interface TileBadge {
  id: string;
  symbol: string;
  severity: "info" | "caution" | "synthetic";
  title: string;
  message: string;
}

export type HeatmapLayout = "single" | "diagonal-2" | "quad-4";

export interface HeatmapSegmentDefinition {
  id: string;
  label: string;
  unit: string;
  precision: number;
  provenance: DataProvenanceKind;
  getValue: (el: PeriodicElement) => number | null;
}

export interface ColorScaleSpec {
  palette: HeatmapPaletteId;
  scaleType: ScaleType;
  symmetric: boolean;
  center: number;
  palette_range: [number, number];
  domainMode: "shared" | "per-segment";
}

export type HeatmapDatasetId =
  | PropertyId
  | "melting_vs_boiling"
  | "atomic_profile_quad"
  | "melting_error_models";

export interface HeatmapDatasetDefinition {
  id: HeatmapDatasetId;
  label: string;
  description: string;
  provenance: DataProvenanceKind;
  defaultLayout: HeatmapLayout;
  allowedLayouts: HeatmapLayout[];
  split_labels: string[];
  segments: HeatmapSegmentDefinition[];
  defaultColorScale: ColorScaleSpec;
  getBadges?: (el: PeriodicElement) => TileBadge[];
}

export type HistogramDatasetId =
  | "emission_spectra"
  | "ionization_ladder_hist"
  | "melting_residual_trials_synthetic";

export interface HistogramDatasetDefinition {
  id: HistogramDatasetId;
  label: string;
  xLabel: string;
  xUnit: string;
  yLabel: string;
  provenance: DataProvenanceKind;
  description: string;
  defaultBins: number;
  fixedXDomain?: [number, number];
  getSamples: (el: PeriodicElement) => number[] | null;
}

export type ScatterLineDatasetId =
  | "ionization_ladder"
  | "emission_peaks"
  | "thermal_response_synthetic";

export interface ScatterLinePoint {
  x: number;
  y: number;
}

export interface ScatterLineSeriesSpec {
  id: string;
  label: string;
  color: string;
  dashed?: boolean;
  provenance: DataProvenanceKind;
  getPoints: (el: PeriodicElement) => ScatterLinePoint[] | null;
}

export interface ScatterLineDatasetDefinition {
  id: ScatterLineDatasetId;
  label: string;
  xLabel: string;
  xUnit: string;
  yLabel: string;
  yUnit: string;
  provenance: DataProvenanceKind;
  description: string;
  defaultVariant: "scatter" | "line" | "both";
  series: ScatterLineSeriesSpec[];
}

export type DumbbellDatasetId = "melting_point_models";

export interface DumbbellModelSpec {
  id: string;
  label: string;
  shortLabel: string;
  color: string;
  provenance: "synthetic";
  description: string;
  getPredicted: (el: PeriodicElement) => number | null;
}

export interface DumbbellDatasetDefinition {
  id: DumbbellDatasetId;
  label: string;
  unit: string;
  referenceLabel: string;
  provenance: DataProvenanceKind;
  description: string;
  getReference: (el: PeriodicElement) => number | null;
  models: DumbbellModelSpec[];
  getBadges?: (el: PeriodicElement) => TileBadge[];
}

export type VisualizationMode =
  | "categories"
  | "heatmap"
  | "histogram"
  | "scatter-line"
  | "dumbbell";

export type VisualizationConfig =
  | { mode: "categories" }
  | {
      mode: "heatmap";
      datasetId: HeatmapDatasetId;
      layout: HeatmapLayout;
      scaleType: ScaleType;
      palette: HeatmapPaletteId;
      symmetric: boolean;
      center: number;
      palette_range: [number, number];
      domainMode: "shared" | "per-segment";
    }
  | {
      mode: "histogram";
      datasetId: HistogramDatasetId;
      binCount: number;
      yScale: "linear" | "log";
    }
  | {
      mode: "scatter-line";
      datasetId: ScatterLineDatasetId;
      variant: "scatter" | "line" | "both";
      visibleSeriesIds: string[];
      yScale: "linear" | "log";
    }
  | {
      mode: "dumbbell";
      datasetId: DumbbellDatasetId;
      colorByError: boolean;
      visibleModelIds: string[];
    };

export interface TooltipPayload {
  element: PeriodicElement;
  title: string;
  subtitle: string;
  provenance?: DataProvenanceKind;
  rows: Array<{
    label: string;
    value: string;
    accentColor?: string;
  }>;
  badges: TileBadge[];
}
