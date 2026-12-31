"use client";

import Slider from "lib/components/Slider";
import Tex from "lib/components/Tex";
import { formatValue } from "lib/graphing/mathEngine";
import type {
  FractionalDerivativeFramework,
  OperatorDirection,
  OperatorLineStyle,
  RealFunctionItem,
  UnivariateCalculusOperatorItem,
  UnivariateCalculusOperatorKind,
  UnivariateOrderMode,
} from "lib/graphing/types";
import {
  clampIntegerOperatorOrder,
  clampOperatorOrder,
  formatOperatorLabel,
  isIntegerOrder,
  makeDefaultUnivariateOperator,
  MAX_OPERATOR_ORDER,
  MIN_OPERATOR_ORDER,
  resizeIntegrationConstants,
  resolveOperatorOrderMode,
  type CompiledUnivariateOperator,
} from "lib/graphing/univariateCalculus";
import {
  PlotColorSwatch,
  PlotNumField,
  PlotRemoveButton,
  PlotSegmented,
  PlotVisibilityButton,
} from "./PlotUiPrimitives";

export function UnivariateOperatorControls({
  item,
  operatorResults,
  onUpdateOperators,
}: {
  item: RealFunctionItem;
  operatorResults?: Map<string, CompiledUnivariateOperator>;
  onUpdateOperators: (next: UnivariateCalculusOperatorItem[]) => void;
}) {
  const operators = item.operators ?? [];

  const handleAdd = () => {
    const id = `op-${item.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nextOp = makeDefaultUnivariateOperator(
      id,
      operators.length,
      operators.length,
    );
    onUpdateOperators([...operators, nextOp]);
  };

  const handleUpdate = (
    opId: string,
    patch: Partial<UnivariateCalculusOperatorItem>,
  ) => {
    onUpdateOperators(
      operators.map((op) => {
        if (op.id !== opId) return op;
        const prevMode = resolveOperatorOrderMode(op);
        const merged: UnivariateCalculusOperatorItem = { ...op, ...patch };
        const nextMode = resolveOperatorOrderMode({
          orderMode: merged.orderMode ?? prevMode,
          order: merged.order,
        });
        merged.orderMode = nextMode;

        if (patch.orderMode === "integer" && prevMode !== "integer") {
          merged.order = clampIntegerOperatorOrder(merged.order);
          if (merged.kind === "integral" && patch.direction === undefined) {
            merged.direction = "both";
          }
        } else if (
          patch.orderMode === "fractional" &&
          prevMode !== "fractional"
        ) {
          if (isIntegerOrder(merged.order)) {
            merged.order = clampOperatorOrder(
              merged.order >= 1 ? merged.order - 0.5 : 0.5,
            );
          }
          if (merged.direction === "both") {
            merged.direction = "left";
          }
        } else if (patch.order !== undefined) {
          merged.order =
            nextMode === "integer"
              ? clampIntegerOperatorOrder(patch.order)
              : clampOperatorOrder(patch.order);
        } else if (nextMode === "integer" && !isIntegerOrder(merged.order)) {
          merged.order = clampIntegerOperatorOrder(merged.order);
        }

        const intOrd = isIntegerOrder(merged.order);
        if (intOrd) {
          merged.constants = resizeIntegrationConstants(
            merged.constants,
            merged.order,
          );
        } else if (merged.direction === "both") {
          merged.direction = "left";
        }
        if (
          patch.kind === "integral" &&
          intOrd &&
          patch.direction === undefined &&
          op.kind === "derivative"
        ) {
          merged.direction = "both";
        }
        return merged;
      }),
    );
  };

  const handleRemove = (opId: string) => {
    onUpdateOperators(operators.filter((op) => op.id !== opId));
  };

  return (
    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-text/10 dark:border-white/10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wider text-text/55">
          Higher-Order &amp; Fractional ({operators.length})
        </span>
        <button
          type="button"
          onClick={handleAdd}
          className="rounded-sm border border-text/20 dark:border-white/20 px-1.5 py-0.5 text-[10px] font-medium text-text/85 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer"
        >
          + Add Dⁿ / Iⁿ
        </button>
      </div>

      {operators.length === 0 ? (
        <p className="text-[10.5px] text-text/50">
          Add integer-order Dⁿf(x) and Iⁿf(x) curves, with optional fractional
          calculus anchored at a.
        </p>
      ) : (
        <div className="divide-y divide-text/10 dark:divide-white/10 rounded-sm border border-text/12 dark:border-white/12 px-2">
          {operators.map((op) => {
            const compiled = operatorResults?.get(`${item.id}:${op.id}`);
            const orderMode = resolveOperatorOrderMode(op);
            const intOrd = isIntegerOrder(op.order);
            const showFractionalDerivSettings =
              op.kind === "derivative" && !intOrd;
            const showBaseAndDir = op.kind === "integral" || !intOrd;
            const showConstants = op.kind === "integral" && intOrd;
            const labels = compiled ?? formatOperatorLabel(item.name, op);
            const lineWidth = Number.isFinite(op.lineWidth)
              ? op.lineWidth
              : 1.75;

            return (
              <div key={op.id} className="py-2 space-y-2">
                {/* Header: visibility, color, TeX preview, remove */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <PlotVisibilityButton
                      visible={op.visible}
                      onToggle={() =>
                        handleUpdate(op.id, { visible: !op.visible })
                      }
                      label={`Toggle ${labels.label} visibility`}
                    />
                    <PlotColorSwatch
                      color={op.color}
                      onChange={(color) => handleUpdate(op.id, { color })}
                      label={`Color for ${labels.label}`}
                    />
                    <div className="min-w-0 overflow-x-auto text-xs text-text/90">
                      <Tex
                        math={labels.tex}
                        errorColor="#dc2626"
                        className="text-xs"
                      />
                    </div>
                  </div>
                  <PlotRemoveButton
                    onClick={() => handleRemove(op.id)}
                    label={`Remove ${labels.label}`}
                  />
                </div>

                {/* Operator kind & order n */}
                <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-end gap-1.5">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-text/60">Operator</span>
                    <PlotSegmented<UnivariateCalculusOperatorKind>
                      size="xs"
                      ariaLabel={`Operator kind for ${item.name}`}
                      value={op.kind}
                      onChange={(kind) => handleUpdate(op.id, { kind })}
                      options={[
                        {
                          value: "derivative",
                          label: "Dⁿ Deriv",
                          title:
                            "n-th derivative (integer by default, or fractional)",
                        },
                        {
                          value: "integral",
                          label: "Iⁿ Integ",
                          title:
                            "n-th antiderivative or RL fractional integral",
                        },
                      ]}
                    />
                  </div>
                  <PlotNumField
                    label="Order n"
                    value={op.order}
                    min={orderMode === "integer" ? 1 : MIN_OPERATOR_ORDER}
                    max={MAX_OPERATOR_ORDER}
                    step={orderMode === "integer" ? 1 : 0.25}
                    onChange={(order) => handleUpdate(op.id, { order })}
                  />
                </div>

                {/* Order type: Integer (default) vs Fractional (optional) */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-text/60 whitespace-nowrap">
                    Order Type
                  </span>
                  <PlotSegmented<UnivariateOrderMode>
                    size="xs"
                    fullWidth={false}
                    ariaLabel={`Order type for ${item.name}`}
                    value={orderMode}
                    onChange={(nextOrderMode) =>
                      handleUpdate(op.id, { orderMode: nextOrderMode })
                    }
                    options={[
                      {
                        value: "integer",
                        label: "Integer",
                        title:
                          "Integer order n with integer increments (1, 2, 3, ...)",
                      },
                      {
                        value: "fractional",
                        label: "Fractional",
                        title: "Optional arbitrary real fractional order n > 0",
                      },
                    ]}
                  />
                </div>

                {/* Fractional differentiation framework (Caputo vs Riemann-Liouville) */}
                {showFractionalDerivSettings && (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-text/60">
                      Fractional Framework
                    </span>
                    <PlotSegmented<FractionalDerivativeFramework>
                      size="xs"
                      ariaLabel={`Fractional differentiation framework for ${item.name}`}
                      value={op.framework}
                      onChange={(framework) =>
                        handleUpdate(op.id, { framework })
                      }
                      options={[
                        {
                          value: "caputo",
                          label: "Caputo (ᶜD)",
                          title:
                            "Caputo fractional derivative: D^n(const) = 0, uses f^(m) inside integral",
                        },
                        {
                          value: "riemann-liouville",
                          label: "Riemann–Liouville (ᴿᴸD)",
                          title:
                            "Riemann–Liouville fractional derivative: classical D^m of I^(m-n) f",
                        },
                      ]}
                    />
                  </div>
                )}

                {/* Base point a & directional support relative to a */}
                {showBaseAndDir && (
                  <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-end gap-1.5">
                    <PlotNumField
                      label="Base a"
                      value={op.basePoint}
                      step={0.25}
                      onChange={(basePoint) =>
                        handleUpdate(op.id, { basePoint })
                      }
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-text/60">
                        Domain side
                      </span>
                      <PlotSegmented<OperatorDirection>
                        size="xs"
                        ariaLabel={`Directional domain relative to base point a for ${item.name}`}
                        value={
                          !intOrd && op.direction === "both"
                            ? "left"
                            : op.direction
                        }
                        onChange={(direction) =>
                          handleUpdate(op.id, { direction })
                        }
                        options={
                          op.kind === "integral" && intOrd
                            ? [
                                {
                                  value: "left",
                                  label: "x > a",
                                  title: "Evaluate only for x >= a",
                                },
                                {
                                  value: "both",
                                  label: "Both",
                                  title: "Two-sided antiderivative from a",
                                },
                                {
                                  value: "right",
                                  label: "x < a",
                                  title: "Evaluate only for x <= a",
                                },
                              ]
                            : [
                                {
                                  value: "left",
                                  label: "Left (x > a)",
                                  title:
                                    "Left-sided operator anchored at a (x > a)",
                                },
                                {
                                  value: "right",
                                  label: "Right (x < a)",
                                  title:
                                    "Right-sided operator anchored at a (x < a)",
                                },
                              ]
                        }
                      />
                    </div>
                  </div>
                )}

                {/* Taylor integration constants c_k = F^(k)(a) for integer antiderivatives */}
                {showConstants && (
                  <div className="space-y-1">
                    <span className="block text-[10px] text-text/60">
                      Taylor Constants at a (cₖ = F⁽ᵏ⁾(a))
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 max-h-32 overflow-y-auto pr-0.5">
                      {resizeIntegrationConstants(op.constants, op.order).map(
                        (ck, idx) => (
                          <PlotNumField
                            key={`${op.id}-c-${idx}`}
                            label={`c${idx} =`}
                            inline
                            value={ck}
                            step={0.5}
                            onChange={(nextVal) => {
                              const nextConsts = resizeIntegrationConstants(
                                op.constants,
                                op.order,
                              );
                              nextConsts[idx] = nextVal;
                              handleUpdate(op.id, { constants: nextConsts });
                            }}
                          />
                        ),
                      )}
                    </div>
                  </div>
                )}

                {/* Stroke styling (line style + line width) */}
                <div className="grid grid-cols-[minmax(0,1fr)_5.75rem] items-center gap-2">
                  <PlotSegmented<OperatorLineStyle>
                    size="xs"
                    ariaLabel={`Line style for ${labels.label}`}
                    value={op.lineStyle}
                    onChange={(lineStyle) => handleUpdate(op.id, { lineStyle })}
                    options={[
                      { value: "solid", label: "Solid" },
                      { value: "dashed", label: "Dash" },
                      { value: "dotted", label: "Dot" },
                    ]}
                  />
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between text-[10px] text-text/60">
                      <span>Width</span>
                      <span className="font-mono tabular-nums">
                        {lineWidth.toFixed(1)}px
                      </span>
                    </div>
                    <Slider
                      aria-label={`Line width for ${labels.label}`}
                      min={0.8}
                      max={4.0}
                      step={0.1}
                      value={lineWidth}
                      defaultValue={1.75}
                      onValueChange={(v) =>
                        handleUpdate(op.id, { lineWidth: v })
                      }
                    />
                  </div>
                </div>

                {/* Base-point readouts, async compute status & domain/singularity diagnostics */}
                {compiled &&
                  (compiled.error ||
                    compiled.warning ||
                    compiled.status === "computing" ||
                    compiled.status === "progressive" ||
                    (compiled.backend === "webgpu-compute" &&
                      compiled.status === "complete") ||
                    (showFractionalDerivSettings &&
                      compiled.basePointValues.length > 0)) && (
                    <div className="space-y-0.5 border-t border-text/8 dark:border-white/8 pt-1 text-[10.5px]">
                      {(compiled.status === "computing" ||
                        compiled.status === "progressive") && (
                        <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-amber-600 dark:text-amber-400">
                          <span>
                            {compiled.status === "computing"
                              ? "Evaluating off-thread…"
                              : `Refining curve (${Math.round((compiled.progress ?? 0.35) * 100)}% preview)`}
                          </span>
                          <span className="text-text/50">
                            {compiled.backend === "webgpu-compute"
                              ? "WebGPU"
                              : "Worker"}
                          </span>
                        </div>
                      )}
                      {compiled.status === "complete" &&
                        compiled.backend === "webgpu-compute" && (
                          <div className="font-mono text-[9.5px] tabular-nums text-text/50">
                            Accelerated via WebGPU compute
                          </div>
                        )}
                      {showFractionalDerivSettings &&
                        compiled.basePointValues.length > 0 && (
                          <div className="flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[10px] tabular-nums text-text/70">
                            {compiled.basePointValues.map((bp) => (
                              <span key={bp.order}>
                                {item.name}
                                {bp.order === 0
                                  ? ""
                                  : bp.order === 1
                                    ? "′"
                                    : bp.order === 2
                                      ? "″"
                                      : `⁽${bp.order}⁾`}
                                ({formatValue(op.basePoint, 2)})=
                                {bp.value !== null ? (
                                  formatValue(bp.value, 3)
                                ) : (
                                  <span className="text-amber-600 dark:text-amber-400">
                                    undef
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      {compiled.error && (
                        <p className="text-red-600 dark:text-red-400">
                          {compiled.error}
                        </p>
                      )}
                      {!compiled.error && compiled.warning && (
                        <p className="text-amber-600 dark:text-amber-400">
                          {compiled.warning}
                        </p>
                      )}
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
