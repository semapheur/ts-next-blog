import {
  DEFAULT_PARAM_CONFIG,
  extractParametersFromExpression,
} from "lib/mathEditor/mathParameters";
import {
  computeScaledAxisTicks,
  displayToMath,
  isAnyAxisNonlinear2D,
  mathToDisplay,
  transformDirection2D,
  type AxisScaling2D,
} from "lib/graphing/axisScaling";
import {
  buildIntegralFillTriangles,
  buildQuiverSegments,
  compileParametricFunction,
  compileRealFunction,
  compileScalarField,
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
  niceGridUnit,
  sampleParametricCurve,
  buildContourSegmentsWithRange,
  buildHeatmapTexture,
  sampleQuiverVectors,
  sampleRealFunction,
  scaleTransformAxisAtPoint,
  screenToWorld,
  worldToScreen,
  zoomAtPoint,
  type Scalar2DEvaluator,
  type ScalarEvaluator,
} from "lib/graphing/mathEngine";
import {
  BIVARIATE_INTEGRATION_COLORS,
  buildBivariateIntegrationOverlayGeometry,
  hasAnyBivariateIntegrationEnabled,
  isSameBivariateIntegrationHandle,
  type BivariateIntegrationHandle,
  type BivariateIntegrationOverlay2D,
} from "lib/graphing/bivariateIntegration";
import {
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
  resolveScalarDisplayRange,
} from "lib/graphing/bivariateCalculus";
import {
  DEFAULT_QUIVER_SETTINGS,
  DEFAULT_STREAMLINE_SETTINGS,
  computeStreamlines,
} from "lib/graphing/streamlines";
import {
  buildPolarSectorTriangles,
  cartesianToPolar,
  compilePolarFunction,
  computePolarDerivative,
  computePolarSectorArea,
  computePolarTicks,
  findClosestPolarSnapPoint,
  formatAngle,
  formatDualCoords,
  fromRadians,
  polarToCartesian,
  samplePolarCurve,
  toRadians,
} from "lib/graphing/polarMath";
import {
  DEFAULT_DYNAMIC_SYSTEM_SETTINGS,
  EQUILIBRIUM_COLORS,
  buildNullclineSegments,
  buildSlopeFieldSegments,
  computeOdeFlowArrows,
  findEquilibria,
  formatEquilibriumCompactReadout,
  integrateDynamicSystem,
  integrateScalarOde,
  resolveRealFunctionOde,
  resolveVectorFieldDynamicalSystem,
} from "lib/graphing/odeEngine";
import {
  DISCRETE_STABILITY_COLORS,
  findPeriodicOrbits,
  formatDiscreteMultiplierReadout,
  iterateDiscreteOrbit,
  sampleDiscreteAttractor,
  type PeriodicOrbitAnalysis,
} from "lib/graphing/discreteMapEngine";
import {
  clampOdeOrder,
  clampPhaseAxes,
  computeHigherOrderPhaseArrows,
  integrateHigherOrderOde,
  parseAndCompileHigherOrderOde,
  resizeHigherOrderValues,
  resizeVisibleDerivatives,
  type ParsedHigherOrderOde,
} from "lib/graphing/higherOrderOdeEngine";
import {
  buildVector2DScenePrimitives,
  hitTestVectorHandle,
  projectVector2DPrimitivesToScreen,
  resolveVectorSystem,
  type Vector2DHandleHit,
} from "lib/graphing/vector2dEngine";
import {
  buildCombinedResidualEvaluator,
  buildNonlinearSystemCurveSets,
  buildNonlinearSystemScenePrimitives,
  hitTestNonlinearSolution,
  projectNonlinearPrimitivesToScreen,
  type NonlinearSolutionHit,
  type NonlinearSystemResult,
} from "lib/graphing/nonlinearSystemEngine";
import { getRampDef, makeRamp, type RampId } from "lib/graphing/ramp";
import {
  DARK_THEME_PALETTE,
  hexToRgba,
  LIGHT_THEME_PALETTE,
  mixRgba,
  type AngleUnit,
  type AxisLayout,
  type ContourPlotItem,
  type DerivativeResult,
  type DiscreteMapItem,
  type ExtremumItem,
  type ExtremumPoint,
  type FillTriangleVertex,
  type HigherOrderOdeItem,
  type NonlinearSystemItem,
  type Vector2DItem,
  type InflectionItem,
  type InflectionPoint,
  type IntegralItem,
  type IntegralResult,
  type IntersectionItem,
  type IntersectionPoint,
  type ParametricCurveItem,
  type PolarDerivativeResult,
  type PolarFunctionItem,
  type PolarIntegralItem,
  type PolarIntegralResult,
  type PolarTangentItem,
  type QuiverFieldItem,
  type RealFunctionItem,
  type RGBA,
  type RootItem,
  type RootPoint,
  type SnapHit,
  type SnappingConfig,
  type TangentItem,
  type ThemePalette,
  type UnivariateCalculusOperatorItem,
  type ViewTransform,
} from "lib/graphing/types";
import {
  compileUnivariateOperator,
  formatOperatorLabel,
  isIntegerOrder,
  operatorLineSvgDashArray,
  type CompiledUnivariateOperator,
} from "lib/graphing/univariateCalculus";
import type { CriticalPoint3D } from "lib/graphing/plot3dTypes";
import {
  downloadBlob,
  rasterizeSvgToBlob,
  rgbaToOpaqueCss,
  type PlotExportFormat,
} from "lib/graphing/plotExport";
import EventListenerStore from "lib/utils/event";
import { addChildElement, mousePosition, setAttributes } from "lib/utils/svg";

const SVG_NS = "http://www.w3.org/2000/svg";

export type SvgCoordMode = "cartesian" | "polar";

export type SvgInteractionMode =
  | "pan"
  | "tangent"
  | "integral"
  | "extremum"
  | "root"
  | "intersect"
  | "inspect"
  | "ic";

export interface SvgContourPlotItem extends ContourPlotItem {
  useColormap: boolean;
  rampId: RampId;
}

export interface SvgQuiverFieldItem extends QuiverFieldItem {
  rampId: RampId;
}

export interface SvgPolarExtremumPoint {
  theta: number;
  r: number;
  x: number;
  y: number;
  kind: "min" | "max";
}

export interface SvgSceneState {
  coordMode: SvgCoordMode;
  angleUnit: AngleUnit;
  axisLayout: AxisLayout;
  showMinorGrid: boolean;
  axisScaling?: AxisScaling2D;
  mode: SvgInteractionMode;
  snapping: SnappingConfig;
  realFunctions: RealFunctionItem[];
  polarFunctions: PolarFunctionItem[];
  parametricCurves: ParametricCurveItem[];
  contourPlots: SvgContourPlotItem[];
  quiverFields: SvgQuiverFieldItem[];
  discreteMaps?: DiscreteMapItem[];
  discreteMapAnimations?: Record<string, number>;
  discreteMapClouds?: Record<string, Array<{ x: number; y: number }>>;
  discreteMapPeriodic?: Record<string, PeriodicOrbitAnalysis[]>;
  higherOrderOdes?: HigherOrderOdeItem[];
  vectors?: Vector2DItem[];
  nonlinearSystems?: NonlinearSystemItem[];
  nonlinearResults?: Map<string, NonlinearSystemResult>;
  tangents: TangentItem[];
  polarTangents: PolarTangentItem[];
  integrals: IntegralItem[];
  polarIntegrals: PolarIntegralItem[];
  extrema: ExtremumItem[];
  inflections: InflectionItem[];
  roots: RootItem[];
  intersections: IntersectionItem[];
  polarExtrema: ExtremumItem[];
  paramValues?: Record<string, number>;
  drawOrder?: string[];
  selectedInspectionPoint?: { functionId: string; pointId: string } | null;
  selectedIntegrationHandle?: BivariateIntegrationHandle | null;
  criticalPoints2d?: Map<string, CriticalPoint3D[]>;
  hoveredCriticalPoint2d?: { itemId: string; cpId: string } | null;
  selectedOdeIC?: { itemId: string; icId: string } | null;
  selectedEquilibrium?: { itemId: string; eqIndex: number } | null;
  selectedPeriodicOrbit?: { itemId: string; orbitId: string } | null;
  asyncOperatorResults?: Map<string, CompiledUnivariateOperator>;
}

export interface SvgPlotCallbacks {
  onViewChange?: (transform: ViewTransform) => void;
  onAddOrSelectTangent?: (functionId: string, coord: number) => void;
  onUpdateTangent?: (id: string, coord: number) => void;
  onAddOrUpdateIntegral?: (
    functionId: string,
    a: number,
    b: number,
    existingId?: string,
  ) => void;
  onToggleExtremum?: (functionId: string) => void;
  onToggleRoot?: (functionId: string) => void;
  onPickIntersection?: (functionId: string) => void;
  onAddInspectionPoint?: (functionId: string, x: number, y: number) => void;
  onSelectInspectionPoint?: (
    target: { functionId: string; pointId: string } | null,
  ) => void;
  onUpdateInspectionPoint?: (
    functionId: string,
    pointId: string,
    x: number,
    y: number,
  ) => void;
  onHoverCriticalPoint?: (cp: { itemId: string; cpId: string } | null) => void;
  onAddOdeIC?: (itemId: string, x: number, y: number) => void;
  onSelectOdeIC?: (target: { itemId: string; icId: string } | null) => void;
  onUpdateOdeIC?: (itemId: string, icId: string, x: number, y: number) => void;
  onSelectEquilibrium?: (
    target: { itemId: string; eqIndex: number } | null,
  ) => void;
  onSelectPeriodicOrbit?: (
    target: { itemId: string; orbitId: string } | null,
  ) => void;
  onSelectIntegrationHandle?: (
    handle: BivariateIntegrationHandle | null,
  ) => void;
  onDragIntegrationHandle?: (
    handle: BivariateIntegrationHandle,
    x: number,
    y: number,
  ) => void;
  onUpdateVector?: (
    vectorId: string,
    patch: Partial<Pick<Vector2DItem, "originX" | "originY" | "vx" | "vy">>,
  ) => void;
  onHoverNonlinearSolution?: (hit: NonlinearSolutionHit | null) => void;
  onTogglePinNonlinearSolution?: (systemId: string, solutionId: string) => void;
}

export interface CompiledRealOperatorEntry {
  op: UnivariateCalculusOperatorItem;
  compiled: CompiledUnivariateOperator;
}

export interface CompiledRealEntry {
  item: RealFunctionItem;
  fn: ScalarEvaluator | null;
  tex: string;
  error: string | null;
  operators: CompiledRealOperatorEntry[];
}

export interface CompiledPolarEntry {
  item: PolarFunctionItem;
  fn: ScalarEvaluator | null;
  tex: string;
  error: string | null;
}

export interface CompiledParametricEntry {
  item: ParametricCurveItem;
  xFn: ScalarEvaluator | null;
  yFn: ScalarEvaluator | null;
  xTex: string;
  yTex: string;
  error: string | null;
}

export interface CompiledContourEntry {
  item: SvgContourPlotItem;
  fn: Scalar2DEvaluator | null;
  tex: string;
  error: string | null;
}

export interface CompiledQuiverEntry {
  item: SvgQuiverFieldItem;
  pFn: Scalar2DEvaluator | null;
  qFn: Scalar2DEvaluator | null;
  divFn: Scalar2DEvaluator | null;
  curlFn: Scalar2DEvaluator | null;
  pTex: string;
  qTex: string;
  error: string | null;
}

export interface CompiledScalarOdeEntry {
  item: RealFunctionItem;
  fn: Scalar2DEvaluator | null;
  tex: string;
  error: string | null;
}

export interface CompiledDiscreteMapEntry {
  item: DiscreteMapItem;
  xFn: Scalar2DEvaluator | null;
  yFn: Scalar2DEvaluator | null;
  xTex: string;
  yTex: string;
  error: string | null;
}

export interface CompiledHigherOrderOdeEntry {
  item: HigherOrderOdeItem;
  parsed: ParsedHigherOrderOde;
  error: string | null;
}

export interface ComputedCalculusSummary {
  tangents: Map<string, DerivativeResult>;
  polarTangents: Map<string, PolarDerivativeResult>;
  integrals: Map<string, IntegralResult>;
  polarIntegrals: Map<string, PolarIntegralResult>;
  extrema: Map<string, ExtremumPoint[]>;
  inflections: Map<string, InflectionPoint[]>;
  roots: Map<string, RootPoint[]>;
  intersections: Map<string, IntersectionPoint[]>;
  polarExtrema: Map<string, SvgPolarExtremumPoint[]>;
}

export interface SvgColormapLegendEntry {
  id: string;
  name: string;
  kind: "contour" | "quiver";
  codomainLabel: string;
  rampId: RampId;
  min: number;
  max: number;
  isConstant?: boolean;
  constantValue?: number;
}

let nextSvgInstanceId = 1;

function rgbaCss(c: RGBA): string {
  const r = Math.round(Math.max(0, Math.min(1, c[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, c[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, c[2])) * 255);
  const a = Math.max(0, Math.min(1, c[3]));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

function rgbCss(r: number, g: number, b: number, a = 1): string {
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

/**
 * Determine minor grid subdivisions inside a major step:
 * 1-series and 5-series divide into 5 sub-cells; 2-series divides into 4 sub-cells.
 */
export function getGridSubdivisions(majorStep: number): number {
  if (!Number.isFinite(majorStep) || majorStep <= 0) return 5;
  const exp = Math.floor(Math.log10(majorStep));
  const leading = majorStep / 10 ** exp;
  if (Math.abs(leading - 2) < 0.2) return 4;
  return 5;
}

function detectIsDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  if (document.body?.dataset?.theme === "dark") return true;
  if (document.documentElement.classList.contains("dark")) return true;
  return false;
}

function createCleanGroup(parent: SVGElement, className?: string): SVGGElement {
  const g = document.createElementNS(SVG_NS, "g") as SVGGElement;
  const attrs: Record<string, string> = {
    fill: "none",
    stroke: "none",
  };
  if (className) attrs.class = className;
  setAttributes(g, attrs);
  parent.appendChild(g);
  return g;
}

function clearGroup(g: SVGGElement) {
  while (g.firstChild) {
    g.removeChild(g.firstChild);
  }
}

function segmentsToPathData(
  segments: Array<{ x1: number; y1: number; x2: number; y2: number }>,
): string {
  if (segments.length === 0) return "";
  const parts: string[] = [];
  let lastX = Number.NaN;
  let lastY = Number.NaN;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (
      !Number.isFinite(s.x1) ||
      !Number.isFinite(s.y1) ||
      !Number.isFinite(s.x2) ||
      !Number.isFinite(s.y2)
    ) {
      continue;
    }
    const connected =
      Math.abs(s.x1 - lastX) < 0.15 && Math.abs(s.y1 - lastY) < 0.15;
    if (connected) {
      parts.push(`L${s.x2.toFixed(2)},${s.y2.toFixed(2)}`);
    } else {
      parts.push(
        `M${s.x1.toFixed(2)},${s.y1.toFixed(2)}L${s.x2.toFixed(2)},${s.y2.toFixed(2)}`,
      );
    }
    lastX = s.x2;
    lastY = s.y2;
  }
  return parts.join("");
}

function roundCoord(v: number): number {
  const r = Math.round(v * 10) / 10;
  return r === 0 ? 0 : r;
}

/**
 * Chain unordered flat contour segments `[x1, y1, x2, y2, ...]` into
 * continuous SVG polylines (closing loops with `Z`) using a zero-allocation
 * intrusive half-edge list over `Int32Array`.
 */
function chainSegmentsToPathData(segs: number[]): string {
  const n = segs.length >> 2;
  if (n === 0) return "";
  if (n === 1) {
    return `M${roundCoord(segs[0])},${roundCoord(segs[1])}L${roundCoord(segs[2])},${roundCoord(segs[3])}`;
  }

  const keyA = new Float64Array(n);
  const keyB = new Float64Array(n);
  const head = new Map<number, number>();
  const nextHalf = new Int32Array(n * 2);
  nextHalf.fill(-1);
  const visited = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const base = i << 2;
    const ka =
      (Math.round(segs[base] * 16) + 65536) * 1048576 +
      (Math.round(segs[base + 1] * 16) + 65536);
    const kb =
      (Math.round(segs[base + 2] * 16) + 65536) * 1048576 +
      (Math.round(segs[base + 3] * 16) + 65536);
    keyA[i] = ka;
    keyB[i] = kb;
    if (ka === kb) {
      visited[i] = 1;
      continue;
    }
    const ha = i << 1;
    const prevA = head.get(ka);
    if (prevA !== undefined) nextHalf[ha] = prevA;
    head.set(ka, ha);

    const hb = ha | 1;
    const prevB = head.get(kb);
    if (prevB !== undefined) nextHalf[hb] = prevB;
    head.set(kb, hb);
  }

  const chunks: string[] = [];

  const traceChain = (startSeg: number, startAtA: boolean) => {
    visited[startSeg] = 1;
    const base0 = startSeg << 2;
    const sx = startAtA ? segs[base0] : segs[base0 + 2];
    const sy = startAtA ? segs[base0 + 1] : segs[base0 + 3];
    let curX = startAtA ? segs[base0 + 2] : segs[base0];
    let curY = startAtA ? segs[base0 + 3] : segs[base0 + 1];
    let curKey = startAtA ? keyB[startSeg] : keyA[startSeg];
    const startKey = startAtA ? keyA[startSeg] : keyB[startSeg];

    let chain = `M${roundCoord(sx)},${roundCoord(sy)}L${roundCoord(curX)},${roundCoord(curY)}`;
    let steps = 1;
    const maxSteps = n + 2;

    while (steps++ < maxSteps) {
      let he = head.get(curKey);
      let nextSeg = -1;
      while (he !== undefined && he >= 0) {
        const cand = he >> 1;
        if (!visited[cand]) {
          nextSeg = cand;
          break;
        }
        he = nextHalf[he];
      }
      if (nextSeg === -1) break;
      visited[nextSeg] = 1;
      const base = nextSeg << 2;
      const matchA = keyA[nextSeg] === curKey;
      curX = matchA ? segs[base + 2] : segs[base];
      curY = matchA ? segs[base + 3] : segs[base + 1];
      curKey = matchA ? keyB[nextSeg] : keyA[nextSeg];
      if (curKey === startKey) {
        chain += "Z";
        break;
      }
      chain += `L${roundCoord(curX)},${roundCoord(curY)}`;
    }
    chunks.push(chain);
  };

  // Trace open boundary-clipped chains first (odd degree endpoints)
  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    let cA = 0;
    let heA = head.get(keyA[i]);
    while (heA !== undefined && heA >= 0) {
      cA++;
      heA = nextHalf[heA];
    }
    if ((cA & 1) === 1) {
      traceChain(i, true);
      continue;
    }
    let cB = 0;
    let heB = head.get(keyB[i]);
    while (heB !== undefined && heB >= 0) {
      cB++;
      heB = nextHalf[heB];
    }
    if ((cB & 1) === 1) {
      traceChain(i, false);
    }
  }

  // Then trace closed interior contour loops
  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    traceChain(i, true);
  }

  return chunks.join("");
}

function trianglesToPathData(tris: FillTriangleVertex[]): string {
  if (tris.length < 3) return "";
  const parts: string[] = [];
  for (let i = 0; i + 2 < tris.length; i += 3) {
    const a = tris[i];
    const b = tris[i + 1];
    const c = tris[i + 2];
    if (
      !Number.isFinite(a.x) ||
      !Number.isFinite(a.y) ||
      !Number.isFinite(b.x) ||
      !Number.isFinite(b.y) ||
      !Number.isFinite(c.x) ||
      !Number.isFinite(c.y)
    ) {
      continue;
    }
    parts.push(
      `M${a.x.toFixed(2)},${a.y.toFixed(2)}L${b.x.toFixed(2)},${b.y.toFixed(2)}L${c.x.toFixed(2)},${c.y.toFixed(2)}Z`,
    );
  }
  return parts.join("");
}

function findPolarExtrema(
  fn: ScalarEvaluator,
  thetaMinRad: number,
  thetaMaxRad: number,
  unit: AngleUnit,
  samples = 360,
): SvgPolarExtremumPoint[] {
  const extrema = findExtrema(fn, thetaMinRad, thetaMaxRad, samples, 24);
  const out: SvgPolarExtremumPoint[] = [];
  for (const pt of extrema) {
    if (pt.kind === "stationary") continue;
    const r = pt.y;
    const x = r * Math.cos(pt.x);
    const y = r * Math.sin(pt.x);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    out.push({
      theta: fromRadians(pt.x, unit),
      r,
      x,
      y,
      kind: pt.kind,
    });
  }
  return out;
}

/**
 * Compile all scene items using the shared math engine so both the SVG
 * controller and sidebar UI reuse identical compiled evaluators and errors.
 */
function scopeForExpr(
  expr: string,
  context: "real2d" | "polar2d" | "parametric2d" | "scalar2d",
  paramValues?: Record<string, number>,
): Record<string, number> | undefined {
  const names = extractParametersFromExpression(expr, context);
  if (names.length === 0) return undefined;
  const scope: Record<string, number> = {};
  for (const n of names) {
    scope[n] = paramValues?.[n] ?? DEFAULT_PARAM_CONFIG.value;
  }
  return scope;
}

export function compileSvgSceneItems(state: SvgSceneState) {
  const pv = state.paramValues;
  const real: CompiledRealEntry[] = state.realFunctions
    .filter((item) => !item.ode?.enabled)
    .map((item) => {
      const scope = scopeForExpr(item.expression, "real2d", pv);
      const res = compileRealFunction(item.expression, scope);
      const operators: CompiledRealOperatorEntry[] = (item.operators ?? []).map(
        (op) => {
          const slotId = `${item.id}:${op.id}`;
          const asyncCompiled = state.asyncOperatorResults?.get(slotId);
          if (asyncCompiled) {
            return { op, compiled: asyncCompiled };
          }
          if (state.asyncOperatorResults) {
            const labels = formatOperatorLabel(item.name || "f", op);
            const intOrd = isIntegerOrder(op.order);
            return {
              op,
              compiled: {
                ok: true,
                evaluator: null,
                label: labels.label,
                shortLabel: labels.shortLabel,
                tex: labels.tex,
                isInteger: intOrd,
                effectiveDirection:
                  intOrd && op.kind === "derivative" ? "full" : op.direction,
                basePointValues: [],
                usedSymbolic: false,
                error: null,
                warning: null,
                status: "computing",
                progress: 0.05,
                backend: "worker-f64",
                isPartial: false,
              },
            };
          }
          return {
            op,
            compiled: compileUnivariateOperator(
              item.expression,
              item.name,
              op,
              scope,
            ),
          };
        },
      );
      return {
        item,
        fn: res.evaluator,
        tex: res.tex,
        error: res.error,
        operators,
      };
    });

  const polar: CompiledPolarEntry[] = state.polarFunctions.map((item) => {
    const res = compilePolarFunction(
      item.expression,
      scopeForExpr(item.expression, "polar2d", pv),
    );
    return { item, fn: res.evaluator, tex: res.tex, error: res.error };
  });

  const parametric: CompiledParametricEntry[] = state.parametricCurves.map(
    (item) => {
      const rx = compileParametricFunction(
        item.xExpr,
        scopeForExpr(item.xExpr, "parametric2d", pv),
      );
      const ry = compileParametricFunction(
        item.yExpr,
        scopeForExpr(item.yExpr, "parametric2d", pv),
      );
      const err = rx.error
        ? `x(t): ${rx.error}`
        : ry.error
          ? `y(t): ${ry.error}`
          : null;
      return {
        item,
        xFn: rx.ok ? rx.evaluator : null,
        yFn: ry.ok ? ry.evaluator : null,
        xTex: rx.tex,
        yTex: ry.tex,
        error: err,
      };
    },
  );

  const contours: CompiledContourEntry[] = state.contourPlots.map((item) => {
    const res = compileScalarField(
      item.expression,
      scopeForExpr(item.expression, "scalar2d", pv),
    );
    return { item, fn: res.evaluator, tex: res.tex, error: res.error };
  });

  const quivers: CompiledQuiverEntry[] = state.quiverFields.map((item) => {
    const rp = compileScalarField(
      item.pExpr,
      scopeForExpr(item.pExpr, "scalar2d", pv),
    );
    const rq = compileScalarField(
      item.qExpr,
      scopeForExpr(item.qExpr, "scalar2d", pv),
    );
    const err = rp.error
      ? `P: ${rp.error}`
      : rq.error
        ? `Q: ${rq.error}`
        : null;
    const pFn = rp.ok ? rp.evaluator : null;
    const qFn = rq.ok ? rq.evaluator : null;
    return {
      item,
      pFn,
      qFn,
      divFn: pFn && qFn ? createDivergenceEvaluator(pFn, qFn) : null,
      curlFn: pFn && qFn ? createCurlEvaluator(pFn, qFn) : null,
      pTex: rp.tex,
      qTex: rq.tex,
      error: err,
    };
  });

  const scalarOdes: CompiledScalarOdeEntry[] = state.realFunctions
    .filter((item) => Boolean(item.ode?.enabled))
    .map((item) => {
      const res = compileScalarField(
        item.expression,
        scopeForExpr(item.expression, "scalar2d", pv),
      );
      return { item, fn: res.evaluator, tex: res.tex, error: res.error };
    });

  const discreteMaps: CompiledDiscreteMapEntry[] = (
    state.discreteMaps ?? []
  ).map((item) => {
    const rx = compileScalarField(
      item.xExpr,
      scopeForExpr(item.xExpr, "scalar2d", pv),
    );
    const ry = compileScalarField(
      item.yExpr,
      scopeForExpr(item.yExpr, "scalar2d", pv),
    );
    const err = rx.error
      ? `xₙ₊₁: ${rx.error}`
      : ry.error
        ? `yₙ₊₁: ${ry.error}`
        : null;
    return {
      item,
      xFn: rx.ok ? rx.evaluator : null,
      yFn: ry.ok ? ry.evaluator : null,
      xTex: rx.tex,
      yTex: ry.tex,
      error: err,
    };
  });

  const higherOrderOdes: CompiledHigherOrderOdeEntry[] = (
    state.higherOrderOdes ?? []
  ).map((item) => {
    const parsed = parseAndCompileHigherOrderOde(item.rhsExpr, item.order, pv);
    return { item, parsed, error: parsed.error };
  });

  return {
    real,
    polar,
    parametric,
    contours,
    quivers,
    scalarOdes,
    discreteMaps,
    higherOrderOdes,
  };
}

export type ContourQuality = "interactive" | "high";

interface SampledContourField {
  cols: number;
  rows: number;
  grid: Float32Array;
  min: number;
  max: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  originX: number;
  originY: number;
  spanPxW: number;
  spanPxH: number;
}

interface CachedContourEntry {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  cols: number;
  rows: number;
  sample: SampledContourField;
}

const contourSampleCache = new WeakMap<Scalar2DEvaluator, CachedContourEntry>();

function evaluateContourGrid(
  fn: Scalar2DEvaluator,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  cols: number,
  rows: number,
  originX: number,
  originY: number,
  spanPxW: number,
  spanPxH: number,
): SampledContourField | null {
  const grid = new Float32Array((cols + 1) * (rows + 1));
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  const dx = xMax - xMin;
  const dy = yMax - yMin;

  for (let r = 0; r <= rows; r++) {
    const wy = yMax - (dy * r) / rows;
    const rowOff = r * (cols + 1);
    for (let c = 0; c <= cols; c++) {
      const wx = xMin + (dx * c) / cols;
      const z = fn(wx, wy);
      grid[rowOff + c] = z;
      if (Number.isFinite(z)) {
        if (z < min) min = z;
        if (z > max) max = z;
      }
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return null;
  }
  return {
    cols,
    rows,
    grid,
    min,
    max,
    xMin,
    xMax,
    yMin,
    yMax,
    originX,
    originY,
    spanPxW,
    spanPxH,
  };
}

function sampleContourField(
  fn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  quality: ContourQuality = "high",
): SampledContourField | null {
  if (width <= 0 || height <= 0) return null;
  const bounds = getWorldBounds(transform, width, height);
  const cached = contourSampleCache.get(fn);
  const sameBounds =
    cached !== undefined &&
    Math.abs(cached.xMin - bounds.xMin) < 1e-9 &&
    Math.abs(cached.xMax - bounds.xMax) < 1e-9 &&
    Math.abs(cached.yMin - bounds.yMin) < 1e-9 &&
    Math.abs(cached.yMax - bounds.yMax) < 1e-9;

  let cols =
    quality === "high"
      ? Math.max(200, Math.min(360, Math.round(width / 3.2)))
      : Math.max(140, Math.min(240, Math.round(width / 4.6)));
  let rows =
    quality === "high"
      ? Math.max(136, Math.min(240, Math.round(height / 3.2)))
      : Math.max(96, Math.min(165, Math.round(height / 4.6)));

  if (sameBounds && cached.cols >= cols && cached.rows >= rows) {
    return cached.sample;
  }

  let sample = evaluateContourGrid(
    fn,
    bounds.xMin,
    bounds.xMax,
    bounds.yMin,
    bounds.yMax,
    cols,
    rows,
    0,
    0,
    width,
    height,
  );
  if (!sample) return null;

  // On settled high-res renders, probe interior midpoints for Nyquist aliasing
  // (e.g., periodic functions zoomed far out) and refine up to 480x310 if needed.
  if (quality === "high") {
    const stepX = (bounds.xMax - bounds.xMin) / cols;
    const stepY = (bounds.yMax - bounds.yMin) / rows;
    const spanZ = sample.max - sample.min;
    let aliasCount = 0;
    let probeCount = 0;
    const strideR = Math.max(4, Math.floor(rows / 8));
    const strideC = Math.max(4, Math.floor(cols / 8));

    for (let r = strideR; r < rows - strideR; r += strideR) {
      const wyMid = bounds.yMax - (r + 0.5) * stepY;
      for (let c = strideC; c < cols - strideC; c += strideC) {
        const idx = r * (cols + 1) + c;
        const v00 = sample.grid[idx];
        const v10 = sample.grid[idx + 1];
        const v01 = sample.grid[idx + cols + 1];
        const v11 = sample.grid[idx + cols + 2];
        if (
          !Number.isFinite(v00) ||
          !Number.isFinite(v10) ||
          !Number.isFinite(v01) ||
          !Number.isFinite(v11)
        ) {
          continue;
        }
        const wxMid = bounds.xMin + (c + 0.5) * stepX;
        const vMid = fn(wxMid, wyMid);
        if (!Number.isFinite(vMid)) continue;
        probeCount++;
        const cellMin = Math.min(v00, v10, v01, v11);
        const cellMax = Math.max(v00, v10, v01, v11);
        if (vMid < cellMin - spanZ * 0.08 || vMid > cellMax + spanZ * 0.08) {
          aliasCount++;
        }
      }
    }

    if (probeCount >= 12 && aliasCount / probeCount > 0.22 && cols < 480) {
      cols = Math.min(480, Math.round(cols * 1.45));
      rows = Math.min(310, Math.round(rows * 1.45));
      const denser = evaluateContourGrid(
        fn,
        bounds.xMin,
        bounds.xMax,
        bounds.yMin,
        bounds.yMax,
        cols,
        rows,
        0,
        0,
        width,
        height,
      );
      if (denser) sample = denser;
    }
  }

  contourSampleCache.set(fn, {
    xMin: bounds.xMin,
    xMax: bounds.xMax,
    yMin: bounds.yMin,
    yMax: bounds.yMax,
    cols,
    rows,
    sample,
  });
  return sample;
}

export function buildColoredContourBatches(
  fn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  levels: number,
  lineWidth: number,
  color: string,
  useColormap: boolean,
  rampId: RampId,
  quality: ContourQuality = "high",
  symmetricZero = false,
): Array<{ d: string; stroke: string; strokeWidth: number }> {
  const initialSample = sampleContourField(
    fn,
    transform,
    width,
    height,
    quality,
  );
  if (!initialSample) return [];

  const numLevels = Math.max(2, Math.min(28, Math.round(levels)));
  let min = initialSample.min;
  let max = initialSample.max;
  if (symmetricZero) {
    const resolved = resolveScalarDisplayRange(min, max, true);
    if (resolved.isConstant) return [];
    min = resolved.min;
    max = resolved.max;
  } else {
    const resolved = resolveScalarDisplayRange(min, max, false);
    if (resolved.isConstant) return [];
  }
  let span = max - min;
  const firstLevel = min + span / (numLevels + 1);
  const lastLevel = min + (span * numLevels) / (numLevels + 1);

  // If zoomed far out on a localized feature, refine a compact uniform sub-grid
  // over just the active bounding box (zero T-junctions, razor-sharp contours).
  let activeSample = initialSample;
  {
    const { cols, rows, grid } = initialSample;
    let cMin = cols;
    let cMax = -1;
    let rMin = rows;
    let rMax = -1;
    for (let r = 0; r < rows; r++) {
      const rowOff = r * (cols + 1);
      for (let c = 0; c < cols; c++) {
        const vTL = grid[rowOff + c];
        const vTR = grid[rowOff + c + 1];
        const vBR = grid[rowOff + cols + c + 2];
        const vBL = grid[rowOff + cols + c + 1];
        if (
          !Number.isFinite(vTL) ||
          !Number.isFinite(vTR) ||
          !Number.isFinite(vBR) ||
          !Number.isFinite(vBL)
        ) {
          continue;
        }
        const cellMin = Math.min(vTL, vTR, vBR, vBL);
        const cellMax = Math.max(vTL, vTR, vBR, vBL);
        if (
          cellMax >= firstLevel &&
          cellMin <= lastLevel &&
          cellMax > cellMin
        ) {
          if (c < cMin) cMin = c;
          if (c > cMax) cMax = c;
          if (r < rMin) rMin = r;
          if (r > rMax) rMax = r;
        }
      }
    }

    if (cMax >= cMin && rMax >= rMin) {
      const boxCols = cMax - cMin + 1;
      const boxRows = rMax - rMin + 1;
      if (
        boxCols * boxRows < cols * rows * 0.28 &&
        boxCols < cols * 0.65 &&
        boxRows < rows * 0.65
      ) {
        const padC0 = Math.max(0, cMin - 2);
        const padC1 = Math.min(cols, cMax + 3);
        const padR0 = Math.max(0, rMin - 2);
        const padR1 = Math.min(rows, rMax + 3);
        const wxSpan = initialSample.xMax - initialSample.xMin;
        const wySpan = initialSample.yMax - initialSample.yMin;
        const subXMin = initialSample.xMin + (wxSpan * padC0) / cols;
        const subXMax = initialSample.xMin + (wxSpan * padC1) / cols;
        const subYMax = initialSample.yMax - (wySpan * padR0) / rows;
        const subYMin = initialSample.yMax - (wySpan * padR1) / rows;
        const originX = (width * padC0) / cols;
        const originY = (height * padR0) / rows;
        const spanPxW = (width * (padC1 - padC0)) / cols;
        const spanPxH = (height * (padR1 - padR0)) / rows;
        const subCols = Math.max(120, Math.min(260, Math.round(spanPxW / 1.8)));
        const subRows = Math.max(90, Math.min(200, Math.round(spanPxH / 1.8)));
        const sub = evaluateContourGrid(
          fn,
          subXMin,
          subXMax,
          subYMin,
          subYMax,
          subCols,
          subRows,
          originX,
          originY,
          spanPxW,
          spanPxH,
        );
        if (sub) {
          if (symmetricZero) {
            const resolved = resolveScalarDisplayRange(
              Math.min(min, sub.min),
              Math.max(max, sub.max),
              true,
            );
            min = resolved.min;
            max = resolved.max;
          } else {
            min = Math.min(min, sub.min);
            max = Math.max(max, sub.max);
          }
          span = max - min;
          activeSample = sub;
        }
      }
    }
  }

  if (!Number.isFinite(span) || span <= 0) return [];

  const { cols, rows, grid, originX, originY, spanPxW, spanPxH } = activeSample;
  const cellW = spanPxW / cols;
  const cellH = spanPxH / rows;
  const levelVals = new Float64Array(numLevels);
  const levelTs = new Float64Array(numLevels);
  const levelSegs: number[][] = Array.from({ length: numLevels }, () => []);

  for (let l = 0; l < numLevels; l++) {
    const t = (l + 1) / (numLevels + 1);
    levelTs[l] = t;
    levelVals[l] = min + span * t;
  }

  for (let r = 0; r < rows; r++) {
    const y0 = originY + r * cellH;
    const y1 = y0 + cellH;
    const rowOff = r * (cols + 1);
    for (let c = 0; c < cols; c++) {
      const idx = rowOff + c;
      const vTL = grid[idx];
      const vTR = grid[idx + 1];
      const vBR = grid[idx + cols + 2];
      const vBL = grid[idx + cols + 1];
      if (
        !Number.isFinite(vTL) ||
        !Number.isFinite(vTR) ||
        !Number.isFinite(vBR) ||
        !Number.isFinite(vBL)
      ) {
        continue;
      }

      const cellMin = Math.min(vTL, vTR, vBR, vBL);
      const cellMax = Math.max(vTL, vTR, vBR, vBL);
      if (cellMax <= cellMin) continue;

      const lStart = Math.max(
        0,
        Math.floor(((cellMin - min) / span) * (numLevels + 1)) - 1,
      );
      const lEnd = Math.min(
        numLevels - 1,
        Math.ceil(((cellMax - min) / span) * (numLevels + 1)) - 1,
      );
      if (lEnd < lStart) continue;

      const x0 = originX + c * cellW;
      const x1 = x0 + cellW;

      for (let l = lStart; l <= lEnd; l++) {
        const level = levelVals[l];
        if (cellMax < level || cellMin >= level) continue;

        const bTL = vTL < level;
        const bTR = vTR < level;
        const bBR = vBR < level;
        const bBL = vBL < level;

        let pCount = 0;
        let p0x = 0;
        let p0y = 0;
        let p1x = 0;
        let p1y = 0;
        let p2x = 0;
        let p2y = 0;
        let p3x = 0;
        let p3y = 0;

        if (bTL !== bTR) {
          const d = vTR - vTL;
          const t =
            Math.abs(d) < 1e-12
              ? 0.5
              : Math.max(0, Math.min(1, (level - vTL) / d));
          p0x = x0 + t * cellW;
          p0y = y0;
          pCount = 1;
        }
        if (bTR !== bBR) {
          const d = vBR - vTR;
          const t =
            Math.abs(d) < 1e-12
              ? 0.5
              : Math.max(0, Math.min(1, (level - vTR) / d));
          const px = x1;
          const py = y0 + t * cellH;
          if (pCount === 0) {
            p0x = px;
            p0y = py;
          } else {
            p1x = px;
            p1y = py;
          }
          pCount++;
        }
        if (bBR !== bBL) {
          const d = vBR - vBL;
          const t =
            Math.abs(d) < 1e-12
              ? 0.5
              : Math.max(0, Math.min(1, (level - vBL) / d));
          const px = x0 + t * cellW;
          const py = y1;
          if (pCount === 0) {
            p0x = px;
            p0y = py;
          } else if (pCount === 1) {
            p1x = px;
            p1y = py;
          } else {
            p2x = px;
            p2y = py;
          }
          pCount++;
        }
        if (bBL !== bTL) {
          const d = vBL - vTL;
          const t =
            Math.abs(d) < 1e-12
              ? 0.5
              : Math.max(0, Math.min(1, (level - vTL) / d));
          const px = x0;
          const py = y0 + t * cellH;
          if (pCount === 1) {
            p1x = px;
            p1y = py;
          } else if (pCount === 2) {
            p2x = px;
            p2y = py;
          } else if (pCount === 3) {
            p3x = px;
            p3y = py;
          }
          pCount++;
        }

        const bucket = levelSegs[l];
        if (pCount === 2) {
          bucket.push(p0x, p0y, p1x, p1y);
        } else if (pCount === 4) {
          const denom = vTL - vTR + vBR - vBL;
          const fSaddle =
            Math.abs(denom) > 1e-12
              ? (vTL * vBR - vTR * vBL) / denom
              : 0.25 * (vTL + vTR + vBR + vBL);
          if (fSaddle < level === bTL) {
            bucket.push(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y);
          } else {
            bucket.push(p0x, p0y, p3x, p3y, p1x, p1y, p2x, p2y);
          }
        }
      }
    }
  }

  const rampFn = useColormap ? makeRamp(getRampDef(rampId)) : null;
  const zeroTol = span / (numLevels * 4);
  const batches: Array<{ d: string; stroke: string; strokeWidth: number }> = [];
  const plainParts: string[] = [];
  const zeroParts: string[] = [];

  for (let l = 0; l < numLevels; l++) {
    const segs = levelSegs[l];
    if (segs.length === 0) continue;
    const d = chainSegmentsToPathData(segs);
    if (!d) continue;
    const isZero = Math.abs(levelVals[l]) < zeroTol;

    if (rampFn) {
      const [rr, gg, bb] = rampFn(levelTs[l]);
      batches.push({
        d,
        stroke: rgbCss(rr, gg, bb, isZero ? 1 : 0.92),
        strokeWidth: isZero ? lineWidth * 1.35 : lineWidth,
      });
    } else if (isZero) {
      zeroParts.push(d);
    } else {
      plainParts.push(d);
    }
  }

  if (!rampFn) {
    if (plainParts.length > 0) {
      batches.push({
        d: plainParts.join(""),
        stroke: color,
        strokeWidth: lineWidth,
      });
    }
    if (zeroParts.length > 0) {
      batches.push({
        d: zeroParts.join(""),
        stroke: color,
        strokeWidth: lineWidth * 1.35,
      });
    }
  }

  return batches;
}

function buildColoredQuiverBatches(
  pFn: Scalar2DEvaluator,
  qFn: Scalar2DEvaluator,
  transform: ViewTransform,
  width: number,
  height: number,
  item: SvgQuiverFieldItem,
): Array<{ d: string; stroke: string; strokeWidth: number }> {
  const vfMode = item.mode ?? "quiver";
  if (vfMode === "streamlines") {
    const colorByMag =
      item.streamColorByMagnitude ??
      DEFAULT_STREAMLINE_SETTINGS.streamColorByMagnitude;
    const strokeWidth = Math.max(
      0.6,
      item.streamLineWidth ?? DEFAULT_STREAMLINE_SETTINGS.streamLineWidth,
    );
    const arrowSize =
      item.streamArrowSize ?? DEFAULT_STREAMLINE_SETTINGS.streamArrowSize;
    const showArrows =
      item.streamShowArrows ?? DEFAULT_STREAMLINE_SETTINGS.streamShowArrows;
    const result = computeStreamlines(pFn, qFn, transform, width, height, {
      density: item.streamDensity ?? DEFAULT_STREAMLINE_SETTINGS.streamDensity,
      maxLengthPx:
        item.streamMaxLength ?? DEFAULT_STREAMLINE_SETTINGS.streamMaxLength,
      stepSizePx:
        item.streamStepSize ?? DEFAULT_STREAMLINE_SETTINGS.streamStepSize,
      direction:
        item.streamDirection ?? DEFAULT_STREAMLINE_SETTINGS.streamDirection,
      showArrows,
      arrowSize,
      arrowSpacingPx:
        item.streamArrowSpacing ??
        DEFAULT_STREAMLINE_SETTINGS.streamArrowSpacing,
      lineWidth: strokeWidth,
      colorByMagnitude: colorByMag,
      rampId: item.rampId,
    });
    if (!result) return [];

    const headLen = Math.max(3.5, Math.min(18, 6.5 * arrowSize));
    const headAngle = 0.54;
    const cos = Math.cos(headAngle);
    const sin = Math.sin(headAngle);

    if (!colorByMag) {
      const parts: string[] = [];
      for (const curve of result.streamlines) {
        const pts = curve.points;
        if (pts.length < 2) continue;
        let sub = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
        for (let i = 1; i < pts.length; i++) {
          sub += `L${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
        }
        parts.push(sub);
        if (showArrows) {
          for (const ar of curve.arrows) {
            const lx = ar.x - headLen * (ar.dx * cos - ar.dy * sin);
            const ly = ar.y - headLen * (ar.dx * sin + ar.dy * cos);
            const rx = ar.x - headLen * (ar.dx * cos + ar.dy * sin);
            const ry = ar.y - headLen * (-ar.dx * sin + ar.dy * cos);
            parts.push(
              `M${lx.toFixed(1)},${ly.toFixed(1)}L${ar.x.toFixed(1)},${ar.y.toFixed(1)}L${rx.toFixed(1)},${ry.toFixed(1)}`,
            );
          }
        }
      }
      return parts.length > 0
        ? [{ d: parts.join(""), stroke: item.color, strokeWidth }]
        : [];
    }

    const numBuckets = 16;
    const buckets: Array<
      Array<{ x1: number; y1: number; x2: number; y2: number }>
    > = Array.from({ length: numBuckets }, () => []);
    const rampFn = makeRamp(getRampDef(item.rampId));
    const invMax = result.maxMag > 0 ? 1 / result.maxMag : 1;

    for (const curve of result.streamlines) {
      const pts = curve.points;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const t = Math.min(1, Math.max(0, 0.5 * (a.mag + b.mag) * invMax));
        const bIdx = Math.min(numBuckets - 1, Math.floor(t * numBuckets));
        buckets[bIdx].push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
      }
      if (showArrows) {
        for (const ar of curve.arrows) {
          const t = Math.min(1, Math.max(0, ar.mag * invMax));
          const bIdx = Math.min(numBuckets - 1, Math.floor(t * numBuckets));
          buckets[bIdx].push(
            {
              x1: ar.x,
              y1: ar.y,
              x2: ar.x - headLen * (ar.dx * cos - ar.dy * sin),
              y2: ar.y - headLen * (ar.dx * sin + ar.dy * cos),
            },
            {
              x1: ar.x,
              y1: ar.y,
              x2: ar.x - headLen * (ar.dx * cos + ar.dy * sin),
              y2: ar.y - headLen * (-ar.dx * sin + ar.dy * cos),
            },
          );
        }
      }
    }

    const out: Array<{ d: string; stroke: string; strokeWidth: number }> = [];
    for (let i = 0; i < numBuckets; i++) {
      const d = segmentsToPathData(buckets[i]);
      if (!d) continue;
      const [rr, gg, bb] = rampFn((i + 0.5) / numBuckets);
      out.push({ d, stroke: rgbCss(rr, gg, bb, 0.94), strokeWidth });
    }
    return out;
  }

  const quiverOptions = {
    normalize: item.normalize ?? DEFAULT_QUIVER_SETTINGS.normalize,
    headSize: item.headSize ?? DEFAULT_QUIVER_SETTINGS.headSize,
  };

  if (!item.colorByMagnitude) {
    const segs = buildQuiverSegments(
      pFn,
      qFn,
      transform,
      width,
      height,
      item.density,
      item.scale,
      hexToRgba(item.color, 0.9),
      false,
      item.rampId,
      quiverOptions,
    );
    const d = segmentsToPathData(segs);
    return d ? [{ d, stroke: item.color, strokeWidth: 1.35 }] : [];
  }

  const sampled = sampleQuiverVectors(
    pFn,
    qFn,
    transform,
    width,
    height,
    item.density,
  );
  if (!sampled) return [];
  const { vectors, cellSpacingPx, maxMag } = sampled;

  const safeScale = Math.max(0.2, item.scale);
  const maxLenPx = cellSpacingPx * 0.78 * safeScale;
  const normLenPx = Math.max(8, cellSpacingPx * 0.72 * safeScale);
  const headScale = Math.max(0.25, Math.min(2.5, quiverOptions.headSize));
  const numBuckets = 16;
  const buckets: Array<
    Array<{ x1: number; y1: number; x2: number; y2: number }>
  > = Array.from({ length: numBuckets }, () => []);
  const rampFn = makeRamp(getRampDef(item.rampId));
  const headAngle = 0.52;
  const cos = Math.cos(headAngle);
  const sin = Math.sin(headAngle);

  for (const vec of vectors) {
    const normMag = Math.min(1, vec.mag / maxMag);
    const len = quiverOptions.normalize
      ? normLenPx
      : Math.max(6, normMag * maxLenPx);
    const half = len * 0.5;
    const x1 = vec.sx - vec.dx * half;
    const y1 = vec.sy - vec.dy * half;
    const x2 = vec.sx + vec.dx * half;
    const y2 = vec.sy + vec.dy * half;
    const baseHead = Math.min(8.5, Math.max(4, len * 0.34));
    const headLen = Math.max(2.5, Math.min(len * 0.65, baseHead * headScale));

    const bIdx = Math.min(numBuckets - 1, Math.floor(normMag * numBuckets));
    buckets[bIdx].push(
      { x1, y1, x2, y2 },
      {
        x1: x2,
        y1: y2,
        x2: x2 - headLen * (vec.dx * cos - vec.dy * sin),
        y2: y2 - headLen * (vec.dx * sin + vec.dy * cos),
      },
      {
        x1: x2,
        y1: y2,
        x2: x2 - headLen * (vec.dx * cos + vec.dy * sin),
        y2: y2 - headLen * (-vec.dx * sin + vec.dy * cos),
      },
    );
  }

  const out: Array<{ d: string; stroke: string; strokeWidth: number }> = [];
  for (let i = 0; i < numBuckets; i++) {
    const d = segmentsToPathData(buckets[i]);
    if (!d) continue;
    const [rr, gg, bb] = rampFn((i + 0.5) / numBuckets);
    out.push({ d, stroke: rgbCss(rr, gg, bb, 0.94), strokeWidth: 1.35 });
  }
  return out;
}

export function computeSvgColormapLegends(
  compiled: ReturnType<typeof compileSvgSceneItems>,
  transform: ViewTransform,
  width: number,
  height: number,
  coordMode: SvgCoordMode = "cartesian",
): SvgColormapLegendEntry[] {
  const legends: SvgColormapLegendEntry[] = [];

  for (const entry of compiled.contours) {
    if (!entry.item.visible || !entry.fn) continue;
    if (entry.item.showContours !== false && entry.item.useColormap) {
      const sampled = sampleContourField(
        entry.fn,
        transform,
        width,
        height,
        "interactive",
      );
      if (sampled) {
        legends.push({
          id: entry.item.id,
          name: entry.item.name,
          kind: "contour",
          codomainLabel: "f(x, y)",
          rampId: entry.item.rampId,
          min: sampled.min,
          max: sampled.max,
        });
      }
    }
    const gf = entry.item.gradientField;
    if (isBivariateDiffEnabled(entry.item) && gf?.enabled) {
      const { pFn, qFn } = createGradientFieldEvaluators(entry.fn);
      const gfRampId = gf.rampId ?? "plasma";
      if (gf.mode === "streamlines") {
        const colorByMag =
          gf.streamColorByMagnitude ??
          DEFAULT_STREAMLINE_SETTINGS.streamColorByMagnitude;
        if (colorByMag) {
          const result = computeStreamlines(
            pFn,
            qFn,
            transform,
            width,
            height,
            {
              density:
                gf.streamDensity ?? DEFAULT_STREAMLINE_SETTINGS.streamDensity,
              maxLengthPx:
                gf.streamMaxLength ??
                DEFAULT_STREAMLINE_SETTINGS.streamMaxLength,
              stepSizePx:
                gf.streamStepSize ?? DEFAULT_STREAMLINE_SETTINGS.streamStepSize,
              direction:
                gf.streamDirection ??
                DEFAULT_STREAMLINE_SETTINGS.streamDirection,
              showArrows: false,
              arrowSize: 1,
              arrowSpacingPx: 100,
              lineWidth: 1.4,
              colorByMagnitude: true,
              rampId: gfRampId,
            },
          );
          if (result) {
            legends.push({
              id: `${entry.item.id}:grad`,
              name: `∇${entry.item.name}`,
              kind: "quiver",
              codomainLabel: "‖∇f‖",
              rampId: gfRampId,
              min: 0,
              max: result.maxMag,
            });
          }
        }
      } else if (gf.colorByMagnitude ?? true) {
        const sampled = sampleQuiverVectors(
          pFn,
          qFn,
          transform,
          width,
          height,
          gf.density ?? DEFAULT_QUIVER_SETTINGS.density,
        );
        if (sampled) {
          legends.push({
            id: `${entry.item.id}:grad`,
            name: `∇${entry.item.name}`,
            kind: "quiver",
            codomainLabel: "‖∇f‖",
            rampId: gfRampId,
            min: 0,
            max: sampled.maxMag,
          });
        }
      }
    }
  }

  for (const entry of compiled.quivers) {
    if (!entry.item.visible || !entry.pFn || !entry.qFn) continue;
    const dynSys = entry.item.dynamicalSystem
      ? resolveVectorFieldDynamicalSystem(entry.item.dynamicalSystem)
      : null;
    const dynSysActive = coordMode === "cartesian" && Boolean(dynSys?.enabled);
    const showDirField = !dynSysActive || Boolean(dynSys?.showDirectionField);
    const codomainLabel = dynSysActive ? "‖(f, g)‖" : "‖F(x, y)‖";
    const vfMode = entry.item.mode ?? "quiver";
    if (showDirField && vfMode === "streamlines") {
      const colorByMag =
        entry.item.streamColorByMagnitude ??
        DEFAULT_STREAMLINE_SETTINGS.streamColorByMagnitude;
      if (colorByMag) {
        const result = computeStreamlines(
          entry.pFn,
          entry.qFn,
          transform,
          width,
          height,
          {
            density:
              entry.item.streamDensity ??
              DEFAULT_STREAMLINE_SETTINGS.streamDensity,
            maxLengthPx:
              entry.item.streamMaxLength ??
              DEFAULT_STREAMLINE_SETTINGS.streamMaxLength,
            stepSizePx:
              entry.item.streamStepSize ??
              DEFAULT_STREAMLINE_SETTINGS.streamStepSize,
            direction:
              entry.item.streamDirection ??
              DEFAULT_STREAMLINE_SETTINGS.streamDirection,
            showArrows: false,
            arrowSize: 1,
            arrowSpacingPx: 100,
            lineWidth: 1.4,
            colorByMagnitude: true,
            rampId: entry.item.rampId,
          },
        );
        if (result) {
          legends.push({
            id: entry.item.id,
            name: entry.item.name,
            kind: "quiver",
            codomainLabel,
            rampId: entry.item.rampId,
            min: 0,
            max: result.maxMag,
          });
        }
      }
    } else if (showDirField && entry.item.colorByMagnitude) {
      const sampled = sampleQuiverVectors(
        entry.pFn,
        entry.qFn,
        transform,
        width,
        height,
        entry.item.density,
      );
      if (sampled) {
        legends.push({
          id: entry.item.id,
          name: entry.item.name,
          kind: "quiver",
          codomainLabel,
          rampId: entry.item.rampId,
          min: 0,
          max: sampled.maxMag,
        });
      }
    }

    const scalarOverlays = [
      {
        suffix: "div",
        namePrefix: "∇·",
        codomainLabel: "∇·F",
        cfg: entry.item.divergence
          ? { ...DEFAULT_VECTOR_FIELD_DIVERGENCE, ...entry.item.divergence }
          : null,
        fn: entry.divFn,
      },
      {
        suffix: "curl",
        namePrefix: "∇×",
        codomainLabel: "(∇×F)z",
        cfg: entry.item.curl
          ? { ...DEFAULT_VECTOR_FIELD_CURL, ...entry.item.curl }
          : null,
        fn: entry.curlFn,
      },
    ];
    for (const overlay of scalarOverlays) {
      if (!overlay.cfg?.enabled || !overlay.cfg.showContours || !overlay.fn) {
        continue;
      }
      const sampled = sampleContourField(
        overlay.fn,
        transform,
        width,
        height,
        "interactive",
      );
      let resolved = sampled
        ? resolveScalarDisplayRange(
            sampled.min,
            sampled.max,
            overlay.cfg.symmetricRange,
          )
        : null;
      if (!resolved) {
        const bounds = getWorldBounds(transform, width, height);
        const probe = overlay.fn(
          0.5 * (bounds.xMin + bounds.xMax),
          0.5 * (bounds.yMin + bounds.yMax),
        );
        if (Number.isFinite(probe)) {
          resolved = resolveScalarDisplayRange(
            probe,
            probe,
            overlay.cfg.symmetricRange,
          );
        }
      }
      if (resolved && (overlay.cfg.useColormap || resolved.isConstant)) {
        legends.push({
          id: `${entry.item.id}:${overlay.suffix}`,
          name: `${overlay.namePrefix}${entry.item.name}`,
          kind: "contour",
          codomainLabel: overlay.codomainLabel,
          rampId: overlay.cfg.rampId,
          min: resolved.min,
          max: resolved.max,
          isConstant: resolved.isConstant,
          constantValue: resolved.constantValue,
        });
      }
    }
  }

  return legends;
}

function findClosestParametricSnap(
  curves: CompiledParametricEntry[],
  screenX: number,
  screenY: number,
  transform: ViewTransform,
  thresholdPx: number,
): SnapHit | null {
  let best: SnapHit | null = null;
  for (const entry of curves) {
    if (!entry.item.visible || !entry.xFn || !entry.yFn) continue;
    const n = Math.max(80, Math.min(1200, Math.round(entry.item.samples)));
    const { tMin, tMax } = entry.item;
    for (let i = 0; i <= n; i++) {
      const u = tMin + ((tMax - tMin) * i) / n;
      const wx = entry.xFn(u);
      const wy = entry.yFn(u);
      if (!Number.isFinite(wx) || !Number.isFinite(wy)) continue;
      const p = worldToScreen(wx, wy, transform);
      const d = Math.hypot(p.x - screenX, p.y - screenY);
      if (d <= thresholdPx && (!best || d < best.distancePx)) {
        best = {
          functionId: entry.item.id,
          x: wx,
          y: wy,
          screenX: p.x,
          screenY: p.y,
          distancePx: d,
          color: entry.item.color,
        };
      }
    }
  }
  return best;
}

function drawMarkerShape(
  parent: SVGElement,
  shape: "circle" | "up" | "down" | "diamond" | "square" | "cross",
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke: string,
  strokeWidth: number,
) {
  if (shape === "circle") {
    addChildElement(parent, "circle", {
      cx: cx.toFixed(2),
      cy: cy.toFixed(2),
      r: r.toFixed(2),
      fill,
      stroke,
      "stroke-width": strokeWidth.toFixed(2),
    });
    return;
  }
  if (shape === "cross") {
    const a = r * 0.72;
    const d = `M${(cx - a).toFixed(2)},${(cy - a).toFixed(2)}L${(cx + a).toFixed(2)},${(cy + a).toFixed(2)}M${(cx - a).toFixed(2)},${(cy + a).toFixed(2)}L${(cx + a).toFixed(2)},${(cy - a).toFixed(2)}`;
    addChildElement(parent, "path", {
      d,
      fill: "none",
      stroke,
      "stroke-width": (strokeWidth + 2.4).toFixed(2),
      "stroke-linecap": "round",
    });
    addChildElement(parent, "path", {
      d,
      fill: "none",
      stroke: fill,
      "stroke-width": strokeWidth.toFixed(2),
      "stroke-linecap": "round",
    });
    return;
  }
  if (shape === "square") {
    const s = r * 1.65;
    addChildElement(parent, "rect", {
      x: (cx - s * 0.5).toFixed(2),
      y: (cy - s * 0.5).toFixed(2),
      width: s.toFixed(2),
      height: s.toFixed(2),
      fill,
      stroke,
      "stroke-width": strokeWidth.toFixed(2),
      "stroke-linejoin": "round",
    });
    return;
  }
  if (shape === "up") {
    const h = r * 1.18;
    const w = r * 1.12;
    const d = `M${cx.toFixed(2)},${(cy - h).toFixed(2)}L${(cx + w).toFixed(2)},${(cy + h * 0.72).toFixed(2)}L${(cx - w).toFixed(2)},${(cy + h * 0.72).toFixed(2)}Z`;
    addChildElement(parent, "path", {
      d,
      fill,
      stroke,
      "stroke-width": strokeWidth.toFixed(2),
      "stroke-linejoin": "round",
    });
    return;
  }
  if (shape === "down") {
    const h = r * 1.18;
    const w = r * 1.12;
    const d = `M${cx.toFixed(2)},${(cy + h).toFixed(2)}L${(cx + w).toFixed(2)},${(cy - h * 0.72).toFixed(2)}L${(cx - w).toFixed(2)},${(cy - h * 0.72).toFixed(2)}Z`;
    addChildElement(parent, "path", {
      d,
      fill,
      stroke,
      "stroke-width": strokeWidth.toFixed(2),
      "stroke-linejoin": "round",
    });
    return;
  }
  const d = `M${cx.toFixed(2)},${(cy - r).toFixed(2)}L${(cx + r).toFixed(2)},${cy.toFixed(2)}L${cx.toFixed(2)},${(cy + r).toFixed(2)}L${(cx - r).toFixed(2)},${cy.toFixed(2)}Z`;
  addChildElement(parent, "path", {
    d,
    fill,
    stroke,
    "stroke-width": strokeWidth.toFixed(2),
    "stroke-linejoin": "round",
  });
}

function drawCallout(
  parent: SVGElement,
  text: string,
  x: number,
  y: number,
  alignX: "left" | "center" | "right",
  alignY: "top" | "middle" | "bottom",
  color: string,
  bg: string,
  fontSize = 11,
  borderColor?: string,
) {
  const approxCharW = fontSize * 0.6;
  const padX = 5;
  const padY = 2.5;
  const w = Math.max(18, text.length * approxCharW + padX * 2);
  const h = fontSize + padY * 2 + 1;

  let rx = x;
  if (alignX === "center") rx = x - w * 0.5;
  else if (alignX === "right") rx = x - w;

  let ry = y;
  if (alignY === "middle") ry = y - h * 0.5;
  else if (alignY === "bottom") ry = y - h;

  const rectAttrs: Record<string, string> = {
    x: rx.toFixed(1),
    y: ry.toFixed(1),
    width: w.toFixed(1),
    height: h.toFixed(1),
    rx: "3",
    fill: bg,
  };
  if (borderColor) {
    rectAttrs.stroke = borderColor;
    rectAttrs["stroke-width"] = "1";
  }
  addChildElement(parent, "rect", rectAttrs);

  const anchor =
    alignX === "center" ? "middle" : alignX === "right" ? "end" : "start";
  const tx =
    alignX === "center"
      ? rx + w * 0.5
      : alignX === "right"
        ? rx + w - padX
        : rx + padX;
  const ty = ry + h * 0.5 + fontSize * 0.35;

  const el = document.createElementNS(SVG_NS, "text");
  setAttributes(el, {
    x: tx.toFixed(1),
    y: ty.toFixed(1),
    fill: color,
    "font-size": `${fontSize}`,
    "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
    "text-anchor": anchor,
    "pointer-events": "none",
  });
  el.textContent = text;
  parent.appendChild(el);
}

export function computeSvgCalculusSummary(
  state: SvgSceneState,
  compiled: ReturnType<typeof compileSvgSceneItems>,
  transform: ViewTransform,
  width: number,
  height: number,
): ComputedCalculusSummary {
  const summary: ComputedCalculusSummary = {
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

  const bounds = getWorldBounds(transform, width, height);

  if (state.coordMode === "cartesian") {
    const fnMap = new Map(compiled.real.map((e) => [e.item.id, e]));
    for (const tg of state.tangents) {
      if (!tg.enabled) continue;
      const entry = fnMap.get(tg.functionId);
      if (!entry?.fn) continue;
      summary.tangents.set(tg.id, computeDerivative(entry.fn, tg.x));
    }
    for (const ig of state.integrals) {
      if (!ig.enabled) continue;
      const entry = fnMap.get(ig.functionId);
      if (!entry?.fn) continue;
      summary.integrals.set(
        ig.id,
        computeDefiniteIntegral(entry.fn, ig.a, ig.b),
      );
    }
    for (const ex of state.extrema) {
      if (!ex.enabled) continue;
      const entry = fnMap.get(ex.functionId);
      if (!entry?.fn) {
        summary.extrema.set(ex.id, []);
        continue;
      }
      summary.extrema.set(
        ex.id,
        findExtrema(entry.fn, bounds.xMin, bounds.xMax, 520, 40),
      );
    }
    for (const inf of state.inflections) {
      if (!inf.enabled) continue;
      const entry = fnMap.get(inf.functionId);
      if (!entry?.fn) {
        summary.inflections.set(inf.id, []);
        continue;
      }
      summary.inflections.set(
        inf.id,
        findInflections(entry.fn, bounds.xMin, bounds.xMax, 520, 40),
      );
    }
    for (const rt of state.roots) {
      if (!rt.enabled) continue;
      const entry = fnMap.get(rt.functionId);
      if (!entry?.fn) {
        summary.roots.set(rt.id, []);
        continue;
      }
      summary.roots.set(
        rt.id,
        findRoots(entry.fn, bounds.xMin, bounds.xMax, 520, 40),
      );
    }
    for (const ix of state.intersections) {
      if (!ix.enabled) continue;
      const entryA = fnMap.get(ix.functionIdA);
      const entryB = fnMap.get(ix.functionIdB);
      if (!entryA?.fn || !entryB?.fn) {
        summary.intersections.set(ix.id, []);
        continue;
      }
      summary.intersections.set(
        ix.id,
        findIntersections(
          entryA.fn,
          entryB.fn,
          bounds.xMin,
          bounds.xMax,
          520,
          40,
        ),
      );
    }
  } else {
    const fnMap = new Map(compiled.polar.map((e) => [e.item.id, e]));
    for (const tg of state.polarTangents) {
      if (!tg.enabled) continue;
      const entry = fnMap.get(tg.functionId);
      if (!entry?.fn) continue;
      summary.polarTangents.set(
        tg.id,
        computePolarDerivative(entry.fn, tg.theta, state.angleUnit),
      );
    }
    for (const ig of state.polarIntegrals) {
      if (!ig.enabled) continue;
      const entry = fnMap.get(ig.functionId);
      if (!entry?.fn) continue;
      summary.polarIntegrals.set(
        ig.id,
        computePolarSectorArea(entry.fn, ig.a, ig.b, state.angleUnit),
      );
    }
    for (const ex of state.polarExtrema) {
      if (!ex.enabled) continue;
      const entry = fnMap.get(ex.functionId);
      if (!entry?.fn) continue;
      const t0 = toRadians(entry.item.thetaMin, state.angleUnit);
      const t1 = toRadians(entry.item.thetaMax, state.angleUnit);
      summary.polarExtrema.set(
        ex.functionId,
        findPolarExtrema(entry.fn, t0, t1, state.angleUnit),
      );
    }
  }

  return summary;
}

interface ActiveDragHandle {
  kind:
    | "pan"
    | "zoomBox"
    | "tangent"
    | "polarTangent"
    | "integralA"
    | "integralB"
    | "polarIntegralA"
    | "polarIntegralB"
    | "bivariateInspect"
    | "bivariateIntegration"
    | "odeIC"
    | "vectorHandle";
  pointerId: number;
  startX: number;
  startY: number;
  startTransform: ViewTransform;
  itemId?: string;
  functionId?: string;
  integrationHandle?: BivariateIntegrationHandle;
  vectorPart?: "tip" | "origin";
  moved: boolean;
}

interface HandleTarget {
  kind: ActiveDragHandle["kind"];
  itemId: string;
  functionId: string;
  integrationHandle?: BivariateIntegrationHandle;
  sx: number;
  sy: number;
  radius: number;
}

interface EquilibriumTarget {
  itemId: string;
  eqIndex: number;
  sx: number;
  sy: number;
  radius: number;
}

export class Svg2dPlot {
  #container: HTMLDivElement;
  #svg: SVGSVGElement;
  #defs: SVGDefsElement;
  #clipRect: SVGRectElement;
  #negHatchLine: SVGLineElement;
  #negHatchBg: SVGRectElement;

  #gridGroup: SVGGElement;
  #axisGroup: SVGGElement;
  #integralGroup: SVGGElement;
  #contourGroup: SVGGElement;
  #quiverGroup: SVGGElement;
  #curveGroup: SVGGElement;
  #tangentGroup: SVGGElement;
  #criticalGroup: SVGGElement;
  #crosshairGroup: SVGGElement;
  #handleGroup: SVGGElement;
  #overlayGroup: SVGGElement;
  #axisScaleGroup: SVGGElement;

  #instanceId: number;
  #clipId: string;
  #negHatchId: string;

  #width = 800;
  #height = 600;
  #transform: ViewTransform = {
    scaleX: 52,
    scaleY: 52,
    offsetX: 400,
    offsetY: 300,
  };
  #hasInitializedTransform = false;

  #state: SvgSceneState | null = null;
  #compiled: ReturnType<typeof compileSvgSceneItems> | null = null;
  #callbacks: SvgPlotCallbacks = {};
  #palette: ThemePalette = LIGHT_THEME_PALETTE;

  #pointerScreen: { x: number; y: number } | null = null;
  #ctrlHeld = false;
  #lastSnap: SnapHit | null = null;
  #activeDrag: ActiveDragHandle | null = null;
  #rafPending: number | null = null;
  #contourQuality: ContourQuality = "high";
  #contourSettleTimer: ReturnType<typeof setTimeout> | null = null;
  #zoomRectEl: SVGPathElement | null = null;

  #eventListeners = new EventListenerStore();
  #extraCleanup: Array<() => void> = [];
  #resizeObserver: ResizeObserver | null = null;
  #themeObserver: MutationObserver | null = null;

  #handleTargets: HandleTarget[] = [];
  #eqTargets: EquilibriumTarget[] = [];
  #hoveredEquilibrium: { itemId: string; eqIndex: number } | null = null;
  #hoveredVectorHandle: Vector2DHandleHit | null = null;
  #hoveredNonlinearHit: NonlinearSolutionHit | null = null;
  #activeVectorHandle: Vector2DHandleHit | null = null;
  #discretePeriodicTargets: Array<{
    itemId: string;
    orbitId: string;
    orbit: PeriodicOrbitAnalysis;
    sx: number;
    sy: number;
    radius: number;
  }> = [];
  #hoveredPeriodicOrbit: { itemId: string; orbitId: string } | null = null;
  #criticalPointTargets: Array<{
    itemId: string;
    cpId: string;
    sx: number;
    sy: number;
  }> = [];

  constructor(container: HTMLDivElement, callbacks: SvgPlotCallbacks = {}) {
    this.#container = container;
    this.#callbacks = callbacks;
    this.#instanceId = nextSvgInstanceId++;
    this.#clipId = `svg-plot-${this.#instanceId}-clip`;
    this.#negHatchId = `svg-plot-${this.#instanceId}-hatch-neg`;
    this.#palette = detectIsDarkTheme()
      ? DARK_THEME_PALETTE
      : LIGHT_THEME_PALETTE;

    const rect = container.getBoundingClientRect();
    this.#width = Math.max(100, rect.width || 800);
    this.#height = Math.max(100, rect.height || 600);
    this.#transform = this.#createDefaultTransform(this.#width, this.#height);
    this.#hasInitializedTransform = rect.width > 0 && rect.height > 0;

    this.#svg = document.createElementNS(SVG_NS, "svg") as SVGSVGElement;
    setAttributes(this.#svg, {
      xmlns: SVG_NS,
      width: `${this.#width}`,
      height: `${this.#height}`,
      viewBox: `0 0 ${this.#width} ${this.#height}`,
      role: "img",
      "aria-label": "Interactive 2D mathematical SVG plot",
    });
    this.#svg.style.display = "block";
    this.#svg.style.width = "100%";
    this.#svg.style.height = "100%";
    this.#svg.style.touchAction = "none";
    this.#svg.style.userSelect = "none";
    container.appendChild(this.#svg);

    // Instance-scoped <defs>
    this.#defs = document.createElementNS(SVG_NS, "defs") as SVGDefsElement;
    this.#svg.appendChild(this.#defs);

    const clipPath = document.createElementNS(
      SVG_NS,
      "clipPath",
    ) as SVGClipPathElement;
    setAttributes(clipPath, { id: this.#clipId });
    this.#clipRect = document.createElementNS(SVG_NS, "rect") as SVGRectElement;
    setAttributes(this.#clipRect, {
      x: "0",
      y: "0",
      width: `${this.#width}`,
      height: `${this.#height}`,
    });
    clipPath.appendChild(this.#clipRect);
    this.#defs.appendChild(clipPath);

    const negPattern = document.createElementNS(
      SVG_NS,
      "pattern",
    ) as SVGPatternElement;
    setAttributes(negPattern, {
      id: this.#negHatchId,
      patternUnits: "userSpaceOnUse",
      width: "8",
      height: "8",
      patternTransform: "rotate(45)",
    });
    this.#negHatchBg = document.createElementNS(
      SVG_NS,
      "rect",
    ) as SVGRectElement;
    setAttributes(this.#negHatchBg, {
      width: "8",
      height: "8",
      fill: rgbaCss(this.#palette.negativeFill),
    });
    this.#negHatchLine = document.createElementNS(
      SVG_NS,
      "line",
    ) as SVGLineElement;
    setAttributes(this.#negHatchLine, {
      x1: "0",
      y1: "0",
      x2: "0",
      y2: "8",
      stroke: "rgba(220, 38, 38, 0.55)",
      "stroke-width": "1.6",
    });
    negPattern.appendChild(this.#negHatchBg);
    negPattern.appendChild(this.#negHatchLine);
    this.#defs.appendChild(negPattern);

    // Deterministic z-ordered layers
    this.#gridGroup = createCleanGroup(this.#svg, "svg-plot-grid");
    this.#axisGroup = createCleanGroup(this.#svg, "svg-plot-axes");

    const clippedRoot = createCleanGroup(this.#svg, "svg-plot-clipped");
    setAttributes(clippedRoot, { "clip-path": `url(#${this.#clipId})` });

    this.#integralGroup = createCleanGroup(clippedRoot, "svg-plot-integrals");
    this.#contourGroup = createCleanGroup(clippedRoot, "svg-plot-contours");
    this.#quiverGroup = createCleanGroup(clippedRoot, "svg-plot-quivers");
    this.#curveGroup = createCleanGroup(clippedRoot, "svg-plot-curves");
    this.#tangentGroup = createCleanGroup(clippedRoot, "svg-plot-tangents");
    this.#criticalGroup = createCleanGroup(clippedRoot, "svg-plot-critical");

    this.#crosshairGroup = createCleanGroup(this.#svg, "svg-plot-crosshair");
    this.#handleGroup = createCleanGroup(this.#svg, "svg-plot-handles");
    this.#overlayGroup = createCleanGroup(this.#svg, "svg-plot-overlay");
    this.#axisScaleGroup = createCleanGroup(this.#svg, "svg-plot-axis-scale");
    setAttributes(this.#axisScaleGroup, { "pointer-events": "none" });

    this.#attachEvents();
    this.#observeResize();
    this.#observeTheme();
  }

  #createDefaultTransform(w: number, h: number): ViewTransform {
    const scale = Math.max(36, Math.min(82, Math.min(w, h) / 11));
    return {
      scaleX: scale,
      scaleY: scale,
      offsetX: w * 0.5,
      offsetY: h * 0.5,
    };
  }

  public setCallbacks(callbacks: SvgPlotCallbacks) {
    this.#callbacks = callbacks;
  }

  public getTransform(): ViewTransform {
    return { ...this.#transform };
  }

  public getViewportSize(): { width: number; height: number } {
    return { width: this.#width, height: this.#height };
  }

  public setState(state: SvgSceneState) {
    this.#state = state;
    const nextScaling =
      state.coordMode === "cartesian" && isAnyAxisNonlinear2D(state.axisScaling)
        ? state.axisScaling
        : undefined;
    this.#transform = {
      ...this.#transform,
      axisScaling: nextScaling,
    };
    this.#compiled = compileSvgSceneItems(state);
    this.#resetContourSettle();
    this.#updateCursor();
    this.#scheduleRender();
  }

  public resetView() {
    this.#resetContourSettle();
    const base = this.#createDefaultTransform(this.#width, this.#height);
    const activeScaling =
      this.#state?.coordMode === "cartesian" &&
      isAnyAxisNonlinear2D(this.#state?.axisScaling)
        ? this.#state.axisScaling
        : undefined;
    if (activeScaling) {
      const defBounds = getWorldBounds(base, this.#width, this.#height);
      const safeXMin =
        activeScaling.x.mode === "log"
          ? Math.max(0.1, defBounds.xMin)
          : defBounds.xMin;
      const safeXMax =
        activeScaling.x.mode === "log"
          ? Math.max(100, defBounds.xMax)
          : defBounds.xMax;
      const safeYMin =
        activeScaling.y.mode === "log"
          ? Math.max(0.1, defBounds.yMin)
          : defBounds.yMin;
      const safeYMax =
        activeScaling.y.mode === "log"
          ? Math.max(100, defBounds.yMax)
          : defBounds.yMax;
      const dx0 = mathToDisplay(safeXMin, activeScaling.x);
      const dx1 = mathToDisplay(safeXMax, activeScaling.x);
      const dy0 = mathToDisplay(safeYMin, activeScaling.y);
      const dy1 = mathToDisplay(safeYMax, activeScaling.y);
      const spanX = Math.max(1e-6, dx1 - dx0);
      const spanY = Math.max(1e-6, dy1 - dy0);
      const sx = this.#width / spanX;
      const sy = this.#height / spanY;
      this.#transform = {
        scaleX: sx,
        scaleY: sy,
        offsetX: -dx0 * sx,
        offsetY: dy1 * sy,
        axisScaling: activeScaling,
      };
    } else {
      this.#transform = base;
    }
    this.#callbacks.onViewChange?.({ ...this.#transform });
    this.#scheduleRender();
  }

  public setTransform(transform: ViewTransform) {
    this.#resetContourSettle();
    const activeScaling =
      this.#state?.coordMode === "cartesian" &&
      isAnyAxisNonlinear2D(transform.axisScaling ?? this.#state?.axisScaling)
        ? (transform.axisScaling ?? this.#state?.axisScaling)
        : undefined;
    this.#transform = {
      ...transform,
      axisScaling: activeScaling,
    };
    this.#callbacks.onViewChange?.({ ...this.#transform });
    this.#scheduleRender();
  }

  public fitViewToPlots() {
    if (!this.#state || !this.#compiled) {
      this.resetView();
      return;
    }

    let xMin = Number.POSITIVE_INFINITY;
    let xMax = Number.NEGATIVE_INFINITY;
    let yMin = Number.POSITIVE_INFINITY;
    let yMax = Number.NEGATIVE_INFINITY;

    const expand = (wx: number, wy: number) => {
      if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
      if (Math.abs(wx) > 1e4 || Math.abs(wy) > 1e4) return;
      if (wx < xMin) xMin = wx;
      if (wx > xMax) xMax = wx;
      if (wy < yMin) yMin = wy;
      if (wy > yMax) yMax = wy;
    };

    if (this.#state.coordMode === "cartesian") {
      const sampleXMin = -8;
      const sampleXMax = 8;
      for (const entry of this.#compiled.real) {
        if (!entry.item.visible || !entry.fn) continue;
        for (let i = 0; i <= 160; i++) {
          const x = sampleXMin + ((sampleXMax - sampleXMin) * i) / 160;
          const y = entry.fn(x);
          if (Number.isFinite(y) && Math.abs(y) < 50) {
            expand(x, y);
          }
        }
      }
    } else {
      for (const entry of this.#compiled.polar) {
        if (!entry.item.visible || !entry.fn) continue;
        const t0 = toRadians(entry.item.thetaMin, this.#state.angleUnit);
        const t1 = toRadians(entry.item.thetaMax, this.#state.angleUnit);
        for (let i = 0; i <= 200; i++) {
          const th = t0 + ((t1 - t0) * i) / 200;
          const r = entry.fn(th);
          if (Number.isFinite(r) && Math.abs(r) < 50) {
            expand(r * Math.cos(th), r * Math.sin(th));
          }
        }
      }
    }

    for (const entry of this.#compiled.parametric) {
      if (!entry.item.visible || !entry.xFn || !entry.yFn) continue;
      const { tMin, tMax } = entry.item;
      for (let i = 0; i <= 160; i++) {
        const u = tMin + ((tMax - tMin) * i) / 160;
        expand(entry.xFn(u), entry.yFn(u));
      }
    }

    if (
      !Number.isFinite(xMin) ||
      !Number.isFinite(xMax) ||
      !Number.isFinite(yMin) ||
      !Number.isFinite(yMax)
    ) {
      this.resetView();
      return;
    }

    const scaling = this.#transform.axisScaling;
    const nonlinear = isAnyAxisNonlinear2D(scaling);
    this.#resetContourSettle();
    if (nonlinear && scaling) {
      const dx0 = mathToDisplay(
        scaling.x.mode === "log" ? Math.max(1e-6, xMin) : xMin,
        scaling.x,
      );
      const dx1 = mathToDisplay(
        scaling.x.mode === "log" ? Math.max(1e-5, xMax) : xMax,
        scaling.x,
      );
      const dy0 = mathToDisplay(
        scaling.y.mode === "log" ? Math.max(1e-6, yMin) : yMin,
        scaling.y,
      );
      const dy1 = mathToDisplay(
        scaling.y.mode === "log" ? Math.max(1e-5, yMax) : yMax,
        scaling.y,
      );
      if (
        Number.isFinite(dx0) &&
        Number.isFinite(dx1) &&
        Number.isFinite(dy0) &&
        Number.isFinite(dy1)
      ) {
        const spanDx = Math.max(1e-3, Math.abs(dx1 - dx0));
        const spanDy = Math.max(1e-3, Math.abs(dy1 - dy0));
        const sx = Math.max(4, Math.min(4000, this.#width / (spanDx * 1.28)));
        const sy = Math.max(4, Math.min(4000, this.#height / (spanDy * 1.36)));
        const cdx = (dx0 + dx1) * 0.5;
        const cdy = (dy0 + dy1) * 0.5;
        this.#transform = {
          scaleX: sx,
          scaleY: sy,
          offsetX: this.#width * 0.5 - cdx * sx,
          offsetY: this.#height * 0.5 + cdy * sy,
          axisScaling: scaling,
        };
        this.#callbacks.onViewChange?.({ ...this.#transform });
        this.#scheduleRender();
        return;
      }
    }

    const spanX = Math.max(2, xMax - xMin);
    const spanY = Math.max(2, yMax - yMin);
    const padX = spanX * 0.14;
    const padY = spanY * 0.18;
    const scaleX = this.#width / (spanX + padX * 2);
    const scaleY = this.#height / (spanY + padY * 2);
    const uniformScale = Math.max(8, Math.min(2000, Math.min(scaleX, scaleY)));
    const cx = (xMin + xMax) * 0.5;
    const cy = (yMin + yMax) * 0.5;

    this.#transform = {
      scaleX: uniformScale,
      scaleY: uniformScale,
      offsetX: this.#width * 0.5 - cx * uniformScale,
      offsetY: this.#height * 0.5 + cy * uniformScale,
      axisScaling: scaling,
    };
    this.#callbacks.onViewChange?.({ ...this.#transform });
    this.#scheduleRender();
  }

  public computeCalculusSummary(): ComputedCalculusSummary {
    if (!this.#state || !this.#compiled) {
      return {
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
    }
    return computeSvgCalculusSummary(
      this.#state,
      this.#compiled,
      this.#transform,
      this.#width,
      this.#height,
    );
  }

  public exportSvgString(): string {
    const w = Math.max(1, Math.round(this.#width));
    const h = Math.max(1, Math.round(this.#height));
    const clone = this.#svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", SVG_NS);
    clone.setAttribute("width", `${w}`);
    clone.setAttribute("height", `${h}`);
    clone.setAttribute("viewBox", `0 0 ${w} ${h}`);
    clone.removeAttribute("style");
    clone.style.display = "block";

    // Strip transient pointer crosshair, selection box & axis-scale indicator from static snapshot
    const transientSelectors = [
      ".svg-plot-crosshair",
      ".svg-plot-overlay",
      ".svg-plot-axis-scale",
    ];
    for (const sel of transientSelectors) {
      const el = clone.querySelector(sel);
      if (el) {
        while (el.firstChild) el.removeChild(el.firstChild);
      }
    }

    // Insert solid theme background rectangle directly after <defs>
    const bgRect = document.createElementNS(SVG_NS, "rect") as SVGRectElement;
    setAttributes(bgRect, {
      x: "0",
      y: "0",
      width: `${w}`,
      height: `${h}`,
      fill: rgbaToOpaqueCss(this.#palette.background),
    });
    const defs = clone.querySelector("defs");
    if (defs?.nextSibling) {
      clone.insertBefore(bgRect, defs.nextSibling);
    } else if (clone.firstChild) {
      clone.insertBefore(bgRect, clone.firstChild);
    } else {
      clone.appendChild(bgRect);
    }

    const serialized = new XMLSerializer().serializeToString(clone);
    return `<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`;
  }

  public async exportPlot(
    format: PlotExportFormat,
    filenameBase = "svg-plot",
  ): Promise<void> {
    const svgMarkup = this.exportSvgString();
    if (format === "svg") {
      const blob = new Blob([svgMarkup], {
        type: "image/svg+xml;charset=utf-8",
      });
      downloadBlob(blob, `${filenameBase}.svg`);
      return;
    }

    const bgCss = rgbaToOpaqueCss(this.#palette.background);
    const blob = await rasterizeSvgToBlob(
      svgMarkup,
      this.#width,
      this.#height,
      format,
      bgCss,
      2,
    );
    downloadBlob(blob, `${filenameBase}.${format}`);
  }

  public cleanup() {
    if (this.#rafPending !== null) {
      cancelAnimationFrame(this.#rafPending);
      this.#rafPending = null;
    }
    if (this.#contourSettleTimer !== null) {
      clearTimeout(this.#contourSettleTimer);
      this.#contourSettleTimer = null;
    }
    this.#eventListeners.cleanupEventListeners();
    for (const fn of this.#extraCleanup) fn();
    this.#extraCleanup = [];
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = null;
    this.#themeObserver?.disconnect();
    this.#themeObserver = null;
    this.#svg.parentNode?.removeChild(this.#svg);
  }

  #observeResize() {
    this.#resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w =
          entry.contentBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
        const h =
          entry.contentBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
        if (w <= 0 || h <= 0) continue;
        if (!this.#hasInitializedTransform) {
          this.#width = w;
          this.#height = h;
          this.#transform = this.#createDefaultTransform(w, h);
          this.#hasInitializedTransform = true;
        } else {
          const prevCenterDispX =
            (this.#width * 0.5 - this.#transform.offsetX) /
            this.#transform.scaleX;
          const prevCenterDispY =
            (this.#transform.offsetY - this.#height * 0.5) /
            this.#transform.scaleY;
          this.#width = w;
          this.#height = h;
          this.#transform = {
            ...this.#transform,
            offsetX: w * 0.5 - prevCenterDispX * this.#transform.scaleX,
            offsetY: h * 0.5 + prevCenterDispY * this.#transform.scaleY,
          };
        }
        setAttributes(this.#svg, {
          width: `${this.#width}`,
          height: `${this.#height}`,
          viewBox: `0 0 ${this.#width} ${this.#height}`,
        });
        setAttributes(this.#clipRect, {
          width: `${this.#width}`,
          height: `${this.#height}`,
        });
        this.#callbacks.onViewChange?.({ ...this.#transform });
        this.#scheduleRender();
      }
    });
    this.#resizeObserver.observe(this.#container);
  }

  #observeTheme() {
    const syncTheme = () => {
      const next = detectIsDarkTheme()
        ? DARK_THEME_PALETTE
        : LIGHT_THEME_PALETTE;
      if (next !== this.#palette) {
        this.#palette = next;
        setAttributes(this.#negHatchBg, {
          fill: rgbaCss(this.#palette.negativeFill),
        });
        setAttributes(this.#negHatchLine, {
          stroke: detectIsDarkTheme()
            ? "rgba(252, 165, 165, 0.55)"
            : "rgba(220, 38, 38, 0.5)",
        });
        this.#scheduleRender();
      }
    };
    this.#themeObserver = new MutationObserver(syncTheme);
    this.#themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    if (document.body) {
      this.#themeObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }
  }

  #getAxisLayout2D(): AxisLayout {
    return this.#state?.coordMode === "polar"
      ? "cross"
      : (this.#state?.axisLayout ?? "cross");
  }

  #updateCursor() {
    if (this.#activeDrag) {
      if (this.#activeDrag.kind === "pan") this.#svg.style.cursor = "grabbing";
      else if (this.#activeDrag.kind === "zoomBox")
        this.#svg.style.cursor = "crosshair";
      else this.#svg.style.cursor = "ew-resize";
      return;
    }
    if (this.#ctrlHeld && this.#pointerScreen && this.#state) {
      const axis = detectNearestAxis2D(
        this.#pointerScreen,
        this.#transform,
        this.#width,
        this.#height,
        this.#getAxisLayout2D(),
      );
      this.#svg.style.cursor = axis === "x" ? "ew-resize" : "ns-resize";
      return;
    }
    const mode = this.#state?.mode ?? "pan";
    if (mode === "pan") this.#svg.style.cursor = "grab";
    else if (
      mode === "tangent" ||
      mode === "integral" ||
      mode === "extremum" ||
      mode === "root" ||
      mode === "intersect" ||
      mode === "inspect" ||
      mode === "ic"
    ) {
      this.#svg.style.cursor = "crosshair";
    }
  }

  #hitTestHandle(sx: number, sy: number): HandleTarget | null {
    let best: HandleTarget | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const h of this.#handleTargets) {
      const d = Math.hypot(sx - h.sx, sy - h.sy);
      if (d <= h.radius && d < bestD) {
        best = h;
        bestD = d;
      }
    }
    return best;
  }

  #findNearestSnap(
    sx: number,
    sy: number,
    thresholdPx: number,
  ): SnapHit | null {
    if (!this.#state || !this.#compiled || thresholdPx <= 0) return null;
    let hit: SnapHit | null = null;

    if (this.#state.coordMode === "cartesian") {
      const candidates: Array<{
        id: string;
        evaluator: ScalarEvaluator;
        color: string;
        visible: boolean;
        label?: string;
      }> = [];
      for (const e of this.#compiled.real) {
        if (e.item.visible && e.fn) {
          candidates.push({
            id: e.item.id,
            evaluator: e.fn,
            color: e.item.color,
            visible: true,
          });
        }
        for (const opEntry of e.operators) {
          if (
            opEntry.op.visible &&
            opEntry.compiled.ok &&
            opEntry.compiled.evaluator
          ) {
            candidates.push({
              id: `${e.item.id}:${opEntry.op.id}`,
              evaluator: opEntry.compiled.evaluator,
              color: opEntry.op.color,
              visible: true,
              label: opEntry.compiled.shortLabel,
            });
          }
        }
      }
      hit = findClosestSnapPoint(
        candidates,
        sx,
        sy,
        this.#transform,
        thresholdPx,
      );
    } else {
      const candidates = this.#compiled.polar
        .filter((e) => e.item.visible && e.fn)
        .map((e) => ({
          id: e.item.id,
          color: e.item.color,
          thetaMinRad: toRadians(e.item.thetaMin, this.#state!.angleUnit),
          thetaMaxRad: toRadians(e.item.thetaMax, this.#state!.angleUnit),
          fn: e.fn!,
        }));
      hit = findClosestPolarSnapPoint(
        candidates,
        sx,
        sy,
        this.#state.angleUnit,
        this.#transform,
        thresholdPx,
      );
    }

    const pHit = findClosestParametricSnap(
      this.#compiled.parametric,
      sx,
      sy,
      this.#transform,
      thresholdPx,
    );
    if (pHit && (!hit || pHit.distancePx < hit.distancePx)) {
      hit = pHit;
    }
    return hit;
  }

  #attachEvents() {
    const onPointerDown = (event: PointerEvent) => {
      if (!this.#state || !this.#compiled) return;
      const pos = mousePosition(this.#svg, event);
      if (!pos) return;
      this.#pointerScreen = { x: pos.x, y: pos.y };
      this.#ctrlHeld = event.ctrlKey;

      // While Ctrl is held, reserve interaction strictly for axis scaling
      if (event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        this.#updateCursor();
        this.#renderAxisScaleIndicator();
        return;
      }

      // Middle mouse always pans
      if (event.button === 1) {
        event.preventDefault();
        this.#svg.setPointerCapture(event.pointerId);
        this.#activeDrag = {
          kind: "pan",
          pointerId: event.pointerId,
          startX: pos.x,
          startY: pos.y,
          startTransform: { ...this.#transform },
          moved: false,
        };
        this.#updateCursor();
        return;
      }

      if (event.button !== 0) return;

      // Shift + drag = box zoom
      if (event.shiftKey) {
        event.preventDefault();
        this.#svg.setPointerCapture(event.pointerId);
        this.#activeDrag = {
          kind: "zoomBox",
          pointerId: event.pointerId,
          startX: pos.x,
          startY: pos.y,
          startTransform: { ...this.#transform },
          moved: false,
        };
        const zoomPath = document.createElementNS(
          SVG_NS,
          "path",
        ) as SVGPathElement;
        setAttributes(zoomPath, {
          fill: "rgb(var(--color-secondary) / 0.12)",
          stroke: "rgb(var(--color-secondary) / 0.7)",
          "stroke-width": "1",
          "stroke-dasharray": "4 3",
          d: "",
        });
        this.#overlayGroup.appendChild(zoomPath);
        this.#zoomRectEl = zoomPath;
        this.#updateCursor();
        return;
      }

      // Check draggable handles first in any mode
      const handle = this.#hitTestHandle(pos.x, pos.y);
      if (handle) {
        if (handle.kind === "bivariateInspect") {
          this.#callbacks.onSelectInspectionPoint?.({
            functionId: handle.functionId,
            pointId: handle.itemId,
          });
        } else if (
          handle.kind === "bivariateIntegration" &&
          handle.integrationHandle
        ) {
          this.#callbacks.onSelectIntegrationHandle?.(handle.integrationHandle);
        } else if (handle.kind === "odeIC") {
          this.#callbacks.onSelectOdeIC?.({
            itemId: handle.functionId,
            icId: handle.itemId,
          });
        }
        event.preventDefault();
        this.#svg.setPointerCapture(event.pointerId);
        this.#activeDrag = {
          kind: handle.kind,
          pointerId: event.pointerId,
          startX: pos.x,
          startY: pos.y,
          startTransform: { ...this.#transform },
          itemId: handle.itemId,
          functionId: handle.functionId,
          integrationHandle: handle.integrationHandle,
          moved: false,
        };
        this.#updateCursor();
        return;
      }

      // Direct 2D vector tip/origin handle drag in Cartesian mode (works in pan/any mode)
      if (
        this.#state.coordMode === "cartesian" &&
        this.#state.vectors &&
        this.#state.vectors.length > 0
      ) {
        const vHit = hitTestVectorHandle(
          pos.x,
          pos.y,
          this.#state.vectors,
          this.#transform,
        );
        if (vHit) {
          event.preventDefault();
          this.#svg.setPointerCapture(event.pointerId);
          this.#activeVectorHandle = vHit;
          this.#activeDrag = {
            kind: "vectorHandle",
            pointerId: event.pointerId,
            startX: pos.x,
            startY: pos.y,
            startTransform: { ...this.#transform },
            itemId: vHit.vectorId,
            vectorPart: vHit.part,
            moved: false,
          };
          this.#scheduleRender();
          this.#updateCursor();
          return;
        }
      }

      if (
        this.#state.coordMode === "cartesian" &&
        this.#state.nonlinearSystems &&
        this.#state.nonlinearSystems.length > 0 &&
        this.#state.nonlinearResults
      ) {
        const nlHit = hitTestNonlinearSolution(
          pos.x,
          pos.y,
          this.#state.nonlinearSystems,
          this.#state.nonlinearResults,
          this.#transform,
        );
        if (nlHit) {
          event.preventDefault();
          this.#callbacks.onTogglePinNonlinearSolution?.(
            nlHit.systemId,
            nlHit.solutionId,
          );
          return;
        }
      }

      // Equilibrium selection click check
      const eqHit = this.#eqTargets.find(
        (t) => Math.hypot(pos.x - t.sx, pos.y - t.sy) <= t.radius,
      );
      if (eqHit) {
        this.#callbacks.onSelectEquilibrium?.({
          itemId: eqHit.itemId,
          eqIndex: eqHit.eqIndex,
        });
        event.preventDefault();
        return;
      }

      const poHit = this.#discretePeriodicTargets.find(
        (t) => Math.hypot(pos.x - t.sx, pos.y - t.sy) <= t.radius,
      );
      if (poHit) {
        this.#callbacks.onSelectPeriodicOrbit?.({
          itemId: poHit.itemId,
          orbitId: poHit.orbitId,
        });
        event.preventDefault();
        return;
      }

      if (this.#state.mode === "pan") {
        event.preventDefault();
        this.#svg.setPointerCapture(event.pointerId);
        this.#activeDrag = {
          kind: "pan",
          pointerId: event.pointerId,
          startX: pos.x,
          startY: pos.y,
          startTransform: { ...this.#transform },
          moved: false,
        };
        this.#updateCursor();
        return;
      }

      // Interactive calculus tool placement
      const snapRadius = Math.max(28, this.#state.snapping.thresholdPx * 1.4);
      const hit = this.#findNearestSnap(pos.x, pos.y, snapRadius);
      const world = screenToWorld(pos.x, pos.y, this.#transform);

      if (this.#state.mode === "tangent") {
        const isPolar = this.#state.coordMode === "polar";
        if (isPolar) {
          const validIds = new Set(
            this.#compiled.polar
              .filter((e) => e.item.visible && e.fn)
              .map((e) => e.item.id),
          );
          const targetId =
            hit && validIds.has(hit.functionId)
              ? hit.functionId
              : Array.from(validIds)[0];
          if (!targetId) return;
          const polarPt =
            hit && hit.theta !== undefined
              ? hit.theta
              : cartesianToPolar(world.x, world.y, this.#state.angleUnit).theta;
          this.#callbacks.onAddOrSelectTangent?.(targetId, polarPt);
        } else {
          const validIds = new Set(
            this.#compiled.real
              .filter((e) => e.item.visible && e.fn)
              .map((e) => e.item.id),
          );
          const targetId =
            hit && validIds.has(hit.functionId)
              ? hit.functionId
              : Array.from(validIds)[0];
          if (!targetId) return;
          const tx = hit && validIds.has(hit.functionId) ? hit.x : world.x;
          this.#callbacks.onAddOrSelectTangent?.(targetId, tx);
        }
        return;
      }

      if (this.#state.mode === "integral") {
        const isPolar = this.#state.coordMode === "polar";
        if (isPolar) {
          const validIds = new Set(
            this.#compiled.polar
              .filter((e) => e.item.visible && e.fn)
              .map((e) => e.item.id),
          );
          const targetId =
            hit && validIds.has(hit.functionId)
              ? hit.functionId
              : Array.from(validIds)[0];
          if (!targetId) return;
          const startTheta =
            hit && hit.theta !== undefined
              ? hit.theta
              : cartesianToPolar(world.x, world.y, this.#state.angleUnit).theta;
          const defaultSpan =
            this.#state.angleUnit === "deg" ? 60 : Math.PI / 3;
          this.#callbacks.onAddOrUpdateIntegral?.(
            targetId,
            startTheta,
            startTheta + defaultSpan,
          );
        } else {
          const validIds = new Set(
            this.#compiled.real
              .filter((e) => e.item.visible && e.fn)
              .map((e) => e.item.id),
          );
          const targetId =
            hit && validIds.has(hit.functionId)
              ? hit.functionId
              : Array.from(validIds)[0];
          if (!targetId) return;
          const startX = hit && validIds.has(hit.functionId) ? hit.x : world.x;
          const scaling = this.#transform.axisScaling;
          const startSx = worldToScreen(startX, 0, this.#transform).x;
          const endX =
            scaling && isAnyAxisNonlinear2D(scaling)
              ? displayToMath(
                  (startSx + 136 - this.#transform.offsetX) /
                    this.#transform.scaleX,
                  scaling.x,
                )
              : startX +
                Math.max(0.5, niceGridUnit(68 / this.#transform.scaleX)) * 2;
          const safeEndX =
            Number.isFinite(endX) && endX > startX ? endX : startX + 1;
          this.#callbacks.onAddOrUpdateIntegral?.(targetId, startX, safeEndX);
        }
        return;
      }

      if (this.#state.mode === "extremum") {
        const isPolar = this.#state.coordMode === "polar";
        const validIds = new Set(
          (isPolar ? this.#compiled.polar : this.#compiled.real)
            .filter((e) => e.item.visible && e.fn)
            .map((e) => e.item.id),
        );
        const targetId =
          hit && validIds.has(hit.functionId)
            ? hit.functionId
            : Array.from(validIds)[0];
        if (!targetId) return;
        this.#callbacks.onToggleExtremum?.(targetId);
        return;
      }

      if (
        this.#state.mode === "root" &&
        this.#state.coordMode === "cartesian"
      ) {
        const validIds = new Set(
          this.#compiled.real
            .filter((e) => e.item.visible && e.fn)
            .map((e) => e.item.id),
        );
        const targetId =
          hit && validIds.has(hit.functionId)
            ? hit.functionId
            : Array.from(validIds)[0];
        if (!targetId) return;
        this.#callbacks.onToggleRoot?.(targetId);
        return;
      }

      if (
        this.#state.mode === "intersect" &&
        this.#state.coordMode === "cartesian"
      ) {
        const validIds = new Set(
          this.#compiled.real
            .filter((e) => e.item.visible && e.fn)
            .map((e) => e.item.id),
        );
        if (!hit || !validIds.has(hit.functionId)) return;
        this.#callbacks.onPickIntersection?.(hit.functionId);
        return;
      }

      if (this.#state.mode === "inspect") {
        const sel = this.#state.selectedInspectionPoint;
        const visibleContours = this.#compiled.contours.filter(
          (e) => e.item.visible && e.fn,
        );
        const visibleQuivers = this.#compiled.quivers.filter(
          (e) => e.item.visible && e.pFn && e.qFn,
        );
        const targetId =
          (sel &&
            (visibleContours.find((e) => e.item.id === sel.functionId)?.item
              .id ??
              visibleQuivers.find((e) => e.item.id === sel.functionId)?.item
                .id)) ??
          visibleContours[0]?.item.id ??
          visibleQuivers[0]?.item.id ??
          null;
        if (!targetId) return;
        const nx = Number(world.x.toFixed(3));
        const ny = Number(world.y.toFixed(3));
        if (event.shiftKey && sel && sel.functionId === targetId) {
          this.#callbacks.onUpdateInspectionPoint?.(
            targetId,
            sel.pointId,
            nx,
            ny,
          );
          return;
        }
        this.#callbacks.onAddInspectionPoint?.(targetId, nx, ny);
        return;
      }

      if (this.#state.mode === "ic") {
        if (this.#state.coordMode !== "cartesian") return;
        const sel = this.#state.selectedOdeIC;
        const visibleOdes = this.#compiled.scalarOdes.filter(
          (e) => e.item.visible && e.fn,
        );
        const visibleHigherOdes = this.#compiled.higherOrderOdes.filter(
          (e) => e.item.visible && e.parsed.ok,
        );
        const visibleDynQuivers = this.#compiled.quivers.filter(
          (e) =>
            e.item.visible &&
            e.pFn &&
            e.qFn &&
            Boolean(e.item.dynamicalSystem?.enabled),
        );
        const visibleMaps = this.#compiled.discreteMaps.filter(
          (e) => e.item.visible && e.xFn && e.yFn,
        );
        const targetId =
          (sel &&
            (visibleOdes.find((e) => e.item.id === sel.itemId)?.item.id ??
              visibleHigherOdes.find((e) => e.item.id === sel.itemId)?.item
                .id ??
              visibleDynQuivers.find((e) => e.item.id === sel.itemId)?.item
                .id ??
              visibleMaps.find((e) => e.item.id === sel.itemId)?.item.id)) ??
          visibleOdes[0]?.item.id ??
          visibleHigherOdes[0]?.item.id ??
          visibleDynQuivers[0]?.item.id ??
          visibleMaps[0]?.item.id ??
          null;
        if (!targetId) return;
        const nx = Number(world.x.toFixed(3));
        const ny = Number(world.y.toFixed(3));
        if (event.shiftKey && sel && sel.itemId === targetId) {
          this.#callbacks.onUpdateOdeIC?.(targetId, sel.icId, nx, ny);
          return;
        }
        this.#callbacks.onAddOdeIC?.(targetId, nx, ny);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!this.#state) return;
      const pos = mousePosition(this.#svg, event);
      if (!pos) return;
      this.#pointerScreen = { x: pos.x, y: pos.y };
      if (this.#ctrlHeld !== event.ctrlKey) {
        this.#ctrlHeld = event.ctrlKey;
      }

      if (this.#activeDrag && this.#activeDrag.pointerId === event.pointerId) {
        const dx = pos.x - this.#activeDrag.startX;
        const dy = pos.y - this.#activeDrag.startY;
        if (Math.hypot(dx, dy) > 2) this.#activeDrag.moved = true;

        if (this.#activeDrag.kind === "pan") {
          this.#transform = {
            ...this.#activeDrag.startTransform,
            offsetX: this.#activeDrag.startTransform.offsetX + dx,
            offsetY: this.#activeDrag.startTransform.offsetY + dy,
          };
          if (this.#compiled?.contours.some((c) => c.item.visible)) {
            this.#contourQuality = "interactive";
            this.#scheduleContourSettle();
          }
          this.#scheduleRender();
          return;
        }

        if (this.#activeDrag.kind === "zoomBox" && this.#zoomRectEl) {
          const x0 = Math.min(this.#activeDrag.startX, pos.x);
          const y0 = Math.min(this.#activeDrag.startY, pos.y);
          const x1 = Math.max(this.#activeDrag.startX, pos.x);
          const y1 = Math.max(this.#activeDrag.startY, pos.y);
          this.#zoomRectEl.setAttribute(
            "d",
            `M${x0},${y0}L${x1},${y0}L${x1},${y1}L${x0},${y1}Z`,
          );
          return;
        }

        const world = screenToWorld(pos.x, pos.y, this.#transform);
        if (this.#activeDrag.kind === "tangent" && this.#activeDrag.itemId) {
          this.#callbacks.onUpdateTangent?.(this.#activeDrag.itemId, world.x);
          return;
        }
        if (
          this.#activeDrag.kind === "polarTangent" &&
          this.#activeDrag.itemId
        ) {
          const p = cartesianToPolar(world.x, world.y, this.#state.angleUnit);
          this.#callbacks.onUpdateTangent?.(this.#activeDrag.itemId, p.theta);
          return;
        }
        if (
          (this.#activeDrag.kind === "integralA" ||
            this.#activeDrag.kind === "integralB") &&
          this.#activeDrag.itemId &&
          this.#activeDrag.functionId
        ) {
          const ig = this.#state.integrals.find(
            (it) => it.id === this.#activeDrag!.itemId,
          );
          if (ig) {
            const nextA =
              this.#activeDrag.kind === "integralA" ? world.x : ig.a;
            const nextB =
              this.#activeDrag.kind === "integralB" ? world.x : ig.b;
            this.#callbacks.onAddOrUpdateIntegral?.(
              ig.functionId,
              nextA,
              nextB,
              ig.id,
            );
          }
          return;
        }
        if (
          (this.#activeDrag.kind === "polarIntegralA" ||
            this.#activeDrag.kind === "polarIntegralB") &&
          this.#activeDrag.itemId &&
          this.#activeDrag.functionId
        ) {
          const ig = this.#state.polarIntegrals.find(
            (it) => it.id === this.#activeDrag!.itemId,
          );
          if (ig) {
            const p = cartesianToPolar(world.x, world.y, this.#state.angleUnit);
            const nextA =
              this.#activeDrag.kind === "polarIntegralA" ? p.theta : ig.a;
            const nextB =
              this.#activeDrag.kind === "polarIntegralB" ? p.theta : ig.b;
            this.#callbacks.onAddOrUpdateIntegral?.(
              ig.functionId,
              nextA,
              nextB,
              ig.id,
            );
          }
          return;
        }
        if (
          this.#activeDrag.kind === "bivariateInspect" &&
          this.#activeDrag.itemId &&
          this.#activeDrag.functionId
        ) {
          this.#callbacks.onUpdateInspectionPoint?.(
            this.#activeDrag.functionId,
            this.#activeDrag.itemId,
            Number(world.x.toFixed(4)),
            Number(world.y.toFixed(4)),
          );
          return;
        }
        if (
          this.#activeDrag.kind === "bivariateIntegration" &&
          this.#activeDrag.integrationHandle
        ) {
          this.#callbacks.onDragIntegrationHandle?.(
            this.#activeDrag.integrationHandle,
            world.x,
            world.y,
          );
          return;
        }
        if (
          this.#activeDrag.kind === "odeIC" &&
          this.#activeDrag.itemId &&
          this.#activeDrag.functionId
        ) {
          this.#callbacks.onUpdateOdeIC?.(
            this.#activeDrag.functionId,
            this.#activeDrag.itemId,
            Number(world.x.toFixed(4)),
            Number(world.y.toFixed(4)),
          );
          return;
        }
        if (
          this.#activeDrag.kind === "vectorHandle" &&
          this.#activeDrag.itemId &&
          this.#activeDrag.vectorPart
        ) {
          const vec = this.#state.vectors?.find(
            (v) => v.id === this.#activeDrag?.itemId,
          );
          if (vec) {
            if (this.#activeDrag.vectorPart === "origin") {
              this.#callbacks.onUpdateVector?.(vec.id, {
                originX: Number(world.x.toFixed(4)),
                originY: Number(world.y.toFixed(4)),
              });
            } else {
              this.#callbacks.onUpdateVector?.(vec.id, {
                vx: Number((world.x - vec.originX).toFixed(4)),
                vy: Number((world.y - vec.originY).toFixed(4)),
              });
            }
          }
          return;
        }
      }

      // Hover cursor feedback over draggable handles, equilibrium points, and scalar critical points
      if (!this.#activeDrag) {
        if (this.#ctrlHeld) {
          if (this.#state.hoveredCriticalPoint2d) {
            this.#callbacks.onHoverCriticalPoint?.(null);
          }
          this.#updateCursor();
        } else {
          const handle = this.#hitTestHandle(pos.x, pos.y);
          if (
            this.#state.coordMode === "cartesian" &&
            this.#state.vectors &&
            this.#state.vectors.length > 0 &&
            !handle
          ) {
            const vHit = hitTestVectorHandle(
              pos.x,
              pos.y,
              this.#state.vectors,
              this.#transform,
            );
            const prevV = this.#hoveredVectorHandle;
            if (
              (prevV?.vectorId ?? null) !== (vHit?.vectorId ?? null) ||
              (prevV?.part ?? null) !== (vHit?.part ?? null)
            ) {
              this.#hoveredVectorHandle = vHit;
              this.#scheduleRender();
            }
          } else if (this.#hoveredVectorHandle !== null) {
            this.#hoveredVectorHandle = null;
            this.#scheduleRender();
          }

          if (
            this.#state.coordMode === "cartesian" &&
            this.#state.nonlinearSystems &&
            this.#state.nonlinearSystems.length > 0 &&
            this.#state.nonlinearResults &&
            !handle
          ) {
            const nlHit = hitTestNonlinearSolution(
              pos.x,
              pos.y,
              this.#state.nonlinearSystems,
              this.#state.nonlinearResults,
              this.#transform,
            );
            const prevNl = this.#hoveredNonlinearHit;
            const changed =
              (prevNl?.systemId ?? null) !== (nlHit?.systemId ?? null) ||
              (prevNl?.solutionId ?? null) !== (nlHit?.solutionId ?? null) ||
              Math.abs((prevNl?.screenX ?? 0) - (nlHit?.screenX ?? 0)) > 0.5 ||
              Math.abs((prevNl?.screenY ?? 0) - (nlHit?.screenY ?? 0)) > 0.5;
            if (changed) {
              this.#hoveredNonlinearHit = nlHit;
              this.#callbacks.onHoverNonlinearSolution?.(nlHit);
              this.#scheduleRender();
            }
          } else if (this.#hoveredNonlinearHit !== null) {
            this.#hoveredNonlinearHit = null;
            this.#callbacks.onHoverNonlinearSolution?.(null);
            this.#scheduleRender();
          }
          const eqHit = !handle
            ? (this.#eqTargets.find(
                (t) => Math.hypot(pos.x - t.sx, pos.y - t.sy) <= t.radius,
              ) ?? null)
            : null;
          const poHit =
            !handle && !eqHit
              ? (this.#discretePeriodicTargets.find(
                  (t) => Math.hypot(pos.x - t.sx, pos.y - t.sy) <= t.radius,
                ) ?? null)
              : null;
          let cpHit: { itemId: string; cpId: string } | null = null;
          if (
            !handle &&
            !eqHit &&
            !poHit &&
            this.#criticalPointTargets.length > 0
          ) {
            let bestDist = 14;
            for (const t of this.#criticalPointTargets) {
              const d = Math.hypot(pos.x - t.sx, pos.y - t.sy);
              if (d < bestDist) {
                bestDist = d;
                cpHit = { itemId: t.itemId, cpId: t.cpId };
              }
            }
          }
          const prevCp = this.#state.hoveredCriticalPoint2d ?? null;
          if (
            (prevCp?.itemId ?? null) !== (cpHit?.itemId ?? null) ||
            (prevCp?.cpId ?? null) !== (cpHit?.cpId ?? null)
          ) {
            this.#callbacks.onHoverCriticalPoint?.(cpHit);
          }
          const prevEq = this.#hoveredEquilibrium;
          const changedEq =
            (prevEq?.itemId ?? null) !== (eqHit?.itemId ?? null) ||
            (prevEq?.eqIndex ?? -1) !== (eqHit?.eqIndex ?? -1);
          const prevPo = this.#hoveredPeriodicOrbit;
          const changedPo =
            (prevPo?.itemId ?? null) !== (poHit?.itemId ?? null) ||
            (prevPo?.orbitId ?? null) !== (poHit?.orbitId ?? null);
          if (changedEq || changedPo) {
            this.#hoveredEquilibrium = eqHit
              ? { itemId: eqHit.itemId, eqIndex: eqHit.eqIndex }
              : null;
            this.#hoveredPeriodicOrbit = poHit
              ? { itemId: poHit.itemId, orbitId: poHit.orbitId }
              : null;
            this.#scheduleRender();
          }
          if (handle) {
            this.#svg.style.cursor =
              handle.kind === "bivariateInspect" ||
              handle.kind === "bivariateIntegration" ||
              handle.kind === "odeIC"
                ? "move"
                : "ew-resize";
          } else if (eqHit || poHit || cpHit) {
            this.#svg.style.cursor = "pointer";
          } else {
            this.#updateCursor();
          }
        }
      }

      this.#renderCrosshair();
      this.#renderAxisScaleIndicator();
    };

    const endDrag = (event: PointerEvent) => {
      if (!this.#activeDrag || this.#activeDrag.pointerId !== event.pointerId) {
        return;
      }
      const drag = this.#activeDrag;
      this.#activeDrag = null;
      if (this.#activeVectorHandle !== null) {
        this.#activeVectorHandle = null;
        this.#scheduleRender();
      }
      if (this.#svg.hasPointerCapture(event.pointerId)) {
        this.#svg.releasePointerCapture(event.pointerId);
      }
      if (drag.kind === "zoomBox") {
        const pos = mousePosition(this.#svg, event);
        this.#zoomRectEl?.remove();
        this.#zoomRectEl = null;
        if (
          pos &&
          Math.abs(pos.x - drag.startX) > 12 &&
          Math.abs(pos.y - drag.startY) > 12
        ) {
          const sx0 = Math.min(drag.startX, pos.x);
          const sx1 = Math.max(drag.startX, pos.x);
          const sy0 = Math.min(drag.startY, pos.y);
          const sy1 = Math.max(drag.startY, pos.y);
          const d0x = (sx0 - this.#transform.offsetX) / this.#transform.scaleX;
          const d1x = (sx1 - this.#transform.offsetX) / this.#transform.scaleX;
          const d0y = (this.#transform.offsetY - sy0) / this.#transform.scaleY;
          const d1y = (this.#transform.offsetY - sy1) / this.#transform.scaleY;
          const spanX = Math.max(1e-6, d1x - d0x);
          const spanY = Math.max(1e-6, d0y - d1y);
          this.#resetContourSettle();
          this.#transform = {
            scaleX: Math.min(1e6, Math.max(2, this.#width / spanX)),
            scaleY: Math.min(1e6, Math.max(2, this.#height / spanY)),
            offsetX: -d0x * (this.#width / spanX),
            offsetY: d0y * (this.#height / spanY),
            axisScaling: this.#transform.axisScaling,
          };
          this.#callbacks.onViewChange?.({ ...this.#transform });
          this.#scheduleRender();
        }
      } else if (drag.kind === "pan" && drag.moved) {
        this.#callbacks.onViewChange?.({ ...this.#transform });
      }
      this.#updateCursor();
    };

    const onPointerLeave = () => {
      if (this.#activeDrag) return;
      this.#pointerScreen = null;
      this.#lastSnap = null;
      if (this.#state?.hoveredCriticalPoint2d) {
        this.#callbacks.onHoverCriticalPoint?.(null);
      }
      clearGroup(this.#crosshairGroup);
      clearGroup(this.#axisScaleGroup);
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const pos = mousePosition(this.#svg, event);
      if (!pos) return;
      this.#pointerScreen = { x: pos.x, y: pos.y };

      if (event.ctrlKey) {
        this.#ctrlHeld = true;
        const axis = detectNearestAxis2D(
          pos,
          this.#transform,
          this.#width,
          this.#height,
          this.#getAxisLayout2D(),
        );
        const factor = Math.exp(-event.deltaY * 0.0014);
        this.#transform = scaleTransformAxisAtPoint(
          this.#transform,
          axis,
          pos.x,
          pos.y,
          factor,
        );
        if (this.#compiled?.contours.some((c) => c.item.visible)) {
          this.#contourQuality = "interactive";
          this.#scheduleContourSettle();
        }
        this.#updateCursor();
        this.#renderAxisScaleIndicator();
        this.#callbacks.onViewChange?.({ ...this.#transform });
        this.#scheduleRender();
        return;
      }

      const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
      this.#transform = zoomAtPoint(this.#transform, pos.x, pos.y, factor);
      if (this.#compiled?.contours.some((c) => c.item.visible)) {
        this.#contourQuality = "interactive";
        this.#scheduleContourSettle();
      }
      this.#callbacks.onViewChange?.({ ...this.#transform });
      this.#scheduleRender();
    };

    const syncCtrlKey = (event: KeyboardEvent) => {
      if (event.repeat && this.#ctrlHeld === event.ctrlKey) return;
      if (this.#ctrlHeld === event.ctrlKey) return;
      this.#ctrlHeld = event.ctrlKey;
      this.#updateCursor();
      this.#renderCrosshair();
      this.#renderAxisScaleIndicator();
    };

    const onWindowBlur = () => {
      if (!this.#ctrlHeld) return;
      this.#ctrlHeld = false;
      this.#updateCursor();
      this.#renderCrosshair();
      this.#renderAxisScaleIndicator();
    };

    this.#eventListeners.storeEventListener(
      "pointerdown",
      this.#svg,
      onPointerDown,
    );
    this.#eventListeners.storeEventListener(
      "pointermove",
      this.#svg,
      onPointerMove,
    );
    this.#eventListeners.storeEventListener("pointerup", this.#svg, endDrag);
    this.#eventListeners.storeEventListener(
      "pointercancel",
      this.#svg,
      endDrag,
    );
    this.#eventListeners.storeEventListener(
      "pointerleave",
      this.#svg,
      onPointerLeave,
    );

    // Non-passive native wheel listener guarantees preventDefault() blocks browser zoom on Ctrl+Scroll
    this.#svg.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", syncCtrlKey);
    window.addEventListener("keyup", syncCtrlKey);
    window.addEventListener("blur", onWindowBlur);
    this.#extraCleanup.push(() => {
      this.#svg.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", syncCtrlKey);
      window.removeEventListener("keyup", syncCtrlKey);
      window.removeEventListener("blur", onWindowBlur);
    });
  }

  #resetContourSettle() {
    if (this.#contourSettleTimer !== null) {
      clearTimeout(this.#contourSettleTimer);
      this.#contourSettleTimer = null;
    }
    this.#contourQuality = "high";
  }

  #scheduleContourSettle() {
    if (this.#contourSettleTimer !== null) {
      clearTimeout(this.#contourSettleTimer);
    }
    this.#contourSettleTimer = setTimeout(() => {
      this.#contourSettleTimer = null;
      this.#contourQuality = "high";
      if (this.#compiled?.contours.some((c) => c.item.visible)) {
        this.#render();
        this.#callbacks.onViewChange?.({ ...this.#transform });
      }
    }, 110);
  }

  #scheduleRender() {
    if (this.#rafPending !== null) return;
    this.#rafPending = requestAnimationFrame(() => {
      this.#rafPending = null;
      this.#render();
    });
  }

  #render() {
    if (!this.#state || !this.#compiled) return;
    this.#handleTargets = [];
    this.#eqTargets = [];
    this.#discretePeriodicTargets = [];
    this.#criticalPointTargets = [];

    clearGroup(this.#gridGroup);
    clearGroup(this.#axisGroup);
    clearGroup(this.#integralGroup);
    clearGroup(this.#contourGroup);
    clearGroup(this.#quiverGroup);
    clearGroup(this.#curveGroup);
    clearGroup(this.#tangentGroup);
    clearGroup(this.#criticalGroup);
    clearGroup(this.#handleGroup);

    if (this.#state.coordMode === "polar") {
      this.#renderPolarGridAndAxes();
    } else {
      this.#renderCartesianGridAndAxes();
    }

    this.#renderIntegrals();
    if (this.#state.drawOrder && this.#state.drawOrder.length > 0) {
      this.#renderPlotsInOrder(this.#state.drawOrder);
    } else {
      this.#renderContours();
      this.#renderQuivers();
      this.#renderCurves();
      if (this.#state.coordMode === "cartesian") {
        for (const entry of this.#compiled.scalarOdes) {
          this.#renderScalarOdeEntry(entry, this.#curveGroup);
        }
        for (const entry of this.#compiled.higherOrderOdes) {
          this.#renderHigherOrderOdeEntry(entry, this.#curveGroup);
        }
        for (const entry of this.#compiled.discreteMaps) {
          this.#renderDiscreteMapEntry(entry, this.#curveGroup);
        }
      }
    }
    this.#renderTangents();
    this.#renderCriticalPoints();
    this.#renderBivariateIntegrationOverlays();
    this.#renderBivariateInspectionPoints();
    this.#renderOdeHandlesAndEquilibria();
    this.#renderVectors();
    this.#renderNonlinearSystems();
    this.#renderCrosshair();
    this.#renderAxisScaleIndicator();
  }

  #renderVectors() {
    if (!this.#state || this.#state.coordMode !== "cartesian") return;
    const vectors = this.#state.vectors;
    if (!vectors || vectors.length === 0) return;

    const system = resolveVectorSystem(vectors);
    const bounds = getWorldBounds(this.#transform, this.#width, this.#height);
    const worldPrims = buildVector2DScenePrimitives({
      vectors,
      resolved: system,
      transform: this.#transform,
      bounds,
      theme: this.#palette,
      angleUnit: this.#state.angleUnit,
      hoveredHandle: this.#hoveredVectorHandle,
      activeHandle: this.#activeVectorHandle,
    });
    const prims = projectVector2DPrimitivesToScreen(
      worldPrims,
      this.#transform,
    );

    const svgNS = "http://www.w3.org/2000/svg";
    const mkEl = (
      parent: Element,
      tag: string,
      attrs: Record<string, string>,
    ) => {
      const el = document.createElementNS(svgNS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
      }
      parent.appendChild(el);
      return el;
    };

    const g = mkEl(this.#handleGroup, "g", {
      class: "svg-plot-vectors",
      "pointer-events": "none",
    });

    // Filled / hatched triangles (parallelograms, angle sectors)
    const hatchId = "vec2d-neg-hatch";
    if (prims.triangles.some((v) => v.sign < 0)) {
      const defs = mkEl(g, "defs", {});
      const pat = mkEl(defs, "pattern", {
        id: hatchId,
        width: "8",
        height: "8",
        patternUnits: "userSpaceOnUse",
        patternTransform: "rotate(45)",
      });
      mkEl(pat, "line", {
        x1: "0",
        y1: "0",
        x2: "0",
        y2: "8",
        stroke: "rgba(0,0,0,0.35)",
        "stroke-width": "1.6",
      });
    }
    for (let i = 0; i + 2 < prims.triangles.length; i += 3) {
      const a = prims.triangles[i];
      const b = prims.triangles[i + 1];
      const c = prims.triangles[i + 2];
      const pts = `${a.x.toFixed(2)},${a.y.toFixed(2)} ${b.x.toFixed(2)},${b.y.toFixed(2)} ${c.x.toFixed(2)},${c.y.toFixed(2)}`;
      mkEl(g, "polygon", {
        points: pts,
        fill: rgbaCss(a.color),
        stroke: "none",
      });
      if (a.sign < 0) {
        mkEl(g, "polygon", {
          points: pts,
          fill: `url(#${hatchId})`,
          stroke: "none",
        });
      }
    }

    // Strokes (arrows, wings, guides, arcs, deformed grids)
    for (const s of prims.strokes) {
      const attrs: Record<string, string> = {
        x1: s.x1.toFixed(2),
        y1: s.y1.toFixed(2),
        x2: s.x2.toFixed(2),
        y2: s.y2.toFixed(2),
        stroke: rgbaCss(s.color),
        "stroke-width": (s.halfWidth * 2).toFixed(2),
        "stroke-linecap": "round",
      };
      if (s.dashPeriod) {
        const d = Math.max(2, s.dashPeriod * 0.6).toFixed(1);
        const gap = Math.max(2, s.dashPeriod * 0.4).toFixed(1);
        attrs["stroke-dasharray"] = `${d} ${gap}`;
      }
      mkEl(g, "line", attrs);
    }

    // Origin & tip handles / collapsed zero markers
    for (const m of prims.markers) {
      mkEl(g, "circle", {
        cx: m.cx.toFixed(2),
        cy: m.cy.toFixed(2),
        r: m.radius.toFixed(2),
        fill: rgbaCss(m.fill),
        stroke: rgbaCss(m.stroke),
        "stroke-width": m.strokeWidth.toFixed(2),
      });
    }

    // Labels with crisp halo pill backgrounds
    for (const l of prims.labels) {
      const fontSize = l.fontSizePx ?? 11;
      const anchor =
        l.alignX === "left" ? "start" : l.alignX === "right" ? "end" : "middle";
      const baseline =
        l.alignY === "top"
          ? "text-before-edge"
          : l.alignY === "bottom"
            ? "text-after-edge"
            : "central";
      const textEl = mkEl(g, "text", {
        x: l.x.toFixed(2),
        y: l.y.toFixed(2),
        fill: rgbaCss(l.color),
        "font-size": `${fontSize}`,
        "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
        "font-weight": "600",
        "text-anchor": anchor,
        "dominant-baseline": baseline,
        "paint-order": "stroke",
        stroke: rgbaCss(l.bg),
        "stroke-width": "3.5",
        "stroke-linejoin": "round",
      });
      textEl.textContent = l.text;
    }
  }

  #renderNonlinearSystems() {
    if (!this.#state || this.#state.coordMode !== "cartesian") return;
    const systems = this.#state.nonlinearSystems;
    if (!systems || systems.length === 0) return;
    const results =
      this.#state.nonlinearResults ?? new Map<string, NonlinearSystemResult>();
    const bounds = getWorldBounds(this.#transform, this.#width, this.#height);
    const isDark = this.#palette === DARK_THEME_PALETTE;
    const isDragging = this.#activeDrag !== null;
    const curveCols = isDragging ? 68 : 120;
    const curveRows = isDragging ? 52 : 90;

    const mkEl = (
      parent: Element,
      tag: string,
      attrs: Record<string, string>,
    ): SVGElement => {
      const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      parent.appendChild(el);
      return el;
    };

    const g = mkEl(this.#overlayGroup, "g", {
      class: "nonlinear-systems-layer",
    });

    for (const sys of systems) {
      if (!sys.visible) continue;
      const vis = sys.visualization;

      // Optional residual norm heatmap / contour field (CPU-sampled SVG parity)
      if (vis.showResidualHeatmap || vis.showResidualContours) {
        const evalR = buildCombinedResidualEvaluator(
          sys,
          this.#state.paramValues,
          vis.residualLogScale,
        );
        if (evalR) {
          if (vis.showResidualHeatmap && typeof document !== "undefined") {
            const hmW = isDragging ? 64 : 108;
            const hmH = isDragging ? 46 : 74;
            const hm = buildHeatmapTexture(
              evalR,
              bounds,
              hmW,
              hmH,
              vis.residualColormap,
              vis.residualOpacity,
              undefined,
              this.#transform.axisScaling,
            );
            const canvas = document.createElement("canvas");
            canvas.width = hm.width;
            canvas.height = hm.height;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              const imgData = ctx.createImageData(hm.width, hm.height);
              imgData.data.set(hm.data);
              ctx.putImageData(imgData, 0, 0);
              mkEl(g, "image", {
                href: canvas.toDataURL(),
                x: "0",
                y: "0",
                width: `${this.#width}`,
                height: `${this.#height}`,
                preserveAspectRatio: "none",
                opacity: vis.residualOpacity.toFixed(2),
                "pointer-events": "none",
              });
            }
          }
          if (vis.showResidualContours) {
            const built = buildContourSegmentsWithRange(
              evalR,
              this.#transform,
              this.#width,
              this.#height,
              vis.residualContourLevels,
              hexToRgba(vis.highlightColor, 0.72),
              0.7,
              undefined,
              undefined,
              { rampId: vis.residualColormap },
            );
            if (built) {
              for (const s of built.segments) {
                mkEl(g, "line", {
                  x1: s.x1.toFixed(1),
                  y1: s.y1.toFixed(1),
                  x2: s.x2.toFixed(1),
                  y2: s.y2.toFixed(1),
                  stroke: rgbaCss(s.color),
                  "stroke-width": (s.halfWidth * 2).toFixed(2),
                  "stroke-linecap": "round",
                });
              }
            }
          }
        }
      }

      const curveSets = buildNonlinearSystemCurveSets(
        sys,
        bounds,
        this.#state.paramValues,
        curveCols,
        curveRows,
      );
      const worldPrims = buildNonlinearSystemScenePrimitives(
        sys,
        results.get(sys.id),
        curveSets,
        {
          hoveredSolutionId:
            this.#hoveredNonlinearHit?.systemId === sys.id
              ? this.#hoveredNonlinearHit.solutionId
              : null,
          pinnedSolutionId: sys.pinnedSolutionId,
          labelBg: this.#palette.labelBg,
          labelText: this.#palette.labelText,
          isDark,
        },
      );
      const prims = projectNonlinearPrimitivesToScreen(
        worldPrims,
        this.#transform,
      );

      for (const s of prims.strokes) {
        const attrs: Record<string, string> = {
          x1: s.x1.toFixed(2),
          y1: s.y1.toFixed(2),
          x2: s.x2.toFixed(2),
          y2: s.y2.toFixed(2),
          stroke: rgbaCss(s.color),
          "stroke-width": (s.halfWidth * 2).toFixed(2),
          "stroke-linecap": "round",
        };
        if (s.dashPeriod && s.dashPeriod > 0) {
          attrs["stroke-dasharray"] =
            s.dashPeriod <= 4
              ? "2 3.5"
              : `${s.dashPeriod} ${s.dashPeriod * 0.6}`;
        }
        mkEl(g, "line", attrs);
      }

      for (const m of prims.markers) {
        const fill = rgbaCss(m.fill);
        const stroke = rgbaCss(m.stroke);
        const sw = m.strokeWidth.toFixed(2);
        const r = m.radius;
        if (m.shape === 1) {
          // Diamond (singular / tangential)
          const pts = [
            `${m.cx.toFixed(2)},${(m.cy - r).toFixed(2)}`,
            `${(m.cx + r).toFixed(2)},${m.cy.toFixed(2)}`,
            `${m.cx.toFixed(2)},${(m.cy + r).toFixed(2)}`,
            `${(m.cx - r).toFixed(2)},${m.cy.toFixed(2)}`,
          ].join(" ");
          mkEl(g, "polygon", { points: pts, fill, stroke, "stroke-width": sw });
        } else if (m.shape === 2) {
          // Triangle (near-minimum)
          const pts = [
            `${m.cx.toFixed(2)},${(m.cy - r * 1.15).toFixed(2)}`,
            `${(m.cx + r * 1.05).toFixed(2)},${(m.cy + r * 0.85).toFixed(2)}`,
            `${(m.cx - r * 1.05).toFixed(2)},${(m.cy + r * 0.85).toFixed(2)}`,
          ].join(" ");
          mkEl(g, "polygon", { points: pts, fill, stroke, "stroke-width": sw });
        } else {
          mkEl(g, "circle", {
            cx: m.cx.toFixed(2),
            cy: m.cy.toFixed(2),
            r: r.toFixed(2),
            fill,
            stroke,
            "stroke-width": sw,
          });
        }
      }

      for (const l of prims.labels) {
        const textEl = mkEl(g, "text", {
          x: l.x.toFixed(2),
          y: l.y.toFixed(2),
          fill: rgbaCss(l.color),
          "font-size": `${l.fontSizePx ?? 11}`,
          "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
          "font-weight": "600",
          "text-anchor": "start",
          "dominant-baseline": "text-after-edge",
          "paint-order": "stroke",
          stroke: rgbaCss(l.bg),
          "stroke-width": "3.5",
          "stroke-linejoin": "round",
        });
        textEl.textContent = l.text;
      }
    }
  }

  #renderCartesianGridAndAxes() {
    if (!this.#state) return;
    const { majorX, majorY, ticks } = computeAxisTicks(
      this.#transform,
      this.#width,
      this.#height,
      this.#state.axisLayout,
      72,
    );
    const bounds = getWorldBounds(this.#transform, this.#width, this.#height);
    const minorColor = rgbaCss(this.#palette.minorGrid);
    const majorColor = rgbaCss(this.#palette.majorGrid);
    const axisColor = rgbaCss(this.#palette.axis);
    const tickColor = rgbaCss(this.#palette.tickMark);
    const labelColor = rgbaCss(this.#palette.labelText);
    const labelBg = rgbaCss(this.#palette.labelBg);

    const scaling = this.#transform.axisScaling;
    const nonlinear = isAnyAxisNonlinear2D(scaling);

    if (nonlinear && scaling) {
      const dispXMin = -this.#transform.offsetX / this.#transform.scaleX;
      const dispXMax =
        (this.#width - this.#transform.offsetX) / this.#transform.scaleX;
      const dispYMin =
        (this.#transform.offsetY - this.#height) / this.#transform.scaleY;
      const dispYMax = this.#transform.offsetY / this.#transform.scaleY;

      const xTicks = computeScaledAxisTicks(
        dispXMin,
        dispXMax,
        this.#width,
        scaling.x,
        72,
      );
      const yTicks = computeScaledAxisTicks(
        dispYMin,
        dispYMax,
        this.#height,
        scaling.y,
        68,
      );

      if (this.#state.showMinorGrid) {
        const minorParts: string[] = [];
        for (const tk of xTicks) {
          if (tk.major) continue;
          const sx =
            tk.displayValue * this.#transform.scaleX + this.#transform.offsetX;
          if (sx < 0 || sx > this.#width) continue;
          minorParts.push(
            `M${sx.toFixed(1)},0L${sx.toFixed(1)},${this.#height}`,
          );
        }
        for (const tk of yTicks) {
          if (tk.major) continue;
          const sy =
            this.#transform.offsetY - tk.displayValue * this.#transform.scaleY;
          if (sy < 0 || sy > this.#height) continue;
          minorParts.push(
            `M0,${sy.toFixed(1)}L${this.#width},${sy.toFixed(1)}`,
          );
        }
        if (minorParts.length > 0) {
          addChildElement(this.#gridGroup, "path", {
            d: minorParts.join(""),
            stroke: minorColor,
            "stroke-width": "0.8",
          });
        }
      }

      const majorParts: string[] = [];
      for (const tk of xTicks) {
        if (!tk.major) continue;
        const sx =
          tk.displayValue * this.#transform.scaleX + this.#transform.offsetX;
        if (sx < 0 || sx > this.#width) continue;
        majorParts.push(`M${sx.toFixed(1)},0L${sx.toFixed(1)},${this.#height}`);
      }
      for (const tk of yTicks) {
        if (!tk.major) continue;
        const sy =
          this.#transform.offsetY - tk.displayValue * this.#transform.scaleY;
        if (sy < 0 || sy > this.#height) continue;
        majorParts.push(`M0,${sy.toFixed(1)}L${this.#width},${sy.toFixed(1)}`);
      }
      if (majorParts.length > 0) {
        addChildElement(this.#gridGroup, "path", {
          d: majorParts.join(""),
          stroke: majorColor,
          "stroke-width": "1.1",
        });
      }
    } else {
      if (this.#state.showMinorGrid) {
        const subX = getGridSubdivisions(majorX);
        const subY = getGridSubdivisions(majorY);
        const stepX = majorX / subX;
        const stepY = majorY / subY;
        const minorParts: string[] = [];

        const x0 = Math.ceil(bounds.xMin / stepX) * stepX;
        const xCount = Math.min(
          260,
          Math.floor((bounds.xMax - x0) / stepX) + 1,
        );
        for (let i = 0; i < xCount; i++) {
          const wx = x0 + i * stepX;
          const sx = wx * this.#transform.scaleX + this.#transform.offsetX;
          if (sx < 0 || sx > this.#width) continue;
          minorParts.push(
            `M${sx.toFixed(1)},0L${sx.toFixed(1)},${this.#height}`,
          );
        }

        const y0 = Math.ceil(bounds.yMin / stepY) * stepY;
        const yCount = Math.min(
          260,
          Math.floor((bounds.yMax - y0) / stepY) + 1,
        );
        for (let i = 0; i < yCount; i++) {
          const wy = y0 + i * stepY;
          const sy = this.#transform.offsetY - wy * this.#transform.scaleY;
          if (sy < 0 || sy > this.#height) continue;
          minorParts.push(
            `M0,${sy.toFixed(1)}L${this.#width},${sy.toFixed(1)}`,
          );
        }

        if (minorParts.length > 0) {
          addChildElement(this.#gridGroup, "path", {
            d: minorParts.join(""),
            stroke: minorColor,
            "stroke-width": "0.8",
          });
        }
      }

      // Major grid
      const majorParts: string[] = [];
      const mx0 = Math.ceil(bounds.xMin / majorX) * majorX;
      const mxCount = Math.min(
        100,
        Math.floor((bounds.xMax - mx0) / majorX) + 1,
      );
      for (let i = 0; i < mxCount; i++) {
        const wx = mx0 + i * majorX;
        const sx = wx * this.#transform.scaleX + this.#transform.offsetX;
        if (sx < 0 || sx > this.#width) continue;
        majorParts.push(`M${sx.toFixed(1)},0L${sx.toFixed(1)},${this.#height}`);
      }
      const my0 = Math.ceil(bounds.yMin / majorY) * majorY;
      const myCount = Math.min(
        100,
        Math.floor((bounds.yMax - my0) / majorY) + 1,
      );
      for (let i = 0; i < myCount; i++) {
        const wy = my0 + i * majorY;
        const sy = this.#transform.offsetY - wy * this.#transform.scaleY;
        if (sy < 0 || sy > this.#height) continue;
        majorParts.push(`M0,${sy.toFixed(1)}L${this.#width},${sy.toFixed(1)}`);
      }
      if (majorParts.length > 0) {
        addChildElement(this.#gridGroup, "path", {
          d: majorParts.join(""),
          stroke: majorColor,
          "stroke-width": "1.1",
        });
      }
    }

    const dispZeroX = nonlinear && scaling ? mathToDisplay(0, scaling.x) : 0;
    const dispZeroY = nonlinear && scaling ? mathToDisplay(0, scaling.y) : 0;
    const ox = Number.isFinite(dispZeroX)
      ? dispZeroX * this.#transform.scaleX + this.#transform.offsetX
      : Number.NaN;
    const oy = Number.isFinite(dispZeroY)
      ? this.#transform.offsetY - dispZeroY * this.#transform.scaleY
      : Number.NaN;

    // Main Axes
    if (this.#state.axisLayout === "border") {
      addChildElement(this.#axisGroup, "rect", {
        x: "0.5",
        y: "0.5",
        width: `${Math.max(1, this.#width - 1)}`,
        height: `${Math.max(1, this.#height - 1)}`,
        fill: "none",
        stroke: rgbaCss(this.#palette.borderLine),
        "stroke-width": "1.2",
      });
    } else {
      if (Number.isFinite(oy) && oy >= 0 && oy <= this.#height) {
        addChildElement(this.#axisGroup, "line", {
          x1: "0",
          y1: oy.toFixed(1),
          x2: `${this.#width}`,
          y2: oy.toFixed(1),
          stroke: axisColor,
          "stroke-width": "1.4",
        });
      }
      if (Number.isFinite(ox) && ox >= 0 && ox <= this.#width) {
        addChildElement(this.#axisGroup, "line", {
          x1: ox.toFixed(1),
          y1: "0",
          x2: ox.toFixed(1),
          y2: `${this.#height}`,
          stroke: axisColor,
          "stroke-width": "1.4",
        });
      }
    }

    // Tick marks + labels
    const tickParts: string[] = [];
    for (const tk of ticks) {
      tickParts.push(
        `M${tk.tickX1.toFixed(1)},${tk.tickY1.toFixed(1)}L${tk.tickX2.toFixed(1)},${tk.tickY2.toFixed(1)}`,
      );
      drawCallout(
        this.#axisGroup,
        tk.text,
        tk.x,
        tk.y,
        tk.alignX,
        tk.alignY,
        labelColor,
        labelBg,
        10.5,
      );
    }
    if (tickParts.length > 0) {
      addChildElement(this.#axisGroup, "path", {
        d: tickParts.join(""),
        stroke: tickColor,
        "stroke-width": "1.1",
      });
    }

    // Origin label when cross axes are in view and (0,0) is valid
    if (
      this.#state.axisLayout === "cross" &&
      Number.isFinite(ox) &&
      Number.isFinite(oy) &&
      ox > 22 &&
      ox < this.#width - 12 &&
      oy > 12 &&
      oy < this.#height - 22
    ) {
      drawCallout(
        this.#axisGroup,
        "0",
        ox - 6,
        oy + 6,
        "right",
        "top",
        labelColor,
        labelBg,
        10.5,
      );
    }
  }

  #renderPolarGridAndAxes() {
    if (!this.#state) return;
    const scaleAvg = Math.sqrt(this.#transform.scaleX * this.#transform.scaleY);
    const majorR = niceGridUnit(72 / scaleAvg);
    const subDiv = getGridSubdivisions(majorR);
    const minorR = majorR / subDiv;
    const origin = worldToScreen(0, 0, this.#transform);

    const corners = [
      screenToWorld(0, 0, this.#transform),
      screenToWorld(this.#width, 0, this.#transform),
      screenToWorld(this.#width, this.#height, this.#transform),
      screenToWorld(0, this.#height, this.#transform),
    ];
    const maxR = Math.max(...corners.map((c) => Math.hypot(c.x, c.y)));
    let minR = 0;
    if (
      origin.x < 0 ||
      origin.x > this.#width ||
      origin.y < 0 ||
      origin.y > this.#height
    ) {
      const cx = Math.max(0, Math.min(this.#width, origin.x));
      const cy = Math.max(0, Math.min(this.#height, origin.y));
      const w = screenToWorld(cx, cy, this.#transform);
      minR = Math.hypot(w.x, w.y);
    }

    const minorColor = rgbaCss(this.#palette.minorGrid);
    const majorColor = rgbaCss(this.#palette.majorGrid);
    const axisColor = rgbaCss(this.#palette.axis);

    const clippedGrid = createCleanGroup(this.#gridGroup);
    setAttributes(clippedGrid, { "clip-path": `url(#${this.#clipId})` });

    // Minor concentric circles + 15° spokes
    if (this.#state.showMinorGrid) {
      const startMinor = Math.max(1, Math.floor(minR / minorR));
      const endMinor = Math.min(startMinor + 120, Math.ceil(maxR / minorR));
      for (let k = startMinor; k <= endMinor; k++) {
        if (k % subDiv === 0) continue;
        const r = k * minorR;
        addChildElement(clippedGrid, "ellipse", {
          cx: origin.x.toFixed(1),
          cy: origin.y.toFixed(1),
          rx: (r * this.#transform.scaleX).toFixed(1),
          ry: (r * this.#transform.scaleY).toFixed(1),
          fill: "none",
          stroke: minorColor,
          "stroke-width": "0.8",
        });
      }

      const minorSpokes: string[] = [];
      for (let deg = 15; deg < 360; deg += 30) {
        const rad = (deg * Math.PI) / 180;
        const p = worldToScreen(
          Math.cos(rad) * maxR * 1.15,
          Math.sin(rad) * maxR * 1.15,
          this.#transform,
        );
        minorSpokes.push(
          `M${origin.x.toFixed(1)},${origin.y.toFixed(1)}L${p.x.toFixed(1)},${p.y.toFixed(1)}`,
        );
      }
      addChildElement(clippedGrid, "path", {
        d: minorSpokes.join(""),
        stroke: minorColor,
        "stroke-width": "0.8",
      });
    }

    // Major concentric circles + 30° spokes
    const startMajor = Math.max(1, Math.floor(minR / majorR));
    const endMajor = Math.min(startMajor + 60, Math.ceil(maxR / majorR));
    for (let k = startMajor; k <= endMajor; k++) {
      const r = k * majorR;
      addChildElement(clippedGrid, "ellipse", {
        cx: origin.x.toFixed(1),
        cy: origin.y.toFixed(1),
        rx: (r * this.#transform.scaleX).toFixed(1),
        ry: (r * this.#transform.scaleY).toFixed(1),
        fill: "none",
        stroke: majorColor,
        "stroke-width": "1.05",
      });
    }

    const majorSpokes: string[] = [];
    for (let deg = 0; deg < 360; deg += 30) {
      if (deg === 0 || deg === 90 || deg === 180 || deg === 270) continue;
      const rad = (deg * Math.PI) / 180;
      const p = worldToScreen(
        Math.cos(rad) * maxR * 1.15,
        Math.sin(rad) * maxR * 1.15,
        this.#transform,
      );
      majorSpokes.push(
        `M${origin.x.toFixed(1)},${origin.y.toFixed(1)}L${p.x.toFixed(1)},${p.y.toFixed(1)}`,
      );
    }
    addChildElement(clippedGrid, "path", {
      d: majorSpokes.join(""),
      stroke: majorColor,
      "stroke-width": "1.0",
    });

    // Principal horizontal & vertical rays (stronger in cross mode, muted in border mode)
    const principalStroke =
      this.#state.axisLayout === "border" ? majorColor : axisColor;
    if (origin.y >= 0 && origin.y <= this.#height) {
      addChildElement(this.#axisGroup, "line", {
        x1: "0",
        y1: origin.y.toFixed(1),
        x2: `${this.#width}`,
        y2: origin.y.toFixed(1),
        stroke: principalStroke,
        "stroke-width": this.#state.axisLayout === "border" ? "1.1" : "1.35",
      });
    }
    if (origin.x >= 0 && origin.x <= this.#width) {
      addChildElement(this.#axisGroup, "line", {
        x1: origin.x.toFixed(1),
        y1: "0",
        x2: origin.x.toFixed(1),
        y2: `${this.#height}`,
        stroke: principalStroke,
        "stroke-width": this.#state.axisLayout === "border" ? "1.1" : "1.35",
      });
    }

    if (this.#state.axisLayout === "border") {
      addChildElement(this.#axisGroup, "rect", {
        x: "0.5",
        y: "0.5",
        width: `${Math.max(1, this.#width - 1)}`,
        height: `${Math.max(1, this.#height - 1)}`,
        fill: "none",
        stroke: rgbaCss(this.#palette.borderLine),
        "stroke-width": "1.2",
      });
    }

    const tickLabels = computePolarTicks(
      this.#transform,
      this.#width,
      this.#height,
      this.#state.angleUnit,
      this.#palette,
    );
    for (const lb of tickLabels) {
      drawCallout(
        this.#axisGroup,
        lb.text,
        lb.x,
        lb.y,
        lb.alignX,
        lb.alignY,
        rgbaCss(lb.color),
        rgbaCss(lb.bg),
        lb.fontSizePx ?? 10.5,
      );
    }
  }

  #renderPlotsInOrder(drawOrder: string[]) {
    if (!this.#state || !this.#compiled) return;
    const contourMap = new Map(
      this.#compiled.contours.map((e) => [e.item.id, e]),
    );
    const quiverMap = new Map(
      this.#compiled.quivers.map((e) => [e.item.id, e]),
    );
    const scalarOdeMap = new Map(
      this.#compiled.scalarOdes.map((e) => [e.item.id, e]),
    );
    const higherOrderOdeMap = new Map(
      this.#compiled.higherOrderOdes.map((e) => [e.item.id, e]),
    );
    const discreteMapMap = new Map(
      this.#compiled.discreteMaps.map((e) => [e.item.id, e]),
    );
    const realMap = new Map(this.#compiled.real.map((e) => [e.item.id, e]));
    const polarMap = new Map(this.#compiled.polar.map((e) => [e.item.id, e]));
    const paramMap = new Map(
      this.#compiled.parametric.map((e) => [e.item.id, e]),
    );
    const seen = new Set<string>();
    const target = this.#curveGroup;

    const renderId = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const contour = contourMap.get(id);
      if (contour) {
        this.#renderContourEntry(contour, target);
        return;
      }
      const quiver = quiverMap.get(id);
      if (quiver) {
        this.#renderQuiverEntry(quiver, target);
        return;
      }
      if (this.#state!.coordMode === "cartesian") {
        const ode = scalarOdeMap.get(id);
        if (ode) {
          this.#renderScalarOdeEntry(ode, target);
          return;
        }
        const hOde = higherOrderOdeMap.get(id);
        if (hOde) {
          this.#renderHigherOrderOdeEntry(hOde, target);
          return;
        }
        const dmap = discreteMapMap.get(id);
        if (dmap) {
          this.#renderDiscreteMapEntry(dmap, target);
          return;
        }
        const real = realMap.get(id);
        if (real) {
          this.#renderRealEntry(real, target);
          return;
        }
      } else {
        const polar = polarMap.get(id);
        if (polar) {
          this.#renderPolarEntry(polar, target);
          return;
        }
      }
      const param = paramMap.get(id);
      if (param) {
        this.#renderParametricEntry(param, target);
      }
    };

    for (const id of drawOrder) {
      renderId(id);
    }
    for (const e of this.#compiled.contours) renderId(e.item.id);
    for (const e of this.#compiled.quivers) renderId(e.item.id);
    if (this.#state.coordMode === "cartesian") {
      for (const e of this.#compiled.scalarOdes) renderId(e.item.id);
      for (const e of this.#compiled.higherOrderOdes) renderId(e.item.id);
      for (const e of this.#compiled.discreteMaps) renderId(e.item.id);
      for (const e of this.#compiled.real) renderId(e.item.id);
    } else {
      for (const e of this.#compiled.polar) renderId(e.item.id);
    }
    for (const e of this.#compiled.parametric) renderId(e.item.id);
  }

  #renderContourEntry(
    entry: ReturnType<typeof compileSvgSceneItems>["contours"][number],
    target: SVGGElement,
  ) {
    if (!entry.item.visible || !entry.fn) return;
    if (entry.item.showContours !== false) {
      const batches = buildColoredContourBatches(
        entry.fn,
        this.#transform,
        this.#width,
        this.#height,
        entry.item.levels,
        entry.item.lineWidth,
        entry.item.color,
        entry.item.useColormap,
        entry.item.rampId,
        this.#contourQuality,
      );
      for (const b of batches) {
        addChildElement(target, "path", {
          d: b.d,
          fill: "none",
          stroke: b.stroke,
          "stroke-width": b.strokeWidth.toFixed(2),
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        });
      }
    }
    const gf = entry.item.gradientField;
    if (isBivariateDiffEnabled(entry.item) && gf?.enabled) {
      const { pFn, qFn } = createGradientFieldEvaluators(entry.fn);
      const merged = { ...DEFAULT_BIVARIATE_GRADIENT_FIELD, ...gf };
      const synthItem: SvgQuiverFieldItem = {
        id: `${entry.item.id}:grad`,
        kind: "quiver",
        name: `∇${entry.item.name}`,
        pExpr: "",
        qExpr: "",
        mode: merged.mode,
        density: merged.density,
        scale: merged.scale,
        normalize: merged.normalize,
        headSize: merged.headSize,
        colorByMagnitude: merged.colorByMagnitude,
        rampId: merged.rampId,
        color: merged.color,
        visible: true,
        streamDensity: merged.streamDensity,
        streamMaxLength: merged.streamMaxLength,
        streamStepSize: merged.streamStepSize,
        streamDirection: merged.streamDirection,
        streamShowArrows: merged.streamShowArrows,
        streamArrowSize: merged.streamArrowSize,
        streamArrowSpacing: merged.streamArrowSpacing,
        streamLineWidth: merged.streamLineWidth,
        streamColorByMagnitude: merged.streamColorByMagnitude,
      };
      const qBatches = buildColoredQuiverBatches(
        pFn,
        qFn,
        this.#transform,
        this.#width,
        this.#height,
        synthItem,
      );
      for (const b of qBatches) {
        addChildElement(target, "path", {
          d: b.d,
          fill: "none",
          stroke: b.stroke,
          "stroke-width": b.strokeWidth.toFixed(2),
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        });
      }
    }
  }

  #renderQuiverEntry(
    entry: ReturnType<typeof compileSvgSceneItems>["quivers"][number],
    target: SVGGElement,
  ) {
    if (!entry.item.visible || !entry.pFn || !entry.qFn) return;
    const scalarOverlays = [
      {
        cfg: entry.item.divergence
          ? { ...DEFAULT_VECTOR_FIELD_DIVERGENCE, ...entry.item.divergence }
          : null,
        fn: entry.divFn,
      },
      {
        cfg: entry.item.curl
          ? { ...DEFAULT_VECTOR_FIELD_CURL, ...entry.item.curl }
          : null,
        fn: entry.curlFn,
      },
    ];
    for (const overlay of scalarOverlays) {
      if (!overlay.cfg?.enabled || !overlay.cfg.showContours || !overlay.fn) {
        continue;
      }
      const batches = buildColoredContourBatches(
        overlay.fn,
        this.#transform,
        this.#width,
        this.#height,
        overlay.cfg.levels,
        overlay.cfg.lineWidth,
        overlay.cfg.color,
        overlay.cfg.useColormap,
        overlay.cfg.rampId,
        this.#contourQuality,
        overlay.cfg.symmetricRange,
      );
      for (const b of batches) {
        addChildElement(target, "path", {
          d: b.d,
          fill: "none",
          stroke: b.stroke,
          "stroke-width": b.strokeWidth.toFixed(2),
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        });
      }
    }

    const dynSys = entry.item.dynamicalSystem
      ? resolveVectorFieldDynamicalSystem(entry.item.dynamicalSystem)
      : null;
    const dynSysActive =
      this.#state?.coordMode === "cartesian" && Boolean(dynSys?.enabled);
    const showDirField = !dynSysActive || Boolean(dynSys?.showDirectionField);

    if (showDirField) {
      const batches = buildColoredQuiverBatches(
        entry.pFn,
        entry.qFn,
        this.#transform,
        this.#width,
        this.#height,
        entry.item,
      );
      for (const b of batches) {
        addChildElement(target, "path", {
          d: b.d,
          fill: "none",
          stroke: b.stroke,
          ...(dynSysActive ? { "stroke-opacity": "0.78" } : {}),
          "stroke-width": b.strokeWidth.toFixed(2),
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        });
      }
    }

    if (dynSysActive && dynSys) {
      const bounds = getWorldBounds(this.#transform, this.#width, this.#height);
      const nullW =
        dynSys.nullclineLineWidth ??
        DEFAULT_DYNAMIC_SYSTEM_SETTINGS.nullclineLineWidth;
      if (dynSys.showNullclineX) {
        const segs = buildNullclineSegments(entry.pFn, bounds);
        if (segs.length > 0) {
          const d = segs
            .map((s) => {
              const a = worldToScreen(s.x1, s.y1, this.#transform);
              const b = worldToScreen(s.x2, s.y2, this.#transform);
              return `M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`;
            })
            .join("");
          addChildElement(target, "path", {
            d,
            fill: "none",
            stroke: dynSys.nullclineXColor,
            "stroke-opacity": "0.86",
            "stroke-width": nullW.toFixed(2),
            "stroke-dasharray": "6 4",
            "stroke-linecap": "round",
          });
        }
      }
      if (dynSys.showNullclineY) {
        const segs = buildNullclineSegments(entry.qFn, bounds);
        if (segs.length > 0) {
          const d = segs
            .map((s) => {
              const a = worldToScreen(s.x1, s.y1, this.#transform);
              const b = worldToScreen(s.x2, s.y2, this.#transform);
              return `M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`;
            })
            .join("");
          addChildElement(target, "path", {
            d,
            fill: "none",
            stroke: dynSys.nullclineYColor,
            "stroke-opacity": "0.86",
            "stroke-width": nullW.toFixed(2),
            "stroke-linecap": "round",
          });
        }
      }

      if (dynSys.showTrajectories) {
        for (const ic of dynSys.initialConditions) {
          if (!ic.visible) continue;
          const result = integrateDynamicSystem(
            entry.pFn,
            entry.qFn,
            ic.x,
            ic.y,
            dynSys.solver,
            bounds,
            ic.direction,
          );
          for (const poly of result.polylines) {
            if (poly.length < 2) continue;
            const d = poly
              .map((p, i) => {
                const sp = worldToScreen(p.x, p.y, this.#transform);
                return `${i === 0 ? "M" : "L"}${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
              })
              .join("");
            addChildElement(target, "path", {
              d,
              fill: "none",
              stroke: ic.color,
              "stroke-width": dynSys.trajectoryLineWidth.toFixed(2),
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            });
          }
          if (dynSys.showTrajectoryArrows) {
            const arrows = computeOdeFlowArrows(
              result.polylines,
              this.#transform,
              this.#width,
              this.#height,
            );
            if (arrows.length > 0) {
              const da = arrows
                .map(
                  (a) =>
                    `M${a.wing1X.toFixed(1)},${a.wing1Y.toFixed(1)}L${a.x.toFixed(1)},${a.y.toFixed(1)}L${a.wing2X.toFixed(1)},${a.wing2Y.toFixed(1)}`,
                )
                .join("");
              addChildElement(target, "path", {
                d: da,
                fill: "none",
                stroke: ic.color,
                "stroke-width": Math.max(
                  1.5,
                  dynSys.trajectoryLineWidth,
                ).toFixed(2),
                "stroke-linecap": "round",
                "stroke-linejoin": "round",
              });
            }
          }
        }
      }
    }
  }

  #renderScalarOdeEntry(entry: CompiledScalarOdeEntry, target: SVGGElement) {
    if (!entry.item.visible || !entry.fn || !entry.item.ode?.enabled) return;
    const odeCfg = resolveRealFunctionOde(entry.item.ode);
    if (odeCfg.showSlopeField) {
      const segs = buildSlopeFieldSegments(
        entry.fn,
        this.#transform,
        this.#width,
        this.#height,
        odeCfg.slopeDensity,
        odeCfg.slopeLength,
        hexToRgba(odeCfg.slopeColor, 0.72),
        odeCfg.slopeLineWidth * 0.5,
      );
      if (segs.length > 0) {
        const d = segs
          .map(
            (s) =>
              `M${s.x1.toFixed(1)},${s.y1.toFixed(1)}L${s.x2.toFixed(1)},${s.y2.toFixed(1)}`,
          )
          .join("");
        addChildElement(target, "path", {
          d,
          fill: "none",
          stroke: odeCfg.slopeColor,
          "stroke-opacity": "0.72",
          "stroke-width": odeCfg.slopeLineWidth.toFixed(2),
          "stroke-linecap": "round",
        });
      }
    }

    if (odeCfg.showSolutions) {
      const bounds = getWorldBounds(this.#transform, this.#width, this.#height);
      for (const ic of odeCfg.initialConditions) {
        if (!ic.visible) continue;
        const result = integrateScalarOde(
          entry.fn,
          ic.x,
          ic.y,
          odeCfg.solver,
          bounds,
          ic.direction,
        );
        for (const poly of result.polylines) {
          if (poly.length < 2) continue;
          const d = poly
            .map((p, i) => {
              const sp = worldToScreen(p.x, p.y, this.#transform);
              return `${i === 0 ? "M" : "L"}${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
            })
            .join("");
          addChildElement(target, "path", {
            d,
            fill: "none",
            stroke: ic.color,
            "stroke-width": odeCfg.solutionLineWidth.toFixed(2),
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          });
        }
      }
    }
  }

  #renderHigherOrderOdeEntry(
    entry: CompiledHigherOrderOdeEntry,
    target: SVGGElement,
  ) {
    if (!entry.item.visible || !entry.parsed.ok || !entry.parsed.evaluator) {
      return;
    }
    const effectiveOrder = entry.parsed.order;
    const visDerivs = resizeVisibleDerivatives(
      entry.item.visibleDerivatives,
      effectiveOrder,
    );
    const [phaseX, phaseY] = clampPhaseAxes(
      entry.item.phaseAxes,
      effectiveOrder,
    );
    const showSolution =
      entry.item.viewMode === "solution" || entry.item.viewMode === "both";
    const showPhase =
      entry.item.viewMode === "phase" || entry.item.viewMode === "both";
    const primaryW = Math.max(1.0, entry.item.lineWidth);
    const derivW = Math.max(0.9, entry.item.lineWidth * 0.68);

    for (const ic of entry.item.initialConditions) {
      if (!ic.visible) continue;
      const result = integrateHigherOrderOde(
        entry.parsed.evaluator,
        effectiveOrder,
        ic,
        entry.item.solver,
      );
      for (const poly of result.polylines) {
        if (poly.length < 2) continue;

        if (showSolution) {
          let d = "";
          let penDown = false;
          for (let i = 0; i < poly.length; i++) {
            const p = poly[i];
            const sp = worldToScreen(p.x, p.state[0] ?? 0, this.#transform);
            if (!Number.isFinite(sp.x) || !Number.isFinite(sp.y)) {
              penDown = false;
              continue;
            }
            d += `${penDown ? "L" : "M"}${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
            penDown = true;
          }
          if (d) {
            addChildElement(target, "path", {
              d,
              fill: "none",
              stroke: ic.color,
              "stroke-opacity": "0.96",
              "stroke-width": primaryW.toFixed(2),
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            });
          }

          for (let k = 1; k < effectiveOrder; k++) {
            if (!visDerivs[k - 1]) continue;
            let dd = "";
            let dPen = false;
            for (let i = 0; i < poly.length; i++) {
              const p = poly[i];
              const sp = worldToScreen(p.x, p.state[k] ?? 0, this.#transform);
              if (!Number.isFinite(sp.x) || !Number.isFinite(sp.y)) {
                dPen = false;
                continue;
              }
              dd += `${dPen ? "L" : "M"}${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
              dPen = true;
            }
            if (dd) {
              const dash = 8 + (k - 1) * 4;
              addChildElement(target, "path", {
                d: dd,
                fill: "none",
                stroke: ic.color,
                "stroke-opacity": "0.72",
                "stroke-width": derivW.toFixed(2),
                "stroke-dasharray": `${(dash * 0.65).toFixed(1)} ${(dash * 0.35).toFixed(1)}`,
                "stroke-linecap": "round",
                "stroke-linejoin": "round",
              });
            }
          }
        }

        if (showPhase) {
          const phaseScreenPts: Array<{ x: number; y: number }> = [];
          let pd = "";
          let pPen = false;
          for (let i = 0; i < poly.length; i++) {
            const p = poly[i];
            const wx = effectiveOrder >= 2 ? (p.state[phaseX] ?? 0) : p.x;
            const wy =
              effectiveOrder >= 2 ? (p.state[phaseY] ?? 0) : (p.state[0] ?? 0);
            const sp = worldToScreen(wx, wy, this.#transform);
            if (!Number.isFinite(sp.x) || !Number.isFinite(sp.y)) {
              pPen = false;
              continue;
            }
            phaseScreenPts.push(sp);
            pd += `${pPen ? "L" : "M"}${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
            pPen = true;
          }
          const phaseOpacity = entry.item.viewMode === "both" ? "0.85" : "0.96";
          if (pd) {
            addChildElement(target, "path", {
              d: pd,
              fill: "none",
              stroke: ic.color,
              "stroke-opacity": phaseOpacity,
              "stroke-width": primaryW.toFixed(2),
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            });
          }
          if (entry.item.showPhaseArrows && phaseScreenPts.length >= 3) {
            const arrows = computeHigherOrderPhaseArrows(
              phaseScreenPts,
              110,
              9.5,
              8,
            );
            if (arrows.length > 0) {
              const da = arrows
                .map(
                  (a) =>
                    `M${a.wing1X.toFixed(1)},${a.wing1Y.toFixed(1)}L${a.x.toFixed(1)},${a.y.toFixed(1)}L${a.wing2X.toFixed(1)},${a.wing2Y.toFixed(1)}`,
                )
                .join("");
              addChildElement(target, "path", {
                d: da,
                fill: "none",
                stroke: ic.color,
                "stroke-opacity": phaseOpacity,
                "stroke-width": Math.max(1.5, primaryW * 0.85).toFixed(2),
                "stroke-linecap": "round",
                "stroke-linejoin": "round",
              });
            }
          }
        }
      }
    }
  }

  #renderDiscreteMapEntry(
    entry: CompiledDiscreteMapEntry,
    target: SVGGElement,
  ) {
    if (!entry.item.visible || !entry.xFn || !entry.yFn) return;
    const bounds = getWorldBounds(this.#transform, this.#width, this.#height);
    const revealedCap = this.#state?.discreteMapAnimations?.[entry.item.id];

    // 1. Strange attractor point cloud (SVG omits density heatmaps per backend design)
    if (entry.item.attractor?.enabled) {
      const precomputedCloud = this.#state?.discreteMapClouds?.[entry.item.id];
      const cloudPoints = precomputedCloud
        ? precomputedCloud
        : sampleDiscreteAttractor(
            entry.xFn,
            entry.yFn,
            entry.item.initialConditions,
            bounds,
            Math.min(4500, entry.item.attractor.iterations),
            entry.item.attractor.transient,
            entry.item.escapeRadius,
            4500,
          ).points;
      if (cloudPoints.length > 0) {
        const parts: string[] = [];
        for (const pt of cloudPoints) {
          const s = worldToScreen(pt.x, pt.y, this.#transform);
          if (
            s.x < -8 ||
            s.x > this.#width + 8 ||
            s.y < -8 ||
            s.y > this.#height + 8
          ) {
            continue;
          }
          parts.push(`M${s.x.toFixed(1)},${s.y.toFixed(1)}l0.01,0`);
        }
        if (parts.length > 0) {
          addChildElement(target, "path", {
            d: parts.join(""),
            fill: "none",
            stroke: entry.item.color,
            "stroke-opacity": entry.item.attractor.pointOpacity.toFixed(2),
            "stroke-width": Math.max(
              1.4,
              entry.item.attractor.pointSize * 2,
            ).toFixed(2),
            "stroke-linecap": "round",
          });
        }
      }
    }

    // 2. Orbit trajectories & iterate points per initial condition
    if (entry.item.showOrbits) {
      for (const ic of entry.item.initialConditions) {
        if (!ic.visible) continue;
        const orbit = iterateDiscreteOrbit(
          entry.xFn,
          entry.yFn,
          ic.x,
          ic.y,
          entry.item.iterations,
          entry.item.escapeRadius,
          revealedCap,
        );
        if (orbit.points.length === 0) continue;

        if (entry.item.connectLines && orbit.points.length > 1) {
          const d = orbit.points
            .map((p, i) => {
              const s = worldToScreen(p.x, p.y, this.#transform);
              return `${i === 0 ? "M" : "L"}${s.x.toFixed(1)},${s.y.toFixed(1)}`;
            })
            .join("");
          addChildElement(target, "path", {
            d,
            fill: "none",
            stroke: ic.color,
            "stroke-opacity": "0.68",
            "stroke-width": entry.item.lineWidth.toFixed(2),
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          });
        }

        const dotParts: string[] = [];
        for (const pt of orbit.points) {
          const s = worldToScreen(pt.x, pt.y, this.#transform);
          if (
            s.x < -12 ||
            s.x > this.#width + 12 ||
            s.y < -12 ||
            s.y > this.#height + 12
          ) {
            continue;
          }
          dotParts.push(`M${s.x.toFixed(1)},${s.y.toFixed(1)}l0.01,0`);
        }
        if (dotParts.length > 0) {
          addChildElement(target, "path", {
            d: dotParts.join(""),
            fill: "none",
            stroke: ic.color,
            "stroke-opacity": "0.94",
            "stroke-width": Math.max(2, entry.item.pointSize * 2).toFixed(2),
            "stroke-linecap": "round",
          });
        }

        if (revealedCap !== undefined && orbit.points.length > 0) {
          const head = orbit.points[orbit.points.length - 1];
          const sh = worldToScreen(head.x, head.y, this.#transform);
          addChildElement(target, "circle", {
            cx: sh.x.toFixed(1),
            cy: sh.y.toFixed(1),
            r: Math.max(4.5, entry.item.pointSize + 2).toFixed(1),
            fill: "none",
            stroke: ic.color,
            "stroke-width": "1.8",
          });
        }
      }
    }
  }

  #renderRealEntry(
    entry: ReturnType<typeof compileSvgSceneItems>["real"][number],
    target: SVGGElement,
  ) {
    if (entry.item.visible && entry.fn) {
      const segs = sampleRealFunction(
        entry.fn,
        this.#transform,
        this.#width,
        this.#height,
        hexToRgba(entry.item.color, 1),
        1.2,
        1.5,
      );
      const d = segmentsToPathData(segs);
      if (d) {
        addChildElement(target, "path", {
          d,
          fill: "none",
          stroke: entry.item.color,
          "stroke-width": "2.2",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        });
      }
    }

    for (const opEntry of entry.operators) {
      if (
        !opEntry.op.visible ||
        !opEntry.compiled.ok ||
        !opEntry.compiled.evaluator
      ) {
        continue;
      }
      const opSegs = sampleRealFunction(
        opEntry.compiled.evaluator,
        this.#transform,
        this.#width,
        this.#height,
        hexToRgba(opEntry.op.color, 1),
        1.2,
        1.5,
      );
      const dOp = segmentsToPathData(opSegs);
      if (dOp) {
        const dashArray = operatorLineSvgDashArray(opEntry.op.lineStyle);
        const strokeWidth = Math.max(
          0.8,
          Number.isFinite(opEntry.op.lineWidth) ? opEntry.op.lineWidth : 1.75,
        );
        const attrs: Record<string, string> = {
          d: dOp,
          fill: "none",
          stroke: opEntry.op.color,
          "stroke-width": strokeWidth.toFixed(2),
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        };
        if (opEntry.compiled.isPartial) {
          attrs["stroke-opacity"] = "0.6";
        }
        if (dashArray) {
          attrs["stroke-dasharray"] = dashArray;
        }
        addChildElement(target, "path", attrs);
      }
    }
  }

  #renderPolarEntry(
    entry: ReturnType<typeof compileSvgSceneItems>["polar"][number],
    target: SVGGElement,
  ) {
    if (!this.#state || !entry.item.visible || !entry.fn) return;
    const t0 = toRadians(entry.item.thetaMin, this.#state.angleUnit);
    const t1 = toRadians(entry.item.thetaMax, this.#state.angleUnit);
    const segs = samplePolarCurve(
      entry.fn,
      t0,
      t1,
      this.#transform,
      this.#width,
      this.#height,
      hexToRgba(entry.item.color, 1),
      1.2,
    );
    const d = segmentsToPathData(segs);
    if (d) {
      addChildElement(target, "path", {
        d,
        fill: "none",
        stroke: entry.item.color,
        "stroke-width": "2.2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
    }
  }

  #renderParametricEntry(
    entry: ReturnType<typeof compileSvgSceneItems>["parametric"][number],
    target: SVGGElement,
  ) {
    if (!entry.item.visible || !entry.xFn || !entry.yFn) return;
    const segs = sampleParametricCurve(
      entry.xFn,
      entry.yFn,
      entry.item.tMin,
      entry.item.tMax,
      entry.item.samples,
      this.#transform,
      hexToRgba(entry.item.color, 1),
      1.2,
    );
    const d = segmentsToPathData(segs);
    if (d) {
      addChildElement(target, "path", {
        d,
        fill: "none",
        stroke: entry.item.color,
        "stroke-width": "2.2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
    }
  }

  #renderContours() {
    if (!this.#compiled) return;
    for (const entry of this.#compiled.contours) {
      this.#renderContourEntry(entry, this.#contourGroup);
    }
  }

  #renderQuivers() {
    if (!this.#compiled) return;
    for (const entry of this.#compiled.quivers) {
      this.#renderQuiverEntry(entry, this.#quiverGroup);
    }
  }

  #renderCurves() {
    if (!this.#state || !this.#compiled) return;

    if (this.#state.coordMode === "cartesian") {
      for (const entry of this.#compiled.real) {
        this.#renderRealEntry(entry, this.#curveGroup);
      }
    } else {
      for (const entry of this.#compiled.polar) {
        this.#renderPolarEntry(entry, this.#curveGroup);
      }
    }

    // Parametric curves render in both Cartesian and Polar views
    for (const entry of this.#compiled.parametric) {
      this.#renderParametricEntry(entry, this.#curveGroup);
    }
  }

  #renderIntegrals() {
    if (!this.#state || !this.#compiled) return;
    const posFill = rgbaCss(this.#palette.positiveFill);
    const labelBg = rgbaCss(this.#palette.labelBg);
    const labelColor = rgbaCss(this.#palette.labelText);

    if (this.#state.coordMode === "cartesian") {
      const fnMap = new Map(this.#compiled.real.map((e) => [e.item.id, e]));
      for (const ig of this.#state.integrals) {
        if (!ig.enabled) continue;
        const entry = fnMap.get(ig.functionId);
        if (!entry?.fn || !entry.item.visible) continue;

        const tris = buildIntegralFillTriangles(
          entry.fn,
          ig.a,
          ig.b,
          this.#transform,
          this.#palette.positiveFill,
          this.#palette.negativeFill,
          180,
          this.#height,
        );
        const posTris: FillTriangleVertex[] = [];
        const negTris: FillTriangleVertex[] = [];
        for (let i = 0; i + 2 < tris.length; i += 3) {
          if (tris[i].sign >= 0)
            posTris.push(tris[i], tris[i + 1], tris[i + 2]);
          else negTris.push(tris[i], tris[i + 1], tris[i + 2]);
        }

        const posD = trianglesToPathData(posTris);
        if (posD) {
          addChildElement(this.#integralGroup, "path", {
            d: posD,
            fill: posFill,
            stroke: "none",
          });
        }
        const negD = trianglesToPathData(negTris);
        if (negD) {
          addChildElement(this.#integralGroup, "path", {
            d: negD,
            fill: `url(#${this.#negHatchId})`,
            stroke: "none",
          });
        }

        // Vertical boundary lines + draggable handles on x-axis
        for (const which of ["a", "b"] as const) {
          const boundX = which === "a" ? ig.a : ig.b;
          const boundY = entry.fn(boundX);
          const pAxis = worldToScreen(boundX, 0, this.#transform);
          if (Number.isFinite(boundY)) {
            const pCurve = worldToScreen(boundX, boundY, this.#transform);
            addChildElement(this.#integralGroup, "line", {
              x1: pAxis.x.toFixed(1),
              y1: pAxis.y.toFixed(1),
              x2: pCurve.x.toFixed(1),
              y2: pCurve.y.toFixed(1),
              stroke: entry.item.color,
              "stroke-width": "1.6",
              "stroke-dasharray": "4 3",
            });
          }

          drawMarkerShape(
            this.#handleGroup,
            "circle",
            pAxis.x,
            pAxis.y,
            6.5,
            entry.item.color,
            "#ffffff",
            2,
          );
          drawCallout(
            this.#handleGroup,
            `${which}=${formatValue(boundX, 2)}`,
            pAxis.x,
            pAxis.y + (which === "a" ? 11 : 25),
            "center",
            "top",
            labelColor,
            labelBg,
            10,
            entry.item.color,
          );
          this.#handleTargets.push({
            kind: which === "a" ? "integralA" : "integralB",
            itemId: ig.id,
            functionId: ig.functionId,
            sx: pAxis.x,
            sy: pAxis.y,
            radius: 14,
          });
        }

        // Compact integral value badge at midpoint
        const res = computeDefiniteIntegral(entry.fn, ig.a, ig.b);
        const midX = (ig.a + ig.b) * 0.5;
        const midY = entry.fn(midX);
        const labelPos = worldToScreen(
          midX,
          Number.isFinite(midY) ? midY * 0.5 : 0,
          this.#transform,
        );
        const summaryText = res.valid
          ? `∫=${formatValue(res.signed ?? 0, 3)}`
          : (res.warning ?? "Invalid");
        drawCallout(
          this.#handleGroup,
          summaryText,
          labelPos.x,
          labelPos.y,
          "center",
          "middle",
          labelColor,
          labelBg,
          10.5,
          entry.item.color,
        );
      }
      return;
    }

    // Polar sector area integrals
    const fnMap = new Map(this.#compiled.polar.map((e) => [e.item.id, e]));
    for (const ig of this.#state.polarIntegrals) {
      if (!ig.enabled) continue;
      const entry = fnMap.get(ig.functionId);
      if (!entry?.fn || !entry.item.visible) continue;

      const tris = buildPolarSectorTriangles(
        entry.fn,
        ig.a,
        ig.b,
        this.#state.angleUnit,
        this.#transform,
        this.#palette.positiveFill,
        this.#palette.negativeFill,
        this.#width,
        this.#height,
      );
      const posTris: FillTriangleVertex[] = [];
      const negTris: FillTriangleVertex[] = [];
      for (let i = 0; i + 2 < tris.length; i += 3) {
        if (tris[i].sign >= 0) posTris.push(tris[i], tris[i + 1], tris[i + 2]);
        else negTris.push(tris[i], tris[i + 1], tris[i + 2]);
      }
      const posD = trianglesToPathData(posTris);
      if (posD) {
        addChildElement(this.#integralGroup, "path", {
          d: posD,
          fill: posFill,
          stroke: "none",
        });
      }
      const negD = trianglesToPathData(negTris);
      if (negD) {
        addChildElement(this.#integralGroup, "path", {
          d: negD,
          fill: `url(#${this.#negHatchId})`,
          stroke: "none",
        });
      }

      const origin = worldToScreen(0, 0, this.#transform);
      for (const which of ["a", "b"] as const) {
        const theta = which === "a" ? ig.a : ig.b;
        const thetaRad = toRadians(theta, this.#state.angleUnit);
        const r = entry.fn(thetaRad);
        const pt = Number.isFinite(r)
          ? polarToCartesian(r, theta, this.#state.angleUnit)
          : polarToCartesian(2, theta, this.#state.angleUnit);
        const pEnd = worldToScreen(pt.x, pt.y, this.#transform);
        addChildElement(this.#integralGroup, "line", {
          x1: origin.x.toFixed(1),
          y1: origin.y.toFixed(1),
          x2: pEnd.x.toFixed(1),
          y2: pEnd.y.toFixed(1),
          stroke: entry.item.color,
          "stroke-width": "1.6",
          "stroke-dasharray": "4 3",
        });
        drawMarkerShape(
          this.#handleGroup,
          "circle",
          pEnd.x,
          pEnd.y,
          6.5,
          entry.item.color,
          "#ffffff",
          2,
        );
        drawCallout(
          this.#handleGroup,
          `θ${which}=${formatAngle(theta, this.#state.angleUnit)}`,
          pEnd.x,
          pEnd.y - 10,
          "center",
          "bottom",
          labelColor,
          labelBg,
          10,
          entry.item.color,
        );
        this.#handleTargets.push({
          kind: which === "a" ? "polarIntegralA" : "polarIntegralB",
          itemId: ig.id,
          functionId: ig.functionId,
          sx: pEnd.x,
          sy: pEnd.y,
          radius: 14,
        });
      }
    }
  }

  #renderTangents() {
    if (!this.#state || !this.#compiled) return;
    const bounds = getWorldBounds(this.#transform, this.#width, this.#height);
    const labelBg = rgbaCss(this.#palette.labelBg);
    const labelColor = rgbaCss(this.#palette.labelText);

    if (this.#state.coordMode === "cartesian") {
      const fnMap = new Map(this.#compiled.real.map((e) => [e.item.id, e]));
      for (const tg of this.#state.tangents) {
        if (!tg.enabled) continue;
        const entry = fnMap.get(tg.functionId);
        if (!entry?.fn || !entry.item.visible) continue;

        const deriv = computeDerivative(entry.fn, tg.x);
        if (deriv.y === null) continue;
        const pt = worldToScreen(tg.x, deriv.y, this.#transform);

        if (tg.showLine && deriv.differentiable && deriv.slope !== null) {
          const scaling = this.#transform.axisScaling;
          if (scaling && isAnyAxisNonlinear2D(scaling)) {
            if (scaling.jacobianVectors) {
              const td = transformDirection2D(
                tg.x,
                deriv.y,
                1,
                deriv.slope,
                scaling,
              );
              const vx = td.dx * this.#transform.scaleX;
              const vy = -td.dy * this.#transform.scaleY;
              const vlen = Math.hypot(vx, vy);
              if (Number.isFinite(vlen) && vlen > 1e-6) {
                const span = Math.hypot(this.#width, this.#height);
                const ux = (vx / vlen) * span;
                const uy = (vy / vlen) * span;
                addChildElement(this.#tangentGroup, "line", {
                  x1: (pt.x - ux).toFixed(1),
                  y1: (pt.y - uy).toFixed(1),
                  x2: (pt.x + ux).toFixed(1),
                  y2: (pt.y + uy).toFixed(1),
                  stroke: entry.item.color,
                  "stroke-width": "1.6",
                  "stroke-dasharray": "6 4",
                  opacity: "0.9",
                });
              }
            } else {
              const pathParts: string[] = [];
              let penDown = false;
              const steps = 80;
              for (let i = 0; i <= steps; i++) {
                const sx = (this.#width * i) / steps;
                const dispX =
                  (sx - this.#transform.offsetX) / this.#transform.scaleX;
                const wx = displayToMath(dispX, scaling.x);
                if (!Number.isFinite(wx)) {
                  penDown = false;
                  continue;
                }
                const wy = deriv.y + deriv.slope * (wx - tg.x);
                const p = worldToScreen(wx, wy, this.#transform);
                if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
                  penDown = false;
                  continue;
                }
                pathParts.push(
                  `${penDown ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`,
                );
                penDown = true;
              }
              if (pathParts.length > 1) {
                addChildElement(this.#tangentGroup, "path", {
                  d: pathParts.join(""),
                  fill: "none",
                  stroke: entry.item.color,
                  "stroke-width": "1.6",
                  "stroke-dasharray": "6 4",
                  opacity: "0.9",
                });
              }
            }
          } else {
            const x1 = bounds.xMin;
            const x2 = bounds.xMax;
            const y1 = deriv.y + deriv.slope * (x1 - tg.x);
            const y2 = deriv.y + deriv.slope * (x2 - tg.x);
            const p1 = worldToScreen(x1, y1, this.#transform);
            const p2 = worldToScreen(x2, y2, this.#transform);
            addChildElement(this.#tangentGroup, "line", {
              x1: p1.x.toFixed(1),
              y1: p1.y.toFixed(1),
              x2: p2.x.toFixed(1),
              y2: p2.y.toFixed(1),
              stroke: entry.item.color,
              "stroke-width": "1.6",
              "stroke-dasharray": "6 4",
              opacity: "0.9",
            });
          }
        }

        drawMarkerShape(
          this.#handleGroup,
          "circle",
          pt.x,
          pt.y,
          6.5,
          entry.item.color,
          "#ffffff",
          2,
        );
        this.#handleTargets.push({
          kind: "tangent",
          itemId: tg.id,
          functionId: tg.functionId,
          sx: pt.x,
          sy: pt.y,
          radius: 15,
        });

        const parts: string[] = [];
        if (tg.showCoords) {
          parts.push(`(${formatValue(tg.x, 2)}, ${formatValue(deriv.y, 2)})`);
        }
        if (tg.showDerivative) {
          if (deriv.differentiable && deriv.slope !== null) {
            parts.push(`${entry.item.name}'=${formatValue(deriv.slope, 3)}`);
          } else {
            parts.push(deriv.reason ?? `${entry.item.name}' undef`);
          }
          if (deriv.secondDifferentiable && deriv.secondDerivative !== null) {
            const conc =
              deriv.concavity === "convex"
                ? "up"
                : deriv.concavity === "concave"
                  ? "down"
                  : "inconc.";
            parts.push(
              `${entry.item.name}''=${formatValue(deriv.secondDerivative, 3)} (${conc})`,
            );
          } else {
            parts.push(`${entry.item.name}'' undef`);
          }
        }
        if (parts.length > 0) {
          drawCallout(
            this.#handleGroup,
            parts.join(" · "),
            pt.x + 10,
            pt.y - 10,
            "left",
            "bottom",
            labelColor,
            labelBg,
            10.5,
            entry.item.color,
          );
        }
      }
      return;
    }

    // Polar tangents
    const fnMap = new Map(this.#compiled.polar.map((e) => [e.item.id, e]));
    for (const tg of this.#state.polarTangents) {
      if (!tg.enabled) continue;
      const entry = fnMap.get(tg.functionId);
      if (!entry?.fn || !entry.item.visible) continue;

      const deriv = computePolarDerivative(
        entry.fn,
        tg.theta,
        this.#state.angleUnit,
      );
      if (deriv.x === null || deriv.y === null || deriv.r === null) continue;
      const pt = worldToScreen(deriv.x, deriv.y, this.#transform);

      if (tg.showLine && deriv.differentiable) {
        const span = Math.max(
          bounds.xMax - bounds.xMin,
          bounds.yMax - bounds.yMin,
        );
        if (deriv.vertical) {
          const p1 = worldToScreen(deriv.x, bounds.yMin, this.#transform);
          const p2 = worldToScreen(deriv.x, bounds.yMax, this.#transform);
          addChildElement(this.#tangentGroup, "line", {
            x1: p1.x.toFixed(1),
            y1: p1.y.toFixed(1),
            x2: p2.x.toFixed(1),
            y2: p2.y.toFixed(1),
            stroke: entry.item.color,
            "stroke-width": "1.6",
            "stroke-dasharray": "6 4",
          });
        } else if (deriv.slope !== null) {
          const dx = span * 0.6;
          const p1 = worldToScreen(
            deriv.x - dx,
            deriv.y - deriv.slope * dx,
            this.#transform,
          );
          const p2 = worldToScreen(
            deriv.x + dx,
            deriv.y + deriv.slope * dx,
            this.#transform,
          );
          addChildElement(this.#tangentGroup, "line", {
            x1: p1.x.toFixed(1),
            y1: p1.y.toFixed(1),
            x2: p2.x.toFixed(1),
            y2: p2.y.toFixed(1),
            stroke: entry.item.color,
            "stroke-width": "1.6",
            "stroke-dasharray": "6 4",
          });
        }
      }

      drawMarkerShape(
        this.#handleGroup,
        "circle",
        pt.x,
        pt.y,
        6.5,
        entry.item.color,
        "#ffffff",
        2,
      );
      this.#handleTargets.push({
        kind: "polarTangent",
        itemId: tg.id,
        functionId: tg.functionId,
        sx: pt.x,
        sy: pt.y,
        radius: 15,
      });

      const parts: string[] = [];
      if (tg.showCoords) {
        parts.push(
          `r=${formatValue(deriv.r, 2)}, θ=${formatAngle(tg.theta, this.#state.angleUnit)}`,
        );
      }
      if (tg.showDerivative) {
        if (!deriv.differentiable) {
          parts.push(deriv.reason ?? "Non-diff");
        } else if (deriv.vertical) {
          parts.push("vertical");
        } else if (deriv.slope !== null) {
          parts.push(`dy/dx=${formatValue(deriv.slope, 3)}`);
        }
      }
      if (parts.length > 0) {
        drawCallout(
          this.#handleGroup,
          parts.join(" · "),
          pt.x + 10,
          pt.y - 10,
          "left",
          "bottom",
          labelColor,
          labelBg,
          10.5,
          entry.item.color,
        );
      }
    }
  }

  #renderBivariateIntegrationOverlays() {
    if (!this.#state || !this.#compiled) return;
    const selected = this.#state.selectedIntegrationHandle ?? null;
    const labelColor = rgbaCss(this.#palette.labelText);
    const labelBg = rgbaCss(this.#palette.labelBg);
    const paramValues = this.#state.paramValues;

    const toPointsStr = (pts: { x: number; y: number }[]) =>
      pts
        .map((p) => {
          const s = worldToScreen(p.x, p.y, this.#transform);
          return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
        })
        .join(" ");

    const drawRegion = (
      ov: BivariateIntegrationOverlay2D,
      reg: NonNullable<BivariateIntegrationOverlay2D["double"]>,
      fillColor: string,
      strokeColor: string,
      kindPrefix: "double" | "surface",
    ) => {
      for (const poly of reg.fillPolygons) {
        if (poly.length < 3) continue;
        addChildElement(this.#handleGroup, "polygon", {
          points: toPointsStr(poly),
          fill: fillColor,
          stroke: "none",
          "pointer-events": "none",
        });
      }
      if (reg.outline.length >= 2) {
        addChildElement(
          this.#handleGroup,
          reg.closed ? "polygon" : "polyline",
          {
            points: toPointsStr(reg.outline),
            fill: "none",
            stroke: strokeColor,
            "stroke-width": "2.2",
            "stroke-linejoin": "round",
            "pointer-events": "none",
          },
        );
      }
      reg.vertices.forEach((v, idx) => {
        const s = worldToScreen(v.x, v.y, this.#transform);
        const h: BivariateIntegrationHandle =
          kindPrefix === "double"
            ? { kind: "doublePolyVertex", itemId: ov.itemId, index: idx }
            : { kind: "surfacePolyVertex", itemId: ov.itemId, index: idx };
        const isSel = isSameBivariateIntegrationHandle(selected, h);
        addChildElement(this.#handleGroup, "circle", {
          cx: s.x.toFixed(1),
          cy: s.y.toFixed(1),
          r: isSel ? "7" : "5.2",
          fill: strokeColor,
          stroke: "#ffffff",
          "stroke-width": isSel ? "2.2" : "1.5",
        });
        this.#handleTargets.push({
          kind: "bivariateIntegration",
          itemId: `${kindPrefix}Poly:${idx}`,
          functionId: ov.itemId,
          integrationHandle: h,
          sx: s.x,
          sy: s.y,
          radius: 13,
        });
      });
      for (const rc of reg.rectCorners) {
        const s = worldToScreen(rc.x, rc.y, this.#transform);
        const h: BivariateIntegrationHandle =
          kindPrefix === "double"
            ? { kind: "doubleRectCorner", itemId: ov.itemId, corner: rc.corner }
            : {
                kind: "surfaceRectCorner",
                itemId: ov.itemId,
                corner: rc.corner,
              };
        const isSel = isSameBivariateIntegrationHandle(selected, h);
        const r = isSel ? 5.8 : 4.2;
        addChildElement(this.#handleGroup, "polygon", {
          points: `${s.x.toFixed(1)},${(s.y - r).toFixed(1)} ${(s.x + r).toFixed(1)},${s.y.toFixed(1)} ${s.x.toFixed(1)},${(s.y + r).toFixed(1)} ${(s.x - r).toFixed(1)},${s.y.toFixed(1)}`,
          fill: strokeColor,
          stroke: "#ffffff",
          "stroke-width": isSel ? "2" : "1.4",
        });
        this.#handleTargets.push({
          kind: "bivariateIntegration",
          itemId: `${kindPrefix}Rect:${rc.corner}`,
          functionId: ov.itemId,
          integrationHandle: h,
          sx: s.x,
          sy: s.y,
          radius: 13,
        });
      }
    };

    for (const entry of this.#compiled.contours) {
      if (
        !entry.item.visible ||
        !hasAnyBivariateIntegrationEnabled(entry.item.integration)
      ) {
        continue;
      }
      const ov = buildBivariateIntegrationOverlayGeometry(
        entry.item.id,
        entry.item.integration,
        paramValues,
      );
      if (!ov) continue;

      if (ov.double) {
        drawRegion(
          ov,
          ov.double,
          BIVARIATE_INTEGRATION_COLORS.doubleFill,
          BIVARIATE_INTEGRATION_COLORS.doubleStroke,
          "double",
        );
      }
      if (ov.surface) {
        drawRegion(
          ov,
          ov.surface,
          BIVARIATE_INTEGRATION_COLORS.surfaceFill,
          BIVARIATE_INTEGRATION_COLORS.surfaceStroke,
          "surface",
        );
      }
      if (ov.line) {
        if (ov.line.basePath.length >= 2) {
          addChildElement(this.#handleGroup, "polyline", {
            points: toPointsStr(ov.line.basePath),
            fill: "none",
            stroke: BIVARIATE_INTEGRATION_COLORS.lineBase,
            "stroke-opacity": "0.45",
            "stroke-width": "1.8",
            "stroke-linejoin": "round",
            "pointer-events": "none",
          });
        }
        if (ov.line.activePath.length >= 2) {
          addChildElement(this.#handleGroup, "polyline", {
            points: toPointsStr(ov.line.activePath),
            fill: "none",
            stroke: BIVARIATE_INTEGRATION_COLORS.lineActive,
            "stroke-width": "3.2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "pointer-events": "none",
          });
        }
        ov.line.vertices.forEach((v, idx) => {
          const s = worldToScreen(v.x, v.y, this.#transform);
          const h: BivariateIntegrationHandle = {
            kind: "lineVertex",
            itemId: ov.itemId,
            index: idx,
          };
          const isSel = isSameBivariateIntegrationHandle(selected, h);
          addChildElement(this.#handleGroup, "circle", {
            cx: s.x.toFixed(1),
            cy: s.y.toFixed(1),
            r: isSel ? "7" : "5.2",
            fill: BIVARIATE_INTEGRATION_COLORS.lineBase,
            stroke: "#ffffff",
            "stroke-width": isSel ? "2.2" : "1.5",
          });
          this.#handleTargets.push({
            kind: "bivariateIntegration",
            itemId: `lineVertex:${idx}`,
            functionId: ov.itemId,
            integrationHandle: h,
            sx: s.x,
            sy: s.y,
            radius: 13,
          });
        });
        for (const bound of ["a", "b"] as const) {
          const bp = bound === "a" ? ov.line.boundA : ov.line.boundB;
          if (!bp) continue;
          const s = worldToScreen(bp.x, bp.y, this.#transform);
          const h: BivariateIntegrationHandle = {
            kind: "lineBound",
            itemId: ov.itemId,
            bound,
          };
          const isSel = isSameBivariateIntegrationHandle(selected, h);
          const r = isSel ? 7.2 : 5.8;
          const col =
            bound === "a"
              ? BIVARIATE_INTEGRATION_COLORS.boundA
              : BIVARIATE_INTEGRATION_COLORS.boundB;
          addChildElement(this.#handleGroup, "polygon", {
            points: `${s.x.toFixed(1)},${(s.y - r).toFixed(1)} ${(s.x + r).toFixed(1)},${s.y.toFixed(1)} ${s.x.toFixed(1)},${(s.y + r).toFixed(1)} ${(s.x - r).toFixed(1)},${s.y.toFixed(1)}`,
            fill: col,
            stroke: "#ffffff",
            "stroke-width": isSel ? "2.2" : "1.6",
          });
          drawCallout(
            this.#handleGroup,
            bound === "a" ? "A" : "B",
            s.x,
            s.y - 11,
            "center",
            "bottom",
            labelColor,
            labelBg,
            10,
            col,
          );
          this.#handleTargets.push({
            kind: "bivariateIntegration",
            itemId: `lineBound:${bound}`,
            functionId: ov.itemId,
            integrationHandle: h,
            sx: s.x,
            sy: s.y,
            radius: 15,
          });
        }
      }
    }
  }

  #renderBivariateInspectionPoints() {
    if (!this.#state || !this.#compiled) return;
    const labelBg = rgbaCss(this.#palette.labelBg);
    const labelColor = rgbaCss(this.#palette.labelText);
    const sel = this.#state.selectedInspectionPoint;

    for (const entry of this.#compiled.contours) {
      if (
        !entry.item.visible ||
        !entry.fn ||
        !isBivariateDiffEnabled(entry.item)
      ) {
        continue;
      }
      const pts = entry.item.inspectionPoints;
      if (!pts || pts.length === 0) continue;

      for (const pt of pts) {
        if (!pt.visible) continue;
        const s = worldToScreen(pt.x, pt.y, this.#transform);
        if (
          s.x < -36 ||
          s.x > this.#width + 36 ||
          s.y < -36 ||
          s.y > this.#height + 36
        ) {
          continue;
        }
        const isSel =
          sel?.functionId === entry.item.id && sel?.pointId === pt.id;
        const res = evaluateBivariateDiff(entry.fn, pt.x, pt.y);

        if (
          res.valid &&
          res.fx !== null &&
          res.fy !== null &&
          res.gradNorm !== null &&
          res.gradNorm > 1e-6
        ) {
          const arrow = computeInspectArrowScreen(
            s.x,
            s.y,
            res.fx,
            res.fy,
            this.#transform.scaleX,
            this.#transform.scaleY,
          );
          if (arrow) {
            const dArrow =
              `M${arrow.x1.toFixed(1)},${arrow.y1.toFixed(1)}L${arrow.x2.toFixed(1)},${arrow.y2.toFixed(1)}` +
              `M${arrow.wing1X.toFixed(1)},${arrow.wing1Y.toFixed(1)}` +
              `L${arrow.x2.toFixed(1)},${arrow.y2.toFixed(1)}` +
              `L${arrow.wing2X.toFixed(1)},${arrow.wing2Y.toFixed(1)}`;
            addChildElement(this.#handleGroup, "path", {
              d: dArrow,
              fill: "none",
              stroke: "rgba(255,255,255,0.88)",
              "stroke-width": "4.6",
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            });
            addChildElement(this.#handleGroup, "path", {
              d: dArrow,
              fill: "none",
              stroke: pt.color,
              "stroke-width": "2.4",
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            });
          }
        }

        if (isSel) {
          addChildElement(this.#handleGroup, "circle", {
            cx: s.x.toFixed(1),
            cy: s.y.toFixed(1),
            r: "9.5",
            fill: pt.color,
            "fill-opacity": "0.18",
            stroke: pt.color,
            "stroke-width": "1.6",
          });
        }
        addChildElement(this.#handleGroup, "circle", {
          cx: s.x.toFixed(1),
          cy: s.y.toFixed(1),
          r: "5.8",
          fill: pt.color,
          stroke: "#ffffff",
          "stroke-width": "2",
        });

        this.#handleTargets.push({
          kind: "bivariateInspect",
          itemId: pt.id,
          functionId: entry.item.id,
          sx: s.x,
          sy: s.y,
          radius: 15,
        });

        const readout = formatDiffCompactReadout(pt.label, res);
        drawCallout(
          this.#handleGroup,
          readout,
          s.x + 10,
          s.y - 10,
          s.x > this.#width - 170 ? "right" : "left",
          s.y < 36 ? "top" : "bottom",
          labelColor,
          labelBg,
          10.5,
          pt.color,
        );
      }
    }

    for (const entry of this.#compiled.quivers) {
      if (!entry.item.visible || !entry.pFn || !entry.qFn) continue;
      const pts = entry.item.inspectionPoints;
      if (!pts || pts.length === 0) continue;

      for (const pt of pts) {
        if (!pt.visible) continue;
        const s = worldToScreen(pt.x, pt.y, this.#transform);
        if (
          s.x < -36 ||
          s.x > this.#width + 36 ||
          s.y < -36 ||
          s.y > this.#height + 36
        ) {
          continue;
        }
        const isSel =
          sel?.functionId === entry.item.id && sel?.pointId === pt.id;
        const res = evaluateVectorFieldInspect(
          entry.pFn,
          entry.qFn,
          pt.x,
          pt.y,
        );

        if (res.valid && res.p !== null && res.q !== null) {
          const arrow = computeInspectArrowScreen(
            s.x,
            s.y,
            res.p,
            res.q,
            this.#transform.scaleX,
            this.#transform.scaleY,
          );
          if (arrow) {
            const dArrow =
              `M${arrow.x1.toFixed(1)},${arrow.y1.toFixed(1)}L${arrow.x2.toFixed(1)},${arrow.y2.toFixed(1)}` +
              `M${arrow.wing1X.toFixed(1)},${arrow.wing1Y.toFixed(1)}` +
              `L${arrow.x2.toFixed(1)},${arrow.y2.toFixed(1)}` +
              `L${arrow.wing2X.toFixed(1)},${arrow.wing2Y.toFixed(1)}`;
            addChildElement(this.#handleGroup, "path", {
              d: dArrow,
              fill: "none",
              stroke: "rgba(255,255,255,0.88)",
              "stroke-width": "4.6",
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            });
            addChildElement(this.#handleGroup, "path", {
              d: dArrow,
              fill: "none",
              stroke: pt.color,
              "stroke-width": "2.4",
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            });
          }
        }

        if (isSel) {
          addChildElement(this.#handleGroup, "circle", {
            cx: s.x.toFixed(1),
            cy: s.y.toFixed(1),
            r: "9.5",
            fill: pt.color,
            "fill-opacity": "0.18",
            stroke: pt.color,
            "stroke-width": "1.6",
          });
        }
        addChildElement(this.#handleGroup, "circle", {
          cx: s.x.toFixed(1),
          cy: s.y.toFixed(1),
          r: "5.8",
          fill: pt.color,
          stroke: "#ffffff",
          "stroke-width": "2",
        });

        this.#handleTargets.push({
          kind: "bivariateInspect",
          itemId: pt.id,
          functionId: entry.item.id,
          sx: s.x,
          sy: s.y,
          radius: 15,
        });

        const readout = formatVectorFieldCompactReadout(pt.label, res);
        drawCallout(
          this.#handleGroup,
          readout,
          s.x + 10,
          s.y - 10,
          s.x > this.#width - 230 ? "right" : "left",
          s.y < 36 ? "top" : "bottom",
          labelColor,
          labelBg,
          10.5,
          pt.color,
        );
      }
    }
  }

  #renderOdeHandlesAndEquilibria() {
    if (
      !this.#state ||
      !this.#compiled ||
      this.#state.coordMode !== "cartesian"
    ) {
      return;
    }
    const bounds = getWorldBounds(this.#transform, this.#width, this.#height);
    const labelBg = rgbaCss(this.#palette.labelBg);
    const labelColor = rgbaCss(this.#palette.labelText);
    const bgCss = rgbaCss(this.#palette.background);
    const selIC = this.#state.selectedOdeIC;
    const selEq = this.#state.selectedEquilibrium;
    const hovEq = this.#hoveredEquilibrium;

    // 1. Stability-coded equilibrium shapes (compact label on hover or selection)
    for (const entry of this.#compiled.quivers) {
      const dynSys = entry.item.dynamicalSystem
        ? resolveVectorFieldDynamicalSystem(entry.item.dynamicalSystem)
        : null;
      if (
        !entry.item.visible ||
        !dynSys?.enabled ||
        !dynSys.showEquilibria ||
        !entry.pFn ||
        !entry.qFn
      ) {
        continue;
      }
      const eqs = findEquilibria(entry.pFn, entry.qFn, bounds);
      eqs.forEach((eq, idx) => {
        const s = worldToScreen(eq.x, eq.y, this.#transform);
        if (
          s.x < -20 ||
          s.x > this.#width + 20 ||
          s.y < -20 ||
          s.y > this.#height + 20
        ) {
          return;
        }
        const color = EQUILIBRIUM_COLORS[eq.category];
        const isSel = selEq?.itemId === entry.item.id && selEq?.eqIndex === idx;
        const isHov = hovEq?.itemId === entry.item.id && hovEq?.eqIndex === idx;

        if (isSel || isHov) {
          addChildElement(this.#handleGroup, "circle", {
            cx: s.x.toFixed(1),
            cy: s.y.toFixed(1),
            r: "10.5",
            fill: color,
            "fill-opacity": isSel ? "0.2" : "0.12",
            stroke: color,
            "stroke-width": isSel ? "1.6" : "1.1",
          });
        }

        if (eq.category === "stable") {
          addChildElement(this.#handleGroup, "circle", {
            cx: s.x.toFixed(1),
            cy: s.y.toFixed(1),
            r: "6.2",
            fill: color,
            stroke: bgCss,
            "stroke-width": "2",
          });
        } else if (eq.category === "unstable") {
          addChildElement(this.#handleGroup, "circle", {
            cx: s.x.toFixed(1),
            cy: s.y.toFixed(1),
            r: "6.2",
            fill: bgCss,
            stroke: color,
            "stroke-width": "2.4",
          });
        } else if (eq.category === "saddle") {
          const half = 7.2;
          addChildElement(this.#handleGroup, "polygon", {
            points: `${s.x.toFixed(1)},${(s.y - half).toFixed(1)} ${(s.x + half).toFixed(1)},${s.y.toFixed(1)} ${s.x.toFixed(1)},${(s.y + half).toFixed(1)} ${(s.x - half).toFixed(1)},${s.y.toFixed(1)}`,
            fill: color,
            "fill-opacity": "0.22",
            stroke: color,
            "stroke-width": "2",
            "stroke-linejoin": "round",
          });
        } else {
          const half = 5.8;
          addChildElement(this.#handleGroup, "rect", {
            x: (s.x - half).toFixed(1),
            y: (s.y - half).toFixed(1),
            width: (half * 2).toFixed(1),
            height: (half * 2).toFixed(1),
            fill: bgCss,
            stroke: color,
            "stroke-width": "2.2",
          });
        }

        this.#eqTargets.push({
          itemId: entry.item.id,
          eqIndex: idx,
          sx: s.x,
          sy: s.y,
          radius: 13,
        });

        if (isSel || isHov) {
          drawCallout(
            this.#handleGroup,
            formatEquilibriumCompactReadout(eq),
            s.x + 12,
            s.y - 12,
            s.x > this.#width - 230 ? "right" : "left",
            s.y < 36 ? "top" : "bottom",
            labelColor,
            labelBg,
            10.5,
            color,
          );
        }
      });
    }

    // 1b. Discrete Map stability-coded fixed & periodic point shapes
    const selPo = this.#state.selectedPeriodicOrbit;
    const hovPo = this.#hoveredPeriodicOrbit;
    for (const entry of this.#compiled.discreteMaps) {
      if (
        !entry.item.visible ||
        !entry.item.periodic?.enabled ||
        !entry.xFn ||
        !entry.yFn
      ) {
        continue;
      }
      const precomputedPeriodic =
        this.#state.discreteMapPeriodic?.[entry.item.id];
      const orbits = precomputedPeriodic
        ? precomputedPeriodic
        : findPeriodicOrbits(
            entry.xFn,
            entry.yFn,
            bounds,
            entry.item.periodic.maxPeriod,
            entry.item.escapeRadius,
            entry.item.initialConditions.map((ic) => ({ x: ic.x, y: ic.y })),
          );
      for (const po of orbits) {
        const color = DISCRETE_STABILITY_COLORS[po.category];
        const isSel =
          selPo?.itemId === entry.item.id && selPo?.orbitId === po.id;
        const isHov =
          hovPo?.itemId === entry.item.id && hovPo?.orbitId === po.id;

        if ((isSel || isHov) && po.points.length > 1) {
          const cycleD =
            po.points
              .map((p, idx) => {
                const sp = worldToScreen(p.x, p.y, this.#transform);
                return `${idx === 0 ? "M" : "L"}${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
              })
              .join("") + "Z";
          addChildElement(this.#handleGroup, "path", {
            d: cycleD,
            fill: "none",
            stroke: color,
            "stroke-opacity": "0.55",
            "stroke-width": "1.3",
            "stroke-dasharray": "4 3",
          });
        }

        po.points.forEach((pt, pIdx) => {
          const s = worldToScreen(pt.x, pt.y, this.#transform);
          if (
            s.x < -20 ||
            s.x > this.#width + 20 ||
            s.y < -20 ||
            s.y > this.#height + 20
          ) {
            return;
          }
          if (isSel || isHov) {
            addChildElement(this.#handleGroup, "circle", {
              cx: s.x.toFixed(1),
              cy: s.y.toFixed(1),
              r: "10.5",
              fill: color,
              "fill-opacity": isSel ? "0.2" : "0.12",
              stroke: color,
              "stroke-width": isSel ? "1.6" : "1.1",
            });
          }
          if (po.category === "sink") {
            addChildElement(this.#handleGroup, "circle", {
              cx: s.x.toFixed(1),
              cy: s.y.toFixed(1),
              r: "5.8",
              fill: color,
              stroke: bgCss,
              "stroke-width": "1.8",
            });
          } else if (po.category === "source") {
            addChildElement(this.#handleGroup, "circle", {
              cx: s.x.toFixed(1),
              cy: s.y.toFixed(1),
              r: "5.8",
              fill: bgCss,
              stroke: color,
              "stroke-width": "2.3",
            });
          } else if (po.category === "saddle") {
            const half = 6.8;
            addChildElement(this.#handleGroup, "polygon", {
              points: `${s.x.toFixed(1)},${(s.y - half).toFixed(1)} ${(s.x + half).toFixed(1)},${s.y.toFixed(1)} ${s.x.toFixed(1)},${(s.y + half).toFixed(1)} ${(s.x - half).toFixed(1)},${s.y.toFixed(1)}`,
              fill: color,
              "fill-opacity": "0.22",
              stroke: color,
              "stroke-width": "2",
              "stroke-linejoin": "round",
            });
          } else {
            const half = 5.4;
            addChildElement(this.#handleGroup, "rect", {
              x: (s.x - half).toFixed(1),
              y: (s.y - half).toFixed(1),
              width: (half * 2).toFixed(1),
              height: (half * 2).toFixed(1),
              fill: bgCss,
              stroke: color,
              "stroke-width": "2.1",
            });
          }

          this.#discretePeriodicTargets.push({
            itemId: entry.item.id,
            orbitId: po.id,
            orbit: po,
            sx: s.x,
            sy: s.y,
            radius: 13,
          });

          if (pIdx === 0 && (isSel || isHov)) {
            drawCallout(
              this.#handleGroup,
              formatDiscreteMultiplierReadout(po),
              s.x + 12,
              s.y - 12,
              s.x > this.#width - 250 ? "right" : "left",
              s.y < 36 ? "top" : "bottom",
              labelColor,
              labelBg,
              10.5,
              color,
            );
          } else if (pIdx === 0 && entry.item.periodic.showLabels) {
            drawCallout(
              this.#handleGroup,
              po.period > 1 ? `${po.label}(p=${po.period})` : po.label,
              s.x + 9,
              s.y - 9,
              s.x > this.#width - 140 ? "right" : "left",
              s.y < 32 ? "top" : "bottom",
              labelColor,
              labelBg,
              10,
              color,
            );
          }
        });
      }
    }

    // 2. Draggable Initial Condition handles
    const odeItems: Array<{
      id: string;
      initialConditions: Array<{
        id: string;
        label: string;
        x: number;
        y: number;
        color: string;
        visible: boolean;
      }>;
    }> = [
      ...this.#compiled.scalarOdes
        .filter(
          (e) =>
            e.item.visible &&
            e.fn &&
            e.item.ode?.enabled &&
            e.item.ode.showSolutions,
        )
        .map((e) => ({
          id: e.item.id,
          initialConditions: e.item.ode?.initialConditions ?? [],
        })),
      ...this.#compiled.higherOrderOdes
        .filter((e) => e.item.visible)
        .map((e) => {
          const effectiveOrder = e.parsed.hasExplicitLhs
            ? e.parsed.order
            : clampOdeOrder(e.item.order);
          const [phaseX, phaseY] = clampPhaseAxes(
            e.item.phaseAxes,
            effectiveOrder,
          );
          const isPhaseOnly =
            e.item.viewMode === "phase" && effectiveOrder >= 2;
          return {
            id: e.item.id,
            initialConditions: e.item.initialConditions.map((ic) => {
              const vals = resizeHigherOrderValues(ic.values, effectiveOrder);
              return {
                id: ic.id,
                label: ic.label,
                x: isPhaseOnly ? vals[phaseX] : ic.x0,
                y: isPhaseOnly ? vals[phaseY] : vals[0],
                color: ic.color,
                visible: ic.visible,
              };
            }),
          };
        }),
      ...this.#compiled.quivers
        .filter((e) => {
          if (!e.item.visible || !e.pFn || !e.qFn) return false;
          const dynSys = e.item.dynamicalSystem;
          return Boolean(dynSys?.enabled && dynSys.showTrajectories);
        })
        .map((e) => ({
          id: e.item.id,
          initialConditions: e.item.dynamicalSystem?.initialConditions ?? [],
        })),
      ...this.#compiled.discreteMaps
        .filter((e) => e.item.visible && e.xFn && e.yFn)
        .map((e) => ({
          id: e.item.id,
          initialConditions: e.item.initialConditions,
        })),
    ];

    for (const ode of odeItems) {
      for (const ic of ode.initialConditions) {
        if (!ic.visible) continue;
        const s = worldToScreen(ic.x, ic.y, this.#transform);
        if (
          s.x < -28 ||
          s.x > this.#width + 28 ||
          s.y < -28 ||
          s.y > this.#height + 28
        ) {
          continue;
        }
        const isSel = selIC?.itemId === ode.id && selIC?.icId === ic.id;
        if (isSel) {
          addChildElement(this.#handleGroup, "circle", {
            cx: s.x.toFixed(1),
            cy: s.y.toFixed(1),
            r: "9.5",
            fill: ic.color,
            "fill-opacity": "0.2",
            stroke: ic.color,
            "stroke-width": "1.6",
          });
        }
        addChildElement(this.#handleGroup, "circle", {
          cx: s.x.toFixed(1),
          cy: s.y.toFixed(1),
          r: "5.2",
          fill: ic.color,
          stroke: "#ffffff",
          "stroke-width": "2",
        });

        this.#handleTargets.push({
          kind: "odeIC",
          itemId: ic.id,
          functionId: ode.id,
          sx: s.x,
          sy: s.y,
          radius: 14,
        });

        const text = isSel
          ? `${ic.label} (${formatValue(ic.x, 2)}, ${formatValue(ic.y, 2)})`
          : ic.label;
        drawCallout(
          this.#handleGroup,
          text,
          s.x + 9,
          s.y - 9,
          s.x > this.#width - 140 ? "right" : "left",
          s.y < 32 ? "top" : "bottom",
          labelColor,
          labelBg,
          10.5,
          ic.color,
        );
      }
    }
  }

  #renderCriticalPoints() {
    if (!this.#state || !this.#compiled) return;
    const bounds = getWorldBounds(this.#transform, this.#width, this.#height);
    const labelBg = rgbaCss(this.#palette.labelBg);
    const labelColor = rgbaCss(this.#palette.labelText);

    if (this.#state.coordMode === "cartesian") {
      const fnMap = new Map(this.#compiled.real.map((e) => [e.item.id, e]));
      const ringStroke = rgbaCss(this.#palette.background);

      // Stationary points & extrema (▲ max, ▼ min, hollow amber ◇ degenerate stationary)
      for (const ex of this.#state.extrema) {
        if (!ex.enabled) continue;
        const entry = fnMap.get(ex.functionId);
        if (!entry?.fn || !entry.item.visible) continue;
        const pts = findExtrema(entry.fn, bounds.xMin, bounds.xMax, 520, 40);
        const fnColor = entry.item.color;
        for (const pt of pts) {
          const s = worldToScreen(pt.x, pt.y, this.#transform);
          if (
            s.x < -12 ||
            s.x > this.#width + 12 ||
            s.y < -12 ||
            s.y > this.#height + 12
          ) {
            continue;
          }
          const isStationary = pt.kind === "stationary";
          const isMax = pt.kind === "max";
          drawMarkerShape(
            this.#criticalGroup,
            isStationary ? "diamond" : isMax ? "up" : "down",
            s.x,
            s.y,
            isStationary ? 6.8 : 6.5,
            isStationary ? ringStroke : fnColor,
            isStationary ? "#d97706" : ringStroke,
            isStationary ? 2.4 : 1.8,
          );
          if (ex.showCoords) {
            const ly =
              isMax || isStationary
                ? s.y < 30
                  ? s.y + 12
                  : s.y - 12
                : s.y > this.#height - 30
                  ? s.y - 12
                  : s.y + 12;
            const lx = Math.max(66, Math.min(this.#width - 66, s.x));
            const tag = isStationary
              ? "◇ stat (deg.)"
              : pt.degenerate
                ? `${isMax ? "▲ max" : "▼ min"} (deg.)`
                : isMax
                  ? "▲ max"
                  : "▼ min";
            drawCallout(
              this.#criticalGroup,
              `${tag} (${formatValue(pt.x, 2)}, ${formatValue(pt.y, 2)})`,
              lx,
              ly,
              "center",
              ly < s.y ? "bottom" : "top",
              labelColor,
              labelBg,
              10,
              isStationary ? "#d97706" : fnColor,
            );
          }
        }
      }

      // Inflection points (distinct violet cross markers)
      const inflectionColor = "#9333ea";
      for (const inf of this.#state.inflections) {
        if (!inf.enabled) continue;
        const entry = fnMap.get(inf.functionId);
        if (!entry?.fn || !entry.item.visible) continue;
        const pts = findInflections(
          entry.fn,
          bounds.xMin,
          bounds.xMax,
          520,
          40,
        );
        for (const pt of pts) {
          const s = worldToScreen(pt.x, pt.y, this.#transform);
          if (
            s.x < -12 ||
            s.x > this.#width + 12 ||
            s.y < -12 ||
            s.y > this.#height + 12
          ) {
            continue;
          }
          drawMarkerShape(
            this.#criticalGroup,
            "cross",
            s.x,
            s.y,
            7.0,
            inflectionColor,
            ringStroke,
            2.1,
          );
          if (inf.showCoords) {
            const ly = s.y < 30 ? s.y + 12 : s.y - 12;
            const lx = Math.max(68, Math.min(this.#width - 68, s.x));
            const extra = pt.secondDerivativeDefined ? "" : " f'' undef";
            drawCallout(
              this.#criticalGroup,
              `✕ inflect (${formatValue(pt.x, 2)}, ${formatValue(pt.y, 2)})${extra}`,
              lx,
              ly,
              "center",
              ly < s.y ? "bottom" : "top",
              labelColor,
              labelBg,
              10,
              inflectionColor,
            );
          }
        }
      }

      // Roots (square markers on x-axis)
      for (const rt of this.#state.roots) {
        if (!rt.enabled) continue;
        const entry = fnMap.get(rt.functionId);
        if (!entry?.fn || !entry.item.visible) continue;
        const pts = findRoots(entry.fn, bounds.xMin, bounds.xMax, 520, 40);
        const fnColor = entry.item.color;
        for (const pt of pts) {
          const s = worldToScreen(pt.x, 0, this.#transform);
          if (
            s.x < -12 ||
            s.x > this.#width + 12 ||
            s.y < -12 ||
            s.y > this.#height + 12
          ) {
            continue;
          }
          drawMarkerShape(
            this.#criticalGroup,
            "square",
            s.x,
            s.y,
            5.5,
            fnColor,
            ringStroke,
            1.8,
          );
          if (rt.showCoords) {
            const ly = s.y > this.#height - 42 ? s.y - 12 : s.y + 24;
            const lx = Math.max(44, Math.min(this.#width - 44, s.x));
            drawCallout(
              this.#criticalGroup,
              `(${formatValue(pt.x, 2)}, 0)`,
              lx,
              ly,
              "center",
              ly < s.y ? "bottom" : "top",
              labelColor,
              labelBg,
              10,
              fnColor,
            );
          }
        }
      }

      // Intersections between two functions (diamond markers, blended color)
      for (const ix of this.#state.intersections) {
        if (!ix.enabled) continue;
        const entryA = fnMap.get(ix.functionIdA);
        const entryB = fnMap.get(ix.functionIdB);
        if (
          !entryA?.fn ||
          !entryB?.fn ||
          !entryA.item.visible ||
          !entryB.item.visible
        ) {
          continue;
        }
        const pts = findIntersections(
          entryA.fn,
          entryB.fn,
          bounds.xMin,
          bounds.xMax,
          520,
          40,
        );
        const mixColor = rgbaCss(
          mixRgba(
            hexToRgba(entryA.item.color, 1),
            hexToRgba(entryB.item.color, 1),
            0.5,
          ),
        );
        for (const pt of pts) {
          const s = worldToScreen(pt.x, pt.y, this.#transform);
          if (
            s.x < -12 ||
            s.x > this.#width + 12 ||
            s.y < -12 ||
            s.y > this.#height + 12
          ) {
            continue;
          }
          drawMarkerShape(
            this.#criticalGroup,
            "diamond",
            s.x,
            s.y,
            6.5,
            mixColor,
            ringStroke,
            1.9,
          );
          if (ix.showCoords) {
            const ly = s.y < 30 ? s.y + 12 : s.y - 12;
            const lx = Math.max(52, Math.min(this.#width - 52, s.x));
            drawCallout(
              this.#criticalGroup,
              `(${formatValue(pt.x, 2)}, ${formatValue(pt.y, 2)})`,
              lx,
              ly,
              "center",
              ly < s.y ? "bottom" : "top",
              labelColor,
              labelBg,
              10,
              mixColor,
            );
          }
        }
      }
    } else {
      const fnMap = new Map(this.#compiled.polar.map((e) => [e.item.id, e]));
      for (const ex of this.#state.polarExtrema) {
        if (!ex.enabled) continue;
        const entry = fnMap.get(ex.functionId);
        if (!entry?.fn || !entry.item.visible) continue;
        const t0 = toRadians(entry.item.thetaMin, this.#state.angleUnit);
        const t1 = toRadians(entry.item.thetaMax, this.#state.angleUnit);
        const pts = findPolarExtrema(entry.fn, t0, t1, this.#state.angleUnit);
        for (const pt of pts) {
          const s = worldToScreen(pt.x, pt.y, this.#transform);
          if (
            s.x < -12 ||
            s.x > this.#width + 12 ||
            s.y < -12 ||
            s.y > this.#height + 12
          ) {
            continue;
          }
          const color = pt.kind === "max" ? "#d97706" : "#059669";
          drawMarkerShape(
            this.#criticalGroup,
            pt.kind === "max" ? "up" : "down",
            s.x,
            s.y,
            6.5,
            color,
            "#ffffff",
            1.6,
          );
          if (ex.showCoords) {
            drawCallout(
              this.#criticalGroup,
              `${pt.kind === "max" ? "▲" : "▼"} r=${formatValue(pt.r, 2)} θ=${formatAngle(pt.theta, this.#state.angleUnit)}`,
              s.x,
              s.y - 10,
              "center",
              "bottom",
              labelColor,
              labelBg,
              10,
              color,
            );
          }
        }
      }
    }

    // 2D scalar f(x,y) critical points (shared across Cartesian and Polar)
    const ringStroke2d = rgbaCss(this.#palette.background);
    const hovCp = this.#state.hoveredCriticalPoint2d ?? null;
    for (const entry of this.#compiled.contours) {
      if (
        !entry.item.visible ||
        !isBivariateDiffEnabled(entry.item) ||
        !entry.item.detectCriticalPoints
      ) {
        continue;
      }
      const cps = this.#state.criticalPoints2d?.get(entry.item.id);
      if (!cps || cps.length === 0) continue;
      for (const cp of cps) {
        const s = worldToScreen(cp.x, cp.y, this.#transform);
        if (
          s.x < -20 ||
          s.x > this.#width + 20 ||
          s.y < -20 ||
          s.y > this.#height + 20
        ) {
          continue;
        }
        this.#criticalPointTargets.push({
          itemId: entry.item.id,
          cpId: cp.id,
          sx: s.x,
          sy: s.y,
        });
        const isHov = hovCp?.itemId === entry.item.id && hovCp?.cpId === cp.id;
        const fill =
          cp.kind === "max"
            ? "#10b973"
            : cp.kind === "min"
              ? "#2685f2"
              : cp.kind === "saddle"
                ? "#f29e1f"
                : "#9999a3";
        const shape =
          cp.kind === "max" ? "up" : cp.kind === "min" ? "down" : "diamond";
        if (isHov) {
          addChildElement(this.#criticalGroup, "circle", {
            cx: s.x.toFixed(2),
            cy: s.y.toFixed(2),
            r: "10.5",
            fill: "#ffe640",
            "fill-opacity": "0.24",
            stroke: "#ffe033",
            "stroke-width": "1.8",
          });
        }
        drawMarkerShape(
          this.#criticalGroup,
          shape,
          s.x,
          s.y,
          isHov ? 7.2 : 5.8,
          fill,
          isHov ? "#ffeb59" : ringStroke2d,
          1.8,
        );
        if (isHov) {
          const ly = s.y < 32 ? s.y + 14 : s.y - 14;
          const lx = Math.max(82, Math.min(this.#width - 82, s.x));
          const suffix =
            cp.reason === "undefined-gradient" ? " (∇f undef)" : "";
          drawCallout(
            this.#criticalGroup,
            `${cp.kind}${suffix} (${formatValue(cp.x, 2)}, ${formatValue(cp.y, 2)}, ${formatValue(cp.z, 2)})`,
            lx,
            ly,
            "center",
            ly < s.y ? "bottom" : "top",
            labelColor,
            labelBg,
            10.5,
            fill,
          );
        }
      }
    }
  }

  #renderCrosshair() {
    clearGroup(this.#crosshairGroup);
    if (!this.#state || !this.#pointerScreen || this.#ctrlHeld) return;

    const sx = this.#pointerScreen.x;
    const sy = this.#pointerScreen.y;
    const snap = this.#state.snapping.enabled
      ? this.#findNearestSnap(sx, sy, this.#state.snapping.thresholdPx)
      : null;
    this.#lastSnap = snap;
    void this.#lastSnap;

    const targetX = snap ? snap.screenX : sx;
    const targetY = snap ? snap.screenY : sy;
    const world = snap
      ? { x: snap.x, y: snap.y }
      : screenToWorld(targetX, targetY, this.#transform);
    const crosshairColor = rgbaCss(this.#palette.crosshair);
    const labelColor = rgbaCss(this.#palette.labelText);
    const labelBg = rgbaCss(this.#palette.labelBg);

    if (this.#state.coordMode === "polar") {
      const origin = worldToScreen(0, 0, this.#transform);
      const r = Math.hypot(world.x, world.y);
      addChildElement(this.#crosshairGroup, "ellipse", {
        cx: origin.x.toFixed(1),
        cy: origin.y.toFixed(1),
        rx: (r * this.#transform.scaleX).toFixed(1),
        ry: (r * this.#transform.scaleY).toFixed(1),
        fill: "none",
        stroke: crosshairColor,
        "stroke-width": "1",
        "stroke-dasharray": "4 4",
        opacity: "0.65",
        "pointer-events": "none",
      });
      addChildElement(this.#crosshairGroup, "line", {
        x1: origin.x.toFixed(1),
        y1: origin.y.toFixed(1),
        x2: targetX.toFixed(1),
        y2: targetY.toFixed(1),
        stroke: crosshairColor,
        "stroke-width": "1",
        "stroke-dasharray": "4 4",
        opacity: "0.75",
        "pointer-events": "none",
      });
    } else {
      addChildElement(this.#crosshairGroup, "line", {
        x1: targetX.toFixed(1),
        y1: "0",
        x2: targetX.toFixed(1),
        y2: `${this.#height}`,
        stroke: crosshairColor,
        "stroke-width": "1",
        "stroke-dasharray": "4 4",
        opacity: "0.65",
        "pointer-events": "none",
      });
      addChildElement(this.#crosshairGroup, "line", {
        x1: "0",
        y1: targetY.toFixed(1),
        x2: `${this.#width}`,
        y2: targetY.toFixed(1),
        stroke: crosshairColor,
        "stroke-width": "1",
        "stroke-dasharray": "4 4",
        opacity: "0.65",
        "pointer-events": "none",
      });
    }

    if (snap) {
      drawMarkerShape(
        this.#crosshairGroup,
        "circle",
        snap.screenX,
        snap.screenY,
        7.5,
        "none",
        rgbaCss(this.#palette.snapRing),
        2.2,
      );
      drawMarkerShape(
        this.#crosshairGroup,
        "circle",
        snap.screenX,
        snap.screenY,
        3.2,
        snap.color,
        "#ffffff",
        1,
      );
    }

    const showReadout = !snap || this.#state.snapping.showCoords;
    if (showReadout) {
      const coordText =
        this.#state.coordMode === "polar"
          ? formatDualCoords(
              world.x,
              world.y,
              this.#state.angleUnit,
              snap?.r !== undefined && snap?.theta !== undefined
                ? { r: snap.r, theta: snap.theta }
                : undefined,
            )
          : `(${formatValue(world.x, 3)}, ${formatValue(world.y, 3)})`;
      const text =
        snap?.label && this.#state.coordMode === "cartesian"
          ? `${snap.label} · ${coordText}`
          : coordText;

      const alignRight = targetX > this.#width - (snap?.label ? 220 : 170);
      const alignBottom = targetY > this.#height - 40;
      drawCallout(
        this.#crosshairGroup,
        text,
        alignRight ? targetX - 12 : targetX + 12,
        alignBottom ? targetY - 12 : targetY + 12,
        alignRight ? "right" : "left",
        alignBottom ? "bottom" : "top",
        labelColor,
        labelBg,
        10.5,
        snap ? snap.color : undefined,
      );
    }
  }

  #renderAxisScaleIndicator() {
    clearGroup(this.#axisScaleGroup);
    if (
      !this.#ctrlHeld ||
      !this.#pointerScreen ||
      !this.#state ||
      this.#activeDrag ||
      this.#width <= 0 ||
      this.#height <= 0
    ) {
      return;
    }

    const layout = this.#getAxisLayout2D();
    const { xAxisY, yAxisX } = getAxisScreenPositions2D(
      this.#transform,
      this.#width,
      this.#height,
      layout,
    );
    const axis = detectNearestAxis2D(
      this.#pointerScreen,
      this.#transform,
      this.#width,
      this.#height,
      layout,
    );
    const isX = axis === "x";
    const axisColor = isX ? "#ef4444" : "#10b981";
    const axisLabel = isX ? "X" : "Y";
    const badgeW = 118;
    const badgeX = Math.min(
      this.#width - badgeW - 10,
      Math.max(12, this.#pointerScreen.x + 16),
    );
    const badgeY = Math.min(
      this.#height - 32,
      Math.max(16, this.#pointerScreen.y - 26),
    );

    const drawArrow = (
      ax: number,
      ay: number,
      bx: number,
      by: number,
      headLen = 10,
    ) => {
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;
      const hl = Math.min(headLen, len * 0.45);
      const hw = hl * 0.45;
      addChildElement(this.#axisScaleGroup, "line", {
        x1: ax.toFixed(1),
        y1: ay.toFixed(1),
        x2: bx.toFixed(1),
        y2: by.toFixed(1),
        stroke: axisColor,
        "stroke-width": "2.2",
        "stroke-linecap": "round",
      });
      const p1x = bx - ux * hl + px * hw;
      const p1y = by - uy * hl + py * hw;
      const p2x = bx - ux * hl - px * hw;
      const p2y = by - uy * hl - py * hw;
      addChildElement(this.#axisScaleGroup, "polygon", {
        points: `${bx.toFixed(1)},${by.toFixed(1)} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}`,
        fill: axisColor,
      });
    };

    if (isX) {
      const ay = Math.max(8, Math.min(this.#height - 8, xAxisY));
      const x0 = 16;
      const x1 = Math.max(x0 + 24, this.#width - 16);
      const mx = Math.max(x0 + 20, Math.min(x1 - 20, this.#pointerScreen.x));
      addChildElement(this.#axisScaleGroup, "line", {
        x1: `${x0}`,
        y1: ay.toFixed(1),
        x2: `${x1}`,
        y2: ay.toFixed(1),
        stroke: axisColor,
        "stroke-opacity": "0.28",
        "stroke-width": "10",
        "stroke-linecap": "round",
      });
      drawArrow(mx, ay, x0, ay);
      drawArrow(mx, ay, x1, ay);
      addChildElement(this.#axisScaleGroup, "line", {
        x1: `${x0}`,
        y1: (ay - 7).toFixed(1),
        x2: `${x0}`,
        y2: (ay + 7).toFixed(1),
        stroke: axisColor,
        "stroke-width": "2",
      });
      addChildElement(this.#axisScaleGroup, "line", {
        x1: `${x1}`,
        y1: (ay - 7).toFixed(1),
        x2: `${x1}`,
        y2: (ay + 7).toFixed(1),
        stroke: axisColor,
        "stroke-width": "2",
      });
      addChildElement(this.#axisScaleGroup, "circle", {
        cx: mx.toFixed(1),
        cy: ay.toFixed(1),
        r: "4",
        fill: axisColor,
        stroke: "#ffffff",
        "stroke-width": "1.5",
      });
    } else {
      const ax = Math.max(8, Math.min(this.#width - 8, yAxisX));
      const y0 = 16;
      const y1 = Math.max(y0 + 24, this.#height - 16);
      const my = Math.max(y0 + 20, Math.min(y1 - 20, this.#pointerScreen.y));
      addChildElement(this.#axisScaleGroup, "line", {
        x1: ax.toFixed(1),
        y1: `${y0}`,
        x2: ax.toFixed(1),
        y2: `${y1}`,
        stroke: axisColor,
        "stroke-opacity": "0.28",
        "stroke-width": "10",
        "stroke-linecap": "round",
      });
      drawArrow(ax, my, ax, y0);
      drawArrow(ax, my, ax, y1);
      addChildElement(this.#axisScaleGroup, "line", {
        x1: (ax - 7).toFixed(1),
        y1: `${y0}`,
        x2: (ax + 7).toFixed(1),
        y2: `${y0}`,
        stroke: axisColor,
        "stroke-width": "2",
      });
      addChildElement(this.#axisScaleGroup, "line", {
        x1: (ax - 7).toFixed(1),
        y1: `${y1}`,
        x2: (ax + 7).toFixed(1),
        y2: `${y1}`,
        stroke: axisColor,
        "stroke-width": "2",
      });
      addChildElement(this.#axisScaleGroup, "circle", {
        cx: ax.toFixed(1),
        cy: my.toFixed(1),
        r: "4",
        fill: axisColor,
        stroke: "#ffffff",
        "stroke-width": "1.5",
      });
    }

    const badge = createCleanGroup(this.#axisScaleGroup);
    setAttributes(badge, {
      transform: `translate(${badgeX.toFixed(1)}, ${badgeY.toFixed(1)})`,
    });
    addChildElement(badge, "rect", {
      x: "0",
      y: "0",
      width: `${badgeW}`,
      height: "22",
      rx: "3",
      fill: "rgba(15,23,42,0.88)",
      stroke: axisColor,
      "stroke-width": "1",
    });
    const label = document.createElementNS(SVG_NS, "text");
    setAttributes(label, {
      x: "8",
      y: "14.5",
      fill: "#e2e8f0",
      "font-size": "10.5",
      "font-family": "monospace",
    });
    label.textContent = `Ctrl · Scale ${axisLabel}`;
    badge.appendChild(label);
  }
}
