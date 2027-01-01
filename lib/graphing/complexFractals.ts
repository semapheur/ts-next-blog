import {
  cAbs,
  cAdd,
  cDiv,
  cIsFinite,
  cMul,
  cSub,
  compileComplexFractalExpression,
  type CompiledComplexFractalExpression,
  type ComplexFractalFastStepEvaluator,
  type ComplexFractalSymbolContext,
} from "./complexEngine";
import { getRampDef, makeRamp } from "./ramp";
import type {
  Complex,
  ComplexDomainScenePayload,
  ComplexFractalCategory,
  ComplexFractalConfig,
  ComplexFractalHeightMode,
  ComplexFractalPreset,
  ComplexRenderConfig,
} from "./complexTypes";

export const FRACTAL_RESERVED_SYMBOLS = new Set([
  "z",
  "c",
  "p",
  "a",
  "z_prev",
  "zprev",
]);

export const COMPLEX_FRACTAL_CATEGORY_LABELS: Record<
  ComplexFractalCategory,
  string
> = {
  mandelbrot: "Mandelbrot Family",
  julia: "Julia Family",
  rootFinding: "Newton & Root-Finding Fractals",
};

export const COMPLEX_FRACTAL_PRESETS: ComplexFractalPreset[] = [
  // ── Mandelbrot Family (Parameter Plane) ──────────────────────────────────
  {
    id: "mandelbrot",
    category: "mandelbrot",
    name: "Mandelbrot set",
    formulaLabel: "zₙ₊₁ = zₙ² + c",
    description: "Connectedness locus for quadratic maps starting from z₀ = 0.",
    characteristics:
      "Main cardioid of period-1 fixed points, period-doubling bulbs, self-similar baby Mandelbrot islands, and Hausdorff-dimension-2 boundary.",
    suggestedRamp: "turbo",
    config: {
      category: "mandelbrot",
      planeRole: "parameter",
      method: "escapeTime",
      formula: "z^2 + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: 0, im: 0 },
      p: { re: 2, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: true,
      usesPrevState: false,
      maxIterations: 180,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.25, xMax: 0.95, yMin: -1.35, yMax: 1.35 },
    },
  },
  {
    id: "multibrot",
    category: "mandelbrot",
    name: "Multibrot sets",
    formulaLabel: "zₙ₊₁ = zₙᵖ + c",
    description:
      "Generalized power-p Mandelbrot parameter plane (p = 3 default).",
    characteristics:
      "Exhibits (p − 1)-fold rotational symmetry for integer p > 1 and branch-cut discontinuities along non-integer exponents.",
    suggestedRamp: "plasma",
    config: {
      category: "mandelbrot",
      planeRole: "parameter",
      method: "escapeTime",
      formula: "z^p + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: 0, im: 0 },
      p: { re: 3, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: true,
      usesPrevState: false,
      maxIterations: 150,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -1.7, xMax: 1.7, yMin: -1.55, yMax: 1.55 },
    },
  },
  {
    id: "burning-ship",
    category: "mandelbrot",
    name: "Burning Ship fractal",
    formulaLabel: "zₙ₊₁ = (|Re zₙ| + i|Im zₙ|)² + c",
    description:
      "Non-holomorphic quadratic iteration taking component-wise absolute values.",
    characteristics:
      "Breaks conformal symmetry with a prominent western spire and asymmetric needle filaments.",
    suggestedRamp: "inferno",
    config: {
      category: "mandelbrot",
      planeRole: "parameter",
      method: "escapeTime",
      formula: "(abs(re(z)) + i * abs(im(z)))^2 + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: 0, im: 0 },
      p: { re: 2, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: true,
      usesPrevState: false,
      maxIterations: 160,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.15, xMax: 1.25, yMin: -1.9, yMax: 0.85 },
    },
  },
  {
    id: "tricorn",
    category: "mandelbrot",
    name: "Tricorn (Mandelbar)",
    formulaLabel: "zₙ₊₁ = conj(zₙ)² + c",
    description:
      "Antiholomorphic quadratic parameter space with 3-cornered symmetry.",
    characteristics:
      "Period-2 bulbs contain non-locally connected boundaries and miniature tricorns along 3-fold horns.",
    suggestedRamp: "viridis",
    config: {
      category: "mandelbrot",
      planeRole: "parameter",
      method: "escapeTime",
      formula: "conj(z)^2 + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: 0, im: 0 },
      p: { re: 2, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: true,
      usesPrevState: false,
      maxIterations: 160,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.35, xMax: 1.85, yMin: -1.75, yMax: 1.75 },
    },
  },
  {
    id: "celtic-mandelbrot",
    category: "mandelbrot",
    name: "Celtic Mandelbrot",
    formulaLabel: "zₙ₊₁ = |Re(zₙ²)| + i·Im(zₙ²) + c",
    description:
      "Quadratic escape-time fractal taking the absolute value of Re(z²) before adding c.",
    characteristics:
      "Produces sharp knot-like creases and mirrored eastern arcs blended with classical Mandelbrot bulbs.",
    suggestedRamp: "magma",
    config: {
      category: "mandelbrot",
      planeRole: "parameter",
      method: "escapeTime",
      formula: "abs(re(z^2)) + i * im(z^2) + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: 0, im: 0 },
      p: { re: 2, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: true,
      usesPrevState: false,
      maxIterations: 160,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.2, xMax: 1.35, yMin: -1.5, yMax: 1.5 },
    },
  },
  {
    id: "perpendicular-burning-ship",
    category: "mandelbrot",
    name: "Perpendicular Burning Ship",
    formulaLabel: "zₙ₊₁ = (Re zₙ + i|Im zₙ|)² + c",
    description:
      "Burning Ship variant folding only the imaginary component into the upper half-plane.",
    characteristics:
      "Maintains exact symmetry across the real axis while generating narrow perpendicular spires and swept wings.",
    suggestedRamp: "inferno",
    config: {
      category: "mandelbrot",
      planeRole: "parameter",
      method: "escapeTime",
      formula: "(re(z) + i * abs(im(z)))^2 + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: 0, im: 0 },
      p: { re: 2, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: true,
      usesPrevState: false,
      maxIterations: 160,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.2, xMax: 1.3, yMin: -1.65, yMax: 1.65 },
    },
  },

  // ── Julia Family (Dynamical Plane) ───────────────────────────────────────
  {
    id: "julia-quadratic",
    category: "julia",
    name: "Quadratic Julia",
    formulaLabel: "zₙ₊₁ = zₙ² + c",
    description:
      "Dynamical plane of filled Julia sets for fixed complex constant c.",
    characteristics:
      "Connected when c lies inside the Mandelbrot set and Cantor dust outside; default c = −0.7454 + 0.113i forms tight Seahorse spirals.",
    suggestedRamp: "turbo",
    config: {
      category: "julia",
      planeRole: "dynamical",
      method: "escapeTime",
      formula: "z^2 + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: -0.7454, im: 0.113 },
      p: { re: 2, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: false,
      maxIterations: 200,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -1.75, xMax: 1.75, yMin: -1.45, yMax: 1.45 },
    },
  },
  {
    id: "julia-multibrot",
    category: "julia",
    name: "Multibrot Julia",
    formulaLabel: "zₙ₊₁ = zₙᵖ + c",
    description:
      "Higher-degree dynamical Julia set with configurable exponent p and shift c.",
    characteristics:
      "Displays p-fold rotational symmetry about the origin with lacy branching arms governed by parameter c.",
    suggestedRamp: "plasma",
    config: {
      category: "julia",
      planeRole: "dynamical",
      method: "escapeTime",
      formula: "z^p + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: 0.4, im: 0.25 },
      p: { re: 3, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: false,
      maxIterations: 160,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -1.6, xMax: 1.6, yMin: -1.45, yMax: 1.45 },
    },
  },
  {
    id: "julia-burning-ship",
    category: "julia",
    name: "Burning Ship Julia",
    formulaLabel: "zₙ₊₁ = (|Re zₙ| + i|Im zₙ|)² + c",
    description:
      "Filled dynamical set generated by Burning Ship folding with fixed constant c.",
    characteristics:
      "Non-analytic folding produces intricate kite-like lattices and sharp cusps along coordinate reflections.",
    suggestedRamp: "inferno",
    config: {
      category: "julia",
      planeRole: "dynamical",
      method: "escapeTime",
      formula: "(abs(re(z)) + i * abs(im(z)))^2 + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: -0.45, im: -0.55 },
      p: { re: 2, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: false,
      maxIterations: 160,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -1.85, xMax: 1.85, yMin: -1.55, yMax: 1.55 },
    },
  },
  {
    id: "julia-tricorn",
    category: "julia",
    name: "Tricorn Julia",
    formulaLabel: "zₙ₊₁ = conj(zₙ)² + c",
    description:
      "Dynamical Julia set for the antiholomorphic conjugate squaring map.",
    characteristics:
      "Combines orientation-reversing dynamics with intricate triangular and twisted spiral components.",
    suggestedRamp: "viridis",
    config: {
      category: "julia",
      planeRole: "dynamical",
      method: "escapeTime",
      formula: "conj(z)^2 + c",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: -0.3, im: 0.6 },
      p: { re: 2, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: false,
      maxIterations: 160,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -1.8, xMax: 1.8, yMin: -1.55, yMax: 1.55 },
    },
  },
  {
    id: "julia-phoenix",
    category: "julia",
    name: "Phoenix Julia",
    formulaLabel: "zₙ₊₁ = zₙ² + c + p·zₙ₋₁",
    description:
      "Two-step recurrence coupling the current state zₙ with memory term p·zₙ₋₁.",
    characteristics:
      "Default c = 0.5667, p = −0.5 forms feathered multi-lobed wings around a hollow interior lattice.",
    suggestedRamp: "magma",
    config: {
      category: "julia",
      planeRole: "dynamical",
      method: "escapeTime",
      formula: "z^2 + c + p * z_prev",
      derivFormula: "",
      secondDerivFormula: "",
      c: { re: 0.5667, im: 0 },
      p: { re: -0.5, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: true,
      maxIterations: 160,
      escapeRadius: 16,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -1.65, xMax: 1.65, yMin: -1.55, yMax: 1.55 },
    },
  },

  // ── Newton and Root-Finding Fractals ─────────────────────────────────────
  {
    id: "newton-cubic",
    category: "rootFinding",
    name: "Newton–Raphson (z³ − 1)",
    formulaLabel: "f(z) = z³ − 1",
    description:
      "Basins of convergence toward the three cube roots of unity under Newton's method.",
    characteristics:
      "Every boundary point is common to all three Fatou basins (Julia set Wada property).",
    suggestedRamp: "turbo",
    config: {
      category: "rootFinding",
      planeRole: "rootFinding",
      method: "newton",
      formula: "z^3 - 1",
      derivFormula: "3 * z^2",
      secondDerivFormula: "6 * z",
      c: { re: 0, im: 0 },
      p: { re: 3, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: false,
      maxIterations: 64,
      escapeRadius: 1e6,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.1, xMax: 2.1, yMin: -1.75, yMax: 1.75 },
    },
  },
  {
    id: "newton-quartic",
    category: "rootFinding",
    name: "Newton–Raphson (z⁴ − 1)",
    formulaLabel: "f(z) = z⁴ − 1",
    description:
      "Four root basins converging to ±1 and ±i with braided axial boundaries.",
    characteristics:
      "Displays 4-fold symmetry with swirling chaotic zones along the diagonals y = ±x.",
    suggestedRamp: "turbo",
    config: {
      category: "rootFinding",
      planeRole: "rootFinding",
      method: "newton",
      formula: "z^4 - 1",
      derivFormula: "4 * z^3",
      secondDerivFormula: "12 * z^2",
      c: { re: 0, im: 0 },
      p: { re: 4, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: false,
      maxIterations: 64,
      escapeRadius: 1e6,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.0, xMax: 2.0, yMin: -1.7, yMax: 1.7 },
    },
  },
  {
    id: "newton-quintic",
    category: "rootFinding",
    name: "Newton–Raphson (z⁵ − 1)",
    formulaLabel: "f(z) = z⁵ − 1",
    description:
      "Five root-finding basins arranged with pentagonal symmetry around z = 0.",
    characteristics:
      "Produces dense 5-rayed stars and nested flower chains along the five basin separators.",
    suggestedRamp: "turbo",
    config: {
      category: "rootFinding",
      planeRole: "rootFinding",
      method: "newton",
      formula: "z^5 - 1",
      derivFormula: "5 * z^4",
      secondDerivFormula: "20 * z^3",
      c: { re: 0, im: 0 },
      p: { re: 5, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: false,
      maxIterations: 72,
      escapeRadius: 1e6,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.0, xMax: 2.0, yMin: -1.7, yMax: 1.7 },
    },
  },
  {
    id: "newton-general",
    category: "rootFinding",
    name: "Newton (z³ − 2z + 2)",
    formulaLabel: "f(z) = z³ − 2z + 2",
    description:
      "Generalized Newton fractal showcasing both root basins and non-convergent islands.",
    characteristics:
      "Contains an attracting period-2 cycle near z = 0 alongside standard root basins.",
    suggestedRamp: "viridis",
    config: {
      category: "rootFinding",
      planeRole: "rootFinding",
      method: "newton",
      formula: "z^3 - 2*z + 2",
      derivFormula: "3 * z^2 - 2",
      secondDerivFormula: "6 * z",
      c: { re: 0, im: 0 },
      p: { re: 3, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: false,
      maxIterations: 72,
      escapeRadius: 1e6,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.4, xMax: 2.4, yMin: -2.0, yMax: 2.0 },
    },
  },
  {
    id: "nova",
    category: "rootFinding",
    name: "Nova fractal",
    formulaLabel: "zₙ₊₁ = zₙ − a·f(zₙ)/f'(zₙ) + c",
    description:
      "Generalized relaxed Newton iteration with additive parameter c in the parameter plane.",
    characteristics:
      "Hybridizes Mandelbrot-style mini-buds along the real axis with three-way Newton arms radiating from z₀ = 1.",
    suggestedRamp: "plasma",
    config: {
      category: "rootFinding",
      planeRole: "parameter",
      method: "nova",
      formula: "z^3 - 1",
      derivFormula: "3 * z^2",
      secondDerivFormula: "6 * z",
      c: { re: 0, im: 0 },
      p: { re: 3, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 1, im: 0 },
      usePixelAsC: true,
      usesPrevState: false,
      maxIterations: 80,
      escapeRadius: 1e5,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -1.8, xMax: 1.8, yMin: -1.55, yMax: 1.55 },
    },
  },
  {
    id: "halley",
    category: "rootFinding",
    name: "Halley fractal",
    formulaLabel: "zₙ₊₁ = zₙ − 2ff' / (2(f')² − ff'')",
    description:
      "Third-order Halley root-finding method using first and second complex derivatives.",
    characteristics:
      "Cubically convergent near simple roots with broader petals and intricate multi-lobed basin boundaries.",
    suggestedRamp: "turbo",
    config: {
      category: "rootFinding",
      planeRole: "rootFinding",
      method: "halley",
      formula: "z^3 - 1",
      derivFormula: "3 * z^2",
      secondDerivFormula: "6 * z",
      c: { re: 0, im: 0 },
      p: { re: 3, im: 0 },
      relaxation: { re: 1, im: 0 },
      z0: { re: 0, im: 0 },
      usePixelAsC: false,
      usesPrevState: false,
      maxIterations: 52,
      escapeRadius: 1e6,
      convergenceTolerance: 1e-4,
      recommendedViewport: { xMin: -2.2, xMax: 2.2, yMin: -1.85, yMax: 1.85 },
    },
  },
];

export const DEFAULT_COMPLEX_FRACTAL_CONFIG: ComplexFractalConfig =
  makeFractalConfigFromPreset(COMPLEX_FRACTAL_PRESETS[0]);

export function getFractalPresetById(
  id: string | null | undefined,
): ComplexFractalPreset | null {
  if (!id) return null;
  return COMPLEX_FRACTAL_PRESETS.find((p) => p.id === id) ?? null;
}

export function makeFractalConfigFromPreset(
  preset: ComplexFractalPreset,
  prev?: Partial<ComplexFractalConfig>,
): ComplexFractalConfig {
  return {
    ...preset.config,
    c: { ...preset.config.c },
    p: { ...preset.config.p },
    relaxation: { ...preset.config.relaxation },
    z0: { ...preset.config.z0 },
    recommendedViewport: { ...preset.config.recommendedViewport },
    presetId: preset.id,
    colorRamp: prev?.colorRamp ?? preset.suggestedRamp ?? "turbo",
    reverseRamp: prev?.reverseRamp ?? false,
    colorCycles: prev?.colorCycles ?? 1.5,
    smoothColoring: prev?.smoothColoring ?? true,
    interiorMode: prev?.interiorMode ?? "black",
    rootColorMode: prev?.rootColorMode ?? "basinHue",
    convergenceShading: prev?.convergenceShading ?? true,
    convergenceStrength: prev?.convergenceStrength ?? 0.65,
    heightMode:
      preset.config.method === "escapeTime"
        ? prev?.heightMode === "logEscape" ||
          prev?.heightMode === "smoothEscape"
          ? prev.heightMode
          : "smoothEscape"
        : prev?.heightMode === "basin" || prev?.heightMode === "convergence"
          ? prev.heightMode
          : "convergence",
  };
}

export interface CompiledComplexFractal {
  ok: boolean;
  stepCompiled: CompiledComplexFractalExpression;
  derivCompiled: CompiledComplexFractalExpression | null;
  secondDerivCompiled: CompiledComplexFractalExpression | null;
  hasExplicitDeriv: boolean;
  hasExplicitSecondDeriv: boolean;
  usesPrevState: boolean;
  exprKey: string;
  error: string | null;
}

export function compileComplexFractal(
  cfg: ComplexFractalConfig,
  paramValues?: Record<string, number>,
): CompiledComplexFractal {
  const stepCompiled = compileComplexFractalExpression(
    cfg.formula,
    paramValues,
  );
  const derivTrim = cfg.derivFormula.trim();
  const secondTrim = cfg.secondDerivFormula.trim();

  const derivCompiled =
    cfg.method !== "escapeTime" && derivTrim.length > 0
      ? compileComplexFractalExpression(derivTrim, paramValues)
      : null;
  const secondDerivCompiled =
    cfg.method === "halley" && secondTrim.length > 0
      ? compileComplexFractalExpression(secondTrim, paramValues)
      : null;

  const hasExplicitDeriv = Boolean(derivCompiled?.ok && derivCompiled.wgslExpr);
  const hasExplicitSecondDeriv = Boolean(
    secondDerivCompiled?.ok && secondDerivCompiled.wgslExpr,
  );
  const usesPrevState = cfg.usesPrevState || stepCompiled.usesPrevState;

  const paramKey = paramValues
    ? Object.keys(paramValues)
        .sort()
        .map((k) => `${k}=${paramValues[k]}`)
        .join(",")
    : "";

  const ok =
    stepCompiled.ok &&
    (!derivCompiled || derivCompiled.ok) &&
    (!secondDerivCompiled || secondDerivCompiled.ok);

  const error =
    stepCompiled.error ??
    derivCompiled?.error ??
    secondDerivCompiled?.error ??
    null;

  const exprKey = [
    "fractal",
    cfg.method,
    cfg.usePixelAsC ? "pixC" : "pixZ",
    usesPrevState ? "prev" : "noprev",
    stepCompiled.expression,
    hasExplicitDeriv ? derivCompiled!.expression : "auto_df",
    hasExplicitSecondDeriv ? secondDerivCompiled!.expression : "auto_ddf",
    paramKey,
  ].join("||");

  return {
    ok,
    stepCompiled,
    derivCompiled,
    secondDerivCompiled,
    hasExplicitDeriv,
    hasExplicitSecondDeriv,
    usesPrevState,
    exprKey,
    error,
  };
}

export function buildFractalScenePayload(
  compiled: CompiledComplexFractal,
  cfg: ComplexFractalConfig,
  renderConfig: ComplexRenderConfig,
  fallback?: CompiledComplexFractal | null,
): ComplexDomainScenePayload | null {
  const active = compiled.ok ? compiled : fallback;
  if (!active || !active.ok) return null;
  return {
    exprKey: active.exprKey,
    wgslExpr: active.stepCompiled.wgslExpr,
    glslExpr: active.stepCompiled.glslExpr,
    config: renderConfig,
    knownNonHolomorphic: active.stepCompiled.meta.usesNonHolomorphic,
    fractal: {
      method: cfg.method,
      usePixelAsC: cfg.usePixelAsC,
      usesPrevState: active.usesPrevState,
      hasExplicitDeriv: active.hasExplicitDeriv,
      hasExplicitSecondDeriv: active.hasExplicitSecondDeriv,
      stepWgsl: active.stepCompiled.wgslExpr,
      stepGlsl: active.stepCompiled.glslExpr,
      derivWgsl: active.hasExplicitDeriv
        ? active.derivCompiled!.wgslExpr
        : "vec2f(0.0, 0.0)",
      derivGlsl: active.hasExplicitDeriv
        ? active.derivCompiled!.glslExpr
        : "vec2(0.0, 0.0)",
      secondDerivWgsl: active.hasExplicitSecondDeriv
        ? active.secondDerivCompiled!.wgslExpr
        : "vec2f(0.0, 0.0)",
      secondDerivGlsl: active.hasExplicitSecondDeriv
        ? active.secondDerivCompiled!.glslExpr
        : "vec2(0.0, 0.0)",
      config: cfg,
    },
  };
}

// ============================================================================
// CPU Fractal Point Evaluation (Hover Inspection + 3D Relief Surface Heights)
// ============================================================================

export interface FractalPointEvaluation {
  status: "escaped" | "interior" | "converged" | "diverged" | "unconverged";
  iterations: number;
  smoothIter: number;
  finalZ: Complex;
  lastDelta: number;
  escaped: boolean;
  converged: boolean;
}

export function evaluateFractalPoint(
  compiled: CompiledComplexFractal,
  cfg: ComplexFractalConfig,
  zPixel: Complex,
): FractalPointEvaluation {
  if (!compiled.ok || !compiled.stepCompiled.evaluator) {
    return {
      status: "interior",
      iterations: 0,
      smoothIter: 0,
      finalZ: zPixel,
      lastDelta: 0,
      escaped: false,
      converged: false,
    };
  }

  const fEval = compiled.stepCompiled.evaluator;
  const dfEval = compiled.hasExplicitDeriv
    ? compiled.derivCompiled!.evaluator
    : null;
  const ddfEval = compiled.hasExplicitSecondDeriv
    ? compiled.secondDerivCompiled!.evaluator
    : null;

  const maxIter = Math.max(4, Math.min(2000, Math.round(cfg.maxIterations)));
  const escapeR = Math.max(2, cfg.escapeRadius);
  const escapeR2 = escapeR * escapeR;
  const tol = Math.max(1e-9, cfg.convergenceTolerance);

  let z: Complex = cfg.usePixelAsC ? { ...cfg.z0 } : { ...zPixel };
  let zPrev: Complex = { re: 0, im: 0 };
  const ctx: ComplexFractalSymbolContext = {
    c: cfg.usePixelAsC ? zPixel : cfg.c,
    p: cfg.p,
    a: cfg.relaxation,
    z_prev: zPrev,
  };

  if (cfg.method === "escapeTime") {
    let iter = 0;
    for (let i = 0; i < maxIter; i++) {
      ctx.z_prev = zPrev;
      const next = fEval(z, ctx);
      if (!cIsFinite(next)) {
        return {
          status: "escaped",
          iterations: i + 1,
          smoothIter: i + 1,
          finalZ: z,
          lastDelta: Number.POSITIVE_INFINITY,
          escaped: true,
          converged: false,
        };
      }
      zPrev = z;
      z = next;
      iter = i + 1;
      const r2 = z.re * z.re + z.im * z.im;
      if (r2 > escapeR2) {
        let smoothIter = iter;
        if (cfg.smoothColoring) {
          const deg = Math.max(
            1.15,
            Math.abs(cfg.p.re) > 1.05 ? Math.abs(cfg.p.re) : 2,
          );
          const r = Math.sqrt(r2);
          const nu =
            Math.log(
              Math.max(
                1.0001,
                Math.log(Math.max(1.0001, r)) / Math.log(escapeR),
              ),
            ) / Math.log(deg);
          if (Number.isFinite(nu)) {
            smoothIter = Math.max(0, iter + 1 - nu);
          }
        }
        return {
          status: "escaped",
          iterations: iter,
          smoothIter,
          finalZ: z,
          lastDelta: cAbs(cSub(z, zPrev)),
          escaped: true,
          converged: false,
        };
      }
    }
    return {
      status: "interior",
      iterations: maxIter,
      smoothIter: maxIter,
      finalZ: z,
      lastDelta: cAbs(cSub(z, zPrev)),
      escaped: false,
      converged: false,
    };
  }

  // Root-finding methods: Newton, Nova, Halley
  const evalDf = (val: Complex): Complex => {
    if (dfEval) return dfEval(val, ctx);
    const h = Math.max(1e-5, 1e-4 * (1 + cAbs(val)));
    const fp = fEval({ re: val.re + h, im: val.im }, ctx);
    const fm = fEval({ re: val.re - h, im: val.im }, ctx);
    const inv = 0.5 / h;
    return { re: (fp.re - fm.re) * inv, im: (fp.im - fm.im) * inv };
  };

  const evalDdf = (val: Complex, fVal: Complex): Complex => {
    if (ddfEval) return ddfEval(val, ctx);
    const h = Math.max(2e-4, 4e-4 * (1 + cAbs(val)));
    const fp = fEval({ re: val.re + h, im: val.im }, ctx);
    const fm = fEval({ re: val.re - h, im: val.im }, ctx);
    const invH2 = 1 / (h * h);
    return {
      re: (fp.re - 2 * fVal.re + fm.re) * invH2,
      im: (fp.im - 2 * fVal.im + fm.im) * invH2,
    };
  };

  let lastDelta = 0;
  for (let i = 0; i < maxIter; i++) {
    ctx.z_prev = zPrev;
    const fVal = fEval(z, ctx);
    const dfVal = evalDf(z);
    if (!cIsFinite(fVal) || !cIsFinite(dfVal)) {
      return {
        status: "diverged",
        iterations: i + 1,
        smoothIter: i + 1,
        finalZ: z,
        lastDelta,
        escaped: true,
        converged: false,
      };
    }
    const dfMag = cAbs(dfVal);
    if (dfMag < 1e-12) {
      return {
        status: "unconverged",
        iterations: i + 1,
        smoothIter: i + 1,
        finalZ: z,
        lastDelta,
        escaped: false,
        converged: false,
      };
    }

    let step: Complex;
    if (cfg.method === "halley") {
      const ddfVal = evalDdf(z, fVal);
      const num = cMul({ re: 2, im: 0 }, cMul(fVal, dfVal));
      const den = cSub(
        cMul({ re: 2, im: 0 }, cMul(dfVal, dfVal)),
        cMul(fVal, ddfVal),
      );
      if (!cIsFinite(den) || cAbs(den) < 1e-14) {
        return {
          status: "unconverged",
          iterations: i + 1,
          smoothIter: i + 1,
          finalZ: z,
          lastDelta,
          escaped: false,
          converged: false,
        };
      }
      step = cMul(cfg.relaxation, cDiv(num, den));
    } else {
      step = cMul(cfg.relaxation, cDiv(fVal, dfVal));
    }

    let next = cSub(z, step);
    if (cfg.method === "nova") {
      next = cAdd(next, ctx.c);
    }
    if (!cIsFinite(next)) {
      return {
        status: "diverged",
        iterations: i + 1,
        smoothIter: i + 1,
        finalZ: z,
        lastDelta,
        escaped: true,
        converged: false,
      };
    }
    const delta = cAbs(cSub(next, z));
    const prevDelta = lastDelta;
    lastDelta = delta;
    zPrev = z;
    z = next;

    if (delta < tol) {
      let smoothIter = i + 1;
      if (prevDelta > tol && delta > 0) {
        const logPrev = Math.log(Math.max(1e-12, prevDelta / tol));
        const logCurr = Math.log(Math.max(1e-12, tol / Math.max(1e-12, delta)));
        const frac = logPrev / Math.max(1e-6, logPrev + logCurr);
        smoothIter = Math.max(0, i + Math.min(1, Math.max(0, frac)));
      }
      return {
        status: "converged",
        iterations: i + 1,
        smoothIter,
        finalZ: z,
        lastDelta: delta,
        escaped: false,
        converged: true,
      };
    }

    if (z.re * z.re + z.im * z.im > escapeR2) {
      return {
        status: "diverged",
        iterations: i + 1,
        smoothIter: i + 1,
        finalZ: z,
        lastDelta: delta,
        escaped: true,
        converged: false,
      };
    }
  }

  return {
    status: "unconverged",
    iterations: maxIter,
    smoothIter: maxIter,
    finalZ: z,
    lastDelta,
    escaped: false,
    converged: false,
  };
}

function scalarAbs(re: number, im: number): number {
  const ax = Math.abs(re);
  const ay = Math.abs(im);
  const m = ax > ay ? ax : ay;
  if (!Number.isFinite(m)) return Number.POSITIVE_INFINITY;
  if (m === 0) return 0;
  const rx = ax / m;
  const ry = ay / m;
  return m * Math.sqrt(rx * rx + ry * ry);
}

function cDivScalarInto(
  ar: number,
  ai: number,
  br: number,
  bi: number,
  out: Float64Array,
): void {
  const abr = Math.abs(br);
  const abi = Math.abs(bi);
  if (abr === 0 && abi === 0) {
    out[0] = Number.NaN;
    out[1] = Number.NaN;
    return;
  }
  if (!Number.isFinite(abr) || !Number.isFinite(abi)) {
    if (Number.isFinite(ar) && Number.isFinite(ai)) {
      out[0] = 0;
      out[1] = 0;
    } else {
      out[0] = Number.NaN;
      out[1] = Number.NaN;
    }
    return;
  }
  if (abr >= abi) {
    const r = bi / br;
    const den = br + bi * r;
    out[0] = (ar + ai * r) / den;
    out[1] = (ai - ar * r) / den;
    return;
  }
  const r = br / bi;
  const den = bi + br * r;
  out[0] = (ar * r + ai) / den;
  out[1] = (ai * r - ar) / den;
}

export function createFastFractalEvaluator(
  compiled: CompiledComplexFractal,
  cfg: ComplexFractalConfig,
): (px: number, py: number, out: FractalPointEvaluation) => void {
  const fFast: ComplexFractalFastStepEvaluator | null = compiled.ok
    ? compiled.stepCompiled.fastEvaluator
    : null;
  if (!fFast) {
    return (px, py, out) => {
      const res = evaluateFractalPoint(compiled, cfg, { re: px, im: py });
      out.status = res.status;
      out.iterations = res.iterations;
      out.smoothIter = res.smoothIter;
      out.finalZ.re = res.finalZ.re;
      out.finalZ.im = res.finalZ.im;
      out.lastDelta = res.lastDelta;
      out.escaped = res.escaped;
      out.converged = res.converged;
    };
  }

  const dfFast: ComplexFractalFastStepEvaluator | null =
    compiled.hasExplicitDeriv && compiled.derivCompiled?.fastEvaluator
      ? compiled.derivCompiled.fastEvaluator
      : null;
  const ddfFast: ComplexFractalFastStepEvaluator | null =
    compiled.hasExplicitSecondDeriv &&
    compiled.secondDerivCompiled?.fastEvaluator
      ? compiled.secondDerivCompiled.fastEvaluator
      : null;

  const maxIter = Math.max(4, Math.min(2000, Math.round(cfg.maxIterations)));
  const escapeR = Math.max(2, cfg.escapeRadius);
  const escapeR2 = escapeR * escapeR;
  const logEscapeR = Math.log(escapeR);
  const deg = Math.max(
    1.15,
    Math.abs(cfg.p.re) > 1.05 ? Math.abs(cfg.p.re) : 2,
  );
  const logDeg = Math.log(deg);
  const tol = Math.max(1e-9, cfg.convergenceTolerance);
  const usePixelAsC = cfg.usePixelAsC;
  const isEscapeTime = cfg.method === "escapeTime";
  const isHalley = cfg.method === "halley";
  const isNova = cfg.method === "nova";
  const smoothColoring = cfg.smoothColoring;
  const z0Re = cfg.z0.re;
  const z0Im = cfg.z0.im;
  const cfgCRe = cfg.c.re;
  const cfgCIm = cfg.c.im;
  const pRe = cfg.p.re;
  const pIm = cfg.p.im;
  const aRe = cfg.relaxation.re;
  const aIm = cfg.relaxation.im;

  const fOut = new Float64Array(2);
  const dfOut = new Float64Array(2);
  const ddfOut = new Float64Array(2);
  const fpOut = new Float64Array(2);
  const fmOut = new Float64Array(2);
  const divOut = new Float64Array(2);

  return (px, py, out) => {
    const cRe = usePixelAsC ? px : cfgCRe;
    const cIm = usePixelAsC ? py : cfgCIm;
    let zRe = usePixelAsC ? z0Re : px;
    let zIm = usePixelAsC ? z0Im : py;
    let zpRe = 0;
    let zpIm = 0;

    if (isEscapeTime) {
      let iter = 0;
      for (let i = 0; i < maxIter; i++) {
        fFast(zRe, zIm, cRe, cIm, pRe, pIm, aRe, aIm, zpRe, zpIm, fOut);
        const nRe = fOut[0];
        const nIm = fOut[1];
        if (!Number.isFinite(nRe) || !Number.isFinite(nIm)) {
          out.status = "escaped";
          out.iterations = i + 1;
          out.smoothIter = i + 1;
          out.finalZ.re = zRe;
          out.finalZ.im = zIm;
          out.lastDelta = Number.POSITIVE_INFINITY;
          out.escaped = true;
          out.converged = false;
          return;
        }
        zpRe = zRe;
        zpIm = zIm;
        zRe = nRe;
        zIm = nIm;
        iter = i + 1;
        const r2 = zRe * zRe + zIm * zIm;
        if (r2 > escapeR2) {
          let smoothIter = iter;
          if (smoothColoring) {
            const r = Math.sqrt(r2);
            const nu =
              Math.log(
                Math.max(1.0001, Math.log(Math.max(1.0001, r)) / logEscapeR),
              ) / logDeg;
            if (Number.isFinite(nu)) {
              smoothIter = Math.max(0, iter + 1 - nu);
            }
          }
          out.status = "escaped";
          out.iterations = iter;
          out.smoothIter = smoothIter;
          out.finalZ.re = zRe;
          out.finalZ.im = zIm;
          out.lastDelta = scalarAbs(zRe - zpRe, zIm - zpIm);
          out.escaped = true;
          out.converged = false;
          return;
        }
      }
      out.status = "interior";
      out.iterations = maxIter;
      out.smoothIter = maxIter;
      out.finalZ.re = zRe;
      out.finalZ.im = zIm;
      out.lastDelta = scalarAbs(zRe - zpRe, zIm - zpIm);
      out.escaped = false;
      out.converged = false;
      return;
    }

    let lastDelta = 0;
    for (let i = 0; i < maxIter; i++) {
      fFast(zRe, zIm, cRe, cIm, pRe, pIm, aRe, aIm, zpRe, zpIm, fOut);
      const fRe = fOut[0];
      const fIm = fOut[1];

      if (dfFast) {
        dfFast(zRe, zIm, cRe, cIm, pRe, pIm, aRe, aIm, zpRe, zpIm, dfOut);
      } else {
        const h = Math.max(1e-5, 1e-4 * (1 + scalarAbs(zRe, zIm)));
        fFast(zRe + h, zIm, cRe, cIm, pRe, pIm, aRe, aIm, zpRe, zpIm, fpOut);
        fFast(zRe - h, zIm, cRe, cIm, pRe, pIm, aRe, aIm, zpRe, zpIm, fmOut);
        const inv = 0.5 / h;
        dfOut[0] = (fpOut[0] - fmOut[0]) * inv;
        dfOut[1] = (fpOut[1] - fmOut[1]) * inv;
      }
      const dfRe = dfOut[0];
      const dfIm = dfOut[1];

      if (
        !Number.isFinite(fRe) ||
        !Number.isFinite(fIm) ||
        !Number.isFinite(dfRe) ||
        !Number.isFinite(dfIm)
      ) {
        out.status = "diverged";
        out.iterations = i + 1;
        out.smoothIter = i + 1;
        out.finalZ.re = zRe;
        out.finalZ.im = zIm;
        out.lastDelta = lastDelta;
        out.escaped = true;
        out.converged = false;
        return;
      }

      const dfMag = scalarAbs(dfRe, dfIm);
      if (dfMag < 1e-12) {
        out.status = "unconverged";
        out.iterations = i + 1;
        out.smoothIter = i + 1;
        out.finalZ.re = zRe;
        out.finalZ.im = zIm;
        out.lastDelta = lastDelta;
        out.escaped = false;
        out.converged = false;
        return;
      }

      if (isHalley) {
        if (ddfFast) {
          ddfFast(zRe, zIm, cRe, cIm, pRe, pIm, aRe, aIm, zpRe, zpIm, ddfOut);
        } else {
          const h = Math.max(2e-4, 4e-4 * (1 + scalarAbs(zRe, zIm)));
          fFast(zRe + h, zIm, cRe, cIm, pRe, pIm, aRe, aIm, zpRe, zpIm, fpOut);
          fFast(zRe - h, zIm, cRe, cIm, pRe, pIm, aRe, aIm, zpRe, zpIm, fmOut);
          const invH2 = 1 / (h * h);
          ddfOut[0] = (fpOut[0] - 2 * fRe + fmOut[0]) * invH2;
          ddfOut[1] = (fpOut[1] - 2 * fIm + fmOut[1]) * invH2;
        }
        const ddfRe = ddfOut[0];
        const ddfIm = ddfOut[1];
        const numRe = 2 * (fRe * dfRe - fIm * dfIm);
        const numIm = 2 * (fRe * dfIm + fIm * dfRe);
        const df2Re = dfRe * dfRe - dfIm * dfIm;
        const df2Im = 2 * dfRe * dfIm;
        const fddfRe = fRe * ddfRe - fIm * ddfIm;
        const fddfIm = fRe * ddfIm + fIm * ddfRe;
        const denRe = 2 * df2Re - fddfRe;
        const denIm = 2 * df2Im - fddfIm;
        if (
          !Number.isFinite(denRe) ||
          !Number.isFinite(denIm) ||
          scalarAbs(denRe, denIm) < 1e-14
        ) {
          out.status = "unconverged";
          out.iterations = i + 1;
          out.smoothIter = i + 1;
          out.finalZ.re = zRe;
          out.finalZ.im = zIm;
          out.lastDelta = lastDelta;
          out.escaped = false;
          out.converged = false;
          return;
        }
        cDivScalarInto(numRe, numIm, denRe, denIm, divOut);
      } else {
        cDivScalarInto(fRe, fIm, dfRe, dfIm, divOut);
      }

      const stepRe = aRe * divOut[0] - aIm * divOut[1];
      const stepIm = aRe * divOut[1] + aIm * divOut[0];
      let nextRe = zRe - stepRe;
      let nextIm = zIm - stepIm;
      if (isNova) {
        nextRe += cRe;
        nextIm += cIm;
      }

      if (!Number.isFinite(nextRe) || !Number.isFinite(nextIm)) {
        out.status = "diverged";
        out.iterations = i + 1;
        out.smoothIter = i + 1;
        out.finalZ.re = zRe;
        out.finalZ.im = zIm;
        out.lastDelta = lastDelta;
        out.escaped = true;
        out.converged = false;
        return;
      }

      const delta = scalarAbs(nextRe - zRe, nextIm - zIm);
      const prevDelta = lastDelta;
      lastDelta = delta;
      zpRe = zRe;
      zpIm = zIm;
      zRe = nextRe;
      zIm = nextIm;

      if (delta < tol) {
        let smoothIter = i + 1;
        if (prevDelta > tol && delta > 0) {
          const logPrev = Math.log(Math.max(1e-12, prevDelta / tol));
          const logCurr = Math.log(
            Math.max(1e-12, tol / Math.max(1e-12, delta)),
          );
          const frac = logPrev / Math.max(1e-6, logPrev + logCurr);
          smoothIter = Math.max(0, i + Math.min(1, Math.max(0, frac)));
        }
        out.status = "converged";
        out.iterations = i + 1;
        out.smoothIter = smoothIter;
        out.finalZ.re = zRe;
        out.finalZ.im = zIm;
        out.lastDelta = delta;
        out.escaped = false;
        out.converged = true;
        return;
      }

      if (zRe * zRe + zIm * zIm > escapeR2) {
        out.status = "diverged";
        out.iterations = i + 1;
        out.smoothIter = i + 1;
        out.finalZ.re = zRe;
        out.finalZ.im = zIm;
        out.lastDelta = delta;
        out.escaped = true;
        out.converged = false;
        return;
      }
    }

    out.status = "unconverged";
    out.iterations = maxIter;
    out.smoothIter = maxIter;
    out.finalZ.re = zRe;
    out.finalZ.im = zIm;
    out.lastDelta = lastDelta;
    out.escaped = false;
    out.converged = false;
  };
}

export function evaluateFractal3DHeight(
  evalRes: FractalPointEvaluation,
  cfg: ComplexFractalConfig,
  heightMode: ComplexFractalHeightMode,
  heightScale: number,
  clampMax: number,
): { height: number; clipped: boolean } {
  const maxIter = Math.max(4, cfg.maxIterations);
  let raw = 0;
  if (cfg.method === "escapeTime") {
    if (heightMode === "logEscape") {
      raw = Math.log1p(evalRes.smoothIter) * 0.65;
    } else {
      raw = (evalRes.smoothIter / maxIter) * 2.4;
    }
  } else {
    if (heightMode === "basin") {
      if (!evalRes.converged) {
        raw = 0;
      } else {
        const ang = Math.atan2(evalRes.finalZ.im, evalRes.finalZ.re);
        const rNorm = Math.tanh(
          scalarAbs(evalRes.finalZ.re, evalRes.finalZ.im) * 0.4,
        );
        raw = 0.35 + ((ang + Math.PI) / (Math.PI * 2)) * 1.4 + rNorm * 0.35;
      }
    } else {
      const convRatio = evalRes.converged
        ? 1 - Math.min(1, evalRes.smoothIter / maxIter)
        : 0;
      raw = convRatio * 2.2;
    }
  }
  const scaled = raw * heightScale;
  const limit = Math.max(0.25, clampMax);
  if (scaled > limit) return { height: limit, clipped: true };
  if (scaled < -limit) return { height: -limit, clipped: true };
  return { height: scaled, clipped: false };
}

export function createFractalRampSampler(
  cfg: ComplexFractalConfig,
  opacity: number,
): (evalRes: FractalPointEvaluation) => [number, number, number, number] {
  const rampFn = makeRamp(getRampDef(cfg.colorRamp), cfg.reverseRamp);
  const maxIter = Math.max(4, cfg.maxIterations);
  const cycles = Math.max(0.25, cfg.colorCycles);
  const isEscapeTime = cfg.method === "escapeTime";
  const interiorMode = cfg.interiorMode;
  const convergenceShading = cfg.convergenceShading;
  const convergenceStrength = cfg.convergenceStrength;
  const isBasinHue = cfg.rootColorMode === "basinHue";
  const logMaxIter = Math.log1p(maxIter);

  return (evalRes) => {
    if (isEscapeTime) {
      if (!evalRes.escaped) {
        if (interiorMode === "slate") return [0.16, 0.19, 0.24, opacity];
        if (interiorMode === "finalArg") {
          const h =
            (Math.atan2(evalRes.finalZ.im, evalRes.finalZ.re) + Math.PI) /
            (Math.PI * 2);
          const [r, g, b] = rampFn(h);
          return [
            (r / 255) * 0.45,
            (g / 255) * 0.45,
            (b / 255) * 0.45,
            opacity,
          ];
        }
        return [0.05, 0.06, 0.08, opacity];
      }
      const tRaw = (evalRes.smoothIter / maxIter) * cycles;
      const t = tRaw - Math.floor(tRaw);
      const [r, g, b] = rampFn(t);
      return [r / 255, g / 255, b / 255, opacity];
    }

    if (!evalRes.converged) {
      return [0.08, 0.09, 0.11, opacity];
    }
    const sig =
      ((Math.atan2(evalRes.finalZ.im, evalRes.finalZ.re) + Math.PI) /
        (Math.PI * 2) +
        0.137 * Math.log1p(scalarAbs(evalRes.finalZ.re, evalRes.finalZ.im))) %
      1;
    const shade = convergenceShading
      ? 1 -
        convergenceStrength *
          0.72 *
          Math.min(1, Math.log1p(evalRes.smoothIter) / logMaxIter)
      : 1;
    if (isBasinHue) {
      const h6 = sig * 6;
      const x = 1 - Math.abs((h6 % 2) - 1);
      const c = 0.76;
      const m = 0.16;
      let r = 0;
      let g = 0;
      let b = 0;
      if (h6 < 1) {
        r = c;
        g = c * x;
      } else if (h6 < 2) {
        r = c * x;
        g = c;
      } else if (h6 < 3) {
        g = c;
        b = c * x;
      } else if (h6 < 4) {
        g = c * x;
        b = c;
      } else if (h6 < 5) {
        r = c * x;
        b = c;
      } else {
        r = c;
        b = c * x;
      }
      return [(r + m) * shade, (g + m) * shade, (b + m) * shade, opacity];
    }
    const [r, g, b] = rampFn(sig);
    return [(r / 255) * shade, (g / 255) * shade, (b / 255) * shade, opacity];
  };
}

export function colorFractalValueCpu(
  evalRes: FractalPointEvaluation,
  cfg: ComplexFractalConfig,
  opacity: number,
): [number, number, number, number] {
  return createFractalRampSampler(cfg, opacity)(evalRes);
}
