import type { ComplexDomainScenePayload } from "./complexTypes";
import type { ExplicitSurfaceIntegrationConfig3D } from "./plot3dTypes";
import type { RampId } from "./ramp";
export type { RampId };

export type GpuBackendKind = "webgpu" | "webgl2";

export type CoordinateSystem = "cartesian" | "polar" | "complex";

export type AngleUnit = "rad" | "deg";

export type AxisLayout = "cross" | "border";

export type InteractionMode =
  | "pan"
  | "tangent"
  | "integral"
  | "extremum"
  | "root"
  | "intersect"
  | "inspect"
  | "contour"
  | "ic";

export type ThemeMode = "light" | "dark";

export type HeatmapColormap = RampId | "grayscale";

export interface ColormapLegendEntry {
  id: string;
  name: string;
  kind: "contour" | "quiver" | "heatmap" | "surface";
  codomainLabel: string;
  rampId: RampId;
  min: number;
  max: number;
  reverse?: boolean;
  isConstant?: boolean;
  constantValue?: number;
}

export type RGBA = [number, number, number, number];

export interface ViewTransform {
  /** Pixels per display-space unit along X (positive). */
  scaleX: number;
  /** Pixels per display-space unit along Y (positive). */
  scaleY: number;
  /** Screen X pixel coordinate of display-space origin (0, 0). */
  offsetX: number;
  /** Screen Y pixel coordinate of display-space origin (0, 0). */
  offsetY: number;
  /** Optional independent nonlinear axis scaling (defaults to linear when omitted). */
  axisScaling?: import("./axisScaling").AxisScaling2D;
}

export interface WorldBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface ThemePalette {
  background: RGBA;
  minorGrid: RGBA;
  majorGrid: RGBA;
  axis: RGBA;
  tickMark: RGBA;
  labelText: RGBA;
  labelBg: RGBA;
  crosshair: RGBA;
  positiveFill: RGBA;
  negativeFill: RGBA;
  snapRing: RGBA;
  borderLine: RGBA;
}

export const LIGHT_THEME_PALETTE: ThemePalette = {
  background: [0.98, 0.98, 0.976, 1.0], // #fafaf9
  minorGrid: [0.094, 0.094, 0.106, 0.08],
  majorGrid: [0.094, 0.094, 0.106, 0.18],
  axis: [0.094, 0.094, 0.106, 0.72],
  tickMark: [0.094, 0.094, 0.106, 0.75],
  labelText: [0.12, 0.12, 0.14, 0.95],
  labelBg: [0.98, 0.98, 0.976, 0.86],
  crosshair: [0.263, 0.22, 0.792, 0.55], // #4338ca
  positiveFill: [0.02, 0.588, 0.412, 0.28], // emerald
  negativeFill: [0.863, 0.149, 0.149, 0.28], // red
  snapRing: [0.263, 0.22, 0.792, 0.95],
  borderLine: [0.094, 0.094, 0.106, 0.28],
};

export const DARK_THEME_PALETTE: ThemePalette = {
  background: [0.11, 0.098, 0.09, 1.0], // #1c1917
  minorGrid: [0.945, 0.961, 0.976, 0.075],
  majorGrid: [0.945, 0.961, 0.976, 0.17],
  axis: [0.945, 0.961, 0.976, 0.72],
  tickMark: [0.945, 0.961, 0.976, 0.75],
  labelText: [0.945, 0.961, 0.976, 0.96],
  labelBg: [0.11, 0.098, 0.09, 0.86],
  crosshair: [0.506, 0.549, 0.973, 0.65], // lighter indigo
  positiveFill: [0.063, 0.725, 0.506, 0.32],
  negativeFill: [0.973, 0.443, 0.443, 0.32],
  snapRing: [0.506, 0.549, 0.973, 0.98],
  borderLine: [0.945, 0.961, 0.976, 0.26],
};

export const DEFAULT_CURVE_COLORS = [
  "#2563eb", // cobalt blue
  "#d97706", // warm amber
  "#059669", // emerald
  "#dc2626", // crimson
  "#7c3aed", // violet
  "#0891b2", // teal
];

export interface RealFunctionOdeConfig {
  /** When true, the expression is interpreted as the first-order ODE y'(x) = f(x, y). */
  enabled: boolean;
  showSlopeField: boolean;
  slopeDensity: number;
  slopeLength: number;
  slopeLineWidth: number;
  slopeColor: string;
  showSolutions: boolean;
  solutionLineWidth: number;
  solver: OdeSolverConfig;
  initialConditions: OdeInitialCondition[];
}

export type UnivariateCalculusOperatorKind = "derivative" | "integral";

export type UnivariateOrderMode = "integer" | "fractional";

export type FractionalDerivativeFramework = "caputo" | "riemann-liouville";

export type OperatorDirection = "left" | "right" | "both";

export type OperatorLineStyle = "solid" | "dashed" | "dotted";

export interface UnivariateCalculusOperatorItem {
  id: string;
  kind: UnivariateCalculusOperatorKind;
  /** Order input mode: integer orders (step 1, default) or optional fractional orders. */
  orderMode?: UnivariateOrderMode;
  /** Positive real order n > 0 (integer or fractional). */
  order: number;
  /** Fractional differentiation framework (used when kind === "derivative" and order is non-integer). */
  framework: FractionalDerivativeFramework;
  /** Integration base point a (used for fractional derivatives and all antiderivatives). */
  basePoint: number;
  /** Evaluation direction relative to base point a: left (x > a), right (x < a), or both (integer antiderivative only). */
  direction: OperatorDirection;
  /** Taylor integration constants c_k = F^(k)(a) for k = 0..n-1 on integer antiderivatives. */
  constants: number[];
  color: string;
  visible: boolean;
  lineStyle: OperatorLineStyle;
  lineWidth: number;
}

export interface RealFunctionItem {
  id: string;
  kind: "function";
  name: string;
  expression: string;
  /** Optional first-order ODE settings when expression represents y'(x) = f(x, y). */
  ode?: RealFunctionOdeConfig;
  /** Optional derived higher-order / fractional differential & integral operator curves. */
  operators?: UnivariateCalculusOperatorItem[];
  color: string;
  visible: boolean;
}

export interface ParametricCurveItem {
  id: string;
  kind: "parametric";
  name: string;
  xExpr: string;
  yExpr: string;
  tMin: number;
  tMax: number;
  samples: number;
  color: string;
  visible: boolean;
}

export interface BivariateInspectionPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  color: string;
  visible: boolean;
}

export interface BivariateGradientFieldConfig {
  enabled: boolean;
  mode: VectorFieldMode;
  // --- Quiver settings ---
  density: number;
  scale: number;
  normalize: boolean;
  headSize: number;
  colorByMagnitude: boolean;
  rampId: RampId;
  color: string;
  // --- Streamline settings (preserved across mode switches) ---
  streamDensity: number;
  streamMaxLength: number;
  streamStepSize: number;
  streamDirection: StreamlineDirection;
  streamShowArrows: boolean;
  streamArrowSize: number;
  streamArrowSpacing: number;
  streamLineWidth: number;
  streamColorByMagnitude: boolean;
}

export interface ContourPlotItem {
  id: string;
  kind: "contour";
  name: string;
  expression: string;
  /** Whether to draw level curves f(x, y) = c (defaults to true). */
  showContours?: boolean;
  levels: number;
  lineWidth: number;
  color: string;
  useColormap?: boolean;
  rampId?: RampId;
  /** Whether to draw continuous heatmap fill (GPU mode; defaults to false). */
  showHeatmap?: boolean;
  heatmapColormap?: HeatmapColormap;
  heatmapOpacity?: number;
  /** Master toggle for differentiation overlays (gradient field, critical points, inspection points). */
  diffEnabled?: boolean;
  /** Optional per-function gradient field overlay (quiver or RK4 streamlines). */
  gradientField?: BivariateGradientFieldConfig;
  /** Optional dynamic critical-point detection over the visible xy-domain. */
  detectCriticalPoints?: boolean;
  /** Per-function differential calculus inspection points. */
  inspectionPoints?: BivariateInspectionPoint[];
  /** Optional per-function integration tools (line, double, and surface integrals). */
  integration?: ExplicitSurfaceIntegrationConfig3D;
  visible: boolean;
}

export type VectorFieldMode = "quiver" | "streamlines";
export type StreamlineDirection = "forward" | "backward" | "both";

export interface VectorFieldScalarOverlayConfig {
  enabled: boolean;
  /** Whether to draw level curves (defaults to true). */
  showContours: boolean;
  levels: number;
  lineWidth: number;
  color: string;
  useColormap: boolean;
  rampId: RampId;
  /** Whether to draw continuous heatmap fill (GPU mode only; ignored by SVG). */
  showHeatmap: boolean;
  heatmapColormap: HeatmapColormap;
  heatmapOpacity: number;
  /** Center the color/contour range symmetrically around 0. */
  symmetricRange: boolean;
}

export type VectorFieldDivergenceConfig = VectorFieldScalarOverlayConfig;
export type VectorFieldCurlConfig = VectorFieldScalarOverlayConfig;

export interface QuiverFieldItem {
  id: string;
  kind: "quiver";
  name: string;
  pExpr: string;
  qExpr: string;
  /** Visualization mode; defaults to "quiver" */
  mode?: VectorFieldMode;
  // --- Quiver-specific settings ---
  density: number;
  scale: number;
  normalize?: boolean;
  headSize?: number;
  colorByMagnitude: boolean;
  rampId?: RampId;
  color: string;
  // --- Streamline-specific settings (preserved across mode switches) ---
  streamDensity?: number;
  streamMaxLength?: number;
  streamStepSize?: number;
  streamDirection?: StreamlineDirection;
  streamShowArrows?: boolean;
  streamArrowSize?: number;
  streamArrowSpacing?: number;
  streamLineWidth?: number;
  streamColorByMagnitude?: boolean;
  /** Optional divergence ∇·F(x, y) contour/heatmap overlay (heatmap GPU-only). */
  divergence?: VectorFieldDivergenceConfig;
  /** Optional signed scalar curl (∇×F)z contour/heatmap overlay (heatmap GPU-only). */
  curl?: VectorFieldCurlConfig;
  /** Per-field interactive vector field inspection points. */
  inspectionPoints?: BivariateInspectionPoint[];
  /** Optional autonomous dynamical system interpretation (dx/dt = P(x,y), dy/dt = Q(x,y)). */
  dynamicalSystem?: VectorFieldDynamicalSystemConfig;
  visible: boolean;
}

export interface HeatmapItem {
  id: string;
  kind: "heatmap";
  name: string;
  expression: string;
  colormap: HeatmapColormap;
  opacity: number;
  color: string;
  visible: boolean;
}

export interface PolarFunctionItem {
  id: string;
  kind: "polar";
  name: string;
  expression: string;
  thetaMin: number;
  thetaMax: number;
  color: string;
  visible: boolean;
}

export type OdeSolverMethod = "rk45" | "rk4";

export type OdeDirection = "forward" | "backward" | "both";

export interface OdeSolverConfig {
  method: OdeSolverMethod;
  rtol: number;
  atol: number;
  maxStep: number;
  minStep: number;
  fixedStep: number;
  maxSteps: number;
  /** Integration span: max t for dynamic systems, max |Δx| for scalar ODEs. */
  tMax: number;
  direction: OdeDirection;
}

export interface OdeInitialCondition {
  id: string;
  label: string;
  x: number;
  y: number;
  color: string;
  visible: boolean;
  /** Optional override for this specific initial condition. */
  direction?: OdeDirection;
}

export interface VectorFieldDynamicalSystemConfig {
  enabled: boolean;
  /** Whether to draw the quiver/streamline direction field while Dynamical System mode is active. */
  showDirectionField: boolean;
  showTrajectories: boolean;
  trajectoryLineWidth: number;
  showTrajectoryArrows: boolean;
  showNullclineX: boolean;
  nullclineXColor: string;
  showNullclineY: boolean;
  nullclineYColor: string;
  nullclineLineWidth: number;
  showEquilibria: boolean;
  solver: OdeSolverConfig;
  initialConditions: OdeInitialCondition[];
}

export interface ScalarOdeItem {
  id: string;
  kind: "scalarOde";
  name: string;
  /** Right-hand side f(x, y) for dy/dx = f(x, y). */
  expression: string;
  showSlopeField: boolean;
  slopeDensity: number;
  slopeLength: number;
  slopeLineWidth: number;
  slopeColor: string;
  showSolutions: boolean;
  solutionLineWidth: number;
  solver: OdeSolverConfig;
  initialConditions: OdeInitialCondition[];
  color: string;
  visible: boolean;
}

/**
 * Legacy standalone dynamical-system item shape kept for migrating older saved
 * scene items into unified `QuiverFieldItem` with `dynamicalSystem.enabled = true`.
 */
export interface LegacyDynamicSystemItem {
  id: string;
  kind: "dynamicSystem";
  name: string;
  /** dx/dt = f(x, y) */
  pExpr: string;
  /** dy/dt = g(x, y) */
  qExpr: string;
  showDirectionField: boolean;
  mode?: VectorFieldMode;
  density: number;
  scale: number;
  normalize?: boolean;
  headSize?: number;
  colorByMagnitude: boolean;
  rampId?: RampId;
  streamDensity?: number;
  streamMaxLength?: number;
  streamStepSize?: number;
  streamDirection?: StreamlineDirection;
  streamShowArrows?: boolean;
  streamArrowSize?: number;
  streamArrowSpacing?: number;
  streamLineWidth?: number;
  streamColorByMagnitude?: boolean;
  divergence?: VectorFieldDivergenceConfig;
  curl?: VectorFieldCurlConfig;
  inspectionPoints?: BivariateInspectionPoint[];
  showTrajectories: boolean;
  trajectoryLineWidth: number;
  showTrajectoryArrows: boolean;
  showNullclineX: boolean;
  nullclineXColor: string;
  showNullclineY: boolean;
  nullclineYColor: string;
  nullclineLineWidth: number;
  showEquilibria: boolean;
  solver: OdeSolverConfig;
  initialConditions: OdeInitialCondition[];
  color: string;
  visible: boolean;
}

export type DiscreteMapAttractorMode = "cloud" | "density";

export interface DiscreteMapAttractorConfig {
  enabled: boolean;
  /** GPU supports both "cloud" and "density"; SVG renders point cloud only. */
  renderMode: DiscreteMapAttractorMode;
  iterations: number;
  transient: number;
  pointSize: number;
  pointOpacity: number;
  /** Log-density heatmap ramp (GPU only). */
  rampId: RampId;
  heatmapOpacity: number;
}

export interface DiscreteMapPeriodicConfig {
  enabled: boolean;
  /** Maximum period p to scan (1..6, default 4). */
  maxPeriod: number;
  showLabels: boolean;
}

export interface DiscreteMapBasinConfig {
  /** GPU-only basins of attraction raster layer. */
  enabled: boolean;
  resolution: number;
  opacity: number;
  maxIterations: number;
}

export interface DiscreteMapItem {
  id: string;
  kind: "discreteMap";
  name: string;
  /** x_{n+1} = f(x_n, y_n) */
  xExpr: string;
  /** y_{n+1} = g(x_n, y_n) */
  yExpr: string;
  /** Plotted orbit length per initial condition. */
  iterations: number;
  /** Transient steps skipped for attractor sampling & Lyapunov warmup. */
  transient: number;
  /** Divergence / escape radius threshold. */
  escapeRadius: number;
  showOrbits: boolean;
  connectLines: boolean;
  pointSize: number;
  lineWidth: number;
  attractor: DiscreteMapAttractorConfig;
  periodic: DiscreteMapPeriodicConfig;
  basins: DiscreteMapBasinConfig;
  showLyapunov: boolean;
  /** Steps per second during inline iteration animation. */
  animationSpeed: number;
  initialConditions: OdeInitialCondition[];
  color: string;
  visible: boolean;
}

export type HigherOrderOdeViewMode = "solution" | "phase" | "both";

export interface HigherOrderOdeInitialCondition {
  id: string;
  label: string;
  /** Initial independent variable x₀. */
  x0: number;
  /** State vector [y(x₀), y'(x₀), ..., y^(n-1)(x₀)]. */
  values: number[];
  color: string;
  visible: boolean;
  /** Optional override for this specific initial condition. */
  direction?: OdeDirection;
}

export interface HigherOrderOdeItem {
  id: string;
  kind: "higherOrderOde";
  name: string;
  /** Differential equation order n >= 1 for y^(n) = F(x, y, y', ..., y^(n-1)). */
  order: number;
  /** Right-hand side F(x, y, y', ..., y^(n-1)), or full equation y^(n) = F(...). */
  rhsExpr: string;
  /** Active display mode: solution y(x), 2D phase portrait, or both overlaid. */
  viewMode: HigherOrderOdeViewMode;
  /** Optional derivative curve visibility indexed by k - 1 for k = 1..n-1. */
  visibleDerivatives: boolean[];
  /** State variable indices [xAxisIdx, yAxisIdx] in 0..n-1 for 2D phase portrait. */
  phaseAxes: [number, number];
  /** Draw directional flow arrows along 2D phase portrait curves. */
  showPhaseArrows: boolean;
  /** Primary stroke width in pixels. */
  lineWidth: number;
  solver: OdeSolverConfig;
  initialConditions: HigherOrderOdeInitialCondition[];
  color: string;
  visible: boolean;
}

export type Vector2DLineStyle = "solid" | "dashed" | "dotted";

export type Vector2DArithmeticKind = "addsub" | "dot" | "wedge";

export type Vector2DAddSubConstruction = "head-to-tail" | "parallelogram";

export type Vector2DProjectionDirection = "a-on-b" | "b-on-a";

export interface Vector2DComponentsConfig {
  enabled: boolean;
  showArrows: boolean;
  showGuides: boolean;
  showLabels: boolean;
  projectToAxes: boolean;
}

export interface Vector2DArithmeticOperand {
  /** Canonical vector ref ID: "vec:<id>", "arith:<opId>", or "tx:<txId>:<srcRefId>". */
  refId: string;
  /** +1 for addition, -1 for subtraction (visualized as adding the negated vector). */
  sign: 1 | -1;
}

export interface Vector2DArithmeticOp {
  id: string;
  kind: Vector2DArithmeticKind;
  label: string;
  visible: boolean;
  color: string;
  lineStyle: Vector2DLineStyle;
  lineWidth: number;
  /** Used by addsub (2+ operands, owner vector is usually first). */
  operands: Vector2DArithmeticOperand[];
  construction: Vector2DAddSubConstruction;
  showOperands: boolean;
  showGuides: boolean;
  showResultant: boolean;
  showResultantReadout: boolean;
  resultOriginX: number;
  resultOriginY: number;
  /** Used by dot & wedge products. */
  firstRefId: string;
  secondRefId: string;
  commonOrigin: boolean;
  commonOriginX: number;
  commonOriginY: number;
  /** Dot product visualization toggles. */
  showAngleArc: boolean;
  showProjection: boolean;
  projectionDirection: Vector2DProjectionDirection;
  showProjectionGuide: boolean;
  showProjectionLength: boolean;
  /** Wedge product visualization toggles. */
  showParallelogram: boolean;
  showOrientation: boolean;
  showAbsArea: boolean;
}

export type Vector2DMatrixPreset =
  "custom" | "rotation" | "scale" | "reflection" | "shear" | "projection";

export interface Vector2DMatrixTransform {
  id: string;
  label: string;
  visible: boolean;
  /** 2x2 matrix entries in row-major order: [[m00, m01], [m10, m11]]. */
  m00: number;
  m01: number;
  m10: number;
  m11: number;
  preset: Vector2DMatrixPreset;
  /** Parameters powering configurable presets (angles stored in radians). */
  angleRad: number;
  scaleX: number;
  scaleY: number;
  shearX: number;
  shearY: number;
  reflectionAxis: "x" | "y" | "line";
  projectionAxis: "x" | "y" | "line";
  /** Target vector refs (defaults to [ownerRefId]). Supports chaining derived vectors. */
  targetRefIds: string[];
  /** When false (default), transforms vector components only and keeps original anchor. */
  transformOrigin: boolean;
  showOriginal: boolean;
  showTransformed: boolean;
  showBasis: boolean;
  showGrid: boolean;
  color: string;
  lineStyle: Vector2DLineStyle;
  lineWidth: number;
}

export interface Vector2DItem {
  id: string;
  kind: "vector";
  name: string;
  originX: number;
  originY: number;
  /** Vector components (vx, vy) in world coordinates. */
  vx: number;
  vy: number;
  color: string;
  visible: boolean;
  lineWidth: number;
  /** Default canvas display is arrow + name only; details are opt-in. */
  showCoords: boolean;
  showMagnitude: boolean;
  showDirection: boolean;
  components: Vector2DComponentsConfig;
  arithmetic: Vector2DArithmeticOp[];
  transformations: Vector2DMatrixTransform[];
}

export type EquationLineStyle = "solid" | "dashed" | "dotted";

export interface NonlinearEquationEntry {
  id: string;
  label: string;
  /** Implicit equation (e.g. "x^2 + y^2 = 4") or residual expression ("x^2 + y^2 - 4"). */
  rawExpr: string;
  /** Whether the equation actively constrains the solver. */
  enabled: boolean;
  /** Whether the equation's zero-level curve is rendered on the canvas. */
  visible: boolean;
  color: string;
  lineStyle: EquationLineStyle;
  lineWidth: number;
}

export type NonlinearSolverDomainMode = "viewport" | "fixed";

export interface NonlinearSystemSolverConfig {
  domainMode: NonlinearSolverDomainMode;
  fixedBounds: WorldBounds;
  residualTol: number;
  spatialTol: number;
  maxIterations: number;
  maxSubdivisionDepth: number;
  maxCells: number;
  maxSolutions: number;
  /** Opt-in least-squares near-zero residual minima for overdetermined/inconsistent systems. */
  includeNearMinima: boolean;
  /** Automatically re-solve after debounced edits or viewport pans/zooms. */
  autoSolve: boolean;
}

export interface NonlinearSystemVisualizationConfig {
  showSolutionMarkers: boolean;
  showCoordinateLabels: boolean;
  showSharedCurves: boolean;
  showResidualHeatmap: boolean;
  showResidualContours: boolean;
  residualColormap: RampId;
  residualOpacity: number;
  residualContourLevels: number;
  residualLogScale: boolean;
  markerSize: number;
  highlightColor: string;
  sharedCurveWidth: number;
}

export interface NonlinearSystemItem {
  id: string;
  kind: "nonlinearSystem";
  name: string;
  equations: NonlinearEquationEntry[];
  solver: NonlinearSystemSolverConfig;
  visualization: NonlinearSystemVisualizationConfig;
  pinnedSolutionId: string | null;
  color: string;
  visible: boolean;
}

export type VisualizationItem =
  | RealFunctionItem
  | ParametricCurveItem
  | ContourPlotItem
  | QuiverFieldItem
  | HeatmapItem
  | DiscreteMapItem
  | HigherOrderOdeItem
  | Vector2DItem
  | NonlinearSystemItem;

export type PolarVisualizationItem =
  | PolarFunctionItem
  | ParametricCurveItem
  | ContourPlotItem
  | QuiverFieldItem
  | HeatmapItem;

export interface TangentItem {
  id: string;
  functionId: string;
  x: number;
  enabled: boolean;
  showLine: boolean;
  showCoords: boolean;
  showDerivative: boolean;
}

export interface IntegralItem {
  id: string;
  functionId: string;
  a: number;
  b: number;
  enabled: boolean;
  showSigned: boolean;
  showArea: boolean;
}

export interface PolarTangentItem {
  id: string;
  functionId: string;
  theta: number;
  enabled: boolean;
  showLine: boolean;
  showCoords: boolean;
  showDerivative: boolean;
}

export interface PolarIntegralItem {
  id: string;
  functionId: string;
  a: number;
  b: number;
  enabled: boolean;
  showArea: boolean;
  showBoundary: boolean;
}

export interface ExtremumItem {
  id: string;
  functionId: string;
  enabled: boolean;
  showCoords: boolean;
}

export interface RootItem {
  id: string;
  functionId: string;
  enabled: boolean;
  showCoords: boolean;
}

export interface IntersectionItem {
  id: string;
  functionIdA: string;
  functionIdB: string;
  enabled: boolean;
  showCoords: boolean;
}

export interface ExtremumPoint {
  x: number;
  y: number;
  kind: "min" | "max" | "stationary";
  /** True for smooth stationary points where f'(x) = 0; false for sharp corners. */
  stationary?: boolean;
  firstDerivative?: number | null;
  secondDerivative?: number | null;
  /** True when f'(x) = 0 and f''(x) = 0 (second derivative test inconclusive). */
  degenerate?: boolean;
}

export interface InflectionItem {
  id: string;
  functionId: string;
  enabled: boolean;
  showCoords: boolean;
}

export interface InflectionPoint {
  x: number;
  y: number;
  /** True when f''(x) exists at the point; false for undefined-f'' concavity flips (e.g., cbrt(x)). */
  secondDerivativeDefined: boolean;
  firstDerivative: number | null;
  secondDerivative: number | null;
  transition: "concave-to-convex" | "convex-to-concave";
}

export interface RootPoint {
  x: number;
}

export interface IntersectionPoint {
  x: number;
  y: number;
}

export interface SnappingConfig {
  enabled: boolean;
  thresholdPx: number;
  showCoords: boolean;
}

export type ConcavityKind = "convex" | "concave" | "inconclusive" | "undefined";

export interface DerivativeResult {
  y: number | null;
  differentiable: boolean;
  slope: number | null;
  reason?: string;
  secondDerivative: number | null;
  secondDifferentiable: boolean;
  concavity: ConcavityKind;
  secondReason?: string;
}

export interface IntegralResult {
  valid: boolean;
  signed: number | null;
  area: number | null;
  warning?: string;
}

export interface SnapHit {
  functionId: string;
  x: number;
  y: number;
  screenX: number;
  screenY: number;
  distancePx: number;
  color: string;
  /** Optional human-readable curve/operator label shown in snap callouts. */
  label?: string;
  /** Populated in polar mode so callouts can display both (r, θ) and (x, y). */
  r?: number;
  theta?: number;
}

export interface PolarDerivativeResult {
  r: number | null;
  theta: number;
  x: number | null;
  y: number | null;
  drDtheta: number | null;
  dxDtheta: number | null;
  dyDtheta: number | null;
  slope: number | null;
  vertical: boolean;
  differentiable: boolean;
  reason?: string;
}

export interface PolarIntegralResult {
  valid: boolean;
  signed: number | null;
  area: number | null;
  warning?: string;
}

export interface TickLabelItem {
  text: string;
  /** World value of this tick. */
  value: number;
  /** Screen X pixel position of anchor. */
  x: number;
  /** Screen Y pixel position of anchor. */
  y: number;
  axis: "x" | "y";
  alignX: "left" | "center" | "right";
  alignY: "top" | "middle" | "bottom";
  /** True when clamped to plot boundary because origin axis panned out of view. */
  clamped: boolean;
  /** Endpoints of the tick mark in screen pixels. */
  tickX1: number;
  tickY1: number;
  tickX2: number;
  tickY2: number;
}

export interface StrokeSegmentInstance {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  halfWidth: number;
  color: RGBA;
  dashPeriod?: number;
}

export interface CircleMarkerInstance {
  cx: number;
  cy: number;
  radius: number;
  fill: RGBA;
  stroke: RGBA;
  strokeWidth: number;
  /** 0 = circle, 1 = diamond, 2 = up triangle (max), 3 = down triangle (min), 4 = square (root), 5 = cross (pole) */
  shape?: 0 | 1 | 2 | 3 | 4 | 5;
}

export interface FillTriangleVertex {
  x: number;
  y: number;
  /** +1 for positive contribution (above x-axis), -1 for negative (below x-axis, hatched). */
  sign: number;
  color: RGBA;
}

export interface TextCallout {
  text: string;
  x: number;
  y: number;
  alignX: "left" | "center" | "right";
  alignY: "top" | "middle" | "bottom";
  color: RGBA;
  bg: RGBA;
  fontSizePx?: number;
}

export interface HeatmapGpuData {
  width: number;
  height: number;
  data: Uint8Array;
  opacity: number;
  colormap: HeatmapColormap;
  /** World-space bounds the raster covers; anchors the texture to the grid while panning/zooming. */
  bounds?: WorldBounds;
}

export interface ContourSegmentData {
  segments: StrokeSegmentInstance[];
}

export interface ContourGpuLayer {
  id: string;
  exprKey: string;
  wgslExpr: string;
  glslExpr: string;
  min: number;
  max: number;
  levels: number;
  halfWidth: number;
  color: RGBA;
  useColormap: boolean;
  rampId: RampId;
  reverse?: boolean;
}

export interface PlotSceneData {
  transform: ViewTransform;
  coordSystem: CoordinateSystem;
  angleUnit: AngleUnit;
  axisLayout: AxisLayout;
  theme: ThemePalette;
  showCrosshair: boolean;
  pointerScreen: { x: number; y: number } | null;
  pointerWorld: { x: number; y: number } | null;
  snapHit: SnapHit | null;
  heatmap: HeatmapGpuData | null;
  contourLayers?: ContourGpuLayer[];
  integralTriangles: FillTriangleVertex[];
  strokes: StrokeSegmentInstance[];
  markers: CircleMarkerInstance[];
  labels: TextCallout[];
  complexDomain?: ComplexDomainScenePayload | null;
}

export function hexToRgba(hex: string, alpha = 1): RGBA {
  const clean = hex.replace("#", "");
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16) / 255;
    const g = Number.parseInt(clean[1] + clean[1], 16) / 255;
    const b = Number.parseInt(clean[2] + clean[2], 16) / 255;
    return [r, g, b, alpha];
  }
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  if ([r, g, b].some((v) => Number.isNaN(v))) return [0.15, 0.39, 0.92, alpha];
  return [r, g, b, alpha];
}

export function mixRgba(a: RGBA, b: RGBA, t: number): RGBA {
  const c = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * c,
    a[1] + (b[1] - a[1]) * c,
    a[2] + (b[2] - a[2]) * c,
    a[3] + (b[3] - a[3]) * c,
  ];
}
