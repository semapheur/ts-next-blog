import type { TextCallout } from "./types";

export interface GlyphMetric {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  width: number;
  height: number;
  advance: number;
}

export interface GlyphAtlas {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  baseFontSize: number;
  glyphs: Map<string, GlyphMetric>;
}

export interface GlyphQuadInstance {
  x: number;
  y: number;
  w: number;
  h: number;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  color: [number, number, number, number];
}

export interface LabelBoxInstance {
  x: number;
  y: number;
  w: number;
  h: number;
  color: [number, number, number, number];
}

const ATLAS_CHARS =
  " 0123456789.,-+*/=()[]{}:;'\"_<>!?|abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ" +
  "×÷±π∞≈′″∫∬∭∮∑∏∂∇√≤≥≠≡−·–—°½∠‖→←↔∈∉∪∩…" +
  "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻₀₁₂₃₄₅₆₇₈₉" +
  "αβγδεθλμρσφϕΔΣΦΩ";

/**
 * Generates a high-DPI bitmap glyph atlas on an offscreen canvas (never attached
 * to the DOM) so all tick labels and coordinate readouts render cleanly inside
 * the single GPU canvas via instanced textured quads.
 */
export function createGlyphAtlas(): GlyphAtlas {
  const baseFontSize = 36;
  const pad = 6;
  const font = `600 ${baseFontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to create offscreen canvas for glyph atlas");
  }

  const atlasWidth = 1024;
  const atlasHeight = 1024;
  canvas.width = atlasWidth;
  canvas.height = atlasHeight;

  ctx.clearRect(0, 0, atlasWidth, atlasHeight);
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";

  const glyphs = new Map<string, GlyphMetric>();
  const cellH = Math.ceil(baseFontSize * 1.45);

  let cursorX = pad;
  let cursorY = pad;

  for (const ch of ATLAS_CHARS) {
    if (glyphs.has(ch)) continue;
    const measured = ctx.measureText(ch);
    const advance = Math.max(measured.width, baseFontSize * 0.28);
    const glyphW = Math.ceil(advance) + 2;

    if (cursorX + glyphW + pad > atlasWidth) {
      cursorX = pad;
      cursorY += cellH + pad;
    }
    if (cursorY + cellH > atlasHeight) break;

    ctx.fillText(ch, cursorX, cursorY + cellH * 0.5);

    glyphs.set(ch, {
      u0: cursorX / atlasWidth,
      v0: cursorY / atlasHeight,
      u1: (cursorX + glyphW) / atlasWidth,
      v1: (cursorY + cellH) / atlasHeight,
      width: glyphW,
      height: cellH,
      advance,
    });

    cursorX += glyphW + pad;
  }

  return {
    canvas,
    width: atlasWidth,
    height: atlasHeight,
    baseFontSize,
    glyphs,
  };
}

export function layoutLabelsToQuads(
  atlas: GlyphAtlas,
  labels: TextCallout[],
): { boxes: LabelBoxInstance[]; quads: GlyphQuadInstance[] } {
  const boxes: LabelBoxInstance[] = [];
  const quads: GlyphQuadInstance[] = [];

  const fallback = atlas.glyphs.get(" ") ?? atlas.glyphs.values().next().value;

  for (const label of labels) {
    const text = label.text;
    if (!text) continue;

    const fontSize = label.fontSizePx ?? 11.5;
    const scale = fontSize / atlas.baseFontSize;

    let totalW = 0;
    for (const ch of text) {
      const m = atlas.glyphs.get(ch) ?? fallback;
      if (m) totalW += m.advance * scale;
    }
    const lineH = fontSize * 1.25;
    const padX = 4;
    const padY = 2;

    let startX = label.x;
    if (label.alignX === "center") startX = label.x - totalW * 0.5;
    else if (label.alignX === "right") startX = label.x - totalW;

    let startY = label.y;
    if (label.alignY === "middle") startY = label.y - lineH * 0.5;
    else if (label.alignY === "bottom") startY = label.y - lineH;

    if (label.bg[3] > 0.01) {
      boxes.push({
        x: startX - padX,
        y: startY - padY,
        w: totalW + padX * 2,
        h: lineH + padY * 2,
        color: label.bg,
      });
    }

    let cursorX = startX;
    for (const ch of text) {
      const m = atlas.glyphs.get(ch) ?? fallback;
      if (!m) continue;
      const qw = m.width * scale;
      const qh = m.height * scale;
      const qy = startY + (lineH - qh) * 0.5;

      quads.push({
        x: cursorX,
        y: qy,
        w: qw,
        h: qh,
        u0: m.u0,
        v0: m.v0,
        u1: m.u1,
        v1: m.v1,
        color: label.color,
      });
      cursorX += m.advance * scale;
    }
  }

  return { boxes, quads };
}
