"use client";

import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Gpu2dPlot } from "lib/controller/gpu2dPlotController";
import ComplexControlsPanel from "lib/components/ComplexControlsPanel";
import Plot3dControlsPanel from "lib/components/Plot3dControlsPanel";
import PolarControlsPanel from "lib/components/PolarControlsPanel";
import Slider from "lib/components/Slider";
import Tex from "lib/components/Tex";
import {
  computeLineIntegralParametric,
  computeLineIntegralPolyline,
  computeSurfaceFlux3D,
  computeSurfaceIntegral3D,
  detectCriticalPoints3D,
  evaluateDifferentialProbe,
  evaluateDivergence3D,
} from "lib/graphing/plot3dCalculus";
import {
  buildAxesAndGrid3D,
  buildComplex3DSurfaceGeometry,
  buildExplicitSurfaceGeometry,
  buildParametricCurveGeometry,
  buildParametricSurfaceGeometry,
  buildQuiver3DGeometry,
  concatFloat32,
  evaluateComplexHeight,
  intersectRayPlaneZ,
  pickScene3D,
  selectBackWalls3D,
  type PickableCurve,
  type PickableSurface,
} from "lib/graphing/plot3dGeometry";
import {
  boundsApproxEqual,
  buildColormapLegendCss,
  compileExplicitSurfaceExpr,
  compileParametricCurveComponent,
  compileParametricSurfaceComponent,
  compileScalarField3D,
  computeDynamicBounds3D,
  formatCoordReadout3D,
  fromNativeCoords3D,
  getCameraBasis,
  getViewProjectionMatrix,
  orbitCamera3D,
  panCamera3D,
  projectWorldToScreen,
  screenToRay3D,
  v3Add,
  v3Normalize,
  v3Scale,
  zoomCamera3D,
} from "lib/graphing/plot3dMath";
import { getRampDef } from "lib/graphing/ramp";
import {
  DEFAULT_BOUNDS_3D,
  DEFAULT_CAMERA_3D,
  DEFAULT_COMPLEX_3D_CONFIG,
  DEFAULT_DIFF_CONFIG,
  DEFAULT_LINE_INTEGRAL_CONFIG,
  DEFAULT_SURFACE_INTEGRAL_CONFIG,
  DEFAULT_VECTOR_CALC_CONFIG,
  INITIAL_PLOT3D_ITEMS,
  type AxisLayout3D,
  type Bounds3D,
  type Camera3D,
  type Complex3DConfig,
  type ComplexDimension,
  type CoordSystem3D,
  type DifferentialAnalysisConfig,
  type DifferentialProbeResult,
  type DivergenceProbeResult,
  type DomainMode3D,
  type ExplicitSurface3DItem,
  type IntegralResult3D,
  type InteractionMode3D,
  type LineIntegralConfig,
  type ParametricSurface3DItem,
  type PickHit3D,
  type PinnedPoint3D,
  type Plot3DItem,
  type Plot3DSceneData,
  type SurfaceColormap3D,
  type SurfaceIntegralConfig,
  type Vec3,
  type VectorCalculusConfig,
  type VectorField3DItem,
  type WorkspaceTab,
} from "lib/graphing/plot3dTypes";
import { detectComplexFeatures } from "lib/graphing/complexAnalysis";
import {
  buildContourStrokesAndArrows,
  findContourEdgeInsertion,
  hitTestContour,
  insertContourVertex,
  integrateContour,
  removeContourVertex,
  reverseContour,
  translateContour,
} from "lib/graphing/complexContour";
import {
  buildHueLegendGradientCss,
  cAbs,
  cArg,
  cIsFinite,
  compileComplexExpression,
  evalComplexDerivative,
  formatComplexAngle,
  formatComplexPolar,
  formatComplexRect,
  formatRealFixed,
  type CompiledComplexExpression,
} from "lib/graphing/complexEngine";
import {
  DEFAULT_COMPLEX_EXPRESSION,
  DEFAULT_COMPLEX_FEATURE_CONFIG,
  DEFAULT_COMPLEX_INSPECTION_CONFIG,
  DEFAULT_COMPLEX_INTEGRATION_CONFIG,
  DEFAULT_COMPLEX_RENDER_CONFIG,
  type Complex,
  type ComplexContourItem,
  type ComplexContourResult,
  type ComplexContourTool,
  type ComplexFeature,
  type ComplexFeatureConfig,
  type ComplexInspectionConfig,
  type ComplexIntegrationConfig,
  type ComplexPinPoint,
  type ComplexRenderConfig,
} from "lib/graphing/complexTypes";
import {
  buildContourSegments,
  buildHeatmapTexture,
  buildIntegralFillTriangles,
  buildQuiverSegments,
  compileParametricFunction,
  compileRealFunction,
  compileScalarField,
  computeAxisTicks,
  computeDefiniteIntegral,
  computeDerivative,
  findClosestSnapPoint,
  findExtrema,
  findIntersections,
  findRoots,
  formatValue,
  getWorldBounds,
  sampleParametricCurve,
  sampleRealFunction,
  screenToWorld,
  worldToScreen,
  zoomAtPoint,
  type Scalar2DEvaluator,
  type ScalarEvaluator,
} from "lib/graphing/mathEngine";
import {
  buildPolarSectorTriangles,
  clipSegmentRect,
  compilePolarFunction,
  computePolarDerivative,
  computePolarSectorArea,
  computePolarTicks,
  convertAngle,
  findClosestPolarSnapPoint,
  formatAngle,
  formatDualCoords,
  fromRadians,
  normalizeAngle,
  polarToCartesian,
  samplePolarCurve,
  toRadians,
  unwrapAngleNear,
  type CompiledPolarCurve,
} from "lib/graphing/polarMath";
import {
  DARK_THEME_PALETTE,
  DEFAULT_CURVE_COLORS,
  LIGHT_THEME_PALETTE,
  hexToRgba,
  mixRgba,
  type AngleUnit,
  type AxisLayout,
  type ContourPlotItem,
  type CoordinateSystem,
  type ExtremumItem,
  type ExtremumPoint,
  type GpuBackendKind,
  type HeatmapColormap,
  type HeatmapGpuData,
  type HeatmapItem,
  type IntegralItem,
  type InteractionMode,
  type IntersectionItem,
  type IntersectionPoint,
  type ParametricCurveItem,
  type PlotSceneData,
  type PolarFunctionItem,
  type PolarIntegralItem,
  type PolarTangentItem,
  type PolarVisualizationItem,
  type QuiverFieldItem,
  type RealFunctionItem,
  type RootItem,
  type RootPoint,
  type SnappingConfig,
  type StrokeSegmentInstance,
  type TangentItem,
  type TextCallout,
  type ThemeMode,
  type ViewTransform,
  type VisualizationItem,
  type CircleMarkerInstance,
  type FillTriangleVertex,
} from "lib/graphing/types";

type DragState =
  | {
      kind: "pan";
      pointerId: number;
      startX: number;
      startY: number;
      startOffsetX: number;
      startOffsetY: number;
    }
  | {
      kind: "tangent";
      pointerId: number;
      tangentId: string;
      functionId: string;
    }
  | {
      kind: "integral";
      pointerId: number;
      integralId: string;
      functionId: string;
      end: "a" | "b";
    }
  | {
      kind: "polarTangent";
      pointerId: number;
      tangentId: string;
      functionId: string;
      lastAngle: number;
    }
  | {
      kind: "polarIntegral";
      pointerId: number;
      integralId: string;
      functionId: string;
      end: "a" | "b";
      lastAngle: number;
    }
  | {
      kind: "complexPin";
      pointerId: number;
      pinId: string;
    }
  | {
      kind: "complexVertex";
      pointerId: number;
      contourId: string;
      index: number;
    }
  | {
      kind: "complexCenter";
      pointerId: number;
      contourId: string;
    }
  | {
      kind: "complexRadius";
      pointerId: number;
      contourId: string;
    }
  | {
      kind: "complexBody";
      pointerId: number;
      contourId: string;
      lastWorld: Complex;
    };

interface PendingIntegral {
  functionId: string;
  a: number;
}

interface CompiledRealCache {
  expr: string;
  evaluator: ScalarEvaluator | null;
  tex: string;
  error: string | null;
}

interface CompiledParamCache {
  xExpr: string;
  yExpr: string;
  xEval: ScalarEvaluator | null;
  yEval: ScalarEvaluator | null;
  xTex: string;
  yTex: string;
  error: string | null;
}

interface CompiledScalarCache {
  expr: string;
  evaluator: Scalar2DEvaluator | null;
  tex: string;
  error: string | null;
}

interface CompiledQuiverCache {
  pExpr: string;
  qExpr: string;
  pEval: Scalar2DEvaluator | null;
  qEval: Scalar2DEvaluator | null;
  error: string | null;
}

function makeDefaultTransform(width: number, height: number): ViewTransform {
  const scale = Math.max(
    46,
    Math.min(82, Math.round(Math.min(width, height) / 9)),
  );
  return {
    scaleX: scale,
    scaleY: scale,
    offsetX: width * 0.48,
    offsetY: height * 0.54,
  };
}

const INITIAL_VISUALIZATIONS: VisualizationItem[] = [
  {
    id: "fn-sin",
    kind: "function",
    name: "f",
    expression: "sin(x)",
    color: "#2563eb",
    visible: true,
  },
  {
    id: "fn-quad",
    kind: "function",
    name: "g",
    expression: "0.25 * x^2 - 1",
    color: "#d97706",
    visible: true,
  },
];

const INITIAL_TANGENTS: TangentItem[] = [
  {
    id: "tan-1",
    functionId: "fn-sin",
    x: 1,
    enabled: true,
    showLine: true,
    showCoords: true,
    showDerivative: true,
  },
];

const INITIAL_INTEGRALS: IntegralItem[] = [
  {
    id: "int-1",
    functionId: "fn-sin",
    a: 0,
    b: 3.8,
    enabled: true,
    showSigned: true,
    showArea: true,
  },
];

const INITIAL_POLAR_VISUALIZATIONS: PolarVisualizationItem[] = [
  {
    id: "pol-rose",
    kind: "polar",
    name: "r₁",
    expression: "2 * cos(3 * theta)",
    thetaMin: 0,
    thetaMax: Math.PI * 2,
    color: "#2563eb",
    visible: true,
  },
  {
    id: "pol-cardioid",
    kind: "polar",
    name: "r₂",
    expression: "1.2 + cos(theta)",
    thetaMin: 0,
    thetaMax: Math.PI * 2,
    color: "#d97706",
    visible: true,
  },
];

const INITIAL_POLAR_TANGENTS: PolarTangentItem[] = [
  {
    id: "ptan-1",
    functionId: "pol-rose",
    theta: 0.35,
    enabled: true,
    showLine: true,
    showCoords: true,
    showDerivative: true,
  },
];

const INITIAL_POLAR_INTEGRALS: PolarIntegralItem[] = [
  {
    id: "pint-1",
    functionId: "pol-cardioid",
    a: 0,
    b: Math.PI / 2,
    enabled: true,
    showArea: true,
    showBoundary: true,
  },
];

function detectThemeMode(): ThemeMode {
  if (typeof document === "undefined") return "light";
  if (document.body.dataset.theme === "dark") return "dark";
  if (document.documentElement.classList.contains("dark")) return "dark";
  return "light";
}

function nextId(prefix: string, counterRef: React.RefObject<number>) {
  counterRef.current += 1;
  return `${prefix}-${counterRef.current}`;
}

function clampCalloutPos(
  x: number,
  y: number,
  width: number,
  height: number,
  preferRight = true,
  marginX = 115,
): {
  x: number;
  y: number;
  alignX: "left" | "right";
  alignY: "top" | "bottom";
} {
  let alignX: "left" | "right" = preferRight ? "left" : "right";
  let alignY: "top" | "bottom" = "bottom";
  let outX = preferRight ? x + 12 : x - 12;
  let outY = y - 10;

  if (outX > width - marginX) {
    alignX = "right";
    outX = x - 12;
  }
  if (outX < marginX && alignX === "right") {
    alignX = "left";
    outX = x + 12;
  }
  if (outY < 28) {
    alignY = "top";
    outY = y + 14;
  }
  if (outY > height - 28 && alignY === "top") {
    alignY = "bottom";
    outY = y - 10;
  }
  return { x: outX, y: outY, alignX, alignY };
}

const KIND_LABELS: Record<VisualizationItem["kind"], string> = {
  function: "Function",
  parametric: "Parametric",
  contour: "Contour",
  quiver: "Quiver",
  heatmap: "Heatmap",
};

const FUNCTION_NAMES = ["f", "g", "h", "p", "q", "r", "s", "u"];

export default function Gpu2dPlotApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const plotRef = useRef<Gpu2dPlot | null>(null);
  const idCounterRef = useRef(10);

  const [backend, setBackend] = useState<GpuBackendKind | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [canvasSize, setCanvasSize] = useState({ width: 820, height: 560 });
  const [transform, setTransform] = useState<ViewTransform>(() =>
    makeDefaultTransform(820, 560),
  );
  const initializedViewRef = useRef(false);

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("2d");
  const lastReal2dCoordRef = useRef<"cartesian" | "polar">("cartesian");
  const [complexDim, setComplexDim] = useState<ComplexDimension>("2d");
  const [coordSystem, setCoordSystem] = useState<CoordinateSystem>("cartesian");
  const [angleUnit, setAngleUnit] = useState<AngleUnit>("rad");
  const [mode, setMode] = useState<InteractionMode>("pan");
  const [axisLayout, setAxisLayout] = useState<AxisLayout>("cross");
  const [showCrosshair, setShowCrosshair] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);

  // Independent 3D plotting & complex relief state
  const [camera3d, setCamera3d] = useState<Camera3D>(DEFAULT_CAMERA_3D);
  const [domainMode3d, setDomainMode3d] = useState<DomainMode3D>("dynamic");
  const [bounds3d, setBounds3d] = useState<Bounds3D>(DEFAULT_BOUNDS_3D);
  const [coordSystem3d, setCoordSystem3d] = useState<CoordSystem3D>("cartesian");
  const [axisLayout3d, setAxisLayout3d] = useState<AxisLayout3D>("cross");
  const [mode3d, setMode3d] = useState<InteractionMode3D>("orbit");
  const stableDynamicBoundsRef = useRef<Bounds3D>(DEFAULT_BOUNDS_3D);
  const meshRev3dRef = useRef(0);
  const [plot3dItems, setPlot3dItems] = useState<Plot3DItem[]>(INITIAL_PLOT3D_ITEMS);
  const [selectedPlot3dId, setSelectedPlot3dId] = useState<string | null>(
    INITIAL_PLOT3D_ITEMS[0]?.id ?? null,
  );
  const [complex3dConfig, setComplex3dConfig] = useState<Complex3DConfig>(
    DEFAULT_COMPLEX_3D_CONFIG,
  );
  const [pins3d, setPins3d] = useState<PinnedPoint3D[]>([]);
  const [hoverHit3d, setHoverHit3d] = useState<PickHit3D | null>(null);
  const [diffConfig, setDiffConfig] =
    useState<DifferentialAnalysisConfig>(DEFAULT_DIFF_CONFIG);
  const [lineIntConfig, setLineIntConfig] =
    useState<LineIntegralConfig>(DEFAULT_LINE_INTEGRAL_CONFIG);
  const [surfIntConfig, setSurfIntConfig] =
    useState<SurfaceIntegralConfig>(DEFAULT_SURFACE_INTEGRAL_CONFIG);
  const [vecCalcConfig, setVecCalcConfig] =
    useState<VectorCalculusConfig>(DEFAULT_VECTOR_CALC_CONFIG);

  const is3DViewport =
    workspaceTab === "3d" || (workspaceTab === "complex" && complexDim === "3d");
  const is3DRef = useRef(is3DViewport);
  is3DRef.current = is3DViewport;
  const drag3dRef = useRef<
    | null
    | { kind: "orbit"; pointerId: number; lastX: number; lastY: number; startX: number; startY: number; allowClickPin: boolean }
    | { kind: "pan"; pointerId: number; lastX: number; lastY: number }
    | { kind: "editVertex"; pointerId: number; index: number; zPlane: number }
    | { kind: "editDiffProbe"; pointerId: number; zPlane: number }
    | { kind: "complexContourVertex"; pointerId: number; contourId: string; index: number; zPlane: number }
    | { kind: "complexContourCenter"; pointerId: number; contourId: string; zPlane: number }
    | { kind: "complexContourRadius"; pointerId: number; contourId: string; zPlane: number }
  >(null);
  const scene3dPickRef = useRef<{
    surfaces: PickableSurface[];
    curves: PickableCurve[];
  }>({ surfaces: [], curves: [] });

  const [snapping, setSnapping] = useState<SnappingConfig>({
    enabled: true,
    thresholdPx: 24,
    showCoords: true,
  });

  // Independent Cartesian workspace
  const [visualizations, setVisualizations] = useState<VisualizationItem[]>(
    INITIAL_VISUALIZATIONS,
  );
  const [tangents, setTangents] = useState<TangentItem[]>(INITIAL_TANGENTS);
  const [integrals, setIntegrals] = useState<IntegralItem[]>(INITIAL_INTEGRALS);
  const [pendingIntegral, setPendingIntegral] =
    useState<PendingIntegral | null>(null);
  const [extremaItems, setExtremaItems] = useState<ExtremumItem[]>([]);
  const [rootItems, setRootItems] = useState<RootItem[]>([]);
  const [intersectionItems, setIntersectionItems] = useState<
    IntersectionItem[]
  >([]);
  const [pendingIntersectFnId, setPendingIntersectFnId] = useState<
    string | null
  >(null);

  // Independent Polar workspace
  const [polarVisualizations, setPolarVisualizations] = useState<
    PolarVisualizationItem[]
  >(INITIAL_POLAR_VISUALIZATIONS);
  const [polarTangents, setPolarTangents] = useState<PolarTangentItem[]>(
    INITIAL_POLAR_TANGENTS,
  );
  const [polarIntegrals, setPolarIntegrals] = useState<PolarIntegralItem[]>(
    INITIAL_POLAR_INTEGRALS,
  );
  const [pendingPolarIntegral, setPendingPolarIntegral] =
    useState<PendingIntegral | null>(null);

  // Independent Complex workspace (default: OKLCH + log bands on (z^2-1)/(z^2+1))
  const [complexExpr, setComplexExpr] = useState<string>(
    DEFAULT_COMPLEX_EXPRESSION,
  );
  const [complexRenderConfig, setComplexRenderConfig] =
    useState<ComplexRenderConfig>(DEFAULT_COMPLEX_RENDER_CONFIG);
  const [complexFeatureConfig, setComplexFeatureConfig] =
    useState<ComplexFeatureConfig>(DEFAULT_COMPLEX_FEATURE_CONFIG);
  const [complexInspectionConfig, setComplexInspectionConfig] =
    useState<ComplexInspectionConfig>(DEFAULT_COMPLEX_INSPECTION_CONFIG);
  const [complexIntegrationConfig, setComplexIntegrationConfig] =
    useState<ComplexIntegrationConfig>(DEFAULT_COMPLEX_INTEGRATION_CONFIG);
  const [complexPins, setComplexPins] = useState<ComplexPinPoint[]>([]);
  const [complexFeatures, setComplexFeatures] = useState<ComplexFeature[]>([]);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(
    null,
  );
  const [complexContours, setComplexContours] = useState<ComplexContourItem[]>(
    [],
  );
  const [selectedContourId, setSelectedContourId] = useState<string | null>(
    null,
  );
  const [contourTool, setContourTool] = useState<ComplexContourTool>("select");
  const [contourDraftVertices, setContourDraftVertices] = useState<Complex[]>(
    [],
  );
  const [contourDraftCircleCenter, setContourDraftCircleCenter] =
    useState<Complex | null>(null);
  const [contourResults, setContourResults] = useState<
    Map<string, ComplexContourResult>
  >(() => new Map());
  const complexValidRef = useRef<CompiledComplexExpression | null>(null);
  const complexAnalysisGenRef = useRef(0);
  const complexContourGenRef = useRef(0);

  const [pointerScreen, setPointerScreen] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  // Keep last valid compiled evaluators so typing mid-expression doesn't break rendering
  const realCacheRef = useRef<Map<string, CompiledRealCache>>(new Map());
  const polarCacheRef = useRef<Map<string, CompiledRealCache>>(new Map());
  const paramCacheRef = useRef<Map<string, CompiledParamCache>>(new Map());
  const scalarCacheRef = useRef<Map<string, CompiledScalarCache>>(new Map());
  const quiverCacheRef = useRef<Map<string, CompiledQuiverCache>>(new Map());

  // Sync light/dark theme with blog ThemeToggle
  useEffect(() => {
    setThemeMode(detectThemeMode());
    const observer = new MutationObserver(() => {
      setThemeMode(detectThemeMode());
    });
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  // Initialize ShaderPlot2d (single canvas, WebGPU primary with WebGL2 fallback)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let active = true;
    const plot = new Gpu2dPlot(canvas);
    plotRef.current = plot;

    const measure = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(120, Math.round(rect.width));
      const h = Math.max(120, Math.round(rect.height));
      setCanvasSize({ width: w, height: h });
      if (!initializedViewRef.current) {
        initializedViewRef.current = true;
        setTransform(makeDefaultTransform(w, h));
      }
      plot.requestRender();
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(canvas);

    plot
      .init()
      .then((kind) => {
        if (!active) return;
        setBackend(kind);
        setBackendError(null);
      })
      .catch((err) => {
        if (!active) return;
        setBackendError(
          err instanceof Error
            ? err.message
            : "Neither WebGPU nor WebGL2 could be initialized.",
        );
      });

    return () => {
      active = false;
      ro.disconnect();
      plot.dispose();
      plotRef.current = null;
    };
  }, []);

  const activeVisualizations =
    coordSystem === "polar" ? polarVisualizations : visualizations;

  // Compile all visualization expressions with last-valid fallback caching
  const compiled = useMemo(() => {
    const realMap = new Map<string, CompiledRealCache>();
    const polarMap = new Map<string, CompiledRealCache>();
    const paramMap = new Map<string, CompiledParamCache>();
    const scalarMap = new Map<string, CompiledScalarCache>();
    const quiverMap = new Map<string, CompiledQuiverCache>();

    for (const item of activeVisualizations) {
      if (item.kind === "function") {
        const prev = realCacheRef.current.get(item.id);
        if (prev && prev.expr === item.expression) {
          realMap.set(item.id, prev);
        } else {
          const res = compileRealFunction(item.expression);
          const entry: CompiledRealCache = {
            expr: item.expression,
            evaluator: res.ok
              ? res.evaluator
              : item.expression.trim()
                ? (prev?.evaluator ?? null)
                : null,
            tex: res.ok ? res.tex : (prev?.tex ?? ""),
            error: res.error,
          };
          realMap.set(item.id, entry);
        }
      } else if (item.kind === "polar") {
        const prev = polarCacheRef.current.get(item.id);
        if (prev && prev.expr === item.expression) {
          polarMap.set(item.id, prev);
        } else {
          const res = compilePolarFunction(item.expression);
          const entry: CompiledRealCache = {
            expr: item.expression,
            evaluator: res.ok
              ? res.evaluator
              : item.expression.trim()
                ? (prev?.evaluator ?? null)
                : null,
            tex: res.ok ? res.tex : (prev?.tex ?? ""),
            error: res.error,
          };
          polarMap.set(item.id, entry);
        }
      } else if (item.kind === "parametric") {
        const prev = paramCacheRef.current.get(item.id);
        if (prev && prev.xExpr === item.xExpr && prev.yExpr === item.yExpr) {
          paramMap.set(item.id, prev);
        } else {
          const rx = compileParametricFunction(item.xExpr);
          const ry = compileParametricFunction(item.yExpr);
          const error = rx.error
            ? `x(t): ${rx.error}`
            : ry.error
              ? `y(t): ${ry.error}`
              : null;
          const entry: CompiledParamCache = {
            xExpr: item.xExpr,
            yExpr: item.yExpr,
            xEval: rx.ok
              ? rx.evaluator
              : item.xExpr.trim()
                ? (prev?.xEval ?? null)
                : null,
            yEval: ry.ok
              ? ry.evaluator
              : item.yExpr.trim()
                ? (prev?.yEval ?? null)
                : null,
            xTex: rx.ok ? rx.tex : (prev?.xTex ?? ""),
            yTex: ry.ok ? ry.tex : (prev?.yTex ?? ""),
            error,
          };
          paramMap.set(item.id, entry);
        }
      } else if (item.kind === "contour" || item.kind === "heatmap") {
        const prev = scalarCacheRef.current.get(item.id);
        if (prev && prev.expr === item.expression) {
          scalarMap.set(item.id, prev);
        } else {
          const res = compileScalarField(item.expression);
          const entry: CompiledScalarCache = {
            expr: item.expression,
            evaluator: res.ok
              ? res.evaluator
              : item.expression.trim()
                ? (prev?.evaluator ?? null)
                : null,
            tex: res.ok ? res.tex : (prev?.tex ?? ""),
            error: res.error,
          };
          scalarMap.set(item.id, entry);
        }
      } else if (item.kind === "quiver") {
        const prev = quiverCacheRef.current.get(item.id);
        if (prev && prev.pExpr === item.pExpr && prev.qExpr === item.qExpr) {
          quiverMap.set(item.id, prev);
        } else {
          const rp = compileScalarField(item.pExpr);
          const rq = compileScalarField(item.qExpr);
          const error = rp.error
            ? `P(x,y): ${rp.error}`
            : rq.error
              ? `Q(x,y): ${rq.error}`
              : null;
          const entry: CompiledQuiverCache = {
            pExpr: item.pExpr,
            qExpr: item.qExpr,
            pEval: rp.ok
              ? rp.evaluator
              : item.pExpr.trim()
                ? (prev?.pEval ?? null)
                : null,
            qEval: rq.ok
              ? rq.evaluator
              : item.qExpr.trim()
                ? (prev?.qEval ?? null)
                : null,
            error,
          };
          quiverMap.set(item.id, entry);
        }
      }
    }

    if (coordSystem === "cartesian") realCacheRef.current = realMap;
    else polarCacheRef.current = polarMap;
    paramCacheRef.current = paramMap;
    scalarCacheRef.current = scalarMap;
    quiverCacheRef.current = quiverMap;

    return { realMap, polarMap, paramMap, scalarMap, quiverMap };
  }, [activeVisualizations, coordSystem]);

  const palette =
    themeMode === "dark" ? DARK_THEME_PALETTE : LIGHT_THEME_PALETTE;
  const realFunctions = useMemo(
    () =>
      visualizations.filter(
        (v): v is RealFunctionItem => v.kind === "function",
      ),
    [visualizations],
  );
  const polarFunctions = useMemo(
    () =>
      polarVisualizations.filter(
        (v): v is PolarFunctionItem => v.kind === "polar",
      ),
    [polarVisualizations],
  );
  const visibleHeatmapIds = useMemo(
    () =>
      activeVisualizations
        .filter((v): v is HeatmapItem => v.kind === "heatmap" && v.visible)
        .map((v) => v.id),
    [activeVisualizations],
  );

  const eligibleRealEvaluators = useMemo(() => {
    const out: Array<{
      id: string;
      evaluator: ScalarEvaluator;
      color: string;
      visible: boolean;
    }> = [];
    for (const fn of realFunctions) {
      const c = compiled.realMap.get(fn.id);
      if (c?.evaluator) {
        out.push({
          id: fn.id,
          evaluator: c.evaluator,
          color: fn.color,
          visible: fn.visible,
        });
      }
    }
    return out;
  }, [realFunctions, compiled.realMap]);

  const eligiblePolarCurves = useMemo(() => {
    const out: CompiledPolarCurve[] = [];
    for (const fn of polarFunctions) {
      if (!fn.visible) continue;
      const c = compiled.polarMap.get(fn.id);
      if (c?.evaluator) {
        out.push({
          id: fn.id,
          color: fn.color,
          thetaMinRad: toRadians(fn.thetaMin, angleUnit),
          thetaMaxRad: toRadians(fn.thetaMax, angleUnit),
          fn: c.evaluator,
        });
      }
    }
    return out;
  }, [polarFunctions, compiled.polarMap, angleUnit]);

  const compiledComplex = useMemo(
    () => compileComplexExpression(complexExpr),
    [complexExpr],
  );

  // Preserve last valid compiled complex expression so typing mid-formula stays smooth
  const activeCompiledComplex = useMemo(() => {
    if (compiledComplex.ok) {
      complexValidRef.current = compiledComplex;
      return compiledComplex;
    }
    return complexValidRef.current;
  }, [compiledComplex]);

  const snapHit = useMemo(() => {
    if (coordSystem === "complex") return null;
    if (!pointerScreen) return null;
    if (!snapping.enabled && mode === "pan") return null;
    const thresh =
      mode === "pan"
        ? snapping.thresholdPx
        : Math.max(snapping.thresholdPx, 28);
    if (coordSystem === "polar") {
      return findClosestPolarSnapPoint(
        eligiblePolarCurves,
        pointerScreen.x,
        pointerScreen.y,
        angleUnit,
        transform,
        thresh,
      );
    }
    return findClosestSnapPoint(
      eligibleRealEvaluators,
      pointerScreen.x,
      pointerScreen.y,
      transform,
      thresh,
    );
  }, [
    coordSystem,
    angleUnit,
    pointerScreen,
    snapping.enabled,
    snapping.thresholdPx,
    mode,
    eligibleRealEvaluators,
    eligiblePolarCurves,
    transform,
  ]);

  // Compute live calculus readouts for tangents and integrals
  const tangentResults = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeDerivative>>();
    for (const tan of tangents) {
      const c = compiled.realMap.get(tan.functionId);
      if (!c?.evaluator) {
        map.set(tan.id, {
          y: null,
          differentiable: false,
          slope: null,
          reason: "Function unavailable",
        });
        continue;
      }
      map.set(tan.id, computeDerivative(c.evaluator, tan.x));
    }
    return map;
  }, [tangents, compiled.realMap]);

  const integralResults = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeDefiniteIntegral>>();
    for (const item of integrals) {
      const c = compiled.realMap.get(item.functionId);
      if (!c?.evaluator) {
        map.set(item.id, {
          valid: false,
          signed: null,
          area: null,
          warning: "Function unavailable",
        });
        continue;
      }
      map.set(item.id, computeDefiniteIntegral(c.evaluator, item.a, item.b));
    }
    return map;
  }, [integrals, compiled.realMap]);

  const polarTangentResults = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computePolarDerivative>>();
    for (const tan of polarTangents) {
      const c = compiled.polarMap.get(tan.functionId);
      if (!c?.evaluator) {
        map.set(tan.id, {
          r: null,
          theta: tan.theta,
          x: null,
          y: null,
          drDtheta: null,
          dxDtheta: null,
          dyDtheta: null,
          slope: null,
          vertical: false,
          differentiable: false,
          reason: "Curve unavailable",
        });
        continue;
      }
      map.set(tan.id, computePolarDerivative(c.evaluator, tan.theta, angleUnit));
    }
    return map;
  }, [polarTangents, compiled.polarMap, angleUnit]);

  const polarIntegralResults = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computePolarSectorArea>>();
    for (const item of polarIntegrals) {
      const c = compiled.polarMap.get(item.functionId);
      if (!c?.evaluator) {
        map.set(item.id, {
          valid: false,
          signed: null,
          area: null,
          warning: "Curve unavailable",
        });
        continue;
      }
      map.set(
        item.id,
        computePolarSectorArea(c.evaluator, item.a, item.b, angleUnit),
      );
    }
    return map;
  }, [polarIntegrals, compiled.polarMap, angleUnit]);

  // Compute visible extrema, roots, and intersections dynamically for the current viewport
  const visibleBounds = useMemo(
    () => getWorldBounds(transform, canvasSize.width, canvasSize.height),
    [transform, canvasSize.width, canvasSize.height],
  );

  const extremaResults = useMemo(() => {
    const map = new Map<string, ExtremumPoint[]>();
    for (const item of extremaItems) {
      const c = compiled.realMap.get(item.functionId);
      if (!c?.evaluator) {
        map.set(item.id, []);
        continue;
      }
      map.set(
        item.id,
        findExtrema(c.evaluator, visibleBounds.xMin, visibleBounds.xMax),
      );
    }
    return map;
  }, [extremaItems, compiled.realMap, visibleBounds.xMin, visibleBounds.xMax]);

  const rootResults = useMemo(() => {
    const map = new Map<string, RootPoint[]>();
    for (const item of rootItems) {
      const c = compiled.realMap.get(item.functionId);
      if (!c?.evaluator) {
        map.set(item.id, []);
        continue;
      }
      map.set(
        item.id,
        findRoots(c.evaluator, visibleBounds.xMin, visibleBounds.xMax),
      );
    }
    return map;
  }, [rootItems, compiled.realMap, visibleBounds.xMin, visibleBounds.xMax]);

  const intersectionResults = useMemo(() => {
    const map = new Map<string, IntersectionPoint[]>();
    for (const item of intersectionItems) {
      const cA = compiled.realMap.get(item.functionIdA);
      const cB = compiled.realMap.get(item.functionIdB);
      if (!cA?.evaluator || !cB?.evaluator) {
        map.set(item.id, []);
        continue;
      }
      map.set(
        item.id,
        findIntersections(
          cA.evaluator,
          cB.evaluator,
          visibleBounds.xMin,
          visibleBounds.xMax,
        ),
      );
    }
    return map;
  }, [
    intersectionItems,
    compiled.realMap,
    visibleBounds.xMin,
    visibleBounds.xMax,
  ]);

  // Resolve active 3D domain bounds (Dynamic follows camera zoom/pan with fixed aspect ratio)
  const activeBounds3d = useMemo<Bounds3D>(() => {
    if (domainMode3d === "custom") return bounds3d;
    const next = computeDynamicBounds3D(camera3d);
    if (boundsApproxEqual(stableDynamicBoundsRef.current, next)) {
      return stableDynamicBoundsRef.current;
    }
    stableDynamicBoundsRef.current = next;
    return next;
  }, [domainMode3d, bounds3d, camera3d]);

  const effectiveBounds3d = activeBounds3d;

  // Debounced, cancellable complex feature detection (opt-in only)
  useEffect(() => {
    if (coordSystem !== "complex") return;
    const ev = activeCompiledComplex?.evaluator;
    const meta = activeCompiledComplex?.meta;
    const anyEnabled =
      complexFeatureConfig.showZeros ||
      complexFeatureConfig.showPoles ||
      complexFeatureConfig.showCritical ||
      complexFeatureConfig.showSingularities;
    if (!ev || !meta || !anyEnabled) {
      setComplexFeatures([]);
      return;
    }
    const searchBounds =
      complexDim === "3d"
        ? {
            xMin: effectiveBounds3d.xMin,
            xMax: effectiveBounds3d.xMax,
            yMin: effectiveBounds3d.yMin,
            yMax: effectiveBounds3d.yMax,
          }
        : visibleBounds;
    const gen = ++complexAnalysisGenRef.current;
    const timer = window.setTimeout(() => {
      if (gen !== complexAnalysisGenRef.current) return;
      const detected = detectComplexFeatures(
        ev,
        searchBounds,
        complexFeatureConfig,
        meta,
        () => gen !== complexAnalysisGenRef.current,
      );
      if (gen === complexAnalysisGenRef.current) {
        setComplexFeatures(detected);
      }
    }, 140);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    coordSystem,
    complexDim,
    activeCompiledComplex,
    visibleBounds,
    effectiveBounds3d,
    complexFeatureConfig,
  ]);

  // Debounced, cancellable adaptive contour integration
  useEffect(() => {
    if (coordSystem !== "complex" || complexContours.length === 0) {
      setContourResults(new Map());
      return;
    }
    const ev = activeCompiledComplex?.evaluator;
    const meta = activeCompiledComplex?.meta;
    if (!ev || !meta) {
      setContourResults(new Map());
      return;
    }
    const gen = ++complexContourGenRef.current;
    const timer = window.setTimeout(() => {
      if (gen !== complexContourGenRef.current) return;
      const map = new Map<string, ComplexContourResult>();
      for (const c of complexContours) {
        if (gen !== complexContourGenRef.current) return;
        map.set(
          c.id,
          integrateContour(
            ev,
            c,
            complexIntegrationConfig,
            meta,
            complexFeatures,
            () => gen !== complexContourGenRef.current,
          ),
        );
      }
      if (gen === complexContourGenRef.current) {
        setContourResults(map);
      }
    }, 90);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    coordSystem,
    activeCompiledComplex,
    complexContours,
    complexIntegrationConfig,
    complexFeatures,
  ]);

  // Live hover inspection readout in Complex mode
  const complexHoverReadout = useMemo(() => {
    if (coordSystem !== "complex" || !pointerScreen) return null;
    const wPos = screenToWorld(pointerScreen.x, pointerScreen.y, transform);
    const z: Complex = { re: wPos.x, im: wPos.y };
    const ev = activeCompiledComplex?.evaluator ?? null;
    const fz = ev ? ev(z) : null;
    const dfz =
      ev && complexInspectionConfig.showDerivative
        ? evalComplexDerivative(ev, z)
        : null;
    return { z, fz, dfz };
  }, [
    coordSystem,
    pointerScreen,
    transform,
    activeCompiledComplex,
    complexInspectionConfig.showDerivative,
  ]);

  const complexHueLegendCss = useMemo(
    () =>
      buildHueLegendGradientCss(
        complexRenderConfig.colorSpace,
        complexRenderConfig.hueRotationDeg,
        complexRenderConfig.invertHue,
        complexRenderConfig.oklchLightness,
        complexRenderConfig.oklchChroma,
      ),
    [
      complexRenderConfig.colorSpace,
      complexRenderConfig.hueRotationDeg,
      complexRenderConfig.invertHue,
      complexRenderConfig.oklchLightness,
      complexRenderConfig.oklchChroma,
    ],
  );

  // Expensive 2D field data (heatmap / contour / quiver) memoized separately from pointer hover
  const fieldSceneData = useMemo(() => {
    if (coordSystem === "complex") {
      return { heatmap: null, strokes: [] as StrokeSegmentInstance[] };
    }
    const { width, height } = canvasSize;
    const bounds = getWorldBounds(transform, width, height);
    let heatmap: HeatmapGpuData | null = null;
    const strokes: StrokeSegmentInstance[] = [];

    for (const item of activeVisualizations) {
      if (!item.visible) continue;
      if (item.kind === "heatmap" && !heatmap) {
        const c = compiled.scalarMap.get(item.id);
        if (c?.evaluator) {
          const hm = buildHeatmapTexture(
            c.evaluator,
            bounds,
            124,
            82,
            item.colormap,
            item.opacity,
          );
          heatmap = {
            width: hm.width,
            height: hm.height,
            data: hm.data,
            opacity: item.opacity,
            colormap: item.colormap,
          };
        }
      } else if (item.kind === "contour") {
        const c = compiled.scalarMap.get(item.id);
        if (c?.evaluator) {
          const segs = buildContourSegments(
            c.evaluator,
            transform,
            width,
            height,
            item.levels,
            hexToRgba(item.color, 0.88),
            Math.max(0.6, item.lineWidth * 0.5),
            76,
            52,
          );
          for (const s of segs) strokes.push(s);
        }
      } else if (item.kind === "quiver") {
        const c = compiled.quiverMap.get(item.id);
        if (c?.pEval && c?.qEval) {
          const segs = buildQuiverSegments(
            c.pEval,
            c.qEval,
            transform,
            width,
            height,
            item.density,
            item.scale,
            hexToRgba(item.color, 0.9),
            item.colorByMagnitude,
          );
          for (const s of segs) strokes.push(s);
        }
      }
    }

    return { heatmap, strokes };
  }, [
    activeVisualizations,
    compiled.scalarMap,
    compiled.quiverMap,
    transform,
    canvasSize,
  ]);

  // Assemble full GPU PlotSceneData and push to ShaderPlot2d (skipped while in 3D viewport)
  useEffect(() => {
    if (is3DViewport) return;
    const plot = plotRef.current;
    if (!plot) return;

    const { width, height } = canvasSize;
    const bounds = getWorldBounds(transform, width, height);
    const strokes: StrokeSegmentInstance[] = [...fieldSceneData.strokes];
    const markers: CircleMarkerInstance[] = [];
    const integralTriangles: FillTriangleVertex[] = [];
    const labels: TextCallout[] = [];

    const bgContrastRing: [number, number, number, number] =
      themeMode === "dark"
        ? [0.11, 0.098, 0.09, 0.95]
        : [0.99, 0.99, 0.985, 0.95];

    if (coordSystem === "complex") {
      // --- COMPLEX DOMAIN-COLORING SCENE ASSEMBLY (reuses GPU device & overlays) ---
      // 1. Coordinate axis labels when domain grid is visible
      if (complexRenderConfig.domainGrid !== "none") {
        const tickPalette = {
          ...palette,
          labelText: [0.98, 0.98, 0.99, 0.94] as [number, number, number, number],
          labelBg: [0.06, 0.07, 0.09, 0.56] as [number, number, number, number],
        };
        const { ticks } = computeAxisTicks(transform, width, height, "cross");
        for (const t of ticks) {
          labels.push({
            text: t.axis === "y" && t.value !== 0 ? `${t.text}i` : t.text,
            x: t.x,
            y: t.y,
            alignX: t.alignX,
            alignY: t.alignY,
            color: tickPalette.labelText,
            bg: tickPalette.labelBg,
            fontSizePx: 11,
          });
        }
      }

      // 2. Editable contours, orientation arrows, vertex/center/radius handles
      for (const c of complexContours) {
        if (!c.visible) continue;
        const isSel = c.id === selectedContourId;
        const segs = buildContourStrokesAndArrows(c, transform, isSel);
        for (const s of segs) strokes.push(s);
        const col = hexToRgba(c.color, 1);
        if (c.kind === "circle") {
          const centerSc = worldToScreen(c.center.re, c.center.im, transform);
          const radSc = worldToScreen(c.center.re + c.radius, c.center.im, transform);
          markers.push({
            cx: centerSc.x,
            cy: centerSc.y,
            radius: isSel ? 5.8 : 4.5,
            fill: col,
            stroke: bgContrastRing,
            strokeWidth: 2,
          });
          markers.push({
            cx: radSc.x,
            cy: radSc.y,
            radius: isSel ? 5.4 : 4.2,
            fill: [0.98, 0.98, 0.99, 1],
            stroke: col,
            strokeWidth: 2,
            shape: 4,
          });
        } else {
          for (let vIdx = 0; vIdx < c.vertices.length; vIdx++) {
            const v = c.vertices[vIdx];
            const sc = worldToScreen(v.re, v.im, transform);
            markers.push({
              cx: sc.x,
              cy: sc.y,
              radius: isSel ? 5.4 : 4.2,
              fill:
                c.kind === "polyline" && (vIdx === 0 || vIdx === c.vertices.length - 1)
                  ? [0.98, 0.98, 0.99, 1]
                  : col,
              stroke:
                c.kind === "polyline" && (vIdx === 0 || vIdx === c.vertices.length - 1)
                  ? col
                  : bgContrastRing,
              strokeWidth: 2,
            });
          }
        }
      }

      // 3. Draft contour preview while creating polyline/polygon/circle
      if (contourDraftVertices.length > 0) {
        const draftCol: [number, number, number, number] = [0.22, 0.74, 0.97, 0.92];
        for (let i = 0; i < contourDraftVertices.length; i++) {
          const p = worldToScreen(
            contourDraftVertices[i].re,
            contourDraftVertices[i].im,
            transform,
          );
          markers.push({
            cx: p.x,
            cy: p.y,
            radius: 4.5,
            fill: draftCol,
            stroke: bgContrastRing,
            strokeWidth: 1.5,
          });
          if (i > 0) {
            const prev = worldToScreen(
              contourDraftVertices[i - 1].re,
              contourDraftVertices[i - 1].im,
              transform,
            );
            strokes.push({
              x1: prev.x,
              y1: prev.y,
              x2: p.x,
              y2: p.y,
              halfWidth: 1.6,
              color: draftCol,
              dashPeriod: 7,
            });
          }
        }
        if (pointerScreen) {
          const last = worldToScreen(
            contourDraftVertices[contourDraftVertices.length - 1].re,
            contourDraftVertices[contourDraftVertices.length - 1].im,
            transform,
          );
          strokes.push({
            x1: last.x,
            y1: last.y,
            x2: pointerScreen.x,
            y2: pointerScreen.y,
            halfWidth: 1.3,
            color: [0.22, 0.74, 0.97, 0.65],
            dashPeriod: 5,
          });
        }
      } else if (contourDraftCircleCenter && pointerScreen) {
        const cSc = worldToScreen(
          contourDraftCircleCenter.re,
          contourDraftCircleCenter.im,
          transform,
        );
        const rW = Math.hypot(
          screenToWorld(pointerScreen.x, pointerScreen.y, transform).x -
            contourDraftCircleCenter.re,
          screenToWorld(pointerScreen.x, pointerScreen.y, transform).y -
            contourDraftCircleCenter.im,
        );
        const draftCol: [number, number, number, number] = [0.22, 0.74, 0.97, 0.85];
        const segs = 48;
        for (let i = 0; i < segs; i++) {
          const a1 = (i / segs) * Math.PI * 2;
          const a2 = ((i + 1) / segs) * Math.PI * 2;
          const p1 = worldToScreen(
            contourDraftCircleCenter.re + rW * Math.cos(a1),
            contourDraftCircleCenter.im + rW * Math.sin(a1),
            transform,
          );
          const p2 = worldToScreen(
            contourDraftCircleCenter.re + rW * Math.cos(a2),
            contourDraftCircleCenter.im + rW * Math.sin(a2),
            transform,
          );
          strokes.push({
            x1: p1.x,
            y1: p1.y,
            x2: p2.x,
            y2: p2.y,
            halfWidth: 1.5,
            color: draftCol,
          });
        }
        markers.push({
          cx: cSc.x,
          cy: cSc.y,
          radius: 4.5,
          fill: draftCol,
          stroke: bgContrastRing,
          strokeWidth: 1.5,
        });
      }

      // 4. Detected feature markers (distinct shapes & colors)
      for (const f of complexFeatures) {
        const sc = worldToScreen(f.z.re, f.z.im, transform);
        if (sc.x < -16 || sc.x > width + 16 || sc.y < -16 || sc.y > height + 16)
          continue;
        const isSel = f.id === selectedFeatureId;
        let fill: [number, number, number, number] = [0.06, 0.73, 0.51, 1];
        let shape: 0 | 1 | 2 | 3 | 4 | 5 = 0;
        if (f.kind === "pole") {
          fill = [0.94, 0.27, 0.27, 1];
          shape = 5;
        } else if (f.kind === "critical") {
          fill = [0.96, 0.62, 0.05, 1];
          shape = 1;
        } else if (f.kind === "singularity") {
          fill = [0.66, 0.33, 0.97, 1];
          shape = 2;
        } else if (f.kind === "branch") {
          fill = [0.58, 0.64, 0.72, 1];
          shape = 4;
        }
        markers.push({
          cx: sc.x,
          cy: sc.y,
          radius: isSel ? 8.5 : 6.6,
          fill,
          stroke: isSel ? [1, 1, 1, 1] : [0.05, 0.06, 0.08, 0.92],
          strokeWidth: isSel ? 2.4 : 1.8,
          shape,
        });
        if (isSel) {
          const pos = clampCalloutPos(sc.x, sc.y, width, height, true, 145);
          labels.push({
            text: `${f.kind}${f.order ? `(m=${f.order})` : ""}: ${formatComplexRect(f.z, 2)}`,
            x: pos.x,
            y: pos.y,
            alignX: pos.alignX,
            alignY: pos.alignY,
            color: [0.98, 0.98, 0.99, 1],
            bg: [0.08, 0.09, 0.12, 0.88],
            fontSizePx: 11,
          });
        }
      }

      // 5. Pinned inspection points
      for (const pin of complexPins) {
        const sc = worldToScreen(pin.z.re, pin.z.im, transform);
        if (sc.x < -16 || sc.x > width + 16 || sc.y < -16 || sc.y > height + 16)
          continue;
        markers.push({
          cx: sc.x,
          cy: sc.y,
          radius: 5.8,
          fill: [0.98, 0.98, 0.99, 1],
          stroke: [0.26, 0.22, 0.79, 1],
          strokeWidth: 2.3,
        });
        const pos = clampCalloutPos(sc.x, sc.y, width, height, true, 120);
        labels.push({
          text: pin.label,
          x: pos.x,
          y: pos.y,
          alignX: pos.alignX,
          alignY: pos.alignY,
          color: [0.98, 0.98, 0.99, 1],
          bg: [0.12, 0.11, 0.24, 0.88],
          fontSizePx: 11,
        });
      }

      const scene: PlotSceneData = {
        transform,
        coordSystem,
        angleUnit,
        axisLayout,
        theme: palette,
        showCrosshair,
        pointerScreen,
        pointerWorld: pointerScreen
          ? screenToWorld(pointerScreen.x, pointerScreen.y, transform)
          : null,
        snapHit: null,
        heatmap: null,
        integralTriangles: [],
        strokes,
        markers,
        labels,
        complexDomain: activeCompiledComplex
          ? {
              exprKey: activeCompiledComplex.expression,
              wgslExpr: activeCompiledComplex.wgslExpr,
              glslExpr: activeCompiledComplex.glslExpr,
              config: complexRenderConfig,
              knownNonHolomorphic: activeCompiledComplex.meta.usesNonHolomorphic,
            }
          : null,
      };
      plot.renderScene(scene);
      return;
    }

    if (coordSystem === "polar") {
      // --- POLAR SCENE ASSEMBLY (reuses shared GPU buffers & pipelines) ---
      // 1. Sector-area fills
      for (const item of polarIntegrals) {
        if (!item.enabled) continue;
        const fnItem = polarFunctions.find((f) => f.id === item.functionId);
        const c = compiled.polarMap.get(item.functionId);
        if (!fnItem || !fnItem.visible || !c?.evaluator) continue;
        const tris = buildPolarSectorTriangles(
          c.evaluator,
          item.a,
          item.b,
          angleUnit,
          transform,
          palette.positiveFill,
          palette.negativeFill,
          width,
          height,
        );
        for (const v of tris) integralTriangles.push(v);
      }

      // Pending polar sector preview
      if (pendingPolarIntegral && pointerScreen) {
        const fnItem = polarFunctions.find(
          (f) => f.id === pendingPolarIntegral.functionId,
        );
        const c = compiled.polarMap.get(pendingPolarIntegral.functionId);
        if (fnItem && fnItem.visible && c?.evaluator) {
          const ptrWorld = screenToWorld(
            pointerScreen.x,
            pointerScreen.y,
            transform,
          );
          const rawAngle = normalizeAngle(
            fromRadians(Math.atan2(ptrWorld.y, ptrWorld.x), angleUnit),
            angleUnit,
          );
          const previewB =
            snapHit &&
            snapHit.functionId === pendingPolarIntegral.functionId &&
            snapHit.theta !== undefined
              ? unwrapAngleNear(snapHit.theta, pendingPolarIntegral.a, angleUnit)
              : unwrapAngleNear(rawAngle, pendingPolarIntegral.a, angleUnit);
          const tris = buildPolarSectorTriangles(
            c.evaluator,
            pendingPolarIntegral.a,
            previewB,
            angleUnit,
            transform,
            [
              palette.positiveFill[0],
              palette.positiveFill[1],
              palette.positiveFill[2],
              0.2,
            ],
            [
              palette.negativeFill[0],
              palette.negativeFill[1],
              palette.negativeFill[2],
              0.2,
            ],
            width,
            height,
          );
          for (const v of tris) integralTriangles.push(v);

          const rA = c.evaluator(toRadians(pendingPolarIntegral.a, angleUnit));
          if (Number.isFinite(rA)) {
            const ptA = polarToCartesian(rA, pendingPolarIntegral.a, angleUnit);
            const pA = worldToScreen(ptA.x, ptA.y, transform);
            const pOrigin = worldToScreen(0, 0, transform);
            strokes.push({
              x1: pOrigin.x,
              y1: pOrigin.y,
              x2: pA.x,
              y2: pA.y,
              halfWidth: 1,
              color: hexToRgba(fnItem.color, 0.75),
              dashPeriod: 7,
            });
            markers.push({
              cx: pA.x,
              cy: pA.y,
              radius: 6,
              fill: hexToRgba(fnItem.color, 1),
              stroke: bgContrastRing,
              strokeWidth: 2,
            });
          }
        }
      }

      // 2. Shared parametric curves
      for (const item of activeVisualizations) {
        if (!item.visible || item.kind !== "parametric") continue;
        const c = compiled.paramMap.get(item.id);
        if (!c?.xEval || !c?.yEval) continue;
        const segs = sampleParametricCurve(
          c.xEval,
          c.yEval,
          item.tMin,
          item.tMax,
          item.samples,
          transform,
          hexToRgba(item.color, 0.96),
          1.5,
        );
        for (const s of segs) strokes.push(s);
      }

      // 3. Polar curves r(θ)
      for (const item of polarFunctions) {
        if (!item.visible) continue;
        const c = compiled.polarMap.get(item.id);
        if (!c?.evaluator) continue;
        const segs = samplePolarCurve(
          c.evaluator,
          toRadians(item.thetaMin, angleUnit),
          toRadians(item.thetaMax, angleUnit),
          transform,
          width,
          height,
          hexToRgba(item.color, 0.98),
          1.65,
        );
        for (const s of segs) strokes.push(s);
      }

      // 4. Sector boundary rays, handles & area labels
      const pOrigin = worldToScreen(0, 0, transform);
      for (const item of polarIntegrals) {
        if (!item.enabled) continue;
        const fnItem = polarFunctions.find((f) => f.id === item.functionId);
        const c = compiled.polarMap.get(item.functionId);
        if (!fnItem || !fnItem.visible || !c?.evaluator) continue;

        const fnColor = hexToRgba(fnItem.color, 1);
        for (const angle of [item.a, item.b]) {
          const r = c.evaluator(toRadians(angle, angleUnit));
          if (!Number.isFinite(r)) continue;
          const pt = polarToCartesian(r, angle, angleUnit);
          const pCurve = worldToScreen(pt.x, pt.y, transform);
          if (item.showBoundary) {
            const seg = clipSegmentRect(
              pOrigin.x,
              pOrigin.y,
              pCurve.x,
              pCurve.y,
              -20,
              -20,
              width + 20,
              height + 20,
            );
            if (seg) {
              strokes.push({
                x1: seg[0],
                y1: seg[1],
                x2: seg[2],
                y2: seg[3],
                halfWidth: 1.0,
                color: hexToRgba(fnItem.color, 0.72),
                dashPeriod: 7,
              });
            }
          }
          markers.push({
            cx: pCurve.x,
            cy: pCurve.y,
            radius: 5.8,
            fill: fnColor,
            stroke: bgContrastRing,
            strokeWidth: 2,
          });
        }

        const res = polarIntegralResults.get(item.id);
        if (res?.valid && item.showArea && res.area !== null) {
          const midAngle = 0.5 * (item.a + item.b);
          const midR = c.evaluator(toRadians(midAngle, angleUnit));
          if (Number.isFinite(midR)) {
            const anchor = polarToCartesian(midR * 0.56, midAngle, angleUnit);
            const midScreen = worldToScreen(anchor.x, anchor.y, transform);
            if (
              midScreen.x > 40 &&
              midScreen.x < width - 40 &&
              midScreen.y > 24 &&
              midScreen.y < height - 24
            ) {
              labels.push({
                text: `A=${formatValue(res.area, 3)}`,
                x: midScreen.x,
                y: midScreen.y,
                alignX: "center",
                alignY: "middle",
                color: palette.labelText,
                bg: palette.labelBg,
                fontSizePx: 11,
              });
            }
          }
        }
      }

      // 5. Polar tangent lines (supports vertical tangents via direction vector)
      for (const tan of polarTangents) {
        if (!tan.enabled) continue;
        const fnItem = polarFunctions.find((f) => f.id === tan.functionId);
        const deriv = polarTangentResults.get(tan.id);
        if (!fnItem || !fnItem.visible || !deriv) continue;

        const fnColor = hexToRgba(fnItem.color, 1);
        if (deriv.x !== null && deriv.y !== null && deriv.r !== null) {
          const pt = worldToScreen(deriv.x, deriv.y, transform);
          if (
            tan.showLine &&
            deriv.differentiable &&
            deriv.dxDtheta !== null &&
            deriv.dyDtheta !== null
          ) {
            const dirSx = deriv.dxDtheta * transform.scaleX;
            const dirSy = -deriv.dyDtheta * transform.scaleY;
            const len = Math.hypot(dirSx, dirSy);
            if (len > 1e-6) {
              const span = Math.hypot(width, height) * 1.5;
              const ux = dirSx / len;
              const uy = dirSy / len;
              const seg = clipSegmentRect(
                pt.x - ux * span,
                pt.y - uy * span,
                pt.x + ux * span,
                pt.y + uy * span,
                -24,
                -24,
                width + 24,
                height + 24,
              );
              if (seg) {
                strokes.push({
                  x1: seg[0],
                  y1: seg[1],
                  x2: seg[2],
                  y2: seg[3],
                  halfWidth: 1.25,
                  color: hexToRgba(fnItem.color, 0.72),
                  dashPeriod: 10,
                });
              }
            }
          }

          markers.push({
            cx: pt.x,
            cy: pt.y,
            radius: 6.2,
            fill: deriv.differentiable
              ? fnColor
              : themeMode === "dark"
                ? [0.18, 0.16, 0.15, 1]
                : [0.99, 0.99, 0.98, 1],
            stroke: deriv.differentiable ? bgContrastRing : fnColor,
            strokeWidth: 2.2,
          });

          if (
            (tan.showCoords || tan.showDerivative) &&
            pt.x > 8 &&
            pt.x < width - 8 &&
            pt.y > 8 &&
            pt.y < height - 8
          ) {
            const bits: string[] = [];
            if (tan.showCoords) {
              bits.push(
                `r=${formatValue(deriv.r, 2)} θ=${formatAngle(tan.theta, angleUnit)}`,
              );
            }
            if (tan.showDerivative) {
              bits.push(
                deriv.differentiable
                  ? deriv.vertical
                    ? "dy/dx=vert"
                    : deriv.slope !== null
                      ? `dy/dx=${formatValue(deriv.slope, 2)}`
                      : "undef"
                  : "undef",
              );
            }
            const pos = clampCalloutPos(pt.x, pt.y, width, height, true, 140);
            labels.push({
              text: bits.join(" · "),
              x: pos.x,
              y: pos.y,
              alignX: pos.alignX,
              alignY: pos.alignY,
              color: palette.labelText,
              bg: palette.labelBg,
              fontSizePx: 11,
            });
          }
        }
      }

      // 6. Polar radial rings & angular spoke labels
      const polarLabels = computePolarTicks(
        transform,
        width,
        height,
        angleUnit,
        palette,
      );
      for (const lbl of polarLabels) labels.push(lbl);
    } else {
      // --- CARTESIAN SCENE ASSEMBLY (unchanged) ---
      // 1. Definite integral fills (beneath curves & axes ticks)
      for (const item of integrals) {
        if (!item.enabled) continue;
        const fnItem = realFunctions.find((f) => f.id === item.functionId);
        const c = compiled.realMap.get(item.functionId);
        if (!fnItem || !fnItem.visible || !c?.evaluator) continue;

        const tris = buildIntegralFillTriangles(
          c.evaluator,
          item.a,
          item.b,
          transform,
          palette.positiveFill,
          palette.negativeFill,
          180,
          height,
        );
        for (const v of tris) integralTriangles.push(v);
      }

      // Pending integral live preview when placing second bound
      if (pendingIntegral && pointerScreen) {
        const fnItem = realFunctions.find(
          (f) => f.id === pendingIntegral.functionId,
        );
        const c = compiled.realMap.get(pendingIntegral.functionId);
        if (fnItem && fnItem.visible && c?.evaluator) {
          const previewB =
            snapHit && snapHit.functionId === pendingIntegral.functionId
              ? snapHit.x
              : screenToWorld(pointerScreen.x, pointerScreen.y, transform).x;
          const tris = buildIntegralFillTriangles(
            c.evaluator,
            pendingIntegral.a,
            previewB,
            transform,
            [
              palette.positiveFill[0],
              palette.positiveFill[1],
              palette.positiveFill[2],
              0.2,
            ],
            [
              palette.negativeFill[0],
              palette.negativeFill[1],
              palette.negativeFill[2],
              0.2,
            ],
            120,
            height,
          );
          for (const v of tris) integralTriangles.push(v);

          const pyA = c.evaluator(pendingIntegral.a);
          if (Number.isFinite(pyA)) {
            const pA = worldToScreen(pendingIntegral.a, pyA, transform);
            const pBase = worldToScreen(pendingIntegral.a, 0, transform);
            strokes.push({
              x1: pBase.x,
              y1: pBase.y,
              x2: pA.x,
              y2: pA.y,
              halfWidth: 1,
              color: hexToRgba(fnItem.color, 0.75),
              dashPeriod: 7,
            });
            markers.push({
              cx: pA.x,
              cy: pA.y,
              radius: 6,
              fill: hexToRgba(fnItem.color, 1),
              stroke: bgContrastRing,
              strokeWidth: 2,
            });
          }
        }
      }

      // 2. Parametric curves
      for (const item of visualizations) {
        if (!item.visible || item.kind !== "parametric") continue;
        const c = compiled.paramMap.get(item.id);
        if (!c?.xEval || !c?.yEval) continue;
        const segs = sampleParametricCurve(
          c.xEval,
          c.yEval,
          item.tMin,
          item.tMax,
          item.samples,
          transform,
          hexToRgba(item.color, 0.96),
          1.5,
        );
        for (const s of segs) strokes.push(s);
      }

      // 3. Real-valued functions
      for (const item of realFunctions) {
        if (!item.visible) continue;
        const c = compiled.realMap.get(item.id);
        if (!c?.evaluator) continue;
        const segs = sampleRealFunction(
          c.evaluator,
          transform,
          width,
          height,
          hexToRgba(item.color, 0.98),
          1.65,
          2,
        );
        for (const s of segs) strokes.push(s);
      }

      // 4. Integral boundary drop-lines, draggable handles, and compact canvas readout
      for (const item of integrals) {
        if (!item.enabled) continue;
        const fnItem = realFunctions.find((f) => f.id === item.functionId);
        const c = compiled.realMap.get(item.functionId);
        if (!fnItem || !fnItem.visible || !c?.evaluator) continue;

        const fnColor = hexToRgba(fnItem.color, 1);
        const ends: Array<{ x: number; label: string }> = [
          { x: item.a, label: `a=${formatValue(item.a, 2)}` },
          { x: item.b, label: `b=${formatValue(item.b, 2)}` },
        ];

        for (const end of ends) {
          const y = c.evaluator(end.x);
          if (!Number.isFinite(y)) continue;
          const pCurve = worldToScreen(end.x, y, transform);
          const pAxis = worldToScreen(end.x, 0, transform);
          strokes.push({
            x1: pAxis.x,
            y1: pAxis.y,
            x2: pCurve.x,
            y2: pCurve.y,
            halfWidth: 1.0,
            color: hexToRgba(fnItem.color, 0.72),
            dashPeriod: 7,
          });
          markers.push({
            cx: pCurve.x,
            cy: pCurve.y,
            radius: 5.8,
            fill: fnColor,
            stroke: bgContrastRing,
            strokeWidth: 2,
          });
        }

        const res = integralResults.get(item.id);
        if (res?.valid && (item.showSigned || item.showArea)) {
          const midX = 0.5 * (item.a + item.b);
          const midY = c.evaluator(midX);
          const anchorY = Number.isFinite(midY) ? midY * 0.45 : 0;
          const midScreen = worldToScreen(midX, anchorY, transform);
          if (
            midScreen.x > 40 &&
            midScreen.x < width - 40 &&
            midScreen.y > 24 &&
            midScreen.y < height - 24
          ) {
            const parts: string[] = [];
            if (item.showSigned && res.signed !== null) {
              parts.push(`I=${formatValue(res.signed, 3)}`);
            }
            if (item.showArea && res.area !== null) {
              parts.push(`A=${formatValue(res.area, 3)}`);
            }
            labels.push({
              text: parts.join("  "),
              x: midScreen.x,
              y: midScreen.y,
              alignX: "center",
              alignY: "middle",
              color: palette.labelText,
              bg: palette.labelBg,
              fontSizePx: 11,
            });
          }
        }
      }

      // 5. Tangent lines, draggable handles, and callouts
      for (const tan of tangents) {
        if (!tan.enabled) continue;
        const fnItem = realFunctions.find((f) => f.id === tan.functionId);
        const c = compiled.realMap.get(tan.functionId);
        const deriv = tangentResults.get(tan.id);
        if (!fnItem || !fnItem.visible || !c?.evaluator || !deriv) continue;

        const fnColor = hexToRgba(fnItem.color, 1);
        if (deriv.y !== null) {
          const pt = worldToScreen(tan.x, deriv.y, transform);

          if (tan.showLine && deriv.differentiable && deriv.slope !== null) {
            const x1 = bounds.xMin;
            const x2 = bounds.xMax;
            const y1 = deriv.y + deriv.slope * (x1 - tan.x);
            const y2 = deriv.y + deriv.slope * (x2 - tan.x);
            const p1 = worldToScreen(x1, y1, transform);
            const p2 = worldToScreen(x2, y2, transform);
            strokes.push({
              x1: p1.x,
              y1: p1.y,
              x2: p2.x,
              y2: p2.y,
              halfWidth: 1.25,
              color: hexToRgba(fnItem.color, 0.72),
              dashPeriod: 10,
            });
          }

          markers.push({
            cx: pt.x,
            cy: pt.y,
            radius: 6.2,
            fill: deriv.differentiable
              ? fnColor
              : themeMode === "dark"
                ? [0.18, 0.16, 0.15, 1]
                : [0.99, 0.99, 0.98, 1],
            stroke: deriv.differentiable ? bgContrastRing : fnColor,
            strokeWidth: 2.2,
          });

          if (
            (tan.showCoords || tan.showDerivative) &&
            pt.x > 8 &&
            pt.x < width - 8 &&
            pt.y > 8 &&
            pt.y < height - 8
          ) {
            const bits: string[] = [];
            if (tan.showCoords) {
              bits.push(`(${formatValue(tan.x, 2)}, ${formatValue(deriv.y, 2)})`);
            }
            if (tan.showDerivative) {
              bits.push(
                deriv.differentiable && deriv.slope !== null
                  ? `${fnItem.name}'=${formatValue(deriv.slope, 3)}`
                  : `${fnItem.name}' undef`,
              );
            }
            const pos = clampCalloutPos(pt.x, pt.y, width, height, true);
            labels.push({
              text: bits.join("  "),
              x: pos.x,
              y: pos.y,
              alignX: pos.alignX,
              alignY: pos.alignY,
              color: palette.labelText,
              bg: palette.labelBg,
              fontSizePx: 11,
            });
          }
        }
      }

      // 5b. Extrema points (up triangle = max, down triangle = min)
      for (const item of extremaItems) {
        if (!item.enabled) continue;
        const fnItem = realFunctions.find((f) => f.id === item.functionId);
        if (!fnItem || !fnItem.visible) continue;
        const pts = extremaResults.get(item.id) ?? [];
        const fnColor = hexToRgba(fnItem.color, 1);
        for (const ep of pts) {
          const sc = worldToScreen(ep.x, ep.y, transform);
          if (sc.x < -12 || sc.x > width + 12 || sc.y < -12 || sc.y > height + 12)
            continue;
          markers.push({
            cx: sc.x,
            cy: sc.y,
            radius: 6.4,
            fill: fnColor,
            stroke: bgContrastRing,
            strokeWidth: 1.9,
            shape: ep.kind === "max" ? 2 : 3,
          });
          if (item.showCoords) {
            const isMax = ep.kind === "max";
            const ly = isMax
              ? sc.y < 30
                ? sc.y + 12
                : sc.y - 12
              : sc.y > height - 30
                ? sc.y - 12
                : sc.y + 12;
            const lx = Math.max(58, Math.min(width - 58, sc.x));
            const alignY = ly < sc.y ? "bottom" : "top";
            labels.push({
              text: `${ep.kind} (${formatValue(ep.x, 2)}, ${formatValue(ep.y, 2)})`,
              x: lx,
              y: ly,
              alignX: "center",
              alignY,
              color: palette.labelText,
              bg: palette.labelBg,
              fontSizePx: 11,
            });
          }
        }
      }

      // 5c. Root points (square markers on x-axis)
      for (const item of rootItems) {
        if (!item.enabled) continue;
        const fnItem = realFunctions.find((f) => f.id === item.functionId);
        if (!fnItem || !fnItem.visible) continue;
        const pts = rootResults.get(item.id) ?? [];
        const fnColor = hexToRgba(fnItem.color, 1);
        for (const rp of pts) {
          const sc = worldToScreen(rp.x, 0, transform);
          if (sc.x < -12 || sc.x > width + 12 || sc.y < -12 || sc.y > height + 12)
            continue;
          markers.push({
            cx: sc.x,
            cy: sc.y,
            radius: 5.5,
            fill: fnColor,
            stroke: bgContrastRing,
            strokeWidth: 1.9,
            shape: 4,
          });
          if (item.showCoords) {
            const ly = sc.y > height - 42 ? sc.y - 12 : sc.y + 26;
            const lx = Math.max(44, Math.min(width - 44, sc.x));
            labels.push({
              text: `(${formatValue(rp.x, 2)}, 0)`,
              x: lx,
              y: ly,
              alignX: "center",
              alignY: ly < sc.y ? "bottom" : "top",
              color: palette.labelText,
              bg: palette.labelBg,
              fontSizePx: 11,
            });
          }
        }
      }

      // 5d. Intersection points between two functions (diamond markers)
      for (const item of intersectionItems) {
        if (!item.enabled) continue;
        const fnA = realFunctions.find((f) => f.id === item.functionIdA);
        const fnB = realFunctions.find((f) => f.id === item.functionIdB);
        if (!fnA || !fnB || !fnA.visible || !fnB.visible) continue;
        const pts = intersectionResults.get(item.id) ?? [];
        const mixCol = mixRgba(
          hexToRgba(fnA.color, 1),
          hexToRgba(fnB.color, 1),
          0.5,
        );
        for (const ip of pts) {
          const sc = worldToScreen(ip.x, ip.y, transform);
          if (sc.x < -12 || sc.x > width + 12 || sc.y < -12 || sc.y > height + 12)
            continue;
          markers.push({
            cx: sc.x,
            cy: sc.y,
            radius: 6.4,
            fill: mixCol,
            stroke: bgContrastRing,
            strokeWidth: 2.0,
            shape: 1,
          });
          if (item.showCoords) {
            const pos = clampCalloutPos(sc.x, sc.y, width, height, true);
            labels.push({
              text: `(${formatValue(ip.x, 2)}, ${formatValue(ip.y, 2)})`,
              x: pos.x,
              y: pos.y,
              alignX: pos.alignX,
              alignY: pos.alignY,
              color: palette.labelText,
              bg: palette.labelBg,
              fontSizePx: 11,
            });
          }
        }
      }

      // 6. Axis ticks & clamped/border tick labels (GPU text pipeline)
      const { ticks } = computeAxisTicks(transform, width, height, axisLayout);
      for (const tk of ticks) {
        strokes.push({
          x1: tk.tickX1,
          y1: tk.tickY1,
          x2: tk.tickX2,
          y2: tk.tickY2,
          halfWidth: 0.85,
          color: palette.tickMark,
        });
        labels.push({
          text: tk.text,
          x: tk.x,
          y: tk.y,
          alignX: tk.alignX,
          alignY: tk.alignY,
          color: palette.labelText,
          bg: tk.clamped ? palette.labelBg : [0, 0, 0, 0],
          fontSizePx: 11,
        });
      }
    }

    // 7. Pointer snapping ring & coordinates (shared; dual readout in polar mode)
    const effectiveSnap = snapping.enabled || mode !== "pan" ? snapHit : null;
    if (effectiveSnap) {
      const snapCol = hexToRgba(effectiveSnap.color, 1);
      markers.push({
        cx: effectiveSnap.screenX,
        cy: effectiveSnap.screenY,
        radius: 8.5,
        fill: [snapCol[0], snapCol[1], snapCol[2], 0.18],
        stroke: snapCol,
        strokeWidth: 2,
      });
      markers.push({
        cx: effectiveSnap.screenX,
        cy: effectiveSnap.screenY,
        radius: 3.4,
        fill: snapCol,
        stroke: bgContrastRing,
        strokeWidth: 1.4,
      });
      if (snapping.showCoords) {
        const isPolar = coordSystem === "polar";
        const pos = clampCalloutPos(
          effectiveSnap.screenX,
          effectiveSnap.screenY,
          width,
          height,
          false,
          isPolar ? 165 : 115,
        );
        const snapText = isPolar
          ? formatDualCoords(
              effectiveSnap.x,
              effectiveSnap.y,
              angleUnit,
              effectiveSnap.r !== undefined && effectiveSnap.theta !== undefined
                ? { r: effectiveSnap.r, theta: effectiveSnap.theta }
                : undefined,
            )
          : `(${formatValue(effectiveSnap.x, 3)}, ${formatValue(effectiveSnap.y, 3)})`;
        labels.push({
          text: snapText,
          x: pos.x,
          y: pos.y,
          alignX: pos.alignX,
          alignY: pos.alignY,
          color: palette.labelText,
          bg: palette.labelBg,
          fontSizePx: 11,
        });
      }
    }

    // 8. Crosshair hovered coordinates readout (rendered via GPU glyph atlas)
    const activePointer = effectiveSnap
      ? { x: effectiveSnap.screenX, y: effectiveSnap.screenY }
      : pointerScreen;
    const pointerWorld = effectiveSnap
      ? { x: effectiveSnap.x, y: effectiveSnap.y }
      : pointerScreen
        ? screenToWorld(pointerScreen.x, pointerScreen.y, transform)
        : null;

    if (showCrosshair && activePointer && pointerWorld && !effectiveSnap) {
      const isPolar = coordSystem === "polar";
      const pos = clampCalloutPos(
        activePointer.x,
        activePointer.y,
        width,
        height,
        true,
        isPolar ? 165 : 115,
      );
      const chText = isPolar
        ? formatDualCoords(pointerWorld.x, pointerWorld.y, angleUnit)
        : `(${formatValue(pointerWorld.x, 2)}, ${formatValue(pointerWorld.y, 2)})`;
      labels.push({
        text: chText,
        x: pos.x,
        y: pos.y,
        alignX: pos.alignX,
        alignY: pos.alignY,
        color: palette.labelText,
        bg: palette.labelBg,
        fontSizePx: 11,
      });
    }

    const scene: PlotSceneData = {
      transform,
      coordSystem,
      angleUnit,
      axisLayout,
      theme: palette,
      showCrosshair,
      pointerScreen: activePointer,
      pointerWorld,
      snapHit: effectiveSnap,
      heatmap: fieldSceneData.heatmap,
      integralTriangles,
      strokes,
      markers,
      labels,
    };

    plot.renderScene(scene);
  }, [
    canvasSize,
    transform,
    coordSystem,
    angleUnit,
    axisLayout,
    palette,
    themeMode,
    showCrosshair,
    pointerScreen,
    snapping.enabled,
    snapping.showCoords,
    mode,
    snapHit,
    fieldSceneData,
    activeVisualizations,
    visualizations,
    realFunctions,
    polarFunctions,
    compiled.realMap,
    compiled.polarMap,
    compiled.paramMap,
    tangents,
    tangentResults,
    integrals,
    integralResults,
    pendingIntegral,
    polarTangents,
    polarTangentResults,
    polarIntegrals,
    polarIntegralResults,
    pendingPolarIntegral,
    extremaItems,
    extremaResults,
    rootItems,
    rootResults,
    intersectionItems,
    intersectionResults,
    activeCompiledComplex,
    complexRenderConfig,
    complexFeatures,
    selectedFeatureId,
    complexPins,
    complexContours,
    selectedContourId,
    contourDraftVertices,
    contourDraftCircleCenter,
    is3DViewport,
  ]);

  // Compile 3D expressions and cache valid evaluators
  const compiled3d = useMemo(() => {
    const errors = new Map<string, string>();
    const surfaceEvals = new Map<string, (u: number, v: number) => number>();
    const paramSurfEvals = new Map<
      string,
      { f1: (u: number, v: number) => number; f2: (u: number, v: number) => number; f3: (u: number, v: number) => number }
    >();
    const curveEvals = new Map<
      string,
      { f1: (t: number) => number; f2: (t: number) => number; f3: (t: number) => number }
    >();
    const fieldEvals = new Map<
      string,
      {
        p: (x: number, y: number, z: number) => number;
        q: (x: number, y: number, z: number) => number;
        r: (x: number, y: number, z: number) => number;
      }
    >();

    for (const item of plot3dItems) {
      if (item.kind === "surface") {
        const res = compileExplicitSurfaceExpr(
          item.expression,
          coordSystem3d,
          item.cylindricalSolveFor ?? "z",
        );
        if (res.error || !res.fn) {
          errors.set(item.id, res.error ?? "Invalid expression");
        } else {
          surfaceEvals.set(item.id, res.fn);
        }
      } else if (item.kind === "parametricSurface") {
        const c1 = compileParametricSurfaceComponent(item.comp1Expr);
        const c2 = compileParametricSurfaceComponent(item.comp2Expr);
        const c3 = compileParametricSurfaceComponent(item.comp3Expr);
        const err = c1.error ?? c2.error ?? c3.error;
        if (err || !c1.fn || !c2.fn || !c3.fn) {
          errors.set(item.id, err ?? "Invalid parametric surface");
        } else {
          paramSurfEvals.set(item.id, { f1: c1.fn, f2: c2.fn, f3: c3.fn });
        }
      } else if (item.kind === "curve") {
        const c1 = compileParametricCurveComponent(item.comp1Expr);
        const c2 = compileParametricCurveComponent(item.comp2Expr);
        const c3 = compileParametricCurveComponent(item.comp3Expr);
        const err = c1.error ?? c2.error ?? c3.error;
        if (err || !c1.fn || !c2.fn || !c3.fn) {
          errors.set(item.id, err ?? "Invalid curve");
        } else {
          curveEvals.set(item.id, { f1: c1.fn, f2: c2.fn, f3: c3.fn });
        }
      } else if (item.kind === "quiver") {
        const cp = compileScalarField3D(item.pExpr);
        const cq = compileScalarField3D(item.qExpr);
        const cr = compileScalarField3D(item.rExpr);
        const err = cp.error ?? cq.error ?? cr.error;
        if (err || !cp.fn || !cq.fn || !cr.fn) {
          errors.set(item.id, err ?? "Invalid vector field");
        } else {
          fieldEvals.set(item.id, { p: cp.fn, q: cq.fn, r: cr.fn });
        }
      }
    }
    return { errors, surfaceEvals, paramSurfEvals, curveEvals, fieldEvals };
  }, [plot3dItems, coordSystem3d]);

  // 3D Calculus results (memoized separately from camera)
  const calc3d = useMemo<{
    diffProbe: DifferentialProbeResult | null;
    criticalPoints: ReturnType<typeof detectCriticalPoints3D>;
    lineIntResult: IntegralResult3D | null;
    surfIntResult: IntegralResult3D | null;
    fluxResult: IntegralResult3D | null;
    divergenceProbe: DivergenceProbeResult | null;
  }>(() => {
    if (workspaceTab !== "3d") {
      return {
        diffProbe: null,
        criticalPoints: [],
        lineIntResult: null,
        surfIntResult: null,
        fluxResult: null,
        divergenceProbe: null,
      };
    }

    const explicitSurfs = plot3dItems.filter(
      (it): it is ExplicitSurface3DItem => it.kind === "surface",
    );
    const allSurfs = plot3dItems.filter(
      (it): it is ExplicitSurface3DItem | ParametricSurface3DItem =>
        it.kind === "surface" || it.kind === "parametricSurface",
    );
    const fields = plot3dItems.filter(
      (it): it is VectorField3DItem => it.kind === "quiver",
    );

    // Differential analysis
    let diffProbe: DifferentialProbeResult | null = null;
    let criticalPoints: ReturnType<typeof detectCriticalPoints3D> = [];
    if (diffConfig.enabled && explicitSurfs.length > 0) {
      const target =
        explicitSurfs.find((s) => s.id === diffConfig.targetSurfaceId) ??
        explicitSurfs[0];
      const evalFn = compiled3d.surfaceEvals.get(target.id);
      if (evalFn) {
        diffProbe = evaluateDifferentialProbe(
          evalFn,
          diffConfig.probeX,
          diffConfig.probeY,
          diffConfig.dirX,
          diffConfig.dirY,
        );
        if (diffConfig.detectCriticalPoints) {
          criticalPoints = detectCriticalPoints3D(
            evalFn,
            target.uMin,
            target.uMax,
            target.vMin,
            target.vMax,
            diffConfig.criticalGridSize,
          );
        }
      }
    }

    // Line integral
    let lineIntResult: IntegralResult3D | null = null;
    if (lineIntConfig.enabled) {
      const intCompiled = compileScalarField3D(lineIntConfig.integrandExpr);
      if (intCompiled.fn) {
        if (lineIntConfig.mode === "polyline") {
          lineIntResult = computeLineIntegralPolyline(
            intCompiled.fn,
            lineIntConfig.vertices,
            lineIntConfig.subdivisions,
          );
        } else {
          const cx = compileParametricCurveComponent(lineIntConfig.xExpr);
          const cy = compileParametricCurveComponent(lineIntConfig.yExpr);
          const cz = compileParametricCurveComponent(lineIntConfig.zExpr);
          if (cx.fn && cy.fn && cz.fn) {
            lineIntResult = computeLineIntegralParametric(
              intCompiled.fn,
              cx.fn,
              cy.fn,
              cz.fn,
              lineIntConfig.tMin,
              lineIntConfig.tMax,
              lineIntConfig.subdivisions,
            );
          }
        }
      } else {
        lineIntResult = {
          valid: false,
          value: null,
          errorEstimate: null,
          samples: 0,
          warning: intCompiled.error ?? "Invalid integrand",
        };
      }
    }

    // Surface integral
    let surfIntResult: IntegralResult3D | null = null;
    if (surfIntConfig.enabled && allSurfs.length > 0) {
      const target =
        allSurfs.find((s) => s.id === surfIntConfig.targetSurfaceId) ??
        allSurfs[0];
      const intCompiled = compileScalarField3D(surfIntConfig.integrandExpr);
      if (intCompiled.fn) {
        let posFn: ((u: number, v: number) => Vec3) | null = null;
        if (target.kind === "surface") {
          const ev = compiled3d.surfaceEvals.get(target.id);
          if (ev) {
            posFn = (u, v) => {
              const val = ev(u, v);
              if (coordSystem3d === "cylindrical") {
                return target.cylindricalSolveFor === "r"
                  ? fromNativeCoords3D(val, u, v, "cylindrical")
                  : fromNativeCoords3D(u, v, val, "cylindrical");
              }
              if (coordSystem3d === "spherical") {
                return fromNativeCoords3D(val, u, v, "spherical");
              }
              return { x: u, y: v, z: val };
            };
          }
        } else {
          const ev = compiled3d.paramSurfEvals.get(target.id);
          if (ev) {
            posFn = (u, v) =>
              fromNativeCoords3D(ev.f1(u, v), ev.f2(u, v), ev.f3(u, v), coordSystem3d);
          }
        }
        if (posFn) {
          surfIntResult = computeSurfaceIntegral3D(
            posFn,
            intCompiled.fn,
            surfIntConfig.uMin,
            surfIntConfig.uMax,
            surfIntConfig.vMin,
            surfIntConfig.vMax,
            surfIntConfig.resolution,
          );
        }
      } else {
        surfIntResult = {
          valid: false,
          value: null,
          errorEstimate: null,
          samples: 0,
          warning: intCompiled.error ?? "Invalid integrand",
        };
      }
    }

    // Vector calculus flux & divergence probe
    let fluxResult: IntegralResult3D | null = null;
    let divergenceProbe: DivergenceProbeResult | null = null;
    if (vecCalcConfig.enabled && fields.length > 0) {
      const targetField =
        fields.find((f) => f.id === vecCalcConfig.targetFieldId) ?? fields[0];
      const vf = compiled3d.fieldEvals.get(targetField.id);
      if (vf) {
        divergenceProbe = evaluateDivergence3D(
          vf.p,
          vf.q,
          vf.r,
          diffConfig.probeX,
          diffConfig.probeY,
          0,
        );
        if (allSurfs.length > 0) {
          const targetSurf =
            allSurfs.find((s) => s.id === vecCalcConfig.targetSurfaceId) ??
            allSurfs[0];
          let posFn: ((u: number, v: number) => Vec3) | null = null;
          if (targetSurf.kind === "surface") {
            const ev = compiled3d.surfaceEvals.get(targetSurf.id);
            if (ev) {
              posFn = (u, v) => {
                const val = ev(u, v);
                if (coordSystem3d === "cylindrical") {
                  return targetSurf.cylindricalSolveFor === "r"
                    ? fromNativeCoords3D(val, u, v, "cylindrical")
                    : fromNativeCoords3D(u, v, val, "cylindrical");
                }
                if (coordSystem3d === "spherical") {
                  return fromNativeCoords3D(val, u, v, "spherical");
                }
                return { x: u, y: v, z: val };
              };
            }
          } else {
            const ev = compiled3d.paramSurfEvals.get(targetSurf.id);
            if (ev) {
              posFn = (u, v) =>
                fromNativeCoords3D(ev.f1(u, v), ev.f2(u, v), ev.f3(u, v), coordSystem3d);
            }
          }
          if (posFn) {
            fluxResult = computeSurfaceFlux3D(
              posFn,
              vf.p,
              vf.q,
              vf.r,
              targetSurf.uMin,
              targetSurf.uMax,
              targetSurf.vMin,
              targetSurf.vMax,
              vecCalcConfig.fluxResolution,
              vecCalcConfig.flipOrientation,
            );
          }
        }
      }
    }

    return {
      diffProbe,
      criticalPoints,
      lineIntResult,
      surfIntResult,
      fluxResult,
      divergenceProbe,
    };
  }, [
    workspaceTab,
    plot3dItems,
    compiled3d,
    coordSystem3d,
    diffConfig,
    lineIntConfig,
    surfIntConfig,
    vecCalcConfig,
  ]);



  // Camera octant key flips only when crossing a domain-center plane so orbiting inside an octant is zero-rebuild
  const backWallOctantKey = useMemo(() => {
    if (!is3DViewport) return "-1,-1,1";
    const { eye } = getCameraBasis(camera3d);
    return selectBackWalls3D(effectiveBounds3d, eye).octantKey;
  }, [is3DViewport, camera3d, effectiveBounds3d]);

  // Build 3D GPU mesh payload (memoized separately from continuous camera angles so orbiting is instant!)
  const scene3dContent = useMemo<{
    sceneBase: Omit<Plot3DSceneData, "camera">;
    surfaces: PickableSurface[];
    curves: PickableCurve[];
    legend: {
      label: string;
      colormap: SurfaceColormap3D | null;
      reverse: boolean;
      min: number;
      max: number;
    } | null;
  } | null>(() => {
    if (!is3DViewport) return null;

    const opaqueParts: Float32Array[] = [];
    const transParts: Float32Array[] = [];
    const lineParts: Float32Array[] = [];
    const contourParts: Float32Array[] = [];
    const pickableSurfaces: PickableSurface[] = [];
    const pickableCurves: PickableCurve[] = [];
    const screenLabels: Plot3DSceneData["screenLabels"] = [];
    const screenMarkers: Plot3DSceneData["screenMarkers"] = [];
    let wireframeWeight = 0;
    let allTranslucentWireframe = true;
    let sawTranslucent = false;
    let legend: {
      label: string;
      colormap: SurfaceColormap3D | null;
      reverse: boolean;
      min: number;
      max: number;
    } | null = null;

    const effectiveCoordSys: CoordSystem3D =
      workspaceTab === "complex" ? "cartesian" : coordSystem3d;
    const effectiveBounds = effectiveBounds3d;

    // Synthesize a representative eye in the active octant so back-wall selection stays deterministic
    const [sx, sy, sz] = backWallOctantKey.split(",").map(Number);
    const cx = 0.5 * (effectiveBounds.xMin + effectiveBounds.xMax);
    const cy = 0.5 * (effectiveBounds.yMin + effectiveBounds.yMax);
    const cz = 0.5 * (effectiveBounds.zMin + effectiveBounds.zMax);
    const octantEye: Vec3 = {
      x: cx + (sx < 0 ? 10 : -10),
      y: cy + (sy < 0 ? 10 : -10),
      z: cz + (sz < 0 ? 10 : -10),
    };

    const axes = buildAxesAndGrid3D(
      effectiveBounds,
      effectiveCoordSys,
      axisLayout3d,
      angleUnit,
      palette,
      octantEye,
    );
    lineParts.push(axes.lines);
    screenLabels.push(...axes.labels);

    const pushSeg = (a: Vec3, b: Vec3, col: [number, number, number, number]) => {
      lineParts.push(
        new Float32Array([a.x, a.y, a.z, col[0], col[1], col[2], col[3], b.x, b.y, b.z, col[0], col[1], col[2], col[3]]),
      );
    };

    const pushArrow3d = (
      origin: Vec3,
      vec: Vec3,
      col: [number, number, number, number],
      headRatio = 0.22,
    ) => {
      const len = Math.hypot(vec.x, vec.y, vec.z);
      if (len < 1e-4) return;
      const tip = v3Add(origin, vec);
      pushSeg(origin, tip, col);
      const dir = v3Normalize(vec);
      const upRef = Math.abs(dir.z) < 0.85 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
      const side1 = v3Normalize({
        x: dir.y * upRef.z - dir.z * upRef.y,
        y: dir.z * upRef.x - dir.x * upRef.z,
        z: dir.x * upRef.y - dir.y * upRef.x,
      });
      const side2 = v3Normalize({
        x: dir.y * side1.z - dir.z * side1.y,
        y: dir.z * side1.x - dir.x * side1.z,
        z: dir.x * side1.y - dir.y * side1.x,
      });
      const headLen = len * headRatio;
      const base = v3Add(tip, v3Scale(dir, -headLen));
      const w = headLen * 0.42;
      pushSeg(tip, v3Add(base, v3Scale(side1, w)), col);
      pushSeg(tip, v3Add(base, v3Scale(side1, -w)), col);
      pushSeg(tip, v3Add(base, v3Scale(side2, w)), col);
      pushSeg(tip, v3Add(base, v3Scale(side2, -w)), col);
    };

    let complexSurfacePayload: Plot3DSceneData["complexSurface"] = undefined;

    if (workspaceTab === "complex" && complexDim === "3d") {
      if (activeCompiledComplex?.evaluator) {
        const cEval = activeCompiledComplex.evaluator;
        const built = buildComplex3DSurfaceGeometry(
          cEval,
          complexRenderConfig,
          complex3dConfig,
          effectiveBounds,
          octantEye,
          { strictClipZ: domainMode3d === "custom" },
        );
        if (built.opaque.length > 0) opaqueParts.push(built.opaque);
        if (built.translucent.length > 0) {
          transParts.push(built.translucent);
          sawTranslucent = true;
          if (complex3dConfig.renderStyle !== "wireframe") allTranslucentWireframe = false;
        }
        if (built.lines.length > 0) lineParts.push(built.lines);
        if (built.contourLines.length > 0) contourParts.push(built.contourLines);
        pickableSurfaces.push(built.pickable);
        if (complex3dConfig.renderStyle === "wireframe") wireframeWeight = 0.85;
        complexSurfacePayload = {
          exprKey: complexExpr,
          wgslExpr: activeCompiledComplex.wgslExpr,
          glslExpr: activeCompiledComplex.glslExpr,
          config: complexRenderConfig,
          knownNonHolomorphic: activeCompiledComplex.meta.usesNonHolomorphic,
          opacity:
            complex3dConfig.renderStyle === "wireframe"
              ? Math.min(0.28, complex3dConfig.opacity * 0.3)
              : complex3dConfig.opacity,
          clampCeiling: complex3dConfig.clampMax,
        };
        legend = {
          label:
            complex3dConfig.heightMode === "abs"
              ? "z = |f(z)|"
              : complex3dConfig.heightMode === "logAbs"
                ? "z = log|f(z)|"
                : complex3dConfig.heightMode === "re"
                  ? "z = Re(f(z))"
                  : "z = Im(f(z))",
          colormap: null,
          reverse: false,
          min: built.scalarMin,
          max: built.scalarMax,
        };

        const zSpan = Math.max(0.5, effectiveBounds.zMax - effectiveBounds.zMin);
        const xySpan = Math.max(
          0.5,
          Math.max(
            effectiveBounds.xMax - effectiveBounds.xMin,
            effectiveBounds.yMax - effectiveBounds.yMin,
          ),
        );
        const zBase = Math.max(effectiveBounds.zMin, Math.min(effectiveBounds.zMax, 0));
        const lift = Math.max(0.032, zSpan * 0.014);
        const strandOffset = Math.max(0.008, zSpan * 0.003);
        const strictClip = domainMode3d === "custom";
        const clampToBoxZ = (z: number) =>
          Math.max(effectiveBounds.zMin, Math.min(effectiveBounds.zMax, z));
        const inXY = (re: number, im: number) =>
          re >= effectiveBounds.xMin &&
          re <= effectiveBounds.xMax &&
          im >= effectiveBounds.yMin &&
          im <= effectiveBounds.yMax;
        const evalSurfaceZ = (re: number, im: number) => {
          const w = cEval({ re, im });
          const h = evaluateComplexHeight(
            w,
            complex3dConfig.heightMode,
            complex3dConfig.heightScale,
            complex3dConfig.clampMax,
          ).height;
          return strictClip ? clampToBoxZ(h) : h;
        };
        const pushContourSeg = (a: Vec3, b: Vec3, col: [number, number, number, number], thick = false) => {
          contourParts.push(
            new Float32Array([
              a.x, a.y, a.z, col[0], col[1], col[2], col[3],
              b.x, b.y, b.z, col[0], col[1], col[2], col[3],
            ]),
          );
          if (thick) {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const lenXY = Math.hypot(dx, dy);
            const nx = lenXY > 1e-4 ? (-dy / lenXY) * strandOffset : 0;
            const ny = lenXY > 1e-4 ? (dx / lenXY) * strandOffset : strandOffset;
            contourParts.push(
              new Float32Array([
                a.x, a.y, a.z + strandOffset, col[0], col[1], col[2], col[3],
                b.x, b.y, b.z + strandOffset, col[0], col[1], col[2], col[3],
                a.x + nx, a.y + ny, a.z, col[0], col[1], col[2], col[3],
                b.x + nx, b.y + ny, b.z, col[0], col[1], col[2], col[3],
                a.x - nx, a.y - ny, a.z, col[0], col[1], col[2], col[3],
                b.x - nx, b.y - ny, b.z, col[0], col[1], col[2], col[3],
              ]),
            );
          }
        };
        const pushContourArrow3d = (
          origin: Vec3,
          vec: Vec3,
          col: [number, number, number, number],
        ) => {
          const len = Math.hypot(vec.x, vec.y, vec.z);
          if (len < 1e-4) return;
          const dir = v3Normalize(vec);
          const arrowLen = Math.min(Math.max(len, xySpan * 0.045), xySpan * 0.09);
          const tip = v3Add(origin, v3Scale(dir, arrowLen * 0.5));
          const upRef = Math.abs(dir.z) < 0.85 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
          const side1 = v3Normalize({
            x: dir.y * upRef.z - dir.z * upRef.y,
            y: dir.z * upRef.x - dir.x * upRef.z,
            z: dir.x * upRef.y - dir.y * upRef.x,
          });
          const side2 = v3Normalize({
            x: dir.y * side1.z - dir.z * side1.y,
            y: dir.z * side1.x - dir.x * side1.z,
            z: dir.x * side1.y - dir.y * side1.x,
          });
          const headLen = arrowLen * 0.45;
          const base = v3Add(tip, v3Scale(dir, -headLen));
          const w = headLen * 0.48;
          pushContourSeg(tip, v3Add(base, v3Scale(side1, w)), col, true);
          pushContourSeg(tip, v3Add(base, v3Scale(side1, -w)), col, true);
          pushContourSeg(tip, v3Add(base, v3Scale(side2, w)), col, true);
          pushContourSeg(tip, v3Add(base, v3Scale(side2, -w)), col, true);
        };

        // 1. Complex feature markers (zeros, poles, critical points, singularities, branch points)
        for (const f of complexFeatures) {
          if (!inXY(f.z.re, f.z.im)) continue;
          const isSel = f.id === selectedFeatureId;
          let fill: [number, number, number, number] = [0.06, 0.73, 0.51, 1];
          let shape: 0 | 1 | 2 | 3 | 4 | 5 = 0;
          if (f.kind === "pole") {
            fill = [0.94, 0.27, 0.27, 1];
            shape = 5;
          } else if (f.kind === "critical") {
            fill = [0.96, 0.62, 0.05, 1];
            shape = 1;
          } else if (f.kind === "singularity") {
            fill = [0.66, 0.33, 0.97, 1];
            shape = 2;
          } else if (f.kind === "branch") {
            fill = [0.58, 0.64, 0.72, 1];
            shape = 4;
          }
          const zSurf = evalSurfaceZ(f.z.re, f.z.im);
          const dropCol: [number, number, number, number] = [fill[0], fill[1], fill[2], 0.55];
          if (Math.abs(zSurf - zBase) > 1e-3) {
            pushSeg({ x: f.z.re, y: f.z.im, z: zBase }, { x: f.z.re, y: f.z.im, z: zSurf }, dropCol);
            screenMarkers.push({
              world: { x: f.z.re, y: f.z.im, z: zBase },
              radius: isSel ? 4.0 : 2.9,
              fill: [fill[0], fill[1], fill[2], 0.45],
              stroke: [fill[0], fill[1], fill[2], 0.85],
              strokeWidth: 1.2,
              shape: 0,
            });
          }
          screenMarkers.push({
            world: { x: f.z.re, y: f.z.im, z: zSurf },
            radius: isSel ? 9.0 : 7.0,
            fill,
            stroke: isSel ? [1, 1, 1, 1] : [0.05, 0.06, 0.08, 0.94],
            strokeWidth: isSel ? 2.5 : 1.9,
            shape,
          });
          if (isSel) {
            screenLabels.push({
              world: { x: f.z.re, y: f.z.im, z: zSurf + lift * 2.5 },
              text: `${f.kind}${f.order ? `(m=${f.order})` : ""}: ${formatComplexRect(f.z, 2)}`,
              color: palette.labelText,
              bg: palette.labelBg,
              fontSizePx: 11,
            });
          }
        }

        // 2. Pinned inspection points
        for (const pin of complexPins) {
          if (!inXY(pin.z.re, pin.z.im)) continue;
          const zSurf = evalSurfaceZ(pin.z.re, pin.z.im);
          if (Math.abs(zSurf - zBase) > 1e-3) {
            pushSeg(
              { x: pin.z.re, y: pin.z.im, z: zBase },
              { x: pin.z.re, y: pin.z.im, z: zSurf },
              [0.26, 0.22, 0.79, 0.5],
            );
          }
          screenMarkers.push({
            world: { x: pin.z.re, y: pin.z.im, z: zSurf },
            radius: 5.8,
            fill: [0.98, 0.98, 0.99, 1],
            stroke: [0.26, 0.22, 0.79, 1],
            strokeWidth: 2.3,
            shape: 0,
          });
          screenLabels.push({
            world: { x: pin.z.re, y: pin.z.im, z: zSurf + lift * 2 },
            text: pin.label,
            color: palette.labelText,
            bg: palette.labelBg,
            fontSizePx: 10.5,
          });
        }

        // 3. Contour integration paths, drop-lines, 3D orientation arrows, handles & labels
        for (const c of complexContours) {
          if (!c.visible) continue;
          const isSel = c.id === selectedContourId;
          const col = hexToRgba(c.color, 1);
          const baseCol: [number, number, number, number] = [col[0], col[1], col[2], isSel ? 0.65 : 0.44];
          const dropCol: [number, number, number, number] = [col[0], col[1], col[2], isSel ? 0.46 : 0.28];
          const surfaceCol: [number, number, number, number] = [col[0], col[1], col[2], isSel ? 1 : 0.92];

          const pushSampledEdge = (a: Complex, b: Complex, addArrow: boolean) => {
            const len = Math.hypot(b.re - a.re, b.im - a.im);
            const steps = Math.max(8, Math.min(72, Math.ceil(len / (xySpan / 64))));
            let prevBase: Vec3 | null = null;
            let prevSurf: Vec3 | null = null;
            let midOrigin: Vec3 | null = null;
            let midVec: Vec3 | null = null;
            const midIdx = Math.floor(steps / 2);
            for (let k = 0; k <= steps; k++) {
              const t = k / steps;
              const re = a.re + (b.re - a.re) * t;
              const im = a.im + (b.im - a.im) * t;
              const pBase = { x: re, y: im, z: zBase };
              const zVal = evalSurfaceZ(re, im) + lift;
              const pSurf = { x: re, y: im, z: strictClip ? clampToBoxZ(zVal) : zVal };
              if (prevBase && prevSurf && (inXY(prevBase.x, prevBase.y) || inXY(re, im))) {
                pushSeg(prevBase, pBase, baseCol);
                pushContourSeg(prevSurf, pSurf, surfaceCol, isSel);
                if (addArrow && k === midIdx + 1 && inXY(re, im)) {
                  midOrigin = prevSurf;
                  midVec = {
                    x: pSurf.x - prevSurf.x,
                    y: pSurf.y - prevSurf.y,
                    z: pSurf.z - prevSurf.z,
                  };
                }
              }
              prevBase = pBase;
              prevSurf = pSurf;
            }
            if (midOrigin && midVec) pushContourArrow3d(midOrigin, midVec, surfaceCol);
          };

          let labelAnchor: Vec3 | null = null;
          if (c.kind === "circle") {
            const segs = 96;
            const sign = c.orientation === "cw" ? -1 : 1;
            const arrowSteps = new Set([12, 36, 60, 84]);
            const dropSteps = new Set([0, 12, 24, 36, 48, 60, 72, 84]);
            let prevBase: Vec3 | null = null;
            let prevSurf: Vec3 | null = null;
            for (let k = 0; k <= segs; k++) {
              const ang = sign * ((k / segs) * Math.PI * 2);
              const re = c.center.re + Math.cos(ang) * c.radius;
              const im = c.center.im + Math.sin(ang) * c.radius;
              const pBase = { x: re, y: im, z: zBase };
              const zVal = evalSurfaceZ(re, im) + lift;
              const pSurf = { x: re, y: im, z: strictClip ? clampToBoxZ(zVal) : zVal };
              if (prevBase && prevSurf && (inXY(prevBase.x, prevBase.y) || inXY(re, im))) {
                pushSeg(prevBase, pBase, baseCol);
                pushContourSeg(prevSurf, pSurf, surfaceCol, isSel);
                if (arrowSteps.has(k) && inXY(re, im)) {
                  pushContourArrow3d(prevSurf, {
                    x: pSurf.x - prevSurf.x,
                    y: pSurf.y - prevSurf.y,
                    z: pSurf.z - prevSurf.z,
                  }, surfaceCol);
                }
              }
              if (dropSteps.has(k) && k < segs && inXY(re, im) && Math.abs(pSurf.z - zBase) > 1e-3) {
                pushSeg(pBase, pSurf, dropCol);
              }
              prevBase = pBase;
              prevSurf = pSurf;
            }
            if (inXY(c.center.re, c.center.im)) {
              const czVal = evalSurfaceZ(c.center.re, c.center.im) + lift;
              const czSurf = strictClip ? clampToBoxZ(czVal) : czVal;
              screenMarkers.push({
                world: { x: c.center.re, y: c.center.im, z: czSurf },
                radius: isSel ? 5.2 : 4.0,
                fill: [1, 1, 1, 0.92],
                stroke: col,
                strokeWidth: 2.0,
                shape: 0,
              });
              labelAnchor = { x: c.center.re, y: c.center.im, z: czSurf + lift * 2.5 };
            }
            const handleRe = c.center.re + c.radius;
            const handleIm = c.center.im;
            if (inXY(handleRe, handleIm)) {
              const hzVal = evalSurfaceZ(handleRe, handleIm) + lift;
              screenMarkers.push({
                world: { x: handleRe, y: handleIm, z: strictClip ? clampToBoxZ(hzVal) : hzVal },
                radius: isSel ? 5.6 : 4.2,
                fill: col,
                stroke: [1, 1, 1, 0.95],
                strokeWidth: 1.8,
                shape: 0,
              });
            }
          } else if (c.vertices.length >= 2) {
            const verts = c.vertices;
            const closed = c.kind === "polygon";
            const edgeCount = closed ? verts.length : verts.length - 1;
            let sumRe = 0;
            let sumIm = 0;
            for (let i = 0; i < edgeCount; i++) {
              pushSampledEdge(verts[i], verts[(i + 1) % verts.length], true);
            }
            for (const v of verts) {
              sumRe += v.re;
              sumIm += v.im;
              if (!inXY(v.re, v.im)) continue;
              const vzVal = evalSurfaceZ(v.re, v.im) + lift;
              const vzSurf = strictClip ? clampToBoxZ(vzVal) : vzVal;
              if (Math.abs(vzSurf - zBase) > 1e-3) {
                pushSeg({ x: v.re, y: v.im, z: zBase }, { x: v.re, y: v.im, z: vzSurf }, dropCol);
              }
              screenMarkers.push({
                world: { x: v.re, y: v.im, z: vzSurf },
                radius: isSel ? 5.6 : 4.2,
                fill: col,
                stroke: isSel ? [1, 1, 1, 1] : [0.06, 0.07, 0.09, 0.88],
                strokeWidth: isSel ? 2.1 : 1.5,
                shape: 4,
              });
            }
            const cRe = sumRe / verts.length;
            const cIm = sumIm / verts.length;
            if (inXY(cRe, cIm)) {
              labelAnchor = {
                x: cRe,
                y: cIm,
                z: evalSurfaceZ(cRe, cIm) + lift * 3.5,
              };
            }
          }

          if (labelAnchor) {
            const res = contourResults.get(c.id);
            const sym = c.kind === "polyline" ? "∫" : "∮";
            const text =
              isSel && res?.valid && res.value
                ? `${c.name}: ${sym} f(z)dz = ${formatComplexRect(res.value, 2)}`
                : c.name;
            screenLabels.push({
              world: labelAnchor,
              text,
              color: palette.labelText,
              bg: palette.labelBg,
              fontSizePx: isSel ? 11 : 10,
            });
          }
        }

        // 4. Live 3D draft contour preview while drafting polyline/polygon/circle
        if (contourDraftCircleCenter && inXY(contourDraftCircleCenter.re, contourDraftCircleCenter.im)) {
          const cz = evalSurfaceZ(contourDraftCircleCenter.re, contourDraftCircleCenter.im) + lift;
          screenMarkers.push({
            world: { x: contourDraftCircleCenter.re, y: contourDraftCircleCenter.im, z: cz },
            radius: 5.5,
            fill: [1, 1, 1, 0.95],
            stroke: [0.26, 0.22, 0.79, 1],
            strokeWidth: 2.0,
            shape: 0,
          });
        }
        if (contourDraftVertices.length > 0) {
          const draftCol: [number, number, number, number] = [0.26, 0.22, 0.79, 0.95];
          for (let i = 0; i < contourDraftVertices.length; i++) {
            const v = contourDraftVertices[i];
            if (inXY(v.re, v.im)) {
              const vz = evalSurfaceZ(v.re, v.im) + lift;
              screenMarkers.push({
                world: { x: v.re, y: v.im, z: vz },
                radius: 4.8,
                fill: draftCol,
                stroke: [1, 1, 1, 0.95],
                strokeWidth: 1.6,
                shape: 4,
              });
            }
            if (i > 0) {
              const a = contourDraftVertices[i - 1];
              const pA = { x: a.re, y: a.im, z: evalSurfaceZ(a.re, a.im) + lift };
              const pB = { x: v.re, y: v.im, z: evalSurfaceZ(v.re, v.im) + lift };
              pushContourSeg(pA, pB, draftCol, true);
            }
          }
        }
      }
    } else {
      // Optional divergence field function for surface coloring
      let divFieldFn: ((x: number, y: number, z: number) => number) | null = null;
      if (vecCalcConfig.enabled && vecCalcConfig.showDivergenceOnSurface) {
        const vfList = plot3dItems.filter(
          (it): it is VectorField3DItem => it.kind === "quiver",
        );
        const tf = vfList.find((f) => f.id === vecCalcConfig.targetFieldId) ?? vfList[0];
        const vf = tf ? compiled3d.fieldEvals.get(tf.id) : null;
        if (vf) {
          divFieldFn = (x, y, z) =>
            evaluateDivergence3D(vf.p, vf.q, vf.r, x, y, z).value ?? 0;
        }
      }

      for (const item of plot3dItems) {
        if (!item.visible) continue;
        if (item.kind === "surface") {
          const ev = compiled3d.surfaceEvals.get(item.id);
          if (!ev) continue;
          const useDiv =
            divFieldFn &&
            (vecCalcConfig.targetSurfaceId === item.id ||
              (!vecCalcConfig.targetSurfaceId && item === plot3dItems[0]));
          const built = buildExplicitSurfaceGeometry(
            item,
            ev,
            coordSystem3d,
            effectiveBounds,
            useDiv ? divFieldFn : null,
            {
              syncToDomain: coordSystem3d === "cartesian",
              strictClipZ: domainMode3d === "custom",
              eye: octantEye,
            },
          );
          if (built.opaque.length > 0) opaqueParts.push(built.opaque);
          if (built.translucent.length > 0) {
            transParts.push(built.translucent);
            sawTranslucent = true;
            if (item.renderStyle !== "wireframe") allTranslucentWireframe = false;
          }
          if (built.lines.length > 0) lineParts.push(built.lines);
          if (built.contourLines.length > 0) contourParts.push(built.contourLines);
          pickableSurfaces.push(built.pickable);
          if (item.renderStyle === "wireframe") wireframeWeight = Math.max(wireframeWeight, 0.9);
          if (!legend && item.renderStyle === "colormap") {
            legend = {
              label: useDiv ? "∇·F" : item.name,
              colormap: useDiv ? "coolwarm" : item.colormap,
              reverse: useDiv ? false : Boolean(item.reverseColormap),
              min: built.scalarMin,
              max: built.scalarMax,
            };
          }
        } else if (item.kind === "parametricSurface") {
          const ev = compiled3d.paramSurfEvals.get(item.id);
          if (!ev) continue;
          const useDiv = divFieldFn && vecCalcConfig.targetSurfaceId === item.id;
          const built = buildParametricSurfaceGeometry(
            item,
            ev.f1,
            ev.f2,
            ev.f3,
            coordSystem3d,
            effectiveBounds,
            useDiv ? divFieldFn : null,
            octantEye,
          );
          if (built.opaque.length > 0) opaqueParts.push(built.opaque);
          if (built.translucent.length > 0) {
            transParts.push(built.translucent);
            sawTranslucent = true;
            if (item.renderStyle !== "wireframe") allTranslucentWireframe = false;
          }
          if (built.lines.length > 0) lineParts.push(built.lines);
          if (built.contourLines.length > 0) contourParts.push(built.contourLines);
          pickableSurfaces.push(built.pickable);
          if (item.renderStyle === "wireframe") wireframeWeight = Math.max(wireframeWeight, 0.9);
          if (!legend && item.renderStyle === "colormap") {
            legend = {
              label: item.name,
              colormap: useDiv ? "coolwarm" : item.colormap,
              reverse: useDiv ? false : Boolean(item.reverseColormap),
              min: built.scalarMin,
              max: built.scalarMax,
            };
          }
        } else if (item.kind === "curve") {
          const ev = compiled3d.curveEvals.get(item.id);
          if (!ev) continue;
          const built = buildParametricCurveGeometry(item, ev.f1, ev.f2, ev.f3, coordSystem3d);
          lineParts.push(built.lines);
          pickableCurves.push(built.pickable);
        } else if (item.kind === "quiver") {
          const ev = compiled3d.fieldEvals.get(item.id);
          if (!ev) continue;
          lineParts.push(buildQuiver3DGeometry(item, ev.p, ev.q, ev.r, effectiveBounds));
        }
      }

      // Differential calculus overlays
      if (diffConfig.enabled && calc3d.diffProbe?.valid && calc3d.diffProbe.world) {
        const p = calc3d.diffProbe.world;
        screenMarkers.push({
          world: p,
          radius: 6,
          fill: [0.95, 0.35, 0.16, 1],
          stroke: [1, 1, 1, 0.95],
          strokeWidth: 2,
          shape: 0,
        });
        if (diffConfig.showGradient && calc3d.diffProbe.gradient) {
          const g = calc3d.diffProbe.gradient;
          const gLen = Math.min(2.2, Math.max(0.25, g.norm));
          const scale = g.norm > 1e-6 ? gLen / g.norm : 0;
          pushArrow3d(
            p,
            { x: g.gx * scale, y: g.gy * scale, z: 0 },
            [0.95, 0.25, 0.15, 0.98],
          );
        }
        if (diffConfig.showDirectional && calc3d.diffProbe.directionalDerivative !== null) {
          const d = calc3d.diffProbe.unitDir;
          pushArrow3d(
            p,
            { x: d.ux * 1.15, y: d.uy * 1.15, z: calc3d.diffProbe.directionalDerivative * 0.45 },
            [0.08, 0.72, 0.45, 0.98],
          );
        }
        if (diffConfig.showTangentPlane && calc3d.diffProbe.gradient) {
          const g = calc3d.diffProbe.gradient;
          const s = 0.95;
          const c0 = { x: p.x - s, y: p.y - s, z: p.z - g.gx * s - g.gy * s };
          const c1 = { x: p.x + s, y: p.y - s, z: p.z + g.gx * s - g.gy * s };
          const c2 = { x: p.x + s, y: p.y + s, z: p.z + g.gx * s + g.gy * s };
          const c3 = { x: p.x - s, y: p.y + s, z: p.z - g.gx * s + g.gy * s };
          const tCol: [number, number, number, number] = [0.95, 0.45, 0.12, 0.85];
          pushSeg(c0, c1, tCol);
          pushSeg(c1, c2, tCol);
          pushSeg(c2, c3, tCol);
          pushSeg(c3, c0, tCol);
        }
      }

      if (diffConfig.enabled && diffConfig.detectCriticalPoints) {
        for (const cp of calc3d.criticalPoints) {
          const fill: [number, number, number, number] =
            cp.kind === "max"
              ? [0.06, 0.72, 0.45, 1]
              : cp.kind === "min"
                ? [0.15, 0.52, 0.95, 1]
                : cp.kind === "saddle"
                  ? [0.95, 0.62, 0.12, 1]
                  : [0.6, 0.6, 0.65, 1];
          screenMarkers.push({
            world: { x: cp.x, y: cp.y, z: cp.z },
            radius: 5.5,
            fill,
            stroke: [1, 1, 1, 0.95],
            strokeWidth: 1.5,
            shape: cp.kind === "max" ? 2 : cp.kind === "min" ? 3 : 1,
          });
        }
      }

      // Line integral path overlay
      if (lineIntConfig.enabled) {
        const pathCol: [number, number, number, number] = [0.92, 0.22, 0.58, 0.98];
        if (lineIntConfig.mode === "polyline") {
          for (let i = 0; i < lineIntConfig.vertices.length - 1; i++) {
            pushSeg(lineIntConfig.vertices[i], lineIntConfig.vertices[i + 1], pathCol);
          }
          lineIntConfig.vertices.forEach((v, idx) => {
            screenMarkers.push({
              world: v,
              radius: 5.5,
              fill: pathCol,
              stroke: [1, 1, 1, 0.95],
              strokeWidth: 1.5,
              shape: 0,
            });
            screenLabels.push({
              text: `P${idx + 1}`,
              world: { x: v.x, y: v.y, z: v.z + 0.18 },
              color: palette.labelText,
              bg: palette.labelBg,
              fontSizePx: 10,
            });
          });
        } else {
          const cx = compileParametricCurveComponent(lineIntConfig.xExpr);
          const cy = compileParametricCurveComponent(lineIntConfig.yExpr);
          const cz = compileParametricCurveComponent(lineIntConfig.zExpr);
          if (cx.fn && cy.fn && cz.fn) {
            const N = 80;
            let prev: Vec3 | null = null;
            for (let i = 0; i <= N; i++) {
              const t = lineIntConfig.tMin + (i / N) * (lineIntConfig.tMax - lineIntConfig.tMin);
              const pt = { x: cx.fn(t), y: cy.fn(t), z: cz.fn(t) };
              if (prev && Number.isFinite(pt.x) && Number.isFinite(pt.y) && Number.isFinite(pt.z)) {
                pushSeg(prev, pt, pathCol);
              }
              prev = pt;
            }
          }
        }
      }

      // Surface integral region boundary overlay
      if (surfIntConfig.enabled && surfIntConfig.showRegionOverlay) {
        const allSurfs = plot3dItems.filter(
          (it): it is ExplicitSurface3DItem | ParametricSurface3DItem =>
            it.kind === "surface" || it.kind === "parametricSurface",
        );
        const target =
          allSurfs.find((s) => s.id === surfIntConfig.targetSurfaceId) ?? allSurfs[0];
        if (target) {
          let evalPt: ((u: number, v: number) => Vec3) | null = null;
          if (target.kind === "surface") {
            const ev = compiled3d.surfaceEvals.get(target.id);
            if (ev) {
              evalPt = (u, v) => {
                const val = ev(u, v);
                if (coordSystem3d === "cylindrical") {
                  return target.cylindricalSolveFor === "r"
                    ? fromNativeCoords3D(val, u, v, "cylindrical")
                    : fromNativeCoords3D(u, v, val, "cylindrical");
                }
                if (coordSystem3d === "spherical") {
                  return fromNativeCoords3D(val, u, v, "spherical");
                }
                return { x: u, y: v, z: val + 0.03 };
              };
            }
          } else {
            const ev = compiled3d.paramSurfEvals.get(target.id);
            if (ev) {
              evalPt = (u, v) =>
                fromNativeCoords3D(ev.f1(u, v), ev.f2(u, v), ev.f3(u, v), coordSystem3d);
            }
          }
          if (evalPt) {
            const regCol: [number, number, number, number] = [0.06, 0.72, 0.65, 0.96];
            const steps = 28;
            const { uMin, uMax, vMin, vMax } = surfIntConfig;
            for (let i = 0; i < steps; i++) {
              const t0 = i / steps;
              const t1 = (i + 1) / steps;
              const u0 = uMin + t0 * (uMax - uMin);
              const u1 = uMin + t1 * (uMax - uMin);
              const v0 = vMin + t0 * (vMax - vMin);
              const v1 = vMin + t1 * (vMax - vMin);
              pushSeg(evalPt(u0, vMin), evalPt(u1, vMin), regCol);
              pushSeg(evalPt(u0, vMax), evalPt(u1, vMax), regCol);
              pushSeg(evalPt(uMin, v0), evalPt(uMin, v1), regCol);
              pushSeg(evalPt(uMax, v0), evalPt(uMax, v1), regCol);
            }
          }
        }
      }

      // Surface normal arrows for vector calculus flux visualization
      if (vecCalcConfig.enabled && vecCalcConfig.showNormals) {
        const allSurfs = plot3dItems.filter(
          (it): it is ExplicitSurface3DItem | ParametricSurface3DItem =>
            it.kind === "surface" || it.kind === "parametricSurface",
        );
        const target =
          allSurfs.find((s) => s.id === vecCalcConfig.targetSurfaceId) ?? allSurfs[0];
        if (target) {
          let evalPt: ((u: number, v: number) => Vec3) | null = null;
          if (target.kind === "surface") {
            const ev = compiled3d.surfaceEvals.get(target.id);
            if (ev) {
              evalPt = (u, v) => {
                const val = ev(u, v);
                if (coordSystem3d === "cylindrical") {
                  return target.cylindricalSolveFor === "r"
                    ? fromNativeCoords3D(val, u, v, "cylindrical")
                    : fromNativeCoords3D(u, v, val, "cylindrical");
                }
                if (coordSystem3d === "spherical") {
                  return fromNativeCoords3D(val, u, v, "spherical");
                }
                return { x: u, y: v, z: val };
              };
            }
          } else {
            const ev = compiled3d.paramSurfEvals.get(target.id);
            if (ev) {
              evalPt = (u, v) =>
                fromNativeCoords3D(ev.f1(u, v), ev.f2(u, v), ev.f3(u, v), coordSystem3d);
            }
          }
          if (evalPt) {
            const nDen = Math.max(2, vecCalcConfig.normalDensity);
            const eps = 1e-3;
            const flip = vecCalcConfig.flipOrientation ? -1 : 1;
            const nCol: [number, number, number, number] = vecCalcConfig.flipOrientation
              ? [0.92, 0.36, 0.18, 0.9]
              : [0.14, 0.56, 0.95, 0.9];
            for (let iv = 1; iv < nDen; iv++) {
              const v = target.vMin + (iv / nDen) * (target.vMax - target.vMin);
              for (let iu = 1; iu < nDen; iu++) {
                const u = target.uMin + (iu / nDen) * (target.uMax - target.uMin);
                const p = evalPt(u, v);
                const pU = evalPt(u + eps, v);
                const pV = evalPt(u, v + eps);
                if (
                  !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z) ||
                  !Number.isFinite(pU.z) || !Number.isFinite(pV.z)
                ) {
                  continue;
                }
                const du = { x: pU.x - p.x, y: pU.y - p.y, z: pU.z - p.z };
                const dv = { x: pV.x - p.x, y: pV.y - p.y, z: pV.z - p.z };
                const n = v3Normalize({
                  x: du.y * dv.z - du.z * dv.y,
                  y: du.z * dv.x - du.x * dv.z,
                  z: du.x * dv.y - du.y * dv.x,
                });
                pushArrow3d(p, v3Scale(n, 0.55 * flip), nCol, 0.28);
              }
            }
          }
        }
      }
    }

    // Pinned 3D points
    for (const pin of pins3d) {
      screenMarkers.push({
        world: pin.world,
        radius: 6,
        fill: [0.15, 0.39, 0.92, 1],
        stroke: [1, 1, 1, 0.95],
        strokeWidth: 2,
        shape: 0,
      });
      screenLabels.push({
        text: pin.label,
        world: { x: pin.world.x, y: pin.world.y, z: pin.world.z + 0.22 },
        color: palette.labelText,
        bg: palette.labelBg,
        fontSizePx: 11,
      });
    }

    meshRev3dRef.current += 1
    return {
      sceneBase: {
        bounds: effectiveBounds,
        coordSystem: effectiveCoordSys,
        angleUnit,
        axisLayout: axisLayout3d,
        theme: palette,
        meshes: {
          opaqueVertices: concatFloat32(opaqueParts),
          translucentVertices: concatFloat32(transParts),
          lineVertices: concatFloat32(lineParts),
          contourLineVertices: concatFloat32(contourParts),
          meshRevision: meshRev3dRef.current,
          useTranslucentDepthPrepass: sawTranslucent && !allTranslucentWireframe,
          wireframeMask: wireframeWeight > 0 ? 1 : 0,
        },
        screenLabels,
        screenMarkers,
        wireframeWeight,
        complexSurface: complexSurfacePayload,
      },
      surfaces: pickableSurfaces,
      curves: pickableCurves,
      legend,
    };
  }, [
    is3DViewport,
    workspaceTab,
    complexDim,
    complexExpr,
    activeCompiledComplex,
    complexRenderConfig,
    complex3dConfig,
    complexFeatures,
    selectedFeatureId,
    complexPins,
    complexContours,
    contourDraftVertices,
    contourDraftCircleCenter,
    selectedContourId,
    contourResults,
    plot3dItems,
    compiled3d,
    coordSystem3d,
    domainMode3d,
    effectiveBounds3d,
    backWallOctantKey,
    axisLayout3d,
    angleUnit,
    palette,
    diffConfig,
    calc3d.diffProbe,
    calc3d.criticalPoints,
    lineIntConfig,
    surfIntConfig,
    vecCalcConfig,
    pins3d,
  ]);

  // Keep pickable cache updated & push 3D scene to shared GPU backend on camera changes
  useEffect(() => {
    if (!is3DViewport || !scene3dContent) return;
    scene3dPickRef.current = {
      surfaces: scene3dContent.surfaces,
      curves: scene3dContent.curves,
    };
    const plot = plotRef.current;
    if (!plot) return;

    const markers = hoverHit3d
      ? [
          ...scene3dContent.sceneBase.screenMarkers,
          {
            world: hoverHit3d.world,
            radius: 5.5,
            fill: [1, 0.72, 0.14, 1] as [number, number, number, number],
            stroke: [0.08, 0.08, 0.1, 0.95] as [number, number, number, number],
            strokeWidth: 1.5,
            shape: 0 as const,
          },
        ]
      : scene3dContent.sceneBase.screenMarkers;

    plot.render3DScene({
      ...scene3dContent.sceneBase,
      camera: camera3d,
      screenMarkers: markers,
    });
  }, [is3DViewport, scene3dContent, camera3d, hoverHit3d]);

  // Pointer hit-testing for existing draggable handles (works in ANY mode)
  const hitTestHandle = useCallback(
    (sx: number, sy: number): DragState | null => {
      const hitRadius = 13;
      let bestDist = hitRadius;
      let best: DragState | null = null;

      if (coordSystem === "complex") {
        // Check pinned inspection points first
        for (const pin of complexPins) {
          const p = worldToScreen(pin.z.re, pin.z.im, transform);
          const d = Math.hypot(p.x - sx, p.y - sy);
          if (d < bestDist) {
            bestDist = d;
            best = { kind: "complexPin", pointerId: -1, pinId: pin.id };
          }
        }
        if (best) return best;

        // Check contour handles/bodies (always draggable in Contour Edit mode, or when clicking handle directly)
        const cHit = hitTestContour(complexContours, sx, sy, transform, 14);
        if (cHit && (mode === "contour" || cHit.kind !== "body")) {
          if (cHit.kind === "vertex") {
            return {
              kind: "complexVertex",
              pointerId: -1,
              contourId: cHit.contourId,
              index: cHit.index,
            };
          }
          if (cHit.kind === "center") {
            return {
              kind: "complexCenter",
              pointerId: -1,
              contourId: cHit.contourId,
            };
          }
          if (cHit.kind === "radius") {
            return {
              kind: "complexRadius",
              pointerId: -1,
              contourId: cHit.contourId,
            };
          }
          if (cHit.kind === "body" && mode === "contour" && contourTool === "select") {
            const w = screenToWorld(sx, sy, transform);
            return {
              kind: "complexBody",
              pointerId: -1,
              contourId: cHit.contourId,
              lastWorld: { re: w.x, im: w.y },
            };
          }
        }
        return null;
      }

      if (coordSystem === "polar") {
        for (const tan of polarTangents) {
          if (!tan.enabled) continue;
          const fnItem = polarFunctions.find((f) => f.id === tan.functionId);
          const c = compiled.polarMap.get(tan.functionId);
          if (!fnItem || !fnItem.visible || !c?.evaluator) continue;
          const r = c.evaluator(toRadians(tan.theta, angleUnit));
          if (!Number.isFinite(r)) continue;
          const pt = polarToCartesian(r, tan.theta, angleUnit);
          const p = worldToScreen(pt.x, pt.y, transform);
          const d = Math.hypot(p.x - sx, p.y - sy);
          if (d < bestDist) {
            bestDist = d;
            best = {
              kind: "polarTangent",
              pointerId: -1,
              tangentId: tan.id,
              functionId: tan.functionId,
              lastAngle: tan.theta,
            };
          }
        }

        for (const item of polarIntegrals) {
          if (!item.enabled) continue;
          const fnItem = polarFunctions.find((f) => f.id === item.functionId);
          const c = compiled.polarMap.get(item.functionId);
          if (!fnItem || !fnItem.visible || !c?.evaluator) continue;
          for (const end of ["a", "b"] as const) {
            const angle = item[end];
            const r = c.evaluator(toRadians(angle, angleUnit));
            if (!Number.isFinite(r)) continue;
            const pt = polarToCartesian(r, angle, angleUnit);
            const p = worldToScreen(pt.x, pt.y, transform);
            const d = Math.hypot(p.x - sx, p.y - sy);
            if (d < bestDist) {
              bestDist = d;
              best = {
                kind: "polarIntegral",
                pointerId: -1,
                integralId: item.id,
                functionId: item.functionId,
                end,
                lastAngle: angle,
              };
            }
          }
        }
        return best;
      }

      for (const tan of tangents) {
        if (!tan.enabled) continue;
        const fnItem = realFunctions.find((f) => f.id === tan.functionId);
        const c = compiled.realMap.get(tan.functionId);
        if (!fnItem || !fnItem.visible || !c?.evaluator) continue;
        const y = c.evaluator(tan.x);
        if (!Number.isFinite(y)) continue;
        const p = worldToScreen(tan.x, y, transform);
        const d = Math.hypot(p.x - sx, p.y - sy);
        if (d < bestDist) {
          bestDist = d;
          best = {
            kind: "tangent",
            pointerId: -1,
            tangentId: tan.id,
            functionId: tan.functionId,
          };
        }
      }

      for (const item of integrals) {
        if (!item.enabled) continue;
        const fnItem = realFunctions.find((f) => f.id === item.functionId);
        const c = compiled.realMap.get(item.functionId);
        if (!fnItem || !fnItem.visible || !c?.evaluator) continue;

        for (const end of ["a", "b"] as const) {
          const xVal = item[end];
          const yVal = c.evaluator(xVal);
          if (!Number.isFinite(yVal)) continue;
          const p = worldToScreen(xVal, yVal, transform);
          const d = Math.hypot(p.x - sx, p.y - sy);
          if (d < bestDist) {
            bestDist = d;
            best = {
              kind: "integral",
              pointerId: -1,
              integralId: item.id,
              functionId: item.functionId,
              end,
            };
          }
        }
      }

      return best;
    },
    [
      coordSystem,
      angleUnit,
      tangents,
      integrals,
      realFunctions,
      compiled.realMap,
      polarTangents,
      polarIntegrals,
      polarFunctions,
      compiled.polarMap,
      transform,
      complexPins,
      complexContours,
      mode,
      contourTool,
    ],
  );

  const getLocalPos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pos = getLocalPos(e);
    pointerDownPosRef.current = pos;
    setPointerScreen(pos);

    if (is3DViewport) {
      e.currentTarget.setPointerCapture(e.pointerId);
      // Right-click or Shift+drag always pans camera
      if (e.button === 2 || e.shiftKey) {
        drag3dRef.current = {
          kind: "pan",
          pointerId: e.pointerId,
          lastX: pos.x,
          lastY: pos.y,
        };
        return;
      }
      if (e.button !== 0 && e.pointerType === "mouse") return;

      if (workspaceTab === "3d" && mode3d === "edit") {
        const { viewProj } = getViewProjectionMatrix(
          camera3d,
          canvasSize.width,
          canvasSize.height,
          false,
        );
        // Check line-integral vertex handles first
        if (lineIntConfig.enabled && lineIntConfig.mode === "polyline") {
          for (let i = 0; i < lineIntConfig.vertices.length; i++) {
            const v = lineIntConfig.vertices[i];
            const sc = projectWorldToScreen(v, viewProj, canvasSize.width, canvasSize.height);
            if (sc && Math.hypot(sc.x - pos.x, sc.y - pos.y) < 15) {
              drag3dRef.current = {
                kind: "editVertex",
                pointerId: e.pointerId,
                index: i,
                zPlane: v.z,
              };
              return;
            }
          }
        }
        // Check differential probe handle
        if (diffConfig.enabled && calc3d.diffProbe?.world) {
          const p = calc3d.diffProbe.world;
          const sc = projectWorldToScreen(p, viewProj, canvasSize.width, canvasSize.height);
          if (sc && Math.hypot(sc.x - pos.x, sc.y - pos.y) < 15) {
            drag3dRef.current = {
              kind: "editDiffProbe",
              pointerId: e.pointerId,
              zPlane: p.z,
            };
            return;
          }
        }
      }

      if (workspaceTab === "complex" && complexDim === "3d" && mode3d === "edit" && contourTool === "select") {
        const { viewProj } = getViewProjectionMatrix(
          camera3d,
          canvasSize.width,
          canvasSize.height,
          false,
          effectiveBounds3d,
        );
        const cEval = activeCompiledComplex?.evaluator;
        const zSpan = Math.max(0.5, effectiveBounds3d.zMax - effectiveBounds3d.zMin);
        const lift = Math.max(0.032, zSpan * 0.014);
        const strictClip = domainMode3d === "custom";
        const evalZ = (re: number, im: number) => {
          if (!cEval) return 0;
          const h = evaluateComplexHeight(
            cEval({ re, im }),
            complex3dConfig.heightMode,
            complex3dConfig.heightScale,
            complex3dConfig.clampMax,
          ).height;
          const zv = h + lift;
          return strictClip
            ? Math.max(effectiveBounds3d.zMin, Math.min(effectiveBounds3d.zMax, zv))
            : zv;
        };
        for (const c of complexContours) {
          if (!c.visible) continue;
          if (c.kind === "circle") {
            const hRe = c.center.re + c.radius;
            const hIm = c.center.im;
            const hz = evalZ(hRe, hIm);
            const hSc = projectWorldToScreen({ x: hRe, y: hIm, z: hz }, viewProj, canvasSize.width, canvasSize.height);
            if (hSc && Math.hypot(hSc.x - pos.x, hSc.y - pos.y) < 15) {
              setSelectedContourId(c.id);
              drag3dRef.current = { kind: "complexContourRadius", pointerId: e.pointerId, contourId: c.id, zPlane: hz };
              return;
            }
            const cz = evalZ(c.center.re, c.center.im);
            const cSc = projectWorldToScreen({ x: c.center.re, y: c.center.im, z: cz }, viewProj, canvasSize.width, canvasSize.height);
            if (cSc && Math.hypot(cSc.x - pos.x, cSc.y - pos.y) < 15) {
              setSelectedContourId(c.id);
              drag3dRef.current = { kind: "complexContourCenter", pointerId: e.pointerId, contourId: c.id, zPlane: cz };
              return;
            }
          } else {
            for (let i = 0; i < c.vertices.length; i++) {
              const v = c.vertices[i];
              const vz = evalZ(v.re, v.im);
              const sc = projectWorldToScreen({ x: v.re, y: v.im, z: vz }, viewProj, canvasSize.width, canvasSize.height);
              if (sc && Math.hypot(sc.x - pos.x, sc.y - pos.y) < 15) {
                setSelectedContourId(c.id);
                drag3dRef.current = { kind: "complexContourVertex", pointerId: e.pointerId, contourId: c.id, index: i, zPlane: vz };
                return;
              }
            }
          }
        }
      }

      drag3dRef.current = {
        kind: "orbit",
        pointerId: e.pointerId,
        lastX: pos.x,
        lastY: pos.y,
        startX: pos.x,
        startY: pos.y,
        allowClickPin: true,
      };
      return;
    }

    if (e.button !== 0 && e.pointerType === "mouse") return;

    // 0. Contour Edit modifier shortcuts: Alt+click deletes clicked vertex, Ctrl+click inserts vertex on clicked edge
    if (
      coordSystem === "complex" &&
      mode === "contour" &&
      contourDraftVertices.length === 0 &&
      !contourDraftCircleCenter
    ) {
      if (e.altKey && !e.ctrlKey) {
        const cHit = hitTestContour(complexContours, pos.x, pos.y, transform, 14);
        if (cHit && cHit.kind === "vertex") {
          e.preventDefault();
          setSelectedContourId(cHit.contourId);
          setComplexContours((prev) =>
            prev.map((c) =>
              c.id === cHit.contourId ? removeContourVertex(c, cHit.index) : c,
            ),
          );
          pointerDownPosRef.current = null;
          return;
        }
      } else if (e.ctrlKey && !e.altKey) {
        const insertion = findContourEdgeInsertion(
          complexContours,
          pos.x,
          pos.y,
          transform,
          selectedContourId,
          14,
        );
        if (insertion) {
          e.preventDefault();
          setSelectedContourId(insertion.contourId);
          setComplexContours((prev) =>
            prev.map((c) =>
              c.id === insertion.contourId
                ? insertContourVertex(c, insertion.insertIndex, insertion.point)
                : c,
            ),
          );
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            kind: "complexVertex",
            pointerId: e.pointerId,
            contourId: insertion.contourId,
            index: insertion.insertIndex,
          };
          return;
        }
      }
    }

    // 1. Always allow directly dragging existing tangent/integral/pin/contour handles
    const handleHit = hitTestHandle(pos.x, pos.y);
    if (handleHit) {
      if (
        handleHit.kind === "complexVertex" ||
        handleHit.kind === "complexCenter" ||
        handleHit.kind === "complexRadius" ||
        handleHit.kind === "complexBody"
      ) {
        setSelectedContourId(handleHit.contourId);
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { ...handleHit, pointerId: e.pointerId };
      return;
    }

    // 2. Otherwise start pan drag (in Tangent/Integral mode, short click without dragging places handle)
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: "pan",
      pointerId: e.pointerId,
      startX: pos.x,
      startY: pos.y,
      startOffsetX: transform.offsetX,
      startOffsetY: transform.offsetY,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pos = getLocalPos(e);
    setPointerScreen(pos);

    if (is3DViewport) {
      const d3 = drag3dRef.current;
      if (d3 && d3.pointerId === e.pointerId) {
        if (d3.kind === "orbit") {
          const dx = pos.x - d3.lastX;
          const dy = pos.y - d3.lastY;
          d3.lastX = pos.x;
          d3.lastY = pos.y;
          setCamera3d((prev) => orbitCamera3D(prev, dx, dy));
        } else if (d3.kind === "pan") {
          const dx = pos.x - d3.lastX;
          const dy = pos.y - d3.lastY;
          d3.lastX = pos.x;
          d3.lastY = pos.y;
          setCamera3d((prev) => panCamera3D(prev, dx, dy, canvasSize.height));
        } else if (d3.kind === "editVertex") {
          const ray = screenToRay3D(pos.x, pos.y, camera3d, canvasSize.width, canvasSize.height);
          const hit = intersectRayPlaneZ(ray.origin, ray.dir, d3.zPlane);
          if (hit) {
            setLineIntConfig((prev) => ({
              ...prev,
              vertices: prev.vertices.map((v, i) =>
                i === d3.index ? { x: hit.x, y: hit.y, z: d3.zPlane } : v,
              ),
            }));
          }
        } else if (d3.kind === "editDiffProbe") {
          const ray = screenToRay3D(pos.x, pos.y, camera3d, canvasSize.width, canvasSize.height);
          const hit = intersectRayPlaneZ(ray.origin, ray.dir, d3.zPlane);
          if (hit) {
            setDiffConfig((prev) => ({
              ...prev,
              probeX: Math.max(activeBounds3d.xMin, Math.min(activeBounds3d.xMax, hit.x)),
              probeY: Math.max(activeBounds3d.yMin, Math.min(activeBounds3d.yMax, hit.y)),
            }));
          }
        } else if (d3.kind === "complexContourVertex") {
          const ray = screenToRay3D(pos.x, pos.y, camera3d, canvasSize.width, canvasSize.height);
          const hit = intersectRayPlaneZ(ray.origin, ray.dir, d3.zPlane);
          if (hit) {
            setComplexContours((prev) =>
              prev.map((c) =>
                c.id === d3.contourId
                  ? {
                      ...c,
                      vertices: c.vertices.map((v, i) =>
                        i === d3.index ? { re: hit.x, im: hit.y } : v,
                      ),
                    }
                  : c,
              ),
            );
          }
        } else if (d3.kind === "complexContourCenter") {
          const ray = screenToRay3D(pos.x, pos.y, camera3d, canvasSize.width, canvasSize.height);
          const hit = intersectRayPlaneZ(ray.origin, ray.dir, d3.zPlane);
          if (hit) {
            setComplexContours((prev) =>
              prev.map((c) =>
                c.id === d3.contourId ? { ...c, center: { re: hit.x, im: hit.y } } : c,
              ),
            );
          }
        } else if (d3.kind === "complexContourRadius") {
          const ray = screenToRay3D(pos.x, pos.y, camera3d, canvasSize.width, canvasSize.height);
          const hit = intersectRayPlaneZ(ray.origin, ray.dir, d3.zPlane);
          if (hit) {
            setComplexContours((prev) =>
              prev.map((c) =>
                c.id === d3.contourId
                  ? { ...c, radius: Math.max(0.08, Math.hypot(hit.x - c.center.re, hit.y - c.center.im)) }
                  : c,
              ),
            );
          }
        }
        return;
      }

      if (mode3d === "inspect") {
        const ray = screenToRay3D(pos.x, pos.y, camera3d, canvasSize.width, canvasSize.height);
        const hit = pickScene3D(
          ray.origin,
          ray.dir,
          scene3dPickRef.current.surfaces,
          scene3dPickRef.current.curves,
        );
        setHoverHit3d(hit);
      } else if (hoverHit3d) {
        setHoverHit3d(null);
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (drag.kind === "pan") {
      const dx = pos.x - drag.startX;
      const dy = pos.y - drag.startY;
      setTransform((prev) => ({
        ...prev,
        offsetX: drag.startOffsetX + dx,
        offsetY: drag.startOffsetY + dy,
      }));
    } else if (drag.kind === "tangent") {
      const wx = screenToWorld(pos.x, pos.y, transform).x;
      setTangents((prev) =>
        prev.map((t) => (t.id === drag.tangentId ? { ...t, x: wx } : t)),
      );
    } else if (drag.kind === "integral") {
      const wx = screenToWorld(pos.x, pos.y, transform).x;
      setIntegrals((prev) =>
        prev.map((item) =>
          item.id === drag.integralId ? { ...item, [drag.end]: wx } : item,
        ),
      );
    } else if (drag.kind === "polarTangent") {
      const w = screenToWorld(pos.x, pos.y, transform);
      const raw = normalizeAngle(
        fromRadians(Math.atan2(w.y, w.x), angleUnit),
        angleUnit,
      );
      const nextAngle = unwrapAngleNear(raw, drag.lastAngle, angleUnit);
      dragRef.current = { ...drag, lastAngle: nextAngle };
      setPolarTangents((prev) =>
        prev.map((t) =>
          t.id === drag.tangentId ? { ...t, theta: nextAngle } : t,
        ),
      );
    } else if (drag.kind === "polarIntegral") {
      const w = screenToWorld(pos.x, pos.y, transform);
      const raw = normalizeAngle(
        fromRadians(Math.atan2(w.y, w.x), angleUnit),
        angleUnit,
      );
      const nextAngle = unwrapAngleNear(raw, drag.lastAngle, angleUnit);
      dragRef.current = { ...drag, lastAngle: nextAngle };
      setPolarIntegrals((prev) =>
        prev.map((item) =>
          item.id === drag.integralId
            ? { ...item, [drag.end]: nextAngle }
            : item,
        ),
      );
    } else if (drag.kind === "complexPin") {
      const w = screenToWorld(pos.x, pos.y, transform);
      setComplexPins((prev) =>
        prev.map((p) =>
          p.id === drag.pinId ? { ...p, z: { re: w.x, im: w.y } } : p,
        ),
      );
    } else if (drag.kind === "complexVertex") {
      const w = screenToWorld(pos.x, pos.y, transform);
      setComplexContours((prev) =>
        prev.map((c) => {
          if (c.id !== drag.contourId) return c;
          const nextV = [...c.vertices];
          nextV[drag.index] = { re: w.x, im: w.y };
          return { ...c, vertices: nextV };
        }),
      );
    } else if (drag.kind === "complexCenter") {
      const w = screenToWorld(pos.x, pos.y, transform);
      setComplexContours((prev) =>
        prev.map((c) =>
          c.id === drag.contourId
            ? { ...c, center: { re: w.x, im: w.y } }
            : c,
        ),
      );
    } else if (drag.kind === "complexRadius") {
      const w = screenToWorld(pos.x, pos.y, transform);
      setComplexContours((prev) =>
        prev.map((c) =>
          c.id === drag.contourId
            ? {
                ...c,
                radius: Math.max(
                  0.05,
                  Math.hypot(w.x - c.center.re, w.y - c.center.im),
                ),
              }
            : c,
        ),
      );
    } else if (drag.kind === "complexBody") {
      const w = screenToWorld(pos.x, pos.y, transform);
      const dz: Complex = {
        re: w.x - drag.lastWorld.re,
        im: w.y - drag.lastWorld.im,
      };
      dragRef.current = { ...drag, lastWorld: { re: w.x, im: w.y } };
      setComplexContours((prev) =>
        prev.map((c) =>
          c.id === drag.contourId ? translateContour(c, dz) : c,
        ),
      );
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pos = getLocalPos(e);
    if (is3DViewport) {
      const d3 = drag3dRef.current;
      drag3dRef.current = null;
      pointerDownPosRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (d3 && d3.kind === "orbit" && d3.allowClickPin) {
        const moved = Math.hypot(pos.x - d3.startX, pos.y - d3.startY);
        if (moved <= 5) {
          if (workspaceTab === "complex" && complexDim === "3d") {
            const { viewProj } = getViewProjectionMatrix(
              camera3d,
              canvasSize.width,
              canvasSize.height,
              false,
              effectiveBounds3d,
            );
            const cEval = activeCompiledComplex?.evaluator;
            const strictClip = domainMode3d === "custom";
            const evalZ = (re: number, im: number) => {
              if (!cEval) return 0;
              const h = evaluateComplexHeight(
                cEval({ re, im }),
                complex3dConfig.heightMode,
                complex3dConfig.heightScale,
                complex3dConfig.clampMax,
              ).height;
              return strictClip
                ? Math.max(effectiveBounds3d.zMin, Math.min(effectiveBounds3d.zMax, h))
                : h;
            };

            if (mode3d !== "edit") {
              // Select complex feature marker if clicked
              let hitFeat: ComplexFeature | null = null;
              let minD = 16;
              for (const f of complexFeatures) {
                const sc = projectWorldToScreen(
                  { x: f.z.re, y: f.z.im, z: evalZ(f.z.re, f.z.im) },
                  viewProj,
                  canvasSize.width,
                  canvasSize.height,
                );
                if (!sc) continue;
                const d = Math.hypot(sc.x - pos.x, sc.y - pos.y);
                if (d < minD) {
                  minD = d;
                  hitFeat = f;
                }
              }
              if (hitFeat) {
                setSelectedFeatureId(hitFeat.id);
                return;
              }
            }

            const ray = screenToRay3D(pos.x, pos.y, camera3d, canvasSize.width, canvasSize.height);
            const hit = pickScene3D(
              ray.origin,
              ray.dir,
              scene3dPickRef.current.surfaces,
              scene3dPickRef.current.curves,
            );
            const planeHit = hit?.world ?? intersectRayPlaneZ(ray.origin, ray.dir, 0);
            if (!planeHit) return;
            const zClick: Complex = { re: planeHit.x, im: planeHit.y };

            if (mode3d === "inspect") {
              setComplexPins((prev) => [
                ...prev,
                {
                  id: nextId("cpin", idCounterRef),
                  label: `P${prev.length + 1}`,
                  z: zClick,
                },
              ]);
            } else if (mode3d === "edit") {
              if (contourTool === "polyline" || contourTool === "polygon") {
                setContourDraftVertices((prev) => [...prev, zClick]);
              } else if (contourTool === "circle") {
                if (!contourDraftCircleCenter) {
                  setContourDraftCircleCenter(zClick);
                } else {
                  const radius = Math.max(
                    0.08,
                    Math.hypot(
                      zClick.re - contourDraftCircleCenter.re,
                      zClick.im - contourDraftCircleCenter.im,
                    ),
                  );
                  const id = nextId("cc", idCounterRef);
                  setComplexContours((prev) => [
                    ...prev,
                    {
                      id,
                      name: `γ${prev.length + 1}`,
                      kind: "circle",
                      vertices: [],
                      center: contourDraftCircleCenter,
                      radius,
                      orientation: "ccw",
                      color: DEFAULT_CURVE_COLORS[prev.length % DEFAULT_CURVE_COLORS.length],
                      visible: true,
                    },
                  ]);
                  setSelectedContourId(id);
                  setContourDraftCircleCenter(null);
                  setContourTool("select");
                }
              }
            }
          } else if (mode3d === "inspect") {
            const ray = screenToRay3D(pos.x, pos.y, camera3d, canvasSize.width, canvasSize.height);
            const hit = pickScene3D(
              ray.origin,
              ray.dir,
              scene3dPickRef.current.surfaces,
              scene3dPickRef.current.curves,
            );
            if (hit) {
              setPins3d((prev) => [
                ...prev,
                {
                  id: nextId("p3", idCounterRef),
                  label: `P${prev.length + 1}`,
                  world: hit.world,
                  plotId: hit.plotId,
                  plotName: hit.plotName,
                  value: hit.value,
                  normal: hit.normal,
                },
              ]);
            }
          } else if (workspaceTab === "3d" && mode3d === "edit") {
            const ray = screenToRay3D(pos.x, pos.y, camera3d, canvasSize.width, canvasSize.height);
            const hit = pickScene3D(
              ray.origin,
              ray.dir,
              scene3dPickRef.current.surfaces,
              scene3dPickRef.current.curves,
            );
            const planeHit = hit?.world ?? intersectRayPlaneZ(ray.origin, ray.dir, 0);
            if (planeHit) {
              if (lineIntConfig.enabled && lineIntConfig.mode === "polyline") {
                setLineIntConfig((prev) => ({
                  ...prev,
                  vertices: [...prev.vertices, planeHit],
                }));
              } else if (diffConfig.enabled) {
                setDiffConfig((prev) => ({
                  ...prev,
                  probeX: Math.max(activeBounds3d.xMin, Math.min(activeBounds3d.xMax, planeHit.x)),
                  probeY: Math.max(activeBounds3d.yMin, Math.min(activeBounds3d.yMax, planeHit.y)),
                }));
              } else {
                setLineIntConfig((prev) => ({
                  ...prev,
                  enabled: true,
                  mode: "polyline",
                  vertices: [...prev.vertices, planeHit],
                }));
              }
            }
          }
        }
      }
      return;
    }

    const drag = dragRef.current;
    const downPos = pointerDownPosRef.current;
    dragRef.current = null;
    pointerDownPosRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!drag || drag.kind !== "pan" || !downPos) return;
    const movedPx = Math.hypot(pos.x - downPos.x, pos.y - downPos.y);
    if (movedPx > 5) return;

    // Short click in Complex mode
    if (coordSystem === "complex") {
      const w = screenToWorld(pos.x, pos.y, transform);
      const zClick: Complex = { re: w.x, im: w.y };

      // Check feature marker selection first (works in Pan and Inspect modes)
      if (mode !== "contour") {
        let hitFeat: ComplexFeature | null = null;
        let minD = 14;
        for (const f of complexFeatures) {
          const sc = worldToScreen(f.z.re, f.z.im, transform);
          const d = Math.hypot(sc.x - pos.x, sc.y - pos.y);
          if (d < minD) {
            minD = d;
            hitFeat = f;
          }
        }
        if (hitFeat) {
          setSelectedFeatureId(hitFeat.id);
          return;
        }
      }

      if (mode === "inspect") {
        setComplexPins((prev) => [
          ...prev,
          {
            id: nextId("cpin", idCounterRef),
            label: `P${prev.length + 1}`,
            z: zClick,
          },
        ]);
        return;
      }

      if (mode === "contour") {
        if (contourTool === "polyline" || contourTool === "polygon") {
          setContourDraftVertices((prev) => [...prev, zClick]);
          return;
        }
        if (contourTool === "circle") {
          if (!contourDraftCircleCenter) {
            setContourDraftCircleCenter(zClick);
          } else {
            const radius = Math.max(
              0.08,
              Math.hypot(
                zClick.re - contourDraftCircleCenter.re,
                zClick.im - contourDraftCircleCenter.im,
              ),
            );
            const id = nextId("cc", idCounterRef);
            setComplexContours((prev) => [
              ...prev,
              {
                id,
                name: `γ${prev.length + 1}`,
                kind: "circle",
                vertices: [],
                center: contourDraftCircleCenter,
                radius,
                orientation: "ccw",
                color:
                  DEFAULT_CURVE_COLORS[prev.length % DEFAULT_CURVE_COLORS.length],
                visible: true,
              },
            ]);
            setSelectedContourId(id);
            setContourDraftCircleCenter(null);
            setContourTool("select");
          }
          return;
        }
        // Select contour body if clicked
        const hit = hitTestContour(complexContours, pos.x, pos.y, transform, 14);
        if (hit) setSelectedContourId(hit.contourId);
      }
      return;
    }

    // Short click in Polar mode
    if (coordSystem === "polar") {
      if (mode === "tangent") {
        const hit = findClosestPolarSnapPoint(
          eligiblePolarCurves,
          pos.x,
          pos.y,
          angleUnit,
          transform,
          Math.max(snapping.thresholdPx, 32),
        );
        if (hit && hit.theta !== undefined) {
          const newId = nextId("ptan", idCounterRef);
          setPolarTangents((prev) => [
            ...prev,
            {
              id: newId,
              functionId: hit.functionId,
              theta: hit.theta!,
              enabled: true,
              showLine: true,
              showCoords: true,
              showDerivative: true,
            },
          ]);
        }
      } else if (mode === "integral") {
        if (!pendingPolarIntegral) {
          const hit = findClosestPolarSnapPoint(
            eligiblePolarCurves,
            pos.x,
            pos.y,
            angleUnit,
            transform,
            Math.max(snapping.thresholdPx, 32),
          );
          if (hit && hit.theta !== undefined) {
            setPendingPolarIntegral({
              functionId: hit.functionId,
              a: hit.theta,
            });
          }
        } else {
          const hit = findClosestPolarSnapPoint(
            eligiblePolarCurves.filter(
              (c) => c.id === pendingPolarIntegral.functionId,
            ),
            pos.x,
            pos.y,
            angleUnit,
            transform,
            Math.max(snapping.thresholdPx, 36),
          );
          const w = screenToWorld(pos.x, pos.y, transform);
          const rawB = normalizeAngle(
            fromRadians(Math.atan2(w.y, w.x), angleUnit),
            angleUnit,
          );
          const b = unwrapAngleNear(
            hit && hit.theta !== undefined ? hit.theta : rawB,
            pendingPolarIntegral.a,
            angleUnit,
          );
          const newId = nextId("pint", idCounterRef);
          setPolarIntegrals((prev) => [
            ...prev,
            {
              id: newId,
              functionId: pendingPolarIntegral.functionId,
              a: pendingPolarIntegral.a,
              b,
              enabled: true,
              showArea: true,
              showBoundary: true,
            },
          ]);
          setPendingPolarIntegral(null);
        }
      }
      return;
    }

    // Short click in Tangent or Integral mode (Cartesian)
    if (mode === "tangent") {
      const hit = findClosestSnapPoint(
        eligibleRealEvaluators,
        pos.x,
        pos.y,
        transform,
        Math.max(snapping.thresholdPx, 32),
      );
      if (hit) {
        const newId = nextId("tan", idCounterRef);
        setTangents((prev) => [
          ...prev,
          {
            id: newId,
            functionId: hit.functionId,
            x: hit.x,
            enabled: true,
            showLine: true,
            showCoords: true,
            showDerivative: true,
          },
        ]);
      }
    } else if (mode === "integral") {
      if (!pendingIntegral) {
        const hit = findClosestSnapPoint(
          eligibleRealEvaluators,
          pos.x,
          pos.y,
          transform,
          Math.max(snapping.thresholdPx, 32),
        );
        if (hit) {
          setPendingIntegral({ functionId: hit.functionId, a: hit.x });
        }
      } else {
        const hit = findClosestSnapPoint(
          eligibleRealEvaluators.filter(
            (f) => f.id === pendingIntegral.functionId,
          ),
          pos.x,
          pos.y,
          transform,
          Math.max(snapping.thresholdPx, 36),
        );
        const b = hit ? hit.x : screenToWorld(pos.x, pos.y, transform).x;
        const newId = nextId("int", idCounterRef);
        setIntegrals((prev) => [
          ...prev,
          {
            id: newId,
            functionId: pendingIntegral.functionId,
            a: pendingIntegral.a,
            b,
            enabled: true,
            showSigned: true,
            showArea: true,
          },
        ]);
        setPendingIntegral(null);
      }
    } else if (mode === "extremum") {
      const hit = findClosestSnapPoint(
        eligibleRealEvaluators,
        pos.x,
        pos.y,
        transform,
        Math.max(snapping.thresholdPx, 32),
      );
      if (hit) {
        setExtremaItems((prev) => {
          const existing = prev.find((x) => x.functionId === hit.functionId);
          if (existing) {
            return prev.map((x) =>
              x.functionId === hit.functionId ? { ...x, enabled: true } : x,
            );
          }
          return [
            ...prev,
            {
              id: nextId("ext", idCounterRef),
              functionId: hit.functionId,
              enabled: true,
              showCoords: true,
            },
          ];
        });
      }
    } else if (mode === "root") {
      const hit = findClosestSnapPoint(
        eligibleRealEvaluators,
        pos.x,
        pos.y,
        transform,
        Math.max(snapping.thresholdPx, 32),
      );
      if (hit) {
        setRootItems((prev) => {
          const existing = prev.find((x) => x.functionId === hit.functionId);
          if (existing) {
            return prev.map((x) =>
              x.functionId === hit.functionId ? { ...x, enabled: true } : x,
            );
          }
          return [
            ...prev,
            {
              id: nextId("root", idCounterRef),
              functionId: hit.functionId,
              enabled: true,
              showCoords: true,
            },
          ];
        });
      }
    } else if (mode === "intersect") {
      const hit = findClosestSnapPoint(
        eligibleRealEvaluators,
        pos.x,
        pos.y,
        transform,
        Math.max(snapping.thresholdPx, 32),
      );
      if (!hit) return;
      if (!pendingIntersectFnId) {
        setPendingIntersectFnId(hit.functionId);
      } else if (hit.functionId !== pendingIntersectFnId) {
        const fnA = pendingIntersectFnId;
        const fnB = hit.functionId;
        setIntersectionItems((prev) => {
          const existing = prev.find(
            (x) =>
              (x.functionIdA === fnA && x.functionIdB === fnB) ||
              (x.functionIdA === fnB && x.functionIdB === fnA),
          );
          if (existing) {
            return prev.map((x) =>
              x.id === existing.id ? { ...x, enabled: true } : x,
            );
          }
          return [
            ...prev,
            {
              id: nextId("ix", idCounterRef),
              functionIdA: fnA,
              functionIdB: fnB,
              enabled: true,
              showCoords: true,
            },
          ];
        });
        setPendingIntersectFnId(null);
      }
    }
  };

  const handlePointerLeave = () => {
    if (!dragRef.current) {
      setPointerScreen(null);
    }
  };

  // Attach non-passive native wheel listener so preventDefault() never throws
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (is3DRef.current) {
        setCamera3d((prev) => zoomCamera3D(prev, e.deltaY));
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setTransform((prev) => zoomAtPoint(prev, x, y, zoomFactor));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  const handleResetView = () => {
    if (is3DViewport) {
      setCamera3d(DEFAULT_CAMERA_3D);
      return;
    }
    const base = makeDefaultTransform(canvasSize.width, canvasSize.height);
    if (coordSystem === "polar" || coordSystem === "complex") {
      setTransform({
        ...base,
        offsetX: canvasSize.width * 0.5,
        offsetY: canvasSize.height * 0.5,
      });
    } else {
      setTransform(base);
    }
  };

  const handleWorkspaceTabChange = (nextTab: WorkspaceTab) => {
    if (nextTab === workspaceTab) return;
    setWorkspaceTab(nextTab);
    setHoverHit3d(null);
    setPendingIntegral(null);
    setPendingPolarIntegral(null);
    setPendingIntersectFnId(null);
    setContourDraftVertices([]);
    setContourDraftCircleCenter(null);
    if (nextTab === "2d") {
      const target = lastReal2dCoordRef.current;
      setCoordSystem(target);
      if (mode === "inspect" || mode === "contour") setMode("pan");
    } else if (nextTab === "complex") {
      setCoordSystem("complex");
      setMode("pan");
      setMode3d("orbit");
      const base = makeDefaultTransform(canvasSize.width, canvasSize.height);
      setTransform({
        ...base,
        scaleX: Math.max(base.scaleX, 92),
        scaleY: Math.max(base.scaleY, 92),
        offsetX: canvasSize.width * 0.5,
        offsetY: canvasSize.height * 0.5,
      });
    } else {
      setMode3d("orbit");
    }
  };

  const handleCoordSystemChange = (next: CoordinateSystem) => {
    if (next === "cartesian" || next === "polar") {
      lastReal2dCoordRef.current = next;
    }
    if (next === coordSystem) return;
    setCoordSystem(next);
    setPendingIntegral(null);
    setPendingPolarIntegral(null);
    setPendingIntersectFnId(null);
    setContourDraftVertices([]);
    setContourDraftCircleCenter(null);
    if (next === "complex") {
      setWorkspaceTab("complex");
      setMode("pan");
      const base = makeDefaultTransform(canvasSize.width, canvasSize.height);
      setTransform({
        ...base,
        scaleX: Math.max(base.scaleX, 92),
        scaleY: Math.max(base.scaleY, 92),
        offsetX: canvasSize.width * 0.5,
        offsetY: canvasSize.height * 0.5,
      });
    } else if (
      next === "polar" &&
      (mode === "extremum" ||
        mode === "root" ||
        mode === "intersect" ||
        mode === "inspect" ||
        mode === "contour")
    ) {
      setMode("pan");
    } else if (
      next === "cartesian" &&
      (mode === "inspect" || mode === "contour")
    ) {
      setMode("pan");
    }
  };

  const handleAngleUnitChange = (next: AngleUnit) => {
    if (next === angleUnit) return;
    const prev = angleUnit;
    setAngleUnit(next);
    setPolarVisualizations((list) =>
      list.map((item) =>
        item.kind === "polar"
          ? {
              ...item,
              thetaMin: convertAngle(item.thetaMin, prev, next),
              thetaMax: convertAngle(item.thetaMax, prev, next),
            }
          : item,
      ),
    );
    setPolarTangents((list) =>
      list.map((t) => ({ ...t, theta: convertAngle(t.theta, prev, next) })),
    );
    setPolarIntegrals((list) =>
      list.map((i) => ({
        ...i,
        a: convertAngle(i.a, prev, next),
        b: convertAngle(i.b, prev, next),
      })),
    );
    setPendingPolarIntegral((p) =>
      p ? { ...p, a: convertAngle(p.a, prev, next) } : null,
    );
  };

  const handleModeChange = (next: InteractionMode) => {
    setMode(next);
    if (next !== "integral") {
      setPendingIntegral(null);
      setPendingPolarIntegral(null);
    }
    if (next !== "intersect") {
      setPendingIntersectFnId(null);
    }
    if (next !== "contour") {
      setContourDraftVertices([]);
      setContourDraftCircleCenter(null);
    }
  };

  const finishContourDraft = () => {
    const minPts = contourTool === "polygon" ? 3 : 2;
    if (contourDraftVertices.length < minPts) return;
    const kind = contourTool === "polygon" ? "polygon" : "polyline";
    const id = nextId("cc", idCounterRef);
    setComplexContours((prev) => [
      ...prev,
      {
        id,
        name: `γ${prev.length + 1}`,
        kind,
        vertices: contourDraftVertices,
        center: { re: 0, im: 0 },
        radius: 1,
        orientation: "ccw",
        color: DEFAULT_CURVE_COLORS[prev.length % DEFAULT_CURVE_COLORS.length],
        visible: true,
      },
    ]);
    setSelectedContourId(id);
    setContourDraftVertices([]);
    setContourTool("select");
  };

  const addQuickComplexContour = (kind: "circle" | "polygon" | "polyline") => {
    const id = nextId("cc", idCounterRef);
    const in3d = workspaceTab === "complex" && complexDim === "3d";
    const centerW = in3d
      ? {
          x: 0.5 * (effectiveBounds3d.xMin + effectiveBounds3d.xMax),
          y: 0.5 * (effectiveBounds3d.yMin + effectiveBounds3d.yMax),
        }
      : screenToWorld(canvasSize.width * 0.5, canvasSize.height * 0.5, transform);
    const cx = Number(centerW.x.toFixed(2));
    const cy = Number(centerW.y.toFixed(2));
    const scaleSpan = in3d
      ? Math.max(
          0.6,
          Math.min(
            effectiveBounds3d.xMax - effectiveBounds3d.xMin,
            effectiveBounds3d.yMax - effectiveBounds3d.yMin,
          ) / 8,
        )
      : 1;
    setComplexContours((prev) => {
      const color = DEFAULT_CURVE_COLORS[prev.length % DEFAULT_CURVE_COLORS.length];
      const name = `γ${prev.length + 1}`;
      if (kind === "circle") {
        return [
          ...prev,
          {
            id,
            name,
            kind: "circle",
            vertices: [],
            center: { re: cx, im: Number((cy + scaleSpan).toFixed(2)) },
            radius: Number((0.75 * scaleSpan).toFixed(2)),
            orientation: "ccw",
            color,
            visible: true,
          },
        ];
      }
      if (kind === "polygon") {
        return [
          ...prev,
          {
            id,
            name,
            kind: "polygon",
            vertices: [
              { re: cx - scaleSpan, im: cy - 0.6 * scaleSpan },
              { re: cx + scaleSpan, im: cy - 0.6 * scaleSpan },
              { re: cx + scaleSpan, im: cy + 0.6 * scaleSpan },
              { re: cx - scaleSpan, im: cy + 0.6 * scaleSpan },
            ],
            center: { re: 0, im: 0 },
            radius: 1,
            orientation: "ccw",
            color,
            visible: true,
          },
        ];
      }
      return [
        ...prev,
        {
          id,
          name,
          kind: "polyline",
          vertices: [
            { re: cx - 1.5 * scaleSpan, im: cy },
            { re: cx, im: cy + 0.8 * scaleSpan },
            { re: cx + 1.5 * scaleSpan, im: cy },
          ],
          center: { re: 0, im: 0 },
          radius: 1,
          orientation: "ccw",
          color,
          visible: true,
        },
      ];
    });
    setSelectedContourId(id);
    if (in3d) {
      setMode3d("edit");
    } else {
      setMode("contour");
    }
    setContourTool("select");
  };

  // Add visualization helpers (compute color & name inside updater so rapid adds stay distinct)
  const addVisualization = (kind: VisualizationItem["kind"]) => {
    const id = nextId(kind.slice(0, 3), idCounterRef);
    setVisualizations((prev) => {
      const color =
        DEFAULT_CURVE_COLORS[prev.length % DEFAULT_CURVE_COLORS.length];
      if (kind === "function") {
        const fnCount = prev.filter((v) => v.kind === "function").length;
        const name = FUNCTION_NAMES[fnCount % FUNCTION_NAMES.length] ?? "f";
        const exprs = [
          "cos(x)",
          "x^3 - 3*x",
          "exp(-x^2)",
          "abs(x) - 1",
          "1 / x",
        ];
        const item: RealFunctionItem = {
          id,
          kind: "function",
          name,
          expression: exprs[fnCount % exprs.length],
          color,
          visible: true,
        };
        return [...prev, item];
      }
      if (kind === "parametric") {
        const item: ParametricCurveItem = {
          id,
          kind: "parametric",
          name: "γ",
          xExpr: "3 * cos(t)",
          yExpr: "2 * sin(2 * t)",
          tMin: 0,
          tMax: 6.283,
          samples: 400,
          color,
          visible: true,
        };
        return [...prev, item];
      }
      if (kind === "contour") {
        const item: ContourPlotItem = {
          id,
          kind: "contour",
          name: "C",
          expression: "sin(x) * cos(y)",
          levels: 10,
          lineWidth: 2,
          color,
          visible: true,
        };
        return [...prev, item];
      }
      if (kind === "quiver") {
        const item: QuiverFieldItem = {
          id,
          kind: "quiver",
          name: "V",
          pExpr: "-y",
          qExpr: "x",
          density: 14,
          scale: 0.9,
          colorByMagnitude: true,
          color,
          visible: true,
        };
        return [...prev, item];
      }
      const item: HeatmapItem = {
        id,
        kind: "heatmap",
        name: "H",
        expression: "sin(x) * cos(y) * exp(-0.08 * (x^2 + y^2))",
        colormap: "viridis",
        opacity: 0.55,
        color,
        visible: true,
      };
      return [...prev, item];
    });
  };

  const updateVis = (id: string, patch: Partial<VisualizationItem>) => {
    setVisualizations((prev) =>
      prev.map((item) =>
        item.id === id ? ({ ...item, ...patch } as VisualizationItem) : item,
      ),
    );
  };

  const removeVis = (id: string) => {
    setVisualizations((prev) => prev.filter((item) => item.id !== id));
    setTangents((prev) => prev.filter((t) => t.functionId !== id));
    setIntegrals((prev) => prev.filter((i) => i.functionId !== id));
    setExtremaItems((prev) => prev.filter((x) => x.functionId !== id));
    setRootItems((prev) => prev.filter((x) => x.functionId !== id));
    setIntersectionItems((prev) =>
      prev.filter((x) => x.functionIdA !== id && x.functionIdB !== id),
    );
    if (pendingIntegral?.functionId === id) setPendingIntegral(null);
    if (pendingIntersectFnId === id) setPendingIntersectFnId(null);
  };

  const addTangentForFn = (functionId: string) => {
    const centerX = screenToWorld(
      canvasSize.width * 0.5,
      canvasSize.height * 0.5,
      transform,
    ).x;
    setTangents((prev) => [
      ...prev,
      {
        id: nextId("tan", idCounterRef),
        functionId,
        x: Number(centerX.toFixed(2)),
        enabled: true,
        showLine: true,
        showCoords: true,
        showDerivative: true,
      },
    ]);
  };

  const addIntegralForFn = (functionId: string) => {
    const centerX = screenToWorld(
      canvasSize.width * 0.5,
      canvasSize.height * 0.5,
      transform,
    ).x;
    setIntegrals((prev) => [
      ...prev,
      {
        id: nextId("int", idCounterRef),
        functionId,
        a: Number((centerX - 1).toFixed(2)),
        b: Number((centerX + 1.5).toFixed(2)),
        enabled: true,
        showSigned: true,
        showArea: true,
      },
    ]);
  };

  const addPolarVis = (kind: PolarVisualizationItem["kind"]) => {
    const id = nextId(kind.slice(0, 3), idCounterRef);
    setPolarVisualizations((prev) => {
      const color =
        DEFAULT_CURVE_COLORS[prev.length % DEFAULT_CURVE_COLORS.length];
      if (kind === "polar") {
        const count = prev.filter((v) => v.kind === "polar").length;
        const exprs = [
          "1.5 + sin(2 * theta)",
          "0.35 * theta",
          "2.2 * sin(4 * theta)",
          "1.8 * cos(2 * theta)",
          "sec(theta)",
        ];
        const maxAngle = angleUnit === "deg" ? 360 : Math.PI * 2;
        const item: PolarFunctionItem = {
          id,
          kind: "polar",
          name: `r${count + 1}`,
          expression: exprs[count % exprs.length],
          thetaMin: 0,
          thetaMax: maxAngle,
          color,
          visible: true,
        };
        return [...prev, item];
      }
      if (kind === "parametric") {
        return [
          ...prev,
          {
            id,
            kind: "parametric",
            name: "γ",
            xExpr: "3 * cos(t)",
            yExpr: "2 * sin(2 * t)",
            tMin: 0,
            tMax: 6.283,
            samples: 400,
            color,
            visible: true,
          },
        ];
      }
      if (kind === "contour") {
        return [
          ...prev,
          {
            id,
            kind: "contour",
            name: "C",
            expression: "sin(x) * cos(y)",
            levels: 10,
            lineWidth: 2,
            color,
            visible: true,
          },
        ];
      }
      if (kind === "quiver") {
        return [
          ...prev,
          {
            id,
            kind: "quiver",
            name: "V",
            pExpr: "-y",
            qExpr: "x",
            density: 14,
            scale: 0.9,
            colorByMagnitude: true,
            color,
            visible: true,
          },
        ];
      }
      return [
        ...prev,
        {
          id,
          kind: "heatmap",
          name: "H",
          expression: "sin(x) * cos(y) * exp(-0.08 * (x^2 + y^2))",
          colormap: "viridis",
          opacity: 0.55,
          color,
          visible: true,
        },
      ];
    });
  };

  const updatePolarVis = (
    id: string,
    patch: Partial<PolarVisualizationItem>,
  ) => {
    setPolarVisualizations((prev) =>
      prev.map((item) =>
        item.id === id
          ? ({ ...item, ...patch } as PolarVisualizationItem)
          : item,
      ),
    );
  };

  const removePolarVis = (id: string) => {
    setPolarVisualizations((prev) => prev.filter((item) => item.id !== id));
    setPolarTangents((prev) => prev.filter((t) => t.functionId !== id));
    setPolarIntegrals((prev) => prev.filter((i) => i.functionId !== id));
    if (pendingPolarIntegral?.functionId === id) setPendingPolarIntegral(null);
  };

  const addPolarTangentForFn = (functionId: string) => {
    const theta = angleUnit === "deg" ? 30 : 0.52;
    setPolarTangents((prev) => [
      ...prev,
      {
        id: nextId("ptan", idCounterRef),
        functionId,
        theta,
        enabled: true,
        showLine: true,
        showCoords: true,
        showDerivative: true,
      },
    ]);
  };

  const addPolarIntegralForFn = (functionId: string) => {
    const a = 0;
    const b = angleUnit === "deg" ? 90 : Math.PI / 2;
    setPolarIntegrals((prev) => [
      ...prev,
      {
        id: nextId("pint", idCounterRef),
        functionId,
        a,
        b,
        enabled: true,
        showArea: true,
        showBoundary: true,
      },
    ]);
  };

  const cursorClass = is3DViewport
    ? mode3d === "orbit"
      ? "cursor-grab active:cursor-grabbing"
      : "cursor-crosshair"
    : mode === "pan"
      ? "cursor-grab active:cursor-grabbing"
      : "cursor-crosshair";

  const pendingFn = pendingIntegral
    ? realFunctions.find((f) => f.id === pendingIntegral.functionId)
    : null;
  const pendingPolarFn = pendingPolarIntegral
    ? polarFunctions.find((f) => f.id === pendingPolarIntegral.functionId)
    : null;
  const pendingIntersectFn = pendingIntersectFnId
    ? realFunctions.find((f) => f.id === pendingIntersectFnId)
    : null;

  return (
    <main className="flex flex-1 min-h-0 w-full flex-col overflow-hidden bg-primary text-text">
      {/* Compact single-row toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-text/15 px-3 py-2 overflow-x-auto dark:border-white/15 shrink-0">
        <div className="flex items-center gap-3 shrink-0">
          <h1 className="text-sm font-semibold tracking-tight whitespace-nowrap shrink-0">
            Graphing calculator
          </h1>

          {/* Top-level workspace tab: 2D | 3D | Complex */}
          <div
            role="group"
            aria-label="Workspace mode"
            className="flex items-center border border-text/20 dark:border-white/20 rounded-sm overflow-hidden shrink-0"
          >
            {(
              [
                { id: "2d", label: "2D" },
                { id: "3d", label: "3D" },
                { id: "complex", label: "Complex" },
              ] as const
            ).map((item) => {
              const active = workspaceTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleWorkspaceTabChange(item.id)}
                  aria-pressed={active}
                  className={`px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                    active
                      ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                      : "text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Sub-selector: Cartesian|Polar (2D), 2D|3D toggle (Complex), or Cart|Cyl|Sph (3D) */}
          {workspaceTab === "2d" ? (
            <div
              role="group"
              aria-label="2D coordinate system"
              className="flex items-center border border-text/20 dark:border-white/20 rounded-sm overflow-hidden shrink-0"
            >
              {(
                [
                  { id: "cartesian", label: "Cartesian" },
                  { id: "polar", label: "Polar" },
                ] as const
              ).map((item) => {
                const active = coordSystem === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleCoordSystemChange(item.id)}
                    aria-pressed={active}
                    className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                      active
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : workspaceTab === "complex" ? (
            <div
              role="group"
              aria-label="Complex dimension"
              className="flex items-center border border-text/20 dark:border-white/20 rounded-sm overflow-hidden shrink-0"
            >
              {(
                [
                  { id: "2d", label: "2D Plane" },
                  { id: "3d", label: "3D Relief" },
                ] as const
              ).map((item) => {
                const active = complexDim === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setComplexDim(item.id);
                      setHoverHit3d(null);
                      if (item.id === "3d") setMode3d("orbit");
                    }}
                    aria-pressed={active}
                    className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                      active
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              role="group"
              aria-label="3D coordinate system"
              className="flex items-center border border-text/20 dark:border-white/20 rounded-sm overflow-hidden shrink-0"
            >
              {(
                [
                  { id: "cartesian", label: "Cartesian" },
                  { id: "cylindrical", label: "Cylindrical" },
                  { id: "spherical", label: "Spherical" },
                ] as const
              ).map((item) => {
                const active = coordSystem3d === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCoordSystem3d(item.id)}
                    aria-pressed={active}
                    className={`px-2 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                      active
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Interaction mode segmented buttons */}
          <div
            role="group"
            aria-label="Interaction mode"
            className="flex items-center border border-text/20 dark:border-white/20 rounded-sm overflow-hidden shrink-0"
          >
            {is3DViewport
              ? (
                  [
                    {
                      id: "orbit" as const,
                      label: "Orbit",
                      title: "Drag to orbit, Shift+drag or right-drag to pan, scroll to zoom",
                      show: true,
                    },
                    {
                      id: "inspect" as const,
                      label: "Inspect/Pick",
                      title: "Hover to inspect surface coordinates and click to pin",
                      show: true,
                    },
                    {
                      id: "edit" as const,
                      label: workspaceTab === "3d" ? "Edit Path/Region" : "Edit Contour",
                      title:
                        workspaceTab === "3d"
                          ? "Click to add line-integral vertices or drag handles"
                          : "Create, drag, and edit complex integration contours on the 3D surface",
                      show: true,
                    },
                  ]
                )
                  .filter((it) => it.show)
                  .map((item) => {
                    const active = mode3d === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.title}
                        onClick={() => setMode3d(item.id)}
                        aria-pressed={active}
                        className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                          active
                            ? "bg-secondary text-white"
                            : "text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })
              : workspaceTab === "complex"
                ? (
                    [
                      {
                        id: "pan",
                        label: "Pan",
                        title: "Pan and zoom complex plane; hover inspects values",
                      },
                      {
                        id: "inspect",
                        label: "Inspect/Pin",
                        title: "Click to pin inspection points on the complex plane",
                      },
                      {
                        id: "contour",
                        label: "Contour Edit",
                        title: "Create, drag, and edit integration contours",
                      },
                    ] as const
                  ).map((item) => {
                    const active = mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.title}
                        onClick={() => handleModeChange(item.id)}
                        aria-pressed={active}
                        className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                          active
                            ? "bg-secondary text-white"
                            : "text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })
                : (
                    [
                      {
                        id: "pan",
                        label: "Pan",
                        title: "Pan viewport and drag handles",
                        polar: true,
                      },
                      {
                        id: "tangent",
                        label: "Tangent",
                        title: "Click a curve to add a tangent line",
                        polar: true,
                      },
                      {
                        id: "integral",
                        label: coordSystem === "polar" ? "Sector" : "Integral",
                        title:
                          coordSystem === "polar"
                            ? "Click two angles on an r(θ) curve to shade a sector area"
                            : "Click two points on a curve for a definite integral",
                        polar: true,
                      },
                      {
                        id: "extremum",
                        label: "Extrema",
                        title: "Click a curve to mark local minima and maxima",
                        polar: false,
                      },
                      {
                        id: "root",
                        label: "Roots",
                        title: "Click a curve to mark roots f(x) = 0",
                        polar: false,
                      },
                      {
                        id: "intersect",
                        label: "Intersect",
                        title:
                          "Click two curves consecutively to mark intersections",
                        polar: false,
                      },
                    ] as const
                  )
                    .filter((item) => coordSystem === "cartesian" || item.polar)
                    .map((item) => {
                      const active = mode === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={item.title}
                          onClick={() => handleModeChange(item.id)}
                          aria-pressed={active}
                          className={`px-2 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                            active
                              ? "bg-secondary text-white"
                              : "text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
          </div>

          {/* Axis layout toggle */}
          {(is3DViewport || (workspaceTab === "2d" && coordSystem === "cartesian")) && (
            <div
              role="group"
              aria-label="Axis layout"
              className="flex items-center border border-text/20 dark:border-white/20 rounded-sm overflow-hidden shrink-0"
            >
              {(
                [
                  { id: "cross", label: "Cross-axis" },
                  { id: "border", label: "Border-axis" },
                ] as const
              ).map((item) => {
                const active = is3DViewport
                  ? axisLayout3d === item.id
                  : axisLayout === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      is3DViewport
                        ? setAxisLayout3d(item.id)
                        : setAxisLayout(item.id)
                    }
                    aria-pressed={active}
                    className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                      active
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Angle unit toggle (Polar, Complex, 3D) */}
          {(workspaceTab !== "2d" || coordSystem === "polar") && (
            <div
              role="group"
              aria-label="Angle unit"
              className="flex items-center border border-text/20 dark:border-white/20 rounded-sm overflow-hidden shrink-0"
            >
              {(
                [
                  { id: "rad", label: "Rad" },
                  { id: "deg", label: "Deg" },
                ] as const
              ).map((item) => {
                const active = angleUnit === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAngleUnitChange(item.id)}
                    aria-pressed={active}
                    className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                      active
                        ? "bg-text text-primary dark:bg-white dark:text-stone-900"
                        : "text-text/80 hover:bg-text/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {!is3DViewport && (
            <button
              type="button"
              onClick={() => setShowCrosshair((v) => !v)}
              aria-pressed={showCrosshair}
              className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 rounded-sm border transition-colors focus-visible:outline-2 focus-visible:outline-secondary ${
                showCrosshair
                  ? "border-secondary text-secondary bg-secondary/10 dark:border-indigo-400/60 dark:text-indigo-200 dark:bg-indigo-500/20"
                  : "border-text/20 text-text/75 hover:bg-text/5 dark:border-white/20 dark:hover:bg-white/10"
              }`}
            >
              Crosshair
            </button>
          )}

          {!is3DViewport && workspaceTab === "2d" && (
            <button
              type="button"
              onClick={() =>
                setSnapping((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
              aria-pressed={snapping.enabled}
              className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 rounded-sm border transition-colors focus-visible:outline-2 focus-visible:outline-secondary ${
                snapping.enabled
                  ? "border-secondary text-secondary bg-secondary/10 dark:border-indigo-400/60 dark:text-indigo-200 dark:bg-indigo-500/20"
                  : "border-text/20 text-text/75 hover:bg-text/5 dark:border-white/20 dark:hover:bg-white/10"
              }`}
            >
              Snap
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetView}
            className="px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 rounded-sm border border-text/20 text-text/85 hover:bg-text/5 dark:border-white/20 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-secondary"
          >
            Reset view
          </button>
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            aria-expanded={panelOpen}
            className="lg:hidden px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 rounded-sm border border-text/20 text-text/85 hover:bg-text/5 dark:border-white/20 focus-visible:outline-2 focus-visible:outline-secondary"
          >
            {panelOpen ? "Hide panel" : "Controls"}
          </button>
        </div>
      </div>

      {/* Main two-zone sandbox: GPU stage + Control Deck */}
      <div className="flex flex-1 min-h-0 w-full flex-col lg:flex-row overflow-hidden">
        {/* Single-canvas GPU plot viewport */}
        <section
          aria-label="Interactive graph viewport"
          className="relative flex-1 min-h-80 min-w-0 bg-primary overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerLeave}
            onContextMenu={(e) => {
              if (
                is3DViewport ||
                (coordSystem === "complex" && mode === "contour" && e.ctrlKey)
              ) {
                e.preventDefault();
              }
            }}
            onDoubleClick={() => {
              if (
                coordSystem === "complex" &&
                (is3DViewport ? mode3d === "edit" : mode === "contour") &&
                contourDraftVertices.length >=
                  (contourTool === "polygon" ? 3 : 2)
              ) {
                finishContourDraft();
              }
            }}
            className={`block h-full w-full touch-none select-none ${cursorClass}`}
          />

          {/* Subtle mode cue at top-left */}
          {is3DViewport && mode3d !== "orbit" && (
            <div className="pointer-events-none absolute top-2.5 left-2.5 bg-primary/88 backdrop-blur-sm border border-text/15 dark:border-white/15 px-2.5 py-1 text-xs text-text/90">
              {mode3d === "inspect"
                ? workspaceTab === "complex"
                  ? "Hover to inspect · Click marker to select · Click surface to pin · Drag to orbit."
                  : "Hover to inspect surface coordinates · Click to pin · Drag to orbit."
                : workspaceTab === "complex"
                  ? contourTool === "circle"
                    ? contourDraftCircleCenter
                      ? "Click surface to set circle radius · Drag to orbit."
                      : "Click surface to place circle center · Drag to orbit."
                    : contourTool === "polyline" || contourTool === "polygon"
                      ? `Click surface to add contour vertices (${contourDraftVertices.length}) · Double-click or Finish path.`
                      : "Drag contour vertices, center, or radius handle on the 3D surface · Shift+drag to pan."
                  : "Click to add line-integral vertex · Drag P-handles or probe · Shift+drag to pan."}
            </div>
          )}

          {!is3DViewport && mode !== "pan" && (
            <div className="pointer-events-none absolute top-2.5 left-2.5 bg-primary/90 border border-text/15 dark:border-white/15 px-2.5 py-1 text-xs text-text/90">
              {coordSystem === "complex"
                ? mode === "inspect"
                  ? "Click anywhere to pin an inspection point; drag existing pins to move."
                  : contourTool === "circle"
                    ? contourDraftCircleCenter
                      ? "Click to set the circle radius."
                      : "Click to place the circle center."
                    : contourTool === "polyline" || contourTool === "polygon"
                      ? `Click to add vertices (${contourDraftVertices.length}); double-click or press Finish path.`
                      : "Drag vertices or edges to edit · Ctrl+click edge to add vertex · Alt+click vertex to delete."
                : coordSystem === "polar"
                  ? mode === "tangent"
                    ? "Click an r(θ) curve to add a polar tangent point."
                    : pendingPolarIntegral
                      ? `Click a second angle on ${pendingPolarFn?.name ?? "curve"} to set θ₂ (θ₁ = ${formatAngle(pendingPolarIntegral.a, angleUnit)}).`
                      : "Click an r(θ) curve to place the first sector angle (θ₁)."
                  : mode === "tangent"
                    ? "Click a function curve to add a tangent point."
                    : mode === "extremum"
                      ? "Click a function curve to show its local extrema."
                      : mode === "root"
                        ? "Click a function curve to show its roots."
                        : mode === "intersect"
                          ? pendingIntersectFn
                            ? `Selected ${pendingIntersectFn.name}. Click a second function curve to find intersections.`
                            : "Click the first function curve to find intersections."
                          : pendingIntegral
                            ? `Click a second point on ${pendingFn?.name ?? "curve"} to set b (a = ${formatValue(pendingIntegral.a, 2)}).`
                            : "Click a function curve to place the first integral bound (a)."}
            </div>
          )}

          {/* 3D Frosted Corner Legend */}
          {is3DViewport && scene3dContent?.legend && (
            <div className="pointer-events-none absolute top-2.5 right-2.5 bg-primary/85 backdrop-blur-sm border border-text/15 dark:border-white/15 px-2.5 py-1.5 w-44 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-text/80">
                <span className="shrink-0">{scene3dContent.legend.label}</span>
                {scene3dContent.legend.colormap && (
                  <span className="truncate text-text/55">
                    {getRampDef(scene3dContent.legend.colormap).name}
                    {scene3dContent.legend.reverse ? " (rev)" : ""}
                  </span>
                )}
              </div>
              {scene3dContent.legend.colormap ? (
                <div
                  className="h-2 w-full rounded-[1px] border border-text/12 dark:border-white/12"
                  style={{
                    background: buildColormapLegendCss(
                      scene3dContent.legend.colormap,
                      scene3dContent.legend.reverse,
                    ),
                  }}
                />
              ) : (
                <div
                  className="h-2 w-full rounded-[1px] border border-text/12 dark:border-white/12"
                  style={{ background: complexHueLegendCss }}
                />
              )}
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-text/70">
                <span>{scene3dContent.legend.min.toFixed(2)}</span>
                <span>{scene3dContent.legend.max.toFixed(2)}</span>
              </div>
            </div>
          )}

          {/* 3D Live Ray-Pick Readout HUD */}
          {is3DViewport && hoverHit3d && (
            <div className="pointer-events-none absolute bottom-2.5 left-2.5 bg-primary/88 backdrop-blur-sm border border-text/15 dark:border-white/15 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-text space-y-0.5 max-w-sm">
              <div className="flex items-center gap-1.5 text-text/85">
                <span className="font-semibold">{hoverHit3d.plotName}</span>
                <span className="text-text/45">·</span>
                <span>
                  {formatCoordReadout3D(
                    hoverHit3d.world,
                    workspaceTab === "complex" ? "cartesian" : coordSystem3d,
                    angleUnit,
                  )}
                </span>
              </div>
              {hoverHit3d.value !== null && (
                <div className="text-text/70">
                  value = {hoverHit3d.value.toFixed(4)}
                  {hoverHit3d.clipped && (
                    <span className="ml-1.5 text-amber-700 dark:text-amber-300">
                      (clamped)
                    </span>
                  )}
                </div>
              )}
              {hoverHit3d.normal && (
                <div className="text-[10px] text-text/55">
                  n = ({hoverHit3d.normal.x.toFixed(2)},{" "}
                  {hoverHit3d.normal.y.toFixed(2)},{" "}
                  {hoverHit3d.normal.z.toFixed(2)})
                </div>
              )}
            </div>
          )}

          {/* Optional Complex argument hue legend (2D) */}
          {!is3DViewport && coordSystem === "complex" && complexRenderConfig.showHueLegend && (
            <div className="pointer-events-none absolute top-2.5 right-2.5 bg-primary/92 border border-text/15 dark:border-white/15 px-2.5 py-1.5 w-48 space-y-1">
              <div className="flex items-center justify-between text-[10px] text-text/75">
                <span>arg(f(z))</span>
                <span className="font-mono">{complexRenderConfig.colorSpace.toUpperCase()}</span>
              </div>
              <div
                className="h-2.5 w-full rounded-[1px] border border-text/15 dark:border-white/15"
                style={{ background: complexHueLegendCss }}
              />
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-text/75">
                <span>{angleUnit === "deg" ? "−180°" : "−π"}</span>
                <span>0</span>
                <span>{angleUnit === "deg" ? "+180°" : "+π"}</span>
              </div>
            </div>
          )}

          {/* Live Complex pointer inspection HUD (2D) */}
          {!is3DViewport && coordSystem === "complex" && complexHoverReadout && (
            <div className="pointer-events-none absolute bottom-2.5 left-2.5 bg-primary/92 border border-text/15 dark:border-white/15 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-text space-y-0.5 max-w-sm">
              <div>
                <span className="text-text/60">z = </span>
                {formatComplexRect(complexHoverReadout.z, complexInspectionConfig.precision)}
                <span className="text-text/50 ml-2">
                  |z|={formatRealFixed(cAbs(complexHoverReadout.z), complexInspectionConfig.precision)}{" "}
                  arg={formatComplexAngle(cArg(complexHoverReadout.z), angleUnit, complexInspectionConfig.precision)}
                </span>
              </div>
              <div>
                <span className="text-text/60">f(z) = </span>
                {complexHoverReadout.fz && cIsFinite(complexHoverReadout.fz) ? (
                  <>
                    {formatComplexRect(complexHoverReadout.fz, complexInspectionConfig.precision)}
                    {complexInspectionConfig.showPolar && (
                      <span className="text-text/70 ml-2">
                        ({formatComplexPolar(complexHoverReadout.fz, angleUnit, complexInspectionConfig.precision)})
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-amber-700 dark:text-amber-300">
                    undefined / non-finite
                  </span>
                )}
              </div>
              {complexInspectionConfig.showDerivative && (
                <div>
                  <span className="text-text/60">f&prime;(z) = </span>
                  {complexHoverReadout.dfz && cIsFinite(complexHoverReadout.dfz) ? (
                    <>
                      {formatComplexRect(complexHoverReadout.dfz, complexInspectionConfig.precision)}
                      <span className="text-text/60 ml-2">
                        |f&prime;|={formatRealFixed(cAbs(complexHoverReadout.dfz), complexInspectionConfig.precision)}{" "}
                        arg={formatComplexAngle(cArg(complexHoverReadout.dfz), angleUnit, complexInspectionConfig.precision)}
                      </span>
                    </>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-300">
                      undefined
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {backendError && (
            <div
              role="alert"
              className="absolute inset-x-4 top-4 border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
            >
              {backendError}
            </div>
          )}
        </section>

        {/* Scrollable Control Deck */}
        {panelOpen && (
          <aside
            aria-label="Graph controls"
            className="w-full lg:w-95 xl:w-05 max-h-[46vh] lg:max-h-none shrink-0 overflow-y-auto border-t lg:border-t-0 lg:border-l border-text/15 dark:border-white/15 bg-black/1.5 dark:bg-white/2"
          >
            {workspaceTab === "3d" ? (
              <Plot3dControlsPanel
                coordSystem3d={coordSystem3d}
                angleUnit={angleUnit}
                domainMode={domainMode3d}
                bounds={bounds3d}
                activeBounds={activeBounds3d}
                items={plot3dItems}
                selectedItemId={selectedPlot3dId}
                itemErrors={compiled3d.errors}
                diffConfig={diffConfig}
                diffProbe={calc3d.diffProbe}
                criticalPoints={calc3d.criticalPoints}
                lineIntConfig={lineIntConfig}
                lineIntResult={calc3d.lineIntResult}
                surfIntConfig={surfIntConfig}
                surfIntResult={calc3d.surfIntResult}
                vecCalcConfig={vecCalcConfig}
                fluxResult={calc3d.fluxResult}
                divergenceProbe={calc3d.divergenceProbe}
                pins={pins3d}
                onChangeDomainMode={setDomainMode3d}
                onUpdateBounds={(patch) =>
                  setBounds3d((prev) => ({ ...prev, ...patch }))
                }
                onSelectItem={setSelectedPlot3dId}
                onAddItem={(kind) => {
                  const id = nextId("p3i", idCounterRef);
                  setPlot3dItems((prev) => {
                    const idx = prev.length + 1;
                    const color =
                      DEFAULT_CURVE_COLORS[idx % DEFAULT_CURVE_COLORS.length];
                    let item: Plot3DItem;
                    if (kind === "surface") {
                      item = {
                        id,
                        kind: "surface",
                        name: `S${idx}`,
                        expression:
                          coordSystem3d === "cylindrical"
                            ? "0.6 * r"
                            : coordSystem3d === "spherical"
                              ? "2.0"
                              : "0.2 * (x^2 - y^2)",
                        cylindricalSolveFor: "z",
                        uMin: coordSystem3d === "cylindrical" ? 0 : coordSystem3d === "spherical" ? 0 : -3.5,
                        uMax: coordSystem3d === "cylindrical" ? 3.5 : coordSystem3d === "spherical" ? Math.PI * 2 : 3.5,
                        vMin: coordSystem3d === "cylindrical" ? 0 : coordSystem3d === "spherical" ? 0.05 : -3.5,
                        vMax: coordSystem3d === "cylindrical" ? Math.PI * 2 : coordSystem3d === "spherical" ? Math.PI - 0.05 : 3.5,
                        resolution: 48,
                        renderStyle: "colormap",
                        colormap: "plasma",
                        color,
                        opacity: 0.9,
                        surfaceContours: { enabled: false, interval: 0.5, color: "#0f172a", width: 1.2 },
                        projectedContours: { xy: false, xz: false, yz: false, interval: 0.5, color, width: 1.1 },
                        visible: true,
                      };
                    } else if (kind === "parametricSurface") {
                      item = {
                        id,
                        kind: "parametricSurface",
                        name: `P${idx}`,
                        comp1Expr: "(2 + 0.65 * cos(v)) * cos(u)",
                        comp2Expr: "(2 + 0.65 * cos(v)) * sin(u)",
                        comp3Expr: "0.65 * sin(v)",
                        uMin: 0,
                        uMax: Math.PI * 2,
                        vMin: 0,
                        vMax: Math.PI * 2,
                        uSteps: 44,
                        vSteps: 28,
                        renderStyle: "colormap",
                        colormap: "turbo",
                        color,
                        opacity: 0.9,
                        surfaceContours: { enabled: false, interval: 0.4, color: "#0f172a", width: 1.1 },
                        projectedContours: { xy: false, xz: false, yz: false, interval: 0.4, color, width: 1.0 },
                        flipNormal: false,
                        visible: true,
                      };
                    } else if (kind === "curve") {
                      item = {
                        id,
                        kind: "curve",
                        name: `C${idx}`,
                        comp1Expr: "2.2 * cos(t)",
                        comp2Expr: "2.2 * sin(t)",
                        comp3Expr: "0.35 * t - 1.1",
                        tMin: 0,
                        tMax: Math.PI * 2,
                        samples: 220,
                        color,
                        lineWidth: 2,
                        visible: true,
                      };
                    } else {
                      item = {
                        id,
                        kind: "quiver",
                        name: `F${idx}`,
                        pExpr: "-y",
                        qExpr: "x",
                        rExpr: "0.4 * z",
                        density: 5,
                        scale: 0.85,
                        colorByMagnitude: true,
                        showDivergenceColors: false,
                        color,
                        visible: true,
                      };
                    }
                    return [...prev, item];
                  });
                  setSelectedPlot3dId(id);
                }}
                onUpdateItem={(id, patch) =>
                  setPlot3dItems((prev) =>
                    prev.map((it) =>
                      it.id === id ? ({ ...it, ...patch } as Plot3DItem) : it,
                    ),
                  )
                }
                onRemoveItem={(id) => {
                  setPlot3dItems((prev) => prev.filter((it) => it.id !== id));
                  if (selectedPlot3dId === id) setSelectedPlot3dId(null);
                }}
                onUpdateDiffConfig={(patch) =>
                  setDiffConfig((prev) => ({ ...prev, ...patch }))
                }
                onUpdateLineIntConfig={(patch) =>
                  setLineIntConfig((prev) => ({ ...prev, ...patch }))
                }
                onAddLineVertex={() =>
                  setLineIntConfig((prev) => {
                    const last = prev.vertices[prev.vertices.length - 1] ?? { x: 0, y: 0, z: 0 };
                    return {
                      ...prev,
                      vertices: [...prev.vertices, { x: last.x + 0.6, y: last.y + 0.4, z: last.z }],
                    };
                  })
                }
                onRemoveLineVertex={(idx) =>
                  setLineIntConfig((prev) => ({
                    ...prev,
                    vertices:
                      prev.vertices.length > 2
                        ? prev.vertices.filter((_, i) => i !== idx)
                        : prev.vertices,
                  }))
                }
                onUpdateLineVertex={(idx, axis, val) =>
                  setLineIntConfig((prev) => ({
                    ...prev,
                    vertices: prev.vertices.map((v, i) =>
                      i === idx ? { ...v, [axis]: val } : v,
                    ),
                  }))
                }
                onUpdateSurfIntConfig={(patch) =>
                  setSurfIntConfig((prev) => ({ ...prev, ...patch }))
                }
                onUpdateVecCalcConfig={(patch) =>
                  setVecCalcConfig((prev) => ({ ...prev, ...patch }))
                }
                onRemovePin={(id) =>
                  setPins3d((prev) => prev.filter((p) => p.id !== id))
                }
                onClearPins={() => setPins3d([])}
              />
            ) : workspaceTab === "complex" ? (
              <ComplexControlsPanel
                complexDim={complexDim}
                complex3dConfig={complex3dConfig}
                onUpdateComplex3d={(patch) =>
                  setComplex3dConfig((prev) => ({ ...prev, ...patch }))
                }
                domainMode3d={domainMode3d}
                bounds3d={bounds3d}
                activeBounds3d={activeBounds3d}
                onChangeDomainMode3d={setDomainMode3d}
                onUpdateBounds3d={(patch) =>
                  setBounds3d((prev) => ({ ...prev, ...patch }))
                }
                expression={complexExpr}
                compiled={compiledComplex}
                activeEvaluator={activeCompiledComplex?.evaluator ?? null}
                angleUnit={angleUnit}
                renderConfig={complexRenderConfig}
                featureConfig={complexFeatureConfig}
                features={complexFeatures}
                selectedFeatureId={selectedFeatureId}
                inspectionConfig={complexInspectionConfig}
                pins={complexPins}
                contours={complexContours}
                selectedContourId={selectedContourId}
                contourTool={contourTool}
                hasDraftVertices={contourDraftVertices.length > 0}
                integrationConfig={complexIntegrationConfig}
                contourResults={contourResults}
                onExpressionChange={setComplexExpr}
                onUpdateRender={(patch) =>
                  setComplexRenderConfig((prev) => ({ ...prev, ...patch }))
                }
                onUpdateFeatureConfig={(patch) =>
                  setComplexFeatureConfig((prev) => ({ ...prev, ...patch }))
                }
                onSelectFeature={setSelectedFeatureId}
                onUpdateInspectionConfig={(patch) =>
                  setComplexInspectionConfig((prev) => ({ ...prev, ...patch }))
                }
                onRemovePin={(id) =>
                  setComplexPins((prev) => prev.filter((p) => p.id !== id))
                }
                onClearPins={() => setComplexPins([])}
                onSetContourTool={(t) => {
                  setContourTool(t);
                  setContourDraftVertices([]);
                  setContourDraftCircleCenter(null);
                }}
                onFinishContourDraft={finishContourDraft}
                onCancelContourDraft={() => {
                  setContourDraftVertices([]);
                  setContourDraftCircleCenter(null);
                }}
                onAddQuickContour={addQuickComplexContour}
                onSelectContour={setSelectedContourId}
                onUpdateContour={(id, patch) =>
                  setComplexContours((prev) =>
                    prev.map((c) => (c.id === id ? { ...c, ...patch } : c)),
                  )
                }
                onReverseContour={(id) =>
                  setComplexContours((prev) =>
                    prev.map((c) => (c.id === id ? reverseContour(c) : c)),
                  )
                }
                onDuplicateContour={(id) => {
                  setComplexContours((prev) => {
                    const src = prev.find((c) => c.id === id);
                    if (!src) return prev;
                    const copy = translateContour(
                      {
                        ...src,
                        id: nextId("cc", idCounterRef),
                        name: `${src.name} copy`,
                        color:
                          DEFAULT_CURVE_COLORS[
                            prev.length % DEFAULT_CURVE_COLORS.length
                          ],
                      },
                      { re: 0.35, im: 0.35 },
                    );
                    setSelectedContourId(copy.id);
                    return [...prev, copy];
                  });
                }}
                onRemoveContour={(id) => {
                  setComplexContours((prev) => prev.filter((c) => c.id !== id));
                  if (selectedContourId === id) setSelectedContourId(null);
                }}
                onRemoveContourVertex={(id, index) =>
                  setComplexContours((prev) =>
                    prev.map((c) =>
                      c.id === id ? removeContourVertex(c, index) : c,
                    ),
                  )
                }
                onUpdateIntegrationConfig={(patch) =>
                  setComplexIntegrationConfig((prev) => ({ ...prev, ...patch }))
                }
                onEnterContourMode={() => {
                  if (complexDim === "3d") {
                    setMode3d("edit");
                  } else {
                    setMode("contour");
                  }
                }}
              />
            ) : coordSystem === "polar" ? (
              <PolarControlsPanel
                angleUnit={angleUnit}
                visualizations={polarVisualizations}
                polarFunctions={polarFunctions}
                tangents={polarTangents}
                integrals={polarIntegrals}
                visibleHeatmapIds={visibleHeatmapIds}
                polarCompiledMap={compiled.polarMap}
                paramCompiledMap={compiled.paramMap}
                scalarCompiledMap={compiled.scalarMap}
                quiverCompiledMap={compiled.quiverMap}
                tangentResults={polarTangentResults}
                integralResults={polarIntegralResults}
                onAddVis={addPolarVis}
                onUpdateVis={updatePolarVis}
                onRemoveVis={removePolarVis}
                onAddTangent={addPolarTangentForFn}
                onUpdateTangent={(id, patch) =>
                  setPolarTangents((prev) =>
                    prev.map((t) => (t.id === id ? { ...t, ...patch } : t)),
                  )
                }
                onRemoveTangent={(id) =>
                  setPolarTangents((prev) => prev.filter((t) => t.id !== id))
                }
                onAddIntegral={addPolarIntegralForFn}
                onUpdateIntegral={(id, patch) =>
                  setPolarIntegrals((prev) =>
                    prev.map((i) => (i.id === id ? { ...i, ...patch } : i)),
                  )
                }
                onRemoveIntegral={(id) =>
                  setPolarIntegrals((prev) => prev.filter((i) => i.id !== id))
                }
              />
            ) : (
            <>
            {/* Section: Visualizations */}
            <div className="border-b border-text/12 dark:border-white/12 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-text/70">
                  Visualizations
                </h2>
                <span className="text-[11px] text-text/50 tabular-nums">
                  {visualizations.length}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 mb-3">
                {(
                  [
                    "function",
                    "parametric",
                    "contour",
                    "quiver",
                    "heatmap",
                  ] as const
                ).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => addVisualization(kind)}
                    className="px-2 py-1 text-[11px] font-medium border border-text/20 dark:border-white/20 rounded-sm hover:bg-text/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-secondary whitespace-nowrap text-center"
                  >
                    + {KIND_LABELS[kind]}
                  </button>
                ))}
              </div>

              {visualizations.length === 0 && (
                <p className="text-xs text-text/55">
                  No visualizations yet. Add a function, curve, or field above.
                </p>
              )}

              <div className="divide-y divide-text/10 dark:divide-white/10">
                {visualizations.map((item) => {
                  const isHiddenHeatmap =
                    item.kind === "heatmap" &&
                    item.visible &&
                    visibleHeatmapIds[0] !== item.id;

                  return (
                    <div
                      key={item.id}
                      className="py-3 first:pt-1 last:pb-0 space-y-2"
                    >
                      {/* Header row: color picker, name, kind, visibility, delete */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <label className="relative flex items-center cursor-pointer shrink-0">
                            <span className="sr-only">
                              Color for {item.name}
                            </span>
                            <input
                              type="color"
                              value={item.color}
                              onChange={(e) =>
                                updateVis(item.id, { color: e.target.value })
                              }
                              className="h-5 w-5 cursor-pointer rounded-sm border border-text/20 bg-transparent p-0"
                            />
                          </label>
                          <span className="text-xs font-semibold truncate">
                            {item.kind === "function"
                              ? `${item.name}(x)`
                              : item.kind === "parametric"
                                ? `${item.name}(t)`
                                : item.kind === "quiver"
                                  ? `${item.name}(x, y)`
                                  : `${item.name}(x, y)`}
                          </span>
                          <span className="text-[11px] text-text/55">
                            {KIND_LABELS[item.kind]}
                          </span>
                          {isHiddenHeatmap && (
                            <span className="text-[10px] text-amber-600 dark:text-amber-400">
                              obscured
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateVis(item.id, { visible: !item.visible })
                            }
                            aria-pressed={item.visible}
                            className="px-1.5 py-0.5 text-[11px] border border-text/15 dark:border-white/15 rounded-sm text-text/75 hover:bg-text/5 focus-visible:outline-2 focus-visible:outline-secondary"
                          >
                            {item.visible ? "Hide" : "Show"}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeVis(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="px-1.5 py-0.5 text-[11px] text-text/60 hover:text-red-600 dark:hover:text-red-400 focus-visible:outline-2 focus-visible:outline-secondary"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      {/* Expression editors by type */}
                      {item.kind === "function" &&
                        (() => {
                          const c = compiled.realMap.get(item.id);
                          return (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={item.expression}
                                onChange={(e) =>
                                  updateVis(item.id, {
                                    expression: e.target.value,
                                  })
                                }
                                aria-label={`${item.name}(x) expression`}
                                placeholder="e.g. sin(x) + 0.5 * x"
                                className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono focus-visible:outline-2 focus-visible:outline-secondary"
                              />
                              {c?.error ? (
                                <p className="text-[11px] text-red-600 dark:text-red-400">
                                  {c.error}
                                </p>
                              ) : (
                                c?.tex && (
                                  <div className="flex items-center justify-between gap-2 text-xs text-text/80">
                                    <div className="overflow-x-auto min-w-0">
                                      <Tex
                                        math={`${item.name}(x) = ${c.tex}`}
                                        errorColor="#dc2626"
                                      />
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => addTangentForFn(item.id)}
                                        className="text-[11px] text-secondary dark:text-indigo-300 hover:underline whitespace-nowrap"
                                      >
                                        + Tangent
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          addIntegralForFn(item.id)
                                        }
                                        className="text-[11px] text-secondary dark:text-indigo-300 hover:underline whitespace-nowrap"
                                      >
                                        + Integral
                                      </button>
                                    </div>
                                  </div>
                                )
                              )}
                            </div>
                          );
                        })()}

                      {item.kind === "parametric" &&
                        (() => {
                          const c = compiled.paramMap.get(item.id);
                          return (
                            <div className="space-y-1.5">
                              <div className="grid grid-cols-2 gap-1.5">
                                <label className="text-[11px] text-text/70 space-y-0.5">
                                  <span>x(t)</span>
                                  <input
                                    type="text"
                                    value={item.xExpr}
                                    onChange={(e) =>
                                      updateVis(item.id, {
                                        xExpr: e.target.value,
                                      })
                                    }
                                    className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono text-text focus-visible:outline-2 focus-visible:outline-secondary"
                                  />
                                </label>
                                <label className="text-[11px] text-text/70 space-y-0.5">
                                  <span>y(t)</span>
                                  <input
                                    type="text"
                                    value={item.yExpr}
                                    onChange={(e) =>
                                      updateVis(item.id, {
                                        yExpr: e.target.value,
                                      })
                                    }
                                    className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono text-text focus-visible:outline-2 focus-visible:outline-secondary"
                                  />
                                </label>
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                <label className="text-[11px] text-text/70 space-y-0.5">
                                  <span>t min</span>
                                  <input
                                    type="number"
                                    step="0.5"
                                    value={item.tMin}
                                    onChange={(e) =>
                                      updateVis(item.id, {
                                        tMin: Number(e.target.value),
                                      })
                                    }
                                    className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                                  />
                                </label>
                                <label className="text-[11px] text-text/70 space-y-0.5">
                                  <span>t max</span>
                                  <input
                                    type="number"
                                    step="0.5"
                                    value={item.tMax}
                                    onChange={(e) =>
                                      updateVis(item.id, {
                                        tMax: Number(e.target.value),
                                      })
                                    }
                                    className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                                  />
                                </label>
                                <label className="text-[11px] text-text/70 space-y-0.5">
                                  <span>samples</span>
                                  <input
                                    type="number"
                                    min={32}
                                    max={2000}
                                    step={50}
                                    value={item.samples}
                                    onChange={(e) =>
                                      updateVis(item.id, {
                                        samples: Number(e.target.value),
                                      })
                                    }
                                    className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                                  />
                                </label>
                              </div>
                              {c?.error && (
                                <p className="text-[11px] text-red-600 dark:text-red-400">
                                  {c.error}
                                </p>
                              )}
                            </div>
                          );
                        })()}

                      {item.kind === "contour" &&
                        (() => {
                          const c = compiled.scalarMap.get(item.id);
                          return (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={item.expression}
                                onChange={(e) =>
                                  updateVis(item.id, {
                                    expression: e.target.value,
                                  })
                                }
                                aria-label="Contour scalar field f(x, y)"
                                className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono focus-visible:outline-2 focus-visible:outline-secondary"
                              />
                              <div className="grid grid-cols-2 gap-2 text-[11px] text-text/70">
                                <label className="space-y-0.5">
                                  <span className="flex justify-between">
                                    <span>Levels</span>
                                    <span className="tabular-nums">
                                      {item.levels}
                                    </span>
                                  </span>
                                  <Slider
                                    min={3}
                                    max={24}
                                    value={item.levels}
                                    defaultValue={10}
                                    onValueChange={(levels) =>
                                      updateVis(item.id, { levels })
                                    }
                                  />
                                </label>
                                <label className="space-y-0.5">
                                  <span className="flex justify-between">
                                    <span>Width</span>
                                    <span className="tabular-nums">
                                      {item.lineWidth}
                                    </span>
                                  </span>
                                  <Slider
                                    min={1}
                                    max={5}
                                    step={0.5}
                                    value={item.lineWidth}
                                    defaultValue={2}
                                    onValueChange={(lineWidth) =>
                                      updateVis(item.id, { lineWidth })
                                    }
                                  />
                                </label>
                              </div>
                              {c?.error && (
                                <p className="text-[11px] text-red-600 dark:text-red-400">
                                  {c.error}
                                </p>
                              )}
                            </div>
                          );
                        })()}

                      {item.kind === "quiver" &&
                        (() => {
                          const c = compiled.quiverMap.get(item.id);
                          return (
                            <div className="space-y-1.5">
                              <div className="grid grid-cols-2 gap-1.5">
                                <label className="text-[11px] text-text/70 space-y-0.5">
                                  <span>P(x, y)</span>
                                  <input
                                    type="text"
                                    value={item.pExpr}
                                    onChange={(e) =>
                                      updateVis(item.id, {
                                        pExpr: e.target.value,
                                      })
                                    }
                                    className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono text-text focus-visible:outline-2 focus-visible:outline-secondary"
                                  />
                                </label>
                                <label className="text-[11px] text-text/70 space-y-0.5">
                                  <span>Q(x, y)</span>
                                  <input
                                    type="text"
                                    value={item.qExpr}
                                    onChange={(e) =>
                                      updateVis(item.id, {
                                        qExpr: e.target.value,
                                      })
                                    }
                                    className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono text-text focus-visible:outline-2 focus-visible:outline-secondary"
                                  />
                                </label>
                              </div>
                              <div className="grid grid-cols-2 gap-2 text-[11px] text-text/70">
                                <label className="space-y-0.5">
                                  <span className="flex justify-between">
                                    <span>Density</span>
                                    <span className="tabular-nums">
                                      {item.density}
                                    </span>
                                  </span>
                                  <Slider
                                    min={6}
                                    max={26}
                                    value={item.density}
                                    defaultValue={14}
                                    onValueChange={(density) =>
                                      updateVis(item.id, { density })
                                    }
                                  />
                                </label>
                                <label className="space-y-0.5">
                                  <span className="flex justify-between">
                                    <span>Scale</span>
                                    <span className="tabular-nums">
                                      {item.scale.toFixed(1)}
                                    </span>
                                  </span>
                                  <Slider
                                    min={0.3}
                                    max={1.6}
                                    step={0.1}
                                    value={item.scale}
                                    defaultValue={0.9}
                                    onValueChange={(scale) =>
                                      updateVis(item.id, { scale })
                                    }
                                  />
                                </label>
                              </div>
                              <label className="flex items-center gap-1.5 text-[11px] text-text/80 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={item.colorByMagnitude}
                                  onChange={(e) =>
                                    updateVis(item.id, {
                                      colorByMagnitude: e.target.checked,
                                    })
                                  }
                                  className="accent-secondary"
                                />
                                <span>Color arrows by magnitude</span>
                              </label>
                              {c?.error && (
                                <p className="text-[11px] text-red-600 dark:text-red-400">
                                  {c.error}
                                </p>
                              )}
                            </div>
                          );
                        })()}

                      {item.kind === "heatmap" &&
                        (() => {
                          const c = compiled.scalarMap.get(item.id);
                          return (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={item.expression}
                                onChange={(e) =>
                                  updateVis(item.id, {
                                    expression: e.target.value,
                                  })
                                }
                                aria-label="Heatmap scalar field f(x, y)"
                                className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono focus-visible:outline-2 focus-visible:outline-secondary"
                              />
                              <div className="grid grid-cols-2 gap-2 text-[11px] text-text/70">
                                <label className="space-y-0.5">
                                  <span>Colormap</span>
                                  <select
                                    value={item.colormap}
                                    onChange={(e) =>
                                      updateVis(item.id, {
                                        colormap: e.target
                                          .value as HeatmapColormap,
                                      })
                                    }
                                    className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs text-text"
                                  >
                                    <option value="viridis">Viridis</option>
                                    <option value="plasma">Plasma</option>
                                    <option value="coolwarm">Coolwarm</option>
                                    <option value="grayscale">Grayscale</option>
                                  </select>
                                </label>
                                <label className="space-y-0.5">
                                  <span className="flex justify-between">
                                    <span>Opacity</span>
                                    <span className="tabular-nums">
                                      {Math.round(item.opacity * 100)}%
                                    </span>
                                  </span>
                                  <Slider
                                    min={0.1}
                                    max={1}
                                    step={0.05}
                                    value={item.opacity}
                                    defaultValue={0.55}
                                    onValueChange={(opacity) =>
                                      updateVis(item.id, { opacity })
                                    }
                                  />
                                </label>
                              </div>
                              {c?.error && (
                                <p className="text-[11px] text-red-600 dark:text-red-400">
                                  {c.error}
                                </p>
                              )}
                            </div>
                          );
                        })()}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section: Tangents & Derivatives */}
            <div className="border-b border-text/12 dark:border-white/12 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-text/70">
                  Tangents &amp; Derivatives
                </h2>
                <span className="text-[11px] text-text/50 tabular-nums">
                  {tangents.length}
                </span>
              </div>

              {tangents.length === 0 ? (
                <p className="text-xs text-text/55">
                  Switch to Tangent mode and click a curve, or use + Tangent
                  above.
                </p>
              ) : (
                <div className="divide-y divide-text/10 dark:divide-white/10">
                  {tangents.map((tan) => {
                    const fnItem = realFunctions.find(
                      (f) => f.id === tan.functionId,
                    );
                    const deriv = tangentResults.get(tan.id);
                    return (
                      <div
                        key={tan.id}
                        className="py-2.5 first:pt-0 last:pb-0 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tan.enabled}
                              onChange={(e) =>
                                setTangents((prev) =>
                                  prev.map((t) =>
                                    t.id === tan.id
                                      ? { ...t, enabled: e.target.checked }
                                      : t,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: fnItem?.color ?? "#666",
                              }}
                            />
                            <span>{fnItem?.name ?? "f"} tangent</span>
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setTangents((prev) =>
                                prev.filter((t) => t.id !== tan.id),
                              )
                            }
                            className="text-[11px] text-text/60 hover:text-red-600 dark:hover:text-red-400"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                          <label className="flex items-center gap-1.5 text-text/75">
                            <span>x =</span>
                            <input
                              type="number"
                              step="0.1"
                              value={Number(tan.x.toFixed(3))}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (!Number.isFinite(v)) return;
                                setTangents((prev) =>
                                  prev.map((t) =>
                                    t.id === tan.id ? { ...t, x: v } : t,
                                  ),
                                );
                              }}
                              className="w-20 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                            />
                          </label>
                          <div className="text-right tabular-nums text-[11px]">
                            {deriv?.y !== null && deriv?.y !== undefined ? (
                              <span>y = {formatValue(deriv.y, 3)}</span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400">
                                y undef
                              </span>
                            )}
                            <span className="mx-1.5 text-text/30">·</span>
                            {deriv?.differentiable && deriv.slope !== null ? (
                              <span className="font-semibold">
                                {fnItem?.name ?? "f"}&apos; ={" "}
                                {formatValue(deriv.slope, 4)}
                              </span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400">
                                {deriv?.reason ?? "Derivative undefined"}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-text/75">
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tan.showLine}
                              onChange={(e) =>
                                setTangents((prev) =>
                                  prev.map((t) =>
                                    t.id === tan.id
                                      ? { ...t, showLine: e.target.checked }
                                      : t,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span>Line</span>
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tan.showCoords}
                              onChange={(e) =>
                                setTangents((prev) =>
                                  prev.map((t) =>
                                    t.id === tan.id
                                      ? { ...t, showCoords: e.target.checked }
                                      : t,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span>Coords</span>
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tan.showDerivative}
                              onChange={(e) =>
                                setTangents((prev) =>
                                  prev.map((t) =>
                                    t.id === tan.id
                                      ? {
                                          ...t,
                                          showDerivative: e.target.checked,
                                        }
                                      : t,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span>f&apos;(x)</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Section: Definite Integrals */}
            <div className="border-b border-text/12 dark:border-white/12 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-text/70">
                  Definite Integrals
                </h2>
                <span className="text-[11px] text-text/50 tabular-nums">
                  {integrals.length}
                </span>
              </div>

              <p className="text-[11px] text-text/60 mb-2.5 flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-emerald-600/45 border border-emerald-700/50" />
                  Positive
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="inline-block h-2.5 w-2.5 bg-red-600/35 border border-red-700/50"
                    style={{
                      backgroundImage:
                        "repeating-linear-gradient(-45deg, transparent, transparent 2px, rgba(185,28,28,0.45) 2px, rgba(185,28,28,0.45) 3.5px)",
                    }}
                  />
                  Negative (hatched)
                </span>
              </p>

              {integrals.length === 0 ? (
                <p className="text-xs text-text/55">
                  Switch to Integral mode and click two points on a curve, or
                  use + Integral above.
                </p>
              ) : (
                <div className="divide-y divide-text/10 dark:divide-white/10">
                  {integrals.map((item) => {
                    const fnItem = realFunctions.find(
                      (f) => f.id === item.functionId,
                    );
                    const res = integralResults.get(item.id);
                    return (
                      <div
                        key={item.id}
                        className="py-2.5 first:pt-0 last:pb-0 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.enabled}
                              onChange={(e) =>
                                setIntegrals((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, enabled: e.target.checked }
                                      : x,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: fnItem?.color ?? "#666",
                              }}
                            />
                            <Tex
                              math={`I = \\int_{${formatValue(item.a, 2)}}^{${formatValue(item.b, 2)}} ${fnItem?.name ?? "f"}(x)\\,dx`}
                              errorColor="#dc2626"
                              className="text-xs"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setIntegrals((prev) =>
                                prev.filter((x) => x.id !== item.id),
                              )
                            }
                            className="text-[11px] text-text/60 hover:text-red-600 dark:hover:text-red-400"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px] text-text/75">
                          <label className="flex items-center gap-1.5">
                            <span className="whitespace-nowrap shrink-0">
                              a =
                            </span>
                            <input
                              type="number"
                              step="0.1"
                              value={Number(item.a.toFixed(3))}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (!Number.isFinite(v)) return;
                                setIntegrals((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id ? { ...x, a: v } : x,
                                  ),
                                );
                              }}
                              className="w-full min-w-0 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                            />
                          </label>
                          <label className="flex items-center gap-1.5">
                            <span className="whitespace-nowrap shrink-0">
                              b =
                            </span>
                            <input
                              type="number"
                              step="0.1"
                              value={Number(item.b.toFixed(3))}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (!Number.isFinite(v)) return;
                                setIntegrals((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id ? { ...x, b: v } : x,
                                  ),
                                );
                              }}
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                            />
                          </label>
                        </div>

                        {res?.valid ? (
                          <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                            <div>
                              <span className="text-[11px] text-text/60 block">
                                Signed integral
                              </span>
                              <span className="font-semibold">
                                {formatValue(res.signed ?? 0, 5)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] text-text/60 block">
                                Geometric area
                              </span>
                              <span className="font-semibold">
                                {formatValue(res.area ?? 0, 5)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400">
                            {res?.warning ?? "Interval cannot be integrated"}
                          </p>
                        )}

                        <div className="flex gap-3 text-[11px] text-text/75">
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.showSigned}
                              onChange={(e) =>
                                setIntegrals((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, showSigned: e.target.checked }
                                      : x,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span>Label I</span>
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.showArea}
                              onChange={(e) =>
                                setIntegrals((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, showArea: e.target.checked }
                                      : x,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span>Label area</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Section: Extrema, Roots & Intersections */}
            <div className="border-b border-text/12 dark:border-white/12 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-text/70">
                  Critical Points
                </h2>
                <span className="text-[11px] text-text/50 tabular-nums">
                  {extremaItems.length +
                    rootItems.length +
                    intersectionItems.length}
                </span>
              </div>

              {extremaItems.length === 0 &&
              rootItems.length === 0 &&
              intersectionItems.length === 0 ? (
                <p className="text-xs text-text/55">
                  Use Extrema, Roots, or Intersect in the toolbar and click a
                  curve.
                </p>
              ) : (
                <div className="divide-y divide-text/10 dark:divide-white/10">
                  {extremaItems.map((item) => {
                    const fnItem = realFunctions.find(
                      (f) => f.id === item.functionId,
                    );
                    const pts = extremaResults.get(item.id) ?? [];
                    return (
                      <div
                        key={item.id}
                        className="py-2 first:pt-0 last:pb-0 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.enabled}
                              onChange={(e) =>
                                setExtremaItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, enabled: e.target.checked }
                                      : x,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0"
                              style={{
                                backgroundColor: fnItem?.color ?? "#666",
                                clipPath: "polygon(50% 0%, 100% 100%, 0% 100%)",
                              }}
                            />
                            <span>{fnItem?.name ?? "f"} extrema</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1 text-[11px] text-text/70 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.showCoords}
                                onChange={(e) =>
                                  setExtremaItems((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id
                                        ? { ...x, showCoords: e.target.checked }
                                        : x,
                                    ),
                                  )
                                }
                                className="accent-secondary"
                              />
                              <span>Labels</span>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setExtremaItems((prev) =>
                                  prev.filter((x) => x.id !== item.id),
                                )
                              }
                              className="text-[11px] text-text/60 hover:text-red-600 dark:hover:text-red-400"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        {pts.length === 0 ? (
                          <p className="text-[11px] text-text/55">
                            None in visible range.
                          </p>
                        ) : (
                          <ul className="space-y-0.5 text-[11px] tabular-nums text-text/80 pl-5">
                            {pts.map((pt, idx) => (
                              <li key={`${item.id}-${idx}`}>
                                {pt.kind === "max" ? "Max ▲" : "Min ▼"} (
                                {formatValue(pt.x, 3)}, {formatValue(pt.y, 3)})
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}

                  {rootItems.map((item) => {
                    const fnItem = realFunctions.find(
                      (f) => f.id === item.functionId,
                    );
                    const pts = rootResults.get(item.id) ?? [];
                    return (
                      <div
                        key={item.id}
                        className="py-2 first:pt-0 last:pb-0 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.enabled}
                              onChange={(e) =>
                                setRootItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, enabled: e.target.checked }
                                      : x,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0"
                              style={{
                                backgroundColor: fnItem?.color ?? "#666",
                              }}
                            />
                            <span>{fnItem?.name ?? "f"} roots</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1 text-[11px] text-text/70 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.showCoords}
                                onChange={(e) =>
                                  setRootItems((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id
                                        ? { ...x, showCoords: e.target.checked }
                                        : x,
                                    ),
                                  )
                                }
                                className="accent-secondary"
                              />
                              <span>Labels</span>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setRootItems((prev) =>
                                  prev.filter((x) => x.id !== item.id),
                                )
                              }
                              className="text-[11px] text-text/60 hover:text-red-600 dark:hover:text-red-400"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        {pts.length === 0 ? (
                          <p className="text-[11px] text-text/55">
                            None in visible range.
                          </p>
                        ) : (
                          <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] tabular-nums text-text/80 pl-5">
                            {pts.map((pt, idx) => (
                              <li key={`${item.id}-${idx}`}>
                                ({formatValue(pt.x, 3)}, 0)
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}

                  {intersectionItems.map((item) => {
                    const fnA = realFunctions.find(
                      (f) => f.id === item.functionIdA,
                    );
                    const fnB = realFunctions.find(
                      (f) => f.id === item.functionIdB,
                    );
                    const pts = intersectionResults.get(item.id) ?? [];
                    return (
                      <div
                        key={item.id}
                        className="py-2 first:pt-0 last:pb-0 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.enabled}
                              onChange={(e) =>
                                setIntersectionItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, enabled: e.target.checked }
                                      : x,
                                  ),
                                )
                              }
                              className="accent-secondary"
                            />
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              <span
                                className="inline-block h-2 w-2 rotate-45"
                                style={{
                                  backgroundColor: fnA?.color ?? "#666",
                                }}
                              />
                              <span
                                className="inline-block h-2 w-2 rotate-45"
                                style={{
                                  backgroundColor: fnB?.color ?? "#666",
                                }}
                              />
                            </span>
                            <span>
                              {fnA?.name ?? "f"} ∩ {fnB?.name ?? "g"}
                            </span>
                          </label>
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1 text-[11px] text-text/70 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.showCoords}
                                onChange={(e) =>
                                  setIntersectionItems((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id
                                        ? { ...x, showCoords: e.target.checked }
                                        : x,
                                    ),
                                  )
                                }
                                className="accent-secondary"
                              />
                              <span>Labels</span>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setIntersectionItems((prev) =>
                                  prev.filter((x) => x.id !== item.id),
                                )
                              }
                              className="text-[11px] text-text/60 hover:text-red-600 dark:hover:text-red-400"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        {pts.length === 0 ? (
                          <p className="text-[11px] text-text/55">
                            None in visible range.
                          </p>
                        ) : (
                          <ul className="space-y-0.5 text-[11px] tabular-nums text-text/80 pl-5">
                            {pts.map((pt, idx) => (
                              <li key={`${item.id}-${idx}`}>
                                ({formatValue(pt.x, 3)}, {formatValue(pt.y, 3)})
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </>
            )}

            {/* Section: Display & Snapping */}
            <div className="p-3.5 space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-text/70">
                Display &amp; Snapping
              </h2>

              <label className="block space-y-1 text-xs text-text/80">
                <span className="flex items-center justify-between">
                  <span>Snap threshold</span>
                  <span className="tabular-nums text-text/65">
                    {snapping.thresholdPx} px
                  </span>
                </span>
                <Slider
                  min={6}
                  max={60}
                  step={2}
                  value={snapping.thresholdPx}
                  defaultValue={24}
                  onValueChange={(thresholdPx) =>
                    setSnapping((prev) => ({
                      ...prev,
                      thresholdPx,
                    }))
                  }
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-text/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={snapping.showCoords}
                  onChange={(e) =>
                    setSnapping((prev) => ({
                      ...prev,
                      showCoords: e.target.checked,
                    }))
                  }
                  className="accent-secondary"
                />
                <span>Show snapped coordinates</span>
              </label>

              <div className="pt-1 text-[11px] text-text/50">
                Renderer:{" "}
                {backend === "webgpu"
                  ? "WebGPU"
                  : backend === "webgl2"
                    ? "WebGL2"
                    : "Initializing…"}
              </div>
            </div>
          </aside>
        )}
      </div>
    </main>
  );
}
