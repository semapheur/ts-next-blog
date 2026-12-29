"use client";

import {
  formatDiffNum,
  type BivariateDiffResult,
} from "lib/graphing/bivariateCalculus";
import type { DiffPointResult3D } from "lib/graphing/plot3dTypes";

export type ScalarHessianClassification =
  | "min"
  | "max"
  | "saddle"
  | "inconclusive"
  | null;

export interface ScalarInspectionInfoData {
  valid: boolean;
  value: number | null;
  fx: number | null;
  fy: number | null;
  gradNorm: number | null;
  fxx: number | null;
  fxy: number | null;
  fyy: number | null;
  hessianDet: number | null;
  laplacian: number | null;
  eig1?: number | null;
  eig2?: number | null;
  classification: ScalarHessianClassification;
  directionalDerivative?: number | null;
  dirAngleDeg?: number | null;
  normal?: { x: number; y: number; z: number } | null;
  note?: string | null;
}

function classifyHessian2x2(
  fxx: number,
  hessianDet: number,
): ScalarHessianClassification {
  const tol = 1e-4;
  if (hessianDet > tol && fxx > tol) return "min";
  if (hessianDet > tol && fxx < -tol) return "max";
  if (hessianDet < -tol) return "saddle";
  return "inconclusive";
}

function computeEigenvalues2x2(
  fxx: number,
  fxy: number,
  fyy: number,
): { eig1: number; eig2: number } {
  const trace = fxx + fyy;
  const det = fxx * fyy - fxy * fxy;
  const disc = Math.sqrt(Math.max(0, 0.25 * trace * trace - det));
  return {
    eig1: 0.5 * trace + disc,
    eig2: 0.5 * trace - disc,
  };
}

export function fromBivariateDiffResult(
  res: BivariateDiffResult,
): ScalarInspectionInfoData {
  const hasHess =
    res.fxx !== null && res.fxy !== null && res.fyy !== null;
  const eigs = hasHess
    ? computeEigenvalues2x2(res.fxx!, res.fxy!, res.fyy!)
    : { eig1: null, eig2: null };
  return {
    valid: res.valid,
    value: res.value,
    fx: res.fx,
    fy: res.fy,
    gradNorm: res.gradNorm,
    fxx: res.fxx,
    fxy: res.fxy,
    fyy: res.fyy,
    hessianDet: res.hessianDet,
    laplacian: res.laplacian,
    eig1: eigs.eig1,
    eig2: eigs.eig2,
    classification: res.classification,
    note: res.note,
  };
}

export function fromSurfaceDiffPointResult(
  res: DiffPointResult3D,
  dirAngleDeg?: number,
): ScalarInspectionInfoData {
  const hess = res.hessian;
  const laplacian = hess ? hess.fxx + hess.fyy : null;
  const classification = hess
    ? classifyHessian2x2(hess.fxx, hess.det)
    : null;
  return {
    valid: res.valid,
    value: res.world?.z ?? null,
    fx: res.gradient2d?.gx ?? null,
    fy: res.gradient2d?.gy ?? null,
    gradNorm: res.gradient2d?.norm ?? null,
    fxx: hess?.fxx ?? null,
    fxy: hess?.fxy ?? null,
    fyy: hess?.fyy ?? null,
    hessianDet: hess?.det ?? null,
    laplacian,
    eig1: hess?.eig1 ?? null,
    eig2: hess?.eig2 ?? null,
    classification,
    directionalDerivative: res.directionalDerivative,
    dirAngleDeg: dirAngleDeg ?? null,
    normal: res.normal,
    note: res.note,
  };
}

/**
 * Shared comprehensive differential-calculus readout for scalar functions f(x, y)
 * rendered identically in both 2D and 3D plot inspection panels.
 */
export default function ScalarInspectionInfo({
  data,
}: {
  data: ScalarInspectionInfoData;
}) {
  if (!data.valid) {
    return (
      <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
        {data.note ?? "Undefined at this point"}
      </p>
    );
  }

  return (
    <div className="space-y-1 text-[10.5px] font-mono tabular-nums pt-1 border-t border-text/10 dark:border-white/10">
      <div className="flex justify-between gap-2">
        <span className="text-text/55">f(x, y)</span>
        <span className="text-text/95">{formatDiffNum(data.value, 4)}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span className="text-text/55">∂f/∂x</span>
        <span>{formatDiffNum(data.fx, 4)}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span className="text-text/55">∂f/∂y</span>
        <span>{formatDiffNum(data.fy, 4)}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span className="text-text/55">∇f</span>
        <span>
          ({formatDiffNum(data.fx, 3)}, {formatDiffNum(data.fy, 3)})
        </span>
      </div>
      <div className="flex justify-between gap-2">
        <span className="text-text/55">‖∇f‖</span>
        <span>{formatDiffNum(data.gradNorm, 4)}</span>
      </div>

      {data.directionalDerivative !== undefined &&
        data.directionalDerivative !== null && (
          <div className="flex justify-between gap-2">
            <span className="text-text/55">
              Dᵤf
              {data.dirAngleDeg !== undefined && data.dirAngleDeg !== null
                ? ` (${Math.round(data.dirAngleDeg)}°)`
                : ""}
            </span>
            <span>{formatDiffNum(data.directionalDerivative, 4)}</span>
          </div>
        )}

      {data.normal && (
        <div className="flex justify-between gap-2">
          <span className="text-text/55">n̂</span>
          <span>
            ({formatDiffNum(data.normal.x, 3)},{" "}
            {formatDiffNum(data.normal.y, 3)},{" "}
            {formatDiffNum(data.normal.z, 3)})
          </span>
        </div>
      )}

      <div className="pt-1 border-t border-text/10 dark:border-white/10 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-text/55">Hessian H</span>
          {data.classification && (
            <span
              className={`text-[10px] font-sans font-medium ${
                data.classification === "min"
                  ? "text-sky-700 dark:text-sky-300"
                  : data.classification === "max"
                    ? "text-emerald-700 dark:text-emerald-300"
                    : data.classification === "saddle"
                      ? "text-amber-700 dark:text-amber-300"
                      : "text-text/55"
              }`}
            >
              {data.classification}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 rounded-sm bg-text/3 dark:bg-white/4 px-2 py-1 text-center">
          <span>{formatDiffNum(data.fxx, 3)}</span>
          <span>{formatDiffNum(data.fxy, 3)}</span>
          <span>{formatDiffNum(data.fxy, 3)}</span>
          <span>{formatDiffNum(data.fyy, 3)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-text/55">det(H)</span>
          <span>{formatDiffNum(data.hessianDet, 4)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-text/55">∇²f</span>
          <span>{formatDiffNum(data.laplacian, 4)}</span>
        </div>
        {data.eig1 !== undefined && data.eig2 !== undefined && (
          <div className="flex justify-between gap-2">
            <span className="text-text/55">λ₁, λ₂</span>
            <span>
              {formatDiffNum(data.eig1 ?? null, 3)},{" "}
              {formatDiffNum(data.eig2 ?? null, 3)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
