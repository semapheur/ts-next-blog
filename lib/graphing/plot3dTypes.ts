import type { AngleUnit, RGBA, ThemePalette } from "./types";
import type { ComplexDomainScenePayload } from "./complexTypes";
import type { RampId } from "./ramp";

export type WorkspaceTab = "2d" | "3d" | "complex";

export type ComplexDimension = "2d" | "3d";

export type ComplexHeightMode = "abs" | "logAbs" | "re" | "im";

export type CoordSystem3D = "cartesian" | "cylindrical" | "spherical";

export type AxisLayout3D = "cross" | "border";

export type DomainMode3D = "dynamic" | "custom";

export type InteractionMode3D = "orbit" | "inspect" | "edit";

export type SurfaceRenderStyle3D = "solid" | "colormap" | "wireframe";

export type SurfaceColormap3D = RampId;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type ProjectionMode3D = "orthographic" | "perspective";

export interface Camera3D {
  /** Azimuth around +Z axis in radians. */
  azimuth: number;
  /** Elevation above the XY plane in radians, clamped away from ±π/2. */
  elevation: number;
  /** Distance from target in world units. */
  distance: number;
  /** Orbit target in world coordinates (Z-up right-handed). */
  target: Vec3;
  /** Vertical field of view in radians (used for perspective and matching ortho height). */
  fovY: number;
  /** Projection mode: orthographic (default) or perspective. */
  projection?: ProjectionMode3D;
  /**
   * Optional per-axis coordinate scale multipliers used in Dynamic mode to scale
   * coordinate ranges along X/Y/Z while keeping the viewable plot box aspect ratio fixed.
   */
  axisScale?: { x: number; y: number; z: number };
}

export interface Bounds3D {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export interface SurfaceContourConfig {
  enabled: boolean;
  interval: number;
  color: string;
  width: number;
  useColormap?: boolean;
  colormap?: SurfaceColormap3D;
  reverseColormap?: boolean;
}

export interface ProjectedContourConfig {
  xy: boolean;
  xz: boolean;
  yz: boolean;
  interval: number;
  color: string;
  width: number;
  useColormap?: boolean;
  colormap?: SurfaceColormap3D;
  reverseColormap?: boolean;
}

export interface ExplicitSurface3DItem {
  id: string;
  kind: "surface";
  name: string;
  /** Expression in native coordinates: z=f(x,y), z=f(r,theta), or rho=f(theta,phi). */
  expression: string;
  /** Optional explicit mode selector for cylindrical ("z" | "r"). Defaults to "z". */
  cylindricalSolveFor?: "z" | "r";
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  resolution: number;
  renderStyle: SurfaceRenderStyle3D;
  colormap: SurfaceColormap3D;
  reverseColormap?: boolean;
  color: string;
  opacity: number;
  surfaceContours: SurfaceContourConfig;
  projectedContours: ProjectedContourConfig;
  visible: boolean;
}

export interface ParametricSurface3DItem {
  id: string;
  kind: "parametricSurface";
  name: string;
  /** In cartesian: x,y,z; in cylindrical: r,theta,z; in spherical: rho,theta,phi. */
  comp1Expr: string;
  comp2Expr: string;
  comp3Expr: string;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  uSteps: number;
  vSteps: number;
  renderStyle: SurfaceRenderStyle3D;
  colormap: SurfaceColormap3D;
  reverseColormap?: boolean;
  color: string;
  opacity: number;
  surfaceContours: SurfaceContourConfig;
  projectedContours: ProjectedContourConfig;
  flipNormal: boolean;
  visible: boolean;
}

export interface ParametricCurve3DItem {
  id: string;
  kind: "curve";
  name: string;
  comp1Expr: string;
  comp2Expr: string;
  comp3Expr: string;
  tMin: number;
  tMax: number;
  samples: number;
  color: string;
  lineWidth: number;
  visible: boolean;
}

export interface VectorField3DItem {
  id: string;
  kind: "quiver";
  name: string;
  pExpr: string;
  qExpr: string;
  rExpr: string;
  density: number;
  scale: number;
  colorByMagnitude: boolean;
  showDivergenceColors: boolean;
  colormap?: SurfaceColormap3D;
  reverseColormap?: boolean;
  color: string;
  visible: boolean;
}

export type Plot3DItem =
  | ExplicitSurface3DItem
  | ParametricSurface3DItem
  | ParametricCurve3DItem
  | VectorField3DItem;

export interface Complex3DConfig {
  heightMode: ComplexHeightMode;
  heightScale: number;
  clampMax: number;
  resolution: number;
  opacity: number;
  renderStyle: "colormap" | "wireframe";
  surfaceContours: boolean;
  contourInterval: number;
  projectedContoursXY: boolean;
}

export interface PinnedPoint3D {
  id: string;
  label: string;
  world: Vec3;
  plotId: string | null;
  plotName: string | null;
  value: number | null;
  normal: Vec3 | null;
}

export interface PickHit3D {
  plotId: string;
  plotName: string;
  world: Vec3;
  normal: Vec3 | null;
  /** Scalar value at hit (z for explicit surface, height/value for parametric/complex). */
  value: number | null;
  /** Parameter pair (u, v) or t if available. */
  params: { u: number; v: number } | { t: number } | null;
  distance: number;
  clipped?: boolean;
}

export type CriticalPointKind3D = "min" | "max" | "saddle" | "inconclusive";

export interface CriticalPoint3D {
  id: string;
  kind: CriticalPointKind3D;
  x: number;
  y: number;
  z: number;
  gradNorm: number;
  eig1: number;
  eig2: number;
  note: string;
}

export interface DiffPoint3D {
  id: string;
  label: string;
  color: string;
  visible: boolean;
  surfaceId: string;
  /** Domain coordinates: (x, y) for Cartesian explicit scalar surfaces; (u, v) for parametric or non-Cartesian surfaces. */
  u: number;
  v: number;
  showTangentPlane: boolean;
  showNormal: boolean;
  showGradient: boolean;
  showDirectional: boolean;
  /** Canonical unit direction angle in degrees [0, 360) within the local tangent frame / XY-plane. */
  dirAngleDeg: number;
  /** Half-extent of the local tangent plane patch in world units. */
  planeSize: number;
  /** Multiplier for normal, gradient, and directional arrows. */
  vectorScale: number;
}

export interface DiffPointResult3D {
  pointId: string;
  surfaceId: string;
  surfaceKind: "surface" | "parametricSurface";
  valid: boolean;
  world: Vec3 | null;
  normal: Vec3 | null;
  tangentU: Vec3 | null;
  tangentV: Vec3 | null;
  basisE1: Vec3 | null;
  basisE2: Vec3 | null;
  /** Classical 2D gradient (fx, fy) when target is a Cartesian explicit scalar surface. */
  gradient2d: { gx: number; gy: number; norm: number } | null;
  /** 3D tangent vector on the surface pointing in the steepest-ascent direction of height z. */
  surfaceGradient: Vec3 | null;
  gradientNorm: number;
  /** Unit direction vector in the XY-plane (Cartesian scalar) or tangent basis (parametric). */
  unitDir2d: { ux: number; uy: number };
  /** 3D tangent vector representing the directional derivative arrow on the surface. */
  directionalVec: Vec3 | null;
  directionalDerivative: number | null;
  hessian: {
    fxx: number;
    fxy: number;
    fyy: number;
    det: number;
    eig1: number;
    eig2: number;
  } | null;
  note: string | null;
}

export interface GradientFieldConfig3D {
  enabled: boolean;
  density: number;
  scale: number;
  colorByMagnitude: boolean;
  colormap: SurfaceColormap3D;
  color: string;
}

export interface SurfaceGradientSample3D {
  world: Vec3;
  normal: Vec3;
  gradient: Vec3;
  magnitude: number;
}

export interface DifferentialAnalysisConfig {
  enabled: boolean;
  targetSurfaceId: string | null;
  /** Multi-point interactive evaluation points attached to scalar or parametric surfaces. */
  points: DiffPoint3D[];
  selectedPointId: string | null;
  /** Optional plotwise gradient field rendered directly on the target surface. */
  gradientField: GradientFieldConfig3D;
  detectCriticalPoints: boolean;
  criticalGridSize: number;
  /** Legacy single-probe fields retained for backwards compatibility. */
  probeX: number;
  probeY: number;
  dirX: number;
  dirY: number;
  showGradient: boolean;
  showDirectional: boolean;
  showTangentPlane: boolean;
}

export interface DifferentialProbeResult {
  valid: boolean;
  world: Vec3 | null;
  gradient: { gx: number; gy: number; norm: number } | null;
  directionalDerivative: number | null;
  unitDir: { ux: number; uy: number };
  hessian: {
    fxx: number;
    fxy: number;
    fyy: number;
    det: number;
    eig1: number;
    eig2: number;
  } | null;
  note: string | null;
}

export interface LineIntegralConfig {
  enabled: boolean;
  integrandExpr: string;
  /** Editable 3D polyline vertices. */
  vertices: Vec3[];
  mode: "polyline" | "parametric";
  xExpr: string;
  yExpr: string;
  zExpr: string;
  tMin: number;
  tMax: number;
  subdivisions: number;
}

export interface SurfaceIntegralConfig {
  enabled: boolean;
  targetSurfaceId: string | null;
  integrandExpr: string;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  resolution: number;
  showRegionOverlay: boolean;
}

export interface VectorCalculusConfig {
  enabled: boolean;
  targetFieldId: string | null;
  targetSurfaceId: string | null;
  showNormals: boolean;
  normalDensity: number;
  flipOrientation: boolean;
  showDivergenceOnSurface: boolean;
  fluxResolution: number;
}

export interface IntegralResult3D {
  valid: boolean;
  value: number | null;
  errorEstimate: number | null;
  samples: number;
  warning: string | null;
}

export interface DivergenceProbeResult {
  valid: boolean;
  value: number | null;
  partials: { dPdx: number; dQdy: number; dRdz: number } | null;
  warning: string | null;
}

/**
 * Interleaved vertex layout for lit 3D surfaces:
 * [px, py, pz, nx, ny, nz, r, g, b, a, bx, by, bz] -> 13 floats (52 bytes)
 */
export const SURFACE_VERTEX_FLOATS = 13;

/**
 * Interleaved vertex layout for 3D line segments:
 * [px, py, pz, r, g, b, a] -> 7 floats (28 bytes)
 */
export const LINE_VERTEX_FLOATS = 7;

export interface Plot3DMeshPayload {
  /** Opaque surface vertices (drawn with depth write enabled). */
  opaqueVertices: Float32Array;
  /** Translucent surface vertices (depth pre-pass + camera-sorted back-to-front blend). */
  translucentVertices: Float32Array;
  /** Base 3D line segment vertices (frame, projected contours, curves, vectors). */
  lineVertices: Float32Array;
  /** Optional subtle grid line segment vertices rendered with thinner AA width. */
  gridLineVertices?: Float32Array;
  /** Optional emphasized coordinate axis line segment vertices rendered with thicker AA width. */
  axisLineVertices?: Float32Array;
  /** Surface contour / wireframe overlay line segments drawn after surfaces with depth bias. */
  contourLineVertices?: Float32Array;
  /** Optional hover projection line segments (Inspect/Pick onto XY, XZ, ZY planes). */
  inspectLineVertices?: Float32Array;
  /** Monotonic revision token so GPU backends skip redundant uploads while orbiting. */
  meshRevision?: number;
  /** Monotonic revision token for base line buffers (swaps when octant back-walls flip). */
  lineRevision?: number;
  /** Whether translucent surfaces should run a depth-only pre-pass to eliminate back-face bleed. */
  useTranslucentDepthPrepass?: boolean;
  /** Whether to blend wireframe barycentric edges on surface triangles. */
  wireframeMask: number;
}

export interface Plot3DSceneData {
  camera: Camera3D;
  bounds: Bounds3D;
  coordSystem: CoordSystem3D;
  angleUnit: AngleUnit;
  axisLayout: AxisLayout3D;
  theme: ThemePalette;
  meshes: Plot3DMeshPayload;
  /** Optional 2D-projected highlight markers & text labels rendered via shared overlay passes. */
  screenLabels: Array<{
    text: string;
    world: Vec3;
    color: RGBA;
    bg: RGBA;
    fontSizePx?: number;
  }>;
  screenMarkers: Array<{
    world: Vec3;
    radius: number;
    fill: RGBA;
    stroke: RGBA;
    strokeWidth: number;
    shape?: 0 | 1 | 2 | 3 | 4 | 5;
  }>;
  /** Wireframe intensity (0 = shaded only, 1 = wireframe overlay emphasis). */
  wireframeWeight?: number;
  /** Optional per-fragment GPU complex domain coloring payload for 3D complex relief mode. */
  complexSurface?: ComplexDomainScenePayload & {
    opacity: number;
    clampCeiling: number;
  };
}

export const DEFAULT_CAMERA_3D: Camera3D = {
  azimuth: 0.72,
  elevation: 0.56,
  distance: 13.5,
  target: { x: 0, y: 0, z: 0 },
  fovY: (42 * Math.PI) / 180,
  projection: "orthographic",
};

export const DEFAULT_BOUNDS_3D: Bounds3D = {
  xMin: -4,
  xMax: 4,
  yMin: -4,
  yMax: 4,
  zMin: -2.2,
  zMax: 2.2,
};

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
};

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
];

export const DEFAULT_GRADIENT_FIELD_CONFIG: GradientFieldConfig3D = {
  enabled: false,
  density: 7,
  scale: 0.75,
  colorByMagnitude: true,
  colormap: "plasma",
  color: "#ef4444",
};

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
};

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
};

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
};

export const DEFAULT_VECTOR_CALC_CONFIG: VectorCalculusConfig = {
  enabled: false,
  targetFieldId: null,
  targetSurfaceId: "s3-wave",
  showNormals: true,
  normalDensity: 6,
  flipOrientation: false,
  showDivergenceOnSurface: false,
  fluxResolution: 18,
};

export const PLOT3D_PRESETS = {
  cartesian: [
    { label: "sin(x)·cos(y)", expr: "sin(x) * cos(y)" },
    { label: "Saddle x²−y²", expr: "0.18 * (x^2 - y^2)" },
    {
      label: "Ripple sin(r)/r",
      expr: "2 * sin(sqrt(x^2 + y^2)) / (sqrt(x^2 + y^2) + 0.4)",
    },
    { label: "Gaussian peak", expr: "2 * exp(-0.22 * (x^2 + y^2))" },
  ],
  cylindrical: [
    { label: "Cone z = 0.6r", expr: "0.6 * r", solveFor: "z" as const },
    {
      label: "Paraboloid 0.2r²",
      expr: "0.2 * r^2 - 1.5",
      solveFor: "z" as const,
    },
    {
      label: "Wave cos(3θ)·e⁻ʳ",
      expr: "1.8 * cos(3 * theta) * exp(-0.25 * r)",
      solveFor: "z" as const,
    },
    {
      label: "Ripple r = 2+0.5cos(4θ)",
      expr: "2 + 0.5 * cos(4 * theta)",
      solveFor: "r" as const,
    },
  ],
  spherical: [
    { label: "Sphere ρ = 2.4", expr: "2.4" },
    {
      label: "Y₂⁰ lobe |3cos²φ−1|",
      expr: "1.1 * abs(3 * cos(phi)^2 - 1) + 0.4",
    },
    { label: "Cardioid 1.4+cosφ", expr: "1.4 + cos(phi)" },
    {
      label: "Flower 1.6+0.6sin(4θ)sinφ",
      expr: "1.6 + 0.6 * sin(4 * theta) * sin(phi)",
    },
  ],
};
