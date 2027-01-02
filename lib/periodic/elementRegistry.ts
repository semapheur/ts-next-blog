import rawElements from "content/data/elements.json";
import type {
  ElementCategoryId,
  ElementCategoryMeta,
  PeriodicElement,
  PropertyDefinition,
  PropertyId,
  RawElementRecord,
} from "./types";

const KJ_MOL_TO_EV = 96.48533212;

/**
 * Calibrated soft-tinted chemical family palette paired with app.css custom properties.
 * Light backgrounds keep contrast > 10:1 against #18181b; dark backgrounds keep contrast > 9:1 against #f1f5f9.
 */
export const ELEMENT_CATEGORIES: ElementCategoryMeta[] = [
  {
    id: "alkali-metal",
    rawGroupBlock: "alkali metal",
    label: "Alkali metals",
    shortLabel: "Alkali",
    cssVar: "--color-alkali-metal",
    lightBg: [220, 252, 231],
    darkBg: [20, 74, 44],
    lightBorder: [22, 163, 74],
    darkBorder: [74, 222, 128],
  },
  {
    id: "alkaline-earth-metal",
    rawGroupBlock: "alkaline earth metal",
    label: "Alkaline earth metals",
    shortLabel: "Alkaline",
    cssVar: "--color-alkaline-earth-metal",
    lightBg: [219, 234, 254],
    darkBg: [29, 58, 106],
    lightBorder: [37, 99, 235],
    darkBorder: [96, 165, 250],
  },
  {
    id: "transition-metal",
    rawGroupBlock: "transition metal",
    label: "Transition metals",
    shortLabel: "Transition",
    cssVar: "--color-transition-metal",
    lightBg: [224, 231, 255],
    darkBg: [46, 50, 98],
    lightBorder: [79, 70, 229],
    darkBorder: [129, 140, 248],
  },
  {
    id: "post-transition-metal",
    rawGroupBlock: "post-transition metal",
    label: "Post-transition metals",
    shortLabel: "Post-trans.",
    cssVar: "--color-post-transition-metal",
    lightBg: [204, 251, 241],
    darkBg: [20, 72, 68],
    lightBorder: [13, 148, 136],
    darkBorder: [45, 212, 191],
  },
  {
    id: "metalloid",
    rawGroupBlock: "metalloid",
    label: "Metalloids",
    shortLabel: "Metalloid",
    cssVar: "--color-metalloid",
    lightBg: [254, 249, 195],
    darkBg: [88, 66, 18],
    lightBorder: [202, 138, 4],
    darkBorder: [250, 204, 21],
  },
  {
    id: "diatomic-nonmetal",
    rawGroupBlock: "diatomic nonmetal",
    label: "Reactive nonmetals",
    shortLabel: "Nonmetal",
    cssVar: "--color-diatomic-nonmetal",
    lightBg: [254, 243, 199],
    darkBg: [92, 56, 18],
    lightBorder: [217, 119, 6],
    darkBorder: [251, 191, 36],
  },
  {
    id: "polyatomic-nonmetal",
    rawGroupBlock: "polyatomic nonmetal",
    label: "Polyatomic nonmetals",
    shortLabel: "Polyatomic",
    cssVar: "--color-polyatomic-nonmetal",
    lightBg: [254, 226, 226],
    darkBg: [98, 34, 34],
    lightBorder: [220, 38, 38],
    darkBorder: [248, 113, 113],
  },
  {
    id: "noble-gas",
    rawGroupBlock: "noble gas",
    label: "Noble gases",
    shortLabel: "Noble gas",
    cssVar: "--color-noble-gas",
    lightBg: [243, 232, 255],
    darkBg: [68, 38, 102],
    lightBorder: [147, 51, 234],
    darkBorder: [192, 132, 252],
  },
  {
    id: "lanthanoid",
    rawGroupBlock: "lanthanoid",
    label: "Lanthanoids",
    shortLabel: "Lanthanoid",
    cssVar: "--color-lanthanoid",
    lightBg: [224, 242, 254],
    darkBg: [24, 65, 92],
    lightBorder: [2, 132, 199],
    darkBorder: [56, 189, 248],
  },
  {
    id: "actinoid",
    rawGroupBlock: "actinoid",
    label: "Actinoids",
    shortLabel: "Actinoid",
    cssVar: "--color-actinoid",
    lightBg: [252, 231, 243],
    darkBg: [92, 31, 64],
    lightBorder: [219, 39, 119],
    darkBorder: [244, 114, 182],
  },
  {
    id: "uncategorized",
    rawGroupBlock: null,
    label: "Uncategorized / Theoretical",
    shortLabel: "Unknown",
    cssVar: "--color-uncategorized",
    lightBg: [228, 228, 231],
    darkBg: [52, 50, 56],
    lightBorder: [113, 113, 122],
    darkBorder: [161, 161, 170],
  },
];

export const CATEGORY_BY_ID: Record<ElementCategoryId, ElementCategoryMeta> =
  Object.fromEntries(ELEMENT_CATEGORIES.map((c) => [c.id, c])) as Record<
    ElementCategoryId,
    ElementCategoryMeta
  >;

export function resolveCategoryId(
  groupBlock: string | null | undefined,
): ElementCategoryId {
  if (!groupBlock) return "uncategorized";
  const normalized = groupBlock.trim().toLowerCase().replaceAll(" ", "-");
  if (normalized in CATEGORY_BY_ID) {
    return normalized as ElementCategoryId;
  }
  return "uncategorized";
}

export const ELEMENTS: PeriodicElement[] = (
  rawElements as RawElementRecord[]
).map((raw) => {
  const isPlaceholderRange =
    typeof raw.number !== "number" || !Number.isFinite(raw.number);
  return {
    ...raw,
    atomicNumber: typeof raw.number === "number" ? raw.number : null,
    categoryId: resolveCategoryId(raw.group_block),
    isPlaceholderRange,
  };
});

export const NUMERIC_ELEMENTS: PeriodicElement[] = ELEMENTS.filter(
  (el) => !el.isPlaceholderRange && el.atomicNumber !== null,
);

/**
 * Standard empirical single-bond covalent radii in Angstroms (Å)
 * (Cordero et al. 2008 / Pyykkö & Atsumi 2009). Elements without well-established
 * empirical covalent radii remain absent (null) to preserve missing-value semantics.
 */
export const COVALENT_RADIUS_ANGSTROM: Record<number, number> = {
  1: 0.31,
  2: 0.28,
  3: 1.28,
  4: 0.96,
  5: 0.84,
  6: 0.76,
  7: 0.71,
  8: 0.66,
  9: 0.57,
  10: 0.58,
  11: 1.66,
  12: 1.41,
  13: 1.21,
  14: 1.11,
  15: 1.07,
  16: 1.05,
  17: 1.02,
  18: 1.06,
  19: 2.03,
  20: 1.76,
  21: 1.7,
  22: 1.6,
  23: 1.53,
  24: 1.39,
  25: 1.39,
  26: 1.32,
  27: 1.26,
  28: 1.24,
  29: 1.32,
  30: 1.22,
  31: 1.22,
  32: 1.2,
  33: 1.19,
  34: 1.2,
  35: 1.2,
  36: 1.16,
  37: 2.2,
  38: 1.95,
  39: 1.9,
  40: 1.75,
  41: 1.64,
  42: 1.54,
  43: 1.47,
  44: 1.46,
  45: 1.42,
  46: 1.39,
  47: 1.45,
  48: 1.44,
  49: 1.42,
  50: 1.39,
  51: 1.39,
  52: 1.38,
  53: 1.39,
  54: 1.4,
  55: 2.44,
  56: 2.15,
  57: 2.07,
  58: 2.04,
  59: 2.03,
  60: 2.01,
  61: 1.99,
  62: 1.98,
  63: 1.98,
  64: 1.96,
  65: 1.94,
  66: 1.92,
  67: 1.92,
  68: 1.89,
  69: 1.9,
  70: 1.87,
  71: 1.87,
  72: 1.75,
  73: 1.7,
  74: 1.62,
  75: 1.51,
  76: 1.44,
  77: 1.41,
  78: 1.36,
  79: 1.36,
  80: 1.32,
  81: 1.45,
  82: 1.46,
  83: 1.48,
  84: 1.4,
  85: 1.5,
  86: 1.5,
  87: 2.6,
  88: 2.21,
  89: 2.15,
  90: 2.06,
  91: 2.0,
  92: 1.96,
  93: 1.9,
  94: 1.87,
  95: 1.8,
  96: 1.69,
};

export function toFiniteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export const PROPERTIES: PropertyDefinition[] = [
  {
    id: "atomic_mass",
    label: "Atomic mass",
    shortLabel: "Mass",
    unit: "u",
    precision: 3,
    defaultScale: "linear",
    defaultPalette: "Viridis",
    provenance: "experimental",
    description: "Standard relative atomic mass in unified atomic mass units (u).",
    getValue: (el) =>
      el.isPlaceholderRange ? null : toFiniteOrNull(el.atomic_mass),
  },
  {
    id: "atomic_radius",
    label: "Atomic radius",
    shortLabel: "Atomic r",
    unit: "Å",
    precision: 2,
    defaultScale: "linear",
    defaultPalette: "Viridis",
    provenance: "experimental",
    description: "Calculated/empirical atomic radius converted from pm to Å.",
    getValue: (el) => {
      if (el.isPlaceholderRange) return null;
      const pm = toFiniteOrNull(el.atomic_radius);
      return pm === null ? null : pm / 100;
    },
  },
  {
    id: "covalent_radius",
    label: "Covalent radius",
    shortLabel: "Covalent r",
    unit: "Å",
    precision: 2,
    defaultScale: "linear",
    defaultPalette: "Viridis",
    provenance: "experimental",
    description: "Single-bond empirical covalent radius in Å (Cordero et al.).",
    getValue: (el) => {
      if (el.isPlaceholderRange || el.atomicNumber === null) return null;
      return toFiniteOrNull(COVALENT_RADIUS_ANGSTROM[el.atomicNumber]);
    },
  },
  {
    id: "electronegativity",
    label: "Electronegativity",
    shortLabel: "χ (Pauling)",
    unit: "Pauling",
    precision: 2,
    defaultScale: "linear",
    defaultPalette: "Plasma",
    provenance: "experimental",
    description: "Pauling electronegativity scale (dimensionless).",
    getValue: (el) =>
      el.isPlaceholderRange
        ? null
        : toFiniteOrNull(el.electronegativity_pauling),
  },
  {
    id: "density",
    label: "Density",
    shortLabel: "Density",
    unit: "g/cm³",
    precision: 3,
    defaultScale: "log",
    defaultPalette: "YlGnBu",
    provenance: "experimental",
    description: "Mass density at STP (g/cm³; gases span several orders below solids).",
    getValue: (el) =>
      el.isPlaceholderRange ? null : toFiniteOrNull(el.density),
  },
  {
    id: "boil",
    label: "Boiling point",
    shortLabel: "Boil",
    unit: "K",
    precision: 1,
    defaultScale: "linear",
    defaultPalette: "Plasma",
    provenance: "experimental",
    description: "Normal boiling point in Kelvin (K).",
    getValue: (el) => (el.isPlaceholderRange ? null : toFiniteOrNull(el.boil)),
  },
  {
    id: "melt",
    label: "Melting point",
    shortLabel: "Melt",
    unit: "K",
    precision: 1,
    defaultScale: "linear",
    defaultPalette: "Plasma",
    provenance: "experimental",
    description: "Normal melting point in Kelvin (K).",
    getValue: (el) => (el.isPlaceholderRange ? null : toFiniteOrNull(el.melt)),
  },
  {
    id: "first_ionization_energy",
    label: "First ionization energy",
    shortLabel: "IE₁",
    unit: "eV",
    precision: 2,
    defaultScale: "linear",
    defaultPalette: "Viridis",
    provenance: "experimental",
    description: "First ionization potential converted from kJ/mol to electronvolts (eV).",
    getValue: (el) => {
      if (el.isPlaceholderRange) return null;
      const firstKjMol = toFiniteOrNull(el.ionization_energies?.[0]);
      return firstKjMol === null ? null : firstKjMol / KJ_MOL_TO_EV;
    },
  },
];

export const PROPERTY_BY_ID: Record<PropertyId, PropertyDefinition> =
  Object.fromEntries(PROPERTIES.map((p) => [p.id, p])) as Record<
    PropertyId,
    PropertyDefinition
  >;

export function getIonizationEnergiesEv(el: PeriodicElement): number[] | null {
  if (el.isPlaceholderRange || !Array.isArray(el.ionization_energies)) {
    return null;
  }
  const ev = el.ionization_energies
    .map((v) => toFiniteOrNull(v))
    .filter((v): v is number => v !== null)
    .map((v) => v / KJ_MOL_TO_EV);
  return ev.length > 0 ? ev : null;
}

export function formatPropertyValue(
  value: number | null | undefined,
  unit: string,
  precision = 2,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Missing";
  }
  const formatted =
    Math.abs(value) > 0 && Math.abs(value) < 0.01
      ? value.toExponential(2)
      : value.toFixed(precision);
  return unit ? `${formatted} ${unit}` : formatted;
}
