import type { AngleUnit, OdeDirection, OdeSolverConfig, RGBA, ThemePalette } from "./types"
import type { ComplexDomainScenePayload } from "./complexTypes"
import type { Pde3DItem } from "./pdeTypes"
import type { RampId } from "./ramp"

export type WorkspaceTab = "2d" | "3d" | "complex"

export type ComplexDimension = "2d" | "3d"

export type ComplexHeightMode = "abs" | "logAbs" | "re" | "im"

export type CoordSystem3D = "cartesian" | "cylindrical" | "spherical"

export type AxisLayout3D = "cross" | "border"

export type DomainMode3D = "dynamic" | "custom"

export type InteractionMode3D = "orbit" | "inspect" | "edit"

export type SurfaceRenderStyle3D = "solid" | "colormap" | "wireframe"

export type SurfaceColormap3D = RampId

export interface Vec3 {
  x: number
  y: number
  z: number
}

export type ProjectionMode3D = "orthographic" | "perspective"

export interface Camera3D {
  /** Azimuth around +Z axis in radians. */
  azimuth: number
  /** Elevation above the XY plane in radians, clamped away from ±π/2. */
  elevation: number
  /** Distance from target in world units. */
  distance: number
  /** Orbit target in world coordinates (Z-up right-handed). */
  target: Vec3
  /** Vertical field of view in radians (used for perspective and matching ortho height). */
  fovY: number
  /** Projection mode: orthographic (default) or perspective. */
  projection?: ProjectionMode3D
  /**
   * Optional per-axis coordinate scale multipliers used in Dynamic mode to scale
   * coordinate ranges along X/Y/Z while keeping the viewable plot box aspect ratio fixed.
   */
  axisScale?: { x: number; y: number; z: number }
}

export interface Bounds3D {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
  zMin: number
  zMax: number
}

export interface SurfaceContourConfig {
  enabled: boolean
  interval: number
  color: string
  width: number
  useColormap?: boolean
  colormap?: SurfaceColormap3D
  reverseColormap?: boolean
}

export interface ProjectedContourConfig {
  xy: boolean
  xz: boolean
  yz: boolean
  interval: number
  color: string
  width: number
  useColormap?: boolean
  colormap?: SurfaceColormap3D
  reverseColormap?: boolean
}

export interface ExplicitSurface3DItem {
  id: string
  kind: "surface"
  name: string
  /** Expression in native coordinates: z=f(x,y), z=f(r,theta), or rho=f(theta,phi). */
  expression: string
  /** Optional explicit mode selector for cylindrical ("z" | "r"). Defaults to "z". */
  cylindricalSolveFor?: "z" | "r"
  uMin: number
  uMax: number
  vMin: number
  vMax: number
  resolution: number
  renderStyle: SurfaceRenderStyle3D
  colormap: SurfaceColormap3D
  reverseColormap?: boolean
  color: string
  opacity: number
  surfaceContours: SurfaceContourConfig
  projectedContours: ProjectedContourConfig
  visible: boolean
  diff?: SurfaceDiffConfig3D
  integration?: ExplicitSurfaceIntegrationConfig3D
}

export interface ParametricSurface3DItem {
  id: string
  kind: "parametricSurface"
  name: string
  /** In cartesian: x,y,z; in cylindrical: r,theta,z; in spherical: rho,theta,phi. */
  comp1Expr: string
  comp2Expr: string
  comp3Expr: string
  uMin: number
  uMax: number
  vMin: number
  vMax: number
  uSteps: number
  vSteps: number
  renderStyle: SurfaceRenderStyle3D
  colormap: SurfaceColormap3D
  reverseColormap?: boolean
  color: string
  opacity: number
  surfaceContours: SurfaceContourConfig
  projectedContours: ProjectedContourConfig
  flipNormal: boolean
  visible: boolean
  diff?: ParametricSurfaceDiffConfig3D
  integration?: ParametricSurfaceIntegrationConfig3D
}

export interface ParametricCurve3DItem {
  id: string
  kind: "curve"
  name: string
  comp1Expr: string
  comp2Expr: string
  comp3Expr: string
  tMin: number
  tMax: number
  samples: number
  color: string
  lineWidth: number
  visible: boolean
  diff?: CurveDiffConfig3D
  integration?: CurveIntegralConfig3D
}

export interface Ode3DInitialCondition {
  id: string
  label: string
  x: number
  y: number
  z: number
  color: string
  visible: boolean
  direction?: OdeDirection
}

export type Dynamics3DTab =
  | "flow"
  | "basins"
  | "attractors"
  | "stability"
  | "lyapunov"
  | "poincare"
  | "bifurcation"

export type Dynamics3DSliceAxis = "xy" | "xz" | "yz"

export type Dynamics3DComputeBackend = "auto" | "worker" | "gpu"

export type PoincareCrossingDirection = "positive" | "negative" | "both"

export type BifurcationObservable3D =
  | "poincare"
  | "extremaX"
  | "extremaY"
  | "extremaZ"
  | "equilibria"

export interface Dynamics3DAccuracyConfig {
  backend: Dynamics3DComputeBackend
  progressive: boolean
  maxHorizon: number
  tolerance: number
}

export interface Basins3DConfig {
  enabled: boolean
  resolution: number
  adaptiveRefinement: boolean
  convergenceRadius: number
  divergenceCeiling: number
  sliceAxis: Dynamics3DSliceAxis
  sliceOffset: number
  showSlice: boolean
  showBoundaryPoints: boolean
  showVolumeCloud: boolean
  horizon: number
}

export interface Attractors3DConfig {
  enabled: boolean
  transientTime: number
  sampleTime: number
  showPointCloud: boolean
  pointSize: number
  pointOpacity: number
  sampleSeeds: number
}

export interface Manifolds3DConfig {
  enabled: boolean
  showStable: boolean
  showUnstable: boolean
  seedOffset: number
  horizon: number
  patchRings: number
}

export interface Lyapunov3DConfig {
  enabled: boolean
  computeFullSpectrum: boolean
  renormInterval: number
  transientTime: number
  horizon: number
  colorTrajectoriesByStretching: boolean
  showFtleSlice: boolean
  showFtleVolume: boolean
  ftleSliceAxis: Dynamics3DSliceAxis
  ftleSliceOffset: number
  ftleResolution: number
  ftleHorizon: number
}

export interface Poincare3DConfig {
  enabled: boolean
  center: Vec3
  normal: Vec3
  halfExtent: number
  direction: PoincareCrossingDirection
  showPlane: boolean
  showMarkers: boolean
  markerSize: number
  maxCrossings: number
  horizon: number
}

export interface Bifurcation3DConfig {
  enabled: boolean
  parameterName: string
  paramMin: number
  paramMax: number
  steps: number
  observable: BifurcationObservable3D
  computeLyapunov: boolean
  continueEquilibria: boolean
  transientTime: number
  sampleTime: number
}

export interface VectorFieldDynamicalSystem3DConfig {
  enabled: boolean
  showDirectionField: boolean
  showTrajectories: boolean
  trajectoryLineWidth: number
  showTrajectoryArrows: boolean
  showNullsurfaceX: boolean
  nullsurfaceXColor: string
  showNullsurfaceY: boolean
  nullsurfaceYColor: string
  showNullsurfaceZ: boolean
  nullsurfaceZColor: string
  nullsurfaceOpacity: number
  nullsurfaceResolution: number
  showEquilibria: boolean
  equilibriumGridDensity: number
  solver: OdeSolverConfig
  initialConditions: Ode3DInitialCondition[]
  activeTab?: Dynamics3DTab
  accuracy?: Dynamics3DAccuracyConfig
  basins?: Basins3DConfig
  attractors?: Attractors3DConfig
  manifolds?: Manifolds3DConfig
  lyapunov?: Lyapunov3DConfig
  poincare?: Poincare3DConfig
  bifurcation?: Bifurcation3DConfig
}

export interface VectorField3DItem {
  id: string
  kind: "quiver"
  name: string
  pExpr: string
  qExpr: string
  rExpr: string
  density: number
  scale: number
  colorByMagnitude: boolean
  showDivergenceColors: boolean
  colormap?: SurfaceColormap3D
  reverseColormap?: boolean
  color: string
  visible: boolean
  diff?: VectorFieldDiffConfig3D
  integration?: VectorFieldIntegrationConfig3D
  dynamicalSystem?: VectorFieldDynamicalSystem3DConfig
}

export type Vector3DLineStyle = "solid" | "dashed" | "dotted"
export type Vector3DArithmeticKind = "addsub" | "dot" | "cross"
export type Vector3DAddSubConstruction = "head-to-tail" | "parallelogram"
export type Vector3DProjectionDirection = "aOnB" | "bOnA"
export type Vector3DMatrixPreset =
  | "custom"
  | "rotation"
  | "scale"
  | "reflection"
  | "shear"
  | "projection"

export interface Vector3DComponentsConfig {
  enabled: boolean
  showArrows: boolean
  showGuides: boolean
  showLabels: boolean
  projectToAxes: boolean
  projectToXY: boolean
}

export interface Vector3DArithmeticOperand {
  refId: string
  sign: 1 | -1
}

export interface Vector3DArithmeticOp {
  id: string
  kind: Vector3DArithmeticKind
  label: string
  visible: boolean
  color: string
  lineWidth: number
  lineStyle: Vector3DLineStyle
  /** Add/Sub operands (DAG refIds) */
  operands: Vector3DArithmeticOperand[]
  construction: Vector3DAddSubConstruction
  showIntermediate: boolean
  showOperands: boolean
  /** Dot & Cross operands (DAG refIds) */
  aRefId: string
  bRefId: string
  useCommonOrigin: boolean
  /** Dot options */
  showAngleArc: boolean
  showDotValue: boolean
  showProjection: boolean
  projectionDirection: Vector3DProjectionDirection
  /** Cross options */
  showParallelogram: boolean
  showCrossVector: boolean
  showAreaLabel: boolean
}

export interface Vector3DMatrixTransform {
  id: string
  label: string
  visible: boolean
  preset: Vector3DMatrixPreset
  // 3×3 matrix entries (row-major)
  m00: number
  m01: number
  m02: number
  m10: number
  m11: number
  m12: number
  m20: number
  m21: number
  m22: number
  // Preset helper parameters
  rotationAxis: "x" | "y" | "z" | "custom"
  axisX: number
  axisY: number
  axisZ: number
  angleRad: number
  scaleX: number
  scaleY: number
  scaleZ: number
  shearXY: number
  shearXZ: number
  shearYZ: number
  reflectionPlane: "xy" | "xz" | "yz"
  projectionPlane: "xy" | "xz" | "yz"
  // Targets & display options
  targetRefIds: string[]
  showOriginal: boolean
  showTransformed: boolean
  showBasis: boolean
  showGrid: boolean
  transformOrigin: boolean
  color: string
  lineWidth: number
  lineStyle: Vector3DLineStyle
}

export interface Vector3DItem {
  id: string
  kind: "vector"
  name: string
  color: string
  lineWidth: number
  lineStyle: Vector3DLineStyle
  visible: boolean
  originX: number
  originY: number
  originZ: number
  vx: number
  vy: number
  vz: number
  showComponentsLabel: boolean
  showMagnitudeLabel: boolean
  showDirectionLabel: boolean
  components: Vector3DComponentsConfig
  arithmetic: Vector3DArithmeticOp[]
  transformations: Vector3DMatrixTransform[]
}

export type Plot3DItem =
  | ExplicitSurface3DItem
  | ParametricSurface3DItem
  | ParametricCurve3DItem
  | VectorField3DItem
  | Vector3DItem
  | Pde3DItem

export interface Complex3DConfig {
  heightMode: ComplexHeightMode
  heightScale: number
  clampMax: number
  resolution: number
  opacity: number
  renderStyle: "colormap" | "wireframe"
  surfaceContours: boolean
  contourInterval: number
  projectedContoursXY: boolean
}

export interface PinnedPoint3D {
  id: string
  label: string
  world: Vec3
  plotId: string | null
  plotName: string | null
  value: number | null
  normal: Vec3 | null
}

export interface PickHit3D {
  plotId: string
  plotName: string
  world: Vec3
  normal: Vec3 | null
  /** Scalar value at hit (z for explicit surface, height/value for parametric/complex). */
  value: number | null
  /** Parameter pair (u, v) or t if available. */
  params: { u: number; v: number } | { t: number } | null
  distance: number
  clipped?: boolean
}

export type CriticalPointKind3D = "min" | "max" | "saddle" | "inconclusive"

export interface CriticalPoint3D {
  id: string
  kind: CriticalPointKind3D
  x: number
  y: number
  z: number
  gradNorm: number
  eig1: number
  eig2: number
  note: string
  /** Distinguishes smooth ∇f = 0 roots from defined points where ∇f is undefined or discontinuous. */
  reason?: "stationary" | "undefined-gradient"
}

export interface DiffPoint3D {
  id: string
  label: string
  color: string
  visible: boolean
  surfaceId: string
  /** Domain coordinates: (x, y) for Cartesian explicit scalar surfaces; (u, v) for parametric or non-Cartesian surfaces. */
  u: number
  v: number
  showTangentPlane: boolean
  showNormal: boolean
  showGradient: boolean
  showDirectional: boolean
  /** Canonical unit direction angle in degrees [0, 360) within the local tangent frame / XY-plane. */
  dirAngleDeg: number
  /** Half-extent of the local tangent plane patch in world units. */
  planeSize: number
  /** Multiplier for normal, gradient, and directional arrows. */
  vectorScale: number
}

export interface DiffPointResult3D {
  pointId: string
  surfaceId: string
  surfaceKind: "surface" | "parametricSurface"
  valid: boolean
  world: Vec3 | null
  normal: Vec3 | null
  tangentU: Vec3 | null
  tangentV: Vec3 | null
  basisE1: Vec3 | null
  basisE2: Vec3 | null
  /** Classical 2D gradient (fx, fy) when target is a Cartesian explicit scalar surface. */
  gradient2d: { gx: number; gy: number; norm: number } | null
  /** 3D tangent vector on the surface pointing in the steepest-ascent direction of height z. */
  surfaceGradient: Vec3 | null
  gradientNorm: number
  /** Unit direction vector in the XY-plane (Cartesian scalar) or tangent basis (parametric). */
  unitDir2d: { ux: number; uy: number }
  /** 3D tangent vector representing the directional derivative arrow on the surface. */
  directionalVec: Vec3 | null
  directionalDerivative: number | null
  hessian: { fxx: number; fxy: number; fyy: number; det: number; eig1: number; eig2: number } | null
  note: string | null
}

export interface GradientFieldConfig3D {
  enabled: boolean
  density: number
  scale: number
  colorByMagnitude: boolean
  colormap: SurfaceColormap3D
  color: string
}

export interface SurfaceGradientSample3D {
  world: Vec3
  normal: Vec3
  gradient: Vec3
  magnitude: number
}

export interface DifferentialAnalysisConfig {
  enabled: boolean
  targetSurfaceId: string | null
  /** Multi-point interactive evaluation points attached to scalar or parametric surfaces. */
  points: DiffPoint3D[]
  selectedPointId: string | null
  /** Optional plotwise gradient field rendered directly on the target surface. */
  gradientField: GradientFieldConfig3D
  detectCriticalPoints: boolean
  criticalGridSize: number
  /** Legacy single-probe fields retained for backwards compatibility. */
  probeX: number
  probeY: number
  dirX: number
  dirY: number
  showGradient: boolean
  showDirectional: boolean
  showTangentPlane: boolean
}

export interface DifferentialProbeResult {
  valid: boolean
  world: Vec3 | null
  gradient: { gx: number; gy: number; norm: number } | null
  directionalDerivative: number | null
  unitDir: { ux: number; uy: number }
  hessian: { fxx: number; fxy: number; fyy: number; det: number; eig1: number; eig2: number } | null
  note: string | null
}

export interface LineIntegralConfig {
  enabled: boolean
  integrandExpr: string
  /** Editable 3D polyline vertices. */
  vertices: Vec3[]
  mode: "polyline" | "parametric"
  xExpr: string
  yExpr: string
  zExpr: string
  tMin: number
  tMax: number
  subdivisions: number
}

export interface SurfaceIntegralConfig {
  enabled: boolean
  targetSurfaceId: string | null
  integrandExpr: string
  uMin: number
  uMax: number
  vMin: number
  vMax: number
  resolution: number
  showRegionOverlay: boolean
}

export interface VectorCalculusConfig {
  enabled: boolean
  targetFieldId: string | null
  targetSurfaceId: string | null
  showNormals: boolean
  normalDensity: number
  flipOrientation: boolean
  showDivergenceOnSurface: boolean
  fluxResolution: number
}

export interface IntegralResult3D {
  valid: boolean
  value: number | null
  errorEstimate: number | null
  samples: number
  warning: string | null
}

export interface DivergenceProbeResult {
  valid: boolean
  value: number | null
  partials: { dPdx: number; dQdy: number; dRdz: number } | null
  warning: string | null
}

/**
 * Interleaved vertex layout for lit 3D surfaces:
 * [px, py, pz, nx, ny, nz, r, g, b, a, bx, by, bz] -> 13 floats (52 bytes)
 */
export const SURFACE_VERTEX_FLOATS = 13

/**
 * Interleaved vertex layout for 3D line segments:
 * [px, py, pz, r, g, b, a] -> 7 floats (28 bytes)
 */
export const LINE_VERTEX_FLOATS = 7

export interface Plot3DMeshPayload {
  /** Opaque surface vertices (drawn with depth write enabled). */
  opaqueVertices: Float32Array
  /** Translucent surface vertices (depth pre-pass + camera-sorted back-to-front blend). */
  translucentVertices: Float32Array
  /** Base 3D line segment vertices (frame, projected contours, curves, vectors). */
  lineVertices: Float32Array
  /** Optional subtle grid line segment vertices rendered with thinner AA width. */
  gridLineVertices?: Float32Array
  /** Optional emphasized coordinate axis line segment vertices rendered with thicker AA width. */
  axisLineVertices?: Float32Array
  /** Surface contour / wireframe overlay line segments drawn after surfaces with depth bias. */
  contourLineVertices?: Float32Array
  /** Surface-attached translucent polygon overlays (double/surface integrals) drawn above surfaces without z-fighting. */
  surfaceOverlayTriVertices?: Float32Array
  /** Surface-attached line overlays (gradient field arrows, line-integral polylines, polygon borders) drawn above surfaces. */
  surfaceOverlayLineVertices?: Float32Array
  /** Emphasized surface-attached line overlays (active line-integral path & projected surface curve) drawn above surfaces. */
  surfaceOverlayAccentLineVertices?: Float32Array
  /** Optional hover projection line segments (Inspect/Pick onto XY, XZ, ZY planes). */
  inspectLineVertices?: Float32Array
  /** Monotonic revision token so GPU backends skip redundant uploads while orbiting. */
  meshRevision?: number
  /** Monotonic revision token for base line buffers (swaps when octant back-walls flip). */
  lineRevision?: number
  /** Whether translucent surfaces should run a depth-only pre-pass to eliminate back-face bleed. */
  useTranslucentDepthPrepass?: boolean
  /** Whether to blend wireframe barycentric edges on surface triangles. */
  wireframeMask: number
}

export interface Plot3DSceneData {
  camera: Camera3D
  bounds: Bounds3D
  coordSystem: CoordSystem3D
  angleUnit: AngleUnit
  axisLayout: AxisLayout3D
  theme: ThemePalette
  meshes: Plot3DMeshPayload
  /** Optional 2D-projected highlight markers & text labels rendered via shared overlay passes. */
  screenLabels: Array<{
    text: string
    world: Vec3
    color: RGBA
    bg: RGBA
    fontSizePx?: number
  }>
  screenMarkers: Array<{
    world: Vec3
    radius: number
    fill: RGBA
    stroke: RGBA
    strokeWidth: number
    shape?: 0 | 1 | 2 | 3 | 4 | 5
  }>
  /** Wireframe intensity (0 = shaded only, 1 = wireframe overlay emphasis). */
  wireframeWeight?: number
  /** Optional per-fragment GPU complex domain coloring payload for 3D complex relief mode. */
  complexSurface?: ComplexDomainScenePayload & {
    opacity: number
    clampCeiling: number
  }
}

export const DEFAULT_CAMERA_3D: Camera3D = {
  azimuth: 0.72,
  elevation: 0.56,
  distance: 13.5,
  target: { x: 0, y: 0, z: 0 },
  fovY: (42 * Math.PI) / 180,
  projection: "orthographic",
}

export const DEFAULT_BOUNDS_3D: Bounds3D = {
  xMin: -4,
  xMax: 4,
  yMin: -4,
  yMax: 4,
  zMin: -2.2,
  zMax: 2.2,
}

export const DEFAULT_COMPLEX_3D_CONFIG: Complex3DConfig = {
  heightMode: "logAbs",
  heightScale: 1.0,
  clampMax: 3.0,
  resolution: 64,
  opacity: 0.94,
  renderStyle: "colormap",
  surfaceContours: false,
  contourInterval: 0.5,
  projectedContoursXY: false,
}

/** Starter 3D scene confirmed in Phase 1: sin(x)*cos(y) with colormap + XY projected contours. */
export const INITIAL_PLOT3D_ITEMS: Plot3DItem[] = [
  {
    id: "s3-wave",
    kind: "surface",
    name: "S₁",
    expression: "sin(x) * cos(y)",
    cylindricalSolveFor: "z",
    uMin: -3.8,
    uMax: 3.8,
    vMin: -3.8,
    vMax: 3.8,
    resolution: 64,
    renderStyle: "colormap",
    colormap: "viridis",
    reverseColormap: false,
    color: "#2563eb",
    opacity: 0.92,
    surfaceContours: {
      enabled: false,
      interval: 0.4,
      color: "#0f172a",
      width: 1.2,
      useColormap: false,
      colormap: "viridis",
      reverseColormap: false,
    },
    projectedContours: {
      xy: true,
      xz: false,
      yz: false,
      interval: 0.4,
      color: "#2563eb",
      width: 1.2,
      useColormap: false,
      colormap: "viridis",
      reverseColormap: false,
    },
    visible: true,
  },
]

export const DEFAULT_GRADIENT_FIELD_CONFIG: GradientFieldConfig3D = {
  enabled: false,
  density: 7,
  scale: 0.75,
  colorByMagnitude: true,
  colormap: "plasma",
  color: "#ef4444",
}

export const DEFAULT_DIFF_CONFIG: DifferentialAnalysisConfig = {
  enabled: false,
  targetSurfaceId: "s3-wave",
  points: [
    {
      id: "dp-1",
      label: "P₁",
      color: "#f97316",
      visible: true,
      surfaceId: "s3-wave",
      u: 0.8,
      v: 0.6,
      showTangentPlane: true,
      showNormal: true,
      showGradient: true,
      showDirectional: true,
      dirAngleDeg: 27,
      planeSize: 0.95,
      vectorScale: 1.0,
    },
  ],
  selectedPointId: "dp-1",
  gradientField: DEFAULT_GRADIENT_FIELD_CONFIG,
  detectCriticalPoints: true,
  criticalGridSize: 18,
  probeX: 0.8,
  probeY: 0.6,
  dirX: 1,
  dirY: 0.5,
  showGradient: true,
  showDirectional: true,
  showTangentPlane: false,
}

export const DEFAULT_LINE_INTEGRAL_CONFIG: LineIntegralConfig = {
  enabled: false,
  integrandExpr: "1 + 0.25 * (x^2 + y^2)",
  vertices: [
    { x: -2.0, y: -1.5, z: 0.2 },
    { x: 0.0, y: 0.2, z: 1.0 },
    { x: 2.0, y: 1.4, z: -0.1 },
  ],
  mode: "polyline",
  xExpr: "2 * cos(t)",
  yExpr: "2 * sin(t)",
  zExpr: "0.35 * t",
  tMin: 0,
  tMax: Math.PI * 2,
  subdivisions: 64,
}

export const DEFAULT_SURFACE_INTEGRAL_CONFIG: SurfaceIntegralConfig = {
  enabled: false,
  targetSurfaceId: "s3-wave",
  integrandExpr: "1",
  uMin: -1.5,
  uMax: 1.5,
  vMin: -1.5,
  vMax: 1.5,
  resolution: 20,
  showRegionOverlay: true,
}

export const DEFAULT_VECTOR_CALC_CONFIG: VectorCalculusConfig = {
  enabled: false,
  targetFieldId: null,
  targetSurfaceId: "s3-wave",
  showNormals: true,
  normalDensity: 6,
  flipOrientation: false,
  showDivergenceOnSurface: false,
  fluxResolution: 18,
}

export const PLOT3D_PRESETS = {
  cartesian: [
    { label: "sin(x)·cos(y)", expr: "sin(x) * cos(y)" },
    { label: "Saddle x²−y²", expr: "0.18 * (x^2 - y^2)" },
    { label: "Ripple sin(r)/r", expr: "2 * sin(sqrt(x^2 + y^2)) / (sqrt(x^2 + y^2) + 0.4)" },
    { label: "Gaussian peak", expr: "2 * exp(-0.22 * (x^2 + y^2))" },
  ],
  cylindrical: [
    { label: "Cone z = 0.6r", expr: "0.6 * r", solveFor: "z" as const },
    { label: "Paraboloid 0.2r²", expr: "0.2 * r^2 - 1.5", solveFor: "z" as const },
    { label: "Wave cos(3θ)·e⁻ʳ", expr: "1.8 * cos(3 * theta) * exp(-0.25 * r)", solveFor: "z" as const },
    { label: "Ripple r = 2+0.5cos(4θ)", expr: "2 + 0.5 * cos(4 * theta)", solveFor: "r" as const },
  ],
  spherical: [
    { label: "Sphere ρ = 2.4", expr: "2.4" },
    { label: "Y₂⁰ lobe |3cos²φ−1|", expr: "1.1 * abs(3 * cos(phi)^2 - 1) + 0.4" },
    { label: "Cardioid 1.4+cosφ", expr: "1.4 + cos(phi)" },
    { label: "Flower 1.6+0.6sin(4θ)sinφ", expr: "1.6 + 0.6 * sin(4 * theta) * sin(phi)" },
  ],
}

// ============================================================================
// Per-Object 3D Calculus & Unified Transform Gizmo Types
// ============================================================================

export type QuadratureTolerancePreset = "fast" | "balanced" | "high"

export type PlanarDomainMode = "rectangle" | "polygon" | "parametric"

export type VolumeDomainMode = "box" | "parametric"

export type VectorVolumeQuantity = "divergence" | "magnitude" | "custom"

export interface Point2D {
  x: number
  y: number
}

export type GizmoAxisHandle = "x" | "y" | "z" | "xy" | "xz" | "yz" | "u" | "v" | "free"

export type GizmoConfig3D =
  | { mode: "full" }
  | { mode: "surfaceXY" }
  | { mode: "parametricUV"; dirU: Vec3; dirV: Vec3 }

export type SelectedHandle3D =
  | { kind: "surfaceDiffPoint"; itemId: string; pointId: string }
  | { kind: "surfaceLineVertex"; itemId: string; index: number }
  | { kind: "surfaceLineBound"; itemId: string; bound: "a" | "b" }
  | { kind: "surfaceDoublePolyVertex"; itemId: string; index: number }
  | { kind: "surfaceScalarPolyVertex"; itemId: string; index: number }
  | { kind: "paramSurfaceDiffPoint"; itemId: string; pointId: string }
  | { kind: "paramSurfaceVolumeCorner"; itemId: string; corner: "min" | "max" }
  | { kind: "curveDiffPoint"; itemId: string; pointId: string }
  | { kind: "curveIntegralBound"; itemId: string; bound: "a" | "b" }
  | { kind: "vectorFieldDiffPoint"; itemId: string; pointId: string }
  | { kind: "vectorFieldLineVertex"; itemId: string; index: number }
  | { kind: "vectorFieldLineBound"; itemId: string; bound: "a" | "b" }
  | { kind: "vectorFieldVolumeCorner"; itemId: string; corner: "min" | "max" }
  | { kind: "vectorFieldOdeIC"; itemId: string; icId: string }
  | { kind: "vectorFieldPoincareCenter"; itemId: string }
  | { kind: "vectorFieldPoincareNormal"; itemId: string }
  | { kind: "vector3dTip"; itemId: string }
  | { kind: "vector3dOrigin"; itemId: string }
  | { kind: "pdeProbe"; itemId: string; probeId: string }
  | { kind: "pdeSlice"; itemId: string; axis: "x" | "y" | "z" }

export const CALC_POINT_COLORS_3D = [
  "#f97316",
  "#10b981",
  "#06b6d4",
  "#ec4899",
  "#8b5cf6",
  "#eab308",
  "#ef4444",
] as const

export interface SurfaceDiffConfig3D {
  enabled: boolean
  points: DiffPoint3D[]
  gradientField: GradientFieldConfig3D
  detectCriticalPoints: boolean
  criticalGridSize: number
}

export interface ParametricSurfaceDiffConfig3D {
  enabled: boolean
  points: DiffPoint3D[]
}

export interface SurfaceLineIntegralConfig3D {
  enabled: boolean
  mode: "polyline" | "parametric"
  integrandExpr: string
  /** Vertices in the xy-plane (z ignored for planar path, used for surface projection). */
  vertices: Point2D[]
  xExpr: string
  yExpr: string
  tMin: number
  tMax: number
  /** Normalized start/end bounds [0, 1] along the active path (polyline fraction or t fraction). */
  boundA: number
  boundB: number
  showPath: boolean
  showProjection: boolean
  tolerance: QuadratureTolerancePreset
}

export interface SurfaceDoubleIntegralConfig3D {
  enabled: boolean
  integrandExpr: string
  domainMode: PlanarDomainMode
  xMin: number
  xMax: number
  yMin: number
  yMax: number
  polygon: Point2D[]
  /** Parametric boundary in (u, v) where u ∈ [paramUMin, paramUMax] and r(u) or y(u) bounds. */
  paramUMin: number
  paramUMax: number
  paramYMinExpr: string
  paramYMaxExpr: string
  showDomain: boolean
  showVolumeUnderSurface: boolean
  tolerance: QuadratureTolerancePreset
}

export interface SurfaceScalarIntegralConfig3D {
  enabled: boolean
  integrandExpr: string
  domainMode: PlanarDomainMode
  uMin: number
  uMax: number
  vMin: number
  vMax: number
  polygon: Point2D[]
  paramUMin: number
  paramUMax: number
  paramVMinExpr: string
  paramVMaxExpr: string
  showRegionOverlay: boolean
  tolerance: QuadratureTolerancePreset
}

export interface ParametricSurfaceVolumeIntegralConfig3D {
  enabled: boolean
  integrandExpr: string
  domainMode: VolumeDomainMode
  xMin: number
  xMax: number
  yMin: number
  yMax: number
  zMin: number
  zMax: number
  /** Parametric sphere/cylinder preset bounds for enclosed 3D regions. */
  paramShape: "cylinder" | "sphere"
  paramRadius: number
  paramZMin: number
  paramZMax: number
  showDomain: boolean
  tolerance: QuadratureTolerancePreset
}

export interface ExplicitSurfaceIntegrationConfig3D {
  lineIntegral: SurfaceLineIntegralConfig3D
  doubleIntegral: SurfaceDoubleIntegralConfig3D
  surfaceIntegral: SurfaceScalarIntegralConfig3D
}

export interface ParametricSurfaceIntegrationConfig3D {
  surfaceIntegral: SurfaceScalarIntegralConfig3D
  volumeIntegral: ParametricSurfaceVolumeIntegralConfig3D
}

export interface CurveDiffPoint3D {
  id: string
  label: string
  color: string
  visible: boolean
  t: number
  showVelocity: boolean
  showAcceleration: boolean
  showNormal: boolean
  showBinormal: boolean
  vectorScale: number
}

export interface CurveDiffConfig3D {
  enabled: boolean
  points: CurveDiffPoint3D[]
}

export interface CurveIntegralConfig3D {
  enabled: boolean
  tA: number
  tB: number
  showArcLength: boolean
  showCurvatureIntegral: boolean
  showTorsionIntegral: boolean
  highlightSegment: boolean
  tolerance: QuadratureTolerancePreset
}

export interface CurveDiffPointResult3D {
  pointId: string
  valid: boolean
  t: number
  world: Vec3 | null
  velocity: Vec3 | null
  acceleration: Vec3 | null
  jerk: Vec3 | null
  speed: number
  unitTangent: Vec3 | null
  unitNormal: Vec3 | null
  unitBinormal: Vec3 | null
  curvature: number | null
  torsion: number | null
  note: string | null
}

export interface CurveIntegralsResult3D {
  arcLength: IntegralResult3D
  curvatureIntegral: IntegralResult3D
  torsionIntegral: IntegralResult3D
}

export interface VectorFieldDiffPoint3D {
  id: string
  label: string
  color: string
  visible: boolean
  position: Vec3
  showField: boolean
  showCurl: boolean
  showDivergence: boolean
  vectorScale: number
}

export interface VectorFieldDiffConfig3D {
  enabled: boolean
  points: VectorFieldDiffPoint3D[]
  showDivergenceHeatmap: boolean
  showDivSlices: boolean
  showDivPoints: boolean
  divSliceX: number
  divSliceY: number
  divSliceZ: number
  divResolution: number
  divOpacity: number
  divColormap?: SurfaceColormap3D
  divReverseColormap?: boolean
  showCurlField: boolean
  curlDensity: number
  curlScale: number
  curlColorByMagnitude: boolean
  curlColormap: SurfaceColormap3D
  curlReverseColormap?: boolean
}

export interface VectorFieldDiffPointResult3D {
  pointId: string
  valid: boolean
  world: Vec3
  field: Vec3 | null
  curl: Vec3 | null
  curlNorm: number
  divergence: number | null
  divPartials: { dPdx: number; dQdy: number; dRdz: number } | null
  note: string | null
}

export interface CurlFieldSample3D {
  world: Vec3
  curl: Vec3
  magnitude: number
}

export interface DivergenceVolumeSample3D {
  world: Vec3
  value: number
}

export interface DivergenceVolumeData3D {
  sliceXY: { z: number; xMin: number; xMax: number; yMin: number; yMax: number; res: number; values: Float32Array }
  sliceXZ: { y: number; xMin: number; xMax: number; zMin: number; zMax: number; res: number; values: Float32Array }
  sliceYZ: { x: number; yMin: number; yMax: number; zMin: number; zMax: number; res: number; values: Float32Array }
  points: DivergenceVolumeSample3D[]
  maxAbsDiv: number
}

export interface VectorFieldLineIntegralConfig3D {
  enabled: boolean
  mode: "polyline" | "parametric"
  vertices: Vec3[]
  xExpr: string
  yExpr: string
  zExpr: string
  tMin: number
  tMax: number
  boundA: number
  boundB: number
  showPath: boolean
  tolerance: QuadratureTolerancePreset
}

export interface VectorFieldFluxConfig3D {
  enabled: boolean
  surfaceSource: "custom" | "linked"
  linkedSurfaceId: string | null
  xExpr: string
  yExpr: string
  zExpr: string
  uMin: number
  uMax: number
  vMin: number
  vMax: number
  showNormals: boolean
  normalDensity: number
  flipOrientation: boolean
  tolerance: QuadratureTolerancePreset
}

export interface VectorFieldVolumeIntegralConfig3D {
  enabled: boolean
  quantity: VectorVolumeQuantity
  integrandExpr: string
  domainMode: VolumeDomainMode
  xMin: number
  xMax: number
  yMin: number
  yMax: number
  zMin: number
  zMax: number
  paramShape: "cylinder" | "sphere"
  paramRadius: number
  paramZMin: number
  paramZMax: number
  showDomain: boolean
  tolerance: QuadratureTolerancePreset
}

export interface VectorFieldIntegrationConfig3D {
  lineIntegral: VectorFieldLineIntegralConfig3D
  fluxIntegral: VectorFieldFluxConfig3D
  volumeIntegral: VectorFieldVolumeIntegralConfig3D
}

export function makeDefaultSurfaceDiffConfig(surfaceId: string): SurfaceDiffConfig3D {
  return {
    enabled: false,
    points: [
      {
        id: `${surfaceId}-dp-1`,
        label: "P₁",
        color: CALC_POINT_COLORS_3D[0],
        visible: true,
        surfaceId,
        u: 0.8,
        v: 0.6,
        showTangentPlane: true,
        showNormal: true,
        showGradient: true,
        showDirectional: true,
        dirAngleDeg: 30,
        planeSize: 0.9,
        vectorScale: 1.0,
      },
    ],
    gradientField: { ...DEFAULT_GRADIENT_FIELD_CONFIG },
    detectCriticalPoints: true,
    criticalGridSize: 16,
  }
}

export function makeDefaultParamSurfaceDiffConfig(surface: ParametricSurface3DItem): ParametricSurfaceDiffConfig3D {
  const uMid = 0.5 * (surface.uMin + surface.uMax)
  const vMid = 0.5 * (surface.vMin + surface.vMax)
  return {
    enabled: false,
    points: [
      {
        id: `${surface.id}-dp-1`,
        label: "P₁",
        color: CALC_POINT_COLORS_3D[0],
        visible: true,
        surfaceId: surface.id,
        u: uMid,
        v: vMid,
        showTangentPlane: true,
        showNormal: true,
        showGradient: true,
        showDirectional: true,
        dirAngleDeg: 35,
        planeSize: 0.85,
        vectorScale: 1.0,
      },
    ],
  }
}

export function makeDefaultExplicitSurfaceIntegration(surface: ExplicitSurface3DItem): ExplicitSurfaceIntegrationConfig3D {
  const uMid = 0.5 * (surface.uMin + surface.uMax)
  const vMid = 0.5 * (surface.vMin + surface.vMax)
  const uSpan = Math.max(0.5, surface.uMax - surface.uMin)
  const vSpan = Math.max(0.5, surface.vMax - surface.vMin)
  const hx = Math.min(1.5, uSpan * 0.25)
  const hy = Math.min(1.5, vSpan * 0.25)
  return {
    lineIntegral: {
      enabled: false,
      mode: "polyline",
      integrandExpr: "1",
      vertices: [
        { x: uMid - hx, y: vMid - hy },
        { x: uMid, y: vMid + 0.35 * hy },
        { x: uMid + hx, y: vMid + hy },
      ],
      xExpr: "1.5 * cos(t)",
      yExpr: "1.5 * sin(t)",
      tMin: 0,
      tMax: Math.PI * 2,
      boundA: 0,
      boundB: 1,
      showPath: true,
      showProjection: true,
      tolerance: "balanced",
    },
    doubleIntegral: {
      enabled: false,
      integrandExpr: "z",
      domainMode: "rectangle",
      xMin: uMid - hx,
      xMax: uMid + hx,
      yMin: vMid - hy,
      yMax: vMid + hy,
      polygon: [
        { x: uMid - hx, y: vMid - hy },
        { x: uMid + hx, y: vMid - hy * 0.6 },
        { x: uMid + hx * 0.7, y: vMid + hy },
        { x: uMid - hx * 0.9, y: vMid + hy * 0.8 },
      ],
      paramUMin: -1.5,
      paramUMax: 1.5,
      paramYMinExpr: "-sqrt(max(0, 2.25 - u^2))",
      paramYMaxExpr: "sqrt(max(0, 2.25 - u^2))",
      showDomain: true,
      showVolumeUnderSurface: true,
      tolerance: "balanced",
    },
    surfaceIntegral: {
      enabled: false,
      integrandExpr: "1",
      domainMode: "rectangle",
      uMin: uMid - hx,
      uMax: uMid + hx,
      vMin: vMid - hy,
      vMax: vMid + hy,
      polygon: [
        { x: uMid - hx, y: vMid - hy },
        { x: uMid + hx, y: vMid - hy * 0.7 },
        { x: uMid + hx * 0.6, y: vMid + hy },
        { x: uMid - hx * 0.8, y: vMid + hy * 0.9 },
      ],
      paramUMin: -1.5,
      paramUMax: 1.5,
      paramVMinExpr: "-sqrt(max(0, 2.25 - u^2))",
      paramVMaxExpr: "sqrt(max(0, 2.25 - u^2))",
      showRegionOverlay: true,
      tolerance: "balanced",
    },
  }
}

export function makeDefaultParamSurfaceIntegration(surface: ParametricSurface3DItem): ParametricSurfaceIntegrationConfig3D {
  const uSpan = Math.max(1e-3, surface.uMax - surface.uMin)
  const vSpan = Math.max(1e-3, surface.vMax - surface.vMin)
  const uA = surface.uMin + 0.15 * uSpan
  const uB = surface.uMax - 0.15 * uSpan
  const vA = surface.vMin + 0.15 * vSpan
  const vB = surface.vMax - 0.15 * vSpan
  return {
    surfaceIntegral: {
      enabled: false,
      integrandExpr: "1",
      domainMode: "rectangle",
      uMin: uA,
      uMax: uB,
      vMin: vA,
      vMax: vB,
      polygon: [
        { x: uA, y: vA },
        { x: uB, y: vA },
        { x: uB, y: vB },
        { x: uA, y: vB },
      ],
      paramUMin: uA,
      paramUMax: uB,
      paramVMinExpr: `${vA.toFixed(3)}`,
      paramVMaxExpr: `${vB.toFixed(3)}`,
      showRegionOverlay: true,
      tolerance: "balanced",
    },
    volumeIntegral: {
      enabled: false,
      integrandExpr: "1",
      domainMode: "box",
      xMin: -1.5,
      xMax: 1.5,
      yMin: -1.5,
      yMax: 1.5,
      zMin: -1.0,
      zMax: 1.0,
      paramShape: "sphere",
      paramRadius: 1.5,
      paramZMin: -1.5,
      paramZMax: 1.5,
      showDomain: true,
      tolerance: "balanced",
    },
  }
}

export function makeDefaultCurveDiffConfig(curve: ParametricCurve3DItem): CurveDiffConfig3D {
  const tMid = 0.5 * (curve.tMin + curve.tMax)
  return {
    enabled: false,
    points: [
      {
        id: `${curve.id}-cdp-1`,
        label: "C₁",
        color: CALC_POINT_COLORS_3D[0],
        visible: true,
        t: tMid,
        showVelocity: true,
        showAcceleration: true,
        showNormal: true,
        showBinormal: false,
        vectorScale: 0.7,
      },
    ],
  }
}

export function makeDefaultCurveIntegralConfig(curve: ParametricCurve3DItem): CurveIntegralConfig3D {
  const span = Math.max(1e-3, curve.tMax - curve.tMin)
  return {
    enabled: false,
    tA: curve.tMin + 0.15 * span,
    tB: curve.tMax - 0.15 * span,
    showArcLength: true,
    showCurvatureIntegral: true,
    showTorsionIntegral: true,
    highlightSegment: true,
    tolerance: "balanced",
  }
}

export function makeDefaultVectorFieldDiffConfig(fieldId: string): VectorFieldDiffConfig3D {
  return {
    enabled: false,
    points: [
      {
        id: `${fieldId}-vdp-1`,
        label: "F₁",
        color: CALC_POINT_COLORS_3D[0],
        visible: true,
        position: { x: 0.8, y: 0.8, z: 0.4 },
        showField: true,
        showCurl: true,
        showDivergence: true,
        vectorScale: 0.85,
      },
    ],
    showDivergenceHeatmap: false,
    showDivSlices: true,
    showDivPoints: true,
    divSliceX: 0,
    divSliceY: 0,
    divSliceZ: 0,
    divResolution: 14,
    divOpacity: 0.36,
    divColormap: "coolwarm",
    divReverseColormap: false,
    showCurlField: false,
    curlDensity: 4,
    curlScale: 0.75,
    curlColorByMagnitude: true,
    curlColormap: "plasma",
    curlReverseColormap: false,
  }
}

export function makeDefaultVectorFieldIntegrationConfig(): VectorFieldIntegrationConfig3D {
  return {
    lineIntegral: {
      enabled: false,
      mode: "polyline",
      vertices: [
        { x: -1.8, y: -1.2, z: 0.0 },
        { x: 0.0, y: 0.6, z: 0.8 },
        { x: 1.8, y: 1.2, z: -0.2 },
      ],
      xExpr: "1.8 * cos(t)",
      yExpr: "1.8 * sin(t)",
      zExpr: "0.25 * t",
      tMin: 0,
      tMax: Math.PI * 2,
      boundA: 0,
      boundB: 1,
      showPath: true,
      tolerance: "balanced",
    },
    fluxIntegral: {
      enabled: false,
      surfaceSource: "custom",
      linkedSurfaceId: null,
      xExpr: "u",
      yExpr: "v",
      zExpr: "0.25 * (u^2 - v^2)",
      uMin: -1.8,
      uMax: 1.8,
      vMin: -1.8,
      vMax: 1.8,
      showNormals: true,
      normalDensity: 5,
      flipOrientation: false,
      tolerance: "balanced",
    },
    volumeIntegral: {
      enabled: false,
      quantity: "divergence",
      integrandExpr: "1",
      domainMode: "box",
      xMin: -1.5,
      xMax: 1.5,
      yMin: -1.5,
      yMax: 1.5,
      zMin: -1.0,
      zMax: 1.0,
      paramShape: "sphere",
      paramRadius: 1.5,
      paramZMin: -1.5,
      paramZMax: 1.5,
      showDomain: true,
      tolerance: "balanced",
    },
  }
}

export function ensureItemCalculusDefaults3D<T extends Plot3DItem>(item: T): T {
  if (item.kind === "surface") {
    return {
      ...item,
      diff: item.diff ?? makeDefaultSurfaceDiffConfig(item.id),
      integration: item.integration ?? makeDefaultExplicitSurfaceIntegration(item),
    }
  }
  if (item.kind === "parametricSurface") {
    return {
      ...item,
      diff: item.diff ?? makeDefaultParamSurfaceDiffConfig(item),
      integration: item.integration ?? makeDefaultParamSurfaceIntegration(item),
    }
  }
  if (item.kind === "curve") {
    return {
      ...item,
      diff: item.diff ?? makeDefaultCurveDiffConfig(item),
      integration: item.integration ?? makeDefaultCurveIntegralConfig(item),
    }
  }
  if (item.kind === "vector" || item.kind === "pde") {
    return item
  }
  return {
    ...item,
    diff: item.diff ?? makeDefaultVectorFieldDiffConfig(item.id),
    integration: item.integration ?? makeDefaultVectorFieldIntegrationConfig(),
  }
}

export interface LegacyCalculus3DState {
  diffConfig?: Partial<DifferentialAnalysisConfig>
  lineIntConfig?: Partial<LineIntegralConfig>
  surfIntConfig?: Partial<SurfaceIntegralConfig>
  vecCalcConfig?: Partial<VectorCalculusConfig>
}

/**
 * Migrates standalone global 3D differential, integral, and vector calculus configs
 * into their matching Plot3DItem objects, preserving points, regions, and toggles.
 */
export function migrateLegacyCalculus3DState(
  items: Plot3DItem[],
  legacy?: LegacyCalculus3DState,
): Plot3DItem[] {
  const initialized = items.map((it) => ensureItemCalculusDefaults3D(it))
  if (!legacy) return initialized

  const firstSurfaceId = initialized.find((it) => it.kind === "surface" || it.kind === "parametricSurface")?.id ?? null
  const firstFieldId = initialized.find((it) => it.kind === "quiver")?.id ?? null

  return initialized.map((item) => {
    if (item.kind === "surface" || item.kind === "parametricSurface") {
      let next = item
      // Migrate differential points, gradient field, critical points
      if (legacy.diffConfig) {
        const dc = legacy.diffConfig
        const matchingPoints = (dc.points ?? []).filter((p) => p.surfaceId === item.id)
        const isTarget =
          dc.targetSurfaceId === item.id ||
          (!dc.targetSurfaceId && item.id === firstSurfaceId)
        if (matchingPoints.length > 0 || (isTarget && dc.enabled)) {
          if (next.kind === "surface") {
            const baseDiff = next.diff ?? makeDefaultSurfaceDiffConfig(next.id)
            next = {
              ...next,
              diff: {
                ...baseDiff,
                enabled: Boolean(dc.enabled) || baseDiff.enabled,
                points: matchingPoints.length > 0 ? matchingPoints : baseDiff.points,
                gradientField: isTarget && dc.gradientField ? { ...dc.gradientField } : baseDiff.gradientField,
                detectCriticalPoints:
                  isTarget && typeof dc.detectCriticalPoints === "boolean"
                    ? dc.detectCriticalPoints
                    : baseDiff.detectCriticalPoints,
                criticalGridSize:
                  isTarget && typeof dc.criticalGridSize === "number"
                    ? dc.criticalGridSize
                    : baseDiff.criticalGridSize,
              },
            }
          } else {
            const baseDiff = next.diff ?? makeDefaultParamSurfaceDiffConfig(next)
            next = {
              ...next,
              diff: {
                ...baseDiff,
                enabled: Boolean(dc.enabled) || baseDiff.enabled,
                points: matchingPoints.length > 0 ? matchingPoints : baseDiff.points,
              },
            }
          }
        }
      }

      // Migrate surface integral config
      if (legacy.surfIntConfig) {
        const sc = legacy.surfIntConfig
        const isTarget =
          sc.targetSurfaceId === item.id ||
          (!sc.targetSurfaceId && item.id === firstSurfaceId)
        if (isTarget) {
          if (next.kind === "surface") {
            const baseInt = next.integration ?? makeDefaultExplicitSurfaceIntegration(next)
            next = {
              ...next,
              integration: {
                ...baseInt,
                surfaceIntegral: {
                  ...baseInt.surfaceIntegral,
                  enabled: Boolean(sc.enabled),
                  integrandExpr: sc.integrandExpr ?? baseInt.surfaceIntegral.integrandExpr,
                  uMin: sc.uMin ?? baseInt.surfaceIntegral.uMin,
                  uMax: sc.uMax ?? baseInt.surfaceIntegral.uMax,
                  vMin: sc.vMin ?? baseInt.surfaceIntegral.vMin,
                  vMax: sc.vMax ?? baseInt.surfaceIntegral.vMax,
                  showRegionOverlay: sc.showRegionOverlay ?? baseInt.surfaceIntegral.showRegionOverlay,
                },
              },
            }
          } else {
            const baseInt = next.integration ?? makeDefaultParamSurfaceIntegration(next)
            next = {
              ...next,
              integration: {
                ...baseInt,
                surfaceIntegral: {
                  ...baseInt.surfaceIntegral,
                  enabled: Boolean(sc.enabled),
                  integrandExpr: sc.integrandExpr ?? baseInt.surfaceIntegral.integrandExpr,
                  uMin: sc.uMin ?? baseInt.surfaceIntegral.uMin,
                  uMax: sc.uMax ?? baseInt.surfaceIntegral.uMax,
                  vMin: sc.vMin ?? baseInt.surfaceIntegral.vMin,
                  vMax: sc.vMax ?? baseInt.surfaceIntegral.vMax,
                  showRegionOverlay: sc.showRegionOverlay ?? baseInt.surfaceIntegral.showRegionOverlay,
                },
              },
            }
          }
        }
      }

      // Migrate standalone line integral onto the first explicit surface if no field claims it
      if (
        next.kind === "surface" &&
        legacy.lineIntConfig &&
        legacy.lineIntConfig.enabled &&
        next.id === firstSurfaceId
      ) {
        const lc = legacy.lineIntConfig
        const baseInt = next.integration ?? makeDefaultExplicitSurfaceIntegration(next)
        next = {
          ...next,
          integration: {
            ...baseInt,
            lineIntegral: {
              ...baseInt.lineIntegral,
              enabled: true,
              mode: lc.mode ?? baseInt.lineIntegral.mode,
              integrandExpr: lc.integrandExpr ?? baseInt.lineIntegral.integrandExpr,
              vertices:
                lc.vertices && lc.vertices.length >= 2
                  ? lc.vertices.map((v) => ({ x: v.x, y: v.y }))
                  : baseInt.lineIntegral.vertices,
              xExpr: lc.xExpr ?? baseInt.lineIntegral.xExpr,
              yExpr: lc.yExpr ?? baseInt.lineIntegral.yExpr,
              tMin: lc.tMin ?? baseInt.lineIntegral.tMin,
              tMax: lc.tMax ?? baseInt.lineIntegral.tMax,
            },
          },
        }
      }

      return next
    }

    if (item.kind === "quiver" && legacy.vecCalcConfig) {
      const vc = legacy.vecCalcConfig
      const isTarget = vc.targetFieldId === item.id || (!vc.targetFieldId && item.id === firstFieldId)
      if (!isTarget) return item
      const baseDiff = item.diff ?? makeDefaultVectorFieldDiffConfig(item.id)
      const baseInt = item.integration ?? makeDefaultVectorFieldIntegrationConfig()
      return {
        ...item,
        diff: {
          ...baseDiff,
          enabled: Boolean(vc.enabled) || baseDiff.enabled,
          showDivergenceHeatmap: Boolean(vc.showDivergenceOnSurface) || baseDiff.showDivergenceHeatmap,
        },
        integration: {
          ...baseInt,
          fluxIntegral: {
            ...baseInt.fluxIntegral,
            enabled: Boolean(vc.enabled),
            surfaceSource: vc.targetSurfaceId ? "linked" : baseInt.fluxIntegral.surfaceSource,
            linkedSurfaceId: vc.targetSurfaceId ?? null,
            showNormals: vc.showNormals ?? baseInt.fluxIntegral.showNormals,
            normalDensity: vc.normalDensity ?? baseInt.fluxIntegral.normalDensity,
            flipOrientation: vc.flipOrientation ?? baseInt.fluxIntegral.flipOrientation,
          },
        },
      }
    }

    return item
  })
}
