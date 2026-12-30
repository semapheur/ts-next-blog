"use client";

import {
  PlotIntegralsSection,
  PlotTangentsSection,
} from "lib/components/plot/PlotCalculusSections";
import PlotExpressionsSection, {
  type CodomainLegendMeta,
  type CompiledExprEntry,
  type CompiledParamEntry,
  type CompiledQuiverEntry,
  type Plot2dAddKind,
} from "lib/components/plot/PlotExpressionsSection";
import type {
  AngleUnit,
  DerivativeResult,
  IntegralItem,
  IntegralResult,
  PolarDerivativeResult,
  PolarFunctionItem,
  PolarIntegralItem,
  PolarIntegralResult,
  PolarTangentItem,
  PolarVisualizationItem,
  RealFunctionItem,
  TangentItem,
} from "lib/graphing/types";
import type { ParameterStoreController } from "lib/mathEditor/mathParameters";
import { useEffect, useMemo, useRef, useState } from "react";

interface CompiledPolarCache extends CompiledExprEntry {
  expr?: string;
}

interface CompiledParamCache extends CompiledParamEntry {
  xExpr?: string;
  yExpr?: string;
}

interface CompiledScalarCache extends CompiledExprEntry {
  expr?: string;
}

interface CompiledQuiverCache extends CompiledQuiverEntry {
  pExpr?: string;
  qExpr?: string;
}

export interface PolarControlsPanelProps {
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
  onMoveVis?: (id: string, direction: "up" | "down") => void;
  onAddTangent: (functionId: string) => void;
  onUpdateTangent: (id: string, patch: Partial<PolarTangentItem>) => void;
  onRemoveTangent: (id: string) => void;
  onAddIntegral: (functionId: string) => void;
  onUpdateIntegral: (id: string, patch: Partial<PolarIntegralItem>) => void;
  onRemoveIntegral: (id: string) => void;
  supportsColormapRamps?: boolean;
  legendById?: Map<string, CodomainLegendMeta>;
  params?: ParameterStoreController;
}

const EMPTY_REAL_FUNCTIONS: RealFunctionItem[] = [];
const EMPTY_TANGENTS: TangentItem[] = [];
const EMPTY_INTEGRALS: IntegralItem[] = [];
const EMPTY_REAL_MAP = new Map<string, CompiledExprEntry>();
const EMPTY_TANGENT_RESULTS = new Map<string, DerivativeResult>();
const EMPTY_INTEGRAL_RESULTS = new Map<string, IntegralResult>();
const NOOP = () => {};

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
  onMoveVis,
  onAddTangent,
  onUpdateTangent,
  onRemoveTangent,
  onAddIntegral,
  onUpdateIntegral,
  onRemoveIntegral,
  supportsColormapRamps = true,
  legendById,
  params,
}: PolarControlsPanelProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const seenIdsRef = useRef<Set<string>>(
    new Set(visualizations.map((v) => v.id)),
  );

  useEffect(() => {
    const addedMulti: string[] = [];
    for (const item of visualizations) {
      if (!seenIdsRef.current.has(item.id)) {
        seenIdsRef.current.add(item.id);
        if (item.kind !== "polar") addedMulti.push(item.id);
      }
    }
    if (addedMulti.length > 0) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        for (const id of addedMulti) next.add(id);
        return next;
      });
    }
  }, [visualizations]);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddItem = (kind: Plot2dAddKind) => {
    if (kind === "function" || kind === "polar") {
      onAddVis("polar");
      return;
    }
    if (kind === "discreteMap" || kind === "higherOrderOde") {
      return;
    }
    onAddVis(kind);
  };

  const firstPolarId = useMemo(
    () => polarFunctions.find((f) => f.visible)?.id ?? polarFunctions[0]?.id,
    [polarFunctions],
  );

  return (
    <>
      <PlotExpressionsSection
        title="Polar Visualizations"
        coordMode="polar"
        angleUnit={angleUnit}
        items={visualizations}
        realCompiledMap={EMPTY_REAL_MAP}
        polarCompiledMap={polarCompiledMap}
        paramCompiledMap={paramCompiledMap}
        scalarCompiledMap={scalarCompiledMap}
        quiverCompiledMap={quiverCompiledMap}
        expandedIds={expandedIds}
        onToggleExpanded={toggleExpanded}
        onAddItem={handleAddItem}
        onUpdateItem={(id, patch) =>
          onUpdateVis(id, patch as Partial<PolarVisualizationItem>)
        }
        onRemoveItem={onRemoveVis}
        onMoveItem={onMoveVis}
        onAddTangent={onAddTangent}
        onAddIntegral={onAddIntegral}
        visibleHeatmapIds={visibleHeatmapIds}
        supportsHeatmap={true}
        supportsColormapRamps={supportsColormapRamps}
        legendById={legendById}
        params={params}
      />

      <PlotTangentsSection
        coordMode="polar"
        angleUnit={angleUnit}
        realFunctions={EMPTY_REAL_FUNCTIONS}
        polarFunctions={polarFunctions}
        tangents={EMPTY_TANGENTS}
        polarTangents={tangents}
        tangentResults={EMPTY_TANGENT_RESULTS}
        polarTangentResults={tangentResults}
        onUpdateTangent={NOOP}
        onRemoveTangent={NOOP}
        onUpdatePolarTangent={onUpdateTangent}
        onRemovePolarTangent={onRemoveTangent}
        onQuickAdd={firstPolarId ? () => onAddTangent(firstPolarId) : undefined}
        showOverlayToggles={true}
      />

      <PlotIntegralsSection
        coordMode="polar"
        angleUnit={angleUnit}
        realFunctions={EMPTY_REAL_FUNCTIONS}
        polarFunctions={polarFunctions}
        integrals={EMPTY_INTEGRALS}
        polarIntegrals={integrals}
        integralResults={EMPTY_INTEGRAL_RESULTS}
        polarIntegralResults={integralResults}
        onUpdateIntegral={NOOP}
        onRemoveIntegral={NOOP}
        onUpdatePolarIntegral={onUpdateIntegral}
        onRemovePolarIntegral={onRemoveIntegral}
        onQuickAdd={
          firstPolarId ? () => onAddIntegral(firstPolarId) : undefined
        }
        showOverlayToggles={true}
      />
    </>
  );
}
