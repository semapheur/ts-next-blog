"use client";

import Slider from "lib/components/Slider";
import Tex from "lib/components/Tex";
import { formatValue } from "lib/graphing/mathEngine";
import type {
  AngleUnit,
  Vector2DAddSubConstruction,
  Vector2DArithmeticKind,
  Vector2DArithmeticOp,
  Vector2DItem,
  Vector2DLineStyle,
  Vector2DMatrixPreset,
  Vector2DMatrixTransform,
  Vector2DProjectionDirection,
} from "lib/graphing/types";
import {
  arithRefId,
  computeMatrixFromPreset,
  formatVectorAngle,
  getSelectableVectorRefs,
  makeDefaultVectorArithmeticOp,
  makeDefaultVectorMatrixTransform,
  txRefId,
  vecRefId,
  vectorAngleRad,
  vectorMagnitude,
  type ResolvedVectorSystem,
} from "lib/graphing/vector2dEngine";
import { useState, type ReactNode } from "react";
import {
  PlotColorSwatch,
  PlotNumField,
  PlotRemoveButton,
  PlotSegmented,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

function VectorSubSection({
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

function RefSelect({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: string;
  options: ReturnType<typeof getSelectableVectorRefs>;
  onChange: (refId: string) => void;
  ariaLabel: string;
}) {
  const hasCurrent = options.some((o) => o.refId === value);
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-w-0 flex-1 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-1 text-[11px] text-text focus-visible:border-secondary focus-visible:outline-none"
    >
      {!hasCurrent && (
        <option value={value}>Unavailable / cycle</option>
      )}
      {options.map((opt) => (
        <option key={opt.refId} value={opt.refId}>
          {opt.label}
          {opt.kind === "arithmetic"
            ? " (sum)"
            : opt.kind === "transform"
              ? " (tx)"
              : ""}
        </option>
      ))}
    </select>
  );
}

export function Vector2DControls({
  item,
  allVectors,
  resolvedSystem,
  angleUnit,
  onUpdate,
}: {
  item: Vector2DItem;
  allVectors: Vector2DItem[];
  resolvedSystem: ResolvedVectorSystem;
  angleUnit: AngleUnit;
  onUpdate: (patch: Partial<Vector2DItem>) => void;
}) {
  const ownerRefId = vecRefId(item.id);
  const mag = vectorMagnitude(item.vx, item.vy);
  const angleRad = vectorAngleRad(item.vx, item.vy);
  const displayAngle =
    angleRad === null
      ? 0
      : angleUnit === "deg"
        ? (angleRad * 180) / Math.PI
        : angleRad;
  const angleStep = angleUnit === "deg" ? 5 : 0.1;
  const angleLabel = angleUnit === "deg" ? "Angle (°)" : "Angle (rad)";

  const findPartnerRefId = () => {
    const other = allVectors.find((v) => v.id !== item.id);
    return other ? vecRefId(other.id) : ownerRefId;
  };

  const addArithmetic = (kind: Vector2DArithmeticKind) => {
    const id = `va-${item.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nextOp = makeDefaultVectorArithmeticOp(
      id,
      kind,
      ownerRefId,
      findPartnerRefId(),
      item.arithmetic.length,
    );
    onUpdate({ arithmetic: [...item.arithmetic, nextOp] });
  };

  const updateArithmetic = (
    opId: string,
    patch: Partial<Vector2DArithmeticOp>,
  ) => {
    onUpdate({
      arithmetic: item.arithmetic.map((op) =>
        op.id === opId ? { ...op, ...patch } : op,
      ),
    });
  };

  const removeArithmetic = (opId: string) => {
    onUpdate({
      arithmetic: item.arithmetic.filter((op) => op.id !== opId),
    });
  };

  const addTransform = () => {
    const id = `vt-${item.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nextTx = makeDefaultVectorMatrixTransform(
      id,
      ownerRefId,
      item.transformations.length,
    );
    onUpdate({ transformations: [...item.transformations, nextTx] });
  };

  const updateTransform = (
    txId: string,
    patch: Partial<Vector2DMatrixTransform>,
  ) => {
    onUpdate({
      transformations: item.transformations.map((tx) =>
        tx.id === txId ? { ...tx, ...patch } : tx,
      ),
    });
  };

  const applyPresetToTransform = (
    tx: Vector2DMatrixTransform,
    nextPreset: Vector2DMatrixPreset,
    overrides?: Partial<Vector2DMatrixTransform>,
  ) => {
    const merged = { ...tx, ...overrides, preset: nextPreset };
    if (nextPreset === "custom") {
      updateTransform(tx.id, merged);
      return;
    }
    const entries = computeMatrixFromPreset(nextPreset, {
      angleRad: merged.angleRad,
      scaleX: merged.scaleX,
      scaleY: merged.scaleY,
      shearX: merged.shearX,
      shearY: merged.shearY,
      reflectionAxis: merged.reflectionAxis,
      projectionAxis: merged.projectionAxis,
    });
    updateTransform(tx.id, { ...merged, ...entries });
  };

  const removeTransform = (txId: string) => {
    onUpdate({
      transformations: item.transformations.filter((tx) => tx.id !== txId),
    });
  };

  return (
    <div className="flex flex-col gap-1 pt-1">
      {/* 1. Vector Section */}
      <VectorSubSection
        title="Vector"
        defaultOpen={true}
        summary={`|${item.name}|=${formatValue(mag, 2)}`}
      >
        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[10.5px] text-text/65">Label</span>
            <input
              type="text"
              value={item.name}
              maxLength={12}
              onChange={(e) => onUpdate({ name: e.target.value || "v" })}
              className="w-full min-w-0 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-1 font-mono text-[11px] text-text focus-visible:border-secondary focus-visible:outline-none"
            />
          </label>
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between text-[10.5px] text-text/65">
              <span>Width</span>
              <span className="font-mono tabular-nums">
                {item.lineWidth.toFixed(1)}px
              </span>
            </div>
            <Slider
              aria-label={`Line width for vector ${item.name}`}
              min={1.0}
              max={5.0}
              step={0.1}
              value={item.lineWidth}
              defaultValue={2.25}
              onValueChange={(v) => onUpdate({ lineWidth: v })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <PlotNumField
            label="Origin x₀"
            value={item.originX}
            step={0.25}
            onChange={(originX) => onUpdate({ originX })}
          />
          <PlotNumField
            label="Origin y₀"
            value={item.originY}
            step={0.25}
            onChange={(originY) => onUpdate({ originY })}
          />
          <PlotNumField
            label={`Comp ${item.name}ₓ`}
            value={item.vx}
            step={0.25}
            onChange={(vx) => onUpdate({ vx })}
          />
          <PlotNumField
            label={`Comp ${item.name}ᵧ`}
            value={item.vy}
            step={0.25}
            onChange={(vy) => onUpdate({ vy })}
          />
          <PlotNumField
            label={`Magnitude |${item.name}|`}
            value={mag}
            min={0}
            step={0.25}
            onChange={(nextMag) => {
              const safeMag = Math.max(0, nextMag);
              const ang = angleRad ?? 0;
              onUpdate({
                vx: Number((safeMag * Math.cos(ang)).toFixed(6)),
                vy: Number((safeMag * Math.sin(ang)).toFixed(6)),
              });
            }}
          />
          <PlotNumField
            label={angleLabel}
            value={displayAngle}
            step={angleStep}
            onChange={(nextAng) => {
              const nextRad =
                angleUnit === "deg" ? (nextAng * Math.PI) / 180 : nextAng;
              const safeMag = mag > 1e-9 ? mag : 1;
              onUpdate({
                vx: Number((safeMag * Math.cos(nextRad)).toFixed(6)),
                vy: Number((safeMag * Math.sin(nextRad)).toFixed(6)),
              });
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
          <ToggleRow
            label="Coords"
            checked={item.showCoords}
            onChange={(showCoords) => onUpdate({ showCoords })}
            title="Show component coordinates next to vector"
          />
          <ToggleRow
            label="Magnitude"
            checked={item.showMagnitude}
            onChange={(showMagnitude) => onUpdate({ showMagnitude })}
            title="Show vector magnitude next to arrow"
          />
          <ToggleRow
            label="Direction"
            checked={item.showDirection}
            onChange={(showDirection) => onUpdate({ showDirection })}
            title="Show direction angle next to arrow"
          />
        </div>

        <div className="flex items-center justify-between font-mono text-[10.5px] tabular-nums text-text/60">
          <span>
            ({formatValue(item.vx, 2)}, {formatValue(item.vy, 2)})
          </span>
          <span>
            |v|={formatValue(mag, 3)} · θ={formatVectorAngle(angleRad, angleUnit)}
          </span>
        </div>
      </VectorSubSection>

      {/* 2. Components Section */}
      <VectorSubSection
        title="Components"
        defaultOpen={false}
        summary={item.components.enabled ? "on" : "off"}
      >
        <ToggleRow
          label="Show component decomposition"
          checked={item.components.enabled}
          onChange={(enabled) =>
            onUpdate({ components: { ...item.components, enabled } })
          }
        />
        {item.components.enabled && (
          <>
            <div className="grid grid-cols-2 gap-x-2 gap-y-1">
              <ToggleRow
                label="H/V arrows"
                checked={item.components.showArrows}
                onChange={(showArrows) =>
                  onUpdate({ components: { ...item.components, showArrows } })
                }
              />
              <ToggleRow
                label="Dashed guides"
                checked={item.components.showGuides}
                onChange={(showGuides) =>
                  onUpdate({ components: { ...item.components, showGuides } })
                }
              />
              <ToggleRow
                label="Signed labels"
                checked={item.components.showLabels}
                onChange={(showLabels) =>
                  onUpdate({ components: { ...item.components, showLabels } })
                }
              />
              <ToggleRow
                label="Project to axes"
                checked={item.components.projectToAxes}
                onChange={(projectToAxes) =>
                  onUpdate({
                    components: { ...item.components, projectToAxes },
                  })
                }
                title="Project vector onto the global x and y axes"
              />
            </div>
            <div className="font-mono text-[10.5px] tabular-nums text-text/65">
              {item.name}ₓ = {formatValue(item.vx, 3)} · {item.name}ᵧ ={" "}
              {formatValue(item.vy, 3)}
            </div>
          </>
        )}
      </VectorSubSection>

      {/* 3. Arithmetic Section */}
      <VectorSubSection
        title="Arithmetic"
        defaultOpen={item.arithmetic.length > 0}
        summary={item.arithmetic.length}
      >
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => addArithmetic("addsub")}
            className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10.5px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            + Add/Sub
          </button>
          <button
            type="button"
            onClick={() => addArithmetic("dot")}
            className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10.5px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            + Dot (·)
          </button>
          <button
            type="button"
            onClick={() => addArithmetic("wedge")}
            className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10.5px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            + Wedge (∧)
          </button>
        </div>

        {item.arithmetic.length === 0 ? (
          <p className="text-[10.5px] text-text/50">
            Compute free-vector sums, differences, dot products, or 2D exterior (wedge) products.
          </p>
        ) : (
          <div className="divide-y divide-text/10 dark:divide-white/10 rounded-sm border border-text/12 dark:border-white/12 px-2">
            {item.arithmetic.map((op) => {
              const res = resolvedSystem.arithmetic.get(op.id);
              const excludeId = op.kind === "addsub" ? arithRefId(op.id) : undefined;
              const candidates = getSelectableVectorRefs(resolvedSystem, excludeId);

              return (
                <div key={op.id} className="py-2 space-y-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <PlotVisibilityButton
                        visible={op.visible}
                        onToggle={() =>
                          updateArithmetic(op.id, { visible: !op.visible })
                        }
                        label={`Toggle ${op.label} visibility`}
                      />
                      <PlotColorSwatch
                        color={op.color}
                        onChange={(color) => updateArithmetic(op.id, { color })}
                        label={`Color for ${op.label}`}
                      />
                      <input
                        type="text"
                        value={op.label}
                        maxLength={14}
                        aria-label="Arithmetic label"
                        onChange={(e) =>
                          updateArithmetic(op.id, { label: e.target.value })
                        }
                        className="min-w-0 flex-1 rounded-sm border border-text/15 dark:border-white/15 bg-primary px-1.5 py-0.5 font-mono text-[10.5px] text-text focus-visible:border-secondary focus-visible:outline-none"
                      />
                    </div>
                    <PlotRemoveButton
                      onClick={() => removeArithmetic(op.id)}
                      label={`Remove ${op.label}`}
                    />
                  </div>

                  <PlotSegmented<Vector2DArithmeticKind>
                    size="xs"
                    ariaLabel="Arithmetic operation kind"
                    value={op.kind}
                    onChange={(kind) => updateArithmetic(op.id, { kind })}
                    options={[
                      { value: "addsub", label: "Add / Sub" },
                      { value: "dot", label: "Dot (·)" },
                      { value: "wedge", label: "Wedge (∧)" },
                    ]}
                  />

                  {op.kind === "addsub" && (
                    <div className="space-y-1.5">
                      <div className="space-y-1">
                        {op.operands.map((oper, idx) => (
                          <div key={`${op.id}-o-${idx}`} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const next = op.operands.map((o, i) =>
                                  i === idx ? { ...o, sign: (o.sign === 1 ? -1 : 1) as 1 | -1 } : o,
                                );
                                updateArithmetic(op.id, { operands: next });
                              }}
                              title="Toggle addition (+) or subtraction (−)"
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-text/20 dark:border-white/20 font-mono text-xs font-semibold text-text hover:bg-text/10 cursor-pointer"
                            >
                              {oper.sign === 1 ? "+" : "−"}
                            </button>
                            <RefSelect
                              value={oper.refId}
                              options={candidates}
                              ariaLabel={`Operand ${idx + 1}`}
                              onChange={(refId) => {
                                const next = op.operands.map((o, i) =>
                                  i === idx ? { ...o, refId } : o,
                                );
                                updateArithmetic(op.id, { operands: next });
                              }}
                            />
                            {op.operands.length > 2 && (
                              <PlotRemoveButton
                                onClick={() =>
                                  updateArithmetic(op.id, {
                                    operands: op.operands.filter((_, i) => i !== idx),
                                  })
                                }
                                label={`Remove operand ${idx + 1}`}
                              />
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const fallback = candidates[0]?.refId ?? ownerRefId;
                            updateArithmetic(op.id, {
                              operands: [...op.operands, { refId: fallback, sign: 1 }],
                            });
                          }}
                          className="text-[10.5px] font-medium text-secondary hover:underline cursor-pointer"
                        >
                          + Add operand
                        </button>
                      </div>

                      <PlotSegmented<Vector2DAddSubConstruction>
                        size="xs"
                        ariaLabel="Addition construction method"
                        value={op.construction}
                        onChange={(construction) =>
                          updateArithmetic(op.id, { construction })
                        }
                        options={[
                          { value: "head-to-tail", label: "Head-to-Tail" },
                          { value: "parallelogram", label: "Parallelogram" },
                        ]}
                      />

                      <div className="grid grid-cols-2 gap-1.5">
                        <PlotNumField
                          label="Origin x₀"
                          value={op.resultOriginX}
                          step={0.25}
                          onChange={(resultOriginX) =>
                            updateArithmetic(op.id, { resultOriginX })
                          }
                        />
                        <PlotNumField
                          label="Origin y₀"
                          value={op.resultOriginY}
                          step={0.25}
                          onChange={(resultOriginY) =>
                            updateArithmetic(op.id, { resultOriginY })
                          }
                        />
                      </div>

                      <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                        <ToggleRow
                          label="Operands"
                          checked={op.showOperands}
                          onChange={(showOperands) =>
                            updateArithmetic(op.id, { showOperands })
                          }
                        />
                        <ToggleRow
                          label="Guides"
                          checked={op.showGuides}
                          onChange={(showGuides) =>
                            updateArithmetic(op.id, { showGuides })
                          }
                        />
                        <ToggleRow
                          label="Resultant"
                          checked={op.showResultant}
                          onChange={(showResultant) =>
                            updateArithmetic(op.id, { showResultant })
                          }
                        />
                        <ToggleRow
                          label="Readout"
                          checked={op.showResultantReadout}
                          onChange={(showResultantReadout) =>
                            updateArithmetic(op.id, { showResultantReadout })
                          }
                        />
                      </div>

                      {res && (
                        <div className="space-y-0.5 border-t border-text/8 dark:border-white/8 pt-1 font-mono text-[10.5px] tabular-nums text-text/75">
                          <div>
                            R = ({formatValue(res.sumVx, 3)}, {formatValue(res.sumVy, 3)}) · |R| ={" "}
                            {formatValue(res.sumMagnitude, 3)} · θ ={" "}
                            {formatVectorAngle(res.sumAngleRad, angleUnit)}
                          </div>
                          {res.cyclic && (
                            <p className="font-sans text-amber-600 dark:text-amber-400">
                              Hidden to avoid circular dependency.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {op.kind === "dot" && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-text/60">Vector a</span>
                          <RefSelect
                            value={op.firstRefId}
                            options={candidates}
                            ariaLabel="Dot product first vector"
                            onChange={(firstRefId) =>
                              updateArithmetic(op.id, { firstRefId })
                            }
                          />
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-text/60">Vector b</span>
                          <RefSelect
                            value={op.secondRefId}
                            options={candidates}
                            ariaLabel="Dot product second vector"
                            onChange={(secondRefId) =>
                              updateArithmetic(op.id, { secondRefId })
                            }
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                        <ToggleRow
                          label="Common origin"
                          checked={op.commonOrigin}
                          onChange={(commonOrigin) =>
                            updateArithmetic(op.id, { commonOrigin })
                          }
                        />
                        <ToggleRow
                          label="Angle arc"
                          checked={op.showAngleArc}
                          onChange={(showAngleArc) =>
                            updateArithmetic(op.id, { showAngleArc })
                          }
                        />
                        <ToggleRow
                          label="Projection"
                          checked={op.showProjection}
                          onChange={(showProjection) =>
                            updateArithmetic(op.id, { showProjection })
                          }
                        />
                        <ToggleRow
                          label="Guides"
                          checked={op.showProjectionGuide}
                          onChange={(showProjectionGuide) =>
                            updateArithmetic(op.id, { showProjectionGuide })
                          }
                        />
                        <ToggleRow
                          label="Length label"
                          checked={op.showProjectionLength}
                          onChange={(showProjectionLength) =>
                            updateArithmetic(op.id, { showProjectionLength })
                          }
                        />
                      </div>

                      {op.commonOrigin && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <PlotNumField
                            label="Origin x₀"
                            value={op.commonOriginX}
                            step={0.25}
                            onChange={(commonOriginX) =>
                              updateArithmetic(op.id, { commonOriginX })
                            }
                          />
                          <PlotNumField
                            label="Origin y₀"
                            value={op.commonOriginY}
                            step={0.25}
                            onChange={(commonOriginY) =>
                              updateArithmetic(op.id, { commonOriginY })
                            }
                          />
                        </div>
                      )}

                      <PlotSegmented<Vector2DProjectionDirection>
                        size="xs"
                        ariaLabel="Orthogonal projection direction"
                        value={op.projectionDirection}
                        onChange={(projectionDirection) =>
                          updateArithmetic(op.id, { projectionDirection })
                        }
                        options={[
                          { value: "a-on-b", label: "proj a onto b" },
                          { value: "b-on-a", label: "proj b onto a" },
                        ]}
                      />

                      {res && (
                        <div className="space-y-0.5 border-t border-text/8 dark:border-white/8 pt-1 font-mono text-[10.5px] tabular-nums text-text/75">
                          <div>
                            a·b ={" "}
                            {res.dot !== null ? formatValue(res.dot, 3) : "undef"} · θ ={" "}
                            {formatVectorAngle(res.angleBetweenRad, angleUnit)}
                          </div>
                          <div>
                            Signed proj ={" "}
                            {res.projScalar !== null
                              ? formatValue(res.projScalar, 3)
                              : "undef"}
                          </div>
                          {res.dotNote && (
                            <p className="font-sans text-amber-600 dark:text-amber-400">
                              {res.dotNote}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {op.kind === "wedge" && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-text/60">Vector a</span>
                          <RefSelect
                            value={op.firstRefId}
                            options={candidates}
                            ariaLabel="Wedge product first vector"
                            onChange={(firstRefId) =>
                              updateArithmetic(op.id, { firstRefId })
                            }
                          />
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-text/60">Vector b</span>
                          <RefSelect
                            value={op.secondRefId}
                            options={candidates}
                            ariaLabel="Wedge product second vector"
                            onChange={(secondRefId) =>
                              updateArithmetic(op.id, { secondRefId })
                            }
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                        <ToggleRow
                          label="Common origin"
                          checked={op.commonOrigin}
                          onChange={(commonOrigin) =>
                            updateArithmetic(op.id, { commonOrigin })
                          }
                        />
                        <ToggleRow
                          label="Parallelogram"
                          checked={op.showParallelogram}
                          onChange={(showParallelogram) =>
                            updateArithmetic(op.id, { showParallelogram })
                          }
                        />
                        <ToggleRow
                          label="Orientation"
                          checked={op.showOrientation}
                          onChange={(showOrientation) =>
                            updateArithmetic(op.id, { showOrientation })
                          }
                        />
                        <ToggleRow
                          label="Show |area|"
                          checked={op.showAbsArea}
                          onChange={(showAbsArea) =>
                            updateArithmetic(op.id, { showAbsArea })
                          }
                        />
                      </div>

                      {op.commonOrigin && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <PlotNumField
                            label="Origin x₀"
                            value={op.commonOriginX}
                            step={0.25}
                            onChange={(commonOriginX) =>
                              updateArithmetic(op.id, { commonOriginX })
                            }
                          />
                          <PlotNumField
                            label="Origin y₀"
                            value={op.commonOriginY}
                            step={0.25}
                            onChange={(commonOriginY) =>
                              updateArithmetic(op.id, { commonOriginY })
                            }
                          />
                        </div>
                      )}

                      {res && (
                        <div className="space-y-0.5 border-t border-text/8 dark:border-white/8 pt-1 text-[10.5px] text-text/75">
                          <div className="flex items-center justify-between gap-2">
                            <Tex
                              math={`\\mathbf{a}\\wedge\\mathbf{b} = ${
                                res.bivector !== null
                                  ? formatValue(res.bivector, 3)
                                  : "\\text{undef}"
                              }\\,\\mathbf{e}_1\\wedge\\mathbf{e}_2`}
                              errorColor="#dc2626"
                              className="text-[11px]"
                            />
                            {op.showAbsArea && res.absArea !== null && (
                              <span className="font-mono tabular-nums text-text/65">
                                |area|={formatValue(res.absArea, 3)}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-text/55">
                            2D bivector (signed area, {res.orientation}); distinct from the 3D z-component (a×b)₂.
                          </p>
                          {res.wedgeNote && (
                            <p className="text-amber-600 dark:text-amber-400">
                              {res.wedgeNote}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </VectorSubSection>

      {/* 4. Transformation Section */}
      <VectorSubSection
        title="Transformation"
        defaultOpen={item.transformations.length > 0}
        summary={item.transformations.length}
      >
        <button
          type="button"
          onClick={addTransform}
          className="self-start rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10.5px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer"
        >
          + Add 2×2 Matrix
        </button>

        {item.transformations.length === 0 ? (
          <p className="text-[10.5px] text-text/50">
            Apply editable 2×2 matrices with presets, transformed basis vectors Ae₁/Ae₂, and grid deformation.
          </p>
        ) : (
          <div className="divide-y divide-text/10 dark:divide-white/10 rounded-sm border border-text/12 dark:border-white/12 px-2">
            {item.transformations.map((tx) => {
              const txRes = resolvedSystem.transforms.get(tx.id);
              const firstOutId =
                tx.targetRefIds[0] !== undefined
                  ? txRefId(tx.id, tx.targetRefIds[0])
                  : undefined;
              const targetCandidates = getSelectableVectorRefs(
                resolvedSystem,
                firstOutId,
              );
              const presetAngleDisplay =
                angleUnit === "deg"
                  ? (tx.angleRad * 180) / Math.PI
                  : tx.angleRad;

              return (
                <div key={tx.id} className="py-2 space-y-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <PlotVisibilityButton
                        visible={tx.visible}
                        onToggle={() =>
                          updateTransform(tx.id, { visible: !tx.visible })
                        }
                        label={`Toggle matrix ${tx.label} visibility`}
                      />
                      <PlotColorSwatch
                        color={tx.color}
                        onChange={(color) => updateTransform(tx.id, { color })}
                        label={`Color for matrix ${tx.label}`}
                      />
                      <input
                        type="text"
                        value={tx.label}
                        maxLength={8}
                        aria-label="Matrix name"
                        onChange={(e) =>
                          updateTransform(tx.id, { label: e.target.value || "A" })
                        }
                        className="w-16 rounded-sm border border-text/15 dark:border-white/15 bg-primary px-1.5 py-0.5 font-mono text-[10.5px] text-text focus-visible:border-secondary focus-visible:outline-none"
                      />
                      {txRes && (
                        <span className="ml-auto font-mono text-[10px] tabular-nums text-text/55">
                          det={formatValue(txRes.det, 2)} · r={txRes.rank}
                        </span>
                      )}
                    </div>
                    <PlotRemoveButton
                      onClick={() => removeTransform(tx.id)}
                      label={`Remove matrix ${tx.label}`}
                    />
                  </div>

                  {/* Preset selector */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-text/60 shrink-0">
                      Preset
                    </span>
                    <select
                      aria-label="Matrix preset"
                      value={tx.preset}
                      onChange={(e) =>
                        applyPresetToTransform(
                          tx,
                          e.target.value as Vector2DMatrixPreset,
                        )
                      }
                      className="min-w-0 flex-1 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-1 text-[11px] text-text focus-visible:border-secondary focus-visible:outline-none"
                    >
                      <option value="custom">Custom</option>
                      <option value="rotation">Rotation</option>
                      <option value="scale">Scale</option>
                      <option value="reflection">Reflection</option>
                      <option value="shear">Shear</option>
                      <option value="projection">Orthogonal Projection</option>
                    </select>
                  </div>

                  {/* Preset parameters */}
                  {tx.preset === "rotation" && (
                    <PlotNumField
                      label={angleLabel}
                      value={presetAngleDisplay}
                      step={angleStep}
                      onChange={(val) =>
                        applyPresetToTransform(tx, "rotation", {
                          angleRad:
                            angleUnit === "deg" ? (val * Math.PI) / 180 : val,
                        })
                      }
                    />
                  )}
                  {tx.preset === "scale" && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label="Scale sx"
                        value={tx.scaleX}
                        step={0.25}
                        onChange={(scaleX) =>
                          applyPresetToTransform(tx, "scale", { scaleX })
                        }
                      />
                      <PlotNumField
                        label="Scale sy"
                        value={tx.scaleY}
                        step={0.25}
                        onChange={(scaleY) =>
                          applyPresetToTransform(tx, "scale", { scaleY })
                        }
                      />
                    </div>
                  )}
                  {tx.preset === "shear" && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <PlotNumField
                        label="Shear kx"
                        value={tx.shearX}
                        step={0.2}
                        onChange={(shearX) =>
                          applyPresetToTransform(tx, "shear", { shearX })
                        }
                      />
                      <PlotNumField
                        label="Shear ky"
                        value={tx.shearY}
                        step={0.2}
                        onChange={(shearY) =>
                          applyPresetToTransform(tx, "shear", { shearY })
                        }
                      />
                    </div>
                  )}
                  {tx.preset === "reflection" && (
                    <div className="space-y-1.5">
                      <PlotSegmented<"x" | "y" | "line">
                        size="xs"
                        ariaLabel="Reflection axis"
                        value={tx.reflectionAxis}
                        onChange={(reflectionAxis) =>
                          applyPresetToTransform(tx, "reflection", {
                            reflectionAxis,
                          })
                        }
                        options={[
                          { value: "x", label: "x-axis" },
                          { value: "y", label: "y-axis" },
                          { value: "line", label: "Line θ" },
                        ]}
                      />
                      {tx.reflectionAxis === "line" && (
                        <PlotNumField
                          label={`Line ${angleLabel}`}
                          value={presetAngleDisplay}
                          step={angleStep}
                          onChange={(val) =>
                            applyPresetToTransform(tx, "reflection", {
                              angleRad:
                                angleUnit === "deg" ? (val * Math.PI) / 180 : val,
                            })
                          }
                        />
                      )}
                    </div>
                  )}
                  {tx.preset === "projection" && (
                    <div className="space-y-1.5">
                      <PlotSegmented<"x" | "y" | "line">
                        size="xs"
                        ariaLabel="Projection line"
                        value={tx.projectionAxis}
                        onChange={(projectionAxis) =>
                          applyPresetToTransform(tx, "projection", {
                            projectionAxis,
                          })
                        }
                        options={[
                          { value: "x", label: "x-axis" },
                          { value: "y", label: "y-axis" },
                          { value: "line", label: "Line θ" },
                        ]}
                      />
                      {tx.projectionAxis === "line" && (
                        <PlotNumField
                          label={`Line ${angleLabel}`}
                          value={presetAngleDisplay}
                          step={angleStep}
                          onChange={(val) =>
                            applyPresetToTransform(tx, "projection", {
                              angleRad:
                                angleUnit === "deg" ? (val * Math.PI) / 180 : val,
                            })
                          }
                        />
                      )}
                    </div>
                  )}

                  {/* Editable 2x2 Matrix Entries */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <PlotNumField
                      label="a₁₁"
                      inline
                      value={tx.m00}
                      step={0.1}
                      onChange={(m00) =>
                        updateTransform(tx.id, { m00, preset: "custom" })
                      }
                    />
                    <PlotNumField
                      label="a₁₂"
                      inline
                      value={tx.m01}
                      step={0.1}
                      onChange={(m01) =>
                        updateTransform(tx.id, { m01, preset: "custom" })
                      }
                    />
                    <PlotNumField
                      label="a₂₁"
                      inline
                      value={tx.m10}
                      step={0.1}
                      onChange={(m10) =>
                        updateTransform(tx.id, { m10, preset: "custom" })
                      }
                    />
                    <PlotNumField
                      label="a₂₂"
                      inline
                      value={tx.m11}
                      step={0.1}
                      onChange={(m11) =>
                        updateTransform(tx.id, { m11, preset: "custom" })
                      }
                    />
                  </div>

                  {/* Target vectors */}
                  <div className="space-y-1">
                    <span className="text-[10px] text-text/60">
                      Target vectors
                    </span>
                    <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                      {targetCandidates.map((cand) => {
                        const checked = tx.targetRefIds.includes(cand.refId);
                        return (
                          <ToggleRow
                            key={cand.refId}
                            label={cand.label}
                            checked={checked}
                            onChange={(nextChecked) => {
                              const nextIds = nextChecked
                                ? [...tx.targetRefIds, cand.refId]
                                : tx.targetRefIds.filter((r) => r !== cand.refId);
                              updateTransform(tx.id, {
                                targetRefIds:
                                  nextIds.length > 0 ? nextIds : [ownerRefId],
                              });
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Display toggles */}
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                    <ToggleRow
                      label="Original"
                      checked={tx.showOriginal}
                      onChange={(showOriginal) =>
                        updateTransform(tx.id, { showOriginal })
                      }
                    />
                    <ToggleRow
                      label="Transformed"
                      checked={tx.showTransformed}
                      onChange={(showTransformed) =>
                        updateTransform(tx.id, { showTransformed })
                      }
                    />
                    <ToggleRow
                      label="Basis Ae₁, Ae₂"
                      checked={tx.showBasis}
                      onChange={(showBasis) =>
                        updateTransform(tx.id, { showBasis })
                      }
                    />
                    <ToggleRow
                      label="Deformed grid"
                      checked={tx.showGrid}
                      onChange={(showGrid) =>
                        updateTransform(tx.id, { showGrid })
                      }
                    />
                    <ToggleRow
                      label="Transform origin"
                      checked={tx.transformOrigin}
                      onChange={(transformOrigin) =>
                        updateTransform(tx.id, { transformOrigin })
                      }
                      title="Also map vector anchor points through A"
                    />
                  </div>

                  <PlotSegmented<Vector2DLineStyle>
                    size="xs"
                    ariaLabel={`Transformed vector line style for ${tx.label}`}
                    value={tx.lineStyle}
                    onChange={(lineStyle) => updateTransform(tx.id, { lineStyle })}
                    options={[
                      { value: "solid", label: "Solid" },
                      { value: "dashed", label: "Dash" },
                      { value: "dotted", label: "Dot" },
                    ]}
                  />

                  {txRes?.note && (
                    <p className="text-[10.5px] text-amber-600 dark:text-amber-400">
                      {txRes.note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </VectorSubSection>
    </div>
  );
}
