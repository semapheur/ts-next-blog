import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DUMBBELL_DATASET_BY_ID,
  getMeltingPointError,
  HEATMAP_DATASET_BY_ID,
  HISTOGRAM_DATASET_BY_ID,
  predictSyntheticMeltingPoint,
  SCATTER_LINE_DATASET_BY_ID,
} from "./benchmarkDatasets";
import {
  ELEMENT_CATEGORIES,
  ELEMENTS,
  NUMERIC_ELEMENTS,
  PROPERTIES,
  PROPERTY_BY_ID,
  resolveCategoryId,
} from "./elementRegistry";
import {
  applyPaletteRange,
  computeSharedDumbbellScale,
  computeSharedHeatmapScale,
  computeSharedHistogramScale,
  computeSharedScatterScale,
  normalizeScalarValue,
  relativeLuminance,
  samplePaletteRgb,
} from "./scaleEngine";

function contrastRatio(rgbA: [number, number, number], rgbB: [number, number, number]) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

describe("Element Registry & Category Contrast", () => {
  it("loads 118+ numeric elements and 2 lanthanoid/actinoid placeholder ranges", () => {
    assert.ok(NUMERIC_ELEMENTS.length >= 118);
    const placeholders = ELEMENTS.filter((e) => e.isPlaceholderRange);
    assert.equal(placeholders.length, 2);
    assert.deepEqual(
      placeholders.map((p) => String(p.number)).sort(),
      ["57-71", "89-103"],
    );
  });

  it("maps all 11 categories cleanly and maintains >= 4.5:1 AA contrast in light and dark mode", () => {
    assert.equal(resolveCategoryId(null), "uncategorized");
    assert.equal(resolveCategoryId("noble gas"), "noble-gas");

    const lightText: [number, number, number] = [24, 24, 27];
    const darkText: [number, number, number] = [241, 245, 249];

    for (const cat of ELEMENT_CATEGORIES) {
      const lightCR = contrastRatio(cat.lightBg, lightText);
      const darkCR = contrastRatio(cat.darkBg, darkText);
      assert.ok(
        lightCR >= 4.5,
        `Light mode contrast too low for ${cat.id}: ${lightCR.toFixed(2)}`,
      );
      assert.ok(
        darkCR >= 4.5,
        `Dark mode contrast too low for ${cat.id}: ${darkCR.toFixed(2)}`,
      );
    }
  });

  it("exposes all 8 required scalar properties with units and distinguishes missing from zero", () => {
    const ids = PROPERTIES.map((p) => p.id);
    assert.deepEqual(ids, [
      "atomic_mass",
      "atomic_radius",
      "covalent_radius",
      "electronegativity",
      "density",
      "boil",
      "melt",
      "first_ionization_energy",
    ]);

    assert.equal(PROPERTY_BY_ID.atomic_mass.unit, "u");
    assert.equal(PROPERTY_BY_ID.atomic_radius.unit, "Å");
    assert.equal(PROPERTY_BY_ID.covalent_radius.unit, "Å");
    assert.equal(PROPERTY_BY_ID.density.unit, "g/cm³");
    assert.equal(PROPERTY_BY_ID.boil.unit, "K");
    assert.equal(PROPERTY_BY_ID.melt.unit, "K");
    assert.equal(PROPERTY_BY_ID.first_ionization_energy.unit, "eV");

    // Zero is valid and maps to 0.5 in symmetric diverging [-100, 100]; null stays null
    assert.equal(normalizeScalarValue(null, [-100, 100], "diverging", true, 0), null);
    assert.equal(normalizeScalarValue(0, [-100, 100], "diverging", true, 0), 0.5);
  });
});

describe("Scale Engine & Melting Point Error Semantics", () => {
  it("supports palette_range [1, 0] reversal on RdBu so negative=blue, 0=neutral, positive=red", () => {
    assert.equal(applyPaletteRange(0, [1, 0]), 1);
    assert.equal(applyPaletteRange(0.5, [1, 0]), 0.5);
    assert.equal(applyPaletteRange(1, [1, 0]), 0);

    const negRgb = samplePaletteRgb("RdBu", 0, [1, 0]);
    const zeroRgb = samplePaletteRgb("RdBu", 0.5, [1, 0]);
    const posRgb = samplePaletteRgb("RdBu", 1, [1, 0]);

    assert.ok(negRgb[2] > negRgb[0], "Negative normalized 0 with [1,0] must be blue");
    assert.equal(zeroRgb[0], 247);
    assert.equal(zeroRgb[1], 247);
    assert.equal(zeroRgb[2], 247);
    assert.ok(posRgb[0] > posRgb[2], "Positive normalized 1 with [1,0] must be red");
  });

  it("computes Error = Predicted - Experimental (K) and preserves exact zeros & symmetric domains", () => {
    const ds = HEATMAP_DATASET_BY_ID.melting_error_models;
    assert.equal(ds.defaultColorScale.palette, "RdBu");
    assert.equal(ds.defaultColorScale.symmetric, true);
    assert.deepEqual(ds.defaultColorScale.palette_range, [1, 0]);

    const silicon = ELEMENTS.find((e) => e.atomicNumber === 14)!;
    assert.equal(getMeltingPointError(silicon, "model_a"), 0);

    const iron = ELEMENTS.find((e) => e.atomicNumber === 26)!;
    assert.equal(getMeltingPointError(iron, "model_a"), 0);
    assert.equal(
      predictSyntheticMeltingPoint(iron, "model_a"),
      iron.melt,
    );

    const scale = computeSharedHeatmapScale(
      ELEMENTS,
      ds,
      4,
      ds.defaultColorScale,
    );
    const domain = scale.segmentDomains[0]!;
    assert.ok(domain !== null);
    assert.equal(Number((domain[0] + domain[1]).toFixed(6)), 0);

    const siTile = scale.tilesByElementKey.get("14")!;
    assert.deepEqual(siTile.segments[0].rgb, [247, 247, 247]);

    // Unmeasured melting point produces null error and badge "?"
    const uue = ELEMENTS.find((e) => e.atomicNumber === 119)!;
    const uueTile = scale.tilesByElementKey.get("119")!;
    assert.equal(uueTile.segments[0].rawValue, null);
    assert.equal(uueTile.segments[0].fillCss, null);

    const he = ELEMENTS.find((e) => e.atomicNumber === 2)!;
    const carbon = ELEMENTS.find((e) => e.atomicNumber === 6)!;
    assert.equal(ds.getBadges?.(he)[0]?.symbol, "P*");
    assert.equal(ds.getBadges?.(carbon)[0]?.symbol, "Δ");
    assert.equal(ds.getBadges?.(uue)[0]?.symbol, "?");
  });

  it("enforces globally shared histogram bin edges, scatter axes, and dumbbell error lanes", () => {
    const histDs = HISTOGRAM_DATASET_BY_ID.emission_spectra;
    const histScale = computeSharedHistogramScale(ELEMENTS, histDs, 8, "linear");
    assert.deepEqual(histScale.xDomain, [380, 750]);
    assert.equal(histScale.binEdges.length, 9);

    const scatterDs = SCATTER_LINE_DATASET_BY_ID.ionization_ladder;
    const scatterScale = computeSharedScatterScale(
      ELEMENTS,
      scatterDs,
      ["exp_ie", "syn_screening"],
      "log",
    );
    assert.ok(scatterScale.xDomain !== null && scatterScale.yDomain !== null);
    assert.ok(scatterScale.yDomain[0] > 0);

    const dbDs = DUMBBELL_DATASET_BY_ID.melting_point_models;
    const dbScale = computeSharedDumbbellScale(
      ELEMENTS,
      dbDs,
      ["model_a", "model_b", "model_c"],
      true,
    );
    assert.ok(dbScale.xDomain !== null);
    const cuTile = dbScale.tilesByElementKey.get("29")!;
    const cuModelB = cuTile.entries.find((e) => e.modelId === "model_b")!;
    assert.equal(cuModelB.error, 0);
  });
});
