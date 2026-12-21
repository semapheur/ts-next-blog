export interface Complex {
  re: number
  im: number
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
  /** Cache key identifying the compiled complex expression. */
  exprKey: string
  wgslExpr: string
  glslExpr: string
  config: ComplexRenderConfig
  /** 1 if the AST contains explicitly non-holomorphic primitives (conj, re, im, abs, arg). */
  knownNonHolomorphic: boolean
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
