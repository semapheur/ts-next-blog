"use client";

import RampSelect from "lib/components/RampSelect";
import Slider from "lib/components/Slider";
import { validatePdeItem } from "lib/graphing/pdeParser";
import { samplePdeField } from "lib/graphing/pdeSolvers";
import {
  PDE_PRESETS,
  PDE_SOLVER_DESCRIPTORS,
  estimatePdeMemoryBytes,
  getPdePresetById,
  makePdeItemFromPreset,
  makeUniformBoundaries,
  type Pde3DItem,
  type PdeBoundaryType,
  type PdeComputeBackend,
  type PdeDimension,
  type PdeFaceKey,
  type PdeProbe3D,
  type PdeSolutionField,
  type PdeSolverId,
  type PdeVisualMode,
} from "lib/graphing/pdeTypes";
import type { PdeJobStatus } from "lib/graphing/usePdeJobs";
import { useMemo, useState, type ReactNode } from "react";
import {
  PlotColorSwatch,
  PlotNumField,
  PlotRemoveButton,
  PlotSegmented,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

function PdeSubSection({
  title,
  defaultOpen = false,
  summary,
  right,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  summary?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-text/10 dark:border-white/10 pt-1.5">
      <div className="flex items-center justify-between gap-2 pb-1">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-1 text-left text-[10.5px] font-semibold uppercase tracking-wider text-text/70 hover:text-text cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary rounded-sm"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className={`h-2.5 w-2.5 shrink-0 text-text/50 transition-transform duration-150 ${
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
          {summary !== undefined && (
            <span className="ml-auto font-mono text-[10px] font-normal normal-case tracking-normal text-text/50 tabular-nums shrink-0">
              {summary}
            </span>
          )}
        </button>
        {right && <div className="shrink-0">{right}</div>}
      </div>
      {open && <div className="flex flex-col gap-2 pb-1.5 pt-0.5">{children}</div>}
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
  title,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title?: string;
}) {
  return (
    <label
      title={title}
      className="flex items-center gap-1.5 text-[11px] text-text/80 cursor-pointer select-none whitespace-nowrap"
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 accent-secondary cursor-pointer"
      />
      <span>{label}</span>
    </label>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatNum(v: number | null | undefined, digits = 3): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  if (Math.abs(v) < 1e-12) return "0";
  if (Math.abs(v) >= 10000 || Math.abs(v) < 0.001) return v.toExponential(2);
  return v.toFixed(digits);
}

const FACE_LABELS: Record<PdeFaceKey, string> = {
  xMin: "x min",
  xMax: "x max",
  yMin: "y min",
  yMax: "y max",
  zMin: "z min",
  zMax: "z max",
};

const PROBE_COLORS = ["#f43f5e", "#f59e0b", "#10b981", "#06b6d4", "#a855f7"];

export interface PdeControlsProps {
  item: Pde3DItem;
  solution?: PdeSolutionField;
  jobStatus?: PdeJobStatus;
  gpuAvailable: boolean;
  paramValues: Record<string, number>;
  onChange: (patch: Partial<Pde3DItem>) => void;
  onReplace: (next: Pde3DItem) => void;
  onSolve: () => void;
  onCancel: () => void;
}

export default function PdeControls({
  item,
  solution,
  jobStatus,
  gpuAvailable,
  paramValues,
  onChange,
  onReplace,
  onSolve,
  onCancel,
}: PdeControlsProps) {
  const [newVarName, setNewVarName] = useState("");
  const [isoDraft, setIsoDraft] = useState(() => item.visual.isoValues.join(", "));
  const [bcVar, setBcVar] = useState<string>(item.variables[0] ?? "u");

  const validation = useMemo(
    () => validatePdeItem(item, paramValues),
    [item, paramValues],
  );

  const estBytes = useMemo(() => estimatePdeMemoryBytes(item), [item]);
  const activeFaces: PdeFaceKey[] =
    item.dimension === 1
      ? ["xMin", "xMax"]
      : item.dimension === 2
        ? ["xMin", "xMax", "yMin", "yMax"]
        : ["xMin", "xMax", "yMin", "yMax", "zMin", "zMax"];

  const selectedBcVar = item.variables.includes(bcVar)
    ? bcVar
    : (item.variables[0] ?? "u");

  const modeOptions: Array<{ value: PdeVisualMode; label: string }> =
    item.dimension === 1
      ? [
          { value: "curve", label: "Curve" },
          { value: "spacetime", label: "Space-Time" },
        ]
      : item.dimension === 2
        ? [
            { value: "height", label: "Height" },
            { value: "heatmap", label: "Heatmap" },
            { value: "height-contours", label: "Contours" },
            { value: "vector-field", label: "Vectors" },
            { value: "streamlines", label: "Streams" },
          ]
        : [
            { value: "slices", label: "Slices" },
            { value: "isosurface", label: "Iso" },
            { value: "slices-iso", label: "Both" },
            { value: "volumetric", label: "Volume" },
            { value: "vector-field", label: "Vectors" },
            { value: "streamlines", label: "Streams" },
          ];

  const handleApplyPreset = (presetId: string) => {
    const preset = getPdePresetById(presetId);
    if (!preset) return;
    const next = makePdeItemFromPreset(item.id, preset, preset.name, item.color);
    setIsoDraft(next.visual.isoValues.join(", "));
    setBcVar(next.variables[0] ?? "u");
    onReplace(next);
  };

  const handleDimensionChange = (dim: PdeDimension) => {
    const defaultMode: PdeVisualMode =
      dim === 1 ? "spacetime" : dim === 2 ? "height-contours" : "slices-iso";
    const domain = {
      ...item.domain,
      ny: dim >= 2 ? Math.max(15, item.domain.ny <= 1 ? 33 : item.domain.ny) : 1,
      nz: dim >= 3 ? Math.max(13, item.domain.nz <= 1 ? 19 : item.domain.nz) : 1,
      nx:
        dim === 3
          ? Math.min(item.domain.nx, 28)
          : dim === 1
            ? Math.max(48, item.domain.nx)
            : Math.min(80, Math.max(21, item.domain.nx)),
    };
    onChange({
      dimension: dim,
      presetId: null,
      domain,
      visual: {
        ...item.visual,
        mode: defaultMode,
        opacity: dim === 3 ? 0.72 : 0.94,
      },
    });
  };

  const handleAddVariable = () => {
    const v = newVarName.trim().replace(/[^a-zA-Z0-9_]/g, "");
    if (!v || !/^[a-zA-Z]/.test(v) || item.variables.includes(v)) return;
    if (["x", "y", "z", "t", "e", "i", "pi"].includes(v)) return;
    setNewVarName("");
    onChange({
      presetId: null,
      variables: [...item.variables, v],
      equations: {
        ...item.equations,
        [v]: item.timeDependent ? `${v}_t = 0.1 * ${v}_xx` : `${v}_xx = 0`,
      },
      initialConditions: {
        ...item.initialConditions,
        [v]: { valueExpr: "0", velocityExpr: "0" },
      },
      boundaryConditions: {
        ...item.boundaryConditions,
        [v]: makeUniformBoundaries("dirichlet", "0"),
      },
    });
  };

  const handleRemoveVariable = (v: string) => {
    if (item.variables.length <= 1) return;
    const nextVars = item.variables.filter((k) => k !== v);
    const nextEq = { ...item.equations };
    const nextIc = { ...item.initialConditions };
    const nextBc = { ...item.boundaryConditions };
    delete nextEq[v];
    delete nextIc[v];
    delete nextBc[v];
    onChange({
      presetId: null,
      variables: nextVars,
      equations: nextEq,
      initialConditions: nextIc,
      boundaryConditions: nextBc,
      visual: {
        ...item.visual,
        activeVariable: nextVars.includes(item.visual.activeVariable)
          ? item.visual.activeVariable
          : nextVars[0],
      },
    });
  };

  const handleAddProbe = () => {
    const idx = item.probes.length;
    const probe: PdeProbe3D = {
      id: `probe-${Date.now()}-${idx}`,
      label: `P${idx + 1}`,
      u: 0.5,
      v: 0.5,
      w: 0.5,
      color: PROBE_COLORS[idx % PROBE_COLORS.length],
      visible: true,
      showGradient: false,
    };
    onChange({ probes: [...item.probes, probe] });
  };

  const updateProbe = (id: string, patch: Partial<PdeProbe3D>) => {
    onChange({
      probes: item.probes.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const activeStatus = jobStatus?.running
    ? "running"
    : (solution?.status ?? "idle");

  const statusTone =
    activeStatus === "converged"
      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : activeStatus === "running"
        ? "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300"
        : activeStatus === "diverged" ||
            activeStatus === "error" ||
            activeStatus === "unsupported"
          ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          : "border-text/15 bg-text/5 text-text/70";

  const activeVar = item.variables.includes(item.visual.activeVariable)
    ? item.visual.activeVariable
    : (item.variables[0] ?? "u");

  return (
    <div className="flex flex-col gap-1.5 text-[11px] text-text/90">
      {/* 1. Preset & Model */}
      <PdeSubSection
        title="Preset & Equations"
        defaultOpen
        summary={validation.family}
      >
        <div className="flex flex-col gap-1">
          <label className="text-[10px] uppercase tracking-wider text-text/55">
            Preset library
          </label>
          <select
            value={item.presetId ?? ""}
            onChange={(e) => {
              if (e.target.value) handleApplyPreset(e.target.value);
            }}
            className="w-full rounded border border-text/15 bg-background px-2 py-1 text-[11px] text-text focus:border-secondary focus:outline-none"
          >
            <option value="">Custom PDE…</option>
            {(
              [
                "Elliptic",
                "Parabolic",
                "Hyperbolic",
                "Coupled & Nonlinear",
                "1D & 3D",
              ] as const
            ).map((cat) => (
              <optgroup key={cat} label={cat}>
                {PDE_PRESETS.filter((p) => p.category === cat).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {item.presetId && (
            <p className="text-[10px] text-text/55 leading-snug">
              {getPdePresetById(item.presetId)?.shortDesc}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1">
            <PlotSegmented<string>
              ariaLabel="Spatial dimension"
              size="xs"
              value={String(item.dimension)}
              options={[
                { value: "1", label: "1D" },
                { value: "2", label: "2D" },
                { value: "3", label: "3D" },
              ]}
              onChange={(v) => handleDimensionChange(Number(v) as PdeDimension)}
            />
          </div>
          <ToggleRow
            label="Time-dep."
            checked={item.timeDependent}
            onChange={(checked) =>
              onChange({
                timeDependent: checked,
                presetId: null,
                solver: {
                  ...item.solver,
                  solverId: checked ? "explicit-euler" : "sor",
                },
              })
            }
          />
        </div>

        <div className="flex flex-col gap-1.5">
          {item.variables.map((v) => (
            <div key={v} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10.5px] font-semibold text-text/80">
                  Equation ({v})
                </span>
                {item.variables.length > 1 && (
                  <PlotRemoveButton
                    label={`Remove variable ${v}`}
                    onClick={() => handleRemoveVariable(v)}
                  />
                )}
              </div>
              <input
                type="text"
                value={item.equations[v] ?? ""}
                onChange={(e) =>
                  onChange({
                    presetId: null,
                    equations: { ...item.equations, [v]: e.target.value },
                  })
                }
                placeholder={`${v}_t = 0.2 * ${v}_xx or pderiv(${v}, t) = ...`}
                className="w-full rounded border border-text/15 bg-background px-2 py-1 font-mono text-[11px] text-text focus:border-secondary focus:outline-none"
                spellCheck={false}
              />
            </div>
          ))}
          <p className="text-[10px] text-text/50 leading-snug">
            Supports shorthand (<code className="font-mono">u_t, u_xx, u_xy</code>)
            and <code className="font-mono">pderiv(u, x, 2)</code>.
          </p>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newVarName}
              onChange={(e) => setNewVarName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAddVariable();
              }}
              placeholder="Add variable (e.g. v)"
              className="min-w-0 flex-1 rounded border border-text/15 bg-background px-2 py-1 font-mono text-[10.5px] text-text focus:border-secondary focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddVariable}
              className="rounded border border-text/15 bg-text/5 px-2 py-1 text-[10.5px] font-medium hover:bg-text/10 cursor-pointer"
            >
              + Var
            </button>
          </div>
        </div>

        {validation.errors.length > 0 && (
          <div className="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-1.5 text-[10.5px] text-rose-700 dark:text-rose-300">
            {validation.errors.map((err, i) => (
              <div key={i}>{err}</div>
            ))}
          </div>
        )}
        {validation.warnings.length > 0 && (
          <div className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-1.5 text-[10.5px] text-amber-800 dark:text-amber-300">
            {validation.warnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
          </div>
        )}
      </PdeSubSection>

      {/* 2. Domain & Grid */}
      <PdeSubSection
        title="Domain & Grid"
        summary={
          item.dimension === 1
            ? `${item.domain.nx}`
            : item.dimension === 2
              ? `${item.domain.nx}×${item.domain.ny}`
              : `${item.domain.nx}×${item.domain.ny}×${item.domain.nz}`
        }
      >
        <div className="grid grid-cols-3 gap-1.5">
          <PlotNumField
            label="x min"
            value={item.domain.xMin}
            step={0.5}
            onChange={(v) =>
              onChange({ domain: { ...item.domain, xMin: v }, presetId: null })
            }
          />
          <PlotNumField
            label="x max"
            value={item.domain.xMax}
            step={0.5}
            onChange={(v) =>
              onChange({ domain: { ...item.domain, xMax: v }, presetId: null })
            }
          />
          <PlotNumField
            label="nx"
            value={item.domain.nx}
            step={2}
            min={5}
            max={256}
            onChange={(v) =>
              onChange({
                domain: { ...item.domain, nx: Math.round(v) },
                presetId: null,
              })
            }
          />
        </div>
        {item.dimension >= 2 && (
          <div className="grid grid-cols-3 gap-1.5">
            <PlotNumField
              label="y min"
              value={item.domain.yMin}
              step={0.5}
              onChange={(v) =>
                onChange({ domain: { ...item.domain, yMin: v }, presetId: null })
              }
            />
            <PlotNumField
              label="y max"
              value={item.domain.yMax}
              step={0.5}
              onChange={(v) =>
                onChange({ domain: { ...item.domain, yMax: v }, presetId: null })
              }
            />
            <PlotNumField
              label="ny"
              value={item.domain.ny}
              step={2}
              min={5}
              max={160}
              onChange={(v) =>
                onChange({
                  domain: { ...item.domain, ny: Math.round(v) },
                  presetId: null,
                })
              }
            />
          </div>
        )}
        {item.dimension >= 3 && (
          <div className="grid grid-cols-3 gap-1.5">
            <PlotNumField
              label="z min"
              value={item.domain.zMin}
              step={0.5}
              onChange={(v) =>
                onChange({ domain: { ...item.domain, zMin: v }, presetId: null })
              }
            />
            <PlotNumField
              label="z max"
              value={item.domain.zMax}
              step={0.5}
              onChange={(v) =>
                onChange({ domain: { ...item.domain, zMax: v }, presetId: null })
              }
            />
            <PlotNumField
              label="nz"
              value={item.domain.nz}
              step={2}
              min={5}
              max={44}
              onChange={(v) =>
                onChange({
                  domain: { ...item.domain, nz: Math.round(v) },
                  presetId: null,
                })
              }
            />
          </div>
        )}
        {item.timeDependent && (
          <div className="grid grid-cols-2 gap-1.5">
            <PlotNumField
              label="t start"
              value={item.domain.tStart}
              step={0.25}
              onChange={(v) =>
                onChange({
                  domain: { ...item.domain, tStart: v },
                  playback: { ...item.playback, currentTime: v },
                })
              }
            />
            <PlotNumField
              label="t end"
              value={item.domain.tEnd}
              step={0.25}
              onChange={(v) =>
                onChange({ domain: { ...item.domain, tEnd: v } })
              }
            />
          </div>
        )}
        <div className="flex items-center justify-between text-[10px] text-text/55">
          <span>Est. snapshot buffer:</span>
          <span className="font-mono tabular-nums">{formatBytes(estBytes)}</span>
        </div>
      </PdeSubSection>

      {/* 3. Initial & Boundary Conditions */}
      <PdeSubSection title="Initial & Boundary Conditions">
        {item.variables.length > 1 && (
          <PlotSegmented<string>
            ariaLabel="Select variable for IC/BC"
            size="xs"
            value={selectedBcVar}
            options={item.variables.map((v) => ({ value: v, label: v }))}
            onChange={(v) => setBcVar(v)}
          />
        )}
        {item.timeDependent && (
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-col gap-0.5">
              <label className="text-[10px] text-text/60">
                Initial value {selectedBcVar}(x, {item.dimension >= 2 ? "y, " : ""}
                {item.dimension >= 3 ? "z, " : ""}t₀)
              </label>
              <input
                type="text"
                value={item.initialConditions[selectedBcVar]?.valueExpr ?? "0"}
                onChange={(e) =>
                  onChange({
                    presetId: null,
                    initialConditions: {
                      ...item.initialConditions,
                      [selectedBcVar]: {
                        valueExpr: e.target.value,
                        velocityExpr:
                          item.initialConditions[selectedBcVar]?.velocityExpr ?? "0",
                      },
                    },
                  })
                }
                className="w-full rounded border border-text/15 bg-background px-2 py-1 font-mono text-[10.5px] text-text focus:border-secondary focus:outline-none"
                spellCheck={false}
              />
            </div>
            {validation.maxTimeOrder === 2 && (
              <div className="flex flex-col gap-0.5">
                <label className="text-[10px] text-text/60">
                  Initial velocity {selectedBcVar}_t(…, t₀)
                </label>
                <input
                  type="text"
                  value={item.initialConditions[selectedBcVar]?.velocityExpr ?? "0"}
                  onChange={(e) =>
                    onChange({
                      presetId: null,
                      initialConditions: {
                        ...item.initialConditions,
                        [selectedBcVar]: {
                          valueExpr:
                            item.initialConditions[selectedBcVar]?.valueExpr ?? "0",
                          velocityExpr: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full rounded border border-text/15 bg-background px-2 py-1 font-mono text-[10.5px] text-text focus:border-secondary focus:outline-none"
                  spellCheck={false}
                />
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          {activeFaces.map((face) => {
            const faces =
              item.boundaryConditions[selectedBcVar] ??
              makeUniformBoundaries("dirichlet", "0");
            const cfg = faces[face];
            return (
              <div key={face} className="grid grid-cols-[54px_82px_1fr] items-center gap-1">
                <span className="font-mono text-[10px] text-text/65">
                  {FACE_LABELS[face]}
                </span>
                <select
                  value={cfg.type}
                  onChange={(e) =>
                    onChange({
                      presetId: null,
                      boundaryConditions: {
                        ...item.boundaryConditions,
                        [selectedBcVar]: {
                          ...faces,
                          [face]: {
                            ...cfg,
                            type: e.target.value as PdeBoundaryType,
                          },
                        },
                      },
                    })
                  }
                  className="rounded border border-text/15 bg-background px-1 py-0.5 text-[10px] text-text"
                >
                  <option value="dirichlet">Dirichlet</option>
                  <option value="neumann">Neumann</option>
                  <option value="periodic">Periodic</option>
                </select>
                <input
                  type="text"
                  value={cfg.valueExpr}
                  disabled={cfg.type === "periodic"}
                  onChange={(e) =>
                    onChange({
                      presetId: null,
                      boundaryConditions: {
                        ...item.boundaryConditions,
                        [selectedBcVar]: {
                          ...faces,
                          [face]: { ...cfg, valueExpr: e.target.value },
                        },
                      },
                    })
                  }
                  className="min-w-0 rounded border border-text/15 bg-background px-1.5 py-0.5 font-mono text-[10.5px] text-text disabled:opacity-40"
                  spellCheck={false}
                />
              </div>
            );
          })}
        </div>
      </PdeSubSection>

      {/* 4. Solver & Diagnostics */}
      <PdeSubSection
        title="Solver & Diagnostics"
        defaultOpen
        summary={activeStatus}
      >
        <div className="flex flex-col gap-1">
          <select
            value={item.solver.solverId}
            onChange={(e) =>
              onChange({
                solver: {
                  ...item.solver,
                  solverId: e.target.value as PdeSolverId,
                },
              })
            }
            className="w-full rounded border border-text/15 bg-background px-2 py-1 text-[11px] text-text focus:border-secondary focus:outline-none"
          >
            {PDE_SOLVER_DESCRIPTORS.map((desc) => {
              const compat = validation.compatibleSolvers.includes(desc.id);
              return (
                <option key={desc.id} value={desc.id}>
                  {desc.label}
                  {compat ? "" : " (incompatible)"}
                </option>
              );
            })}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {item.timeDependent ? (
            <PlotNumField
              label="dt"
              value={item.solver.timeStep}
              step={0.005}
              min={0.0001}
              onChange={(v) =>
                onChange({ solver: { ...item.solver, timeStep: Math.max(1e-5, v) } })
              }
            />
          ) : (
            <PlotNumField
              label="Max iter"
              value={item.solver.maxIterations}
              step={100}
              min={10}
              max={20000}
              onChange={(v) =>
                onChange({
                  solver: { ...item.solver, maxIterations: Math.round(v) },
                })
              }
            />
          )}
          <PlotNumField
            label="Tolerance"
            value={item.solver.tolerance}
            step={1e-5}
            min={1e-9}
            onChange={(v) =>
              onChange({
                solver: { ...item.solver, tolerance: Math.max(1e-10, v) },
              })
            }
          />
          {item.solver.solverId === "sor" && (
            <PlotNumField
              label="Relax ω"
              value={item.solver.relaxation}
              step={0.05}
              min={0.5}
              max={1.98}
              onChange={(v) =>
                onChange({
                  solver: { ...item.solver, relaxation: Math.min(1.98, Math.max(0.5, v)) },
                })
              }
            />
          )}
          {item.timeDependent && (
            <PlotNumField
              label="Snapshots"
              value={item.solver.snapshotCount}
              step={4}
              min={2}
              max={120}
              onChange={(v) =>
                onChange({
                  solver: { ...item.solver, snapshotCount: Math.round(v) },
                })
              }
            />
          )}
          <PlotNumField
            label="Mem MB"
            value={item.solver.memoryBudgetMb}
            step={8}
            min={4}
            max={512}
            onChange={(v) =>
              onChange({
                solver: { ...item.solver, memoryBudgetMb: Math.max(4, Math.round(v)) },
              })
            }
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Compute backend"
            value={item.solver.backend}
            onChange={(e) =>
              onChange({
                solver: {
                  ...item.solver,
                  backend: e.target.value as PdeComputeBackend,
                },
              })
            }
            className="flex-1 rounded border border-text/15 bg-background px-2 py-1 text-[10.5px] text-text"
          >
            <option value="auto">Auto ({gpuAvailable ? "GPU ready" : "Worker"})</option>
            <option value="worker">CPU Worker</option>
            <option value="gpu" disabled={!gpuAvailable}>
              WebGPU Compute{!gpuAvailable ? " (unavailable)" : ""}
            </option>
          </select>
          <ToggleRow
            label="Auto"
            checked={item.solver.autoSolve}
            onChange={(checked) =>
              onChange({ solver: { ...item.solver, autoSolve: checked } })
            }
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSolve}
            disabled={!validation.valid}
            className="flex-1 rounded bg-secondary px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            {jobStatus?.running ? "Restart Solve" : "Solve PDE"}
          </button>
          {jobStatus?.running && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>

        {jobStatus?.running && (
          <div className="flex flex-col gap-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-text/10">
              <div
                className="h-full bg-secondary transition-all duration-150"
                style={{ width: `${Math.round(jobStatus.fraction * 100)}%` }}
              />
            </div>
            <div className="text-[10px] text-text/60">{jobStatus.label}</div>
          </div>
        )}

        <div className={`rounded border px-2 py-1.5 text-[10.5px] leading-snug ${statusTone}`}>
          <div className="flex items-center justify-between font-semibold uppercase tracking-wide text-[10px]">
            <span>Status: {activeStatus}</span>
            {solution && (
              <span className="font-mono font-normal normal-case opacity-80">
                {solution.diagnostics.backendUsed} ·{" "}
                {solution.diagnostics.wallTimeMs.toFixed(0)} ms
              </span>
            )}
          </div>
          {solution?.message && (
            <div className="mt-0.5 text-[10.5px]">{solution.message}</div>
          )}
          {jobStatus?.error && (
            <div className="mt-0.5 text-[10.5px]">{jobStatus.error}</div>
          )}
          {solution && (
            <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[9.5px] opacity-90">
              <span>iter: {solution.diagnostics.iterations}</span>
              <span>res: {formatNum(solution.diagnostics.residual)}</span>
              <span>CFL: {formatNum(solution.diagnostics.cfl)}</span>
              <span>r: {formatNum(solution.diagnostics.diffusionNumber)}</span>
              <span>mem: {formatBytes(solution.diagnostics.memoryBytes)}</span>
              <span>snaps: {solution.snapshots.length}</span>
            </div>
          )}
        </div>
      </PdeSubSection>

      {/* 5. Visualization */}
      <PdeSubSection title="Visualization" defaultOpen>
        {item.variables.length > 1 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider text-text/55">
              Variable
            </span>
            <PlotSegmented<string>
              ariaLabel="Active PDE variable"
              size="xs"
              fullWidth={false}
              value={activeVar}
              options={item.variables.map((v) => ({ value: v, label: v }))}
              onChange={(v) =>
                onChange({ visual: { ...item.visual, activeVariable: v } })
              }
            />
          </div>
        )}

        <PlotSegmented<PdeVisualMode>
          ariaLabel="PDE visualization mode"
          size="xs"
          value={item.visual.mode}
          options={modeOptions}
          onChange={(mode) => onChange({ visual: { ...item.visual, mode } })}
        />

        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <RampSelect
              value={item.visual.colormap}
              reverse={item.visual.reverseColormap}
              onChange={(colormap) =>
                onChange({ visual: { ...item.visual, colormap } })
              }
            />
          </div>
          <ToggleRow
            label="Rev"
            checked={item.visual.reverseColormap}
            onChange={(reverseColormap) =>
              onChange({ visual: { ...item.visual, reverseColormap } })
            }
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-wider text-text/55">
            Color range
          </span>
          <PlotSegmented<"auto" | "manual">
            ariaLabel="Value range mode"
            size="xs"
            fullWidth={false}
            value={item.visual.valueRangeMode}
            options={[
              { value: "auto", label: "Auto" },
              { value: "manual", label: "Manual" },
            ]}
            onChange={(valueRangeMode) =>
              onChange({ visual: { ...item.visual, valueRangeMode } })
            }
          />
        </div>
        {item.visual.valueRangeMode === "manual" && (
          <div className="grid grid-cols-2 gap-1.5">
            <PlotNumField
              label="min"
              value={item.visual.valueMin}
              step={0.25}
              onChange={(valueMin) =>
                onChange({ visual: { ...item.visual, valueMin } })
              }
            />
            <PlotNumField
              label="max"
              value={item.visual.valueMax}
              step={0.25}
              onChange={(valueMax) =>
                onChange({ visual: { ...item.visual, valueMax } })
              }
            />
          </div>
        )}

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] text-text/60">
            <span>Opacity</span>
            <span className="font-mono tabular-nums">
              {item.visual.opacity.toFixed(2)}
            </span>
          </div>
          <Slider
            value={item.visual.opacity}
            min={0.1}
            max={1}
            step={0.02}
            onValueChange={(opacity) =>
              onChange({ visual: { ...item.visual, opacity } })
            }
          />
        </div>

        {item.dimension <= 2 &&
          item.visual.mode !== "heatmap" &&
          item.visual.mode !== "vector-field" &&
          item.visual.mode !== "streamlines" && (
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[10px] text-text/60">
                <span>Height scale</span>
                <span className="font-mono tabular-nums">
                  {item.visual.surfaceHeightScale.toFixed(2)}
                </span>
              </div>
              <Slider
                value={item.visual.surfaceHeightScale}
                min={0.1}
                max={4}
                step={0.05}
                onValueChange={(surfaceHeightScale) =>
                  onChange({ visual: { ...item.visual, surfaceHeightScale } })
                }
              />
            </div>
          )}

        {item.dimension <= 2 && (
          <div className="flex flex-wrap items-center gap-3">
            <ToggleRow
              label="Contours"
              checked={item.visual.showContours}
              onChange={(showContours) =>
                onChange({ visual: { ...item.visual, showContours } })
              }
            />
            {item.visual.showContours && (
              <>
                <ToggleRow
                  label="Project XY"
                  checked={item.visual.projectedContoursXY}
                  onChange={(projectedContoursXY) =>
                    onChange({ visual: { ...item.visual, projectedContoursXY } })
                  }
                />
                <div className="w-24">
                  <PlotNumField
                    label="Step"
                    value={item.visual.contourInterval}
                    step={0.05}
                    min={0.01}
                    inline
                    onChange={(contourInterval) =>
                      onChange({
                        visual: {
                          ...item.visual,
                          contourInterval: Math.max(0.01, contourInterval),
                        },
                      })
                    }
                  />
                </div>
              </>
            )}
          </div>
        )}

        {item.dimension === 3 &&
          (item.visual.mode === "slices" || item.visual.mode === "slices-iso") && (
            <div className="flex flex-col gap-1.5 rounded border border-text/10 p-1.5">
              <span className="text-[10px] uppercase tracking-wider text-text/55">
                Slicing planes
              </span>
              {(["x", "y", "z"] as const).map((axis) => {
                const pl = item.visual.slicePlanes[axis];
                return (
                  <div key={axis} className="flex items-center gap-2">
                    <ToggleRow
                      label={axis.toUpperCase()}
                      checked={pl.enabled}
                      onChange={(enabled) =>
                        onChange({
                          visual: {
                            ...item.visual,
                            slicePlanes: {
                              ...item.visual.slicePlanes,
                              [axis]: { ...pl, enabled },
                            },
                          },
                        })
                      }
                    />
                    <div className="flex-1">
                      <Slider
                        value={pl.offset}
                        min={0}
                        max={1}
                        step={0.01}
                        disabled={!pl.enabled}
                        onValueChange={(offset) =>
                          onChange({
                            visual: {
                              ...item.visual,
                              slicePlanes: {
                                ...item.visual.slicePlanes,
                                [axis]: { ...pl, offset },
                              },
                            },
                          })
                        }
                      />
                    </div>
                    <span className="w-8 text-right font-mono text-[10px] text-text/60 tabular-nums">
                      {Math.round(pl.offset * 100)}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}

        {item.dimension === 3 &&
          (item.visual.mode === "isosurface" ||
            item.visual.mode === "slices-iso") && (
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase tracking-wider text-text/55">
                Isovalues (comma-separated)
              </label>
              <input
                type="text"
                value={isoDraft}
                onChange={(e) => {
                  setIsoDraft(e.target.value);
                  const parsed = e.target.value
                    .split(",")
                    .map((s) => Number(s.trim()))
                    .filter((n) => Number.isFinite(n));
                  onChange({ visual: { ...item.visual, isoValues: parsed } });
                }}
                placeholder="e.g. 0.4, 0.9"
                className="w-full rounded border border-text/15 bg-background px-2 py-1 font-mono text-[10.5px] text-text"
              />
            </div>
          )}

        {(item.visual.mode === "vector-field" ||
          item.visual.mode === "streamlines") && (
          <div className="flex flex-col gap-1.5 rounded border border-text/10 p-1.5">
            <span className="text-[10px] text-text/55">
              Components (leave blank for gradient ∇{activeVar})
            </span>
            <div className="grid grid-cols-3 gap-1">
              <select
                value={item.visual.vectorCompX}
                onChange={(e) =>
                  onChange({
                    visual: { ...item.visual, vectorCompX: e.target.value },
                  })
                }
                className="rounded border border-text/15 bg-background px-1 py-0.5 text-[10px]"
              >
                <option value="">Vx: ∇x</option>
                {item.variables.map((v) => (
                  <option key={v} value={v}>
                    Vx: {v}
                  </option>
                ))}
              </select>
              <select
                value={item.visual.vectorCompY}
                onChange={(e) =>
                  onChange({
                    visual: { ...item.visual, vectorCompY: e.target.value },
                  })
                }
                className="rounded border border-text/15 bg-background px-1 py-0.5 text-[10px]"
              >
                <option value="">Vy: ∇y</option>
                {item.variables.map((v) => (
                  <option key={v} value={v}>
                    Vy: {v}
                  </option>
                ))}
              </select>
              {item.dimension === 3 && (
                <select
                  value={item.visual.vectorCompZ}
                  onChange={(e) =>
                    onChange({
                      visual: { ...item.visual, vectorCompZ: e.target.value },
                    })
                  }
                  className="rounded border border-text/15 bg-background px-1 py-0.5 text-[10px]"
                >
                  <option value="">Vz: ∇z</option>
                  {item.variables.map((v) => (
                    <option key={v} value={v}>
                      Vz: {v}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <PlotNumField
                label="Density"
                value={item.visual.vectorDensity}
                step={1}
                min={3}
                max={16}
                onChange={(v) =>
                  onChange({
                    visual: { ...item.visual, vectorDensity: Math.round(v) },
                  })
                }
              />
              <PlotNumField
                label="Scale"
                value={item.visual.vectorScale}
                step={0.1}
                min={0.1}
                max={3}
                onChange={(v) =>
                  onChange({ visual: { ...item.visual, vectorScale: v } })
                }
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] text-text/60">Mesh stride</span>
          <div className="w-24">
            <PlotNumField
              label=""
              value={item.visual.viewStride}
              step={1}
              min={1}
              max={6}
              inline
              onChange={(v) =>
                onChange({
                  visual: {
                    ...item.visual,
                    viewStride: Math.max(1, Math.round(v)),
                  },
                })
              }
            />
          </div>
        </div>
      </PdeSubSection>

      {/* 6. Inspection Probes */}
      <PdeSubSection
        title="Inspection Probes"
        summary={item.probes.length}
        right={
          <button
            type="button"
            onClick={handleAddProbe}
            className="rounded border border-text/15 bg-text/5 px-1.5 py-0.5 text-[10px] font-medium hover:bg-text/10 cursor-pointer"
          >
            + Probe
          </button>
        }
      >
        {item.probes.length === 0 ? (
          <p className="text-[10px] text-text/55">
            Add a probe to drag on the domain and inspect interpolated values,
            gradients, and partial derivatives.
          </p>
        ) : (
          item.probes.map((probe) => {
            const x =
              item.domain.xMin + probe.u * (item.domain.xMax - item.domain.xMin);
            const y =
              item.dimension >= 2
                ? item.domain.yMin +
                  probe.v * (item.domain.yMax - item.domain.yMin)
                : 0;
            const z =
              item.dimension >= 3
                ? item.domain.zMin +
                  probe.w * (item.domain.zMax - item.domain.zMin)
                : 0;
            const sample = solution
              ? samplePdeField(solution, activeVar, x, y, z, item.playback.currentTime)
              : null;

            return (
              <div
                key={probe.id}
                className="flex flex-col gap-1.5 rounded border border-text/10 bg-text/[0.02] p-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <PlotColorSwatch
                    color={probe.color}
                    label={`${probe.label} color`}
                    onChange={(color) => updateProbe(probe.id, { color })}
                  />
                  <span className="font-mono text-[10.5px] font-semibold">
                    {probe.label}
                  </span>
                  <ToggleRow
                    label="∇"
                    title="Show gradient arrow"
                    checked={probe.showGradient}
                    onChange={(showGradient) =>
                      updateProbe(probe.id, { showGradient })
                    }
                  />
                  <div className="ml-auto flex items-center gap-1">
                    <PlotVisibilityButton
                      visible={probe.visible}
                      label={`Toggle ${probe.label}`}
                      onToggle={() =>
                        updateProbe(probe.id, { visible: !probe.visible })
                      }
                    />
                    <PlotRemoveButton
                      label={`Remove ${probe.label}`}
                      onClick={() =>
                        onChange({
                          probes: item.probes.filter((p) => p.id !== probe.id),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1">
                  <div className="flex items-center gap-2">
                    <span className="w-6 font-mono text-[10px] text-text/60">x</span>
                    <div className="flex-1">
                      <Slider
                        value={probe.u}
                        min={0}
                        max={1}
                        step={0.01}
                        onValueChange={(u) => updateProbe(probe.id, { u })}
                      />
                    </div>
                    <span className="w-10 text-right font-mono text-[9.5px] tabular-nums">
                      {x.toFixed(2)}
                    </span>
                  </div>
                  {item.dimension >= 2 && (
                    <div className="flex items-center gap-2">
                      <span className="w-6 font-mono text-[10px] text-text/60">y</span>
                      <div className="flex-1">
                        <Slider
                          value={probe.v}
                          min={0}
                          max={1}
                          step={0.01}
                          onValueChange={(v) => updateProbe(probe.id, { v })}
                        />
                      </div>
                      <span className="w-10 text-right font-mono text-[9.5px] tabular-nums">
                        {y.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {item.dimension >= 3 && (
                    <div className="flex items-center gap-2">
                      <span className="w-6 font-mono text-[10px] text-text/60">z</span>
                      <div className="flex-1">
                        <Slider
                          value={probe.w}
                          min={0}
                          max={1}
                          step={0.01}
                          onValueChange={(w) => updateProbe(probe.id, { w })}
                        />
                      </div>
                      <span className="w-10 text-right font-mono text-[9.5px] tabular-nums">
                        {z.toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>

                {sample && sample.valid && (
                  <div className="rounded bg-text/5 px-1.5 py-1 font-mono text-[9.5px] leading-relaxed text-text/80">
                    <div className="text-[9px] font-sans font-semibold uppercase tracking-wider text-text/55">
                      Interpolated (numerical) · t = {sample.time.toFixed(2)}
                    </div>
                    <div>
                      {activeVar} ≈ {formatNum(sample.value, 4)} · Δ{activeVar} ≈{" "}
                      {formatNum(sample.laplacian, 3)}
                    </div>
                    <div>
                      ∇{activeVar} ≈ ({formatNum(sample.gradient.x, 3)},{" "}
                      {formatNum(sample.gradient.y, 3)}
                      {item.dimension === 3
                        ? `, ${formatNum(sample.gradient.z, 3)}`
                        : ""}
                      )
                    </div>
                    <div className="opacity-80">
                      u_xx={formatNum(sample.partials.uxx, 2)}
                      {item.dimension >= 2
                        ? ` u_yy=${formatNum(sample.partials.uyy, 2)} u_xy=${formatNum(sample.partials.uxy, 2)}`
                        : ""}
                      {item.dimension >= 3
                        ? ` u_zz=${formatNum(sample.partials.uzz, 2)}`
                        : ""}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </PdeSubSection>
    </div>
  );
}
