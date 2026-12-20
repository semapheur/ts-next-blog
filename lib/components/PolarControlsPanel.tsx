

"use client";

import Tex from "lib/components/Tex";
import { formatValue } from "lib/graphing/mathEngine";
import { formatAngle } from "lib/graphing/polarMath";
import type {
  AngleUnit,
  HeatmapColormap,
  PolarDerivativeResult,
  PolarFunctionItem,
  PolarIntegralItem,
  PolarIntegralResult,
  PolarTangentItem,
  PolarVisualizationItem,
} from "lib/graphing/types";

interface CompiledPolarCache {
  expr: string;
  tex: string;
  error: string | null;
}

interface CompiledParamCache {
  error: string | null;
}

interface CompiledScalarCache {
  error: string | null;
}

interface CompiledQuiverCache {
  error: string | null;
}

const POLAR_KIND_LABELS: Record<PolarVisualizationItem["kind"], string> = {
  polar: "Polar r(θ)",
  parametric: "Parametric",
  contour: "Contour",
  quiver: "Quiver",
  heatmap: "Heatmap",
};

interface PolarControlsPanelProps {
  angleUnit: AngleUnit;
  visualizations: PolarVisualizationItem[];
  polarFunctions: PolarFunctionItem[];
  tangents: PolarTangentItem[];
  integrals: PolarIntegralItem[];
  visibleHeatmapIds: string[];
  polarCompiledMap: Map<string, CompiledPolarCache>;
  paramCompiledMap: Map<string, CompiledParamCache>;
  scalarCompiledMap: Map<string, CompiledScalarCache>;
  quiverCompiledMap: Map<string, CompiledQuiverCache>;
  tangentResults: Map<string, PolarDerivativeResult>;
  integralResults: Map<string, PolarIntegralResult>;
  onAddVis: (kind: PolarVisualizationItem["kind"]) => void;
  onUpdateVis: (id: string, patch: Partial<PolarVisualizationItem>) => void;
  onRemoveVis: (id: string) => void;
  onAddTangent: (functionId: string) => void;
  onUpdateTangent: (id: string, patch: Partial<PolarTangentItem>) => void;
  onRemoveTangent: (id: string) => void;
  onAddIntegral: (functionId: string) => void;
  onUpdateIntegral: (id: string, patch: Partial<PolarIntegralItem>) => void;
  onRemoveIntegral: (id: string) => void;
}

export default function PolarControlsPanel({
  angleUnit,
  visualizations,
  polarFunctions,
  tangents,
  integrals,
  visibleHeatmapIds,
  polarCompiledMap,
  paramCompiledMap,
  scalarCompiledMap,
  quiverCompiledMap,
  tangentResults,
  integralResults,
  onAddVis,
  onUpdateVis,
  onRemoveVis,
  onAddTangent,
  onUpdateTangent,
  onRemoveTangent,
  onAddIntegral,
  onUpdateIntegral,
  onRemoveIntegral,
}: PolarControlsPanelProps) {
  const unitSuffix = angleUnit === "deg" ? "°" : " rad";
  const angleStep = angleUnit === "deg" ? 5 : 0.1;

  return (
    <>
      {/* Section: Polar Visualizations & Shared 2D Overlays */}
      <div className="border-b border-text/12 dark:border-white/12 p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-text/70">
            Polar Visualizations
          </h2>
          <span className="text-[11px] text-text/50 tabular-nums">
            {visualizations.length}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 mb-3">
          {(
            ["polar", "parametric", "contour", "quiver", "heatmap"] as const
          ).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => onAddVis(kind)}
              className="px-2 py-1 text-[11px] font-medium border border-text/20 dark:border-white/20 rounded-sm hover:bg-text/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-secondary whitespace-nowrap text-center"
            >
              + {kind === "polar" ? "r(θ)" : POLAR_KIND_LABELS[kind]}
            </button>
          ))}
        </div>

        {visualizations.length === 0 && (
          <p className="text-xs text-text/55">
            No polar plots yet. Add an r(θ) curve or 2D overlay above.
          </p>
        )}

        <div className="divide-y divide-text/10 dark:divide-white/10">
          {visualizations.map((item) => {
            const isHiddenHeatmap =
              item.kind === "heatmap" &&
              item.visible &&
              visibleHeatmapIds[0] !== item.id;

            return (
              <div
                key={item.id}
                className="py-3 first:pt-1 last:pb-0 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <label className="relative flex items-center cursor-pointer shrink-0">
                      <span className="sr-only">Color for {item.name}</span>
                      <input
                        type="color"
                        value={item.color}
                        onChange={(e) =>
                          onUpdateVis(item.id, { color: e.target.value })
                        }
                        className="h-5 w-5 cursor-pointer rounded-sm border border-text/20 bg-transparent p-0"
                      />
                    </label>
                    <span className="text-xs font-semibold truncate">
                      {item.kind === "polar"
                        ? `${item.name}(θ)`
                        : item.kind === "parametric"
                          ? `${item.name}(t)`
                          : `${item.name}(x, y)`}
                    </span>
                    <span className="text-[11px] text-text/55">
                      {POLAR_KIND_LABELS[item.kind]}
                    </span>
                    {isHiddenHeatmap && (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400">
                        obscured
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateVis(item.id, { visible: !item.visible })
                      }
                      aria-pressed={item.visible}
                      className="px-1.5 py-0.5 text-[11px] border border-text/15 dark:border-white/15 rounded-sm text-text/75 hover:bg-text/5 focus-visible:outline-2 focus-visible:outline-secondary"
                    >
                      {item.visible ? "Hide" : "Show"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveVis(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="px-1.5 py-0.5 text-[11px] text-text/60 hover:text-red-600 dark:hover:text-red-400 focus-visible:outline-2 focus-visible:outline-secondary"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                {item.kind === "polar" &&
                  (() => {
                    const c = polarCompiledMap.get(item.id);
                    return (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={item.expression}
                          onChange={(e) =>
                            onUpdateVis(item.id, { expression: e.target.value })
                          }
                          aria-label={`${item.name}(θ) expression`}
                          placeholder="e.g. 2 * cos(3 * theta)"
                          className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono focus-visible:outline-2 focus-visible:outline-secondary"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="text-[11px] text-text/70 space-y-0.5">
                            <span>θ min ({angleUnit})</span>
                            <input
                              type="number"
                              step={angleStep}
                              value={Number(item.thetaMin.toFixed(3))}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (!Number.isFinite(v)) return;
                                onUpdateVis(item.id, { thetaMin: v });
                              }}
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                            />
                          </label>
                          <label className="text-[11px] text-text/70 space-y-0.5">
                            <span>θ max ({angleUnit})</span>
                            <input
                              type="number"
                              step={angleStep}
                              value={Number(item.thetaMax.toFixed(3))}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (!Number.isFinite(v)) return;
                                onUpdateVis(item.id, { thetaMax: v });
                              }}
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                            />
                          </label>
                        </div>
                        {c?.error ? (
                          <p className="text-[11px] text-red-600 dark:text-red-400">
                            {c.error}
                          </p>
                        ) : (
                          c?.tex && (
                            <div className="flex items-center justify-between gap-2 text-xs text-text/80">
                              <div className="overflow-x-auto min-w-0">
                                <Tex
                                  math={`${item.name}(\\theta) = ${c.tex}`}
                                  errorColor="#dc2626"
                                />
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onAddTangent(item.id)}
                                  className="text-[11px] text-secondary dark:text-indigo-300 hover:underline whitespace-nowrap"
                                >
                                  + Tangent
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onAddIntegral(item.id)}
                                  className="text-[11px] text-secondary dark:text-indigo-300 hover:underline whitespace-nowrap"
                                >
                                  + Sector
                                </button>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    );
                  })()}

                {item.kind === "parametric" &&
                  (() => {
                    const c = paramCompiledMap.get(item.id);
                    return (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="text-[11px] text-text/70 space-y-0.5">
                            <span>x(t)</span>
                            <input
                              type="text"
                              value={item.xExpr}
                              onChange={(e) =>
                                onUpdateVis(item.id, { xExpr: e.target.value })
                              }
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono text-text focus-visible:outline-2 focus-visible:outline-secondary"
                            />
                          </label>
                          <label className="text-[11px] text-text/70 space-y-0.5">
                            <span>y(t)</span>
                            <input
                              type="text"
                              value={item.yExpr}
                              onChange={(e) =>
                                onUpdateVis(item.id, { yExpr: e.target.value })
                              }
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono text-text focus-visible:outline-2 focus-visible:outline-secondary"
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <label className="text-[11px] text-text/70 space-y-0.5">
                            <span>t min</span>
                            <input
                              type="number"
                              step="0.5"
                              value={item.tMin}
                              onChange={(e) =>
                                onUpdateVis(item.id, {
                                  tMin: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                            />
                          </label>
                          <label className="text-[11px] text-text/70 space-y-0.5">
                            <span>t max</span>
                            <input
                              type="number"
                              step="0.5"
                              value={item.tMax}
                              onChange={(e) =>
                                onUpdateVis(item.id, {
                                  tMax: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                            />
                          </label>
                          <label className="text-[11px] text-text/70 space-y-0.5">
                            <span>samples</span>
                            <input
                              type="number"
                              min={32}
                              max={2000}
                              step={50}
                              value={item.samples}
                              onChange={(e) =>
                                onUpdateVis(item.id, {
                                  samples: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                            />
                          </label>
                        </div>
                        {c?.error && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">
                            {c.error}
                          </p>
                        )}
                      </div>
                    );
                  })()}

                {item.kind === "contour" &&
                  (() => {
                    const c = scalarCompiledMap.get(item.id);
                    return (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={item.expression}
                          onChange={(e) =>
                            onUpdateVis(item.id, { expression: e.target.value })
                          }
                          aria-label="Contour scalar field f(x, y)"
                          className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono focus-visible:outline-2 focus-visible:outline-secondary"
                        />
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-text/70">
                          <label className="space-y-0.5">
                            <span className="flex justify-between">
                              <span>Levels</span>
                              <span className="tabular-nums">{item.levels}</span>
                            </span>
                            <input
                              type="range"
                              min={3}
                              max={24}
                              value={item.levels}
                              onChange={(e) =>
                                onUpdateVis(item.id, {
                                  levels: Number(e.target.value),
                                })
                              }
                              className="w-full accent-secondary"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="flex justify-between">
                              <span>Width</span>
                              <span className="tabular-nums">
                                {item.lineWidth}
                              </span>
                            </span>
                            <input
                              type="range"
                              min={1}
                              max={5}
                              step={0.5}
                              value={item.lineWidth}
                              onChange={(e) =>
                                onUpdateVis(item.id, {
                                  lineWidth: Number(e.target.value),
                                })
                              }
                              className="w-full accent-secondary"
                            />
                          </label>
                        </div>
                        {c?.error && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">
                            {c.error}
                          </p>
                        )}
                      </div>
                    );
                  })()}

                {item.kind === "quiver" &&
                  (() => {
                    const c = quiverCompiledMap.get(item.id);
                    return (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="text-[11px] text-text/70 space-y-0.5">
                            <span>P(x, y)</span>
                            <input
                              type="text"
                              value={item.pExpr}
                              onChange={(e) =>
                                onUpdateVis(item.id, { pExpr: e.target.value })
                              }
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono text-text focus-visible:outline-2 focus-visible:outline-secondary"
                            />
                          </label>
                          <label className="text-[11px] text-text/70 space-y-0.5">
                            <span>Q(x, y)</span>
                            <input
                              type="text"
                              value={item.qExpr}
                              onChange={(e) =>
                                onUpdateVis(item.id, { qExpr: e.target.value })
                              }
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono text-text focus-visible:outline-2 focus-visible:outline-secondary"
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-text/70">
                          <label className="space-y-0.5">
                            <span className="flex justify-between">
                              <span>Density</span>
                              <span className="tabular-nums">
                                {item.density}
                              </span>
                            </span>
                            <input
                              type="range"
                              min={6}
                              max={26}
                              value={item.density}
                              onChange={(e) =>
                                onUpdateVis(item.id, {
                                  density: Number(e.target.value),
                                })
                              }
                              className="w-full accent-secondary"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="flex justify-between">
                              <span>Scale</span>
                              <span className="tabular-nums">
                                {item.scale.toFixed(1)}
                              </span>
                            </span>
                            <input
                              type="range"
                              min={0.3}
                              max={1.6}
                              step={0.1}
                              value={item.scale}
                              onChange={(e) =>
                                onUpdateVis(item.id, {
                                  scale: Number(e.target.value),
                                })
                              }
                              className="w-full accent-secondary"
                            />
                          </label>
                        </div>
                        <label className="flex items-center gap-1.5 text-[11px] text-text/80 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.colorByMagnitude}
                            onChange={(e) =>
                              onUpdateVis(item.id, {
                                colorByMagnitude: e.target.checked,
                              })
                            }
                            className="accent-secondary"
                          />
                          <span>Color arrows by magnitude</span>
                        </label>
                        {c?.error && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">
                            {c.error}
                          </p>
                        )}
                      </div>
                    );
                  })()}

                {item.kind === "heatmap" &&
                  (() => {
                    const c = scalarCompiledMap.get(item.id);
                    return (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={item.expression}
                          onChange={(e) =>
                            onUpdateVis(item.id, { expression: e.target.value })
                          }
                          aria-label="Heatmap scalar field f(x, y)"
                          className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2 py-1 text-xs font-mono focus-visible:outline-2 focus-visible:outline-secondary"
                        />
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-text/70">
                          <label className="space-y-0.5">
                            <span>Colormap</span>
                            <select
                              value={item.colormap}
                              onChange={(e) =>
                                onUpdateVis(item.id, {
                                  colormap: e.target.value as HeatmapColormap,
                                })
                              }
                              className="w-full rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs text-text"
                            >
                              <option value="viridis">Viridis</option>
                              <option value="plasma">Plasma</option>
                              <option value="coolwarm">Coolwarm</option>
                              <option value="grayscale">Grayscale</option>
                            </select>
                          </label>
                          <label className="space-y-0.5">
                            <span className="flex justify-between">
                              <span>Opacity</span>
                              <span className="tabular-nums">
                                {Math.round(item.opacity * 100)}%
                              </span>
                            </span>
                            <input
                              type="range"
                              min={0.1}
                              max={1}
                              step={0.05}
                              value={item.opacity}
                              onChange={(e) =>
                                onUpdateVis(item.id, {
                                  opacity: Number(e.target.value),
                                })
                              }
                              className="w-full accent-secondary"
                            />
                          </label>
                        </div>
                        {c?.error && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">
                            {c.error}
                          </p>
                        )}
                      </div>
                    );
                  })()}
              </div>
            );
          })}
        </div>
      </div>

      {/* Section: Polar Tangents & Derivatives */}
      <div className="border-b border-text/12 dark:border-white/12 p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-text/70">
            Polar Tangents &amp; Derivatives
          </h2>
          <span className="text-[11px] text-text/50 tabular-nums">
            {tangents.length}
          </span>
        </div>

        {tangents.length === 0 ? (
          <p className="text-xs text-text/55">
            Switch to Tangent mode and click an r(θ) curve, or use + Tangent
            above.
          </p>
        ) : (
          <div className="divide-y divide-text/10 dark:divide-white/10">
            {tangents.map((tan) => {
              const fnItem = polarFunctions.find(
                (f) => f.id === tan.functionId,
              );
              const deriv = tangentResults.get(tan.id);
              return (
                <div
                  key={tan.id}
                  className="py-2.5 first:pt-0 last:pb-0 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.enabled}
                        onChange={(e) =>
                          onUpdateTangent(tan.id, { enabled: e.target.checked })
                        }
                        className="accent-secondary"
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: fnItem?.color ?? "#666" }}
                      />
                      <span>{fnItem?.name ?? "r"} tangent</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => onRemoveTangent(tan.id)}
                      className="text-[11px] text-text/60 hover:text-red-600 dark:hover:text-red-400"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-1.5 text-text/75">
                      <span>θ ({angleUnit}) =</span>
                      <input
                        type="number"
                        step={angleStep}
                        value={Number(tan.theta.toFixed(3))}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (!Number.isFinite(v)) return;
                          onUpdateTangent(tan.id, { theta: v });
                        }}
                        className="w-20 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                      />
                    </label>
                    <div className="text-right tabular-nums text-[11px]">
                      {deriv?.r !== null && deriv?.r !== undefined ? (
                        <span>r = {formatValue(deriv.r, 3)}</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          r undef
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-2 text-[11px] tabular-nums text-text/75">
                    <span>
                      {deriv?.x !== null &&
                      deriv?.x !== undefined &&
                      deriv?.y !== null &&
                      deriv?.y !== undefined
                        ? `(${formatValue(deriv.x, 2)}, ${formatValue(deriv.y, 2)})`
                        : "—"}
                    </span>
                    {deriv?.differentiable ? (
                      <span className="font-semibold text-text">
                        {deriv.drDtheta !== null
                          ? `r′=${formatValue(deriv.drDtheta, 2)} `
                          : ""}
                        {deriv.vertical
                          ? "dy/dx=vertical"
                          : deriv.slope !== null
                            ? `dy/dx=${formatValue(deriv.slope, 3)}`
                            : ""}
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">
                        {deriv?.reason ?? "Derivative undefined"}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-text/75">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.showLine}
                        onChange={(e) =>
                          onUpdateTangent(tan.id, {
                            showLine: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>Line</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.showCoords}
                        onChange={(e) =>
                          onUpdateTangent(tan.id, {
                            showCoords: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>Coords</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tan.showDerivative}
                        onChange={(e) =>
                          onUpdateTangent(tan.id, {
                            showDerivative: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span>Slope</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section: Polar Sector Areas */}
      <div className="border-b border-text/12 dark:border-white/12 p-3.5">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-text/70">
            Sector Areas
          </h2>
          <span className="text-[11px] text-text/50 tabular-nums">
            {integrals.length}
          </span>
        </div>

        <p className="text-[11px] text-text/60 mb-2.5 flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 bg-emerald-600/45 border border-emerald-700/50" />
            r ≥ 0
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block h-2.5 w-2.5 bg-red-600/35 border border-red-700/50"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(-45deg, transparent, transparent 2px, rgba(185,28,28,0.45) 2px, rgba(185,28,28,0.45) 3.5px)",
              }}
            />
            r &lt; 0 / reverse
          </span>
        </p>

        {integrals.length === 0 ? (
          <p className="text-xs text-text/55">
            Switch to Integral mode and click two points on an r(θ) curve, or
            use + Sector above.
          </p>
        ) : (
          <div className="divide-y divide-text/10 dark:divide-white/10">
            {integrals.map((item) => {
              const fnItem = polarFunctions.find(
                (f) => f.id === item.functionId,
              );
              const res = integralResults.get(item.id);
              return (
                <div
                  key={item.id}
                  className="py-2.5 first:pt-0 last:pb-0 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          onUpdateIntegral(item.id, {
                            enabled: e.target.checked,
                          })
                        }
                        className="accent-secondary"
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: fnItem?.color ?? "#666" }}
                      />
                      <Tex
                        math={`A = \\tfrac{1}{2}\\int_{${formatValue(item.a, 2)}}^{${formatValue(item.b, 2)}} ${fnItem?.name ?? "r"}(\\theta)^2\\,d\\theta`}
                        errorColor="#dc2626"
                        className="text-xs"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => onRemoveIntegral(item.id)}
                      className="text-[11px] text-text/60 hover:text-red-600 dark:hover:text-red-400"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-text/75">
                    <label className="flex items-center gap-1.5">
                      <span className="whitespace-nowrap shrink-0">
                        θ₁{unitSuffix}
                      </span>
                      <input
                        type="number"
                        step={angleStep}
                        value={Number(item.a.toFixed(3))}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (!Number.isFinite(v)) return;
                          onUpdateIntegral(item.id, { a: v });
                        }}
                        className="w-full min-w-0 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span className="whitespace-nowrap shrink-0">
                        θ₂{unitSuffix}
                      </span>
                      <input
                        type="number"
                        step={angleStep}
                        value={Number(item.b.toFixed(3))}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (!Number.isFinite(v)) return;
                          onUpdateIntegral(item.id, { b: v });
                        }}
                        className="w-full min-w-0 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-0.5 text-xs tabular-nums text-text"
                      />
                    </label>
                  </div>

                  {res?.valid ? (
                    <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                      <div>
                        <span className="text-[11px] text-text/60 block">
                          Signed sweep
                        </span>
                        <span className="font-semibold">
                          {formatValue(res.signed ?? 0, 5)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-text/60 block">
                          Sector area
                        </span>
                        <span className="font-semibold">
                          {formatValue(res.area ?? 0, 5)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      {res?.warning ?? "Sector cannot be integrated"}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 text-[11px] text-text/75">
                    <div className="flex gap-3">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.showArea}
                          onChange={(e) =>
                            onUpdateIntegral(item.id, {
                              showArea: e.target.checked,
                            })
                          }
                          className="accent-secondary"
                        />
                        <span>Label area</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.showBoundary}
                          onChange={(e) =>
                            onUpdateIntegral(item.id, {
                              showBoundary: e.target.checked,
                            })
                          }
                          className="accent-secondary"
                        />
                        <span>Rays</span>
                      </label>
                    </div>
                    <span className="tabular-nums text-text/55">
                      {formatAngle(item.a, angleUnit)} →{" "}
                      {formatAngle(item.b, angleUnit)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
