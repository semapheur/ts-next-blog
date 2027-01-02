"use client";

import {
  PlotCriticalPointsSection,
  PlotIntegralsSection,
  PlotTangentsSection,
} from "lib/components/plot/PlotCalculusSections";
import PlotDisplaySettingsSection from "lib/components/plot/PlotDisplaySettingsSection";
import {
  AXIS_SCALE_STORAGE_KEYS,
  DEFAULT_AXIS_SCALING_2D,
  isAnyAxisNonlinear2D,
  loadAxisScaling2D,
  remapViewTransformForAxisChange,
  saveAxisScaling2D,
  type AxisScaling2D,
} from "lib/graphing/axisScaling";
import PlotExpressionsSection, {
  type CodomainLegendMeta,
  type CompiledExprEntry,
  type CompiledParamEntry,
  type CompiledQuiverEntry,
  type Plot2dAddKind,
  type Plot2dAddOptions,
  type Plot2dExprItem,
} from "lib/components/plot/PlotExpressionsSection";
import PlotTopToolbar from "lib/components/plot/PlotTopToolbar";
import { PlotSegmented } from "lib/components/plot/PlotUiPrimitives";
import {
  PlotColormapLegendOverlay,
  PlotDerivedCurveLegendOverlay,
  type DerivedCurveLegendEntry,
} from "lib/components/plot/PlotViewportOverlays";
import type { CompiledUnivariateOperator } from "lib/graphing/univariateCalculus";
import { useUnivariateOperatorsAsync } from "lib/graphing/useUnivariateOperatorAsync";
import {
  makeDefaultNonlinearSystemItem,
  type NonlinearSolutionHit,
} from "lib/graphing/nonlinearSystemEngine";
import { useNonlinearSystemsAsync } from "lib/graphing/useNonlinearSystemAsync";
import { NonlinearSolutionTooltip } from "lib/components/plot/NonlinearSolutionTooltip";
import { MathKeyboardProvider } from "lib/components/math/MathKeyboardContext";
import MathKeyboardTray from "lib/components/math/MathKeyboardTray";
import PlotWorkspaceShell from "lib/components/plot/PlotWorkspaceShell";
import type { PlotExportFormat } from "lib/graphing/plotExport";
import {
  extractParametersFromExpressions,
  useExpressionParameters,
} from "lib/mathEditor/mathParameters";
import {
  compileSvgSceneItems,
  computeSvgCalculusSummary,
  computeSvgColormapLegends,
  Svg2dPlot,
  type ComputedCalculusSummary,
  type SvgColormapLegendEntry,
  type SvgContourPlotItem,
  type SvgCoordMode,
  type SvgInteractionMode,
  type SvgPlotCallbacks,
  type SvgQuiverFieldItem,
  type SvgSceneState,
} from "lib/controller/svg2dPlotController";
import {
  BIVARIATE_POINT_COLORS,
  DEFAULT_BIVARIATE_GRADIENT_FIELD,
  DEFAULT_VECTOR_FIELD_CURL,
  DEFAULT_VECTOR_FIELD_DIVERGENCE,
  evaluateBivariateDiff,
  evaluateVectorFieldInspect,
  isBivariateDiffEnabled,
  nextBivariatePointLabel,
  type BivariateDiffResult,
  type VectorFieldInspectResult,
} from "lib/graphing/bivariateCalculus";
import { detectCriticalPoints3D } from "lib/graphing/plot3dCalculus";
import type { CriticalPoint3D } from "lib/graphing/plot3dTypes";
import type { HoveredCriticalPoint } from "lib/components/plot/CriticalPointsPanel";
import {
  applyBivariateIntegrationHandleDrag,
  computeBivariateIntegrals,
  hasAnyBivariateIntegrationEnabled,
  type BivariateIntegrationHandle,
  type BivariateIntegrationResult,
} from "lib/graphing/bivariateIntegration";
import { getWorldBounds } from "lib/graphing/mathEngine";
import {
  DEFAULT_ODE_SOLVER_SCALAR,
  DEFAULT_SCALAR_ODE_SETTINGS,
  DEFAULT_VECTOR_FIELD_DYNAMICAL_SYSTEM,
  ODE_IC_COLORS,
  findEquilibria,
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
  DEFAULT_DISCRETE_PERIODIC,
  HENON_DEFAULT_PARAMETERS,
  iterateDiscreteOrbit,
  makeDefaultDiscreteMapItem,
  type DiscreteAttractorPreset2D,
  type DiscreteLyapunovResult,
  type DiscreteOrbitResult,
  type PeriodicOrbitAnalysis,
} from "lib/graphing/discreteMapEngine";
import { useDiscreteMapJobs } from "lib/graphing/useDiscreteMapJobs";
import {
  clampOdeOrder,
  clampPhaseAxes,
  integrateHigherOrderOde,
  makeDefaultHigherOrderOdeItem,
  resizeHigherOrderValues,
  type HigherOrderOdeIntegrationResult,
  type ParsedHigherOrderOde,
} from "lib/graphing/higherOrderOdeEngine";
import {
  makeDefaultVector2DItem,
  resolveVectorSystem,
} from "lib/graphing/vector2dEngine";
import { convertAngle } from "lib/graphing/polarMath";
import {
  DEFAULT_CURVE_COLORS,
  type AngleUnit,
  type AxisLayout,
  type BivariateInspectionPoint,
  type DiscreteMapItem,
  type ExtremumItem,
  type HigherOrderOdeInitialCondition,
  type HigherOrderOdeItem,
  type NonlinearSystemItem,
  type Vector2DItem,
  type InflectionItem,
  type IntegralItem,
  type IntersectionItem,
  type OdeInitialCondition,
  type ParametricCurveItem,
  type PolarFunctionItem,
  type PolarIntegralItem,
  type PolarTangentItem,
  type RealFunctionItem,
  type RootItem,
  type SnappingConfig,
  type TangentItem,
  type ViewTransform,
} from "lib/graphing/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

let uidCounter = 1;
function makeId(prefix: string): string {
  return `${prefix}-${uidCounter++}`;
}

function nextColor(index: number): string {
  return DEFAULT_CURVE_COLORS[index % DEFAULT_CURVE_COLORS.length];
}

const INITIAL_REAL_FUNCTIONS: RealFunctionItem[] = [
  {
    id: "fn-1",
    kind: "function",
    name: "f",
    expression: "0.15*x^3 - 1.2*x",
    color: DEFAULT_CURVE_COLORS[0],
    visible: true,
  },
];

const INITIAL_POLAR_FUNCTIONS: PolarFunctionItem[] = [
  {
    id: "polar-1",
    kind: "polar",
    name: "r",
    expression: "3*cos(3*theta)",
    thetaMin: 0,
    thetaMax: Math.PI * 2,
    color: DEFAULT_CURVE_COLORS[4],
    visible: true,
  },
];

const EMPTY_SUMMARY: ComputedCalculusSummary = {
  tangents: new Map(),
  polarTangents: new Map(),
  integrals: new Map(),
  polarIntegrals: new Map(),
  extrema: new Map(),
  inflections: new Map(),
  roots: new Map(),
  intersections: new Map(),
  polarExtrema: new Map(),
};

const EMPTY_LEGENDS: SvgColormapLegendEntry[] = [];

const MODE_OPTIONS: Array<{
  id: SvgInteractionMode;
  label: string;
  title: string;
  hint: string;
}> = [
  {
    id: "pan",
    label: "Pan",
    title:
      "Drag to pan, scroll to zoom, Ctrl+scroll to scale axis, Shift+drag to zoom box",
    hint: "Drag to pan · Scroll to zoom · Ctrl+scroll to scale axis · Shift+drag to zoom box",
  },
  {
    id: "tangent",
    label: "Tangent",
    title: "Click a curve to place a tangent line and drag along the curve",
    hint: "Click a curve to place a tangent line · Drag its point along the curve",
  },
  {
    id: "integral",
    label: "Integral",
    title: "Click a curve to shade a definite integral and drag bounds",
    hint: "Click a curve to shade an integral · Drag the a and b handles",
  },
  {
    id: "extremum",
    label: "Extrema",
    title: "Click a curve to toggle visible local minima and maxima",
    hint: "Click a curve to toggle visible local minima and maxima",
  },
  {
    id: "root",
    label: "Roots",
    title: "Click a curve to mark roots f(x) = 0",
    hint: "Click a curve to mark roots f(x) = 0",
  },
  {
    id: "intersect",
    label: "Intersect",
    title: "Click two curves consecutively to mark intersections",
    hint: "Click the first function curve to find intersections",
  },
  {
    id: "inspect",
    label: "Inspect",
    title:
      "Click to add inspection points on a Function f(x,y) or Vector field (P, Q); drag markers to move",
    hint: "Click to add an inspection point on a Function f(x,y) or Vector field · Drag markers to move · Shift+click moves selected",
  },
  {
    id: "ic",
    label: "IC",
    title:
      "Click to place initial conditions on a y′(x) ODE, Higher-Order ODE, Dynamical System, or Discrete Map; drag markers to reposition",
    hint: "Click to place an initial condition on a y′(x) ODE, Higher-Order ODE, Dynamical System, or Discrete Map · Drag markers to reposition · Shift+click moves selected",
  },
];

export default function InteractiveSvgPlotApp() {
  // Shell visibility state
  const [panelOpen, setPanelOpen] = useState(true);
  const [toolbarOpen, setToolbarOpen] = useState(true);

  // Coordinate & view state
  const [coordMode, setCoordMode] = useState<SvgCoordMode>("cartesian");
  const [angleUnit, setAngleUnit] = useState<AngleUnit>("rad");
  const [axisLayout, setAxisLayout] = useState<AxisLayout>("cross");
  const [showMinorGrid, setShowMinorGrid] = useState(true);
  const [axisScaling, setAxisScaling] = useState<AxisScaling2D>(
    DEFAULT_AXIS_SCALING_2D,
  );
  const [axisScalingNotice, setAxisScalingNotice] = useState<string | null>(
    null,
  );
  const [axisScalingLoaded, setAxisScalingLoaded] = useState(false);
  const [showColormapLegend, setShowColormapLegend] = useState(true);
  const [mode, setMode] = useState<SvgInteractionMode>("pan");
  const [snapping, setSnapping] = useState<SnappingConfig>({
    enabled: true,
    thresholdPx: 22,
    showCoords: true,
  });

  // Plot collections
  const [realFunctions, setRealFunctions] = useState<RealFunctionItem[]>(
    INITIAL_REAL_FUNCTIONS,
  );
  const [polarFunctions, setPolarFunctions] = useState<PolarFunctionItem[]>(
    INITIAL_POLAR_FUNCTIONS,
  );
  const [parametricCurves, setParametricCurves] = useState<
    ParametricCurveItem[]
  >([]);
  const [contourPlots, setContourPlots] = useState<SvgContourPlotItem[]>([]);
  const [quiverFields, setQuiverFields] = useState<SvgQuiverFieldItem[]>([]);
  const [discreteMaps, setDiscreteMaps] = useState<DiscreteMapItem[]>([]);
  const [higherOrderOdes, setHigherOrderOdes] = useState<HigherOrderOdeItem[]>(
    [],
  );
  const [vectors, setVectors] = useState<Vector2DItem[]>([]);
  const vectorSystem = useMemo(() => resolveVectorSystem(vectors), [vectors]);
  const [nonlinearSystems, setNonlinearSystems] = useState<
    NonlinearSystemItem[]
  >([]);
  const [hoveredNonlinearHit, setHoveredNonlinearHit] =
    useState<NonlinearSolutionHit | null>(null);
  const [discreteMapAnimations, setDiscreteMapAnimations] = useState<
    Record<string, { playing: boolean; step: number }>
  >({});
  const [itemOrder, setItemOrder] = useState<string[]>(() => [
    ...INITIAL_REAL_FUNCTIONS.map((f) => f.id),
    ...INITIAL_POLAR_FUNCTIONS.map((f) => f.id),
  ]);

  // Calculus overlays
  const [tangents, setTangents] = useState<TangentItem[]>([]);
  const [polarTangents, setPolarTangents] = useState<PolarTangentItem[]>([]);
  const [integrals, setIntegrals] = useState<IntegralItem[]>([]);
  const [polarIntegrals, setPolarIntegrals] = useState<PolarIntegralItem[]>([]);
  const [extrema, setExtrema] = useState<ExtremumItem[]>([]);
  const [inflections, setInflections] = useState<InflectionItem[]>([]);
  const [roots, setRoots] = useState<RootItem[]>([]);
  const [intersections, setIntersections] = useState<IntersectionItem[]>([]);
  const [pendingIntersectFnId, setPendingIntersectFnId] = useState<
    string | null
  >(null);
  const [polarExtrema, setPolarExtrema] = useState<ExtremumItem[]>([]);
  const [selectedInspectionPoint, setSelectedInspectionPoint] = useState<{
    functionId: string;
    pointId: string;
  } | null>(null);
  const [selectedIntegrationHandle, setSelectedIntegrationHandle] =
    useState<BivariateIntegrationHandle | null>(null);
  const [hoveredCriticalPoint2d, setHoveredCriticalPoint2d] =
    useState<HoveredCriticalPoint | null>(null);
  const [criticalPoints2d, setCriticalPoints2d] = useState<
    Map<string, CriticalPoint3D[]>
  >(() => new Map());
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

  // View revision counter so extrema and legends recalculate on pan/zoom
  const [viewTick, setViewTick] = useState(0);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const params = useExpressionParameters();

  const wrapRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<Svg2dPlot | null>(null);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Switch angle unit while keeping polar bounds & overlays mathematically identical
  const handleAngleUnitChange = (nextUnit: AngleUnit) => {
    if (nextUnit === angleUnit) return;
    const prevUnit = angleUnit;
    setAngleUnit(nextUnit);
    setPolarFunctions((prev) =>
      prev.map((p) => ({
        ...p,
        thetaMin: convertAngle(p.thetaMin, prevUnit, nextUnit),
        thetaMax: convertAngle(p.thetaMax, prevUnit, nextUnit),
      })),
    );
    setPolarTangents((prev) =>
      prev.map((t) => ({
        ...t,
        theta: convertAngle(t.theta, prevUnit, nextUnit),
      })),
    );
    setPolarIntegrals((prev) =>
      prev.map((ig) => ({
        ...ig,
        a: convertAngle(ig.a, prevUnit, nextUnit),
        b: convertAngle(ig.b, prevUnit, nextUnit),
      })),
    );
  };

  const discreteMapAnimCaps = useMemo(() => {
    const caps: Record<string, number> = {};
    for (const dm of discreteMaps) {
      const anim = discreteMapAnimations[dm.id];
      if (anim) {
        caps[dm.id] = Math.max(
          0,
          Math.min(dm.iterations, Math.floor(anim.step)),
        );
      }
    }
    return caps;
  }, [discreteMaps, discreteMapAnimations]);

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
        for (const dm of discreteMaps) {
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
  }, [discreteMaps, discreteMapAnimations]);

  const svgViewportSnapshot = useMemo(() => {
    void viewTick;
    const ctrl = controllerRef.current;
    if (!ctrl) {
      return {
        bounds: { xMin: -8, xMax: 8, yMin: -6, yMax: 6 },
        widthPx: 800,
        heightPx: 600,
      };
    }
    const size = ctrl.getViewportSize();
    return {
      bounds: getWorldBounds(ctrl.getTransform(), size.width, size.height),
      widthPx: Math.max(240, Math.round(size.width || 800)),
      heightPx: Math.max(200, Math.round(size.height || 600)),
    };
  }, [viewTick]);

  const {
    results: nonlinearResults,
    resolveSystemNow: resolveNonlinearSystemNow,
  } = useNonlinearSystemsAsync({
    active: coordMode === "cartesian",
    systems: nonlinearSystems,
    viewportBounds: svgViewportSnapshot.bounds,
    paramValues: params.values,
  });

  const asyncOperatorResults = useUnivariateOperatorsAsync({
    active: coordMode === "cartesian",
    realFunctions,
    xMin: svgViewportSnapshot.bounds.xMin,
    xMax: svgViewportSnapshot.bounds.xMax,
    ySpanHint:
      svgViewportSnapshot.bounds.yMax - svgViewportSnapshot.bounds.yMin,
    viewportWidthPx: svgViewportSnapshot.widthPx,
    paramValues: params.values,
  });

  const discreteJobs = useDiscreteMapJobs();

  const discreteMapCloudsRecord = useMemo(() => {
    const out: Record<string, Array<{ x: number; y: number }>> = {};
    for (const [id, res] of discreteJobs.resultsByItem.entries()) {
      if (res.attractorCloud) out[id] = res.attractorCloud.points;
    }
    return out;
  }, [discreteJobs.resultsByItem]);

  const discreteMapPeriodicRecord = useMemo(() => {
    const out: Record<string, PeriodicOrbitAnalysis[]> = {};
    for (const [id, res] of discreteJobs.resultsByItem.entries()) {
      if (res.periodic) out[id] = res.periodic;
    }
    return out;
  }, [discreteJobs.resultsByItem]);

  useEffect(() => {
    setAxisScaling(loadAxisScaling2D(AXIS_SCALE_STORAGE_KEYS.svg2d));
    setAxisScalingLoaded(true);
  }, []);

  useEffect(() => {
    if (!axisScalingLoaded) return;
    saveAxisScaling2D(AXIS_SCALE_STORAGE_KEYS.svg2d, axisScaling);
  }, [axisScaling, axisScalingLoaded]);

  const handleChangeAxisScaling = useCallback(
    (next: AxisScaling2D) => {
      const ctrl = controllerRef.current;
      if (ctrl && coordMode === "cartesian") {
        const size = ctrl.getViewportSize();
        const prev = axisScaling;
        const result = remapViewTransformForAxisChange(
          ctrl.getTransform(),
          size.width,
          size.height,
          prev,
          next,
        );
        setAxisScaling(next);
        setAxisScalingNotice(
          result.notices.length > 0 ? result.notices.join(" ") : null,
        );
        ctrl.setTransform(result.transform);
      } else {
        setAxisScaling(next);
        setAxisScalingNotice(null);
      }
    },
    [axisScaling, coordMode],
  );

  const sceneState: SvgSceneState = useMemo(
    () => ({
      coordMode,
      angleUnit,
      axisLayout,
      showMinorGrid,
      axisScaling:
        coordMode === "cartesian" && isAnyAxisNonlinear2D(axisScaling)
          ? axisScaling
          : undefined,
      mode,
      snapping,
      realFunctions,
      polarFunctions,
      parametricCurves,
      contourPlots,
      quiverFields,
      discreteMaps,
      discreteMapAnimations: discreteMapAnimCaps,
      discreteMapClouds: discreteMapCloudsRecord,
      discreteMapPeriodic: discreteMapPeriodicRecord,
      higherOrderOdes,
      vectors,
      nonlinearSystems,
      nonlinearResults,
      tangents,
      polarTangents,
      integrals,
      polarIntegrals,
      extrema,
      inflections,
      roots,
      intersections,
      polarExtrema,
      paramValues: params.values,
      drawOrder: itemOrder,
      selectedInspectionPoint,
      selectedIntegrationHandle,
      criticalPoints2d,
      hoveredCriticalPoint2d,
      selectedOdeIC,
      selectedEquilibrium,
      selectedPeriodicOrbit,
      asyncOperatorResults,
    }),
    [
      coordMode,
      angleUnit,
      axisLayout,
      showMinorGrid,
      axisScaling,
      mode,
      snapping,
      realFunctions,
      polarFunctions,
      parametricCurves,
      contourPlots,
      quiverFields,
      discreteMaps,
      discreteMapAnimCaps,
      discreteMapCloudsRecord,
      discreteMapPeriodicRecord,
      higherOrderOdes,
      vectors,
      nonlinearSystems,
      nonlinearResults,
      tangents,
      polarTangents,
      integrals,
      polarIntegrals,
      extrema,
      inflections,
      roots,
      intersections,
      polarExtrema,
      params.values,
      itemOrder,
      selectedInspectionPoint,
      selectedIntegrationHandle,
      criticalPoints2d,
      hoveredCriticalPoint2d,
      selectedOdeIC,
      selectedEquilibrium,
      selectedPeriodicOrbit,
      asyncOperatorResults,
    ],
  );

  const compiled = useMemo(
    () => compileSvgSceneItems(sceneState),
    [sceneState],
  );

  // Build map shapes expected by unified PlotExpressionsSection
  const compiledMaps = useMemo(() => {
    const realMap = new Map<string, CompiledExprEntry>();
    const operatorMap = new Map<string, CompiledUnivariateOperator>();
    const derivedCurveLegends: DerivedCurveLegendEntry[] = [];
    for (const c of compiled.real) {
      realMap.set(c.item.id, { tex: c.tex, error: c.error });
      for (const opEntry of c.operators) {
        const key = `${c.item.id}:${opEntry.op.id}`;
        operatorMap.set(key, opEntry.compiled);
        if (opEntry.op.visible && opEntry.compiled.ok) {
          if (
            !opEntry.compiled.evaluator &&
            opEntry.compiled.status !== "computing"
          ) {
            continue;
          }
          derivedCurveLegends.push({
            id: key,
            label: opEntry.compiled.label,
            color: opEntry.op.color,
            lineStyle: opEntry.op.lineStyle,
            detail:
              opEntry.compiled.effectiveDirection === "right"
                ? "x < a"
                : opEntry.compiled.effectiveDirection === "left"
                  ? "x > a"
                  : undefined,
            status: opEntry.compiled.status,
            progress: opEntry.compiled.progress,
            backend: opEntry.compiled.backend,
            isPartial: opEntry.compiled.isPartial,
          });
        }
      }
    }
    const polarMap = new Map<string, CompiledExprEntry>();
    for (const c of compiled.polar) {
      polarMap.set(c.item.id, { tex: c.tex, error: c.error });
    }
    const paramMap = new Map<string, CompiledParamEntry>();
    for (const c of compiled.parametric) {
      paramMap.set(c.item.id, {
        xTex: c.xTex,
        yTex: c.yTex,
        error: c.error,
      });
    }
    const scalarMap = new Map<string, CompiledExprEntry>();
    for (const c of compiled.contours) {
      scalarMap.set(c.item.id, { tex: c.tex, error: c.error });
    }
    for (const c of compiled.scalarOdes) {
      scalarMap.set(c.item.id, { tex: c.tex, error: c.error });
    }
    const quiverMap = new Map<string, CompiledQuiverEntry>();
    for (const c of compiled.quivers) {
      quiverMap.set(c.item.id, {
        pTex: c.pTex,
        qTex: c.qTex,
        error: c.error,
      });
    }
    for (const c of compiled.discreteMaps) {
      quiverMap.set(c.item.id, {
        pTex: c.xTex,
        qTex: c.yTex,
        error: c.error,
      });
    }
    return {
      realMap,
      operatorMap,
      derivedCurveLegends,
      polarMap,
      paramMap,
      scalarMap,
      quiverMap,
    };
  }, [compiled]);

  const inspectionResults = useMemo(() => {
    const map = new Map<string, BivariateDiffResult>();
    for (const entry of compiled.contours) {
      if (!entry.fn || !isBivariateDiffEnabled(entry.item)) continue;
      const pts = entry.item.inspectionPoints;
      if (!pts || pts.length === 0) continue;
      for (const pt of pts) {
        map.set(
          `${entry.item.id}:${pt.id}`,
          evaluateBivariateDiff(entry.fn, pt.x, pt.y),
        );
      }
    }
    return map;
  }, [compiled.contours]);

  const bivariateIntegrationResults = useMemo(() => {
    const map = new Map<string, BivariateIntegrationResult>();
    for (const entry of compiled.contours) {
      if (
        !entry.fn ||
        !hasAnyBivariateIntegrationEnabled(entry.item.integration)
      ) {
        continue;
      }
      map.set(
        entry.item.id,
        computeBivariateIntegrals(
          entry.fn,
          entry.item.integration,
          params.values,
        ),
      );
    }
    return map;
  }, [compiled.contours, params.values]);

  const vectorFieldInspectionResults = useMemo(() => {
    const map = new Map<string, VectorFieldInspectResult>();
    for (const entry of compiled.quivers) {
      if (!entry.pFn || !entry.qFn) continue;
      const pts = entry.item.inspectionPoints;
      if (!pts || pts.length === 0) continue;
      for (const pt of pts) {
        map.set(
          `${entry.item.id}:${pt.id}`,
          evaluateVectorFieldInspect(entry.pFn, entry.qFn, pt.x, pt.y),
        );
      }
    }
    return map;
  }, [compiled.quivers]);

  const odeResults = useMemo(() => {
    const map = new Map<string, OdeIntegrationResult>();
    if (coordMode !== "cartesian") return map;
    const ctrl = controllerRef.current;
    const bounds = ctrl
      ? getWorldBounds(
          ctrl.getTransform(),
          ctrl.getViewportSize().width,
          ctrl.getViewportSize().height,
        )
      : { xMin: -8, xMax: 8, yMin: -6, yMax: 6 };
    for (const entry of compiled.scalarOdes) {
      if (!entry.fn || !entry.item.ode?.enabled) continue;
      const odeCfg = resolveRealFunctionOde(entry.item.ode);
      for (const ic of odeCfg.initialConditions) {
        map.set(
          `${entry.item.id}:${ic.id}`,
          integrateScalarOde(
            entry.fn,
            ic.x,
            ic.y,
            odeCfg.solver,
            bounds,
            ic.direction,
          ),
        );
      }
    }
    for (const entry of compiled.quivers) {
      if (!entry.pFn || !entry.qFn || !entry.item.dynamicalSystem?.enabled) {
        continue;
      }
      const dynSys = resolveVectorFieldDynamicalSystem(
        entry.item.dynamicalSystem,
      );
      for (const ic of dynSys.initialConditions) {
        map.set(
          `${entry.item.id}:${ic.id}`,
          integrateDynamicSystem(
            entry.pFn,
            entry.qFn,
            ic.x,
            ic.y,
            dynSys.solver,
            bounds,
            ic.direction,
          ),
        );
      }
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coordMode, compiled.scalarOdes, compiled.quivers, viewTick]);

  const odeEquilibria = useMemo(() => {
    const map = new Map<string, EquilibriumAnalysis[]>();
    if (coordMode !== "cartesian") return map;
    const ctrl = controllerRef.current;
    const bounds = ctrl
      ? getWorldBounds(
          ctrl.getTransform(),
          ctrl.getViewportSize().width,
          ctrl.getViewportSize().height,
        )
      : { xMin: -8, xMax: 8, yMin: -6, yMax: 6 };
    for (const entry of compiled.quivers) {
      if (!entry.pFn || !entry.qFn || !entry.item.dynamicalSystem?.enabled) {
        continue;
      }
      map.set(entry.item.id, findEquilibria(entry.pFn, entry.qFn, bounds));
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coordMode, compiled.quivers, viewTick]);

  const higherOrderOdeParsed = useMemo(() => {
    const map = new Map<string, ParsedHigherOrderOde>();
    for (const entry of compiled.higherOrderOdes) {
      map.set(entry.item.id, entry.parsed);
    }
    return map;
  }, [compiled.higherOrderOdes]);

  const higherOrderOdeResults = useMemo(() => {
    const map = new Map<string, HigherOrderOdeIntegrationResult>();
    if (coordMode !== "cartesian") return map;
    for (const entry of compiled.higherOrderOdes) {
      if (!entry.parsed.ok || !entry.parsed.evaluator) continue;
      for (const ic of entry.item.initialConditions) {
        map.set(
          `${entry.item.id}:${ic.id}`,
          integrateHigherOrderOde(
            entry.parsed.evaluator,
            entry.parsed.order,
            ic,
            entry.item.solver,
          ),
        );
      }
    }
    return map;
  }, [coordMode, compiled.higherOrderOdes]);

  const discreteMapOrbits = useMemo(() => {
    const map = new Map<string, DiscreteOrbitResult>();
    if (coordMode !== "cartesian") return map;
    for (const entry of compiled.discreteMaps) {
      if (!entry.xFn || !entry.yFn) continue;
      const cap = discreteMapAnimCaps[entry.item.id];
      for (const ic of entry.item.initialConditions) {
        map.set(
          `${entry.item.id}:${ic.id}`,
          iterateDiscreteOrbit(
            entry.xFn,
            entry.yFn,
            ic.x,
            ic.y,
            entry.item.iterations,
            entry.item.escapeRadius,
            cap,
          ),
        );
      }
    }
    return map;
  }, [coordMode, compiled.discreteMaps, discreteMapAnimCaps]);

  useEffect(() => {
    const keepIds = new Set(discreteMaps.map((m) => m.id));
    discreteJobs.clearItemResults(keepIds);
  }, [discreteMaps, discreteJobs.clearItemResults]);

  useEffect(() => {
    if (coordMode !== "cartesian") return;
    if (discreteMaps.length === 0) return;

    const timer = window.setTimeout(() => {
      const b = svgViewportSnapshot.bounds;
      const roundB = (n: number) => Number(n.toFixed(4));
      const boundsKey = `${roundB(b.xMin)}_${roundB(b.xMax)}_${roundB(b.yMin)}_${roundB(b.yMax)}`;

      for (const entry of compiled.discreteMaps) {
        const item = entry.item;
        if (!item.visible || !entry.xFn || !entry.yFn) continue;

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

        if (attr.enabled) {
          const iterations = Math.min(4500, attr.iterations);
          const sig = `${item.xExpr}|${item.yExpr}|${paramsKey}|${icKey}|${boundsKey}|${iterations}|${attr.transient}|${item.escapeRadius}|0`;
          discreteJobs.runJob(
            {
              kind: "attractor",
              itemId: item.id,
              xExpr: item.xExpr,
              yExpr: item.yExpr,
              params: mapParams,
              initialConditions: item.initialConditions,
              bounds: b,
              iterations,
              transient: attr.transient,
              escapeRadius: item.escapeRadius,
              maxPointsCap: 4500,
              buildHeatmap: false,
              heatmapWidth: 0,
              heatmapHeight: 0,
              rampId: attr.rampId,
              heatmapOpacity: attr.heatmapOpacity,
            },
            sig,
          );
        }

        if (periodicCfg.enabled) {
          const extraSeeds = item.initialConditions.map((c) => ({
            x: c.x,
            y: c.y,
          }));
          const sig = `${item.xExpr}|${item.yExpr}|${paramsKey}|${boundsKey}|${periodicCfg.maxPeriod}|${item.escapeRadius}|${icKey}`;
          discreteJobs.runJob(
            {
              kind: "periodic",
              itemId: item.id,
              xExpr: item.xExpr,
              yExpr: item.yExpr,
              params: mapParams,
              bounds: b,
              maxPeriod: periodicCfg.maxPeriod,
              escapeRadius: item.escapeRadius,
              extraSeeds,
            },
            sig,
          );
        }

        if (item.showLyapunov) {
          const seed = item.initialConditions.find((c) => c.visible) ??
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
      }
    }, 120);

    return () => window.clearTimeout(timer);
  }, [
    coordMode,
    discreteMaps,
    compiled.discreteMaps,
    params.values,
    svgViewportSnapshot.bounds,
    discreteJobs.runJob,
  ]);

  const discreteMapLyapunovs = useMemo(() => {
    const map = new Map<string, DiscreteLyapunovResult>();
    if (coordMode !== "cartesian") return map;
    for (const entry of compiled.discreteMaps) {
      if (!entry.item.showLyapunov) continue;
      const res = discreteJobs.resultsByItem.get(entry.item.id)?.lyapunov;
      if (res) map.set(entry.item.id, res);
    }
    return map;
  }, [coordMode, compiled.discreteMaps, discreteJobs.resultsByItem]);

  const discreteMapPeriodic = useMemo(() => {
    const map = new Map<string, PeriodicOrbitAnalysis[]>();
    if (coordMode !== "cartesian") return map;
    for (const entry of compiled.discreteMaps) {
      if (!entry.item.periodic?.enabled) continue;
      const res = discreteJobs.resultsByItem.get(entry.item.id)?.periodic;
      if (res) map.set(entry.item.id, res);
    }
    return map;
  }, [coordMode, compiled.discreteMaps, discreteJobs.resultsByItem]);

  const addInspectionPoint = useCallback(
    (functionId: string, x?: number, y?: number) => {
      const pointId = makeId("bpt");
      const ctrl = controllerRef.current;
      const center = (() => {
        if (x !== undefined && y !== undefined) return { x, y };
        if (ctrl) {
          const { width, height } = ctrl.getViewportSize();
          const t = ctrl.getTransform();
          return {
            x: (width * 0.5 - t.offsetX) / t.scaleX,
            y: -(height * 0.5 - t.offsetY) / t.scaleY,
          };
        }
        return { x: 0, y: 0 };
      })();
      const nx = Number(center.x.toFixed(3));
      const ny = Number(center.y.toFixed(3));
      const appendPt = <
        T extends { id: string; inspectionPoints?: BivariateInspectionPoint[] },
      >(
        prev: T[],
      ): T[] => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== functionId) return item;
          changed = true;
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
          return { ...item, inspectionPoints: [...existing, nextPt] };
        });
        return changed ? next : prev;
      };
      setContourPlots((prev) => {
        const next = appendPt(prev);
        if (next === prev) return prev;
        return next.map((c) =>
          c.id === functionId ? { ...c, diffEnabled: true } : c,
        );
      });
      setQuiverFields(appendPt);
      setSelectedInspectionPoint({ functionId, pointId });
    },
    [],
  );

  const updateInspectionPoint = useCallback(
    (
      functionId: string,
      pointId: string,
      patch: Partial<BivariateInspectionPoint>,
    ) => {
      const applyPatch = <
        T extends { id: string; inspectionPoints?: BivariateInspectionPoint[] },
      >(
        prev: T[],
      ): T[] => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== functionId) return item;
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
          changed = true;
          const nextPts = pts.slice();
          nextPts[idx] = { ...pt, ...patch };
          return { ...item, inspectionPoints: nextPts };
        });
        return changed ? next : prev;
      };
      setContourPlots(applyPatch);
      setQuiverFields(applyPatch);
    },
    [],
  );

  const removeInspectionPoint = useCallback(
    (functionId: string, pointId: string) => {
      const dropPt = <
        T extends { id: string; inspectionPoints?: BivariateInspectionPoint[] },
      >(
        prev: T[],
      ): T[] => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== functionId) return item;
          const pts = item.inspectionPoints ?? [];
          const filtered = pts.filter((pt) => pt.id !== pointId);
          if (filtered.length === pts.length) return item;
          changed = true;
          return { ...item, inspectionPoints: filtered };
        });
        return changed ? next : prev;
      };
      setContourPlots(dropPt);
      setQuiverFields(dropPt);
      setSelectedInspectionPoint((sel) =>
        sel?.functionId === functionId && sel?.pointId === pointId ? null : sel,
      );
    },
    [],
  );

  const addOdeIC = useCallback(
    (itemId: string, x?: number, y?: number) => {
      const icId = makeId("ic");
      const ctrl = controllerRef.current;
      const center = (() => {
        if (x !== undefined && y !== undefined) return { x, y };
        if (ctrl) {
          const { width, height } = ctrl.getViewportSize();
          const t = ctrl.getTransform();
          return {
            x: (width * 0.5 - t.offsetX) / t.scaleX,
            y: -(height * 0.5 - t.offsetY) / t.scaleY,
          };
        }
        return { x: 0, y: 1 };
      })();
      const nx = Number(center.x.toFixed(3));
      const ny = Number(center.y.toFixed(3));
      setRealFunctions((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== itemId || !item.ode?.enabled) return item;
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
        });
        return changed ? next : prev;
      });
      setQuiverFields((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== itemId || !item.dynamicalSystem?.enabled) return item;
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
        });
        return changed ? next : prev;
      });
      setDiscreteMaps((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== itemId) return item;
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
        });
        return changed ? next : prev;
      });
      setHigherOrderOdes((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== itemId) return item;
          changed = true;
          const parsed = higherOrderOdeParsed.get(item.id);
          const effectiveOrder = parsed?.hasExplicitLhs
            ? parsed.order
            : clampOdeOrder(item.order);
          const [phaseX, phaseY] = clampPhaseAxes(
            item.phaseAxes,
            effectiveOrder,
          );
          const isPhaseOnly = item.viewMode === "phase" && effectiveOrder >= 2;
          const values = resizeHigherOrderValues([], effectiveOrder);
          let x0 = nx;
          if (isPhaseOnly) {
            x0 =
              item.initialConditions[item.initialConditions.length - 1]?.x0 ??
              0;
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
        });
        return changed ? next : prev;
      });
      setSelectedOdeIC({ itemId, icId });
    },
    [higherOrderOdeParsed],
  );

  const updateOdeIC = useCallback(
    (itemId: string, icId: string, patch: Partial<OdeInitialCondition>) => {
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
      setRealFunctions((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== itemId || !item.ode?.enabled) return item;
          const odeCfg = resolveRealFunctionOde(item.ode);
          const nextIcs = applyIcPatch(odeCfg.initialConditions);
          if (!nextIcs) return item;
          changed = true;
          return { ...item, ode: { ...odeCfg, initialConditions: nextIcs } };
        });
        return changed ? next : prev;
      });
      setQuiverFields((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== itemId || !item.dynamicalSystem?.enabled) return item;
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
        });
        return changed ? next : prev;
      });
      setDiscreteMaps((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== itemId) return item;
          const nextIcs = applyIcPatch(item.initialConditions);
          if (!nextIcs) return item;
          changed = true;
          return { ...item, initialConditions: nextIcs };
        });
        return changed ? next : prev;
      });
      setHigherOrderOdes((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== itemId) return item;
          const idx = item.initialConditions.findIndex((c) => c.id === icId);
          if (idx === -1) return item;
          const ic = item.initialConditions[idx];
          const parsed = higherOrderOdeParsed.get(item.id);
          const effectiveOrder = parsed?.hasExplicitLhs
            ? parsed.order
            : clampOdeOrder(item.order);
          const [phaseX, phaseY] = clampPhaseAxes(
            item.phaseAxes,
            effectiveOrder,
          );
          const isPhaseOnly = item.viewMode === "phase" && effectiveOrder >= 2;
          const nextVals = resizeHigherOrderValues(ic.values, effectiveOrder);
          let nextX0 = ic.x0;
          if (isPhaseOnly) {
            if (patch.x !== undefined) nextVals[phaseX] = patch.x;
            if (patch.y !== undefined) nextVals[phaseY] = patch.y;
          } else {
            if (patch.x !== undefined) nextX0 = patch.x;
            if (patch.y !== undefined) nextVals[0] = patch.y;
          }
          const nextIcs = item.initialConditions.slice();
          nextIcs[idx] = { ...ic, x0: nextX0, values: nextVals };
          changed = true;
          return { ...item, initialConditions: nextIcs };
        });
        return changed ? next : prev;
      });
    },
    [higherOrderOdeParsed],
  );

  const updateHigherOrderOdeIC = useCallback(
    (
      itemId: string,
      icId: string,
      patch: Partial<HigherOrderOdeInitialCondition>,
    ) => {
      setHigherOrderOdes((prev) =>
        prev.map((item) => {
          if (item.id !== itemId) return item;
          const nextIcs = item.initialConditions.map((ic) =>
            ic.id === icId ? { ...ic, ...patch } : ic,
          );
          return { ...item, initialConditions: nextIcs };
        }),
      );
    },
    [],
  );

  const removeOdeIC = useCallback((itemId: string, icId: string) => {
    setRealFunctions((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id !== itemId || !item.ode?.enabled) return item;
        const odeCfg = resolveRealFunctionOde(item.ode);
        const filtered = odeCfg.initialConditions.filter((c) => c.id !== icId);
        if (filtered.length === odeCfg.initialConditions.length) return item;
        changed = true;
        return { ...item, ode: { ...odeCfg, initialConditions: filtered } };
      });
      return changed ? next : prev;
    });
    setQuiverFields((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id !== itemId || !item.dynamicalSystem) return item;
        const dynSys = resolveVectorFieldDynamicalSystem(item.dynamicalSystem);
        const filtered = dynSys.initialConditions.filter((c) => c.id !== icId);
        if (filtered.length === dynSys.initialConditions.length) return item;
        changed = true;
        return {
          ...item,
          dynamicalSystem: { ...dynSys, initialConditions: filtered },
        };
      });
      return changed ? next : prev;
    });
    setDiscreteMaps((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id !== itemId) return item;
        const filtered = item.initialConditions.filter((c) => c.id !== icId);
        if (filtered.length === item.initialConditions.length) return item;
        changed = true;
        return { ...item, initialConditions: filtered };
      });
      return changed ? next : prev;
    });
    setHigherOrderOdes((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id !== itemId) return item;
        const filtered = item.initialConditions.filter((c) => c.id !== icId);
        if (filtered.length === item.initialConditions.length) return item;
        changed = true;
        return { ...item, initialConditions: filtered };
      });
      return changed ? next : prev;
    });
    setSelectedOdeIC((sel) =>
      sel?.itemId === itemId && sel?.icId === icId ? null : sel,
    );
  }, []);

  const handleToggleDiscreteAnimation = useCallback(
    (itemId: string) => {
      const dm = discreteMaps.find((m) => m.id === itemId);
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
    [discreteMaps],
  );

  const handleStepDiscreteAnimation = useCallback(
    (itemId: string) => {
      const dm = discreteMaps.find((m) => m.id === itemId);
      if (!dm) return;
      setDiscreteMapAnimations((prev) => {
        const cur = prev[itemId];
        const nextStep = cur
          ? Math.min(dm.iterations, cur.step + 1)
          : Math.min(dm.iterations, 1);
        return { ...prev, [itemId]: { playing: false, step: nextStep } };
      });
    },
    [discreteMaps],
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
      const dm = discreteMaps.find((m) => m.id === itemId);
      const maxSteps = dm?.iterations ?? 1000;
      const clamped = Math.max(0, Math.min(maxSteps, Math.round(step)));
      setDiscreteMapAnimations((prev) => ({
        ...prev,
        [itemId]: { playing: false, step: clamped },
      }));
    },
    [discreteMaps],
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
      setDiscreteMaps((prev) =>
        prev.map((item) => {
          if (item.id !== itemId) return item;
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
      const ctrl = controllerRef.current;
      if (ctrl) {
        const b = preset.bounds;
        const { width, height } = ctrl.getViewportSize();
        const w = Math.max(120, width);
        const h = Math.max(120, height);
        const spanX = Math.max(1e-3, b.xMax - b.xMin);
        const spanY = Math.max(1e-3, b.yMax - b.yMin);
        const pad = 1.12;
        const scale = Math.min(w / (spanX * pad), h / (spanY * pad));
        const cx = (b.xMin + b.xMax) * 0.5;
        const cy = (b.yMin + b.yMax) * 0.5;
        const prevScaling =
          coordMode === "cartesian" && isAnyAxisNonlinear2D(axisScaling)
            ? axisScaling
            : undefined;
        ctrl.setTransform({
          scaleX: scale,
          scaleY: scale,
          offsetX: w * 0.5 - cx * scale,
          offsetY: h * 0.5 + cy * scale,
          axisScaling: prevScaling,
        });
      }
    },
    [params, coordMode, axisScaling],
  );

  // Store latest handlers in ref so the controller always invokes fresh state setters
  const callbacksRef = useRef<SvgPlotCallbacks>({});
  callbacksRef.current = {
    onViewChange: (_t: ViewTransform) => {
      setViewTick((v) => v + 1);
    },
    onAddOrSelectTangent: (functionId: string, coord: number) => {
      if (coordMode === "polar") {
        setPolarTangents((prev) => {
          const existing = prev.find((t) => t.functionId === functionId);
          if (existing) {
            return prev.map((t) =>
              t.id === existing.id ? { ...t, theta: coord, enabled: true } : t,
            );
          }
          return [
            ...prev,
            {
              id: makeId("ptg"),
              functionId,
              theta: coord,
              enabled: true,
              showLine: true,
              showCoords: true,
              showDerivative: true,
            },
          ];
        });
      } else {
        setTangents((prev) => {
          const existing = prev.find((t) => t.functionId === functionId);
          if (existing) {
            return prev.map((t) =>
              t.id === existing.id ? { ...t, x: coord, enabled: true } : t,
            );
          }
          return [
            ...prev,
            {
              id: makeId("tg"),
              functionId,
              x: coord,
              enabled: true,
              showLine: true,
              showCoords: true,
              showDerivative: true,
            },
          ];
        });
      }
    },
    onUpdateTangent: (id: string, coord: number) => {
      if (coordMode === "polar") {
        setPolarTangents((prev) =>
          prev.map((t) => (t.id === id ? { ...t, theta: coord } : t)),
        );
      } else {
        setTangents((prev) =>
          prev.map((t) => (t.id === id ? { ...t, x: coord } : t)),
        );
      }
    },
    onAddOrUpdateIntegral: (
      functionId: string,
      a: number,
      b: number,
      existingId?: string,
    ) => {
      if (coordMode === "polar") {
        setPolarIntegrals((prev) => {
          if (existingId) {
            return prev.map((ig) =>
              ig.id === existingId ? { ...ig, a, b } : ig,
            );
          }
          const same = prev.find((ig) => ig.functionId === functionId);
          if (same) {
            return prev.map((ig) =>
              ig.id === same.id ? { ...ig, a, b, enabled: true } : ig,
            );
          }
          return [
            ...prev,
            {
              id: makeId("pig"),
              functionId,
              a,
              b,
              enabled: true,
              showArea: true,
              showBoundary: true,
            },
          ];
        });
      } else {
        setIntegrals((prev) => {
          if (existingId) {
            return prev.map((ig) =>
              ig.id === existingId ? { ...ig, a, b } : ig,
            );
          }
          const same = prev.find((ig) => ig.functionId === functionId);
          if (same) {
            return prev.map((ig) =>
              ig.id === same.id ? { ...ig, a, b, enabled: true } : ig,
            );
          }
          return [
            ...prev,
            {
              id: makeId("ig"),
              functionId,
              a,
              b,
              enabled: true,
              showSigned: true,
              showArea: true,
            },
          ];
        });
      }
    },
    onToggleExtremum: (functionId: string) => {
      if (coordMode === "polar") {
        setPolarExtrema((prev) => {
          const existing = prev.find((e) => e.functionId === functionId);
          if (existing) {
            return prev.map((e) =>
              e.id === existing.id ? { ...e, enabled: !e.enabled } : e,
            );
          }
          return [
            ...prev,
            { id: makeId("pex"), functionId, enabled: true, showCoords: true },
          ];
        });
      } else {
        setExtrema((prev) => {
          const existing = prev.find((e) => e.functionId === functionId);
          if (existing) {
            return prev.map((e) =>
              e.id === existing.id ? { ...e, enabled: !e.enabled } : e,
            );
          }
          return [
            ...prev,
            { id: makeId("ex"), functionId, enabled: true, showCoords: true },
          ];
        });
        setExpandedIds((prev) =>
          prev.has(functionId) ? prev : new Set(prev).add(functionId),
        );
      }
    },
    onToggleRoot: (functionId: string) => {
      setRoots((prev) => {
        const existing = prev.find((r) => r.functionId === functionId);
        if (existing) {
          return prev.map((r) =>
            r.id === existing.id ? { ...r, enabled: !r.enabled } : r,
          );
        }
        return [
          ...prev,
          { id: makeId("rt"), functionId, enabled: true, showCoords: true },
        ];
      });
      setExpandedIds((prev) =>
        prev.has(functionId) ? prev : new Set(prev).add(functionId),
      );
    },
    onPickIntersection: (functionId: string) => {
      if (!pendingIntersectFnId) {
        setPendingIntersectFnId(functionId);
        return;
      }
      if (functionId === pendingIntersectFnId) return;
      const fnA = pendingIntersectFnId;
      const fnB = functionId;
      setIntersections((prev) => {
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
            id: makeId("ix"),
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
    },
    onAddInspectionPoint: (functionId: string, x: number, y: number) => {
      addInspectionPoint(functionId, x, y);
    },
    onSelectInspectionPoint: (
      target: { functionId: string; pointId: string } | null,
    ) => {
      setSelectedInspectionPoint(target);
    },
    onUpdateInspectionPoint: (
      functionId: string,
      pointId: string,
      x: number,
      y: number,
    ) => {
      updateInspectionPoint(functionId, pointId, { x, y });
    },
    onAddOdeIC: (itemId: string, x: number, y: number) => {
      addOdeIC(itemId, x, y);
    },
    onSelectOdeIC: (target: { itemId: string; icId: string } | null) => {
      setSelectedOdeIC(target);
    },
    onUpdateOdeIC: (itemId: string, icId: string, x: number, y: number) => {
      updateOdeIC(itemId, icId, { x, y });
    },
    onSelectEquilibrium: (
      target: { itemId: string; eqIndex: number } | null,
    ) => {
      setSelectedEquilibrium(target);
    },
    onSelectPeriodicOrbit: (
      target: { itemId: string; orbitId: string } | null,
    ) => {
      setSelectedPeriodicOrbit(target);
    },
    onSelectIntegrationHandle: (handle: BivariateIntegrationHandle | null) => {
      setSelectedIntegrationHandle(handle);
    },
    onHoverCriticalPoint: (cp: HoveredCriticalPoint | null) => {
      setHoveredCriticalPoint2d((prev) =>
        prev?.itemId === cp?.itemId && prev?.cpId === cp?.cpId ? prev : cp,
      );
    },
    onDragIntegrationHandle: (
      handle: BivariateIntegrationHandle,
      x: number,
      y: number,
    ) => {
      setContourPlots((prev) => {
        let changed = false;
        const next = prev.map((c) => {
          if (c.id !== handle.itemId || !c.integration) return c;
          const updatedInteg = applyBivariateIntegrationHandleDrag(
            c.integration,
            handle,
            x,
            y,
            params.values,
          );
          if (updatedInteg === c.integration) return c;
          changed = true;
          return { ...c, integration: updatedInteg };
        });
        return changed ? next : prev;
      });
    },
    onUpdateVector: (
      vectorId: string,
      patch: Partial<Pick<Vector2DItem, "originX" | "originY" | "vx" | "vy">>,
    ) => {
      setVectors((prev) =>
        prev.map((v) => (v.id === vectorId ? { ...v, ...patch } : v)),
      );
    },
    onHoverNonlinearSolution: (hit: NonlinearSolutionHit | null) => {
      setHoveredNonlinearHit((prev) =>
        prev?.systemId === hit?.systemId &&
        prev?.solutionId === hit?.solutionId &&
        Math.abs((prev?.screenX ?? 0) - (hit?.screenX ?? 0)) < 0.5 &&
        Math.abs((prev?.screenY ?? 0) - (hit?.screenY ?? 0)) < 0.5
          ? prev
          : hit,
      );
    },
    onTogglePinNonlinearSolution: (systemId: string, solutionId: string) => {
      setNonlinearSystems((prev) =>
        prev.map((s) =>
          s.id === systemId
            ? {
                ...s,
                pinnedSolutionId:
                  s.pinnedSolutionId === solutionId ? null : solutionId,
              }
            : s,
        ),
      );
    },
  };

  // Mount / unmount imperative SVG controller
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ctrl = new Svg2dPlot(wrap, {
      onViewChange: (t) => callbacksRef.current.onViewChange?.(t),
      onAddOrSelectTangent: (fid, c) =>
        callbacksRef.current.onAddOrSelectTangent?.(fid, c),
      onUpdateTangent: (id, c) => callbacksRef.current.onUpdateTangent?.(id, c),
      onAddOrUpdateIntegral: (fid, a, b, eid) =>
        callbacksRef.current.onAddOrUpdateIntegral?.(fid, a, b, eid),
      onToggleExtremum: (fid) => callbacksRef.current.onToggleExtremum?.(fid),
      onToggleRoot: (fid) => callbacksRef.current.onToggleRoot?.(fid),
      onPickIntersection: (fid) =>
        callbacksRef.current.onPickIntersection?.(fid),
      onAddInspectionPoint: (fid, x, y) =>
        callbacksRef.current.onAddInspectionPoint?.(fid, x, y),
      onSelectInspectionPoint: (target) =>
        callbacksRef.current.onSelectInspectionPoint?.(target),
      onUpdateInspectionPoint: (fid, pid, x, y) =>
        callbacksRef.current.onUpdateInspectionPoint?.(fid, pid, x, y),
      onHoverCriticalPoint: (cp) =>
        callbacksRef.current.onHoverCriticalPoint?.(cp),
      onAddOdeIC: (itemId, x, y) =>
        callbacksRef.current.onAddOdeIC?.(itemId, x, y),
      onSelectOdeIC: (target) => callbacksRef.current.onSelectOdeIC?.(target),
      onUpdateOdeIC: (itemId, icId, x, y) =>
        callbacksRef.current.onUpdateOdeIC?.(itemId, icId, x, y),
      onSelectEquilibrium: (target) =>
        callbacksRef.current.onSelectEquilibrium?.(target),
      onSelectPeriodicOrbit: (target) =>
        callbacksRef.current.onSelectPeriodicOrbit?.(target),
      onSelectIntegrationHandle: (handle) =>
        callbacksRef.current.onSelectIntegrationHandle?.(handle),
      onDragIntegrationHandle: (handle, x, y) =>
        callbacksRef.current.onDragIntegrationHandle?.(handle, x, y),
      onUpdateVector: (vectorId, patch) =>
        callbacksRef.current.onUpdateVector?.(vectorId, patch),
      onHoverNonlinearSolution: (hit) =>
        callbacksRef.current.onHoverNonlinearSolution?.(hit),
      onTogglePinNonlinearSolution: (systemId, solutionId) =>
        callbacksRef.current.onTogglePinNonlinearSolution?.(
          systemId,
          solutionId,
        ),
    });
    controllerRef.current = ctrl;
    return () => {
      ctrl.cleanup();
      controllerRef.current = null;
    };
  }, []);

  // Push reactive scene state to controller
  useEffect(() => {
    controllerRef.current?.setState(sceneState);
  }, [sceneState]);

  const criticalConfigKey2d = useMemo(() => {
    const active = contourPlots.filter(
      (c) => c.visible && isBivariateDiffEnabled(c) && c.detectCriticalPoints,
    );
    if (active.length === 0) return "";
    return active.map((c) => `${c.id}:${c.expression}`).join("|");
  }, [contourPlots]);

  const criticalParamsKey2d = useMemo(
    () => JSON.stringify(params.values),
    [params.values],
  );

  const prevCriticalMeta2dRef = useRef<{
    configKey: string;
    paramsKey: string;
    domainTick: number;
    hasRun: boolean;
  }>({
    configKey: "",
    paramsKey: "",
    domainTick: -1,
    hasRun: false,
  });

  useEffect(() => {
    const prev = prevCriticalMeta2dRef.current;
    if (!criticalConfigKey2d) {
      if (prev.configKey !== "off" || !prev.hasRun) {
        prevCriticalMeta2dRef.current = {
          configKey: "off",
          paramsKey: criticalParamsKey2d,
          domainTick: viewTick,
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
      prev.paramsKey === criticalParamsKey2d &&
      prev.domainTick === viewTick
    ) {
      return;
    }

    const domainOnlyChange =
      prev.hasRun &&
      prev.configKey === criticalConfigKey2d &&
      prev.paramsKey === criticalParamsKey2d &&
      prev.domainTick !== viewTick;

    const runDetection = () => {
      const ctrl = controllerRef.current;
      const bounds = ctrl
        ? getWorldBounds(
            ctrl.getTransform(),
            ctrl.getViewportSize().width,
            ctrl.getViewportSize().height,
          )
        : { xMin: -8, xMax: 8, yMin: -6, yMax: 6 };
      const next = new Map<string, CriticalPoint3D[]>();
      for (const entry of compiled.contours) {
        if (
          !entry.item.visible ||
          !isBivariateDiffEnabled(entry.item) ||
          !entry.item.detectCriticalPoints ||
          !entry.fn
        ) {
          continue;
        }
        next.set(
          entry.item.id,
          detectCriticalPoints3D(
            entry.fn,
            bounds.xMin,
            bounds.xMax,
            bounds.yMin,
            bounds.yMax,
            18,
          ),
        );
      }
      prevCriticalMeta2dRef.current = {
        configKey: criticalConfigKey2d,
        paramsKey: criticalParamsKey2d,
        domainTick: viewTick,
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
  }, [criticalConfigKey2d, criticalParamsKey2d, viewTick, compiled.contours]);

  const calculusSummary = useMemo(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return EMPTY_SUMMARY;
    const { width, height } = ctrl.getViewportSize();
    return computeSvgCalculusSummary(
      sceneState,
      compiled,
      ctrl.getTransform(),
      width,
      height,
    );
    // viewTick triggers recomputation when panning/zooming changes visible bounds
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneState, compiled, viewTick]);

  const colormapLegends = useMemo(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return EMPTY_LEGENDS;
    const { width, height } = ctrl.getViewportSize();
    if (width <= 0 || height <= 0) return EMPTY_LEGENDS;
    return computeSvgColormapLegends(
      compiled,
      ctrl.getTransform(),
      width,
      height,
      coordMode,
    );
    // viewTick triggers recomputation when panning/zooming changes visible domain
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compiled, coordMode, viewTick]);

  const legendById = useMemo(() => {
    const map = new Map<string, CodomainLegendMeta>();
    for (const entry of colormapLegends) {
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
  }, [colormapLegends]);

  // Add / update / remove actions routed cleanly across plot collections
  const totalPlots =
    realFunctions.length +
    polarFunctions.length +
    parametricCurves.length +
    contourPlots.length +
    quiverFields.length +
    discreteMaps.length +
    higherOrderOdes.length +
    vectors.length +
    nonlinearSystems.length;

  const addPlot = useCallback(
    (kind: Plot2dAddKind, options?: Plot2dAddOptions) => {
      const color = nextColor(totalPlots);
      if (kind === "polar" || (kind === "function" && coordMode === "polar")) {
        const id = makeId("polar");
        setPolarFunctions((prev) => [
          ...prev,
          {
            id,
            kind: "polar",
            name: `r${prev.length + 1}`,
            expression: "2 + cos(2*theta)",
            thetaMin: 0,
            thetaMax: angleUnit === "deg" ? 360 : Math.PI * 2,
            color,
            visible: true,
          },
        ]);
        setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
      if (kind === "function") {
        const isOde = Boolean(options?.isOde);
        const id = makeId(isOde ? "ode" : "fn");
        if (isOde) {
          const icId = makeId("ic");
          setRealFunctions((prev) => [
            ...prev,
            {
              id,
              kind: "function",
              name: `f${prev.length + 1}`,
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
            },
          ]);
          setSelectedOdeIC({ itemId: id, icId });
          setExpandedIds((prev) => new Set(prev).add(id));
          setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
          return;
        }
        setRealFunctions((prev) => [
          ...prev,
          {
            id,
            kind: "function",
            name: `f${prev.length + 1}`,
            expression: "sin(x)",
            color,
            visible: true,
          },
        ]);
        setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
      if (kind === "parametric") {
        const id = makeId("param");
        setParametricCurves((prev) => [
          ...prev,
          {
            id,
            kind: "parametric",
            name: `γ${prev.length + 1}`,
            xExpr: "3*sin(2*t)",
            yExpr: "3*cos(3*t)",
            tMin: 0,
            tMax: Number((Math.PI * 2).toFixed(4)),
            samples: 400,
            color,
            visible: true,
          },
        ]);
        setExpandedIds((prev) => new Set(prev).add(id));
        setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
      if (kind === "contour") {
        const id = makeId("contour");
        setContourPlots((prev) => [
          ...prev,
          {
            id,
            kind: "contour",
            name: prev.length === 0 ? "f" : `f${prev.length + 1}`,
            expression: "sin(x)*cos(y)",
            showContours: true,
            levels: 10,
            lineWidth: 1.3,
            color,
            visible: true,
            useColormap: true,
            rampId: "viridis",
            gradientField: { ...DEFAULT_BIVARIATE_GRADIENT_FIELD },
            inspectionPoints: [],
          },
        ]);
        setExpandedIds((prev) => new Set(prev).add(id));
        setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
      if (kind === "quiver") {
        const id = makeId("quiver");
        setQuiverFields((prev) => [
          ...prev,
          {
            id,
            kind: "quiver",
            name: `F${prev.length + 1}`,
            pExpr: "-y",
            qExpr: "x",
            mode: "quiver",
            density: 14,
            scale: 0.9,
            normalize: false,
            headSize: 1.0,
            colorByMagnitude: true,
            streamDensity: 10,
            streamMaxLength: 320,
            streamStepSize: 5,
            streamDirection: "both",
            streamShowArrows: true,
            streamArrowSize: 1.0,
            streamArrowSpacing: 95,
            streamLineWidth: 1.4,
            streamColorByMagnitude: true,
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
            rampId: "plasma",
          },
        ]);
        setExpandedIds((prev) => new Set(prev).add(id));
        setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
      if (kind === "discreteMap") {
        const id = makeId("dmap");
        const icId = makeId("ic");
        for (const [paramName, paramCfg] of Object.entries(
          HENON_DEFAULT_PARAMETERS,
        )) {
          if (!(paramName in params.configs)) {
            params.setConfig(paramName, paramCfg);
          }
        }
        setDiscreteMaps((prev) => [
          ...prev,
          makeDefaultDiscreteMapItem(
            id,
            prev.length === 0 ? "T" : `T${prev.length + 1}`,
            color,
            icId,
          ),
        ]);
        setSelectedOdeIC({ itemId: id, icId });
        setExpandedIds((prev) => new Set(prev).add(id));
        setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
      if (kind === "higherOrderOde") {
        const id = makeId("hode");
        const icId = makeId("ic");
        setHigherOrderOdes((prev) => [
          ...prev,
          makeDefaultHigherOrderOdeItem(
            id,
            prev.length === 0 ? "y" : `y${prev.length + 1}`,
            color,
            icId,
          ),
        ]);
        setSelectedOdeIC({ itemId: id, icId });
        setExpandedIds((prev) => new Set(prev).add(id));
        setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
      if (kind === "vector") {
        const id = makeId("vec");
        setVectors((prev) => [
          ...prev,
          makeDefaultVector2DItem(id, prev.length),
        ]);
        setExpandedIds((prev) => new Set(prev).add(id));
        setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
      if (kind === "nonlinearSystem") {
        const id = makeId("nlsys");
        setNonlinearSystems((prev) => [
          ...prev,
          makeDefaultNonlinearSystemItem(id, prev.length),
        ]);
        setExpandedIds((prev) => new Set(prev).add(id));
        setItemOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
    },
    [angleUnit, coordMode, params, totalPlots],
  );

  const updateItem = useCallback(
    (id: string, patch: Record<string, unknown>) => {
      setRealFunctions((prev) =>
        prev.some((f) => f.id === id)
          ? prev.map((f) =>
              f.id === id ? ({ ...f, ...patch } as RealFunctionItem) : f,
            )
          : prev,
      );
      setPolarFunctions((prev) =>
        prev.some((f) => f.id === id)
          ? prev.map((f) =>
              f.id === id ? ({ ...f, ...patch } as PolarFunctionItem) : f,
            )
          : prev,
      );
      setParametricCurves((prev) =>
        prev.some((p) => p.id === id)
          ? prev.map((p) =>
              p.id === id ? ({ ...p, ...patch } as ParametricCurveItem) : p,
            )
          : prev,
      );
      setContourPlots((prev) =>
        prev.some((c) => c.id === id)
          ? prev.map((c) =>
              c.id === id ? ({ ...c, ...patch } as SvgContourPlotItem) : c,
            )
          : prev,
      );
      setQuiverFields((prev) =>
        prev.some((q) => q.id === id)
          ? prev.map((q) =>
              q.id === id ? ({ ...q, ...patch } as SvgQuiverFieldItem) : q,
            )
          : prev,
      );
      setDiscreteMaps((prev) =>
        prev.some((m) => m.id === id)
          ? prev.map((m) =>
              m.id === id ? ({ ...m, ...patch } as DiscreteMapItem) : m,
            )
          : prev,
      );
      setHigherOrderOdes((prev) =>
        prev.some((h) => h.id === id)
          ? prev.map((h) =>
              h.id === id ? ({ ...h, ...patch } as HigherOrderOdeItem) : h,
            )
          : prev,
      );
      setVectors((prev) =>
        prev.some((v) => v.id === id)
          ? prev.map((v) =>
              v.id === id ? ({ ...v, ...patch } as Vector2DItem) : v,
            )
          : prev,
      );
      setNonlinearSystems((prev) =>
        prev.some((s) => s.id === id)
          ? prev.map((s) =>
              s.id === id ? ({ ...s, ...patch } as NonlinearSystemItem) : s,
            )
          : prev,
      );
    },
    [],
  );

  const removeItem = useCallback((id: string) => {
    setRealFunctions((prev) => prev.filter((f) => f.id !== id));
    setTangents((prev) => prev.filter((t) => t.functionId !== id));
    setIntegrals((prev) => prev.filter((ig) => ig.functionId !== id));
    setExtrema((prev) => prev.filter((ex) => ex.functionId !== id));
    setInflections((prev) => prev.filter((f) => f.functionId !== id));
    setRoots((prev) => prev.filter((r) => r.functionId !== id));
    setIntersections((prev) =>
      prev.filter((x) => x.functionIdA !== id && x.functionIdB !== id),
    );
    setPendingIntersectFnId((cur) => (cur === id ? null : cur));

    setPolarFunctions((prev) => prev.filter((f) => f.id !== id));
    setPolarTangents((prev) => prev.filter((t) => t.functionId !== id));
    setPolarIntegrals((prev) => prev.filter((ig) => ig.functionId !== id));
    setPolarExtrema((prev) => prev.filter((ex) => ex.functionId !== id));

    setParametricCurves((prev) => prev.filter((p) => p.id !== id));
    setContourPlots((prev) => prev.filter((c) => c.id !== id));
    setQuiverFields((prev) => prev.filter((q) => q.id !== id));
    setDiscreteMaps((prev) => prev.filter((m) => m.id !== id));
    setHigherOrderOdes((prev) => prev.filter((h) => h.id !== id));
    setVectors((prev) => prev.filter((v) => v.id !== id));
    setNonlinearSystems((prev) => prev.filter((s) => s.id !== id));
    setDiscreteMapAnimations((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setItemOrder((prev) => prev.filter((itemId) => itemId !== id));
    setSelectedInspectionPoint((sel) => (sel?.functionId === id ? null : sel));
    setSelectedIntegrationHandle((cur) => (cur?.itemId === id ? null : cur));
    setHoveredCriticalPoint2d((cur) => (cur?.itemId === id ? null : cur));
    setSelectedOdeIC((sel) => (sel?.itemId === id ? null : sel));
    setSelectedEquilibrium((sel) => (sel?.itemId === id ? null : sel));
    setSelectedPeriodicOrbit((sel) => (sel?.itemId === id ? null : sel));
  }, []);

  const explicitRealFunctions = useMemo(
    () => realFunctions.filter((f) => !f.ode?.enabled),
    [realFunctions],
  );

  const exprItems: Plot2dExprItem[] = useMemo(() => {
    const base: Plot2dExprItem[] = [
      ...(coordMode === "cartesian"
        ? [
            ...realFunctions,
            ...higherOrderOdes,
            ...discreteMaps,
            ...vectors,
            ...nonlinearSystems,
          ]
        : polarFunctions),
      ...parametricCurves,
      ...contourPlots,
      ...quiverFields,
    ];
    const rank = new Map(itemOrder.map((id, idx) => [id, idx]));
    return base
      .map((item, idx) => ({ item, idx, r: rank.get(item.id) ?? 1e9 + idx }))
      .sort((a, b) => a.r - b.r)
      .map((entry) => entry.item);
  }, [
    coordMode,
    realFunctions,
    polarFunctions,
    parametricCurves,
    contourPlots,
    quiverFields,
    discreteMaps,
    higherOrderOdes,
    vectors,
    nonlinearSystems,
    itemOrder,
  ]);

  const moveItem = useCallback(
    (id: string, direction: "up" | "down") => {
      const visibleIds = exprItems.map((it) => it.id);
      const idx = visibleIds.indexOf(id);
      if (idx === -1) return;
      const swapIdx = direction === "up" ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= visibleIds.length) return;
      const neighborId = visibleIds[swapIdx];
      setItemOrder((prev) => {
        const next = prev.slice();
        for (const vid of visibleIds) {
          if (!next.includes(vid)) next.push(vid);
        }
        const a = next.indexOf(id);
        const b = next.indexOf(neighborId);
        if (a === -1 || b === -1) return next;
        const tmp = next[a];
        next[a] = next[b];
        next[b] = tmp;
        return next;
      });
    },
    [exprItems],
  );

  const toolbarModes = useMemo(
    () =>
      MODE_OPTIONS.filter(
        (opt) =>
          !(
            coordMode === "polar" &&
            (opt.id === "ic" || opt.id === "root" || opt.id === "intersect")
          ),
      ).map((opt) => ({
        id: opt.id,
        label:
          opt.id === "integral" && coordMode === "polar"
            ? "Sector"
            : opt.id === "extremum" && coordMode === "polar"
              ? "Critical"
              : opt.label,
        title: opt.title,
      })),
    [coordMode],
  );

  const pendingIntersectFn = pendingIntersectFnId
    ? explicitRealFunctions.find((f) => f.id === pendingIntersectFnId)
    : undefined;

  const activeModeMeta =
    MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];
  const viewportHint =
    mode === "intersect" && coordMode === "cartesian"
      ? pendingIntersectFn
        ? `Selected ${pendingIntersectFn.name}. Click a second function curve to find intersections.`
        : "Click the first function curve to find intersections."
      : activeModeMeta.hint;

  const handleQuickAddTangent = (functionId?: string) => {
    const targetId =
      functionId ??
      (coordMode === "polar"
        ? polarFunctions[0]?.id
        : explicitRealFunctions[0]?.id);
    if (!targetId) return;
    callbacksRef.current.onAddOrSelectTangent?.(
      targetId,
      coordMode === "polar" ? (angleUnit === "deg" ? 30 : Math.PI / 6) : 0,
    );
    if (coordMode === "cartesian") {
      setExpandedIds((prev) =>
        prev.has(targetId) ? prev : new Set(prev).add(targetId),
      );
    }
    setMode("tangent");
  };

  const handleQuickAddIntegral = (functionId?: string) => {
    const targetId =
      functionId ??
      (coordMode === "polar"
        ? polarFunctions[0]?.id
        : explicitRealFunctions[0]?.id);
    if (!targetId) return;
    callbacksRef.current.onAddOrUpdateIntegral?.(
      targetId,
      0,
      coordMode === "polar" ? (angleUnit === "deg" ? 90 : Math.PI / 2) : 2,
    );
    if (coordMode === "cartesian") {
      setExpandedIds((prev) =>
        prev.has(targetId) ? prev : new Set(prev).add(targetId),
      );
    }
    setMode("integral");
  };

  const handleExport = useCallback(
    async (format: PlotExportFormat) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      await ctrl.exportPlot(
        format,
        coordMode === "polar" ? "svg-polar-plot" : "svg-2d-plot",
      );
    },
    [coordMode],
  );

  return (
    <MathKeyboardProvider>
      <PlotWorkspaceShell
        title="SVG 2D Plotter"
        subtitle={coordMode === "polar" ? "Polar" : "Cartesian"}
        panelOpen={panelOpen}
        onTogglePanel={() => setPanelOpen((v) => !v)}
        toolbarOpen={toolbarOpen}
        onToggleToolbar={() => setToolbarOpen((v) => !v)}
        viewportHint={viewportHint}
        toolbar={
          <PlotTopToolbar
            panelOpen={panelOpen}
            onTogglePanel={() => setPanelOpen((v) => !v)}
            onToggleToolbar={() => setToolbarOpen((v) => !v)}
            subSelectorSlot={
              <PlotSegmented<SvgCoordMode>
                ariaLabel="Coordinate system"
                value={coordMode}
                onChange={(nextCoord) => {
                  setCoordMode(nextCoord);
                  setPendingIntersectFnId(null);
                  if (
                    nextCoord === "polar" &&
                    (mode === "ic" || mode === "root" || mode === "intersect")
                  ) {
                    setMode("pan");
                  }
                }}
                size="xs"
                variant="solid"
                fullWidth={false}
                options={[
                  { value: "cartesian", label: "Cartesian" },
                  { value: "polar", label: "Polar" },
                ]}
              />
            }
            modeOptions={toolbarModes}
            activeMode={mode}
            onModeChange={(next) => {
              if (next !== "intersect") setPendingIntersectFnId(null);
              setMode(next as SvgInteractionMode);
            }}
            axisLayout={coordMode === "cartesian" ? axisLayout : undefined}
            onAxisLayoutChange={
              coordMode === "cartesian" ? setAxisLayout : undefined
            }
            angleUnit={coordMode === "polar" ? angleUnit : undefined}
            onAngleUnitChange={
              coordMode === "polar" ? handleAngleUnitChange : undefined
            }
            snappingEnabled={snapping.enabled}
            onToggleSnapping={() =>
              setSnapping((s) => ({ ...s, enabled: !s.enabled }))
            }
            showLegend={showColormapLegend}
            onToggleLegend={() => setShowColormapLegend((v) => !v)}
            onFitView={() => controllerRef.current?.fitViewToPlots()}
            onResetView={() => controllerRef.current?.resetView()}
            onExport={handleExport}
          />
        }
        sidebar={
          <>
            <PlotDisplaySettingsSection
              title="Grid, Axes & Legends"
              defaultOpen={true}
              axisLayout={coordMode === "cartesian" ? axisLayout : undefined}
              onAxisLayoutChange={
                coordMode === "cartesian" ? setAxisLayout : undefined
              }
              showMinorGrid={showMinorGrid}
              onToggleMinorGrid={setShowMinorGrid}
              axisScaling={axisScaling}
              onChangeAxisScaling={handleChangeAxisScaling}
              axisScalingDisabled={coordMode !== "cartesian"}
              axisScalingNotice={axisScalingNotice}
              showColormapLegend={showColormapLegend}
              onToggleColormapLegend={setShowColormapLegend}
              colormapLegendCount={colormapLegends.length}
              snapping={snapping}
              onChangeSnapping={(patch) =>
                setSnapping((s) => ({ ...s, ...patch }))
              }
              showSnapCoordsToggle={true}
              onExport={handleExport}
            />

            <PlotExpressionsSection
              coordMode={coordMode}
              angleUnit={angleUnit}
              items={exprItems}
              realCompiledMap={compiledMaps.realMap}
              polarCompiledMap={compiledMaps.polarMap}
              paramCompiledMap={compiledMaps.paramMap}
              scalarCompiledMap={compiledMaps.scalarMap}
              quiverCompiledMap={compiledMaps.quiverMap}
              expandedIds={expandedIds}
              onToggleExpanded={toggleExpanded}
              onAddItem={addPlot}
              onUpdateItem={updateItem}
              onRemoveItem={removeItem}
              onMoveItem={moveItem}
              onAddTangent={handleQuickAddTangent}
              onAddIntegral={handleQuickAddIntegral}
              realCalculus={
                coordMode === "cartesian"
                  ? {
                      allRealFunctions: explicitRealFunctions,
                      tangents,
                      tangentResults: calculusSummary.tangents,
                      onUpdateTangent: (id, patch) =>
                        setTangents((prev) =>
                          prev.map((it) =>
                            it.id === id ? { ...it, ...patch } : it,
                          ),
                        ),
                      onRemoveTangent: (id) =>
                        setTangents((prev) =>
                          prev.filter((it) => it.id !== id),
                        ),
                      integrals,
                      integralResults: calculusSummary.integrals,
                      onUpdateIntegral: (id, patch) =>
                        setIntegrals((prev) =>
                          prev.map((it) =>
                            it.id === id ? { ...it, ...patch } : it,
                          ),
                        ),
                      onRemoveIntegral: (id) =>
                        setIntegrals((prev) =>
                          prev.filter((it) => it.id !== id),
                        ),
                      extremaItems: extrema,
                      inflectionItems: inflections,
                      rootItems: roots,
                      intersectionItems: intersections,
                      extremaResults: calculusSummary.extrema,
                      inflectionResults: calculusSummary.inflections,
                      rootResults: calculusSummary.roots,
                      intersectionResults: calculusSummary.intersections,
                      onToggleExtremum: (fnId) =>
                        callbacksRef.current.onToggleExtremum?.(fnId),
                      onToggleInflection: (fnId) =>
                        setInflections((prev) => {
                          const existing = prev.find(
                            (f) => f.functionId === fnId,
                          );
                          if (existing) {
                            return prev.map((f) =>
                              f.id === existing.id
                                ? { ...f, enabled: !f.enabled }
                                : f,
                            );
                          }
                          return [
                            ...prev,
                            {
                              id: makeId("inf"),
                              functionId: fnId,
                              enabled: true,
                              showCoords: true,
                            },
                          ];
                        }),
                      onToggleRoot: (fnId) =>
                        callbacksRef.current.onToggleRoot?.(fnId),
                      onAddIntersection: (functionIdA, functionIdB) => {
                        if (functionIdA === functionIdB) return;
                        setIntersections((prev) => {
                          const existing = prev.find(
                            (x) =>
                              (x.functionIdA === functionIdA &&
                                x.functionIdB === functionIdB) ||
                              (x.functionIdA === functionIdB &&
                                x.functionIdB === functionIdA),
                          );
                          if (existing) {
                            return prev.map((x) =>
                              x.id === existing.id
                                ? { ...x, enabled: true }
                                : x,
                            );
                          }
                          return [
                            ...prev,
                            {
                              id: makeId("ix"),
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
                        setExtrema((prev) =>
                          prev.map((x) =>
                            x.id === id ? { ...x, ...patch } : x,
                          ),
                        ),
                      onRemoveExtremum: (id) =>
                        setExtrema((prev) => prev.filter((x) => x.id !== id)),
                      onUpdateInflection: (id, patch) =>
                        setInflections((prev) =>
                          prev.map((x) =>
                            x.id === id ? { ...x, ...patch } : x,
                          ),
                        ),
                      onRemoveInflection: (id) =>
                        setInflections((prev) =>
                          prev.filter((x) => x.id !== id),
                        ),
                      onUpdateRoot: (id, patch) =>
                        setRoots((prev) =>
                          prev.map((x) =>
                            x.id === id ? { ...x, ...patch } : x,
                          ),
                        ),
                      onRemoveRoot: (id) =>
                        setRoots((prev) => prev.filter((x) => x.id !== id)),
                      onUpdateIntersection: (id, patch) =>
                        setIntersections((prev) =>
                          prev.map((x) =>
                            x.id === id ? { ...x, ...patch } : x,
                          ),
                        ),
                      onRemoveIntersection: (id) =>
                        setIntersections((prev) =>
                          prev.filter((x) => x.id !== id),
                        ),
                      operatorResults: compiledMaps.operatorMap,
                    }
                  : undefined
              }
              supportsHeatmap={false}
              supportsColormapRamps={true}
              legendById={legendById}
              inspectionResults={inspectionResults}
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
              selectedIntegrationHandle={selectedIntegrationHandle}
              onSelectIntegrationHandle={setSelectedIntegrationHandle}
              getDefaultIntegrationBounds={() => {
                const ctrl = controllerRef.current;
                return ctrl
                  ? getWorldBounds(
                      ctrl.getTransform(),
                      ctrl.getViewportSize().width,
                      ctrl.getViewportSize().height,
                    )
                  : { xMin: -6, xMax: 6, yMin: -6, yMax: 6 };
              }}
              odeResults={odeResults}
              odeEquilibria={odeEquilibria}
              selectedOdeIC={selectedOdeIC}
              onSelectOdeIC={setSelectedOdeIC}
              onAddOdeIC={(itemId) => addOdeIC(itemId)}
              onUpdateOdeIC={updateOdeIC}
              onRemoveOdeIC={removeOdeIC}
              higherOrderOdeParsed={higherOrderOdeParsed}
              higherOrderOdeResults={higherOrderOdeResults}
              onAddHigherOrderOdeIC={(itemId) => addOdeIC(itemId)}
              onUpdateHigherOrderOdeIC={updateHigherOrderOdeIC}
              onRemoveHigherOrderOdeIC={removeOdeIC}
              selectedEquilibrium={selectedEquilibrium}
              onSelectEquilibrium={setSelectedEquilibrium}
              discreteMapOrbits={discreteMapOrbits}
              discreteMapLyapunovs={discreteMapLyapunovs}
              discreteMapPeriodic={discreteMapPeriodic}
              onApplyDiscretePreset={handleApplyDiscretePreset}
              discreteMapAnimations={discreteMapAnimMap}
              onToggleDiscreteAnimation={handleToggleDiscreteAnimation}
              onStepDiscreteAnimation={handleStepDiscreteAnimation}
              onResetDiscreteAnimation={handleResetDiscreteAnimation}
              onScrubDiscreteAnimation={handleScrubDiscreteAnimation}
              selectedPeriodicOrbit={selectedPeriodicOrbit}
              onSelectPeriodicOrbit={setSelectedPeriodicOrbit}
              vectorSystem={vectorSystem}
              nonlinearResults={nonlinearResults}
              onResolveNonlinearSystem={resolveNonlinearSystemNow}
              nonlinearParamValues={params.values}
              params={params}
            />

            {coordMode === "polar" && (
              <>
                <PlotTangentsSection
                  coordMode="polar"
                  angleUnit={angleUnit}
                  realFunctions={realFunctions}
                  polarFunctions={polarFunctions}
                  tangents={tangents}
                  polarTangents={polarTangents}
                  tangentResults={calculusSummary.tangents}
                  polarTangentResults={calculusSummary.polarTangents}
                  onUpdateTangent={(id, patch) =>
                    setTangents((prev) =>
                      prev.map((it) =>
                        it.id === id ? { ...it, ...patch } : it,
                      ),
                    )
                  }
                  onRemoveTangent={(id) =>
                    setTangents((prev) => prev.filter((it) => it.id !== id))
                  }
                  onUpdatePolarTangent={(id, patch) =>
                    setPolarTangents((prev) =>
                      prev.map((it) =>
                        it.id === id ? { ...it, ...patch } : it,
                      ),
                    )
                  }
                  onRemovePolarTangent={(id) =>
                    setPolarTangents((prev) =>
                      prev.filter((it) => it.id !== id),
                    )
                  }
                  onQuickAdd={() => handleQuickAddTangent()}
                  showOverlayToggles={true}
                />

                <PlotIntegralsSection
                  coordMode="polar"
                  angleUnit={angleUnit}
                  realFunctions={realFunctions}
                  polarFunctions={polarFunctions}
                  integrals={integrals}
                  polarIntegrals={polarIntegrals}
                  integralResults={calculusSummary.integrals}
                  polarIntegralResults={calculusSummary.polarIntegrals}
                  onUpdateIntegral={(id, patch) =>
                    setIntegrals((prev) =>
                      prev.map((it) =>
                        it.id === id ? { ...it, ...patch } : it,
                      ),
                    )
                  }
                  onRemoveIntegral={(id) =>
                    setIntegrals((prev) => prev.filter((it) => it.id !== id))
                  }
                  onUpdatePolarIntegral={(id, patch) =>
                    setPolarIntegrals((prev) =>
                      prev.map((it) =>
                        it.id === id ? { ...it, ...patch } : it,
                      ),
                    )
                  }
                  onRemovePolarIntegral={(id) =>
                    setPolarIntegrals((prev) =>
                      prev.filter((it) => it.id !== id),
                    )
                  }
                  onQuickAdd={() => handleQuickAddIntegral()}
                  showOverlayToggles={true}
                />

                <PlotCriticalPointsSection
                  mode="per-function"
                  coordMode="polar"
                  angleUnit={angleUnit}
                  realFunctions={realFunctions}
                  polarFunctions={polarFunctions}
                  extrema={extrema}
                  polarExtrema={polarExtrema}
                  cartesianExtremaPts={calculusSummary.extrema}
                  polarExtremaPts={calculusSummary.polarExtrema}
                  onToggleFunctionExtremum={(fnId) =>
                    callbacksRef.current.onToggleExtremum?.(fnId)
                  }
                />
              </>
            )}
          </>
        }
        viewport={
          <>
            <div ref={wrapRef} className="size-full" />
            {coordMode === "cartesian" && hoveredNonlinearHit && (
              <NonlinearSolutionTooltip
                hit={hoveredNonlinearHit}
                containerWidth={svgViewportSnapshot.widthPx}
                containerHeight={svgViewportSnapshot.heightPx}
                isPinned={
                  nonlinearSystems.find(
                    (s) => s.id === hoveredNonlinearHit.systemId,
                  )?.pinnedSolutionId === hoveredNonlinearHit.solutionId
                }
              />
            )}
            {showColormapLegend && (
              <>
                <PlotColormapLegendOverlay legends={colormapLegends} />
                {coordMode === "cartesian" && (
                  <PlotDerivedCurveLegendOverlay
                    entries={compiledMaps.derivedCurveLegends}
                  />
                )}
              </>
            )}
          </>
        }
        dockedBottom={<MathKeyboardTray />}
      />
    </MathKeyboardProvider>
  );
}
