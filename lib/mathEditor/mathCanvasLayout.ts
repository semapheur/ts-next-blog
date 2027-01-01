import {
  getNormalizedSelectionRange,
  samePath,
  type MathCursor,
  type MathExprNode,
  type MathSelection,
  type MathSequence,
  type PathSegment,
} from "./mathAst";
import { isGreekLetter, isUppercaseGreekLetter } from "./mathCatalog";

// ============================================================================
// Canvas 2D Math Layout Engine & Renderer
// ============================================================================

export interface MathLayoutBox {
  x: number; // relative to parent origin (or absolute after finalize)
  y: number; // relative to baseline (top = -ascent)
  width: number;
  ascent: number; // distance from baseline up to top
  descent: number; // distance from baseline down to bottom
  fontSize: number;
}

export interface CaretStop {
  cursor: MathCursor;
  x: number; // absolute canvas x
  top: number; // absolute canvas y
  bottom: number; // absolute canvas y
  depth: number;
}

export interface PlaceholderRect {
  cursor: MathCursor;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutResult {
  width: number;
  height: number;
  baselineY: number;
  stops: CaretStop[];
  placeholderRects: PlaceholderRect[];
}

export interface MathRenderTheme {
  text: string;
  operator: string;
  fnName: string;
  placeholderStroke: string;
  placeholderFill: string;
  placeholderActiveStroke: string;
  placeholderActiveFill: string;
  selectionFill: string;
  caret: string;
  slotHighlight: string;
  rule: string;
}

export const DARK_MATH_THEME: MathRenderTheme = {
  text: "#f1f5f9",
  operator: "#cbd5e1",
  fnName: "#93c5fd",
  placeholderStroke: "rgba(148, 163, 184, 0.65)",
  placeholderFill: "rgba(148, 163, 184, 0.08)",
  placeholderActiveStroke: "#818cf8",
  placeholderActiveFill: "rgba(129, 140, 248, 0.22)",
  selectionFill: "rgba(99, 102, 241, 0.36)",
  caret: "#818cf8",
  slotHighlight: "rgba(99, 102, 241, 0.08)",
  rule: "#e2e8f0",
};

export const LIGHT_MATH_THEME: MathRenderTheme = {
  text: "#0f172a",
  operator: "#334155",
  fnName: "#4338ca",
  placeholderStroke: "rgba(71, 85, 105, 0.55)",
  placeholderFill: "rgba(15, 23, 42, 0.04)",
  placeholderActiveStroke: "#4f46e5",
  placeholderActiveFill: "rgba(79, 70, 229, 0.14)",
  selectionFill: "rgba(79, 70, 229, 0.22)",
  caret: "#4f46e5",
  slotHighlight: "rgba(79, 70, 229, 0.06)",
  rule: "#1e293b",
};

const DISPLAY_MAP: Record<string, string> = {
  pi: "π",
  tau: "τ",
  phi: "φ",
  theta: "θ",
  rho: "ρ",
  "-": "−",
  "*": "·",
  Infinity: "∞",
};

function getDisplayAtom(atom: { value: string; kind: string }): {
  text: string;
  italic: boolean;
} {
  const mapped = DISPLAY_MAP[atom.value] ?? atom.value;
  if (mapped === "π" || isUppercaseGreekLetter(mapped)) {
    return { text: mapped, italic: false };
  }
  const italic =
    atom.kind === "letter" ||
    isGreekLetter(mapped) ||
    atom.value === "theta" ||
    atom.value === "phi" ||
    atom.value === "rho";
  return { text: mapped, italic };
}

function fontSpec(size: number, italic: boolean, uprightBold = false): string {
  const style = italic ? "italic " : "";
  const weight = uprightBold ? "500 " : "400 ";
  return `${style}${weight}${size.toFixed(2)}px "Cambria Math", "STIX Two Math", "Times New Roman", Georgia, serif`;
}

function operatorFontSpec(size: number): string {
  return `400 ${size.toFixed(2)}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
}

function fnFontSpec(size: number): string {
  return `500 ${size.toFixed(2)}px "Cambria Math", "STIX Two Math", Georgia, serif`;
}

interface InternalMeasuredNode {
  node: MathExprNode;
  width: number;
  ascent: number;
  descent: number;
  fontSize: number;
  childSeqs?: Record<string, InternalMeasuredSeq>;
}

interface InternalMeasuredSeq {
  seq: MathSequence;
  items: InternalMeasuredNode[];
  offsets: number[];
  width: number;
  ascent: number;
  descent: number;
  fontSize: number;
}

const MIN_FONT_SIZE = 9.5;
const PAD_X = 8;
const PAD_Y = 6;

function measureTextWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
): number {
  ctx.font = font;
  return ctx.measureText(text).width;
}

function measureSeq(
  ctx: CanvasRenderingContext2D,
  seq: MathSequence,
  fontSize: number,
): InternalMeasuredSeq {
  const items: InternalMeasuredNode[] = [];
  const offsets: number[] = [];
  let x = 0;
  let ascent = fontSize * 0.78;
  let descent = fontSize * 0.28;

  for (let i = 0; i < seq.children.length; i++) {
    offsets.push(x);
    const m = measureNode(ctx, seq.children[i], fontSize);
    items.push(m);
    x += m.width;
    if (m.ascent > ascent) ascent = m.ascent;
    if (m.descent > descent) descent = m.descent;
  }

  return {
    seq,
    items,
    offsets,
    width: Math.max(seq.children.length === 0 ? 4 : 0, x),
    ascent,
    descent,
    fontSize,
  };
}

function measureNode(
  ctx: CanvasRenderingContext2D,
  node: MathExprNode,
  fontSize: number,
): InternalMeasuredNode {
  switch (node.type) {
    case "placeholder": {
      const boxW = Math.max(9, fontSize * 0.72);
      const ascent = fontSize * 0.72;
      const descent = fontSize * 0.16;
      return { node, width: boxW + 3, ascent, descent, fontSize };
    }
    case "atom": {
      if (node.kind === "operator" || node.kind === "comma") {
        const display = DISPLAY_MAP[node.value] ?? node.value;
        const w = measureTextWidth(ctx, display, operatorFontSpec(fontSize));
        const pad = node.kind === "comma" ? 1.5 : node.value === "!" ? 1 : fontSize * 0.22;
        return {
          node,
          width: w + pad * 2,
          ascent: fontSize * 0.78,
          descent: fontSize * 0.26,
          fontSize,
        };
      }
      const { text, italic } = getDisplayAtom(node);
      const w = measureTextWidth(ctx, text, fontSpec(fontSize, italic));
      return {
        node,
        width: w + (italic ? 1.2 : 0.4),
        ascent: fontSize * 0.78,
        descent: fontSize * 0.26,
        fontSize,
      };
    }
    case "fraction": {
      const subSize = Math.max(MIN_FONT_SIZE, fontSize * 0.84);
      const num = measureSeq(ctx, node.numerator, subSize);
      const den = measureSeq(ctx, node.denominator, subSize);
      const innerW = Math.max(num.width, den.width, fontSize * 0.85);
      const padH = 5;
      const gap = 2.6;
      const axisOffset = fontSize * 0.28;
      const ascent = axisOffset + gap + num.ascent + num.descent;
      const descent = Math.max(fontSize * 0.25, gap + den.ascent + den.descent - axisOffset);
      return {
        node,
        width: innerW + padH * 2,
        ascent,
        descent,
        fontSize,
        childSeqs: { numerator: num, denominator: den },
      };
    }
    case "superscript": {
      const base = measureSeq(ctx, node.base, fontSize);
      const expSize = Math.max(MIN_FONT_SIZE, fontSize * 0.68);
      const exp = measureSeq(ctx, node.exponent, expSize);
      const raise = base.ascent * 0.62;
      const ascent = Math.max(base.ascent, raise + exp.ascent);
      const descent = base.descent;
      return {
        node,
        width: base.width + exp.width + 1.5,
        ascent,
        descent,
        fontSize,
        childSeqs: { base, exponent: exp },
      };
    }
    case "root": {
      const rad = measureSeq(ctx, node.radicand, fontSize);
      const idxSize = Math.max(MIN_FONT_SIZE - 1, fontSize * 0.58);
      const idx = node.index ? measureSeq(ctx, node.index, idxSize) : null;
      const radicalW = fontSize * 0.62;
      const idxLead = idx ? Math.max(radicalW * 0.4, idx.width + 2) : 0;
      const topGap = 3.2;
      const ascent = Math.max(rad.ascent + topGap, idx ? rad.ascent * 0.65 + idx.ascent : 0);
      const descent = Math.max(rad.descent + 1.2, fontSize * 0.24);
      const childSeqs: Record<string, InternalMeasuredSeq> = { radicand: rad };
      if (idx) childSeqs.index = idx;
      return {
        node,
        width: idxLead + radicalW + rad.width + 4,
        ascent,
        descent,
        fontSize,
        childSeqs,
      };
    }
    case "parens": {
      const inner = measureSeq(ctx, node.inner, fontSize);
      const delimW = node.style === "abs" ? 6 : Math.max(5.5, fontSize * 0.36);
      return {
        node,
        width: inner.width + delimW * 2,
        ascent: inner.ascent + 1.5,
        descent: inner.descent + 1.5,
        fontSize,
        childSeqs: { inner },
      };
    }
    case "functionCall": {
      const nameW = measureTextWidth(ctx, node.name, fnFontSpec(fontSize));
      const commaW = measureTextWidth(ctx, ",", operatorFontSpec(fontSize)) + 4;
      const childSeqs: Record<string, InternalMeasuredSeq> = {};
      let argsW = 0;
      let maxAsc = fontSize * 0.78;
      let maxDesc = fontSize * 0.26;
      node.args.forEach((arg, i) => {
        const m = measureSeq(ctx, arg, fontSize);
        childSeqs[`arg_${i}`] = m;
        argsW += m.width;
        if (i < node.args.length - 1) argsW += commaW;
        if (m.ascent > maxAsc) maxAsc = m.ascent;
        if (m.descent > maxDesc) maxDesc = m.descent;
      });
      const delimW = Math.max(5, fontSize * 0.34);
      return {
        node,
        width: nameW + 1 + delimW + argsW + delimW,
        ascent: maxAsc + 1.2,
        descent: maxDesc + 1.2,
        fontSize,
        childSeqs,
      };
    }
  }
}

export function layoutAndRenderMath(
  ctx: CanvasRenderingContext2D,
  root: MathSequence,
  fontSize: number,
  theme: MathRenderTheme,
  options: {
    focused: boolean;
    caretVisible: boolean;
    cursor: MathCursor;
    selection: MathSelection | null;
    placeholderText?: string;
    minWidth?: number;
    minHeight?: number;
    draw?: boolean;
  },
): LayoutResult {
  const draw = options.draw !== false;
  const measured = measureSeq(ctx, root, fontSize);
  const minW = options.minWidth ?? 120;
  const minH = options.minHeight ?? 30;
  const contentH = measured.ascent + measured.descent + PAD_Y * 2;
  const height = Math.max(minH, Math.ceil(contentH));
  const width = Math.max(minW, Math.ceil(measured.width + PAD_X * 2));
  const extraY = (height - contentH) * 0.5;
  const baselineY = PAD_Y + extraY + measured.ascent;

  const stops: CaretStop[] = [];
  const placeholderRects: PlaceholderRect[] = [];
  const selRange = getNormalizedSelectionRange(options.selection);

  if (draw) {
    ctx.clearRect(0, 0, width, height);
    // Faint placeholder text when root is completely empty
    if (root.children.length === 0 && options.placeholderText && !options.focused) {
      ctx.save();
      ctx.font = operatorFontSpec(fontSize * 0.85);
      ctx.fillStyle = theme.placeholderStroke;
      ctx.textBaseline = "middle";
      ctx.fillText(options.placeholderText, PAD_X, height * 0.5);
      ctx.restore();
    }
  }

  const drawDelimiter = (
    style: "round" | "abs",
    side: "left" | "right",
    dx: number,
    top: number,
    bottom: number,
    w: number,
  ) => {
    if (!draw) return;
    ctx.save();
    ctx.strokeStyle = theme.operator;
    ctx.lineWidth = Math.max(1.15, fontSize * 0.085);
    ctx.lineCap = "round";
    ctx.beginPath();
    if (style === "abs") {
      const cx = dx + w * 0.5;
      ctx.moveTo(cx, top + 1);
      ctx.lineTo(cx, bottom - 1);
    } else {
      const h = bottom - top;
      const curve = Math.min(w * 0.65, h * 0.18 + 2.2);
      if (side === "left") {
        const edge = dx + w * 0.78;
        ctx.moveTo(edge, top + 1);
        ctx.quadraticCurveTo(edge - curve * 1.45, top + h * 0.5, edge, bottom - 1);
      } else {
        const edge = dx + w * 0.22;
        ctx.moveTo(edge, top + 1);
        ctx.quadraticCurveTo(edge + curve * 1.45, top + h * 0.5, edge, bottom - 1);
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  let caretGeom: { x: number; top: number; bottom: number } | null = null;

  const walkSeq = (
    mSeq: InternalMeasuredSeq,
    path: PathSegment[],
    x0: number,
    baseY: number,
  ) => {
    const isActiveSeq = options.focused && samePath(path, options.cursor.path);
    const isPlaceholderOnly =
      mSeq.seq.children.length === 1 && mSeq.seq.children[0].type === "placeholder";

    // Subtle slot tint when editing inside a nested slot
    if (draw && isActiveSeq && path.length > 0 && !isPlaceholderOnly) {
      ctx.save();
      ctx.fillStyle = theme.slotHighlight;
      ctx.beginPath();
      ctx.roundRect(x0 - 2, baseY - mSeq.ascent - 1, mSeq.width + 4, mSeq.ascent + mSeq.descent + 2, 3);
      ctx.fill();
      ctx.restore();
    }

    // Selection highlight inside this sequence
    if (draw && selRange && samePath(path, selRange.path)) {
      const sx = x0 + (mSeq.offsets[selRange.start] ?? mSeq.width);
      const ex =
        selRange.end < mSeq.items.length
          ? x0 + mSeq.offsets[selRange.end]
          : x0 + mSeq.width;
      ctx.save();
      ctx.fillStyle = theme.selectionFill;
      ctx.fillRect(sx, baseY - mSeq.ascent, Math.max(2, ex - sx), mSeq.ascent + mSeq.descent);
      ctx.restore();
    }

    // Caret stops for every offset in sequence
    for (let i = 0; i <= mSeq.items.length; i++) {
      const cx =
        i < mSeq.items.length
          ? x0 + mSeq.offsets[i]
          : x0 + mSeq.width;
      const stopTop = baseY - mSeq.ascent;
      const stopBottom = baseY + mSeq.descent;
      if (!isPlaceholderOnly || i === 0) {
        stops.push({
          cursor: { path, index: i },
          x: cx,
          top: stopTop,
          bottom: stopBottom,
          depth: path.length,
        });
      }
      if (isActiveSeq && i === options.cursor.index && !isPlaceholderOnly) {
        caretGeom = { x: cx, top: stopTop, bottom: stopBottom };
      }
    }

    for (let i = 0; i < mSeq.items.length; i++) {
      const item = mSeq.items[i];
      const ix = x0 + mSeq.offsets[i];
      const node = item.node;

      switch (node.type) {
        case "placeholder": {
          const boxW = Math.max(9, item.fontSize * 0.72);
          const boxX = ix + 1.5;
          const boxY = baseY - item.ascent + 1;
          const boxH = item.ascent + item.descent - 2;
          const isFocusedPlaceholder =
            isActiveSeq && (options.cursor.index === i || isPlaceholderOnly);

          placeholderRects.push({
            cursor: { path, index: i },
            x: boxX,
            y: boxY,
            width: boxW,
            height: boxH,
          });

          if (draw) {
            ctx.save();
            ctx.fillStyle = isFocusedPlaceholder
              ? theme.placeholderActiveFill
              : theme.placeholderFill;
            ctx.strokeStyle = isFocusedPlaceholder
              ? theme.placeholderActiveStroke
              : theme.placeholderStroke;
            ctx.lineWidth = isFocusedPlaceholder ? 1.4 : 1;
            ctx.setLineDash([2.5, 2]);
            ctx.beginPath();
            ctx.roundRect(boxX, boxY, boxW, boxH, 2.5);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          if (isFocusedPlaceholder) {
            caretGeom = { x: boxX + boxW * 0.5, top: boxY + 1.5, bottom: boxY + boxH - 1.5 };
          }
          break;
        }
        case "atom": {
          if (!draw) break;
          ctx.save();
          ctx.textBaseline = "alphabetic";
          if (node.kind === "operator" || node.kind === "comma") {
            const display = DISPLAY_MAP[node.value] ?? node.value;
            const pad = node.kind === "comma" ? 1.5 : node.value === "!" ? 1 : item.fontSize * 0.22;
            ctx.font = operatorFontSpec(item.fontSize);
            ctx.fillStyle = theme.operator;
            ctx.fillText(display, ix + pad, baseY);
          } else {
            const { text, italic } = getDisplayAtom(node);
            ctx.font = fontSpec(item.fontSize, italic);
            ctx.fillStyle = theme.text;
            ctx.fillText(text, ix, baseY);
          }
          ctx.restore();
          break;
        }
        case "fraction": {
          const num = item.childSeqs!.numerator;
          const den = item.childSeqs!.denominator;
          const innerW = Math.max(num.width, den.width, item.fontSize * 0.85);
          const axisOffset = item.fontSize * 0.28;
          const barY = baseY - axisOffset;
          const gap = 2.6;
          const padH = 5;

          const numX = ix + padH + (innerW - num.width) * 0.5;
          const numBaseY = barY - gap - num.descent;
          const denX = ix + padH + (innerW - den.width) * 0.5;
          const denBaseY = barY + gap + den.ascent;

          if (draw) {
            ctx.save();
            ctx.strokeStyle = theme.rule;
            ctx.lineWidth = Math.max(1.1, item.fontSize * 0.08);
            ctx.beginPath();
            ctx.moveTo(ix + 2, barY);
            ctx.lineTo(ix + item.width - 2, barY);
            ctx.stroke();
            ctx.restore();
          }

          walkSeq(num, [...path, { index: i, slot: { kind: "numerator" } }], numX, numBaseY);
          walkSeq(den, [...path, { index: i, slot: { kind: "denominator" } }], denX, denBaseY);
          break;
        }
        case "superscript": {
          const base = item.childSeqs!.base;
          const exp = item.childSeqs!.exponent;
          const raise = base.ascent * 0.62;
          walkSeq(base, [...path, { index: i, slot: { kind: "base" } }], ix, baseY);
          walkSeq(exp, [...path, { index: i, slot: { kind: "exponent" } }], ix + base.width + 0.5, baseY - raise);
          break;
        }
        case "root": {
          const rad = item.childSeqs!.radicand;
          const idx = item.childSeqs!.index ?? null;
          const radicalW = item.fontSize * 0.62;
          const idxLead = idx ? Math.max(radicalW * 0.4, idx.width + 2) : 0;
          const radX = ix + idxLead + radicalW;
          const roofY = baseY - rad.ascent - 2.2;
          const botY = baseY + rad.descent - 0.5;

          if (draw) {
            ctx.save();
            ctx.strokeStyle = theme.rule;
            ctx.lineWidth = Math.max(1.1, item.fontSize * 0.08);
            ctx.lineJoin = "round";
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(ix + idxLead + 0.5, baseY - rad.ascent * 0.25);
            ctx.lineTo(ix + idxLead + radicalW * 0.34, botY);
            ctx.lineTo(radX - 1.5, roofY);
            ctx.lineTo(radX + rad.width + 2.5, roofY);
            ctx.stroke();
            ctx.restore();
          }

          if (idx) {
            walkSeq(
              idx,
              [...path, { index: i, slot: { kind: "index" } }],
              ix + Math.max(0, idxLead - idx.width - 1),
              baseY - rad.ascent * 0.55,
            );
          }
          walkSeq(rad, [...path, { index: i, slot: { kind: "radicand" } }], radX, baseY);
          break;
        }
        case "parens": {
          const inner = item.childSeqs!.inner;
          const delimW = node.style === "abs" ? 6 : Math.max(5.5, item.fontSize * 0.36);
          const top = baseY - item.ascent;
          const bottom = baseY + item.descent;
          drawDelimiter(node.style, "left", ix, top, bottom, delimW);
          walkSeq(inner, [...path, { index: i, slot: { kind: "inner" } }], ix + delimW, baseY);
          drawDelimiter(node.style, "right", ix + delimW + inner.width, top, bottom, delimW);
          break;
        }
        case "functionCall": {
          const fnFont = fnFontSpec(item.fontSize);
          const nameW = measureTextWidth(ctx, node.name, fnFont);
          if (draw) {
            ctx.save();
            ctx.font = fnFont;
            ctx.fillStyle = theme.fnName;
            ctx.textBaseline = "alphabetic";
            ctx.fillText(node.name, ix, baseY);
            ctx.restore();
          }
          const delimW = Math.max(5, item.fontSize * 0.34);
          const top = baseY - item.ascent;
          const bottom = baseY + item.descent;
          const lpX = ix + nameW + 1;
          drawDelimiter("round", "left", lpX, top, bottom, delimW);

          let argX = lpX + delimW;
          const commaRawW = measureTextWidth(ctx, ",", operatorFontSpec(item.fontSize));
          node.args.forEach((_, aIdx) => {
            const argM = item.childSeqs![`arg_${aIdx}`];
            walkSeq(
              argM,
              [...path, { index: i, slot: { kind: "arg", argIndex: aIdx } }],
              argX,
              baseY,
            );
            argX += argM.width;
            if (aIdx < node.args.length - 1) {
              if (draw) {
                ctx.save();
                ctx.font = operatorFontSpec(item.fontSize);
                ctx.fillStyle = theme.operator;
                ctx.textBaseline = "alphabetic";
                ctx.fillText(",", argX + 1, baseY);
                ctx.restore();
              }
              argX += commaRawW + 4;
            }
          });

          drawDelimiter("round", "right", argX, top, bottom, delimW);
          break;
        }
      }
    }
  };

  walkSeq(measured, [], PAD_X, baselineY);

  // Draw blinking caret on top
  if (draw && options.focused && options.caretVisible && caretGeom) {
    const cg = caretGeom as { x: number; top: number; bottom: number };
    ctx.save();
    ctx.strokeStyle = theme.caret;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cg.x, cg.top);
    ctx.lineTo(cg.x, cg.bottom);
    ctx.stroke();
    ctx.restore();
  }

  return { width, height, baselineY, stops, placeholderRects };
}

/** Hit-tests pointer (x, y) in canvas CSS pixels to the nearest valid cursor position. */
export function hitTestMathCursor(
  layout: LayoutResult,
  x: number,
  y: number,
): MathCursor {
  // Prefer clicking directly inside a placeholder box
  for (const pr of layout.placeholderRects) {
    if (x >= pr.x - 3 && x <= pr.x + pr.width + 3 && y >= pr.y - 3 && y <= pr.y + pr.height + 3) {
      return pr.cursor;
    }
  }
  let best: CaretStop | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const stop of layout.stops) {
    const dx = Math.abs(x - stop.x);
    let dy = 0;
    if (y < stop.top) dy = stop.top - y;
    else if (y > stop.bottom) dy = y - stop.bottom;
    // Slight preference for deeper stops when inside their vertical band
    const score = dx + dy * 2.2 - (dy === 0 ? stop.depth * 0.25 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = stop;
    }
  }
  return best ? best.cursor : { path: [], index: 0 };
}
