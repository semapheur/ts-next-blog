"use client";

import {
  memo,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Gpu2dPlot } from "lib/controller/gpu2dPlotController";
import ComplexControlsPanel from "lib/components/ComplexControlsPanel";
import PolarControlsPanel from "lib/components/PolarControlsPanel";
import CanvasMathInput from "lib/components/math/CanvasMathInput";
import InlineParameterSliders from "lib/components/math/InlineParameterSliders";
import RampSelect from "lib/components/RampSelect";
import Slider from "lib/components/Slider";
import Tex from "lib/components/Tex";
import { parse as parseMathExpr } from "mathjs";
import PlotDisplaySettingsSection from "lib/components/plot/PlotDisplaySettingsSection";
import { AxisScalingControls3D } from "lib/components/plot/AxisScalingControls";
import {
  AXIS_SCALE_STORAGE_KEYS,
  DEFAULT_AXIS_SCALING_2D,
  DEFAULT_AXIS_SCALING_3D,
  displayToMath,
  displayToMath3D,
  isAnyAxisNonlinear2D,
  isAnyAxisNonlinear3D,
  loadAxisScaling2D,
  loadAxisScaling3D,
  mapLineVertices3D,
  mapPickableTris3D,
  mapSurfaceVertices3D,
  mathBoundsToDisplayBounds3D,
  mathToDisplay,
  mathToDisplay3D,
  remapBounds3DForAxisChange,
  remapViewTransformForAxisChange,
  saveAxisScaling2D,
  saveAxisScaling3D,
  transformDirection2D,
  type AxisScaling2D,
  type AxisScaling3D,
} from "lib/graphing/axisScaling";
import PlotExpressionsSection, {
  type CodomainLegendMeta,
  type Plot2dAddKind,
  type Plot2dAddOptions,
} from "lib/components/plot/PlotExpressionsSection";
import PlotTopToolbar, {
  type ToolbarModeOption,
} from "lib/components/plot/PlotTopToolbar";
import {
  PlotAddMenu,
  PlotColorSwatch,
  PlotExpandButton,
  PlotMoveButtons,
  PlotNumField,
  PlotRemoveButton,
  PlotSection,
  PlotSegmented,
  PlotVisibilityButton,
} from "lib/components/plot/PlotUiPrimitives";
import {
  PlotColormapLegendOverlay,
  PlotDerivedCurveLegendOverlay,
  type DerivedCurveLegendEntry,
} from "lib/components/plot/PlotViewportOverlays";
import { operatorLineDashPeriod } from "lib/graphing/univariateCalculus";
import { useUnivariateOperatorsAsync } from "lib/graphing/useUnivariateOperatorAsync";
import { MathKeyboardProvider } from "lib/components/math/MathKeyboardContext";
import MathKeyboardTray from "lib/components/math/MathKeyboardTray";
import PlotWorkspaceShell from "lib/components/plot/PlotWorkspaceShell";
import {
  PLOT_EXPORT_FORMATS,
  type PlotExportFormat,
} from "lib/graphing/plotExport";
import {
  DEFAULT_PARAM_CONFIG,
  extractParametersFromExpression,
  extractParametersFromExpressions,
  useExpressionParameters,
  type ParameterStoreController,
} from "lib/mathEditor/mathParameters";
import type { MathExprContextKind } from "lib/mathEditor/mathCatalog";
import {
  computeCurveIntegrals3D,
  computeDoubleIntegral3D,
  computeSurfaceFlux3D,
  computeSurfaceIntegralDomain3D,
  computeSurfaceLineIntegral3D,
  computeVectorLineIntegral3D,
  computeVolumeIntegral3D,
  detectCriticalPoints3D,
  evaluateCurveDiffPoint3D,
  evaluateDivergence3D,
  evaluateSurfaceDiffPoint,
  evaluateVectorFieldDiffPoint3D,
  sampleCurlField3D,
  sampleDivergenceVolume3D,
  sampleSurfaceGradientField,
} from "lib/graphing/plot3dCalculus";
import {
  collectSelectableHandles3D,
  pushBoxOverlay3D,
  pushCylinderOverlay3D,
  pushSphereOverlay3D,
  renderCriticalPointsOverlay,
  renderCurlFieldOverlay,
  renderCurveCalculusOverlay,
  renderDivergenceVolumeOverlay,
  renderFluxSurfaceOverlay,
  renderGradientFieldOverlay,
  renderPlanarPolygonAndVolumeOverlay,
  renderSurfaceDiffPointOverlay,
  renderSurfaceLineIntegralOverlay,
  renderVectorFieldDiffPointsOverlay,
  renderVectorFieldDynamicalSystemOverlay,
  renderVectorFieldLineIntegralOverlay,
  resolveSelectedHandleWorldPos,
  type CalculusOverlayCollectors,
} from "lib/graphing/plot3dCalculusGeometry";
import {
  computeOde3DFlowArrows,
  extractNullsurfaceMesh3D,
  findEquilibria3D,
  integrateDynamicSystem3D,
  makeDefaultVectorFieldDynamicalSystem3D,
  type EquilibriumAnalysis3D,
  type Ode3DFlowArrow,
  type Ode3DIntegrationResult,
} from "lib/graphing/plot3dOdeEngine";
import {
  VectorFieldDynamicalSystemSection3D,
  type Dynamics3DTrayView,
} from "lib/components/plot/Plot3DDynamicalSystemControls";
import { Plot3DDynamicsTray } from "lib/components/plot/Plot3DDynamicsTray";
import {
  buildPoincareBasis,
  computeInvariantManifolds3D,
  computeLocalStretchingRates,
  extractPoincareCrossingsFromPoints,
  makeDefaultBifurcation3D,
  makeDefaultManifolds3D,
  makeDefaultPoincare3D,
  type InvariantManifolds3DResult,
  type PoincareCrossing3D,
  type StrangeAttractorPreset3D,
} from "lib/graphing/plot3dDynamicsEngine";
import {
  usePlot3dDynamicsJobs,
  type Dynamics3DItemResults,
} from "lib/graphing/usePlot3dDynamicsJobs";
import type { Dynamics3DWorkerJob } from "lib/graphing/plot3dDynamicsWorkerProtocol";
import {
  buildGizmoMesh3D,
  buildPointPlaneCrosshairs3D,
  computeGizmoScale,
  dragRayOnPlane,
  evaluateSurfaceTangents3D,
  isPointerInGizmoArea,
  pickGizmoHandle,
  projectPointOntoCurve3D,
  projectPointOntoParametricSurface3D,
  projectPointOntoPolyline3D,
  solveGizmoWorldTarget,
  stepParametricAxisDragContinuous,
} from "lib/graphing/plot3dGizmo";
import {
  SurfaceCalculusSections3D,
  ParametricSurfaceCalculusSections3D,
  CurveCalculusSections3D,
  VectorFieldCalculusSections3D,
  type PerItemCalculusResults3D,
} from "lib/components/plot/Plot3DCalculusControls";
import {
  buildAxesAndGrid3D,
  buildComplex3DSurfaceGeometry,
  buildComplexFractal3DSurfaceGeometry,
  buildExplicitSurfaceGeometry,
  buildParametricCurveGeometry,
  buildParametricSurfaceGeometry,
  buildQuiver3DGeometryWithRange,
  concatFloat32,
  evaluateComplexHeight,
  intersectRayPlaneZ,
  LineBufferBuilder,
  pickScene3D,
  selectBackWalls3D,
  SurfaceMeshBuilder,
  type PickableCurve,
  type PickableSurface,
} from "lib/graphing/plot3dGeometry";
import {
  boundsApproxEqual,
  clampPowerOf2Resolution3D,
  compileExplicitSurfaceExpr,
  compileParametricCurveComponent,
  compileParametricSurfaceComponent,
  compileScalarField3D,
  computeDynamicBounds3D,
  detectNearestAxis3D,
  detectShiftPanAxis,
  formatCoordReadout3D,
  fromNativeCoords3D,
  getAxisSegments3D,
  getCameraBasis,
  getMeshResolutionRange3D,
  getViewProjectionMatrix,
  orbitCamera3D,
  panCamera3D,
  panCamera3DXY,
  panCamera3DZ,
  projectWorldToScreen,
  sampleColormap3D,
  scaleBoundsAlongAxis,
  screenToRay3D,
  snapPowerOf2Exp3D,
  v3Add,
  v3Normalize,
  v3Scale,
  zoomCamera3D,
  type Axis3D,
} from "lib/graphing/plot3dMath";
import { getRampDef, rampCss } from "lib/graphing/ramp";
import {
  DEFAULT_BOUNDS_3D,
  DEFAULT_CAMERA_3D,
  DEFAULT_COMPLEX_3D_CONFIG,
  ensureItemCalculusDefaults3D,
  INITIAL_PLOT3D_ITEMS,
  migrateLegacyCalculus3DState,
  PLOT3D_PRESETS,
  type AxisLayout3D,
  type Bounds3D,
  type Camera3D,
  type Complex3DConfig,
  type ComplexDimension,
  type CoordSystem3D,
  type CriticalPoint3D,
  type CurlFieldSample3D,
  type CurveDiffPointResult3D,
  type CurveIntegralsResult3D,
  type DiffPointResult3D,
  type DivergenceVolumeData3D,
  type DomainMode3D,
  type ExplicitSurface3DItem,
  type GizmoAxisHandle,
  type GizmoConfig3D,
  type IntegralResult3D,
  type InteractionMode3D,
  type ParametricCurve3DItem,
  type ParametricSurface3DItem,
  type PickHit3D,
  type PinnedPoint3D,
  type Plot3DItem,
  type Plot3DSceneData,
  type ProjectionMode3D,
  type SelectedHandle3D,
  type SurfaceColormap3D,
  type SurfaceGradientSample3D,
  type SurfaceRenderStyle3D,
  type Vec3,
  type Vector3DItem,
  type VectorField3DItem,
  type VectorFieldDiffPointResult3D,
  type WorkspaceTab,
} from "lib/graphing/plot3dTypes";
import { Vector3DControls } from "lib/components/plot/Vector3DControls";
import {
  buildVector3DSceneGeometry,
  makeDefaultVector3DItem,
  resolveVector3DSystem,
  vector3DMagnitude,
} from "lib/graphing/vector3dEngine";
import PdeControls from "lib/components/plot/PdeControls";
import PdePlaybackBar from "lib/components/plot/PdePlaybackBar";
import { buildPdeSceneGeometry } from "lib/graphing/pdeGeometry";
import {
  computePdeSolverHash,
  makeDefaultPde3DItem,
  pdeWorldToNormalized,
  type Pde3DItem,
  type PdeSolutionField,
} from "lib/graphing/pdeTypes";
import { usePdeJobs, type PdeJobStatus } from "lib/graphing/usePdeJobs";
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
  buildFractalScenePayload,
  compileComplexFractal,
  DEFAULT_COMPLEX_FRACTAL_CONFIG,
  evaluateFractal3DHeight,
  evaluateFractalPoint,
  FRACTAL_RESERVED_SYMBOLS,
  getFractalPresetById,
  makeFractalConfigFromPreset,
  type CompiledComplexFractal,
} from "lib/graphing/complexFractals";
import {
  DEFAULT_COMPLEX_EXPRESSION,
  DEFAULT_COMPLEX_FEATURE_CONFIG,
  DEFAULT_COMPLEX_INSPECTION_CONFIG,
  DEFAULT_COMPLEX_INTEGRATION_CONFIG,
  DEFAULT_COMPLEX_NUMBERS,
  DEFAULT_COMPLEX_NUMBERS_GUIDE_CONFIG,
  DEFAULT_COMPLEX_OPERATION_CONFIG,
  DEFAULT_COMPLEX_RENDER_CONFIG,
  COMPLEX_NUMBER_PALETTE,
  type Complex,
  type ComplexContourItem,
  type ComplexContourResult,
  type ComplexContourTool,
  type ComplexFeature,
  type ComplexFeatureConfig,
  type ComplexFractalConfig,
  type ComplexInspectionConfig,
  type ComplexIntegrationConfig,
  type ComplexNumberObject,
  type ComplexNumbersGuideConfig,
  type ComplexOperationConfig,
  type ComplexPinPoint,
  type ComplexRenderConfig,
  type ComplexViewportBounds,
  type ComplexWorkspaceMode,
} from "lib/graphing/complexTypes";
import {
  evaluateComplexOperation,
  makeNextComplexLabel,
  resolveAllComplexNumbers,
  sanitizeComplexLabel,
} from "lib/graphing/complexNumbers";
import {
  buildComplexNumbers2DGeometry,
  buildComplexNumbers3DBaseGeometry,
} from "lib/graphing/complexNumberGeometry";
import {
  compileScalarFieldToGpu,
  estimateScalarRange,
  type CompiledGpuScalarExpr,
} from "lib/graphing/contourShaders";
import {
  buildContourSegmentsWithRange,
  buildHeatmapTexture,
  buildIntegralFillTriangles,
  buildQuiverSegmentsWithRange,
  compileParametricFunction,
  compileRealFunction,
  compileScalarField,
  normalizeRampId,
  computeAxisTicks,
  computeDefiniteIntegral,
  computeDerivative,
  detectNearestAxis2D,
  findClosestSnapPoint,
  findExtrema,
  findInflections,
  findIntersections,
  findRoots,
  formatValue,
  getAxisScreenPositions2D,
  getWorldBounds,
  sampleParametricCurve,
  sampleRealFunction,
  scaleTransformAxisAtPoint,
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
  BIVARIATE_POINT_COLORS,
  DEFAULT_BIVARIATE_GRADIENT_FIELD,
  DEFAULT_VECTOR_FIELD_CURL,
  DEFAULT_VECTOR_FIELD_DIVERGENCE,
  computeInspectArrowScreen,
  createCurlEvaluator,
  createDivergenceEvaluator,
  createGradientFieldEvaluators,
  evaluateBivariateDiff,
  evaluateVectorFieldInspect,
  formatDiffCompactReadout,
  formatVectorFieldCompactReadout,
  isBivariateDiffEnabled,
  nextBivariatePointLabel,
  resolveScalarDisplayRange,
  type BivariateDiffResult,
  type VectorFieldInspectResult,
} from "lib/graphing/bivariateCalculus";
import {
  BIVARIATE_INTEGRATION_COLORS,
  applyBivariateIntegrationHandleDrag,
  buildBivariateIntegrationOverlayGeometry,
  computeBivariateIntegrals,
  hasAnyBivariateIntegrationEnabled,
  hitTestBivariateIntegrationHandle,
  isSameBivariateIntegrationHandle,
  triangulatePolygon2D,
  type BivariateIntegrationHandle,
  type BivariateIntegrationOverlay2D,
  type BivariateIntegrationResult,
} from "lib/graphing/bivariateIntegration";
import {
  DEFAULT_QUIVER_SETTINGS,
  DEFAULT_STREAMLINE_SETTINGS,
  buildStreamlineSegmentsWithRange,
} from "lib/graphing/streamlines";
import {
  DEFAULT_DYNAMIC_SYSTEM_SETTINGS,
  DEFAULT_ODE_SOLVER_SCALAR,
  DEFAULT_SCALAR_ODE_SETTINGS,
  DEFAULT_VECTOR_FIELD_DYNAMICAL_SYSTEM,
  EQUILIBRIUM_COLORS,
  ODE_IC_COLORS,
  buildNullclineSegments,
  buildSlopeFieldSegments,
  computeOdeFlowArrows,
  findEquilibria,
  formatEquilibriumCompactReadout,
  integrateDynamicSystem,
  integrateScalarOde,
  nextOdeIcLabel,
  resolveRealFunctionOde,
  resolveVectorFieldDynamicalSystem,
  type EquilibriumAnalysis,
  type OdeIntegrationResult,
} from "lib/graphing/odeEngine";
import {
  DEFAULT_DISCRETE_ATTRACTOR,
  DEFAULT_DISCRETE_BASINS,
  DEFAULT_DISCRETE_MAP_SETTINGS,
  DEFAULT_DISCRETE_PERIODIC,
  DISCRETE_STABILITY_COLORS,
  DISCRETE_STABILITY_SHAPES,
  HENON_DEFAULT_PARAMETERS,
  formatDiscreteMultiplierReadout,
  iterateDiscreteOrbit,
  makeDefaultDiscreteMapItem,
  type BasinLegendEntry,
  type DiscreteAttractorPreset2D,
  type DiscreteLyapunovResult,
  type DiscreteOrbitResult,
  type PeriodicOrbitAnalysis,
} from "lib/graphing/discreteMapEngine";
import {
  useDiscreteMapJobs,
  type DiscreteMapJobStatus,
} from "lib/graphing/useDiscreteMapJobs";
import {
  clampOdeOrder,
  clampPhaseAxes,
  computeHigherOrderPhaseArrows,
  integrateHigherOrderOde,
  makeDefaultHigherOrderOdeItem,
  parseAndCompileHigherOrderOde,
  resizeHigherOrderValues,
  resizeVisibleDerivatives,
  type HigherOrderOdeIntegrationResult,
  type ParsedHigherOrderOde,
} from "lib/graphing/higherOrderOdeEngine";
import {
  buildVector2DScenePrimitives,
  hitTestVectorHandle,
  makeDefaultVector2DItem,
  projectVector2DPrimitivesToScreen,
  resolveVectorSystem,
  type Vector2DHandleHit,
} from "lib/graphing/vector2dEngine";
import {
  buildCombinedResidualEvaluator,
  buildCombinedResidualGpuExpr,
  buildNonlinearSystemCurveSets,
  buildNonlinearSystemScenePrimitives,
  hitTestNonlinearSolution,
  makeDefaultNonlinearSystemItem,
  projectNonlinearPrimitivesToScreen,
  type NonlinearSolutionHit,
} from "lib/graphing/nonlinearSystemEngine";
import { useNonlinearSystemsAsync } from "lib/graphing/useNonlinearSystemAsync";
import { NonlinearSolutionTooltip } from "lib/components/plot/NonlinearSolutionTooltip";
import {
  DARK_THEME_PALETTE,
  DEFAULT_CURVE_COLORS,
  LIGHT_THEME_PALETTE,
  hexToRgba,
  mixRgba,
  type AngleUnit,
  type AxisLayout,
  type BivariateInspectionPoint,
  type ColormapLegendEntry,
  type ContourGpuLayer,
  type ContourPlotItem,
  type CoordinateSystem,
  type DiscreteMapItem,
  type ExtremumItem,
  type ExtremumPoint,
  type HeatmapGpuData,
  type Vector2DItem,
  type HeatmapItem,
  type HigherOrderOdeInitialCondition,
  type HigherOrderOdeItem,
  type InflectionItem,
  type InflectionPoint,
  type IntegralItem,
  type InteractionMode,
  type IntersectionItem,
  type IntersectionPoint,
  type NonlinearSystemItem,
  type OdeInitialCondition,
  type ParametricCurveItem,
  type PlotSceneData,
  type PolarDerivativeResult,
  type PolarFunctionItem,
  type PolarIntegralItem,
  type PolarIntegralResult,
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
      kind: "complexNumber";
      pointerId: number;
      numberId: string;
    }
  | {
      kind: "bivariateInspect";
      pointerId: number;
      functionId: string;
      pointId: string;
    }
  | {
      kind: "bivariateIntegration";
      pointerId: number;
      handle: BivariateIntegrationHandle;
    }
  | {
      kind: "odeIC";
      pointerId: number;
      itemId: string;
      icId: string;
    }
  | {
      kind: "vectorHandle";
      pointerId: number;
      vectorId: string;
      part: "tip" | "origin";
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
  gpu?: CompiledGpuScalarExpr | null;
  tex: string;
  error: string | null;
}

interface CompiledQuiverCache {
  pExpr: string;
  qExpr: string;
  pEval: Scalar2DEvaluator | null;
  qEval: Scalar2DEvaluator | null;
  divEval: Scalar2DEvaluator | null;
  curlEval: Scalar2DEvaluator | null;
  pTex: string;
  qTex: string;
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

const FUNCTION_NAMES = ["f", "g", "h", "p", "q", "r", "s", "u"];
const EMPTY_POLAR_FUNCTIONS: PolarFunctionItem[] = [];
const EMPTY_POLAR_TANGENTS: PolarTangentItem[] = [];
const EMPTY_POLAR_INTEGRALS: PolarIntegralItem[] = [];
const EMPTY_POLAR_TANGENT_RESULTS = new Map<string, PolarDerivativeResult>();
const EMPTY_POLAR_INTEGRAL_RESULTS = new Map<string, PolarIntegralResult>();
const EMPTY_COMPLEX_FEATURES: ComplexFeature[] = [];
const EMPTY_CONTOUR_RESULTS = new Map<string, ComplexContourResult>();
const NOOP = () => {};

function stripAxisScale(cam: Camera3D): Camera3D {
  if (!cam.axisScale) return cam;
  const { axisScale: _ignored, ...rest } = cam;
  return rest;
}

function drawIndicatorArrow(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  color: string,
  headLen = 9,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 6) return null;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const w = headLen * 0.52;
  return (
    <g>
      <line
        x1={ax}
        y1={ay}
        x2={bx}
        y2={by}
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <polygon
        points={`${bx},${by} ${bx - ux * headLen + px * w},${by - uy * headLen + py * w} ${bx - ux * headLen - px * w},${by - uy * headLen - py * w}`}
        fill={color}
      />
    </g>
  );
}

type ExprInputMode3D = "canvas" | "raw";

function tryExprToTex(expr: string): string | null {
  const trimmed = expr.trim();
  if (!trimmed) return null;
  try {
    return parseMathExpr(trimmed).toTex({ parenthesis: "auto" });
  } catch {
    return null;
  }
}

function kindTag3D(kind: Plot3DItem["kind"]): string {
  switch (kind) {
    case "surface":
      return "Surface";
    case "parametricSurface":
      return "Param surf";
    case "curve":
      return "Curve 3D";
    case "quiver":
      return "Vector field";
    case "vector":
      return "Vector 3D";
    case "pde":
      return "PDE";
  }
}

function ExpressionField3D({
  mode,
  value,
  onChange,
  ariaLabel,
  keyboardLabel,
  placeholder,
  hasError = false,
}: {
  mode: ExprInputMode3D;
  value: string;
  onChange: (next: string) => void;
  ariaLabel: string;
  keyboardLabel: string;
  placeholder?: string;
  hasError?: boolean;
}) {
  if (mode === "raw") {
    return (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        className={`min-w-0 flex-1 rounded-sm border bg-primary px-2 py-1 font-mono text-xs text-text focus:border-secondary focus:outline-none transition-colors ${
          hasError
            ? "border-red-500/70 dark:border-red-400/70"
            : "border-text/20 dark:border-white/20"
        }`}
      />
    );
  }
  return (
    <CanvasMathInput
      ariaLabel={ariaLabel}
      keyboardLabel={keyboardLabel}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      hasError={hasError}
      compact={true}
    />
  );
}

function SliderRow3D({
  label,
  value,
  defaultValue,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
      <span className="flex justify-between">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-text/85">
          {format ? format(value) : value.toFixed(2)}
        </span>
      </span>
      <Slider
        min={min}
        max={max}
        step={step}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onChange}
      />
    </label>
  );
}

function CheckRow3D({
  label,
  checked,
  onChange,
  count,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  count?: number;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-text/80 select-none">
      <span className="flex items-center gap-2 min-w-0">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="accent-secondary shrink-0"
        />
        <span className="truncate">{label}</span>
      </span>
      {count !== undefined && count > 0 && (
        <span className="font-mono text-[10.5px] tabular-nums text-text/55 shrink-0">
          {count}
        </span>
      )}
    </label>
  );
}

function compileBound1D(
  raw: string,
  _varName: "x" | "u",
  paramValues: Record<string, number>,
): ((val: number) => number) | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const mapped = trimmed.replace(/\b(u|t)\b/g, "x");
  const compiled = compileScalarField3D(mapped, paramValues);
  if (!compiled.fn) return undefined;
  const fn = compiled.fn;
  return (val: number) => fn(val, 0, 0);
}

function isCurveBoundHandle3D(handle: SelectedHandle3D): boolean {
  return (
    handle.kind === "curveDiffPoint" ||
    handle.kind === "curveIntegralBound" ||
    handle.kind === "surfaceLineBound" ||
    handle.kind === "vectorFieldLineBound"
  );
}

function isInspectionPointHandle3D(handle: SelectedHandle3D): boolean {
  return (
    handle.kind === "surfaceDiffPoint" ||
    handle.kind === "paramSurfaceDiffPoint" ||
    handle.kind === "vectorFieldDiffPoint" ||
    handle.kind === "vectorFieldOdeIC"
  );
}

function handlesEqual3D(
  a: SelectedHandle3D | null,
  b: SelectedHandle3D | null,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind || a.itemId !== b.itemId) return false;
  if ("pointId" in a && "pointId" in b) return a.pointId === b.pointId;
  if ("icId" in a && "icId" in b) return a.icId === b.icId;
  if ("index" in a && "index" in b) return a.index === b.index;
  if ("bound" in a && "bound" in b) return a.bound === b.bound;
  if ("corner" in a && "corner" in b) return a.corner === b.corner;
  if ("probeId" in a && "probeId" in b) return a.probeId === b.probeId;
  if ("axis" in a && "axis" in b) return a.axis === b.axis;
  if (
    a.kind === "vectorFieldPoincareCenter" ||
    a.kind === "vectorFieldPoincareNormal" ||
    a.kind === "vector3dTip" ||
    a.kind === "vector3dOrigin"
  ) {
    return true;
  }
  return false;
}

function getGizmoConfigForHandle3D(
  handle: SelectedHandle3D,
  diffResults: Map<string, DiffPointResult3D>,
  coordSystem3d: CoordSystem3D,
): GizmoConfig3D {
  if (handle.kind === "surfaceDiffPoint") {
    if (coordSystem3d === "cartesian") return { mode: "surfaceXY" };
    const r = diffResults.get(`${handle.itemId}:${handle.pointId}`);
    if (r?.tangentU && r?.tangentV) {
      return { mode: "parametricUV", dirU: r.tangentU, dirV: r.tangentV };
    }
    return { mode: "surfaceXY" };
  }
  if (handle.kind === "paramSurfaceDiffPoint") {
    const r = diffResults.get(`${handle.itemId}:${handle.pointId}`);
    if (r?.tangentU && r?.tangentV) {
      return { mode: "parametricUV", dirU: r.tangentU, dirV: r.tangentV };
    }
    return {
      mode: "parametricUV",
      dirU: { x: 1, y: 0, z: 0 },
      dirV: { x: 0, y: 1, z: 0 },
    };
  }
  if (
    handle.kind === "surfaceLineVertex" ||
    handle.kind === "surfaceDoublePolyVertex" ||
    handle.kind === "surfaceScalarPolyVertex"
  ) {
    return { mode: "surfaceXY" };
  }
  return { mode: "full" };
}

function formatHandleDragReadout(
  handle: SelectedHandle3D,
  world: Vec3,
  extra?: string,
): string {
  const base = `(${world.x.toFixed(3)}, ${world.y.toFixed(3)}, ${world.z.toFixed(3)})`;
  const kindLabel =
    handle.kind === "pdeProbe"
      ? "Probe"
      : handle.kind === "pdeSlice"
        ? `Slice ${handle.axis.toUpperCase()}`
        : handle.kind === "vector3dTip"
          ? "Tip"
          : handle.kind === "vector3dOrigin"
            ? "Origin"
            : handle.kind === "vectorFieldOdeIC"
              ? "IC"
              : handle.kind === "vectorFieldPoincareCenter"
                ? "Poincaré center"
                : handle.kind === "vectorFieldPoincareNormal"
                  ? "Poincaré normal"
                  : handle.kind === "surfaceDiffPoint" ||
                      handle.kind === "paramSurfaceDiffPoint" ||
                      handle.kind === "curveDiffPoint" ||
                      handle.kind === "vectorFieldDiffPoint"
                    ? "Point"
                    : handle.kind === "surfaceLineVertex" ||
                        handle.kind === "vectorFieldLineVertex"
                      ? `V${handle.index + 1}`
                      : handle.kind === "surfaceDoublePolyVertex" ||
                          handle.kind === "surfaceScalarPolyVertex"
                        ? `P${handle.index + 1}`
                        : handle.kind === "surfaceLineBound" ||
                            handle.kind === "curveIntegralBound" ||
                            handle.kind === "vectorFieldLineBound"
                          ? handle.bound === "a"
                            ? "Bound a"
                            : "Bound b"
                          : handle.corner === "min"
                            ? "Min corner"
                            : "Max corner";
  return extra ? `${kindLabel} · ${base} · ${extra}` : `${kindLabel} · ${base}`;
}

function buildSurfacePosFn(
  item: ExplicitSurface3DItem | ParametricSurface3DItem,
  surfaceEvals: Map<string, (u: number, v: number) => number>,
  paramSurfEvals: Map<
    string,
    {
      f1: (u: number, v: number) => number;
      f2: (u: number, v: number) => number;
      f3: (u: number, v: number) => number;
    }
  >,
  coordSystem3d: CoordSystem3D,
): {
  surfaceKind: "surface" | "parametricSurface";
  explicitCartesianFn?: (x: number, y: number) => number;
  posFn: (u: number, v: number) => Vec3;
  uSpan: number;
  vSpan: number;
  flipNormal: boolean;
} | null {
  const uSpan = Math.max(1e-6, item.uMax - item.uMin);
  const vSpan = Math.max(1e-6, item.vMax - item.vMin);
  if (item.kind === "surface") {
    const ev = surfaceEvals.get(item.id);
    if (!ev) return null;
    if (coordSystem3d === "cylindrical") {
      return {
        surfaceKind: "surface",
        posFn: (u, v) => {
          const val = ev(u, v);
          return item.cylindricalSolveFor === "r"
            ? fromNativeCoords3D(val, u, v, "cylindrical")
            : fromNativeCoords3D(u, v, val, "cylindrical");
        },
        uSpan,
        vSpan,
        flipNormal: false,
      };
    }
    if (coordSystem3d === "spherical") {
      return {
        surfaceKind: "surface",
        posFn: (u, v) => fromNativeCoords3D(ev(u, v), u, v, "spherical"),
        uSpan,
        vSpan,
        flipNormal: false,
      };
    }
    return {
      surfaceKind: "surface",
      explicitCartesianFn: ev,
      posFn: (u, v) => ({ x: u, y: v, z: ev(u, v) }),
      uSpan,
      vSpan,
      flipNormal: false,
    };
  }
  const ev = paramSurfEvals.get(item.id);
  if (!ev) return null;
  return {
    surfaceKind: "parametricSurface",
    posFn: (u, v) =>
      fromNativeCoords3D(ev.f1(u, v), ev.f2(u, v), ev.f3(u, v), coordSystem3d),
    uSpan,
    vSpan,
    flipNormal: Boolean(item.flipNormal),
  };
}

interface Plot3dSidebarProps {
  coordSystem3d: CoordSystem3D;
  angleUnit: AngleUnit;
  axisLayout3d: AxisLayout3D;
  onAxisLayoutChange: (layout: AxisLayout3D) => void;
  axisScaling3d?: AxisScaling3D;
  onChangeAxisScaling3d?: (next: AxisScaling3D) => void;
  axisScaling3dNotice?: string | null;
  projection3d: ProjectionMode3D;
  onProjectionChange: (mode: ProjectionMode3D) => void;
  showColormapLegend: boolean;
  onToggleColormapLegend: (show: boolean) => void;
  colormapLegends: ColormapLegendEntry[];
  onExport: (format: PlotExportFormat) => void | Promise<void>;
  domainMode: DomainMode3D;
  bounds: Bounds3D;
  activeBounds: Bounds3D;
  items: Plot3DItem[];
  selectedItemId: string | null;
  expandedIds: Set<string>;
  onToggleExpanded: (id: string) => void;
  itemErrors: Map<string, string>;
  calcResults: PerItemCalculusResults3D;
  selectedHandle: SelectedHandle3D | null;
  onSelectHandle: (h: SelectedHandle3D | null) => void;
  ode3dTrajectories: Map<
    string,
    { result: Ode3DIntegrationResult; arrows: Ode3DFlowArrow[] }
  >;
  ode3dEquilibria: Map<string, EquilibriumAnalysis3D[]>;
  ode3dPoincareCrossings: Map<string, PoincareCrossing3D[]>;
  dynamics3dResults: Map<string, Dynamics3DItemResults>;
  dynamics3dGpuAvailable: boolean;
  paramValues: Record<string, number>;
  onRunDynamics3dJob: (
    job: Dynamics3DWorkerJob,
    backend: "auto" | "worker" | "gpu",
  ) => void;
  onCancelDynamics3dJob: (
    itemId: string,
    kind: Dynamics3DWorkerJob["kind"],
  ) => void;
  onOpenDynamics3dTray: (
    itemId: string,
    view: Dynamics3DTrayView,
    sliceKind?: "basin" | "ftle",
  ) => void;
  onApplyDynamics3dPreset: (
    itemId: string,
    preset: StrangeAttractorPreset3D,
  ) => void;
  selectedEquilibrium: { itemId: string; eqIndex: number } | null;
  onSelectEquilibrium: (t: { itemId: string; eqIndex: number } | null) => void;
  hoveredCriticalPoint: { itemId: string; cpId: string } | null;
  onHoverCriticalPoint: (cp: { itemId: string; cpId: string } | null) => void;
  pins: PinnedPoint3D[];
  onChangeDomainMode: (mode: DomainMode3D) => void;
  onUpdateBounds: (patch: Partial<Bounds3D>) => void;
  onSelectItem: (id: string | null) => void;
  onAddItem: (kind: Plot3DItem["kind"]) => void;
  onUpdateItem: (id: string, patch: Record<string, unknown>) => void;
  onRemoveItem: (id: string) => void;
  onMoveItem?: (id: string, direction: "up" | "down") => void;
  onRemovePin: (id: string) => void;
  onClearPins: () => void;
  params: ParameterStoreController;
  pdeSolutions: Map<string, PdeSolutionField>;
  pdeStatuses: Map<string, PdeJobStatus>;
  pdeGpuAvailable: boolean;
  onSolvePde: (item: Pde3DItem) => void;
  onCancelPde: (itemId: string) => void;
}

function SurfaceStyleAndContours3D({
  item,
  activeBounds,
  onUpdateItem,
}: {
  item: ExplicitSurface3DItem | ParametricSurface3DItem;
  activeBounds: Bounds3D;
  onUpdateItem: (id: string, patch: Record<string, unknown>) => void;
}) {
  return (
    <div className="flex flex-col gap-2 pt-1.5 border-t border-text/10 dark:border-white/10">
      <div className="flex flex-col gap-1">
        <span className="text-[10.5px] text-text/65">Surface style</span>
        <PlotSegmented<SurfaceRenderStyle3D>
          ariaLabel={`Render style for ${item.name}`}
          value={item.renderStyle}
          onChange={(renderStyle) => onUpdateItem(item.id, { renderStyle })}
          size="xs"
          variant="solid"
          options={[
            { value: "colormap", label: "Colormap" },
            { value: "solid", label: "Solid" },
            { value: "wireframe", label: "Wireframe" },
          ]}
        />
      </div>

      {item.renderStyle === "colormap" && (
        <div className="flex flex-col gap-1.5">
          <RampSelect
            value={item.colormap}
            reverse={Boolean(item.reverseColormap)}
            onChange={(colormap) => onUpdateItem(item.id, { colormap })}
          />
          <CheckRow3D
            label="Reverse ramp"
            checked={Boolean(item.reverseColormap)}
            onChange={(reverseColormap) =>
              onUpdateItem(item.id, { reverseColormap })
            }
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <SliderRow3D
          label="Opacity"
          value={item.opacity}
          defaultValue={0.9}
          min={0.15}
          max={1}
          step={0.02}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(opacity) => onUpdateItem(item.id, { opacity })}
        />
        {item.kind === "surface" &&
          (() => {
            const resRange = getMeshResolutionRange3D(activeBounds);
            const expValue = snapPowerOf2Exp3D(
              item.resolution,
              resRange.minExp,
              resRange.maxExp,
            );
            const defaultExp = snapPowerOf2Exp3D(
              resRange.recommended,
              resRange.minExp,
              resRange.maxExp,
            );
            return (
              <SliderRow3D
                label="Resolution"
                value={expValue}
                defaultValue={defaultExp}
                min={resRange.minExp}
                max={resRange.maxExp}
                step={1}
                format={(exp) => {
                  const n = 1 << Math.round(exp);
                  return `${n}×${n}`;
                }}
                onChange={(exp) =>
                  onUpdateItem(item.id, { resolution: 1 << Math.round(exp) })
                }
              />
            );
          })()}
      </div>

      <div className="flex flex-col gap-1.5 pt-1 border-t border-text/10 dark:border-white/10">
        <CheckRow3D
          label="Surface contours"
          checked={item.surfaceContours.enabled}
          onChange={(enabled) =>
            onUpdateItem(item.id, {
              surfaceContours: { ...item.surfaceContours, enabled },
            })
          }
        />
        {item.surfaceContours.enabled && (
          <div className="flex flex-col gap-1.5 pl-2 border-l border-text/12 dark:border-white/12">
            <SliderRow3D
              label="Interval"
              value={item.surfaceContours.interval}
              defaultValue={0.4}
              min={0.1}
              max={2.0}
              step={0.05}
              onChange={(interval) =>
                onUpdateItem(item.id, {
                  surfaceContours: { ...item.surfaceContours, interval },
                })
              }
            />
            <CheckRow3D
              label="Use colormap ramp"
              checked={Boolean(item.surfaceContours.useColormap)}
              onChange={(useColormap) =>
                onUpdateItem(item.id, {
                  surfaceContours: {
                    ...item.surfaceContours,
                    useColormap,
                    colormap: item.surfaceContours.colormap ?? item.colormap,
                  },
                })
              }
            />
            {item.surfaceContours.useColormap ? (
              <div className="flex flex-col gap-1.5">
                <RampSelect
                  label="Contour ramp"
                  value={item.surfaceContours.colormap ?? item.colormap}
                  reverse={Boolean(item.surfaceContours.reverseColormap)}
                  onChange={(colormap) =>
                    onUpdateItem(item.id, {
                      surfaceContours: { ...item.surfaceContours, colormap },
                    })
                  }
                />
                <CheckRow3D
                  label="Reverse ramp"
                  checked={Boolean(item.surfaceContours.reverseColormap)}
                  onChange={(reverseColormap) =>
                    onUpdateItem(item.id, {
                      surfaceContours: {
                        ...item.surfaceContours,
                        reverseColormap,
                      },
                    })
                  }
                />
              </div>
            ) : (
              <div className="flex items-center justify-between text-[11px] text-text/75">
                <span>Contour color</span>
                <PlotColorSwatch
                  color={item.surfaceContours.color}
                  label={`Surface contour color for ${item.name}`}
                  onChange={(color) =>
                    onUpdateItem(item.id, {
                      surfaceContours: { ...item.surfaceContours, color },
                    })
                  }
                />
              </div>
            )}
          </div>
        )}

        <span className="text-[10.5px] text-text/65 pt-0.5">
          Projected contours
        </span>
        <div className="grid grid-cols-3 gap-1">
          {(["xy", "xz", "yz"] as const).map((plane) => {
            const active = item.projectedContours[plane];
            return (
              <button
                key={plane}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onUpdateItem(item.id, {
                    projectedContours: {
                      ...item.projectedContours,
                      [plane]: !active,
                    },
                  })
                }
                className={`py-1 text-[11px] font-mono uppercase rounded-sm border transition-colors cursor-pointer ${
                  active
                    ? "border-secondary bg-secondary/12 text-secondary font-semibold dark:border-indigo-400/70 dark:text-indigo-200 dark:bg-indigo-500/20"
                    : "border-text/15 dark:border-white/15 text-text/65 hover:bg-text/5"
                }`}
              >
                {plane}
              </button>
            );
          })}
        </div>
        {(item.projectedContours.xy ||
          item.projectedContours.xz ||
          item.projectedContours.yz) && (
          <div className="flex flex-col gap-1.5 pl-2 border-l border-text/12 dark:border-white/12">
            <SliderRow3D
              label="Proj. interval"
              value={item.projectedContours.interval}
              defaultValue={0.4}
              min={0.1}
              max={2.0}
              step={0.05}
              onChange={(interval) =>
                onUpdateItem(item.id, {
                  projectedContours: { ...item.projectedContours, interval },
                })
              }
            />
            <CheckRow3D
              label="Use colormap ramp"
              checked={Boolean(item.projectedContours.useColormap)}
              onChange={(useColormap) =>
                onUpdateItem(item.id, {
                  projectedContours: {
                    ...item.projectedContours,
                    useColormap,
                    colormap: item.projectedContours.colormap ?? item.colormap,
                  },
                })
              }
            />
            {item.projectedContours.useColormap ? (
              <div className="flex flex-col gap-1.5">
                <RampSelect
                  label="Proj. contour ramp"
                  value={item.projectedContours.colormap ?? item.colormap}
                  reverse={Boolean(item.projectedContours.reverseColormap)}
                  onChange={(colormap) =>
                    onUpdateItem(item.id, {
                      projectedContours: {
                        ...item.projectedContours,
                        colormap,
                      },
                    })
                  }
                />
                <CheckRow3D
                  label="Reverse ramp"
                  checked={Boolean(item.projectedContours.reverseColormap)}
                  onChange={(reverseColormap) =>
                    onUpdateItem(item.id, {
                      projectedContours: {
                        ...item.projectedContours,
                        reverseColormap,
                      },
                    })
                  }
                />
              </div>
            ) : (
              <div className="flex items-center justify-between text-[11px] text-text/75">
                <span>Proj. color</span>
                <PlotColorSwatch
                  color={item.projectedContours.color}
                  label={`Projected contour color for ${item.name}`}
                  onChange={(color) =>
                    onUpdateItem(item.id, {
                      projectedContours: { ...item.projectedContours, color },
                    })
                  }
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Plot3dSidebar({
  coordSystem3d,
  angleUnit,
  axisLayout3d,
  onAxisLayoutChange,
  axisScaling3d,
  onChangeAxisScaling3d,
  axisScaling3dNotice,
  projection3d,
  onProjectionChange,
  showColormapLegend,
  onToggleColormapLegend,
  colormapLegends,
  onExport,
  domainMode,
  bounds,
  activeBounds,
  items,
  selectedItemId,
  expandedIds,
  onToggleExpanded,
  itemErrors,
  calcResults,
  selectedHandle,
  onSelectHandle,
  ode3dTrajectories,
  ode3dEquilibria,
  ode3dPoincareCrossings,
  dynamics3dResults,
  dynamics3dGpuAvailable,
  paramValues,
  onRunDynamics3dJob,
  onCancelDynamics3dJob,
  onOpenDynamics3dTray,
  onApplyDynamics3dPreset,
  selectedEquilibrium,
  onSelectEquilibrium,
  hoveredCriticalPoint,
  onHoverCriticalPoint,
  pins,
  onChangeDomainMode,
  onUpdateBounds,
  onSelectItem,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
  onMoveItem,
  onRemovePin,
  onClearPins,
  params,
  pdeSolutions,
  pdeStatuses,
  pdeGpuAvailable,
  onSolvePde,
  onCancelPde,
}: Plot3dSidebarProps) {
  const [inputMode, setInputMode] = useState<ExprInputMode3D>("canvas");

  const legend3dById = useMemo(() => {
    const map = new Map<string, ColormapLegendEntry>();
    for (const entry of colormapLegends) {
      map.set(entry.id, entry);
    }
    return map;
  }, [colormapLegends]);

  const surfacesAll = items.filter(
    (it): it is ExplicitSurface3DItem | ParametricSurface3DItem =>
      it.kind === "surface" || it.kind === "parametricSurface",
  );
  const vector3dItems = useMemo(
    () => items.filter((it): it is Vector3DItem => it.kind === "vector"),
    [items],
  );
  const vector3dSystem = useMemo(
    () => resolveVector3DSystem(vector3dItems),
    [vector3dItems],
  );

  const coordLabels =
    coordSystem3d === "cylindrical"
      ? { c1: "r", c2: "θ", c3: "z", surfaceAdd: "Surface z(r, θ)" }
      : coordSystem3d === "spherical"
        ? { c1: "ρ", c2: "θ", c3: "φ", surfaceAdd: "Surface ρ(θ, φ)" }
        : { c1: "x", c2: "y", c3: "z", surfaceAdd: "Surface z(x, y)" };

  const presets = PLOT3D_PRESETS[coordSystem3d];
  const addOptions: Array<{ kind: Plot3DItem["kind"]; label: string }> = [
    { kind: "surface", label: coordLabels.surfaceAdd },
    { kind: "parametricSurface", label: "Parametric surface" },
    { kind: "curve", label: "Curve 3D (t)" },
    { kind: "quiver", label: "Vector field (P, Q, R)" },
    { kind: "vector", label: "Vector 3D" },
    { kind: "pde", label: "PDE (1D / 2D / 3D)" },
  ];

  const handleToggleItemExpanded = (id: string) => {
    onToggleExpanded(id);
    if (!expandedIds.has(id) || selectedItemId !== id) {
      onSelectItem(id);
    }
  };

  return (
    <div className="text-text">
      {/* 1. Display section (mirrors 2D Display & Snapping) */}
      <PlotSection title="Display" defaultOpen={true}>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-text/70">Axes layout</span>
          <PlotSegmented<AxisLayout3D>
            ariaLabel="3D axes layout"
            value={axisLayout3d}
            onChange={onAxisLayoutChange}
            size="xs"
            options={[
              { value: "cross", label: "Cross axis" },
              { value: "border", label: "Border axis" },
            ]}
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-text/70">Projection</span>
          <PlotSegmented<ProjectionMode3D>
            ariaLabel="3D projection mode"
            value={projection3d}
            onChange={onProjectionChange}
            size="xs"
            options={[
              { value: "orthographic", label: "Orthographic" },
              { value: "perspective", label: "Perspective" },
            ]}
          />
        </div>

        <div className="flex flex-col gap-1.5 text-xs">
          <CheckRow3D
            label="Colormap legend & codomain"
            checked={showColormapLegend}
            onChange={onToggleColormapLegend}
            count={colormapLegends.length}
          />
          {showColormapLegend && colormapLegends.length === 0 && (
            <p className="pl-5 text-[10.5px] leading-snug text-text/50">
              Use a colormap surface or vector field ramp to display its live
              codomain range.
            </p>
          )}
        </div>

        {axisScaling3d && onChangeAxisScaling3d && (
          <div className="pt-1.5 border-t border-text/10 dark:border-white/10">
            <AxisScalingControls3D
              scaling={axisScaling3d}
              onChange={onChangeAxisScaling3d}
              disabled={coordSystem3d !== "cartesian"}
              disabledReason={
                coordSystem3d !== "cartesian"
                  ? "Nonlinear X/Y/Z axis scaling applies to Cartesian 3D mode only. Saved settings are preserved."
                  : undefined
              }
              notice={axisScaling3dNotice}
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
          <span className="text-[11px] text-text/70">Axes bounds</span>
          <PlotSegmented<DomainMode3D>
            ariaLabel="3D plot domain mode"
            value={domainMode}
            onChange={onChangeDomainMode}
            size="xs"
            options={[
              { value: "dynamic", label: "Dynamic" },
              { value: "custom", label: "Custom" },
            ]}
          />
          {domainMode === "dynamic" ? (
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums text-text/80">
                <div>
                  <div className="text-text/50">x</div>
                  <div>
                    [{activeBounds.xMin.toFixed(1)},{" "}
                    {activeBounds.xMax.toFixed(1)}]
                  </div>
                </div>
                <div>
                  <div className="text-text/50">y</div>
                  <div>
                    [{activeBounds.yMin.toFixed(1)},{" "}
                    {activeBounds.yMax.toFixed(1)}]
                  </div>
                </div>
                <div>
                  <div className="text-text/50">z</div>
                  <div>
                    [{activeBounds.zMin.toFixed(1)},{" "}
                    {activeBounds.zMax.toFixed(1)}]
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateBounds(activeBounds);
                  onChangeDomainMode("custom");
                }}
                className="self-start text-[11px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
              >
                Lock current bounds as custom
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <PlotNumField
                  label="x min"
                  value={bounds.xMin}
                  step={0.5}
                  onChange={(v) =>
                    onUpdateBounds({ xMin: Math.min(v, bounds.xMax - 0.5) })
                  }
                />
                <PlotNumField
                  label="x max"
                  value={bounds.xMax}
                  step={0.5}
                  onChange={(v) =>
                    onUpdateBounds({ xMax: Math.max(v, bounds.xMin + 0.5) })
                  }
                />
                <PlotNumField
                  label="y min"
                  value={bounds.yMin}
                  step={0.5}
                  onChange={(v) =>
                    onUpdateBounds({ yMin: Math.min(v, bounds.yMax - 0.5) })
                  }
                />
                <PlotNumField
                  label="y max"
                  value={bounds.yMax}
                  step={0.5}
                  onChange={(v) =>
                    onUpdateBounds({ yMax: Math.max(v, bounds.yMin + 0.5) })
                  }
                />
                <PlotNumField
                  label="z min"
                  value={bounds.zMin}
                  step={0.5}
                  onChange={(v) =>
                    onUpdateBounds({ zMin: Math.min(v, bounds.zMax - 0.5) })
                  }
                />
                <PlotNumField
                  label="z max"
                  value={bounds.zMax}
                  step={0.5}
                  onChange={(v) =>
                    onUpdateBounds({ zMax: Math.max(v, bounds.zMin + 0.5) })
                  }
                />
              </div>
              <button
                type="button"
                onClick={() => onUpdateBounds(DEFAULT_BOUNDS_3D)}
                className="self-start text-[11px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
              >
                Reset default bounds
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
          <span className="text-[11px] text-text/70">Export plot view</span>
          <div className="grid grid-cols-4 gap-1">
            {PLOT_EXPORT_FORMATS.map((item) => (
              <button
                key={item.format}
                type="button"
                onClick={() => void onExport(item.format)}
                title={`Export current plot as .${item.extension}`}
                className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-1 text-[11px] font-mono font-medium text-text/80 hover:bg-text/5 hover:text-text dark:hover:bg-white/10 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
              >
                .{item.extension}
              </button>
            ))}
          </div>
        </div>
      </PlotSection>

      {/* 2. Plots section (mirrors 2D PlotExpressionsSection layout) */}
      <PlotSection
        title="Plots"
        defaultOpen={true}
        summary={items.length}
        right={<PlotAddMenu options={addOptions} onSelect={onAddItem} />}
      >
        <div className="flex items-center justify-between gap-2 pb-0.5">
          <span className="text-[10.5px] font-medium text-text/55">
            Input mode
          </span>
          <PlotSegmented<ExprInputMode3D>
            size="xs"
            fullWidth={false}
            ariaLabel="3D expression input mode"
            value={inputMode}
            onChange={setInputMode}
            options={[
              {
                value: "canvas",
                label: "Canvas",
                title: "Interactive 2D mathematical canvas editor",
              },
              {
                value: "raw",
                label: "Raw",
                title: "Plain text mathjs expression input",
              },
            ]}
          />
        </div>

        {items.length === 0 && (
          <p className="text-[11px] text-text/55">
            No plots yet. Use + Add to plot a surface, curve, or vector field.
          </p>
        )}

        {items.map((item, idx) => {
          const open = expandedIds.has(item.id);
          const canMoveUp = idx > 0;
          const canMoveDown = idx < items.length - 1;
          const err = itemErrors.get(item.id);
          const legend = legend3dById.get(item.id);

          if (item.kind === "pde") {
            const pdeSol = pdeSolutions.get(item.id);
            const pdeJob = pdeStatuses.get(item.id);
            return (
              <div
                key={item.id}
                className="flex flex-col gap-1 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <PlotColorSwatch
                      color={item.color}
                      label={`${item.name} color`}
                      onChange={(color) => onUpdateItem(item.id, { color })}
                    />
                    <button
                      type="button"
                      onClick={() => handleToggleItemExpanded(item.id)}
                      className="min-w-0 flex-1 truncate text-left text-[12px] font-semibold text-text hover:text-secondary cursor-pointer"
                      title={item.name}
                    >
                      {item.name}
                    </button>
                    <span className="shrink-0 rounded bg-text/8 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wide text-text/65">
                      {item.dimension}D PDE
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {onMoveItem && (
                      <PlotMoveButtons
                        canMoveUp={canMoveUp}
                        canMoveDown={canMoveDown}
                        onMoveUp={() => onMoveItem(item.id, "up")}
                        onMoveDown={() => onMoveItem(item.id, "down")}
                        label={item.name}
                      />
                    )}
                    <PlotExpandButton
                      expanded={open}
                      onToggle={() => handleToggleItemExpanded(item.id)}
                    />
                    <PlotVisibilityButton
                      visible={item.visible}
                      label={`Toggle ${item.name} visibility`}
                      onToggle={() =>
                        onUpdateItem(item.id, { visible: !item.visible })
                      }
                    />
                    <PlotRemoveButton
                      onClick={() => onRemoveItem(item.id)}
                      label={`Remove ${item.name}`}
                    />
                  </div>
                </div>
                {open && (
                  <div className="pl-1">
                    <PdeControls
                      item={item}
                      solution={pdeSol}
                      jobStatus={pdeJob}
                      gpuAvailable={pdeGpuAvailable}
                      paramValues={params.values}
                      onChange={(patch) =>
                        onUpdateItem(item.id, patch as Record<string, unknown>)
                      }
                      onReplace={(next) =>
                        onUpdateItem(
                          item.id,
                          next as unknown as Record<string, unknown>,
                        )
                      }
                      onSolve={() => onSolvePde(item)}
                      onCancel={() => onCancelPde(item.id)}
                    />
                  </div>
                )}
              </div>
            );
          }

          if (item.kind === "vector") {
            const mag = vector3DMagnitude(item.vx, item.vy, item.vz);
            return (
              <div
                key={item.id}
                className="flex flex-col gap-1 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <PlotColorSwatch
                      color={item.color}
                      label={`Color for vector ${item.name}`}
                      onChange={(color) => onUpdateItem(item.id, { color })}
                    />
                    <button
                      type="button"
                      onClick={() => handleToggleItemExpanded(item.id)}
                      className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left cursor-pointer"
                    >
                      <span className="truncate font-mono text-xs font-semibold text-text">
                        {item.name}
                      </span>
                      <span className="truncate font-mono text-[10.5px] tabular-nums text-text/55">
                        ({Number(item.vx.toFixed(2))},{" "}
                        {Number(item.vy.toFixed(2))},{" "}
                        {Number(item.vz.toFixed(2))}) · |{item.name}|=
                        {Number(mag.toFixed(2))}
                      </span>
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {onMoveItem && (
                      <PlotMoveButtons
                        canMoveUp={canMoveUp}
                        canMoveDown={canMoveDown}
                        onMoveUp={() => onMoveItem(item.id, "up")}
                        onMoveDown={() => onMoveItem(item.id, "down")}
                        label={item.name}
                      />
                    )}
                    <PlotExpandButton
                      expanded={open}
                      onToggle={() => handleToggleItemExpanded(item.id)}
                    />
                    <PlotVisibilityButton
                      visible={item.visible}
                      label={`Toggle ${item.name} visibility`}
                      onToggle={() =>
                        onUpdateItem(item.id, { visible: !item.visible })
                      }
                    />
                    <PlotRemoveButton
                      onClick={() => onRemoveItem(item.id)}
                      label={`Remove ${item.name}`}
                    />
                  </div>
                </div>
                {open && (
                  <div className="pl-1">
                    <Vector3DControls
                      item={item}
                      allVectors={vector3dItems}
                      resolvedSystem={vector3dSystem}
                      angleUnit={angleUnit}
                      onUpdate={(patch) => onUpdateItem(item.id, patch)}
                    />
                  </div>
                )}
              </div>
            );
          }

          if (item.kind === "surface") {
            const lhs =
              coordSystem3d === "cylindrical" &&
              item.cylindricalSolveFor === "r"
                ? "r="
                : coordSystem3d === "spherical"
                  ? "ρ="
                  : "z=";
            const ctx: MathExprContextKind =
              coordSystem3d === "cylindrical"
                ? item.cylindricalSolveFor === "r"
                  ? "surface3d_cylindrical_r"
                  : "surface3d_cylindrical_z"
                : coordSystem3d === "spherical"
                  ? "surface3d_spherical"
                  : "surface3d_cartesian";
            const rowParams = extractParametersFromExpression(
              item.expression,
              ctx,
            );
            const rawTex =
              inputMode === "raw" ? tryExprToTex(item.expression) : null;
            const rampDef = getRampDef(item.colormap);

            return (
              <div
                key={item.id}
                className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <PlotColorSwatch
                      color={item.color}
                      label={`Color for ${item.name}`}
                      onChange={(color) => onUpdateItem(item.id, { color })}
                    />
                    <span
                      title={item.name}
                      className="truncate text-xs font-medium text-text/90"
                    >
                      {item.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {onMoveItem && (
                      <PlotMoveButtons
                        canMoveUp={canMoveUp}
                        canMoveDown={canMoveDown}
                        onMoveUp={() => onMoveItem(item.id, "up")}
                        onMoveDown={() => onMoveItem(item.id, "down")}
                        label={item.name}
                      />
                    )}
                    <PlotExpandButton
                      expanded={open}
                      onToggle={() => handleToggleItemExpanded(item.id)}
                    />
                    <PlotVisibilityButton
                      visible={item.visible}
                      label={`Toggle ${item.name} visibility`}
                      onToggle={() =>
                        onUpdateItem(item.id, { visible: !item.visible })
                      }
                    />
                    <PlotRemoveButton
                      onClick={() => onRemoveItem(item.id)}
                      label={`Remove ${item.name}`}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1.5 pl-6">
                  <span
                    title={item.name}
                    className="shrink-0 font-mono text-[11px] text-text/60"
                  >
                    {lhs}
                  </span>
                  <ExpressionField3D
                    mode={inputMode}
                    ariaLabel={`Surface ${item.name} expression`}
                    keyboardLabel={`3D ${item.name}`}
                    value={item.expression}
                    onChange={(expression) =>
                      onUpdateItem(item.id, { expression })
                    }
                    placeholder="e.g. 0.2*(x^2 - y^2)"
                    hasError={Boolean(err)}
                  />
                </div>

                {err ? (
                  <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                    {err}
                  </p>
                ) : (
                  inputMode === "raw" &&
                  rawTex && (
                    <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                      <Tex math={rawTex} errorColor="#dc2626" />
                    </div>
                  )
                )}

                {item.renderStyle === "colormap" && (
                  <div className="pl-6 flex flex-col gap-0.5">
                    <div
                      aria-hidden="true"
                      className="h-1.5 rounded-[0.15rem] opacity-90"
                      style={{
                        background: rampCss(
                          legend ? getRampDef(legend.rampId) : rampDef,
                        ),
                      }}
                    />
                    {legend && (
                      <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/60">
                        <span>
                          [{formatValue(legend.min, 3)},{" "}
                          {formatValue(legend.max, 3)}]
                        </span>
                        <span>{getRampDef(legend.rampId).name}</span>
                      </div>
                    )}
                  </div>
                )}

                {rowParams.length > 0 && (
                  <div className="pl-6">
                    <InlineParameterSliders
                      paramNames={rowParams}
                      params={params}
                    />
                  </div>
                )}

                {open && (
                  <div className="flex flex-col gap-2 pl-6">
                    {coordSystem3d === "cylindrical" && (
                      <PlotSegmented<"z" | "r">
                        ariaLabel={`Cylindrical solve for ${item.name}`}
                        value={item.cylindricalSolveFor ?? "z"}
                        onChange={(cylindricalSolveFor) =>
                          onUpdateItem(item.id, { cylindricalSolveFor })
                        }
                        size="xs"
                        variant="solid"
                        options={[
                          { value: "z", label: "z = f(r, θ)" },
                          { value: "r", label: "r = f(θ, z)" },
                        ]}
                      />
                    )}

                    <div className="grid grid-cols-2 gap-1">
                      {presets.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() =>
                            onUpdateItem(item.id, {
                              expression: p.expr,
                              ...("solveFor" in p
                                ? { cylindricalSolveFor: p.solveFor }
                                : {}),
                            })
                          }
                          className="px-2 py-1 text-[10px] font-mono rounded-sm border border-text/15 dark:border-white/15 text-left truncate text-text/80 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label={
                          coordSystem3d === "cylindrical"
                            ? item.cylindricalSolveFor === "r"
                              ? "θ min"
                              : "r min"
                            : coordSystem3d === "spherical"
                              ? "θ min"
                              : "x min"
                        }
                        value={item.uMin}
                        step={0.5}
                        onChange={(uMin) => onUpdateItem(item.id, { uMin })}
                      />
                      <PlotNumField
                        label={
                          coordSystem3d === "cylindrical"
                            ? item.cylindricalSolveFor === "r"
                              ? "θ max"
                              : "r max"
                            : coordSystem3d === "spherical"
                              ? "θ max"
                              : "x max"
                        }
                        value={item.uMax}
                        step={0.5}
                        onChange={(uMax) => onUpdateItem(item.id, { uMax })}
                      />
                      <PlotNumField
                        label={
                          coordSystem3d === "cylindrical"
                            ? item.cylindricalSolveFor === "r"
                              ? "z min"
                              : "θ min"
                            : coordSystem3d === "spherical"
                              ? "φ min"
                              : "y min"
                        }
                        value={item.vMin}
                        step={0.5}
                        onChange={(vMin) => onUpdateItem(item.id, { vMin })}
                      />
                      <PlotNumField
                        label={
                          coordSystem3d === "cylindrical"
                            ? item.cylindricalSolveFor === "r"
                              ? "z max"
                              : "θ max"
                            : coordSystem3d === "spherical"
                              ? "φ max"
                              : "y max"
                        }
                        value={item.vMax}
                        step={0.5}
                        onChange={(vMax) => onUpdateItem(item.id, { vMax })}
                      />
                    </div>

                    <SurfaceStyleAndContours3D
                      item={item}
                      activeBounds={activeBounds}
                      onUpdateItem={onUpdateItem}
                    />
                    <SurfaceCalculusSections3D
                      item={item}
                      results={calcResults}
                      selectedHandle={selectedHandle}
                      onSelectHandle={onSelectHandle}
                      hoveredCriticalPoint={hoveredCriticalPoint}
                      onHoverCriticalPoint={onHoverCriticalPoint}
                      onUpdateItem={onUpdateItem}
                    />
                  </div>
                )}
              </div>
            );
          }

          if (item.kind === "parametricSurface") {
            const rowParams = extractParametersFromExpressions([
              { expr: item.comp1Expr, context: "parametric3d_surface" },
              { expr: item.comp2Expr, context: "parametric3d_surface" },
              { expr: item.comp3Expr, context: "parametric3d_surface" },
            ]);
            const t1 = tryExprToTex(item.comp1Expr);
            const t2 = tryExprToTex(item.comp2Expr);
            const t3 = tryExprToTex(item.comp3Expr);
            const rampDef = getRampDef(item.colormap);

            return (
              <div
                key={item.id}
                className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <PlotColorSwatch
                      color={item.color}
                      label={`Color for ${item.name}`}
                      onChange={(color) => onUpdateItem(item.id, { color })}
                    />
                    <span className="truncate text-xs font-medium text-text/90">
                      {item.name}(u,v)
                    </span>
                    <span className="text-[10.5px] text-text/50 shrink-0">
                      Parametric
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {onMoveItem && (
                      <PlotMoveButtons
                        canMoveUp={canMoveUp}
                        canMoveDown={canMoveDown}
                        onMoveUp={() => onMoveItem(item.id, "up")}
                        onMoveDown={() => onMoveItem(item.id, "down")}
                        label={item.name}
                      />
                    )}
                    <PlotExpandButton
                      expanded={open}
                      onToggle={() => handleToggleItemExpanded(item.id)}
                    />
                    <PlotVisibilityButton
                      visible={item.visible}
                      label={`Toggle ${item.name} visibility`}
                      onToggle={() =>
                        onUpdateItem(item.id, { visible: !item.visible })
                      }
                    />
                    <PlotRemoveButton
                      onClick={() => onRemoveItem(item.id)}
                      label={`Remove ${item.name}`}
                    />
                  </div>
                </div>

                {err ? (
                  <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                    {err}
                  </p>
                ) : (
                  !open &&
                  t1 &&
                  t2 &&
                  t3 && (
                    <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                      <Tex
                        math={`(${t1},\\; ${t2},\\; ${t3})`}
                        errorColor="#dc2626"
                      />
                    </div>
                  )
                )}

                {item.renderStyle === "colormap" && (
                  <div className="pl-6 flex flex-col gap-0.5">
                    <div
                      aria-hidden="true"
                      className="h-1.5 rounded-[0.15rem] opacity-90"
                      style={{
                        background: rampCss(
                          legend ? getRampDef(legend.rampId) : rampDef,
                        ),
                      }}
                    />
                    {legend && (
                      <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/60">
                        <span>
                          [{formatValue(legend.min, 3)},{" "}
                          {formatValue(legend.max, 3)}]
                        </span>
                        <span>{getRampDef(legend.rampId).name}</span>
                      </div>
                    )}
                  </div>
                )}

                {rowParams.length > 0 && (
                  <div className="pl-6">
                    <InlineParameterSliders
                      paramNames={rowParams}
                      params={params}
                    />
                  </div>
                )}

                {open && (
                  <div className="flex flex-col gap-2 pl-6">
                    <div className="flex flex-col gap-1.5">
                      {(
                        [
                          { key: "comp1Expr", label: `${coordLabels.c1}(u,v)` },
                          { key: "comp2Expr", label: `${coordLabels.c2}(u,v)` },
                          { key: "comp3Expr", label: `${coordLabels.c3}(u,v)` },
                        ] as const
                      ).map((row) => (
                        <div
                          key={row.key}
                          className="flex items-center gap-1.5"
                        >
                          <span className="w-12 shrink-0 font-mono text-[10.5px] text-text/60">
                            {row.label}
                          </span>
                          <ExpressionField3D
                            mode={inputMode}
                            ariaLabel={`${item.name} ${row.label}`}
                            keyboardLabel={`${item.name} ${row.label}`}
                            value={item[row.key]}
                            onChange={(val) =>
                              onUpdateItem(item.id, { [row.key]: val })
                            }
                            hasError={Boolean(err)}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label="u min"
                        value={item.uMin}
                        step={0.5}
                        onChange={(uMin) => onUpdateItem(item.id, { uMin })}
                      />
                      <PlotNumField
                        label="u max"
                        value={item.uMax}
                        step={0.5}
                        onChange={(uMax) => onUpdateItem(item.id, { uMax })}
                      />
                      <PlotNumField
                        label="v min"
                        value={item.vMin}
                        step={0.5}
                        onChange={(vMin) => onUpdateItem(item.id, { vMin })}
                      />
                      <PlotNumField
                        label="v max"
                        value={item.vMax}
                        step={0.5}
                        onChange={(vMax) => onUpdateItem(item.id, { vMax })}
                      />
                    </div>

                    <CheckRow3D
                      label="Flip normal orientation"
                      checked={item.flipNormal}
                      onChange={(flipNormal) =>
                        onUpdateItem(item.id, { flipNormal })
                      }
                    />

                    <SurfaceStyleAndContours3D
                      item={item}
                      activeBounds={activeBounds}
                      onUpdateItem={onUpdateItem}
                    />
                    <ParametricSurfaceCalculusSections3D
                      item={item}
                      results={calcResults}
                      selectedHandle={selectedHandle}
                      onSelectHandle={onSelectHandle}
                      onUpdateItem={onUpdateItem}
                    />
                  </div>
                )}
              </div>
            );
          }

          if (item.kind === "curve") {
            const rowParams = extractParametersFromExpressions([
              { expr: item.comp1Expr, context: "parametric3d_curve" },
              { expr: item.comp2Expr, context: "parametric3d_curve" },
              { expr: item.comp3Expr, context: "parametric3d_curve" },
            ]);
            const t1 = tryExprToTex(item.comp1Expr);
            const t2 = tryExprToTex(item.comp2Expr);
            const t3 = tryExprToTex(item.comp3Expr);

            return (
              <div
                key={item.id}
                className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <PlotColorSwatch
                      color={item.color}
                      label={`Color for ${item.name}`}
                      onChange={(color) => onUpdateItem(item.id, { color })}
                    />
                    <span className="truncate text-xs font-medium text-text/90">
                      {item.name}(t)
                    </span>
                    <span className="text-[10.5px] text-text/50 shrink-0">
                      Curve 3D
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {onMoveItem && (
                      <PlotMoveButtons
                        canMoveUp={canMoveUp}
                        canMoveDown={canMoveDown}
                        onMoveUp={() => onMoveItem(item.id, "up")}
                        onMoveDown={() => onMoveItem(item.id, "down")}
                        label={item.name}
                      />
                    )}
                    <PlotExpandButton
                      expanded={open}
                      onToggle={() => handleToggleItemExpanded(item.id)}
                    />
                    <PlotVisibilityButton
                      visible={item.visible}
                      label={`Toggle ${item.name} visibility`}
                      onToggle={() =>
                        onUpdateItem(item.id, { visible: !item.visible })
                      }
                    />
                    <PlotRemoveButton
                      onClick={() => onRemoveItem(item.id)}
                      label={`Remove ${item.name}`}
                    />
                  </div>
                </div>

                {err ? (
                  <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                    {err}
                  </p>
                ) : (
                  !open &&
                  t1 &&
                  t2 &&
                  t3 && (
                    <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                      <Tex
                        math={`(${t1},\\; ${t2},\\; ${t3})`}
                        errorColor="#dc2626"
                      />
                    </div>
                  )
                )}

                {rowParams.length > 0 && (
                  <div className="pl-6">
                    <InlineParameterSliders
                      paramNames={rowParams}
                      params={params}
                    />
                  </div>
                )}

                {open && (
                  <div className="flex flex-col gap-2 pl-6">
                    <div className="flex flex-col gap-1.5">
                      {(
                        [
                          { key: "comp1Expr", label: `${coordLabels.c1}(t)` },
                          { key: "comp2Expr", label: `${coordLabels.c2}(t)` },
                          { key: "comp3Expr", label: `${coordLabels.c3}(t)` },
                        ] as const
                      ).map((row) => (
                        <div
                          key={row.key}
                          className="flex items-center gap-1.5"
                        >
                          <span className="w-9 shrink-0 font-mono text-[10.5px] text-text/60">
                            {row.label}
                          </span>
                          <ExpressionField3D
                            mode={inputMode}
                            ariaLabel={`${item.name} ${row.label}`}
                            keyboardLabel={`${item.name} ${row.label}`}
                            value={item[row.key]}
                            onChange={(val) =>
                              onUpdateItem(item.id, { [row.key]: val })
                            }
                            hasError={Boolean(err)}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <PlotNumField
                        label="t min"
                        value={item.tMin}
                        step={0.5}
                        onChange={(tMin) => onUpdateItem(item.id, { tMin })}
                      />
                      <PlotNumField
                        label="t max"
                        value={item.tMax}
                        step={0.5}
                        onChange={(tMax) => onUpdateItem(item.id, { tMax })}
                      />
                    </div>

                    <SliderRow3D
                      label="Samples"
                      value={item.samples}
                      defaultValue={220}
                      min={40}
                      max={600}
                      step={20}
                      format={(v) => `${Math.round(v)}`}
                      onChange={(v) =>
                        onUpdateItem(item.id, { samples: Math.round(v) })
                      }
                    />
                    <CurveCalculusSections3D
                      item={item}
                      results={calcResults}
                      selectedHandle={selectedHandle}
                      onSelectHandle={onSelectHandle}
                      onUpdateItem={onUpdateItem}
                    />
                  </div>
                )}
              </div>
            );
          }

          // Vector field ("quiver")
          const rowParams = extractParametersFromExpressions([
            { expr: item.pExpr, context: "scalar3d" },
            { expr: item.qExpr, context: "scalar3d" },
            { expr: item.rExpr, context: "scalar3d" },
          ]);
          const tp = tryExprToTex(item.pExpr);
          const tq = tryExprToTex(item.qExpr);
          const tr = tryExprToTex(item.rExpr);
          const rampDef = getRampDef(
            item.showDivergenceColors
              ? "coolwarm"
              : (item.colormap ?? "plasma"),
          );

          return (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 border-b border-text/10 dark:border-white/10 pb-2.5 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <PlotColorSwatch
                    color={item.color}
                    label={`Color for ${item.name}`}
                    onChange={(color) => onUpdateItem(item.id, { color })}
                  />
                  <span className="truncate text-xs font-medium text-text/90">
                    Quiver {item.name}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  {onMoveItem && (
                    <PlotMoveButtons
                      canMoveUp={canMoveUp}
                      canMoveDown={canMoveDown}
                      onMoveUp={() => onMoveItem(item.id, "up")}
                      onMoveDown={() => onMoveItem(item.id, "down")}
                      label={item.name}
                    />
                  )}
                  <PlotExpandButton
                    expanded={open}
                    onToggle={() => handleToggleItemExpanded(item.id)}
                  />
                  <PlotVisibilityButton
                    visible={item.visible}
                    label={`Toggle ${item.name} visibility`}
                    onToggle={() =>
                      onUpdateItem(item.id, { visible: !item.visible })
                    }
                  />
                  <PlotRemoveButton
                    onClick={() => onRemoveItem(item.id)}
                    label={`Remove ${item.name}`}
                  />
                </div>
              </div>

              {err ? (
                <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                  {err}
                </p>
              ) : (
                !open &&
                tp &&
                tq &&
                tr && (
                  <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                    <Tex
                      math={`\\mathbf{F} = (${tp},\\; ${tq},\\; ${tr})`}
                      errorColor="#dc2626"
                    />
                  </div>
                )
              )}

              {(item.colorByMagnitude || item.showDivergenceColors) && (
                <div className="pl-6 flex flex-col gap-0.5">
                  <div
                    aria-hidden="true"
                    className="h-1.5 rounded-[0.15rem] opacity-90"
                    style={{
                      background: rampCss(
                        legend ? getRampDef(legend.rampId) : rampDef,
                      ),
                    }}
                  />
                  {legend && (
                    <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/60">
                      <span>
                        {legend.codomainLabel} [{formatValue(legend.min, 3)},{" "}
                        {formatValue(legend.max, 3)}]
                      </span>
                      <span>{getRampDef(legend.rampId).name}</span>
                    </div>
                  )}
                </div>
              )}

              {rowParams.length > 0 && (
                <div className="pl-6">
                  <InlineParameterSliders
                    paramNames={rowParams}
                    params={params}
                  />
                </div>
              )}

              {open && (
                <div className="flex flex-col gap-2 pl-6">
                  <div className="flex flex-col gap-1.5">
                    {(
                      [
                        { key: "pExpr", label: "P=" },
                        { key: "qExpr", label: "Q=" },
                        { key: "rExpr", label: "R=" },
                      ] as const
                    ).map((row) => (
                      <div key={row.key} className="flex items-center gap-1.5">
                        <span className="w-6 shrink-0 font-mono text-[10.5px] text-text/70">
                          {row.label}
                        </span>
                        <ExpressionField3D
                          mode={inputMode}
                          ariaLabel={`${item.name} ${row.label}`}
                          keyboardLabel={`${item.name} ${row.label}`}
                          value={item[row.key]}
                          onChange={(val) =>
                            onUpdateItem(item.id, { [row.key]: val })
                          }
                          hasError={Boolean(err)}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <SliderRow3D
                      label="Density"
                      value={item.density}
                      defaultValue={5}
                      min={3}
                      max={9}
                      step={1}
                      format={(v) => `${Math.round(v)}³`}
                      onChange={(v) =>
                        onUpdateItem(item.id, { density: Math.round(v) })
                      }
                    />
                    <SliderRow3D
                      label="Arrow scale"
                      value={item.scale}
                      defaultValue={0.85}
                      min={0.2}
                      max={2.2}
                      step={0.05}
                      onChange={(scale) => onUpdateItem(item.id, { scale })}
                    />
                  </div>

                  <CheckRow3D
                    label="Color arrows by magnitude"
                    checked={item.colorByMagnitude}
                    onChange={(colorByMagnitude) =>
                      onUpdateItem(item.id, { colorByMagnitude })
                    }
                  />
                  <CheckRow3D
                    label="Color by divergence sign"
                    checked={item.showDivergenceColors}
                    onChange={(showDivergenceColors) =>
                      onUpdateItem(item.id, { showDivergenceColors })
                    }
                  />

                  {item.colorByMagnitude && !item.showDivergenceColors && (
                    <div className="flex flex-col gap-1.5 pl-2 border-l border-text/12 dark:border-white/12">
                      <RampSelect
                        label="Magnitude ramp"
                        value={item.colormap ?? "plasma"}
                        reverse={Boolean(item.reverseColormap)}
                        onChange={(colormap) =>
                          onUpdateItem(item.id, { colormap })
                        }
                      />
                      <CheckRow3D
                        label="Reverse ramp"
                        checked={Boolean(item.reverseColormap)}
                        onChange={(reverseColormap) =>
                          onUpdateItem(item.id, { reverseColormap })
                        }
                      />
                    </div>
                  )}
                  <VectorFieldCalculusSections3D
                    item={item}
                    allSurfaces={surfacesAll}
                    activeBounds={activeBounds}
                    results={calcResults}
                    selectedHandle={selectedHandle}
                    onSelectHandle={onSelectHandle}
                    onUpdateItem={onUpdateItem}
                  />
                  <VectorFieldDynamicalSystemSection3D
                    item={item}
                    activeBounds={activeBounds}
                    trajectories={ode3dTrajectories}
                    equilibria={ode3dEquilibria.get(item.id) ?? []}
                    poincareCrossings={
                      ode3dPoincareCrossings.get(item.id) ?? []
                    }
                    analysisResults={dynamics3dResults.get(item.id)}
                    paramValues={paramValues}
                    gpuAvailable={dynamics3dGpuAvailable}
                    selectedHandle={selectedHandle}
                    selectedEquilibrium={selectedEquilibrium}
                    onSelectHandle={onSelectHandle}
                    onSelectEquilibrium={onSelectEquilibrium}
                    onUpdateItem={onUpdateItem}
                    onRunJob={onRunDynamics3dJob}
                    onCancelJob={onCancelDynamics3dJob}
                    onOpenTray={onOpenDynamics3dTray}
                    onApplyPreset={onApplyDynamics3dPreset}
                  />
                </div>
              )}
            </div>
          );
        })}
      </PlotSection>

      {/* 3. Pinned Points */}
      <PlotSection
        title="Pinned Points"
        defaultOpen={false}
        summary={pins.length}
      >
        {pins.length === 0 ? (
          <p className="text-[11px] text-text/55">
            Switch to Inspect / Pick mode and click a surface or curve to pin
            coordinates.
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {pins.map((pin) => (
              <div
                key={pin.id}
                className="flex items-start justify-between gap-2 text-[11px] font-mono tabular-nums border-b border-text/8 dark:border-white/8 pb-1.5 last:border-b-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-text/90">
                    {pin.label}
                    {pin.plotName && (
                      <span className="ml-1.5 font-normal text-text/55">
                        · {pin.plotName}
                      </span>
                    )}
                  </div>
                  <div className="text-text/70 truncate">
                    {formatCoordReadout3D(pin.world, coordSystem3d, angleUnit)}
                  </div>
                  {pin.normal && (
                    <div className="text-[10px] text-text/50">
                      n = ({pin.normal.x.toFixed(2)}, {pin.normal.y.toFixed(2)},{" "}
                      {pin.normal.z.toFixed(2)})
                    </div>
                  )}
                </div>
                <PlotRemoveButton
                  onClick={() => onRemovePin(pin.id)}
                  label={`Remove ${pin.label}`}
                />
              </div>
            ))}
            <button
              type="button"
              onClick={onClearPins}
              className="self-start text-[11px] font-medium text-secondary dark:text-indigo-300 hover:underline cursor-pointer"
            >
              Clear all pins
            </button>
          </div>
        )}
      </PlotSection>
    </div>
  );
}

const ComplexHoverHud = memo(function ComplexHoverHud({
  transform,
  evaluator,
  precision,
  showPolar,
  showDerivative,
  angleUnit,
  subscribePointer,
  complexMode = "domain",
  fractalConfig,
  compiledFractal,
}: {
  transform: ViewTransform;
  evaluator: ((z: Complex) => Complex) | null;
  precision: number;
  showPolar: boolean;
  showDerivative: boolean;
  angleUnit: AngleUnit;
  subscribePointer: (
    cb: (pos: { x: number; y: number } | null) => void,
  ) => () => void;
  complexMode?: ComplexWorkspaceMode;
  fractalConfig?: ComplexFractalConfig;
  compiledFractal?: CompiledComplexFractal | null;
}) {
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(
    null,
  );
  useEffect(() => subscribePointer(setHoverPos), [subscribePointer]);

  const readout = useMemo(() => {
    if (!hoverPos) return null;
    const wPos = screenToWorld(hoverPos.x, hoverPos.y, transform);
    const z: Complex = { re: wPos.x, im: wPos.y };
    if (complexMode === "numbers") {
      return {
        kind: "numbers" as const,
        z,
      };
    }
    if (complexMode === "fractal" && fractalConfig && compiledFractal) {
      return {
        kind: "fractal" as const,
        z,
        fractalRes: evaluateFractalPoint(compiledFractal, fractalConfig, z),
      };
    }
    const fz = evaluator ? evaluator(z) : null;
    const dfz =
      evaluator && showDerivative ? evalComplexDerivative(evaluator, z) : null;
    return { kind: "domain" as const, z, fz, dfz };
  }, [
    hoverPos,
    transform,
    evaluator,
    showDerivative,
    complexMode,
    fractalConfig,
    compiledFractal,
  ]);

  if (!readout) return null;

  if (readout.kind === "numbers") {
    return (
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 bg-primary/92 border border-text/15 dark:border-white/15 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-text space-y-0.5 max-w-sm">
        <div>
          <span className="text-text/60">z = </span>
          {formatComplexRect(readout.z, precision)}
        </div>
        <div className="text-text/75">
          <span>|z| = {formatRealFixed(cAbs(readout.z), precision)}</span>
          <span className="ml-2.5">
            arg = {formatComplexAngle(cArg(readout.z), angleUnit, precision)}
          </span>
        </div>
      </div>
    );
  }

  if (readout.kind === "fractal" && fractalConfig) {
    const res = readout.fractalRes;
    const isEscape = fractalConfig.method === "escapeTime";
    const statusLabel = isEscape
      ? res.escaped
        ? "Escaped"
        : "Bounded (interior)"
      : res.converged
        ? "Converged"
        : res.status === "diverged"
          ? "Diverged"
          : "Unconverged";
    return (
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 bg-primary/92 border border-text/15 dark:border-white/15 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-text space-y-0.5 max-w-sm">
        <div>
          <span className="text-text/60">
            {fractalConfig.usePixelAsC ? "c = " : "z₀ = "}
          </span>
          {formatComplexRect(readout.z, precision)}
          <span className="text-text/50 ml-2">
            |z|=
            {formatRealFixed(cAbs(readout.z), precision)}
          </span>
        </div>
        <div>
          <span
            className={
              isEscape
                ? res.escaped
                  ? "text-text"
                  : "text-text/75"
                : res.converged
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-amber-700 dark:text-amber-300"
            }
          >
            {statusLabel}
          </span>
          <span className="text-text/60 ml-2">
            N={res.iterations}
            {(isEscape && res.escaped && fractalConfig.smoothColoring) ||
            (!isEscape && res.converged)
              ? ` (${res.smoothIter.toFixed(2)})`
              : ""}
          </span>
        </div>
        <div>
          <span className="text-text/60">
            {!isEscape && res.converged ? "z* = " : "zₙ = "}
          </span>
          {cIsFinite(res.finalZ) ? (
            <>
              {formatComplexRect(res.finalZ, precision)}
              {showPolar && (
                <span className="text-text/65 ml-2">
                  ({formatComplexPolar(res.finalZ, angleUnit, precision)})
                </span>
              )}
            </>
          ) : (
            <span className="text-amber-700 dark:text-amber-300">
              non-finite
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute bottom-2.5 left-2.5 bg-primary/92 border border-text/15 dark:border-white/15 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-text space-y-0.5 max-w-sm">
      <div>
        <span className="text-text/60">z = </span>
        {formatComplexRect(readout.z, precision)}
        <span className="text-text/50 ml-2">
          |z|=
          {formatRealFixed(cAbs(readout.z), precision)} arg=
          {formatComplexAngle(cArg(readout.z), angleUnit, precision)}
        </span>
      </div>
      <div>
        <span className="text-text/60">f(z) = </span>
        {readout.fz && cIsFinite(readout.fz) ? (
          <>
            {formatComplexRect(readout.fz, precision)}
            {showPolar && (
              <span className="text-text/70 ml-2">
                ({formatComplexPolar(readout.fz, angleUnit, precision)})
              </span>
            )}
          </>
        ) : (
          <span className="text-amber-700 dark:text-amber-300">
            undefined / non-finite
          </span>
        )}
      </div>
      {showDerivative && (
        <div>
          <span className="text-text/60">f&prime;(z) = </span>
          {readout.dfz && cIsFinite(readout.dfz) ? (
            <>
              {formatComplexRect(readout.dfz, precision)}
              <span className="text-text/60 ml-2">
                |f&prime;|=
                {formatRealFixed(cAbs(readout.dfz), precision)} arg=
                {formatComplexAngle(cArg(readout.dfz), angleUnit, precision)}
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
  );
});

export default function Gpu2dPlotApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const plotRef = useRef<Gpu2dPlot | null>(null);
  const idCounterRef = useRef(10);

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
  const [axisScaling2d, setAxisScaling2d] = useState<AxisScaling2D>(
    DEFAULT_AXIS_SCALING_2D,
  );
  const [axisScaling2dNotice, setAxisScaling2dNotice] = useState<string | null>(
    null,
  );
  const [axisScaling2dLoaded, setAxisScaling2dLoaded] = useState(false);
  const [axisScaling3d, setAxisScaling3d] = useState<AxisScaling3D>(
    DEFAULT_AXIS_SCALING_3D,
  );
  const [axisScaling3dNotice, setAxisScaling3dNotice] = useState<string | null>(
    null,
  );
  const [axisScaling3dLoaded, setAxisScaling3dLoaded] = useState(false);
  const [showCrosshair, setShowCrosshair] = useState(true);
  const [showColormapLegend, setShowColormapLegend] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(INITIAL_PLOT3D_ITEMS[0] ? [INITIAL_PLOT3D_ITEMS[0].id] : []),
  );
  const params = useExpressionParameters();

  // Independent 3D plotting & complex relief state
  const [camera3d, setCamera3d] = useState<Camera3D>(DEFAULT_CAMERA_3D);
  const [domainMode3d, setDomainMode3d] = useState<DomainMode3D>("dynamic");
  const [bounds3d, setBounds3d] = useState<Bounds3D>(DEFAULT_BOUNDS_3D);
  const [axisScale3d, setAxisScale3d] = useState<{
    x: number;
    y: number;
    z: number;
  }>({
    x: 1,
    y: 1,
    z: 1,
  });
  const [modifierKeys, setModifierKeys] = useState<{
    shift: boolean;
    ctrl: boolean;
  }>({
    shift: false,
    ctrl: false,
  });
  const modifierKeysRef = useRef(modifierKeys);
  modifierKeysRef.current = modifierKeys;
  const syncModifierKeysState = useCallback((shift: boolean, ctrl: boolean) => {
    if (
      modifierKeysRef.current.shift === shift &&
      modifierKeysRef.current.ctrl === ctrl
    ) {
      return;
    }
    const next = { shift, ctrl };
    modifierKeysRef.current = next;
    setModifierKeys(next);
  }, []);
  const [activeInteraction3d, setActiveInteraction3d] = useState<
    | null
    | { kind: "panZ" }
    | { kind: "panXY" }
    | { kind: "scaleAxis"; axis: Axis3D }
  >(null);
  const [isInteracting3d, setIsInteracting3d] = useState(false);
  const isInteracting3dRef = useRef(false);
  const isFractal3dRef = useRef(false);
  const wheel3dIdleTimerRef = useRef<number | null>(null);
  const beginInteraction3d = useCallback(() => {
    if (!isFractal3dRef.current) return;
    if (wheel3dIdleTimerRef.current !== null) {
      window.clearTimeout(wheel3dIdleTimerRef.current);
      wheel3dIdleTimerRef.current = null;
    }
    if (!isInteracting3dRef.current) {
      isInteracting3dRef.current = true;
      setIsInteracting3d(true);
    }
  }, []);
  const endInteraction3d = useCallback(() => {
    if (wheel3dIdleTimerRef.current !== null) {
      window.clearTimeout(wheel3dIdleTimerRef.current);
      wheel3dIdleTimerRef.current = null;
    }
    if (isInteracting3dRef.current) {
      isInteracting3dRef.current = false;
      setIsInteracting3d(false);
    }
  }, []);
  const pulseWheelInteraction3d = useCallback(() => {
    if (!isFractal3dRef.current) return;
    if (!isInteracting3dRef.current) {
      isInteracting3dRef.current = true;
      setIsInteracting3d(true);
    }
    if (wheel3dIdleTimerRef.current !== null) {
      window.clearTimeout(wheel3dIdleTimerRef.current);
    }
    wheel3dIdleTimerRef.current = window.setTimeout(() => {
      wheel3dIdleTimerRef.current = null;
      if (!drag3dRef.current && isInteracting3dRef.current) {
        isInteracting3dRef.current = false;
        setIsInteracting3d(false);
      }
    }, 140);
  }, []);
  useEffect(() => {
    return () => {
      if (wheel3dIdleTimerRef.current !== null) {
        window.clearTimeout(wheel3dIdleTimerRef.current);
        wheel3dIdleTimerRef.current = null;
      }
    };
  }, []);
  const [coordSystem3d, setCoordSystem3d] =
    useState<CoordSystem3D>("cartesian");
  const [axisLayout3d, setAxisLayout3d] = useState<AxisLayout3D>("cross");
  const [projection3d, setProjection3d] =
    useState<ProjectionMode3D>("orthographic");
  const [mode3d, setMode3d] = useState<InteractionMode3D>("orbit");
  const stableDynamicBoundsRef = useRef<Bounds3D>(DEFAULT_BOUNDS_3D);
  const meshRev3dRef = useRef(0);
  const [plot3dItems, setPlot3dItems] = useState<Plot3DItem[]>(() =>
    migrateLegacyCalculus3DState(INITIAL_PLOT3D_ITEMS),
  );
  const [selectedPlot3dId, setSelectedPlot3dId] = useState<string | null>(
    INITIAL_PLOT3D_ITEMS[0]?.id ?? null,
  );
  const [complex3dConfig, setComplex3dConfig] = useState<Complex3DConfig>(
    DEFAULT_COMPLEX_3D_CONFIG,
  );
  const [pins3d, setPins3d] = useState<PinnedPoint3D[]>([]);
  const [hoverHit3d, setHoverHit3d] = useState<PickHit3D | null>(null);
  const [selectedHandle3d, setSelectedHandle3d] =
    useState<SelectedHandle3D | null>(null);
  const [selectedEquilibrium3d, setSelectedEquilibrium3d] = useState<{
    itemId: string;
    eqIndex: number;
  } | null>(null);
  const dynamics3dJobs = usePlot3dDynamicsJobs();
  const pdeJobs = usePdeJobs();
  const lastPdeHashRef = useRef<Map<string, string>>(new Map());
  const [dynamics3dTrayOpen, setDynamics3dTrayOpen] = useState(false);
  const [dynamics3dTrayItemId, setDynamics3dTrayItemId] = useState<
    string | null
  >(null);
  const [dynamics3dTrayView, setDynamics3dTrayView] =
    useState<Dynamics3DTrayView>("poincare");
  const [dynamics3dTraySliceKind, setDynamics3dTraySliceKind] = useState<
    "basin" | "ftle"
  >("basin");
  const [highlightedPoincareWorld3d, setHighlightedPoincareWorld3d] =
    useState<Vec3 | null>(null);
  const [hoveredHandle3d, setHoveredHandle3d] =
    useState<SelectedHandle3D | null>(null);
  const [hoveredCriticalPoint3d, setHoveredCriticalPoint3d] = useState<{
    itemId: string;
    cpId: string;
  } | null>(null);
  const [hoveredGizmoHandle3d, setHoveredGizmoHandle3d] =
    useState<GizmoAxisHandle | null>(null);
  const [activeGizmoHandle3d, setActiveGizmoHandle3d] =
    useState<GizmoAxisHandle | null>(null);
  const [gizmoDragReadout, setGizmoDragReadout] = useState<string | null>(null);
  const activeGizmoOriginRef = useRef<{
    handle: SelectedHandle3D;
    origin: Vec3;
    scale: number;
    config: GizmoConfig3D;
  } | null>(null);

  const is3DViewport =
    workspaceTab === "3d" ||
    (workspaceTab === "complex" && complexDim === "3d");
  const is3DRef = useRef(is3DViewport);
  is3DRef.current = is3DViewport;
  const drag3dRef = useRef<
    | null
    | {
        kind: "orbit";
        pointerId: number;
        lastX: number;
        lastY: number;
        startX: number;
        startY: number;
        allowClickPin: boolean;
      }
    | {
        kind: "pan";
        pointerId: number;
        panMode: "screen" | "xy" | "z";
        startCamera: Camera3D;
        startX: number;
        startY: number;
        planeZ: number;
        startHit: Vec3 | null;
        zScreenVec: { x: number; y: number } | null;
      }
    | {
        kind: "scaleAxis";
        pointerId: number;
        axis: Axis3D;
        startX: number;
        startY: number;
        startAxisScale: { x: number; y: number; z: number };
        startBounds: Bounds3D;
        startDomainMode: DomainMode3D;
      }
    | {
        kind: "gizmo";
        pointerId: number;
        handle: SelectedHandle3D;
        axisHandle: GizmoAxisHandle;
        anchorOrigin: Vec3;
        gizmoConfig: GizmoConfig3D;
        lastX: number;
        lastY: number;
        anchorU?: number;
        anchorV?: number;
      }
    | {
        kind: "complexContourVertex";
        pointerId: number;
        contourId: string;
        index: number;
        zPlane: number;
      }
    | {
        kind: "complexContourCenter";
        pointerId: number;
        contourId: string;
        zPlane: number;
      }
    | {
        kind: "complexContourRadius";
        pointerId: number;
        contourId: string;
        zPlane: number;
      }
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
  const [inflectionItems, setInflectionItems] = useState<InflectionItem[]>([]);
  const [rootItems, setRootItems] = useState<RootItem[]>([]);
  const [intersectionItems, setIntersectionItems] = useState<
    IntersectionItem[]
  >([]);
  const [pendingIntersectFnId, setPendingIntersectFnId] = useState<
    string | null
  >(null);
  const [selectedInspectionPoint, setSelectedInspectionPoint] = useState<{
    functionId: string;
    pointId: string;
  } | null>(null);
  const [hoveredCriticalPoint2d, setHoveredCriticalPoint2d] = useState<{
    itemId: string;
    cpId: string;
  } | null>(null);
  const [hoveredVectorHandle, setHoveredVectorHandle] =
    useState<Vector2DHandleHit | null>(null);
  const [activeVectorHandle, setActiveVectorHandle] =
    useState<Vector2DHandleHit | null>(null);
  const [hoveredNonlinearHit, setHoveredNonlinearHit] =
    useState<NonlinearSolutionHit | null>(null);
  const [selectedBivariateIntHandle, setSelectedBivariateIntHandle] =
    useState<BivariateIntegrationHandle | null>(null);
  const [selectedOdeIC, setSelectedOdeIC] = useState<{
    itemId: string;
    icId: string;
  } | null>(null);
  const [selectedEquilibrium, setSelectedEquilibrium] = useState<{
    itemId: string;
    eqIndex: number;
  } | null>(null);
  const [selectedPeriodicOrbit, setSelectedPeriodicOrbit] = useState<{
    itemId: string;
    orbitId: string;
  } | null>(null);
  const [discreteMapAnimations, setDiscreteMapAnimations] = useState<
    Record<string, { playing: boolean; step: number }>
  >({});
  const [isDragging2d, setIsDragging2d] = useState(false);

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
  const [complexFeatures, setComplexFeatures] = useState<ComplexFeature[]>(
    EMPTY_COMPLEX_FEATURES,
  );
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
  >(EMPTY_CONTOUR_RESULTS);
  const [complexMode, setComplexMode] =
    useState<ComplexWorkspaceMode>("domain");
  isFractal3dRef.current =
    workspaceTab === "complex" &&
    complexDim === "3d" &&
    complexMode === "fractal";
  useEffect(() => {
    if (isFractal3dRef.current) return;
    endInteraction3d();
  }, [workspaceTab, complexDim, complexMode, endInteraction3d]);
  const [complexFractalConfig, setComplexFractalConfig] =
    useState<ComplexFractalConfig>(DEFAULT_COMPLEX_FRACTAL_CONFIG);
  const [complexNumbers, setComplexNumbers] = useState<ComplexNumberObject[]>(
    DEFAULT_COMPLEX_NUMBERS,
  );
  const [selectedComplexNumberId, setSelectedComplexNumberId] = useState<
    string | null
  >(DEFAULT_COMPLEX_NUMBERS[0]?.id ?? null);
  const [complexOpConfig, setComplexOpConfig] =
    useState<ComplexOperationConfig>(DEFAULT_COMPLEX_OPERATION_CONFIG);
  const [complexNumbersGuides, setComplexNumbersGuides] =
    useState<ComplexNumbersGuideConfig>(DEFAULT_COMPLEX_NUMBERS_GUIDE_CONFIG);

  const resolvedComplexMap = useMemo(
    () => resolveAllComplexNumbers(complexNumbers, angleUnit),
    [complexNumbers, angleUnit],
  );
  const resolvedComplexList = useMemo(
    () =>
      complexNumbers
        .map((obj) => resolvedComplexMap.get(obj.id)!)
        .filter(Boolean),
    [complexNumbers, resolvedComplexMap],
  );
  const complexOpEval = useMemo(
    () =>
      evaluateComplexOperation(complexOpConfig, resolvedComplexMap, angleUnit),
    [complexOpConfig, resolvedComplexMap, angleUnit],
  );

  const fractalValidRef = useRef<CompiledComplexFractal | null>(null);
  const fractalFramedOnceRef = useRef(false);
  const complexValidRef = useRef<CompiledComplexExpression | null>(null);
  const complexAnalysisGenRef = useRef(0);
  const complexContourGenRef = useRef(0);

  const [pointerScreen, setPointerScreen] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const pointerOverlayActiveRef = useRef(false);
  const updatePointerOverlayScreen = useCallback(
    (next: { x: number; y: number } | null) => {
      if (next === null) {
        if (!pointerOverlayActiveRef.current) return;
        pointerOverlayActiveRef.current = false;
        setPointerScreen(null);
        return;
      }
      pointerOverlayActiveRef.current = true;
      setPointerScreen((prev) =>
        prev &&
        Math.abs(prev.x - next.x) < 0.5 &&
        Math.abs(prev.y - next.y) < 0.5
          ? prev
          : next,
      );
    },
    [],
  );
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const pointerRenderRafRef = useRef<number | null>(null);
  const push2dSceneRef = useRef<(ptr: { x: number; y: number } | null) => void>(
    () => {},
  );
  const schedule2dPointerRender = useCallback(() => {
    if (pointerRenderRafRef.current !== null) return;
    pointerRenderRafRef.current = window.requestAnimationFrame(() => {
      pointerRenderRafRef.current = null;
      push2dSceneRef.current(lastPointerRef.current);
    });
  }, []);
  const complexHoverListenerRef = useRef<
    ((pos: { x: number; y: number } | null) => void) | null
  >(null);
  const subscribeComplexPointer = useCallback(
    (cb: (pos: { x: number; y: number } | null) => void) => {
      complexHoverListenerRef.current = cb;
      cb(lastPointerRef.current);
      return () => {
        if (complexHoverListenerRef.current === cb) {
          complexHoverListenerRef.current = null;
        }
      };
    },
    [],
  );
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
      setCanvasSize((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h },
      );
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
      .then(() => {
        if (!active) return;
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
      if (pointerRenderRafRef.current !== null) {
        window.cancelAnimationFrame(pointerRenderRafRef.current);
        pointerRenderRafRef.current = null;
      }
      ro.disconnect();
      plot.dispose();
      plotRef.current = null;
    };
  }, []);

  const activeVisualizations =
    coordSystem === "polar" ? polarVisualizations : visualizations;

  // Compile all visualization expressions with last-valid fallback caching & scoped parameters
  const compiled = useMemo(() => {
    const pv = params.values;
    const scopeKey = (expr: string, ctx: MathExprContextKind) => {
      const names = extractParametersFromExpression(expr, ctx);
      if (names.length === 0)
        return {
          scope: undefined as Record<string, number> | undefined,
          key: expr,
        };
      const scope: Record<string, number> = {};
      const parts: string[] = [];
      for (const n of names) {
        const v = pv[n] ?? DEFAULT_PARAM_CONFIG.value;
        scope[n] = v;
        parts.push(`${n}=${v}`);
      }
      return { scope, key: `${expr}||${parts.join(",")}` };
    };

    const realMap = new Map<string, CompiledRealCache>();
    const polarMap = new Map<string, CompiledRealCache>();
    const paramMap = new Map<string, CompiledParamCache>();
    const scalarMap = new Map<string, CompiledScalarCache>();
    const quiverMap = new Map<string, CompiledQuiverCache>();

    for (const item of activeVisualizations) {
      if (item.kind === "function" && !item.ode?.enabled) {
        const { scope, key } = scopeKey(item.expression, "real2d");
        const prev = realCacheRef.current.get(item.id);
        if (prev && prev.expr === key) {
          realMap.set(item.id, prev);
        } else {
          const res = compileRealFunction(item.expression, scope);
          const entry: CompiledRealCache = {
            expr: key,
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
        const { scope, key } = scopeKey(item.expression, "polar2d");
        const prev = polarCacheRef.current.get(item.id);
        if (prev && prev.expr === key) {
          polarMap.set(item.id, prev);
        } else {
          const res = compilePolarFunction(item.expression, scope);
          const entry: CompiledRealCache = {
            expr: key,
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
        const sx = scopeKey(item.xExpr, "parametric2d");
        const sy = scopeKey(item.yExpr, "parametric2d");
        const prev = paramCacheRef.current.get(item.id);
        if (prev && prev.xExpr === sx.key && prev.yExpr === sy.key) {
          paramMap.set(item.id, prev);
        } else {
          const rx = compileParametricFunction(item.xExpr, sx.scope);
          const ry = compileParametricFunction(item.yExpr, sy.scope);
          const error = rx.error
            ? `x(t): ${rx.error}`
            : ry.error
              ? `y(t): ${ry.error}`
              : null;
          const entry: CompiledParamCache = {
            xExpr: sx.key,
            yExpr: sy.key,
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
      } else if (
        item.kind === "contour" ||
        item.kind === "heatmap" ||
        (item.kind === "function" && Boolean(item.ode?.enabled))
      ) {
        const { scope, key } = scopeKey(item.expression, "scalar2d");
        const prev = scalarCacheRef.current.get(item.id);
        if (prev && prev.expr === key) {
          scalarMap.set(item.id, prev);
        } else {
          const res = compileScalarField(item.expression, scope);
          const gpu =
            item.kind === "contour" && res.ok
              ? compileScalarFieldToGpu(item.expression, scope)
              : null;
          const entry: CompiledScalarCache = {
            expr: key,
            evaluator: res.ok
              ? res.evaluator
              : item.expression.trim()
                ? (prev?.evaluator ?? null)
                : null,
            gpu: res.ok
              ? gpu
              : item.expression.trim()
                ? (prev?.gpu ?? null)
                : null,
            tex: res.ok ? res.tex : (prev?.tex ?? ""),
            error: res.error,
          };
          scalarMap.set(item.id, entry);
        }
      } else if (item.kind === "quiver") {
        const sp = scopeKey(item.pExpr, "scalar2d");
        const sq = scopeKey(item.qExpr, "scalar2d");
        const prev = quiverCacheRef.current.get(item.id);
        if (prev && prev.pExpr === sp.key && prev.qExpr === sq.key) {
          quiverMap.set(item.id, prev);
        } else {
          const rp = compileScalarField(item.pExpr, sp.scope);
          const rq = compileScalarField(item.qExpr, sq.scope);
          const error = rp.error
            ? `P(x,y): ${rp.error}`
            : rq.error
              ? `Q(x,y): ${rq.error}`
              : null;
          const pEval = rp.ok
            ? rp.evaluator
            : item.pExpr.trim()
              ? (prev?.pEval ?? null)
              : null;
          const qEval = rq.ok
            ? rq.evaluator
            : item.qExpr.trim()
              ? (prev?.qEval ?? null)
              : null;
          const entry: CompiledQuiverCache = {
            pExpr: sp.key,
            qExpr: sq.key,
            pEval,
            qEval,
            divEval:
              pEval && qEval ? createDivergenceEvaluator(pEval, qEval) : null,
            curlEval: pEval && qEval ? createCurlEvaluator(pEval, qEval) : null,
            pTex: rp.ok ? rp.tex : (prev?.pTex ?? ""),
            qTex: rq.ok ? rq.tex : (prev?.qTex ?? ""),
            error,
          };
          quiverMap.set(item.id, entry);
        }
      } else if (item.kind === "discreteMap") {
        const sx = scopeKey(item.xExpr, "scalar2d");
        const sy = scopeKey(item.yExpr, "scalar2d");
        const prev = quiverCacheRef.current.get(item.id);
        if (prev && prev.pExpr === sx.key && prev.qExpr === sy.key) {
          quiverMap.set(item.id, prev);
        } else {
          const rx = compileScalarField(item.xExpr, sx.scope);
          const ry = compileScalarField(item.yExpr, sy.scope);
          const error = rx.error
            ? `x_{n+1}: ${rx.error}`
            : ry.error
              ? `y_{n+1}: ${ry.error}`
              : null;
          const pEval = rx.ok
            ? rx.evaluator
            : item.xExpr.trim()
              ? (prev?.pEval ?? null)
              : null;
          const qEval = ry.ok
            ? ry.evaluator
            : item.yExpr.trim()
              ? (prev?.qEval ?? null)
              : null;
          const entry: CompiledQuiverCache = {
            pExpr: sx.key,
            qExpr: sy.key,
            pEval,
            qEval,
            divEval: null,
            curlEval: null,
            pTex: rx.ok ? rx.tex : (prev?.pTex ?? ""),
            qTex: ry.ok ? ry.tex : (prev?.qTex ?? ""),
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
  }, [activeVisualizations, coordSystem, params.values]);

  const discreteMapItems = useMemo(
    () =>
      visualizations.filter(
        (v): v is DiscreteMapItem => v.kind === "discreteMap",
      ),
    [visualizations],
  );

  const vectorItems = useMemo(
    () => visualizations.filter((v): v is Vector2DItem => v.kind === "vector"),
    [visualizations],
  );

  const vectorSystem = useMemo(
    () => resolveVectorSystem(vectorItems),
    [vectorItems],
  );

  const discreteMapAnimCaps = useMemo(() => {
    const caps: Record<string, number> = {};
    for (const dm of discreteMapItems) {
      const anim = discreteMapAnimations[dm.id];
      if (anim) {
        caps[dm.id] = Math.max(
          0,
          Math.min(dm.iterations, Math.floor(anim.step)),
        );
      }
    }
    return caps;
  }, [discreteMapItems, discreteMapAnimations]);

  const discreteMapAnimMap = useMemo(
    () => new Map(Object.entries(discreteMapAnimations)),
    [discreteMapAnimations],
  );

  // Advance playing discrete-map orbit animations
  useEffect(() => {
    const hasPlaying = Object.values(discreteMapAnimations).some(
      (a) => a.playing,
    );
    if (!hasPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();
    const fracCarry: Record<string, number> = {};

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      setDiscreteMapAnimations((prev) => {
        let changed = false;
        const next: Record<string, { playing: boolean; step: number }> = {
          ...prev,
        };
        for (const dm of discreteMapItems) {
          const cur = prev[dm.id];
          if (!cur?.playing) continue;
          const speed = Math.max(1, dm.animationSpeed || 24);
          const acc = (fracCarry[dm.id] ?? 0) + dt * speed;
          const whole = Math.floor(acc);
          fracCarry[dm.id] = acc - whole;
          if (whole <= 0) continue;
          const nextStep = Math.min(dm.iterations, cur.step + whole);
          const stillPlaying = nextStep < dm.iterations;
          if (nextStep !== cur.step || stillPlaying !== cur.playing) {
            next[dm.id] = { playing: stillPlaying, step: nextStep };
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [discreteMapItems, discreteMapAnimations]);

  const palette =
    themeMode === "dark" ? DARK_THEME_PALETTE : LIGHT_THEME_PALETTE;
  const realFunctions = useMemo(
    () =>
      visualizations.filter(
        (v): v is RealFunctionItem => v.kind === "function" && !v.ode?.enabled,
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
      activeVisualizations.flatMap((v) => {
        if (!v.visible) return [];
        if (
          v.kind === "heatmap" ||
          (v.kind === "contour" && Boolean(v.showHeatmap))
        ) {
          return [v.id];
        }
        if (v.kind === "quiver") {
          const ids: string[] = [];
          if (v.divergence?.enabled && v.divergence?.showHeatmap) {
            ids.push(`${v.id}:div`);
          }
          if (v.curl?.enabled && v.curl?.showHeatmap) {
            ids.push(`${v.id}:curl`);
          }
          return ids;
        }
        if (v.kind === "discreteMap") {
          if (v.basins?.enabled) return [`${v.id}:basins`];
          if (v.attractor?.enabled && v.attractor?.renderMode === "density") {
            return [`${v.id}:density`];
          }
          return [];
        }
        return [];
      }),
    [activeVisualizations],
  );

  const bivariateInspectionResults = useMemo(() => {
    const map = new Map<string, BivariateDiffResult>();
    if (coordSystem === "complex") return map;
    for (const item of activeVisualizations) {
      if (item.kind !== "contour" || !isBivariateDiffEnabled(item)) continue;
      const pts = item.inspectionPoints;
      if (!pts || pts.length === 0) continue;
      const c = compiled.scalarMap.get(item.id);
      if (!c?.evaluator) continue;
      for (const pt of pts) {
        map.set(
          `${item.id}:${pt.id}`,
          evaluateBivariateDiff(c.evaluator, pt.x, pt.y),
        );
      }
    }
    return map;
  }, [activeVisualizations, compiled.scalarMap, coordSystem]);

  const bivariateIntegrationResults = useMemo(() => {
    const map = new Map<string, BivariateIntegrationResult>();
    if (coordSystem === "complex") return map;
    for (const item of activeVisualizations) {
      if (
        item.kind !== "contour" ||
        !hasAnyBivariateIntegrationEnabled(item.integration)
      ) {
        continue;
      }
      const c = compiled.scalarMap.get(item.id);
      if (!c?.evaluator) continue;
      map.set(
        item.id,
        computeBivariateIntegrals(c.evaluator, item.integration, params.values),
      );
    }
    return map;
  }, [activeVisualizations, compiled.scalarMap, coordSystem, params.values]);

  const bivariateIntegrationOverlays = useMemo(() => {
    const list: BivariateIntegrationOverlay2D[] = [];
    if (coordSystem === "complex") return list;
    for (const item of activeVisualizations) {
      if (
        !item.visible ||
        item.kind !== "contour" ||
        !hasAnyBivariateIntegrationEnabled(item.integration)
      ) {
        continue;
      }
      const ov = buildBivariateIntegrationOverlayGeometry(
        item.id,
        item.integration,
        params.values,
      );
      if (ov) list.push(ov);
    }
    return list;
  }, [activeVisualizations, coordSystem, params.values]);

  const vectorFieldInspectionResults = useMemo(() => {
    const map = new Map<string, VectorFieldInspectResult>();
    if (coordSystem === "complex") return map;
    for (const item of activeVisualizations) {
      if (item.kind !== "quiver") continue;
      const pts = item.inspectionPoints;
      if (!pts || pts.length === 0) continue;
      const c = compiled.quiverMap.get(item.id);
      if (!c?.pEval || !c?.qEval) continue;
      for (const pt of pts) {
        map.set(
          `${item.id}:${pt.id}`,
          evaluateVectorFieldInspect(c.pEval, c.qEval, pt.x, pt.y),
        );
      }
    }
    return map;
  }, [activeVisualizations, compiled.quiverMap, coordSystem]);

  const odeViewBounds = useMemo(
    () =>
      getWorldBounds(
        transform,
        Math.max(1, canvasSize.width),
        Math.max(1, canvasSize.height),
      ),
    [transform, canvasSize.width, canvasSize.height],
  );

  const odeResults = useMemo(() => {
    const map = new Map<string, OdeIntegrationResult>();
    if (coordSystem !== "cartesian") return map;
    for (const item of visualizations) {
      if (item.kind === "function" && item.ode?.enabled) {
        const c = compiled.scalarMap.get(item.id);
        if (!c?.evaluator) continue;
        const odeCfg = resolveRealFunctionOde(item.ode);
        for (const ic of odeCfg.initialConditions) {
          map.set(
            `${item.id}:${ic.id}`,
            integrateScalarOde(
              c.evaluator,
              ic.x,
              ic.y,
              odeCfg.solver,
              odeViewBounds,
              ic.direction,
            ),
          );
        }
      } else if (item.kind === "quiver" && item.dynamicalSystem?.enabled) {
        const c = compiled.quiverMap.get(item.id);
        if (!c?.pEval || !c?.qEval) continue;
        const dynSys = resolveVectorFieldDynamicalSystem(item.dynamicalSystem);
        for (const ic of dynSys.initialConditions) {
          map.set(
            `${item.id}:${ic.id}`,
            integrateDynamicSystem(
              c.pEval,
              c.qEval,
              ic.x,
              ic.y,
              dynSys.solver,
              odeViewBounds,
              ic.direction,
            ),
          );
        }
      }
    }
    return map;
  }, [
    coordSystem,
    visualizations,
    compiled.scalarMap,
    compiled.quiverMap,
    odeViewBounds,
  ]);

  const odeEquilibria = useMemo(() => {
    const map = new Map<string, EquilibriumAnalysis[]>();
    if (coordSystem !== "cartesian") return map;
    for (const item of visualizations) {
      if (item.kind !== "quiver" || !item.dynamicalSystem?.enabled) continue;
      const c = compiled.quiverMap.get(item.id);
      if (!c?.pEval || !c?.qEval) continue;
      map.set(item.id, findEquilibria(c.pEval, c.qEval, odeViewBounds));
    }
    return map;
  }, [coordSystem, visualizations, compiled.quiverMap, odeViewBounds]);

  const higherOrderOdeParsed = useMemo(() => {
    const map = new Map<string, ParsedHigherOrderOde>();
    if (coordSystem !== "cartesian") return map;
    for (const item of visualizations) {
      if (item.kind !== "higherOrderOde") continue;
      map.set(
        item.id,
        parseAndCompileHigherOrderOde(item.rhsExpr, item.order, params.values),
      );
    }
    return map;
  }, [coordSystem, visualizations, params.values]);

  const higherOrderOdeResults = useMemo(() => {
    const map = new Map<string, HigherOrderOdeIntegrationResult>();
    if (coordSystem !== "cartesian") return map;
    for (const item of visualizations) {
      if (item.kind !== "higherOrderOde") continue;
      const parsed = higherOrderOdeParsed.get(item.id);
      if (!parsed?.ok || !parsed.evaluator) continue;
      for (const ic of item.initialConditions) {
        map.set(
          `${item.id}:${ic.id}`,
          integrateHigherOrderOde(
            parsed.evaluator,
            parsed.order,
            ic,
            item.solver,
            ic.direction,
          ),
        );
      }
    }
    return map;
  }, [coordSystem, visualizations, higherOrderOdeParsed]);

  const discreteMapOrbits = useMemo(() => {
    const map = new Map<string, DiscreteOrbitResult>();
    if (coordSystem !== "cartesian") return map;
    for (const item of discreteMapItems) {
      const c = compiled.quiverMap.get(item.id);
      if (!c?.pEval || !c?.qEval) continue;
      const cap = discreteMapAnimCaps[item.id];
      for (const ic of item.initialConditions) {
        map.set(
          `${item.id}:${ic.id}`,
          iterateDiscreteOrbit(
            c.pEval,
            c.qEval,
            ic.x,
            ic.y,
            item.iterations,
            item.escapeRadius,
            cap,
          ),
        );
      }
    }
    return map;
  }, [coordSystem, discreteMapItems, compiled.quiverMap, discreteMapAnimCaps]);

  const discreteJobs = useDiscreteMapJobs();

  useEffect(() => {
    const keepIds = new Set(discreteMapItems.map((m) => m.id));
    discreteJobs.clearItemResults(keepIds);
  }, [discreteMapItems, discreteJobs.clearItemResults]);

  useEffect(() => {
    if (coordSystem !== "cartesian") return;
    if (isDragging2d) return;
    if (discreteMapItems.length === 0) return;

    const timer = window.setTimeout(() => {
      const roundB = (n: number) => Number(n.toFixed(4));
      const boundsKey = `${roundB(odeViewBounds.xMin)}_${roundB(odeViewBounds.xMax)}_${roundB(odeViewBounds.yMin)}_${roundB(odeViewBounds.yMax)}`;
      const { width, height } = canvasSize;

      for (const item of discreteMapItems) {
        if (!item.visible) continue;
        const c = compiled.quiverMap.get(item.id);
        if (!c?.pEval || !c?.qEval || c.error) continue;

        const usedNames = extractParametersFromExpressions([
          { expr: item.xExpr, context: "scalar2d" },
          { expr: item.yExpr, context: "scalar2d" },
        ]);
        const mapParams: Record<string, number> = {};
        for (const name of usedNames) {
          if (Object.prototype.hasOwnProperty.call(params.values, name)) {
            mapParams[name] = params.values[name];
          }
        }
        const paramsKey = JSON.stringify(mapParams);
        const icKey = item.initialConditions
          .map(
            (ic) =>
              `${ic.visible ? 1 : 0}:${ic.x.toFixed(5)},${ic.y.toFixed(5)}`,
          )
          .join("|");

        const attr = { ...DEFAULT_DISCRETE_ATTRACTOR, ...item.attractor };
        const periodicCfg = { ...DEFAULT_DISCRETE_PERIODIC, ...item.periodic };
        const basinCfg = { ...DEFAULT_DISCRETE_BASINS, ...item.basins };
        const existing = discreteJobs.resultsByItem.get(item.id);

        if (periodicCfg.enabled) {
          const extraSeeds = item.initialConditions.map((ic) => ({
            x: ic.x,
            y: ic.y,
          }));
          const sig = `${item.xExpr}|${item.yExpr}|${paramsKey}|${boundsKey}|${periodicCfg.maxPeriod}|${item.escapeRadius}|${icKey}`;
          discreteJobs.runJob(
            {
              kind: "periodic",
              itemId: item.id,
              xExpr: item.xExpr,
              yExpr: item.yExpr,
              params: mapParams,
              bounds: odeViewBounds,
              maxPeriod: periodicCfg.maxPeriod,
              escapeRadius: item.escapeRadius,
              extraSeeds,
            },
            sig,
          );
        }

        if (item.showLyapunov) {
          const seed = item.initialConditions.find((ic) => ic.visible) ??
            item.initialConditions[0] ?? { x: 0.1, y: 0.1 };
          const sampleSteps = Math.max(400, item.iterations);
          const sig = `${item.xExpr}|${item.yExpr}|${paramsKey}|${seed.x.toFixed(5)},${seed.y.toFixed(5)}|${item.transient}|${sampleSteps}|${item.escapeRadius}`;
          discreteJobs.runJob(
            {
              kind: "lyapunov",
              itemId: item.id,
              xExpr: item.xExpr,
              yExpr: item.yExpr,
              params: mapParams,
              x0: seed.x,
              y0: seed.y,
              transient: item.transient,
              sampleSteps,
              escapeRadius: item.escapeRadius,
            },
            sig,
          );
        }

        if (attr.enabled || basinCfg.enabled) {
          const iterations = attr.enabled ? attr.iterations : 1200;
          const transient = attr.enabled ? attr.transient : item.transient;
          const buildHeatmap = attr.enabled && attr.renderMode === "density";
          const heatmapWidth = 160;
          const heatmapHeight = 120;
          const sig = `${item.xExpr}|${item.yExpr}|${paramsKey}|${icKey}|${boundsKey}|${iterations}|${transient}|${item.escapeRadius}|${buildHeatmap ? 1 : 0}|${attr.rampId}|${attr.heatmapOpacity}`;
          discreteJobs.runJob(
            {
              kind: "attractor",
              itemId: item.id,
              xExpr: item.xExpr,
              yExpr: item.yExpr,
              params: mapParams,
              initialConditions: item.initialConditions,
              bounds: odeViewBounds,
              iterations,
              transient,
              escapeRadius: item.escapeRadius,
              maxPointsCap: 12000,
              buildHeatmap,
              heatmapWidth,
              heatmapHeight,
              rampId: attr.rampId,
              heatmapOpacity: attr.heatmapOpacity,
            },
            sig,
          );
        }

        if (basinCfg.enabled) {
          const resWidth = basinCfg.resolution;
          const resHeight = Math.max(
            32,
            Math.round((resWidth * Math.max(1, height)) / Math.max(1, width)),
          );
          const periodicOrbits = existing?.periodic ?? [];
          const refPts = existing?.attractorCloud?.points ?? [];
          const periodicKey = periodicOrbits
            .map(
              (p) =>
                `${p.id}:${p.points[0]?.x.toFixed(3)},${p.points[0]?.y.toFixed(3)}`,
            )
            .join("|");
          const refKey =
            refPts.length > 0
              ? `${refPts.length}:${refPts[0].x.toFixed(3)},${refPts[0].y.toFixed(3)}:${refPts[refPts.length - 1].x.toFixed(3)},${refPts[refPts.length - 1].y.toFixed(3)}`
              : "0";
          const sig = `${item.xExpr}|${item.yExpr}|${paramsKey}|${boundsKey}|${resWidth}x${resHeight}|${basinCfg.maxIterations}|${basinCfg.opacity}|${item.escapeRadius}|${periodicKey}|${refKey}`;
          discreteJobs.runJob(
            {
              kind: "basins",
              itemId: item.id,
              xExpr: item.xExpr,
              yExpr: item.yExpr,
              params: mapParams,
              bounds: odeViewBounds,
              width: resWidth,
              height: resHeight,
              periodicOrbits,
              escapeRadius: item.escapeRadius,
              maxIterations: basinCfg.maxIterations,
              opacity: basinCfg.opacity,
              attractorReferencePoints: refPts,
              progressive: true,
            },
            sig,
          );
        }
      }
    }, 120);

    return () => window.clearTimeout(timer);
  }, [
    coordSystem,
    isDragging2d,
    discreteMapItems,
    compiled.quiverMap,
    params.values,
    odeViewBounds,
    canvasSize.width,
    canvasSize.height,
    discreteJobs.runJob,
    discreteJobs.resultsByItem,
  ]);

  const discreteMapLyapunovs = useMemo(() => {
    const map = new Map<string, DiscreteLyapunovResult>();
    if (coordSystem !== "cartesian") return map;
    for (const item of discreteMapItems) {
      if (!item.showLyapunov) continue;
      const res = discreteJobs.resultsByItem.get(item.id)?.lyapunov;
      if (res) map.set(item.id, res);
    }
    return map;
  }, [coordSystem, discreteMapItems, discreteJobs.resultsByItem]);

  const discreteMapPeriodic = useMemo(() => {
    const map = new Map<string, PeriodicOrbitAnalysis[]>();
    if (coordSystem !== "cartesian") return map;
    for (const item of discreteMapItems) {
      if (!item.periodic?.enabled) continue;
      const res = discreteJobs.resultsByItem.get(item.id)?.periodic;
      if (res) map.set(item.id, res);
    }
    return map;
  }, [coordSystem, discreteMapItems, discreteJobs.resultsByItem]);

  const discreteMapBasinStatus = useMemo(() => {
    const map = new Map<string, DiscreteMapJobStatus>();
    for (const item of discreteMapItems) {
      const st = discreteJobs.resultsByItem.get(item.id)?.status.basins;
      if (st) map.set(item.id, st);
    }
    return map;
  }, [discreteMapItems, discreteJobs.resultsByItem]);

  const compiledOperators = useUnivariateOperatorsAsync({
    active: coordSystem === "cartesian",
    realFunctions,
    xMin: odeViewBounds.xMin,
    xMax: odeViewBounds.xMax,
    ySpanHint: odeViewBounds.yMax - odeViewBounds.yMin,
    viewportWidthPx: canvasSize.width,
    paramValues: params.values,
  });

  const nonlinearSystems = useMemo(
    () =>
      visualizations.filter(
        (v): v is NonlinearSystemItem => v.kind === "nonlinearSystem",
      ),
    [visualizations],
  );

  const {
    results: nonlinearResults,
    resolveSystemNow: resolveNonlinearSystemNow,
  } = useNonlinearSystemsAsync({
    active: coordSystem === "cartesian",
    systems: nonlinearSystems,
    viewportBounds: odeViewBounds,
    paramValues: params.values,
  });

  const derivedCurveLegends = useMemo(() => {
    const list: DerivedCurveLegendEntry[] = [];
    if (coordSystem !== "cartesian") return list;
    for (const fn of realFunctions) {
      if (fn.ode?.enabled) continue;
      for (const op of fn.operators ?? []) {
        if (!op.visible) continue;
        const compiledOp = compiledOperators.get(`${fn.id}:${op.id}`);
        if (!compiledOp || !compiledOp.ok) continue;
        if (!compiledOp.evaluator && compiledOp.status !== "computing")
          continue;
        list.push({
          id: `${fn.id}:${op.id}`,
          label: compiledOp.label,
          color: op.color,
          lineStyle: op.lineStyle,
          detail:
            compiledOp.effectiveDirection === "right"
              ? "x < a"
              : compiledOp.effectiveDirection === "left"
                ? "x > a"
                : undefined,
          status: compiledOp.status,
          progress: compiledOp.progress,
          backend: compiledOp.backend,
          isPartial: compiledOp.isPartial,
        });
      }
    }
    return list;
  }, [coordSystem, realFunctions, compiledOperators]);

  const eligibleRealEvaluators = useMemo(() => {
    const out: Array<{
      id: string;
      evaluator: ScalarEvaluator;
      color: string;
      visible: boolean;
      label?: string;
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
      for (const op of fn.operators ?? []) {
        if (!op.visible) continue;
        const compiledOp = compiledOperators.get(`${fn.id}:${op.id}`);
        if (compiledOp?.ok && compiledOp.evaluator) {
          out.push({
            id: `${fn.id}:${op.id}`,
            evaluator: compiledOp.evaluator,
            color: op.color,
            visible: true,
            label: compiledOp.shortLabel,
          });
        }
      }
    }
    return out;
  }, [realFunctions, compiled.realMap, compiledOperators]);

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

  const complexParamNames = useMemo(
    () => extractParametersFromExpression(complexExpr, "complex"),
    [complexExpr],
  );

  const complexParamScope = useMemo(() => {
    if (complexParamNames.length === 0) return undefined;
    const scope: Record<string, number> = {};
    for (const name of complexParamNames) {
      scope[name] = params.values[name] ?? DEFAULT_PARAM_CONFIG.value;
    }
    return scope;
  }, [complexParamNames, params.values]);

  const complexParamKey = useMemo(() => {
    if (!complexParamScope) return "";
    return complexParamNames
      .slice()
      .sort()
      .map((n) => `${n}=${complexParamScope[n]}`)
      .join(",");
  }, [complexParamNames, complexParamScope]);

  const compiledComplex = useMemo(
    () => compileComplexExpression(complexExpr, complexParamScope),
    [complexExpr, complexParamScope],
  );

  const compiledComplexKey = useMemo(
    () =>
      complexParamKey
        ? `${compiledComplex.expression}||${complexParamKey}`
        : compiledComplex.expression,
    [compiledComplex.expression, complexParamKey],
  );

  const complexValidKeyRef = useRef<string>("");

  // Preserve last valid compiled complex expression so typing mid-formula stays smooth
  const activeCompiledComplex = useMemo(() => {
    if (compiledComplex.ok) {
      complexValidRef.current = compiledComplex;
      complexValidKeyRef.current = compiledComplexKey;
      return compiledComplex;
    }
    return complexValidRef.current;
  }, [compiledComplex, compiledComplexKey]);

  const activeComplexExprKey = compiledComplex.ok
    ? compiledComplexKey
    : complexValidKeyRef.current;

  const fractalParamNames = useMemo(() => {
    const names = extractParametersFromExpressions([
      { expr: complexFractalConfig.formula, context: "complex" },
      { expr: complexFractalConfig.derivFormula, context: "complex" },
      { expr: complexFractalConfig.secondDerivFormula, context: "complex" },
    ]);
    return names.filter((n) => !FRACTAL_RESERVED_SYMBOLS.has(n));
  }, [
    complexFractalConfig.formula,
    complexFractalConfig.derivFormula,
    complexFractalConfig.secondDerivFormula,
  ]);

  const fractalParamScope = useMemo(() => {
    if (fractalParamNames.length === 0) return undefined;
    const scope: Record<string, number> = {};
    for (const name of fractalParamNames) {
      scope[name] = params.values[name] ?? DEFAULT_PARAM_CONFIG.value;
    }
    return scope;
  }, [fractalParamNames, params.values]);

  const compiledFractal = useMemo(
    () => compileComplexFractal(complexFractalConfig, fractalParamScope),
    [complexFractalConfig, fractalParamScope],
  );

  const activeCompiledFractal = useMemo(() => {
    if (compiledFractal.ok) {
      fractalValidRef.current = compiledFractal;
      return compiledFractal;
    }
    return fractalValidRef.current;
  }, [compiledFractal]);

  const computeSnapHit = useCallback(
    (ptr: { x: number; y: number } | null) => {
      if (coordSystem === "complex") return null;
      if (!ptr) return null;
      if (!snapping.enabled && mode === "pan") return null;
      const thresh =
        mode === "pan"
          ? snapping.thresholdPx
          : Math.max(snapping.thresholdPx, 28);
      if (coordSystem === "polar") {
        return findClosestPolarSnapPoint(
          eligiblePolarCurves,
          ptr.x,
          ptr.y,
          angleUnit,
          transform,
          thresh,
        );
      }
      return findClosestSnapPoint(
        eligibleRealEvaluators,
        ptr.x,
        ptr.y,
        transform,
        thresh,
      );
    },
    [
      coordSystem,
      angleUnit,
      snapping.enabled,
      snapping.thresholdPx,
      mode,
      eligibleRealEvaluators,
      eligiblePolarCurves,
      transform,
    ],
  );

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
          secondDerivative: null,
          secondDifferentiable: false,
          concavity: "undefined",
          secondReason: "Function unavailable",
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
      map.set(
        tan.id,
        computePolarDerivative(c.evaluator, tan.theta, angleUnit),
      );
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

  const inflectionResults = useMemo(() => {
    const map = new Map<string, InflectionPoint[]>();
    for (const item of inflectionItems) {
      const c = compiled.realMap.get(item.functionId);
      if (!c?.evaluator) {
        map.set(item.id, []);
        continue;
      }
      map.set(
        item.id,
        findInflections(c.evaluator, visibleBounds.xMin, visibleBounds.xMax),
      );
    }
    return map;
  }, [
    inflectionItems,
    compiled.realMap,
    visibleBounds.xMin,
    visibleBounds.xMax,
  ]);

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

  // Dynamic critical-point detection for 2D scalar functions f(x, y) over visibleBounds,
  // reusing the same oscillation-aware solver, caching, and pan/zoom debounce as 3D mode.
  const criticalConfigKey2d = useMemo(() => {
    if (is3DViewport || coordSystem === "complex") return "off";
    const parts: string[] = [];
    for (const item of activeVisualizations) {
      if (
        !item.visible ||
        item.kind !== "contour" ||
        !isBivariateDiffEnabled(item) ||
        !item.detectCriticalPoints
      ) {
        continue;
      }
      parts.push(`${item.id}|${item.expression}`);
    }
    return parts.join(";;");
  }, [is3DViewport, coordSystem, activeVisualizations]);

  const criticalDomainKey2d = useMemo(() => {
    if (is3DViewport || coordSystem === "complex") return "off";
    const r = (n: number) => Math.round(n * 1e4) / 1e4;
    return `${r(visibleBounds.xMin)},${r(visibleBounds.xMax)},${r(visibleBounds.yMin)},${r(visibleBounds.yMax)}`;
  }, [is3DViewport, coordSystem, visibleBounds]);

  const [criticalPoints2d, setCriticalPoints2d] = useState<
    Map<string, CriticalPoint3D[]>
  >(() => new Map());
  const prevCriticalMeta2dRef = useRef<{
    configKey: string;
    domainKey: string;
    scalarMap: typeof compiled.scalarMap;
    hasRun: boolean;
  }>({
    configKey: "",
    domainKey: "",
    scalarMap: compiled.scalarMap,
    hasRun: false,
  });

  useEffect(() => {
    const prev = prevCriticalMeta2dRef.current;
    const isOff =
      is3DViewport || coordSystem === "complex" || !criticalConfigKey2d;

    if (isOff) {
      if (prev.configKey !== "off" || !prev.hasRun) {
        prevCriticalMeta2dRef.current = {
          configKey: "off",
          domainKey: criticalDomainKey2d,
          scalarMap: compiled.scalarMap,
          hasRun: true,
        };
        setCriticalPoints2d((m) => (m.size === 0 ? m : new Map()));
        setHoveredCriticalPoint2d(null);
      }
      return;
    }

    if (
      prev.hasRun &&
      prev.configKey === criticalConfigKey2d &&
      prev.domainKey === criticalDomainKey2d &&
      prev.scalarMap === compiled.scalarMap
    ) {
      return;
    }

    const domainOnlyChange =
      prev.hasRun &&
      prev.configKey === criticalConfigKey2d &&
      prev.scalarMap === compiled.scalarMap &&
      prev.domainKey !== criticalDomainKey2d;

    const runDetection = () => {
      const next = new Map<string, CriticalPoint3D[]>();
      for (const item of activeVisualizations) {
        if (
          !item.visible ||
          item.kind !== "contour" ||
          !isBivariateDiffEnabled(item) ||
          !item.detectCriticalPoints
        ) {
          continue;
        }
        const c = compiled.scalarMap.get(item.id);
        if (!c?.evaluator) continue;
        const cps = detectCriticalPoints3D(
          c.evaluator,
          visibleBounds.xMin,
          visibleBounds.xMax,
          visibleBounds.yMin,
          visibleBounds.yMax,
          18,
        );
        next.set(item.id, cps);
      }
      prevCriticalMeta2dRef.current = {
        configKey: criticalConfigKey2d,
        domainKey: criticalDomainKey2d,
        scalarMap: compiled.scalarMap,
        hasRun: true,
      };
      setCriticalPoints2d(next);
      setHoveredCriticalPoint2d((cur) => {
        if (!cur) return null;
        const list = next.get(cur.itemId);
        return list?.some((p) => p.id === cur.cpId) ? cur : null;
      });
    };

    if (domainOnlyChange) {
      const timer = window.setTimeout(runDetection, 180);
      return () => window.clearTimeout(timer);
    }
    runDetection();
  }, [
    is3DViewport,
    coordSystem,
    criticalConfigKey2d,
    criticalDomainKey2d,
    visibleBounds.xMin,
    visibleBounds.xMax,
    visibleBounds.yMin,
    visibleBounds.yMax,
    activeVisualizations,
    compiled.scalarMap,
  ]);

  // Resolve active 3D domain bounds (Dynamic follows camera zoom/pan smoothly with per-axis scaling)
  const activeBounds3d = useMemo<Bounds3D>(() => {
    if (domainMode3d === "custom") return bounds3d;
    const next = computeDynamicBounds3D(camera3d, { axisScale: axisScale3d });
    if (boundsApproxEqual(stableDynamicBoundsRef.current, next, 1e-5)) {
      return stableDynamicBoundsRef.current;
    }
    stableDynamicBoundsRef.current = next;
    return next;
  }, [domainMode3d, bounds3d, camera3d, axisScale3d]);

  const activeAxisScaling2d = useMemo<AxisScaling2D | undefined>(
    () =>
      coordSystem === "cartesian" && isAnyAxisNonlinear2D(axisScaling2d)
        ? axisScaling2d
        : undefined,
    [coordSystem, axisScaling2d],
  );

  const activeAxisScaling3d = useMemo<AxisScaling3D | undefined>(
    () =>
      workspaceTab === "3d" &&
      coordSystem3d === "cartesian" &&
      isAnyAxisNonlinear3D(axisScaling3d)
        ? axisScaling3d
        : undefined,
    [workspaceTab, coordSystem3d, axisScaling3d],
  );

  // Hydrate persisted 2D/3D axis scaling settings once on client mount
  useEffect(() => {
    setAxisScaling2d(loadAxisScaling2D(AXIS_SCALE_STORAGE_KEYS.gpu2d));
    setAxisScaling2dLoaded(true);
    setAxisScaling3d(loadAxisScaling3D(AXIS_SCALE_STORAGE_KEYS.gpu3d));
    setAxisScaling3dLoaded(true);
  }, []);

  useEffect(() => {
    if (!axisScaling2dLoaded) return;
    saveAxisScaling2D(AXIS_SCALE_STORAGE_KEYS.gpu2d, axisScaling2d);
  }, [axisScaling2d, axisScaling2dLoaded]);

  useEffect(() => {
    if (!axisScaling3dLoaded) return;
    saveAxisScaling3D(AXIS_SCALE_STORAGE_KEYS.gpu3d, axisScaling3d);
  }, [axisScaling3d, axisScaling3dLoaded]);

  // Keep transform.axisScaling synchronized with active Cartesian 2D mode
  useEffect(() => {
    setTransform((prev) => {
      if (prev.axisScaling === activeAxisScaling2d) return prev;
      return { ...prev, axisScaling: activeAxisScaling2d };
    });
  }, [activeAxisScaling2d]);

  const handleChangeAxisScaling2d = useCallback(
    (next: AxisScaling2D) => {
      if (coordSystem === "cartesian") {
        const result = remapViewTransformForAxisChange(
          transform,
          canvasSize.width,
          canvasSize.height,
          axisScaling2d,
          next,
        );
        setAxisScaling2d(next);
        setAxisScaling2dNotice(
          result.notices.length > 0 ? result.notices.join(" ") : null,
        );
        setTransform({
          ...result.transform,
          axisScaling: isAnyAxisNonlinear2D(next) ? next : undefined,
        });
      } else {
        setAxisScaling2d(next);
        setAxisScaling2dNotice(null);
      }
    },
    [
      axisScaling2d,
      canvasSize.height,
      canvasSize.width,
      coordSystem,
      transform,
    ],
  );

  const handleChangeAxisScaling3d = useCallback(
    (next: AxisScaling3D) => {
      const result = remapBounds3DForAxisChange(activeBounds3d, next);
      setAxisScaling3d(next);
      setAxisScaling3dNotice(
        result.notices.length > 0 ? result.notices.join(" ") : null,
      );
      if (result.shiftedAxes.length > 0) {
        setBounds3d(result.bounds);
        setDomainMode3d("custom");
      }
    },
    [activeBounds3d],
  );

  const effectiveBounds3d = activeBounds3d;

  // In Dynamic 3D mode, attach per-axis scale multipliers so view projection keeps the
  // viewable plot box aspect ratio fixed while coordinate ranges stretch/contract.
  // In Custom 3D mode, bounds3d directly expands/contracts the visible box in world units.
  const displayCamera3d = useMemo<Camera3D>(
    () =>
      domainMode3d === "dynamic"
        ? { ...camera3d, axisScale: axisScale3d, projection: projection3d }
        : { ...camera3d, projection: projection3d },
    [camera3d, domainMode3d, axisScale3d, projection3d],
  );

  const latest3dRef = useRef({
    camera3d,
    displayCamera3d,
    bounds3d,
    effectiveBounds3d,
    axisLayout3d,
    domainMode3d,
    axisScale3d,
    canvasSize,
  });
  latest3dRef.current = {
    camera3d,
    displayCamera3d,
    bounds3d,
    effectiveBounds3d,
    axisLayout3d,
    domainMode3d,
    axisScale3d,
    canvasSize,
  };

  const latest2dRef = useRef({
    transform,
    canvasSize,
    axisLayout,
    coordSystem,
  });
  latest2dRef.current = {
    transform,
    canvasSize,
    axisLayout,
    coordSystem,
  };

  // Track Shift / Ctrl keys immediately so 2D/3D axis indicators respond even before moving the pointer
  useEffect(() => {
    const syncModifiers = (e: KeyboardEvent) => {
      if (e.type === "keydown" && e.repeat) return;
      const nextShift = e.shiftKey;
      const nextCtrl = e.ctrlKey;
      syncModifierKeysState(nextShift, nextCtrl);
      if ((nextShift || nextCtrl) && lastPointerRef.current) {
        updatePointerOverlayScreen(lastPointerRef.current);
      } else if (!nextShift && !nextCtrl) {
        updatePointerOverlayScreen(null);
      }
    };
    const clearModifiers = () => {
      syncModifierKeysState(false, false);
      updatePointerOverlayScreen(null);
      if (!drag3dRef.current) setActiveInteraction3d(null);
    };
    window.addEventListener("keydown", syncModifiers);
    window.addEventListener("keyup", syncModifiers);
    window.addEventListener("blur", clearModifiers);
    return () => {
      window.removeEventListener("keydown", syncModifiers);
      window.removeEventListener("keyup", syncModifiers);
      window.removeEventListener("blur", clearModifiers);
    };
  }, [syncModifierKeysState, updatePointerOverlayScreen]);

  const complexSearchXMin =
    complexDim === "3d" ? effectiveBounds3d.xMin : visibleBounds.xMin;
  const complexSearchXMax =
    complexDim === "3d" ? effectiveBounds3d.xMax : visibleBounds.xMax;
  const complexSearchYMin =
    complexDim === "3d" ? effectiveBounds3d.yMin : visibleBounds.yMin;
  const complexSearchYMax =
    complexDim === "3d" ? effectiveBounds3d.yMax : visibleBounds.yMax;

  // Debounced, cancellable complex feature detection (opt-in only)
  useEffect(() => {
    if (coordSystem !== "complex" || complexMode !== "domain") return;
    const ev = activeCompiledComplex?.evaluator;
    const meta = activeCompiledComplex?.meta;
    const anyEnabled =
      complexFeatureConfig.showZeros ||
      complexFeatureConfig.showPoles ||
      complexFeatureConfig.showCritical ||
      complexFeatureConfig.showSingularities;
    if (!ev || !meta || !anyEnabled) {
      setComplexFeatures((prev) =>
        prev.length === 0 ? prev : EMPTY_COMPLEX_FEATURES,
      );
      return;
    }
    const searchBounds = {
      xMin: complexSearchXMin,
      xMax: complexSearchXMax,
      yMin: complexSearchYMin,
      yMax: complexSearchYMax,
    };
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
        setComplexFeatures((prev) =>
          detected.length === 0 && prev.length === 0 ? prev : detected,
        );
      }
    }, 140);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    coordSystem,
    complexMode,
    activeCompiledComplex,
    complexSearchXMin,
    complexSearchXMax,
    complexSearchYMin,
    complexSearchYMax,
    complexFeatureConfig,
  ]);

  // Debounced, cancellable adaptive contour integration
  useEffect(() => {
    if (
      coordSystem !== "complex" ||
      complexMode !== "domain" ||
      complexContours.length === 0
    ) {
      setContourResults((prev) =>
        prev.size === 0 ? prev : EMPTY_CONTOUR_RESULTS,
      );
      return;
    }
    const ev = activeCompiledComplex?.evaluator;
    const meta = activeCompiledComplex?.meta;
    if (!ev || !meta) {
      setContourResults((prev) =>
        prev.size === 0 ? prev : EMPTY_CONTOUR_RESULTS,
      );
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
    complexMode,
    activeCompiledComplex,
    complexContours,
    complexIntegrationConfig,
    complexFeatures,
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

  // Expensive 2D field data (heatmap / contour / quiver / discrete attractor & basins) memoized separately from pointer hover
  const fieldSceneData = useMemo(() => {
    if (coordSystem === "complex") {
      return {
        heatmap: null,
        contourLayers: [] as ContourGpuLayer[],
        strokes: [] as StrokeSegmentInstance[],
        strokesById: new Map<string, StrokeSegmentInstance[]>(),
        colormapLegends: [] as ColormapLegendEntry[],
        basinLegends: new Map<string, BasinLegendEntry[]>(),
        attractorCloudsById: new Map<
          string,
          {
            points: Array<{ x: number; y: number }>;
            size: number;
            opacity: number;
            color: string;
          }
        >(),
      };
    }
    const { width, height } = canvasSize;
    const bounds = getWorldBounds(transform, width, height);
    let heatmap: HeatmapGpuData | null = null;
    const contourLayers: ContourGpuLayer[] = [];
    const strokes: StrokeSegmentInstance[] = [];
    const strokesById = new Map<string, StrokeSegmentInstance[]>();
    const colormapLegends: ColormapLegendEntry[] = [];
    const basinLegends = new Map<string, BasinLegendEntry[]>();
    const attractorCloudsById = new Map<
      string,
      {
        points: Array<{ x: number; y: number }>;
        size: number;
        opacity: number;
        color: string;
      }
    >();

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
            undefined,
            activeAxisScaling2d,
          );
          heatmap = {
            width: hm.width,
            height: hm.height,
            data: hm.data,
            opacity: item.opacity,
            colormap: item.colormap,
          };
          if (
            Number.isFinite(hm.min) &&
            Number.isFinite(hm.max) &&
            hm.max >= hm.min
          ) {
            colormapLegends.push({
              id: item.id,
              name: item.name,
              kind: "heatmap",
              codomainLabel: "f(x, y)",
              rampId: normalizeRampId(item.colormap),
              min: hm.min,
              max: hm.max,
            });
          }
        }
      } else if (item.kind === "contour") {
        const c = compiled.scalarMap.get(item.id);
        if (c?.evaluator) {
          const itemStrokes: StrokeSegmentInstance[] = [];
          const showHm = Boolean(item.showHeatmap);
          const showCnt = item.showContours !== false;
          const hmColormap = item.heatmapColormap ?? item.rampId ?? "viridis";
          const hmRampId = normalizeRampId(hmColormap);
          const hmOpacity = item.heatmapOpacity ?? 0.6;
          let pushedHeatmapLegendRamp: ReturnType<
            typeof normalizeRampId
          > | null = null;

          if (showHm && !heatmap) {
            const hm = buildHeatmapTexture(
              c.evaluator,
              bounds,
              124,
              82,
              hmColormap,
              hmOpacity,
              undefined,
              activeAxisScaling2d,
            );
            heatmap = {
              width: hm.width,
              height: hm.height,
              data: hm.data,
              opacity: hmOpacity,
              colormap: hmColormap,
            };
            if (
              Number.isFinite(hm.min) &&
              Number.isFinite(hm.max) &&
              hm.max >= hm.min
            ) {
              colormapLegends.push({
                id: item.id,
                name: item.name,
                kind: "heatmap",
                codomainLabel: "f(x, y)",
                rampId: hmRampId,
                min: hm.min,
                max: hm.max,
              });
              pushedHeatmapLegendRamp = hmRampId;
            }
          }

          if (showCnt) {
            const useRamp = Boolean(item.useColormap);
            const rampId = item.rampId ?? (showHm ? hmRampId : "viridis");
            if (c.gpu) {
              const range = estimateScalarRange(c.evaluator, bounds);
              if (range) {
                contourLayers.push({
                  id: item.id,
                  exprKey: c.gpu.exprKey,
                  wgslExpr: c.gpu.wgslExpr,
                  glslExpr: c.gpu.glslExpr,
                  min: range.min,
                  max: range.max,
                  levels: item.levels,
                  halfWidth: Math.max(0.6, item.lineWidth * 0.5),
                  color: hexToRgba(item.color, 0.88),
                  useColormap: useRamp,
                  rampId,
                });
                if (useRamp && pushedHeatmapLegendRamp !== rampId) {
                  colormapLegends.push({
                    id: pushedHeatmapLegendRamp
                      ? `${item.id}:contour`
                      : item.id,
                    name: item.name,
                    kind: "contour",
                    codomainLabel: "f(x, y)",
                    rampId,
                    min: range.min,
                    max: range.max,
                  });
                }
              }
            } else {
              const built = buildContourSegmentsWithRange(
                c.evaluator,
                transform,
                width,
                height,
                item.levels,
                hexToRgba(item.color, 0.88),
                Math.max(0.6, item.lineWidth * 0.5),
                undefined,
                undefined,
                useRamp ? { rampId } : undefined,
              );
              if (built) {
                for (const s of built.segments) {
                  itemStrokes.push(s);
                  strokes.push(s);
                }
                if (useRamp && pushedHeatmapLegendRamp !== rampId) {
                  colormapLegends.push({
                    id: pushedHeatmapLegendRamp
                      ? `${item.id}:contour`
                      : item.id,
                    name: item.name,
                    kind: "contour",
                    codomainLabel: "f(x, y)",
                    rampId,
                    min: built.min,
                    max: built.max,
                  });
                }
              }
            }
          }

          const gf = item.gradientField;
          if (isBivariateDiffEnabled(item) && gf?.enabled) {
            const { pFn, qFn } = createGradientFieldEvaluators(c.evaluator);
            const gfRampId = gf.rampId ?? "plasma";
            const gfColor = hexToRgba(gf.color ?? "#dc2626", 0.92);
            if (gf.mode === "streamlines") {
              const colorByMag =
                gf.streamColorByMagnitude ??
                DEFAULT_STREAMLINE_SETTINGS.streamColorByMagnitude;
              const built = buildStreamlineSegmentsWithRange(
                pFn,
                qFn,
                transform,
                width,
                height,
                gfColor,
                {
                  density:
                    gf.streamDensity ??
                    DEFAULT_STREAMLINE_SETTINGS.streamDensity,
                  maxLengthPx:
                    gf.streamMaxLength ??
                    DEFAULT_STREAMLINE_SETTINGS.streamMaxLength,
                  stepSizePx:
                    gf.streamStepSize ??
                    DEFAULT_STREAMLINE_SETTINGS.streamStepSize,
                  direction:
                    gf.streamDirection ??
                    DEFAULT_STREAMLINE_SETTINGS.streamDirection,
                  showArrows:
                    gf.streamShowArrows ??
                    DEFAULT_STREAMLINE_SETTINGS.streamShowArrows,
                  arrowSize:
                    gf.streamArrowSize ??
                    DEFAULT_STREAMLINE_SETTINGS.streamArrowSize,
                  arrowSpacingPx:
                    gf.streamArrowSpacing ??
                    DEFAULT_STREAMLINE_SETTINGS.streamArrowSpacing,
                  lineWidth:
                    gf.streamLineWidth ??
                    DEFAULT_STREAMLINE_SETTINGS.streamLineWidth,
                  colorByMagnitude: colorByMag,
                  rampId: gfRampId,
                },
              );
              if (built) {
                for (const s of built.segments) {
                  itemStrokes.push(s);
                  strokes.push(s);
                }
                if (colorByMag) {
                  colormapLegends.push({
                    id: `${item.id}:grad`,
                    name: `∇${item.name}`,
                    kind: "quiver",
                    codomainLabel: "‖∇f‖",
                    rampId: gfRampId,
                    min: 0,
                    max: built.maxMag,
                  });
                }
              }
            } else {
              const built = buildQuiverSegmentsWithRange(
                pFn,
                qFn,
                transform,
                width,
                height,
                gf.density ?? DEFAULT_QUIVER_SETTINGS.density,
                gf.scale ?? DEFAULT_QUIVER_SETTINGS.scale,
                gfColor,
                gf.colorByMagnitude ?? true,
                gfRampId,
                {
                  normalize: gf.normalize ?? DEFAULT_QUIVER_SETTINGS.normalize,
                  headSize: gf.headSize ?? DEFAULT_QUIVER_SETTINGS.headSize,
                },
              );
              if (built) {
                for (const s of built.segments) {
                  itemStrokes.push(s);
                  strokes.push(s);
                }
                if (gf.colorByMagnitude ?? true) {
                  colormapLegends.push({
                    id: `${item.id}:grad`,
                    name: `∇${item.name}`,
                    kind: "quiver",
                    codomainLabel: "‖∇f‖",
                    rampId: gfRampId,
                    min: 0,
                    max: built.maxMag,
                  });
                }
              }
            }
          }

          if (itemStrokes.length > 0) {
            strokesById.set(item.id, itemStrokes);
          }
        }
      } else if (item.kind === "function" && item.ode?.enabled) {
        const c = compiled.scalarMap.get(item.id);
        if (c?.evaluator) {
          const odeCfg = resolveRealFunctionOde(item.ode);
          const itemStrokes: StrokeSegmentInstance[] = [];
          if (odeCfg.showSlopeField) {
            const segs = buildSlopeFieldSegments(
              c.evaluator,
              transform,
              width,
              height,
              odeCfg.slopeDensity,
              odeCfg.slopeLength,
              hexToRgba(odeCfg.slopeColor, 0.72),
              odeCfg.slopeLineWidth * 0.5,
            );
            for (const s of segs) {
              itemStrokes.push(s);
              strokes.push(s);
            }
          }
          if (odeCfg.showSolutions) {
            const halfW = Math.max(0.6, odeCfg.solutionLineWidth * 0.5);
            for (const ic of odeCfg.initialConditions) {
              if (!ic.visible) continue;
              const col = hexToRgba(ic.color, 0.96);
              const res = integrateScalarOde(
                c.evaluator,
                ic.x,
                ic.y,
                odeCfg.solver,
                bounds,
                ic.direction,
              );
              for (const poly of res.polylines) {
                for (let i = 1; i < poly.length; i++) {
                  const a = worldToScreen(
                    poly[i - 1].x,
                    poly[i - 1].y,
                    transform,
                  );
                  const b = worldToScreen(poly[i].x, poly[i].y, transform);
                  const seg: StrokeSegmentInstance = {
                    x1: a.x,
                    y1: a.y,
                    x2: b.x,
                    y2: b.y,
                    halfWidth: halfW,
                    color: col,
                  };
                  itemStrokes.push(seg);
                  strokes.push(seg);
                }
              }
            }
          }
          if (itemStrokes.length > 0) {
            strokesById.set(item.id, itemStrokes);
          }
        }
      } else if (item.kind === "quiver") {
        const c = compiled.quiverMap.get(item.id);
        if (c?.pEval && c?.qEval) {
          const itemStrokes: StrokeSegmentInstance[] = [];
          const scalarOverlays = [
            {
              suffix: "div",
              namePrefix: "∇·",
              codomainLabel: "∇·F",
              cfg: item.divergence
                ? { ...DEFAULT_VECTOR_FIELD_DIVERGENCE, ...item.divergence }
                : null,
              fn: c.divEval,
              defaultRamp: "coolwarm" as const,
            },
            {
              suffix: "curl",
              namePrefix: "∇×",
              codomainLabel: "(∇×F)z",
              cfg: item.curl
                ? { ...DEFAULT_VECTOR_FIELD_CURL, ...item.curl }
                : null,
              fn: c.curlEval,
              defaultRamp: "geoid" as const,
            },
          ];
          for (const overlay of scalarOverlays) {
            const cfg = overlay.cfg;
            if (!cfg?.enabled || !overlay.fn) continue;
            const hmColormap =
              cfg.heatmapColormap ?? cfg.rampId ?? overlay.defaultRamp;
            const hmRampId = normalizeRampId(hmColormap);
            const contourRampId = cfg.rampId ?? hmRampId;
            const rawRange = estimateScalarRange(overlay.fn, bounds, 56, 40);
            let resolvedRange = rawRange
              ? resolveScalarDisplayRange(
                  rawRange.min,
                  rawRange.max,
                  cfg.symmetricRange,
                )
              : null;
            if (!resolvedRange) {
              // Handle constant-zero or flat fields where estimateScalarRange returns null
              const probe = overlay.fn(
                0.5 * (bounds.xMin + bounds.xMax),
                0.5 * (bounds.yMin + bounds.yMax),
              );
              if (Number.isFinite(probe)) {
                resolvedRange = resolveScalarDisplayRange(
                  probe,
                  probe,
                  cfg.symmetricRange,
                );
              }
            }
            let pushedHmLegendRamp: ReturnType<typeof normalizeRampId> | null =
              null;

            if (cfg.showHeatmap && !heatmap) {
              const rangeOverride = resolvedRange
                ? { min: resolvedRange.min, max: resolvedRange.max }
                : undefined;
              const hm = buildHeatmapTexture(
                overlay.fn,
                bounds,
                96,
                64,
                hmColormap,
                cfg.heatmapOpacity ?? 0.5,
                rangeOverride,
                activeAxisScaling2d,
              );
              heatmap = {
                width: hm.width,
                height: hm.height,
                data: hm.data,
                opacity: cfg.heatmapOpacity ?? 0.5,
                colormap: hmColormap,
              };
              if (
                Number.isFinite(hm.min) &&
                Number.isFinite(hm.max) &&
                hm.max >= hm.min
              ) {
                colormapLegends.push({
                  id: `${item.id}:${overlay.suffix}`,
                  name: `${overlay.namePrefix}${item.name}`,
                  kind: "heatmap",
                  codomainLabel: overlay.codomainLabel,
                  rampId: hmRampId,
                  min: hm.min,
                  max: hm.max,
                  isConstant: resolvedRange?.isConstant,
                  constantValue: resolvedRange?.constantValue,
                });
                pushedHmLegendRamp = hmRampId;
              }
            }

            if (cfg.showContours) {
              if (resolvedRange && !resolvedRange.isConstant) {
                const cCols = Math.max(
                  72,
                  Math.min(132, Math.round(width / 8)),
                );
                const cRows = Math.max(
                  54,
                  Math.min(96, Math.round(height / 8)),
                );
                const built = buildContourSegmentsWithRange(
                  overlay.fn,
                  transform,
                  width,
                  height,
                  cfg.levels,
                  hexToRgba(cfg.color, 0.88),
                  Math.max(0.6, cfg.lineWidth * 0.5),
                  cCols,
                  cRows,
                  cfg.useColormap ? { rampId: contourRampId } : undefined,
                  { min: resolvedRange.min, max: resolvedRange.max },
                );
                if (built) {
                  for (const s of built.segments) {
                    itemStrokes.push(s);
                    strokes.push(s);
                  }
                  if (cfg.useColormap && pushedHmLegendRamp !== contourRampId) {
                    colormapLegends.push({
                      id: pushedHmLegendRamp
                        ? `${item.id}:${overlay.suffix}:contour`
                        : `${item.id}:${overlay.suffix}`,
                      name: `${overlay.namePrefix}${item.name}`,
                      kind: "contour",
                      codomainLabel: overlay.codomainLabel,
                      rampId: contourRampId,
                      min: built.min,
                      max: built.max,
                      isConstant: false,
                    });
                  }
                }
              } else if (resolvedRange?.isConstant && !pushedHmLegendRamp) {
                colormapLegends.push({
                  id: `${item.id}:${overlay.suffix}`,
                  name: `${overlay.namePrefix}${item.name}`,
                  kind: "contour",
                  codomainLabel: overlay.codomainLabel,
                  rampId: contourRampId,
                  min: resolvedRange.min,
                  max: resolvedRange.max,
                  isConstant: true,
                  constantValue: resolvedRange.constantValue,
                });
              }
            }
          }

          const rampId = item.rampId ?? "plasma";
          const vfMode = item.mode ?? "quiver";
          const dynSys =
            coordSystem === "cartesian" && item.dynamicalSystem
              ? resolveVectorFieldDynamicalSystem(item.dynamicalSystem)
              : null;
          const dynSysActive = Boolean(dynSys?.enabled);
          const drawDirField =
            !dynSysActive || Boolean(dynSys?.showDirectionField);
          const fieldCodomain = dynSysActive ? "‖(f, g)‖" : "‖F‖";
          if (drawDirField && vfMode === "streamlines") {
            const colorByMag =
              item.streamColorByMagnitude ??
              DEFAULT_STREAMLINE_SETTINGS.streamColorByMagnitude;
            const built = buildStreamlineSegmentsWithRange(
              c.pEval,
              c.qEval,
              transform,
              width,
              height,
              hexToRgba(item.color, dynSysActive ? 0.72 : 0.92),
              {
                density:
                  item.streamDensity ??
                  DEFAULT_STREAMLINE_SETTINGS.streamDensity,
                maxLengthPx:
                  item.streamMaxLength ??
                  DEFAULT_STREAMLINE_SETTINGS.streamMaxLength,
                stepSizePx:
                  item.streamStepSize ??
                  DEFAULT_STREAMLINE_SETTINGS.streamStepSize,
                direction:
                  item.streamDirection ??
                  DEFAULT_STREAMLINE_SETTINGS.streamDirection,
                showArrows:
                  item.streamShowArrows ??
                  DEFAULT_STREAMLINE_SETTINGS.streamShowArrows,
                arrowSize:
                  item.streamArrowSize ??
                  DEFAULT_STREAMLINE_SETTINGS.streamArrowSize,
                arrowSpacingPx:
                  item.streamArrowSpacing ??
                  DEFAULT_STREAMLINE_SETTINGS.streamArrowSpacing,
                lineWidth:
                  item.streamLineWidth ??
                  DEFAULT_STREAMLINE_SETTINGS.streamLineWidth,
                colorByMagnitude: colorByMag,
                rampId,
              },
            );
            if (built) {
              for (const s of built.segments) {
                itemStrokes.push(s);
                strokes.push(s);
              }
              if (colorByMag) {
                colormapLegends.push({
                  id: item.id,
                  name: item.name,
                  kind: "quiver",
                  codomainLabel: fieldCodomain,
                  rampId,
                  min: 0,
                  max: built.maxMag,
                });
              }
            }
          } else if (drawDirField) {
            const built = buildQuiverSegmentsWithRange(
              c.pEval,
              c.qEval,
              transform,
              width,
              height,
              item.density,
              item.scale,
              hexToRgba(item.color, dynSysActive ? 0.72 : 0.9),
              item.colorByMagnitude,
              rampId,
              {
                normalize: item.normalize ?? DEFAULT_QUIVER_SETTINGS.normalize,
                headSize: item.headSize ?? DEFAULT_QUIVER_SETTINGS.headSize,
              },
            );
            if (built) {
              for (const s of built.segments) {
                itemStrokes.push(s);
                strokes.push(s);
              }
              if (item.colorByMagnitude) {
                colormapLegends.push({
                  id: item.id,
                  name: item.name,
                  kind: "quiver",
                  codomainLabel: fieldCodomain,
                  rampId,
                  min: 0,
                  max: built.maxMag,
                });
              }
            }
          }

          if (dynSysActive && dynSys) {
            const nullHalfW = Math.max(
              0.55,
              (dynSys.nullclineLineWidth ??
                DEFAULT_DYNAMIC_SYSTEM_SETTINGS.nullclineLineWidth) * 0.5,
            );
            if (dynSys.showNullclineX) {
              const col = hexToRgba(dynSys.nullclineXColor, 0.88);
              const segs = buildNullclineSegments(c.pEval, bounds);
              for (const s of segs) {
                const a = worldToScreen(s.x1, s.y1, transform);
                const b = worldToScreen(s.x2, s.y2, transform);
                const seg: StrokeSegmentInstance = {
                  x1: a.x,
                  y1: a.y,
                  x2: b.x,
                  y2: b.y,
                  halfWidth: nullHalfW,
                  color: col,
                  dashPeriod: 10,
                };
                itemStrokes.push(seg);
                strokes.push(seg);
              }
            }
            if (dynSys.showNullclineY) {
              const col = hexToRgba(dynSys.nullclineYColor, 0.88);
              const segs = buildNullclineSegments(c.qEval, bounds);
              for (const s of segs) {
                const a = worldToScreen(s.x1, s.y1, transform);
                const b = worldToScreen(s.x2, s.y2, transform);
                const seg: StrokeSegmentInstance = {
                  x1: a.x,
                  y1: a.y,
                  x2: b.x,
                  y2: b.y,
                  halfWidth: nullHalfW,
                  color: col,
                };
                itemStrokes.push(seg);
                strokes.push(seg);
              }
            }
            if (dynSys.showTrajectories) {
              const halfW = Math.max(0.6, dynSys.trajectoryLineWidth * 0.5);
              for (const ic of dynSys.initialConditions) {
                if (!ic.visible) continue;
                const col = hexToRgba(ic.color, 0.96);
                const res = integrateDynamicSystem(
                  c.pEval,
                  c.qEval,
                  ic.x,
                  ic.y,
                  dynSys.solver,
                  bounds,
                  ic.direction,
                );
                for (const poly of res.polylines) {
                  for (let i = 1; i < poly.length; i++) {
                    const a = worldToScreen(
                      poly[i - 1].x,
                      poly[i - 1].y,
                      transform,
                    );
                    const b = worldToScreen(poly[i].x, poly[i].y, transform);
                    const seg: StrokeSegmentInstance = {
                      x1: a.x,
                      y1: a.y,
                      x2: b.x,
                      y2: b.y,
                      halfWidth: halfW,
                      color: col,
                    };
                    itemStrokes.push(seg);
                    strokes.push(seg);
                  }
                }
                if (dynSys.showTrajectoryArrows) {
                  const arrows = computeOdeFlowArrows(
                    res.polylines,
                    transform,
                    width,
                    height,
                  );
                  for (const arr of arrows) {
                    const w1: StrokeSegmentInstance = {
                      x1: arr.wing1X,
                      y1: arr.wing1Y,
                      x2: arr.x,
                      y2: arr.y,
                      halfWidth: Math.max(0.75, halfW),
                      color: col,
                    };
                    const w2: StrokeSegmentInstance = {
                      x1: arr.wing2X,
                      y1: arr.wing2Y,
                      x2: arr.x,
                      y2: arr.y,
                      halfWidth: Math.max(0.75, halfW),
                      color: col,
                    };
                    itemStrokes.push(w1, w2);
                    strokes.push(w1, w2);
                  }
                }
              }
            }
          }

          if (itemStrokes.length > 0) {
            strokesById.set(item.id, itemStrokes);
          }
        }
      } else if (item.kind === "discreteMap" && coordSystem === "cartesian") {
        const attr = { ...DEFAULT_DISCRETE_ATTRACTOR, ...item.attractor };
        const basinCfg = { ...DEFAULT_DISCRETE_BASINS, ...item.basins };
        const asyncRes = discreteJobs.resultsByItem.get(item.id);
        const cloud = asyncRes?.attractorCloud;

        if (basinCfg.enabled && !heatmap && asyncRes?.basin) {
          const basinRes = asyncRes.basin;
          heatmap = {
            width: basinRes.width,
            height: basinRes.height,
            data: basinRes.data,
            opacity: basinCfg.opacity,
            colormap: "viridis",
            bounds: basinRes.bounds,
          };
          basinLegends.set(item.id, basinRes.legend);
        }

        if (attr.enabled) {
          if (
            attr.renderMode === "density" &&
            !heatmap &&
            asyncRes?.attractorHeatmap
          ) {
            const hm = asyncRes.attractorHeatmap;
            heatmap = {
              width: hm.width,
              height: hm.height,
              data: hm.data,
              opacity: attr.heatmapOpacity,
              colormap: attr.rampId,
              bounds: hm.bounds,
            };
            if (
              Number.isFinite(hm.min) &&
              Number.isFinite(hm.max) &&
              hm.max >= hm.min
            ) {
              colormapLegends.push({
                id: `${item.id}:density`,
                name: item.name,
                kind: "heatmap",
                codomainLabel: "log(hits)",
                rampId: normalizeRampId(attr.rampId),
                min: hm.min,
                max: hm.max,
              });
            }
          } else if (
            attr.renderMode === "cloud" &&
            cloud &&
            cloud.points.length > 0
          ) {
            attractorCloudsById.set(item.id, {
              points: cloud.points,
              size: attr.pointSize,
              opacity: attr.pointOpacity,
              color: item.color,
            });
          }
        }
      } else if (item.kind === "nonlinearSystem") {
        const vis = item.visualization;
        if (vis.showResidualHeatmap || vis.showResidualContours) {
          const evalR = buildCombinedResidualEvaluator(
            item,
            params.values,
            vis.residualLogScale,
          );
          if (evalR) {
            const rampId = normalizeRampId(vis.residualColormap);
            if (vis.showResidualHeatmap && !heatmap) {
              const hm = buildHeatmapTexture(
                evalR,
                bounds,
                124,
                82,
                vis.residualColormap,
                vis.residualOpacity,
                undefined,
                activeAxisScaling2d,
              );
              heatmap = {
                width: hm.width,
                height: hm.height,
                data: hm.data,
                opacity: vis.residualOpacity,
                colormap: vis.residualColormap,
              };
              if (
                Number.isFinite(hm.min) &&
                Number.isFinite(hm.max) &&
                hm.max >= hm.min
              ) {
                colormapLegends.push({
                  id: `${item.id}:res`,
                  name: `${item.name} residual`,
                  kind: "heatmap",
                  codomainLabel: vis.residualLogScale
                    ? "log₁₀(1+‖F‖₂)"
                    : "‖F‖₂",
                  rampId,
                  min: hm.min,
                  max: hm.max,
                });
              }
            }
            if (vis.showResidualContours) {
              const gpuExpr = buildCombinedResidualGpuExpr(
                item,
                vis.residualLogScale,
              );
              const gpuCompiled = gpuExpr
                ? compileScalarFieldToGpu(gpuExpr, params.values)
                : null;
              if (gpuCompiled) {
                const range = estimateScalarRange(evalR, bounds);
                if (range) {
                  contourLayers.push({
                    id: `${item.id}:res-cnt`,
                    exprKey: gpuCompiled.exprKey,
                    wgslExpr: gpuCompiled.wgslExpr,
                    glslExpr: gpuCompiled.glslExpr,
                    min: range.min,
                    max: range.max,
                    levels: vis.residualContourLevels,
                    halfWidth: 0.75,
                    color: hexToRgba(vis.highlightColor, 0.78),
                    useColormap: true,
                    rampId,
                  });
                }
              } else {
                const built = buildContourSegmentsWithRange(
                  evalR,
                  transform,
                  width,
                  height,
                  vis.residualContourLevels,
                  hexToRgba(vis.highlightColor, 0.78),
                  0.75,
                  undefined,
                  undefined,
                  { rampId },
                );
                if (built) {
                  for (const s of built.segments) strokes.push(s);
                }
              }
            }
          }
        }
      }
    }

    return {
      heatmap,
      contourLayers,
      strokes,
      strokesById,
      colormapLegends,
      basinLegends,
      attractorCloudsById,
    };
  }, [
    activeVisualizations,
    compiled.scalarMap,
    compiled.quiverMap,
    coordSystem,
    transform,
    canvasSize,
    discreteMapPeriodic,
    discreteJobs.resultsByItem,
    isDragging2d,
    params.values,
  ]);

  const legendById = useMemo(() => {
    const map = new Map<string, CodomainLegendMeta>();
    for (const entry of fieldSceneData.colormapLegends) {
      map.set(entry.id, {
        id: entry.id,
        min: entry.min,
        max: entry.max,
        codomainLabel: entry.codomainLabel,
        rampId: entry.rampId,
        isConstant: entry.isConstant,
        constantValue: entry.constantValue,
      });
    }
    return map;
  }, [fieldSceneData.colormapLegends]);

  // Assemble full GPU PlotSceneData and push to ShaderPlot2d (skipped while in 3D viewport)
  const push2dScene = useCallback(
    (ptr: { x: number; y: number } | null) => {
      if (is3DViewport) return;
      const plot = plotRef.current;
      if (!plot) return;

      const snapHit = computeSnapHit(ptr);
      const { width, height } = canvasSize;
      const bounds = getWorldBounds(transform, width, height);
      const strokes: StrokeSegmentInstance[] = [];
      const markers: CircleMarkerInstance[] = [];
      const integralTriangles: FillTriangleVertex[] = [];
      const labels: TextCallout[] = [];

      const bgContrastRing: [number, number, number, number] =
        themeMode === "dark"
          ? [0.11, 0.098, 0.09, 0.95]
          : [0.99, 0.99, 0.985, 0.95];

      if (coordSystem === "complex") {
        // --- COMPLEX DOMAIN-COLORING / FRACTAL / NUMBERS SCENE ASSEMBLY ---
        // 1. Coordinate axis labels
        if (complexMode === "numbers") {
          const { ticks } = computeAxisTicks(
            transform,
            width,
            height,
            axisLayout,
          );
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
              text: tk.axis === "y" && tk.value !== 0 ? `${tk.text}i` : tk.text,
              x: tk.x,
              y: tk.y,
              alignX: tk.alignX,
              alignY: tk.alignY,
              color: palette.labelText,
              bg: tk.clamped ? palette.labelBg : [0, 0, 0, 0],
              fontSizePx: 11,
            });
          }

          const numOverlay = buildComplexNumbers2DGeometry({
            resolvedNumbers: resolvedComplexList,
            resolvedMap: resolvedComplexMap,
            selectedId: selectedComplexNumberId,
            opConfig: complexOpConfig,
            opEval: complexOpEval,
            guides: complexNumbersGuides,
            transform,
            width,
            height,
            angleUnit,
            palette,
          });
          for (const tri of numOverlay.fillTriangles)
            integralTriangles.push(tri);
          for (const s of numOverlay.strokes) strokes.push(s);
          for (const m of numOverlay.markers) markers.push(m);
          for (const l of numOverlay.labels) labels.push(l);
        } else if (complexRenderConfig.domainGrid !== "none") {
          const tickPalette = {
            ...palette,
            labelText: [0.98, 0.98, 0.99, 0.94] as [
              number,
              number,
              number,
              number,
            ],
            labelBg: [0.06, 0.07, 0.09, 0.56] as [
              number,
              number,
              number,
              number,
            ],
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

        if (complexMode === "domain") {
          // 2. Editable contours, orientation arrows, vertex/center/radius handles
          for (const c of complexContours) {
            if (!c.visible) continue;
            const isSel = c.id === selectedContourId;
            const segs = buildContourStrokesAndArrows(c, transform, isSel);
            for (const s of segs) strokes.push(s);
            const col = hexToRgba(c.color, 1);
            if (c.kind === "circle") {
              const centerSc = worldToScreen(
                c.center.re,
                c.center.im,
                transform,
              );
              const radSc = worldToScreen(
                c.center.re + c.radius,
                c.center.im,
                transform,
              );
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
                    c.kind === "polyline" &&
                    (vIdx === 0 || vIdx === c.vertices.length - 1)
                      ? [0.98, 0.98, 0.99, 1]
                      : col,
                  stroke:
                    c.kind === "polyline" &&
                    (vIdx === 0 || vIdx === c.vertices.length - 1)
                      ? col
                      : bgContrastRing,
                  strokeWidth: 2,
                });
              }
            }
          }

          // 3. Draft contour preview while creating polyline/polygon/circle
          if (contourDraftVertices.length > 0) {
            const draftCol: [number, number, number, number] = [
              0.22, 0.74, 0.97, 0.92,
            ];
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
            if (ptr) {
              const last = worldToScreen(
                contourDraftVertices[contourDraftVertices.length - 1].re,
                contourDraftVertices[contourDraftVertices.length - 1].im,
                transform,
              );
              strokes.push({
                x1: last.x,
                y1: last.y,
                x2: ptr.x,
                y2: ptr.y,
                halfWidth: 1.3,
                color: [0.22, 0.74, 0.97, 0.65],
                dashPeriod: 5,
              });
            }
          } else if (contourDraftCircleCenter && ptr) {
            const cSc = worldToScreen(
              contourDraftCircleCenter.re,
              contourDraftCircleCenter.im,
              transform,
            );
            const rW = Math.hypot(
              screenToWorld(ptr.x, ptr.y, transform).x -
                contourDraftCircleCenter.re,
              screenToWorld(ptr.x, ptr.y, transform).y -
                contourDraftCircleCenter.im,
            );
            const draftCol: [number, number, number, number] = [
              0.22, 0.74, 0.97, 0.85,
            ];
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
            if (
              sc.x < -16 ||
              sc.x > width + 16 ||
              sc.y < -16 ||
              sc.y > height + 16
            )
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
        }

        // 5. Pinned inspection points (domain & fractal modes)
        if (complexMode !== "numbers") {
          for (const pin of complexPins) {
            const sc = worldToScreen(pin.z.re, pin.z.im, transform);
            if (
              sc.x < -16 ||
              sc.x > width + 16 ||
              sc.y < -16 ||
              sc.y > height + 16
            )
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
        }

        const scene: PlotSceneData = {
          transform,
          coordSystem,
          angleUnit,
          axisLayout,
          theme: palette,
          showCrosshair,
          pointerScreen: ptr,
          pointerWorld: ptr ? screenToWorld(ptr.x, ptr.y, transform) : null,
          snapHit: null,
          heatmap: null,
          integralTriangles,
          strokes,
          markers,
          labels,
          complexDomain:
            complexMode === "numbers"
              ? null
              : complexMode === "fractal"
                ? buildFractalScenePayload(
                    compiledFractal,
                    complexFractalConfig,
                    complexRenderConfig,
                    activeCompiledFractal,
                  )
                : activeCompiledComplex
                  ? {
                      exprKey: activeComplexExprKey,
                      wgslExpr: activeCompiledComplex.wgslExpr,
                      glslExpr: activeCompiledComplex.glslExpr,
                      config: complexRenderConfig,
                      knownNonHolomorphic:
                        activeCompiledComplex.meta.usesNonHolomorphic,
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
        if (pendingPolarIntegral && ptr) {
          const fnItem = polarFunctions.find(
            (f) => f.id === pendingPolarIntegral.functionId,
          );
          const c = compiled.polarMap.get(pendingPolarIntegral.functionId);
          if (fnItem && fnItem.visible && c?.evaluator) {
            const ptrWorld = screenToWorld(ptr.x, ptr.y, transform);
            const rawAngle = normalizeAngle(
              fromRadians(Math.atan2(ptrWorld.y, ptrWorld.x), angleUnit),
              angleUnit,
            );
            const previewB =
              snapHit &&
              snapHit.functionId === pendingPolarIntegral.functionId &&
              snapHit.theta !== undefined
                ? unwrapAngleNear(
                    snapHit.theta,
                    pendingPolarIntegral.a,
                    angleUnit,
                  )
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

            const rA = c.evaluator(
              toRadians(pendingPolarIntegral.a, angleUnit),
            );
            if (Number.isFinite(rA)) {
              const ptA = polarToCartesian(
                rA,
                pendingPolarIntegral.a,
                angleUnit,
              );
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

        // 2. Polar plots, parametric curves, and vector/contour strokes in exact list order
        for (const item of activeVisualizations) {
          if (!item.visible) continue;
          if (
            item.kind === "quiver" ||
            item.kind === "contour" ||
            (item.kind === "function" && Boolean(item.ode?.enabled))
          ) {
            const itemStrokes = fieldSceneData.strokesById.get(item.id);
            if (itemStrokes) {
              for (const s of itemStrokes) strokes.push(s);
            }
          } else if (item.kind === "parametric") {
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
          } else if (item.kind === "polar") {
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
        if (pendingIntegral && ptr) {
          const fnItem = realFunctions.find(
            (f) => f.id === pendingIntegral.functionId,
          );
          const c = compiled.realMap.get(pendingIntegral.functionId);
          if (fnItem && fnItem.visible && c?.evaluator) {
            const previewB =
              snapHit && snapHit.functionId === pendingIntegral.functionId
                ? snapHit.x
                : screenToWorld(ptr.x, ptr.y, transform).x;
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

        // 2. Functions, parametric curves, discrete maps, and vector/contour strokes in exact list order
        for (const item of visualizations) {
          const isExplicitFn = item.kind === "function" && !item.ode?.enabled;
          if (
            !item.visible &&
            !(isExplicitFn && (item.operators?.length ?? 0) > 0)
          ) {
            continue;
          }
          if (
            item.kind === "quiver" ||
            item.kind === "contour" ||
            (item.kind === "function" && Boolean(item.ode?.enabled))
          ) {
            const itemStrokes = fieldSceneData.strokesById.get(item.id);
            if (itemStrokes) {
              for (const s of itemStrokes) strokes.push(s);
            }
          } else if (item.kind === "higherOrderOde") {
            const parsed = higherOrderOdeParsed.get(item.id);
            if (!parsed?.ok) continue;
            const effectiveOrder = parsed.order;
            const visDerivs = resizeVisibleDerivatives(
              item.visibleDerivatives,
              effectiveOrder,
            );
            const [phaseX, phaseY] = clampPhaseAxes(
              item.phaseAxes,
              effectiveOrder,
            );
            const showSolution =
              item.viewMode === "solution" || item.viewMode === "both";
            const showPhase =
              item.viewMode === "phase" || item.viewMode === "both";
            const primaryHalfW = Math.max(0.5, item.lineWidth * 0.5);
            const derivHalfW = Math.max(0.45, item.lineWidth * 0.34);

            for (const ic of item.initialConditions) {
              if (!ic.visible) continue;
              const res = higherOrderOdeResults.get(`${item.id}:${ic.id}`);
              if (!res) continue;
              const primaryCol = hexToRgba(ic.color, 0.96);

              for (const poly of res.polylines) {
                if (poly.length < 2) continue;
                if (showSolution) {
                  for (let i = 1; i < poly.length; i++) {
                    const p0 = poly[i - 1];
                    const p1 = poly[i];
                    const a = worldToScreen(p0.x, p0.state[0] ?? 0, transform);
                    const b = worldToScreen(p1.x, p1.state[0] ?? 0, transform);
                    if (
                      !Number.isFinite(a.x) ||
                      !Number.isFinite(a.y) ||
                      !Number.isFinite(b.x) ||
                      !Number.isFinite(b.y)
                    ) {
                      continue;
                    }
                    strokes.push({
                      x1: a.x,
                      y1: a.y,
                      x2: b.x,
                      y2: b.y,
                      halfWidth: primaryHalfW,
                      color: primaryCol,
                    });
                  }
                  for (let k = 1; k < effectiveOrder; k++) {
                    if (!visDerivs[k - 1]) continue;
                    const dCol = hexToRgba(ic.color, 0.72);
                    const dash = 8 + (k - 1) * 4;
                    for (let i = 1; i < poly.length; i++) {
                      const p0 = poly[i - 1];
                      const p1 = poly[i];
                      const a = worldToScreen(
                        p0.x,
                        p0.state[k] ?? 0,
                        transform,
                      );
                      const b = worldToScreen(
                        p1.x,
                        p1.state[k] ?? 0,
                        transform,
                      );
                      if (
                        !Number.isFinite(a.x) ||
                        !Number.isFinite(a.y) ||
                        !Number.isFinite(b.x) ||
                        !Number.isFinite(b.y)
                      ) {
                        continue;
                      }
                      strokes.push({
                        x1: a.x,
                        y1: a.y,
                        x2: b.x,
                        y2: b.y,
                        halfWidth: derivHalfW,
                        color: dCol,
                        dashPeriod: dash,
                      });
                    }
                  }
                }

                if (showPhase) {
                  const phaseCol = hexToRgba(
                    ic.color,
                    item.viewMode === "both" ? 0.85 : 0.96,
                  );
                  const phaseScreenPts: Array<{ x: number; y: number }> = [];
                  for (let i = 0; i < poly.length; i++) {
                    const p = poly[i];
                    const wx =
                      effectiveOrder >= 2 ? (p.state[phaseX] ?? 0) : p.x;
                    const wy =
                      effectiveOrder >= 2
                        ? (p.state[phaseY] ?? 0)
                        : (p.state[0] ?? 0);
                    const sp = worldToScreen(wx, wy, transform);
                    if (!Number.isFinite(sp.x) || !Number.isFinite(sp.y)) {
                      continue;
                    }
                    phaseScreenPts.push(sp);
                  }
                  for (let i = 1; i < phaseScreenPts.length; i++) {
                    const a = phaseScreenPts[i - 1];
                    const b = phaseScreenPts[i];
                    strokes.push({
                      x1: a.x,
                      y1: a.y,
                      x2: b.x,
                      y2: b.y,
                      halfWidth: primaryHalfW,
                      color: phaseCol,
                    });
                  }
                  if (item.showPhaseArrows && phaseScreenPts.length >= 3) {
                    const arrows = computeHigherOrderPhaseArrows(
                      phaseScreenPts,
                      110,
                      9.5,
                      8,
                    );
                    const arrowHalfW = Math.max(0.75, primaryHalfW * 0.85);
                    for (const ar of arrows) {
                      strokes.push({
                        x1: ar.wing1X,
                        y1: ar.wing1Y,
                        x2: ar.x,
                        y2: ar.y,
                        halfWidth: arrowHalfW,
                        color: phaseCol,
                      });
                      strokes.push({
                        x1: ar.wing2X,
                        y1: ar.wing2Y,
                        x2: ar.x,
                        y2: ar.y,
                        halfWidth: arrowHalfW,
                        color: phaseCol,
                      });
                    }
                  }
                }
              }
            }
          } else if (item.kind === "discreteMap") {
            const cloud = fieldSceneData.attractorCloudsById.get(item.id);
            if (cloud && cloud.points.length > 0) {
              const cloudCol = hexToRgba(cloud.color, cloud.opacity);
              const ptRadius = Math.max(0.85, cloud.size * 0.55);
              const stride = Math.max(1, Math.ceil(cloud.points.length / 6000));
              for (let i = 0; i < cloud.points.length; i += stride) {
                const pt = cloud.points[i];
                const sc = worldToScreen(pt.x, pt.y, transform);
                if (
                  sc.x < -8 ||
                  sc.x > width + 8 ||
                  sc.y < -8 ||
                  sc.y > height + 8
                )
                  continue;
                markers.push({
                  cx: sc.x,
                  cy: sc.y,
                  radius: ptRadius,
                  fill: cloudCol,
                  stroke: [0, 0, 0, 0],
                  strokeWidth: 0,
                  shape: 0,
                });
              }
            }

            if (item.periodic?.enabled) {
              const pList = discreteMapPeriodic.get(item.id) ?? [];
              for (const po of pList) {
                if (po.period <= 1 || po.points.length < 2) continue;
                const pColor = hexToRgba(
                  DISCRETE_STABILITY_COLORS[po.category],
                  0.68,
                );
                for (let k = 0; k < po.points.length; k++) {
                  const aPt = po.points[k];
                  const bPt = po.points[(k + 1) % po.points.length];
                  const a = worldToScreen(aPt.x, aPt.y, transform);
                  const b = worldToScreen(bPt.x, bPt.y, transform);
                  strokes.push({
                    x1: a.x,
                    y1: a.y,
                    x2: b.x,
                    y2: b.y,
                    halfWidth: 0.75,
                    color: pColor,
                    dashPeriod: 7,
                  });
                }
              }
            }

            if (item.showOrbits) {
              const ptRadius = Math.max(1.2, item.pointSize * 0.55);
              const lineHalfW = Math.max(0.5, item.lineWidth * 0.5);
              const isAnimating = item.id in discreteMapAnimCaps;
              for (const ic of item.initialConditions) {
                if (!ic.visible) continue;
                const res = discreteMapOrbits.get(`${item.id}:${ic.id}`);
                if (!res || res.points.length === 0) continue;
                const icCol = hexToRgba(ic.color, 0.94);
                const lineCol = hexToRgba(ic.color, 0.58);
                if (item.connectLines && res.points.length > 1) {
                  for (let i = 1; i < res.points.length; i++) {
                    const a = worldToScreen(
                      res.points[i - 1].x,
                      res.points[i - 1].y,
                      transform,
                    );
                    const b = worldToScreen(
                      res.points[i].x,
                      res.points[i].y,
                      transform,
                    );
                    strokes.push({
                      x1: a.x,
                      y1: a.y,
                      x2: b.x,
                      y2: b.y,
                      halfWidth: lineHalfW,
                      color: lineCol,
                    });
                  }
                }
                const pts = res.points;
                const stride = Math.max(1, Math.ceil(pts.length / 4000));
                for (let i = 0; i < pts.length; i += stride) {
                  const sc = worldToScreen(pts[i].x, pts[i].y, transform);
                  if (
                    sc.x < -8 ||
                    sc.x > width + 8 ||
                    sc.y < -8 ||
                    sc.y > height + 8
                  )
                    continue;
                  markers.push({
                    cx: sc.x,
                    cy: sc.y,
                    radius: ptRadius,
                    fill: icCol,
                    stroke: [0, 0, 0, 0],
                    strokeWidth: 0,
                    shape: 0,
                  });
                }
                if (isAnimating && pts.length > 0) {
                  const head = pts[pts.length - 1];
                  const headSc = worldToScreen(head.x, head.y, transform);
                  markers.push({
                    cx: headSc.x,
                    cy: headSc.y,
                    radius: ptRadius + 3.2,
                    fill: [0, 0, 0, 0],
                    stroke: icCol,
                    strokeWidth: 1.8,
                    shape: 0,
                  });
                }
              }
            }
          } else if (item.kind === "parametric") {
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
          } else if (item.kind === "function") {
            const c = compiled.realMap.get(item.id);
            if (item.visible && c?.evaluator) {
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
            for (const op of item.operators ?? []) {
              if (!op.visible) continue;
              const compiledOp = compiledOperators.get(`${item.id}:${op.id}`);
              if (!compiledOp?.ok || !compiledOp.evaluator) continue;
              const opHalfW = Math.max(
                0.5,
                (Number.isFinite(op.lineWidth) ? op.lineWidth : 1.75) * 0.65,
              );
              const opSegments = sampleRealFunction(
                compiledOp.evaluator,
                transform,
                width,
                height,
                hexToRgba(op.color, compiledOp.isPartial ? 0.6 : 0.95),
                opHalfW,
                2,
                operatorLineDashPeriod(op.lineStyle),
              );
              for (const s of opSegments) strokes.push(s);
            }
          }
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
              const scaling = transform.axisScaling;
              const tanColor = hexToRgba(fnItem.color, 0.72);
              if (scaling && isAnyAxisNonlinear2D(scaling)) {
                if (scaling.jacobianVectors) {
                  const td = transformDirection2D(
                    tan.x,
                    deriv.y,
                    1,
                    deriv.slope,
                    scaling,
                  );
                  const vx = td.dx * transform.scaleX;
                  const vy = -td.dy * transform.scaleY;
                  const vlen = Math.hypot(vx, vy);
                  if (Number.isFinite(vlen) && vlen > 1e-6) {
                    const span = Math.hypot(width, height);
                    const ux = (vx / vlen) * span;
                    const uy = (vy / vlen) * span;
                    strokes.push({
                      x1: pt.x - ux,
                      y1: pt.y - uy,
                      x2: pt.x + ux,
                      y2: pt.y + uy,
                      halfWidth: 1.25,
                      color: tanColor,
                      dashPeriod: 10,
                    });
                  }
                } else {
                  const steps = 64;
                  let prevPt: { x: number; y: number } | null = null;
                  for (let i = 0; i <= steps; i++) {
                    const sx = (width * i) / steps;
                    const dispX = (sx - transform.offsetX) / transform.scaleX;
                    const wx = displayToMath(dispX, scaling.x);
                    if (!Number.isFinite(wx)) {
                      prevPt = null;
                      continue;
                    }
                    const wy = deriv.y + deriv.slope * (wx - tan.x);
                    const currPt = worldToScreen(wx, wy, transform);
                    if (
                      !Number.isFinite(currPt.x) ||
                      !Number.isFinite(currPt.y)
                    ) {
                      prevPt = null;
                      continue;
                    }
                    if (
                      prevPt &&
                      Math.hypot(currPt.x - prevPt.x, currPt.y - prevPt.y) <
                        4000
                    ) {
                      strokes.push({
                        x1: prevPt.x,
                        y1: prevPt.y,
                        x2: currPt.x,
                        y2: currPt.y,
                        halfWidth: 1.25,
                        color: tanColor,
                        dashPeriod: 10,
                      });
                    }
                    prevPt = currPt;
                  }
                }
              } else {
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
                  color: tanColor,
                  dashPeriod: 10,
                });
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
                  `(${formatValue(tan.x, 2)}, ${formatValue(deriv.y, 2)})`,
                );
              }
              if (tan.showDerivative) {
                bits.push(
                  deriv.differentiable && deriv.slope !== null
                    ? `${fnItem.name}'=${formatValue(deriv.slope, 3)}`
                    : `${fnItem.name}' undef`,
                );
                if (
                  deriv.secondDifferentiable &&
                  deriv.secondDerivative !== null
                ) {
                  const conc =
                    deriv.concavity === "convex"
                      ? "up"
                      : deriv.concavity === "concave"
                        ? "down"
                        : "inconc.";
                  bits.push(
                    `${fnItem.name}''=${formatValue(deriv.secondDerivative, 3)} (${conc})`,
                  );
                } else {
                  bits.push(`${fnItem.name}'' undef`);
                }
              }
              const pos = clampCalloutPos(pt.x, pt.y, width, height, true, 165);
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

        // 5b. Stationary points & extrema (▲ max, ▼ min, hollow amber ◇ degenerate stationary)
        for (const item of extremaItems) {
          if (!item.enabled) continue;
          const fnItem = realFunctions.find((f) => f.id === item.functionId);
          if (!fnItem || !fnItem.visible) continue;
          const pts = extremaResults.get(item.id) ?? [];
          const fnColor = hexToRgba(fnItem.color, 1);
          for (const ep of pts) {
            const sc = worldToScreen(ep.x, ep.y, transform);
            if (
              sc.x < -12 ||
              sc.x > width + 12 ||
              sc.y < -12 ||
              sc.y > height + 12
            )
              continue;
            const isStationary = ep.kind === "stationary";
            markers.push({
              cx: sc.x,
              cy: sc.y,
              radius: isStationary ? 6.8 : 6.4,
              fill: isStationary ? palette.background : fnColor,
              stroke: isStationary
                ? ([0.85, 0.47, 0.02, 1] as [number, number, number, number])
                : bgContrastRing,
              strokeWidth: isStationary ? 2.5 : 1.9,
              shape: isStationary ? 1 : ep.kind === "max" ? 2 : 3,
            });
            if (item.showCoords) {
              const isMax = ep.kind === "max";
              const ly =
                isMax || isStationary
                  ? sc.y < 30
                    ? sc.y + 12
                    : sc.y - 12
                  : sc.y > height - 30
                    ? sc.y - 12
                    : sc.y + 12;
              const lx = Math.max(66, Math.min(width - 66, sc.x));
              const alignY = ly < sc.y ? "bottom" : "top";
              const tag = isStationary
                ? "stat (deg.)"
                : ep.degenerate
                  ? `${ep.kind} (deg.)`
                  : ep.kind;
              labels.push({
                text: `${tag} (${formatValue(ep.x, 2)}, ${formatValue(ep.y, 2)})`,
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

        // 5b-2. Inflection points (distinct violet cross markers)
        const inflectionColor: [number, number, number, number] = [
          0.58, 0.2, 0.92, 1,
        ];
        for (const item of inflectionItems) {
          if (!item.enabled) continue;
          const fnItem = realFunctions.find((f) => f.id === item.functionId);
          if (!fnItem || !fnItem.visible) continue;
          const pts = inflectionResults.get(item.id) ?? [];
          for (const ip of pts) {
            const sc = worldToScreen(ip.x, ip.y, transform);
            if (
              sc.x < -12 ||
              sc.x > width + 12 ||
              sc.y < -12 ||
              sc.y > height + 12
            )
              continue;
            markers.push({
              cx: sc.x,
              cy: sc.y,
              radius: 7.0,
              fill: inflectionColor,
              stroke: bgContrastRing,
              strokeWidth: 1.9,
              shape: 5,
            });
            if (item.showCoords) {
              const ly = sc.y < 30 ? sc.y + 12 : sc.y - 12;
              const lx = Math.max(68, Math.min(width - 68, sc.x));
              const alignY = ly < sc.y ? "bottom" : "top";
              const extra = ip.secondDerivativeDefined ? "" : " f'' undef";
              labels.push({
                text: `inflect (${formatValue(ip.x, 2)}, ${formatValue(ip.y, 2)})${extra}`,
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
            if (
              sc.x < -12 ||
              sc.x > width + 12 ||
              sc.y < -12 ||
              sc.y > height + 12
            )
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
            if (
              sc.x < -12 ||
              sc.x > width + 12 ||
              sc.y < -12 ||
              sc.y > height + 12
            )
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

        // 5g. ODE equilibrium stability-coded shapes (label shown on hover or selection)
        for (const item of visualizations) {
          const dynSys =
            item.kind === "quiver" && item.dynamicalSystem?.enabled
              ? resolveVectorFieldDynamicalSystem(item.dynamicalSystem)
              : null;
          if (!item.visible || !dynSys || !dynSys.showEquilibria) continue;
          const eqs = odeEquilibria.get(item.id);
          if (!eqs || eqs.length === 0) continue;
          eqs.forEach((eq, idx) => {
            const sc = worldToScreen(eq.x, eq.y, transform);
            if (
              sc.x < -24 ||
              sc.x > width + 24 ||
              sc.y < -24 ||
              sc.y > height + 24
            )
              return;
            const eqColor = hexToRgba(EQUILIBRIUM_COLORS[eq.category], 1);
            const isSel =
              selectedEquilibrium?.itemId === item.id &&
              selectedEquilibrium?.eqIndex === idx;
            const isHov =
              Boolean(pointerScreen) &&
              Math.hypot(pointerScreen!.x - sc.x, pointerScreen!.y - sc.y) <=
                13;

            if (isSel || isHov) {
              markers.push({
                cx: sc.x,
                cy: sc.y,
                radius: 10.5,
                fill: [eqColor[0], eqColor[1], eqColor[2], isSel ? 0.2 : 0.12],
                stroke: eqColor,
                strokeWidth: isSel ? 1.6 : 1.1,
                shape: 0,
              });
            }

            if (eq.category === "stable") {
              markers.push({
                cx: sc.x,
                cy: sc.y,
                radius: 6.2,
                fill: eqColor,
                stroke: bgContrastRing,
                strokeWidth: 2.0,
                shape: 0,
              });
            } else if (eq.category === "unstable") {
              markers.push({
                cx: sc.x,
                cy: sc.y,
                radius: 6.2,
                fill: palette.background,
                stroke: eqColor,
                strokeWidth: 2.4,
                shape: 0,
              });
            } else if (eq.category === "saddle") {
              markers.push({
                cx: sc.x,
                cy: sc.y,
                radius: 7.2,
                fill: [eqColor[0], eqColor[1], eqColor[2], 0.22],
                stroke: eqColor,
                strokeWidth: 2.0,
                shape: 1,
              });
            } else {
              markers.push({
                cx: sc.x,
                cy: sc.y,
                radius: 5.8,
                fill: palette.background,
                stroke: eqColor,
                strokeWidth: 2.2,
                shape: 4,
              });
            }

            if (isSel || isHov) {
              const pos = clampCalloutPos(sc.x, sc.y, width, height, true, 240);
              labels.push({
                text: formatEquilibriumCompactReadout(eq),
                x: pos.x,
                y: pos.y,
                alignX: pos.alignX,
                alignY: pos.alignY,
                color: palette.labelText,
                bg: palette.labelBg,
                fontSizePx: 11,
              });
            }
          });
        }

        // 5g-2. Discrete Map fixed & periodic orbit stability markers
        const hoverPtr = ptr ?? pointerScreen;
        for (const item of discreteMapItems) {
          if (!item.visible || !item.periodic?.enabled) continue;
          const pList = discreteMapPeriodic.get(item.id);
          if (!pList || pList.length === 0) continue;
          for (const po of pList) {
            const poColor = hexToRgba(
              DISCRETE_STABILITY_COLORS[po.category],
              1,
            );
            const shape = DISCRETE_STABILITY_SHAPES[po.category];
            const isSel =
              selectedPeriodicOrbit?.itemId === item.id &&
              selectedPeriodicOrbit?.orbitId === po.id;
            let hoveredPt: { x: number; y: number } | null = null;
            for (const pt of po.points) {
              const sc = worldToScreen(pt.x, pt.y, transform);
              if (
                sc.x < -24 ||
                sc.x > width + 24 ||
                sc.y < -24 ||
                sc.y > height + 24
              )
                continue;
              const isHov =
                Boolean(hoverPtr) &&
                Math.hypot(hoverPtr!.x - sc.x, hoverPtr!.y - sc.y) <= 13;
              if (isHov && !hoveredPt) {
                hoveredPt = sc;
              }
              if (isSel || isHov) {
                markers.push({
                  cx: sc.x,
                  cy: sc.y,
                  radius: 10.2,
                  fill: [
                    poColor[0],
                    poColor[1],
                    poColor[2],
                    isSel ? 0.2 : 0.12,
                  ],
                  stroke: poColor,
                  strokeWidth: isSel ? 1.6 : 1.1,
                  shape: 0,
                });
              }
              if (po.category === "sink") {
                markers.push({
                  cx: sc.x,
                  cy: sc.y,
                  radius: 5.8,
                  fill: poColor,
                  stroke: bgContrastRing,
                  strokeWidth: 2.0,
                  shape,
                });
              } else if (po.category === "source") {
                markers.push({
                  cx: sc.x,
                  cy: sc.y,
                  radius: 5.8,
                  fill: palette.background,
                  stroke: poColor,
                  strokeWidth: 2.3,
                  shape,
                });
              } else if (po.category === "saddle") {
                markers.push({
                  cx: sc.x,
                  cy: sc.y,
                  radius: 6.8,
                  fill: [poColor[0], poColor[1], poColor[2], 0.22],
                  stroke: poColor,
                  strokeWidth: 2.0,
                  shape,
                });
              } else {
                markers.push({
                  cx: sc.x,
                  cy: sc.y,
                  radius: 5.6,
                  fill: palette.background,
                  stroke: poColor,
                  strokeWidth: 2.2,
                  shape,
                });
              }
            }
            if (isSel || hoveredPt) {
              const anchor =
                hoveredPt ??
                worldToScreen(po.points[0].x, po.points[0].y, transform);
              if (
                anchor.x >= -24 &&
                anchor.x <= width + 24 &&
                anchor.y >= -24 &&
                anchor.y <= height + 24
              ) {
                const pos = clampCalloutPos(
                  anchor.x,
                  anchor.y,
                  width,
                  height,
                  true,
                  250,
                );
                labels.push({
                  text: formatDiscreteMultiplierReadout(po),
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
        }

        // 5h. ODE & Discrete Map draggable Initial Condition handles
        for (const item of visualizations) {
          if (!item.visible) continue;
          const ics =
            item.kind === "function" &&
            item.ode?.enabled &&
            item.ode.showSolutions
              ? item.ode.initialConditions
              : item.kind === "quiver" &&
                  item.dynamicalSystem?.enabled &&
                  item.dynamicalSystem.showTrajectories
                ? item.dynamicalSystem.initialConditions
                : item.kind === "discreteMap"
                  ? item.initialConditions
                  : null;
          if (!ics) continue;
          for (const ic of ics) {
            if (!ic.visible) continue;
            const sc = worldToScreen(ic.x, ic.y, transform);
            if (
              sc.x < -28 ||
              sc.x > width + 28 ||
              sc.y < -28 ||
              sc.y > height + 28
            )
              continue;
            const isSel =
              selectedOdeIC?.itemId === item.id &&
              selectedOdeIC?.icId === ic.id;
            const icCol = hexToRgba(ic.color, 1);
            if (isSel) {
              markers.push({
                cx: sc.x,
                cy: sc.y,
                radius: 9.5,
                fill: [icCol[0], icCol[1], icCol[2], 0.2],
                stroke: icCol,
                strokeWidth: 1.6,
              });
            }
            markers.push({
              cx: sc.x,
              cy: sc.y,
              radius: 5.2,
              fill: icCol,
              stroke: bgContrastRing,
              strokeWidth: 2.0,
            });
            const pos = clampCalloutPos(sc.x, sc.y, width, height, true, 130);
            labels.push({
              text: isSel
                ? `${ic.label} (${formatValue(ic.x, 2)}, ${formatValue(ic.y, 2)})`
                : ic.label,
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

        // 5i. Higher-Order ODE draggable Initial Condition handles
        for (const item of visualizations) {
          if (!item.visible || item.kind !== "higherOrderOde") continue;
          const parsed = higherOrderOdeParsed.get(item.id);
          const effectiveOrder = parsed?.hasExplicitLhs
            ? parsed.order
            : clampOdeOrder(item.order);
          const [phaseX, phaseY] = clampPhaseAxes(
            item.phaseAxes,
            effectiveOrder,
          );
          const isPhaseOnly = item.viewMode === "phase" && effectiveOrder >= 2;
          for (const ic of item.initialConditions) {
            if (!ic.visible) continue;
            const vals = resizeHigherOrderValues(ic.values, effectiveOrder);
            const wx = isPhaseOnly ? vals[phaseX] : ic.x0;
            const wy = isPhaseOnly ? vals[phaseY] : vals[0];
            const sc = worldToScreen(wx, wy, transform);
            if (
              sc.x < -28 ||
              sc.x > width + 28 ||
              sc.y < -28 ||
              sc.y > height + 28
            ) {
              continue;
            }
            const isSel =
              selectedOdeIC?.itemId === item.id &&
              selectedOdeIC?.icId === ic.id;
            const icCol = hexToRgba(ic.color, 1);
            if (isSel) {
              markers.push({
                cx: sc.x,
                cy: sc.y,
                radius: 9.5,
                fill: [icCol[0], icCol[1], icCol[2], 0.2],
                stroke: icCol,
                strokeWidth: 1.6,
              });
            }
            markers.push({
              cx: sc.x,
              cy: sc.y,
              radius: 5.2,
              fill: icCol,
              stroke: bgContrastRing,
              strokeWidth: 2.0,
            });
            const pos = clampCalloutPos(sc.x, sc.y, width, height, true, 130);
            labels.push({
              text: isSel
                ? `${ic.label} (${formatValue(wx, 2)}, ${formatValue(wy, 2)})`
                : ic.label,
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

        // 6. Axis ticks & clamped/border tick labels (GPU text pipeline)
        const { ticks } = computeAxisTicks(
          transform,
          width,
          height,
          axisLayout,
        );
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

      // 6b. Bivariate f(x,y) & vector-field overlays (shared across Cartesian and Polar)
      // 5e. Bivariate f(x,y) inspection points (gradient arrow + compact diff readout)
      for (const item of activeVisualizations) {
        if (
          !item.visible ||
          item.kind !== "contour" ||
          !isBivariateDiffEnabled(item)
        ) {
          continue;
        }
        const pts = item.inspectionPoints;
        if (!pts || pts.length === 0) continue;
        for (const pt of pts) {
          if (!pt.visible) continue;
          const sc = worldToScreen(pt.x, pt.y, transform);
          if (
            sc.x < -36 ||
            sc.x > width + 36 ||
            sc.y < -36 ||
            sc.y > height + 36
          ) {
            continue;
          }
          const isSel =
            selectedInspectionPoint?.functionId === item.id &&
            selectedInspectionPoint?.pointId === pt.id;
          const ptCol = hexToRgba(pt.color, 1);
          const res = bivariateInspectionResults.get(`${item.id}:${pt.id}`);

          if (
            res &&
            res.valid &&
            res.fx !== null &&
            res.fy !== null &&
            res.gradNorm !== null &&
            res.gradNorm > 1e-6
          ) {
            const arrow = computeInspectArrowScreen(
              sc.x,
              sc.y,
              res.fx,
              res.fy,
              transform.scaleX,
              transform.scaleY,
            );
            if (arrow) {
              const haloCol: [number, number, number, number] = [
                bgContrastRing[0],
                bgContrastRing[1],
                bgContrastRing[2],
                0.88,
              ];
              strokes.push({
                x1: arrow.x1,
                y1: arrow.y1,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 2.3,
                color: haloCol,
              });
              strokes.push({
                x1: arrow.wing1X,
                y1: arrow.wing1Y,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 2.3,
                color: haloCol,
              });
              strokes.push({
                x1: arrow.wing2X,
                y1: arrow.wing2Y,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 2.3,
                color: haloCol,
              });
              strokes.push({
                x1: arrow.x1,
                y1: arrow.y1,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 1.2,
                color: ptCol,
              });
              strokes.push({
                x1: arrow.wing1X,
                y1: arrow.wing1Y,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 1.2,
                color: ptCol,
              });
              strokes.push({
                x1: arrow.wing2X,
                y1: arrow.wing2Y,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 1.2,
                color: ptCol,
              });
            }
          }

          if (isSel) {
            markers.push({
              cx: sc.x,
              cy: sc.y,
              radius: 9.5,
              fill: [ptCol[0], ptCol[1], ptCol[2], 0.18],
              stroke: ptCol,
              strokeWidth: 1.6,
              shape: 0,
            });
          }
          markers.push({
            cx: sc.x,
            cy: sc.y,
            radius: 5.8,
            fill: ptCol,
            stroke: bgContrastRing,
            strokeWidth: 2.0,
            shape: 0,
          });
          const pos = clampCalloutPos(sc.x, sc.y, width, height, true, 175);
          labels.push({
            text: res ? formatDiffCompactReadout(pt.label, res) : pt.label,
            x: pos.x,
            y: pos.y,
            alignX: pos.alignX,
            alignY: pos.alignY,
            color: palette.labelText,
            bg: palette.labelBg,
            fontSizePx: 10.5,
          });
        }
      }

      // 5e-ii. 2D scalar f(x,y) critical points (hover callout)
      for (const item of activeVisualizations) {
        if (
          !item.visible ||
          item.kind !== "contour" ||
          !isBivariateDiffEnabled(item) ||
          !item.detectCriticalPoints
        ) {
          continue;
        }
        const cps = criticalPoints2d.get(item.id);
        if (!cps || cps.length === 0) continue;
        for (const cp of cps) {
          const sc = worldToScreen(cp.x, cp.y, transform);
          if (
            sc.x < -20 ||
            sc.x > width + 20 ||
            sc.y < -20 ||
            sc.y > height + 20
          ) {
            continue;
          }
          const isHov =
            hoveredCriticalPoint2d?.itemId === item.id &&
            hoveredCriticalPoint2d?.cpId === cp.id;
          const cpCol: [number, number, number, number] =
            cp.kind === "max"
              ? [0.06, 0.72, 0.45, 1]
              : cp.kind === "min"
                ? [0.15, 0.52, 0.95, 1]
                : cp.kind === "saddle"
                  ? [0.95, 0.62, 0.12, 1]
                  : [0.6, 0.6, 0.64, 1];
          const shape: 1 | 2 | 3 =
            cp.kind === "max" ? 2 : cp.kind === "min" ? 3 : 1;
          if (isHov) {
            markers.push({
              cx: sc.x,
              cy: sc.y,
              radius: 10.5,
              fill: [1.0, 0.9, 0.25, 0.24],
              stroke: [1.0, 0.88, 0.2, 1],
              strokeWidth: 1.8,
              shape: 0,
            });
          }
          markers.push({
            cx: sc.x,
            cy: sc.y,
            radius: isHov ? 7.2 : 5.8,
            fill: cpCol,
            stroke: isHov ? [1.0, 0.92, 0.35, 1] : bgContrastRing,
            strokeWidth: 1.8,
            shape,
          });
          if (isHov) {
            const pos = clampCalloutPos(sc.x, sc.y, width, height, true, 210);
            const suffix =
              cp.reason === "undefined-gradient" ? " (∇f undef)" : "";
            labels.push({
              text: `${cp.kind}${suffix} (${formatValue(cp.x, 2)}, ${formatValue(cp.y, 2)}, ${formatValue(cp.z, 2)})`,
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

      // 5e-iii. Bivariate f(x,y) integration overlays (line, double, surface)
      if (bivariateIntegrationOverlays.length > 0) {
        const pushBivPolyStrokes = (
          pts: { x: number; y: number }[],
          closed: boolean,
          halfWidth: number,
          color: [number, number, number, number],
        ) => {
          if (pts.length < 2) return;
          for (let i = 1; i < pts.length; i++) {
            const a = worldToScreen(pts[i - 1].x, pts[i - 1].y, transform);
            const b = worldToScreen(pts[i].x, pts[i].y, transform);
            strokes.push({
              x1: a.x,
              y1: a.y,
              x2: b.x,
              y2: b.y,
              halfWidth,
              color,
            });
          }
          if (closed && pts.length >= 3) {
            const a = worldToScreen(
              pts[pts.length - 1].x,
              pts[pts.length - 1].y,
              transform,
            );
            const b = worldToScreen(pts[0].x, pts[0].y, transform);
            strokes.push({
              x1: a.x,
              y1: a.y,
              x2: b.x,
              y2: b.y,
              halfWidth,
              color,
            });
          }
        };

        const pushBivRegion = (
          ovItemId: string,
          reg: NonNullable<BivariateIntegrationOverlay2D["double"]>,
          fillCol: [number, number, number, number],
          strokeCol: [number, number, number, number],
          kindPrefix: "double" | "surface",
        ) => {
          for (const poly of reg.fillPolygons) {
            if (poly.length < 3) continue;
            const tris = triangulatePolygon2D(poly);
            for (const [ta, tb, tc] of tris) {
              const sa = worldToScreen(ta.x, ta.y, transform);
              const sb = worldToScreen(tb.x, tb.y, transform);
              const scPt = worldToScreen(tc.x, tc.y, transform);
              integralTriangles.push(
                { x: sa.x, y: sa.y, sign: 1, color: fillCol },
                { x: sb.x, y: sb.y, sign: 1, color: fillCol },
                { x: scPt.x, y: scPt.y, sign: 1, color: fillCol },
              );
            }
          }
          pushBivPolyStrokes(reg.outline, reg.closed, 1.1, strokeCol);
          reg.vertices.forEach((v, idx) => {
            const s = worldToScreen(v.x, v.y, transform);
            const h: BivariateIntegrationHandle =
              kindPrefix === "double"
                ? { kind: "doublePolyVertex", itemId: ovItemId, index: idx }
                : { kind: "surfacePolyVertex", itemId: ovItemId, index: idx };
            const isSel = isSameBivariateIntegrationHandle(
              selectedBivariateIntHandle,
              h,
            );
            markers.push({
              cx: s.x,
              cy: s.y,
              radius: isSel ? 7 : 5.2,
              fill: strokeCol,
              stroke: bgContrastRing,
              strokeWidth: isSel ? 2.2 : 1.5,
              shape: 0,
            });
          });
          for (const rc of reg.rectCorners) {
            const s = worldToScreen(rc.x, rc.y, transform);
            const h: BivariateIntegrationHandle =
              kindPrefix === "double"
                ? {
                    kind: "doubleRectCorner",
                    itemId: ovItemId,
                    corner: rc.corner,
                  }
                : {
                    kind: "surfaceRectCorner",
                    itemId: ovItemId,
                    corner: rc.corner,
                  };
            const isSel = isSameBivariateIntegrationHandle(
              selectedBivariateIntHandle,
              h,
            );
            markers.push({
              cx: s.x,
              cy: s.y,
              radius: isSel ? 5.8 : 4.2,
              fill: strokeCol,
              stroke: bgContrastRing,
              strokeWidth: isSel ? 2.0 : 1.4,
              shape: 1,
            });
          }
        };

        const doubleFill = hexToRgba(
          BIVARIATE_INTEGRATION_COLORS.doubleStroke,
          0.16,
        );
        const doubleStroke = hexToRgba(
          BIVARIATE_INTEGRATION_COLORS.doubleStroke,
          0.96,
        );
        const surfaceFill = hexToRgba(
          BIVARIATE_INTEGRATION_COLORS.surfaceStroke,
          0.16,
        );
        const surfaceStroke = hexToRgba(
          BIVARIATE_INTEGRATION_COLORS.surfaceStroke,
          0.96,
        );
        const lineBaseCol = hexToRgba(
          BIVARIATE_INTEGRATION_COLORS.lineBase,
          0.45,
        );
        const lineVertCol = hexToRgba(
          BIVARIATE_INTEGRATION_COLORS.lineBase,
          0.98,
        );
        const lineActiveCol = hexToRgba(
          BIVARIATE_INTEGRATION_COLORS.lineActive,
          0.98,
        );

        for (const ov of bivariateIntegrationOverlays) {
          if (ov.double) {
            pushBivRegion(
              ov.itemId,
              ov.double,
              doubleFill,
              doubleStroke,
              "double",
            );
          }
          if (ov.surface) {
            pushBivRegion(
              ov.itemId,
              ov.surface,
              surfaceFill,
              surfaceStroke,
              "surface",
            );
          }
          if (ov.line) {
            pushBivPolyStrokes(ov.line.basePath, false, 0.9, lineBaseCol);
            pushBivPolyStrokes(ov.line.activePath, false, 1.6, lineActiveCol);
            ov.line.vertices.forEach((v, idx) => {
              const s = worldToScreen(v.x, v.y, transform);
              const h: BivariateIntegrationHandle = {
                kind: "lineVertex",
                itemId: ov.itemId,
                index: idx,
              };
              const isSel = isSameBivariateIntegrationHandle(
                selectedBivariateIntHandle,
                h,
              );
              markers.push({
                cx: s.x,
                cy: s.y,
                radius: isSel ? 7 : 5.2,
                fill: lineVertCol,
                stroke: bgContrastRing,
                strokeWidth: isSel ? 2.2 : 1.5,
                shape: 0,
              });
            });
            for (const bound of ["a", "b"] as const) {
              const bp = bound === "a" ? ov.line.boundA : ov.line.boundB;
              if (!bp) continue;
              const s = worldToScreen(bp.x, bp.y, transform);
              const h: BivariateIntegrationHandle = {
                kind: "lineBound",
                itemId: ov.itemId,
                bound,
              };
              const isSel = isSameBivariateIntegrationHandle(
                selectedBivariateIntHandle,
                h,
              );
              const bCol = hexToRgba(
                bound === "a"
                  ? BIVARIATE_INTEGRATION_COLORS.boundA
                  : BIVARIATE_INTEGRATION_COLORS.boundB,
                1,
              );
              markers.push({
                cx: s.x,
                cy: s.y,
                radius: isSel ? 7.2 : 5.8,
                fill: bCol,
                stroke: bgContrastRing,
                strokeWidth: isSel ? 2.2 : 1.6,
                shape: 1,
              });
              const pos = clampCalloutPos(s.x, s.y, width, height, true, 48);
              labels.push({
                text: bound === "a" ? "A" : "B",
                x: pos.x,
                y: pos.y,
                alignX: pos.alignX,
                alignY: pos.alignY,
                color: palette.labelText,
                bg: palette.labelBg,
                fontSizePx: 10,
              });
            }
          }
        }
      }

      // 5f. Vector field F=(P,Q) inspection points
      for (const item of activeVisualizations) {
        if (!item.visible || item.kind !== "quiver") continue;
        const pts = item.inspectionPoints;
        if (!pts || pts.length === 0) continue;
        for (const pt of pts) {
          if (!pt.visible) continue;
          const sc = worldToScreen(pt.x, pt.y, transform);
          if (
            sc.x < -36 ||
            sc.x > width + 36 ||
            sc.y < -36 ||
            sc.y > height + 36
          ) {
            continue;
          }
          const isSel =
            selectedInspectionPoint?.functionId === item.id &&
            selectedInspectionPoint?.pointId === pt.id;
          const ptCol = hexToRgba(pt.color, 1);
          const res = vectorFieldInspectionResults.get(`${item.id}:${pt.id}`);

          if (res && res.valid && res.p !== null && res.q !== null) {
            const arrow = computeInspectArrowScreen(
              sc.x,
              sc.y,
              res.p,
              res.q,
              transform.scaleX,
              transform.scaleY,
            );
            if (arrow) {
              const haloCol: [number, number, number, number] = [
                bgContrastRing[0],
                bgContrastRing[1],
                bgContrastRing[2],
                0.88,
              ];
              strokes.push({
                x1: arrow.x1,
                y1: arrow.y1,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 2.3,
                color: haloCol,
              });
              strokes.push({
                x1: arrow.wing1X,
                y1: arrow.wing1Y,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 2.3,
                color: haloCol,
              });
              strokes.push({
                x1: arrow.wing2X,
                y1: arrow.wing2Y,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 2.3,
                color: haloCol,
              });
              strokes.push({
                x1: arrow.x1,
                y1: arrow.y1,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 1.2,
                color: ptCol,
              });
              strokes.push({
                x1: arrow.wing1X,
                y1: arrow.wing1Y,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 1.2,
                color: ptCol,
              });
              strokes.push({
                x1: arrow.wing2X,
                y1: arrow.wing2Y,
                x2: arrow.x2,
                y2: arrow.y2,
                halfWidth: 1.2,
                color: ptCol,
              });
            }
          }

          if (isSel) {
            markers.push({
              cx: sc.x,
              cy: sc.y,
              radius: 9.5,
              fill: [ptCol[0], ptCol[1], ptCol[2], 0.18],
              stroke: ptCol,
              strokeWidth: 1.6,
              shape: 0,
            });
          }
          markers.push({
            cx: sc.x,
            cy: sc.y,
            radius: 5.8,
            fill: ptCol,
            stroke: bgContrastRing,
            strokeWidth: 2.0,
            shape: 0,
          });
          const pos = clampCalloutPos(sc.x, sc.y, width, height, true, 230);
          labels.push({
            text: res
              ? formatVectorFieldCompactReadout(pt.label, res)
              : pt.label,
            x: pos.x,
            y: pos.y,
            alignX: pos.alignX,
            alignY: pos.alignY,
            color: palette.labelText,
            bg: palette.labelBg,
            fontSizePx: 10.5,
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
            isPolar ? 165 : effectiveSnap.label ? 195 : 115,
          );
          const coordText = isPolar
            ? formatDualCoords(
                effectiveSnap.x,
                effectiveSnap.y,
                angleUnit,
                effectiveSnap.r !== undefined &&
                  effectiveSnap.theta !== undefined
                  ? { r: effectiveSnap.r, theta: effectiveSnap.theta }
                  : undefined,
              )
            : `(${formatValue(effectiveSnap.x, 3)}, ${formatValue(effectiveSnap.y, 3)})`;
          const snapText = effectiveSnap.label
            ? `${effectiveSnap.label} · ${coordText}`
            : coordText;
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
        : ptr;
      const pointerWorld = effectiveSnap
        ? { x: effectiveSnap.x, y: effectiveSnap.y }
        : ptr
          ? screenToWorld(ptr.x, ptr.y, transform)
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

      if (coordSystem === "cartesian" && vectorItems.length > 0) {
        const bounds = getWorldBounds(transform, width, height);
        const worldPrims = buildVector2DScenePrimitives({
          vectors: vectorItems,
          resolved: vectorSystem,
          transform,
          bounds,
          theme: palette,
          angleUnit,
          hoveredHandle: hoveredVectorHandle,
          activeHandle: activeVectorHandle,
        });
        const screenPrims = projectVector2DPrimitivesToScreen(
          worldPrims,
          transform,
        );
        for (const t of screenPrims.triangles) integralTriangles.push(t);
        for (const s of screenPrims.strokes) strokes.push(s);
        for (const m of screenPrims.markers) markers.push(m);
        for (const l of screenPrims.labels) labels.push(l);
      }

      if (coordSystem === "cartesian" && nonlinearSystems.length > 0) {
        const bounds = getWorldBounds(transform, width, height);
        const curveCols = isDragging2d ? 72 : 128;
        const curveRows = isDragging2d ? 54 : 96;
        for (const sys of nonlinearSystems) {
          if (!sys.visible) continue;
          const curveSets = buildNonlinearSystemCurveSets(
            sys,
            bounds,
            params.values,
            curveCols,
            curveRows,
          );
          const worldPrims = buildNonlinearSystemScenePrimitives(
            sys,
            nonlinearResults.get(sys.id),
            curveSets,
            {
              hoveredSolutionId:
                hoveredNonlinearHit?.systemId === sys.id
                  ? hoveredNonlinearHit.solutionId
                  : null,
              pinnedSolutionId: sys.pinnedSolutionId,
              labelBg: palette.labelBg,
              labelText: palette.labelText,
              isDark: themeMode === "dark",
            },
          );
          const screenPrims = projectNonlinearPrimitivesToScreen(
            worldPrims,
            transform,
          );
          for (const s of screenPrims.strokes) strokes.push(s);
          for (const m of screenPrims.markers) markers.push(m);
          for (const l of screenPrims.labels) labels.push(l);
        }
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
        contourLayers: fieldSceneData.contourLayers,
        integralTriangles,
        strokes,
        markers,
        labels,
      };

      plot.renderScene(scene);
    },
    [
      canvasSize,
      transform,
      coordSystem,
      angleUnit,
      axisLayout,
      palette,
      themeMode,
      showCrosshair,
      snapping.enabled,
      snapping.showCoords,
      mode,
      computeSnapHit,
      fieldSceneData,
      activeVisualizations,
      visualizations,
      realFunctions,
      polarFunctions,
      compiled.realMap,
      compiledOperators,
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
      inflectionItems,
      inflectionResults,
      rootItems,
      rootResults,
      intersectionItems,
      intersectionResults,
      bivariateInspectionResults,
      bivariateIntegrationOverlays,
      selectedBivariateIntHandle,
      vectorFieldInspectionResults,
      selectedInspectionPoint,
      criticalPoints2d,
      hoveredCriticalPoint2d,
      odeEquilibria,
      higherOrderOdeParsed,
      higherOrderOdeResults,
      selectedOdeIC,
      selectedEquilibrium,
      discreteMapItems,
      discreteMapOrbits,
      discreteMapPeriodic,
      discreteMapAnimCaps,
      selectedPeriodicOrbit,
      vectorItems,
      vectorSystem,
      hoveredVectorHandle,
      activeVectorHandle,
      nonlinearSystems,
      nonlinearResults,
      hoveredNonlinearHit,
      isDragging2d,
      params.values,
      pointerScreen,
      complexMode,
      complexFractalConfig,
      compiledFractal,
      activeCompiledFractal,
      activeCompiledComplex,
      activeComplexExprKey,
      complexRenderConfig,
      complexFeatures,
      selectedFeatureId,
      complexPins,
      complexContours,
      selectedContourId,
      contourDraftVertices,
      contourDraftCircleCenter,
      resolvedComplexList,
      resolvedComplexMap,
      selectedComplexNumberId,
      complexOpConfig,
      complexOpEval,
      complexNumbersGuides,
      is3DViewport,
    ],
  );

  useEffect(() => {
    push2dSceneRef.current = push2dScene;
    if (pointerRenderRafRef.current !== null) {
      window.cancelAnimationFrame(pointerRenderRafRef.current);
      pointerRenderRafRef.current = null;
    }
    push2dScene(lastPointerRef.current);
  }, [push2dScene]);

  const vector3dItems = useMemo(
    () => plot3dItems.filter((it): it is Vector3DItem => it.kind === "vector"),
    [plot3dItems],
  );
  const vector3dSystem = useMemo(
    () => resolveVector3DSystem(vector3dItems),
    [vector3dItems],
  );
  const pde3dItems = useMemo(
    () => plot3dItems.filter((it): it is Pde3DItem => it.kind === "pde"),
    [plot3dItems],
  );

  // Auto-solve PDE items only when mathematical or solver inputs change (hash change)
  useEffect(() => {
    if (workspaceTab !== "3d" || pde3dItems.length === 0) return;
    const timers: number[] = [];
    for (const item of pde3dItems) {
      if (!item.solver.autoSolve) continue;
      const hash = computePdeSolverHash(item, params.values);
      if (lastPdeHashRef.current.get(item.id) === hash) continue;
      lastPdeHashRef.current.set(item.id, hash);
      const t = window.setTimeout(() => {
        pdeJobs.runJob(item, params.values);
      }, 160);
      timers.push(t);
    }
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [workspaceTab, pde3dItems, params.values, pdeJobs.runJob]);

  // Playback animation loop reading cached PDE snapshots (never triggers recompute)
  const hasPlayingPde = pde3dItems.some(
    (it) => it.visible && it.timeDependent && it.playback.playing,
  );
  useEffect(() => {
    if (workspaceTab !== "3d" || !hasPlayingPde) return;
    let rafId = 0;
    let prevTs = performance.now();
    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - prevTs) / 1000);
      prevTs = now;
      setPlot3dItems((prev) => {
        let changed = false;
        const next = prev.map((it) => {
          if (
            it.kind !== "pde" ||
            !it.visible ||
            !it.timeDependent ||
            !it.playback.playing
          ) {
            return it;
          }
          const sol = pdeJobs.solutions.get(it.id);
          const tStart =
            sol && sol.snapshots.length > 0
              ? sol.snapshots[0].time
              : it.domain.tStart;
          const tEnd =
            sol && sol.snapshots.length > 0
              ? sol.snapshots[sol.snapshots.length - 1].time
              : it.domain.tEnd;
          const span = Math.max(1e-6, tEnd - tStart);
          // Default 6-second cycle at 1× speed
          let tNext =
            it.playback.currentTime + dtSec * (span / 6) * it.playback.speed;
          let playing: boolean = it.playback.playing;
          if (tNext >= tEnd) {
            if (it.playback.loop) {
              tNext = tStart + ((tNext - tStart) % span);
            } else {
              tNext = tEnd;
              playing = false;
            }
          }
          changed = true;
          return {
            ...it,
            playback: { ...it.playback, currentTime: tNext, playing },
          };
        });
        return changed ? next : prev;
      });
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [workspaceTab, hasPlayingPde, pdeJobs.solutions]);

  // Compile 3D expressions and cache valid evaluators (with scoped dynamic parameters)
  const compiled3d = useMemo(() => {
    const pv = params.values;
    const scopeFor = (
      expr: string,
      ctx: MathExprContextKind,
    ): Record<string, number> | undefined => {
      const names = extractParametersFromExpression(expr, ctx);
      if (names.length === 0) return undefined;
      const scope: Record<string, number> = {};
      for (const n of names) {
        scope[n] = pv[n] ?? DEFAULT_PARAM_CONFIG.value;
      }
      return scope;
    };

    const errors = new Map<string, string>();
    const surfaceEvals = new Map<string, (u: number, v: number) => number>();
    const paramSurfEvals = new Map<
      string,
      {
        f1: (u: number, v: number) => number;
        f2: (u: number, v: number) => number;
        f3: (u: number, v: number) => number;
      }
    >();
    const curveEvals = new Map<
      string,
      {
        f1: (t: number) => number;
        f2: (t: number) => number;
        f3: (t: number) => number;
      }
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
        const ctx: MathExprContextKind =
          coordSystem3d === "cylindrical"
            ? item.cylindricalSolveFor === "r"
              ? "surface3d_cylindrical_r"
              : "surface3d_cylindrical_z"
            : coordSystem3d === "spherical"
              ? "surface3d_spherical"
              : "surface3d_cartesian";
        const res = compileExplicitSurfaceExpr(
          item.expression,
          coordSystem3d,
          item.cylindricalSolveFor ?? "z",
          scopeFor(item.expression, ctx),
        );
        if (res.error || !res.fn) {
          errors.set(item.id, res.error ?? "Invalid expression");
        } else {
          surfaceEvals.set(item.id, res.fn);
        }
      } else if (item.kind === "parametricSurface") {
        const c1 = compileParametricSurfaceComponent(
          item.comp1Expr,
          scopeFor(item.comp1Expr, "parametric3d_surface"),
        );
        const c2 = compileParametricSurfaceComponent(
          item.comp2Expr,
          scopeFor(item.comp2Expr, "parametric3d_surface"),
        );
        const c3 = compileParametricSurfaceComponent(
          item.comp3Expr,
          scopeFor(item.comp3Expr, "parametric3d_surface"),
        );
        const err = c1.error ?? c2.error ?? c3.error;
        if (err || !c1.fn || !c2.fn || !c3.fn) {
          errors.set(item.id, err ?? "Invalid parametric surface");
        } else {
          paramSurfEvals.set(item.id, { f1: c1.fn, f2: c2.fn, f3: c3.fn });
        }
      } else if (item.kind === "curve") {
        const c1 = compileParametricCurveComponent(
          item.comp1Expr,
          scopeFor(item.comp1Expr, "parametric3d_curve"),
        );
        const c2 = compileParametricCurveComponent(
          item.comp2Expr,
          scopeFor(item.comp2Expr, "parametric3d_curve"),
        );
        const c3 = compileParametricCurveComponent(
          item.comp3Expr,
          scopeFor(item.comp3Expr, "parametric3d_curve"),
        );
        const err = c1.error ?? c2.error ?? c3.error;
        if (err || !c1.fn || !c2.fn || !c3.fn) {
          errors.set(item.id, err ?? "Invalid curve");
        } else {
          curveEvals.set(item.id, { f1: c1.fn, f2: c2.fn, f3: c3.fn });
        }
      } else if (item.kind === "quiver") {
        const cp = compileScalarField3D(
          item.pExpr,
          scopeFor(item.pExpr, "scalar3d"),
        );
        const cq = compileScalarField3D(
          item.qExpr,
          scopeFor(item.qExpr, "scalar3d"),
        );
        const cr = compileScalarField3D(
          item.rExpr,
          scopeFor(item.rExpr, "scalar3d"),
        );
        const err = cp.error ?? cq.error ?? cr.error;
        if (err || !cp.fn || !cq.fn || !cr.fn) {
          errors.set(item.id, err ?? "Invalid vector field");
        } else {
          fieldEvals.set(item.id, { p: cp.fn, q: cq.fn, r: cr.fn });
        }
      }
    }
    return { errors, surfaceEvals, paramSurfEvals, curveEvals, fieldEvals };
  }, [plot3dItems, coordSystem3d, params.values]);

  // 3D Surface gradient fields memoized separately by displayed domain & surface config
  // so zooming/panning/axis-scaling updates coverage without unnecessary recomputation.
  const gradientCacheKey3d = useMemo(() => {
    if (workspaceTab !== "3d") return "off";
    const r = (n: number) => Math.round(n * 1e5) / 1e5;
    const dom =
      coordSystem3d === "cartesian"
        ? `${r(effectiveBounds3d.xMin)},${r(effectiveBounds3d.xMax)},${r(effectiveBounds3d.yMin)},${r(effectiveBounds3d.yMax)},${r(effectiveBounds3d.zMin)},${r(effectiveBounds3d.zMax)}`
        : "non-cart";
    const itemsSig: string[] = [];
    for (const rawItem of plot3dItems) {
      if (!rawItem.visible || rawItem.kind !== "surface") continue;
      const gf = rawItem.diff?.gradientField;
      if (!rawItem.diff?.enabled || !gf?.enabled) continue;
      itemsSig.push(
        `${rawItem.id}|${rawItem.name}|${rawItem.expression}|${rawItem.cylindricalSolveFor}|${rawItem.uMin}|${rawItem.uMax}|${rawItem.vMin}|${rawItem.vMax}|${gf.density}|${gf.scale}|${gf.colorByMagnitude ? 1 : 0}|${gf.colormap}|${gf.color}`,
      );
    }
    return `${coordSystem3d}::${dom}::${itemsSig.join(";;")}`;
  }, [workspaceTab, coordSystem3d, effectiveBounds3d, plot3dItems]);

  const prevGradientFieldsRef = useRef<{
    key: string;
    surfaceEvals: Map<string, (u: number, v: number) => number>;
    map: Map<
      string,
      {
        samples: SurfaceGradientSample3D[];
        maxMag: number;
        cellSize: number;
        scale: number;
        colorByMagnitude: boolean;
        colormap: SurfaceColormap3D;
        color: string;
        name: string;
        codomainLabel: string;
      }
    >;
    maxMap: Map<string, number>;
  } | null>(null);

  const gradientFields3d = useMemo(() => {
    const prev = prevGradientFieldsRef.current;
    if (
      prev &&
      prev.key === gradientCacheKey3d &&
      prev.surfaceEvals === compiled3d.surfaceEvals
    ) {
      return { map: prev.map, maxMap: prev.maxMap };
    }
    const map = new Map<
      string,
      {
        samples: SurfaceGradientSample3D[];
        maxMag: number;
        cellSize: number;
        scale: number;
        colorByMagnitude: boolean;
        colormap: SurfaceColormap3D;
        color: string;
        name: string;
        codomainLabel: string;
      }
    >();
    const maxMap = new Map<string, number>();

    if (workspaceTab === "3d") {
      const syncCart = coordSystem3d === "cartesian";
      for (const rawItem of plot3dItems) {
        if (!rawItem.visible || rawItem.kind !== "surface") continue;
        const item = ensureItemCalculusDefaults3D(rawItem);
        const gfCfg = item.diff?.gradientField;
        if (!item.diff?.enabled || !gfCfg?.enabled) continue;
        const spec = buildSurfacePosFn(
          item,
          compiled3d.surfaceEvals,
          compiled3d.paramSurfEvals,
          coordSystem3d,
        );
        if (!spec) continue;
        const gf = sampleSurfaceGradientField({
          ...spec,
          uMin: syncCart ? effectiveBounds3d.xMin : item.uMin,
          uMax: syncCart ? effectiveBounds3d.xMax : item.uMax,
          vMin: syncCart ? effectiveBounds3d.yMin : item.vMin,
          vMax: syncCart ? effectiveBounds3d.yMax : item.vMax,
          density: gfCfg.density,
          bounds: effectiveBounds3d,
        });
        maxMap.set(item.id, gf.maxMag);
        map.set(item.id, {
          ...gf,
          scale: gfCfg.scale,
          colorByMagnitude: gfCfg.colorByMagnitude,
          colormap: gfCfg.colormap,
          color: gfCfg.color,
          name: item.name,
          codomainLabel: syncCart ? "‖∇f‖" : "‖∇_S z‖",
        });
      }
    }

    prevGradientFieldsRef.current = {
      key: gradientCacheKey3d,
      surfaceEvals: compiled3d.surfaceEvals,
      map,
      maxMap,
    };
    return { map, maxMap };
  }, [
    gradientCacheKey3d,
    workspaceTab,
    coordSystem3d,
    effectiveBounds3d,
    plot3dItems,
    compiled3d.surfaceEvals,
    compiled3d.paramSurfEvals,
  ]);

  // Dynamic critical-point detection over the displayed xy-domain, cached to skip
  // unnecessary recomputation and debounced during continuous pan/zoom/axis-scale changes.
  const criticalConfigKey3d = useMemo(() => {
    if (workspaceTab !== "3d" || coordSystem3d !== "cartesian") return "off";
    const parts: string[] = [];
    for (const rawItem of plot3dItems) {
      if (!rawItem.visible || rawItem.kind !== "surface") continue;
      if (!rawItem.diff?.enabled || !rawItem.diff?.detectCriticalPoints)
        continue;
      parts.push(
        `${rawItem.id}|${rawItem.expression}|${rawItem.diff.criticalGridSize}`,
      );
    }
    return parts.join(";;");
  }, [workspaceTab, coordSystem3d, plot3dItems]);

  const criticalDomainKey3d = useMemo(() => {
    if (workspaceTab !== "3d" || coordSystem3d !== "cartesian") return "off";
    const r = (n: number) => Math.round(n * 1e4) / 1e4;
    return `${r(effectiveBounds3d.xMin)},${r(effectiveBounds3d.xMax)},${r(effectiveBounds3d.yMin)},${r(effectiveBounds3d.yMax)}`;
  }, [workspaceTab, coordSystem3d, effectiveBounds3d]);

  const [criticalPoints3d, setCriticalPoints3d] = useState<
    Map<string, CriticalPoint3D[]>
  >(() => new Map());
  const prevCriticalMetaRef = useRef<{
    configKey: string;
    domainKey: string;
    surfaceEvals: Map<string, (u: number, v: number) => number>;
    hasRun: boolean;
  }>({
    configKey: "",
    domainKey: "",
    surfaceEvals: compiled3d.surfaceEvals,
    hasRun: false,
  });

  useEffect(() => {
    const prev = prevCriticalMetaRef.current;
    const isOff =
      workspaceTab !== "3d" ||
      coordSystem3d !== "cartesian" ||
      !criticalConfigKey3d;

    if (isOff) {
      if (prev.configKey !== "off" || !prev.hasRun) {
        prevCriticalMetaRef.current = {
          configKey: "off",
          domainKey: criticalDomainKey3d,
          surfaceEvals: compiled3d.surfaceEvals,
          hasRun: true,
        };
        setCriticalPoints3d((m) => (m.size === 0 ? m : new Map()));
        setHoveredCriticalPoint3d(null);
      }
      return;
    }

    // Skip entirely when function, config, and visible xy-domain are unchanged (e.g. orbiting/hovering)
    if (
      prev.hasRun &&
      prev.configKey === criticalConfigKey3d &&
      prev.domainKey === criticalDomainKey3d &&
      prev.surfaceEvals === compiled3d.surfaceEvals
    ) {
      return;
    }

    const domainOnlyChange =
      prev.hasRun &&
      prev.configKey === criticalConfigKey3d &&
      prev.surfaceEvals === compiled3d.surfaceEvals &&
      prev.domainKey !== criticalDomainKey3d;

    const runDetection = () => {
      const next = new Map<string, CriticalPoint3D[]>();
      for (const rawItem of plot3dItems) {
        if (!rawItem.visible || rawItem.kind !== "surface") continue;
        const item = ensureItemCalculusDefaults3D(rawItem);
        if (!item.diff?.enabled || !item.diff.detectCriticalPoints) continue;
        const spec = buildSurfacePosFn(
          item,
          compiled3d.surfaceEvals,
          compiled3d.paramSurfEvals,
          coordSystem3d,
        );
        if (!spec?.explicitCartesianFn) continue;
        const cps = detectCriticalPoints3D(
          spec.explicitCartesianFn,
          effectiveBounds3d.xMin,
          effectiveBounds3d.xMax,
          effectiveBounds3d.yMin,
          effectiveBounds3d.yMax,
          item.diff.criticalGridSize,
        );
        next.set(item.id, cps);
      }
      prevCriticalMetaRef.current = {
        configKey: criticalConfigKey3d,
        domainKey: criticalDomainKey3d,
        surfaceEvals: compiled3d.surfaceEvals,
        hasRun: true,
      };
      setCriticalPoints3d(next);
      setHoveredCriticalPoint3d((cur) => {
        if (!cur) return null;
        const list = next.get(cur.itemId);
        return list?.some((p) => p.id === cur.cpId) ? cur : null;
      });
    };

    if (domainOnlyChange) {
      const timer = window.setTimeout(runDetection, 180);
      return () => window.clearTimeout(timer);
    }
    runDetection();
  }, [
    workspaceTab,
    coordSystem3d,
    criticalConfigKey3d,
    criticalDomainKey3d,
    effectiveBounds3d.xMin,
    effectiveBounds3d.xMax,
    effectiveBounds3d.yMin,
    effectiveBounds3d.yMax,
    plot3dItems,
    compiled3d.surfaceEvals,
    compiled3d.paramSurfEvals,
  ]);

  // 3D Per-object Calculus results & compiled helper caches (memoized separately from camera)
  const calc3d = useMemo<{
    results: PerItemCalculusResults3D;
    curlFields: Map<string, { samples: CurlFieldSample3D[]; maxMag: number }>;
    divVolumes: Map<string, DivergenceVolumeData3D>;
    curvePosFns: Map<string, (t: number) => Vec3>;
    surfaceLineParamFns: Map<
      string,
      { fx: (t: number) => number; fy: (t: number) => number }
    >;
    vfLineParamFns: Map<
      string,
      {
        fx: (t: number) => number;
        fy: (t: number) => number;
        fz: (t: number) => number;
      }
    >;
    fluxSurfaces: Map<
      string,
      {
        posFn: (u: number, v: number) => Vec3;
        uMin: number;
        uMax: number;
        vMin: number;
        vMax: number;
        renderPatchMesh: boolean;
      }
    >;
  }>(() => {
    const results: PerItemCalculusResults3D = {
      diffPoints: new Map(),
      gradientFieldMax: new Map(),
      criticalPoints: new Map(),
      surfaceLineInt: new Map(),
      surfaceDoubleInt: new Map(),
      surfaceScalarInt: new Map(),
      paramVolumeInt: new Map(),
      curveDiffPoints: new Map(),
      curveIntegrals: new Map(),
      vfDiffPoints: new Map(),
      vfLineInt: new Map(),
      vfFluxInt: new Map(),
      vfVolumeInt: new Map(),
      vfDivMaxAbs: new Map(),
      vfCurlMax: new Map(),
    };
    const curlFields = new Map<
      string,
      { samples: CurlFieldSample3D[]; maxMag: number }
    >();
    const divVolumes = new Map<string, DivergenceVolumeData3D>();
    const curvePosFns = new Map<string, (t: number) => Vec3>();
    const surfaceLineParamFns = new Map<
      string,
      { fx: (t: number) => number; fy: (t: number) => number }
    >();
    const vfLineParamFns = new Map<
      string,
      {
        fx: (t: number) => number;
        fy: (t: number) => number;
        fz: (t: number) => number;
      }
    >();
    const fluxSurfaces = new Map<
      string,
      {
        posFn: (u: number, v: number) => Vec3;
        uMin: number;
        uMax: number;
        vMin: number;
        vMax: number;
        renderPatchMesh: boolean;
      }
    >();

    if (workspaceTab !== "3d") {
      return {
        results,
        curlFields,
        divVolumes,
        curvePosFns,
        surfaceLineParamFns,
        vfLineParamFns,
        fluxSurfaces,
      };
    }

    const scopeForScalar = (expr: string) =>
      Object.fromEntries(
        extractParametersFromExpression(expr, "scalar3d").map((n) => [
          n,
          params.values[n] ?? DEFAULT_PARAM_CONFIG.value,
        ]),
      );
    const scopeForCurve = (expr: string) =>
      Object.fromEntries(
        extractParametersFromExpression(expr, "parametric3d_curve").map((n) => [
          n,
          params.values[n] ?? DEFAULT_PARAM_CONFIG.value,
        ]),
      );
    const compileIntegrand = (expr: string) =>
      compileScalarField3D(expr, scopeForScalar(expr));

    const allSurfs = plot3dItems.filter(
      (it): it is ExplicitSurface3DItem | ParametricSurface3DItem =>
        it.kind === "surface" || it.kind === "parametricSurface",
    );

    for (const rawItem of plot3dItems) {
      if (!rawItem.visible) continue;
      if (rawItem.kind === "surface") {
        const item = ensureItemCalculusDefaults3D(rawItem);
        const spec = buildSurfacePosFn(
          item,
          compiled3d.surfaceEvals,
          compiled3d.paramSurfEvals,
          coordSystem3d,
        );
        if (!spec) continue;
        const diff = item.diff;
        if (diff?.enabled) {
          for (const pt of diff.points) {
            results.diffPoints.set(
              `${item.id}:${pt.id}`,
              evaluateSurfaceDiffPoint(pt, spec),
            );
          }
        }

        const integ = item.integration;
        if (integ?.lineIntegral.enabled) {
          const li = integ.lineIntegral;
          const ic = compileIntegrand(li.integrandExpr);
          if (!ic.fn) {
            results.surfaceLineInt.set(item.id, {
              valid: false,
              value: null,
              errorEstimate: null,
              samples: 0,
              warning: ic.error ?? "Invalid integrand",
            });
          } else {
            let fx: ((t: number) => number) | undefined;
            let fy: ((t: number) => number) | undefined;
            if (li.mode === "parametric") {
              const cx = compileParametricCurveComponent(
                li.xExpr,
                scopeForCurve(li.xExpr),
              );
              const cy = compileParametricCurveComponent(
                li.yExpr,
                scopeForCurve(li.yExpr),
              );
              if (cx.fn && cy.fn) {
                fx = cx.fn;
                fy = cy.fn;
                surfaceLineParamFns.set(item.id, { fx, fy });
              }
            }
            if (li.mode === "polyline" || (fx && fy)) {
              results.surfaceLineInt.set(
                item.id,
                computeSurfaceLineIntegral3D(
                  ic.fn,
                  spec.explicitCartesianFn ?? null,
                  {
                    mode: li.mode,
                    vertices: li.vertices,
                    fx,
                    fy,
                    tMin: li.tMin,
                    tMax: li.tMax,
                    boundA: li.boundA,
                    boundB: li.boundB,
                    tolerance: li.tolerance,
                  },
                ),
              );
            }
          }
        }
        if (integ?.doubleIntegral.enabled && spec.explicitCartesianFn) {
          const di = integ.doubleIntegral;
          const ic = compileIntegrand(di.integrandExpr);
          if (!ic.fn) {
            results.surfaceDoubleInt.set(item.id, {
              valid: false,
              value: null,
              errorEstimate: null,
              samples: 0,
              warning: ic.error ?? "Invalid integrand",
            });
          } else {
            results.surfaceDoubleInt.set(
              item.id,
              computeDoubleIntegral3D(spec.explicitCartesianFn, ic.fn, {
                domainMode: di.domainMode,
                xMin: di.xMin,
                xMax: di.xMax,
                yMin: di.yMin,
                yMax: di.yMax,
                polygon: di.polygon,
                paramUMin: di.paramUMin,
                paramUMax: di.paramUMax,
                paramYMinFn: compileBound1D(
                  di.paramYMinExpr,
                  "x",
                  params.values,
                ),
                paramYMaxFn: compileBound1D(
                  di.paramYMaxExpr,
                  "x",
                  params.values,
                ),
                tolerance: di.tolerance,
              }),
            );
          }
        }
        if (integ?.surfaceIntegral.enabled) {
          const si = integ.surfaceIntegral;
          const ic = compileIntegrand(si.integrandExpr);
          if (!ic.fn) {
            results.surfaceScalarInt.set(item.id, {
              valid: false,
              value: null,
              errorEstimate: null,
              samples: 0,
              warning: ic.error ?? "Invalid integrand",
            });
          } else {
            results.surfaceScalarInt.set(
              item.id,
              computeSurfaceIntegralDomain3D(spec.posFn, ic.fn, {
                domainMode: si.domainMode,
                uMin: si.uMin,
                uMax: si.uMax,
                vMin: si.vMin,
                vMax: si.vMax,
                polygon: si.polygon,
                paramUMin: si.paramUMin,
                paramUMax: si.paramUMax,
                paramVMinFn: compileBound1D(
                  si.paramVMinExpr,
                  "u",
                  params.values,
                ),
                paramVMaxFn: compileBound1D(
                  si.paramVMaxExpr,
                  "u",
                  params.values,
                ),
                tolerance: si.tolerance,
              }),
            );
          }
        }
      } else if (rawItem.kind === "parametricSurface") {
        const item = ensureItemCalculusDefaults3D(rawItem);
        const spec = buildSurfacePosFn(
          item,
          compiled3d.surfaceEvals,
          compiled3d.paramSurfEvals,
          coordSystem3d,
        );
        if (!spec) continue;
        const diff = item.diff;
        if (diff?.enabled) {
          for (const pt of diff.points) {
            results.diffPoints.set(
              `${item.id}:${pt.id}`,
              evaluateSurfaceDiffPoint(pt, spec),
            );
          }
        }
        const integ = item.integration;
        if (integ?.surfaceIntegral.enabled) {
          const si = integ.surfaceIntegral;
          const ic = compileIntegrand(si.integrandExpr);
          if (!ic.fn) {
            results.surfaceScalarInt.set(item.id, {
              valid: false,
              value: null,
              errorEstimate: null,
              samples: 0,
              warning: ic.error ?? "Invalid integrand",
            });
          } else {
            results.surfaceScalarInt.set(
              item.id,
              computeSurfaceIntegralDomain3D(spec.posFn, ic.fn, {
                domainMode: si.domainMode,
                uMin: si.uMin,
                uMax: si.uMax,
                vMin: si.vMin,
                vMax: si.vMax,
                polygon: si.polygon,
                paramUMin: si.paramUMin,
                paramUMax: si.paramUMax,
                paramVMinFn: compileBound1D(
                  si.paramVMinExpr,
                  "u",
                  params.values,
                ),
                paramVMaxFn: compileBound1D(
                  si.paramVMaxExpr,
                  "u",
                  params.values,
                ),
                tolerance: si.tolerance,
              }),
            );
          }
        }
        if (integ?.volumeIntegral.enabled) {
          const vi = integ.volumeIntegral;
          const ic = compileIntegrand(vi.integrandExpr);
          if (!ic.fn) {
            results.paramVolumeInt.set(item.id, {
              valid: false,
              value: null,
              errorEstimate: null,
              samples: 0,
              warning: ic.error ?? "Invalid integrand",
            });
          } else {
            results.paramVolumeInt.set(
              item.id,
              computeVolumeIntegral3D(ic.fn, {
                domainMode: vi.domainMode,
                xMin: vi.xMin,
                xMax: vi.xMax,
                yMin: vi.yMin,
                yMax: vi.yMax,
                zMin: vi.zMin,
                zMax: vi.zMax,
                paramShape: vi.paramShape,
                paramRadius: vi.paramRadius,
                paramZMin: vi.paramZMin,
                paramZMax: vi.paramZMax,
                tolerance: vi.tolerance,
              }),
            );
          }
        }
      } else if (rawItem.kind === "curve") {
        const item = ensureItemCalculusDefaults3D(rawItem);
        const ev = compiled3d.curveEvals.get(item.id);
        if (!ev) continue;
        const posFn = (t: number): Vec3 =>
          fromNativeCoords3D(ev.f1(t), ev.f2(t), ev.f3(t), coordSystem3d);
        curvePosFns.set(item.id, posFn);
        const tSpan = Math.max(1e-3, item.tMax - item.tMin);
        if (item.diff?.enabled) {
          for (const pt of item.diff.points) {
            results.curveDiffPoints.set(
              `${item.id}:${pt.id}`,
              evaluateCurveDiffPoint3D(pt, posFn, tSpan),
            );
          }
        }
        if (item.integration?.enabled) {
          results.curveIntegrals.set(
            item.id,
            computeCurveIntegrals3D(
              posFn,
              item.integration.tA,
              item.integration.tB,
              item.integration.tolerance,
            ),
          );
        }
      } else if (rawItem.kind === "quiver") {
        const item = ensureItemCalculusDefaults3D(rawItem);
        const vf = compiled3d.fieldEvals.get(item.id);
        if (!vf) continue;
        const diff = item.diff;
        if (diff?.enabled) {
          for (const pt of diff.points) {
            results.vfDiffPoints.set(
              `${item.id}:${pt.id}`,
              evaluateVectorFieldDiffPoint3D(pt, vf.p, vf.q, vf.r),
            );
          }
          if (diff.showCurlField) {
            const cf = sampleCurlField3D(
              vf.p,
              vf.q,
              vf.r,
              effectiveBounds3d,
              diff.curlDensity,
            );
            curlFields.set(item.id, cf);
            results.vfCurlMax.set(item.id, cf.maxMag);
          }
          if (diff.showDivergenceHeatmap) {
            const dv = sampleDivergenceVolume3D(
              vf.p,
              vf.q,
              vf.r,
              effectiveBounds3d,
              diff.divSliceX,
              diff.divSliceY,
              diff.divSliceZ,
              diff.divResolution,
            );
            divVolumes.set(item.id, dv);
            results.vfDivMaxAbs.set(item.id, dv.maxAbsDiv);
          }
        }
        const integ = item.integration;
        if (integ?.lineIntegral.enabled) {
          const li = integ.lineIntegral;
          let fx: ((t: number) => number) | undefined;
          let fy: ((t: number) => number) | undefined;
          let fz: ((t: number) => number) | undefined;
          if (li.mode === "parametric") {
            const cx = compileParametricCurveComponent(
              li.xExpr,
              scopeForCurve(li.xExpr),
            );
            const cy = compileParametricCurveComponent(
              li.yExpr,
              scopeForCurve(li.yExpr),
            );
            const cz = compileParametricCurveComponent(
              li.zExpr,
              scopeForCurve(li.zExpr),
            );
            if (cx.fn && cy.fn && cz.fn) {
              fx = cx.fn;
              fy = cy.fn;
              fz = cz.fn;
              vfLineParamFns.set(item.id, { fx, fy, fz });
            }
          }
          if (li.mode === "polyline" || (fx && fy && fz)) {
            results.vfLineInt.set(
              item.id,
              computeVectorLineIntegral3D(vf.p, vf.q, vf.r, {
                mode: li.mode,
                vertices: li.vertices,
                fx,
                fy,
                fz,
                tMin: li.tMin,
                tMax: li.tMax,
                boundA: li.boundA,
                boundB: li.boundB,
                tolerance: li.tolerance,
              }),
            );
          }
        }
        if (integ?.fluxIntegral.enabled) {
          const fl = integ.fluxIntegral;
          let surfSpec: {
            posFn: (u: number, v: number) => Vec3;
            uMin: number;
            uMax: number;
            vMin: number;
            vMax: number;
            renderPatchMesh: boolean;
          } | null = null;
          if (fl.surfaceSource === "linked" && allSurfs.length > 0) {
            const linked =
              allSurfs.find((s) => s.id === fl.linkedSurfaceId) ?? allSurfs[0];
            const bs = buildSurfacePosFn(
              linked,
              compiled3d.surfaceEvals,
              compiled3d.paramSurfEvals,
              coordSystem3d,
            );
            if (bs) {
              surfSpec = {
                posFn: bs.posFn,
                uMin: linked.uMin,
                uMax: linked.uMax,
                vMin: linked.vMin,
                vMax: linked.vMax,
                renderPatchMesh: false,
              };
            }
          } else {
            const cx = compileParametricSurfaceComponent(
              fl.xExpr,
              params.values,
            );
            const cy = compileParametricSurfaceComponent(
              fl.yExpr,
              params.values,
            );
            const cz = compileParametricSurfaceComponent(
              fl.zExpr,
              params.values,
            );
            if (cx.fn && cy.fn && cz.fn) {
              const f1 = cx.fn;
              const f2 = cy.fn;
              const f3 = cz.fn;
              surfSpec = {
                posFn: (u, v) => ({ x: f1(u, v), y: f2(u, v), z: f3(u, v) }),
                uMin: fl.uMin,
                uMax: fl.uMax,
                vMin: fl.vMin,
                vMax: fl.vMax,
                renderPatchMesh: true,
              };
            }
          }
          if (surfSpec) {
            fluxSurfaces.set(item.id, surfSpec);
            const fluxRes =
              fl.tolerance === "fast" ? 18 : fl.tolerance === "high" ? 42 : 28;
            results.vfFluxInt.set(
              item.id,
              computeSurfaceFlux3D(
                surfSpec.posFn,
                vf.p,
                vf.q,
                vf.r,
                surfSpec.uMin,
                surfSpec.uMax,
                surfSpec.vMin,
                surfSpec.vMax,
                fluxRes,
                fl.flipOrientation,
              ),
            );
          }
        }
        if (integ?.volumeIntegral.enabled) {
          const vi = integ.volumeIntegral;
          let fn: ((x: number, y: number, z: number) => number) | null = null;
          let err: string | undefined;
          if (vi.quantity === "divergence") {
            fn = (x, y, z) =>
              evaluateDivergence3D(vf.p, vf.q, vf.r, x, y, z).value ?? 0;
          } else if (vi.quantity === "magnitude") {
            fn = (x, y, z) =>
              Math.hypot(vf.p(x, y, z), vf.q(x, y, z), vf.r(x, y, z));
          } else {
            const ic = compileIntegrand(vi.integrandExpr);
            fn = ic.fn;
            err = ic.error ?? "Invalid integrand";
          }
          if (!fn) {
            results.vfVolumeInt.set(item.id, {
              valid: false,
              value: null,
              errorEstimate: null,
              samples: 0,
              warning: err ?? "Invalid integrand",
            });
          } else {
            results.vfVolumeInt.set(
              item.id,
              computeVolumeIntegral3D(fn, {
                domainMode: vi.domainMode,
                xMin: vi.xMin,
                xMax: vi.xMax,
                yMin: vi.yMin,
                yMax: vi.yMax,
                zMin: vi.zMin,
                zMax: vi.zMax,
                paramShape: vi.paramShape,
                paramRadius: vi.paramRadius,
                paramZMin: vi.paramZMin,
                paramZMax: vi.paramZMax,
                tolerance: vi.tolerance,
              }),
            );
          }
        }
      }
    }

    return {
      results,
      curlFields,
      divVolumes,
      curvePosFns,
      surfaceLineParamFns,
      vfLineParamFns,
      fluxSurfaces,
    };
  }, [
    workspaceTab,
    plot3dItems,
    compiled3d,
    coordSystem3d,
    effectiveBounds3d,
    params.values,
  ]);

  const calc3dResultsWithGradient = useMemo<PerItemCalculusResults3D>(
    () => ({
      ...calc3d.results,
      gradientFieldMax: gradientFields3d.maxMap,
      criticalPoints: criticalPoints3d,
    }),
    [calc3d.results, gradientFields3d.maxMap, criticalPoints3d],
  );

  // Cached 3D dynamical ODE equilibria (independent of IC drags)
  const ode3dEqCacheRef = useRef<
    Map<string, { key: string; list: EquilibriumAnalysis3D[] }>
  >(new Map());
  const ode3dEquilibria = useMemo<Map<string, EquilibriumAnalysis3D[]>>(() => {
    const out = new Map<string, EquilibriumAnalysis3D[]>();
    if (workspaceTab !== "3d") return out;
    const b = effectiveBounds3d;
    const r = (v: number) => Math.round(v * 1000) / 1000;
    const bKey = `${r(b.xMin)},${r(b.xMax)},${r(b.yMin)},${r(b.yMax)},${r(b.zMin)},${r(b.zMax)}`;
    const pKey = JSON.stringify(params.values);
    for (const item of plot3dItems) {
      if (
        item.kind !== "quiver" ||
        !item.visible ||
        !item.dynamicalSystem?.enabled
      ) {
        continue;
      }
      const ds = item.dynamicalSystem;
      if (!ds.showEquilibria) {
        out.set(item.id, []);
        continue;
      }
      const ev = compiled3d.fieldEvals.get(item.id);
      if (!ev) continue;
      const key = `${item.pExpr}|${item.qExpr}|${item.rExpr}|${pKey}|${bKey}|${ds.equilibriumGridDensity}`;
      const cached = ode3dEqCacheRef.current.get(item.id);
      if (cached && cached.key === key) {
        out.set(item.id, cached.list);
        continue;
      }
      const list = findEquilibria3D(
        ev.p,
        ev.q,
        ev.r,
        b,
        ds.equilibriumGridDensity,
      );
      ode3dEqCacheRef.current.set(item.id, { key, list });
      out.set(item.id, list);
    }
    return out;
  }, [workspaceTab, plot3dItems, compiled3d, effectiveBounds3d, params.values]);

  // Cached 3D nullsurface translucent meshes (independent of IC drags)
  const ode3dNullCacheRef = useRef<
    Map<string, { key: string; mesh: Float32Array }>
  >(new Map());
  const ode3dNullsurfaces = useMemo<Map<string, Float32Array[]>>(() => {
    const out = new Map<string, Float32Array[]>();
    if (workspaceTab !== "3d") return out;
    const b = effectiveBounds3d;
    const r = (v: number) => Math.round(v * 1000) / 1000;
    const bKey = `${r(b.xMin)},${r(b.xMax)},${r(b.yMin)},${r(b.yMax)},${r(b.zMin)},${r(b.zMax)}`;
    const pKey = JSON.stringify(params.values);
    for (const item of plot3dItems) {
      if (
        item.kind !== "quiver" ||
        !item.visible ||
        !item.dynamicalSystem?.enabled
      ) {
        continue;
      }
      const ds = item.dynamicalSystem;
      const ev = compiled3d.fieldEvals.get(item.id);
      if (!ev) continue;
      const parts: Float32Array[] = [];
      const comps: Array<{
        flag: boolean;
        tag: "x" | "y" | "z";
        expr: string;
        fn: (x: number, y: number, z: number) => number;
        color: string;
      }> = [
        {
          flag: ds.showNullsurfaceX,
          tag: "x",
          expr: item.pExpr,
          fn: ev.p,
          color: ds.nullsurfaceXColor,
        },
        {
          flag: ds.showNullsurfaceY,
          tag: "y",
          expr: item.qExpr,
          fn: ev.q,
          color: ds.nullsurfaceYColor,
        },
        {
          flag: ds.showNullsurfaceZ,
          tag: "z",
          expr: item.rExpr,
          fn: ev.r,
          color: ds.nullsurfaceZColor,
        },
      ];
      for (const comp of comps) {
        if (!comp.flag) continue;
        const cKey = `${item.id}:${comp.tag}`;
        const key = `${comp.expr}|${pKey}|${bKey}|${ds.nullsurfaceResolution}|${comp.color}|${ds.nullsurfaceOpacity}`;
        const cached = ode3dNullCacheRef.current.get(cKey);
        if (cached && cached.key === key) {
          if (cached.mesh.length > 0) parts.push(cached.mesh);
          continue;
        }
        const mesh = extractNullsurfaceMesh3D(
          comp.fn,
          b,
          ds.nullsurfaceResolution,
          comp.color,
          ds.nullsurfaceOpacity,
        );
        ode3dNullCacheRef.current.set(cKey, { key, mesh });
        if (mesh.length > 0) parts.push(mesh);
      }
      if (parts.length > 0) out.set(item.id, parts);
    }
    return out;
  }, [workspaceTab, plot3dItems, compiled3d, effectiveBounds3d, params.values]);

  // Live 3D ODE trajectories & flow arrows for each visible initial condition
  const ode3dTrajectories = useMemo<
    Map<string, { result: Ode3DIntegrationResult; arrows: Ode3DFlowArrow[] }>
  >(() => {
    const out = new Map<
      string,
      { result: Ode3DIntegrationResult; arrows: Ode3DFlowArrow[] }
    >();
    if (workspaceTab !== "3d") return out;
    for (const item of plot3dItems) {
      if (
        item.kind !== "quiver" ||
        !item.visible ||
        !item.dynamicalSystem?.enabled
      ) {
        continue;
      }
      const ds = item.dynamicalSystem;
      if (!ds.showTrajectories) continue;
      const ev = compiled3d.fieldEvals.get(item.id);
      if (!ev) continue;
      for (const ic of ds.initialConditions) {
        if (!ic.visible) continue;
        const result = integrateDynamicSystem3D(
          ev.p,
          ev.q,
          ev.r,
          ic.x,
          ic.y,
          ic.z,
          ds.solver,
          effectiveBounds3d,
          ic.direction,
        );
        const arrows = ds.showTrajectoryArrows
          ? computeOde3DFlowArrows(result.points, effectiveBounds3d, 6)
          : [];
        out.set(`${item.id}:${ic.id}`, { result, arrows });
      }
    }
    return out;
  }, [workspaceTab, plot3dItems, compiled3d, effectiveBounds3d, params.values]);

  // Derived Poincaré section crossings per 3D vector field
  const ode3dPoincareCrossings = useMemo<
    Map<string, PoincareCrossing3D[]>
  >(() => {
    const out = new Map<string, PoincareCrossing3D[]>();
    if (workspaceTab !== "3d") return out;
    for (const item of plot3dItems) {
      if (
        item.kind !== "quiver" ||
        !item.visible ||
        !item.dynamicalSystem?.enabled
      )
        continue;
      const ds = item.dynamicalSystem;
      const poincare = ds.poincare;
      if (!poincare?.enabled) continue;
      const basis = buildPoincareBasis(poincare);
      const list: PoincareCrossing3D[] = [];
      for (const ic of ds.initialConditions) {
        if (!ic.visible) continue;
        const entry = ode3dTrajectories.get(`${item.id}:${ic.id}`);
        if (!entry) continue;
        list.push(
          ...extractPoincareCrossingsFromPoints(
            entry.result.points,
            basis,
            poincare.direction,
            poincare.maxCrossings,
            { id: ic.id, label: ic.label, color: ic.color },
          ),
        );
      }
      out.set(item.id, list);
    }
    return out;
  }, [workspaceTab, plot3dItems, ode3dTrajectories]);

  // Local stretching rates along visible trajectories when trajectory coloring is enabled
  const ode3dStretchingRates = useMemo<Map<string, Float32Array>>(() => {
    const out = new Map<string, Float32Array>();
    if (workspaceTab !== "3d") return out;
    for (const item of plot3dItems) {
      if (
        item.kind !== "quiver" ||
        !item.visible ||
        !item.dynamicalSystem?.enabled ||
        !item.dynamicalSystem.lyapunov?.colorTrajectoriesByStretching
      ) {
        continue;
      }
      const ev = compiled3d.fieldEvals.get(item.id);
      if (!ev) continue;
      for (const ic of item.dynamicalSystem.initialConditions) {
        if (!ic.visible) continue;
        const entry = ode3dTrajectories.get(`${item.id}:${ic.id}`);
        if (!entry) continue;
        out.set(
          `${item.id}:${ic.id}`,
          computeLocalStretchingRates(ev.p, ev.q, ev.r, entry.result.points),
        );
      }
    }
    return out;
  }, [workspaceTab, plot3dItems, compiled3d, ode3dTrajectories]);

  // Invariant manifolds computed on demand for the currently selected equilibrium
  const ode3dSelectedManifolds =
    useMemo<InvariantManifolds3DResult | null>(() => {
      if (workspaceTab !== "3d" || !selectedEquilibrium3d) return null;
      const item = plot3dItems.find(
        (it) => it.id === selectedEquilibrium3d.itemId,
      );
      if (
        !item ||
        item.kind !== "quiver" ||
        !item.visible ||
        !item.dynamicalSystem?.enabled
      ) {
        return null;
      }
      const manifoldsCfg =
        item.dynamicalSystem.manifolds ?? makeDefaultManifolds3D();
      if (!manifoldsCfg.enabled) return null;
      const eqList = ode3dEquilibria.get(item.id) ?? [];
      const eq = eqList[selectedEquilibrium3d.eqIndex];
      if (!eq) return null;
      const ev = compiled3d.fieldEvals.get(item.id);
      if (!ev) return null;
      return computeInvariantManifolds3D(
        ev.p,
        ev.q,
        ev.r,
        eq,
        effectiveBounds3d,
        manifoldsCfg,
        item.dynamicalSystem.solver,
      );
    }, [
      workspaceTab,
      plot3dItems,
      selectedEquilibrium3d,
      ode3dEquilibria,
      compiled3d,
      effectiveBounds3d,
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
    colormapLegends: ColormapLegendEntry[];
  } | null>(() => {
    if (!is3DViewport) return null;

    const opaqueParts: Float32Array[] = [];
    const transParts: Float32Array[] = [];
    const gridLineParts: Float32Array[] = [];
    const axisLineParts: Float32Array[] = [];
    const lineParts: Float32Array[] = [];
    const contourParts: Float32Array[] = [];
    const surfOverlayTriParts: Float32Array[] = [];
    const surfOverlayLineParts: Float32Array[] = [];
    const surfOverlayAccentParts: Float32Array[] = [];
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
    const colormapLegends: ColormapLegendEntry[] = [];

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
      activeAxisScaling3d,
    );
    const axisLabelCount = axes.labels.length;
    if (axes.gridLines.length > 0) gridLineParts.push(axes.gridLines);
    if (axes.frameLines.length > 0) lineParts.push(axes.frameLines);
    if (axes.axisLines.length > 0) axisLineParts.push(axes.axisLines);
    screenLabels.push(...axes.labels);

    const pushSeg = (
      a: Vec3,
      b: Vec3,
      col: [number, number, number, number],
    ) => {
      lineParts.push(
        new Float32Array([
          a.x,
          a.y,
          a.z,
          col[0],
          col[1],
          col[2],
          col[3],
          b.x,
          b.y,
          b.z,
          col[0],
          col[1],
          col[2],
          col[3],
        ]),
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
      const upRef =
        Math.abs(dir.z) < 0.85 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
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
      if (complexMode === "numbers") {
        const zBase = Math.max(
          effectiveBounds.zMin,
          Math.min(effectiveBounds.zMax, 0),
        );
        const overlay3d = buildComplexNumbers3DBaseGeometry({
          resolvedNumbers: resolvedComplexList,
          resolvedMap: resolvedComplexMap,
          selectedId: selectedComplexNumberId,
          opConfig: complexOpConfig,
          opEval: complexOpEval,
          guides: complexNumbersGuides,
          bounds: effectiveBounds,
          zBase,
          palette,
        });
        for (const seg of overlay3d.lineSegments) {
          pushSeg(seg.a, seg.b, seg.color);
        }
        for (const seg of overlay3d.accentSegments) {
          contourParts.push(
            new Float32Array([
              seg.a.x,
              seg.a.y,
              seg.a.z,
              seg.color[0],
              seg.color[1],
              seg.color[2],
              seg.color[3],
              seg.b.x,
              seg.b.y,
              seg.b.z,
              seg.color[0],
              seg.color[1],
              seg.color[2],
              seg.color[3],
            ]),
          );
        }
        for (const m of overlay3d.markers) {
          screenMarkers.push(m);
        }
        for (const lbl of overlay3d.labels) {
          screenLabels.push(lbl);
        }
      } else if (complexMode === "fractal") {
        if (activeCompiledFractal?.ok) {
          const fullFractalRes = clampPowerOf2Resolution3D(
            Math.min(128, complex3dConfig.resolution),
            effectiveBounds,
          );
          const clampedFractalRes = isInteracting3d
            ? Math.min(32, fullFractalRes)
            : fullFractalRes;
          const built = buildComplexFractal3DSurfaceGeometry(
            activeCompiledFractal,
            complexFractalConfig,
            { ...complex3dConfig, resolution: clampedFractalRes },
            effectiveBounds,
            octantEye,
            {
              strictClipZ: true,
              gpuShaded: complex3dConfig.renderStyle !== "wireframe",
              skipPickable: isInteracting3d,
            },
          );
          if (built.opaque.length > 0) opaqueParts.push(built.opaque);
          if (built.translucent.length > 0) {
            transParts.push(built.translucent);
            sawTranslucent = true;
            if (complex3dConfig.renderStyle !== "wireframe")
              allTranslucentWireframe = false;
          }
          if (built.lines.length > 0) lineParts.push(built.lines);
          if (built.contourLines.length > 0)
            contourParts.push(built.contourLines);
          pickableSurfaces.push(built.pickable);
          if (complex3dConfig.renderStyle === "wireframe")
            wireframeWeight = 0.85;
          const basePayload = buildFractalScenePayload(
            compiledFractal,
            complexFractalConfig,
            complexRenderConfig,
            activeCompiledFractal,
          );
          if (basePayload) {
            complexSurfacePayload = {
              ...basePayload,
              opacity:
                complex3dConfig.renderStyle === "wireframe"
                  ? Math.min(0.28, complex3dConfig.opacity * 0.3)
                  : complex3dConfig.opacity,
              clampCeiling: complex3dConfig.clampMax,
            };
          }
          const isEscape = complexFractalConfig.method === "escapeTime";
          const useRampLegend =
            isEscape || complexFractalConfig.rootColorMode === "rampByRoot";
          legend = {
            label: isEscape
              ? complexFractalConfig.heightMode === "logEscape"
                ? "log(1 + N)"
                : "Smooth N"
              : complexFractalConfig.heightMode === "basin"
                ? "Root basin"
                : "Conv. speed",
            colormap: useRampLegend ? complexFractalConfig.colorRamp : null,
            reverse: useRampLegend ? complexFractalConfig.reverseRamp : false,
            min: built.scalarMin,
            max: built.scalarMax,
          };

          const zSpan = Math.max(
            0.5,
            effectiveBounds.zMax - effectiveBounds.zMin,
          );
          const zBase = Math.max(
            effectiveBounds.zMin,
            Math.min(effectiveBounds.zMax, 0),
          );
          const lift = Math.max(0.032, zSpan * 0.014);
          const clampToBoxZ = (zVal: number) =>
            Math.max(
              effectiveBounds.zMin,
              Math.min(effectiveBounds.zMax, zVal),
            );
          const inXY = (re: number, im: number) =>
            re >= effectiveBounds.xMin &&
            re <= effectiveBounds.xMax &&
            im >= effectiveBounds.yMin &&
            im <= effectiveBounds.yMax;
          for (const pin of complexPins) {
            if (!inXY(pin.z.re, pin.z.im)) continue;
            const res = evaluateFractalPoint(
              activeCompiledFractal,
              complexFractalConfig,
              pin.z,
            );
            const zSurf = clampToBoxZ(
              evaluateFractal3DHeight(
                res,
                complexFractalConfig,
                complexFractalConfig.heightMode,
                complex3dConfig.heightScale,
                complex3dConfig.clampMax,
              ).height,
            );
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
        }
      } else if (activeCompiledComplex?.evaluator) {
        const cEval = activeCompiledComplex.evaluator;
        const clampedComplexRes = clampPowerOf2Resolution3D(
          complex3dConfig.resolution,
          effectiveBounds,
        );
        const built = buildComplex3DSurfaceGeometry(
          cEval,
          complexRenderConfig,
          { ...complex3dConfig, resolution: clampedComplexRes },
          effectiveBounds,
          octantEye,
          { strictClipZ: true },
        );
        if (built.opaque.length > 0) opaqueParts.push(built.opaque);
        if (built.translucent.length > 0) {
          transParts.push(built.translucent);
          sawTranslucent = true;
          if (complex3dConfig.renderStyle !== "wireframe")
            allTranslucentWireframe = false;
        }
        if (built.lines.length > 0) lineParts.push(built.lines);
        if (built.contourLines.length > 0)
          contourParts.push(built.contourLines);
        pickableSurfaces.push(built.pickable);
        if (complex3dConfig.renderStyle === "wireframe") wireframeWeight = 0.85;
        complexSurfacePayload = {
          exprKey: activeComplexExprKey,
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

        const zSpan = Math.max(
          0.5,
          effectiveBounds.zMax - effectiveBounds.zMin,
        );
        const xySpan = Math.max(
          0.5,
          Math.max(
            effectiveBounds.xMax - effectiveBounds.xMin,
            effectiveBounds.yMax - effectiveBounds.yMin,
          ),
        );
        const zBase = Math.max(
          effectiveBounds.zMin,
          Math.min(effectiveBounds.zMax, 0),
        );
        const lift = Math.max(0.032, zSpan * 0.014);
        const strandOffset = Math.max(0.008, zSpan * 0.003);
        const strictClip = true;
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
        const pushContourSeg = (
          a: Vec3,
          b: Vec3,
          col: [number, number, number, number],
          thick = false,
        ) => {
          contourParts.push(
            new Float32Array([
              a.x,
              a.y,
              a.z,
              col[0],
              col[1],
              col[2],
              col[3],
              b.x,
              b.y,
              b.z,
              col[0],
              col[1],
              col[2],
              col[3],
            ]),
          );
          if (thick) {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const lenXY = Math.hypot(dx, dy);
            const nx = lenXY > 1e-4 ? (-dy / lenXY) * strandOffset : 0;
            const ny =
              lenXY > 1e-4 ? (dx / lenXY) * strandOffset : strandOffset;
            contourParts.push(
              new Float32Array([
                a.x,
                a.y,
                a.z + strandOffset,
                col[0],
                col[1],
                col[2],
                col[3],
                b.x,
                b.y,
                b.z + strandOffset,
                col[0],
                col[1],
                col[2],
                col[3],
                a.x + nx,
                a.y + ny,
                a.z,
                col[0],
                col[1],
                col[2],
                col[3],
                b.x + nx,
                b.y + ny,
                b.z,
                col[0],
                col[1],
                col[2],
                col[3],
                a.x - nx,
                a.y - ny,
                a.z,
                col[0],
                col[1],
                col[2],
                col[3],
                b.x - nx,
                b.y - ny,
                b.z,
                col[0],
                col[1],
                col[2],
                col[3],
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
          const arrowLen = Math.min(
            Math.max(len, xySpan * 0.045),
            xySpan * 0.09,
          );
          const tip = v3Add(origin, v3Scale(dir, arrowLen * 0.5));
          const upRef =
            Math.abs(dir.z) < 0.85
              ? { x: 0, y: 0, z: 1 }
              : { x: 1, y: 0, z: 0 };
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
          const dropCol: [number, number, number, number] = [
            fill[0],
            fill[1],
            fill[2],
            0.55,
          ];
          if (Math.abs(zSurf - zBase) > 1e-3) {
            pushSeg(
              { x: f.z.re, y: f.z.im, z: zBase },
              { x: f.z.re, y: f.z.im, z: zSurf },
              dropCol,
            );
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
          const baseCol: [number, number, number, number] = [
            col[0],
            col[1],
            col[2],
            isSel ? 0.65 : 0.44,
          ];
          const dropCol: [number, number, number, number] = [
            col[0],
            col[1],
            col[2],
            isSel ? 0.46 : 0.28,
          ];
          const surfaceCol: [number, number, number, number] = [
            col[0],
            col[1],
            col[2],
            isSel ? 1 : 0.92,
          ];

          const pushSampledEdge = (
            a: Complex,
            b: Complex,
            addArrow: boolean,
          ) => {
            const len = Math.hypot(b.re - a.re, b.im - a.im);
            const steps = Math.max(
              8,
              Math.min(72, Math.ceil(len / (xySpan / 64))),
            );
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
              const pSurf = {
                x: re,
                y: im,
                z: strictClip ? clampToBoxZ(zVal) : zVal,
              };
              if (
                prevBase &&
                prevSurf &&
                (inXY(prevBase.x, prevBase.y) || inXY(re, im))
              ) {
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
            if (midOrigin && midVec)
              pushContourArrow3d(midOrigin, midVec, surfaceCol);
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
              const pSurf = {
                x: re,
                y: im,
                z: strictClip ? clampToBoxZ(zVal) : zVal,
              };
              if (
                prevBase &&
                prevSurf &&
                (inXY(prevBase.x, prevBase.y) || inXY(re, im))
              ) {
                pushSeg(prevBase, pBase, baseCol);
                pushContourSeg(prevSurf, pSurf, surfaceCol, isSel);
                if (arrowSteps.has(k) && inXY(re, im)) {
                  pushContourArrow3d(
                    prevSurf,
                    {
                      x: pSurf.x - prevSurf.x,
                      y: pSurf.y - prevSurf.y,
                      z: pSurf.z - prevSurf.z,
                    },
                    surfaceCol,
                  );
                }
              }
              if (
                dropSteps.has(k) &&
                k < segs &&
                inXY(re, im) &&
                Math.abs(pSurf.z - zBase) > 1e-3
              ) {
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
              labelAnchor = {
                x: c.center.re,
                y: c.center.im,
                z: czSurf + lift * 2.5,
              };
            }
            const handleRe = c.center.re + c.radius;
            const handleIm = c.center.im;
            if (inXY(handleRe, handleIm)) {
              const hzVal = evalSurfaceZ(handleRe, handleIm) + lift;
              screenMarkers.push({
                world: {
                  x: handleRe,
                  y: handleIm,
                  z: strictClip ? clampToBoxZ(hzVal) : hzVal,
                },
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
                pushSeg(
                  { x: v.re, y: v.im, z: zBase },
                  { x: v.re, y: v.im, z: vzSurf },
                  dropCol,
                );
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
        if (
          contourDraftCircleCenter &&
          inXY(contourDraftCircleCenter.re, contourDraftCircleCenter.im)
        ) {
          const cz =
            evalSurfaceZ(
              contourDraftCircleCenter.re,
              contourDraftCircleCenter.im,
            ) + lift;
          screenMarkers.push({
            world: {
              x: contourDraftCircleCenter.re,
              y: contourDraftCircleCenter.im,
              z: cz,
            },
            radius: 5.5,
            fill: [1, 1, 1, 0.95],
            stroke: [0.26, 0.22, 0.79, 1],
            strokeWidth: 2.0,
            shape: 0,
          });
        }
        if (contourDraftVertices.length > 0) {
          const draftCol: [number, number, number, number] = [
            0.26, 0.22, 0.79, 0.95,
          ];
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
              const pA = {
                x: a.re,
                y: a.im,
                z: evalSurfaceZ(a.re, a.im) + lift,
              };
              const pB = {
                x: v.re,
                y: v.im,
                z: evalSurfaceZ(v.re, v.im) + lift,
              };
              pushContourSeg(pA, pB, draftCol, true);
            }
          }
        }
      }
    } else {
      for (const item of plot3dItems) {
        if (!item.visible) continue;
        if (item.kind === "surface") {
          const ev = compiled3d.surfaceEvals.get(item.id);
          if (!ev) continue;
          const clampedSurfaceRes = clampPowerOf2Resolution3D(
            item.resolution,
            effectiveBounds,
          );
          const built = buildExplicitSurfaceGeometry(
            { ...item, resolution: clampedSurfaceRes },
            ev,
            coordSystem3d,
            effectiveBounds,
            null,
            {
              syncToDomain: coordSystem3d === "cartesian",
              strictClipZ: true,
              eye: octantEye,
            },
          );
          if (built.opaque.length > 0) opaqueParts.push(built.opaque);
          if (built.translucent.length > 0) {
            transParts.push(built.translucent);
            sawTranslucent = true;
            if (item.renderStyle !== "wireframe")
              allTranslucentWireframe = false;
          }
          if (built.lines.length > 0) lineParts.push(built.lines);
          if (built.contourLines.length > 0)
            contourParts.push(built.contourLines);
          pickableSurfaces.push(built.pickable);
          if (item.renderStyle === "wireframe")
            wireframeWeight = Math.max(wireframeWeight, 0.9);
          if (item.renderStyle === "colormap") {
            colormapLegends.push({
              id: item.id,
              name: item.name,
              kind: "surface",
              codomainLabel: "z",
              rampId: item.colormap,
              reverse: Boolean(item.reverseColormap),
              min: built.scalarMin,
              max: built.scalarMax,
            });
          }
          if (
            item.surfaceContours.enabled &&
            item.surfaceContours.useColormap
          ) {
            colormapLegends.push({
              id: `${item.id}-sc`,
              name: item.name,
              kind: "contour",
              codomainLabel: "contours",
              rampId: item.surfaceContours.colormap ?? item.colormap,
              reverse: Boolean(item.surfaceContours.reverseColormap),
              min: built.scalarMin,
              max: built.scalarMax,
            });
          }
          if (
            (item.projectedContours.xy ||
              item.projectedContours.xz ||
              item.projectedContours.yz) &&
            item.projectedContours.useColormap
          ) {
            colormapLegends.push({
              id: `${item.id}-pc`,
              name: item.name,
              kind: "contour",
              codomainLabel: "proj.",
              rampId: item.projectedContours.colormap ?? item.colormap,
              reverse: Boolean(item.projectedContours.reverseColormap),
              min: built.scalarMin,
              max: built.scalarMax,
            });
          }
        } else if (item.kind === "parametricSurface") {
          const ev = compiled3d.paramSurfEvals.get(item.id);
          if (!ev) continue;
          const built = buildParametricSurfaceGeometry(
            item,
            ev.f1,
            ev.f2,
            ev.f3,
            coordSystem3d,
            effectiveBounds,
            null,
            octantEye,
          );
          if (built.opaque.length > 0) opaqueParts.push(built.opaque);
          if (built.translucent.length > 0) {
            transParts.push(built.translucent);
            sawTranslucent = true;
            if (item.renderStyle !== "wireframe")
              allTranslucentWireframe = false;
          }
          if (built.lines.length > 0) lineParts.push(built.lines);
          if (built.contourLines.length > 0)
            contourParts.push(built.contourLines);
          pickableSurfaces.push(built.pickable);
          if (item.renderStyle === "wireframe")
            wireframeWeight = Math.max(wireframeWeight, 0.9);
          if (item.renderStyle === "colormap") {
            colormapLegends.push({
              id: item.id,
              name: item.name,
              kind: "surface",
              codomainLabel: "z",
              rampId: item.colormap,
              reverse: Boolean(item.reverseColormap),
              min: built.scalarMin,
              max: built.scalarMax,
            });
          }
          if (
            item.surfaceContours.enabled &&
            item.surfaceContours.useColormap
          ) {
            colormapLegends.push({
              id: `${item.id}-sc`,
              name: item.name,
              kind: "contour",
              codomainLabel: "contours",
              rampId: item.surfaceContours.colormap ?? item.colormap,
              reverse: Boolean(item.surfaceContours.reverseColormap),
              min: built.scalarMin,
              max: built.scalarMax,
            });
          }
          if (
            (item.projectedContours.xy ||
              item.projectedContours.xz ||
              item.projectedContours.yz) &&
            item.projectedContours.useColormap
          ) {
            colormapLegends.push({
              id: `${item.id}-pc`,
              name: item.name,
              kind: "contour",
              codomainLabel: "proj.",
              rampId: item.projectedContours.colormap ?? item.colormap,
              reverse: Boolean(item.projectedContours.reverseColormap),
              min: built.scalarMin,
              max: built.scalarMax,
            });
          }
        } else if (item.kind === "curve") {
          const ev = compiled3d.curveEvals.get(item.id);
          if (!ev) continue;
          const built = buildParametricCurveGeometry(
            item,
            ev.f1,
            ev.f2,
            ev.f3,
            coordSystem3d,
            effectiveBounds,
          );
          lineParts.push(built.lines);
          pickableCurves.push(built.pickable);
        } else if (item.kind === "quiver") {
          const ev = compiled3d.fieldEvals.get(item.id);
          if (!ev) continue;
          const hideQuiverArrows =
            Boolean(item.dynamicalSystem?.enabled) &&
            !item.dynamicalSystem?.showDirectionField;
          if (!hideQuiverArrows) {
            const built = buildQuiver3DGeometryWithRange(
              item,
              ev.p,
              ev.q,
              ev.r,
              effectiveBounds,
            );
            lineParts.push(built.lines);
            if (item.showDivergenceColors && built.maxAbsDiv > 0) {
              colormapLegends.push({
                id: item.id,
                name: item.name,
                kind: "quiver",
                codomainLabel: "∇·F",
                rampId: "coolwarm",
                min: -built.maxAbsDiv,
                max: built.maxAbsDiv,
              });
            } else if (item.colorByMagnitude && built.maxMag > 0) {
              colormapLegends.push({
                id: item.id,
                name: item.name,
                kind: "quiver",
                codomainLabel: "‖F‖",
                rampId: item.colormap ?? "plasma",
                reverse: Boolean(item.reverseColormap),
                min: 0,
                max: built.maxMag,
              });
            }
          }
        }
      }

      // Per-object Differential, Integral & Vector Calculus Overlays
      const calcLb = new LineBufferBuilder();
      const calcAb = new LineBufferBuilder();
      const calcSmb = new SurfaceMeshBuilder();
      const surfOverlayLb = new LineBufferBuilder();
      const surfOverlayAb = new LineBufferBuilder();
      const surfOverlaySmb = new SurfaceMeshBuilder();
      const collectors: CalculusOverlayCollectors = {
        lb: calcLb,
        ab: calcAb,
        smb: calcSmb,
        surfaceOverlayLb: surfOverlayLb,
        surfaceOverlayAb: surfOverlayAb,
        surfaceOverlaySmb: surfOverlaySmb,
        screenMarkers,
        screenLabels,
        labelText: palette.labelText,
        labelBg: palette.labelBg,
      };

      for (const rawItem of plot3dItems) {
        if (!rawItem.visible) continue;
        if (rawItem.kind === "surface") {
          const item = ensureItemCalculusDefaults3D(rawItem);
          const spec = buildSurfacePosFn(
            item,
            compiled3d.surfaceEvals,
            compiled3d.paramSurfEvals,
            coordSystem3d,
          );
          if (item.diff?.enabled) {
            for (const pt of item.diff.points) {
              const res = calc3d.results.diffPoints.get(`${item.id}:${pt.id}`);
              if (res) {
                renderSurfaceDiffPointOverlay(
                  collectors,
                  item,
                  pt,
                  res,
                  selectedHandle3d,
                );
              }
            }
            const gf = gradientFields3d.map.get(item.id);
            if (gf && gf.samples.length > 0) {
              renderGradientFieldOverlay(
                collectors,
                gf.samples,
                gf.maxMag,
                gf.scale,
                gf.colorByMagnitude,
                gf.colormap,
                gf.color,
                gf.cellSize,
              );
              if (gf.colorByMagnitude && gf.maxMag > 0) {
                colormapLegends.push({
                  id: `${item.id}-grad`,
                  name: gf.name,
                  kind: "quiver",
                  codomainLabel: gf.codomainLabel,
                  rampId: gf.colormap,
                  min: 0,
                  max: gf.maxMag,
                });
              }
            }
            if (item.diff.detectCriticalPoints) {
              const cps = criticalPoints3d.get(item.id) ?? [];
              renderCriticalPointsOverlay(collectors, cps);
            }
          }
          const surfZ = spec?.explicitCartesianFn ?? null;
          const integ = item.integration;
          if (integ?.lineIntegral.enabled) {
            const pf = calc3d.surfaceLineParamFns.get(item.id);
            renderSurfaceLineIntegralOverlay(
              collectors,
              item,
              integ.lineIntegral,
              surfZ,
              pf?.fx ?? null,
              pf?.fy ?? null,
              selectedHandle3d,
            );
          }
          if (integ?.doubleIntegral.enabled && surfZ) {
            const di = integ.doubleIntegral;
            renderPlanarPolygonAndVolumeOverlay(
              collectors,
              item,
              surfZ,
              di.domainMode,
              { xMin: di.xMin, xMax: di.xMax, yMin: di.yMin, yMax: di.yMax },
              di.polygon,
              {
                uMin: di.paramUMin,
                uMax: di.paramUMax,
                yMinFn: compileBound1D(di.paramYMinExpr, "x", params.values),
                yMaxFn: compileBound1D(di.paramYMaxExpr, "x", params.values),
              },
              di.showDomain,
              di.showVolumeUnderSurface,
              selectedHandle3d,
              "surfaceDoublePolyVertex",
              "#06b6d4",
            );
          }
          if (integ?.surfaceIntegral.enabled && surfZ) {
            const si = integ.surfaceIntegral;
            renderPlanarPolygonAndVolumeOverlay(
              collectors,
              item,
              surfZ,
              si.domainMode,
              { xMin: si.uMin, xMax: si.uMax, yMin: si.vMin, yMax: si.vMax },
              si.polygon,
              {
                uMin: si.paramUMin,
                uMax: si.paramUMax,
                yMinFn: compileBound1D(si.paramVMinExpr, "u", params.values),
                yMaxFn: compileBound1D(si.paramVMaxExpr, "u", params.values),
              },
              si.showRegionOverlay,
              false,
              selectedHandle3d,
              "surfaceScalarPolyVertex",
              "#10b981",
            );
          }
        } else if (rawItem.kind === "parametricSurface") {
          const item = ensureItemCalculusDefaults3D(rawItem);
          const spec = buildSurfacePosFn(
            item,
            compiled3d.surfaceEvals,
            compiled3d.paramSurfEvals,
            coordSystem3d,
          );
          if (item.diff?.enabled) {
            for (const pt of item.diff.points) {
              const res = calc3d.results.diffPoints.get(`${item.id}:${pt.id}`);
              if (res) {
                renderSurfaceDiffPointOverlay(
                  collectors,
                  item,
                  pt,
                  res,
                  selectedHandle3d,
                );
              }
            }
          }
          const si = item.integration?.surfaceIntegral;
          if (si?.enabled && si.showRegionOverlay && spec) {
            const regCol: [number, number, number, number] = [
              0.06, 0.72, 0.65, 0.96,
            ];
            const steps = 28;
            for (let i = 0; i < steps; i++) {
              const t0 = i / steps;
              const t1 = (i + 1) / steps;
              const u0 = si.uMin + t0 * (si.uMax - si.uMin);
              const u1 = si.uMin + t1 * (si.uMax - si.uMin);
              const v0 = si.vMin + t0 * (si.vMax - si.vMin);
              const v1 = si.vMin + t1 * (si.vMax - si.vMin);
              calcLb.pushLine(
                spec.posFn(u0, si.vMin),
                spec.posFn(u1, si.vMin),
                regCol,
              );
              calcLb.pushLine(
                spec.posFn(u0, si.vMax),
                spec.posFn(u1, si.vMax),
                regCol,
              );
              calcLb.pushLine(
                spec.posFn(si.uMin, v0),
                spec.posFn(si.uMin, v1),
                regCol,
              );
              calcLb.pushLine(
                spec.posFn(si.uMax, v0),
                spec.posFn(si.uMax, v1),
                regCol,
              );
            }
          }
          const vi = item.integration?.volumeIntegral;
          if (vi?.enabled && vi.showDomain) {
            const borderCol: [number, number, number, number] = [
              0.55, 0.36, 0.96, 0.95,
            ];
            const fillCol: [number, number, number, number] = [
              0.55, 0.36, 0.96, 0.14,
            ];
            if (vi.domainMode === "box") {
              pushBoxOverlay3D(
                calcLb,
                calcSmb,
                vi.xMin,
                vi.xMax,
                vi.yMin,
                vi.yMax,
                vi.zMin,
                vi.zMax,
                borderCol,
                fillCol,
              );
              screenMarkers.push(
                {
                  world: { x: vi.xMin, y: vi.yMin, z: vi.zMin },
                  radius: 5,
                  fill: borderCol,
                  stroke: [1, 1, 1, 0.9],
                  strokeWidth: 1.5,
                  shape: 0,
                },
                {
                  world: { x: vi.xMax, y: vi.yMax, z: vi.zMax },
                  radius: 5,
                  fill: borderCol,
                  stroke: [1, 1, 1, 0.9],
                  strokeWidth: 1.5,
                  shape: 0,
                },
              );
            } else if (vi.paramShape === "cylinder") {
              pushCylinderOverlay3D(
                calcLb,
                calcSmb,
                vi.paramRadius,
                vi.paramZMin,
                vi.paramZMax,
                borderCol,
                fillCol,
              );
            } else {
              pushSphereOverlay3D(
                calcLb,
                calcSmb,
                vi.paramRadius,
                borderCol,
                fillCol,
              );
            }
          }
        } else if (rawItem.kind === "curve") {
          const item = ensureItemCalculusDefaults3D(rawItem);
          const posFn = calc3d.curvePosFns.get(item.id);
          if (posFn) {
            renderCurveCalculusOverlay(
              collectors,
              item,
              posFn,
              calc3d.results.curveDiffPoints,
              selectedHandle3d,
            );
          }
        } else if (rawItem.kind === "quiver") {
          const item = ensureItemCalculusDefaults3D(rawItem);
          const diff = item.diff;
          if (diff?.enabled) {
            const dv = calc3d.divVolumes.get(item.id);
            if (dv && diff.showDivergenceHeatmap) {
              const divRamp = diff.divColormap ?? "coolwarm";
              const divRev = Boolean(diff.divReverseColormap);
              renderDivergenceVolumeOverlay(
                collectors,
                dv,
                diff.showDivSlices,
                diff.showDivPoints,
                diff.divOpacity,
                divRamp,
                divRev,
              );
              if (dv.maxAbsDiv > 0) {
                colormapLegends.push({
                  id: `${item.id}-div-vol`,
                  name: item.name,
                  kind: "quiver",
                  codomainLabel: "∇·F",
                  rampId: divRamp,
                  min: -dv.maxAbsDiv,
                  max: dv.maxAbsDiv,
                  reverse: divRev,
                });
              }
            }
            const cf = calc3d.curlFields.get(item.id);
            if (cf && diff.showCurlField) {
              const curlRev = Boolean(diff.curlReverseColormap);
              renderCurlFieldOverlay(
                collectors,
                cf.samples,
                cf.maxMag,
                diff.curlScale,
                diff.curlColorByMagnitude,
                diff.curlColormap,
                curlRev,
              );
              if (diff.curlColorByMagnitude && cf.maxMag > 0) {
                colormapLegends.push({
                  id: `${item.id}-curl`,
                  name: item.name,
                  kind: "quiver",
                  codomainLabel: "‖∇×F‖",
                  rampId: diff.curlColormap,
                  min: 0,
                  max: cf.maxMag,
                  reverse: curlRev,
                });
              }
            }
            renderVectorFieldDiffPointsOverlay(
              collectors,
              item,
              calc3d.results.vfDiffPoints,
              selectedHandle3d,
            );
          }
          if (item.dynamicalSystem?.enabled) {
            const nullMeshes = ode3dNullsurfaces.get(item.id);
            if (nullMeshes) {
              for (const nm of nullMeshes) {
                if (nm.length > 0) {
                  transParts.push(nm);
                  sawTranslucent = true;
                  allTranslucentWireframe = false;
                }
              }
            }
            const itemDynRes = dynamics3dJobs.resultsByItem.get(item.id);
            renderVectorFieldDynamicalSystemOverlay(
              collectors,
              item,
              effectiveBounds,
              ode3dTrajectories,
              ode3dEquilibria.get(item.id) ?? [],
              selectedHandle3d,
              selectedEquilibrium3d,
              {
                stretchingRates: ode3dStretchingRates,
                manifolds:
                  selectedEquilibrium3d?.itemId === item.id
                    ? ode3dSelectedManifolds
                    : null,
                poincareCrossings: ode3dPoincareCrossings.get(item.id),
                highlightedPoincareWorld:
                  dynamics3dTrayItemId === item.id
                    ? highlightedPoincareWorld3d
                    : null,
                basinSlice: itemDynRes?.basinSlice,
                ftleSlice: itemDynRes?.ftleSlice,
                attractors: itemDynRes?.attractors,
              },
            );
          }
          const integ = item.integration;
          if (integ?.lineIntegral.enabled) {
            const pf = calc3d.vfLineParamFns.get(item.id);
            renderVectorFieldLineIntegralOverlay(
              collectors,
              item,
              integ.lineIntegral,
              pf?.fx ?? null,
              pf?.fy ?? null,
              pf?.fz ?? null,
              selectedHandle3d,
            );
          }
          if (integ?.fluxIntegral.enabled) {
            const fl = integ.fluxIntegral;
            const fs = calc3d.fluxSurfaces.get(item.id);
            if (fs) {
              renderFluxSurfaceOverlay(
                collectors,
                fs.posFn,
                fs.uMin,
                fs.uMax,
                fs.vMin,
                fs.vMax,
                fl.showNormals,
                fl.normalDensity,
                fl.flipOrientation,
                fs.renderPatchMesh,
              );
            }
          }
          if (
            integ?.volumeIntegral.enabled &&
            integ.volumeIntegral.showDomain
          ) {
            const vi = integ.volumeIntegral;
            const borderCol: [number, number, number, number] = [
              0.92, 0.52, 0.14, 0.95,
            ];
            const fillCol: [number, number, number, number] = [
              0.92, 0.52, 0.14, 0.14,
            ];
            if (vi.domainMode === "box") {
              pushBoxOverlay3D(
                calcLb,
                calcSmb,
                vi.xMin,
                vi.xMax,
                vi.yMin,
                vi.yMax,
                vi.zMin,
                vi.zMax,
                borderCol,
                fillCol,
              );
              screenMarkers.push(
                {
                  world: { x: vi.xMin, y: vi.yMin, z: vi.zMin },
                  radius: 5,
                  fill: borderCol,
                  stroke: [1, 1, 1, 0.9],
                  strokeWidth: 1.5,
                  shape: 0,
                },
                {
                  world: { x: vi.xMax, y: vi.yMax, z: vi.zMax },
                  radius: 5,
                  fill: borderCol,
                  stroke: [1, 1, 1, 0.9],
                  strokeWidth: 1.5,
                  shape: 0,
                },
              );
            } else if (vi.paramShape === "cylinder") {
              pushCylinderOverlay3D(
                calcLb,
                calcSmb,
                vi.paramRadius,
                vi.paramZMin,
                vi.paramZMax,
                borderCol,
                fillCol,
              );
            } else {
              pushSphereOverlay3D(
                calcLb,
                calcSmb,
                vi.paramRadius,
                borderCol,
                fillCol,
              );
            }
          }
        }
      }

      if (vector3dItems.length > 0) {
        const vecRes = buildVector3DSceneGeometry({
          vectors: vector3dItems,
          resolved: vector3dSystem,
          bounds: effectiveBounds,
          angleUnit,
          palette,
          lineBuilder: calcLb,
          surfaceBuilder: calcSmb,
          screenMarkers,
          screenLabels,
          selectedHandle: selectedHandle3d,
        });
        if (vecRes.drewTranslucent) {
          sawTranslucent = true;
          allTranslucentWireframe = false;
        }
      }

      if (pde3dItems.length > 0) {
        const pdeLb = new LineBufferBuilder();
        const pdeSmb = new SurfaceMeshBuilder();
        for (const pdeItem of pde3dItems) {
          if (!pdeItem.visible) continue;
          const sol = pdeJobs.solutions.get(pdeItem.id);
          if (!sol) continue;
          const res = buildPdeSceneGeometry({
            item: pdeItem,
            field: sol,
            bounds: effectiveBounds,
            palette,
            lineBuilder: pdeLb,
            surfaceBuilder: pdeSmb,
            screenMarkers,
            screenLabels,
            selectedHandle: selectedHandle3d,
          });
          if (res.drewTranslucent) {
            sawTranslucent = true;
            allTranslucentWireframe = false;
          }
          if (res.legendRange) {
            colormapLegends.push({
              id: pdeItem.id,
              name: pdeItem.name,
              kind: "surface",
              codomainLabel: res.legendRange.variable,
              rampId: pdeItem.visual.colormap,
              reverse: Boolean(pdeItem.visual.reverseColormap),
              min: res.legendRange.min,
              max: res.legendRange.max,
            });
          }
        }
        const pdeLines = pdeLb.toArray();
        if (pdeLines.length > 0) lineParts.push(pdeLines);
        const { opaque: pdeOpaque, translucent: pdeTrans } = pdeSmb.toArrays();
        if (pdeOpaque.length > 0) opaqueParts.push(pdeOpaque);
        if (pdeTrans.length > 0) {
          transParts.push(pdeTrans);
          sawTranslucent = true;
          allTranslucentWireframe = false;
        }
      }

      const calcLines = calcLb.toArray();
      if (calcLines.length > 0) lineParts.push(calcLines);
      const calcAxisLines = calcAb.toArray();
      if (calcAxisLines.length > 0) axisLineParts.push(calcAxisLines);
      const { translucent: calcTrans } = calcSmb.toArrays();
      if (calcTrans.length > 0) {
        transParts.push(calcTrans);
        sawTranslucent = true;
        allTranslucentWireframe = false;
      }
      const surfOverlayLineArr = surfOverlayLb.toArray();
      if (surfOverlayLineArr.length > 0)
        surfOverlayLineParts.push(surfOverlayLineArr);
      const surfOverlayAccentArr = surfOverlayAb.toArray();
      if (surfOverlayAccentArr.length > 0)
        surfOverlayAccentParts.push(surfOverlayAccentArr);
      const { translucent: surfOverlayTriArr } = surfOverlaySmb.toArrays();
      if (surfOverlayTriArr.length > 0)
        surfOverlayTriParts.push(surfOverlayTriArr);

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
    }

    meshRev3dRef.current += 1;
    const rawOpaque = concatFloat32(opaqueParts);
    const rawTrans = concatFloat32(transParts);
    const rawGrid = concatFloat32(gridLineParts);
    const rawLines = concatFloat32(lineParts);
    const rawAxes = concatFloat32(axisLineParts);
    const rawContours = concatFloat32(contourParts);
    const rawSurfTri = concatFloat32(surfOverlayTriParts);
    const rawSurfLine = concatFloat32(surfOverlayLineParts);
    const rawSurfAccent = concatFloat32(surfOverlayAccentParts);

    const isNonlinear3d =
      activeAxisScaling3d !== undefined &&
      isAnyAxisNonlinear3D(activeAxisScaling3d);
    const sceneBounds3d = isNonlinear3d
      ? mathBoundsToDisplayBounds3D(effectiveBounds, activeAxisScaling3d)
      : effectiveBounds;
    const finalOpaque = isNonlinear3d
      ? mapSurfaceVertices3D(rawOpaque, activeAxisScaling3d)
      : rawOpaque;
    const finalTrans = isNonlinear3d
      ? mapSurfaceVertices3D(rawTrans, activeAxisScaling3d)
      : rawTrans;
    const finalSurfTri = isNonlinear3d
      ? mapSurfaceVertices3D(rawSurfTri, activeAxisScaling3d)
      : rawSurfTri;
    const finalLines = isNonlinear3d
      ? mapLineVertices3D(rawLines, activeAxisScaling3d)
      : rawLines;
    const finalContours = isNonlinear3d
      ? mapLineVertices3D(rawContours, activeAxisScaling3d)
      : rawContours;
    const finalSurfLine = isNonlinear3d
      ? mapLineVertices3D(rawSurfLine, activeAxisScaling3d)
      : rawSurfLine;
    const finalSurfAccent = isNonlinear3d
      ? mapLineVertices3D(rawSurfAccent, activeAxisScaling3d)
      : rawSurfAccent;
    const finalLabels = isNonlinear3d
      ? screenLabels.flatMap((lbl, idx) => {
          if (idx < axisLabelCount) return [lbl];
          const d = mathToDisplay3D(lbl.world, activeAxisScaling3d);
          if (
            !Number.isFinite(d.x) ||
            !Number.isFinite(d.y) ||
            !Number.isFinite(d.z)
          ) {
            return [];
          }
          return [{ ...lbl, world: d }];
        })
      : screenLabels;
    const finalMarkers = isNonlinear3d
      ? screenMarkers.flatMap((m) => {
          const d = mathToDisplay3D(m.world, activeAxisScaling3d);
          if (
            !Number.isFinite(d.x) ||
            !Number.isFinite(d.y) ||
            !Number.isFinite(d.z)
          ) {
            return [];
          }
          return [{ ...m, world: d }];
        })
      : screenMarkers;
    const finalSurfaces = isNonlinear3d
      ? pickableSurfaces.map((s) => {
          const mapped = mapPickableTris3D(s.tris, s.meta, activeAxisScaling3d);
          return { ...s, tris: mapped.tris, meta: mapped.meta };
        })
      : pickableSurfaces;
    const finalCurves = isNonlinear3d
      ? pickableCurves.map((c) => {
          const pts: Vec3[] = [];
          const ps: number[] = [];
          for (let i = 0; i < c.points.length; i++) {
            const d = mathToDisplay3D(c.points[i], activeAxisScaling3d);
            if (
              Number.isFinite(d.x) &&
              Number.isFinite(d.y) &&
              Number.isFinite(d.z)
            ) {
              pts.push(d);
              ps.push(c.params[i]);
            }
          }
          return { ...c, points: pts, params: ps };
        })
      : pickableCurves;

    return {
      sceneBase: {
        bounds: sceneBounds3d,
        coordSystem: effectiveCoordSys,
        angleUnit,
        axisLayout: axisLayout3d,
        theme: palette,
        meshes: {
          opaqueVertices: finalOpaque,
          translucentVertices: finalTrans,
          gridLineVertices: rawGrid,
          lineVertices: finalLines,
          axisLineVertices: rawAxes,
          contourLineVertices: finalContours,
          surfaceOverlayTriVertices: finalSurfTri,
          surfaceOverlayLineVertices: finalSurfLine,
          surfaceOverlayAccentLineVertices: finalSurfAccent,
          meshRevision: meshRev3dRef.current,
          useTranslucentDepthPrepass:
            sawTranslucent && !allTranslucentWireframe,
          wireframeMask: wireframeWeight > 0 ? 1 : 0,
        },
        screenLabels: finalLabels,
        screenMarkers: finalMarkers,
        wireframeWeight,
        complexSurface: complexSurfacePayload,
      },
      surfaces: finalSurfaces,
      curves: finalCurves,
      legend,
      colormapLegends,
    };
  }, [
    is3DViewport,
    workspaceTab,
    complexDim,
    complexMode,
    complexFractalConfig,
    compiledFractal,
    activeCompiledFractal,
    complexExpr,
    activeCompiledComplex,
    activeComplexExprKey,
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
    resolvedComplexList,
    resolvedComplexMap,
    selectedComplexNumberId,
    complexOpConfig,
    complexOpEval,
    complexNumbersGuides,
    plot3dItems,
    vector3dItems,
    vector3dSystem,
    pde3dItems,
    pdeJobs.solutions,
    compiled3d,
    coordSystem3d,
    domainMode3d,
    effectiveBounds3d,
    activeAxisScaling3d,
    backWallOctantKey,
    axisLayout3d,
    angleUnit,
    palette,
    calc3d,
    gradientFields3d,
    criticalPoints3d,
    ode3dTrajectories,
    ode3dEquilibria,
    ode3dNullsurfaces,
    ode3dPoincareCrossings,
    ode3dStretchingRates,
    ode3dSelectedManifolds,
    dynamics3dJobs.resultsByItem,
    dynamics3dTrayItemId,
    highlightedPoincareWorld3d,
    selectedHandle3d,
    selectedEquilibrium3d,
    params.values,
    pins3d,
    isInteracting3d,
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

    const hoverWorld = hoverHit3d?.world;
    const isValidHover = Boolean(
      hoverWorld &&
      Number.isFinite(hoverWorld.x) &&
      Number.isFinite(hoverWorld.y) &&
      Number.isFinite(hoverWorld.z),
    );
    const showInspectProjections = mode3d === "inspect" && isValidHover;
    let inspectLineVertices: Float32Array | undefined;
    let markers = scene3dContent.sceneBase.screenMarkers;

    if (isValidHover && hoverWorld) {
      const p = activeAxisScaling3d
        ? mathToDisplay3D(hoverWorld, activeAxisScaling3d)
        : hoverWorld;
      const hoverMarker = {
        world: p,
        radius: 5.5,
        fill: [1, 0.72, 0.14, 1] as [number, number, number, number],
        stroke: [0.08, 0.08, 0.1, 0.95] as [number, number, number, number],
        strokeWidth: 1.5,
        shape: 0 as const,
      };
      if (
        showInspectProjections &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        Number.isFinite(p.z)
      ) {
        const b = activeAxisScaling3d
          ? mathBoundsToDisplayBounds3D(effectiveBounds3d, activeAxisScaling3d)
          : effectiveBounds3d;
        const hasValidBounds =
          Number.isFinite(b.xMin) &&
          Number.isFinite(b.xMax) &&
          Number.isFinite(b.yMin) &&
          Number.isFinite(b.yMax) &&
          Number.isFinite(b.zMin) &&
          Number.isFinite(b.zMax) &&
          b.xMax >= b.xMin &&
          b.yMax >= b.yMin &&
          b.zMax >= b.zMin;

        if (hasValidBounds) {
          const { eye } = getCameraBasis(displayCamera3d);
          const walls = selectBackWalls3D(b, eye);
          const clamp = (v: number, lo: number, hi: number) =>
            Math.max(lo, Math.min(hi, v));
          const px = clamp(p.x, b.xMin, b.xMax);
          const py = clamp(p.y, b.yMin, b.yMax);
          const pz = clamp(p.z, b.zMin, b.zMax);

          const xyProj: Vec3 = { x: px, y: py, z: walls.zWall };
          const xzProj: Vec3 = { x: px, y: walls.yWall, z: pz };
          const zyProj: Vec3 = { x: walls.xWall, y: py, z: pz };

          type Rgba = [number, number, number, number];
          const cXY: Rgba = [0.22, 0.48, 0.96, 0.88];
          const cXZ: Rgba = [0.06, 0.67, 0.45, 0.88];
          const cZY: Rgba = [0.88, 0.24, 0.26, 0.88];
          const gXY: Rgba = [0.22, 0.48, 0.96, 0.48];
          const gXZ: Rgba = [0.06, 0.67, 0.45, 0.48];
          const gZY: Rgba = [0.88, 0.24, 0.26, 0.48];

          const verts: number[] = [];
          const pushSeg = (a: Vec3, c: Vec3, col: Rgba) => {
            verts.push(
              a.x,
              a.y,
              a.z,
              col[0],
              col[1],
              col[2],
              col[3],
              c.x,
              c.y,
              c.z,
              col[0],
              col[1],
              col[2],
              col[3],
            );
          };

          // Orthogonal drop lines from hovered point onto the 3 back coordinate planes
          pushSeg(p, xyProj, cXY);
          pushSeg(p, xzProj, cXZ);
          pushSeg(p, zyProj, cZY);

          // Intersection lines of the 3 axis-aligned planes through p with the back walls:
          // XY plane through p (z = pz) ∩ back XZ wall (y = yWall) & back YZ wall (x = xWall)
          if (b.xMax > b.xMin) {
            pushSeg(
              { x: b.xMin, y: walls.yWall, z: pz },
              { x: b.xMax, y: walls.yWall, z: pz },
              gXY,
            );
          }
          if (b.yMax > b.yMin) {
            pushSeg(
              { x: walls.xWall, y: b.yMin, z: pz },
              { x: walls.xWall, y: b.yMax, z: pz },
              gXY,
            );
          }

          // XZ plane through p (y = py) ∩ back XY wall (z = zWall) & back YZ wall (x = xWall)
          if (b.xMax > b.xMin) {
            pushSeg(
              { x: b.xMin, y: py, z: walls.zWall },
              { x: b.xMax, y: py, z: walls.zWall },
              gXZ,
            );
          }
          if (b.zMax > b.zMin) {
            pushSeg(
              { x: walls.xWall, y: py, z: b.zMin },
              { x: walls.xWall, y: py, z: b.zMax },
              gXZ,
            );
          }

          // YZ plane through p (x = px) ∩ back XY wall (z = zWall) & back XZ wall (y = yWall)
          if (b.yMax > b.yMin) {
            pushSeg(
              { x: px, y: b.yMin, z: walls.zWall },
              { x: px, y: b.yMax, z: walls.zWall },
              gZY,
            );
          }
          if (b.zMax > b.zMin) {
            pushSeg(
              { x: px, y: walls.yWall, z: b.zMin },
              { x: px, y: walls.yWall, z: b.zMax },
              gZY,
            );
          }

          inspectLineVertices = new Float32Array(verts);
          const dotStroke: Rgba = [0.08, 0.08, 0.1, 0.85];
          markers = [
            ...scene3dContent.sceneBase.screenMarkers,
            {
              world: xyProj,
              radius: 3.6,
              fill: cXY,
              stroke: dotStroke,
              strokeWidth: 1,
              shape: 0 as const,
            },
            {
              world: xzProj,
              radius: 3.6,
              fill: cXZ,
              stroke: dotStroke,
              strokeWidth: 1,
              shape: 0 as const,
            },
            {
              world: zyProj,
              radius: 3.6,
              fill: cZY,
              stroke: dotStroke,
              strokeWidth: 1,
              shape: 0 as const,
            },
            hoverMarker,
          ];
        } else {
          markers = [...scene3dContent.sceneBase.screenMarkers, hoverMarker];
        }
      } else {
        markers = [...scene3dContent.sceneBase.screenMarkers, hoverMarker];
      }
    }

    let nextMeshes = inspectLineVertices
      ? { ...scene3dContent.sceneBase.meshes, inspectLineVertices }
      : scene3dContent.sceneBase.meshes;

    // Contextual Blender-inspired 3D transform gizmo:
    // - Inspection points: hidden by default; shown only while hovered or actively dragged.
    // - Curve-bound handles: always suppressed.
    // - Other handles (vertices, corners): shown on hover or selection.
    let gizmoOriginInfo: {
      handle: SelectedHandle3D;
      origin: Vec3;
      scale: number;
      config: GizmoConfig3D;
    } | null = null;
    const activeDragState =
      drag3dRef.current?.kind === "gizmo" ? drag3dRef.current : null;
    const activeDragHandle =
      activeGizmoHandle3d !== null
        ? (activeDragState?.handle ?? selectedHandle3d)
        : null;
    const gizmoTargetHandle = activeDragHandle
      ? isCurveBoundHandle3D(activeDragHandle)
        ? null
        : activeDragHandle
      : hoveredHandle3d && !isCurveBoundHandle3D(hoveredHandle3d)
        ? hoveredHandle3d
        : selectedHandle3d &&
            !isCurveBoundHandle3D(selectedHandle3d) &&
            !isInspectionPointHandle3D(selectedHandle3d)
          ? selectedHandle3d
          : null;

    if (workspaceTab === "3d" && gizmoTargetHandle) {
      const isActivelyDraggingTarget =
        Boolean(activeDragState) &&
        handlesEqual3D(activeDragState!.handle, gizmoTargetHandle);
      const isParametricHandle =
        gizmoTargetHandle.kind === "paramSurfaceDiffPoint" ||
        (gizmoTargetHandle.kind === "surfaceDiffPoint" &&
          coordSystem3d !== "cartesian");
      const resolvedOrigin = resolveSelectedHandleWorldPos(
        gizmoTargetHandle,
        plot3dItems,
        calc3d.results.diffPoints,
        calc3d.results.curveDiffPoints,
        (it) => calc3d.curvePosFns.get(it.id) ?? null,
        (it) => calc3d.surfaceLineParamFns.get(it.id) ?? null,
        (it) => calc3d.vfLineParamFns.get(it.id) ?? null,
        pdeJobs.solutions,
      );
      const origin =
        isActivelyDraggingTarget && isParametricHandle && activeDragState
          ? activeDragState.anchorOrigin
          : resolvedOrigin;
      if (origin) {
        const scale = computeGizmoScale(
          displayCamera3d,
          origin,
          Math.max(200, canvasSize.height),
        );
        const gizmoConfig =
          isActivelyDraggingTarget && isParametricHandle && activeDragState
            ? activeDragState.gizmoConfig
            : getGizmoConfigForHandle3D(
                gizmoTargetHandle,
                calc3d.results.diffPoints,
                coordSystem3d,
              );
        gizmoOriginInfo = {
          handle: gizmoTargetHandle,
          origin,
          scale,
          config: gizmoConfig,
        };
        const gizmo = buildGizmoMesh3D(
          origin,
          scale,
          activeGizmoHandle3d,
          hoveredGizmoHandle3d,
          gizmoConfig,
        );
        nextMeshes = {
          ...nextMeshes,
          lineVertices:
            gizmo.lines.length > 0
              ? concatFloat32([nextMeshes.lineVertices, gizmo.lines])
              : nextMeshes.lineVertices,
          axisLineVertices:
            gizmo.axisLines.length > 0
              ? concatFloat32([
                  ...(nextMeshes.axisLineVertices
                    ? [nextMeshes.axisLineVertices]
                    : []),
                  gizmo.axisLines,
                ])
              : nextMeshes.axisLineVertices,
          translucentVertices:
            gizmo.translucent.length > 0
              ? concatFloat32([
                  ...(nextMeshes.translucentVertices
                    ? [nextMeshes.translucentVertices]
                    : []),
                  gizmo.translucent,
                ])
              : nextMeshes.translucentVertices,
          meshRevision: (nextMeshes.meshRevision ?? 0) + 1000,
        };
        if (gizmo.centerMarker) {
          markers = [...markers, gizmo.centerMarker];
        }
      }
    }
    activeGizmoOriginRef.current = gizmoOriginInfo;

    // Show xy, xz, and yz plane crosshair markers while actively moving any 3D point
    const movingPointHandle =
      workspaceTab === "3d"
        ? (activeDragState?.handle ??
          (activeGizmoHandle3d !== null ? selectedHandle3d : null))
        : null;
    if (movingPointHandle) {
      const movingPointWorld =
        resolveSelectedHandleWorldPos(
          movingPointHandle,
          plot3dItems,
          calc3d.results.diffPoints,
          calc3d.results.curveDiffPoints,
          (it) => calc3d.curvePosFns.get(it.id) ?? null,
          (it) => calc3d.surfaceLineParamFns.get(it.id) ?? null,
          (it) => calc3d.vfLineParamFns.get(it.id) ?? null,
          pdeJobs.solutions,
        ) ??
        activeDragState?.anchorOrigin ??
        null;
      if (movingPointWorld) {
        const { eye } = getCameraBasis(displayCamera3d);
        const crosshairScale = computeGizmoScale(
          displayCamera3d,
          movingPointWorld,
          Math.max(200, canvasSize.height),
        );
        const cross = buildPointPlaneCrosshairs3D(
          movingPointWorld,
          effectiveBounds3d,
          eye,
          crosshairScale,
        );
        const nextInspectLines =
          cross.guideLines.length > 0
            ? nextMeshes.inspectLineVertices &&
              nextMeshes.inspectLineVertices.length > 0
              ? concatFloat32([
                  nextMeshes.inspectLineVertices,
                  cross.guideLines,
                ])
              : cross.guideLines
            : nextMeshes.inspectLineVertices;
        nextMeshes = {
          ...nextMeshes,
          inspectLineVertices: nextInspectLines,
          axisLineVertices:
            cross.crosshairLines.length > 0
              ? concatFloat32([
                  ...(nextMeshes.axisLineVertices
                    ? [nextMeshes.axisLineVertices]
                    : []),
                  cross.crosshairLines,
                ])
              : nextMeshes.axisLineVertices,
          meshRevision: (nextMeshes.meshRevision ?? 0) + 1000,
        };
        if (cross.markers.length > 0) {
          markers = [...markers, ...cross.markers];
        }
      }
    }

    let labels = scene3dContent.sceneBase.screenLabels;
    if (workspaceTab === "3d" && hoveredCriticalPoint3d) {
      const cpList = criticalPoints3d.get(hoveredCriticalPoint3d.itemId);
      const cp = cpList?.find((p) => p.id === hoveredCriticalPoint3d.cpId);
      if (cp) {
        const fill: [number, number, number, number] =
          cp.kind === "max"
            ? [0.06, 0.72, 0.45, 1]
            : cp.kind === "min"
              ? [0.15, 0.52, 0.95, 1]
              : cp.kind === "saddle"
                ? [0.95, 0.62, 0.12, 1]
                : [0.6, 0.6, 0.65, 1];
        const shape = cp.kind === "max" ? 2 : cp.kind === "min" ? 3 : 1;
        const cpWorld = activeAxisScaling3d
          ? mathToDisplay3D({ x: cp.x, y: cp.y, z: cp.z }, activeAxisScaling3d)
          : { x: cp.x, y: cp.y, z: cp.z };
        markers = [
          ...markers,
          {
            world: cpWorld,
            radius: 11,
            fill: [1, 0.9, 0.25, 0.28],
            stroke: [1, 0.88, 0.2, 0.98],
            strokeWidth: 2.2,
            shape: 0,
          },
          {
            world: cpWorld,
            radius: 7.4,
            fill,
            stroke: [1, 0.94, 0.35, 1],
            strokeWidth: 2.2,
            shape,
          },
        ];
        const suffix = cp.reason === "undefined-gradient" ? " (∇f undef)" : "";
        labels = [
          ...labels,
          {
            text: `${cp.kind}${suffix} (${cp.x.toFixed(2)}, ${cp.y.toFixed(2)}, ${cp.z.toFixed(2)})`,
            world: cpWorld,
            color: palette.labelText,
            bg: palette.labelBg,
            fontSizePx: 10,
          },
        ];
      }
    }

    plot.render3DScene({
      ...scene3dContent.sceneBase,
      camera: displayCamera3d,
      meshes: nextMeshes,
      screenMarkers: markers,
      screenLabels: labels,
    });
  }, [
    is3DViewport,
    workspaceTab,
    coordSystem3d,
    scene3dContent,
    displayCamera3d,
    hoverHit3d,
    mode3d,
    effectiveBounds3d,
    activeAxisScaling3d,
    selectedHandle3d,
    hoveredHandle3d,
    hoveredCriticalPoint3d,
    hoveredGizmoHandle3d,
    activeGizmoHandle3d,
    criticalPoints3d,
    palette.labelText,
    palette.labelBg,
    plot3dItems,
    calc3d,
    canvasSize.height,
  ]);

  // Pointer hit-testing for existing draggable handles (works in ANY mode)
  const hitTestHandle = useCallback(
    (sx: number, sy: number): DragState | null => {
      const hitRadius = 13;
      let bestDist = hitRadius;
      let best: DragState | null = null;

      if (coordSystem === "complex") {
        if (complexMode === "numbers") {
          for (const entry of resolvedComplexList) {
            if (
              !entry.object.visible ||
              entry.object.linked ||
              !entry.value ||
              !cIsFinite(entry.value)
            ) {
              continue;
            }
            const p = worldToScreen(entry.value.re, entry.value.im, transform);
            const d = Math.hypot(p.x - sx, p.y - sy);
            if (d < bestDist) {
              bestDist = d;
              best = {
                kind: "complexNumber",
                pointerId: -1,
                numberId: entry.object.id,
              };
            }
          }
          return best;
        }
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
          if (
            cHit.kind === "body" &&
            mode === "contour" &&
            contourTool === "select"
          ) {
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

      for (const item of activeVisualizations) {
        if (
          !item.visible ||
          (item.kind !== "contour" && item.kind !== "quiver") ||
          (item.kind === "contour" && !isBivariateDiffEnabled(item))
        )
          continue;
        const pts = item.inspectionPoints;
        if (!pts) continue;
        for (const pt of pts) {
          if (!pt.visible) continue;
          const p = worldToScreen(pt.x, pt.y, transform);
          const d = Math.hypot(p.x - sx, p.y - sy);
          if (d < bestDist) {
            bestDist = d;
            best = {
              kind: "bivariateInspect",
              pointerId: -1,
              functionId: item.id,
              pointId: pt.id,
            };
          }
        }
      }

      if (!best && bivariateIntegrationOverlays.length > 0) {
        const hit = hitTestBivariateIntegrationHandle(
          bivariateIntegrationOverlays,
          (wx, wy) => worldToScreen(wx, wy, transform),
          sx,
          sy,
          12,
        );
        if (hit) {
          best = {
            kind: "bivariateIntegration",
            pointerId: -1,
            handle: hit,
          };
        }
      }

      if (coordSystem === "cartesian") {
        if (!best && vectorItems.length > 0) {
          const vHit = hitTestVectorHandle(sx, sy, vectorItems, transform);
          if (vHit) {
            best = {
              kind: "vectorHandle",
              pointerId: -1,
              vectorId: vHit.vectorId,
              part: vHit.part,
            };
          }
        }
        for (const item of activeVisualizations) {
          if (!item.visible) continue;
          const ics =
            item.kind === "function" &&
            item.ode?.enabled &&
            item.ode.showSolutions
              ? item.ode.initialConditions
              : item.kind === "quiver" &&
                  item.dynamicalSystem?.enabled &&
                  item.dynamicalSystem.showTrajectories
                ? item.dynamicalSystem.initialConditions
                : item.kind === "discreteMap"
                  ? item.initialConditions
                  : null;
          if (!ics) continue;
          for (const ic of ics) {
            if (!ic.visible) continue;
            const p = worldToScreen(ic.x, ic.y, transform);
            const d = Math.hypot(p.x - sx, p.y - sy);
            if (d < bestDist) {
              bestDist = d;
              best = {
                kind: "odeIC",
                pointerId: -1,
                itemId: item.id,
                icId: ic.id,
              };
            }
          }
        }
        for (const item of activeVisualizations) {
          if (!item.visible || item.kind !== "higherOrderOde") continue;
          const parsed = higherOrderOdeParsed.get(item.id);
          const effectiveOrder = parsed?.hasExplicitLhs
            ? parsed.order
            : clampOdeOrder(item.order);
          const [phaseX, phaseY] = clampPhaseAxes(
            item.phaseAxes,
            effectiveOrder,
          );
          const isPhaseOnly = item.viewMode === "phase" && effectiveOrder >= 2;
          for (const ic of item.initialConditions) {
            if (!ic.visible) continue;
            const vals = resizeHigherOrderValues(ic.values, effectiveOrder);
            const wx = isPhaseOnly ? vals[phaseX] : ic.x0;
            const wy = isPhaseOnly ? vals[phaseY] : vals[0];
            const p = worldToScreen(wx, wy, transform);
            const d = Math.hypot(p.x - sx, p.y - sy);
            if (d < bestDist) {
              bestDist = d;
              best = {
                kind: "odeIC",
                pointerId: -1,
                itemId: item.id,
                icId: ic.id,
              };
            }
          }
        }
      }

      return best;
    },
    [
      coordSystem,
      angleUnit,
      activeVisualizations,
      vectorItems,
      bivariateIntegrationOverlays,
      tangents,
      integrals,
      realFunctions,
      compiled.realMap,
      polarTangents,
      polarIntegrals,
      polarFunctions,
      compiled.polarMap,
      transform,
      complexMode,
      resolvedComplexList,
      complexPins,
      complexContours,
      mode,
      contourTool,
      higherOrderOdeParsed,
    ],
  );

  const getLocalPos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pos = getLocalPos(e);
    pointerDownPosRef.current = pos;
    lastPointerRef.current = pos;
    if (is3DViewport ? e.shiftKey || e.ctrlKey : e.ctrlKey) {
      updatePointerOverlayScreen(pos);
    } else {
      updatePointerOverlayScreen(null);
    }
    syncModifierKeysState(e.shiftKey, e.ctrlKey);
    if (!is3DViewport) {
      schedule2dPointerRender();
      if (coordSystem === "complex") {
        complexHoverListenerRef.current?.(pos);
      }
    }

    if (is3DViewport) {
      e.currentTarget.setPointerCapture(e.pointerId);
      // Right-click or Shift+drag always pans camera (Shift locks to Z-axis when close, else XY plane)
      if (e.button === 2 || e.shiftKey) {
        if (e.shiftKey) {
          const { viewProj, eye } = getViewProjectionMatrix(
            displayCamera3d,
            canvasSize.width,
            canvasSize.height,
            false,
            effectiveBounds3d,
          );
          const axisChoice = detectShiftPanAxis(
            pos,
            effectiveBounds3d,
            axisLayout3d,
            eye,
            viewProj,
            canvasSize.width,
            canvasSize.height,
            34,
          );
          const ray = screenToRay3D(
            pos.x,
            pos.y,
            displayCamera3d,
            canvasSize.width,
            canvasSize.height,
          );
          const planeZ = displayCamera3d.target.z;
          const startHit = intersectRayPlaneZ(ray.origin, ray.dir, planeZ);
          const p0 = projectWorldToScreen(
            displayCamera3d.target,
            viewProj,
            canvasSize.width,
            canvasSize.height,
          );
          const p1 = projectWorldToScreen(
            {
              x: displayCamera3d.target.x,
              y: displayCamera3d.target.y,
              z: displayCamera3d.target.z + 1,
            },
            viewProj,
            canvasSize.width,
            canvasSize.height,
          );
          const zScreenVec =
            p0 && p1 ? { x: p1.x - p0.x, y: p1.y - p0.y } : null;
          drag3dRef.current = {
            kind: "pan",
            pointerId: e.pointerId,
            panMode: axisChoice,
            startCamera: displayCamera3d,
            startX: pos.x,
            startY: pos.y,
            planeZ,
            startHit,
            zScreenVec,
          };
          setActiveInteraction3d(
            axisChoice === "z" ? { kind: "panZ" } : { kind: "panXY" },
          );
          beginInteraction3d();
        } else {
          drag3dRef.current = {
            kind: "pan",
            pointerId: e.pointerId,
            panMode: "screen",
            startCamera: displayCamera3d,
            startX: pos.x,
            startY: pos.y,
            planeZ: displayCamera3d.target.z,
            startHit: null,
            zScreenVec: null,
          };
          beginInteraction3d();
        }
        return;
      }
      if (e.button !== 0 && e.pointerType === "mouse") return;

      // Ctrl + drag scales along the nearest hovered axis (X, Y, or Z)
      if (e.ctrlKey && e.button === 0) {
        const { viewProj, eye } = getViewProjectionMatrix(
          displayCamera3d,
          canvasSize.width,
          canvasSize.height,
          false,
          effectiveBounds3d,
        );
        const axis = detectNearestAxis3D(
          pos,
          effectiveBounds3d,
          axisLayout3d,
          eye,
          viewProj,
          canvasSize.width,
          canvasSize.height,
        );
        drag3dRef.current = {
          kind: "scaleAxis",
          pointerId: e.pointerId,
          axis,
          startX: pos.x,
          startY: pos.y,
          startAxisScale: { ...axisScale3d },
          startBounds: { ...bounds3d },
          startDomainMode: domainMode3d,
        };
        setActiveInteraction3d({ kind: "scaleAxis", axis });
        beginInteraction3d();
        return;
      }

      // Automatic 3D transform gizmo & calculus handle picking (takes priority over orbit/pan/inspect)
      if (workspaceTab === "3d") {
        const { viewProj } = getViewProjectionMatrix(
          displayCamera3d,
          canvasSize.width,
          canvasSize.height,
          false,
          effectiveBounds3d,
        );
        const gz = activeGizmoOriginRef.current;
        const getAnchorUV = (h: SelectedHandle3D) => {
          if (
            h.kind !== "surfaceDiffPoint" &&
            h.kind !== "paramSurfaceDiffPoint"
          ) {
            return { anchorU: undefined, anchorV: undefined };
          }
          const it = plot3dItems.find((p) => p.id === h.itemId);
          if (
            it &&
            (it.kind === "surface" || it.kind === "parametricSurface") &&
            it.diff
          ) {
            const pt = it.diff.points.find((p) => p.id === h.pointId);
            if (pt) return { anchorU: pt.u, anchorV: pt.v };
          }
          return { anchorU: undefined, anchorV: undefined };
        };
        if (gz && !isCurveBoundHandle3D(gz.handle)) {
          const hitAxis = pickGizmoHandle(
            pos,
            gz.origin,
            gz.scale,
            viewProj,
            canvasSize.width,
            canvasSize.height,
            gz.config,
          );
          if (hitAxis) {
            const { anchorU, anchorV } = getAnchorUV(gz.handle);
            setSelectedHandle3d(gz.handle);
            setHoveredHandle3d(gz.handle);
            setActiveGizmoHandle3d(hitAxis);
            setGizmoDragReadout(formatHandleDragReadout(gz.handle, gz.origin));
            drag3dRef.current = {
              kind: "gizmo",
              pointerId: e.pointerId,
              handle: gz.handle,
              axisHandle: hitAxis,
              anchorOrigin: gz.origin,
              gizmoConfig: gz.config,
              lastX: pos.x,
              lastY: pos.y,
              anchorU,
              anchorV,
            };
            return;
          }
        }
        // Check selectable calculus handles to select & drag (showing gizmo while hovered/dragging)
        const selectable = collectSelectableHandles3D(
          plot3dItems,
          calc3d.results.diffPoints,
          calc3d.results.curveDiffPoints,
          (it) => calc3d.curvePosFns.get(it.id) ?? null,
          (it) => calc3d.surfaceLineParamFns.get(it.id) ?? null,
          (it) => calc3d.vfLineParamFns.get(it.id) ?? null,
          pdeJobs.solutions,
        );
        let bestHandle: { handle: SelectedHandle3D; world: Vec3 } | null = null;
        let bestDist = 15;
        for (const cand of selectable) {
          const sc = projectWorldToScreen(
            cand.world,
            viewProj,
            canvasSize.width,
            canvasSize.height,
          );
          if (!sc) continue;
          const dist = Math.hypot(sc.x - pos.x, sc.y - pos.y);
          if (dist < bestDist) {
            bestDist = dist;
            bestHandle = cand;
          }
        }
        if (bestHandle) {
          const gzConfig = getGizmoConfigForHandle3D(
            bestHandle.handle,
            calc3d.results.diffPoints,
            coordSystem3d,
          );
          const { anchorU, anchorV } = getAnchorUV(bestHandle.handle);
          setSelectedHandle3d(bestHandle.handle);
          setHoveredHandle3d(
            isCurveBoundHandle3D(bestHandle.handle) ? null : bestHandle.handle,
          );
          setActiveGizmoHandle3d(
            isCurveBoundHandle3D(bestHandle.handle) ? null : "free",
          );
          setGizmoDragReadout(
            formatHandleDragReadout(bestHandle.handle, bestHandle.world),
          );
          drag3dRef.current = {
            kind: "gizmo",
            pointerId: e.pointerId,
            handle: bestHandle.handle,
            axisHandle: "free",
            anchorOrigin: bestHandle.world,
            gizmoConfig: gzConfig,
            lastX: pos.x,
            lastY: pos.y,
            anchorU,
            anchorV,
          };
          return;
        }
      }

      if (
        workspaceTab === "complex" &&
        complexDim === "3d" &&
        mode3d === "edit" &&
        contourTool === "select"
      ) {
        const { viewProj } = getViewProjectionMatrix(
          displayCamera3d,
          canvasSize.width,
          canvasSize.height,
          false,
          effectiveBounds3d,
        );
        const cEval = activeCompiledComplex?.evaluator;
        const zSpan = Math.max(
          0.5,
          effectiveBounds3d.zMax - effectiveBounds3d.zMin,
        );
        const lift = Math.max(0.032, zSpan * 0.014);
        const strictClip = true;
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
            ? Math.max(
                effectiveBounds3d.zMin,
                Math.min(effectiveBounds3d.zMax, zv),
              )
            : zv;
        };
        for (const c of complexContours) {
          if (!c.visible) continue;
          if (c.kind === "circle") {
            const hRe = c.center.re + c.radius;
            const hIm = c.center.im;
            const hz = evalZ(hRe, hIm);
            const hSc = projectWorldToScreen(
              { x: hRe, y: hIm, z: hz },
              viewProj,
              canvasSize.width,
              canvasSize.height,
            );
            if (hSc && Math.hypot(hSc.x - pos.x, hSc.y - pos.y) < 15) {
              setSelectedContourId(c.id);
              drag3dRef.current = {
                kind: "complexContourRadius",
                pointerId: e.pointerId,
                contourId: c.id,
                zPlane: hz,
              };
              return;
            }
            const cz = evalZ(c.center.re, c.center.im);
            const cSc = projectWorldToScreen(
              { x: c.center.re, y: c.center.im, z: cz },
              viewProj,
              canvasSize.width,
              canvasSize.height,
            );
            if (cSc && Math.hypot(cSc.x - pos.x, cSc.y - pos.y) < 15) {
              setSelectedContourId(c.id);
              drag3dRef.current = {
                kind: "complexContourCenter",
                pointerId: e.pointerId,
                contourId: c.id,
                zPlane: cz,
              };
              return;
            }
          } else {
            for (let i = 0; i < c.vertices.length; i++) {
              const v = c.vertices[i];
              const vz = evalZ(v.re, v.im);
              const sc = projectWorldToScreen(
                { x: v.re, y: v.im, z: vz },
                viewProj,
                canvasSize.width,
                canvasSize.height,
              );
              if (sc && Math.hypot(sc.x - pos.x, sc.y - pos.y) < 15) {
                setSelectedContourId(c.id);
                drag3dRef.current = {
                  kind: "complexContourVertex",
                  pointerId: e.pointerId,
                  contourId: c.id,
                  index: i,
                  zPlane: vz,
                };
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
        const cHit = hitTestContour(
          complexContours,
          pos.x,
          pos.y,
          transform,
          14,
        );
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

    // Prevent conflicting pan/handle drags while Ctrl axis-scaling mode is active in 2D
    if (e.ctrlKey) {
      pointerDownPosRef.current = null;
      return;
    }

    // 1. Always allow directly dragging existing tangent/integral/pin/contour handles
    const handleHit = hitTestHandle(pos.x, pos.y);
    if (handleHit) {
      if (handleHit.kind === "complexNumber") {
        setSelectedComplexNumberId(handleHit.numberId);
      } else if (
        handleHit.kind === "complexVertex" ||
        handleHit.kind === "complexCenter" ||
        handleHit.kind === "complexRadius" ||
        handleHit.kind === "complexBody"
      ) {
        setSelectedContourId(handleHit.contourId);
      } else if (handleHit.kind === "bivariateInspect") {
        setSelectedInspectionPoint({
          functionId: handleHit.functionId,
          pointId: handleHit.pointId,
        });
      } else if (handleHit.kind === "bivariateIntegration") {
        setSelectedBivariateIntHandle(handleHit.handle);
      } else if (handleHit.kind === "odeIC") {
        setSelectedOdeIC({
          itemId: handleHit.itemId,
          icId: handleHit.icId,
        });
      } else if (handleHit.kind === "vectorHandle") {
        setActiveVectorHandle({
          vectorId: handleHit.vectorId,
          part: handleHit.part,
          distancePx: 0,
        });
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { ...handleHit, pointerId: e.pointerId };
      return;
    }

    // 1b. Clicking directly on an equilibrium or periodic-orbit point selects it (except in IC placement mode)
    if (coordSystem === "cartesian" && mode !== "ic") {
      let bestEq: { itemId: string; eqIndex: number } | null = null;
      let bestDist = 14;
      for (const item of visualizations) {
        if (
          !item.visible ||
          item.kind !== "quiver" ||
          !item.dynamicalSystem?.enabled ||
          !item.dynamicalSystem.showEquilibria
        )
          continue;
        const eqs = odeEquilibria.get(item.id);
        if (!eqs) continue;
        eqs.forEach((eq, idx) => {
          const p = worldToScreen(eq.x, eq.y, transform);
          const d = Math.hypot(p.x - pos.x, p.y - pos.y);
          if (d < bestDist) {
            bestDist = d;
            bestEq = { itemId: item.id, eqIndex: idx };
          }
        });
      }
      if (bestEq) {
        setSelectedEquilibrium(bestEq);
        return;
      }

      let bestPo: { itemId: string; orbitId: string } | null = null;
      let bestPoDist = 14;
      for (const item of discreteMapItems) {
        if (!item.visible || !item.periodic?.enabled) continue;
        const pList = discreteMapPeriodic.get(item.id);
        if (!pList) continue;
        for (const po of pList) {
          for (const pt of po.points) {
            const p = worldToScreen(pt.x, pt.y, transform);
            const d = Math.hypot(p.x - pos.x, p.y - pos.y);
            if (d < bestPoDist) {
              bestPoDist = d;
              bestPo = { itemId: item.id, orbitId: po.id };
            }
          }
        }
      }
      if (bestPo) {
        setSelectedPeriodicOrbit(bestPo);
        return;
      }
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
    const prevPos = lastPointerRef.current;
    const pointerMoved =
      !prevPos ||
      Math.abs(prevPos.x - pos.x) >= 0.5 ||
      Math.abs(prevPos.y - pos.y) >= 0.5;
    lastPointerRef.current = pos;
    const d3Active = drag3dRef.current;
    const needsPointerOverlay3d =
      e.shiftKey ||
      e.ctrlKey ||
      Boolean(
        d3Active && (d3Active.kind === "pan" || d3Active.kind === "scaleAxis"),
      );
    if (is3DViewport ? needsPointerOverlay3d : e.ctrlKey) {
      updatePointerOverlayScreen(pos);
    } else {
      updatePointerOverlayScreen(null);
    }
    syncModifierKeysState(e.shiftKey, e.ctrlKey);

    if (is3DViewport) {
      const d3 = drag3dRef.current;
      if (d3 && d3.pointerId === e.pointerId) {
        if (d3.kind === "orbit") {
          const dx = pos.x - d3.lastX;
          const dy = pos.y - d3.lastY;
          if (dx === 0 && dy === 0) return;
          d3.lastX = pos.x;
          d3.lastY = pos.y;
          setCamera3d((prev) => orbitCamera3D(prev, dx, dy));
        } else if (d3.kind === "pan") {
          const dx = pos.x - d3.startX;
          const dy = pos.y - d3.startY;
          if (d3.panMode === "xy") {
            const ray = screenToRay3D(
              pos.x,
              pos.y,
              d3.startCamera,
              canvasSize.width,
              canvasSize.height,
            );
            setCamera3d(
              stripAxisScale(
                panCamera3DXY(
                  d3.startCamera,
                  d3.startHit,
                  ray,
                  d3.planeZ,
                  dx,
                  dy,
                  canvasSize.height,
                ),
              ),
            );
          } else if (d3.panMode === "z") {
            setCamera3d(
              stripAxisScale(
                panCamera3DZ(
                  d3.startCamera,
                  dx,
                  dy,
                  d3.zScreenVec,
                  canvasSize.height,
                ),
              ),
            );
          } else {
            setCamera3d(
              stripAxisScale(
                panCamera3D(d3.startCamera, dx, dy, canvasSize.height),
              ),
            );
          }
        } else if (d3.kind === "scaleAxis") {
          const factor = Math.exp((pos.y - d3.startY) * 0.0065);
          if (d3.startDomainMode === "custom") {
            setBounds3d(scaleBoundsAlongAxis(d3.startBounds, d3.axis, factor));
          } else {
            setAxisScale3d({
              ...d3.startAxisScale,
              [d3.axis]: Math.max(
                0.12,
                Math.min(12, d3.startAxisScale[d3.axis] * factor),
              ),
            });
          }
        } else if (d3.kind === "gizmo") {
          const round4 = (n: number) => Math.round(n * 10000) / 10000;
          const h = d3.handle;
          const targetItem = plot3dItems.find((it) => it.id === h.itemId);

          // Continuous tangent-aligned 1D dragging for parametric surfaces and non-Cartesian explicit surfaces
          if (
            targetItem &&
            (d3.axisHandle === "u" || d3.axisHandle === "v") &&
            ((h.kind === "paramSurfaceDiffPoint" &&
              targetItem.kind === "parametricSurface") ||
              (h.kind === "surfaceDiffPoint" &&
                targetItem.kind === "surface" &&
                coordSystem3d !== "cartesian"))
          ) {
            const ensured = ensureItemCalculusDefaults3D(targetItem);
            const diff = ensured.diff!;
            const spec = buildSurfacePosFn(
              ensured,
              compiled3d.surfaceEvals,
              compiled3d.paramSurfEvals,
              coordSystem3d,
            );
            const pt = diff.points.find((p) => p.id === h.pointId);
            if (spec && pt) {
              const { viewProj } = getViewProjectionMatrix(
                displayCamera3d,
                canvasSize.width,
                canvasSize.height,
                false,
                effectiveBounds3d,
              );
              const stepped = stepParametricAxisDragContinuous({
                axis: d3.axisHandle,
                prevScreen: { x: d3.lastX, y: d3.lastY },
                currScreen: pos,
                currentU: d3.anchorU ?? pt.u,
                currentV: d3.anchorV ?? pt.v,
                posFn: spec.posFn,
                uMin: ensured.uMin,
                uMax: ensured.uMax,
                vMin: ensured.vMin,
                vMax: ensured.vMax,
                viewProj,
                viewportWidth: canvasSize.width,
                viewportHeight: canvasSize.height,
              });
              d3.lastX = pos.x;
              d3.lastY = pos.y;
              if (stepped) {
                d3.anchorU = stepped.u;
                d3.anchorV = stepped.v;
                d3.anchorOrigin = stepped.world;
                d3.gizmoConfig = {
                  mode: "parametricUV",
                  dirU: stepped.tangentU,
                  dirV: stepped.tangentV,
                };
                const u = round4(stepped.u);
                const v = round4(stepped.v);
                const extra =
                  d3.axisHandle === "u"
                    ? `u=${u.toFixed(2)}`
                    : `v=${v.toFixed(2)}`;
                setGizmoDragReadout(
                  formatHandleDragReadout(h, stepped.world, extra),
                );
                setPlot3dItems((prev) =>
                  prev.map((it) => {
                    if (it.id !== h.itemId) return it;
                    if (
                      h.kind === "paramSurfaceDiffPoint" &&
                      it.kind === "parametricSurface"
                    ) {
                      const itDiff = ensureItemCalculusDefaults3D(it).diff!;
                      return {
                        ...it,
                        diff: {
                          ...itDiff,
                          points: itDiff.points.map((p) =>
                            p.id === h.pointId ? { ...p, u, v } : p,
                          ),
                        },
                      };
                    }
                    if (
                      h.kind === "surfaceDiffPoint" &&
                      it.kind === "surface"
                    ) {
                      const itDiff = ensureItemCalculusDefaults3D(it).diff!;
                      return {
                        ...it,
                        diff: {
                          ...itDiff,
                          points: itDiff.points.map((p) =>
                            p.id === h.pointId ? { ...p, u, v } : p,
                          ),
                        },
                      };
                    }
                    return it;
                  }),
                );
              }
            }
            return;
          }

          const ray = screenToRay3D(
            pos.x,
            pos.y,
            displayCamera3d,
            canvasSize.width,
            canvasSize.height,
          );
          const { forward } = getCameraBasis(displayCamera3d);
          const isPlanarXYVertex =
            h.kind === "surfaceLineVertex" ||
            h.kind === "surfaceDoublePolyVertex" ||
            h.kind === "surfaceScalarPolyVertex";
          const targetWorld =
            isPlanarXYVertex && d3.axisHandle === "free"
              ? (dragRayOnPlane(
                  ray.origin,
                  ray.dir,
                  { x: d3.anchorOrigin.x, y: d3.anchorOrigin.y, z: 0 },
                  { x: 0, y: 0, z: 1 },
                ) ??
                solveGizmoWorldTarget(
                  d3.axisHandle,
                  ray.origin,
                  ray.dir,
                  d3.anchorOrigin,
                  forward,
                  d3.gizmoConfig,
                ))
              : solveGizmoWorldTarget(
                  d3.axisHandle,
                  ray.origin,
                  ray.dir,
                  d3.anchorOrigin,
                  forward,
                  d3.gizmoConfig,
                );
          d3.lastX = pos.x;
          d3.lastY = pos.y;
          if (targetWorld && targetItem) {
            if (
              h.kind === "surfaceDiffPoint" &&
              targetItem.kind === "surface"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const diff = ensured.diff!;
              const spec = buildSurfacePosFn(
                ensured,
                compiled3d.surfaceEvals,
                compiled3d.paramSurfEvals,
                coordSystem3d,
              );
              const pt = diff.points.find((p) => p.id === h.pointId);
              let u = pt?.u ?? targetWorld.x;
              let v = pt?.v ?? targetWorld.y;
              if (coordSystem3d === "cartesian") {
                const uMinClamp = Math.min(
                  ensured.uMin,
                  effectiveBounds3d.xMin,
                );
                const uMaxClamp = Math.max(
                  ensured.uMax,
                  effectiveBounds3d.xMax,
                );
                const vMinClamp = Math.min(
                  ensured.vMin,
                  effectiveBounds3d.yMin,
                );
                const vMaxClamp = Math.max(
                  ensured.vMax,
                  effectiveBounds3d.yMax,
                );
                if (d3.axisHandle === "x") {
                  u = targetWorld.x;
                  v = d3.anchorV ?? pt?.v ?? v;
                } else if (d3.axisHandle === "y") {
                  u = d3.anchorU ?? pt?.u ?? u;
                  v = targetWorld.y;
                } else {
                  u = targetWorld.x;
                  v = targetWorld.y;
                }
                u = round4(Math.max(uMinClamp, Math.min(uMaxClamp, u)));
                v = round4(Math.max(vMinClamp, Math.min(vMaxClamp, v)));
              } else if (spec && pt) {
                const proj = projectPointOntoParametricSurface3D(
                  targetWorld,
                  spec.posFn,
                  ensured.uMin,
                  ensured.uMax,
                  ensured.vMin,
                  ensured.vMax,
                  d3.anchorU ?? pt.u,
                  d3.anchorV ?? pt.v,
                );
                const local = evaluateSurfaceTangents3D(
                  spec.posFn,
                  proj.u,
                  proj.v,
                  ensured.uMin,
                  ensured.uMax,
                  ensured.vMin,
                  ensured.vMax,
                );
                d3.anchorU = proj.u;
                d3.anchorV = proj.v;
                d3.anchorOrigin = local?.world ?? proj.world;
                if (local) {
                  d3.gizmoConfig = {
                    mode: "parametricUV",
                    dirU: local.tangentU,
                    dirV: local.tangentV,
                  };
                }
                u = round4(
                  Math.max(ensured.uMin, Math.min(ensured.uMax, proj.u)),
                );
                v = round4(
                  Math.max(ensured.vMin, Math.min(ensured.vMax, proj.v)),
                );
              }
              const snapped = spec ? spec.posFn(u, v) : targetWorld;
              const extra =
                d3.axisHandle === "x"
                  ? `x=${u.toFixed(2)}`
                  : d3.axisHandle === "y"
                    ? `y=${v.toFixed(2)}`
                    : coordSystem3d === "cartesian"
                      ? `x=${u.toFixed(2)} y=${v.toFixed(2)}`
                      : `u=${u.toFixed(2)} v=${v.toFixed(2)}`;
              setGizmoDragReadout(formatHandleDragReadout(h, snapped, extra));
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "surface"
                    ? {
                        ...it,
                        diff: {
                          ...diff,
                          points: diff.points.map((p) =>
                            p.id === h.pointId ? { ...p, u, v } : p,
                          ),
                        },
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "paramSurfaceDiffPoint" &&
              targetItem.kind === "parametricSurface"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const diff = ensured.diff!;
              const spec = buildSurfacePosFn(
                ensured,
                compiled3d.surfaceEvals,
                compiled3d.paramSurfEvals,
                coordSystem3d,
              );
              const pt = diff.points.find((p) => p.id === h.pointId);
              if (spec && pt) {
                const proj = projectPointOntoParametricSurface3D(
                  targetWorld,
                  spec.posFn,
                  ensured.uMin,
                  ensured.uMax,
                  ensured.vMin,
                  ensured.vMax,
                  d3.anchorU ?? pt.u,
                  d3.anchorV ?? pt.v,
                );
                const local = evaluateSurfaceTangents3D(
                  spec.posFn,
                  proj.u,
                  proj.v,
                  ensured.uMin,
                  ensured.uMax,
                  ensured.vMin,
                  ensured.vMax,
                );
                d3.anchorU = proj.u;
                d3.anchorV = proj.v;
                d3.anchorOrigin = local?.world ?? proj.world;
                if (local) {
                  d3.gizmoConfig = {
                    mode: "parametricUV",
                    dirU: local.tangentU,
                    dirV: local.tangentV,
                  };
                }
                const u = round4(proj.u);
                const v = round4(proj.v);
                const world = local?.world ?? proj.world;
                setGizmoDragReadout(
                  formatHandleDragReadout(
                    h,
                    world,
                    `u=${u.toFixed(2)} v=${v.toFixed(2)}`,
                  ),
                );
                setPlot3dItems((prev) =>
                  prev.map((it) =>
                    it.id === h.itemId && it.kind === "parametricSurface"
                      ? {
                          ...it,
                          diff: {
                            ...diff,
                            points: diff.points.map((p) =>
                              p.id === h.pointId ? { ...p, u, v } : p,
                            ),
                          },
                        }
                      : it,
                  ),
                );
              }
            } else if (
              h.kind === "surfaceLineVertex" &&
              targetItem.kind === "surface"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const integ = ensured.integration!;
              const nx = round4(targetWorld.x);
              const ny = round4(targetWorld.y);
              setGizmoDragReadout(
                formatHandleDragReadout(h, { x: nx, y: ny, z: 0 }),
              );
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "surface"
                    ? {
                        ...it,
                        integration: {
                          ...integ,
                          lineIntegral: {
                            ...integ.lineIntegral,
                            vertices: integ.lineIntegral.vertices.map(
                              (vt, i) =>
                                i === h.index ? { x: nx, y: ny } : vt,
                            ),
                          },
                        },
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "surfaceLineBound" &&
              targetItem.kind === "surface"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const integ = ensured.integration!;
              const li = integ.lineIntegral;
              const pts: Vec3[] = [];
              if (li.mode === "polyline") {
                for (const vt of li.vertices)
                  pts.push({ x: vt.x, y: vt.y, z: 0.02 });
              } else {
                const pf = calc3d.surfaceLineParamFns.get(ensured.id);
                if (pf) {
                  for (let i = 0; i <= 80; i++) {
                    const t = li.tMin + (i / 80) * (li.tMax - li.tMin);
                    const px = pf.fx(t);
                    const py = pf.fy(t);
                    if (Number.isFinite(px) && Number.isFinite(py))
                      pts.push({ x: px, y: py, z: 0.02 });
                  }
                }
              }
              const proj = projectPointOntoPolyline3D(targetWorld, pts);
              if (proj) {
                const f = round4(proj.fraction);
                setGizmoDragReadout(
                  formatHandleDragReadout(h, proj.world, `s=${f.toFixed(3)}`),
                );
                setPlot3dItems((prev) =>
                  prev.map((it) =>
                    it.id === h.itemId && it.kind === "surface"
                      ? {
                          ...it,
                          integration: {
                            ...integ,
                            lineIntegral: {
                              ...li,
                              ...(h.bound === "a"
                                ? { boundA: f }
                                : { boundB: f }),
                            },
                          },
                        }
                      : it,
                  ),
                );
              }
            } else if (
              h.kind === "surfaceDoublePolyVertex" &&
              targetItem.kind === "surface"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const integ = ensured.integration!;
              const nx = round4(targetWorld.x);
              const ny = round4(targetWorld.y);
              setGizmoDragReadout(
                formatHandleDragReadout(h, { x: nx, y: ny, z: 0 }),
              );
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "surface"
                    ? {
                        ...it,
                        integration: {
                          ...integ,
                          doubleIntegral: {
                            ...integ.doubleIntegral,
                            polygon: integ.doubleIntegral.polygon.map(
                              (vt, i) =>
                                i === h.index ? { x: nx, y: ny } : vt,
                            ),
                          },
                        },
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "surfaceScalarPolyVertex" &&
              targetItem.kind === "surface"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const integ = ensured.integration!;
              const nx = round4(targetWorld.x);
              const ny = round4(targetWorld.y);
              setGizmoDragReadout(
                formatHandleDragReadout(h, { x: nx, y: ny, z: 0 }),
              );
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "surface"
                    ? {
                        ...it,
                        integration: {
                          ...integ,
                          surfaceIntegral: {
                            ...integ.surfaceIntegral,
                            polygon: integ.surfaceIntegral.polygon.map(
                              (vt, i) =>
                                i === h.index ? { x: nx, y: ny } : vt,
                            ),
                          },
                        },
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "paramSurfaceVolumeCorner" &&
              targetItem.kind === "parametricSurface"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const integ = ensured.integration!;
              const vi = integ.volumeIntegral;
              const nextVi =
                h.corner === "min"
                  ? {
                      ...vi,
                      xMin: round4(Math.min(targetWorld.x, vi.xMax - 0.1)),
                      yMin: round4(Math.min(targetWorld.y, vi.yMax - 0.1)),
                      zMin: round4(Math.min(targetWorld.z, vi.zMax - 0.1)),
                    }
                  : {
                      ...vi,
                      xMax: round4(Math.max(targetWorld.x, vi.xMin + 0.1)),
                      yMax: round4(Math.max(targetWorld.y, vi.yMin + 0.1)),
                      zMax: round4(Math.max(targetWorld.z, vi.zMin + 0.1)),
                    };
              setGizmoDragReadout(formatHandleDragReadout(h, targetWorld));
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "parametricSurface"
                    ? {
                        ...it,
                        integration: { ...integ, volumeIntegral: nextVi },
                      }
                    : it,
                ),
              );
            } else if (
              (h.kind === "curveDiffPoint" ||
                h.kind === "curveIntegralBound") &&
              targetItem.kind === "curve"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const posFn = calc3d.curvePosFns.get(ensured.id);
              if (posFn) {
                const proj = projectPointOntoCurve3D(
                  targetWorld,
                  posFn,
                  ensured.tMin,
                  ensured.tMax,
                );
                if (proj) {
                  const tVal = round4(proj.t);
                  setGizmoDragReadout(
                    formatHandleDragReadout(
                      h,
                      proj.world,
                      `t=${tVal.toFixed(3)}`,
                    ),
                  );
                  if (h.kind === "curveDiffPoint") {
                    const diff = ensured.diff!;
                    setPlot3dItems((prev) =>
                      prev.map((it) =>
                        it.id === h.itemId && it.kind === "curve"
                          ? {
                              ...it,
                              diff: {
                                ...diff,
                                points: diff.points.map((pt) =>
                                  pt.id === h.pointId ? { ...pt, t: tVal } : pt,
                                ),
                              },
                            }
                          : it,
                      ),
                    );
                  } else {
                    const integ = ensured.integration!;
                    setPlot3dItems((prev) =>
                      prev.map((it) =>
                        it.id === h.itemId && it.kind === "curve"
                          ? {
                              ...it,
                              integration: {
                                ...integ,
                                ...(h.bound === "a"
                                  ? { tA: tVal }
                                  : { tB: tVal }),
                              },
                            }
                          : it,
                      ),
                    );
                  }
                }
              }
            } else if (
              h.kind === "vector3dOrigin" &&
              targetItem.kind === "vector"
            ) {
              const nx = round4(targetWorld.x);
              const ny = round4(targetWorld.y);
              const nz = round4(targetWorld.z);
              setGizmoDragReadout(
                formatHandleDragReadout(h, { x: nx, y: ny, z: nz }),
              );
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "vector"
                    ? { ...it, originX: nx, originY: ny, originZ: nz }
                    : it,
                ),
              );
            } else if (
              h.kind === "vector3dTip" &&
              targetItem.kind === "vector"
            ) {
              const nvx = round4(targetWorld.x - targetItem.originX);
              const nvy = round4(targetWorld.y - targetItem.originY);
              const nvz = round4(targetWorld.z - targetItem.originZ);
              setGizmoDragReadout(
                formatHandleDragReadout(
                  h,
                  {
                    x: targetItem.originX + nvx,
                    y: targetItem.originY + nvy,
                    z: targetItem.originZ + nvz,
                  },
                  `(${nvx.toFixed(2)}, ${nvy.toFixed(2)}, ${nvz.toFixed(2)})`,
                ),
              );
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "vector"
                    ? { ...it, vx: nvx, vy: nvy, vz: nvz }
                    : it,
                ),
              );
            } else if (h.kind === "pdeProbe" && targetItem.kind === "pde") {
              const n = pdeWorldToNormalized(targetItem.domain, targetWorld);
              setGizmoDragReadout(formatHandleDragReadout(h, targetWorld));
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "pde"
                    ? {
                        ...it,
                        probes: it.probes.map((p) =>
                          p.id === h.probeId
                            ? { ...p, u: n.u, v: n.v, w: n.w }
                            : p,
                        ),
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "pdeSlice" &&
              targetItem.kind === "pde" &&
              targetItem.dimension === 3
            ) {
              const n = pdeWorldToNormalized(targetItem.domain, targetWorld);
              const off = h.axis === "x" ? n.u : h.axis === "y" ? n.v : n.w;
              setGizmoDragReadout(
                formatHandleDragReadout(
                  h,
                  targetWorld,
                  `${Math.round(off * 100)}%`,
                ),
              );
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "pde"
                    ? {
                        ...it,
                        visual: {
                          ...it.visual,
                          slicePlanes: {
                            ...it.visual.slicePlanes,
                            [h.axis]: {
                              ...it.visual.slicePlanes[h.axis],
                              offset: off,
                            },
                          },
                        },
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "vectorFieldOdeIC" &&
              targetItem.kind === "quiver" &&
              targetItem.dynamicalSystem
            ) {
              const ds = targetItem.dynamicalSystem;
              const nx = round4(targetWorld.x);
              const ny = round4(targetWorld.y);
              const nz = round4(targetWorld.z);
              setGizmoDragReadout(
                formatHandleDragReadout(h, { x: nx, y: ny, z: nz }),
              );
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId &&
                  it.kind === "quiver" &&
                  it.dynamicalSystem
                    ? {
                        ...it,
                        dynamicalSystem: {
                          ...ds,
                          initialConditions: ds.initialConditions.map((c) =>
                            c.id === h.icId ? { ...c, x: nx, y: ny, z: nz } : c,
                          ),
                        },
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "vectorFieldPoincareCenter" &&
              targetItem.kind === "quiver" &&
              targetItem.dynamicalSystem
            ) {
              const ds = targetItem.dynamicalSystem;
              const pc = ds.poincare ?? makeDefaultPoincare3D();
              const nx = round4(targetWorld.x);
              const ny = round4(targetWorld.y);
              const nz = round4(targetWorld.z);
              setGizmoDragReadout(
                formatHandleDragReadout(h, { x: nx, y: ny, z: nz }),
              );
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId &&
                  it.kind === "quiver" &&
                  it.dynamicalSystem
                    ? {
                        ...it,
                        dynamicalSystem: {
                          ...ds,
                          poincare: { ...pc, center: { x: nx, y: ny, z: nz } },
                        },
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "vectorFieldPoincareNormal" &&
              targetItem.kind === "quiver" &&
              targetItem.dynamicalSystem
            ) {
              const ds = targetItem.dynamicalSystem;
              const pc = ds.poincare ?? makeDefaultPoincare3D();
              const dx = targetWorld.x - pc.center.x;
              const dy = targetWorld.y - pc.center.y;
              const dz = targetWorld.z - pc.center.z;
              const len = Math.hypot(dx, dy, dz);
              if (len > 1e-4) {
                const nVec = {
                  x: round4(dx / len),
                  y: round4(dy / len),
                  z: round4(dz / len),
                };
                setGizmoDragReadout(formatHandleDragReadout(h, nVec));
                setPlot3dItems((prev) =>
                  prev.map((it) =>
                    it.id === h.itemId &&
                    it.kind === "quiver" &&
                    it.dynamicalSystem
                      ? {
                          ...it,
                          dynamicalSystem: {
                            ...ds,
                            poincare: { ...pc, normal: nVec },
                          },
                        }
                      : it,
                  ),
                );
              }
            } else if (
              h.kind === "vectorFieldDiffPoint" &&
              targetItem.kind === "quiver"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const diff = ensured.diff!;
              const nextPos: Vec3 = {
                x: round4(targetWorld.x),
                y: round4(targetWorld.y),
                z: round4(targetWorld.z),
              };
              setGizmoDragReadout(formatHandleDragReadout(h, nextPos));
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "quiver"
                    ? {
                        ...it,
                        diff: {
                          ...diff,
                          points: diff.points.map((pt) =>
                            pt.id === h.pointId
                              ? { ...pt, position: nextPos }
                              : pt,
                          ),
                        },
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "vectorFieldLineVertex" &&
              targetItem.kind === "quiver"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const integ = ensured.integration!;
              const nextPos: Vec3 = {
                x: round4(targetWorld.x),
                y: round4(targetWorld.y),
                z: round4(targetWorld.z),
              };
              setGizmoDragReadout(formatHandleDragReadout(h, nextPos));
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "quiver"
                    ? {
                        ...it,
                        integration: {
                          ...integ,
                          lineIntegral: {
                            ...integ.lineIntegral,
                            vertices: integ.lineIntegral.vertices.map(
                              (vt, i) => (i === h.index ? nextPos : vt),
                            ),
                          },
                        },
                      }
                    : it,
                ),
              );
            } else if (
              h.kind === "vectorFieldLineBound" &&
              targetItem.kind === "quiver"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const integ = ensured.integration!;
              const li = integ.lineIntegral;
              const pts: Vec3[] = [];
              if (li.mode === "polyline") {
                pts.push(...li.vertices);
              } else {
                const pf = calc3d.vfLineParamFns.get(ensured.id);
                if (pf) {
                  for (let i = 0; i <= 80; i++) {
                    const t = li.tMin + (i / 80) * (li.tMax - li.tMin);
                    const pt = { x: pf.fx(t), y: pf.fy(t), z: pf.fz(t) };
                    if (
                      Number.isFinite(pt.x) &&
                      Number.isFinite(pt.y) &&
                      Number.isFinite(pt.z)
                    )
                      pts.push(pt);
                  }
                }
              }
              const proj = projectPointOntoPolyline3D(targetWorld, pts);
              if (proj) {
                const f = round4(proj.fraction);
                setGizmoDragReadout(
                  formatHandleDragReadout(h, proj.world, `s=${f.toFixed(3)}`),
                );
                setPlot3dItems((prev) =>
                  prev.map((it) =>
                    it.id === h.itemId && it.kind === "quiver"
                      ? {
                          ...it,
                          integration: {
                            ...integ,
                            lineIntegral: {
                              ...li,
                              ...(h.bound === "a"
                                ? { boundA: f }
                                : { boundB: f }),
                            },
                          },
                        }
                      : it,
                  ),
                );
              }
            } else if (
              h.kind === "vectorFieldVolumeCorner" &&
              targetItem.kind === "quiver"
            ) {
              const ensured = ensureItemCalculusDefaults3D(targetItem);
              const integ = ensured.integration!;
              const vi = integ.volumeIntegral;
              const nextVi =
                h.corner === "min"
                  ? {
                      ...vi,
                      xMin: round4(Math.min(targetWorld.x, vi.xMax - 0.1)),
                      yMin: round4(Math.min(targetWorld.y, vi.yMax - 0.1)),
                      zMin: round4(Math.min(targetWorld.z, vi.zMax - 0.1)),
                    }
                  : {
                      ...vi,
                      xMax: round4(Math.max(targetWorld.x, vi.xMin + 0.1)),
                      yMax: round4(Math.max(targetWorld.y, vi.yMin + 0.1)),
                      zMax: round4(Math.max(targetWorld.z, vi.zMin + 0.1)),
                    };
              setGizmoDragReadout(formatHandleDragReadout(h, targetWorld));
              setPlot3dItems((prev) =>
                prev.map((it) =>
                  it.id === h.itemId && it.kind === "quiver"
                    ? {
                        ...it,
                        integration: { ...integ, volumeIntegral: nextVi },
                      }
                    : it,
                ),
              );
            }
          }
        } else if (d3.kind === "complexContourVertex") {
          const ray = screenToRay3D(
            pos.x,
            pos.y,
            displayCamera3d,
            canvasSize.width,
            canvasSize.height,
          );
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
          const ray = screenToRay3D(
            pos.x,
            pos.y,
            displayCamera3d,
            canvasSize.width,
            canvasSize.height,
          );
          const hit = intersectRayPlaneZ(ray.origin, ray.dir, d3.zPlane);
          if (hit) {
            setComplexContours((prev) =>
              prev.map((c) =>
                c.id === d3.contourId
                  ? { ...c, center: { re: hit.x, im: hit.y } }
                  : c,
              ),
            );
          }
        } else if (d3.kind === "complexContourRadius") {
          const ray = screenToRay3D(
            pos.x,
            pos.y,
            displayCamera3d,
            canvasSize.width,
            canvasSize.height,
          );
          const hit = intersectRayPlaneZ(ray.origin, ray.dir, d3.zPlane);
          if (hit) {
            setComplexContours((prev) =>
              prev.map((c) =>
                c.id === d3.contourId
                  ? {
                      ...c,
                      radius: Math.max(
                        0.08,
                        Math.hypot(hit.x - c.center.re, hit.y - c.center.im),
                      ),
                    }
                  : c,
              ),
            );
          }
        }
        return;
      }

      // Contextual hover tracking for 3D inspection points and active transform gizmo handles
      if (workspaceTab === "3d") {
        const { viewProj } = getViewProjectionMatrix(
          displayCamera3d,
          canvasSize.width,
          canvasSize.height,
          false,
          effectiveBounds3d,
        );
        const gz = activeGizmoOriginRef.current;
        let nextHoverHandle: SelectedHandle3D | null = null;
        let nextHoverAxis: GizmoAxisHandle | null = null;

        // 1. Check currently displayed gizmo arrows first for seamless hover handoff from marker to axis handle
        let insideActiveGizmoArea = false;
        if (gz && !isCurveBoundHandle3D(gz.handle)) {
          const hov = pickGizmoHandle(
            pos,
            gz.origin,
            gz.scale,
            viewProj,
            canvasSize.width,
            canvasSize.height,
            gz.config,
          );
          if (hov) {
            nextHoverHandle = gz.handle;
            nextHoverAxis = hov;
            insideActiveGizmoArea = true;
          } else {
            insideActiveGizmoArea = isPointerInGizmoArea(
              pos,
              gz.origin,
              gz.scale,
              viewProj,
              canvasSize.width,
              canvasSize.height,
              gz.config,
            );
          }
        }

        // 2. Otherwise check selectable handles (e.g. inspection points) under cursor
        if (!nextHoverHandle) {
          const selectable = collectSelectableHandles3D(
            plot3dItems,
            calc3d.results.diffPoints,
            calc3d.results.curveDiffPoints,
            (it) => calc3d.curvePosFns.get(it.id) ?? null,
            (it) => calc3d.surfaceLineParamFns.get(it.id) ?? null,
            (it) => calc3d.vfLineParamFns.get(it.id) ?? null,
            pdeJobs.solutions,
          );
          let bestDist = 17;
          for (const cand of selectable) {
            if (isCurveBoundHandle3D(cand.handle)) continue;
            const sc = projectWorldToScreen(
              cand.world,
              viewProj,
              canvasSize.width,
              canvasSize.height,
            );
            if (!sc) continue;
            const dist = Math.hypot(sc.x - pos.x, sc.y - pos.y);
            if (dist < bestDist) {
              bestDist = dist;
              nextHoverHandle = cand.handle;
            }
          }
        }

        // 3. Keep the active hovered gizmo visible while the pointer stays within the gizmo area
        if (
          !nextHoverHandle &&
          insideActiveGizmoArea &&
          gz &&
          !isCurveBoundHandle3D(gz.handle)
        ) {
          nextHoverHandle = gz.handle;
        }

        setHoveredHandle3d((prev) =>
          handlesEqual3D(prev, nextHoverHandle) ? prev : nextHoverHandle,
        );
        setHoveredGizmoHandle3d((prev) =>
          prev === nextHoverAxis ? prev : nextHoverAxis,
        );

        // 3. Critical point marker hover (yields priority to gizmo/inspection handles)
        let nextHoverCp: { itemId: string; cpId: string } | null = null;
        if (!nextHoverHandle && !nextHoverAxis && criticalPoints3d.size > 0) {
          let bestCpDist = 14;
          for (const [itemId, cps] of criticalPoints3d) {
            for (const cp of cps) {
              const sc = projectWorldToScreen(
                { x: cp.x, y: cp.y, z: cp.z },
                viewProj,
                canvasSize.width,
                canvasSize.height,
              );
              if (!sc) continue;
              const d = Math.hypot(sc.x - pos.x, sc.y - pos.y);
              if (d < bestCpDist) {
                bestCpDist = d;
                nextHoverCp = { itemId, cpId: cp.id };
              }
            }
          }
        }
        setHoveredCriticalPoint3d((prev) =>
          prev?.itemId === nextHoverCp?.itemId &&
          prev?.cpId === nextHoverCp?.cpId
            ? prev
            : nextHoverCp,
        );
      } else {
        if (hoveredHandle3d !== null) setHoveredHandle3d(null);
        if (hoveredGizmoHandle3d !== null) setHoveredGizmoHandle3d(null);
        if (hoveredCriticalPoint3d !== null) setHoveredCriticalPoint3d(null);
      }

      if (
        mode3d === "inspect" &&
        !isInteracting3dRef.current &&
        !drag3dRef.current
      ) {
        const ray = screenToRay3D(
          pos.x,
          pos.y,
          displayCamera3d,
          canvasSize.width,
          canvasSize.height,
        );
        const rawHit = pickScene3D(
          ray.origin,
          ray.dir,
          scene3dPickRef.current.surfaces,
          scene3dPickRef.current.curves,
        );
        const hit =
          rawHit && activeAxisScaling3d
            ? {
                ...rawHit,
                world: displayToMath3D(rawHit.world, activeAxisScaling3d),
              }
            : rawHit;
        setHoverHit3d((prev) => (prev === null && hit === null ? prev : hit));
      } else if (hoverHit3d) {
        setHoverHit3d(null);
      }
      return;
    }

    if (pointerMoved) {
      schedule2dPointerRender();
      if (coordSystem === "complex") {
        complexHoverListenerRef.current?.(pos);
      } else if (!dragRef.current && criticalPoints2d.size > 0) {
        // Yield priority to bivariate inspection points if pointer is directly over one
        let overInspectPt = false;
        for (const item of activeVisualizations) {
          if (
            !item.visible ||
            (item.kind !== "contour" && item.kind !== "quiver") ||
            (item.kind === "contour" && !isBivariateDiffEnabled(item))
          ) {
            continue;
          }
          const pts = item.inspectionPoints;
          if (!pts) continue;
          for (const pt of pts) {
            if (!pt.visible) continue;
            const sc = worldToScreen(pt.x, pt.y, transform);
            if (Math.hypot(sc.x - pos.x, sc.y - pos.y) < 12) {
              overInspectPt = true;
              break;
            }
          }
          if (overInspectPt) break;
        }
        let nextHoverCp2d: { itemId: string; cpId: string } | null = null;
        if (!overInspectPt) {
          let bestDist = 14;
          for (const [itemId, cps] of criticalPoints2d) {
            for (const cp of cps) {
              const sc = worldToScreen(cp.x, cp.y, transform);
              const d = Math.hypot(sc.x - pos.x, sc.y - pos.y);
              if (d < bestDist) {
                bestDist = d;
                nextHoverCp2d = { itemId, cpId: cp.id };
              }
            }
          }
        }
        setHoveredCriticalPoint2d((prev) =>
          prev?.itemId === nextHoverCp2d?.itemId &&
          prev?.cpId === nextHoverCp2d?.cpId
            ? prev
            : nextHoverCp2d,
        );
      } else if (hoveredCriticalPoint2d !== null) {
        setHoveredCriticalPoint2d(null);
      }

      if (
        coordSystem === "cartesian" &&
        vectorItems.length > 0 &&
        !dragRef.current
      ) {
        const vHit = hitTestVectorHandle(pos.x, pos.y, vectorItems, transform);
        setHoveredVectorHandle((prev) =>
          prev?.vectorId === vHit?.vectorId && prev?.part === vHit?.part
            ? prev
            : vHit,
        );
      } else if (hoveredVectorHandle !== null && !dragRef.current) {
        setHoveredVectorHandle(null);
      }

      if (
        coordSystem === "cartesian" &&
        nonlinearSystems.length > 0 &&
        !dragRef.current
      ) {
        const nlHit = hitTestNonlinearSolution(
          pos.x,
          pos.y,
          nonlinearSystems,
          nonlinearResults,
          transform,
        );
        setHoveredNonlinearHit((prev) =>
          prev?.systemId === nlHit?.systemId &&
          prev?.solutionId === nlHit?.solutionId &&
          Math.abs((prev?.screenX ?? 0) - (nlHit?.screenX ?? 0)) < 0.5 &&
          Math.abs((prev?.screenY ?? 0) - (nlHit?.screenY ?? 0)) < 0.5
            ? prev
            : nlHit,
        );
      } else if (hoveredNonlinearHit !== null && !dragRef.current) {
        setHoveredNonlinearHit(null);
      }
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const downPos = pointerDownPosRef.current;
    if (
      !isDragging2d &&
      downPos &&
      Math.hypot(pos.x - downPos.x, pos.y - downPos.y) > 3
    ) {
      setIsDragging2d(true);
    }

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
    } else if (drag.kind === "complexNumber") {
      const w = screenToWorld(pos.x, pos.y, transform);
      setComplexNumbers((prev) =>
        prev.map((n) =>
          n.id === drag.numberId && !n.linked
            ? { ...n, value: { re: w.x, im: w.y } }
            : n,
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
          c.id === drag.contourId ? { ...c, center: { re: w.x, im: w.y } } : c,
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
    } else if (drag.kind === "bivariateInspect") {
      const w = screenToWorld(pos.x, pos.y, transform);
      const nx = Number(w.x.toFixed(4));
      const ny = Number(w.y.toFixed(4));
      const updater = (prev: VisualizationItem[]) => {
        let changed = false;
        const next = prev.map((item) => {
          if (
            item.id !== drag.functionId ||
            (item.kind !== "contour" && item.kind !== "quiver")
          ) {
            return item;
          }
          const pts = item.inspectionPoints ?? [];
          const idx = pts.findIndex((pt) => pt.id === drag.pointId);
          if (idx === -1) return item;
          const pt = pts[idx];
          if (pt.x === nx && pt.y === ny) return item;
          changed = true;
          const nextPts = pts.slice();
          nextPts[idx] = { ...pt, x: nx, y: ny };
          return { ...item, inspectionPoints: nextPts };
        });
        return changed ? next : prev;
      };
      if (coordSystem === "polar") {
        setPolarVisualizations(
          (prev) =>
            updater(prev as VisualizationItem[]) as PolarVisualizationItem[],
        );
      } else {
        setVisualizations(updater);
      }
    } else if (drag.kind === "bivariateIntegration") {
      const w = screenToWorld(pos.x, pos.y, transform);
      const updater = (prev: VisualizationItem[]) => {
        let changed = false;
        const next = prev.map((item) => {
          if (
            item.id !== drag.handle.itemId ||
            item.kind !== "contour" ||
            !item.integration
          ) {
            return item;
          }
          const updatedInteg = applyBivariateIntegrationHandleDrag(
            item.integration,
            drag.handle,
            w.x,
            w.y,
            params.values,
          );
          if (updatedInteg === item.integration) return item;
          changed = true;
          return { ...item, integration: updatedInteg };
        });
        return changed ? next : prev;
      };
      if (coordSystem === "polar") {
        setPolarVisualizations(
          (prev) =>
            updater(prev as VisualizationItem[]) as PolarVisualizationItem[],
        );
      } else {
        setVisualizations(updater);
      }
    } else if (drag.kind === "odeIC") {
      const w = screenToWorld(pos.x, pos.y, transform);
      const nx = Number(w.x.toFixed(4));
      const ny = Number(w.y.toFixed(4));
      setVisualizations((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== drag.itemId) return item;
          if (item.kind === "function" && item.ode?.enabled) {
            const odeCfg = resolveRealFunctionOde(item.ode);
            const idx = odeCfg.initialConditions.findIndex(
              (c) => c.id === drag.icId,
            );
            if (idx === -1) return item;
            const ic = odeCfg.initialConditions[idx];
            if (ic.x === nx && ic.y === ny) return item;
            changed = true;
            const nextIcs = odeCfg.initialConditions.slice();
            nextIcs[idx] = { ...ic, x: nx, y: ny };
            return {
              ...item,
              ode: { ...odeCfg, initialConditions: nextIcs },
            };
          }
          if (item.kind === "quiver" && item.dynamicalSystem?.enabled) {
            const dynSys = resolveVectorFieldDynamicalSystem(
              item.dynamicalSystem,
            );
            const idx = dynSys.initialConditions.findIndex(
              (c) => c.id === drag.icId,
            );
            if (idx === -1) return item;
            const ic = dynSys.initialConditions[idx];
            if (ic.x === nx && ic.y === ny) return item;
            changed = true;
            const nextIcs = dynSys.initialConditions.slice();
            nextIcs[idx] = { ...ic, x: nx, y: ny };
            return {
              ...item,
              dynamicalSystem: { ...dynSys, initialConditions: nextIcs },
            };
          }
          if (item.kind === "discreteMap") {
            const idx = item.initialConditions.findIndex(
              (c) => c.id === drag.icId,
            );
            if (idx === -1) return item;
            const ic = item.initialConditions[idx];
            if (ic.x === nx && ic.y === ny) return item;
            changed = true;
            const nextIcs = item.initialConditions.slice();
            nextIcs[idx] = { ...ic, x: nx, y: ny };
            return { ...item, initialConditions: nextIcs };
          }
          if (item.kind === "higherOrderOde") {
            const idx = item.initialConditions.findIndex(
              (c) => c.id === drag.icId,
            );
            if (idx === -1) return item;
            const ic = item.initialConditions[idx];
            const parsed = higherOrderOdeParsed.get(item.id);
            const effectiveOrder = parsed?.hasExplicitLhs
              ? parsed.order
              : clampOdeOrder(item.order);
            const vals = resizeHigherOrderValues(ic.values, effectiveOrder);
            const [phaseX, phaseY] = clampPhaseAxes(
              item.phaseAxes,
              effectiveOrder,
            );
            const isPhaseOnly =
              item.viewMode === "phase" && effectiveOrder >= 2;
            const nextIcs = item.initialConditions.slice();
            if (isPhaseOnly) {
              if (vals[phaseX] === nx && vals[phaseY] === ny) return item;
              vals[phaseX] = nx;
              vals[phaseY] = ny;
              nextIcs[idx] = { ...ic, values: vals };
            } else {
              if (ic.x0 === nx && vals[0] === ny) return item;
              vals[0] = ny;
              nextIcs[idx] = { ...ic, x0: nx, values: vals };
            }
            changed = true;
            return { ...item, initialConditions: nextIcs };
          }
          return item;
        });
        return changed ? next : prev;
      });
    } else if (drag.kind === "vectorHandle") {
      const w = screenToWorld(pos.x, pos.y, transform);
      const wx = Number(w.x.toFixed(4));
      const wy = Number(w.y.toFixed(4));
      setVisualizations((prev) =>
        prev.map((item) => {
          if (item.id !== drag.vectorId || item.kind !== "vector") return item;
          if (drag.part === "origin") {
            if (item.originX === wx && item.originY === wy) return item;
            return { ...item, originX: wx, originY: wy };
          }
          const nvx = Number((w.x - item.originX).toFixed(4));
          const nvy = Number((w.y - item.originY).toFixed(4));
          if (item.vx === nvx && item.vy === nvy) return item;
          return { ...item, vx: nvx, vy: nvy };
        }),
      );
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pos = getLocalPos(e);
    if (is3DViewport) {
      const d3 = drag3dRef.current;
      drag3dRef.current = null;
      setActiveInteraction3d(null);
      endInteraction3d();
      setActiveGizmoHandle3d(null);
      setGizmoDragReadout(null);
      pointerDownPosRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (d3 && d3.kind === "orbit" && d3.allowClickPin) {
        const moved = Math.hypot(pos.x - d3.startX, pos.y - d3.startY);
        if (moved <= 5) {
          if (workspaceTab === "complex" && complexDim === "3d") {
            const { viewProj } = getViewProjectionMatrix(
              displayCamera3d,
              canvasSize.width,
              canvasSize.height,
              false,
              effectiveBounds3d,
            );
            const cEval = activeCompiledComplex?.evaluator;
            const strictClip = true;
            const evalZ = (re: number, im: number) => {
              if (!cEval) return 0;
              const h = evaluateComplexHeight(
                cEval({ re, im }),
                complex3dConfig.heightMode,
                complex3dConfig.heightScale,
                complex3dConfig.clampMax,
              ).height;
              return strictClip
                ? Math.max(
                    effectiveBounds3d.zMin,
                    Math.min(effectiveBounds3d.zMax, h),
                  )
                : h;
            };

            if (mode3d !== "edit" && complexMode !== "fractal") {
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

            const ray = screenToRay3D(
              pos.x,
              pos.y,
              displayCamera3d,
              canvasSize.width,
              canvasSize.height,
            );
            const hit = pickScene3D(
              ray.origin,
              ray.dir,
              scene3dPickRef.current.surfaces,
              scene3dPickRef.current.curves,
            );
            const planeHit =
              hit?.world ?? intersectRayPlaneZ(ray.origin, ray.dir, 0);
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
                      color:
                        DEFAULT_CURVE_COLORS[
                          prev.length % DEFAULT_CURVE_COLORS.length
                        ],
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
            const ray = screenToRay3D(
              pos.x,
              pos.y,
              displayCamera3d,
              canvasSize.width,
              canvasSize.height,
            );
            const rawHit = pickScene3D(
              ray.origin,
              ray.dir,
              scene3dPickRef.current.surfaces,
              scene3dPickRef.current.curves,
            );
            const hit =
              rawHit && activeAxisScaling3d
                ? {
                    ...rawHit,
                    world: displayToMath3D(rawHit.world, activeAxisScaling3d),
                  }
                : rawHit;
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
          } else if (workspaceTab === "3d" && mode3d === "orbit") {
            // Click an equilibrium stability marker to select & expand its 3x3 Jacobian readout
            if (ode3dEquilibria.size > 0) {
              const { viewProj } = getViewProjectionMatrix(
                displayCamera3d,
                canvasSize.width,
                canvasSize.height,
                false,
                effectiveBounds3d,
              );
              let bestEq: { itemId: string; eqIndex: number } | null = null;
              let bestDist = 14;
              for (const [itemId, eqs] of ode3dEquilibria) {
                for (let idx = 0; idx < eqs.length; idx++) {
                  const eq = eqs[idx];
                  const sc = projectWorldToScreen(
                    { x: eq.x, y: eq.y, z: eq.z },
                    viewProj,
                    canvasSize.width,
                    canvasSize.height,
                  );
                  if (!sc) continue;
                  const dist = Math.hypot(sc.x - pos.x, sc.y - pos.y);
                  if (dist < bestDist) {
                    bestDist = dist;
                    bestEq = { itemId, eqIndex: idx };
                  }
                }
              }
              if (bestEq) {
                setSelectedEquilibrium3d((prev) =>
                  prev?.itemId === bestEq!.itemId &&
                  prev?.eqIndex === bestEq!.eqIndex
                    ? null
                    : bestEq,
                );
                if (selectedPlot3dId !== bestEq.itemId) {
                  setSelectedPlot3dId(bestEq.itemId);
                }
              }
            }
          } else if (workspaceTab === "3d" && mode3d === "edit") {
            // In edit mode, clicking empty surface adds a vertex to the selected object's active polyline path
            const ray = screenToRay3D(
              pos.x,
              pos.y,
              displayCamera3d,
              canvasSize.width,
              canvasSize.height,
            );
            const rawHit = pickScene3D(
              ray.origin,
              ray.dir,
              scene3dPickRef.current.surfaces,
              scene3dPickRef.current.curves,
            );
            const rawPlaneHit =
              rawHit?.world ?? intersectRayPlaneZ(ray.origin, ray.dir, 0);
            const planeHit =
              rawPlaneHit && activeAxisScaling3d
                ? displayToMath3D(rawPlaneHit, activeAxisScaling3d)
                : rawPlaneHit;
            if (planeHit && selectedPlot3dId) {
              setPlot3dItems((prev) =>
                prev.map((raw) => {
                  if (raw.id !== selectedPlot3dId) return raw;
                  if (raw.kind === "surface") {
                    const it = ensureItemCalculusDefaults3D(raw);
                    const integ = it.integration!;
                    if (
                      integ.lineIntegral.enabled &&
                      integ.lineIntegral.mode === "polyline"
                    ) {
                      return {
                        ...it,
                        integration: {
                          ...integ,
                          lineIntegral: {
                            ...integ.lineIntegral,
                            vertices: [
                              ...integ.lineIntegral.vertices,
                              { x: planeHit.x, y: planeHit.y },
                            ],
                          },
                        },
                      };
                    }
                    if (
                      integ.doubleIntegral.enabled &&
                      integ.doubleIntegral.domainMode === "polygon"
                    ) {
                      return {
                        ...it,
                        integration: {
                          ...integ,
                          doubleIntegral: {
                            ...integ.doubleIntegral,
                            polygon: [
                              ...integ.doubleIntegral.polygon,
                              { x: planeHit.x, y: planeHit.y },
                            ],
                          },
                        },
                      };
                    }
                    if (
                      integ.surfaceIntegral.enabled &&
                      integ.surfaceIntegral.domainMode === "polygon"
                    ) {
                      return {
                        ...it,
                        integration: {
                          ...integ,
                          surfaceIntegral: {
                            ...integ.surfaceIntegral,
                            polygon: [
                              ...integ.surfaceIntegral.polygon,
                              { x: planeHit.x, y: planeHit.y },
                            ],
                          },
                        },
                      };
                    }
                  } else if (raw.kind === "quiver") {
                    const it = ensureItemCalculusDefaults3D(raw);
                    const integ = it.integration!;
                    if (
                      integ.lineIntegral.enabled &&
                      integ.lineIntegral.mode === "polyline"
                    ) {
                      return {
                        ...it,
                        integration: {
                          ...integ,
                          lineIntegral: {
                            ...integ.lineIntegral,
                            vertices: [
                              ...integ.lineIntegral.vertices,
                              planeHit,
                            ],
                          },
                        },
                      };
                    }
                  }
                  return raw;
                }),
              );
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
    if (activeVectorHandle !== null) {
      setActiveVectorHandle(null);
    }
    if (isDragging2d) {
      setIsDragging2d(false);
    }

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (e.ctrlKey) return;

    if (!drag || drag.kind !== "pan" || !downPos) return;
    const movedPx = Math.hypot(pos.x - downPos.x, pos.y - downPos.y);
    if (movedPx > 5) return;

    // Short click on a nonlinear solution marker pins/unpins inspection
    if (coordSystem === "cartesian" && nonlinearSystems.length > 0) {
      const nlHit = hitTestNonlinearSolution(
        pos.x,
        pos.y,
        nonlinearSystems,
        nonlinearResults,
        transform,
      );
      if (nlHit) {
        setVisualizations((prev) =>
          prev.map((item) =>
            item.id === nlHit.systemId && item.kind === "nonlinearSystem"
              ? {
                  ...item,
                  pinnedSolutionId:
                    item.pinnedSolutionId === nlHit.solutionId
                      ? null
                      : nlHit.solutionId,
                }
              : item,
          ),
        );
        return;
      }
    }

    // Short click in Complex mode
    if (coordSystem === "complex") {
      if (complexMode === "numbers") {
        let hitNumId: string | null = null;
        let minD = 15;
        for (const entry of resolvedComplexList) {
          if (!entry.object.visible || !entry.value || !cIsFinite(entry.value))
            continue;
          const sc = worldToScreen(entry.value.re, entry.value.im, transform);
          const d = Math.hypot(sc.x - pos.x, sc.y - pos.y);
          if (d < minD) {
            minD = d;
            hitNumId = entry.object.id;
          }
        }
        if (hitNumId) setSelectedComplexNumberId(hitNumId);
        return;
      }
      const w = screenToWorld(pos.x, pos.y, transform);
      const zClick: Complex = { re: w.x, im: w.y };

      // Check feature marker selection first (works in Pan and Inspect modes)
      if (mode !== "contour" && complexMode === "domain") {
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
                  DEFAULT_CURVE_COLORS[
                    prev.length % DEFAULT_CURVE_COLORS.length
                  ],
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
        const hit = hitTestContour(
          complexContours,
          pos.x,
          pos.y,
          transform,
          14,
        );
        if (hit) setSelectedContourId(hit.contourId);
      }
      return;
    }

    // Short click in Inspect mode works across both Cartesian and Polar modes
    if (mode === "inspect") {
      const isInspectable = (
        v: VisualizationItem | PolarVisualizationItem,
      ): v is ContourPlotItem | QuiverFieldItem =>
        v.kind === "contour" || v.kind === "quiver";
      const target =
        (selectedInspectionPoint &&
          activeVisualizations.find(
            (v): v is ContourPlotItem | QuiverFieldItem =>
              isInspectable(v) &&
              v.visible &&
              v.id === selectedInspectionPoint.functionId,
          )) ??
        activeVisualizations.find(
          (v): v is ContourPlotItem | QuiverFieldItem =>
            isInspectable(v) && v.visible && expandedIds.has(v.id),
        ) ??
        activeVisualizations.find(
          (v): v is ContourPlotItem | QuiverFieldItem =>
            isInspectable(v) && v.visible,
        );
      if (!target) return;
      const w = screenToWorld(pos.x, pos.y, transform);
      const nx = Number(w.x.toFixed(3));
      const ny = Number(w.y.toFixed(3));
      if (
        e.shiftKey &&
        selectedInspectionPoint &&
        selectedInspectionPoint.functionId === target.id
      ) {
        updateInspectionPoint(target.id, selectedInspectionPoint.pointId, {
          x: nx,
          y: ny,
        });
        return;
      }
      addInspectionPoint(target.id, nx, ny);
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
        setExpandedIds((prev) =>
          prev.has(hit.functionId) ? prev : new Set(prev).add(hit.functionId),
        );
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
        setExpandedIds((prev) =>
          prev.has(hit.functionId) ? prev : new Set(prev).add(hit.functionId),
        );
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
        setExpandedIds((prev) => {
          const next = new Set(prev);
          next.add(fnA);
          next.add(fnB);
          return next;
        });
        setPendingIntersectFnId(null);
      }
    } else if (mode === "ic") {
      const isOde = (
        v: VisualizationItem,
      ): v is
        | RealFunctionItem
        | QuiverFieldItem
        | DiscreteMapItem
        | HigherOrderOdeItem =>
        (v.kind === "function" && Boolean(v.ode?.enabled)) ||
        v.kind === "discreteMap" ||
        v.kind === "higherOrderOde" ||
        (v.kind === "quiver" && Boolean(v.dynamicalSystem?.enabled));
      const target =
        (selectedOdeIC &&
          visualizations.find(
            (
              v,
            ): v is
              | RealFunctionItem
              | QuiverFieldItem
              | DiscreteMapItem
              | HigherOrderOdeItem =>
              isOde(v) && v.visible && v.id === selectedOdeIC.itemId,
          )) ??
        visualizations.find(
          (
            v,
          ): v is
            | RealFunctionItem
            | QuiverFieldItem
            | DiscreteMapItem
            | HigherOrderOdeItem =>
            isOde(v) && v.visible && expandedIds.has(v.id),
        ) ??
        visualizations.find(
          (
            v,
          ): v is
            | RealFunctionItem
            | QuiverFieldItem
            | DiscreteMapItem
            | HigherOrderOdeItem => isOde(v) && v.visible,
        );
      if (!target) return;
      const w = screenToWorld(pos.x, pos.y, transform);
      const nx = Number(w.x.toFixed(3));
      const ny = Number(w.y.toFixed(3));
      if (target.kind === "higherOrderOde") {
        const parsed = higherOrderOdeParsed.get(target.id);
        const effectiveOrder = parsed?.hasExplicitLhs
          ? parsed.order
          : clampOdeOrder(target.order);
        const [phaseX, phaseY] = clampPhaseAxes(
          target.phaseAxes,
          effectiveOrder,
        );
        const isPhaseOnly = target.viewMode === "phase" && effectiveOrder >= 2;
        if (e.shiftKey && selectedOdeIC && selectedOdeIC.itemId === target.id) {
          const existingIc = target.initialConditions.find(
            (c) => c.id === selectedOdeIC.icId,
          );
          if (existingIc) {
            const vals = resizeHigherOrderValues(
              existingIc.values,
              effectiveOrder,
            );
            if (isPhaseOnly) {
              vals[phaseX] = nx;
              vals[phaseY] = ny;
              updateHigherOrderOdeIC(target.id, existingIc.id, {
                values: vals,
              });
            } else {
              vals[0] = ny;
              updateHigherOrderOdeIC(target.id, existingIc.id, {
                x0: nx,
                values: vals,
              });
            }
          }
          return;
        }
        addHigherOrderOdeIC(target.id, nx, ny);
        return;
      }
      if (e.shiftKey && selectedOdeIC && selectedOdeIC.itemId === target.id) {
        updateOdeIC(target.id, selectedOdeIC.icId, { x: nx, y: ny });
        return;
      }
      addOdeIC(target.id, nx, ny);
    }
  };

  const handlePointerLeave = () => {
    lastPointerRef.current = null;
    if (pointerRenderRafRef.current !== null) {
      window.cancelAnimationFrame(pointerRenderRafRef.current);
      pointerRenderRafRef.current = null;
    }
    if (!dragRef.current && !drag3dRef.current) {
      setHoveredHandle3d(null);
      setHoveredGizmoHandle3d(null);
      setHoveredCriticalPoint3d(null);
      setHoveredCriticalPoint2d(null);
      updatePointerOverlayScreen(null);
      if (!is3DViewport) {
        push2dSceneRef.current(null);
        if (coordSystem === "complex") {
          complexHoverListenerRef.current?.(null);
        }
      }
    }
  };

  // Attach non-passive native wheel listener so preventDefault() never throws
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      lastPointerRef.current = { x, y };
      if (e.ctrlKey) {
        syncModifierKeysState(e.shiftKey, true);
        updatePointerOverlayScreen({ x, y });
        if (is3DRef.current) {
          pulseWheelInteraction3d();
          const snap = latest3dRef.current;
          const { viewProj, eye } = getViewProjectionMatrix(
            snap.displayCamera3d,
            Math.max(1, snap.canvasSize.width),
            Math.max(1, snap.canvasSize.height),
            false,
            snap.effectiveBounds3d,
          );
          const axis = detectNearestAxis3D(
            { x, y },
            snap.effectiveBounds3d,
            snap.axisLayout3d,
            eye,
            viewProj,
            Math.max(1, snap.canvasSize.width),
            Math.max(1, snap.canvasSize.height),
          );
          const factor = Math.exp(e.deltaY * 0.0014);
          if (snap.domainMode3d === "custom") {
            setBounds3d((prev) => scaleBoundsAlongAxis(prev, axis, factor));
          } else {
            setAxisScale3d((prev) => ({
              ...prev,
              [axis]: Math.max(0.12, Math.min(12, prev[axis] * factor)),
            }));
          }
          return;
        }
        const snap2 = latest2dRef.current;
        const axisLayout2d =
          snap2.coordSystem === "polar" ? "cross" : snap2.axisLayout;
        const axis = detectNearestAxis2D(
          { x, y },
          snap2.transform,
          Math.max(1, snap2.canvasSize.width),
          Math.max(1, snap2.canvasSize.height),
          axisLayout2d,
        );
        const factor = Math.exp(-e.deltaY * 0.0014);
        setTransform((prev) =>
          scaleTransformAxisAtPoint(prev, axis, x, y, factor),
        );
        return;
      }
      if (is3DRef.current) {
        pulseWheelInteraction3d();
        setCamera3d((prev) => zoomCamera3D(prev, e.deltaY));
        return;
      }
      const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setTransform((prev) => zoomAtPoint(prev, x, y, zoomFactor));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [
    syncModifierKeysState,
    updatePointerOverlayScreen,
    pulseWheelInteraction3d,
  ]);

  const frameComplexViewport = useCallback(
    (vp: ComplexViewportBounds) => {
      const w = Math.max(1, canvasSize.width);
      const h = Math.max(1, canvasSize.height);
      const xSpan = Math.max(1e-6, vp.xMax - vp.xMin);
      const ySpan = Math.max(1e-6, vp.yMax - vp.yMin);
      const scale = Math.max(4, Math.min(w / xSpan, h / ySpan));
      const cx = 0.5 * (vp.xMin + vp.xMax);
      const cy = 0.5 * (vp.yMin + vp.yMax);
      setTransform({
        scaleX: scale,
        scaleY: scale,
        offsetX: w * 0.5 - cx * scale,
        offsetY: h * 0.5 + cy * scale,
      });
      setBounds3d((prev) => ({
        ...prev,
        xMin: vp.xMin,
        xMax: vp.xMax,
        yMin: vp.yMin,
        yMax: vp.yMax,
      }));
      setCamera3d((prev) => ({
        ...prev,
        target: { x: cx, y: cy, z: prev.target.z },
      }));
    },
    [canvasSize.width, canvasSize.height],
  );

  const handleChangeComplexMode = useCallback(
    (nextMode: ComplexWorkspaceMode) => {
      setComplexMode(nextMode);
      setHoverHit3d(null);
      if (nextMode === "fractal") {
        if (mode === "contour") setMode("pan");
        if (mode3d === "edit") setMode3d("orbit");
        if (!fractalFramedOnceRef.current) {
          fractalFramedOnceRef.current = true;
          frameComplexViewport(complexFractalConfig.recommendedViewport);
        }
      } else if (nextMode === "numbers") {
        if (mode !== "pan") setMode("pan");
        if (mode3d !== "orbit") setMode3d("orbit");
      }
    },
    [
      complexFractalConfig.recommendedViewport,
      frameComplexViewport,
      mode,
      mode3d,
    ],
  );

  const handleAddComplexNumber = useCallback(
    (initial?: Partial<ComplexNumberObject>) => {
      setComplexNumbers((prev) => {
        const id = nextId("cn", idCounterRef);
        const rawLabel = initial?.label
          ? sanitizeComplexLabel(initial.label)
          : "";
        const used = new Set(prev.map((n) => n.label));
        const label =
          rawLabel && !used.has(rawLabel)
            ? rawLabel
            : makeNextComplexLabel(prev);
        const color =
          initial?.color ??
          COMPLEX_NUMBER_PALETTE[prev.length % COMPLEX_NUMBER_PALETTE.length];
        const nextObj: ComplexNumberObject = {
          id,
          label,
          value: initial?.value ?? { re: 1, im: 1 },
          inputForm: initial?.inputForm ?? "cartesian",
          color,
          showVector: initial?.showVector ?? true,
          visible: initial?.visible ?? true,
          linked: initial?.linked ?? null,
        };
        setSelectedComplexNumberId(id);
        return [...prev, nextObj];
      });
    },
    [],
  );

  const handleUpdateComplexNumber = useCallback(
    (id: string, patch: Partial<ComplexNumberObject>) => {
      setComplexNumbers((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          let nextLabel = item.label;
          if (typeof patch.label === "string") {
            const cleaned = sanitizeComplexLabel(patch.label);
            if (cleaned) {
              const dup = prev.some((o) => o.id !== id && o.label === cleaned);
              if (!dup) nextLabel = cleaned;
            }
          }
          return { ...item, ...patch, label: nextLabel };
        }),
      );
    },
    [],
  );

  const handleRemoveComplexNumber = useCallback(
    (id: string) => {
      setComplexNumbers((prev) => {
        const remaining = prev.filter((item) => item.id !== id);
        if (selectedComplexNumberId === id) {
          setSelectedComplexNumberId(remaining[0]?.id ?? null);
        }
        setComplexOpConfig((opPrev) => {
          const fallbackA = remaining[0]?.id ?? "";
          const fallbackB = remaining[1]?.id ?? remaining[0]?.id ?? "";
          return {
            ...opPrev,
            operandAId:
              opPrev.operandAId === id ? fallbackA : opPrev.operandAId,
            operandBId:
              opPrev.operandBId === id ? fallbackB : opPrev.operandBId,
          };
        });
        return remaining;
      });
    },
    [selectedComplexNumberId],
  );

  const handleUnlinkComplexNumber = useCallback(
    (id: string) => {
      const resolved = resolvedComplexMap.get(id);
      const fallbackVal =
        resolved?.value && cIsFinite(resolved.value)
          ? resolved.value
          : { re: 0, im: 0 };
      setComplexNumbers((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                linked: null,
                value: fallbackVal,
              }
            : item,
        ),
      );
    },
    [resolvedComplexMap],
  );

  const handleSaveComplexOpIndependent = useCallback(() => {
    if (!complexOpEval.value || !cIsFinite(complexOpEval.value)) return;
    handleAddComplexNumber({
      value: { ...complexOpEval.value },
      inputForm: "cartesian",
      showVector: true,
      visible: true,
    });
  }, [complexOpEval.value, handleAddComplexNumber]);

  const handleSaveComplexOpLinked = useCallback(() => {
    const val =
      complexOpEval.value && cIsFinite(complexOpEval.value)
        ? { ...complexOpEval.value }
        : { re: 0, im: 0 };
    handleAddComplexNumber({
      value: val,
      inputForm: "cartesian",
      showVector: true,
      visible: true,
      linked: {
        mode: complexOpConfig.mode,
        op: complexOpConfig.op,
        operandAId: complexOpConfig.operandAId,
        operandBId: complexOpConfig.operandBId,
        exponent: { ...complexOpConfig.exponent },
        rootDegree: complexOpConfig.rootDegree,
        branchK: complexOpConfig.branchK,
        expression: complexOpConfig.expression,
      },
    });
  }, [complexOpConfig, complexOpEval.value, handleAddComplexNumber]);

  const handleSelectFractalPreset = useCallback(
    (presetId: string) => {
      const preset = getFractalPresetById(presetId);
      if (!preset) return;
      fractalFramedOnceRef.current = true;
      setComplexFractalConfig((prev) =>
        makeFractalConfigFromPreset(preset, prev),
      );
      frameComplexViewport(preset.config.recommendedViewport);
    },
    [frameComplexViewport],
  );

  const handleResetFractalView = useCallback(() => {
    fractalFramedOnceRef.current = true;
    frameComplexViewport(complexFractalConfig.recommendedViewport);
  }, [complexFractalConfig.recommendedViewport, frameComplexViewport]);

  const handleResetView = () => {
    if (is3DViewport) {
      if (workspaceTab === "complex" && complexMode === "fractal") {
        const vp = complexFractalConfig.recommendedViewport;
        const cx = 0.5 * (vp.xMin + vp.xMax);
        const cy = 0.5 * (vp.yMin + vp.yMax);
        setBounds3d((prev) => ({
          ...prev,
          xMin: vp.xMin,
          xMax: vp.xMax,
          yMin: vp.yMin,
          yMax: vp.yMax,
        }));
        setCamera3d({
          ...DEFAULT_CAMERA_3D,
          target: { x: cx, y: cy, z: DEFAULT_CAMERA_3D.target.z },
        });
        setAxisScale3d({ x: 1, y: 1, z: 1 });
        return;
      }
      setCamera3d(DEFAULT_CAMERA_3D);
      setAxisScale3d({ x: 1, y: 1, z: 1 });
      return;
    }
    if (coordSystem === "complex" && complexMode === "fractal") {
      handleResetFractalView();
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
      if (activeAxisScaling2d) {
        const defBounds = getWorldBounds(
          base,
          canvasSize.width,
          canvasSize.height,
        );
        const safeXMin =
          activeAxisScaling2d.x.mode === "log"
            ? Math.max(0.1, defBounds.xMin)
            : defBounds.xMin;
        const safeXMax =
          activeAxisScaling2d.x.mode === "log"
            ? Math.max(100, defBounds.xMax)
            : defBounds.xMax;
        const safeYMin =
          activeAxisScaling2d.y.mode === "log"
            ? Math.max(0.1, defBounds.yMin)
            : defBounds.yMin;
        const safeYMax =
          activeAxisScaling2d.y.mode === "log"
            ? Math.max(100, defBounds.yMax)
            : defBounds.yMax;
        const dx0 = mathToDisplay(safeXMin, activeAxisScaling2d.x);
        const dx1 = mathToDisplay(safeXMax, activeAxisScaling2d.x);
        const dy0 = mathToDisplay(safeYMin, activeAxisScaling2d.y);
        const dy1 = mathToDisplay(safeYMax, activeAxisScaling2d.y);
        const sx = canvasSize.width / Math.max(1e-6, dx1 - dx0);
        const sy = canvasSize.height / Math.max(1e-6, dy1 - dy0);
        setTransform({
          scaleX: sx,
          scaleY: sy,
          offsetX: -dx0 * sx,
          offsetY: dy1 * sy,
          axisScaling: activeAxisScaling2d,
        });
      } else {
        setTransform(base);
      }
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
      if (mode === "inspect" || mode === "contour" || mode === "ic")
        setMode("pan");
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
        mode === "contour" ||
        mode === "ic")
    ) {
      setMode("pan");
    } else if (
      next === "cartesian" &&
      (mode === "inspect" || mode === "contour" || mode === "ic")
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
      : screenToWorld(
          canvasSize.width * 0.5,
          canvasSize.height * 0.5,
          transform,
        );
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
      const color =
        DEFAULT_CURVE_COLORS[prev.length % DEFAULT_CURVE_COLORS.length];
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
  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addVisualization = (
    kind: Plot2dAddKind,
    options?: Plot2dAddOptions,
  ) => {
    if (kind === "polar") return;
    const isOdeFn = kind === "function" && Boolean(options?.isOde);
    const id = nextId(isOdeFn ? "ode" : kind.slice(0, 3), idCounterRef);
    setVisualizations((prev) => {
      const color =
        DEFAULT_CURVE_COLORS[prev.length % DEFAULT_CURVE_COLORS.length];
      if (kind === "function") {
        const fnCount = prev.filter((v) => v.kind === "function").length;
        const name = FUNCTION_NAMES[fnCount % FUNCTION_NAMES.length] ?? "f";
        if (isOdeFn) {
          const icId = nextId("ic", idCounterRef);
          const item: RealFunctionItem = {
            id,
            kind: "function",
            name,
            expression: DEFAULT_SCALAR_ODE_SETTINGS.expression,
            ode: {
              ...resolveRealFunctionOde(),
              enabled: true,
              initialConditions: [
                {
                  id: icId,
                  label: "C₁",
                  x: 0,
                  y: 1,
                  color: ODE_IC_COLORS[0],
                  visible: true,
                },
              ],
            },
            color,
            visible: true,
          };
          setSelectedOdeIC({ itemId: id, icId });
          return [...prev, item];
        }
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
        const fnCount = prev.filter((v) => v.kind === "contour").length;
        const item: ContourPlotItem = {
          id,
          kind: "contour",
          name: fnCount === 0 ? "f" : `f${fnCount + 1}`,
          expression: "sin(x) * cos(y)",
          showContours: true,
          levels: 10,
          lineWidth: 1.8,
          color,
          useColormap: true,
          rampId: "viridis",
          showHeatmap: false,
          heatmapColormap: "viridis",
          heatmapOpacity: 0.6,
          gradientField: { ...DEFAULT_BIVARIATE_GRADIENT_FIELD },
          inspectionPoints: [],
          visible: true,
        };
        return [...prev, item];
      }
      if (kind === "discreteMap") {
        const icId = nextId("ic", idCounterRef);
        const dmCount = prev.filter((v) => v.kind === "discreteMap").length;
        const item = makeDefaultDiscreteMapItem(
          id,
          dmCount === 0 ? "T" : `T${dmCount + 1}`,
          color,
          icId,
        );
        setSelectedOdeIC({ itemId: id, icId });
        return [...prev, item];
      }
      if (kind === "higherOrderOde") {
        const icId = nextId("ic", idCounterRef);
        const hCount = prev.filter((v) => v.kind === "higherOrderOde").length;
        const item = makeDefaultHigherOrderOdeItem(
          id,
          hCount === 0 ? "ODE" : `ODE${hCount + 1}`,
          color,
          icId,
        );
        setSelectedOdeIC({ itemId: id, icId });
        return [...prev, item];
      }
      if (kind === "vector") {
        const vCount = prev.filter((v) => v.kind === "vector").length;
        return [...prev, makeDefaultVector2DItem(id, vCount)];
      }
      if (kind === "nonlinearSystem") {
        const nCount = prev.filter((v) => v.kind === "nonlinearSystem").length;
        return [...prev, makeDefaultNonlinearSystemItem(id, nCount)];
      }
      const item: QuiverFieldItem = {
        id,
        kind: "quiver",
        name: "V",
        pExpr: "-y",
        qExpr: "x",
        mode: "quiver",
        ...DEFAULT_QUIVER_SETTINGS,
        ...DEFAULT_STREAMLINE_SETTINGS,
        rampId: "plasma",
        divergence: { ...DEFAULT_VECTOR_FIELD_DIVERGENCE },
        curl: { ...DEFAULT_VECTOR_FIELD_CURL },
        inspectionPoints: [],
        dynamicalSystem: {
          ...DEFAULT_VECTOR_FIELD_DYNAMICAL_SYSTEM,
          solver: { ...DEFAULT_VECTOR_FIELD_DYNAMICAL_SYSTEM.solver },
          initialConditions: [],
        },
        color,
        visible: true,
      };
      return [...prev, item];
    });
    if (kind === "discreteMap") {
      for (const [paramName, paramCfg] of Object.entries(
        HENON_DEFAULT_PARAMETERS,
      )) {
        if (!(paramName in params.configs)) {
          params.setConfig(paramName, paramCfg);
        }
      }
    }
    if (kind !== "function" || isOdeFn) {
      setExpandedIds((prev) => new Set(prev).add(id));
    }
  };

  const updateVis = (id: string, patch: Partial<VisualizationItem>) => {
    setVisualizations((prev) =>
      prev.map((item) =>
        item.id === id ? ({ ...item, ...patch } as VisualizationItem) : item,
      ),
    );
  };

  const moveItemInList = <T extends { id: string }>(
    list: T[],
    id: string,
    direction: "up" | "down",
  ): T[] => {
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return list;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return list;
    const next = list.slice();
    const tmp = next[idx];
    next[idx] = next[swapIdx];
    next[swapIdx] = tmp;
    return next;
  };

  const moveVis = (id: string, direction: "up" | "down") => {
    setVisualizations((prev) => moveItemInList(prev, id, direction));
  };

  const movePolarVis = (id: string, direction: "up" | "down") => {
    setPolarVisualizations((prev) => moveItemInList(prev, id, direction));
  };

  const movePlot3dItem = (id: string, direction: "up" | "down") => {
    setPlot3dItems((prev) => moveItemInList(prev, id, direction));
  };

  const removeVis = (id: string) => {
    setVisualizations((prev) => prev.filter((item) => item.id !== id));
    setTangents((prev) => prev.filter((t) => t.functionId !== id));
    setIntegrals((prev) => prev.filter((i) => i.functionId !== id));
    setExtremaItems((prev) => prev.filter((x) => x.functionId !== id));
    setInflectionItems((prev) => prev.filter((x) => x.functionId !== id));
    setRootItems((prev) => prev.filter((x) => x.functionId !== id));
    setIntersectionItems((prev) =>
      prev.filter((x) => x.functionIdA !== id && x.functionIdB !== id),
    );
    if (pendingIntegral?.functionId === id) setPendingIntegral(null);
    if (pendingIntersectFnId === id) setPendingIntersectFnId(null);
    if (selectedInspectionPoint?.functionId === id) {
      setSelectedInspectionPoint(null);
    }
    if (selectedOdeIC?.itemId === id) {
      setSelectedOdeIC(null);
    }
    if (selectedEquilibrium?.itemId === id) {
      setSelectedEquilibrium(null);
    }
    if (selectedPeriodicOrbit?.itemId === id) {
      setSelectedPeriodicOrbit(null);
    }
    setDiscreteMapAnimations((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const addInspectionPoint = (functionId: string, x?: number, y?: number) => {
    const center =
      x !== undefined && y !== undefined
        ? { x, y }
        : screenToWorld(
            canvasSize.width * 0.5,
            canvasSize.height * 0.5,
            transform,
          );
    const pointId = nextId("bpt", idCounterRef);
    const nx = Number(center.x.toFixed(3));
    const ny = Number(center.y.toFixed(3));
    const updater = (prev: VisualizationItem[]) =>
      prev.map((item) => {
        if (
          item.id !== functionId ||
          (item.kind !== "contour" && item.kind !== "quiver")
        )
          return item;
        const existing = item.inspectionPoints ?? [];
        const label = nextBivariatePointLabel(
          existing.map((p) => p.label),
          "P",
        );
        const color =
          BIVARIATE_POINT_COLORS[
            existing.length % BIVARIATE_POINT_COLORS.length
          ];
        const nextPt: BivariateInspectionPoint = {
          id: pointId,
          label,
          x: nx,
          y: ny,
          color,
          visible: true,
        };
        return {
          ...item,
          ...(item.kind === "contour" ? { diffEnabled: true } : {}),
          inspectionPoints: [...existing, nextPt],
        };
      });
    if (coordSystem === "polar") {
      setPolarVisualizations(
        (prev) =>
          updater(prev as VisualizationItem[]) as PolarVisualizationItem[],
      );
    } else {
      setVisualizations(updater);
    }
    setSelectedInspectionPoint({ functionId, pointId });
  };

  const updateInspectionPoint = (
    functionId: string,
    pointId: string,
    patch: Partial<BivariateInspectionPoint>,
  ) => {
    const updater = (prev: VisualizationItem[]) =>
      prev.map((item) => {
        if (
          item.id !== functionId ||
          (item.kind !== "contour" && item.kind !== "quiver")
        )
          return item;
        const pts = item.inspectionPoints ?? [];
        const idx = pts.findIndex((pt) => pt.id === pointId);
        if (idx === -1) return item;
        const pt = pts[idx];
        const same =
          (patch.x === undefined || pt.x === patch.x) &&
          (patch.y === undefined || pt.y === patch.y) &&
          (patch.color === undefined || pt.color === patch.color) &&
          (patch.visible === undefined || pt.visible === patch.visible) &&
          (patch.label === undefined || pt.label === patch.label);
        if (same) return item;
        const nextPts = pts.slice();
        nextPts[idx] = { ...pt, ...patch };
        return { ...item, inspectionPoints: nextPts };
      });
    if (coordSystem === "polar") {
      setPolarVisualizations(
        (prev) =>
          updater(prev as VisualizationItem[]) as PolarVisualizationItem[],
      );
    } else {
      setVisualizations(updater);
    }
  };

  const removeInspectionPoint = (functionId: string, pointId: string) => {
    const updater = (prev: VisualizationItem[]) =>
      prev.map((item) => {
        if (
          item.id !== functionId ||
          (item.kind !== "contour" && item.kind !== "quiver")
        )
          return item;
        return {
          ...item,
          inspectionPoints: (item.inspectionPoints ?? []).filter(
            (pt) => pt.id !== pointId,
          ),
        };
      });
    if (coordSystem === "polar") {
      setPolarVisualizations(
        (prev) =>
          updater(prev as VisualizationItem[]) as PolarVisualizationItem[],
      );
    } else {
      setVisualizations(updater);
    }
    if (
      selectedInspectionPoint?.functionId === functionId &&
      selectedInspectionPoint?.pointId === pointId
    ) {
      setSelectedInspectionPoint(null);
    }
  };

  const addOdeIC = (itemId: string, x?: number, y?: number) => {
    const center =
      x !== undefined && y !== undefined
        ? { x, y }
        : screenToWorld(
            canvasSize.width * 0.5,
            canvasSize.height * 0.5,
            transform,
          );
    const icId = nextId("ic", idCounterRef);
    const nx = Number(center.x.toFixed(3));
    const ny = Number(center.y.toFixed(3));
    setVisualizations((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id !== itemId) return item;
        if (item.kind === "function" && item.ode?.enabled) {
          changed = true;
          const odeCfg = resolveRealFunctionOde(item.ode);
          const existing = odeCfg.initialConditions;
          const nextIc: OdeInitialCondition = {
            id: icId,
            label: nextOdeIcLabel(
              existing.map((c) => c.label),
              "C",
            ),
            x: nx,
            y: ny,
            color: ODE_IC_COLORS[existing.length % ODE_IC_COLORS.length],
            visible: true,
          };
          return {
            ...item,
            ode: { ...odeCfg, initialConditions: [...existing, nextIc] },
          };
        }
        if (item.kind === "quiver" && item.dynamicalSystem?.enabled) {
          changed = true;
          const dynSys = resolveVectorFieldDynamicalSystem(
            item.dynamicalSystem,
          );
          const existing = dynSys.initialConditions;
          const nextIc: OdeInitialCondition = {
            id: icId,
            label: nextOdeIcLabel(
              existing.map((c) => c.label),
              "C",
            ),
            x: nx,
            y: ny,
            color: ODE_IC_COLORS[existing.length % ODE_IC_COLORS.length],
            visible: true,
          };
          return {
            ...item,
            dynamicalSystem: {
              ...dynSys,
              initialConditions: [...existing, nextIc],
            },
          };
        }
        if (item.kind === "discreteMap") {
          changed = true;
          const existing = item.initialConditions;
          const nextIc: OdeInitialCondition = {
            id: icId,
            label: nextOdeIcLabel(
              existing.map((c) => c.label),
              "C",
            ),
            x: nx,
            y: ny,
            color: ODE_IC_COLORS[existing.length % ODE_IC_COLORS.length],
            visible: true,
          };
          return { ...item, initialConditions: [...existing, nextIc] };
        }
        return item;
      });
      return changed ? next : prev;
    });
    setSelectedOdeIC({ itemId, icId });
  };

  const updateOdeIC = (
    itemId: string,
    icId: string,
    patch: Partial<OdeInitialCondition>,
  ) => {
    const applyIcPatch = (ics: OdeInitialCondition[]) => {
      const idx = ics.findIndex((c) => c.id === icId);
      if (idx === -1) return null;
      const ic = ics[idx];
      const same =
        (patch.x === undefined || ic.x === patch.x) &&
        (patch.y === undefined || ic.y === patch.y) &&
        (patch.color === undefined || ic.color === patch.color) &&
        (patch.visible === undefined || ic.visible === patch.visible) &&
        (patch.label === undefined || ic.label === patch.label) &&
        (!("direction" in patch) || ic.direction === patch.direction);
      if (same) return null;
      const nextIcs = ics.slice();
      nextIcs[idx] = { ...ic, ...patch };
      return nextIcs;
    };
    setVisualizations((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id !== itemId) return item;
        if (item.kind === "function" && item.ode?.enabled) {
          const odeCfg = resolveRealFunctionOde(item.ode);
          const nextIcs = applyIcPatch(odeCfg.initialConditions);
          if (!nextIcs) return item;
          changed = true;
          return { ...item, ode: { ...odeCfg, initialConditions: nextIcs } };
        }
        if (item.kind === "quiver" && item.dynamicalSystem?.enabled) {
          const dynSys = resolveVectorFieldDynamicalSystem(
            item.dynamicalSystem,
          );
          const nextIcs = applyIcPatch(dynSys.initialConditions);
          if (!nextIcs) return item;
          changed = true;
          return {
            ...item,
            dynamicalSystem: { ...dynSys, initialConditions: nextIcs },
          };
        }
        if (item.kind === "discreteMap") {
          const nextIcs = applyIcPatch(item.initialConditions);
          if (!nextIcs) return item;
          changed = true;
          return { ...item, initialConditions: nextIcs };
        }
        return item;
      });
      return changed ? next : prev;
    });
  };

  const removeOdeIC = (itemId: string, icId: string) => {
    setVisualizations((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id !== itemId) return item;
        if (item.kind === "function" && item.ode?.enabled) {
          const odeCfg = resolveRealFunctionOde(item.ode);
          const filtered = odeCfg.initialConditions.filter(
            (c) => c.id !== icId,
          );
          if (filtered.length === odeCfg.initialConditions.length) return item;
          changed = true;
          return { ...item, ode: { ...odeCfg, initialConditions: filtered } };
        }
        if (item.kind === "quiver" && item.dynamicalSystem) {
          const dynSys = resolveVectorFieldDynamicalSystem(
            item.dynamicalSystem,
          );
          const filtered = dynSys.initialConditions.filter(
            (c) => c.id !== icId,
          );
          if (filtered.length === dynSys.initialConditions.length) return item;
          changed = true;
          return {
            ...item,
            dynamicalSystem: { ...dynSys, initialConditions: filtered },
          };
        }
        if (item.kind === "discreteMap") {
          const filtered = item.initialConditions.filter((c) => c.id !== icId);
          if (filtered.length === item.initialConditions.length) return item;
          changed = true;
          return { ...item, initialConditions: filtered };
        }
        return item;
      });
      return changed ? next : prev;
    });
    if (selectedOdeIC?.itemId === itemId && selectedOdeIC?.icId === icId) {
      setSelectedOdeIC(null);
    }
  };

  const addHigherOrderOdeIC = (itemId: string, x?: number, y?: number) => {
    const center =
      x !== undefined && y !== undefined
        ? { x, y }
        : screenToWorld(
            canvasSize.width * 0.5,
            canvasSize.height * 0.5,
            transform,
          );
    const icId = nextId("ic", idCounterRef);
    const nx = Number(center.x.toFixed(3));
    const ny = Number(center.y.toFixed(3));
    setVisualizations((prev) =>
      prev.map((item) => {
        if (item.id !== itemId || item.kind !== "higherOrderOde") return item;
        const parsed = higherOrderOdeParsed.get(item.id);
        const effectiveOrder = parsed?.hasExplicitLhs
          ? parsed.order
          : clampOdeOrder(item.order);
        const [phaseX, phaseY] = clampPhaseAxes(item.phaseAxes, effectiveOrder);
        const isPhaseOnly = item.viewMode === "phase" && effectiveOrder >= 2;
        const values = resizeHigherOrderValues([], effectiveOrder);
        let x0 = nx;
        if (isPhaseOnly) {
          x0 =
            item.initialConditions[item.initialConditions.length - 1]?.x0 ?? 0;
          values[phaseX] = nx;
          values[phaseY] = ny;
        } else {
          values[0] = ny;
        }
        const existing = item.initialConditions;
        const nextIc: HigherOrderOdeInitialCondition = {
          id: icId,
          label: nextOdeIcLabel(
            existing.map((c) => c.label),
            "C",
          ),
          x0,
          values,
          color: ODE_IC_COLORS[existing.length % ODE_IC_COLORS.length],
          visible: true,
        };
        return { ...item, initialConditions: [...existing, nextIc] };
      }),
    );
    setSelectedOdeIC({ itemId, icId });
  };

  const updateHigherOrderOdeIC = (
    itemId: string,
    icId: string,
    patch: Partial<HigherOrderOdeInitialCondition>,
  ) => {
    setVisualizations((prev) =>
      prev.map((item) => {
        if (item.id !== itemId || item.kind !== "higherOrderOde") return item;
        const nextIcs = item.initialConditions.map((ic) =>
          ic.id === icId ? { ...ic, ...patch } : ic,
        );
        return { ...item, initialConditions: nextIcs };
      }),
    );
  };

  const removeHigherOrderOdeIC = (itemId: string, icId: string) => {
    setVisualizations((prev) =>
      prev.map((item) => {
        if (item.id !== itemId || item.kind !== "higherOrderOde") return item;
        return {
          ...item,
          initialConditions: item.initialConditions.filter(
            (c) => c.id !== icId,
          ),
        };
      }),
    );
    if (selectedOdeIC?.itemId === itemId && selectedOdeIC?.icId === icId) {
      setSelectedOdeIC(null);
    }
  };

  const handleToggleDiscreteAnimation = useCallback(
    (itemId: string) => {
      const dm = discreteMapItems.find((m) => m.id === itemId);
      if (!dm) return;
      setDiscreteMapAnimations((prev) => {
        const cur = prev[itemId];
        if (cur?.playing) {
          return { ...prev, [itemId]: { playing: false, step: cur.step } };
        }
        const startStep = cur && cur.step < dm.iterations ? cur.step : 0;
        return { ...prev, [itemId]: { playing: true, step: startStep } };
      });
    },
    [discreteMapItems],
  );

  const handleStepDiscreteAnimation = useCallback(
    (itemId: string) => {
      const dm = discreteMapItems.find((m) => m.id === itemId);
      if (!dm) return;
      setDiscreteMapAnimations((prev) => {
        const cur = prev[itemId];
        const nextStep = cur
          ? Math.min(dm.iterations, cur.step + 1)
          : Math.min(dm.iterations, 1);
        return { ...prev, [itemId]: { playing: false, step: nextStep } };
      });
    },
    [discreteMapItems],
  );

  const handleResetDiscreteAnimation = useCallback((itemId: string) => {
    setDiscreteMapAnimations((prev) => {
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  }, []);

  const handleScrubDiscreteAnimation = useCallback(
    (itemId: string, step: number) => {
      const dm = discreteMapItems.find((m) => m.id === itemId);
      const maxSteps = dm?.iterations ?? 1000;
      const clamped = Math.max(0, Math.min(maxSteps, Math.round(step)));
      setDiscreteMapAnimations((prev) => ({
        ...prev,
        [itemId]: { playing: false, step: clamped },
      }));
    },
    [discreteMapItems],
  );

  const handleApplyDiscretePreset = useCallback(
    (itemId: string, preset: DiscreteAttractorPreset2D) => {
      for (const [k, cfg] of Object.entries(preset.params)) {
        params.setConfig(k, {
          value: cfg.value,
          min: cfg.min,
          max: cfg.max,
          step: cfg.step,
        });
      }
      setVisualizations((prev) =>
        prev.map((item) => {
          if (item.id !== itemId || item.kind !== "discreteMap") return item;
          const attr = { ...DEFAULT_DISCRETE_ATTRACTOR, ...item.attractor };
          return {
            ...item,
            name: preset.name,
            xExpr: preset.xExpr,
            yExpr: preset.yExpr,
            escapeRadius: preset.escapeRadius,
            iterations: preset.orbitIterations,
            transient: 0,
            attractor: {
              ...attr,
              enabled: true,
              iterations: preset.attractorIterations,
              transient: preset.attractorTransient,
              ...(preset.renderMode ? { renderMode: preset.renderMode } : {}),
            },
            initialConditions: [
              {
                id: `${itemId}-ic-preset-${Date.now()}`,
                label: "C₁",
                x: preset.ic.x,
                y: preset.ic.y,
                color: "#06b6d4",
                visible: true,
              },
            ],
          };
        }),
      );
      setDiscreteMapAnimations((prev) => {
        if (!(itemId in prev)) return prev;
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
      const b = preset.bounds;
      const w = Math.max(120, canvasSize.width);
      const h = Math.max(120, canvasSize.height);
      const spanX = Math.max(1e-3, b.xMax - b.xMin);
      const spanY = Math.max(1e-3, b.yMax - b.yMin);
      const pad = 1.12;
      const scale = Math.min(w / (spanX * pad), h / (spanY * pad));
      const cx = (b.xMin + b.xMax) * 0.5;
      const cy = (b.yMin + b.yMax) * 0.5;
      setTransform({
        scaleX: scale,
        scaleY: scale,
        offsetX: w * 0.5 - cx * scale,
        offsetY: h * 0.5 + cy * scale,
        axisScaling: activeAxisScaling2d,
      });
    },
    [params, canvasSize.width, canvasSize.height, activeAxisScaling2d],
  );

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
    setExpandedIds((prev) =>
      prev.has(functionId) ? prev : new Set(prev).add(functionId),
    );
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
    setExpandedIds((prev) =>
      prev.has(functionId) ? prev : new Set(prev).add(functionId),
    );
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
        const fnCount = prev.filter((v) => v.kind === "contour").length;
        return [
          ...prev,
          {
            id,
            kind: "contour",
            name: fnCount === 0 ? "f" : `f${fnCount + 1}`,
            expression: "sin(x) * cos(y)",
            showContours: true,
            levels: 10,
            lineWidth: 1.8,
            color,
            useColormap: true,
            rampId: "viridis",
            showHeatmap: false,
            heatmapColormap: "viridis",
            heatmapOpacity: 0.6,
            gradientField: { ...DEFAULT_BIVARIATE_GRADIENT_FIELD },
            inspectionPoints: [],
            visible: true,
          },
        ];
      }
      return [
        ...prev,
        {
          id,
          kind: "quiver",
          name: "V",
          pExpr: "-y",
          qExpr: "x",
          mode: "quiver",
          ...DEFAULT_QUIVER_SETTINGS,
          ...DEFAULT_STREAMLINE_SETTINGS,
          rampId: "plasma",
          divergence: { ...DEFAULT_VECTOR_FIELD_DIVERGENCE },
          curl: { ...DEFAULT_VECTOR_FIELD_CURL },
          inspectionPoints: [],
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
    if (selectedInspectionPoint?.functionId === id) {
      setSelectedInspectionPoint(null);
    }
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

  const cursorClass = modifierKeys.ctrl
    ? is3DViewport
      ? "cursor-ns-resize"
      : pointerScreen &&
          detectNearestAxis2D(
            pointerScreen,
            transform,
            canvasSize.width,
            canvasSize.height,
            coordSystem === "polar" ? "cross" : axisLayout,
          ) === "x"
        ? "cursor-ew-resize"
        : "cursor-ns-resize"
    : is3DViewport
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

  const toolbarModes: ToolbarModeOption[] = is3DViewport
    ? workspaceTab === "complex" && complexMode === "numbers"
      ? [
          {
            id: "orbit",
            label: "Orbit",
            title:
              "Drag to orbit, Shift+drag or right-drag to pan, scroll to zoom",
          },
        ]
      : [
          {
            id: "orbit",
            label: "Orbit",
            title:
              "Drag to orbit, Shift+drag or right-drag to pan, scroll to zoom",
          },
          {
            id: "inspect",
            label: "Inspect/Pick",
            title: "Hover to inspect surface coordinates and click to pin",
          },
          {
            id: "edit",
            label: workspaceTab === "3d" ? "Edit Path/Region" : "Edit Contour",
            title:
              workspaceTab === "3d"
                ? "Click to add line-integral vertices or drag handles"
                : "Create, drag, and edit complex integration contours on the 3D surface",
          },
        ]
    : workspaceTab === "complex"
      ? complexMode === "numbers"
        ? [
            {
              id: "pan",
              label: "Pan",
              title: "Pan/zoom plane and drag complex number points",
            },
          ]
        : [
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
          ]
      : [
          {
            id: "pan",
            label: "Pan",
            title: "Pan viewport and drag handles",
          },
          {
            id: "tangent",
            label: "Tangent",
            title: "Click a curve to add a tangent line",
          },
          {
            id: "integral",
            label: coordSystem === "polar" ? "Sector" : "Integral",
            title:
              coordSystem === "polar"
                ? "Click two angles on an r(θ) curve to shade a sector area"
                : "Click two points on a curve for a definite integral",
          },
          ...(coordSystem === "cartesian"
            ? [
                {
                  id: "extremum",
                  label: "Extrema",
                  title: "Click a curve to mark local minima and maxima",
                },
                {
                  id: "root",
                  label: "Roots",
                  title: "Click a curve to mark roots f(x) = 0",
                },
                {
                  id: "intersect",
                  label: "Intersect",
                  title: "Click two curves consecutively to mark intersections",
                },
                {
                  id: "inspect",
                  label: "Inspect",
                  title:
                    "Click to add inspection points on a Function f(x,y) or Vector field (P, Q); drag markers to move",
                },
                {
                  id: "ic",
                  label: "IC",
                  title:
                    "Click to place initial conditions on a y′(x) ODE, Higher-Order ODE, Dynamical System, or Discrete Map; drag markers to reposition",
                },
              ]
            : []),
        ];

  let viewportHint = "";
  if (is3DViewport && mode3d !== "orbit") {
    viewportHint =
      mode3d === "inspect"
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
          : "Click to add line-integral vertex · Drag P-handles or probe · Shift+drag to pan.";
  } else if (!is3DViewport && mode !== "pan") {
    if (coordSystem === "complex") {
      viewportHint =
        mode === "inspect"
          ? "Click anywhere to pin an inspection point; drag existing pins to move."
          : contourTool === "circle"
            ? contourDraftCircleCenter
              ? "Click to set the circle radius."
              : "Click to place the circle center."
            : contourTool === "polyline" || contourTool === "polygon"
              ? `Click to add vertices (${contourDraftVertices.length}); double-click or press Finish path.`
              : "Drag vertices or edges to edit · Ctrl+click edge to add vertex · Alt+click vertex to delete.";
    } else if (coordSystem === "polar") {
      viewportHint =
        mode === "tangent"
          ? "Click an r(θ) curve to add a polar tangent point."
          : pendingPolarIntegral
            ? `Click a second angle on ${pendingPolarFn?.name ?? "curve"} to set θ₂ (θ₁ = ${formatAngle(pendingPolarIntegral.a, angleUnit)}).`
            : "Click an r(θ) curve to place the first sector angle (θ₁).";
    } else {
      viewportHint =
        mode === "tangent"
          ? "Click a function curve to add a tangent point."
          : mode === "extremum"
            ? "Click a function curve to show its local extrema."
            : mode === "root"
              ? "Click a function curve to show its roots."
              : mode === "intersect"
                ? pendingIntersectFn
                  ? `Selected ${pendingIntersectFn.name}. Click a second function curve to find intersections.`
                  : "Click the first function curve to find intersections."
                : mode === "inspect"
                  ? "Click to add an inspection point on a Function f(x,y) or Vector field · Drag markers to move · Shift+click moves selected."
                  : mode === "ic"
                    ? "Click to place an initial condition on a y′(x) ODE, Higher-Order ODE, Dynamical System, or Discrete Map · Drag markers to reposition · Shift+click moves selected."
                    : pendingIntegral
                      ? `Click a second point on ${pendingFn?.name ?? "curve"} to set b (a = ${formatValue(pendingIntegral.a, 2)}).`
                      : "Click a function curve to place the first integral bound (a).";
    }
  }

  const workspaceSubtitle =
    workspaceTab === "2d"
      ? coordSystem === "polar"
        ? "Polar"
        : "Cartesian"
      : workspaceTab === "complex"
        ? `Complex ${complexDim.toUpperCase()}`
        : "3D";

  const showAxisToggle =
    is3DViewport || (workspaceTab === "2d" && coordSystem === "cartesian");
  const showAngleToggle = workspaceTab !== "2d" || coordSystem === "polar";

  const handleExport = useCallback(
    async (format: PlotExportFormat) => {
      const plot = plotRef.current;
      if (!plot) return;
      const suffix =
        workspaceTab === "3d"
          ? `gpu-3d-${coordSystem3d}`
          : workspaceTab === "complex"
            ? `gpu-complex-${complexDim}`
            : coordSystem === "polar"
              ? "gpu-polar-plot"
              : "gpu-2d-plot";
      await plot.exportPlot(format, suffix);
    },
    [complexDim, coordSystem, coordSystem3d, workspaceTab],
  );

  return (
    <MathKeyboardProvider>
      <PlotWorkspaceShell
        title="GPU Plotter"
        subtitle={workspaceSubtitle}
        panelOpen={panelOpen}
        onTogglePanel={() => setPanelOpen((v) => !v)}
        toolbarOpen={toolbarOpen}
        onToggleToolbar={() => setToolbarOpen((v) => !v)}
        viewportHint={viewportHint}
        toolbar={
          <PlotTopToolbar
            panelOpen={panelOpen}
            onTogglePanel={() => setPanelOpen((v) => !v)}
            onToggleToolbar={() => setToolbarOpen(false)}
            leadingSlot={
              <PlotSegmented<WorkspaceTab>
                ariaLabel="Workspace mode"
                value={workspaceTab}
                onChange={handleWorkspaceTabChange}
                size="xs"
                variant="solid"
                fullWidth={false}
                options={[
                  { value: "2d", label: "2D" },
                  { value: "3d", label: "3D" },
                  { value: "complex", label: "Complex" },
                ]}
              />
            }
            subSelectorSlot={
              workspaceTab === "2d" ? (
                <PlotSegmented<"cartesian" | "polar">
                  ariaLabel="2D coordinate system"
                  value={coordSystem === "polar" ? "polar" : "cartesian"}
                  onChange={(next) => handleCoordSystemChange(next)}
                  size="xs"
                  variant="subtle"
                  fullWidth={false}
                  options={[
                    { value: "cartesian", label: "Cartesian" },
                    { value: "polar", label: "Polar" },
                  ]}
                />
              ) : workspaceTab === "complex" ? (
                <PlotSegmented<ComplexDimension>
                  ariaLabel="Complex dimension"
                  value={complexDim}
                  onChange={(next) => {
                    setComplexDim(next);
                    setHoverHit3d(null);
                    if (next === "3d") setMode3d("orbit");
                  }}
                  size="xs"
                  variant="subtle"
                  fullWidth={false}
                  options={[
                    { value: "2d", label: "2D Plane" },
                    { value: "3d", label: "3D Relief" },
                  ]}
                />
              ) : (
                <PlotSegmented<CoordSystem3D>
                  ariaLabel="3D coordinate system"
                  value={coordSystem3d}
                  onChange={setCoordSystem3d}
                  size="xs"
                  variant="subtle"
                  fullWidth={false}
                  options={[
                    { value: "cartesian", label: "Cartesian" },
                    { value: "cylindrical", label: "Cylindrical" },
                    { value: "spherical", label: "Spherical" },
                  ]}
                />
              )
            }
            modeOptions={toolbarModes}
            activeMode={is3DViewport ? mode3d : mode}
            onModeChange={(next) =>
              is3DViewport
                ? setMode3d(next as InteractionMode3D)
                : handleModeChange(next as InteractionMode)
            }
            axisLayout={
              showAxisToggle
                ? is3DViewport
                  ? axisLayout3d
                  : axisLayout
                : undefined
            }
            onAxisLayoutChange={
              showAxisToggle
                ? (layout) =>
                    is3DViewport
                      ? setAxisLayout3d(layout)
                      : setAxisLayout(layout)
                : undefined
            }
            projectionMode={is3DViewport ? projection3d : undefined}
            onProjectionModeChange={is3DViewport ? setProjection3d : undefined}
            angleUnit={showAngleToggle ? angleUnit : undefined}
            onAngleUnitChange={
              showAngleToggle ? handleAngleUnitChange : undefined
            }
            showCrosshair={!is3DViewport ? showCrosshair : undefined}
            onToggleCrosshair={
              !is3DViewport ? () => setShowCrosshair((v) => !v) : undefined
            }
            snappingEnabled={
              !is3DViewport && workspaceTab === "2d"
                ? snapping.enabled
                : undefined
            }
            onToggleSnapping={
              !is3DViewport && workspaceTab === "2d"
                ? () =>
                    setSnapping((prev) => ({
                      ...prev,
                      enabled: !prev.enabled,
                    }))
                : undefined
            }
            showLegend={showColormapLegend}
            onToggleLegend={() => setShowColormapLegend((v) => !v)}
            onResetView={handleResetView}
            onExport={handleExport}
          />
        }
        sidebar={
          workspaceTab === "3d" ? (
            <Plot3dSidebar
              coordSystem3d={coordSystem3d}
              angleUnit={angleUnit}
              axisLayout3d={axisLayout3d}
              onAxisLayoutChange={setAxisLayout3d}
              axisScaling3d={axisScaling3d}
              onChangeAxisScaling3d={handleChangeAxisScaling3d}
              axisScaling3dNotice={axisScaling3dNotice}
              projection3d={projection3d}
              onProjectionChange={setProjection3d}
              showColormapLegend={showColormapLegend}
              onToggleColormapLegend={setShowColormapLegend}
              colormapLegends={scene3dContent?.colormapLegends ?? []}
              onExport={handleExport}
              domainMode={domainMode3d}
              bounds={bounds3d}
              activeBounds={activeBounds3d}
              items={plot3dItems}
              selectedItemId={selectedPlot3dId}
              expandedIds={expandedIds}
              onToggleExpanded={toggleExpanded}
              itemErrors={compiled3d.errors}
              calcResults={calc3dResultsWithGradient}
              selectedHandle={selectedHandle3d}
              onSelectHandle={setSelectedHandle3d}
              ode3dTrajectories={ode3dTrajectories}
              ode3dEquilibria={ode3dEquilibria}
              ode3dPoincareCrossings={ode3dPoincareCrossings}
              dynamics3dResults={dynamics3dJobs.resultsByItem}
              dynamics3dGpuAvailable={dynamics3dJobs.gpuAvailable}
              paramValues={params.values}
              onRunDynamics3dJob={dynamics3dJobs.runJob}
              onCancelDynamics3dJob={dynamics3dJobs.cancelJob}
              onOpenDynamics3dTray={(itemId, view, sliceKind) => {
                setDynamics3dTrayItemId(itemId);
                setDynamics3dTrayView(view);
                if (sliceKind) setDynamics3dTraySliceKind(sliceKind);
                setDynamics3dTrayOpen(true);
              }}
              onApplyDynamics3dPreset={(itemId, preset) => {
                for (const [k, v] of Object.entries(preset.params)) {
                  const spec = params.getSpec(k);
                  params.setConfig(k, {
                    value: v,
                    min: v < spec.min ? Math.floor(v * 1.25) : spec.min,
                    max: v > spec.max ? Math.ceil(v * 1.25) : spec.max,
                  });
                }
                setDomainMode3d("custom");
                setBounds3d({ ...preset.bounds });
                const icId = `${itemId}-preset-${preset.id}`;
                setPlot3dItems((prev) =>
                  prev.map((it) => {
                    if (it.id !== itemId || it.kind !== "quiver") return it;
                    const baseDs =
                      it.dynamicalSystem ??
                      makeDefaultVectorFieldDynamicalSystem3D();
                    return {
                      ...it,
                      name: preset.name,
                      pExpr: preset.pExpr,
                      qExpr: preset.qExpr,
                      rExpr: preset.rExpr,
                      dynamicalSystem: {
                        ...baseDs,
                        enabled: true,
                        showDirectionField: false,
                        showTrajectories: true,
                        solver: {
                          ...baseDs.solver,
                          method: "rk45",
                          tMax: preset.tMax,
                          fixedStep: preset.fixedStep,
                          maxStep: preset.maxStep,
                          maxSteps: preset.maxSteps,
                          direction: "forward",
                        },
                        initialConditions: [
                          {
                            id: icId,
                            label: "C₁",
                            x: preset.ic.x,
                            y: preset.ic.y,
                            z: preset.ic.z,
                            color: "#2563eb",
                            visible: true,
                            direction: "forward",
                          },
                        ],
                        bifurcation: preset.bifurcation
                          ? {
                              ...(baseDs.bifurcation ??
                                makeDefaultBifurcation3D()),
                              parameterName: preset.bifurcation.parameterName,
                              paramMin: preset.bifurcation.paramMin,
                              paramMax: preset.bifurcation.paramMax,
                            }
                          : baseDs.bifurcation,
                      },
                    };
                  }),
                );
                setSelectedEquilibrium3d(null);
                setSelectedHandle3d({ kind: "vectorFieldOdeIC", itemId, icId });
              }}
              selectedEquilibrium={selectedEquilibrium3d}
              onSelectEquilibrium={setSelectedEquilibrium3d}
              hoveredCriticalPoint={hoveredCriticalPoint3d}
              onHoverCriticalPoint={setHoveredCriticalPoint3d}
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
                      uMin:
                        coordSystem3d === "cylindrical"
                          ? 0
                          : coordSystem3d === "spherical"
                            ? 0
                            : -3.5,
                      uMax:
                        coordSystem3d === "cylindrical"
                          ? 3.5
                          : coordSystem3d === "spherical"
                            ? Math.PI * 2
                            : 3.5,
                      vMin:
                        coordSystem3d === "cylindrical"
                          ? 0
                          : coordSystem3d === "spherical"
                            ? 0.05
                            : -3.5,
                      vMax:
                        coordSystem3d === "cylindrical"
                          ? Math.PI * 2
                          : coordSystem3d === "spherical"
                            ? Math.PI - 0.05
                            : 3.5,
                      resolution: 64,
                      renderStyle: "colormap",
                      colormap: "plasma",
                      color,
                      opacity: 0.9,
                      surfaceContours: {
                        enabled: false,
                        interval: 0.5,
                        color: "#0f172a",
                        width: 1.2,
                        useColormap: false,
                        colormap: "plasma",
                        reverseColormap: false,
                      },
                      projectedContours: {
                        xy: false,
                        xz: false,
                        yz: false,
                        interval: 0.5,
                        color,
                        width: 1.1,
                        useColormap: false,
                        colormap: "plasma",
                        reverseColormap: false,
                      },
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
                      surfaceContours: {
                        enabled: false,
                        interval: 0.4,
                        color: "#0f172a",
                        width: 1.1,
                        useColormap: false,
                        colormap: "turbo",
                        reverseColormap: false,
                      },
                      projectedContours: {
                        xy: false,
                        xz: false,
                        yz: false,
                        interval: 0.4,
                        color,
                        width: 1.0,
                        useColormap: false,
                        colormap: "turbo",
                        reverseColormap: false,
                      },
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
                  } else if (kind === "vector") {
                    const existingVecCount = prev.filter(
                      (it) => it.kind === "vector",
                    ).length;
                    item = makeDefaultVector3DItem(id, existingVecCount);
                  } else if (kind === "pde") {
                    const existingPdeCount = prev.filter(
                      (it) => it.kind === "pde",
                    ).length;
                    item = makeDefaultPde3DItem(id, existingPdeCount);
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
                      colormap: "plasma",
                      reverseColormap: false,
                      color,
                      visible: true,
                    };
                  }
                  return [...prev, ensureItemCalculusDefaults3D(item)];
                });
                setSelectedPlot3dId(id);
                setExpandedIds((prev) => {
                  const next = new Set(prev);
                  next.add(id);
                  return next;
                });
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
                pdeJobs.removeItem(id);
                lastPdeHashRef.current.delete(id);
                if (selectedPlot3dId === id) setSelectedPlot3dId(null);
                setSelectedHandle3d((prev) =>
                  prev && prev.itemId === id ? null : prev,
                );
              }}
              onMoveItem={movePlot3dItem}
              onRemovePin={(id) =>
                setPins3d((prev) => prev.filter((p) => p.id !== id))
              }
              onClearPins={() => setPins3d([])}
              params={params}
              pdeSolutions={pdeJobs.solutions}
              pdeStatuses={pdeJobs.statuses}
              pdeGpuAvailable={pdeJobs.gpuAvailable}
              onSolvePde={(item) => {
                lastPdeHashRef.current.set(
                  item.id,
                  computePdeSolverHash(item, params.values),
                );
                pdeJobs.runJob(item, params.values);
              }}
              onCancelPde={(id) => pdeJobs.cancelJob(id)}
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
              params={params}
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
              complexMode={complexMode}
              onChangeComplexMode={handleChangeComplexMode}
              fractalConfig={complexFractalConfig}
              compiledFractal={compiledFractal}
              onUpdateFractal={(patch) =>
                setComplexFractalConfig((prev) => ({ ...prev, ...patch }))
              }
              onSelectFractalPreset={handleSelectFractalPreset}
              onResetFractalView={handleResetFractalView}
              complexNumbers={complexNumbers}
              resolvedComplexNumbers={resolvedComplexList}
              resolvedComplexMap={resolvedComplexMap}
              selectedComplexNumberId={selectedComplexNumberId}
              complexOpConfig={complexOpConfig}
              complexOpEval={complexOpEval}
              complexNumbersGuides={complexNumbersGuides}
              onSelectComplexNumber={setSelectedComplexNumberId}
              onAddComplexNumber={handleAddComplexNumber}
              onUpdateComplexNumber={handleUpdateComplexNumber}
              onRemoveComplexNumber={handleRemoveComplexNumber}
              onUnlinkComplexNumber={handleUnlinkComplexNumber}
              onUpdateComplexOpConfig={(patch) =>
                setComplexOpConfig((prev) => ({ ...prev, ...patch }))
              }
              onUpdateComplexNumbersGuides={(patch) =>
                setComplexNumbersGuides((prev) => ({ ...prev, ...patch }))
              }
              onSaveComplexOpIndependent={handleSaveComplexOpIndependent}
              onSaveComplexOpLinked={handleSaveComplexOpLinked}
            />
          ) : coordSystem === "polar" ? (
            <>
              <PlotDisplaySettingsSection
                title="Display & Snapping"
                defaultOpen={true}
                showColormapLegend={showColormapLegend}
                onToggleColormapLegend={setShowColormapLegend}
                colormapLegendCount={fieldSceneData.colormapLegends.length}
                showCrosshair={showCrosshair}
                onToggleCrosshair={setShowCrosshair}
                snapping={snapping}
                onChangeSnapping={(patch) =>
                  setSnapping((prev) => ({ ...prev, ...patch }))
                }
                showSnapCoordsToggle={true}
                onExport={handleExport}
              />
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
                onMoveVis={movePolarVis}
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
                legendById={legendById}
                params={params}
                inspectionResults={bivariateInspectionResults}
                vectorFieldInspectionResults={vectorFieldInspectionResults}
                selectedInspectionPoint={selectedInspectionPoint}
                onSelectInspectionPoint={setSelectedInspectionPoint}
                onAddInspectionPoint={(fnId) => addInspectionPoint(fnId)}
                onUpdateInspectionPoint={updateInspectionPoint}
                onRemoveInspectionPoint={removeInspectionPoint}
                criticalPoints={criticalPoints2d}
                hoveredCriticalPoint={hoveredCriticalPoint2d}
                onHoverCriticalPoint={setHoveredCriticalPoint2d}
                integrationResults={bivariateIntegrationResults}
                selectedIntegrationHandle={selectedBivariateIntHandle}
                onSelectIntegrationHandle={setSelectedBivariateIntHandle}
                getDefaultIntegrationBounds={() => odeViewBounds}
              />
            </>
          ) : (
            <>
              <PlotDisplaySettingsSection
                title="Display & Snapping"
                defaultOpen={true}
                axisLayout={axisLayout}
                onAxisLayoutChange={setAxisLayout}
                axisScaling={axisScaling2d}
                onChangeAxisScaling={handleChangeAxisScaling2d}
                axisScalingDisabled={coordSystem !== "cartesian"}
                axisScalingNotice={axisScaling2dNotice}
                showColormapLegend={showColormapLegend}
                onToggleColormapLegend={setShowColormapLegend}
                colormapLegendCount={fieldSceneData.colormapLegends.length}
                showCrosshair={showCrosshair}
                onToggleCrosshair={setShowCrosshair}
                snapping={snapping}
                onChangeSnapping={(patch) =>
                  setSnapping((prev) => ({ ...prev, ...patch }))
                }
                showSnapCoordsToggle={true}
                onExport={handleExport}
              />

              <PlotExpressionsSection
                title="Expressions"
                coordMode="cartesian"
                angleUnit={angleUnit}
                items={visualizations}
                realCompiledMap={compiled.realMap}
                polarCompiledMap={compiled.polarMap}
                paramCompiledMap={compiled.paramMap}
                scalarCompiledMap={compiled.scalarMap}
                quiverCompiledMap={compiled.quiverMap}
                expandedIds={expandedIds}
                onToggleExpanded={toggleExpanded}
                onAddItem={addVisualization}
                onUpdateItem={(id, patch) =>
                  updateVis(id, patch as Partial<VisualizationItem>)
                }
                onRemoveItem={removeVis}
                onMoveItem={moveVis}
                onAddTangent={addTangentForFn}
                onAddIntegral={addIntegralForFn}
                realCalculus={{
                  allRealFunctions: realFunctions,
                  tangents,
                  tangentResults,
                  onUpdateTangent: (id, patch) =>
                    setTangents((prev) =>
                      prev.map((t) => (t.id === id ? { ...t, ...patch } : t)),
                    ),
                  onRemoveTangent: (id) =>
                    setTangents((prev) => prev.filter((t) => t.id !== id)),
                  integrals,
                  integralResults,
                  onUpdateIntegral: (id, patch) =>
                    setIntegrals((prev) =>
                      prev.map((i) => (i.id === id ? { ...i, ...patch } : i)),
                    ),
                  onRemoveIntegral: (id) =>
                    setIntegrals((prev) => prev.filter((i) => i.id !== id)),
                  extremaItems,
                  inflectionItems,
                  rootItems,
                  intersectionItems,
                  extremaResults,
                  inflectionResults,
                  rootResults,
                  intersectionResults,
                  onToggleExtremum: (functionId) =>
                    setExtremaItems((prev) => {
                      const existing = prev.find(
                        (x) => x.functionId === functionId,
                      );
                      if (existing) {
                        return prev.map((x) =>
                          x.id === existing.id
                            ? { ...x, enabled: !x.enabled }
                            : x,
                        );
                      }
                      return [
                        ...prev,
                        {
                          id: nextId("ext", idCounterRef),
                          functionId,
                          enabled: true,
                          showCoords: true,
                        },
                      ];
                    }),
                  onToggleInflection: (functionId) =>
                    setInflectionItems((prev) => {
                      const existing = prev.find(
                        (x) => x.functionId === functionId,
                      );
                      if (existing) {
                        return prev.map((x) =>
                          x.id === existing.id
                            ? { ...x, enabled: !x.enabled }
                            : x,
                        );
                      }
                      return [
                        ...prev,
                        {
                          id: nextId("inf", idCounterRef),
                          functionId,
                          enabled: true,
                          showCoords: true,
                        },
                      ];
                    }),
                  onToggleRoot: (functionId) =>
                    setRootItems((prev) => {
                      const existing = prev.find(
                        (x) => x.functionId === functionId,
                      );
                      if (existing) {
                        return prev.map((x) =>
                          x.id === existing.id
                            ? { ...x, enabled: !x.enabled }
                            : x,
                        );
                      }
                      return [
                        ...prev,
                        {
                          id: nextId("root", idCounterRef),
                          functionId,
                          enabled: true,
                          showCoords: true,
                        },
                      ];
                    }),
                  onAddIntersection: (functionIdA, functionIdB) => {
                    if (functionIdA === functionIdB) return;
                    setIntersectionItems((prev) => {
                      const existing = prev.find(
                        (x) =>
                          (x.functionIdA === functionIdA &&
                            x.functionIdB === functionIdB) ||
                          (x.functionIdA === functionIdB &&
                            x.functionIdB === functionIdA),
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
                          functionIdA,
                          functionIdB,
                          enabled: true,
                          showCoords: true,
                        },
                      ];
                    });
                    setExpandedIds((prev) => {
                      const next = new Set(prev);
                      next.add(functionIdA);
                      return next;
                    });
                  },
                  onUpdateExtremum: (id, patch) =>
                    setExtremaItems((prev) =>
                      prev.map((x) => (x.id === id ? { ...x, ...patch } : x)),
                    ),
                  onRemoveExtremum: (id) =>
                    setExtremaItems((prev) => prev.filter((x) => x.id !== id)),
                  onUpdateInflection: (id, patch) =>
                    setInflectionItems((prev) =>
                      prev.map((x) => (x.id === id ? { ...x, ...patch } : x)),
                    ),
                  onRemoveInflection: (id) =>
                    setInflectionItems((prev) =>
                      prev.filter((x) => x.id !== id),
                    ),
                  onUpdateRoot: (id, patch) =>
                    setRootItems((prev) =>
                      prev.map((x) => (x.id === id ? { ...x, ...patch } : x)),
                    ),
                  onRemoveRoot: (id) =>
                    setRootItems((prev) => prev.filter((x) => x.id !== id)),
                  onUpdateIntersection: (id, patch) =>
                    setIntersectionItems((prev) =>
                      prev.map((x) => (x.id === id ? { ...x, ...patch } : x)),
                    ),
                  onRemoveIntersection: (id) =>
                    setIntersectionItems((prev) =>
                      prev.filter((x) => x.id !== id),
                    ),
                  operatorResults: compiledOperators,
                }}
                visibleHeatmapIds={visibleHeatmapIds}
                supportsHeatmap={true}
                supportsColormapRamps={true}
                legendById={legendById}
                inspectionResults={bivariateInspectionResults}
                vectorFieldInspectionResults={vectorFieldInspectionResults}
                selectedInspectionPoint={selectedInspectionPoint}
                onSelectInspectionPoint={setSelectedInspectionPoint}
                onAddInspectionPoint={(fnId) => addInspectionPoint(fnId)}
                onUpdateInspectionPoint={updateInspectionPoint}
                onRemoveInspectionPoint={removeInspectionPoint}
                criticalPoints={criticalPoints2d}
                hoveredCriticalPoint={hoveredCriticalPoint2d}
                onHoverCriticalPoint={setHoveredCriticalPoint2d}
                integrationResults={bivariateIntegrationResults}
                selectedIntegrationHandle={selectedBivariateIntHandle}
                onSelectIntegrationHandle={setSelectedBivariateIntHandle}
                getDefaultIntegrationBounds={() => odeViewBounds}
                odeResults={odeResults}
                odeEquilibria={odeEquilibria}
                selectedOdeIC={selectedOdeIC}
                onSelectOdeIC={setSelectedOdeIC}
                onAddOdeIC={(itemId) => addOdeIC(itemId)}
                onUpdateOdeIC={updateOdeIC}
                onRemoveOdeIC={removeOdeIC}
                selectedEquilibrium={selectedEquilibrium}
                onSelectEquilibrium={setSelectedEquilibrium}
                discreteMapOrbits={discreteMapOrbits}
                discreteMapLyapunovs={discreteMapLyapunovs}
                discreteMapPeriodic={discreteMapPeriodic}
                discreteMapBasinLegends={fieldSceneData.basinLegends}
                discreteMapBasinStatus={discreteMapBasinStatus}
                onApplyDiscretePreset={handleApplyDiscretePreset}
                discreteMapAnimations={discreteMapAnimMap}
                onToggleDiscreteAnimation={handleToggleDiscreteAnimation}
                onStepDiscreteAnimation={handleStepDiscreteAnimation}
                onResetDiscreteAnimation={handleResetDiscreteAnimation}
                onScrubDiscreteAnimation={handleScrubDiscreteAnimation}
                selectedPeriodicOrbit={selectedPeriodicOrbit}
                onSelectPeriodicOrbit={setSelectedPeriodicOrbit}
                higherOrderOdeParsed={higherOrderOdeParsed}
                higherOrderOdeResults={higherOrderOdeResults}
                onAddHigherOrderOdeIC={(itemId) => addHigherOrderOdeIC(itemId)}
                onUpdateHigherOrderOdeIC={updateHigherOrderOdeIC}
                onRemoveHigherOrderOdeIC={removeHigherOrderOdeIC}
                vectorSystem={vectorSystem}
                nonlinearResults={nonlinearResults}
                onResolveNonlinearSystem={resolveNonlinearSystemNow}
                nonlinearParamValues={params.values}
                params={params}
              />
            </>
          )
        }
        viewport={
          <>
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

            {!is3DViewport &&
              coordSystem === "cartesian" &&
              hoveredNonlinearHit && (
                <NonlinearSolutionTooltip
                  hit={hoveredNonlinearHit}
                  containerWidth={canvasSize.width}
                  containerHeight={canvasSize.height}
                  isPinned={
                    nonlinearSystems.find(
                      (s) => s.id === hoveredNonlinearHit.systemId,
                    )?.pinnedSolutionId === hoveredNonlinearHit.solutionId
                  }
                />
              )}

            {/* 2D Ctrl (Scale X/Y or Re/Im) Axis Scaling Indicator Overlay */}
            {!is3DViewport &&
              canvasSize.width > 0 &&
              canvasSize.height > 0 &&
              modifierKeys.ctrl &&
              pointerScreen &&
              (() => {
                const axisLayout2d =
                  coordSystem === "polar" ? "cross" : axisLayout;
                const { xAxisY, yAxisX } = getAxisScreenPositions2D(
                  transform,
                  canvasSize.width,
                  canvasSize.height,
                  axisLayout2d,
                );
                const axis = detectNearestAxis2D(
                  pointerScreen,
                  transform,
                  canvasSize.width,
                  canvasSize.height,
                  axisLayout2d,
                );
                const isX = axis === "x";
                const axisColor = isX ? "#ef4444" : "#10b981";
                const axisLabel =
                  coordSystem === "complex"
                    ? isX
                      ? "Re"
                      : "Im"
                    : isX
                      ? "X"
                      : "Y";
                const badgeX = Math.min(
                  canvasSize.width - 134,
                  Math.max(12, pointerScreen.x + 16),
                );
                const badgeY = Math.min(
                  canvasSize.height - 32,
                  Math.max(16, pointerScreen.y - 26),
                );
                const badgeText = `Ctrl · Scale ${axisLabel}`;
                const badgeW = axisLabel.length > 1 ? 124 : 118;

                if (isX) {
                  const ay = Math.max(
                    8,
                    Math.min(canvasSize.height - 8, xAxisY),
                  );
                  const x0 = 16;
                  const x1 = Math.max(x0 + 24, canvasSize.width - 16);
                  const mx = Math.max(
                    x0 + 20,
                    Math.min(x1 - 20, pointerScreen.x),
                  );
                  return (
                    <svg
                      width={canvasSize.width}
                      height={canvasSize.height}
                      className="pointer-events-none absolute inset-0"
                    >
                      <line
                        x1={x0}
                        y1={ay}
                        x2={x1}
                        y2={ay}
                        stroke={axisColor}
                        strokeOpacity={0.28}
                        strokeWidth={10}
                        strokeLinecap="round"
                      />
                      {drawIndicatorArrow(mx, ay, x0, ay, axisColor, 10)}
                      {drawIndicatorArrow(mx, ay, x1, ay, axisColor, 10)}
                      <line
                        x1={x0}
                        y1={ay - 7}
                        x2={x0}
                        y2={ay + 7}
                        stroke={axisColor}
                        strokeWidth={2}
                      />
                      <line
                        x1={x1}
                        y1={ay - 7}
                        x2={x1}
                        y2={ay + 7}
                        stroke={axisColor}
                        strokeWidth={2}
                      />
                      <circle
                        cx={mx}
                        cy={ay}
                        r={4}
                        fill={axisColor}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <g transform={`translate(${badgeX}, ${badgeY})`}>
                        <rect
                          x={0}
                          y={0}
                          width={badgeW}
                          height={22}
                          rx={3}
                          fill="rgba(15,23,42,0.88)"
                          stroke={axisColor}
                          strokeWidth={1}
                        />
                        <text
                          x={8}
                          y={14.5}
                          fill="#e2e8f0"
                          fontSize={10.5}
                          fontFamily="monospace"
                        >
                          {badgeText}
                        </text>
                      </g>
                    </svg>
                  );
                }

                const ax = Math.max(8, Math.min(canvasSize.width - 8, yAxisX));
                const y0 = 16;
                const y1 = Math.max(y0 + 24, canvasSize.height - 16);
                const my = Math.max(
                  y0 + 20,
                  Math.min(y1 - 20, pointerScreen.y),
                );
                return (
                  <svg
                    width={canvasSize.width}
                    height={canvasSize.height}
                    className="pointer-events-none absolute inset-0"
                  >
                    <line
                      x1={ax}
                      y1={y0}
                      x2={ax}
                      y2={y1}
                      stroke={axisColor}
                      strokeOpacity={0.28}
                      strokeWidth={10}
                      strokeLinecap="round"
                    />
                    {drawIndicatorArrow(ax, my, ax, y0, axisColor, 10)}
                    {drawIndicatorArrow(ax, my, ax, y1, axisColor, 10)}
                    <line
                      x1={ax - 7}
                      y1={y0}
                      x2={ax + 7}
                      y2={y0}
                      stroke={axisColor}
                      strokeWidth={2}
                    />
                    <line
                      x1={ax - 7}
                      y1={y1}
                      x2={ax + 7}
                      y2={y1}
                      stroke={axisColor}
                      strokeWidth={2}
                    />
                    <circle
                      cx={ax}
                      cy={my}
                      r={4}
                      fill={axisColor}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    <g transform={`translate(${badgeX}, ${badgeY})`}>
                      <rect
                        x={0}
                        y={0}
                        width={badgeW}
                        height={22}
                        rx={3}
                        fill="rgba(15,23,42,0.88)"
                        stroke={axisColor}
                        strokeWidth={1}
                      />
                      <text
                        x={8}
                        y={14.5}
                        fill="#e2e8f0"
                        fontSize={10.5}
                        fontFamily="monospace"
                      >
                        {badgeText}
                      </text>
                    </g>
                  </svg>
                );
              })()}

            {/* 3D Projected Shift (Pan Z / Pan XY) & Ctrl (Scale Axis) Indicator Overlay */}
            {is3DViewport &&
              canvasSize.width > 0 &&
              canvasSize.height > 0 &&
              (activeInteraction3d ||
                (pointerScreen && (modifierKeys.shift || modifierKeys.ctrl))) &&
              (() => {
                const { viewProj, eye } = getViewProjectionMatrix(
                  displayCamera3d,
                  canvasSize.width,
                  canvasSize.height,
                  false,
                  effectiveBounds3d,
                );
                const segs = getAxisSegments3D(
                  effectiveBounds3d,
                  axisLayout3d,
                  eye,
                );
                const proj = (p: Vec3) =>
                  projectWorldToScreen(
                    p,
                    viewProj,
                    canvasSize.width,
                    canvasSize.height,
                  );

                let mode:
                  | { kind: "panZ" }
                  | { kind: "panXY" }
                  | { kind: "scaleAxis"; axis: Axis3D }
                  | null = activeInteraction3d;

                if (!mode && pointerScreen) {
                  if (modifierKeys.shift) {
                    const choice = detectShiftPanAxis(
                      pointerScreen,
                      effectiveBounds3d,
                      axisLayout3d,
                      eye,
                      viewProj,
                      canvasSize.width,
                      canvasSize.height,
                      34,
                    );
                    mode =
                      choice === "z" ? { kind: "panZ" } : { kind: "panXY" };
                  } else if (modifierKeys.ctrl) {
                    const axis = detectNearestAxis3D(
                      pointerScreen,
                      effectiveBounds3d,
                      axisLayout3d,
                      eye,
                      viewProj,
                      canvasSize.width,
                      canvasSize.height,
                    );
                    mode = { kind: "scaleAxis", axis };
                  }
                }
                if (!mode) return null;

                const badgeX = pointerScreen
                  ? Math.min(
                      canvasSize.width - 132,
                      Math.max(12, pointerScreen.x + 16),
                    )
                  : 16;
                const badgeY = pointerScreen
                  ? Math.min(
                      canvasSize.height - 32,
                      Math.max(16, pointerScreen.y - 26),
                    )
                  : 16;

                if (mode.kind === "panZ") {
                  const p0 = proj(segs.z[0]);
                  const p1 = proj(segs.z[1]);
                  if (!p0 || !p1) return null;
                  const mx = 0.5 * (p0.x + p1.x);
                  const my = 0.5 * (p0.y + p1.y);
                  return (
                    <svg
                      width={canvasSize.width}
                      height={canvasSize.height}
                      className="pointer-events-none absolute inset-0"
                    >
                      <line
                        x1={p0.x}
                        y1={p0.y}
                        x2={p1.x}
                        y2={p1.y}
                        stroke="#3b82f6"
                        strokeOpacity={0.28}
                        strokeWidth={10}
                        strokeLinecap="round"
                      />
                      {drawIndicatorArrow(mx, my, p0.x, p0.y, "#3b82f6", 10)}
                      {drawIndicatorArrow(mx, my, p1.x, p1.y, "#3b82f6", 10)}
                      <circle
                        cx={mx}
                        cy={my}
                        r={4}
                        fill="#3b82f6"
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <g transform={`translate(${badgeX}, ${badgeY})`}>
                        <rect
                          x={0}
                          y={0}
                          width={108}
                          height={22}
                          rx={3}
                          fill="rgba(15,23,42,0.88)"
                          stroke="rgba(59,130,246,0.85)"
                          strokeWidth={1}
                        />
                        <text
                          x={8}
                          y={14.5}
                          fill="#e2e8f0"
                          fontSize={10.5}
                          fontFamily="monospace"
                        >
                          Shift · Pan Z
                        </text>
                      </g>
                    </svg>
                  );
                }

                if (mode.kind === "panXY") {
                  const pz = Math.max(
                    effectiveBounds3d.zMin,
                    Math.min(effectiveBounds3d.zMax, camera3d.target.z),
                  );
                  const c00 = proj({
                    x: effectiveBounds3d.xMin,
                    y: effectiveBounds3d.yMin,
                    z: pz,
                  });
                  const c10 = proj({
                    x: effectiveBounds3d.xMax,
                    y: effectiveBounds3d.yMin,
                    z: pz,
                  });
                  const c11 = proj({
                    x: effectiveBounds3d.xMax,
                    y: effectiveBounds3d.yMax,
                    z: pz,
                  });
                  const c01 = proj({
                    x: effectiveBounds3d.xMin,
                    y: effectiveBounds3d.yMax,
                    z: pz,
                  });
                  const cx =
                    0.5 * (effectiveBounds3d.xMin + effectiveBounds3d.xMax);
                  const cy =
                    0.5 * (effectiveBounds3d.yMin + effectiveBounds3d.yMax);
                  const xSpan = effectiveBounds3d.xMax - effectiveBounds3d.xMin;
                  const ySpan = effectiveBounds3d.yMax - effectiveBounds3d.yMin;
                  const pc = proj({ x: cx, y: cy, z: pz });
                  const pxp = proj({ x: cx + xSpan * 0.28, y: cy, z: pz });
                  const pxn = proj({ x: cx - xSpan * 0.28, y: cy, z: pz });
                  const pyp = proj({ x: cx, y: cy + ySpan * 0.28, z: pz });
                  const pyn = proj({ x: cx, y: cy - ySpan * 0.28, z: pz });
                  return (
                    <svg
                      width={canvasSize.width}
                      height={canvasSize.height}
                      className="pointer-events-none absolute inset-0"
                    >
                      {c00 && c10 && c11 && c01 && (
                        <polygon
                          points={`${c00.x},${c00.y} ${c10.x},${c10.y} ${c11.x},${c11.y} ${c01.x},${c01.y}`}
                          fill="rgba(99,102,241,0.10)"
                          stroke="rgba(99,102,241,0.72)"
                          strokeWidth={1.5}
                          strokeDasharray="6 4"
                        />
                      )}
                      {pc &&
                        pxp &&
                        drawIndicatorArrow(
                          pc.x,
                          pc.y,
                          pxp.x,
                          pxp.y,
                          "#ef4444",
                          9,
                        )}
                      {pc &&
                        pxn &&
                        drawIndicatorArrow(
                          pc.x,
                          pc.y,
                          pxn.x,
                          pxn.y,
                          "#ef4444",
                          9,
                        )}
                      {pc &&
                        pyp &&
                        drawIndicatorArrow(
                          pc.x,
                          pc.y,
                          pyp.x,
                          pyp.y,
                          "#10b981",
                          9,
                        )}
                      {pc &&
                        pyn &&
                        drawIndicatorArrow(
                          pc.x,
                          pc.y,
                          pyn.x,
                          pyn.y,
                          "#10b981",
                          9,
                        )}
                      {pc && (
                        <circle
                          cx={pc.x}
                          cy={pc.y}
                          r={3.5}
                          fill="#818cf8"
                          stroke="#ffffff"
                          strokeWidth={1.2}
                        />
                      )}
                      <g transform={`translate(${badgeX}, ${badgeY})`}>
                        <rect
                          x={0}
                          y={0}
                          width={114}
                          height={22}
                          rx={3}
                          fill="rgba(15,23,42,0.88)"
                          stroke="rgba(129,140,248,0.85)"
                          strokeWidth={1}
                        />
                        <text
                          x={8}
                          y={14.5}
                          fill="#e2e8f0"
                          fontSize={10.5}
                          fontFamily="monospace"
                        >
                          Shift · Pan XY
                        </text>
                      </g>
                    </svg>
                  );
                }

                const axisColor =
                  mode.axis === "x"
                    ? "#ef4444"
                    : mode.axis === "y"
                      ? "#10b981"
                      : "#3b82f6";
                const axisLabel = mode.axis.toUpperCase();
                const [wa, wb] = segs[mode.axis];
                const p0 = proj(wa);
                const p1 = proj(wb);
                if (!p0 || !p1) return null;
                const mx = 0.5 * (p0.x + p1.x);
                const my = 0.5 * (p0.y + p1.y);
                const dx = p1.x - p0.x;
                const dy = p1.y - p0.y;
                const len = Math.hypot(dx, dy);
                const ux = len > 1e-4 ? dx / len : 0;
                const uy = len > 1e-4 ? dy / len : -1;
                const tx = -uy * 7;
                const ty = ux * 7;
                return (
                  <svg
                    width={canvasSize.width}
                    height={canvasSize.height}
                    className="pointer-events-none absolute inset-0"
                  >
                    <line
                      x1={p0.x}
                      y1={p0.y}
                      x2={p1.x}
                      y2={p1.y}
                      stroke={axisColor}
                      strokeOpacity={0.28}
                      strokeWidth={10}
                      strokeLinecap="round"
                    />
                    {drawIndicatorArrow(mx, my, p0.x, p0.y, axisColor, 10)}
                    {drawIndicatorArrow(mx, my, p1.x, p1.y, axisColor, 10)}
                    <line
                      x1={p0.x - tx}
                      y1={p0.y - ty}
                      x2={p0.x + tx}
                      y2={p0.y + ty}
                      stroke={axisColor}
                      strokeWidth={2}
                    />
                    <line
                      x1={p1.x - tx}
                      y1={p1.y - ty}
                      x2={p1.x + tx}
                      y2={p1.y + ty}
                      stroke={axisColor}
                      strokeWidth={2}
                    />
                    <circle
                      cx={mx}
                      cy={my}
                      r={4}
                      fill={axisColor}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    <g transform={`translate(${badgeX}, ${badgeY})`}>
                      <rect
                        x={0}
                        y={0}
                        width={118}
                        height={22}
                        rx={3}
                        fill="rgba(15,23,42,0.88)"
                        stroke={axisColor}
                        strokeWidth={1}
                      />
                      <text
                        x={8}
                        y={14.5}
                        fill="#e2e8f0"
                        fontSize={10.5}
                        fontFamily="monospace"
                      >
                        Ctrl · Scale {axisLabel}
                      </text>
                    </g>
                  </svg>
                );
              })()}

            {/* 2D Colormap & Derived Curve Legend Overlays (Cartesian & Polar) */}
            {showColormapLegend &&
              !is3DViewport &&
              coordSystem !== "complex" && (
                <>
                  <PlotColormapLegendOverlay
                    legends={fieldSceneData.colormapLegends}
                  />
                  {coordSystem === "cartesian" && (
                    <PlotDerivedCurveLegendOverlay
                      entries={derivedCurveLegends}
                    />
                  )}
                </>
              )}

            {/* 3D Colormap Legend Overlay */}
            {showColormapLegend &&
              is3DViewport &&
              workspaceTab !== "complex" &&
              scene3dContent &&
              scene3dContent.colormapLegends.length > 0 && (
                <PlotColormapLegendOverlay
                  legends={scene3dContent.colormapLegends}
                />
              )}

            {/* 3D Complex Domain Coloring Hue Legend */}
            {showColormapLegend &&
              is3DViewport &&
              workspaceTab === "complex" &&
              scene3dContent?.legend && (
                <div className="pointer-events-none absolute top-2.5 right-2.5 bg-primary/85 backdrop-blur-sm border border-text/15 dark:border-white/15 px-2.5 py-1.5 w-44 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-text/80">
                    <span className="shrink-0">
                      {scene3dContent.legend.label}
                    </span>
                    {scene3dContent.legend.colormap && (
                      <span className="truncate text-text/55">
                        {getRampDef(scene3dContent.legend.colormap).name}
                        {scene3dContent.legend.reverse ? " (rev)" : ""}
                      </span>
                    )}
                  </div>
                  <div
                    className="h-2 w-full rounded-[1px] border border-text/12 dark:border-white/12"
                    style={{
                      background: scene3dContent.legend.colormap
                        ? rampCss(
                            getRampDef(scene3dContent.legend.colormap),
                            scene3dContent.legend.reverse,
                          )
                        : complexHueLegendCss,
                    }}
                  />
                  <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-text/70">
                    <span>{scene3dContent.legend.min.toFixed(2)}</span>
                    <span>{scene3dContent.legend.max.toFixed(2)}</span>
                  </div>
                </div>
              )}

            {/* 3D Live Gizmo Drag Readout HUD */}
            {workspaceTab === "3d" && gizmoDragReadout && (
              <div className="pointer-events-none absolute top-2.5 left-2.5 bg-primary/90 backdrop-blur-sm border border-secondary/40 px-2.5 py-1 text-[11px] font-mono tabular-nums text-text">
                {gizmoDragReadout}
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

            {/* Optional Complex argument hue / fractal ramp legend (2D) */}
            {!is3DViewport &&
              coordSystem === "complex" &&
              complexMode !== "numbers" &&
              complexRenderConfig.showHueLegend &&
              (complexMode === "fractal" ? (
                <div className="pointer-events-none absolute top-2.5 right-2.5 bg-primary/92 border border-text/15 dark:border-white/15 px-2.5 py-1.5 w-48 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-text/75">
                    <span>
                      {complexFractalConfig.method === "escapeTime"
                        ? complexFractalConfig.smoothColoring
                          ? "Smooth N"
                          : "Escape N"
                        : "Root Basins"}
                    </span>
                    <span className="font-mono truncate max-w-24">
                      {complexFractalConfig.method === "escapeTime" ||
                      complexFractalConfig.rootColorMode === "rampByRoot"
                        ? `${getRampDef(complexFractalConfig.colorRamp).name}${complexFractalConfig.reverseRamp ? " (rev)" : ""}`
                        : "OKLCH"}
                    </span>
                  </div>
                  <div
                    className="h-2.5 w-full rounded-[1px] border border-text/15 dark:border-white/15"
                    style={{
                      background:
                        complexFractalConfig.method === "escapeTime" ||
                        complexFractalConfig.rootColorMode === "rampByRoot"
                          ? rampCss(
                              getRampDef(complexFractalConfig.colorRamp),
                              complexFractalConfig.reverseRamp,
                            )
                          : complexHueLegendCss,
                    }}
                  />
                  <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-text/75">
                    {complexFractalConfig.method === "escapeTime" ? (
                      <>
                        <span>0</span>
                        <span>
                          {Math.round(complexFractalConfig.maxIterations * 0.5)}
                        </span>
                        <span>{complexFractalConfig.maxIterations}</span>
                      </>
                    ) : (
                      <>
                        <span>−π</span>
                        <span>arg(z*)</span>
                        <span>+π</span>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="pointer-events-none absolute top-2.5 right-2.5 bg-primary/92 border border-text/15 dark:border-white/15 px-2.5 py-1.5 w-48 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-text/75">
                    <span>arg(f(z))</span>
                    <span className="font-mono">
                      {complexRenderConfig.colorSpace.toUpperCase()}
                    </span>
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
              ))}

            {/* Live Complex pointer inspection HUD (2D) */}
            {!is3DViewport && coordSystem === "complex" && (
              <ComplexHoverHud
                transform={transform}
                evaluator={activeCompiledComplex?.evaluator ?? null}
                precision={complexInspectionConfig.precision}
                showPolar={complexInspectionConfig.showPolar}
                showDerivative={complexInspectionConfig.showDerivative}
                angleUnit={angleUnit}
                subscribePointer={subscribeComplexPointer}
                complexMode={complexMode}
                fractalConfig={complexFractalConfig}
                compiledFractal={activeCompiledFractal}
              />
            )}

            {backendError && (
              <div
                role="alert"
                className="absolute inset-x-4 top-4 border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
              >
                {backendError}
              </div>
            )}
          </>
        }
        dockedBottom={
          <>
            {is3DViewport && dynamics3dTrayOpen && dynamics3dTrayItemId && (
              <Plot3DDynamicsTray
                open={dynamics3dTrayOpen}
                onClose={() => {
                  setDynamics3dTrayOpen(false);
                  setHighlightedPoincareWorld3d(null);
                }}
                view={dynamics3dTrayView}
                onChangeView={setDynamics3dTrayView}
                sliceKind={dynamics3dTraySliceKind}
                onChangeSliceKind={setDynamics3dTraySliceKind}
                itemName={
                  plot3dItems.find((it) => it.id === dynamics3dTrayItemId)
                    ?.name ?? "Dynamical system"
                }
                poincareCrossings={
                  ode3dPoincareCrossings.get(dynamics3dTrayItemId) ?? []
                }
                onSelectPoincareWorld={setHighlightedPoincareWorld3d}
                bifurcation={
                  dynamics3dJobs.resultsByItem.get(dynamics3dTrayItemId)
                    ?.bifurcation
                }
                onJumpParameter={(paramName, val) => {
                  params.setValue(paramName, Number(val.toFixed(4)));
                }}
                lyapunov={
                  dynamics3dJobs.resultsByItem.get(dynamics3dTrayItemId)
                    ?.lyapunov
                }
                basinSlice={
                  dynamics3dJobs.resultsByItem.get(dynamics3dTrayItemId)
                    ?.basinSlice
                }
                ftleSlice={
                  dynamics3dJobs.resultsByItem.get(dynamics3dTrayItemId)
                    ?.ftleSlice
                }
              />
            )}
            {is3DViewport &&
              (() => {
                const activePde =
                  pde3dItems.find(
                    (it) =>
                      it.id === selectedPlot3dId &&
                      it.visible &&
                      it.timeDependent,
                  ) ?? pde3dItems.find((it) => it.visible && it.timeDependent);
                if (!activePde) return null;
                return (
                  <div className="pointer-events-none flex justify-center pb-2">
                    <PdePlaybackBar
                      item={activePde}
                      solution={pdeJobs.solutions.get(activePde.id)}
                      onUpdatePlayback={(patch) =>
                        setPlot3dItems((prev) =>
                          prev.map((it) =>
                            it.id === activePde.id && it.kind === "pde"
                              ? {
                                  ...it,
                                  playback: { ...it.playback, ...patch },
                                }
                              : it,
                          ),
                        )
                      }
                    />
                  </div>
                );
              })()}
            <MathKeyboardTray />
          </>
        }
      />
    </MathKeyboardProvider>
  );
}
