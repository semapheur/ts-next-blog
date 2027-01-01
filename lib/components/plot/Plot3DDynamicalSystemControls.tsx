"use client";

import { useMemo, useState } from "react";
import {
  EquilibriumShapeIcon,
  OdeSolverSection,
} from "lib/components/plot/PlotOdeControls";
import {
  PlotColorSwatch,
  PlotExpandButton,
  PlotNumField,
  PlotRemoveButton,
  PlotSegmented,
  PlotVisibilityButton,
} from "lib/components/plot/PlotUiPrimitives";
import {
  ScalarCheckRow as CheckRow,
  ScalarRangeRow as RangeRow,
  ScalarSubAccordion,
} from "lib/components/plot/ScalarCalculusPanels";
import { formatTerminationNote } from "lib/graphing/odeEngine";
import {
  extractFreeSymbols3D,
  makeDefaultAttractors3D,
  makeDefaultBasins3D,
  makeDefaultBifurcation3D,
  makeDefaultDynamics3DAccuracy,
  makeDefaultLyapunov3D,
  makeDefaultManifolds3D,
  makeDefaultPoincare3D,
  STRANGE_ATTRACTOR_PRESETS_3D,
  type PoincareCrossing3D,
  type StrangeAttractorPreset3D,
} from "lib/graphing/plot3dDynamicsEngine";
import {
  formatEigenvalueTriplet3D,
  makeDefaultVectorFieldDynamicalSystem3D,
  nextOde3DIcLabel,
  ODE_IC_COLORS,
  pickNextInitialConditionPos3D,
  type EquilibriumAnalysis3D,
  type Ode3DIntegrationResult,
} from "lib/graphing/plot3dOdeEngine";
import type {
  BifurcationObservable3D,
  Bounds3D,
  Dynamics3DComputeBackend,
  Dynamics3DSliceAxis,
  Dynamics3DTab,
  Ode3DInitialCondition,
  Plot3DItem,
  PoincareCrossingDirection,
  SelectedHandle3D,
  VectorField3DItem,
  VectorFieldDynamicalSystem3DConfig,
} from "lib/graphing/plot3dTypes";
import type { Dynamics3DItemResults } from "lib/graphing/usePlot3dDynamicsJobs";
import type { Dynamics3DWorkerJob } from "lib/graphing/plot3dDynamicsWorkerProtocol";
import type { OdeDirection } from "lib/graphing/types";

export type Dynamics3DTrayView =
  "poincare" | "bifurcation" | "lyapunov" | "slice";

function fmtEqNum(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return "—";
  const c = Math.abs(v) < 1e-9 ? 0 : v;
  const a = Math.abs(c);
  if (a >= 10000 || (a > 0 && a < 1e-4)) return c.toExponential(2);
  return c.toFixed(digits);
}

function JobProgressRow({
  running,
  fraction,
  label,
  error,
  backend,
  onRun,
  onCancel,
  runLabel,
}: {
  running: boolean;
  fraction: number;
  label: string;
  error: string | null;
  backend: "gpu" | "worker" | null;
  onRun: () => void;
  onCancel: () => void;
  runLabel: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={running ? onCancel : onRun}
          className={`rounded-sm border px-2 py-1 text-[10.5px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
            running
              ? "border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
              : "border-text/20 dark:border-white/20 text-text/90 hover:bg-text/5 dark:hover:bg-white/10"
          }`}
        >
          {running ? "Cancel" : runLabel}
        </button>
        <span className="truncate font-mono text-[10px] tabular-nums text-text/55">
          {running
            ? label || `${Math.round(fraction * 100)}%`
            : backend
              ? `Compute: ${backend === "gpu" ? "WebGPU" : "Worker"}`
              : ""}
        </span>
      </div>
      {running && (
        <div className="h-1 w-full overflow-hidden rounded-sm bg-text/10 dark:bg-white/10">
          <div
            className="h-full bg-secondary transition-all duration-150"
            style={{
              width: `${Math.max(5, Math.min(100, Math.round(fraction * 100)))}%`,
            }}
          />
        </div>
      )}
      {error && (
        <p className="text-[10px] text-rose-600 dark:text-rose-400 leading-snug">
          {error}
        </p>
      )}
    </div>
  );
}

const TABS: Array<{ id: Dynamics3DTab; label: string }> = [
  { id: "flow", label: "Flow" },
  { id: "basins", label: "Basins" },
  { id: "attractors", label: "Attractors" },
  { id: "stability", label: "Stability" },
  { id: "lyapunov", label: "Lyapunov" },
  { id: "poincare", label: "Poincaré" },
  { id: "bifurcation", label: "Bifurc." },
];

export function VectorFieldDynamicalSystemSection3D({
  item,
  activeBounds,
  trajectories,
  equilibria,
  poincareCrossings = [],
  analysisResults,
  paramValues = {},
  gpuAvailable = false,
  selectedHandle,
  selectedEquilibrium,
  onSelectHandle,
  onSelectEquilibrium,
  onUpdateItem,
  onRunJob,
  onCancelJob,
  onOpenTray,
  onApplyPreset,
}: {
  item: VectorField3DItem;
  activeBounds: Bounds3D;
  trajectories: Map<string, { result: Ode3DIntegrationResult }>;
  equilibria: EquilibriumAnalysis3D[];
  poincareCrossings?: PoincareCrossing3D[];
  analysisResults?: Dynamics3DItemResults;
  paramValues?: Record<string, number>;
  gpuAvailable?: boolean;
  selectedHandle: SelectedHandle3D | null;
  selectedEquilibrium: { itemId: string; eqIndex: number } | null;
  onSelectHandle: (h: SelectedHandle3D | null) => void;
  onSelectEquilibrium: (t: { itemId: string; eqIndex: number } | null) => void;
  onUpdateItem: (id: string, patch: Partial<Plot3DItem>) => void;
  onRunJob?: (
    job: Dynamics3DWorkerJob,
    backend: Dynamics3DComputeBackend,
  ) => void;
  onCancelJob?: (itemId: string, kind: Dynamics3DWorkerJob["kind"]) => void;
  onOpenTray?: (
    itemId: string,
    view: Dynamics3DTrayView,
    sliceKind?: "basin" | "ftle",
  ) => void;
  onApplyPreset?: (itemId: string, preset: StrangeAttractorPreset3D) => void;
}) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const ds: VectorFieldDynamicalSystem3DConfig =
    item.dynamicalSystem ?? makeDefaultVectorFieldDynamicalSystem3D();

  const activeTab: Dynamics3DTab = ds.activeTab ?? "flow";
  const accuracy = ds.accuracy ?? makeDefaultDynamics3DAccuracy();
  const basins = ds.basins ?? makeDefaultBasins3D();
  const attractors = ds.attractors ?? makeDefaultAttractors3D();
  const manifolds = ds.manifolds ?? makeDefaultManifolds3D();
  const lyapunov = ds.lyapunov ?? makeDefaultLyapunov3D();
  const poincare = ds.poincare ?? makeDefaultPoincare3D();
  const bifurcation = ds.bifurcation ?? makeDefaultBifurcation3D();

  const detectedSymbols = useMemo(
    () => extractFreeSymbols3D(item.pExpr, item.qExpr, item.rExpr),
    [item.pExpr, item.qExpr, item.rExpr],
  );
  const paramChoices = useMemo(() => {
    const set = new Set<string>([
      ...Object.keys(paramValues),
      ...detectedSymbols,
    ]);
    return Array.from(set).sort();
  }, [paramValues, detectedSymbols]);

  const updateDs = (patch: Partial<VectorFieldDynamicalSystem3DConfig>) =>
    onUpdateItem(item.id, { dynamicalSystem: { ...ds, ...patch } });

  const updateIC = (icId: string, patch: Partial<Ode3DInitialCondition>) => {
    updateDs({
      initialConditions: ds.initialConditions.map((c) =>
        c.id === icId ? { ...c, ...patch } : c,
      ),
    });
  };

  const handleAddIC = () => {
    const pos = pickNextInitialConditionPos3D(
      activeBounds,
      ds.initialConditions,
    );
    const label = nextOde3DIcLabel(ds.initialConditions.map((c) => c.label));
    const color =
      ODE_IC_COLORS[ds.initialConditions.length % ODE_IC_COLORS.length];
    const id = `${item.id}-ode3d-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    updateDs({
      enabled: true,
      initialConditions: [
        ...ds.initialConditions,
        { id, label, x: pos.x, y: pos.y, z: pos.z, color, visible: true },
      ],
    });
    onSelectHandle({ kind: "vectorFieldOdeIC", itemId: item.id, icId: id });
  };

  const activeIc = useMemo(() => {
    if (
      selectedHandle?.kind === "vectorFieldOdeIC" &&
      selectedHandle.itemId === item.id
    ) {
      return (
        ds.initialConditions.find((c) => c.id === selectedHandle.icId) ?? null
      );
    }
    return ds.initialConditions[0] ?? null;
  }, [ds.initialConditions, item.id, selectedHandle]);

  const sliceRange = (axis: Dynamics3DSliceAxis): [number, number] =>
    axis === "xz"
      ? [activeBounds.yMin, activeBounds.yMax]
      : axis === "yz"
        ? [activeBounds.xMin, activeBounds.xMax]
        : [activeBounds.zMin, activeBounds.zMax];

  const summary = ds.enabled
    ? `${ds.initialConditions.length} IC · ${equilibria.length} eq`
    : "Off";

  const basinStatus = analysisResults?.status.basinSlice;
  const ftleStatus = analysisResults?.status.ftleSlice;
  const attractorStatus = analysisResults?.status.attractors;
  const lyapStatus = analysisResults?.status.lyapunov;
  const bifStatus = analysisResults?.status.bifurcation;

  const triggerBasin = () => {
    if (!onRunJob) return;
    const nextBasins = { ...basins, enabled: true };
    updateDs({ enabled: true, basins: nextBasins });
    onRunJob(
      {
        kind: "basinSlice",
        itemId: item.id,
        pExpr: item.pExpr,
        qExpr: item.qExpr,
        rExpr: item.rExpr,
        params: paramValues,
        bounds: activeBounds,
        equilibria,
        config: nextBasins,
        progressive: accuracy.progressive,
      },
      accuracy.backend,
    );
    onOpenTray?.(item.id, "slice", "basin");
  };

  const triggerFtle = () => {
    if (!onRunJob) return;
    const nextLyap = { ...lyapunov, enabled: true, showFtleSlice: true };
    updateDs({ enabled: true, lyapunov: nextLyap });
    onRunJob(
      {
        kind: "ftleSlice",
        itemId: item.id,
        pExpr: item.pExpr,
        qExpr: item.qExpr,
        rExpr: item.rExpr,
        params: paramValues,
        bounds: activeBounds,
        axis: nextLyap.ftleSliceAxis,
        offset: nextLyap.ftleSliceOffset,
        resolution: nextLyap.ftleResolution,
        horizon: nextLyap.ftleHorizon,
        progressive: accuracy.progressive,
      },
      accuracy.backend,
    );
    onOpenTray?.(item.id, "slice", "ftle");
  };

  const triggerAttractors = () => {
    if (!onRunJob) return;
    const nextAttr = { ...attractors, enabled: true };
    updateDs({ enabled: true, attractors: nextAttr });
    onRunJob(
      {
        kind: "attractors",
        itemId: item.id,
        pExpr: item.pExpr,
        qExpr: item.qExpr,
        rExpr: item.rExpr,
        params: paramValues,
        bounds: activeBounds,
        equilibria,
        seeds: ds.initialConditions
          .filter((c) => c.visible)
          .map((c) => ({ x: c.x, y: c.y, z: c.z })),
        config: nextAttr,
      },
      "worker",
    );
  };

  const triggerLyapunov = () => {
    if (!onRunJob) return;
    const start = activeIc
      ? { x: activeIc.x, y: activeIc.y, z: activeIc.z }
      : {
          x: 0.5 * (activeBounds.xMin + activeBounds.xMax) + 0.5,
          y: 0.5 * (activeBounds.yMin + activeBounds.yMax) + 0.5,
          z: 0.5 * (activeBounds.zMin + activeBounds.zMax) + 0.5,
        };
    const nextLyap = { ...lyapunov, enabled: true };
    updateDs({ enabled: true, lyapunov: nextLyap });
    onRunJob(
      {
        kind: "lyapunov",
        itemId: item.id,
        pExpr: item.pExpr,
        qExpr: item.qExpr,
        rExpr: item.rExpr,
        params: paramValues,
        start,
        horizon: nextLyap.horizon,
        transientTime: nextLyap.transientTime,
        renormInterval: nextLyap.renormInterval,
        fullSpectrum: nextLyap.computeFullSpectrum,
      },
      "worker",
    );
    onOpenTray?.(item.id, "lyapunov");
  };

  const triggerBifurcation = () => {
    if (!onRunJob) return;
    const paramName = bifurcation.parameterName || paramChoices[0] || "r";
    const nextBif = { ...bifurcation, enabled: true, parameterName: paramName };
    updateDs({ enabled: true, bifurcation: nextBif });
    const seed = activeIc
      ? { x: activeIc.x, y: activeIc.y, z: activeIc.z }
      : { x: 1, y: 1, z: 1 };
    onRunJob(
      {
        kind: "bifurcation",
        itemId: item.id,
        pExpr: item.pExpr,
        qExpr: item.qExpr,
        rExpr: item.rExpr,
        params: paramValues,
        bounds: activeBounds,
        seed,
        config: nextBif,
        poincareConfig: poincare,
      },
      "worker",
    );
    onOpenTray?.(item.id, "bifurcation");
  };

  const classicPresets = STRANGE_ATTRACTOR_PRESETS_3D.filter(
    (p) => p.group === "classic",
  );
  const sprottPresets = STRANGE_ATTRACTOR_PRESETS_3D.filter(
    (p) => p.group === "sprott",
  );

  return (
    <div className="flex w-full flex-col gap-1.5">
      <ScalarSubAccordion
        title="Dynamical system"
        summary={summary}
        enabled={ds.enabled}
        onToggleEnabled={(enabled) => updateDs({ enabled })}
      >
        {/* Collapsible Strange Attractor Presets */}
        <div className="flex flex-col border-b border-text/10 dark:border-white/10 pb-1.5">
          <button
            type="button"
            onClick={() => setPresetsOpen((v) => !v)}
            aria-expanded={presetsOpen}
            className="flex w-full items-center justify-between gap-2 text-left text-[11px] font-medium text-text/80 hover:text-text cursor-pointer"
          >
            <span className="flex items-center gap-1">
              <span className="inline-block w-3 text-left text-[9px] text-text/50">
                {presetsOpen ? "▾" : "▸"}
              </span>
              <span>Strange attractor presets</span>
            </span>
            <span className="font-mono text-[10px] tabular-nums text-text/45">
              {STRANGE_ATTRACTOR_PRESETS_3D.length}
            </span>
          </button>

          {presetsOpen && (
            <div className="mt-1.5 flex flex-col gap-1.5 pl-2 border-l border-text/10 dark:border-white/10">
              <div className="grid grid-cols-1 gap-1">
                {classicPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset?.(item.id, preset)}
                    className="flex items-baseline justify-between gap-2 rounded-sm border border-text/12 dark:border-white/12 px-2 py-1 text-left hover:border-secondary/60 hover:bg-secondary/5 dark:hover:bg-indigo-500/10 cursor-pointer transition-colors"
                  >
                    <span className="text-[11px] font-medium text-text/90 truncate">
                      {preset.name}
                    </span>
                    <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-text/50 max-w-[58%] truncate">
                      {preset.paramLabel}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-1 pt-1 border-t border-text/10 dark:border-white/10">
                <span className="text-[10px] font-medium text-text/55">
                  Sprott systems
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {sprottPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.paramLabel}
                      onClick={() => onApplyPreset?.(item.id, preset)}
                      className="rounded-sm border border-text/12 dark:border-white/12 px-1.5 py-1 text-center text-[10.5px] font-medium text-text/85 hover:border-secondary/60 hover:bg-secondary/5 dark:hover:bg-indigo-500/10 cursor-pointer transition-colors"
                    >
                      {preset.name.replace("Sprott ", "Sprott ")}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sub-section tab strip */}
        <div
          role="tablist"
          aria-label="Dynamical system analysis modules"
          className="flex w-full items-center gap-0.5 overflow-x-auto border-b border-text/10 dark:border-white/10"
        >
          {TABS.map((t) => {
            const isAct = activeTab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={isAct}
                onClick={() => updateDs({ activeTab: t.id })}
                className={`shrink-0 border-b-2 px-1.5 pb-1 pt-0.5 text-[10.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  isAct
                    ? "border-secondary text-text"
                    : "border-transparent text-text/55 hover:text-text/85"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-col gap-2">
          {/* ============================================================
                TAB 1: FLOW (existing trajectories, ICs, nullsurfaces, solver)
                ============================================================ */}
          {activeTab === "flow" && (
            <>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                <CheckRow
                  label="Direction field"
                  checked={ds.showDirectionField}
                  onChange={(showDirectionField) =>
                    updateDs({ showDirectionField })
                  }
                />
                <CheckRow
                  label="Trajectories"
                  checked={ds.showTrajectories}
                  onChange={(showTrajectories) =>
                    updateDs({ showTrajectories })
                  }
                />
                <CheckRow
                  label="Flow arrows"
                  checked={ds.showTrajectoryArrows}
                  onChange={(showTrajectoryArrows) =>
                    updateDs({ showTrajectoryArrows })
                  }
                />
                <CheckRow
                  label="Equilibria"
                  checked={ds.showEquilibria}
                  onChange={(showEquilibria) => updateDs({ showEquilibria })}
                />
              </div>

              {ds.showTrajectories && (
                <RangeRow
                  label="Trajectory width"
                  value={ds.trajectoryLineWidth}
                  min={1.0}
                  max={3.5}
                  step={0.1}
                  format={(v) => `${v.toFixed(1)} px`}
                  onChange={(trajectoryLineWidth) =>
                    updateDs({ trajectoryLineWidth })
                  }
                />
              )}

              <OdeSolverSection
                solver={ds.solver}
                isScalar={false}
                onChange={(patch) =>
                  updateDs({ solver: { ...ds.solver, ...patch } })
                }
              />

              {/* Compute backend & progressive accuracy */}
              <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-medium text-text/65">
                    Compute backend
                  </span>
                  <PlotSegmented<Dynamics3DComputeBackend>
                    size="xs"
                    fullWidth={false}
                    ariaLabel="Compute backend preference"
                    value={accuracy.backend}
                    onChange={(backend) =>
                      updateDs({ accuracy: { ...accuracy, backend } })
                    }
                    options={[
                      {
                        value: "auto",
                        label: gpuAvailable ? "Auto (GPU)" : "Auto",
                      },
                      { value: "worker", label: "Worker" },
                      { value: "gpu", label: "GPU" },
                    ]}
                  />
                </div>
                <CheckRow
                  label="Progressive refinement (coarse → fine)"
                  checked={accuracy.progressive}
                  onChange={(progressive) =>
                    updateDs({ accuracy: { ...accuracy, progressive } })
                  }
                />
              </div>

              {/* Initial conditions */}
              <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-medium text-text/65">
                    Initial conditions ({ds.initialConditions.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddIC}
                    className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10.5px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    + Add IC
                  </button>
                </div>

                {ds.initialConditions.length === 0 ? (
                  <p className="text-[10.5px] text-text/55 leading-snug">
                    Click + Add IC to place a draggable 3D starting point and
                    integrate its orbit.
                  </p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {ds.initialConditions.map((ic) => {
                      const isSel =
                        selectedHandle?.kind === "vectorFieldOdeIC" &&
                        selectedHandle.itemId === item.id &&
                        selectedHandle.icId === ic.id;
                      const res = trajectories.get(
                        `${item.id}:${ic.id}`,
                      )?.result;
                      const dir: OdeDirection =
                        ic.direction ?? ds.solver.direction;
                      const termText = res
                        ? formatTerminationNote(res.termination)
                        : null;
                      const isWarning =
                        res &&
                        (res.termination === "singularity" ||
                          res.termination === "stiff" ||
                          res.termination === "maxSteps");

                      return (
                        <div
                          key={ic.id}
                          className={`rounded-sm border px-2 py-1.5 transition-colors ${
                            isSel
                              ? "border-secondary/60 bg-secondary/4 dark:border-indigo-400/50 dark:bg-indigo-500/10"
                              : "border-text/12 dark:border-white/12"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <PlotColorSwatch
                                color={ic.color}
                                label={`Color for ${ic.label}`}
                                onChange={(color) => updateIC(ic.id, { color })}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectHandle(
                                    isSel
                                      ? null
                                      : {
                                          kind: "vectorFieldOdeIC",
                                          itemId: item.id,
                                          icId: ic.id,
                                        },
                                  )
                                }
                                className="flex min-w-0 items-center gap-1.5 text-left cursor-pointer"
                              >
                                <span className="text-[11.5px] font-semibold text-text/90">
                                  {ic.label}
                                </span>
                                <span className="truncate font-mono text-[10px] tabular-nums text-text/55">
                                  ({ic.x.toFixed(2)}, {ic.y.toFixed(2)},{" "}
                                  {ic.z.toFixed(2)})
                                </span>
                              </button>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <PlotExpandButton
                                expanded={isSel}
                                onToggle={() =>
                                  onSelectHandle(
                                    isSel
                                      ? null
                                      : {
                                          kind: "vectorFieldOdeIC",
                                          itemId: item.id,
                                          icId: ic.id,
                                        },
                                  )
                                }
                              />
                              <PlotVisibilityButton
                                visible={ic.visible}
                                label={`Toggle ${ic.label} visibility`}
                                onToggle={() =>
                                  updateIC(ic.id, { visible: !ic.visible })
                                }
                              />
                              <PlotRemoveButton
                                onClick={() => {
                                  updateDs({
                                    initialConditions:
                                      ds.initialConditions.filter(
                                        (c) => c.id !== ic.id,
                                      ),
                                  });
                                  if (isSel) onSelectHandle(null);
                                }}
                                label={`Remove ${ic.label}`}
                              />
                            </div>
                          </div>

                          {isSel && (
                            <div className="mt-2 pt-2 border-t border-text/10 dark:border-white/10 flex flex-col gap-2">
                              <div className="grid grid-cols-3 gap-1">
                                <PlotNumField
                                  label="x₀"
                                  value={Number(ic.x.toFixed(4))}
                                  step={0.1}
                                  onChange={(x) => updateIC(ic.id, { x })}
                                />
                                <PlotNumField
                                  label="y₀"
                                  value={Number(ic.y.toFixed(4))}
                                  step={0.1}
                                  onChange={(y) => updateIC(ic.id, { y })}
                                />
                                <PlotNumField
                                  label="z₀"
                                  value={Number(ic.z.toFixed(4))}
                                  step={0.1}
                                  onChange={(z) => updateIC(ic.id, { z })}
                                />
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10.5px] text-text/65">
                                  Direction
                                </span>
                                <PlotSegmented<OdeDirection>
                                  size="xs"
                                  fullWidth={false}
                                  ariaLabel={`Direction for ${ic.label}`}
                                  value={dir}
                                  onChange={(direction) =>
                                    updateIC(ic.id, { direction })
                                  }
                                  options={[
                                    { value: "forward", label: "Fwd" },
                                    { value: "backward", label: "Bwd" },
                                    { value: "both", label: "Both" },
                                  ]}
                                />
                              </div>
                              {termText && (
                                <div
                                  className={`flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums ${
                                    isWarning
                                      ? "text-amber-700 dark:text-amber-300"
                                      : "text-text/55"
                                  }`}
                                >
                                  <span className="font-sans">{termText}</span>
                                  <span>{res?.stepsTaken ?? 0} steps</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Nullsurfaces */}
              <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
                <span className="text-[10.5px] font-medium text-text/65">
                  Nullsurfaces
                </span>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <CheckRow
                      label="x′ = 0 surface"
                      checked={ds.showNullsurfaceX}
                      onChange={(showNullsurfaceX) =>
                        updateDs({ showNullsurfaceX })
                      }
                    />
                    <PlotColorSwatch
                      color={ds.nullsurfaceXColor}
                      label="x′ = 0 nullsurface color"
                      onChange={(nullsurfaceXColor) =>
                        updateDs({ nullsurfaceXColor })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <CheckRow
                      label="y′ = 0 surface"
                      checked={ds.showNullsurfaceY}
                      onChange={(showNullsurfaceY) =>
                        updateDs({ showNullsurfaceY })
                      }
                    />
                    <PlotColorSwatch
                      color={ds.nullsurfaceYColor}
                      label="y′ = 0 nullsurface color"
                      onChange={(nullsurfaceYColor) =>
                        updateDs({ nullsurfaceYColor })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <CheckRow
                      label="z′ = 0 surface"
                      checked={ds.showNullsurfaceZ}
                      onChange={(showNullsurfaceZ) =>
                        updateDs({ showNullsurfaceZ })
                      }
                    />
                    <PlotColorSwatch
                      color={ds.nullsurfaceZColor}
                      label="z′ = 0 nullsurface color"
                      onChange={(nullsurfaceZColor) =>
                        updateDs({ nullsurfaceZColor })
                      }
                    />
                  </div>
                </div>
                {(ds.showNullsurfaceX ||
                  ds.showNullsurfaceY ||
                  ds.showNullsurfaceZ) && (
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <RangeRow
                      label="Opacity"
                      value={ds.nullsurfaceOpacity}
                      min={0.08}
                      max={0.65}
                      step={0.02}
                      onChange={(nullsurfaceOpacity) =>
                        updateDs({ nullsurfaceOpacity })
                      }
                    />
                    <RangeRow
                      label="Mesh grid"
                      value={ds.nullsurfaceResolution}
                      min={10}
                      max={28}
                      step={2}
                      format={(v) => `${Math.round(v)}³`}
                      onChange={(v) =>
                        updateDs({ nullsurfaceResolution: Math.round(v) })
                      }
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {/* ============================================================
                TAB 2: BASINS OF ATTRACTION
                ============================================================ */}
          {activeTab === "basins" && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium text-text/65">
                  Slice plane
                </span>
                <PlotSegmented<Dynamics3DSliceAxis>
                  size="xs"
                  fullWidth={false}
                  ariaLabel="Basin slice axis"
                  value={basins.sliceAxis}
                  onChange={(sliceAxis) =>
                    updateDs({
                      basins: { ...basins, sliceAxis, sliceOffset: 0 },
                    })
                  }
                  options={[
                    { value: "xy", label: "XY" },
                    { value: "xz", label: "XZ" },
                    { value: "yz", label: "YZ" },
                  ]}
                />
              </div>
              <RangeRow
                label={
                  basins.sliceAxis === "xz"
                    ? "y offset"
                    : basins.sliceAxis === "yz"
                      ? "x offset"
                      : "z offset"
                }
                value={basins.sliceOffset}
                min={sliceRange(basins.sliceAxis)[0]}
                max={sliceRange(basins.sliceAxis)[1]}
                step={0.1}
                onChange={(sliceOffset) =>
                  updateDs({ basins: { ...basins, sliceOffset } })
                }
              />
              <div className="grid grid-cols-2 gap-2">
                <RangeRow
                  label="Grid res"
                  value={basins.resolution}
                  min={12}
                  max={56}
                  step={4}
                  format={(v) => `${Math.round(v)}²`}
                  onChange={(v) =>
                    updateDs({
                      basins: { ...basins, resolution: Math.round(v) },
                    })
                  }
                />
                <RangeRow
                  label="Horizon T"
                  value={basins.horizon}
                  min={6}
                  max={80}
                  step={2}
                  format={(v) => `${Math.round(v)}`}
                  onChange={(horizon) =>
                    updateDs({ basins: { ...basins, horizon } })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <PlotNumField
                  label="Conv. r"
                  value={basins.convergenceRadius}
                  step={0.05}
                  onChange={(convergenceRadius) =>
                    updateDs({
                      basins: {
                        ...basins,
                        convergenceRadius: Math.max(0.02, convergenceRadius),
                      },
                    })
                  }
                />
                <PlotNumField
                  label="Div. ceil"
                  value={basins.divergenceCeiling}
                  step={1}
                  onChange={(divergenceCeiling) =>
                    updateDs({
                      basins: {
                        ...basins,
                        divergenceCeiling: Math.max(2, divergenceCeiling),
                      },
                    })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                <CheckRow
                  label="2D slice"
                  checked={basins.showSlice}
                  onChange={(showSlice) =>
                    updateDs({ basins: { ...basins, showSlice } })
                  }
                />
                <CheckRow
                  label="Boundary pts"
                  checked={basins.showBoundaryPoints}
                  onChange={(showBoundaryPoints) =>
                    updateDs({ basins: { ...basins, showBoundaryPoints } })
                  }
                />
                <CheckRow
                  label="Adaptive refine"
                  checked={basins.adaptiveRefinement}
                  onChange={(adaptiveRefinement) =>
                    updateDs({ basins: { ...basins, adaptiveRefinement } })
                  }
                />
                <CheckRow
                  label="3D cloud"
                  checked={basins.showVolumeCloud}
                  onChange={(showVolumeCloud) =>
                    updateDs({ basins: { ...basins, showVolumeCloud } })
                  }
                />
              </div>

              <JobProgressRow
                running={Boolean(basinStatus?.running)}
                fraction={basinStatus?.fraction ?? 0}
                label={basinStatus?.label ?? ""}
                error={basinStatus?.error ?? null}
                backend={
                  basinStatus?.backend ??
                  analysisResults?.basinSlice?.backend ??
                  null
                }
                runLabel="Compute basins"
                onRun={triggerBasin}
                onCancel={() => onCancelJob?.(item.id, "basinSlice")}
              />

              {analysisResults?.basinSlice && (
                <div className="flex flex-col gap-1 pt-1.5 border-t border-text/10 dark:border-white/10">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-text/55">
                    <span>{analysisResults.basinSlice.note}</span>
                    <button
                      type="button"
                      onClick={() => onOpenTray?.(item.id, "slice", "basin")}
                      className="text-secondary hover:underline cursor-pointer shrink-0"
                    >
                      2D slice
                    </button>
                  </div>
                  <div className="flex flex-col gap-0.5 text-[10.5px]">
                    {analysisResults.basinSlice.legend.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                            style={{ backgroundColor: entry.color }}
                          />
                          <span className="truncate text-text/85">
                            {entry.label}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-[10px] text-text/55">
                          {entry.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================
                TAB 3: ATTRACTORS
                ============================================================ */}
          {activeTab === "attractors" && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <RangeRow
                  label="Transient T"
                  value={attractors.transientTime}
                  min={0}
                  max={40}
                  step={2}
                  format={(v) => `${Math.round(v)}`}
                  onChange={(transientTime) =>
                    updateDs({ attractors: { ...attractors, transientTime } })
                  }
                />
                <RangeRow
                  label="Sample T"
                  value={attractors.sampleTime}
                  min={4}
                  max={60}
                  step={2}
                  format={(v) => `${Math.round(v)}`}
                  onChange={(sampleTime) =>
                    updateDs({ attractors: { ...attractors, sampleTime } })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                <CheckRow
                  label="Show point cloud"
                  checked={attractors.showPointCloud}
                  onChange={(showPointCloud) =>
                    updateDs({ attractors: { ...attractors, showPointCloud } })
                  }
                />
                <RangeRow
                  label="Opacity"
                  value={attractors.pointOpacity}
                  min={0.15}
                  max={1}
                  step={0.05}
                  onChange={(pointOpacity) =>
                    updateDs({ attractors: { ...attractors, pointOpacity } })
                  }
                />
              </div>

              <JobProgressRow
                running={Boolean(attractorStatus?.running)}
                fraction={attractorStatus?.fraction ?? 0}
                label={attractorStatus?.label ?? ""}
                error={attractorStatus?.error ?? null}
                backend={attractorStatus?.backend ?? null}
                runLabel="Detect attractors"
                onRun={triggerAttractors}
                onCancel={() => onCancelJob?.(item.id, "attractors")}
              />

              {analysisResults?.attractors && (
                <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
                  {analysisResults.attractors.length === 0 ? (
                    <p className="text-[10.5px] text-text/55">
                      No bounded attractors detected within the sampling
                      horizon.
                    </p>
                  ) : (
                    analysisResults.attractors.map((attr) => (
                      <div
                        key={attr.id}
                        className="rounded-sm border border-text/12 dark:border-white/12 px-2 py-1.5 text-[10.5px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 font-medium text-text/90">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: attr.color }}
                            />
                            <span className="truncate">{attr.label}</span>
                          </span>
                          <span className="font-mono tabular-nums text-[10px] text-text/55">
                            {attr.pointCloud.length} pts
                          </span>
                        </div>
                        <div className="mt-1 grid grid-cols-2 gap-x-2 font-mono tabular-nums text-[10px] text-text/60">
                          <span>span: {attr.boundsSpan.toFixed(2)}</span>
                          <span>
                            {attr.estimatedPeriod !== null
                              ? `T ≈ ${attr.estimatedPeriod.toFixed(2)}`
                              : attr.estimatedLle !== null
                                ? `λ₁ ≈ ${attr.estimatedLle.toFixed(3)}`
                                : "—"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[9.5px] text-text/45">
                          {attr.note}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================
                TAB 4: STABILITY & INVARIANT MANIFOLDS
                ============================================================ */}
          {activeTab === "stability" && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium text-text/65">
                  Equilibria ({equilibria.length})
                </span>
                <RangeRow
                  label=""
                  value={ds.equilibriumGridDensity}
                  min={3}
                  max={7}
                  step={1}
                  format={(v) => `${Math.round(v)}³ seeds`}
                  onChange={(v) =>
                    updateDs({ equilibriumGridDensity: Math.round(v) })
                  }
                />
              </div>

              {/* Per-selected-equilibrium invariant manifold controls */}
              <div className="flex flex-col gap-1.5 rounded-sm border border-text/10 dark:border-white/10 p-1.5">
                <div className="flex items-center justify-between gap-2">
                  <CheckRow
                    label="Selected eq. manifolds"
                    checked={manifolds.enabled}
                    onChange={(enabled) =>
                      updateDs({ manifolds: { ...manifolds, enabled } })
                    }
                  />
                </div>
                {manifolds.enabled && (
                  <>
                    <div className="grid grid-cols-2 gap-x-2">
                      <CheckRow
                        label="Stable (Wˢ)"
                        checked={manifolds.showStable}
                        onChange={(showStable) =>
                          updateDs({ manifolds: { ...manifolds, showStable } })
                        }
                      />
                      <CheckRow
                        label="Unstable (Wᵘ)"
                        checked={manifolds.showUnstable}
                        onChange={(showUnstable) =>
                          updateDs({
                            manifolds: { ...manifolds, showUnstable },
                          })
                        }
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <RangeRow
                        label="Seed ε"
                        value={manifolds.seedOffset}
                        min={0.01}
                        max={0.25}
                        step={0.01}
                        onChange={(seedOffset) =>
                          updateDs({ manifolds: { ...manifolds, seedOffset } })
                        }
                      />
                      <RangeRow
                        label="Horizon T"
                        value={manifolds.horizon}
                        min={2}
                        max={30}
                        step={1}
                        format={(v) => `${Math.round(v)}`}
                        onChange={(horizon) =>
                          updateDs({ manifolds: { ...manifolds, horizon } })
                        }
                      />
                    </div>
                    <p className="text-[9.5px] text-text/45 leading-snug">
                      Click an equilibrium below or in the 3D viewport to render
                      its 1D/2D local invariant manifolds.
                    </p>
                  </>
                )}
              </div>

              {equilibria.length === 0 ? (
                <p className="text-[10.5px] text-text/55 leading-snug">
                  No isolated equilibria detected in the current 3D bounds.
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  {equilibria.map((eq, idx) => {
                    const isSel =
                      selectedEquilibrium?.itemId === item.id &&
                      selectedEquilibrium?.eqIndex === idx;
                    return (
                      <div
                        key={`${eq.x.toFixed(3)}_${eq.y.toFixed(3)}_${eq.z.toFixed(3)}_${idx}`}
                        className={`rounded-sm border px-2 py-1 transition-colors ${
                          isSel
                            ? "border-secondary/60 bg-secondary/4 dark:border-indigo-400/50 dark:bg-indigo-500/10"
                            : "border-text/12 dark:border-white/12"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onSelectEquilibrium(
                              isSel ? null : { itemId: item.id, eqIndex: idx },
                            )
                          }
                          className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <EquilibriumShapeIcon category={eq.category} />
                            <span className="truncate text-[11px] font-medium text-text/90">
                              {eq.subtype}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-text/55">
                            ({fmtEqNum(eq.x, 2)}, {fmtEqNum(eq.y, 2)},{" "}
                            {fmtEqNum(eq.z, 2)})
                          </span>
                        </button>

                        {isSel && (
                          <div className="mt-1.5 pt-1.5 border-t border-text/10 dark:border-white/10 space-y-1 text-[10.5px] font-mono tabular-nums">
                            <div className="flex justify-between gap-2">
                              <span className="text-text/55">λ</span>
                              <span className="text-right text-text/95">
                                {formatEigenvalueTriplet3D(eq)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-text/55">
                                tr(J) · det(J)
                              </span>
                              <span>
                                {fmtEqNum(eq.trace, 3)} · {fmtEqNum(eq.det, 3)}
                              </span>
                            </div>
                            <div className="pt-0.5">
                              <span className="text-[10px] text-text/55">
                                Jacobian J (3×3)
                              </span>
                              <div className="mt-0.5 grid grid-cols-3 gap-x-1.5 gap-y-0.5 rounded-sm bg-text/3 dark:bg-white/4 px-2 py-1 text-center text-[10px]">
                                <span>{fmtEqNum(eq.jacobian.j11, 2)}</span>
                                <span>{fmtEqNum(eq.jacobian.j12, 2)}</span>
                                <span>{fmtEqNum(eq.jacobian.j13, 2)}</span>
                                <span>{fmtEqNum(eq.jacobian.j21, 2)}</span>
                                <span>{fmtEqNum(eq.jacobian.j22, 2)}</span>
                                <span>{fmtEqNum(eq.jacobian.j23, 2)}</span>
                                <span>{fmtEqNum(eq.jacobian.j31, 2)}</span>
                                <span>{fmtEqNum(eq.jacobian.j32, 2)}</span>
                                <span>{fmtEqNum(eq.jacobian.j33, 2)}</span>
                              </div>
                            </div>
                            <div className="flex justify-between gap-2 text-text/55">
                              <span>‖F‖ residual</span>
                              <span>{eq.residual.toExponential(1)}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ============================================================
                TAB 5: LYAPUNOV & FTLE
                ============================================================ */}
          {activeTab === "lyapunov" && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-1">
                <CheckRow
                  label="Full 3-exponent spectrum (QR)"
                  checked={lyapunov.computeFullSpectrum}
                  onChange={(computeFullSpectrum) =>
                    updateDs({ lyapunov: { ...lyapunov, computeFullSpectrum } })
                  }
                />
                <CheckRow
                  label="Color trajectories by stretching"
                  checked={lyapunov.colorTrajectoriesByStretching}
                  onChange={(colorTrajectoriesByStretching) =>
                    updateDs({
                      lyapunov: { ...lyapunov, colorTrajectoriesByStretching },
                    })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <RangeRow
                  label="Horizon T"
                  value={lyapunov.horizon}
                  min={8}
                  max={120}
                  step={4}
                  format={(v) => `${Math.round(v)}`}
                  onChange={(horizon) =>
                    updateDs({ lyapunov: { ...lyapunov, horizon } })
                  }
                />
                <RangeRow
                  label="Renorm Δt"
                  value={lyapunov.renormInterval}
                  min={0.05}
                  max={0.6}
                  step={0.05}
                  onChange={(renormInterval) =>
                    updateDs({ lyapunov: { ...lyapunov, renormInterval } })
                  }
                />
              </div>

              <JobProgressRow
                running={Boolean(lyapStatus?.running)}
                fraction={lyapStatus?.fraction ?? 0}
                label={lyapStatus?.label ?? ""}
                error={lyapStatus?.error ?? null}
                backend={lyapStatus?.backend ?? null}
                runLabel={
                  activeIc ? `Compute from ${activeIc.label}` : "Compute LLE"
                }
                onRun={triggerLyapunov}
                onCancel={() => onCancelJob?.(item.id, "lyapunov")}
              />

              {analysisResults?.lyapunov && (
                <div className="rounded-sm border border-text/12 dark:border-white/12 px-2 py-1.5 text-[10.5px] font-mono tabular-nums space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-text/55">λ₁</span>
                    <span className="text-text/95">
                      {analysisResults.lyapunov.exponents[0].toFixed(4)}
                    </span>
                  </div>
                  {analysisResults.lyapunov.exponents.length === 3 && (
                    <>
                      <div className="flex justify-between gap-2">
                        <span className="text-text/55">λ₂, λ₃</span>
                        <span className="text-text/85">
                          {analysisResults.lyapunov.exponents[1].toFixed(4)},{" "}
                          {analysisResults.lyapunov.exponents[2].toFixed(4)}
                        </span>
                      </div>
                      {analysisResults.lyapunov.kaplanYorkeDim !== null && (
                        <div className="flex justify-between gap-2">
                          <span className="text-text/55">D_KY</span>
                          <span>
                            {analysisResults.lyapunov.kaplanYorkeDim.toFixed(3)}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-0.5 font-sans text-[9.5px] text-text/50">
                    <span>{analysisResults.lyapunov.note}</span>
                    <button
                      type="button"
                      onClick={() => onOpenTray?.(item.id, "lyapunov")}
                      className="text-secondary hover:underline cursor-pointer shrink-0"
                    >
                      Plot
                    </button>
                  </div>
                </div>
              )}

              {/* FTLE Slice */}
              <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-medium text-text/65">
                    FTLE field
                  </span>
                  <PlotSegmented<Dynamics3DSliceAxis>
                    size="xs"
                    fullWidth={false}
                    ariaLabel="FTLE slice axis"
                    value={lyapunov.ftleSliceAxis}
                    onChange={(ftleSliceAxis) =>
                      updateDs({
                        lyapunov: {
                          ...lyapunov,
                          ftleSliceAxis,
                          ftleSliceOffset: 0,
                        },
                      })
                    }
                    options={[
                      { value: "xy", label: "XY" },
                      { value: "xz", label: "XZ" },
                      { value: "yz", label: "YZ" },
                    ]}
                  />
                </div>
                <RangeRow
                  label={
                    lyapunov.ftleSliceAxis === "xz"
                      ? "y offset"
                      : lyapunov.ftleSliceAxis === "yz"
                        ? "x offset"
                        : "z offset"
                  }
                  value={lyapunov.ftleSliceOffset}
                  min={sliceRange(lyapunov.ftleSliceAxis)[0]}
                  max={sliceRange(lyapunov.ftleSliceAxis)[1]}
                  step={0.1}
                  onChange={(ftleSliceOffset) =>
                    updateDs({ lyapunov: { ...lyapunov, ftleSliceOffset } })
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <RangeRow
                    label="Grid res"
                    value={lyapunov.ftleResolution}
                    min={10}
                    max={44}
                    step={2}
                    format={(v) => `${Math.round(v)}²`}
                    onChange={(v) =>
                      updateDs({
                        lyapunov: {
                          ...lyapunov,
                          ftleResolution: Math.round(v),
                        },
                      })
                    }
                  />
                  <RangeRow
                    label="FTLE T"
                    value={lyapunov.ftleHorizon}
                    min={1}
                    max={20}
                    step={0.5}
                    format={(v) => v.toFixed(1)}
                    onChange={(ftleHorizon) =>
                      updateDs({ lyapunov: { ...lyapunov, ftleHorizon } })
                    }
                  />
                </div>
                <CheckRow
                  label="Show FTLE slice in 3D"
                  checked={lyapunov.showFtleSlice}
                  onChange={(showFtleSlice) =>
                    updateDs({ lyapunov: { ...lyapunov, showFtleSlice } })
                  }
                />
                <JobProgressRow
                  running={Boolean(ftleStatus?.running)}
                  fraction={ftleStatus?.fraction ?? 0}
                  label={ftleStatus?.label ?? ""}
                  error={ftleStatus?.error ?? null}
                  backend={
                    ftleStatus?.backend ??
                    analysisResults?.ftleSlice?.backend ??
                    null
                  }
                  runLabel="Compute FTLE slice"
                  onRun={triggerFtle}
                  onCancel={() => onCancelJob?.(item.id, "ftleSlice")}
                />
              </div>
            </div>
          )}

          {/* ============================================================
                TAB 6: POINCARÉ SECTION
                ============================================================ */}
          {activeTab === "poincare" && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                <CheckRow
                  label="Enable section"
                  checked={poincare.enabled}
                  onChange={(enabled) => {
                    updateDs({
                      enabled: enabled || ds.enabled,
                      poincare: { ...poincare, enabled },
                    });
                    if (enabled) onOpenTray?.(item.id, "poincare");
                  }}
                />
                <CheckRow
                  label="Show 3D plane"
                  checked={poincare.showPlane}
                  onChange={(showPlane) =>
                    updateDs({ poincare: { ...poincare, showPlane } })
                  }
                />
                <CheckRow
                  label="Crossing markers"
                  checked={poincare.showMarkers}
                  onChange={(showMarkers) =>
                    updateDs({ poincare: { ...poincare, showMarkers } })
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] text-text/65">Direction</span>
                <PlotSegmented<PoincareCrossingDirection>
                  size="xs"
                  fullWidth={false}
                  ariaLabel="Poincaré crossing direction"
                  value={poincare.direction}
                  onChange={(direction) =>
                    updateDs({ poincare: { ...poincare, direction } })
                  }
                  options={[
                    { value: "positive", label: "+" },
                    { value: "negative", label: "−" },
                    { value: "both", label: "Both" },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-text/55">
                  Center (drag handle in 3D)
                </span>
                <div className="grid grid-cols-3 gap-1">
                  <PlotNumField
                    label="x"
                    value={Number(poincare.center.x.toFixed(3))}
                    step={0.2}
                    onChange={(x) =>
                      updateDs({
                        poincare: {
                          ...poincare,
                          center: { ...poincare.center, x },
                        },
                      })
                    }
                  />
                  <PlotNumField
                    label="y"
                    value={Number(poincare.center.y.toFixed(3))}
                    step={0.2}
                    onChange={(y) =>
                      updateDs({
                        poincare: {
                          ...poincare,
                          center: { ...poincare.center, y },
                        },
                      })
                    }
                  />
                  <PlotNumField
                    label="z"
                    value={Number(poincare.center.z.toFixed(3))}
                    step={0.2}
                    onChange={(z) =>
                      updateDs({
                        poincare: {
                          ...poincare,
                          center: { ...poincare.center, z },
                        },
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-text/55">
                  Normal (rotate handle in 3D)
                </span>
                <div className="grid grid-cols-3 gap-1">
                  <PlotNumField
                    label="nx"
                    value={Number(poincare.normal.x.toFixed(3))}
                    step={0.1}
                    onChange={(x) =>
                      updateDs({
                        poincare: {
                          ...poincare,
                          normal: { ...poincare.normal, x },
                        },
                      })
                    }
                  />
                  <PlotNumField
                    label="ny"
                    value={Number(poincare.normal.y.toFixed(3))}
                    step={0.1}
                    onChange={(y) =>
                      updateDs({
                        poincare: {
                          ...poincare,
                          normal: { ...poincare.normal, y },
                        },
                      })
                    }
                  />
                  <PlotNumField
                    label="nz"
                    value={Number(poincare.normal.z.toFixed(3))}
                    step={0.1}
                    onChange={(z) =>
                      updateDs({
                        poincare: {
                          ...poincare,
                          normal: { ...poincare.normal, z },
                        },
                      })
                    }
                  />
                </div>
              </div>

              <RangeRow
                label="Plane extent"
                value={poincare.halfExtent}
                min={1}
                max={16}
                step={0.5}
                onChange={(halfExtent) =>
                  updateDs({ poincare: { ...poincare, halfExtent } })
                }
              />

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-text/10 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    updateDs({
                      poincare: { ...poincare, enabled: true, showPlane: true },
                    });
                    onSelectHandle({
                      kind: "vectorFieldPoincareCenter",
                      itemId: item.id,
                    });
                  }}
                  className="rounded-sm border border-text/20 dark:border-white/20 px-2 py-0.5 text-[10.5px] text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  Move plane
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateDs({
                      poincare: { ...poincare, enabled: true, showPlane: true },
                    });
                    onSelectHandle({
                      kind: "vectorFieldPoincareNormal",
                      itemId: item.id,
                    });
                  }}
                  className="rounded-sm border border-text/20 dark:border-white/20 px-2 py-0.5 text-[10.5px] text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  Rotate
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTray?.(item.id, "poincare")}
                  className="text-[10.5px] text-secondary hover:underline cursor-pointer"
                >
                  2D map ({poincareCrossings.length})
                </button>
              </div>
            </div>
          )}

          {/* ============================================================
                TAB 7: BIFURCATION ANALYSIS
                ============================================================ */}
          {activeTab === "bifurcation" && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  className="text-[10.5px] text-text/65"
                  htmlFor={`bif-param-${item.id}`}
                >
                  Parameter
                </label>
                <select
                  id={`bif-param-${item.id}`}
                  value={bifurcation.parameterName}
                  onChange={(e) =>
                    updateDs({
                      bifurcation: {
                        ...bifurcation,
                        parameterName: e.target.value,
                      },
                    })
                  }
                  className="rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 font-mono text-[11px] text-text cursor-pointer"
                >
                  {paramChoices.length === 0 ? (
                    <option value={bifurcation.parameterName || "r"}>
                      {bifurcation.parameterName || "r"}
                    </option>
                  ) : (
                    paramChoices.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-1">
                <PlotNumField
                  label="min"
                  value={bifurcation.paramMin}
                  step={0.1}
                  onChange={(paramMin) =>
                    updateDs({ bifurcation: { ...bifurcation, paramMin } })
                  }
                />
                <PlotNumField
                  label="max"
                  value={bifurcation.paramMax}
                  step={0.1}
                  onChange={(paramMax) =>
                    updateDs({ bifurcation: { ...bifurcation, paramMax } })
                  }
                />
                <PlotNumField
                  label="steps"
                  value={bifurcation.steps}
                  step={4}
                  onChange={(steps) =>
                    updateDs({
                      bifurcation: {
                        ...bifurcation,
                        steps: Math.max(4, Math.min(120, Math.round(steps))),
                      },
                    })
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label
                  className="text-[10.5px] text-text/65"
                  htmlFor={`bif-obs-${item.id}`}
                >
                  Observable
                </label>
                <select
                  id={`bif-obs-${item.id}`}
                  value={bifurcation.observable}
                  onChange={(e) =>
                    updateDs({
                      bifurcation: {
                        ...bifurcation,
                        observable: e.target.value as BifurcationObservable3D,
                      },
                    })
                  }
                  className="rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-[10.5px] text-text cursor-pointer"
                >
                  <option value="poincare">Poincaré crossings (u)</option>
                  <option value="extremaX">Local max x</option>
                  <option value="extremaY">Local max y</option>
                  <option value="extremaZ">Local max z</option>
                  <option value="equilibria">Equilibria (x*)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                <CheckRow
                  label="Compute LLE(p)"
                  checked={bifurcation.computeLyapunov}
                  onChange={(computeLyapunov) =>
                    updateDs({
                      bifurcation: { ...bifurcation, computeLyapunov },
                    })
                  }
                />
                <CheckRow
                  label="Equilibria branch"
                  checked={bifurcation.continueEquilibria}
                  onChange={(continueEquilibria) =>
                    updateDs({
                      bifurcation: { ...bifurcation, continueEquilibria },
                    })
                  }
                />
              </div>

              <JobProgressRow
                running={Boolean(bifStatus?.running)}
                fraction={bifStatus?.fraction ?? 0}
                label={bifStatus?.label ?? ""}
                error={bifStatus?.error ?? null}
                backend={bifStatus?.backend ?? null}
                runLabel="Run sweep"
                onRun={triggerBifurcation}
                onCancel={() => onCancelJob?.(item.id, "bifurcation")}
              />

              {analysisResults?.bifurcation && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-text/10 dark:border-white/10 text-[10px] text-text/55">
                  <span>{analysisResults.bifurcation.note}</span>
                  <button
                    type="button"
                    onClick={() => onOpenTray?.(item.id, "bifurcation")}
                    className="text-secondary hover:underline cursor-pointer shrink-0"
                  >
                    Diagram
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </ScalarSubAccordion>
    </div>
  );
}
