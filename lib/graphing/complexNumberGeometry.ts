import { cAbs, cIsFinite, formatComplexRect, formatRealFixed } from "./complexEngine"
import { complexToPolar } from "./complexNumbers"
import type {
  Complex,
  ComplexNumbersGuideConfig,
  ComplexOperationConfig,
  ComplexOperationEvaluation,
  ResolvedComplexNumber,
} from "./complexTypes"
import { worldToScreen } from "./mathEngine"
import { clipSegmentToBounds3D } from "./plot3dGeometry"
import type { Bounds3D, Vec3 } from "./plot3dTypes"
import {
  hexToRgba,
  type AngleUnit,
  type CircleMarkerInstance,
  type FillTriangleVertex,
  type RGBA,
  type StrokeSegmentInstance,
  type TextCallout,
  type ThemePalette,
  type ViewTransform,
} from "./types"

function clampLabelAnchor(
  sx: number,
  sy: number,
  width: number,
  height: number,
): {
  x: number
  y: number
  alignX: "left" | "center" | "right"
  alignY: "top" | "middle" | "bottom"
} {
  const rightSide = sx < width - 150
  const bottomSide = sy < height - 42
  return {
    x: Math.max(8, Math.min(width - 8, rightSide ? sx + 10 : sx - 10)),
    y: Math.max(12, Math.min(height - 12, bottomSide ? sy + 12 : sy - 12)),
    alignX: rightSide ? "left" : "right",
    alignY: bottomSide ? "top" : "bottom",
  }
}

function pushArrowHead2D(
  strokes: StrokeSegmentInstance[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: RGBA,
  halfWidth = 1.35,
  headLen = 10,
) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  if (len < 6) return
  const ux = dx / len
  const uy = dy / len
  const px = -uy
  const py = ux
  const bx = x2 - ux * headLen
  const by = y2 - uy * headLen
  const wing = headLen * 0.44
  strokes.push(
    { x1: x2, y1: y2, x2: bx + px * wing, y2: by + py * wing, halfWidth, color },
    { x1: x2, y1: y2, x2: bx - px * wing, y2: by - py * wing, halfWidth, color },
  )
}

function pushWorldCircle2D(
  strokes: StrokeSegmentInstance[],
  cx: number,
  cy: number,
  radius: number,
  transform: ViewTransform,
  color: RGBA,
  halfWidth = 0.85,
  dashPeriod?: number,
  segments = 72,
) {
  if (!Number.isFinite(radius) || radius <= 1e-9) return
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2
    const a1 = ((i + 1) / segments) * Math.PI * 2
    const p0 = worldToScreen(cx + radius * Math.cos(a0), cy + radius * Math.sin(a0), transform)
    const p1 = worldToScreen(cx + radius * Math.cos(a1), cy + radius * Math.sin(a1), transform)
    strokes.push({
      x1: p0.x,
      y1: p0.y,
      x2: p1.x,
      y2: p1.y,
      halfWidth,
      color,
      dashPeriod,
    })
  }
}

function pushWorldArc2D(
  strokes: StrokeSegmentInstance[],
  triangles: FillTriangleVertex[],
  radius: number,
  startAngle: number,
  endAngle: number,
  transform: ViewTransform,
  strokeCol: RGBA,
  fillCol: RGBA | null,
  arrowEnd = true,
  halfWidth = 1.05,
) {
  if (!Number.isFinite(radius) || radius <= 1e-9) return
  const sweep = endAngle - startAngle
  if (Math.abs(sweep) < 1e-4) return
  const steps = Math.max(12, Math.min(72, Math.ceil((Math.abs(sweep) / (Math.PI * 2)) * 64)))
  const originSc = worldToScreen(0, 0, transform)
  let prevSc = worldToScreen(
    radius * Math.cos(startAngle),
    radius * Math.sin(startAngle),
    transform,
  )
  for (let i = 1; i <= steps; i++) {
    const a = startAngle + (sweep * i) / steps
    const curSc = worldToScreen(radius * Math.cos(a), radius * Math.sin(a), transform)
    strokes.push({
      x1: prevSc.x,
      y1: prevSc.y,
      x2: curSc.x,
      y2: curSc.y,
      halfWidth,
      color: strokeCol,
    })
    if (fillCol) {
      triangles.push(
        { x: originSc.x, y: originSc.y, sign: 1, color: fillCol },
        { x: prevSc.x, y: prevSc.y, sign: 1, color: fillCol },
        { x: curSc.x, y: curSc.y, sign: 1, color: fillCol },
      )
    }
    if (arrowEnd && i === steps) {
      pushArrowHead2D(strokes, prevSc.x, prevSc.y, curSc.x, curSc.y, strokeCol, halfWidth, 7.5)
    }
    prevSc = curSc
  }
}

export interface ComplexNumbers2DOverlay {
  strokes: StrokeSegmentInstance[]
  fillTriangles: FillTriangleVertex[]
  markers: CircleMarkerInstance[]
  labels: TextCallout[]
}

export function buildComplexNumbers2DGeometry(params: {
  resolvedNumbers: ResolvedComplexNumber[]
  resolvedMap: Map<string, ResolvedComplexNumber>
  selectedId: string | null
  opConfig: ComplexOperationConfig
  opEval: ComplexOperationEvaluation
  guides: ComplexNumbersGuideConfig
  transform: ViewTransform
  width: number
  height: number
  angleUnit: AngleUnit
  palette: ThemePalette
}): ComplexNumbers2DOverlay {
  const {
    resolvedNumbers,
    resolvedMap,
    selectedId,
    opConfig,
    opEval,
    guides,
    transform,
    width,
    height,
    angleUnit,
    palette,
  } = params

  const strokes: StrokeSegmentInstance[] = []
  const fillTriangles: FillTriangleVertex[] = []
  const markers: CircleMarkerInstance[] = []
  const labels: TextCallout[] = []

  const isDarkBg = palette.background[0] < 0.35
  const contrastRing: RGBA = isDarkBg ? [0.06, 0.08, 0.12, 0.94] : [0.99, 0.99, 1, 0.96]
  const subtleInk: RGBA = isDarkBg ? [0.75, 0.82, 0.92, 0.34] : [0.18, 0.24, 0.34, 0.28]
  const guideStroke: RGBA = isDarkBg ? [0.58, 0.68, 0.82, 0.55] : [0.22, 0.32, 0.45, 0.52]
  const accentResult: RGBA = [0.94, 0.35, 0.16, 0.95]

  const originSc = worldToScreen(0, 0, transform)

  // 0. Unit circle & clean Re / Im axis markers
  if (guides.showUnitCircle) {
    pushWorldCircle2D(strokes, 0, 0, 1, transform, subtleInk, 0.9, 6, 84)
    const unitPts: Array<{ re: number; im: number; text: string }> = [
      { re: 1, im: 0, text: "1" },
      { re: 0, im: 1, text: "i" },
    ]
    for (const u of unitPts) {
      const sc = worldToScreen(u.re, u.im, transform)
      if (sc.x >= 10 && sc.x <= width - 10 && sc.y >= 10 && sc.y <= height - 10) {
        markers.push({
          cx: sc.x,
          cy: sc.y,
          radius: 2.8,
          fill: guideStroke,
          stroke: contrastRing,
          strokeWidth: 1,
        })
      }
    }
  }
  // Axis orientation callouts near edge (Re / Im)
  if (originSc.y >= 16 && originSc.y <= height - 16) {
    labels.push({
      text: "Re",
      x: width - 10,
      y: Math.max(18, Math.min(height - 18, originSc.y - 8)),
      alignX: "right",
      alignY: "bottom",
      color: palette.labelText,
      bg: palette.labelBg,
      fontSizePx: 11,
    })
  }
  if (originSc.x >= 16 && originSc.x <= width - 16) {
    labels.push({
      text: "Im",
      x: Math.max(18, Math.min(width - 18, originSc.x + 8)),
      y: 12,
      alignX: "left",
      alignY: "top",
      color: palette.labelText,
      bg: palette.labelBg,
      fontSizePx: 11,
    })
  }

  // 1. Selected object Cartesian & Polar geometric measurement guides
  const selectedEntry = selectedId ? resolvedMap.get(selectedId) ?? null : null
  if (selectedEntry && selectedEntry.object.visible && selectedEntry.value && cIsFinite(selectedEntry.value)) {
    const z = selectedEntry.value
    const selCol = hexToRgba(selectedEntry.object.color, 0.72)
    const ptSc = worldToScreen(z.re, z.im, transform)

    if (guides.showCartesianGuides) {
      const reAx = worldToScreen(z.re, 0, transform)
      const imAx = worldToScreen(0, z.im, transform)
      strokes.push(
        { x1: ptSc.x, y1: ptSc.y, x2: reAx.x, y2: reAx.y, halfWidth: 0.9, color: selCol, dashPeriod: 5 },
        { x1: ptSc.x, y1: ptSc.y, x2: imAx.x, y2: imAx.y, halfWidth: 0.9, color: selCol, dashPeriod: 5 },
      )
    }

    if (guides.showPolarGuides) {
      const { r, thetaRad, theta } = complexToPolar(z, angleUnit)
      if (r > 1e-6) {
        pushWorldCircle2D(strokes, 0, 0, r, transform, hexToRgba(selectedEntry.object.color, 0.25), 0.75, 5, 72)
        const arcR = Math.min(r * 0.42, Math.max(0.28, r * 0.35))
        pushWorldArc2D(
          strokes,
          fillTriangles,
          arcR,
          0,
          thetaRad,
          transform,
          hexToRgba(selectedEntry.object.color, 0.85),
          hexToRgba(selectedEntry.object.color, 0.12),
          true,
          1.1,
        )
        const midAngle = thetaRad * 0.5
        const midArcSc = worldToScreen(
          arcR * 1.25 * Math.cos(midAngle),
          arcR * 1.25 * Math.sin(midAngle),
          transform,
        )
        if (guides.showLabels && midArcSc.x >= 0 && midArcSc.x <= width && midArcSc.y >= 0 && midArcSc.y <= height) {
          const angStr = angleUnit === "deg" ? `${theta.toFixed(1)}°` : `${thetaRad.toFixed(2)} rad`
          labels.push({
            text: `θ = ${angStr}`,
            x: midArcSc.x,
            y: midArcSc.y,
            alignX: "center",
            alignY: "middle",
            color: palette.labelText,
            bg: palette.labelBg,
            fontSizePx: 10,
          })
        }
      }
    }
  }

  // 2. Geometric visualization of active operation
  const aEntry = resolvedMap.get(opConfig.operandAId) ?? null
  const bEntry = resolvedMap.get(opConfig.operandBId) ?? null
  const aVal = aEntry?.value ?? null
  const bVal = bEntry?.value ?? null
  const resVal = opEval.valid ? opEval.value : null

  if (guides.showOperationGeometry && resVal && cIsFinite(resVal) && aVal && cIsFinite(aVal)) {
    const aCol = hexToRgba(aEntry!.object.color, 0.86)
    const bCol = bEntry ? hexToRgba(bEntry.object.color, 0.86) : ([0.06, 0.65, 0.72, 0.86] as RGBA)
    const aSc = worldToScreen(aVal.re, aVal.im, transform)
    const resSc = worldToScreen(resVal.re, resVal.im, transform)

    if (opConfig.mode === "builder") {
      switch (opConfig.op) {
        case "add": {
          if (bVal && cIsFinite(bVal)) {
            const bSc = worldToScreen(bVal.re, bVal.im, transform)
            // Parallelogram legs: z1 -> z1+z2 (color of z2), z2 -> z1+z2 (dashed)
            strokes.push(
              { x1: aSc.x, y1: aSc.y, x2: resSc.x, y2: resSc.y, halfWidth: 1.4, color: bCol },
              { x1: bSc.x, y1: bSc.y, x2: resSc.x, y2: resSc.y, halfWidth: 0.95, color: hexToRgba(aEntry!.object.color, 0.48), dashPeriod: 6 },
            )
            pushArrowHead2D(strokes, aSc.x, aSc.y, resSc.x, resSc.y, bCol, 1.4, 8.5)
          }
          break
        }
        case "sub": {
          if (bVal && cIsFinite(bVal)) {
            const negBSc = worldToScreen(-bVal.re, -bVal.im, transform)
            const bSc = worldToScreen(bVal.re, bVal.im, transform)
            // Displacement vector from z2 to z1 (equals z1 - z2)
            strokes.push(
              { x1: bSc.x, y1: bSc.y, x2: aSc.x, y2: aSc.y, halfWidth: 1.45, color: accentResult },
              { x1: originSc.x, y1: originSc.y, x2: negBSc.x, y2: negBSc.y, halfWidth: 0.95, color: hexToRgba(bEntry!.object.color, 0.45), dashPeriod: 5 },
              { x1: negBSc.x, y1: negBSc.y, x2: resSc.x, y2: resSc.y, halfWidth: 0.95, color: hexToRgba(aEntry!.object.color, 0.45), dashPeriod: 5 },
            )
            pushArrowHead2D(strokes, bSc.x, bSc.y, aSc.x, aSc.y, accentResult, 1.45, 9)
          }
          break
        }
        case "mul":
        case "div": {
          if (bVal && cIsFinite(bVal)) {
            const unitSc = worldToScreen(1, 0, transform)
            const bSc = worldToScreen(bVal.re, bVal.im, transform)
            const pA = complexToPolar(aVal, "rad")
            const pB = complexToPolar(bVal, "rad")
            const pR = complexToPolar(resVal, "rad")
            if (opConfig.op === "mul") {
              // Similarity triangle: (0, 1, z1) ~ (0, z2, z1*z2)
              strokes.push(
                { x1: unitSc.x, y1: unitSc.y, x2: aSc.x, y2: aSc.y, halfWidth: 0.9, color: hexToRgba(aEntry!.object.color, 0.5), dashPeriod: 5 },
                { x1: bSc.x, y1: bSc.y, x2: resSc.x, y2: resSc.y, halfWidth: 1.0, color: hexToRgba("#f97316", 0.55), dashPeriod: 5 },
              )
            } else {
              // Division triangle: (0, z2, z1) ~ (0, 1, z1/z2)
              strokes.push(
                { x1: bSc.x, y1: bSc.y, x2: aSc.x, y2: aSc.y, halfWidth: 0.9, color: hexToRgba(bEntry!.object.color, 0.5), dashPeriod: 5 },
                { x1: unitSc.x, y1: unitSc.y, x2: resSc.x, y2: resSc.y, halfWidth: 1.0, color: hexToRgba("#f97316", 0.55), dashPeriod: 5 },
              )
            }
            const arcRad = Math.max(0.25, Math.min(pA.r, pR.r) * 0.52)
            const endTheta = opConfig.op === "mul" ? pA.thetaRad + pB.thetaRad : pA.thetaRad - pB.thetaRad
            pushWorldArc2D(
              strokes,
              fillTriangles,
              arcRad,
              pA.thetaRad,
              endTheta,
              transform,
              accentResult,
              [0.94, 0.35, 0.16, 0.12],
              true,
              1.15,
            )
            pushWorldCircle2D(strokes, 0, 0, pR.r, transform, [0.94, 0.35, 0.16, 0.22], 0.75, 4, 64)
          }
          break
        }
        case "conj": {
          // Reflection across Real axis
          const midSc = worldToScreen(aVal.re, 0, transform)
          strokes.push({
            x1: aSc.x,
            y1: aSc.y,
            x2: resSc.x,
            y2: resSc.y,
            halfWidth: 1.2,
            color: accentResult,
            dashPeriod: 5,
          })
          markers.push({
            cx: midSc.x,
            cy: midSc.y,
            radius: 3.4,
            fill: accentResult,
            stroke: contrastRing,
            strokeWidth: 1.2,
            shape: 4,
          })
          break
        }
        case "reciprocal": {
          // Unit circle inversion ray & conjugate intermediate
          const conjSc = worldToScreen(aVal.re, -aVal.im, transform)
          strokes.push(
            { x1: originSc.x, y1: originSc.y, x2: conjSc.x, y2: conjSc.y, halfWidth: 0.9, color: hexToRgba(aEntry!.object.color, 0.45), dashPeriod: 5 },
            { x1: aSc.x, y1: aSc.y, x2: conjSc.x, y2: conjSc.y, halfWidth: 0.85, color: guideStroke, dashPeriod: 4 },
          )
          break
        }
        case "abs":
        case "arg": {
          const pA = complexToPolar(aVal, angleUnit)
          if (pA.r > 1e-6) {
            if (opConfig.op === "abs") {
              pushWorldCircle2D(strokes, 0, 0, pA.r, transform, [0.94, 0.35, 0.16, 0.4], 1.1, 4, 72)
              // Show |z| transferred onto +Re axis as resVal = (|z|, 0)
              pushWorldArc2D(
                strokes,
                fillTriangles,
                pA.r,
                pA.thetaRad,
                0,
                transform,
                accentResult,
                null,
                true,
                1.2,
              )
            } else {
              const arcR = Math.max(0.3, pA.r * 0.6)
              pushWorldArc2D(
                strokes,
                fillTriangles,
                arcR,
                0,
                pA.thetaRad,
                transform,
                accentResult,
                [0.94, 0.35, 0.16, 0.18],
                true,
                1.35,
              )
            }
          }
          break
        }
        case "pow":
        case "nthRoot":
        case "sqrt": {
          const pA = complexToPolar(aVal, "rad")
          const pR = complexToPolar(resVal, "rad")
          if (pA.r > 1e-6 && pR.r > 1e-6) {
            pushWorldCircle2D(strokes, 0, 0, pR.r, transform, [0.94, 0.35, 0.16, 0.32], 0.9, 5, 72)
            // Intermediate integer powers chain (z -> z^2 -> ... -> z^n)
            if (opEval.intermediatePowers.length > 1) {
              let prev = worldToScreen(1, 0, transform)
              for (const pw of opEval.intermediatePowers) {
                const sc = worldToScreen(pw.re, pw.im, transform)
                strokes.push({
                  x1: prev.x,
                  y1: prev.y,
                  x2: sc.x,
                  y2: sc.y,
                  halfWidth: 0.95,
                  color: [0.94, 0.35, 0.16, 0.45],
                  dashPeriod: 4,
                })
                markers.push({
                  cx: sc.x,
                  cy: sc.y,
                  radius: 3.1,
                  fill: [0.94, 0.35, 0.16, 0.8],
                  stroke: contrastRing,
                  strokeWidth: 1,
                })
                prev = sc
              }
            }
            // Angle transformation arc
            let endAng = pR.thetaRad
            if (
              opConfig.op === "pow" &&
              Math.abs(opConfig.exponent.im) < 1e-12
            ) {
              endAng = opConfig.exponent.re * pA.thetaRad
            } else if (opConfig.op === "nthRoot" && opConfig.rootDegree >= 1) {
              endAng = (pA.thetaRad + 2 * Math.PI * opConfig.branchK) / Math.round(opConfig.rootDegree)
            } else if (opConfig.op === "sqrt") {
              endAng = (pA.thetaRad + 2 * Math.PI * opConfig.branchK) * 0.5
            }
            const arcR = Math.max(0.24, Math.min(pA.r, pR.r) * 0.45)
            pushWorldArc2D(
              strokes,
              fillTriangles,
              arcR,
              pA.thetaRad,
              endAng,
              transform,
              accentResult,
              [0.94, 0.35, 0.16, 0.1],
              true,
              1.1,
            )
          }
          break
        }
        default:
          break
      }
    }

    // All n roots polygon & spokes (for nthRoot / sqrt / 1/n powers)
    if (guides.showAllRoots && opEval.allRoots.length > 0) {
      const roots = opEval.allRoots
      const rMag = cAbs(roots[0])
      if (rMag > 1e-6) {
        pushWorldCircle2D(strokes, 0, 0, rMag, transform, [0.55, 0.36, 0.96, 0.38], 1.0, 5, 84)
      }
      const rootStrokeCol: RGBA = [0.55, 0.36, 0.96, 0.72]
      for (let k = 0; k < roots.length; k++) {
        const rk = roots[k]
        const nextRk = roots[(k + 1) % roots.length]
        const rkSc = worldToScreen(rk.re, rk.im, transform)
        const nextSc = worldToScreen(nextRk.re, nextRk.im, transform)
        // Spoke from origin
        strokes.push({
          x1: originSc.x,
          y1: originSc.y,
          x2: rkSc.x,
          y2: rkSc.y,
          halfWidth: 1.05,
          color: rootStrokeCol,
        })
        // Regular n-gon edge
        if (roots.length >= 3) {
          strokes.push({
            x1: rkSc.x,
            y1: rkSc.y,
            x2: nextSc.x,
            y2: nextSc.y,
            halfWidth: 0.95,
            color: [0.55, 0.36, 0.96, 0.42],
            dashPeriod: 5,
          })
        }
        const activeK =
          ((Math.round(opConfig.branchK) % roots.length) + roots.length) %
          roots.length
        const isBranch = k === activeK
        markers.push({
          cx: rkSc.x,
          cy: rkSc.y,
          radius: isBranch ? 6.4 : 4.5,
          fill: isBranch ? accentResult : [0.55, 0.36, 0.96, 1],
          stroke: contrastRing,
          strokeWidth: isBranch ? 2 : 1.5,
          shape: isBranch ? 1 : 0,
        })
        if (guides.showLabels) {
          const pos = clampLabelAnchor(rkSc.x, rkSc.y, width, height)
          labels.push({
            text: `w${k}`,
            x: pos.x,
            y: pos.y,
            alignX: pos.alignX,
            alignY: pos.alignY,
            color: palette.labelText,
            bg: palette.labelBg,
            fontSizePx: 10.5,
          })
        }
      }
    }

    // Active Operation Result Vector & Diamond Marker
    strokes.push({
      x1: originSc.x,
      y1: originSc.y,
      x2: resSc.x,
      y2: resSc.y,
      halfWidth: 1.75,
      color: accentResult,
    })
    pushArrowHead2D(strokes, originSc.x, originSc.y, resSc.x, resSc.y, accentResult, 1.75, 10)
    markers.push({
      cx: resSc.x,
      cy: resSc.y,
      radius: 6.2,
      fill: accentResult,
      stroke: contrastRing,
      strokeWidth: 2,
      shape: 1,
    })
    if (guides.showLabels) {
      const pos = clampLabelAnchor(resSc.x, resSc.y, width, height)
      const valLabel =
        opEval.realScalar !== null
          ? `${opEval.labelText} = ${formatRealFixed(opEval.realScalar, 3)}`
          : `${opEval.labelText} = ${formatComplexRect(resVal, 2)}`
      labels.push({
        text: valLabel,
        x: pos.x,
        y: pos.y,
        alignX: pos.alignX,
        alignY: pos.alignY,
        color: contrastRing[0] < 0.5 ? [0.99, 0.99, 1, 1] : [0.06, 0.08, 0.12, 1],
        bg: isDarkBg ? [0.16, 0.09, 0.07, 0.9] : [1, 0.95, 0.92, 0.94],
        fontSizePx: 11,
      })
    }
  }

  // 3. Draw every visible ComplexNumberObject (vectors + points + labels)
  for (const entry of resolvedNumbers) {
    const obj = entry.object
    if (!obj.visible || !entry.value || !cIsFinite(entry.value)) continue
    const col = hexToRgba(obj.color, 1)
    const ptSc = worldToScreen(entry.value.re, entry.value.im, transform)
    const isSelected = obj.id === selectedId

    if (obj.showVector) {
      strokes.push({
        x1: originSc.x,
        y1: originSc.y,
        x2: ptSc.x,
        y2: ptSc.y,
        halfWidth: isSelected ? 2.1 : 1.55,
        color: col,
        dashPeriod: obj.linked ? undefined : undefined,
      })
      pushArrowHead2D(
        strokes,
        originSc.x,
        originSc.y,
        ptSc.x,
        ptSc.y,
        col,
        isSelected ? 2.1 : 1.55,
        9.5,
      )
    }

    if (isSelected) {
      markers.push({
        cx: ptSc.x,
        cy: ptSc.y,
        radius: 9.5,
        fill: [col[0], col[1], col[2], 0.18],
        stroke: col,
        strokeWidth: 1.4,
      })
    }

    markers.push({
      cx: ptSc.x,
      cy: ptSc.y,
      radius: isSelected ? 6.4 : 5.4,
      fill: col,
      stroke: contrastRing,
      strokeWidth: isSelected ? 2.2 : 1.8,
      shape: obj.linked ? 1 : 0,
    })

    if (guides.showLabels && ptSc.x >= -24 && ptSc.x <= width + 24 && ptSc.y >= -24 && ptSc.y <= height + 24) {
      const pos = clampLabelAnchor(ptSc.x, ptSc.y, width, height)
      const valText =
        entry.realScalar !== null
          ? `${obj.label} = ${formatRealFixed(entry.realScalar, 3)}`
          : `${obj.label} = ${formatComplexRect(entry.value, 2)}`
      labels.push({
        text: valText,
        x: pos.x,
        y: pos.y,
        alignX: pos.alignX,
        alignY: pos.alignY,
        color: palette.labelText,
        bg: palette.labelBg,
        fontSizePx: 11,
      })
    }
  }

  return { strokes, fillTriangles, markers, labels }
}

// ============================================================================
// 3D Base-Plane Complex Numbers Projection (z = zBase)
// ============================================================================

export interface ComplexNumbers3DBaseOverlay {
  lineSegments: Array<{ a: Vec3; b: Vec3; color: RGBA }>
  accentSegments: Array<{ a: Vec3; b: Vec3; color: RGBA }>
  markers: Array<{
    world: Vec3
    radius: number
    fill: RGBA
    stroke: RGBA
    strokeWidth: number
    shape?: 0 | 1 | 2 | 3 | 4 | 5
  }>
  labels: Array<{
    world: Vec3
    text: string
    color: RGBA
    bg: RGBA
    fontSizePx?: number
  }>
}

export function buildComplexNumbers3DBaseGeometry(params: {
  resolvedNumbers: ResolvedComplexNumber[]
  resolvedMap: Map<string, ResolvedComplexNumber>
  selectedId: string | null
  opConfig: ComplexOperationConfig
  opEval: ComplexOperationEvaluation
  guides: ComplexNumbersGuideConfig
  bounds: Bounds3D
  zBase: number
  palette: ThemePalette
}): ComplexNumbers3DBaseOverlay {
  const {
    resolvedNumbers,
    resolvedMap,
    selectedId,
    opConfig,
    opEval,
    guides,
    bounds,
    zBase,
    palette,
  } = params

  const lineSegments: Array<{ a: Vec3; b: Vec3; color: RGBA }> = []
  const accentSegments: Array<{ a: Vec3; b: Vec3; color: RGBA }> = []
  const markers: ComplexNumbers3DBaseOverlay["markers"] = []
  const labels: ComplexNumbers3DBaseOverlay["labels"] = []

  const spanXY = Math.max(1, bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin)
  const liftZ = Math.max(0.015, (bounds.zMax - bounds.zMin) * 0.012)
  const isDarkBg = palette.background[0] < 0.35
  const contrastRing: RGBA = isDarkBg ? [0.06, 0.08, 0.12, 0.94] : [0.99, 0.99, 1, 0.96]
  const accentResult: RGBA = [0.94, 0.35, 0.16, 0.96]

  const pushClippedSeg = (
    target: Array<{ a: Vec3; b: Vec3; color: RGBA }>,
    p0: Vec3,
    p1: Vec3,
    color: RGBA,
  ) => {
    const seg = clipSegmentToBounds3D(p0, p1, bounds)
    if (seg) target.push({ a: seg[0], b: seg[1], color })
  }

  const pushArrow3DXY = (
    target: Array<{ a: Vec3; b: Vec3; color: RGBA }>,
    from: Complex,
    to: Complex,
    color: RGBA,
  ) => {
    const a: Vec3 = { x: from.re, y: from.im, z: zBase }
    const b: Vec3 = { x: to.re, y: to.im, z: zBase }
    pushClippedSeg(target, a, b, color)
    const dx = to.re - from.re
    const dy = to.im - from.im
    const len = Math.hypot(dx, dy)
    if (len < 1e-4) return
    const ux = dx / len
    const uy = dy / len
    const headLen = Math.min(len * 0.25, spanXY * 0.032)
    const wing = headLen * 0.44
    const bx = to.re - ux * headLen
    const by = to.im - uy * headLen
    const px = -uy
    const py = ux
    pushClippedSeg(target, b, { x: bx + px * wing, y: by + py * wing, z: zBase }, color)
    pushClippedSeg(target, b, { x: bx - px * wing, y: by - py * wing, z: zBase }, color)
  }

  const pushCircle3DXY = (
    target: Array<{ a: Vec3; b: Vec3; color: RGBA }>,
    radius: number,
    color: RGBA,
    steps = 56,
  ) => {
    if (!Number.isFinite(radius) || radius <= 1e-6) return
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * Math.PI * 2
      const a1 = ((i + 1) / steps) * Math.PI * 2
      pushClippedSeg(
        target,
        { x: radius * Math.cos(a0), y: radius * Math.sin(a0), z: zBase },
        { x: radius * Math.cos(a1), y: radius * Math.sin(a1), z: zBase },
        color,
      )
    }
  }

  const pushArc3DXY = (
    target: Array<{ a: Vec3; b: Vec3; color: RGBA }>,
    radius: number,
    startAng: number,
    endAng: number,
    color: RGBA,
  ) => {
    const sweep = endAng - startAng
    if (!Number.isFinite(radius) || radius <= 1e-6 || Math.abs(sweep) < 1e-4) return
    const steps = Math.max(10, Math.min(48, Math.ceil((Math.abs(sweep) / (Math.PI * 2)) * 48)))
    let prev: Vec3 = {
      x: radius * Math.cos(startAng),
      y: radius * Math.sin(startAng),
      z: zBase,
    }
    for (let i = 1; i <= steps; i++) {
      const ang = startAng + (sweep * i) / steps
      const cur: Vec3 = { x: radius * Math.cos(ang), y: radius * Math.sin(ang), z: zBase }
      pushClippedSeg(target, prev, cur, color)
      prev = cur
    }
  }

  const inXY = (z: Complex) =>
    z.re >= bounds.xMin &&
    z.re <= bounds.xMax &&
    z.im >= bounds.yMin &&
    z.im <= bounds.yMax

  if (guides.showUnitCircle) {
    pushCircle3DXY(
      lineSegments,
      1,
      isDarkBg ? [0.65, 0.74, 0.88, 0.28] : [0.22, 0.3, 0.44, 0.24],
      64,
    )
  }

  // Selected number Cartesian / Polar guides on base plane
  const sel = selectedId ? resolvedMap.get(selectedId) ?? null : null
  if (sel && sel.object.visible && sel.value && cIsFinite(sel.value)) {
    const z = sel.value
    const selCol = hexToRgba(sel.object.color, 0.55)
    if (guides.showCartesianGuides) {
      pushClippedSeg(
        lineSegments,
        { x: z.re, y: z.im, z: zBase },
        { x: z.re, y: 0, z: zBase },
        selCol,
      )
      pushClippedSeg(
        lineSegments,
        { x: z.re, y: z.im, z: zBase },
        { x: 0, y: z.im, z: zBase },
        selCol,
      )
    }
    if (guides.showPolarGuides) {
      const p = complexToPolar(z, "rad")
      if (p.r > 1e-6) {
        pushArc3DXY(lineSegments, p.r * 0.36, 0, p.thetaRad, selCol)
      }
    }
  }

  // Operation constructions on zBase
  const aEntry = resolvedMap.get(opConfig.operandAId) ?? null
  const bEntry = resolvedMap.get(opConfig.operandBId) ?? null
  const aVal = aEntry?.value ?? null
  const bVal = bEntry?.value ?? null
  const resVal = opEval.valid ? opEval.value : null

  if (guides.showOperationGeometry && resVal && cIsFinite(resVal)) {
    if (opConfig.mode === "builder" && aVal && cIsFinite(aVal)) {
      if (opConfig.op === "add" && bVal && cIsFinite(bVal)) {
        pushArrow3DXY(lineSegments, aVal, resVal, hexToRgba(bEntry!.object.color, 0.72))
        pushClippedSeg(
          lineSegments,
          { x: bVal.re, y: bVal.im, z: zBase },
          { x: resVal.re, y: resVal.im, z: zBase },
          hexToRgba(aEntry!.object.color, 0.45),
        )
      } else if (opConfig.op === "sub" && bVal && cIsFinite(bVal)) {
        pushArrow3DXY(accentSegments, bVal, aVal, accentResult)
      } else if ((opConfig.op === "mul" || opConfig.op === "div") && bVal && cIsFinite(bVal)) {
        const pA = complexToPolar(aVal, "rad")
        const pB = complexToPolar(bVal, "rad")
        const pR = complexToPolar(resVal, "rad")
        const endTheta =
          opConfig.op === "mul" ? pA.thetaRad + pB.thetaRad : pA.thetaRad - pB.thetaRad
        pushArc3DXY(
          accentSegments,
          Math.max(0.25, Math.min(pA.r, pR.r) * 0.5),
          pA.thetaRad,
          endTheta,
          accentResult,
        )
      } else if (opConfig.op === "conj") {
        pushClippedSeg(
          accentSegments,
          { x: aVal.re, y: aVal.im, z: zBase },
          { x: resVal.re, y: resVal.im, z: zBase },
          accentResult,
        )
      }
    }

    if (guides.showAllRoots && opEval.allRoots.length > 0) {
      const roots = opEval.allRoots
      const rMag = cAbs(roots[0])
      if (rMag > 1e-6) pushCircle3DXY(lineSegments, rMag, [0.55, 0.36, 0.96, 0.42], 56)
      for (let k = 0; k < roots.length; k++) {
        const rk = roots[k]
        const nextRk = roots[(k + 1) % roots.length]
        pushClippedSeg(
          lineSegments,
          { x: 0, y: 0, z: zBase },
          { x: rk.re, y: rk.im, z: zBase },
          [0.55, 0.36, 0.96, 0.65],
        )
        if (roots.length >= 3) {
          pushClippedSeg(
            lineSegments,
            { x: rk.re, y: rk.im, z: zBase },
            { x: nextRk.re, y: nextRk.im, z: zBase },
            [0.55, 0.36, 0.96, 0.38],
          )
        }
        if (inXY(rk)) {
          const activeK =
            ((Math.round(opConfig.branchK) % roots.length) + roots.length) %
            roots.length
          markers.push({
            world: { x: rk.re, y: rk.im, z: zBase },
            radius: k === activeK ? 6.2 : 4.4,
            fill: k === activeK ? accentResult : [0.55, 0.36, 0.96, 1],
            stroke: contrastRing,
            strokeWidth: 1.6,
            shape: k === activeK ? 1 : 0,
          })
        }
      }
    }

    pushArrow3DXY(accentSegments, { re: 0, im: 0 }, resVal, accentResult)
    if (inXY(resVal)) {
      markers.push({
        world: { x: resVal.re, y: resVal.im, z: zBase },
        radius: 6.4,
        fill: accentResult,
        stroke: contrastRing,
        strokeWidth: 2,
        shape: 1,
      })
      if (guides.showLabels) {
        const valText =
          opEval.realScalar !== null
            ? `${opEval.labelText} = ${formatRealFixed(opEval.realScalar, 3)}`
            : `${opEval.labelText} = ${formatComplexRect(resVal, 2)}`
        labels.push({
          world: { x: resVal.re, y: resVal.im, z: zBase + liftZ },
          text: valText,
          color: palette.labelText,
          bg: palette.labelBg,
          fontSizePx: 10.5,
        })
      }
    }
  }

  // Visible complex number vectors & base-plane markers
  for (const entry of resolvedNumbers) {
    const obj = entry.object
    if (!obj.visible || !entry.value || !cIsFinite(entry.value)) continue
    const col = hexToRgba(obj.color, 1)
    if (obj.showVector) {
      pushArrow3DXY(accentSegments, { re: 0, im: 0 }, entry.value, col)
    }
    if (inXY(entry.value)) {
      markers.push({
        world: { x: entry.value.re, y: entry.value.im, z: zBase },
        radius: obj.id === selectedId ? 6.8 : 5.6,
        fill: col,
        stroke: contrastRing,
        strokeWidth: obj.id === selectedId ? 2.2 : 1.8,
        shape: obj.linked ? 1 : 0,
      })
      if (guides.showLabels) {
        labels.push({
          world: { x: entry.value.re, y: entry.value.im, z: zBase + liftZ },
          text: `${obj.label} = ${formatComplexRect(entry.value, 2)}`,
          color: palette.labelText,
          bg: palette.labelBg,
          fontSizePx: 10.5,
        })
      }
    }
  }

  return { lineSegments, accentSegments, markers, labels }
}
