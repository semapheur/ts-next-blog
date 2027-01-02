import type { RampId } from "./ramp"

export interface Complex {
  re: number
  im: number
}

export type ComplexWorkspaceMode = "domain" | "fractal" | "numbers"

export type ComplexFractalCategory = "mandelbrot" | "julia" | "rootFinding"

export type ComplexFractalPlaneRole = "parameter" | "dynamical" | "rootFinding"

export type ComplexFractalMethod = "escapeTime" | "newton" | "nova" | "halley"

export type ComplexFractalInteriorMode = "black" | "slate" | "finalArg"

export type ComplexFractalRootColorMode = "basinHue" | "rampByRoot"

export type ComplexFractalHeightMode =
  | "smoothEscape"
  | "logEscape"
  | "convergence"
  | "basin"

export interface ComplexViewportBounds {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}

export interface ComplexFractalConfig {
  presetId: string | null
  category: ComplexFractalCategory
  planeRole: ComplexFractalPlaneRole
  method: ComplexFractalMethod
  /** Iteration expression z_{n+1}(z, c, p, z_prev) for escape-time, or target f(z) for Newton/Nova/Halley. */
  formula: string
  /** Optional explicit f'(z) expression for root-finding; falls back to complex central differences when empty. */
  derivFormula: string
  /** Optional explicit f''(z) expression for Halley's method; falls back to complex central differences when empty. */
  secondDerivFormula: string
  /** Fixed constant c (dynamical Julia / Nova) or perturbation when usePixelAsC is false. */
  c: Complex
  /** Complex memory/exponent parameter p (Phoenix z_{n-1} multiplier or Multibrot exponent p.re). */
  p: Complex
  /** Relaxation / step factor a for Newton & Nova methods. */
  relaxation: Complex
  /** Initial state z_0 when planeRole is "parameter" (e.g., 0 for Mandelbrot, 1 for Nova). */
  z0: Complex
  /** When true, pixel coordinate z sets parameter c and iteration starts at z0; when false, z0 = pixel coordinate. */
  usePixelAsC: boolean
  /** Whether z_prev (z_{n-1}) is tracked for two-step recurrences like Phoenix. */
  usesPrevState: boolean
  maxIterations: number
  escapeRadius: number
  convergenceTolerance: number
  colorRamp: RampId
  reverseRamp: boolean
  colorCycles: number
  smoothColoring: boolean
  interiorMode: ComplexFractalInteriorMode
  rootColorMode: ComplexFractalRootColorMode
  convergenceShading: boolean
  convergenceStrength: number
  heightMode: ComplexFractalHeightMode
  recommendedViewport: ComplexViewportBounds
}

export interface ComplexFractalPreset {
  id: string
  category: ComplexFractalCategory
  name: string
  formulaLabel: string
  description: string
  characteristics: string
  config: Omit<
    ComplexFractalConfig,
    | "presetId"
    | "colorRamp"
    | "reverseRamp"
    | "colorCycles"
    | "smoothColoring"
    | "interiorMode"
    | "rootColorMode"
    | "convergenceShading"
    | "convergenceStrength"
    | "heightMode"
  >
  suggestedRamp?: RampId
}

export interface ComplexFractalShaderPayload {
  method: ComplexFractalMethod
  usePixelAsC: boolean
  usesPrevState: boolean
  hasExplicitDeriv: boolean
  hasExplicitSecondDeriv: boolean
  stepWgsl: string
  stepGlsl: string
  derivWgsl: string
  derivGlsl: string
  secondDerivWgsl: string
  secondDerivGlsl: string
  config: ComplexFractalConfig
}

export type ComplexColorSpace = "oklch" | "hsl" | "hsv"

export type ComplexModulusMode = "off" | "continuous" | "bands"

export type ComplexDomainGridMode = "none" | "cartesian" | "polar"

export type ComplexTransformedPattern =
  | "none"
  | "cartesian"
  | "polar"
  | "checkerboard"

export type ComplexCheckerStyle = "lightness" | "saturation"

export type ComplexConformalityOverlayMode = "mask" | "scale" | "rotation"

export type ComplexContourTool =
  | "select"
  | "polyline"
  | "polygon"
  | "circle"

export type ComplexContourKind = "polyline" | "polygon" | "circle"

export type ComplexContourOrientation = "ccw" | "cw"

export type ComplexFeatureKind =
  | "zero"
  | "pole"
  | "critical"
  | "singularity"
  | "branch"

export type ComplexFeatureConfidence = "verified" | "estimated" | "uncertain"

export interface ComplexFunctionMeta {
  usesNonHolomorphic: boolean
  nonHolomorphicOps: string[]
  branchSources: string[]
  hasDivision: boolean
}

export interface ComplexRenderConfig {
  colorSpace: ComplexColorSpace
  hueRotationDeg: number
  invertHue: boolean
  showHueLegend: boolean
  oklchLightness: number
  oklchChroma: number
  modulusMode: ComplexModulusMode
  bandFrequency: number
  modulusContrast: number
  modulusIntensity: number
  invertModulus: boolean
  showModulusContours: boolean
  modulusContourSpacing: number
  showArgumentContours: boolean
  argumentContourDivisions: number
  domainGrid: ComplexDomainGridMode
  transformedPattern: ComplexTransformedPattern
  gridSpacing: number
  polarRadialLog: boolean
  polarAngularDivisions: number
  checkerStyle: ComplexCheckerStyle
  patternDensity: number
  patternContrast: number
  patternOpacity: number
  derivativeModulation: boolean
  derivLowThreshold: number
  derivHighThreshold: number
  derivStrength: number
  derivSmoothness: number
  conformalityEnabled: boolean
  conformalityMode: ComplexConformalityOverlayMode
  conformalityThreshold: number
  conformalityOpacity: number
  crTolerance: number
}

export interface ComplexDomainScenePayload {
  /** Cache key identifying the compiled complex expression or fractal shader. */
  exprKey: string
  wgslExpr: string
  glslExpr: string
  config: ComplexRenderConfig
  /** 1 if the AST contains explicitly non-holomorphic primitives (conj, re, im, abs, arg). */
  knownNonHolomorphic: boolean
  /** Present when Complex workspace is rendering in Fractal mode instead of standard Domain Coloring. */
  fractal?: ComplexFractalShaderPayload
}

export interface ComplexPinPoint {
  id: string
  label: string
  z: Complex
}

export interface ComplexFeature {
  id: string
  kind: ComplexFeatureKind
  z: Complex
  order: number | null
  confidence: ComplexFeatureConfidence
  valueAbs: number
  windingNumber: number | null
  note: string
}

export interface ComplexFeatureConfig {
  showZeros: boolean
  showPoles: boolean
  showCritical: boolean
  showSingularities: boolean
  tolerance: number
  gridResolution: number
  maxFeatures: number
}

export interface ComplexInspectionConfig {
  precision: number
  showDerivative: boolean
  showPolar: boolean
}

export interface ComplexContourItem {
  id: string
  name: string
  kind: ComplexContourKind
  /** Used for polyline and polygon contours (complex data coords). */
  vertices: Complex[]
  /** Used for circle contours. */
  center: Complex
  radius: number
  orientation: ComplexContourOrientation
  color: string
  visible: boolean
}

export interface ComplexIntegrationConfig {
  absTolerance: number
  relTolerance: number
  maxDepth: number
  computeClosedAnalysis: boolean
}

export interface ComplexContourResult {
  valid: boolean
  converged: boolean
  value: Complex | null
  errorEstimate: number | null
  subdivisions: number
  evaluations: number
  warnings: string[]
  nearSingularity: boolean
  singularityPoint: Complex | null
  deltaArg: number | null
  windingNumber: number | null
  argumentPrincipleNote: string | null
  residueEstimate: Complex | null
  residueComparisonError: number | null
  residueNote: string | null
}

export interface ComplexPreset {
  id: string
  label: string
  expression: string
  description: string
}

export const DEFAULT_COMPLEX_EXPRESSION = "(z^2 - 1) / (z^2 + 1)"

export const DEFAULT_COMPLEX_PRESETS: ComplexPreset[] = [
  {
    id: "rational",
    label: "(z²−1)/(z²+1)",
    expression: "(z^2 - 1) / (z^2 + 1)",
    description: "Zeros at ±1, simple poles at ±i",
  },
  {
    id: "cubic",
    label: "z³ − 1",
    expression: "z^3 - 1",
    description: "Cube roots of unity, critical point at 0",
  },
  {
    id: "inv-z",
    label: "1 / z",
    expression: "1 / z",
    description: "Simple pole at origin (residue 1)",
  },
  {
    id: "sin",
    label: "sin(z)",
    expression: "sin(z)",
    description: "Entire periodic function with critical points",
  },
  {
    id: "essential",
    label: "exp(1/z)",
    expression: "exp(1/z)",
    description: "Essential singularity at z = 0",
  },
  {
    id: "log",
    label: "log(z)",
    expression: "log(z)",
    description: "Principal branch cut along (−∞, 0]",
  },
  {
    id: "sqrt-cut",
    label: "√(z² − 1)",
    expression: "sqrt(z^2 - 1)",
    description: "Branch points at ±1",
  },
  {
    id: "non-holo",
    label: "conj(z)·z",
    expression: "conj(z) * z",
    description: "Non-holomorphic real-valued field |z|²",
  },
]

export const DEFAULT_COMPLEX_RENDER_CONFIG: ComplexRenderConfig = {
  colorSpace: "oklch",
  hueRotationDeg: 0,
  invertHue: false,
  showHueLegend: true,
  oklchLightness: 0.72,
  oklchChroma: 0.145,
  modulusMode: "bands",
  bandFrequency: 1.0,
  modulusContrast: 0.52,
  modulusIntensity: 0.85,
  invertModulus: false,
  showModulusContours: false,
  modulusContourSpacing: 1.0,
  showArgumentContours: false,
  argumentContourDivisions: 12,
  domainGrid: "cartesian",
  transformedPattern: "none",
  gridSpacing: 0.5,
  polarRadialLog: true,
  polarAngularDivisions: 12,
  checkerStyle: "lightness",
  patternDensity: 1.0,
  patternContrast: 0.55,
  patternOpacity: 0.65,
  derivativeModulation: false,
  derivLowThreshold: 0.15,
  derivHighThreshold: 8.0,
  derivStrength: 0.8,
  derivSmoothness: 1.2,
  conformalityEnabled: false,
  conformalityMode: "mask",
  conformalityThreshold: 0.08,
  conformalityOpacity: 0.55,
  crTolerance: 0.05,
}

export const DEFAULT_COMPLEX_FEATURE_CONFIG: ComplexFeatureConfig = {
  showZeros: false,
  showPoles: false,
  showCritical: false,
  showSingularities: false,
  tolerance: 1e-5,
  gridResolution: 22,
  maxFeatures: 24,
}

export const DEFAULT_COMPLEX_INSPECTION_CONFIG: ComplexInspectionConfig = {
  precision: 4,
  showDerivative: true,
  showPolar: true,
}

export const DEFAULT_COMPLEX_INTEGRATION_CONFIG: ComplexIntegrationConfig = {
  absTolerance: 1e-5,
  relTolerance: 1e-4,
  maxDepth: 11,
  computeClosedAnalysis: true,
}

// ============================================================================
// Interactive Complex Numbers & Geometric Arithmetic Types
// ============================================================================

export type ComplexNumberInputForm = "cartesian" | "polar" | "exponential"

export type ComplexArithmeticOp =
  | "add"
  | "sub"
  | "mul"
  | "div"
  | "pow"
  | "nthRoot"
  | "conj"
  | "reciprocal"
  | "abs"
  | "arg"
  | "exp"
  | "log"
  | "log2"
  | "log10"
  | "sqrt"
  | "sin"
  | "cos"
  | "tan"
  | "sec"
  | "csc"
  | "cot"
  | "sinh"
  | "cosh"
  | "tanh"
  | "sech"
  | "csch"
  | "coth"
  | "asin"
  | "acos"
  | "atan"
  | "asinh"
  | "acosh"
  | "atanh"

export interface ComplexNumberLinkSpec {
  mode: "builder" | "expression"
  op?: ComplexArithmeticOp
  operandAId?: string
  operandBId?: string
  exponent?: Complex
  rootDegree?: number
  branchK: number
  expression?: string
}

export interface ComplexNumberObject {
  id: string
  label: string
  value: Complex
  inputForm: ComplexNumberInputForm
  color: string
  visible: boolean
  showVector: boolean
  linked: ComplexNumberLinkSpec | null
}

export interface ResolvedComplexNumber {
  object: ComplexNumberObject
  value: Complex | null
  finite: boolean
  modulus: number | null
  argumentRad: number | null
  error: string | null
  warning: string | null
  cycleError: boolean
  /** Populated for scalar-valued operations (abs, arg) alongside complex value (re, 0). */
  realScalar: number | null
}

export interface ComplexOperationConfig {
  mode: "builder" | "expression"
  op: ComplexArithmeticOp
  operandAId: string
  operandBId: string
  exponent: Complex
  rootDegree: number
  branchK: number
  expression: string
}

export interface ComplexNumbersGuideConfig {
  showCartesianGuides: boolean
  showPolarGuides: boolean
  showUnitCircle: boolean
  showLabels: boolean
  showOperationGeometry: boolean
  showAllRoots: boolean
}

export interface ComplexOperationEvaluation {
  valid: boolean
  value: Complex | null
  realScalar: number | null
  labelText: string
  /** Optional all distinct n-th roots (for nthRoot or fractional 1/n powers). */
  allRoots: Complex[]
  /** Optional intermediate powers z^1, z^2, ..., z^n for integer power geometric spiral. */
  intermediatePowers: Complex[]
  isMultiValued: boolean
  branchK: number
  warning: string | null
  error: string | null
}

export const COMPLEX_NUMBER_PALETTE: string[] = [
  "#2563EB", // Cobalt blue
  "#0891B2", // Cyan-teal
  "#D97706", // Amber
  "#DB2777", // Magenta rose
  "#059669", // Emerald
  "#7C3AED", // Violet
  "#DC2626", // Crimson
  "#4F46E5", // Indigo
]

export const DEFAULT_COMPLEX_NUMBERS: ComplexNumberObject[] = [
  {
    id: "z1",
    label: "z1",
    value: { re: 2, im: 1 },
    inputForm: "cartesian",
    color: COMPLEX_NUMBER_PALETTE[0],
    visible: true,
    showVector: true,
    linked: null,
  },
  {
    id: "z2",
    label: "z2",
    value: { re: -1, im: 1.5 },
    inputForm: "cartesian",
    color: COMPLEX_NUMBER_PALETTE[1],
    visible: true,
    showVector: true,
    linked: null,
  },
]

export const DEFAULT_COMPLEX_OPERATION_CONFIG: ComplexOperationConfig = {
  mode: "builder",
  op: "add",
  operandAId: "z1",
  operandBId: "z2",
  exponent: { re: 2, im: 0 },
  rootDegree: 3,
  branchK: 0,
  expression: "z1 * z2",
}

export const DEFAULT_COMPLEX_NUMBERS_GUIDE_CONFIG: ComplexNumbersGuideConfig = {
  showCartesianGuides: true,
  showPolarGuides: true,
  showUnitCircle: true,
  showLabels: true,
  showOperationGeometry: true,
  showAllRoots: false,
}

