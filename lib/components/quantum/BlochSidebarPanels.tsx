"use client";

import { useMemo, useState } from "react";
import Slider from "lib/components/Slider";
import Tex from "lib/components/Tex";
import {
  PlotColorSwatch,
  PlotExpandButton,
  PlotMoveButtons,
  PlotNumField,
  PlotRemoveButton,
  PlotSection,
  PlotSegmented,
  PlotSelect,
  PlotVisibilityButton,
} from "lib/components/plot/PlotUiPrimitives";
import {
  GateCircuitGlyph,
  GateParamEditor,
} from "lib/components/quantum/GateCircuitGlyph";
import {
  BASIS_STATE_PRESETS,
  cFormat,
  formatAngleValue,
  GATE_DEFINITION_MAP,
  GATE_DEFINITIONS,
  gateMatrix,
  getDefaultGateParams,
  ketFormatLatex,
  MAT2_IDENTITY,
  mat2FormatLatex,
  snapshotFromState,
  stateFromAngles,
  type GateCategory,
  type GateKind,
  type GateParams,
  type GateStep,
  type PlaybackCursorSnapshot,
  type SequenceEvaluation,
  type StepEvaluation,
} from "lib/quantum/blochMath";

type CategoryFilter = "All" | GateCategory;

export interface SequencePresetDef {
  id: string;
  label: string;
  initialTheta: number;
  initialPhi: number;
  steps: Array<{ kind: GateKind; params?: Partial<GateParams> }>;
}

export const SEQUENCE_PRESETS: SequencePresetDef[] = [
  {
    id: "clifford-walk",
    label: "Clifford Walk (H → S → X)",
    initialTheta: 0,
    initialPhi: 0,
    steps: [{ kind: "H" }, { kind: "S" }, { kind: "X" }],
  },
  {
    id: "phase-kick",
    label: "Phase Kickback (H → T → H)",
    initialTheta: 0,
    initialPhi: 0,
    steps: [{ kind: "H" }, { kind: "T" }, { kind: "H" }],
  },
  {
    id: "rotation-cycle",
    label: "3-Axis Rotation (Rx → Ry → Rz)",
    initialTheta: 0,
    initialPhi: 0,
    steps: [
      { kind: "Rx", params: { theta: Math.PI / 2 } },
      { kind: "Ry", params: { theta: Math.PI / 3 } },
      { kind: "Rz", params: { theta: (2 * Math.PI) / 3 } },
    ],
  },
  {
    id: "basis-flip",
    label: "Pauli Cycle (X → Y → Z)",
    initialTheta: Math.PI / 3,
    initialPhi: Math.PI / 6,
    steps: [{ kind: "X" }, { kind: "Y" }, { kind: "Z" }],
  },
  {
    id: "fractional-powers",
    label: "Power Ladder (√X → Z^0.5 → P₃)",
    initialTheta: 0,
    initialPhi: 0,
    steps: [
      { kind: "SX" },
      { kind: "Zp", params: { powerT: 0.5 } },
      { kind: "Pk", params: { discreteK: 3 } },
    ],
  },
];

export interface BlochSidebarPanelsProps {
  initialTheta: number;
  initialPhi: number;
  onChangeInitialAngles: (theta: number, phi: number) => void;
  steps: GateStep[];
  evaluation: SequenceEvaluation;
  cursorSnapshot: PlaybackCursorSnapshot;
  angleUnit: "rad" | "deg";
  selectedStepId: string | null;
  inspectedCursor: number | null;
  onSelectStep: (id: string | null) => void;
  onClearInspectedNode: () => void;
  onJumpToCursor: (cursor: number) => void;
  onAddGate: (kind: GateKind, params: GateParams, playNow: boolean) => void;
  onUpdateStep: (id: string, patch: Partial<GateStep>) => void;
  onUpdateStepParams: (id: string, patch: Partial<GateParams>) => void;
  onDuplicateStep: (id: string) => void;
  onMoveStep: (id: string, dir: -1 | 1) => void;
  onRemoveStep: (id: string) => void;
  onPlaySingleStep: (activeStepIndex: number) => void;
  onLoadPreset: (presetId: string) => void;
  onClearSequence: () => void;
}

export default function BlochSidebarPanels({
  initialTheta,
  initialPhi,
  onChangeInitialAngles,
  steps,
  evaluation,
  cursorSnapshot,
  angleUnit,
  selectedStepId,
  inspectedCursor,
  onSelectStep,
  onClearInspectedNode,
  onJumpToCursor,
  onAddGate,
  onUpdateStep,
  onUpdateStepParams,
  onDuplicateStep,
  onMoveStep,
  onRemoveStep,
  onPlaySingleStep,
  onLoadPreset,
  onClearSequence,
}: BlochSidebarPanelsProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [draftKind, setDraftKind] = useState<GateKind>("H");
  const [draftParams, setDraftParams] = useState<GateParams>(() =>
    getDefaultGateParams("H"),
  );
  const [expandedStepId, setExpandedStepId] = useState<string | null>(null);

  const isDeg = angleUnit === "deg";
  const draftDef = GATE_DEFINITION_MAP[draftKind];
  const draftMatrix = useMemo(
    () => gateMatrix(draftKind, draftParams),
    [draftKind, draftParams],
  );

  const filteredGates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GATE_DEFINITIONS.filter((def) => {
      if (category !== "All" && def.category !== category) return false;
      if (!q) return true;
      return (
        def.name.toLowerCase().includes(q) ||
        def.shortLabel.toLowerCase().includes(q) ||
        def.kind.toLowerCase().includes(q) ||
        def.description.toLowerCase().includes(q) ||
        def.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [search, category]);

  const initialSnap = useMemo(
    () =>
      snapshotFromState(
        stateFromAngles(initialTheta, initialPhi, 0),
        initialPhi,
      ),
    [initialTheta, initialPhi],
  );

  const selectDraftGate = (kind: GateKind) => {
    setDraftKind(kind);
    setDraftParams(getDefaultGateParams(kind));
  };

  // Map step.id -> active evaluation index
  const activeStepMap = useMemo(() => {
    const map = new Map<string, StepEvaluation>();
    for (const s of evaluation.activeSteps) {
      map.set(s.step.id, s);
    }
    return map;
  }, [evaluation.activeSteps]);

  // Determine inspected state & operator for Section 4
  const inspectedInfo = useMemo(() => {
    if (inspectedCursor !== null) {
      const idx = Math.round(inspectedCursor);
      if (idx <= 0 || evaluation.activeSteps.length === 0) {
        return {
          mode: "node" as const,
          title: "Initial State |ψ₀⟩",
          cursor: 0,
          state: evaluation.initialState,
          cumulativeMatrix: MAT2_IDENTITY,
          stepEval: evaluation.activeSteps[0] ?? null,
        };
      }
      const clampedIdx = Math.min(evaluation.activeSteps.length, idx) - 1;
      const se = evaluation.activeSteps[clampedIdx];
      return {
        mode: "node" as const,
        title: `After #${clampedIdx + 1} ${se.displayLabel}`,
        cursor: clampedIdx + 1,
        state: se.outputState,
        cumulativeMatrix: se.cumulativeMatrix,
        stepEval: se,
      };
    }

    const selectedEval = selectedStepId
      ? activeStepMap.get(selectedStepId) ?? null
      : null;

    return {
      mode: "live" as const,
      title:
        evaluation.activeSteps.length === 0
          ? "Initial State |ψ₀⟩"
          : cursorSnapshot.cursor <= 0
            ? "Initial State |ψ₀⟩"
            : cursorSnapshot.cursor >= evaluation.activeSteps.length
              ? `Final State (${evaluation.activeSteps.length}/${evaluation.activeSteps.length})`
              : `During #${(cursorSnapshot.stepIndex ?? 0) + 1} ${cursorSnapshot.activeStep?.displayLabel ?? ""}`,
      cursor: cursorSnapshot.cursor,
      state: cursorSnapshot.currentState,
      cumulativeMatrix: cursorSnapshot.cumulativeMatrix,
      stepEval: selectedEval ?? cursorSnapshot.activeStep,
    };
  }, [
    inspectedCursor,
    evaluation,
    cursorSnapshot,
    selectedStepId,
    activeStepMap,
  ]);

  const thetaDisplay = isDeg ? (initialTheta * 180) / Math.PI : initialTheta;
  const phiDisplay = isDeg ? (initialPhi * 180) / Math.PI : initialPhi;

  return (
    <div className="flex flex-col text-text">
      {/* 1. Initial State */}
      <PlotSection
        title="Initial State |ψ₀⟩"
        summary={
          <span className="font-mono">
            ({initialSnap.bloch.map((v) => v.toFixed(2)).join(", ")})
          </span>
        }
        defaultOpen={true}
      >
        <div className="grid grid-cols-6 gap-1">
          {BASIS_STATE_PRESETS.map((preset) => {
            const active =
              Math.abs(initialTheta - preset.theta) < 1e-4 &&
              (preset.theta < 1e-4 ||
                Math.abs(preset.theta - Math.PI) < 1e-4 ||
                Math.abs(initialPhi - preset.phi) < 1e-4);
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => onChangeInitialAngles(preset.theta, preset.phi)}
                className={`rounded-sm border py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "border-secondary bg-secondary/15 text-secondary"
                    : "border-text/15 dark:border-white/15 text-text/75 hover:border-text/30 hover:text-text"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="text-text/70">Polar (θ)</span>
            <span className="font-mono text-text/75 tabular-nums">
              {formatAngleValue(initialTheta, angleUnit, 3)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Slider
                aria-label="Initial state polar angle theta"
                value={thetaDisplay}
                min={0}
                max={isDeg ? 180 : Math.PI}
                step={isDeg ? 5 : Math.PI / 24}
                onValueChange={(val) =>
                  onChangeInitialAngles(
                    isDeg ? (val * Math.PI) / 180 : val,
                    initialPhi,
                  )
                }
              />
            </div>
            <div className="w-20 shrink-0">
              <PlotNumField
                label=""
                value={Number(thetaDisplay.toFixed(4))}
                min={0}
                max={isDeg ? 180 : Math.PI}
                step={isDeg ? 15 : 0.1}
                onChange={(val) => {
                  const rad = isDeg ? (val * Math.PI) / 180 : val;
                  onChangeInitialAngles(
                    Math.max(0, Math.min(Math.PI, rad)),
                    initialPhi,
                  );
                }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="text-text/70">Azimuth (φ)</span>
            <span className="font-mono text-text/75 tabular-nums">
              {formatAngleValue(initialPhi, angleUnit, 3)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Slider
                aria-label="Initial state azimuthal angle phi"
                value={phiDisplay}
                min={0}
                max={isDeg ? 360 : 2 * Math.PI}
                step={isDeg ? 5 : Math.PI / 24}
                onValueChange={(val) =>
                  onChangeInitialAngles(
                    initialTheta,
                    isDeg ? (val * Math.PI) / 180 : val,
                  )
                }
              />
            </div>
            <div className="w-20 shrink-0">
              <PlotNumField
                label=""
                value={Number(phiDisplay.toFixed(4))}
                min={0}
                max={isDeg ? 360 : 2 * Math.PI}
                step={isDeg ? 15 : 0.1}
                onChange={(val) => {
                  const rad = isDeg ? (val * Math.PI) / 180 : val;
                  onChangeInitialAngles(
                    initialTheta,
                    Math.max(0, Math.min(2 * Math.PI, rad)),
                  );
                }}
              />
            </div>
          </div>
        </div>

        <div className="rounded-sm border border-text/12 dark:border-white/12 bg-text/3 dark:bg-white/3 px-2.5 py-1.5 text-xs overflow-x-auto">
          <Tex
            errorColor="#dc2626"
            math={`\\ket{\\psi_0} = ${ketFormatLatex(initialSnap, 3)}`}
          />
        </div>
      </PlotSection>

      {/* 2. Gate Library */}
      <PlotSection
        title="Gate Library"
        summary={`${GATE_DEFINITIONS.length} gates`}
        defaultOpen={true}
      >
        <div className="flex flex-col gap-1.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search gates (e.g. Hadamard, Rx, T, phase, U)…"
            aria-label="Search single-qubit gates"
            className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs text-text placeholder:text-text/45 focus-visible:border-secondary focus-visible:outline-none"
          />

          <PlotSegmented<CategoryFilter>
            ariaLabel="Gate category filter"
            value={category}
            size="xs"
            options={[
              { value: "All", label: "All" },
              { value: "Pauli & Identity", label: "Pauli" },
              { value: "Clifford & Phase", label: "Clifford" },
              { value: "Rotations", label: "Rot" },
              { value: "Powers & General", label: "Pow/U" },
            ]}
            onChange={setCategory}
          />
        </div>

        <div className="grid max-h-48 grid-cols-3 gap-1 overflow-y-auto pr-0.5">
          {filteredGates.map((def) => {
            const active = draftKind === def.kind;
            return (
              <button
                key={def.kind}
                type="button"
                onClick={() => selectDraftGate(def.kind)}
                title={`${def.name}: ${def.description}`}
                className={`flex flex-col items-center justify-center gap-1 rounded-sm border px-1.5 py-1.5 text-center transition-colors cursor-pointer ${
                  active
                    ? "border-secondary bg-secondary/12 text-text"
                    : "border-text/15 dark:border-white/15 bg-primary hover:border-text/30 hover:bg-text/4 dark:hover:bg-white/5 text-text/80"
                }`}
              >
                <GateCircuitGlyph kind={def.kind} compact />
                <span className="w-full truncate font-mono text-[10.5px] font-medium">
                  {def.shortLabel}
                </span>
              </button>
            );
          })}
          {filteredGates.length === 0 && (
            <div className="col-span-3 py-3 text-center text-[11px] text-text/50">
              No gates match “{search}”.
            </div>
          )}
        </div>

        {/* Selected Gate Preview + Parameters + Add/Apply */}
        <div className="flex flex-col gap-2 rounded-sm border border-text/15 dark:border-white/15 bg-text/3 dark:bg-white/3 p-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-text">
                {draftDef.name}
              </div>
              <p className="mt-0.5 text-[10.5px] leading-snug text-text/65">
                {draftDef.description}
              </p>
            </div>
            <GateCircuitGlyph kind={draftKind} />
          </div>

          <div className="overflow-x-auto rounded-sm border border-text/10 dark:border-white/10 bg-primary/70 px-2 py-1.5 text-[11px]">
            <div className="mb-1 text-text/75">
              <Tex errorColor="#dc2626" math={draftDef.operatorLatex} />
            </div>
            <div className="text-text">
              <Tex
                errorColor="#dc2626"
                math={`U = ${mat2FormatLatex(draftMatrix, 3)}`}
              />
            </div>
          </div>

          <GateParamEditor
            fields={draftDef.paramFields}
            params={draftParams}
            angleUnit={angleUnit}
            onChange={(patch) =>
              setDraftParams((prev) => ({ ...prev, ...patch }))
            }
          />

          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onAddGate(draftKind, draftParams, true)}
              className="rounded-sm bg-secondary px-2.5 py-1.5 text-[11px] font-medium text-white hover:opacity-90 cursor-pointer transition-opacity whitespace-nowrap"
            >
              Apply &amp; Animate
            </button>
            <button
              type="button"
              onClick={() => onAddGate(draftKind, draftParams, false)}
              className="rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2.5 py-1.5 text-[11px] font-medium text-text/85 hover:bg-text/6 dark:hover:bg-white/10 cursor-pointer transition-colors whitespace-nowrap"
            >
              + Add to Queue
            </button>
          </div>
        </div>
      </PlotSection>

      {/* 3. Gate Sequence */}
      <PlotSection
        title="Gate Sequence"
        summary={
          steps.length === 0
            ? "Empty"
            : `${evaluation.activeSteps.length}/${steps.length} active`
        }
        defaultOpen={true}
      >
        <div className="flex items-center gap-1.5">
          <PlotSelect
            ariaLabel="Load example gate sequence"
            placeholder="Load example sequence…"
            value=""
            size="xs"
            className="min-w-0 flex-1"
            options={SEQUENCE_PRESETS.map((p) => ({
              value: p.id,
              label: p.label,
            }))}
            onChange={(val) => {
              if (val) onLoadPreset(val);
            }}
          />
          {steps.length > 0 && (
            <button
              type="button"
              onClick={onClearSequence}
              className="shrink-0 rounded-sm border border-text/15 dark:border-white/15 px-2 py-1 text-[10.5px] font-medium text-text/70 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400 cursor-pointer transition-colors whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </div>

        {steps.length === 0 ? (
          <div className="rounded-sm border border-dashed border-text/18 dark:border-white/18 px-3 py-3 text-center text-[11px] text-text/55">
            Sequence is empty at{" "}
            <span className="font-mono text-text/80">|ψ₀⟩</span>. Pick a gate
            above or load an example sequence.
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {steps.map((step, rawIdx) => {
              const def = GATE_DEFINITION_MAP[step.kind];
              const stepEval = activeStepMap.get(step.id);
              const isPlayingHere =
                stepEval !== undefined &&
                cursorSnapshot.stepIndex === stepEval.stepIndex &&
                cursorSnapshot.localFraction > 0 &&
                cursorSnapshot.localFraction < 1;
              const isSelected = selectedStepId === step.id;
              const isExpanded = expandedStepId === step.id;

              return (
                <div
                  key={step.id}
                  className={`rounded-sm border transition-colors ${
                    isPlayingHere || isSelected
                      ? "border-secondary bg-secondary/8"
                      : "border-text/15 dark:border-white/15 bg-primary"
                  } ${!step.enabled ? "opacity-55" : ""}`}
                >
                  <div className="flex items-center gap-1 px-1.5 py-1">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20 dark:border-white/25"
                      style={{ backgroundColor: step.color }}
                    />
                    <button
                      type="button"
                      onClick={() => onSelectStep(step.id)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                    >
                      <span className="font-mono text-[10px] text-text/50 tabular-nums shrink-0">
                        #{rawIdx + 1}
                      </span>
                      <GateCircuitGlyph kind={step.kind} compact />
                      <span className="truncate font-mono text-[11px] font-medium text-text">
                        {stepEval?.displayLabel ?? def.shortLabel}
                      </span>
                    </button>

                    {stepEval && (
                      <button
                        type="button"
                        onClick={() => onPlaySingleStep(stepEval.stepIndex)}
                        title={`Animate step #${stepEval.stepIndex + 1}`}
                        aria-label={`Animate step ${stepEval.stepIndex + 1}`}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-[10px] text-secondary hover:bg-secondary/15 cursor-pointer transition-colors"
                      >
                        ▶
                      </button>
                    )}

                    <PlotMoveButtons
                      canMoveUp={rawIdx > 0}
                      canMoveDown={rawIdx < steps.length - 1}
                      onMoveUp={() => onMoveStep(step.id, -1)}
                      onMoveDown={() => onMoveStep(step.id, 1)}
                      label={`step ${rawIdx + 1}`}
                    />

                    <button
                      type="button"
                      onClick={() => onDuplicateStep(step.id)}
                      title="Duplicate gate"
                      aria-label={`Duplicate gate ${rawIdx + 1}`}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-text/55 hover:bg-text/10 hover:text-text dark:hover:bg-white/10 cursor-pointer transition-colors"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                      >
                        <rect x="5" y="5" width="8.5" height="8.5" rx="1" />
                        <path d="M11 3H3.5A1.5 1.5 0 0 0 2 4.5V12" />
                      </svg>
                    </button>

                    <PlotVisibilityButton
                      visible={step.enabled}
                      onToggle={() =>
                        onUpdateStep(step.id, { enabled: !step.enabled })
                      }
                      label={
                        step.enabled
                          ? `Disable gate ${rawIdx + 1}`
                          : `Enable gate ${rawIdx + 1}`
                      }
                    />

                    <PlotExpandButton
                      expanded={isExpanded}
                      onToggle={() =>
                        setExpandedStepId(isExpanded ? null : step.id)
                      }
                    />

                    <PlotRemoveButton
                      onClick={() => onRemoveStep(step.id)}
                      label={`Remove gate ${rawIdx + 1}`}
                    />
                  </div>

                  {stepEval && (
                    <div className="border-t border-text/8 dark:border-white/8 px-2 py-1 flex items-center justify-between gap-2 text-[10px] font-mono text-text/60 tabular-nums">
                      <span className="truncate">
                        → ({stepEval.outputState.bloch.map((v) => v.toFixed(2)).join(", ")})
                      </span>
                      <span>
                        P(|1⟩) {(stepEval.outputState.prob1 * 100).toFixed(0)}%
                      </span>
                    </div>
                  )}

                  {isExpanded && (
                    <div className="border-t border-text/12 dark:border-white/12 bg-text/3 dark:bg-white/3 px-2.5 py-2 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] text-text/65">
                          Trajectory color
                        </span>
                        <PlotColorSwatch
                          color={step.color}
                          onChange={(color) => onUpdateStep(step.id, { color })}
                          label={`Trajectory color for gate ${rawIdx + 1}`}
                        />
                      </div>
                      {def.paramFields.length > 0 ? (
                        <GateParamEditor
                          fields={def.paramFields}
                          params={step.params}
                          angleUnit={angleUnit}
                          onChange={(patch) =>
                            onUpdateStepParams(step.id, patch)
                          }
                        />
                      ) : (
                        <div className="text-[10.5px] text-text/55">
                          Fixed unitary operator (no tunable parameters).
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </PlotSection>

      {/* 4. State & Operator Inspector */}
      <PlotSection
        title="State & Operator Inspector"
        summary={
          inspectedInfo.mode === "node" ? "Pinned Node" : "Live"
        }
        defaultOpen={true}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-medium text-text/85">
            {inspectedInfo.title}
          </span>
          {inspectedInfo.mode === "node" && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onJumpToCursor(inspectedInfo.cursor)}
                className="rounded-sm border border-secondary/40 bg-secondary/10 px-1.5 py-0.5 text-[10px] font-medium text-secondary hover:bg-secondary/20 cursor-pointer whitespace-nowrap"
              >
                Seek Here
              </button>
              <button
                type="button"
                onClick={onClearInspectedNode}
                className="rounded-sm border border-text/15 dark:border-white/15 px-1.5 py-0.5 text-[10px] text-text/70 hover:text-text cursor-pointer whitespace-nowrap"
              >
                Resume Live
              </button>
            </div>
          )}
        </div>

        {/* Quantum State Readout */}
        <div className="flex flex-col gap-2 rounded-sm border border-text/15 dark:border-white/15 bg-text/3 dark:bg-white/3 p-2.5">
          <div className="overflow-x-auto text-xs text-text">
            <Tex
              errorColor="#dc2626"
              math={`\\ket{\\psi} = ${ketFormatLatex(inspectedInfo.state, 3)}`}
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[10.5px] font-mono tabular-nums">
            <div className="rounded-sm border border-text/10 dark:border-white/10 bg-primary/60 px-2 py-1">
              <div className="text-text/55">α = ⟨0|ψ⟩</div>
              <div className="truncate text-text">
                {cFormat(inspectedInfo.state.alpha, 3)}
              </div>
            </div>
            <div className="rounded-sm border border-text/10 dark:border-white/10 bg-primary/60 px-2 py-1">
              <div className="text-text/55">β = ⟨1|ψ⟩</div>
              <div className="truncate text-text">
                {cFormat(inspectedInfo.state.beta, 3)}
              </div>
            </div>
          </div>

          {/* Probability Bars */}
          <div className="flex flex-col gap-1 text-[10.5px] font-mono tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-text/70">P(|0⟩) = |α|²</span>
              <span>{(inspectedInfo.state.prob0 * 100).toFixed(1)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-text/12 dark:bg-white/12">
              <div
                className="h-full bg-sky-400 transition-[width] duration-75"
                style={{ width: `${inspectedInfo.state.prob0 * 100}%` }}
              />
            </div>

            <div className="mt-0.5 flex items-center justify-between">
              <span className="text-text/70">P(|1⟩) = |β|²</span>
              <span>{(inspectedInfo.state.prob1 * 100).toFixed(1)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-text/12 dark:bg-white/12">
              <div
                className="h-full bg-amber-400 transition-[width] duration-75"
                style={{ width: `${inspectedInfo.state.prob1 * 100}%` }}
              />
            </div>
          </div>

          {/* Bloch Coordinates & Phases */}
          <div className="grid grid-cols-2 gap-x-2 gap-y-1 border-t border-text/10 dark:border-white/10 pt-1.5 text-[10.5px] font-mono tabular-nums">
            <span className="text-text/60">Bloch (x,y,z)</span>
            <span className="text-right text-text">
              ({inspectedInfo.state.bloch.map((v) => v.toFixed(3)).join(", ")})
            </span>

            <span className="text-text/60">θ / φ</span>
            <span className="text-right text-text">
              {formatAngleValue(inspectedInfo.state.theta, angleUnit, 2).replace(" rad", "")}{" "}
              /{" "}
              {formatAngleValue(inspectedInfo.state.phi, angleUnit, 2).replace(" rad", "")}
            </span>

            <span className="text-text/60">Rel. phase</span>
            <span className="text-right text-text">
              {formatAngleValue(inspectedInfo.state.relativePhase, angleUnit, 3)}
            </span>

            <span className="text-text/60">Global phase</span>
            <span className="text-right text-text">
              {formatAngleValue(inspectedInfo.state.globalPhase, angleUnit, 3)}
            </span>
          </div>
        </div>

        {/* Selected / Active Gate Operator & Cumulative Unitary */}
        {inspectedInfo.stepEval && (
          <div className="flex flex-col gap-1.5 rounded-sm border border-text/15 dark:border-white/15 bg-text/3 dark:bg-white/3 p-2.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-text">
                Step #{inspectedInfo.stepEval.stepIndex + 1}:{" "}
                <span className="font-mono">
                  {inspectedInfo.stepEval.displayLabel}
                </span>
              </span>
              <span className="font-mono text-[10px] text-text/60 tabular-nums">
                rot{" "}
                {formatAngleValue(
                  inspectedInfo.stepEval.axisAngle.angle,
                  angleUnit,
                  2,
                )}
              </span>
            </div>

            <div className="font-mono text-[10px] text-text/65 tabular-nums">
              Axis n̂ = (
              {inspectedInfo.stepEval.axisAngle.axis
                .map((v) => v.toFixed(2))
                .join(", ")}
              )
            </div>

            <div className="overflow-x-auto rounded-sm border border-text/10 dark:border-white/10 bg-primary/70 px-2 py-1.5">
              <Tex
                errorColor="#dc2626"
                math={`U_{\\text{gate}} = ${mat2FormatLatex(inspectedInfo.stepEval.matrix, 3)}`}
              />
            </div>

            <div className="grid grid-cols-1 gap-0.5 font-mono text-[10px] text-text/70 tabular-nums">
              <div>
                In: ({inspectedInfo.stepEval.inputState.bloch.map((v) => v.toFixed(2)).join(", ")})
              </div>
              <div>
                Out: ({inspectedInfo.stepEval.outputState.bloch.map((v) => v.toFixed(2)).join(", ")})
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1 rounded-sm border border-text/15 dark:border-white/15 bg-text/3 dark:bg-white/3 p-2.5 text-[11px]">
          <span className="font-semibold text-text/80">
            Cumulative Unitary (U_total)
          </span>
          <div className="overflow-x-auto rounded-sm border border-text/10 dark:border-white/10 bg-primary/70 px-2 py-1.5">
            <Tex
              errorColor="#dc2626"
              math={`U_{\\text{total}} = ${mat2FormatLatex(inspectedInfo.cumulativeMatrix, 3)}`}
            />
          </div>
        </div>
      </PlotSection>
    </div>
  );
}
