"use client";

import {
  compileSvgSceneItems,
  computeSvgCalculusSummary,
  computeSvgColormapLegends,
  Svg2dPlot,
  type ComputedCalculusSummary,
  type SvgColormapLegendEntry,
  type SvgCoordMode,
  type SvgInteractionMode,
  type SvgPlotCallbacks,
  type SvgQuiverFieldItem,
  type SvgContourPlotItem,
  type SvgSceneState,
} from "lib/controller/svg2dPlotController";
import { formatValue } from "lib/graphing/mathEngine";
import { convertAngle, formatAngle } from "lib/graphing/polarMath";
import { getRampDef, rampCss, type RampId } from "lib/graphing/ramp";
import {
  DEFAULT_CURVE_COLORS,
  type AngleUnit,
  type AxisLayout,
  type ExtremumItem,
  type IntegralItem,
  type ParametricCurveItem,
  type PolarFunctionItem,
  type PolarIntegralItem,
  type PolarTangentItem,
  type RealFunctionItem,
  type SnappingConfig,
  type TangentItem,
  type ViewTransform,
} from "lib/graphing/types";
import { CrossIcon } from "lib/utils/icons";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import RampSelect from "./RampSelect";
import Slider from "./Slider";
import Split from "./Split";
import Tex from "./Tex";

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
  polarExtrema: new Map(),
};

const EMPTY_LEGENDS: SvgColormapLegendEntry[] = [];

function Section({
  title,
  defaultOpen = true,
  right,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  right?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-text/15">
      <div className="flex items-center justify-between px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-semibold text-text/85 hover:text-text transition-colors cursor-pointer"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className={`h-3 w-3 shrink-0 text-text/55 transition-transform duration-150 ${
              open ? "rotate-90" : ""
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4.5 2.5 8 6l-3.5 3.5" />
          </svg>
          <span className="truncate whitespace-nowrap">{title}</span>
        </button>
        {right}
      </div>
      {open && <div className="px-3 pb-3 pt-0.5 flex flex-col gap-2.5">{children}</div>}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex items-center gap-0.5 rounded-sm border border-text/15 bg-text/[0.04] p-0.5"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`flex-1 whitespace-nowrap rounded-[0.2rem] px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              active
                ? "bg-primary text-text shadow-sm"
                : "text-text/65 hover:text-text"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function VisibilityToggle({
  visible,
  onToggle,
  label,
}: {
  visible: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-pressed={visible}
      title={visible ? "Hide" : "Show"}
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-sm transition-colors cursor-pointer ${
        visible ? "text-text/80 hover:bg-text/10" : "text-text/35 hover:bg-text/10"
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {visible ? (
          <>
            <path d="M1.5 8s2.5-4.2 6.5-4.2S14.5 8 14.5 8s-2.5 4.2-6.5 4.2S1.5 8 1.5 8Z" />
            <circle cx="8" cy="8" r="1.9" />
          </>
        ) : (
          <>
            <path d="M2 2l12 12" />
            <path d="M6.2 4.1A6.6 6.6 0 0 1 8 3.8c4 0 6.5 4.2 6.5 4.2a11.3 11.3 0 0 1-2.2 2.6" />
            <path d="M9.8 11.9a6.6 6.6 0 0 1-1.8.3c-4 0-6.5-4.2-6.5-4.2a11.7 11.7 0 0 1 2.7-3" />
          </>
        )}
      </svg>
    </button>
  );
}

function ColorSwatch({
  color,
  onChange,
  label,
}: {
  color: string;
  onChange: (hex: string) => void;
  label: string;
}) {
  return (
    <label
      title={label}
      className="relative h-5 w-5 shrink-0 cursor-pointer overflow-hidden rounded-full border border-text/20"
      style={{ backgroundColor: color }}
    >
      <input
        type="color"
        aria-label={label}
        value={color}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

function NumField({
  label,
  value,
  step = 0.5,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  onChange: (n: number) => void;
}) {
  const [draft, setDraft] = useState(String(Number(value.toFixed(4))));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(String(Number(value.toFixed(4))));
    }
  }, [value]);

  return (
    <label className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-[10.5px] text-text/65">{label}</span>
      <input
        type="number"
        step={step}
        value={draft}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onBlur={() => {
          focusedRef.current = false;
          setDraft(String(Number(value.toFixed(4))));
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number.parseFloat(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="w-full rounded-sm border border-text/20 bg-primary px-1.5 py-1 font-mono text-[11px] tabular-nums text-text focus-visible:border-secondary focus-visible:outline-none"
      />
    </label>
  );
}

const MODE_OPTIONS: Array<{ id: SvgInteractionMode; label: string; hint: string }> = [
  {
    id: "pan",
    label: "Pan",
    hint: "Drag to pan · Scroll to zoom · Shift+drag to zoom box",
  },
  {
    id: "tangent",
    label: "Tangent",
    hint: "Click a curve to place a tangent line · Drag its point along the curve",
  },
  {
    id: "integral",
    label: "Integral",
    hint: "Click a curve to shade an integral · Drag the a and b handles",
  },
  {
    id: "extremum",
    label: "Critical",
    hint: "Click a curve to toggle visible local minima and maxima",
  },
];

export default function InteractiveSvgPlotApp() {
  const [orientation, setOrientation] = useState<"row" | "column">("row");

  // Coordinate & view state
  const [coordMode, setCoordMode] = useState<SvgCoordMode>("cartesian");
  const [angleUnit, setAngleUnit] = useState<AngleUnit>("rad");
  const [axisLayout, setAxisLayout] = useState<AxisLayout>("cross");
  const [showMinorGrid, setShowMinorGrid] = useState(true);
  const [showColormapLegend, setShowColormapLegend] = useState(true);
  const [mode, setMode] = useState<SvgInteractionMode>("pan");
  const [snapping, setSnapping] = useState<SnappingConfig>({
    enabled: true,
    thresholdPx: 22,
    showCoords: true,
  });

  // Plot collections
  const [realFunctions, setRealFunctions] =
    useState<RealFunctionItem[]>(INITIAL_REAL_FUNCTIONS);
  const [polarFunctions, setPolarFunctions] =
    useState<PolarFunctionItem[]>(INITIAL_POLAR_FUNCTIONS);
  const [parametricCurves, setParametricCurves] = useState<ParametricCurveItem[]>(
    [],
  );
  const [contourPlots, setContourPlots] = useState<SvgContourPlotItem[]>([]);
  const [quiverFields, setQuiverFields] = useState<SvgQuiverFieldItem[]>([]);

  // Calculus overlays
  const [tangents, setTangents] = useState<TangentItem[]>([]);
  const [polarTangents, setPolarTangents] = useState<PolarTangentItem[]>([]);
  const [integrals, setIntegrals] = useState<IntegralItem[]>([]);
  const [polarIntegrals, setPolarIntegrals] = useState<PolarIntegralItem[]>([]);
  const [extrema, setExtrema] = useState<ExtremumItem[]>([]);
  const [polarExtrema, setPolarExtrema] = useState<ExtremumItem[]>([]);

  // View revision counter so extrema recalculate when user pans/zooms
  const [viewTick, setViewTick] = useState(0);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const wrapRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<Svg2dPlot | null>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const checkMobile = () => {
      setOrientation(
        window.matchMedia("(max-width: 768px)").matches ? "column" : "row",
      );
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    if (!addMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!addMenuRef.current?.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [addMenuOpen]);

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

  const sceneState: SvgSceneState = useMemo(
    () => ({
      coordMode,
      angleUnit,
      axisLayout,
      showMinorGrid,
      mode,
      snapping,
      realFunctions,
      polarFunctions,
      parametricCurves,
      contourPlots,
      quiverFields,
      tangents,
      polarTangents,
      integrals,
      polarIntegrals,
      extrema,
      polarExtrema,
    }),
    [
      coordMode,
      angleUnit,
      axisLayout,
      showMinorGrid,
      mode,
      snapping,
      realFunctions,
      polarFunctions,
      parametricCurves,
      contourPlots,
      quiverFields,
      tangents,
      polarTangents,
      integrals,
      polarIntegrals,
      extrema,
      polarExtrema,
    ],
  );

  const compiled = useMemo(
    () => compileSvgSceneItems(sceneState),
    [sceneState],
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
      }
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
    );
    // viewTick triggers recomputation when panning/zooming changes visible domain
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compiled, viewTick]);

  const legendById = useMemo(() => {
    const map = new Map<string, SvgColormapLegendEntry>();
    for (const entry of colormapLegends) {
      map.set(entry.id, entry);
    }
    return map;
  }, [colormapLegends]);

  // Add-plot actions
  const totalPlots =
    realFunctions.length +
    polarFunctions.length +
    parametricCurves.length +
    contourPlots.length +
    quiverFields.length;

  const addPlot = useCallback(
    (kind: "function" | "parametric" | "contour" | "quiver") => {
      const color = nextColor(totalPlots);
      setAddMenuOpen(false);
      if (kind === "function") {
        if (coordMode === "polar") {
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
        } else {
          const id = makeId("fn");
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
        }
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
        return;
      }
      if (kind === "contour") {
        const id = makeId("contour");
        setContourPlots((prev) => [
          ...prev,
          {
            id,
            kind: "contour",
            name: `C${prev.length + 1}`,
            expression: "sin(x)*cos(y)",
            levels: 10,
            lineWidth: 1.3,
            color,
            visible: true,
            useColormap: true,
            rampId: "viridis",
          },
        ]);
        setExpandedIds((prev) => new Set(prev).add(id));
        return;
      }
      const id = makeId("quiver");
      setQuiverFields((prev) => [
        ...prev,
        {
          id,
          kind: "quiver",
          name: `F${prev.length + 1}`,
          pExpr: "-y",
          qExpr: "x",
          density: 14,
          scale: 0.9,
          colorByMagnitude: true,
          color,
          visible: true,
          rampId: "plasma",
        },
      ]);
      setExpandedIds((prev) => new Set(prev).add(id));
    },
    [angleUnit, coordMode, totalPlots],
  );

  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];
  const activeRealList = compiled.real;
  const activePolarList = compiled.polar;

  return (
    <Split
      className="bg-primary text-text"
      split={orientation}
      defaultSizes={orientation === "row" ? [0.26, 0.74] : [0.42, 0.58]}
      minSizes={[240, 260]}
    >
      {/* Left Sidebar Control Deck */}
      <aside className="flex h-full flex-col overflow-hidden border-r border-text/15 bg-primary">
        <div className="flex flex-col gap-2 border-b border-text/15 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="truncate text-sm font-semibold tracking-tight text-text">
              SVG 2D Plotter
            </h1>
            <span className="shrink-0 text-[10.5px] text-text/55">
              {coordMode === "polar" ? "Polar" : "Cartesian"}
            </span>
          </div>
          <Segmented
            ariaLabel="Coordinate system"
            value={coordMode}
            onChange={(v) => setCoordMode(v)}
            options={[
              { value: "cartesian", label: "Cartesian" },
              { value: "polar", label: "Polar" },
            ]}
          />
          {coordMode === "polar" && (
            <Segmented
              ariaLabel="Angle unit"
              value={angleUnit}
              onChange={handleAngleUnitChange}
              options={[
                { value: "rad", label: "Radians (rad)" },
                { value: "deg", label: "Degrees (°)" },
              ]}
            />
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Grid, Axes & Legends */}
          <Section title="Grid, Axes & Legends" defaultOpen={true}>
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-text/70">Axes layout</span>
              <Segmented<AxisLayout>
                ariaLabel="Axes layout"
                value={axisLayout}
                onChange={setAxisLayout}
                options={[
                  { value: "cross", label: "Cross axis" },
                  { value: "border", label: "Border axis" },
                ]}
              />
            </div>
            <div className="flex flex-col gap-1.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2 text-text/80">
                <input
                  type="checkbox"
                  checked={showMinorGrid}
                  onChange={(e) => setShowMinorGrid(e.target.checked)}
                  className="accent-secondary"
                />
                <span>GeoGebra subgrid</span>
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-2 text-text/80">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showColormapLegend}
                    onChange={(e) => setShowColormapLegend(e.target.checked)}
                    className="accent-secondary"
                  />
                  <span>Colormap legend & codomain</span>
                </span>
                {colormapLegends.length > 0 && (
                  <span className="font-mono text-[10.5px] tabular-nums text-text/55">
                    {colormapLegends.length}
                  </span>
                )}
              </label>
              {showColormapLegend && colormapLegends.length === 0 && (
                <p className="pl-5 text-[10.5px] leading-snug text-text/50">
                  Add a contour or quiver plot with a color ramp to display its live codomain range.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5 pt-0.5">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-text/80">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={snapping.enabled}
                    onChange={(e) =>
                      setSnapping((s) => ({ ...s, enabled: e.target.checked }))
                    }
                    className="accent-secondary"
                  />
                  Snap pointer to curve
                </span>
                <span className="font-mono text-[10.5px] tabular-nums text-text/60">
                  {snapping.thresholdPx} px
                </span>
              </label>
              <Slider
                min={6}
                max={48}
                step={1}
                value={snapping.thresholdPx}
                defaultValue={22}
                disabled={!snapping.enabled}
                onValueChange={(v) =>
                  setSnapping((s) => ({ ...s, thresholdPx: v }))
                }
              />
            </div>
          </Section>

          {/* Plots List */}
          <Section
            title="Expressions"
            defaultOpen={true}
            right={
              <div ref={addMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAddMenuOpen((v) => !v)}
                  className="whitespace-nowrap rounded-sm border border-text/20 px-2 py-0.5 text-[11px] font-medium text-text/85 hover:border-text/35 hover:bg-text/[0.05] cursor-pointer transition-colors"
                >
                  + Add
                </button>
                {addMenuOpen && (
                  <div className="absolute right-0 top-full z-40 mt-1 w-40 rounded-sm border border-text/25 bg-primary p-1 shadow-lg">
                    {(
                      [
                        [
                          "function",
                          coordMode === "polar" ? "Polar r(θ)" : "Function y(x)",
                        ],
                        ["parametric", "Parametric (x(t), y(t))"],
                        ["contour", "Contour f(x, y)"],
                        ["quiver", "Vector field (P, Q)"],
                      ] as const
                    ).map(([kind, label]) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => addPlot(kind)}
                        className="block w-full rounded-[0.2rem] px-2 py-1.5 text-left text-xs text-text/85 hover:bg-text/10 cursor-pointer"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            }
          >
            {/* Coordinate-native explicit functions */}
            {coordMode === "cartesian"
              ? activeRealList.map(({ item, tex, error }) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-1.5 border-b border-text/10 pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center gap-1.5">
                      <ColorSwatch
                        color={item.color}
                        label="Function color"
                        onChange={(color) =>
                          setRealFunctions((prev) =>
                            prev.map((f) =>
                              f.id === item.id ? { ...f, color } : f,
                            ),
                          )
                        }
                      />
                      <span className="shrink-0 font-mono text-[11px] text-text/60">
                        y=
                      </span>
                      <input
                        type="text"
                        aria-label={`Expression for ${item.name}`}
                        value={item.expression}
                        onChange={(e) =>
                          setRealFunctions((prev) =>
                            prev.map((f) =>
                              f.id === item.id
                                ? { ...f, expression: e.target.value }
                                : f,
                            ),
                          )
                        }
                        placeholder="e.g. sin(x)"
                        className="min-w-0 flex-1 rounded-sm border border-text/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                      />
                      <VisibilityToggle
                        visible={item.visible}
                        label="Toggle curve visibility"
                        onToggle={() =>
                          setRealFunctions((prev) =>
                            prev.map((f) =>
                              f.id === item.id
                                ? { ...f, visible: !f.visible }
                                : f,
                            ),
                          )
                        }
                      />
                      <button
                        type="button"
                        aria-label="Remove curve"
                        onClick={() => {
                          setRealFunctions((prev) =>
                            prev.filter((f) => f.id !== item.id),
                          );
                          setTangents((prev) =>
                            prev.filter((t) => t.functionId !== item.id),
                          );
                          setIntegrals((prev) =>
                            prev.filter((ig) => ig.functionId !== item.id),
                          );
                          setExtrema((prev) =>
                            prev.filter((ex) => ex.functionId !== item.id),
                          );
                        }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm hover:bg-text/10 cursor-pointer"
                      >
                        <CrossIcon className="h-3.5 w-3.5 stroke-text/50 hover:stroke-red-500" />
                      </button>
                    </div>
                    {error ? (
                      <p className="text-[11px] text-red-600 dark:text-red-400">
                        {error}
                      </p>
                    ) : (
                      tex && (
                        <div className="overflow-x-auto pl-6 text-xs text-text/80">
                          <Tex math={`y = ${tex}`} errorColor="red" />
                        </div>
                      )
                    )}
                  </div>
                ))
              : activePolarList.map(({ item, tex, error }) => {
                  const open = expandedIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-1.5 border-b border-text/10 pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center gap-1.5">
                        <ColorSwatch
                          color={item.color}
                          label="Polar curve color"
                          onChange={(color) =>
                            setPolarFunctions((prev) =>
                              prev.map((f) =>
                                f.id === item.id ? { ...f, color } : f,
                              ),
                            )
                          }
                        />
                        <span className="shrink-0 font-mono text-[11px] text-text/60">
                          r=
                        </span>
                        <input
                          type="text"
                          aria-label={`Polar expression for ${item.name}`}
                          value={item.expression}
                          onChange={(e) =>
                            setPolarFunctions((prev) =>
                              prev.map((f) =>
                                f.id === item.id
                                  ? { ...f, expression: e.target.value }
                                  : f,
                              ),
                            )
                          }
                          placeholder="e.g. 2*cos(3*theta)"
                          className="min-w-0 flex-1 rounded-sm border border-text/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                        />
                        <VisibilityToggle
                          visible={item.visible}
                          label="Toggle polar curve visibility"
                          onToggle={() =>
                            setPolarFunctions((prev) =>
                              prev.map((f) =>
                                f.id === item.id
                                  ? { ...f, visible: !f.visible }
                                  : f,
                              ),
                            )
                          }
                        />
                        <button
                          type="button"
                          aria-label="Remove polar curve"
                          onClick={() => {
                            setPolarFunctions((prev) =>
                              prev.filter((f) => f.id !== item.id),
                            );
                            setPolarTangents((prev) =>
                              prev.filter((t) => t.functionId !== item.id),
                            );
                            setPolarIntegrals((prev) =>
                              prev.filter((ig) => ig.functionId !== item.id),
                            );
                            setPolarExtrema((prev) =>
                              prev.filter((ex) => ex.functionId !== item.id),
                            );
                          }}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm hover:bg-text/10 cursor-pointer"
                        >
                          <CrossIcon className="h-3.5 w-3.5 stroke-text/50 hover:stroke-red-500" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between pl-6">
                        {error ? (
                          <p className="text-[11px] text-red-600 dark:text-red-400">
                            {error}
                          </p>
                        ) : (
                          <div className="overflow-x-auto text-xs text-text/80">
                            <Tex math={`r(\\theta) = ${tex}`} errorColor="red" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleExpanded(item.id)}
                          className="ml-2 shrink-0 text-[10.5px] text-text/60 hover:text-text cursor-pointer"
                        >
                          {open ? "Less" : "Range"}
                        </button>
                      </div>
                      {open && (
                        <div className="flex gap-2 pl-6 pt-0.5">
                          <NumField
                            label={`θ min (${angleUnit})`}
                            value={item.thetaMin}
                            step={angleUnit === "deg" ? 15 : 0.25}
                            onChange={(v) =>
                              setPolarFunctions((prev) =>
                                prev.map((f) =>
                                  f.id === item.id ? { ...f, thetaMin: v } : f,
                                ),
                              )
                            }
                          />
                          <NumField
                            label={`θ max (${angleUnit})`}
                            value={item.thetaMax}
                            step={angleUnit === "deg" ? 15 : 0.25}
                            onChange={(v) =>
                              setPolarFunctions((prev) =>
                                prev.map((f) =>
                                  f.id === item.id ? { ...f, thetaMax: v } : f,
                                ),
                              )
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}

            {/* Parametric curves */}
            {compiled.parametric.map(({ item, xTex, yTex, error }) => {
              const open = expandedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-1.5 border-t border-text/10 pt-2.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <ColorSwatch
                        color={item.color}
                        label="Parametric curve color"
                        onChange={(color) =>
                          setParametricCurves((prev) =>
                            prev.map((p) =>
                              p.id === item.id ? { ...p, color } : p,
                            ),
                          )
                        }
                      />
                      <span className="truncate text-xs font-medium text-text/85">
                        Parametric {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(item.id)}
                        className="px-1.5 text-[10.5px] text-text/60 hover:text-text cursor-pointer"
                      >
                        {open ? "Hide" : "Edit"}
                      </button>
                      <VisibilityToggle
                        visible={item.visible}
                        label="Toggle parametric curve"
                        onToggle={() =>
                          setParametricCurves((prev) =>
                            prev.map((p) =>
                              p.id === item.id
                                ? { ...p, visible: !p.visible }
                                : p,
                            ),
                          )
                        }
                      />
                      <button
                        type="button"
                        aria-label="Remove parametric curve"
                        onClick={() =>
                          setParametricCurves((prev) =>
                            prev.filter((p) => p.id !== item.id),
                          )
                        }
                        className="flex h-6 w-6 items-center justify-center rounded-sm hover:bg-text/10 cursor-pointer"
                      >
                        <CrossIcon className="h-3.5 w-3.5 stroke-text/50 hover:stroke-red-500" />
                      </button>
                    </div>
                  </div>
                  {!error && xTex && yTex && (
                    <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                      <Tex math={`(${xTex},\\; ${yTex})`} errorColor="red" />
                    </div>
                  )}
                  {error && (
                    <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                      {error}
                    </p>
                  )}
                  {open && (
                    <div className="flex flex-col gap-1.5 pl-6">
                      <div className="flex items-center gap-1.5">
                        <span className="w-6 shrink-0 font-mono text-[10.5px] text-text/60">
                          x(t)
                        </span>
                        <input
                          type="text"
                          value={item.xExpr}
                          onChange={(e) =>
                            setParametricCurves((prev) =>
                              prev.map((p) =>
                                p.id === item.id
                                  ? { ...p, xExpr: e.target.value }
                                  : p,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 rounded-sm border border-text/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-6 shrink-0 font-mono text-[10.5px] text-text/60">
                          y(t)
                        </span>
                        <input
                          type="text"
                          value={item.yExpr}
                          onChange={(e) =>
                            setParametricCurves((prev) =>
                              prev.map((p) =>
                                p.id === item.id
                                  ? { ...p, yExpr: e.target.value }
                                  : p,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 rounded-sm border border-text/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                        />
                      </div>
                      <div className="flex gap-2">
                        <NumField
                          label="t min"
                          value={item.tMin}
                          step={0.5}
                          onChange={(v) =>
                            setParametricCurves((prev) =>
                              prev.map((p) =>
                                p.id === item.id ? { ...p, tMin: v } : p,
                              ),
                            )
                          }
                        />
                        <NumField
                          label="t max"
                          value={item.tMax}
                          step={0.5}
                          onChange={(v) =>
                            setParametricCurves((prev) =>
                              prev.map((p) =>
                                p.id === item.id ? { ...p, tMax: v } : p,
                              ),
                            )
                          }
                        />
                      </div>
                      <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
                        <span className="flex justify-between">
                          <span>Samples</span>
                          <span className="font-mono tabular-nums">
                            {item.samples}
                          </span>
                        </span>
                        <Slider
                          min={60}
                          max={1200}
                          step={20}
                          value={item.samples}
                          defaultValue={400}
                          onValueChange={(v) =>
                            setParametricCurves((prev) =>
                              prev.map((p) =>
                                p.id === item.id ? { ...p, samples: v } : p,
                              ),
                            )
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Contour plots */}
            {compiled.contours.map(({ item, tex, error }) => {
              const open = expandedIds.has(item.id);
              const rampDef = getRampDef(item.rampId);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-1.5 border-t border-text/10 pt-2.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <ColorSwatch
                        color={item.color}
                        label="Contour color"
                        onChange={(color) =>
                          setContourPlots((prev) =>
                            prev.map((c) =>
                              c.id === item.id ? { ...c, color } : c,
                            ),
                          )
                        }
                      />
                      <span className="truncate text-xs font-medium text-text/85">
                        Contour {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(item.id)}
                        className="px-1.5 text-[10.5px] text-text/60 hover:text-text cursor-pointer"
                      >
                        {open ? "Hide" : "Edit"}
                      </button>
                      <VisibilityToggle
                        visible={item.visible}
                        label="Toggle contour plot"
                        onToggle={() =>
                          setContourPlots((prev) =>
                            prev.map((c) =>
                              c.id === item.id
                                ? { ...c, visible: !c.visible }
                                : c,
                            ),
                          )
                        }
                      />
                      <button
                        type="button"
                        aria-label="Remove contour plot"
                        onClick={() =>
                          setContourPlots((prev) =>
                            prev.filter((c) => c.id !== item.id),
                          )
                        }
                        className="flex h-6 w-6 items-center justify-center rounded-sm hover:bg-text/10 cursor-pointer"
                      >
                        <CrossIcon className="h-3.5 w-3.5 stroke-text/50 hover:stroke-red-500" />
                      </button>
                    </div>
                  </div>
                  {!error && tex && (
                    <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                      <Tex math={`f(x,y) = ${tex}`} errorColor="red" />
                    </div>
                  )}
                  {item.useColormap && (
                    <div className="pl-6 flex flex-col gap-0.5">
                      <div
                        aria-hidden="true"
                        className="h-1.5 rounded-[0.15rem] opacity-90"
                        style={{ background: rampCss(rampDef) }}
                      />
                      {(() => {
                        const leg = legendById.get(item.id);
                        return leg ? (
                          <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/60">
                            <span>[{formatValue(leg.min, 3)}, {formatValue(leg.max, 3)}]</span>
                            <span>{rampDef.name}</span>
                          </div>
                        ) : null;
                      })()}
                    </div>
                  )}
                  {error && (
                    <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                      {error}
                    </p>
                  )}
                  {open && (
                    <div className="flex flex-col gap-2 pl-6">
                      <div className="flex items-center gap-1.5">
                        <span className="shrink-0 font-mono text-[10.5px] text-text/60">
                          f=
                        </span>
                        <input
                          type="text"
                          value={item.expression}
                          onChange={(e) =>
                            setContourPlots((prev) =>
                              prev.map((c) =>
                                c.id === item.id
                                  ? { ...c, expression: e.target.value }
                                  : c,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 rounded-sm border border-text/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                        />
                      </div>
                      <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
                        <span className="flex justify-between">
                          <span>Levels</span>
                          <span className="font-mono tabular-nums">
                            {item.levels}
                          </span>
                        </span>
                        <Slider
                          min={2}
                          max={24}
                          step={1}
                          value={item.levels}
                          defaultValue={10}
                          onValueChange={(v) =>
                            setContourPlots((prev) =>
                              prev.map((c) =>
                                c.id === item.id ? { ...c, levels: v } : c,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
                        <span className="flex justify-between">
                          <span>Line width</span>
                          <span className="font-mono tabular-nums">
                            {item.lineWidth.toFixed(1)} px
                          </span>
                        </span>
                        <Slider
                          min={0.6}
                          max={3.5}
                          step={0.1}
                          value={item.lineWidth}
                          defaultValue={1.3}
                          onValueChange={(v) =>
                            setContourPlots((prev) =>
                              prev.map((c) =>
                                c.id === item.id ? { ...c, lineWidth: v } : c,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-[11px] text-text/80">
                        <input
                          type="checkbox"
                          checked={item.useColormap}
                          onChange={(e) =>
                            setContourPlots((prev) =>
                              prev.map((c) =>
                                c.id === item.id
                                  ? { ...c, useColormap: e.target.checked }
                                  : c,
                              ),
                            )
                          }
                          className="accent-secondary"
                        />
                        Use colormap ramp
                      </label>
                      {item.useColormap && (
                        <RampSelect
                          label="Contour ramp"
                          value={item.rampId}
                          onChange={(rampId: RampId) =>
                            setContourPlots((prev) =>
                              prev.map((c) =>
                                c.id === item.id ? { ...c, rampId } : c,
                              ),
                            )
                          }
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Quiver vector fields */}
            {compiled.quivers.map(({ item, pTex, qTex, error }) => {
              const open = expandedIds.has(item.id);
              const rampDef = getRampDef(item.rampId);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-1.5 border-t border-text/10 pt-2.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <ColorSwatch
                        color={item.color}
                        label="Vector field color"
                        onChange={(color) =>
                          setQuiverFields((prev) =>
                            prev.map((q) =>
                              q.id === item.id ? { ...q, color } : q,
                            ),
                          )
                        }
                      />
                      <span className="truncate text-xs font-medium text-text/85">
                        Quiver {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(item.id)}
                        className="px-1.5 text-[10.5px] text-text/60 hover:text-text cursor-pointer"
                      >
                        {open ? "Hide" : "Edit"}
                      </button>
                      <VisibilityToggle
                        visible={item.visible}
                        label="Toggle vector field"
                        onToggle={() =>
                          setQuiverFields((prev) =>
                            prev.map((q) =>
                              q.id === item.id
                                ? { ...q, visible: !q.visible }
                                : q,
                            ),
                          )
                        }
                      />
                      <button
                        type="button"
                        aria-label="Remove vector field"
                        onClick={() =>
                          setQuiverFields((prev) =>
                            prev.filter((q) => q.id !== item.id),
                          )
                        }
                        className="flex h-6 w-6 items-center justify-center rounded-sm hover:bg-text/10 cursor-pointer"
                      >
                        <CrossIcon className="h-3.5 w-3.5 stroke-text/50 hover:stroke-red-500" />
                      </button>
                    </div>
                  </div>
                  {!error && pTex && qTex && (
                    <div className="overflow-x-auto pl-6 text-[11px] text-text/75">
                      <Tex math={`\\mathbf{F} = (${pTex},\\; ${qTex})`} errorColor="red" />
                    </div>
                  )}
                  {item.colorByMagnitude && (
                    <div className="pl-6 flex flex-col gap-0.5">
                      <div
                        aria-hidden="true"
                        className="h-1.5 rounded-[0.15rem] opacity-90"
                        style={{ background: rampCss(rampDef) }}
                      />
                      {(() => {
                        const leg = legendById.get(item.id);
                        return leg ? (
                          <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/60">
                            <span>‖F‖ [{formatValue(leg.min, 3)}, {formatValue(leg.max, 3)}]</span>
                            <span>{rampDef.name}</span>
                          </div>
                        ) : null;
                      })()}
                    </div>
                  )}
                  {error && (
                    <p className="pl-6 text-[11px] text-red-600 dark:text-red-400">
                      {error}
                    </p>
                  )}
                  {open && (
                    <div className="flex flex-col gap-2 pl-6">
                      <div className="flex items-center gap-1.5">
                        <span className="w-4 shrink-0 font-mono text-[10.5px] text-text/60">
                          P
                        </span>
                        <input
                          type="text"
                          value={item.pExpr}
                          onChange={(e) =>
                            setQuiverFields((prev) =>
                              prev.map((q) =>
                                q.id === item.id
                                  ? { ...q, pExpr: e.target.value }
                                  : q,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 rounded-sm border border-text/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-4 shrink-0 font-mono text-[10.5px] text-text/60">
                          Q
                        </span>
                        <input
                          type="text"
                          value={item.qExpr}
                          onChange={(e) =>
                            setQuiverFields((prev) =>
                              prev.map((q) =>
                                q.id === item.id
                                  ? { ...q, qExpr: e.target.value }
                                  : q,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 rounded-sm border border-text/20 bg-primary px-2 py-1 font-mono text-xs text-text focus-visible:border-secondary focus-visible:outline-none"
                        />
                      </div>
                      <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
                        <span className="flex justify-between">
                          <span>Density</span>
                          <span className="font-mono tabular-nums">
                            {item.density}
                          </span>
                        </span>
                        <Slider
                          min={6}
                          max={28}
                          step={1}
                          value={item.density}
                          defaultValue={14}
                          onValueChange={(v) =>
                            setQuiverFields((prev) =>
                              prev.map((q) =>
                                q.id === item.id ? { ...q, density: v } : q,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
                        <span className="flex justify-between">
                          <span>Arrow scale</span>
                          <span className="font-mono tabular-nums">
                            {item.scale.toFixed(2)}×
                          </span>
                        </span>
                        <Slider
                          min={0.3}
                          max={1.8}
                          step={0.05}
                          value={item.scale}
                          defaultValue={0.9}
                          onValueChange={(v) =>
                            setQuiverFields((prev) =>
                              prev.map((q) =>
                                q.id === item.id ? { ...q, scale: v } : q,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-[11px] text-text/80">
                        <input
                          type="checkbox"
                          checked={item.colorByMagnitude}
                          onChange={(e) =>
                            setQuiverFields((prev) =>
                              prev.map((q) =>
                                q.id === item.id
                                  ? { ...q, colorByMagnitude: e.target.checked }
                                  : q,
                              ),
                            )
                          }
                          className="accent-secondary"
                        />
                        Color by magnitude
                      </label>
                      {item.colorByMagnitude && (
                        <RampSelect
                          label="Magnitude ramp"
                          value={item.rampId}
                          onChange={(rampId: RampId) =>
                            setQuiverFields((prev) =>
                              prev.map((q) =>
                                q.id === item.id ? { ...q, rampId } : q,
                              ),
                            )
                          }
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </Section>

          {/* Tangent Tool */}
          <Section
            title="Tangent Lines"
            defaultOpen={true}
            right={
              <button
                type="button"
                onClick={() => {
                  const list =
                    coordMode === "polar" ? polarFunctions : realFunctions;
                  const first = list[0];
                  if (!first) return;
                  callbacksRef.current.onAddOrSelectTangent?.(
                    first.id,
                    coordMode === "polar"
                      ? angleUnit === "deg"
                        ? 30
                        : Math.PI / 6
                      : 0,
                  );
                  setMode("tangent");
                }}
                className="text-[10.5px] font-medium text-secondary hover:underline cursor-pointer"
              >
                + Add
              </button>
            }
          >
            {coordMode === "cartesian" ? (
              tangents.length === 0 ? (
                <p className="text-[11px] text-text/55">
                  Switch to Tangent mode and click a curve to inspect its slope.
                </p>
              ) : (
                tangents.map((tg) => {
                  const fn = realFunctions.find((f) => f.id === tg.functionId);
                  const res = calculusSummary.tangents.get(tg.id);
                  return (
                    <div
                      key={tg.id}
                      className="flex flex-col gap-1.5 border-b border-text/10 pb-2 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] font-medium text-text/85">
                          {fn?.name ?? "f"}(x) = {fn?.expression ?? "—"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setTangents((prev) =>
                              prev.filter((it) => it.id !== tg.id),
                            )
                          }
                          aria-label="Remove tangent"
                          className="text-text/45 hover:text-red-500 cursor-pointer"
                        >
                          <CrossIcon className="h-3 w-3 stroke-current" />
                        </button>
                      </div>
                      <NumField
                        label="Point x"
                        value={tg.x}
                        step={0.1}
                        onChange={(x) =>
                          setTangents((prev) =>
                            prev.map((it) =>
                              it.id === tg.id ? { ...it, x } : it,
                            ),
                          )
                        }
                      />
                      <div className="font-mono text-[11px] tabular-nums text-text/80">
                        {res ? (
                          res.differentiable &&
                          res.y !== null &&
                          res.slope !== null ? (
                            <>
                              y={formatValue(res.y, 3)} · f′(x)=
                              {formatValue(res.slope, 4)}
                            </>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">
                              {res.reason ?? "Non-differentiable"}
                            </span>
                          )
                        ) : (
                          "—"
                        )}
                      </div>
                    </div>
                  );
                })
              )
            ) : polarTangents.length === 0 ? (
              <p className="text-[11px] text-text/55">
                Switch to Tangent mode and click a polar curve to inspect dy/dx.
              </p>
            ) : (
              polarTangents.map((tg) => {
                const fn = polarFunctions.find((f) => f.id === tg.functionId);
                const res = calculusSummary.polarTangents.get(tg.id);
                return (
                  <div
                    key={tg.id}
                    className="flex flex-col gap-1.5 border-b border-text/10 pb-2 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium text-text/85">
                        {fn?.name ?? "r"}(θ) = {fn?.expression ?? "—"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPolarTangents((prev) =>
                            prev.filter((it) => it.id !== tg.id),
                          )
                        }
                        aria-label="Remove polar tangent"
                        className="text-text/45 hover:text-red-500 cursor-pointer"
                      >
                        <CrossIcon className="h-3 w-3 stroke-current" />
                      </button>
                    </div>
                    <NumField
                      label={`Angle θ (${angleUnit})`}
                      value={tg.theta}
                      step={angleUnit === "deg" ? 5 : 0.1}
                      onChange={(theta) =>
                        setPolarTangents((prev) =>
                          prev.map((it) =>
                            it.id === tg.id ? { ...it, theta } : it,
                          ),
                        )
                      }
                    />
                    <div className="font-mono text-[11px] tabular-nums text-text/80">
                      {res ? (
                        res.differentiable && res.r !== null ? (
                          <>
                            r={formatValue(res.r, 3)} ·{" "}
                            {res.vertical
                              ? "vertical tangent"
                              : `dy/dx=${formatValue(res.slope ?? 0, 3)}`}
                          </>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400">
                            {res.reason ?? "Non-differentiable"}
                          </span>
                        )
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </Section>

          {/* Definite Integral Tool */}
          <Section
            title={
              coordMode === "polar" ? "Sector Area (½∫r²dθ)" : "Definite Integrals"
            }
            defaultOpen={true}
            right={
              <button
                type="button"
                onClick={() => {
                  const list =
                    coordMode === "polar" ? polarFunctions : realFunctions;
                  const first = list[0];
                  if (!first) return;
                  callbacksRef.current.onAddOrUpdateIntegral?.(
                    first.id,
                    0,
                    coordMode === "polar"
                      ? angleUnit === "deg"
                        ? 90
                        : Math.PI / 2
                      : 2,
                  );
                  setMode("integral");
                }}
                className="text-[10.5px] font-medium text-secondary hover:underline cursor-pointer"
              >
                + Add
              </button>
            }
          >
            <div className="flex items-center gap-3 text-[10.5px] text-text/65">
              <span className="flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-[2px] bg-emerald-500/45 border border-emerald-600/50"
                />
                Positive
              </span>
              <span className="flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-[2px] border border-red-600/50"
                  style={{
                    background:
                      "repeating-linear-gradient(45deg, rgba(220,38,38,0.22), rgba(220,38,38,0.22) 2px, rgba(220,38,38,0.55) 2px, rgba(220,38,38,0.55) 3px)",
                  }}
                />
                Negative (hatched)
              </span>
            </div>
            {coordMode === "cartesian" ? (
              integrals.length === 0 ? (
                <p className="text-[11px] text-text/55">
                  Switch to Integral mode and click a curve to add draggable bounds.
                </p>
              ) : (
                integrals.map((ig) => {
                  const fn = realFunctions.find((f) => f.id === ig.functionId);
                  const res = calculusSummary.integrals.get(ig.id);
                  return (
                    <div
                      key={ig.id}
                      className="flex flex-col gap-1.5 border-b border-text/10 pb-2 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] font-medium text-text/85">
                          {fn?.name ?? "f"}(x) = {fn?.expression ?? "—"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setIntegrals((prev) =>
                              prev.filter((it) => it.id !== ig.id),
                            )
                          }
                          aria-label="Remove integral"
                          className="text-text/45 hover:text-red-500 cursor-pointer"
                        >
                          <CrossIcon className="h-3 w-3 stroke-current" />
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <NumField
                          label="Lower a"
                          value={ig.a}
                          step={0.25}
                          onChange={(a) =>
                            setIntegrals((prev) =>
                              prev.map((it) =>
                                it.id === ig.id ? { ...it, a } : it,
                              ),
                            )
                          }
                        />
                        <NumField
                          label="Upper b"
                          value={ig.b}
                          step={0.25}
                          onChange={(b) =>
                            setIntegrals((prev) =>
                              prev.map((it) =>
                                it.id === ig.id ? { ...it, b } : it,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-text/80">
                        {res ? (
                          res.valid ? (
                            <>
                              ∫ f dx = {formatValue(res.signed ?? 0, 4)} · ∫|f| dx ={" "}
                              {formatValue(res.area ?? 0, 4)}
                            </>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">
                              {res.warning ?? "Non-integrable"}
                            </span>
                          )
                        ) : (
                          "—"
                        )}
                      </div>
                    </div>
                  );
                })
              )
            ) : polarIntegrals.length === 0 ? (
              <p className="text-[11px] text-text/55">
                Switch to Integral mode and click a polar curve to shade a sector.
              </p>
            ) : (
              polarIntegrals.map((ig) => {
                const fn = polarFunctions.find((f) => f.id === ig.functionId);
                const res = calculusSummary.polarIntegrals.get(ig.id);
                return (
                  <div
                    key={ig.id}
                    className="flex flex-col gap-1.5 border-b border-text/10 pb-2 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium text-text/85">
                        {fn?.name ?? "r"}(θ) = {fn?.expression ?? "—"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPolarIntegrals((prev) =>
                            prev.filter((it) => it.id !== ig.id),
                          )
                        }
                        aria-label="Remove polar integral"
                        className="text-text/45 hover:text-red-500 cursor-pointer"
                      >
                        <CrossIcon className="h-3 w-3 stroke-current" />
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <NumField
                        label={`θa (${angleUnit})`}
                        value={ig.a}
                        step={angleUnit === "deg" ? 15 : 0.25}
                        onChange={(a) =>
                          setPolarIntegrals((prev) =>
                            prev.map((it) =>
                              it.id === ig.id ? { ...it, a } : it,
                            ),
                          )
                        }
                      />
                      <NumField
                        label={`θb (${angleUnit})`}
                        value={ig.b}
                        step={angleUnit === "deg" ? 15 : 0.25}
                        onChange={(b) =>
                          setPolarIntegrals((prev) =>
                            prev.map((it) =>
                              it.id === ig.id ? { ...it, b } : it,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-text/80">
                      {res ? (
                        res.valid ? (
                          <>
                            Signed = {formatValue(res.signed ?? 0, 4)} · Area ={" "}
                            {formatValue(res.area ?? 0, 4)}
                          </>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400">
                            {res.warning ?? "Pole in sector"}
                          </span>
                        )
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </Section>

          {/* Critical Points Tool */}
          <Section title="Critical Points" defaultOpen={true}>
            {coordMode === "cartesian" ? (
              realFunctions.length === 0 ? (
                <p className="text-[11px] text-text/55">Add a function to inspect extrema.</p>
              ) : (
                realFunctions.map((fn) => {
                  const cfg = extrema.find((e) => e.functionId === fn.id);
                  const enabled = Boolean(cfg?.enabled);
                  const pts = enabled ? (calculusSummary.extrema.get(fn.id) ?? []) : [];
                  return (
                    <div
                      key={fn.id}
                      className="flex flex-col gap-1 border-b border-text/10 pb-2 last:border-b-0 last:pb-0"
                    >
                      <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px]">
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() =>
                              callbacksRef.current.onToggleExtremum?.(fn.id)
                            }
                            className="accent-secondary"
                          />
                          <span className="truncate font-medium text-text/85">
                            {fn.name}(x) = {fn.expression}
                          </span>
                        </span>
                        {enabled && (
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-text/55">
                            {pts.length}
                          </span>
                        )}
                      </label>
                      {enabled && (
                        <div className="flex flex-col gap-0.5 pl-5 font-mono text-[10.5px] tabular-nums text-text/75">
                          {pts.length === 0 ? (
                            <span className="text-text/45">
                              None visible in current view
                            </span>
                          ) : (
                            pts.map((pt, idx) => (
                              <span key={`${pt.kind}-${idx}`}>
                                <span
                                  className={
                                    pt.kind === "max"
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-emerald-600 dark:text-emerald-400"
                                  }
                                >
                                  {pt.kind === "max" ? "▲ max" : "▼ min"}
                                </span>{" "}
                                ({formatValue(pt.x, 3)}, {formatValue(pt.y, 3)})
                              </span>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )
            ) : polarFunctions.length === 0 ? (
              <p className="text-[11px] text-text/55">
                Add a polar curve to inspect radial extrema.
              </p>
            ) : (
              polarFunctions.map((fn) => {
                const cfg = polarExtrema.find((e) => e.functionId === fn.id);
                const enabled = Boolean(cfg?.enabled);
                const pts = enabled
                  ? (calculusSummary.polarExtrema.get(fn.id) ?? [])
                  : [];
                return (
                  <div
                    key={fn.id}
                    className="flex flex-col gap-1 border-b border-text/10 pb-2 last:border-b-0 last:pb-0"
                  >
                    <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() =>
                            callbacksRef.current.onToggleExtremum?.(fn.id)
                          }
                          className="accent-secondary"
                        />
                        <span className="truncate font-medium text-text/85">
                          {fn.name}(θ) = {fn.expression}
                        </span>
                      </span>
                      {enabled && (
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-text/55">
                          {pts.length}
                        </span>
                      )}
                    </label>
                    {enabled && (
                      <div className="flex flex-col gap-0.5 pl-5 font-mono text-[10.5px] tabular-nums text-text/75">
                        {pts.length === 0 ? (
                          <span className="text-text/45">
                            No radial extrema found
                          </span>
                        ) : (
                          pts.slice(0, 12).map((pt, idx) => (
                            <span key={`${pt.kind}-${idx}`}>
                              <span
                                className={
                                  pt.kind === "max"
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-emerald-600 dark:text-emerald-400"
                                }
                              >
                                {pt.kind === "max" ? "▲ max" : "▼ min"}
                              </span>{" "}
                              r={formatValue(pt.r, 2)}, θ=
                              {formatAngle(pt.theta, angleUnit)}
                            </span>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </Section>
        </div>
      </aside>

      {/* Right Interactive SVG Viewport */}
      <div className="relative size-full overflow-hidden bg-primary">
        <div ref={wrapRef} className="size-full" />

        {/* Floating Canvas Mode Toolbar & Top-Right Colormap Legend */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1 rounded-md border border-text/15 bg-primary/90 p-1 shadow-sm backdrop-blur-sm">
              {MODE_OPTIONS.map((opt) => {
                const active = opt.id === mode;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMode(opt.id)}
                    className={`whitespace-nowrap shrink-0 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-secondary text-white shadow-sm"
                        : "text-text/75 hover:bg-text/10 hover:text-text"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                className="mx-0.5 h-4 w-px bg-text/15"
              />
              <div
                role="group"
                aria-label="Axis layout"
                className="flex items-center rounded-sm bg-text/[0.06] p-0.5"
              >
                {(
                  [
                    ["cross", "Cross axis"],
                    ["border", "Border axis"],
                  ] as const
                ).map(([val, label]) => {
                  const active = axisLayout === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setAxisLayout(val)}
                      className={`whitespace-nowrap shrink-0 rounded-[0.2rem] px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-primary text-text shadow-xs"
                          : "text-text/60 hover:text-text"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <span
                aria-hidden="true"
                className="mx-0.5 h-4 w-px bg-text/15"
              />
              <button
                type="button"
                aria-pressed={snapping.enabled}
                onClick={() =>
                  setSnapping((s) => ({ ...s, enabled: !s.enabled }))
                }
                className={`whitespace-nowrap shrink-0 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  snapping.enabled
                    ? "bg-text/10 text-text"
                    : "text-text/60 hover:bg-text/10 hover:text-text"
                }`}
              >
                Snap
              </button>
              <button
                type="button"
                aria-pressed={showColormapLegend}
                onClick={() => setShowColormapLegend((v) => !v)}
                className={`whitespace-nowrap shrink-0 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  showColormapLegend
                    ? "bg-text/10 text-text"
                    : "text-text/60 hover:bg-text/10 hover:text-text"
                }`}
              >
                Legend
              </button>
              <button
                type="button"
                onClick={() => controllerRef.current?.fitViewToPlots()}
                className="whitespace-nowrap shrink-0 rounded-sm px-2.5 py-1 text-xs font-medium text-text/75 hover:bg-text/10 hover:text-text transition-colors cursor-pointer"
              >
                Fit
              </button>
              <button
                type="button"
                onClick={() => controllerRef.current?.resetView()}
                className="whitespace-nowrap shrink-0 rounded-sm px-2.5 py-1 text-xs font-medium text-text/75 hover:bg-text/10 hover:text-text transition-colors cursor-pointer"
              >
                Reset
              </button>
            </div>

            <p className="rounded-sm bg-primary/80 px-2 py-0.5 text-[11px] text-text/65 backdrop-blur-sm">
              {activeModeMeta.hint}
            </p>
          </div>

          {showColormapLegend && colormapLegends.length > 0 && (
            <aside
              aria-label="Colormap legend"
              className="pointer-events-auto w-56 shrink-0 rounded-md border border-text/15 bg-primary/90 px-2.5 py-2 shadow-sm backdrop-blur-sm"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-text/10 pb-1">
                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-text/70">
                  Colormap Legend
                </span>
                <span className="font-mono text-[10px] tabular-nums text-text/50">
                  codomain
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {colormapLegends.map((leg) => {
                  const rampDef = getRampDef(leg.rampId);
                  const mid = (leg.min + leg.max) * 0.5;
                  return (
                    <div key={leg.id} className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-2 text-[11px]">
                        <span className="truncate font-medium text-text/85">
                          {leg.name} · {leg.codomainLabel}
                        </span>
                        <span className="shrink-0 text-[10px] text-text/55">
                          {rampDef.name}
                        </span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="h-2 w-full rounded-[0.15rem] border border-text/15"
                        style={{ background: rampCss(rampDef) }}
                      />
                      <div className="flex justify-between font-mono text-[10px] tabular-nums text-text/75">
                        <span>{formatValue(leg.min, 3)}</span>
                        <span>{formatValue(mid, 3)}</span>
                        <span>{formatValue(leg.max, 3)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>
          )}
        </div>
      </div>
    </Split>
  );
}
