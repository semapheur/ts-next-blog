import {
  computeScaledAxisTicks,
  isAnyAxisNonlinear2D,
  mathToDisplay,
} from "lib/graphing/axisScaling";
import {
  createGlyphAtlas,
  layoutLabelsToQuads,
  type GlyphAtlas,
} from "lib/graphing/glyphAtlas";
import {
  GLSL_BG_FS,
  GLSL_BG_VS,
  GLSL_BOX_FS,
  GLSL_BOX_VS,
  GLSL_FILL_FS,
  GLSL_FILL_VS,
  GLSL_MARKER_FS,
  GLSL_MARKER_VS,
  GLSL_STROKE_FS,
  GLSL_STROKE_VS,
  GLSL_TEXT_FS,
  GLSL_TEXT_VS,
  WGSL_BG_GRID,
  WGSL_BOX,
  WGSL_FILL,
  WGSL_MARKER,
  WGSL_STROKE,
  WGSL_TEXT,
} from "lib/graphing/shaders";
import {
  buildComplex3DGlslFragment,
  buildComplex3DWgslShader,
  buildComplexGlslFragment,
  buildComplexWgslShader,
  COMPLEX_GLSL_VS,
  COMPLEX_UNIFORM_BYTES,
  GLSL_COMPLEX_3D_VS,
  packComplex3DUniforms,
  packComplexUniforms,
} from "lib/graphing/complexShaders";
import {
  buildComplexFractal3DGlslFragment,
  buildComplexFractal3DWgslShader,
  buildComplexFractalGlslFragment,
  buildComplexFractalWgslShader,
  COMPLEX_FRACTAL_UNIFORM_BYTES,
  packComplexFractal3DUniforms,
  packComplexFractalUniforms,
} from "lib/graphing/complexFractalShaders";
import type { ComplexFractalShaderPayload } from "lib/graphing/complexTypes";
import {
  buildContourGlslFragment,
  buildContourWgslShader,
  CONTOUR_GLSL_VS,
  CONTOUR_UNIFORM_BYTES,
  packContourUniforms,
} from "lib/graphing/contourShaders";
import { niceGridUnit } from "lib/graphing/mathEngine";
import { buildLut, getRampDef } from "lib/graphing/ramp";
import {
  captureCanvasPngDataUrl,
  captureCanvasRasterBlob,
  downloadBlob,
  rgbaToOpaqueCss,
  serializePlotSceneToSvg,
  type PlotExportFormat,
} from "lib/graphing/plotExport";
import { sortTrianglesBackToFront } from "lib/graphing/plot3dGeometry";
import {
  getCameraBasis,
  getViewProjectionMatrix,
  projectWorldToScreen,
} from "lib/graphing/plot3dMath";
import {
  GLSL_AA_LINE_3D_FS,
  GLSL_AA_LINE_3D_VS,
  GLSL_SURFACE_3D_FS,
  GLSL_SURFACE_3D_VS,
  LINE_STYLE_3D_BYTES,
  pack3dUniforms,
  PLOT3D_UNIFORM_BYTES,
  WGSL_AA_LINE_3D,
  WGSL_SURFACE_3D,
} from "lib/graphing/plot3dShaders";
import type { Plot3DSceneData } from "lib/graphing/plot3dTypes";
import type {
  CircleMarkerInstance,
  GpuBackendKind,
  HeatmapGpuData,
  PlotSceneData,
  TextCallout,
} from "lib/graphing/types";
import { makeProgram, makeShader } from "lib/utils/webgl";

// Minimal WebGPU constants to avoid requiring @webgpu/types
const GPUBufferUsage = {
  VERTEX: 0x0020,
  UNIFORM: 0x0040,
  COPY_DST: 0x0008,
};
const GPUTextureUsage = {
  TEXTURE_BINDING: 0x04,
  COPY_DST: 0x02,
  RENDER_ATTACHMENT: 0x10,
};
const GPUShaderStage = {
  VERTEX: 0x1,
  FRAGMENT: 0x2,
};

interface GpuBackend {
  readonly kind: GpuBackendKind;
  render(
    scene: PlotSceneData,
    cssWidth: number,
    cssHeight: number,
    dpr: number,
  ): void;
  render3D(
    scene: Plot3DSceneData,
    cssWidth: number,
    cssHeight: number,
    dpr: number,
  ): void;
  dispose(): void;
}

function packBgUniforms(
  scene: PlotSceneData,
  cssWidth: number,
  cssHeight: number,
  majorX: number,
  majorY: number,
): Float32Array {
  const buf = new Float32Array(44); // 176 bytes (aligned to 16 bytes)
  buf[0] = cssWidth;
  buf[1] = cssHeight;
  buf[2] = scene.transform.scaleX;
  buf[3] = scene.transform.scaleY;
  buf[4] = scene.transform.offsetX;
  buf[5] = scene.transform.offsetY;
  buf[6] = majorX;
  buf[7] = majorY;
  buf[8] = scene.axisLayout === "border" ? 1 : 0;
  buf[9] = scene.showCrosshair && scene.pointerScreen ? 1 : 0;
  const chPos = scene.snapHit
    ? { x: scene.snapHit.screenX, y: scene.snapHit.screenY }
    : scene.pointerScreen;
  buf[10] = chPos ? chPos.x : -9999;
  buf[11] = chPos ? chPos.y : -9999;
  const nonlinear =
    scene.coordSystem === "cartesian" &&
    isAnyAxisNonlinear2D(scene.transform.axisScaling);
  const zeroColor: [number, number, number, number] = [0, 0, 0, 0];
  buf.set(scene.theme.background, 12);
  buf.set(nonlinear ? zeroColor : scene.theme.minorGrid, 16);
  buf.set(nonlinear ? zeroColor : scene.theme.majorGrid, 20);
  buf.set(nonlinear ? zeroColor : scene.theme.axis, 24);
  buf.set(scene.theme.crosshair, 28);
  buf.set(scene.theme.borderLine, 32);
  buf[36] = scene.heatmap ? 1 : 0;
  buf[37] = scene.coordSystem === "polar" ? 1 : 0;
  buf[38] = scene.angleUnit === "deg" ? 1 : 0;
  const hmBounds = scene.heatmap?.bounds;
  buf[39] = hmBounds ? 1 : 0;
  if (hmBounds) {
    buf[40] = hmBounds.xMin;
    buf[41] = hmBounds.xMax;
    buf[42] = hmBounds.yMin;
    buf[43] = hmBounds.yMax;
  }
  return buf;
}

function packFillVertices(scene: PlotSceneData): Float32Array {
  const count = scene.integralTriangles.length;
  const data = new Float32Array(count * 7);
  for (let i = 0; i < count; i++) {
    const v = scene.integralTriangles[i];
    const off = i * 7;
    data[off] = v.x;
    data[off + 1] = v.y;
    data[off + 2] = v.sign;
    data[off + 3] = v.color[0];
    data[off + 4] = v.color[1];
    data[off + 5] = v.color[2];
    data[off + 6] = v.color[3];
  }
  return data;
}

function packStrokes(scene: PlotSceneData): Float32Array {
  const count = scene.strokes.length;
  const data = new Float32Array(count * 10);
  for (let i = 0; i < count; i++) {
    const s = scene.strokes[i];
    const off = i * 10;
    data[off] = s.x1;
    data[off + 1] = s.y1;
    data[off + 2] = s.x2;
    data[off + 3] = s.y2;
    data[off + 4] = s.halfWidth;
    data[off + 5] = s.dashPeriod ?? 0;
    data[off + 6] = s.color[0];
    data[off + 7] = s.color[1];
    data[off + 8] = s.color[2];
    data[off + 9] = s.color[3];
  }
  return data;
}

function packMarkerList(markers: CircleMarkerInstance[]): Float32Array {
  const count = markers.length;
  const data = new Float32Array(count * 16);
  for (let i = 0; i < count; i++) {
    const m = markers[i];
    const off = i * 16;
    data[off] = m.cx;
    data[off + 1] = m.cy;
    data[off + 2] = m.radius;
    data[off + 3] = m.strokeWidth;
    data[off + 4] = m.fill[0];
    data[off + 5] = m.fill[1];
    data[off + 6] = m.fill[2];
    data[off + 7] = m.fill[3];
    data[off + 8] = m.stroke[0];
    data[off + 9] = m.stroke[1];
    data[off + 10] = m.stroke[2];
    data[off + 11] = m.stroke[3];
    data[off + 12] = m.shape ?? 0;
  }
  return data;
}

function packMarkers(scene: PlotSceneData): Float32Array {
  return packMarkerList(scene.markers);
}

function project3dOverlays(
  scene: Plot3DSceneData,
  viewProj: Float32Array,
  cssWidth: number,
  cssHeight: number,
): { markers: CircleMarkerInstance[]; labels: TextCallout[] } {
  const markers: CircleMarkerInstance[] = [];
  for (let i = 0; i < scene.screenMarkers.length; i++) {
    const m = scene.screenMarkers[i];
    const p = projectWorldToScreen(m.world, viewProj, cssWidth, cssHeight);
    if (!p) continue;
    if (p.x < -32 || p.x > cssWidth + 32 || p.y < -32 || p.y > cssHeight + 32)
      continue;
    markers.push({
      cx: p.x,
      cy: p.y,
      radius: m.radius,
      fill: m.fill,
      stroke: m.stroke,
      strokeWidth: m.strokeWidth,
      shape: m.shape,
    });
  }
  const labels: TextCallout[] = [];
  for (let i = 0; i < scene.screenLabels.length; i++) {
    const lbl = scene.screenLabels[i];
    const p = projectWorldToScreen(lbl.world, viewProj, cssWidth, cssHeight);
    if (!p) continue;
    if (p.x < -60 || p.x > cssWidth + 60 || p.y < -40 || p.y > cssHeight + 40)
      continue;
    labels.push({
      text: lbl.text,
      x: p.x,
      y: p.y,
      alignX: "center",
      alignY: "middle",
      color: lbl.color,
      bg: lbl.bg,
      fontSizePx: lbl.fontSizePx,
    });
  }
  return { markers, labels };
}

function packBoxes(
  boxes: ReturnType<typeof layoutLabelsToQuads>["boxes"],
): Float32Array {
  const data = new Float32Array(boxes.length * 8);
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const off = i * 8;
    data[off] = b.x;
    data[off + 1] = b.y;
    data[off + 2] = b.w;
    data[off + 3] = b.h;
    data[off + 4] = b.color[0];
    data[off + 5] = b.color[1];
    data[off + 6] = b.color[2];
    data[off + 7] = b.color[3];
  }
  return data;
}

function packTextQuads(
  quads: ReturnType<typeof layoutLabelsToQuads>["quads"],
): Float32Array {
  const data = new Float32Array(quads.length * 12);
  for (let i = 0; i < quads.length; i++) {
    const q = quads[i];
    const off = i * 12;
    data[off] = q.x;
    data[off + 1] = q.y;
    data[off + 2] = q.w;
    data[off + 3] = q.h;
    data[off + 4] = q.u0;
    data[off + 5] = q.v0;
    data[off + 6] = q.u1;
    data[off + 7] = q.v1;
    data[off + 8] = q.color[0];
    data[off + 9] = q.color[1];
    data[off + 10] = q.color[2];
    data[off + 11] = q.color[3];
  }
  return data;
}

// ============================================================================
// WebGPU Backend (WGSL)
// ============================================================================

class WebGPUBackend implements GpuBackend {
  readonly kind: GpuBackendKind = "webgpu";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #device: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #context: any;
  #format: string;
  #atlas: GlyphAtlas;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #sampler: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #atlasTexture: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #heatmapTexture: any;
  #heatmapSize = { width: 1, height: 1 };
  #lastHeatmapRef: HeatmapGpuData | null = null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #bgUniformBuffer: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #screenUniformBuffer: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #bgBindGroupLayout: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #bgBindGroup: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #screenBindGroup: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #textBindGroup: any;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #bgPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #fillPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #strokePipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #markerPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #boxPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #textPipeline: any;

  // Cached complex domain-coloring pipeline (reuses device, context, and overlay passes)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complexUniformBuffer: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complexBindGroupLayout: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complexBindGroup: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complexPipeline: any;
  #complexExprKey: string | null = null;

  // Cached per-pixel 2D anti-moiré contour pipelines & 256×1 ramp LUT textures
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #contourBindGroupLayout: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #contourPipelines = new Map<string, any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #contourUniformBufs: any[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #contourBindGroups = new Map<string, any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #rampLutTextures = new Map<string, any>();

  #fillBuf = { buf: null as any, bytes: 0 };
  #strokeBuf = { buf: null as any, bytes: 0 };
  #markerBuf = { buf: null as any, bytes: 0 };
  #boxBuf = { buf: null as any, bytes: 0 };
  #textBuf = { buf: null as any, bytes: 0 };

  // 3D pipelines sharing the same WebGPU device, context, and overlay passes
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #depthTex: any = null;
  #depthSize = { width: 0, height: 0 };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #uniform3dBuffer: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #bindGroup3d: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #surface3dOpaquePipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #surface3dDepthPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #surface3dTranslucentPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #line3dPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #contourLine3dPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #surface3dOverlayTriPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #line3dOverlayPipeline: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #lineStyleBufs: Record<
    | "grid"
    | "base"
    | "axis"
    | "contour"
    | "inspect"
    | "surfOverlayLine"
    | "surfOverlayAccent",
    any
  > = {
    grid: null,
    base: null,
    axis: null,
    contour: null,
    inspect: null,
    surfOverlayLine: null,
    surfOverlayAccent: null,
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #lineStyleBgs: Record<
    | "grid"
    | "base"
    | "axis"
    | "contour"
    | "inspect"
    | "surfOverlayLine"
    | "surfOverlayAccent",
    any
  > = {
    grid: null,
    base: null,
    axis: null,
    contour: null,
    inspect: null,
    surfOverlayLine: null,
    surfOverlayAccent: null,
  };
  #surfOpaqueBuf = { buf: null as any, bytes: 0 };
  #surfTransBuf = { buf: null as any, bytes: 0 };
  #grid3dBuf = { buf: null as any, bytes: 0 };
  #line3dBuf = { buf: null as any, bytes: 0 };
  #axis3dBuf = { buf: null as any, bytes: 0 };
  #contour3dBuf = { buf: null as any, bytes: 0 };
  #inspect3dBuf = { buf: null as any, bytes: 0 };
  #surfOverlayTriBuf = { buf: null as any, bytes: 0 };
  #surfOverlayLineBuf = { buf: null as any, bytes: 0 };
  #surfOverlayAccentBuf = { buf: null as any, bytes: 0 };
  #cachedOpaqueRef: Float32Array | null = null;
  #cachedGridRef: Float32Array | null = null;
  #cachedLineRef: Float32Array | null = null;
  #cachedAxisRef: Float32Array | null = null;
  #cachedContourRef: Float32Array | null = null;
  #cachedInspectRef: Float32Array | null = null;
  #cachedSurfOverlayTriRef: Float32Array | null = null;
  #cachedSurfOverlayLineRef: Float32Array | null = null;
  #cachedSurfOverlayAccentRef: Float32Array | null = null;
  #cachedTransRef: Float32Array | null = null;
  #cachedTransSortKey = "";
  #cachedTransLen = 0;
  // Per-fragment 3D complex domain-coloring pipeline cache
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complex3dUniformBuffer: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complex3dBindGroup: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complex3dPipelineLayout: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complex3dOpaquePipeline: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complex3dTransPipeline: any = null;
  #complex3dExprKey: string | null = null;
  #surf3dVertexBuffers: any = null;

  private constructor(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    device: any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    context: any,
    format: string,
    atlas: GlyphAtlas,
  ) {
    this.#device = device;
    this.#context = context;
    this.#format = format;
    this.#atlas = atlas;
    this.#initResources();
  }

  static async create(
    canvas: HTMLCanvasElement,
    atlas: GlyphAtlas,
  ): Promise<WebGPUBackend> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nav = navigator as Navigator & { gpu?: any };
    if (!nav.gpu) {
      throw new Error("WebGPU not supported");
    }
    // Request adapter & device BEFORE calling canvas.getContext("webgpu") so a
    // failed WebGPU probe never locks the canvas context away from WebGL2.
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) {
      throw new Error("No WebGPU adapter available");
    }
    const device = await adapter.requestDevice();
    if (!device) {
      throw new Error("Unable to acquire WebGPU device");
    }
    const context = canvas.getContext("webgpu");
    if (!context) {
      throw new Error("Unable to acquire WebGPU canvas context");
    }
    const format = nav.gpu.getPreferredCanvasFormat();
    context.configure({
      device,
      format,
      alphaMode: "opaque",
    });
    return new WebGPUBackend(device, context, format, atlas);
  }

  #blendState() {
    return {
      color: {
        srcFactor: "src-alpha",
        dstFactor: "one-minus-src-alpha",
        operation: "add",
      },
      alpha: {
        srcFactor: "one",
        dstFactor: "one-minus-src-alpha",
        operation: "add",
      },
    };
  }

  #initResources() {
    const dev = this.#device;
    this.#sampler = dev.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
    });

    // Upload glyph atlas texture
    this.#atlasTexture = dev.createTexture({
      size: [this.#atlas.width, this.#atlas.height],
      format: "rgba8unorm",
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
    dev.queue.copyExternalImageToTexture(
      { source: this.#atlas.canvas },
      { texture: this.#atlasTexture },
      [this.#atlas.width, this.#atlas.height],
    );

    // Dummy 1x1 heatmap texture
    this.#heatmapTexture = dev.createTexture({
      size: [1, 1],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    dev.queue.writeTexture(
      { texture: this.#heatmapTexture },
      new Uint8Array([0, 0, 0, 0]),
      { bytesPerRow: 4 },
      [1, 1],
    );

    this.#bgUniformBuffer = dev.createBuffer({
      size: 176,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.#screenUniformBuffer = dev.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.#complexUniformBuffer = dev.createBuffer({
      size: Math.max(COMPLEX_UNIFORM_BYTES, COMPLEX_FRACTAL_UNIFORM_BYTES),
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.#complexBindGroupLayout = dev.createBindGroupLayout({
      label: "complex-domain-bgl",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
      ],
    });
    this.#complexBindGroup = dev.createBindGroup({
      label: "complex-domain-bg",
      layout: this.#complexBindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: this.#complexUniformBuffer } },
      ],
    });

    this.#contourBindGroupLayout = dev.createBindGroupLayout({
      label: "contour-2d-bgl",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.FRAGMENT,
          sampler: { type: "filtering" },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.FRAGMENT,
          texture: { sampleType: "float" },
        },
      ],
    });

    const blend = this.#blendState();

    // Background + grid + axes + heatmap pipeline
    const bgMod = dev.createShaderModule({ code: WGSL_BG_GRID });
    this.#bgPipeline = dev.createRenderPipeline({
      layout: "auto",
      vertex: { module: bgMod, entryPoint: "vs_main" },
      fragment: {
        module: bgMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format }],
      },
      primitive: { topology: "triangle-list" },
    });
    this.#bgBindGroupLayout = this.#bgPipeline.getBindGroupLayout(0);
    this.#rebuildBgBindGroup();

    // Shared explicit layout for pipelines that bind only ScreenUniforms at @group(0) @binding(0)
    const screenBindGroupLayout = dev.createBindGroupLayout({
      label: "screen-uniforms-bgl",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
      ],
    });
    const screenPipelineLayout = dev.createPipelineLayout({
      label: "screen-uniforms-layout",
      bindGroupLayouts: [screenBindGroupLayout],
    });
    this.#screenBindGroup = dev.createBindGroup({
      label: "screen-uniforms-bg",
      layout: screenBindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: this.#screenUniformBuffer } },
      ],
    });

    // Integral fill pipeline
    const fillMod = dev.createShaderModule({ code: WGSL_FILL });
    this.#fillPipeline = dev.createRenderPipeline({
      label: "integral-fill-pipeline",
      layout: screenPipelineLayout,
      vertex: {
        module: fillMod,
        entryPoint: "vs_main",
        buffers: [
          {
            arrayStride: 28,
            stepMode: "vertex",
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x2" },
              { shaderLocation: 1, offset: 8, format: "float32" },
              { shaderLocation: 2, offset: 12, format: "float32x4" },
            ],
          },
        ],
      },
      fragment: {
        module: fillMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, blend }],
      },
      primitive: { topology: "triangle-list" },
    });

    // Instanced SDF stroke pipeline
    const strokeMod = dev.createShaderModule({ code: WGSL_STROKE });
    this.#strokePipeline = dev.createRenderPipeline({
      label: "stroke-pipeline",
      layout: screenPipelineLayout,
      vertex: {
        module: strokeMod,
        entryPoint: "vs_main",
        buffers: [
          {
            arrayStride: 40,
            stepMode: "instance",
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x2" },
              { shaderLocation: 1, offset: 8, format: "float32x2" },
              { shaderLocation: 2, offset: 16, format: "float32" },
              { shaderLocation: 3, offset: 20, format: "float32" },
              { shaderLocation: 4, offset: 24, format: "float32x4" },
            ],
          },
        ],
      },
      fragment: {
        module: strokeMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, blend }],
      },
      primitive: { topology: "triangle-list" },
    });

    // Instanced SDF circle markers pipeline
    const markerMod = dev.createShaderModule({ code: WGSL_MARKER });
    this.#markerPipeline = dev.createRenderPipeline({
      label: "marker-pipeline",
      layout: screenPipelineLayout,
      vertex: {
        module: markerMod,
        entryPoint: "vs_main",
        buffers: [
          {
            arrayStride: 64,
            stepMode: "instance",
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x2" },
              { shaderLocation: 1, offset: 8, format: "float32" },
              { shaderLocation: 2, offset: 12, format: "float32" },
              { shaderLocation: 3, offset: 16, format: "float32x4" },
              { shaderLocation: 4, offset: 32, format: "float32x4" },
              { shaderLocation: 5, offset: 48, format: "float32" },
            ],
          },
        ],
      },
      fragment: {
        module: markerMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, blend }],
      },
      primitive: { topology: "triangle-list" },
    });

    // Instanced label box backing pipeline
    const boxMod = dev.createShaderModule({ code: WGSL_BOX });
    this.#boxPipeline = dev.createRenderPipeline({
      label: "label-box-pipeline",
      layout: screenPipelineLayout,
      vertex: {
        module: boxMod,
        entryPoint: "vs_main",
        buffers: [
          {
            arrayStride: 32,
            stepMode: "instance",
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x4" },
              { shaderLocation: 1, offset: 16, format: "float32x4" },
            ],
          },
        ],
      },
      fragment: {
        module: boxMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, blend }],
      },
      primitive: { topology: "triangle-list" },
    });

    // Instanced glyph atlas text pipeline
    const textMod = dev.createShaderModule({ code: WGSL_TEXT });
    this.#textPipeline = dev.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: textMod,
        entryPoint: "vs_main",
        buffers: [
          {
            arrayStride: 48,
            stepMode: "instance",
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x4" },
              { shaderLocation: 1, offset: 16, format: "float32x4" },
              { shaderLocation: 2, offset: 32, format: "float32x4" },
            ],
          },
        ],
      },
      fragment: {
        module: textMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, blend }],
      },
      primitive: { topology: "triangle-list" },
    });
    this.#textBindGroup = dev.createBindGroup({
      layout: this.#textPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.#screenUniformBuffer } },
        { binding: 1, resource: this.#sampler },
        { binding: 2, resource: this.#atlasTexture.createView() },
      ],
    });

    // 3D surface and line pipelines (depth24plus, double-sided math surfaces)
    this.#uniform3dBuffer = dev.createBuffer({
      size: PLOT3D_UNIFORM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const bgl3d = dev.createBindGroupLayout({
      label: "plot3d-bgl",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
      ],
    });
    const layout3d = dev.createPipelineLayout({
      label: "plot3d-layout",
      bindGroupLayouts: [bgl3d],
    });
    this.#bindGroup3d = dev.createBindGroup({
      label: "plot3d-bg",
      layout: bgl3d,
      entries: [{ binding: 0, resource: { buffer: this.#uniform3dBuffer } }],
    });

    const surf3dMod = dev.createShaderModule({ code: WGSL_SURFACE_3D });
    const surf3dVertexBuffers = [
      {
        arrayStride: 52, // 13 floats: pos(3) + normal(3) + color(4) + bary(3)
        stepMode: "vertex",
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" },
          { shaderLocation: 1, offset: 12, format: "float32x3" },
          { shaderLocation: 2, offset: 24, format: "float32x4" },
          { shaderLocation: 3, offset: 40, format: "float32x3" },
        ],
      },
    ];
    this.#surf3dVertexBuffers = surf3dVertexBuffers;
    this.#complex3dUniformBuffer = dev.createBuffer({
      size: Math.max(COMPLEX_UNIFORM_BYTES, COMPLEX_FRACTAL_UNIFORM_BYTES),
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const complex3dBgl = dev.createBindGroupLayout({
      label: "plot3d-complex-bgl",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
      ],
    });
    this.#complex3dPipelineLayout = dev.createPipelineLayout({
      label: "plot3d-complex-layout",
      bindGroupLayouts: [complex3dBgl],
    });
    this.#complex3dBindGroup = dev.createBindGroup({
      label: "plot3d-complex-bg",
      layout: complex3dBgl,
      entries: [
        { binding: 0, resource: { buffer: this.#uniform3dBuffer } },
        { binding: 1, resource: { buffer: this.#complex3dUniformBuffer } },
      ],
    });
    this.#surface3dOpaquePipeline = dev.createRenderPipeline({
      label: "plot3d-surface-opaque",
      layout: layout3d,
      vertex: {
        module: surf3dMod,
        entryPoint: "vs_main",
        buffers: surf3dVertexBuffers,
      },
      fragment: {
        module: surf3dMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: true,
        depthCompare: "less-equal",
        depthBias: 1,
        depthBiasSlopeScale: 1.0,
      },
    });
    this.#surface3dDepthPipeline = dev.createRenderPipeline({
      label: "plot3d-surface-depth-prepass",
      layout: layout3d,
      vertex: {
        module: surf3dMod,
        entryPoint: "vs_main",
        buffers: surf3dVertexBuffers,
      },
      fragment: {
        module: surf3dMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, writeMask: 0 }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: true,
        depthCompare: "less-equal",
        depthBias: 1,
        depthBiasSlopeScale: 1.0,
      },
    });
    this.#surface3dTranslucentPipeline = dev.createRenderPipeline({
      label: "plot3d-surface-translucent",
      layout: layout3d,
      vertex: {
        module: surf3dMod,
        entryPoint: "vs_main",
        buffers: surf3dVertexBuffers,
      },
      fragment: {
        module: surf3dMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, blend }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: false,
        depthCompare: "less-equal",
      },
    });

    this.#surface3dOverlayTriPipeline = dev.createRenderPipeline({
      label: "plot3d-surface-overlay-tri",
      layout: layout3d,
      vertex: {
        module: surf3dMod,
        entryPoint: "vs_main",
        buffers: surf3dVertexBuffers,
      },
      fragment: {
        module: surf3dMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, blend }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: false,
        depthCompare: "always",
      },
    });

    const lineStyleBgl = dev.createBindGroupLayout({
      label: "plot3d-line-style-bgl",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
      ],
    });
    const lineLayout3d = dev.createPipelineLayout({
      label: "plot3d-aa-line-layout",
      bindGroupLayouts: [bgl3d, lineStyleBgl],
    });
    for (const key of [
      "grid",
      "base",
      "axis",
      "contour",
      "inspect",
      "surfOverlayLine",
      "surfOverlayAccent",
    ] as const) {
      const buf = dev.createBuffer({
        size: LINE_STYLE_3D_BYTES,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      this.#lineStyleBufs[key] = buf;
      this.#lineStyleBgs[key] = dev.createBindGroup({
        label: `plot3d-line-style-${key}`,
        layout: lineStyleBgl,
        entries: [{ binding: 0, resource: { buffer: buf } }],
      });
    }

    const line3dMod = dev.createShaderModule({ code: WGSL_AA_LINE_3D });
    const aaLineBuffers = [
      {
        arrayStride: 56, // 14 floats per segment instance: p0(3) + c0(4) + p1(3) + c1(4)
        stepMode: "instance",
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" },
          { shaderLocation: 1, offset: 12, format: "float32x4" },
          { shaderLocation: 2, offset: 28, format: "float32x3" },
          { shaderLocation: 3, offset: 40, format: "float32x4" },
        ],
      },
    ];
    this.#line3dPipeline = dev.createRenderPipeline({
      label: "plot3d-aa-line",
      layout: lineLayout3d,
      vertex: {
        module: line3dMod,
        entryPoint: "vs_main",
        buffers: aaLineBuffers,
      },
      fragment: {
        module: line3dMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, blend }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: false,
        depthCompare: "less-equal",
      },
    });
    this.#contourLine3dPipeline = this.#line3dPipeline;
    this.#line3dOverlayPipeline = dev.createRenderPipeline({
      label: "plot3d-aa-line-overlay",
      layout: lineLayout3d,
      vertex: {
        module: line3dMod,
        entryPoint: "vs_main",
        buffers: aaLineBuffers,
      },
      fragment: {
        module: line3dMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format, blend }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: false,
        depthCompare: "always",
      },
    });
  }

  #rebuildBgBindGroup() {
    this.#bgBindGroup = this.#device.createBindGroup({
      layout: this.#bgBindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: this.#bgUniformBuffer } },
        { binding: 1, resource: this.#sampler },
        { binding: 2, resource: this.#heatmapTexture.createView() },
      ],
    });
  }

  #uploadBuffer(slot: { buf: any; bytes: number }, data: Float32Array) {
    if (data.byteLength === 0) return;
    if (!slot.buf || data.byteLength > slot.bytes) {
      slot.buf?.destroy();
      const nextBytes = Math.max(
        256,
        2 ** Math.ceil(Math.log2(data.byteLength)),
      );
      slot.buf = this.#device.createBuffer({
        size: nextBytes,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
      slot.bytes = nextBytes;
    }
    this.#device.queue.writeBuffer(slot.buf, 0, data);
  }

  #syncHeatmap(heatmap: HeatmapGpuData | null) {
    if (!heatmap || heatmap === this.#lastHeatmapRef) return;
    this.#lastHeatmapRef = heatmap;
    if (
      heatmap.width !== this.#heatmapSize.width ||
      heatmap.height !== this.#heatmapSize.height
    ) {
      this.#heatmapTexture?.destroy();
      this.#heatmapTexture = this.#device.createTexture({
        size: [heatmap.width, heatmap.height],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      this.#heatmapSize = { width: heatmap.width, height: heatmap.height };
      this.#rebuildBgBindGroup();
    }
    this.#device.queue.writeTexture(
      { texture: this.#heatmapTexture },
      heatmap.data,
      { bytesPerRow: heatmap.width * 4 },
      [heatmap.width, heatmap.height],
    );
  }

  #getRampTexture(rampId: string, reverse: boolean) {
    const key = `${rampId}:${reverse ? "r" : "n"}`;
    let tex = this.#rampLutTextures.get(key);
    if (!tex) {
      const lut = buildLut(getRampDef(rampId), reverse, 256);
      tex = this.#device.createTexture({
        size: [256, 1],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      this.#device.queue.writeTexture(
        { texture: tex },
        lut,
        { bytesPerRow: 256 * 4 },
        [256, 1],
      );
      this.#rampLutTextures.set(key, tex);
    }
    return { key, tex };
  }

  #getContourPipeline(exprKey: string, wgslExpr: string) {
    let pipeline = this.#contourPipelines.get(exprKey);
    if (pipeline) return pipeline;
    if (this.#contourPipelines.size >= 16) {
      const firstKey = this.#contourPipelines.keys().next().value;
      if (firstKey !== undefined) this.#contourPipelines.delete(firstKey);
    }
    try {
      const dev = this.#device;
      const code = buildContourWgslShader(wgslExpr);
      const mod = dev.createShaderModule({ code });
      const layout = dev.createPipelineLayout({
        label: "contour-2d-layout",
        bindGroupLayouts: [this.#contourBindGroupLayout],
      });
      pipeline = dev.createRenderPipeline({
        label: "contour-2d-pipeline",
        layout,
        vertex: { module: mod, entryPoint: "vs_main" },
        fragment: {
          module: mod,
          entryPoint: "fs_main",
          targets: [{ format: this.#format, blend: this.#blendState() }],
        },
        primitive: { topology: "triangle-list" },
      });
      this.#contourPipelines.set(exprKey, pipeline);
      return pipeline;
    } catch (err) {
      console.error("Failed to compile WGSL contour shader:", err);
      return null;
    }
  }

  #getContourSlot(slotIdx: number, rampId: string, reverse: boolean) {
    const dev = this.#device;
    while (this.#contourUniformBufs.length <= slotIdx) {
      this.#contourUniformBufs.push(
        dev.createBuffer({
          size: CONTOUR_UNIFORM_BYTES,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        }),
      );
    }
    const uniformBuf = this.#contourUniformBufs[slotIdx];
    const { key: rampKey, tex: rampTex } = this.#getRampTexture(
      rampId,
      reverse,
    );
    const bgKey = `${slotIdx}:${rampKey}`;
    let bindGroup = this.#contourBindGroups.get(bgKey);
    if (!bindGroup) {
      bindGroup = dev.createBindGroup({
        label: "contour-2d-bg",
        layout: this.#contourBindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: uniformBuf } },
          { binding: 1, resource: this.#sampler },
          { binding: 2, resource: rampTex.createView() },
        ],
      });
      this.#contourBindGroups.set(bgKey, bindGroup);
    }
    return { uniformBuf, bindGroup };
  }

  render(scene: PlotSceneData, cssWidth: number, cssHeight: number) {
    const dev = this.#device;
    const complexDomain = scene.complexDomain ?? null;
    if (!complexDomain) {
      this.#syncHeatmap(scene.heatmap);
    }

    const isPolar = scene.coordSystem === "polar";
    const polarMajor = niceGridUnit(
      68 / Math.sqrt(scene.transform.scaleX * scene.transform.scaleY),
    );
    const majorX = isPolar
      ? polarMajor
      : niceGridUnit(68 / scene.transform.scaleX);
    const majorY = isPolar
      ? polarMajor
      : niceGridUnit(68 / scene.transform.scaleY);

    if (complexDomain) {
      if (
        this.#complexExprKey !== complexDomain.exprKey ||
        !this.#complexPipeline
      ) {
        try {
          const code = complexDomain.fractal
            ? buildComplexFractalWgslShader(complexDomain.fractal)
            : buildComplexWgslShader(complexDomain.wgslExpr);
          const mod = dev.createShaderModule({ code });
          const layout = dev.createPipelineLayout({
            label: "complex-domain-layout",
            bindGroupLayouts: [this.#complexBindGroupLayout],
          });
          this.#complexPipeline = dev.createRenderPipeline({
            label: "complex-domain-pipeline",
            layout,
            vertex: { module: mod, entryPoint: "vs_main" },
            fragment: {
              module: mod,
              entryPoint: "fs_main",
              targets: [{ format: this.#format }],
            },
            primitive: { topology: "triangle-list" },
          });
          this.#complexExprKey = complexDomain.exprKey;
        } catch (err) {
          console.error("Failed to compile WGSL complex shader:", err);
        }
      }
      dev.queue.writeBuffer(
        this.#complexUniformBuffer,
        0,
        complexDomain.fractal
          ? packComplexFractalUniforms(
              scene,
              cssWidth,
              cssHeight,
              majorX,
              majorY,
              complexDomain.fractal,
              complexDomain.config,
            )
          : packComplexUniforms(
              scene,
              cssWidth,
              cssHeight,
              majorX,
              majorY,
              complexDomain.config,
              complexDomain.knownNonHolomorphic,
            ),
      );
    } else {
      dev.queue.writeBuffer(
        this.#bgUniformBuffer,
        0,
        packBgUniforms(scene, cssWidth, cssHeight, majorX, majorY),
      );
    }
    dev.queue.writeBuffer(
      this.#screenUniformBuffer,
      0,
      new Float32Array([cssWidth, cssHeight, 0, 0]),
    );

    const fillData = packFillVertices(scene);
    const strokeData = packStrokes(scene);
    const markerData = packMarkers(scene);
    const { boxes, quads } = layoutLabelsToQuads(this.#atlas, scene.labels);
    const boxData = packBoxes(boxes);
    const textData = packTextQuads(quads);

    this.#uploadBuffer(this.#fillBuf, fillData);
    this.#uploadBuffer(this.#strokeBuf, strokeData);
    this.#uploadBuffer(this.#markerBuf, markerData);
    this.#uploadBuffer(this.#boxBuf, boxData);
    this.#uploadBuffer(this.#textBuf, textData);

    const curTex = this.#context.getCurrentTexture();
    const dpr = Math.max(1, curTex.width / Math.max(1, cssWidth));
    const contourDraws: Array<{ pipeline: any; bindGroup: any }> = [];
    if (
      !complexDomain &&
      scene.contourLayers &&
      scene.contourLayers.length > 0
    ) {
      for (let i = 0; i < scene.contourLayers.length; i++) {
        const layer = scene.contourLayers[i];
        const pipeline = this.#getContourPipeline(
          layer.exprKey,
          layer.wgslExpr,
        );
        if (!pipeline) continue;
        const { uniformBuf, bindGroup } = this.#getContourSlot(
          i,
          layer.rampId,
          Boolean(layer.reverse),
        );
        dev.queue.writeBuffer(
          uniformBuf,
          0,
          packContourUniforms(layer, scene.transform, cssWidth, cssHeight, dpr),
        );
        contourDraws.push({ pipeline, bindGroup });
      }
    }

    const encoder = dev.createCommandEncoder();
    const view = curTex.createView();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view,
          clearValue: {
            r: scene.theme.background[0],
            g: scene.theme.background[1],
            b: scene.theme.background[2],
            a: 1,
          },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });

    // 1. Background (complex domain-coloring OR standard grid/axes/heatmap)
    if (complexDomain && this.#complexPipeline) {
      pass.setPipeline(this.#complexPipeline);
      pass.setBindGroup(0, this.#complexBindGroup);
      pass.draw(6);
    } else {
      pass.setPipeline(this.#bgPipeline);
      pass.setBindGroup(0, this.#bgBindGroup);
      pass.draw(6);
    }

    // 2. Definite integral fills
    if (scene.integralTriangles.length > 0 && this.#fillBuf.buf) {
      pass.setPipeline(this.#fillPipeline);
      pass.setBindGroup(0, this.#screenBindGroup);
      pass.setVertexBuffer(0, this.#fillBuf.buf);
      pass.draw(scene.integralTriangles.length);
    }

    // 2.5 Per-pixel anti-moiré 2D contour layers
    for (const draw of contourDraws) {
      pass.setPipeline(draw.pipeline);
      pass.setBindGroup(0, draw.bindGroup);
      pass.draw(6);
    }

    // 3. Curves, tangents, quivers, tick marks
    if (scene.strokes.length > 0 && this.#strokeBuf.buf) {
      pass.setPipeline(this.#strokePipeline);
      pass.setBindGroup(0, this.#screenBindGroup);
      pass.setVertexBuffer(0, this.#strokeBuf.buf);
      pass.draw(6, scene.strokes.length);
    }

    // 4. Handles and snap highlight rings
    if (scene.markers.length > 0 && this.#markerBuf.buf) {
      pass.setPipeline(this.#markerPipeline);
      pass.setBindGroup(0, this.#screenBindGroup);
      pass.setVertexBuffer(0, this.#markerBuf.buf);
      pass.draw(6, scene.markers.length);
    }

    // 5. Label backing boxes
    if (boxes.length > 0 && this.#boxBuf.buf) {
      pass.setPipeline(this.#boxPipeline);
      pass.setBindGroup(0, this.#screenBindGroup);
      pass.setVertexBuffer(0, this.#boxBuf.buf);
      pass.draw(6, boxes.length);
    }

    // 6. GPU glyph-atlas labels
    if (quads.length > 0 && this.#textBuf.buf) {
      pass.setPipeline(this.#textPipeline);
      pass.setBindGroup(0, this.#textBindGroup);
      pass.setVertexBuffer(0, this.#textBuf.buf);
      pass.draw(6, quads.length);
    }

    pass.end();
    dev.queue.submit([encoder.finish()]);
  }

  #ensureDepthTexture(width: number, height: number) {
    if (
      this.#depthTex &&
      this.#depthSize.width === width &&
      this.#depthSize.height === height
    ) {
      return;
    }
    this.#depthTex?.destroy();
    this.#depthTex = this.#device.createTexture({
      size: [width, height],
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.#depthSize = { width, height };
  }

  #ensureComplex3dPipelines(
    exprKey: string,
    wgslExpr: string,
    fractal?: ComplexFractalShaderPayload,
  ): boolean {
    if (
      this.#complex3dExprKey === exprKey &&
      this.#complex3dOpaquePipeline &&
      this.#complex3dTransPipeline
    ) {
      return true;
    }
    try {
      const dev = this.#device;
      const mod = dev.createShaderModule({
        code: fractal
          ? buildComplexFractal3DWgslShader(fractal)
          : buildComplex3DWgslShader(wgslExpr),
      });
      const blend = {
        color: {
          srcFactor: "src-alpha",
          dstFactor: "one-minus-src-alpha",
          operation: "add",
        },
        alpha: {
          srcFactor: "one",
          dstFactor: "one-minus-src-alpha",
          operation: "add",
        },
      };
      this.#complex3dOpaquePipeline = dev.createRenderPipeline({
        label: "plot3d-complex-opaque",
        layout: this.#complex3dPipelineLayout,
        vertex: {
          module: mod,
          entryPoint: "vs_main",
          buffers: this.#surf3dVertexBuffers,
        },
        fragment: {
          module: mod,
          entryPoint: "fs_main",
          targets: [{ format: this.#format }],
        },
        primitive: { topology: "triangle-list", cullMode: "none" },
        depthStencil: {
          format: "depth24plus",
          depthWriteEnabled: true,
          depthCompare: "less-equal",
          depthBias: 1,
          depthBiasSlopeScale: 1.0,
        },
      });
      this.#complex3dTransPipeline = dev.createRenderPipeline({
        label: "plot3d-complex-translucent",
        layout: this.#complex3dPipelineLayout,
        vertex: {
          module: mod,
          entryPoint: "vs_main",
          buffers: this.#surf3dVertexBuffers,
        },
        fragment: {
          module: mod,
          entryPoint: "fs_main",
          targets: [{ format: this.#format, blend }],
        },
        primitive: { topology: "triangle-list", cullMode: "none" },
        depthStencil: {
          format: "depth24plus",
          depthWriteEnabled: false,
          depthCompare: "less-equal",
        },
      });
      this.#complex3dExprKey = exprKey;
      return true;
    } catch {
      this.#complex3dOpaquePipeline = null;
      this.#complex3dTransPipeline = null;
      this.#complex3dExprKey = null;
      return false;
    }
  }

  render3D(scene: Plot3DSceneData, cssWidth: number, cssHeight: number) {
    const dev = this.#device;
    const currentTex = this.#context.getCurrentTexture();
    const texW = Math.max(1, currentTex.width || Math.round(cssWidth));
    const texH = Math.max(1, currentTex.height || Math.round(cssHeight));
    this.#ensureDepthTexture(texW, texH);

    const uniforms = pack3dUniforms(scene, cssWidth, cssHeight, true);
    dev.queue.writeBuffer(this.#uniform3dBuffer, 0, uniforms);

    let useComplex3d = false;
    if (scene.complexSurface) {
      const cs = scene.complexSurface;
      useComplex3d = this.#ensureComplex3dPipelines(
        cs.exprKey,
        cs.wgslExpr,
        cs.fractal,
      );
      if (useComplex3d) {
        const spanX = Math.max(0.5, scene.bounds.xMax - scene.bounds.xMin);
        const spanY = Math.max(0.5, scene.bounds.yMax - scene.bounds.yMin);
        const majorX = niceGridUnit(spanX / 6);
        const majorY = niceGridUnit(spanY / 6);
        const cu = cs.fractal
          ? packComplexFractal3DUniforms(
              cs.fractal,
              cs.config,
              majorX,
              majorY,
              cs.opacity,
              cs.clampCeiling,
              scene.bounds.zMin,
              scene.bounds.zMax,
            )
          : packComplex3DUniforms(
              cs.config,
              cs.knownNonHolomorphic,
              majorX,
              majorY,
              cs.opacity,
              cs.clampCeiling,
              scene.bounds.zMin,
              scene.bounds.zMax,
            );
        dev.queue.writeBuffer(this.#complex3dUniformBuffer, 0, cu);
      }
    }
    dev.queue.writeBuffer(
      this.#screenUniformBuffer,
      0,
      new Float32Array([cssWidth, cssHeight, 0, 0]),
    );

    const opaque = scene.meshes.opaqueVertices;
    const translucent = scene.meshes.translucentVertices;
    const gridLines = scene.meshes.gridLineVertices ?? new Float32Array(0);
    const lines = scene.meshes.lineVertices;
    const axisLines = scene.meshes.axisLineVertices ?? new Float32Array(0);
    const contourLines =
      scene.meshes.contourLineVertices ?? new Float32Array(0);
    const surfOverlayTris =
      scene.meshes.surfaceOverlayTriVertices ?? new Float32Array(0);
    const surfOverlayLines =
      scene.meshes.surfaceOverlayLineVertices ?? new Float32Array(0);
    const surfOverlayAccent =
      scene.meshes.surfaceOverlayAccentLineVertices ?? new Float32Array(0);
    const inspectLines =
      scene.meshes.inspectLineVertices ?? new Float32Array(0);
    const dpr = Math.max(1, texW / Math.max(1, cssWidth));

    dev.queue.writeBuffer(
      this.#lineStyleBufs.grid,
      0,
      new Float32Array([cssWidth, cssHeight, dpr, 1.05, 0, 0, 0.00002, 0]),
    );
    dev.queue.writeBuffer(
      this.#lineStyleBufs.base,
      0,
      new Float32Array([cssWidth, cssHeight, dpr, 1.55, 0, 0, 0.00008, 0]),
    );
    dev.queue.writeBuffer(
      this.#lineStyleBufs.axis,
      0,
      new Float32Array([cssWidth, cssHeight, dpr, 2.65, 0, 0, 0.00018, 0]),
    );
    dev.queue.writeBuffer(
      this.#lineStyleBufs.contour,
      0,
      new Float32Array([cssWidth, cssHeight, dpr, 1.65, 0, 0, 0.00035, 0]),
    );
    dev.queue.writeBuffer(
      this.#lineStyleBufs.inspect,
      0,
      new Float32Array([cssWidth, cssHeight, dpr, 1.5, 5.5, 4.0, 0.00045, 0]),
    );
    dev.queue.writeBuffer(
      this.#lineStyleBufs.surfOverlayLine,
      0,
      new Float32Array([cssWidth, cssHeight, dpr, 1.65, 0, 0, 0, 0]),
    );
    dev.queue.writeBuffer(
      this.#lineStyleBufs.surfOverlayAccent,
      0,
      new Float32Array([cssWidth, cssHeight, dpr, 2.55, 0, 0, 0, 0]),
    );

    if (opaque !== this.#cachedOpaqueRef) {
      this.#uploadBuffer(this.#surfOpaqueBuf, opaque);
      this.#cachedOpaqueRef = opaque;
    }
    if (gridLines !== this.#cachedGridRef) {
      this.#uploadBuffer(this.#grid3dBuf, gridLines);
      this.#cachedGridRef = gridLines;
    }
    if (lines !== this.#cachedLineRef) {
      this.#uploadBuffer(this.#line3dBuf, lines);
      this.#cachedLineRef = lines;
    }
    if (axisLines !== this.#cachedAxisRef) {
      this.#uploadBuffer(this.#axis3dBuf, axisLines);
      this.#cachedAxisRef = axisLines;
    }
    if (contourLines !== this.#cachedContourRef) {
      this.#uploadBuffer(this.#contour3dBuf, contourLines);
      this.#cachedContourRef = contourLines;
    }
    if (surfOverlayTris !== this.#cachedSurfOverlayTriRef) {
      this.#uploadBuffer(this.#surfOverlayTriBuf, surfOverlayTris);
      this.#cachedSurfOverlayTriRef = surfOverlayTris;
    }
    if (surfOverlayLines !== this.#cachedSurfOverlayLineRef) {
      this.#uploadBuffer(this.#surfOverlayLineBuf, surfOverlayLines);
      this.#cachedSurfOverlayLineRef = surfOverlayLines;
    }
    if (surfOverlayAccent !== this.#cachedSurfOverlayAccentRef) {
      this.#uploadBuffer(this.#surfOverlayAccentBuf, surfOverlayAccent);
      this.#cachedSurfOverlayAccentRef = surfOverlayAccent;
    }
    if (inspectLines !== this.#cachedInspectRef) {
      this.#uploadBuffer(this.#inspect3dBuf, inspectLines);
      this.#cachedInspectRef = inspectLines;
    }

    const { eye } = getCameraBasis(scene.camera);
    if (translucent.length > 0) {
      const sortKey = `${scene.meshes.meshRevision ?? 0}:${Math.round(scene.camera.azimuth * 20)}:${Math.round(scene.camera.elevation * 20)}:${Math.round(scene.camera.distance * 4)}`;
      if (
        translucent !== this.#cachedTransRef ||
        sortKey !== this.#cachedTransSortKey
      ) {
        const sorted = sortTrianglesBackToFront(translucent, eye);
        this.#uploadBuffer(this.#surfTransBuf, sorted);
        this.#cachedTransRef = translucent;
        this.#cachedTransSortKey = sortKey;
        this.#cachedTransLen = sorted.length;
      }
    } else {
      this.#cachedTransRef = translucent;
      this.#cachedTransLen = 0;
    }

    const { viewProj } = getViewProjectionMatrix(
      scene.camera,
      cssWidth,
      cssHeight,
      true,
      scene.bounds,
    );
    const overlays = project3dOverlays(scene, viewProj, cssWidth, cssHeight);
    const markerData = packMarkerList(overlays.markers);
    const { boxes, quads } = layoutLabelsToQuads(this.#atlas, overlays.labels);
    const boxData = packBoxes(boxes);
    const textData = packTextQuads(quads);

    this.#uploadBuffer(this.#markerBuf, markerData);
    this.#uploadBuffer(this.#boxBuf, boxData);
    this.#uploadBuffer(this.#textBuf, textData);

    const encoder = dev.createCommandEncoder();
    const colorView = currentTex.createView();

    // Pass 1: depth-tested 3D scene
    const pass3d = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: colorView,
          clearValue: {
            r: scene.theme.background[0],
            g: scene.theme.background[1],
            b: scene.theme.background[2],
            a: 1,
          },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
      depthStencilAttachment: {
        view: this.#depthTex.createView(),
        depthClearValue: 1.0,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });

    // 1. Opaque surfaces (depth write on + depth bias so overlay contours stay crisp)
    if (opaque.length > 0 && this.#surfOpaqueBuf.buf) {
      if (useComplex3d) {
        pass3d.setPipeline(this.#complex3dOpaquePipeline);
        pass3d.setBindGroup(0, this.#complex3dBindGroup);
      } else {
        pass3d.setPipeline(this.#surface3dOpaquePipeline);
        pass3d.setBindGroup(0, this.#bindGroup3d);
      }
      pass3d.setVertexBuffer(0, this.#surfOpaqueBuf.buf);
      pass3d.draw(Math.floor(opaque.length / 13));
    }

    // 2. Anti-aliased back-wall grids, base lines (frame/curves/quivers/contours), and emphasized axes
    if (gridLines.length >= 14 && this.#grid3dBuf.buf) {
      pass3d.setPipeline(this.#line3dPipeline);
      pass3d.setBindGroup(0, this.#bindGroup3d);
      pass3d.setBindGroup(1, this.#lineStyleBgs.grid);
      pass3d.setVertexBuffer(0, this.#grid3dBuf.buf);
      pass3d.draw(6, Math.floor(gridLines.length / 14));
    }
    if (lines.length >= 14 && this.#line3dBuf.buf) {
      pass3d.setPipeline(this.#line3dPipeline);
      pass3d.setBindGroup(0, this.#bindGroup3d);
      pass3d.setBindGroup(1, this.#lineStyleBgs.base);
      pass3d.setVertexBuffer(0, this.#line3dBuf.buf);
      pass3d.draw(6, Math.floor(lines.length / 14));
    }
    if (axisLines.length >= 14 && this.#axis3dBuf.buf) {
      pass3d.setPipeline(this.#line3dPipeline);
      pass3d.setBindGroup(0, this.#bindGroup3d);
      pass3d.setBindGroup(1, this.#lineStyleBgs.axis);
      pass3d.setVertexBuffer(0, this.#axis3dBuf.buf);
      pass3d.draw(6, Math.floor(axisLines.length / 14));
    }

    // 3. Translucent surfaces: opaque depth pre-pass + sorted back-to-front color blend
    if (this.#cachedTransLen > 0 && this.#surfTransBuf.buf) {
      const triVertCount = Math.floor(this.#cachedTransLen / 13);
      if (scene.meshes.useTranslucentDepthPrepass !== false) {
        pass3d.setPipeline(this.#surface3dDepthPipeline);
        pass3d.setBindGroup(0, this.#bindGroup3d);
        pass3d.setVertexBuffer(0, this.#surfTransBuf.buf);
        pass3d.draw(triVertCount);
      }
      if (useComplex3d) {
        pass3d.setPipeline(this.#complex3dTransPipeline);
        pass3d.setBindGroup(0, this.#complex3dBindGroup);
      } else {
        pass3d.setPipeline(this.#surface3dTranslucentPipeline);
        pass3d.setBindGroup(0, this.#bindGroup3d);
      }
      pass3d.setVertexBuffer(0, this.#surfTransBuf.buf);
      pass3d.draw(triVertCount);
    }

    // 4. Anti-aliased surface contours & wireframe edges (drawn after surfaces with depth write off)
    if (contourLines.length >= 14 && this.#contour3dBuf.buf) {
      pass3d.setPipeline(this.#contourLine3dPipeline);
      pass3d.setBindGroup(0, this.#bindGroup3d);
      pass3d.setBindGroup(1, this.#lineStyleBgs.contour);
      pass3d.setVertexBuffer(0, this.#contour3dBuf.buf);
      pass3d.draw(6, Math.floor(contourLines.length / 14));
    }

    // 4b. Surface-attached overlays (gradient arrows, line integrals, double/surface integral polygons)
    // drawn after surfaces with depth test disabled so opaque geometry never occludes or z-fights with them.
    if (surfOverlayTris.length >= 13 && this.#surfOverlayTriBuf.buf) {
      pass3d.setPipeline(this.#surface3dOverlayTriPipeline);
      pass3d.setBindGroup(0, this.#bindGroup3d);
      pass3d.setVertexBuffer(0, this.#surfOverlayTriBuf.buf);
      pass3d.draw(Math.floor(surfOverlayTris.length / 13));
    }
    if (surfOverlayLines.length >= 14 && this.#surfOverlayLineBuf.buf) {
      pass3d.setPipeline(this.#line3dOverlayPipeline);
      pass3d.setBindGroup(0, this.#bindGroup3d);
      pass3d.setBindGroup(1, this.#lineStyleBgs.surfOverlayLine);
      pass3d.setVertexBuffer(0, this.#surfOverlayLineBuf.buf);
      pass3d.draw(6, Math.floor(surfOverlayLines.length / 14));
    }
    if (surfOverlayAccent.length >= 14 && this.#surfOverlayAccentBuf.buf) {
      pass3d.setPipeline(this.#line3dOverlayPipeline);
      pass3d.setBindGroup(0, this.#bindGroup3d);
      pass3d.setBindGroup(1, this.#lineStyleBgs.surfOverlayAccent);
      pass3d.setVertexBuffer(0, this.#surfOverlayAccentBuf.buf);
      pass3d.draw(6, Math.floor(surfOverlayAccent.length / 14));
    }

    // 5. Inspect/Pick dashed plane projection lines (xy, xz, zy)
    if (inspectLines.length >= 14 && this.#inspect3dBuf.buf) {
      pass3d.setPipeline(this.#line3dPipeline);
      pass3d.setBindGroup(0, this.#bindGroup3d);
      pass3d.setBindGroup(1, this.#lineStyleBgs.inspect);
      pass3d.setVertexBuffer(0, this.#inspect3dBuf.buf);
      pass3d.draw(6, Math.floor(inspectLines.length / 14));
    }

    pass3d.end();

    // Pass 2: shared 2D screen-space overlays (projected markers & billboarded labels)
    if (overlays.markers.length > 0 || boxes.length > 0 || quads.length > 0) {
      const overlayPass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: colorView,
            loadOp: "load",
            storeOp: "store",
          },
        ],
      });
      if (overlays.markers.length > 0 && this.#markerBuf.buf) {
        overlayPass.setPipeline(this.#markerPipeline);
        overlayPass.setBindGroup(0, this.#screenBindGroup);
        overlayPass.setVertexBuffer(0, this.#markerBuf.buf);
        overlayPass.draw(6, overlays.markers.length);
      }
      if (boxes.length > 0 && this.#boxBuf.buf) {
        overlayPass.setPipeline(this.#boxPipeline);
        overlayPass.setBindGroup(0, this.#screenBindGroup);
        overlayPass.setVertexBuffer(0, this.#boxBuf.buf);
        overlayPass.draw(6, boxes.length);
      }
      if (quads.length > 0 && this.#textBuf.buf) {
        overlayPass.setPipeline(this.#textPipeline);
        overlayPass.setBindGroup(0, this.#textBindGroup);
        overlayPass.setVertexBuffer(0, this.#textBuf.buf);
        overlayPass.draw(6, quads.length);
      }
      overlayPass.end();
    }

    dev.queue.submit([encoder.finish()]);
  }

  dispose() {
    this.#fillBuf.buf?.destroy();
    this.#strokeBuf.buf?.destroy();
    this.#markerBuf.buf?.destroy();
    this.#boxBuf.buf?.destroy();
    this.#textBuf.buf?.destroy();
    this.#surfOpaqueBuf.buf?.destroy();
    this.#surfTransBuf.buf?.destroy();
    this.#grid3dBuf.buf?.destroy();
    this.#line3dBuf.buf?.destroy();
    this.#axis3dBuf.buf?.destroy();
    this.#contour3dBuf.buf?.destroy();
    this.#surfOverlayTriBuf.buf?.destroy();
    this.#surfOverlayLineBuf.buf?.destroy();
    this.#surfOverlayAccentBuf.buf?.destroy();
    this.#inspect3dBuf.buf?.destroy();
    for (const key of [
      "grid",
      "base",
      "axis",
      "contour",
      "inspect",
      "surfOverlayLine",
      "surfOverlayAccent",
    ] as const) {
      this.#lineStyleBufs[key]?.destroy();
    }
    this.#depthTex?.destroy();
    this.#bgUniformBuffer?.destroy();
    this.#screenUniformBuffer?.destroy();
    this.#complexUniformBuffer?.destroy();
    this.#complex3dUniformBuffer?.destroy();
    this.#uniform3dBuffer?.destroy();
    for (const buf of this.#contourUniformBufs) buf?.destroy();
    this.#contourUniformBufs = [];
    this.#contourBindGroups.clear();
    this.#contourPipelines.clear();
    for (const tex of this.#rampLutTextures.values()) tex?.destroy();
    this.#rampLutTextures.clear();
    this.#atlasTexture?.destroy();
    this.#heatmapTexture?.destroy();
    this.#device?.destroy?.();
  }
}

// ============================================================================
// WebGL2 Fallback Backend (GLSL ES 3.00)
// ============================================================================

class WebGL2Backend implements GpuBackend {
  readonly kind: GpuBackendKind = "webgl2";
  #gl: WebGL2RenderingContext;
  #atlas: GlyphAtlas;

  #bgProg: WebGLProgram;
  #fillProg: WebGLProgram;
  #strokeProg: WebGLProgram;
  #markerProg: WebGLProgram;
  #boxProg: WebGLProgram;
  #textProg: WebGLProgram;

  #bgVao: WebGLVertexArrayObject;
  #fillVao: WebGLVertexArrayObject;
  #strokeVao: WebGLVertexArrayObject;
  #markerVao: WebGLVertexArrayObject;
  #boxVao: WebGLVertexArrayObject;
  #textVao: WebGLVertexArrayObject;

  #cornerQuadBuf: WebGLBuffer;
  #cornerCenterBuf: WebGLBuffer;
  #fillBuf: WebGLBuffer;
  #strokeBuf: WebGLBuffer;
  #markerBuf: WebGLBuffer;
  #boxBuf: WebGLBuffer;
  #textBuf: WebGLBuffer;

  #atlasTex: WebGLTexture;
  #heatmapTex: WebGLTexture;
  #lastHeatmapRef: HeatmapGpuData | null = null;

  // Cached complex domain-coloring GLSL program (reuses #bgVao quad)
  #complexProg: WebGLProgram | null = null;
  #complexDataLoc: WebGLUniformLocation | null = null;
  #complexExprKey: string | null = null;

  // Cached per-pixel 2D anti-moiré contour GLSL programs & 256×1 ramp LUT textures
  #contourProgs = new Map<
    string,
    {
      prog: WebGLProgram;
      dataLoc: WebGLUniformLocation | null;
      rampLoc: WebGLUniformLocation | null;
    }
  >();
  #rampLutTexs = new Map<string, WebGLTexture>();

  // 3D programs, VAOs, VBOs
  #canvas: HTMLCanvasElement;
  #contextLost = false;
  #onContextLost: (e: Event) => void;
  #onContextRestored: () => void;
  #surf3dProg: WebGLProgram;
  #line3dProg: WebGLProgram;
  #surfOpaqueVao: WebGLVertexArrayObject;
  #surfTransVao: WebGLVertexArrayObject;
  #grid3dVao: WebGLVertexArrayObject;
  #line3dVao: WebGLVertexArrayObject;
  #axis3dVao: WebGLVertexArrayObject;
  #contour3dVao: WebGLVertexArrayObject;
  #surfOverlayTriVao: WebGLVertexArrayObject;
  #surfOverlayLineVao: WebGLVertexArrayObject;
  #surfOverlayAccentVao: WebGLVertexArrayObject;
  #inspect3dVao: WebGLVertexArrayObject;
  #surfOpaqueBuf: WebGLBuffer;
  #surfTransBuf: WebGLBuffer;
  #grid3dBuf: WebGLBuffer;
  #line3dBuf: WebGLBuffer;
  #axis3dBuf: WebGLBuffer;
  #contour3dBuf: WebGLBuffer;
  #surfOverlayTriBuf: WebGLBuffer;
  #surfOverlayLineBuf: WebGLBuffer;
  #surfOverlayAccentBuf: WebGLBuffer;
  #inspect3dBuf: WebGLBuffer;
  #glCachedOpaqueRef: Float32Array | null = null;
  #glCachedGridRef: Float32Array | null = null;
  #glCachedLineRef: Float32Array | null = null;
  #glCachedAxisRef: Float32Array | null = null;
  #glCachedContourRef: Float32Array | null = null;
  #glCachedSurfOverlayTriRef: Float32Array | null = null;
  #glCachedSurfOverlayLineRef: Float32Array | null = null;
  #glCachedSurfOverlayAccentRef: Float32Array | null = null;
  #glCachedInspectRef: Float32Array | null = null;
  #glCachedTransRef: Float32Array | null = null;
  #glCachedTransSortKey = "";
  #glCachedTransLen = 0;
  #complex3dProg: WebGLProgram | null = null;
  #complex3dExprKey: string | null = null;
  #complex3dOpaqueVao: WebGLVertexArrayObject | null = null;
  #complex3dTransVao: WebGLVertexArrayObject | null = null;
  #complex3dViewProjLoc: WebGLUniformLocation | null = null;
  #complex3dEyeWireLoc: WebGLUniformLocation | null = null;
  #complex3dKeyThemeLoc: WebGLUniformLocation | null = null;
  #complex3dCfgLoc: WebGLUniformLocation | null = null;

  constructor(canvas: HTMLCanvasElement, atlas: GlyphAtlas) {
    const gl = canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      depth: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      throw new Error("Unable to initialize WebGPU or WebGL2 contexts");
    }
    this.#canvas = canvas;
    this.#gl = gl;
    this.#atlas = atlas;
    this.#onContextLost = (e: Event) => {
      e.preventDefault();
      this.#contextLost = true;
    };
    this.#onContextRestored = () => {
      this.#contextLost = false;
      this.#complexProg = null;
      this.#complexExprKey = null;
      this.#complex3dProg = null;
      this.#complex3dExprKey = null;
      this.#complex3dOpaqueVao = null;
      this.#complex3dTransVao = null;
      this.#contourProgs.clear();
      this.#rampLutTexs.clear();
    };
    canvas.addEventListener("webglcontextlost", this.#onContextLost, false);
    canvas.addEventListener(
      "webglcontextrestored",
      this.#onContextRestored,
      false,
    );

    const compile = (vs: string, fs: string): WebGLProgram => {
      const v = makeShader(gl, gl.VERTEX_SHADER, vs);
      const f = makeShader(gl, gl.FRAGMENT_SHADER, fs);
      if (!v || !f) throw new Error("Failed to compile WebGL2 shader");
      const p = makeProgram(gl, v, f);
      if (!p) throw new Error("Failed to link WebGL2 program");
      return p;
    };

    this.#bgProg = compile(GLSL_BG_VS, GLSL_BG_FS);
    this.#fillProg = compile(GLSL_FILL_VS, GLSL_FILL_FS);
    this.#strokeProg = compile(GLSL_STROKE_VS, GLSL_STROKE_FS);
    this.#markerProg = compile(GLSL_MARKER_VS, GLSL_MARKER_FS);
    this.#boxProg = compile(GLSL_BOX_VS, GLSL_BOX_FS);
    this.#textProg = compile(GLSL_TEXT_VS, GLSL_TEXT_FS);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Fullscreen quad VAO
    this.#bgVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.#bgVao);
    const fsBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, fsBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const bgPosLoc = gl.getAttribLocation(this.#bgProg, "a_position");
    gl.enableVertexAttribArray(bgPosLoc);
    gl.vertexAttribPointer(bgPosLoc, 2, gl.FLOAT, false, 0, 0);

    // Shared instanced quad corner buffer [0..1] x [0..1]
    this.#cornerQuadBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerQuadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
      gl.STATIC_DRAW,
    );

    // Shared centered corner buffer [-1..1] x [-1..1]
    this.#cornerCenterBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerCenterBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    // Fill VAO
    this.#fillVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.#fillVao);
    this.#fillBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#fillBuf);
    const fPos = gl.getAttribLocation(this.#fillProg, "a_pos");
    const fSign = gl.getAttribLocation(this.#fillProg, "a_sign");
    const fCol = gl.getAttribLocation(this.#fillProg, "a_color");
    gl.enableVertexAttribArray(fPos);
    gl.vertexAttribPointer(fPos, 2, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(fSign);
    gl.vertexAttribPointer(fSign, 1, gl.FLOAT, false, 28, 8);
    gl.enableVertexAttribArray(fCol);
    gl.vertexAttribPointer(fCol, 4, gl.FLOAT, false, 28, 12);

    // Stroke VAO
    this.#strokeVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.#strokeVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerQuadBuf);
    const sCorner = gl.getAttribLocation(this.#strokeProg, "a_corner");
    gl.enableVertexAttribArray(sCorner);
    // Stroke uses y in [-1, 1] and x in [0, 1] — remap via dedicated buffer
    const strokeCornerBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, strokeCornerBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, -1, 1, -1, 0, 1, 0, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.vertexAttribPointer(sCorner, 2, gl.FLOAT, false, 0, 0);

    this.#strokeBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#strokeBuf);
    const bindInst = (
      prog: WebGLProgram,
      name: string,
      size: number,
      stride: number,
      offset: number,
    ) => {
      const loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(loc, 1);
    };
    bindInst(this.#strokeProg, "a_p0", 2, 40, 0);
    bindInst(this.#strokeProg, "a_p1", 2, 40, 8);
    bindInst(this.#strokeProg, "a_halfWidth", 1, 40, 16);
    bindInst(this.#strokeProg, "a_dashPeriod", 1, 40, 20);
    bindInst(this.#strokeProg, "a_color", 4, 40, 24);

    // Marker VAO
    this.#markerVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.#markerVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerCenterBuf);
    const mCorner = gl.getAttribLocation(this.#markerProg, "a_corner");
    gl.enableVertexAttribArray(mCorner);
    gl.vertexAttribPointer(mCorner, 2, gl.FLOAT, false, 0, 0);
    this.#markerBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#markerBuf);
    bindInst(this.#markerProg, "a_center", 2, 64, 0);
    bindInst(this.#markerProg, "a_radius", 1, 64, 8);
    bindInst(this.#markerProg, "a_strokeWidth", 1, 64, 12);
    bindInst(this.#markerProg, "a_fill", 4, 64, 16);
    bindInst(this.#markerProg, "a_stroke", 4, 64, 32);
    bindInst(this.#markerProg, "a_shape", 1, 64, 48);

    // Box VAO
    this.#boxVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.#boxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerQuadBuf);
    const bCorner = gl.getAttribLocation(this.#boxProg, "a_corner");
    gl.enableVertexAttribArray(bCorner);
    gl.vertexAttribPointer(bCorner, 2, gl.FLOAT, false, 0, 0);
    this.#boxBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#boxBuf);
    bindInst(this.#boxProg, "a_rect", 4, 32, 0);
    bindInst(this.#boxProg, "a_color", 4, 32, 16);

    // Text VAO
    this.#textVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.#textVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerQuadBuf);
    const tCorner = gl.getAttribLocation(this.#textProg, "a_corner");
    gl.enableVertexAttribArray(tCorner);
    gl.vertexAttribPointer(tCorner, 2, gl.FLOAT, false, 0, 0);
    this.#textBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#textBuf);
    bindInst(this.#textProg, "a_rect", 4, 48, 0);
    bindInst(this.#textProg, "a_uvRect", 4, 48, 16);
    bindInst(this.#textProg, "a_color", 4, 48, 32);

    // Atlas texture
    this.#atlasTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.#atlasTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.#atlas.canvas,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Heatmap texture
    this.#heatmapTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.#heatmapTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 0]),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // 3D surface and anti-aliased line programs/VAOs
    this.#surf3dProg = compile(GLSL_SURFACE_3D_VS, GLSL_SURFACE_3D_FS);
    this.#line3dProg = compile(GLSL_AA_LINE_3D_VS, GLSL_AA_LINE_3D_FS);

    const bind3dAttr = (
      prog: WebGLProgram,
      name: string,
      size: number,
      stride: number,
      offset: number,
    ) => {
      const loc = gl.getAttribLocation(prog, name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
      }
    };

    const createAaLineVao = (): {
      vao: WebGLVertexArrayObject;
      buf: WebGLBuffer;
    } => {
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const bindInst = (name: string, size: number, offset: number) => {
        const loc = gl.getAttribLocation(this.#line3dProg, name);
        if (loc >= 0) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 56, offset);
          gl.vertexAttribDivisor(loc, 1);
        }
      };
      bindInst("a_p0", 3, 0);
      bindInst("a_c0", 4, 12);
      bindInst("a_p1", 3, 28);
      bindInst("a_c1", 4, 40);
      return { vao, buf };
    };

    this.#surfOpaqueVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.#surfOpaqueVao);
    this.#surfOpaqueBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#surfOpaqueBuf);
    bind3dAttr(this.#surf3dProg, "a_pos", 3, 52, 0);
    bind3dAttr(this.#surf3dProg, "a_normal", 3, 52, 12);
    bind3dAttr(this.#surf3dProg, "a_color", 4, 52, 24);
    bind3dAttr(this.#surf3dProg, "a_bary", 3, 52, 40);

    this.#surfTransVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.#surfTransVao);
    this.#surfTransBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#surfTransBuf);
    bind3dAttr(this.#surf3dProg, "a_pos", 3, 52, 0);
    bind3dAttr(this.#surf3dProg, "a_normal", 3, 52, 12);
    bind3dAttr(this.#surf3dProg, "a_color", 4, 52, 24);
    bind3dAttr(this.#surf3dProg, "a_bary", 3, 52, 40);

    const gridSlot = createAaLineVao();
    this.#grid3dVao = gridSlot.vao;
    this.#grid3dBuf = gridSlot.buf;

    const lineSlot = createAaLineVao();
    this.#line3dVao = lineSlot.vao;
    this.#line3dBuf = lineSlot.buf;

    const axisSlot = createAaLineVao();
    this.#axis3dVao = axisSlot.vao;
    this.#axis3dBuf = axisSlot.buf;

    const contourSlot = createAaLineVao();
    this.#contour3dVao = contourSlot.vao;
    this.#contour3dBuf = contourSlot.buf;

    this.#surfOverlayTriVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.#surfOverlayTriVao);
    this.#surfOverlayTriBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#surfOverlayTriBuf);
    bind3dAttr(this.#surf3dProg, "a_pos", 3, 52, 0);
    bind3dAttr(this.#surf3dProg, "a_normal", 3, 52, 12);
    bind3dAttr(this.#surf3dProg, "a_color", 4, 52, 24);
    bind3dAttr(this.#surf3dProg, "a_bary", 3, 52, 40);

    const surfOverlayLineSlot = createAaLineVao();
    this.#surfOverlayLineVao = surfOverlayLineSlot.vao;
    this.#surfOverlayLineBuf = surfOverlayLineSlot.buf;

    const surfOverlayAccentSlot = createAaLineVao();
    this.#surfOverlayAccentVao = surfOverlayAccentSlot.vao;
    this.#surfOverlayAccentBuf = surfOverlayAccentSlot.buf;

    const inspectSlot = createAaLineVao();
    this.#inspect3dVao = inspectSlot.vao;
    this.#inspect3dBuf = inspectSlot.buf;

    gl.bindVertexArray(null);
  }

  #syncHeatmap(heatmap: HeatmapGpuData | null) {
    if (!heatmap || heatmap === this.#lastHeatmapRef) return;
    this.#lastHeatmapRef = heatmap;
    const gl = this.#gl;
    gl.bindTexture(gl.TEXTURE_2D, this.#heatmapTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      heatmap.width,
      heatmap.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      heatmap.data,
    );
  }

  #getRampLutTex(rampId: string, reverse: boolean): WebGLTexture {
    const key = `${rampId}:${reverse ? "r" : "n"}`;
    const cached = this.#rampLutTexs.get(key);
    if (cached) return cached;
    const gl = this.#gl;
    const tex = gl.createTexture()!;
    const lut = buildLut(getRampDef(rampId), reverse, 256);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      256,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      lut,
    );
    this.#rampLutTexs.set(key, tex);
    return tex;
  }

  #getContourProg(exprKey: string, glslExpr: string) {
    const cached = this.#contourProgs.get(exprKey);
    if (cached) return cached;
    const gl = this.#gl;
    if (this.#contourProgs.size >= 16) {
      const firstKey = this.#contourProgs.keys().next().value;
      if (firstKey !== undefined) {
        const old = this.#contourProgs.get(firstKey);
        if (old) gl.deleteProgram(old.prog);
        this.#contourProgs.delete(firstKey);
      }
    }
    const vs = makeShader(gl, gl.VERTEX_SHADER, CONTOUR_GLSL_VS);
    const fs = makeShader(
      gl,
      gl.FRAGMENT_SHADER,
      buildContourGlslFragment(glslExpr),
    );
    if (!vs || !fs) return null;
    const prog = makeProgram(gl, vs, fs);
    if (!prog) return null;
    const entry = {
      prog,
      dataLoc: gl.getUniformLocation(prog, "u_data"),
      rampLoc: gl.getUniformLocation(prog, "u_ramp"),
    };
    this.#contourProgs.set(exprKey, entry);
    return entry;
  }

  render(
    scene: PlotSceneData,
    cssWidth: number,
    cssHeight: number,
    dpr: number,
  ) {
    if (this.#contextLost) return;
    const gl = this.#gl;
    const complexDomain = scene.complexDomain ?? null;
    if (!complexDomain) {
      this.#syncHeatmap(scene.heatmap);
    }

    const bw = Math.max(1, Math.round(cssWidth * dpr));
    const bh = Math.max(1, Math.round(cssHeight * dpr));
    gl.viewport(0, 0, bw, bh);
    gl.clearColor(
      scene.theme.background[0],
      scene.theme.background[1],
      scene.theme.background[2],
      1,
    );
    gl.clear(gl.COLOR_BUFFER_BIT);

    const isPolar = scene.coordSystem === "polar";
    const polarMajor = niceGridUnit(
      68 / Math.sqrt(scene.transform.scaleX * scene.transform.scaleY),
    );
    const majorX = isPolar
      ? polarMajor
      : niceGridUnit(68 / scene.transform.scaleX);
    const majorY = isPolar
      ? polarMajor
      : niceGridUnit(68 / scene.transform.scaleY);
    const chPos = scene.snapHit
      ? { x: scene.snapHit.screenX, y: scene.snapHit.screenY }
      : scene.pointerScreen;

    // 1. Background (complex domain-coloring OR standard grid/axes/heatmap)
    if (complexDomain) {
      if (
        this.#complexExprKey !== complexDomain.exprKey ||
        !this.#complexProg
      ) {
        const fsCode = complexDomain.fractal
          ? buildComplexFractalGlslFragment(complexDomain.fractal)
          : buildComplexGlslFragment(complexDomain.glslExpr);
        const fs = makeShader(gl, gl.FRAGMENT_SHADER, fsCode);
        const vs = makeShader(gl, gl.VERTEX_SHADER, COMPLEX_GLSL_VS);
        if (vs && fs) {
          const nextProg = makeProgram(gl, vs, fs);
          if (nextProg) {
            if (this.#complexProg) gl.deleteProgram(this.#complexProg);
            this.#complexProg = nextProg;
            this.#complexDataLoc = gl.getUniformLocation(nextProg, "u_data");
            this.#complexExprKey = complexDomain.exprKey;
          }
        }
      }
      if (this.#complexProg) {
        gl.useProgram(this.#complexProg);
        gl.bindVertexArray(this.#bgVao);
        if (this.#complexDataLoc) {
          gl.uniform4fv(
            this.#complexDataLoc,
            complexDomain.fractal
              ? packComplexFractalUniforms(
                  scene,
                  cssWidth,
                  cssHeight,
                  majorX,
                  majorY,
                  complexDomain.fractal,
                  complexDomain.config,
                )
              : packComplexUniforms(
                  scene,
                  cssWidth,
                  cssHeight,
                  majorX,
                  majorY,
                  complexDomain.config,
                  complexDomain.knownNonHolomorphic,
                ),
          );
        }
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    } else {
      gl.useProgram(this.#bgProg);
      gl.bindVertexArray(this.#bgVao);
      gl.uniform2f(
        gl.getUniformLocation(this.#bgProg, "u_resolution"),
        cssWidth,
        cssHeight,
      );
      gl.uniform2f(
        gl.getUniformLocation(this.#bgProg, "u_scale"),
        scene.transform.scaleX,
        scene.transform.scaleY,
      );
      gl.uniform2f(
        gl.getUniformLocation(this.#bgProg, "u_translate"),
        scene.transform.offsetX,
        scene.transform.offsetY,
      );
      gl.uniform2f(
        gl.getUniformLocation(this.#bgProg, "u_majorUnit"),
        majorX,
        majorY,
      );
      gl.uniform4f(
        gl.getUniformLocation(this.#bgProg, "u_flags"),
        scene.axisLayout === "border" ? 1 : 0,
        scene.showCrosshair && chPos ? 1 : 0,
        chPos ? chPos.x : -9999,
        chPos ? chPos.y : -9999,
      );
      const nonlinear =
        scene.coordSystem === "cartesian" &&
        isAnyAxisNonlinear2D(scene.transform.axisScaling);
      const zeroColor = [0, 0, 0, 0];
      gl.uniform4fv(
        gl.getUniformLocation(this.#bgProg, "u_bgColor"),
        scene.theme.background,
      );
      gl.uniform4fv(
        gl.getUniformLocation(this.#bgProg, "u_minorColor"),
        nonlinear ? zeroColor : scene.theme.minorGrid,
      );
      gl.uniform4fv(
        gl.getUniformLocation(this.#bgProg, "u_majorColor"),
        nonlinear ? zeroColor : scene.theme.majorGrid,
      );
      gl.uniform4fv(
        gl.getUniformLocation(this.#bgProg, "u_axisColor"),
        nonlinear ? zeroColor : scene.theme.axis,
      );
      gl.uniform4fv(
        gl.getUniformLocation(this.#bgProg, "u_crosshairColor"),
        scene.theme.crosshair,
      );
      gl.uniform4fv(
        gl.getUniformLocation(this.#bgProg, "u_borderColor"),
        scene.theme.borderLine,
      );
      const hmBounds = scene.heatmap?.bounds;
      gl.uniform4f(
        gl.getUniformLocation(this.#bgProg, "u_heatmapParams"),
        scene.heatmap ? 1 : 0,
        isPolar ? 1 : 0,
        scene.angleUnit === "deg" ? 1 : 0,
        hmBounds ? 1 : 0,
      );
      gl.uniform4f(
        gl.getUniformLocation(this.#bgProg, "u_heatmapBounds"),
        hmBounds ? hmBounds.xMin : 0,
        hmBounds ? hmBounds.xMax : 1,
        hmBounds ? hmBounds.yMin : 0,
        hmBounds ? hmBounds.yMax : 1,
      );
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.#heatmapTex);
      gl.uniform1i(gl.getUniformLocation(this.#bgProg, "u_heatmap"), 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 2. Integral fill triangles
    if (scene.integralTriangles.length > 0) {
      const fillData = packFillVertices(scene);
      gl.useProgram(this.#fillProg);
      gl.bindVertexArray(this.#fillVao);
      gl.uniform2f(
        gl.getUniformLocation(this.#fillProg, "u_resolution"),
        cssWidth,
        cssHeight,
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#fillBuf);
      gl.bufferData(gl.ARRAY_BUFFER, fillData, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, scene.integralTriangles.length);
    }

    // 2.5 Per-pixel anti-moiré 2D contour layers
    if (
      !complexDomain &&
      scene.contourLayers &&
      scene.contourLayers.length > 0
    ) {
      gl.bindVertexArray(this.#bgVao);
      gl.activeTexture(gl.TEXTURE0);
      for (const layer of scene.contourLayers) {
        const entry = this.#getContourProg(layer.exprKey, layer.glslExpr);
        if (!entry) continue;
        const rampTex = this.#getRampLutTex(
          layer.rampId,
          Boolean(layer.reverse),
        );
        gl.useProgram(entry.prog);
        if (entry.dataLoc) {
          gl.uniform4fv(
            entry.dataLoc,
            packContourUniforms(
              layer,
              scene.transform,
              cssWidth,
              cssHeight,
              dpr,
            ),
          );
        }
        gl.bindTexture(gl.TEXTURE_2D, rampTex);
        if (entry.rampLoc) gl.uniform1i(entry.rampLoc, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    }

    // 3. Instanced SDF strokes
    if (scene.strokes.length > 0) {
      const strokeData = packStrokes(scene);
      gl.useProgram(this.#strokeProg);
      gl.bindVertexArray(this.#strokeVao);
      gl.uniform2f(
        gl.getUniformLocation(this.#strokeProg, "u_resolution"),
        cssWidth,
        cssHeight,
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#strokeBuf);
      gl.bufferData(gl.ARRAY_BUFFER, strokeData, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, scene.strokes.length);
    }

    // 4. Instanced SDF circle markers
    if (scene.markers.length > 0) {
      const markerData = packMarkers(scene);
      gl.useProgram(this.#markerProg);
      gl.bindVertexArray(this.#markerVao);
      gl.uniform2f(
        gl.getUniformLocation(this.#markerProg, "u_resolution"),
        cssWidth,
        cssHeight,
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#markerBuf);
      gl.bufferData(gl.ARRAY_BUFFER, markerData, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, scene.markers.length);
    }

    // 5. Label backing boxes & 6. GPU glyph-atlas labels
    const { boxes, quads } = layoutLabelsToQuads(this.#atlas, scene.labels);
    if (boxes.length > 0) {
      const boxData = packBoxes(boxes);
      gl.useProgram(this.#boxProg);
      gl.bindVertexArray(this.#boxVao);
      gl.uniform2f(
        gl.getUniformLocation(this.#boxProg, "u_resolution"),
        cssWidth,
        cssHeight,
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#boxBuf);
      gl.bufferData(gl.ARRAY_BUFFER, boxData, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, boxes.length);
    }

    if (quads.length > 0) {
      const textData = packTextQuads(quads);
      gl.useProgram(this.#textProg);
      gl.bindVertexArray(this.#textVao);
      gl.uniform2f(
        gl.getUniformLocation(this.#textProg, "u_resolution"),
        cssWidth,
        cssHeight,
      );
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.#atlasTex);
      gl.uniform1i(gl.getUniformLocation(this.#textProg, "u_atlas"), 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#textBuf);
      gl.bufferData(gl.ARRAY_BUFFER, textData, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, quads.length);
    }

    gl.bindVertexArray(null);
  }

  #ensureComplex3dProgram(
    exprKey: string,
    glslExpr: string,
    fractal?: ComplexFractalShaderPayload,
  ): boolean {
    if (this.#complex3dExprKey === exprKey && this.#complex3dProg) {
      return true;
    }
    const gl = this.#gl;
    if (this.#complex3dProg) {
      gl.deleteProgram(this.#complex3dProg);
      this.#complex3dProg = null;
    }
    if (this.#complex3dOpaqueVao) {
      gl.deleteVertexArray(this.#complex3dOpaqueVao);
      this.#complex3dOpaqueVao = null;
    }
    if (this.#complex3dTransVao) {
      gl.deleteVertexArray(this.#complex3dTransVao);
      this.#complex3dTransVao = null;
    }
    const vs = makeShader(gl, gl.VERTEX_SHADER, GLSL_COMPLEX_3D_VS);
    const fsCode = fractal
      ? buildComplexFractal3DGlslFragment(fractal)
      : buildComplex3DGlslFragment(glslExpr);
    const fs = makeShader(gl, gl.FRAGMENT_SHADER, fsCode);
    if (!vs || !fs) return false;
    const prog = makeProgram(gl, vs, fs);
    if (!prog) return false;
    const bindAttrs = (buf: WebGLBuffer) => {
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const bind = (name: string, size: number, offset: number) => {
        const loc = gl.getAttribLocation(prog, name);
        if (loc >= 0) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 52, offset);
        }
      };
      bind("a_pos", 3, 0);
      bind("a_normal", 3, 12);
      bind("a_color", 4, 24);
      bind("a_bary", 3, 40);
      gl.bindVertexArray(null);
      return vao;
    };
    this.#complex3dProg = prog;
    this.#complex3dExprKey = exprKey;
    this.#complex3dOpaqueVao = bindAttrs(this.#surfOpaqueBuf);
    this.#complex3dTransVao = bindAttrs(this.#surfTransBuf);
    this.#complex3dViewProjLoc = gl.getUniformLocation(prog, "u_viewProj");
    this.#complex3dEyeWireLoc = gl.getUniformLocation(prog, "u_eyeAndWire");
    this.#complex3dKeyThemeLoc = gl.getUniformLocation(
      prog,
      "u_keyDirAndTheme",
    );
    this.#complex3dCfgLoc = gl.getUniformLocation(prog, "u_cfg");
    return true;
  }

  render3D(
    scene: Plot3DSceneData,
    cssWidth: number,
    cssHeight: number,
    dpr: number,
  ) {
    if (this.#contextLost) return;
    const gl = this.#gl;
    const bw = Math.max(1, Math.round(cssWidth * dpr));
    const bh = Math.max(1, Math.round(cssHeight * dpr));
    gl.viewport(0, 0, bw, bh);
    gl.clearColor(
      scene.theme.background[0],
      scene.theme.background[1],
      scene.theme.background[2],
      1,
    );
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const uniforms = pack3dUniforms(scene, cssWidth, cssHeight, false);
    const viewProj = uniforms.subarray(0, 16);
    const eyeAndWire = uniforms.subarray(16, 20);
    const keyDirAndTheme = uniforms.subarray(20, 24);

    const opaque = scene.meshes.opaqueVertices;
    const translucent = scene.meshes.translucentVertices;
    const gridLines = scene.meshes.gridLineVertices ?? new Float32Array(0);
    const lines = scene.meshes.lineVertices;
    const axisLines = scene.meshes.axisLineVertices ?? new Float32Array(0);
    const contourLines =
      scene.meshes.contourLineVertices ?? new Float32Array(0);
    const surfOverlayTris =
      scene.meshes.surfaceOverlayTriVertices ?? new Float32Array(0);
    const surfOverlayLines =
      scene.meshes.surfaceOverlayLineVertices ?? new Float32Array(0);
    const surfOverlayAccent =
      scene.meshes.surfaceOverlayAccentLineVertices ?? new Float32Array(0);
    const inspectLines =
      scene.meshes.inspectLineVertices ?? new Float32Array(0);

    // Revision-keyed uploads avoid reallocating buffers during pure camera orbit
    if (opaque !== this.#glCachedOpaqueRef) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#surfOpaqueBuf);
      gl.bufferData(gl.ARRAY_BUFFER, opaque, gl.STATIC_DRAW);
      this.#glCachedOpaqueRef = opaque;
    }
    if (gridLines !== this.#glCachedGridRef) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#grid3dBuf);
      gl.bufferData(gl.ARRAY_BUFFER, gridLines, gl.STATIC_DRAW);
      this.#glCachedGridRef = gridLines;
    }
    if (lines !== this.#glCachedLineRef) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#line3dBuf);
      gl.bufferData(gl.ARRAY_BUFFER, lines, gl.STATIC_DRAW);
      this.#glCachedLineRef = lines;
    }
    if (axisLines !== this.#glCachedAxisRef) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#axis3dBuf);
      gl.bufferData(gl.ARRAY_BUFFER, axisLines, gl.STATIC_DRAW);
      this.#glCachedAxisRef = axisLines;
    }
    if (contourLines !== this.#glCachedContourRef) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#contour3dBuf);
      gl.bufferData(gl.ARRAY_BUFFER, contourLines, gl.STATIC_DRAW);
      this.#glCachedContourRef = contourLines;
    }
    if (surfOverlayTris !== this.#glCachedSurfOverlayTriRef) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#surfOverlayTriBuf);
      gl.bufferData(gl.ARRAY_BUFFER, surfOverlayTris, gl.STATIC_DRAW);
      this.#glCachedSurfOverlayTriRef = surfOverlayTris;
    }
    if (surfOverlayLines !== this.#glCachedSurfOverlayLineRef) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#surfOverlayLineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, surfOverlayLines, gl.STATIC_DRAW);
      this.#glCachedSurfOverlayLineRef = surfOverlayLines;
    }
    if (surfOverlayAccent !== this.#glCachedSurfOverlayAccentRef) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#surfOverlayAccentBuf);
      gl.bufferData(gl.ARRAY_BUFFER, surfOverlayAccent, gl.STATIC_DRAW);
      this.#glCachedSurfOverlayAccentRef = surfOverlayAccent;
    }
    if (inspectLines !== this.#glCachedInspectRef) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#inspect3dBuf);
      gl.bufferData(gl.ARRAY_BUFFER, inspectLines, gl.DYNAMIC_DRAW);
      this.#glCachedInspectRef = inspectLines;
    }
    const { eye } = getCameraBasis(scene.camera);
    if (translucent.length > 0) {
      const sortKey = `${scene.meshes.meshRevision ?? 0}:${Math.round(scene.camera.azimuth * 20)}:${Math.round(scene.camera.elevation * 20)}:${Math.round(scene.camera.distance * 4)}`;
      if (
        translucent !== this.#glCachedTransRef ||
        sortKey !== this.#glCachedTransSortKey
      ) {
        const sorted = sortTrianglesBackToFront(translucent, eye);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.#surfTransBuf);
        gl.bufferData(gl.ARRAY_BUFFER, sorted, gl.DYNAMIC_DRAW);
        this.#glCachedTransRef = translucent;
        this.#glCachedTransSortKey = sortKey;
        this.#glCachedTransLen = sorted.length;
      }
    } else {
      this.#glCachedTransRef = translucent;
      this.#glCachedTransLen = 0;
    }

    let complex3dUniforms: Float32Array | null = null;
    let useComplex3d = false;
    if (scene.complexSurface) {
      const cs = scene.complexSurface;
      useComplex3d = this.#ensureComplex3dProgram(
        cs.exprKey,
        cs.glslExpr,
        cs.fractal,
      );
      if (useComplex3d) {
        const spanX = Math.max(0.5, scene.bounds.xMax - scene.bounds.xMin);
        const spanY = Math.max(0.5, scene.bounds.yMax - scene.bounds.yMin);
        complex3dUniforms = cs.fractal
          ? packComplexFractal3DUniforms(
              cs.fractal,
              cs.config,
              niceGridUnit(spanX / 6),
              niceGridUnit(spanY / 6),
              cs.opacity,
              cs.clampCeiling,
              scene.bounds.zMin,
              scene.bounds.zMax,
            )
          : packComplex3DUniforms(
              cs.config,
              cs.knownNonHolomorphic,
              niceGridUnit(spanX / 6),
              niceGridUnit(spanY / 6),
              cs.opacity,
              cs.clampCeiling,
              scene.bounds.zMin,
              scene.bounds.zMax,
            );
      }
    }

    // 1. Opaque surfaces (depth write on + polygon offset so overlay lines stay crisp)
    if (opaque.length > 0) {
      if (
        useComplex3d &&
        this.#complex3dProg &&
        this.#complex3dOpaqueVao &&
        complex3dUniforms
      ) {
        gl.useProgram(this.#complex3dProg);
        gl.bindVertexArray(this.#complex3dOpaqueVao);
        gl.uniformMatrix4fv(this.#complex3dViewProjLoc, false, viewProj);
        gl.uniform4fv(this.#complex3dEyeWireLoc, eyeAndWire);
        gl.uniform4fv(this.#complex3dKeyThemeLoc, keyDirAndTheme);
        gl.uniform4fv(this.#complex3dCfgLoc, complex3dUniforms);
      } else {
        gl.useProgram(this.#surf3dProg);
        gl.bindVertexArray(this.#surfOpaqueVao);
        gl.uniformMatrix4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_viewProj"),
          false,
          viewProj,
        );
        gl.uniform4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_eyeAndWire"),
          eyeAndWire,
        );
        gl.uniform4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_keyDirAndTheme"),
          keyDirAndTheme,
        );
      }
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.0, 1.0);
      gl.depthMask(true);
      gl.drawArrays(gl.TRIANGLES, 0, Math.floor(opaque.length / 13));
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    const drawAaLines = (
      vao: WebGLVertexArrayObject,
      data: Float32Array,
      widthPx: number,
      dashPx: number,
      gapPx: number,
      depthBias: number,
    ) => {
      if (data.length < 14) return;
      gl.useProgram(this.#line3dProg);
      gl.bindVertexArray(vao);
      gl.uniformMatrix4fv(
        gl.getUniformLocation(this.#line3dProg, "u_viewProj"),
        false,
        viewProj,
      );
      gl.uniform4f(
        gl.getUniformLocation(this.#line3dProg, "u_viewAndWidth"),
        cssWidth,
        cssHeight,
        dpr,
        widthPx,
      );
      gl.uniform4f(
        gl.getUniformLocation(this.#line3dProg, "u_dashAndBias"),
        dashPx,
        gapPx,
        depthBias,
        0,
      );
      gl.depthMask(false);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.floor(data.length / 14));
    };

    // 2. Anti-aliased back-wall grids, base lines (frame/curves/quivers/contours), and emphasized axes
    drawAaLines(this.#grid3dVao, gridLines, 1.05, 0, 0, 0.00002);
    drawAaLines(this.#line3dVao, lines, 1.55, 0, 0, 0.00008);
    drawAaLines(this.#axis3dVao, axisLines, 2.65, 0, 0, 0.00018);

    // 3. Translucent surfaces: opaque depth pre-pass + sorted back-to-front color blend
    if (this.#glCachedTransLen > 0) {
      const triVertCount = Math.floor(this.#glCachedTransLen / 13);
      if (scene.meshes.useTranslucentDepthPrepass !== false) {
        gl.useProgram(this.#surf3dProg);
        gl.bindVertexArray(this.#surfTransVao);
        gl.uniformMatrix4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_viewProj"),
          false,
          viewProj,
        );
        gl.uniform4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_eyeAndWire"),
          eyeAndWire,
        );
        gl.uniform4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_keyDirAndTheme"),
          keyDirAndTheme,
        );
        gl.colorMask(false, false, false, false);
        gl.depthMask(true);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.0, 1.0);
        gl.drawArrays(gl.TRIANGLES, 0, triVertCount);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.colorMask(true, true, true, true);
      }
      if (
        useComplex3d &&
        this.#complex3dProg &&
        this.#complex3dTransVao &&
        complex3dUniforms
      ) {
        gl.useProgram(this.#complex3dProg);
        gl.bindVertexArray(this.#complex3dTransVao);
        gl.uniformMatrix4fv(this.#complex3dViewProjLoc, false, viewProj);
        gl.uniform4fv(this.#complex3dEyeWireLoc, eyeAndWire);
        gl.uniform4fv(this.#complex3dKeyThemeLoc, keyDirAndTheme);
        gl.uniform4fv(this.#complex3dCfgLoc, complex3dUniforms);
      } else {
        gl.useProgram(this.#surf3dProg);
        gl.bindVertexArray(this.#surfTransVao);
        gl.uniformMatrix4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_viewProj"),
          false,
          viewProj,
        );
        gl.uniform4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_eyeAndWire"),
          eyeAndWire,
        );
        gl.uniform4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_keyDirAndTheme"),
          keyDirAndTheme,
        );
      }
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, triVertCount);
    }

    // 4. Anti-aliased surface contours & wireframe edges (drawn after surfaces with depth write off)
    drawAaLines(this.#contour3dVao, contourLines, 1.65, 0, 0, 0.00035);

    // 4b. Surface-attached overlays drawn above surfaces without depth occlusion or z-fighting
    if (
      surfOverlayTris.length >= 13 ||
      surfOverlayLines.length >= 14 ||
      surfOverlayAccent.length >= 14
    ) {
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      if (surfOverlayTris.length >= 13) {
        gl.useProgram(this.#surf3dProg);
        gl.bindVertexArray(this.#surfOverlayTriVao);
        gl.uniformMatrix4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_viewProj"),
          false,
          viewProj,
        );
        gl.uniform4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_eyeAndWire"),
          eyeAndWire,
        );
        gl.uniform4fv(
          gl.getUniformLocation(this.#surf3dProg, "u_keyDirAndTheme"),
          keyDirAndTheme,
        );
        gl.drawArrays(gl.TRIANGLES, 0, Math.floor(surfOverlayTris.length / 13));
      }
      drawAaLines(this.#surfOverlayLineVao, surfOverlayLines, 1.65, 0, 0, 0);
      drawAaLines(this.#surfOverlayAccentVao, surfOverlayAccent, 2.55, 0, 0, 0);
      gl.enable(gl.DEPTH_TEST);
    }

    // 5. Inspect/Pick dashed plane projection lines (xy, xz, zy)
    drawAaLines(this.#inspect3dVao, inspectLines, 1.5, 5.5, 4.0, 0.00045);

    // 5. Shared 2D screen-space overlays (projected markers & billboarded labels)
    gl.colorMask(true, true, true, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);

    const overlays = project3dOverlays(scene, viewProj, cssWidth, cssHeight);
    if (overlays.markers.length > 0) {
      const markerData = packMarkerList(overlays.markers);
      gl.useProgram(this.#markerProg);
      gl.bindVertexArray(this.#markerVao);
      gl.uniform2f(
        gl.getUniformLocation(this.#markerProg, "u_resolution"),
        cssWidth,
        cssHeight,
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#markerBuf);
      gl.bufferData(gl.ARRAY_BUFFER, markerData, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, overlays.markers.length);
    }

    const { boxes, quads } = layoutLabelsToQuads(this.#atlas, overlays.labels);
    if (boxes.length > 0) {
      const boxData = packBoxes(boxes);
      gl.useProgram(this.#boxProg);
      gl.bindVertexArray(this.#boxVao);
      gl.uniform2f(
        gl.getUniformLocation(this.#boxProg, "u_resolution"),
        cssWidth,
        cssHeight,
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#boxBuf);
      gl.bufferData(gl.ARRAY_BUFFER, boxData, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, boxes.length);
    }

    if (quads.length > 0) {
      const textData = packTextQuads(quads);
      gl.useProgram(this.#textProg);
      gl.bindVertexArray(this.#textVao);
      gl.uniform2f(
        gl.getUniformLocation(this.#textProg, "u_resolution"),
        cssWidth,
        cssHeight,
      );
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.#atlasTex);
      gl.uniform1i(gl.getUniformLocation(this.#textProg, "u_atlas"), 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#textBuf);
      gl.bufferData(gl.ARRAY_BUFFER, textData, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, quads.length);
    }

    gl.bindVertexArray(null);
  }

  dispose() {
    this.#canvas.removeEventListener("webglcontextlost", this.#onContextLost);
    this.#canvas.removeEventListener(
      "webglcontextrestored",
      this.#onContextRestored,
    );
    const gl = this.#gl;
    gl.deleteProgram(this.#bgProg);
    gl.deleteProgram(this.#fillProg);
    gl.deleteProgram(this.#strokeProg);
    gl.deleteProgram(this.#markerProg);
    gl.deleteProgram(this.#boxProg);
    gl.deleteProgram(this.#textProg);
    gl.deleteProgram(this.#surf3dProg);
    gl.deleteProgram(this.#line3dProg);
    if (this.#complexProg) gl.deleteProgram(this.#complexProg);
    if (this.#complex3dProg) gl.deleteProgram(this.#complex3dProg);
    if (this.#complex3dOpaqueVao)
      gl.deleteVertexArray(this.#complex3dOpaqueVao);
    if (this.#complex3dTransVao) gl.deleteVertexArray(this.#complex3dTransVao);
    gl.deleteVertexArray(this.#surfOpaqueVao);
    gl.deleteVertexArray(this.#surfTransVao);
    gl.deleteVertexArray(this.#grid3dVao);
    gl.deleteVertexArray(this.#line3dVao);
    gl.deleteVertexArray(this.#axis3dVao);
    gl.deleteVertexArray(this.#contour3dVao);
    gl.deleteVertexArray(this.#surfOverlayTriVao);
    gl.deleteVertexArray(this.#surfOverlayLineVao);
    gl.deleteVertexArray(this.#surfOverlayAccentVao);
    gl.deleteVertexArray(this.#inspect3dVao);
    gl.deleteBuffer(this.#cornerQuadBuf);
    gl.deleteBuffer(this.#cornerCenterBuf);
    gl.deleteBuffer(this.#fillBuf);
    gl.deleteBuffer(this.#strokeBuf);
    gl.deleteBuffer(this.#markerBuf);
    gl.deleteBuffer(this.#boxBuf);
    gl.deleteBuffer(this.#textBuf);
    gl.deleteBuffer(this.#surfOpaqueBuf);
    gl.deleteBuffer(this.#surfTransBuf);
    gl.deleteBuffer(this.#grid3dBuf);
    gl.deleteBuffer(this.#line3dBuf);
    gl.deleteBuffer(this.#axis3dBuf);
    gl.deleteBuffer(this.#contour3dBuf);
    gl.deleteBuffer(this.#surfOverlayTriBuf);
    gl.deleteBuffer(this.#surfOverlayLineBuf);
    gl.deleteBuffer(this.#surfOverlayAccentBuf);
    gl.deleteBuffer(this.#inspect3dBuf);
    for (const entry of this.#contourProgs.values())
      gl.deleteProgram(entry.prog);
    this.#contourProgs.clear();
    for (const tex of this.#rampLutTexs.values()) gl.deleteTexture(tex);
    this.#rampLutTexs.clear();
    gl.deleteTexture(this.#atlasTex);
    gl.deleteTexture(this.#heatmapTex);
  }
}

// ============================================================================
// Public Gpu2dPlot Facade (WebGPU primary + WebGL2 fallback, single canvas)
// ============================================================================

export class Gpu2dPlot {
  #canvas: HTMLCanvasElement;
  #backend: GpuBackend | null = null;
  #atlas: GlyphAtlas | null = null;
  #scene: PlotSceneData | null = null;
  #scene3d: Plot3DSceneData | null = null;
  #rafId: number | null = null;
  #dirty = false;
  #disposed = false;
  #cssWidth = 1;
  #cssHeight = 1;
  #dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas;
  }

  async init(): Promise<GpuBackendKind> {
    this.#atlas = createGlyphAtlas();
    this.syncSize();

    try {
      this.#backend = await WebGPUBackend.create(this.#canvas, this.#atlas);
    } catch {
      this.#backend = new WebGL2Backend(this.#canvas, this.#atlas);
    }

    if (this.#disposed) {
      this.#backend.dispose();
      this.#backend = null;
      throw new Error("ShaderPlot2d disposed during init");
    }

    if (this.#scene || this.#scene3d) {
      this.requestRender();
    }
    return this.#backend.kind;
  }

  getBackend(): GpuBackendKind | null {
    return this.#backend?.kind ?? null;
  }

  getCanvas(): HTMLCanvasElement {
    return this.#canvas;
  }

  getSize(): { width: number; height: number; dpr: number } {
    return { width: this.#cssWidth, height: this.#cssHeight, dpr: this.#dpr };
  }

  syncSize(): { width: number; height: number; dpr: number } {
    const rect = this.#canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const backingW = Math.max(1, Math.round(width * dpr));
    const backingH = Math.max(1, Math.round(height * dpr));

    if (this.#canvas.width !== backingW || this.#canvas.height !== backingH) {
      this.#canvas.width = backingW;
      this.#canvas.height = backingH;
    }
    this.#cssWidth = width;
    this.#cssHeight = height;
    this.#dpr = dpr;
    return { width, height, dpr };
  }

  renderScene(scene: PlotSceneData) {
    this.#scene = scene;
    this.#scene3d = null;
    this.requestRender();
  }

  render3DScene(scene: Plot3DSceneData) {
    this.#scene3d = scene;
    this.#scene = null;
    this.requestRender();
  }

  renderNow(): boolean {
    if (this.#disposed || !this.#backend) return false;
    const { width, height, dpr } = this.syncSize();
    if (this.#scene3d) {
      this.#backend.render3D(this.#scene3d, width, height, dpr);
      return true;
    }
    if (this.#scene) {
      const s = this.#scene;
      const scaling = s.transform.axisScaling;
      if (
        s.coordSystem === "cartesian" &&
        isAnyAxisNonlinear2D(scaling) &&
        scaling
      ) {
        const gridStrokes: PlotSceneData["strokes"] = [];
        const dispXMin = -s.transform.offsetX / s.transform.scaleX;
        const dispXMax = (width - s.transform.offsetX) / s.transform.scaleX;
        const dispYMin = (s.transform.offsetY - height) / s.transform.scaleY;
        const dispYMax = s.transform.offsetY / s.transform.scaleY;
        const xTicks = computeScaledAxisTicks(
          dispXMin,
          dispXMax,
          width,
          scaling.x,
          72,
        );
        const yTicks = computeScaledAxisTicks(
          dispYMin,
          dispYMax,
          height,
          scaling.y,
          68,
        );
        for (const tk of xTicks) {
          const sx = tk.displayValue * s.transform.scaleX + s.transform.offsetX;
          if (sx < 0 || sx > width) continue;
          gridStrokes.push({
            x1: sx,
            y1: 0,
            x2: sx,
            y2: height,
            halfWidth: tk.major ? 0.55 : 0.4,
            color: tk.major ? s.theme.majorGrid : s.theme.minorGrid,
          });
        }
        for (const tk of yTicks) {
          const sy = s.transform.offsetY - tk.displayValue * s.transform.scaleY;
          if (sy < 0 || sy > height) continue;
          gridStrokes.push({
            x1: 0,
            y1: sy,
            x2: width,
            y2: sy,
            halfWidth: tk.major ? 0.55 : 0.4,
            color: tk.major ? s.theme.majorGrid : s.theme.minorGrid,
          });
        }
        if (s.axisLayout !== "border") {
          const dzx = mathToDisplay(0, scaling.x);
          const dzy = mathToDisplay(0, scaling.y);
          if (Number.isFinite(dzy)) {
            const oy = s.transform.offsetY - dzy * s.transform.scaleY;
            if (oy >= 0 && oy <= height) {
              gridStrokes.push({
                x1: 0,
                y1: oy,
                x2: width,
                y2: oy,
                halfWidth: 0.75,
                color: s.theme.axis,
              });
            }
          }
          if (Number.isFinite(dzx)) {
            const ox = dzx * s.transform.scaleX + s.transform.offsetX;
            if (ox >= 0 && ox <= width) {
              gridStrokes.push({
                x1: ox,
                y1: 0,
                x2: ox,
                y2: height,
                halfWidth: 0.75,
                color: s.theme.axis,
              });
            }
          }
        }
        this.#backend.render(
          { ...s, strokes: [...gridStrokes, ...s.strokes] },
          width,
          height,
          dpr,
        );
      } else {
        this.#backend.render(s, width, height, dpr);
      }
      return true;
    }
    return false;
  }

  requestRender() {
    if (this.#disposed || this.#dirty) return;
    this.#dirty = true;
    this.#rafId = requestAnimationFrame(() => {
      this.#dirty = false;
      this.#rafId = null;
      this.renderNow();
    });
  }

  async exportPlot(
    format: PlotExportFormat,
    filenameBase = "gpu-plot",
  ): Promise<void> {
    const activeTheme = this.#scene?.theme ?? this.#scene3d?.theme;
    const bgCss = activeTheme
      ? rgbaToOpaqueCss(activeTheme.background)
      : "#ffffff";

    if (format === "svg") {
      const w = Math.max(1, Math.round(this.#cssWidth));
      const h = Math.max(1, Math.round(this.#cssHeight));
      let svgMarkup: string;
      if (this.#scene && !this.#scene.complexDomain && !this.#scene3d) {
        svgMarkup = serializePlotSceneToSvg(this.#scene, w, h);
      } else {
        const pngDataUrl = captureCanvasPngDataUrl(
          this.#canvas,
          () => {
            this.renderNow();
          },
          bgCss,
        );
        if (this.#scene && !this.#scene3d) {
          svgMarkup = serializePlotSceneToSvg(this.#scene, w, h, pngDataUrl);
        } else {
          svgMarkup = [
            `<?xml version="1.0" encoding="UTF-8"?>`,
            `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
            `<rect x="0" y="0" width="${w}" height="${h}" fill="${bgCss}" />`,
            pngDataUrl
              ? `<image href="${pngDataUrl}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" />`
              : "",
            `</svg>`,
          ]
            .filter(Boolean)
            .join("\n");
        }
      }
      const blob = new Blob([svgMarkup], {
        type: "image/svg+xml;charset=utf-8",
      });
      downloadBlob(blob, `${filenameBase}.svg`);
      return;
    }

    const blob = await captureCanvasRasterBlob(
      this.#canvas,
      () => {
        this.renderNow();
      },
      format,
      bgCss,
    );
    downloadBlob(blob, `${filenameBase}.${format}`);
  }

  dispose() {
    this.#disposed = true;
    if (this.#rafId !== null) {
      cancelAnimationFrame(this.#rafId);
      this.#rafId = null;
    }
    this.#backend?.dispose();
    this.#backend = null;
  }
}
