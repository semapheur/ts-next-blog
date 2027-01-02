"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Tex from "lib/components/Tex";
import PlotWorkspaceShell from "lib/components/plot/PlotWorkspaceShell";
import { PlotSelect } from "lib/components/plot/PlotUiPrimitives";
import BlochPlaybackBar from "lib/components/quantum/BlochPlaybackBar";
import BlochSidebarPanels, {
  SEQUENCE_PRESETS,
} from "lib/components/quantum/BlochSidebarPanels";
import {
  BlochSphereController,
  type CameraPreset3D,
  type TrajectoryNodePick,
} from "lib/controller/blochSphereController";
import useIsMounted from "lib/hooks/useIsMounted";
import {
  evaluateAtCursor,
  evaluateGateSequence,
  GATE_PALETTE,
  getDefaultGateParams,
  ketFormatLatex,
  type GateKind,
  type GateParams,
  type GateStep,
} from "lib/quantum/blochMath";

const CAMERA_PRESETS: Array<{
  id: CameraPreset3D;
  label: string;
  title: string;
}> = [
  { id: "iso", label: "Iso", title: "Isometric 3D view" },
  { id: "x", label: "+X", title: "View along +X (|+⟩)" },
  { id: "y", label: "+Y", title: "View along +Y (|+i⟩)" },
  { id: "z", label: "+Z", title: "View along +Z (|0⟩)" },
  { id: "top", label: "Top", title: "Top-down polar view" },
];

function createStepId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `gate-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function BlochSphereApp() {
  const isMounted = useIsMounted();

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<BlochSphereController | null>(null);
  const playTargetRef = useRef<number | null>(null);

  // Layout & scene options
  const [panelOpen, setPanelOpen] = useState(true);
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showAxisLabels, setShowAxisLabels] = useState(true);
  const [showTrajectories, setShowTrajectories] = useState(true);
  const [showRotationAxis, setShowRotationAxis] = useState(true);
  const [showProjection, setShowProjection] = useState(true);
  const [webglLost, setWebglLost] = useState(false);

  // Quantum state & gate sequence (starts empty at |0⟩)
  const [initialTheta, setInitialTheta] = useState(0);
  const [initialPhi, setInitialPhi] = useState(0);
  const [steps, setSteps] = useState<GateStep[]>([]);
  const [angleUnit, setAngleUnit] = useState<"rad" | "deg">("rad");

  // Playback & inspection state
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [inspectedCursor, setInspectedCursor] = useState<number | null>(null);
  const [hoveredPick, setHoveredPick] = useState<TrajectoryNodePick | null>(
    null,
  );

  const evaluation = useMemo(
    () => evaluateGateSequence(initialTheta, initialPhi, steps, angleUnit),
    [initialTheta, initialPhi, steps, angleUnit],
  );
  const totalSteps = evaluation.activeSteps.length;

  const clampedCursor = Math.max(0, Math.min(totalSteps, cursor));
  const cursorSnapshot = useMemo(
    () => evaluateAtCursor(evaluation, clampedCursor),
    [evaluation, clampedCursor],
  );

  useEffect(() => {
    if (cursor > totalSteps) {
      setCursor(totalSteps);
    }
    if (totalSteps === 0 && playing) {
      setPlaying(false);
      playTargetRef.current = null;
    }
    if (inspectedCursor !== null && inspectedCursor > totalSteps) {
      setInspectedCursor(totalSteps > 0 ? totalSteps : null);
    }
  }, [totalSteps, cursor, playing, inspectedCursor]);

  // Mount Three.js controller once
  useEffect(() => {
    if (!isMounted) return;
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!(wrapper && canvas)) return;

    const controller = new BlochSphereController({
      wrapper,
      canvas,
      callbacks: {
        onSelectNode: (pick) => {
          setPlaying(false);
          playTargetRef.current = null;
          setInspectedCursor(pick.cursor);
          setCursor(pick.cursor);
          if (pick.stepIndex !== null) {
            const evalStep = evaluation.activeSteps[pick.stepIndex];
            if (evalStep) setSelectedStepId(evalStep.step.id);
          } else {
            setSelectedStepId(null);
          }
        },
        onHoverNode: (pick) => {
          setHoveredPick(pick);
        },
        onContextLost: (lost) => {
          setWebglLost(lost);
        },
      },
    });

    controllerRef.current = controller;
    return () => {
      controllerRef.current = null;
      controller.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMounted]);

  // Keep interactive callbacks fresh without recreating controller
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.setCallbacks({
      onSelectNode: (pick) => {
        setPlaying(false);
        playTargetRef.current = null;
        setInspectedCursor(pick.cursor);
        setCursor(pick.cursor);
        if (pick.stepIndex !== null) {
          const evalStep = evaluation.activeSteps[pick.stepIndex];
          if (evalStep) setSelectedStepId(evalStep.step.id);
        } else {
          setSelectedStepId(null);
        }
      },
      onHoverNode: (pick) => {
        setHoveredPick(pick);
      },
      onContextLost: (lost) => {
        setWebglLost(lost);
      },
    });
  }, [evaluation.activeSteps]);

  // Sync sequence geometry only when evaluation changes
  useEffect(() => {
    controllerRef.current?.setSequenceData(evaluation);
  }, [evaluation]);

  // Sync needle & active rotation axis at animation frame rate without rebuilding trajectories
  useEffect(() => {
    controllerRef.current?.setCursorState(cursorSnapshot);
  }, [cursorSnapshot]);

  // Sync scene visibility & highlight options
  useEffect(() => {
    const selectedActiveIdx = selectedStepId
      ? (evaluation.activeSteps.find((s) => s.step.id === selectedStepId)
          ?.stepIndex ?? null)
      : null;
    const activeIdx =
      cursorSnapshot.stepIndex !== null &&
      cursorSnapshot.localFraction > 0 &&
      cursorSnapshot.localFraction < 1
        ? cursorSnapshot.stepIndex
        : selectedActiveIdx;

    controllerRef.current?.setOptions({
      showGrid,
      showAxisLabels,
      showTrajectories,
      showRotationAxis,
      showProjection,
      inspectedCursor,
      activeStepIndex: activeIdx,
    });
  }, [
    showGrid,
    showAxisLabels,
    showTrajectories,
    showRotationAxis,
    showProjection,
    inspectedCursor,
    selectedStepId,
    evaluation.activeSteps,
    cursorSnapshot.stepIndex,
    cursorSnapshot.localFraction,
  ]);

  // Smooth rAF playback loop
  useEffect(() => {
    if (!playing || totalSteps === 0) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const targetEnd = playTargetRef.current ?? totalSteps;

      setCursor((prev) => {
        const next = prev + dt * 0.85 * speed;
        if (next >= targetEnd) {
          if (loop && playTargetRef.current === null) {
            return next - totalSteps;
          }
          playTargetRef.current = null;
          setPlaying(false);
          return targetEnd;
        }
        return next;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed, loop, totalSteps]);

  const handleTogglePlay = useCallback(() => {
    if (totalSteps === 0) return;
    setInspectedCursor(null);
    playTargetRef.current = null;
    setPlaying((wasPlaying) => {
      if (!wasPlaying && clampedCursor >= totalSteps) {
        setCursor(0);
      }
      return !wasPlaying;
    });
  }, [totalSteps, clampedCursor]);

  const handleResetPlayback = useCallback(() => {
    setPlaying(false);
    playTargetRef.current = null;
    setInspectedCursor(null);
    setCursor(0);
  }, []);

  const handleStepBackward = useCallback(() => {
    setPlaying(false);
    playTargetRef.current = null;
    setInspectedCursor(null);
    setCursor((prev) => {
      const c = Math.max(0, prev);
      const frac = c - Math.floor(c);
      if (frac > 1e-3) return Math.floor(c);
      return Math.max(0, Math.round(c) - 1);
    });
  }, []);

  const handleStepForward = useCallback(() => {
    setPlaying(false);
    playTargetRef.current = null;
    setInspectedCursor(null);
    setCursor((prev) => {
      const c = Math.min(totalSteps, prev);
      const frac = c - Math.floor(c);
      if (frac > 1e-3) return Math.min(totalSteps, Math.ceil(c));
      return Math.min(totalSteps, Math.round(c) + 1);
    });
  }, [totalSteps]);

  const handleScrub = useCallback((nextCursor: number) => {
    setPlaying(false);
    playTargetRef.current = null;
    setInspectedCursor(null);
    setCursor(nextCursor);
  }, []);

  const handleAddGate = useCallback(
    (kind: GateKind, params: GateParams, playNow: boolean) => {
      const nextStep: GateStep = {
        id: createStepId(),
        kind,
        params: { ...params },
        color: GATE_PALETTE[steps.length % GATE_PALETTE.length],
        enabled: true,
      };
      const prevActiveCount = evaluation.activeSteps.length;
      setSteps((prev) => [...prev, nextStep]);
      setSelectedStepId(nextStep.id);
      setInspectedCursor(null);
      if (playNow) {
        setCursor(prevActiveCount);
        playTargetRef.current = prevActiveCount + 1;
        setPlaying(true);
      } else {
        setPlaying(false);
        playTargetRef.current = null;
        setCursor(prevActiveCount + 1);
      }
    },
    [steps.length, evaluation.activeSteps.length],
  );

  const handleUpdateStep = useCallback(
    (id: string, patch: Partial<GateStep>) => {
      setSteps((prev) =>
        prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      );
    },
    [],
  );

  const handleUpdateStepParams = useCallback(
    (id: string, patch: Partial<GateParams>) => {
      setSteps((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, params: { ...s.params, ...patch } } : s,
        ),
      );
    },
    [],
  );

  const handleDuplicateStep = useCallback((id: string) => {
    setSteps((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      if (idx < 0) return prev;
      const src = prev[idx];
      const copy: GateStep = {
        ...src,
        id: createStepId(),
        params: { ...src.params },
        color: GATE_PALETTE[prev.length % GATE_PALETTE.length],
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      setSelectedStepId(copy.id);
      return next;
    });
  }, []);

  const handleMoveStep = useCallback((id: string, dir: -1 | 1) => {
    setSteps((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  }, []);

  const handleRemoveStep = useCallback((id: string) => {
    setSteps((prev) => prev.filter((s) => s.id !== id));
    setSelectedStepId((curr) => (curr === id ? null : curr));
  }, []);

  const handlePlaySingleStep = useCallback((activeStepIndex: number) => {
    setInspectedCursor(null);
    setCursor(activeStepIndex);
    playTargetRef.current = activeStepIndex + 1;
    setPlaying(true);
  }, []);

  const handleLoadPreset = useCallback((presetId: string) => {
    const preset = SEQUENCE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setPlaying(false);
    playTargetRef.current = null;
    setInspectedCursor(null);
    setInitialTheta(preset.initialTheta);
    setInitialPhi(preset.initialPhi);
    const nextSteps: GateStep[] = preset.steps.map((s, idx) => ({
      id: createStepId(),
      kind: s.kind,
      params: { ...getDefaultGateParams(s.kind), ...(s.params ?? {}) },
      color: GATE_PALETTE[idx % GATE_PALETTE.length],
      enabled: true,
    }));
    setSteps(nextSteps);
    setSelectedStepId(nextSteps[0]?.id ?? null);
    setCursor(0);
    playTargetRef.current = null;
    setPlaying(true);
  }, []);

  const handleClearSequence = useCallback(() => {
    setPlaying(false);
    playTargetRef.current = null;
    setSteps([]);
    setSelectedStepId(null);
    setInspectedCursor(null);
    setCursor(0);
  }, []);

  const handleResetAll = useCallback(() => {
    setPlaying(false);
    playTargetRef.current = null;
    setInitialTheta(0);
    setInitialPhi(0);
    setSteps([]);
    setSelectedStepId(null);
    setInspectedCursor(null);
    setCursor(0);
    controllerRef.current?.setCameraPreset("iso");
  }, []);

  const toolbarNode = (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          {
            label: "Grid",
            active: showGrid,
            toggle: () => setShowGrid((v) => !v),
          },
          {
            label: "Labels",
            active: showAxisLabels,
            toggle: () => setShowAxisLabels((v) => !v),
          },
          {
            label: "Trajectories",
            active: showTrajectories,
            toggle: () => setShowTrajectories((v) => !v),
          },
          {
            label: "Axis n̂",
            active: showRotationAxis,
            toggle: () => setShowRotationAxis((v) => !v),
          },
          {
            label: "Projection",
            active: showProjection,
            toggle: () => setShowProjection((v) => !v),
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            aria-pressed={item.active}
            onClick={item.toggle}
            className={`rounded-sm border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              item.active
                ? "border-secondary/60 bg-secondary/12 text-text"
                : "border-text/15 dark:border-white/15 text-text/55 hover:text-text"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <PlotSelect
          ariaLabel="Load sequence preset"
          placeholder="Presets…"
          value=""
          size="xs"
          options={SEQUENCE_PRESETS.map((p) => ({
            value: p.id,
            label: p.label,
          }))}
          onChange={(val) => {
            if (val) handleLoadPreset(val);
          }}
        />
        <button
          type="button"
          onClick={handleResetAll}
          className="rounded-sm border border-text/15 dark:border-white/15 px-2 py-0.5 text-[11px] font-medium text-text/75 hover:bg-text/8 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
        >
          Reset All
        </button>
        <button
          type="button"
          onClick={() => setToolbarOpen(false)}
          aria-label="Hide top toolbar"
          title="Hide top toolbar"
          className="rounded-sm border border-text/15 dark:border-white/15 px-1.5 py-0.5 text-[11px] text-text/60 hover:text-text cursor-pointer"
        >
          Hide
        </button>
      </div>
    </div>
  );

  const viewportNode = (
    <div
      ref={wrapperRef}
      className="relative size-full bg-[#0b0e17] select-none"
    >
      <canvas ref={canvasRef} className="block size-full cursor-grab" />

      {/* Top-right Camera Presets (solid surface, zero backdrop-blur over WebGL) */}
      <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1 rounded-sm border border-white/15 bg-[#101624] p-0.5 shadow-sm">
        {CAMERA_PRESETS.map((cam) => (
          <button
            key={cam.id}
            type="button"
            title={cam.title}
            onClick={() => controllerRef.current?.setCameraPreset(cam.id)}
            className="rounded-[0.2rem] px-2 py-0.5 font-mono text-[10.5px] font-medium text-slate-200 hover:bg-white/12 hover:text-white cursor-pointer transition-colors whitespace-nowrap"
          >
            {cam.label}
          </button>
        ))}
      </div>

      {/* Bottom-left live Bloch & Ket HUD */}
      <div className="pointer-events-none absolute left-2.5 bottom-2.5 z-20 flex flex-col gap-1 rounded-sm border border-white/15 bg-[#101624]/95 px-2.5 py-1.5 text-[11px] text-slate-100 shadow-sm max-w-[min(22rem,calc(100%-1.5rem))]">
        <div className="overflow-x-auto text-slate-100">
          <Tex
            errorColor="#f87171"
            math={`\\ket{\\psi} = ${ketFormatLatex(cursorSnapshot.currentState, 3)}`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
          <span>
            r = (
            {cursorSnapshot.currentState.bloch
              .map((v) => v.toFixed(2))
              .join(", ")}
            )
          </span>
          <span>
            P(|0⟩) {(cursorSnapshot.currentState.prob0 * 100).toFixed(0)}%
          </span>
          <span>
            P(|1⟩) {(cursorSnapshot.currentState.prob1 * 100).toFixed(0)}%
          </span>
        </div>
        {hoveredPick && (
          <div className="border-t border-white/12 pt-1 font-mono text-[10px] text-sky-300 tabular-nums">
            {hoveredPick.label} · (
            {hoveredPick.bloch.map((v) => v.toFixed(2)).join(", ")}) — click to
            inspect
          </div>
        )}
      </div>

      {webglLost && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-[#0b0e17]/95 p-4 text-center text-slate-200">
          <p className="text-sm font-semibold">3D WebGL context interrupted</p>
          <p className="text-xs text-slate-400">
            Waiting for browser GPU recovery. Reload the page if the sphere
            stays blank.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <PlotWorkspaceShell
      title="Bloch Sphere"
      subtitle="SU(2)"
      panelOpen={panelOpen}
      onTogglePanel={() => setPanelOpen((v) => !v)}
      toolbarOpen={toolbarOpen}
      onToggleToolbar={() => setToolbarOpen((v) => !v)}
      toolbar={toolbarNode}
      viewportHint="Drag to orbit · Scroll to zoom · Click trajectory nodes to inspect"
      sidebar={
        <BlochSidebarPanels
          initialTheta={initialTheta}
          initialPhi={initialPhi}
          onChangeInitialAngles={(theta, phi) => {
            setInitialTheta(theta);
            setInitialPhi(phi);
          }}
          steps={steps}
          evaluation={evaluation}
          cursorSnapshot={cursorSnapshot}
          angleUnit={angleUnit}
          selectedStepId={selectedStepId}
          inspectedCursor={inspectedCursor}
          onSelectStep={(id) => {
            setSelectedStepId(id);
            setInspectedCursor(null);
          }}
          onClearInspectedNode={() => setInspectedCursor(null)}
          onJumpToCursor={(target) => {
            setPlaying(false);
            playTargetRef.current = null;
            setCursor(target);
            setInspectedCursor(null);
          }}
          onAddGate={handleAddGate}
          onUpdateStep={handleUpdateStep}
          onUpdateStepParams={handleUpdateStepParams}
          onDuplicateStep={handleDuplicateStep}
          onMoveStep={handleMoveStep}
          onRemoveStep={handleRemoveStep}
          onPlaySingleStep={handlePlaySingleStep}
          onLoadPreset={handleLoadPreset}
          onClearSequence={handleClearSequence}
        />
      }
      viewport={viewportNode}
      dockedBottom={
        <BlochPlaybackBar
          evaluation={evaluation}
          cursorSnapshot={cursorSnapshot}
          playing={playing}
          speed={speed}
          loop={loop}
          angleUnit={angleUnit}
          onTogglePlay={handleTogglePlay}
          onReset={handleResetPlayback}
          onStepBackward={handleStepBackward}
          onStepForward={handleStepForward}
          onScrub={handleScrub}
          onSpeedChange={setSpeed}
          onLoopChange={setLoop}
          onAngleUnitChange={setAngleUnit}
        />
      }
      initialSidebarWidth={376}
      minSidebarWidth={290}
      maxSidebarWidth={540}
    />
  );
}
