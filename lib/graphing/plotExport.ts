import {
  computeAxisTicks,
  niceGridUnit,
  worldToScreen,
} from "lib/graphing/mathEngine";
import type {
  HeatmapGpuData,
  PlotSceneData,
  RGBA,
} from "lib/graphing/types";

export type PlotExportFormat = "svg" | "png" | "jpg" | "webp";

export const PLOT_EXPORT_FORMATS: Array<{
  format: PlotExportFormat;
  label: string;
  extension: string;
}> = [
  { format: "svg", label: "SVG (.svg)", extension: "svg" },
  { format: "png", label: "PNG (.png)", extension: "png" },
  { format: "jpg", label: "JPG (.jpg)", extension: "jpg" },
  { format: "webp", label: "WebP (.webp)", extension: "webp" },
];

export function rgbaToCss(c: RGBA): string {
  const r = Math.round(Math.max(0, Math.min(1, c[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, c[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, c[2])) * 255);
  const a = Math.max(0, Math.min(1, c[3]));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

export function rgbaToOpaqueCss(c: RGBA): string {
  const r = Math.round(Math.max(0, Math.min(1, c[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, c[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, c[2])) * 255);
  return `rgb(${r}, ${g}, ${b})`;
}

export function formatMimeType(format: "png" | "jpg" | "webp"): string {
  if (format === "jpg") return "image/jpeg";
  if (format === "webp") return "image/webp";
  return "image/png";
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: "png" | "jpg" | "webp",
): Promise<Blob> {
  const mime = formatMimeType(format);
  const quality = format === "png" ? undefined : 0.94;
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error(`Unable to encode ${format.toUpperCase()} image`));
        }
      },
      mime,
      quality,
    );
  });
}

/**
 * Synchronously render and copy the WebGPU/WebGL2 backing canvas onto a 2D
 * staging canvas in the same JS turn before the compositor clears swapchain frames.
 */
export async function captureCanvasRasterBlob(
  sourceCanvas: HTMLCanvasElement,
  renderNow: () => void,
  format: "png" | "jpg" | "webp",
  backgroundColor = "#ffffff",
): Promise<Blob> {
  renderNow();

  const w = Math.max(1, sourceCanvas.width);
  const h = Math.max(1, sourceCanvas.height);
  const staging = document.createElement("canvas");
  staging.width = w;
  staging.height = h;
  const ctx = staging.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable for image export");
  }
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  return canvasToBlob(staging, format);
}

/**
 * Capture a synchronous PNG data URL of a rendered WebGPU/WebGL2 canvas
 * for embedding raster-only views (3D shaded relief / complex domain shaders) inside SVG.
 */
export function captureCanvasPngDataUrl(
  sourceCanvas: HTMLCanvasElement,
  renderNow: () => void,
  backgroundColor = "#ffffff",
): string | null {
  renderNow();

  const w = Math.max(1, sourceCanvas.width);
  const h = Math.max(1, sourceCanvas.height);
  const staging = document.createElement("canvas");
  staging.width = w;
  staging.height = h;
  const ctx = staging.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  return staging.toDataURL("image/png");
}

/**
 * Rasterize standalone SVG markup at 2x resolution into PNG, JPG, or WebP.
 */
export async function rasterizeSvgToBlob(
  svgMarkup: string,
  width: number,
  height: number,
  format: "png" | "jpg" | "webp",
  backgroundColor = "#ffffff",
  scale = 2,
): Promise<Blob> {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const svgBlob = new Blob([svgMarkup], {
    type: "image/svg+xml;charset=utf-8",
  });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error("Failed to rasterize SVG markup into an image"));
      image.src = url;
    });

    const outCanvas = document.createElement("canvas");
    outCanvas.width = Math.max(1, Math.round(safeW * scale));
    outCanvas.height = Math.max(1, Math.round(safeH * scale));
    const ctx = outCanvas.getContext("2d");
    if (!ctx) {
      throw new Error("2D canvas context unavailable for SVG rasterization");
    }
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    ctx.drawImage(img, 0, 0, outCanvas.width, outCanvas.height);

    return await canvasToBlob(outCanvas, format);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function heatmapToPngDataUrl(heatmap: HeatmapGpuData): string | null {
  if (heatmap.width <= 0 || heatmap.height <= 0) return null;
  const c = document.createElement("canvas");
  c.width = heatmap.width;
  c.height = heatmap.height;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const imgData = ctx.createImageData(heatmap.width, heatmap.height);
  imgData.data.set(heatmap.data.subarray(0, heatmap.width * heatmap.height * 4));
  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL("image/png");
}

function markerShapeSvg(
  shape: number,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke: string,
  strokeW: number,
): string {
  const x = cx.toFixed(2);
  const y = cy.toFixed(2);
  const rad = Math.max(0.8, r).toFixed(2);
  const sw = Math.max(0, strokeW).toFixed(2);

  if (shape === 1) {
    const d = `M${cx.toFixed(2)},${(cy - r).toFixed(2)}L${(cx + r).toFixed(2)},${cy.toFixed(2)}L${cx.toFixed(2)},${(cy + r).toFixed(2)}L${(cx - r).toFixed(2)},${cy.toFixed(2)}Z`;
    return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
  }
  if (shape === 2) {
    const d = `M${cx.toFixed(2)},${(cy - r).toFixed(2)}L${(cx + r * 0.92).toFixed(2)},${(cy + r * 0.8).toFixed(2)}L${(cx - r * 0.92).toFixed(2)},${(cy + r * 0.8).toFixed(2)}Z`;
    return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
  }
  if (shape === 3) {
    const d = `M${cx.toFixed(2)},${(cy + r).toFixed(2)}L${(cx + r * 0.92).toFixed(2)},${(cy - r * 0.8).toFixed(2)}L${(cx - r * 0.92).toFixed(2)},${(cy - r * 0.8).toFixed(2)}Z`;
    return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
  }
  if (shape === 4) {
    return `<rect x="${(cx - r * 0.85).toFixed(2)}" y="${(cy - r * 0.85).toFixed(2)}" width="${(r * 1.7).toFixed(2)}" height="${(r * 1.7).toFixed(2)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
  }
  if (shape === 5) {
    const arm = r * 0.85;
    const d = `M${(cx - arm).toFixed(2)},${(cy - arm).toFixed(2)}L${(cx + arm).toFixed(2)},${(cy + arm).toFixed(2)}M${(cx + arm).toFixed(2)},${(cy - arm).toFixed(2)}L${(cx - arm).toFixed(2)},${(cy + arm).toFixed(2)}`;
    return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${Math.max(1.5, strokeW).toFixed(2)}" stroke-linecap="round" />`;
  }
  return `<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
}

/**
 * Serialize a 2D PlotSceneData into a standalone SVG string.
 * Produces pure vector graphics for Cartesian/Polar 2D scenes, or wraps
 * the rendered canvas image when a complex-domain shader is active.
 */
export function serializePlotSceneToSvg(
  scene: PlotSceneData,
  width: number,
  height: number,
  fallbackRasterDataUrl?: string | null,
): string {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const bgCss = rgbaToOpaqueCss(scene.theme.background);

  if (scene.complexDomain && fallbackRasterDataUrl) {
    return [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${bgCss}" />`,
      `<image href="${fallbackRasterDataUrl}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" />`,
      `</svg>`,
    ].join("\n");
  }

  const parts: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    `<defs>`,
    `<clipPath id="gpu-export-clip"><rect x="0" y="0" width="${w}" height="${h}" /></clipPath>`,
    `<pattern id="gpu-export-neg-hatch" patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(45)">`,
    `<rect width="8" height="8" fill="${rgbaToCss(scene.theme.negativeFill)}" />`,
    `<line x1="0" y1="0" x2="0" y2="8" stroke="rgba(220, 38, 38, 0.52)" stroke-width="1.5" />`,
    `</pattern>`,
    `</defs>`,
    `<rect x="0" y="0" width="${w}" height="${h}" fill="${bgCss}" />`,
  ];

  // Heatmap underlay if present
  if (scene.heatmap) {
    const hmUrl = heatmapToPngDataUrl(scene.heatmap);
    if (hmUrl) {
      parts.push(
        `<image href="${hmUrl}" x="0" y="0" width="${w}" height="${h}" opacity="${scene.heatmap.opacity.toFixed(3)}" preserveAspectRatio="none" />`,
      );
    }
  }

  // Vector grid & axes matching the GPU shader layout
  const minorCss = rgbaToCss(scene.theme.minorGrid);
  const majorCss = rgbaToCss(scene.theme.majorGrid);
  const axisCss = rgbaToCss(scene.theme.axis);
  const borderCss = rgbaToCss(scene.theme.borderLine);
  const { transform } = scene;

  parts.push(`<g clip-path="url(#gpu-export-clip)">`);
  if (scene.coordSystem === "polar") {
    const origin = worldToScreen(0, 0, transform);
    const majorR = niceGridUnit(
      68 / Math.sqrt(transform.scaleX * transform.scaleY),
    );
    const minorR = majorR / 5;
    const maxScreenRadius = Math.hypot(
      Math.max(origin.x, w - origin.x),
      Math.max(origin.y, h - origin.y),
    );
    const maxWorldR =
      maxScreenRadius /
      Math.max(1e-6, Math.min(transform.scaleX, transform.scaleY));

    const circleCount = Math.min(450, Math.ceil(maxWorldR / minorR));
    for (let k = 1; k <= circleCount; k++) {
      const r = k * minorR;
      const isMajorRing = k % 5 === 0;
      parts.push(
        `<ellipse cx="${origin.x.toFixed(2)}" cy="${origin.y.toFixed(2)}" rx="${(r * transform.scaleX).toFixed(2)}" ry="${(r * transform.scaleY).toFixed(2)}" fill="none" stroke="${isMajorRing ? majorCss : minorCss}" stroke-width="${isMajorRing ? "1.1" : "1"}" />`,
      );
    }
    const rayLen = maxScreenRadius + 40;
    for (let i = 0; i < 24; i++) {
      const th = (i * Math.PI) / 12;
      const isMajorSpoke = i % 2 === 0;
      const x2 = origin.x + Math.cos(th) * rayLen;
      const y2 = origin.y - Math.sin(th) * rayLen;
      parts.push(
        `<line x1="${origin.x.toFixed(2)}" y1="${origin.y.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${isMajorSpoke ? majorCss : minorCss}" stroke-width="${isMajorSpoke ? "1.1" : "0.9"}" />`,
      );
    }
    parts.push(
      `<line x1="0" y1="${origin.y.toFixed(2)}" x2="${w}" y2="${origin.y.toFixed(2)}" stroke="${axisCss}" stroke-width="1.5" />`,
      `<line x1="${origin.x.toFixed(2)}" y1="0" x2="${origin.x.toFixed(2)}" y2="${h}" stroke="${axisCss}" stroke-width="1.5" />`,
    );
  } else {
    const axisInfo = computeAxisTicks(transform, w, h, scene.axisLayout, 68);
    const origin = worldToScreen(0, 0, transform);

    const minorPaths: string[] = [];
    const majorPaths: string[] = [];
    const tickPaths: string[] = [];

    const xMinor = axisInfo.majorX / 5;
    const xMinWorld = -transform.offsetX / transform.scaleX;
    const xMaxWorld = (w - transform.offsetX) / transform.scaleX;
    const kx0 = Math.floor(xMinWorld / xMinor);
    const kx1 = Math.ceil(xMaxWorld / xMinor);
    if (kx1 - kx0 <= 500) {
      for (let k = kx0; k <= kx1; k++) {
        const sx = k * xMinor * transform.scaleX + transform.offsetX;
        if (k % 5 === 0) {
          majorPaths.push(`M${sx.toFixed(2)},0V${h}`);
        } else {
          minorPaths.push(`M${sx.toFixed(2)},0V${h}`);
        }
      }
    }

    const yMinor = axisInfo.majorY / 5;
    const yMinWorld = (transform.offsetY - h) / transform.scaleY;
    const yMaxWorld = transform.offsetY / transform.scaleY;
    const ky0 = Math.floor(yMinWorld / yMinor);
    const ky1 = Math.ceil(yMaxWorld / yMinor);
    if (ky1 - ky0 <= 500) {
      for (let k = ky0; k <= ky1; k++) {
        const sy = transform.offsetY - k * yMinor * transform.scaleY;
        if (k % 5 === 0) {
          majorPaths.push(`M0,${sy.toFixed(2)}H${w}`);
        } else {
          minorPaths.push(`M0,${sy.toFixed(2)}H${w}`);
        }
      }
    }

    for (const tk of axisInfo.ticks) {
      tickPaths.push(
        `M${tk.tickX1.toFixed(2)},${tk.tickY1.toFixed(2)}L${tk.tickX2.toFixed(2)},${tk.tickY2.toFixed(2)}`,
      );
    }

    if (minorPaths.length > 0) {
      parts.push(
        `<path d="${minorPaths.join("")}" fill="none" stroke="${minorCss}" stroke-width="1" />`,
      );
    }
    if (majorPaths.length > 0) {
      parts.push(
        `<path d="${majorPaths.join("")}" fill="none" stroke="${majorCss}" stroke-width="1.15" />`,
      );
    }
    if (scene.axisLayout === "cross") {
      if (origin.y >= -2 && origin.y <= h + 2) {
        parts.push(
          `<line x1="0" y1="${origin.y.toFixed(2)}" x2="${w}" y2="${origin.y.toFixed(2)}" stroke="${axisCss}" stroke-width="1.6" />`,
        );
      }
      if (origin.x >= -2 && origin.x <= w + 2) {
        parts.push(
          `<line x1="${origin.x.toFixed(2)}" y1="0" x2="${origin.x.toFixed(2)}" y2="${h}" stroke="${axisCss}" stroke-width="1.6" />`,
        );
      }
    } else {
      parts.push(
        `<rect x="0.75" y="0.75" width="${Math.max(1, w - 1.5).toFixed(2)}" height="${Math.max(1, h - 1.5).toFixed(2)}" fill="none" stroke="${borderCss}" stroke-width="1.5" />`,
      );
    }
    if (tickPaths.length > 0) {
      parts.push(
        `<path d="${tickPaths.join("")}" fill="none" stroke="${rgbaToCss(scene.theme.tickMark)}" stroke-width="1.1" />`,
      );
    }
  }

  // Integral triangles
  if (scene.integralTriangles.length >= 3) {
    const posBatches = new Map<string, string[]>();
    const negParts: string[] = [];
    for (let i = 0; i + 2 < scene.integralTriangles.length; i += 3) {
      const a = scene.integralTriangles[i];
      const b = scene.integralTriangles[i + 1];
      const c = scene.integralTriangles[i + 2];
      if (
        !Number.isFinite(a.x) ||
        !Number.isFinite(a.y) ||
        !Number.isFinite(b.x) ||
        !Number.isFinite(b.y) ||
        !Number.isFinite(c.x) ||
        !Number.isFinite(c.y)
      ) {
        continue;
      }
      const d = `M${a.x.toFixed(2)},${a.y.toFixed(2)}L${b.x.toFixed(2)},${b.y.toFixed(2)}L${c.x.toFixed(2)},${c.y.toFixed(2)}Z`;
      if (a.sign < 0) {
        negParts.push(d);
      } else {
        const fill = rgbaToCss(a.color);
        let arr = posBatches.get(fill);
        if (!arr) {
          arr = [];
          posBatches.set(fill, arr);
        }
        arr.push(d);
      }
    }
    for (const [fill, dList] of posBatches) {
      parts.push(
        `<path d="${dList.join("")}" fill="${fill}" stroke="none" />`,
      );
    }
    if (negParts.length > 0) {
      parts.push(
        `<path d="${negParts.join("")}" fill="url(#gpu-export-neg-hatch)" stroke="none" />`,
      );
    }
  }

  // Strokes grouped by color|width|dashPeriod and chained when contiguous
  if (scene.strokes.length > 0) {
    const grouped = new Map<
      string,
      {
        stroke: string;
        width: number;
        dashPeriod: number;
        parts: string[];
        lastX: number;
        lastY: number;
      }
    >();
    for (const s of scene.strokes) {
      if (
        !Number.isFinite(s.x1) ||
        !Number.isFinite(s.y1) ||
        !Number.isFinite(s.x2) ||
        !Number.isFinite(s.y2)
      ) {
        continue;
      }
      const stroke = rgbaToCss(s.color);
      const widthPx = Math.max(0.5, s.halfWidth * 2);
      const dashPeriod = s.dashPeriod ?? 0;
      const key = `${stroke}|${widthPx.toFixed(2)}|${dashPeriod.toFixed(1)}`;
      let g = grouped.get(key);
      if (!g) {
        g = {
          stroke,
          width: widthPx,
          dashPeriod,
          parts: [],
          lastX: Number.NaN,
          lastY: Number.NaN,
        };
        grouped.set(key, g);
      }
      const connected =
        dashPeriod <= 0 &&
        Math.abs(s.x1 - g.lastX) < 0.25 &&
        Math.abs(s.y1 - g.lastY) < 0.25;
      if (connected) {
        g.parts.push(`L${s.x2.toFixed(2)},${s.y2.toFixed(2)}`);
      } else {
        g.parts.push(
          `M${s.x1.toFixed(2)},${s.y1.toFixed(2)}L${s.x2.toFixed(2)},${s.y2.toFixed(2)}`,
        );
      }
      g.lastX = s.x2;
      g.lastY = s.y2;
    }
    for (const g of grouped.values()) {
      if (g.parts.length === 0) continue;
      const dashAttr =
        g.dashPeriod > 0
          ? ` stroke-dasharray="${(g.dashPeriod * 0.55).toFixed(1)} ${(g.dashPeriod * 0.45).toFixed(1)}"`
          : "";
      parts.push(
        `<path d="${g.parts.join("")}" fill="none" stroke="${g.stroke}" stroke-width="${g.width.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"${dashAttr} />`,
      );
    }
  }
  parts.push(`</g>`);

  // Markers
  for (const m of scene.markers) {
    if (!Number.isFinite(m.cx) || !Number.isFinite(m.cy)) continue;
    parts.push(
      markerShapeSvg(
        m.shape ?? 0,
        m.cx,
        m.cy,
        m.radius,
        rgbaToCss(m.fill),
        rgbaToCss(m.stroke),
        m.strokeWidth,
      ),
    );
  }

  // Labels & callouts
  for (const lb of scene.labels) {
    if (!Number.isFinite(lb.x) || !Number.isFinite(lb.y) || !lb.text) continue;
    const fontSize = lb.fontSizePx ?? 11;
    const padX = 5;
    const padY = 2.5;
    const boxW = lb.text.length * fontSize * 0.6 + padX * 2;
    const boxH = fontSize + padY * 2;
    const bx =
      lb.alignX === "left"
        ? lb.x
        : lb.alignX === "right"
          ? lb.x - boxW
          : lb.x - boxW * 0.5;
    const by =
      lb.alignY === "top"
        ? lb.y
        : lb.alignY === "bottom"
          ? lb.y - boxH
          : lb.y - boxH * 0.5;
    const anchor =
      lb.alignX === "left"
        ? "start"
        : lb.alignX === "right"
          ? "end"
          : "middle";
    const textX =
      lb.alignX === "left"
        ? bx + padX
        : lb.alignX === "right"
          ? bx + boxW - padX
          : bx + boxW * 0.5;
    const textY = by + boxH * 0.5 + fontSize * 0.35;

    if (lb.bg[3] > 0.01) {
      parts.push(
        `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${boxW.toFixed(1)}" height="${boxH.toFixed(1)}" rx="3" fill="${rgbaToCss(lb.bg)}" />`,
      );
    }
    parts.push(
      `<text x="${textX.toFixed(1)}" y="${textY.toFixed(1)}" text-anchor="${anchor}" fill="${rgbaToCss(lb.color)}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${fontSize}">${escapeXml(lb.text)}</text>`,
    );
  }

  parts.push(`</svg>`);
  return parts.join("\n");
}
