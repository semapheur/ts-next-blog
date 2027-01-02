"use client";

import Slider from "lib/components/Slider";
import Tex from "lib/components/Tex";
import { formatValue } from "lib/graphing/mathEngine";
import type {
  Vector3DAddSubConstruction,
  Vector3DArithmeticKind,
  Vector3DArithmeticOp,
  Vector3DItem,
  Vector3DLineStyle,
  Vector3DMatrixPreset,
  Vector3DMatrixTransform,
  Vector3DProjectionDirection,
} from "lib/graphing/plot3dTypes";
import type { AngleUnit } from "lib/graphing/types";
import {
  arith3RefId,
  computeMatrix3x3FromPreset,
  formatVector3DAngle,
  fromVector3DSpherical,
  getSelectableVector3DRefs,
  makeDefaultVector3DArithmeticOp,
  makeDefaultVector3DMatrixTransform,
  tx3RefId,
  vec3RefId,
  vector3DMagnitude,
  vector3DSpherical,
  type ResolvedVector3DSystem,
} from "lib/graphing/vector3dEngine";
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
  options: ReturnType<typeof getSelectableVector3DRefs>;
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
            ? " (op)"
            : opt.kind === "transform"
              ? " (tx)"
              : ""}
        </option>
      ))}
    </select>
  );
}

function presetParamsFromTx(tx: Vector3DMatrixTransform) {
  return {
    rotationAxis: tx.rotationAxis,
    axisX: tx.axisX,
    axisY: tx.axisY,
    axisZ: tx.axisZ,
    angleRad: tx.angleRad,
    scaleX: tx.scaleX,
    scaleY: tx.scaleY,
    scaleZ: tx.scaleZ,
    shearXY: tx.shearXY,
    shearXZ: tx.shearXZ,
    shearYZ: tx.shearYZ,
    reflectionPlane: tx.reflectionPlane,
    projectionPlane: tx.projectionPlane,
  };
}

export function Vector3DControls({
  item,
  allVectors,
  resolvedSystem,
  angleUnit,
  onUpdate,
}: {
  item: Vector3DItem;
  allVectors: Vector3DItem[];
  resolvedSystem: ResolvedVector3DSystem;
  angleUnit: AngleUnit;
  onUpdate: (patch: Partial<Vector3DItem>) => void;
}) {
  const ownerRefId = vec3RefId(item.id);
  const mag = vector3DMagnitude(item.vx, item.vy, item.vz);
  const { azimuthRad, elevationRad } = vector3DSpherical(
    item.vx,
    item.vy,
    item.vz,
  );
  const angleFactor = angleUnit === "deg" ? 180 / Math.PI : 1;
  const angleStep = angleUnit === "deg" ? 5 : 0.1;
  const azLabel = angleUnit === "deg" ? "Azimuth (°)" : "Azimuth (rad)";
  const elLabel = angleUnit === "deg" ? "Elev (°)" : "Elev (rad)";
  const displayAz = azimuthRad === null ? 0 : azimuthRad * angleFactor;
  const displayEl = elevationRad === null ? 0 : elevationRad * angleFactor;

  const findPartnerRefId = () => {
    const other = allVectors.find((v) => v.id !== item.id);
    return other ? vec3RefId(other.id) : ownerRefId;
  };

  const addArithmetic = (kind: Vector3DArithmeticKind) => {
    const id = `va3-${item.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nextOp = makeDefaultVector3DArithmeticOp(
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
    patch: Partial<Vector3DArithmeticOp>,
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
    const id = `vt3-${item.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nextTx = makeDefaultVector3DMatrixTransform(
      id,
      ownerRefId,
      item.transformations.length,
    );
    onUpdate({ transformations: [...item.transformations, nextTx] });
  };

  const updateTransform = (
    txId: string,
    patch: Partial<Vector3DMatrixTransform>,
  ) => {
    onUpdate({
      transformations: item.transformations.map((tx) =>
        tx.id === txId ? { ...tx, ...patch } : tx,
      ),
    });
  };

  const applyPresetPatch = (
    tx: Vector3DMatrixTransform,
    preset: Vector3DMatrixPreset,
    paramPatch: Partial<Vector3DMatrixTransform> = {},
  ) => {
    const merged = { ...tx, ...paramPatch, preset };
    if (preset === "custom") {
      updateTransform(tx.id, { ...paramPatch, preset });
      return;
    }
    const entries = computeMatrix3x3FromPreset(preset, presetParamsFromTx(merged));
    updateTransform(tx.id, {
      ...paramPatch,
      preset,
      ...entries,
    });
  };

  const removeTransform = (txId: string) => {
    onUpdate({
      transformations: item.transformations.filter((tx) => tx.id !== txId),
    });
  };

  const fmtAngleDisplay = (rad: number | null) =>
    formatVector3DAngle(rad, angleUnit, 1);

  return (
    <div className="flex flex-col gap-1.5 pt-1">
      {/* 1. Vector Properties */}
      <VectorSubSection
        title="Vector"
        defaultOpen={true}
        summary={`|${item.name}|=${formatValue(mag, 2)}`}
      >
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <label className="flex min-w-0 flex-col gap-0.5 text-[10.5px] text-text/70">
            <span>Label</span>
            <input
              type="text"
              value={item.name}
              onChange={(e) => onUpdate({ name: e.target.value || "v" })}
              maxLength={12}
              aria-label={`Vector ${item.name} label`}
              className="w-full min-w-0 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-1 text-[11px] font-mono text-text focus-visible:border-secondary focus-visible:outline-none"
            />
          </label>
          <div className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
            <span>Width ({item.lineWidth.toFixed(1)})</span>
            <div className="w-24 py-1.5">
              <Slider
                min={1}
                max={6}
                step={0.25}
                value={item.lineWidth}
                defaultValue={2.5}
                onValueChange={(v) => onUpdate({ lineWidth: v })}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[10.5px] text-text/70">Line style</span>
          <PlotSegmented<Vector3DLineStyle>
            value={item.lineStyle}
            options={[
              { value: "solid", label: "Solid" },
              { value: "dashed", label: "Dashed" },
              { value: "dotted", label: "Dotted" },
            ]}
            onChange={(lineStyle) => onUpdate({ lineStyle })}
            ariaLabel={`Line style for ${item.name}`}
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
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
            label="Origin z₀"
            value={item.originZ}
            step={0.25}
            onChange={(originZ) => onUpdate({ originZ })}
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <PlotNumField
            label="vₓ"
            value={item.vx}
            step={0.25}
            onChange={(vx) => onUpdate({ vx })}
          />
          <PlotNumField
            label="vᵧ"
            value={item.vy}
            step={0.25}
            onChange={(vy) => onUpdate({ vy })}
          />
          <PlotNumField
            label="v𝓏"
            value={item.vz}
            step={0.25}
            onChange={(vz) => onUpdate({ vz })}
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <PlotNumField
            label="|v|"
            value={mag}
            step={0.25}
            onChange={(nextMag) => {
              const safeMag = Math.max(0, nextMag);
              const az = azimuthRad ?? 0;
              const el = elevationRad ?? 0;
              const next = fromVector3DSpherical(safeMag, az, el);
              onUpdate({ vx: next.x, vy: next.y, vz: next.z });
            }}
          />
          <PlotNumField
            label={azLabel}
            value={displayAz}
            step={angleStep}
            onChange={(nextAz) => {
              const az = nextAz / angleFactor;
              const el = elevationRad ?? 0;
              const next = fromVector3DSpherical(mag > 0 ? mag : 1, az, el);
              onUpdate({ vx: next.x, vy: next.y, vz: next.z });
            }}
          />
          <PlotNumField
            label={elLabel}
            value={displayEl}
            step={angleStep}
            onChange={(nextEl) => {
              const rawEl = nextEl / angleFactor;
              const el = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, rawEl));
              const az = azimuthRad ?? 0;
              const next = fromVector3DSpherical(mag > 0 ? mag : 1, az, el);
              onUpdate({ vx: next.x, vy: next.y, vz: next.z });
            }}
          />
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
          <ToggleRow
            label="Coords"
            checked={item.showComponentsLabel}
            onChange={(showComponentsLabel) => onUpdate({ showComponentsLabel })}
          />
          <ToggleRow
            label="Magnitude"
            checked={item.showMagnitudeLabel}
            onChange={(showMagnitudeLabel) => onUpdate({ showMagnitudeLabel })}
          />
          <ToggleRow
            label="Direction"
            checked={item.showDirectionLabel}
            onChange={(showDirectionLabel) => onUpdate({ showDirectionLabel })}
          />
        </div>

        <div className="text-[10.5px] font-mono tabular-nums text-text/65 bg-text/[0.03] dark:bg-white/[0.04] rounded-sm px-2 py-1">
          {item.name} = ({formatValue(item.vx, 2)}, {formatValue(item.vy, 2)},{" "}
          {formatValue(item.vz, 2)}) · |{item.name}| = {formatValue(mag, 3)} · φ ={" "}
          {fmtAngleDisplay(azimuthRad)} · θ = {fmtAngleDisplay(elevationRad)}
        </div>
      </VectorSubSection>

      {/* 2. Component Decomposition */}
      <VectorSubSection
        title="Components"
        defaultOpen={item.components.enabled}
        summary={item.components.enabled ? "On" : "Off"}
      >
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <ToggleRow
            label="Show decomposition"
            checked={item.components.enabled}
            onChange={(enabled) =>
              onUpdate({ components: { ...item.components, enabled } })
            }
          />
        </div>
        {item.components.enabled && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 pl-1">
            <ToggleRow
              label="Axis arrows"
              checked={item.components.showArrows}
              onChange={(showArrows) =>
                onUpdate({ components: { ...item.components, showArrows } })
              }
            />
            <ToggleRow
              label="Box guides"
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
                onUpdate({ components: { ...item.components, projectToAxes } })
              }
            />
            <ToggleRow
              label="Project to XY plane"
              checked={item.components.projectToXY}
              onChange={(projectToXY) =>
                onUpdate({ components: { ...item.components, projectToXY } })
              }
            />
          </div>
        )}
      </VectorSubSection>

      {/* 3. Arithmetic Operations */}
      <VectorSubSection
        title="Arithmetic"
        defaultOpen={item.arithmetic.length > 0}
        summary={item.arithmetic.length > 0 ? `${item.arithmetic.length}` : undefined}
      >
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => addArithmetic("addsub")}
            className="rounded-sm border border-text/15 dark:border-white/15 bg-primary px-2 py-1 text-[10.5px] font-medium text-text/80 hover:border-secondary hover:text-secondary cursor-pointer transition-colors"
          >
            + Add/Sub
          </button>
          <button
            type="button"
            onClick={() => addArithmetic("dot")}
            className="rounded-sm border border-text/15 dark:border-white/15 bg-primary px-2 py-1 text-[10.5px] font-medium text-text/80 hover:border-secondary hover:text-secondary cursor-pointer transition-colors"
          >
            + Dot (·)
          </button>
          <button
            type="button"
            onClick={() => addArithmetic("cross")}
            className="rounded-sm border border-text/15 dark:border-white/15 bg-primary px-2 py-1 text-[10.5px] font-medium text-text/80 hover:border-secondary hover:text-secondary cursor-pointer transition-colors"
          >
            + Cross (×)
          </button>
        </div>

        {item.arithmetic.length === 0 && (
          <p className="text-[10.5px] text-text/50">
            Add vector sum/difference, dot product, or 3D cross product operations.
          </p>
        )}

        {item.arithmetic.map((op) => {
          const res = resolvedSystem.arithmetic.get(op.id);
          const excludeRef =
            op.kind === "addsub" || op.kind === "cross"
              ? arith3RefId(op.id)
              : undefined;
          const selectable = getSelectableVector3DRefs(resolvedSystem, excludeRef);
          return (
            <div
              key={op.id}
              className="flex flex-col gap-1.5 rounded-sm border border-text/12 dark:border-white/12 bg-text/[0.02] dark:bg-white/[0.02] p-2"
            >
              <div className="flex items-center gap-1.5">
                <PlotVisibilityButton
                  visible={op.visible}
                  onToggle={() => updateArithmetic(op.id, { visible: !op.visible })}
                  label={`Toggle ${op.label}`}
                />
                <PlotColorSwatch
                  color={op.color}
                  onChange={(color) => updateArithmetic(op.id, { color })}
                  label={`Color for ${op.label}`}
                />
                <input
                  type="text"
                  value={op.label}
                  onChange={(e) =>
                    updateArithmetic(op.id, { label: e.target.value || op.kind })
                  }
                  maxLength={12}
                  aria-label="Operation label"
                  className="min-w-0 flex-1 rounded-sm border border-text/15 dark:border-white/15 bg-primary px-1.5 py-0.5 text-[11px] font-mono text-text focus-visible:border-secondary focus-visible:outline-none"
                />
                <span className="text-[10px] font-semibold uppercase tracking-wide text-text/50 shrink-0">
                  {op.kind === "addsub" ? "Sum" : op.kind === "dot" ? "Dot" : "Cross"}
                </span>
                <PlotRemoveButton
                  onClick={() => removeArithmetic(op.id)}
                  label={`Remove ${op.label}`}
                />
              </div>

              {op.kind === "addsub" && (
                <>
                  <div className="flex flex-col gap-1">
                    {op.operands.map((oper, idx) => (
                      <div key={idx} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const nextOps = op.operands.map((o, i) =>
                              i === idx
                                ? { ...o, sign: (o.sign === 1 ? -1 : 1) as 1 | -1 }
                                : o,
                            );
                            updateArithmetic(op.id, { operands: nextOps });
                          }}
                          className="h-6 w-6 shrink-0 rounded-sm border border-text/20 dark:border-white/20 bg-primary font-mono text-xs font-bold text-text hover:border-secondary cursor-pointer"
                          title="Toggle sign (+ / −)"
                        >
                          {oper.sign === 1 ? "+" : "−"}
                        </button>
                        <RefSelect
                          value={oper.refId}
                          options={selectable}
                          ariaLabel={`Operand ${idx + 1} for ${op.label}`}
                          onChange={(refId) => {
                            const nextOps = op.operands.map((o, i) =>
                              i === idx ? { ...o, refId } : o,
                            );
                            updateArithmetic(op.id, { operands: nextOps });
                          }}
                        />
                        {op.operands.length > 1 && (
                          <PlotRemoveButton
                            onClick={() => {
                              updateArithmetic(op.id, {
                                operands: op.operands.filter((_, i) => i !== idx),
                              });
                            }}
                            label="Remove operand"
                          />
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const fallback =
                          selectable[0]?.refId ?? ownerRefId;
                        updateArithmetic(op.id, {
                          operands: [...op.operands, { refId: fallback, sign: 1 }],
                        });
                      }}
                      className="self-start text-[10.5px] text-secondary hover:underline cursor-pointer"
                    >
                      + Add term
                    </button>
                  </div>

                  <PlotSegmented<Vector3DAddSubConstruction>
                    value={op.construction}
                    options={[
                      { value: "head-to-tail", label: "Head-to-tail" },
                      { value: "parallelogram", label: "Parallelogram" },
                    ]}
                    onChange={(construction) =>
                      updateArithmetic(op.id, { construction })
                    }
                    ariaLabel="Addition construction"
                  />

                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <ToggleRow
                      label="Operands"
                      checked={op.showOperands}
                      onChange={(showOperands) =>
                        updateArithmetic(op.id, { showOperands })
                      }
                    />
                    <ToggleRow
                      label="Intermediate"
                      checked={op.showIntermediate}
                      onChange={(showIntermediate) =>
                        updateArithmetic(op.id, { showIntermediate })
                      }
                    />
                  </div>

                  {res && !res.cyclic && !res.missingRef && (
                    <div className="text-[10.5px] font-mono tabular-nums text-text/70">
                      {op.label} = ({formatValue(res.sumVx, 2)},{" "}
                      {formatValue(res.sumVy, 2)}, {formatValue(res.sumVz, 2)}) · |
                      {op.label}| = {formatValue(res.sumMagnitude, 3)}
                    </div>
                  )}
                  {res?.cyclic && (
                    <p className="text-[10.5px] text-red-600 dark:text-red-400">
                      Cyclic dependency detected.
                    </p>
                  )}
                </>
              )}

              {op.kind === "dot" && (
                <>
                  <div className="grid grid-cols-[auto_1fr_auto_1fr] items-center gap-1">
                    <span className="text-[10.5px] text-text/60">a</span>
                    <RefSelect
                      value={op.aRefId}
                      options={selectable}
                      ariaLabel={`Vector a for ${op.label}`}
                      onChange={(aRefId) => updateArithmetic(op.id, { aRefId })}
                    />
                    <span className="text-[10.5px] text-text/60">b</span>
                    <RefSelect
                      value={op.bRefId}
                      options={selectable}
                      ariaLabel={`Vector b for ${op.label}`}
                      onChange={(bRefId) => updateArithmetic(op.id, { bRefId })}
                    />
                  </div>

                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <ToggleRow
                      label="Common origin"
                      checked={op.useCommonOrigin}
                      onChange={(useCommonOrigin) =>
                        updateArithmetic(op.id, { useCommonOrigin })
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
                      label="Value label"
                      checked={op.showDotValue}
                      onChange={(showDotValue) =>
                        updateArithmetic(op.id, { showDotValue })
                      }
                    />
                    <ToggleRow
                      label="Projection"
                      checked={op.showProjection}
                      onChange={(showProjection) =>
                        updateArithmetic(op.id, { showProjection })
                      }
                    />
                  </div>

                  {op.showProjection && (
                    <PlotSegmented<Vector3DProjectionDirection>
                      value={op.projectionDirection}
                      options={[
                        { value: "aOnB", label: "proj(a onto b)" },
                        { value: "bOnA", label: "proj(b onto a)" },
                      ]}
                      onChange={(projectionDirection) =>
                        updateArithmetic(op.id, { projectionDirection })
                      }
                      ariaLabel="Projection direction"
                    />
                  )}

                  {res && res.dot !== null && (
                    <div className="text-[10.5px] font-mono tabular-nums text-text/70">
                      <Tex
                        math={`\\mathbf{a}\\cdot\\mathbf{b}`}
                        errorColor="#dc2626"
                      />{" "}
                      = {formatValue(res.dot, 3)}
                      {res.angleBetweenRad !== null && (
                        <> · θ = {fmtAngleDisplay(res.angleBetweenRad)}</>
                      )}
                      {res.projScalar !== null && (
                        <> · comp = {formatValue(res.projScalar, 3)}</>
                      )}
                    </div>
                  )}
                  {res?.dotNote && (
                    <p className="text-[10.5px] text-amber-600 dark:text-amber-400">
                      {res.dotNote}
                    </p>
                  )}
                </>
              )}

              {op.kind === "cross" && (
                <>
                  <div className="grid grid-cols-[auto_1fr_auto_1fr] items-center gap-1">
                    <span className="text-[10.5px] text-text/60">a</span>
                    <RefSelect
                      value={op.aRefId}
                      options={selectable}
                      ariaLabel={`Vector a for ${op.label}`}
                      onChange={(aRefId) => updateArithmetic(op.id, { aRefId })}
                    />
                    <span className="text-[10.5px] text-text/60">b</span>
                    <RefSelect
                      value={op.bRefId}
                      options={selectable}
                      ariaLabel={`Vector b for ${op.label}`}
                      onChange={(bRefId) => updateArithmetic(op.id, { bRefId })}
                    />
                  </div>

                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <ToggleRow
                      label="Common origin"
                      checked={op.useCommonOrigin}
                      onChange={(useCommonOrigin) =>
                        updateArithmetic(op.id, { useCommonOrigin })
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
                      label="Normal vector"
                      checked={op.showCrossVector}
                      onChange={(showCrossVector) =>
                        updateArithmetic(op.id, { showCrossVector })
                      }
                    />
                    <ToggleRow
                      label="Area label"
                      checked={op.showAreaLabel}
                      onChange={(showAreaLabel) =>
                        updateArithmetic(op.id, { showAreaLabel })
                      }
                    />
                  </div>

                  {res &&
                    res.crossVx !== null &&
                    res.crossVy !== null &&
                    res.crossVz !== null && (
                      <div className="text-[10.5px] font-mono tabular-nums text-text/70">
                        {op.label} = ({formatValue(res.crossVx, 2)},{" "}
                        {formatValue(res.crossVy, 2)},{" "}
                        {formatValue(res.crossVz, 2)}) · |a×b| ={" "}
                        {formatValue(res.crossArea ?? 0, 3)}
                      </div>
                    )}
                  {res?.crossNote && (
                    <p className="text-[10.5px] text-amber-600 dark:text-amber-400">
                      {res.crossNote}
                    </p>
                  )}
                </>
              )}
            </div>
          );
        })}
      </VectorSubSection>

      {/* 4. 3×3 Matrix Transformations */}
      <VectorSubSection
        title="Transformation"
        defaultOpen={item.transformations.length > 0}
        summary={
          item.transformations.length > 0
            ? `${item.transformations.length}`
            : undefined
        }
      >
        <button
          type="button"
          onClick={addTransform}
          className="self-start rounded-sm border border-text/15 dark:border-white/15 bg-primary px-2 py-1 text-[10.5px] font-medium text-text/80 hover:border-secondary hover:text-secondary cursor-pointer transition-colors"
        >
          + Add 3×3 Matrix
        </button>

        {item.transformations.length === 0 && (
          <p className="text-[10.5px] text-text/50">
            Apply rotation, scaling, reflection, shear, projection, or custom 3×3 matrices.
          </p>
        )}

        {item.transformations.map((tx) => {
          const res = resolvedSystem.transforms.get(tx.id);
          const ownOutputs = tx.targetRefIds.map((src) => tx3RefId(tx.id, src));
          const candidateTargets = resolvedSystem.options.filter(
            (opt) => !ownOutputs.includes(opt.refId),
          );

          return (
            <div
              key={tx.id}
              className="flex flex-col gap-1.5 rounded-sm border border-text/12 dark:border-white/12 bg-text/[0.02] dark:bg-white/[0.02] p-2"
            >
              <div className="flex items-center gap-1.5">
                <PlotVisibilityButton
                  visible={tx.visible}
                  onToggle={() => updateTransform(tx.id, { visible: !tx.visible })}
                  label={`Toggle ${tx.label}`}
                />
                <PlotColorSwatch
                  color={tx.color}
                  onChange={(color) => updateTransform(tx.id, { color })}
                  label={`Color for ${tx.label}`}
                />
                <input
                  type="text"
                  value={tx.label}
                  onChange={(e) =>
                    updateTransform(tx.id, { label: e.target.value || "T" })
                  }
                  maxLength={10}
                  aria-label="Transform label"
                  className="min-w-0 flex-1 rounded-sm border border-text/15 dark:border-white/15 bg-primary px-1.5 py-0.5 text-[11px] font-mono text-text focus-visible:border-secondary focus-visible:outline-none"
                />
                <PlotRemoveButton
                  onClick={() => removeTransform(tx.id)}
                  label={`Remove ${tx.label}`}
                />
              </div>

              <label className="flex flex-col gap-0.5 text-[10.5px] text-text/70">
                <span>Preset</span>
                <select
                  value={tx.preset}
                  onChange={(e) =>
                    applyPresetPatch(tx, e.target.value as Vector3DMatrixPreset)
                  }
                  className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-1 text-[11px] text-text focus-visible:border-secondary focus-visible:outline-none"
                >
                  <option value="rotation">Rotation</option>
                  <option value="scale">Scale</option>
                  <option value="reflection">Reflection</option>
                  <option value="shear">Shear</option>
                  <option value="projection">Projection</option>
                  <option value="custom">Custom 3×3</option>
                </select>
              </label>

              {tx.preset === "rotation" && (
                <div className="flex flex-col gap-1.5">
                  <PlotSegmented<"x" | "y" | "z" | "custom">
                    value={tx.rotationAxis}
                    options={[
                      { value: "x", label: "X" },
                      { value: "y", label: "Y" },
                      { value: "z", label: "Z" },
                      { value: "custom", label: "Axis" },
                    ]}
                    onChange={(rotationAxis) =>
                      applyPresetPatch(tx, "rotation", { rotationAxis })
                    }
                    ariaLabel="Rotation axis"
                  />
                  {tx.rotationAxis === "custom" && (
                    <div className="grid grid-cols-3 gap-1">
                      <PlotNumField
                        label="aₓ"
                        value={tx.axisX}
                        step={0.25}
                        onChange={(axisX) =>
                          applyPresetPatch(tx, "rotation", { axisX })
                        }
                      />
                      <PlotNumField
                        label="aᵧ"
                        value={tx.axisY}
                        step={0.25}
                        onChange={(axisY) =>
                          applyPresetPatch(tx, "rotation", { axisY })
                        }
                      />
                      <PlotNumField
                        label="a𝓏"
                        value={tx.axisZ}
                        step={0.25}
                        onChange={(axisZ) =>
                          applyPresetPatch(tx, "rotation", { axisZ })
                        }
                      />
                    </div>
                  )}
                  <PlotNumField
                    label={angleUnit === "deg" ? "Angle (°)" : "Angle (rad)"}
                    value={tx.angleRad * angleFactor}
                    step={angleStep}
                    onChange={(val) =>
                      applyPresetPatch(tx, "rotation", {
                        angleRad: val / angleFactor,
                      })
                    }
                  />
                </div>
              )}

              {tx.preset === "scale" && (
                <div className="grid grid-cols-3 gap-1">
                  <PlotNumField
                    label="sₓ"
                    value={tx.scaleX}
                    step={0.1}
                    onChange={(scaleX) =>
                      applyPresetPatch(tx, "scale", { scaleX })
                    }
                  />
                  <PlotNumField
                    label="sᵧ"
                    value={tx.scaleY}
                    step={0.1}
                    onChange={(scaleY) =>
                      applyPresetPatch(tx, "scale", { scaleY })
                    }
                  />
                  <PlotNumField
                    label="s𝓏"
                    value={tx.scaleZ}
                    step={0.1}
                    onChange={(scaleZ) =>
                      applyPresetPatch(tx, "scale", { scaleZ })
                    }
                  />
                </div>
              )}

              {tx.preset === "reflection" && (
                <PlotSegmented<"xy" | "xz" | "yz">
                  value={tx.reflectionPlane}
                  options={[
                    { value: "xy", label: "XY plane" },
                    { value: "xz", label: "XZ plane" },
                    { value: "yz", label: "YZ plane" },
                  ]}
                  onChange={(reflectionPlane) =>
                    applyPresetPatch(tx, "reflection", { reflectionPlane })
                  }
                  ariaLabel="Reflection plane"
                />
              )}

              {tx.preset === "projection" && (
                <PlotSegmented<"xy" | "xz" | "yz">
                  value={tx.projectionPlane}
                  options={[
                    { value: "xy", label: "XY plane" },
                    { value: "xz", label: "XZ plane" },
                    { value: "yz", label: "YZ plane" },
                  ]}
                  onChange={(projectionPlane) =>
                    applyPresetPatch(tx, "projection", { projectionPlane })
                  }
                  ariaLabel="Projection plane"
                />
              )}

              {tx.preset === "shear" && (
                <div className="grid grid-cols-3 gap-1">
                  <PlotNumField
                    label="kₓᵧ"
                    value={tx.shearXY}
                    step={0.1}
                    onChange={(shearXY) =>
                      applyPresetPatch(tx, "shear", { shearXY })
                    }
                  />
                  <PlotNumField
                    label="kₓ𝓏"
                    value={tx.shearXZ}
                    step={0.1}
                    onChange={(shearXZ) =>
                      applyPresetPatch(tx, "shear", { shearXZ })
                    }
                  />
                  <PlotNumField
                    label="kᵧ𝓏"
                    value={tx.shearYZ}
                    step={0.1}
                    onChange={(shearYZ) =>
                      applyPresetPatch(tx, "shear", { shearYZ })
                    }
                  />
                </div>
              )}

              {/* Editable 3×3 matrix grid */}
              <div className="grid grid-cols-3 gap-1 pt-0.5">
                {(
                  [
                    ["m00", "m₁₁"], ["m01", "m₁₂"], ["m02", "m₁₃"],
                    ["m10", "m₂₁"], ["m11", "m₂₂"], ["m12", "m₂₃"],
                    ["m20", "m₃₁"], ["m21", "m₃₂"], ["m22", "m₃₃"],
                  ] as const
                ).map(([key, label]) => (
                  <PlotNumField
                    key={key}
                    label={label}
                    value={tx[key]}
                    step={0.1}
                    onChange={(val) =>
                      updateTransform(tx.id, {
                        preset: "custom",
                        [key]: val,
                      })
                    }
                  />
                ))}
              </div>

              {/* Targets */}
              <div className="flex flex-col gap-1 pt-0.5">
                <span className="text-[10.5px] text-text/65">Target vectors</span>
                <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                  {candidateTargets.map((opt) => {
                    const checked = tx.targetRefIds.includes(opt.refId);
                    return (
                      <ToggleRow
                        key={opt.refId}
                        label={opt.label}
                        checked={checked}
                        onChange={(nextChecked) => {
                          const nextIds = nextChecked
                            ? [...tx.targetRefIds, opt.refId]
                            : tx.targetRefIds.filter((id) => id !== opt.refId);
                          updateTransform(tx.id, { targetRefIds: nextIds });
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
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
                  label="Basis (Ae₁..₃)"
                  checked={tx.showBasis}
                  onChange={(showBasis) => updateTransform(tx.id, { showBasis })}
                />
                <ToggleRow
                  label="Deformed grid"
                  checked={tx.showGrid}
                  onChange={(showGrid) => updateTransform(tx.id, { showGrid })}
                />
                <ToggleRow
                  label="Transform origin"
                  checked={tx.transformOrigin}
                  onChange={(transformOrigin) =>
                    updateTransform(tx.id, { transformOrigin })
                  }
                />
              </div>

              <PlotSegmented<Vector3DLineStyle>
                value={tx.lineStyle}
                options={[
                  { value: "solid", label: "Solid" },
                  { value: "dashed", label: "Dashed" },
                  { value: "dotted", label: "Dotted" },
                ]}
                onChange={(lineStyle) => updateTransform(tx.id, { lineStyle })}
                ariaLabel={`Line style for ${tx.label}`}
              />

              {res && (
                <div className="text-[10.5px] font-mono tabular-nums text-text/70">
                  det({tx.label}) = {formatValue(res.det, 3)} · rank = {res.rank}
                </div>
              )}
              {res?.note && (
                <p className="text-[10.5px] text-amber-600 dark:text-amber-400">
                  {res.note}
                </p>
              )}
            </div>
          );
        })}
      </VectorSubSection>
    </div>
  );
}
