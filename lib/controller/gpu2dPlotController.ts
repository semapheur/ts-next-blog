import {
  createGlyphAtlas,
  layoutLabelsToQuads,
  type GlyphAtlas,
} from "lib/graphing/glyphAtlas"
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
} from "lib/graphing/shaders"
import {
  buildComplexGlslFragment,
  buildComplexWgslShader,
  COMPLEX_GLSL_VS,
  COMPLEX_UNIFORM_BYTES,
  packComplexUniforms,
} from "lib/graphing/complexShaders"
import { niceGridUnit } from "lib/graphing/mathEngine"
import type {
  GpuBackendKind,
  HeatmapGpuData,
  PlotSceneData,
} from "lib/graphing/types"
import { makeProgram, makeShader } from "lib/utils/webgl"

// Minimal WebGPU constants to avoid requiring @webgpu/types
const GPUBufferUsage = {
  VERTEX: 0x0020,
  UNIFORM: 0x0040,
  COPY_DST: 0x0008,
}
const GPUTextureUsage = {
  TEXTURE_BINDING: 0x04,
  COPY_DST: 0x02,
  RENDER_ATTACHMENT: 0x10,
}
const GPUShaderStage = {
  VERTEX: 0x1,
  FRAGMENT: 0x2,
}

interface GpuBackend {
  readonly kind: GpuBackendKind
  render(scene: PlotSceneData, cssWidth: number, cssHeight: number, dpr: number): void
  dispose(): void
}

function packBgUniforms(
  scene: PlotSceneData,
  cssWidth: number,
  cssHeight: number,
  majorX: number,
  majorY: number,
): Float32Array {
  const buf = new Float32Array(40) // 160 bytes (aligned to 16 bytes)
  buf[0] = cssWidth
  buf[1] = cssHeight
  buf[2] = scene.transform.scaleX
  buf[3] = scene.transform.scaleY
  buf[4] = scene.transform.offsetX
  buf[5] = scene.transform.offsetY
  buf[6] = majorX
  buf[7] = majorY
  buf[8] = scene.axisLayout === "border" ? 1 : 0
  buf[9] = scene.showCrosshair && scene.pointerScreen ? 1 : 0
  const chPos = scene.snapHit
    ? { x: scene.snapHit.screenX, y: scene.snapHit.screenY }
    : scene.pointerScreen
  buf[10] = chPos ? chPos.x : -9999
  buf[11] = chPos ? chPos.y : -9999
  buf.set(scene.theme.background, 12)
  buf.set(scene.theme.minorGrid, 16)
  buf.set(scene.theme.majorGrid, 20)
  buf.set(scene.theme.axis, 24)
  buf.set(scene.theme.crosshair, 28)
  buf.set(scene.theme.borderLine, 32)
  buf[36] = scene.heatmap ? 1 : 0
  buf[37] = scene.coordSystem === "polar" ? 1 : 0
  buf[38] = scene.angleUnit === "deg" ? 1 : 0
  return buf
}

function packFillVertices(scene: PlotSceneData): Float32Array {
  const count = scene.integralTriangles.length
  const data = new Float32Array(count * 7)
  for (let i = 0; i < count; i++) {
    const v = scene.integralTriangles[i]
    const off = i * 7
    data[off] = v.x
    data[off + 1] = v.y
    data[off + 2] = v.sign
    data[off + 3] = v.color[0]
    data[off + 4] = v.color[1]
    data[off + 5] = v.color[2]
    data[off + 6] = v.color[3]
  }
  return data
}

function packStrokes(scene: PlotSceneData): Float32Array {
  const count = scene.strokes.length
  const data = new Float32Array(count * 10)
  for (let i = 0; i < count; i++) {
    const s = scene.strokes[i]
    const off = i * 10
    data[off] = s.x1
    data[off + 1] = s.y1
    data[off + 2] = s.x2
    data[off + 3] = s.y2
    data[off + 4] = s.halfWidth
    data[off + 5] = s.dashPeriod ?? 0
    data[off + 6] = s.color[0]
    data[off + 7] = s.color[1]
    data[off + 8] = s.color[2]
    data[off + 9] = s.color[3]
  }
  return data
}

function packMarkers(scene: PlotSceneData): Float32Array {
  const count = scene.markers.length
  const data = new Float32Array(count * 16)
  for (let i = 0; i < count; i++) {
    const m = scene.markers[i]
    const off = i * 16
    data[off] = m.cx
    data[off + 1] = m.cy
    data[off + 2] = m.radius
    data[off + 3] = m.strokeWidth
    data[off + 4] = m.fill[0]
    data[off + 5] = m.fill[1]
    data[off + 6] = m.fill[2]
    data[off + 7] = m.fill[3]
    data[off + 8] = m.stroke[0]
    data[off + 9] = m.stroke[1]
    data[off + 10] = m.stroke[2]
    data[off + 11] = m.stroke[3]
    data[off + 12] = m.shape ?? 0
  }
  return data
}

function packBoxes(
  boxes: ReturnType<typeof layoutLabelsToQuads>["boxes"],
): Float32Array {
  const data = new Float32Array(boxes.length * 8)
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    const off = i * 8
    data[off] = b.x
    data[off + 1] = b.y
    data[off + 2] = b.w
    data[off + 3] = b.h
    data[off + 4] = b.color[0]
    data[off + 5] = b.color[1]
    data[off + 6] = b.color[2]
    data[off + 7] = b.color[3]
  }
  return data
}

function packTextQuads(
  quads: ReturnType<typeof layoutLabelsToQuads>["quads"],
): Float32Array {
  const data = new Float32Array(quads.length * 12)
  for (let i = 0; i < quads.length; i++) {
    const q = quads[i]
    const off = i * 12
    data[off] = q.x
    data[off + 1] = q.y
    data[off + 2] = q.w
    data[off + 3] = q.h
    data[off + 4] = q.u0
    data[off + 5] = q.v0
    data[off + 6] = q.u1
    data[off + 7] = q.v1
    data[off + 8] = q.color[0]
    data[off + 9] = q.color[1]
    data[off + 10] = q.color[2]
    data[off + 11] = q.color[3]
  }
  return data
}

// ============================================================================
// WebGPU Backend (WGSL)
// ============================================================================

class WebGPUBackend implements GpuBackend {
  readonly kind: GpuBackendKind = "webgpu"
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #device: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #context: any
  #format: string
  #atlas: GlyphAtlas

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #sampler: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #atlasTexture: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #heatmapTexture: any
  #heatmapSize = { width: 1, height: 1 }
  #lastHeatmapRef: HeatmapGpuData | null = null

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #bgUniformBuffer: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #screenUniformBuffer: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #bgBindGroupLayout: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #bgBindGroup: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #screenBindGroup: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #textBindGroup: any

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #bgPipeline: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #fillPipeline: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #strokePipeline: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #markerPipeline: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #boxPipeline: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #textPipeline: any

  // Cached complex domain-coloring pipeline (reuses device, context, and overlay passes)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complexUniformBuffer: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complexBindGroupLayout: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complexBindGroup: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #complexPipeline: any
  #complexExprKey: string | null = null

  #fillBuf = { buf: null as any, bytes: 0 }
  #strokeBuf = { buf: null as any, bytes: 0 }
  #markerBuf = { buf: null as any, bytes: 0 }
  #boxBuf = { buf: null as any, bytes: 0 }
  #textBuf = { buf: null as any, bytes: 0 }

  private constructor(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    device: any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    context: any,
    format: string,
    atlas: GlyphAtlas,
  ) {
    this.#device = device
    this.#context = context
    this.#format = format
    this.#atlas = atlas
    this.#initResources()
  }

  static async create(
    canvas: HTMLCanvasElement,
    atlas: GlyphAtlas,
  ): Promise<WebGPUBackend> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nav = navigator as Navigator & { gpu?: any }
    if (!nav.gpu) {
      throw new Error("WebGPU not supported")
    }
    // Request adapter & device BEFORE calling canvas.getContext("webgpu") so a
    // failed WebGPU probe never locks the canvas context away from WebGL2.
    const adapter = await nav.gpu.requestAdapter()
    if (!adapter) {
      throw new Error("No WebGPU adapter available")
    }
    const device = await adapter.requestDevice()
    if (!device) {
      throw new Error("Unable to acquire WebGPU device")
    }
    const context = canvas.getContext("webgpu")
    if (!context) {
      throw new Error("Unable to acquire WebGPU canvas context")
    }
    const format = nav.gpu.getPreferredCanvasFormat()
    context.configure({
      device,
      format,
      alphaMode: "opaque",
    })
    return new WebGPUBackend(device, context, format, atlas)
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
    }
  }

  #initResources() {
    const dev = this.#device
    this.#sampler = dev.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
    })

    // Upload glyph atlas texture
    this.#atlasTexture = dev.createTexture({
      size: [this.#atlas.width, this.#atlas.height],
      format: "rgba8unorm",
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    })
    dev.queue.copyExternalImageToTexture(
      { source: this.#atlas.canvas },
      { texture: this.#atlasTexture },
      [this.#atlas.width, this.#atlas.height],
    )

    // Dummy 1x1 heatmap texture
    this.#heatmapTexture = dev.createTexture({
      size: [1, 1],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    })
    dev.queue.writeTexture(
      { texture: this.#heatmapTexture },
      new Uint8Array([0, 0, 0, 0]),
      { bytesPerRow: 4 },
      [1, 1],
    )

    this.#bgUniformBuffer = dev.createBuffer({
      size: 160,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    this.#screenUniformBuffer = dev.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    this.#complexUniformBuffer = dev.createBuffer({
      size: COMPLEX_UNIFORM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    this.#complexBindGroupLayout = dev.createBindGroupLayout({
      label: "complex-domain-bgl",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
      ],
    })
    this.#complexBindGroup = dev.createBindGroup({
      label: "complex-domain-bg",
      layout: this.#complexBindGroupLayout,
      entries: [{ binding: 0, resource: { buffer: this.#complexUniformBuffer } }],
    })

    const blend = this.#blendState()

    // Background + grid + axes + heatmap pipeline
    const bgMod = dev.createShaderModule({ code: WGSL_BG_GRID })
    this.#bgPipeline = dev.createRenderPipeline({
      layout: "auto",
      vertex: { module: bgMod, entryPoint: "vs_main" },
      fragment: {
        module: bgMod,
        entryPoint: "fs_main",
        targets: [{ format: this.#format }],
      },
      primitive: { topology: "triangle-list" },
    })
    this.#bgBindGroupLayout = this.#bgPipeline.getBindGroupLayout(0)
    this.#rebuildBgBindGroup()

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
    })
    const screenPipelineLayout = dev.createPipelineLayout({
      label: "screen-uniforms-layout",
      bindGroupLayouts: [screenBindGroupLayout],
    })
    this.#screenBindGroup = dev.createBindGroup({
      label: "screen-uniforms-bg",
      layout: screenBindGroupLayout,
      entries: [{ binding: 0, resource: { buffer: this.#screenUniformBuffer } }],
    })

    // Integral fill pipeline
    const fillMod = dev.createShaderModule({ code: WGSL_FILL })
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
    })

    // Instanced SDF stroke pipeline
    const strokeMod = dev.createShaderModule({ code: WGSL_STROKE })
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
    })

    // Instanced SDF circle markers pipeline
    const markerMod = dev.createShaderModule({ code: WGSL_MARKER })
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
    })

    // Instanced label box backing pipeline
    const boxMod = dev.createShaderModule({ code: WGSL_BOX })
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
    })

    // Instanced glyph atlas text pipeline
    const textMod = dev.createShaderModule({ code: WGSL_TEXT })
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
    })
    this.#textBindGroup = dev.createBindGroup({
      layout: this.#textPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.#screenUniformBuffer } },
        { binding: 1, resource: this.#sampler },
        { binding: 2, resource: this.#atlasTexture.createView() },
      ],
    })
  }

  #rebuildBgBindGroup() {
    this.#bgBindGroup = this.#device.createBindGroup({
      layout: this.#bgBindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: this.#bgUniformBuffer } },
        { binding: 1, resource: this.#sampler },
        { binding: 2, resource: this.#heatmapTexture.createView() },
      ],
    })
  }

  #uploadBuffer(slot: { buf: any; bytes: number }, data: Float32Array) {
    if (data.byteLength === 0) return
    if (!slot.buf || data.byteLength > slot.bytes) {
      slot.buf?.destroy()
      const nextBytes = Math.max(256, 2 ** Math.ceil(Math.log2(data.byteLength)))
      slot.buf = this.#device.createBuffer({
        size: nextBytes,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      })
      slot.bytes = nextBytes
    }
    this.#device.queue.writeBuffer(slot.buf, 0, data)
  }

  #syncHeatmap(heatmap: HeatmapGpuData | null) {
    if (!heatmap || heatmap === this.#lastHeatmapRef) return
    this.#lastHeatmapRef = heatmap
    if (
      heatmap.width !== this.#heatmapSize.width ||
      heatmap.height !== this.#heatmapSize.height
    ) {
      this.#heatmapTexture?.destroy()
      this.#heatmapTexture = this.#device.createTexture({
        size: [heatmap.width, heatmap.height],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      })
      this.#heatmapSize = { width: heatmap.width, height: heatmap.height }
      this.#rebuildBgBindGroup()
    }
    this.#device.queue.writeTexture(
      { texture: this.#heatmapTexture },
      heatmap.data,
      { bytesPerRow: heatmap.width * 4 },
      [heatmap.width, heatmap.height],
    )
  }

  render(scene: PlotSceneData, cssWidth: number, cssHeight: number) {
    const dev = this.#device
    const complexDomain = scene.complexDomain ?? null
    if (!complexDomain) {
      this.#syncHeatmap(scene.heatmap)
    }

    const isPolar = scene.coordSystem === "polar"
    const polarMajor = niceGridUnit(68 / Math.sqrt(scene.transform.scaleX * scene.transform.scaleY))
    const majorX = isPolar ? polarMajor : niceGridUnit(68 / scene.transform.scaleX)
    const majorY = isPolar ? polarMajor : niceGridUnit(68 / scene.transform.scaleY)

    if (complexDomain) {
      if (this.#complexExprKey !== complexDomain.exprKey || !this.#complexPipeline) {
        try {
          const code = buildComplexWgslShader(complexDomain.wgslExpr)
          const mod = dev.createShaderModule({ code })
          const layout = dev.createPipelineLayout({
            label: "complex-domain-layout",
            bindGroupLayouts: [this.#complexBindGroupLayout],
          })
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
          })
          this.#complexExprKey = complexDomain.exprKey
        } catch (err) {
          console.error("Failed to compile WGSL complex shader:", err)
        }
      }
      dev.queue.writeBuffer(
        this.#complexUniformBuffer,
        0,
        packComplexUniforms(
          scene,
          cssWidth,
          cssHeight,
          majorX,
          majorY,
          complexDomain.config,
          complexDomain.knownNonHolomorphic,
        ),
      )
    } else {
      dev.queue.writeBuffer(
        this.#bgUniformBuffer,
        0,
        packBgUniforms(scene, cssWidth, cssHeight, majorX, majorY),
      )
    }
    dev.queue.writeBuffer(
      this.#screenUniformBuffer,
      0,
      new Float32Array([cssWidth, cssHeight, 0, 0]),
    )

    const fillData = packFillVertices(scene)
    const strokeData = packStrokes(scene)
    const markerData = packMarkers(scene)
    const { boxes, quads } = layoutLabelsToQuads(this.#atlas, scene.labels)
    const boxData = packBoxes(boxes)
    const textData = packTextQuads(quads)

    this.#uploadBuffer(this.#fillBuf, fillData)
    this.#uploadBuffer(this.#strokeBuf, strokeData)
    this.#uploadBuffer(this.#markerBuf, markerData)
    this.#uploadBuffer(this.#boxBuf, boxData)
    this.#uploadBuffer(this.#textBuf, textData)

    const encoder = dev.createCommandEncoder()
    const view = this.#context.getCurrentTexture().createView()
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
    })

    // 1. Background (complex domain-coloring OR standard grid/axes/heatmap)
    if (complexDomain && this.#complexPipeline) {
      pass.setPipeline(this.#complexPipeline)
      pass.setBindGroup(0, this.#complexBindGroup)
      pass.draw(6)
    } else {
      pass.setPipeline(this.#bgPipeline)
      pass.setBindGroup(0, this.#bgBindGroup)
      pass.draw(6)
    }

    // 2. Definite integral fills
    if (scene.integralTriangles.length > 0 && this.#fillBuf.buf) {
      pass.setPipeline(this.#fillPipeline)
      pass.setBindGroup(0, this.#screenBindGroup)
      pass.setVertexBuffer(0, this.#fillBuf.buf)
      pass.draw(scene.integralTriangles.length)
    }

    // 3. Curves, tangents, contours, quivers, tick marks
    if (scene.strokes.length > 0 && this.#strokeBuf.buf) {
      pass.setPipeline(this.#strokePipeline)
      pass.setBindGroup(0, this.#screenBindGroup)
      pass.setVertexBuffer(0, this.#strokeBuf.buf)
      pass.draw(6, scene.strokes.length)
    }

    // 4. Handles and snap highlight rings
    if (scene.markers.length > 0 && this.#markerBuf.buf) {
      pass.setPipeline(this.#markerPipeline)
      pass.setBindGroup(0, this.#screenBindGroup)
      pass.setVertexBuffer(0, this.#markerBuf.buf)
      pass.draw(6, scene.markers.length)
    }

    // 5. Label backing boxes
    if (boxes.length > 0 && this.#boxBuf.buf) {
      pass.setPipeline(this.#boxPipeline)
      pass.setBindGroup(0, this.#screenBindGroup)
      pass.setVertexBuffer(0, this.#boxBuf.buf)
      pass.draw(6, boxes.length)
    }

    // 6. GPU glyph-atlas labels
    if (quads.length > 0 && this.#textBuf.buf) {
      pass.setPipeline(this.#textPipeline)
      pass.setBindGroup(0, this.#textBindGroup)
      pass.setVertexBuffer(0, this.#textBuf.buf)
      pass.draw(6, quads.length)
    }

    pass.end()
    dev.queue.submit([encoder.finish()])
  }

  dispose() {
    this.#fillBuf.buf?.destroy()
    this.#strokeBuf.buf?.destroy()
    this.#markerBuf.buf?.destroy()
    this.#boxBuf.buf?.destroy()
    this.#textBuf.buf?.destroy()
    this.#bgUniformBuffer?.destroy()
    this.#screenUniformBuffer?.destroy()
    this.#complexUniformBuffer?.destroy()
    this.#atlasTexture?.destroy()
    this.#heatmapTexture?.destroy()
    this.#device?.destroy?.()
  }
}

// ============================================================================
// WebGL2 Fallback Backend (GLSL ES 3.00)
// ============================================================================

class WebGL2Backend implements GpuBackend {
  readonly kind: GpuBackendKind = "webgl2"
  #gl: WebGL2RenderingContext
  #atlas: GlyphAtlas

  #bgProg: WebGLProgram
  #fillProg: WebGLProgram
  #strokeProg: WebGLProgram
  #markerProg: WebGLProgram
  #boxProg: WebGLProgram
  #textProg: WebGLProgram

  #bgVao: WebGLVertexArrayObject
  #fillVao: WebGLVertexArrayObject
  #strokeVao: WebGLVertexArrayObject
  #markerVao: WebGLVertexArrayObject
  #boxVao: WebGLVertexArrayObject
  #textVao: WebGLVertexArrayObject

  #cornerQuadBuf: WebGLBuffer
  #cornerCenterBuf: WebGLBuffer
  #fillBuf: WebGLBuffer
  #strokeBuf: WebGLBuffer
  #markerBuf: WebGLBuffer
  #boxBuf: WebGLBuffer
  #textBuf: WebGLBuffer

  #atlasTex: WebGLTexture
  #heatmapTex: WebGLTexture
  #lastHeatmapRef: HeatmapGpuData | null = null

  // Cached complex domain-coloring GLSL program (reuses #bgVao quad)
  #complexProg: WebGLProgram | null = null
  #complexDataLoc: WebGLUniformLocation | null = null
  #complexExprKey: string | null = null

  constructor(canvas: HTMLCanvasElement, atlas: GlyphAtlas) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false })
    if (!gl) {
      throw new Error("Unable to initialize WebGPU or WebGL2 contexts")
    }
    this.#gl = gl
    this.#atlas = atlas

    const compile = (vs: string, fs: string): WebGLProgram => {
      const v = makeShader(gl, gl.VERTEX_SHADER, vs)
      const f = makeShader(gl, gl.FRAGMENT_SHADER, fs)
      if (!v || !f) throw new Error("Failed to compile WebGL2 shader")
      const p = makeProgram(gl, v, f)
      if (!p) throw new Error("Failed to link WebGL2 program")
      return p
    }

    this.#bgProg = compile(GLSL_BG_VS, GLSL_BG_FS)
    this.#fillProg = compile(GLSL_FILL_VS, GLSL_FILL_FS)
    this.#strokeProg = compile(GLSL_STROKE_VS, GLSL_STROKE_FS)
    this.#markerProg = compile(GLSL_MARKER_VS, GLSL_MARKER_FS)
    this.#boxProg = compile(GLSL_BOX_VS, GLSL_BOX_FS)
    this.#textProg = compile(GLSL_TEXT_VS, GLSL_TEXT_FS)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

    // Fullscreen quad VAO
    this.#bgVao = gl.createVertexArray()!
    gl.bindVertexArray(this.#bgVao)
    const fsBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, fsBuf)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    )
    const bgPosLoc = gl.getAttribLocation(this.#bgProg, "a_position")
    gl.enableVertexAttribArray(bgPosLoc)
    gl.vertexAttribPointer(bgPosLoc, 2, gl.FLOAT, false, 0, 0)

    // Shared instanced quad corner buffer [0..1] x [0..1]
    this.#cornerQuadBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerQuadBuf)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
      gl.STATIC_DRAW,
    )

    // Shared centered corner buffer [-1..1] x [-1..1]
    this.#cornerCenterBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerCenterBuf)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    )

    // Fill VAO
    this.#fillVao = gl.createVertexArray()!
    gl.bindVertexArray(this.#fillVao)
    this.#fillBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#fillBuf)
    const fPos = gl.getAttribLocation(this.#fillProg, "a_pos")
    const fSign = gl.getAttribLocation(this.#fillProg, "a_sign")
    const fCol = gl.getAttribLocation(this.#fillProg, "a_color")
    gl.enableVertexAttribArray(fPos)
    gl.vertexAttribPointer(fPos, 2, gl.FLOAT, false, 28, 0)
    gl.enableVertexAttribArray(fSign)
    gl.vertexAttribPointer(fSign, 1, gl.FLOAT, false, 28, 8)
    gl.enableVertexAttribArray(fCol)
    gl.vertexAttribPointer(fCol, 4, gl.FLOAT, false, 28, 12)

    // Stroke VAO
    this.#strokeVao = gl.createVertexArray()!
    gl.bindVertexArray(this.#strokeVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerQuadBuf)
    const sCorner = gl.getAttribLocation(this.#strokeProg, "a_corner")
    gl.enableVertexAttribArray(sCorner)
    // Stroke uses y in [-1, 1] and x in [0, 1] — remap via dedicated buffer
    const strokeCornerBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, strokeCornerBuf)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, -1, 1, -1, 0, 1, 0, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    )
    gl.vertexAttribPointer(sCorner, 2, gl.FLOAT, false, 0, 0)

    this.#strokeBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#strokeBuf)
    const bindInst = (
      prog: WebGLProgram,
      name: string,
      size: number,
      stride: number,
      offset: number,
    ) => {
      const loc = gl.getAttribLocation(prog, name)
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset)
      gl.vertexAttribDivisor(loc, 1)
    }
    bindInst(this.#strokeProg, "a_p0", 2, 40, 0)
    bindInst(this.#strokeProg, "a_p1", 2, 40, 8)
    bindInst(this.#strokeProg, "a_halfWidth", 1, 40, 16)
    bindInst(this.#strokeProg, "a_dashPeriod", 1, 40, 20)
    bindInst(this.#strokeProg, "a_color", 4, 40, 24)

    // Marker VAO
    this.#markerVao = gl.createVertexArray()!
    gl.bindVertexArray(this.#markerVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerCenterBuf)
    const mCorner = gl.getAttribLocation(this.#markerProg, "a_corner")
    gl.enableVertexAttribArray(mCorner)
    gl.vertexAttribPointer(mCorner, 2, gl.FLOAT, false, 0, 0)
    this.#markerBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#markerBuf)
    bindInst(this.#markerProg, "a_center", 2, 64, 0)
    bindInst(this.#markerProg, "a_radius", 1, 64, 8)
    bindInst(this.#markerProg, "a_strokeWidth", 1, 64, 12)
    bindInst(this.#markerProg, "a_fill", 4, 64, 16)
    bindInst(this.#markerProg, "a_stroke", 4, 64, 32)
    bindInst(this.#markerProg, "a_shape", 1, 64, 48)

    // Box VAO
    this.#boxVao = gl.createVertexArray()!
    gl.bindVertexArray(this.#boxVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerQuadBuf)
    const bCorner = gl.getAttribLocation(this.#boxProg, "a_corner")
    gl.enableVertexAttribArray(bCorner)
    gl.vertexAttribPointer(bCorner, 2, gl.FLOAT, false, 0, 0)
    this.#boxBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#boxBuf)
    bindInst(this.#boxProg, "a_rect", 4, 32, 0)
    bindInst(this.#boxProg, "a_color", 4, 32, 16)

    // Text VAO
    this.#textVao = gl.createVertexArray()!
    gl.bindVertexArray(this.#textVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cornerQuadBuf)
    const tCorner = gl.getAttribLocation(this.#textProg, "a_corner")
    gl.enableVertexAttribArray(tCorner)
    gl.vertexAttribPointer(tCorner, 2, gl.FLOAT, false, 0, 0)
    this.#textBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#textBuf)
    bindInst(this.#textProg, "a_rect", 4, 48, 0)
    bindInst(this.#textProg, "a_uvRect", 4, 48, 16)
    bindInst(this.#textProg, "a_color", 4, 48, 32)

    // Atlas texture
    this.#atlasTex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.#atlasTex)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.#atlas.canvas,
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    // Heatmap texture
    this.#heatmapTex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.#heatmapTex)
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
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    gl.bindVertexArray(null)
  }

  #syncHeatmap(heatmap: HeatmapGpuData | null) {
    if (!heatmap || heatmap === this.#lastHeatmapRef) return
    this.#lastHeatmapRef = heatmap
    const gl = this.#gl
    gl.bindTexture(gl.TEXTURE_2D, this.#heatmapTex)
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
    )
  }

  render(scene: PlotSceneData, cssWidth: number, cssHeight: number, dpr: number) {
    const gl = this.#gl
    const complexDomain = scene.complexDomain ?? null
    if (!complexDomain) {
      this.#syncHeatmap(scene.heatmap)
    }

    const bw = Math.max(1, Math.round(cssWidth * dpr))
    const bh = Math.max(1, Math.round(cssHeight * dpr))
    gl.viewport(0, 0, bw, bh)
    gl.clearColor(
      scene.theme.background[0],
      scene.theme.background[1],
      scene.theme.background[2],
      1,
    )
    gl.clear(gl.COLOR_BUFFER_BIT)

    const isPolar = scene.coordSystem === "polar"
    const polarMajor = niceGridUnit(68 / Math.sqrt(scene.transform.scaleX * scene.transform.scaleY))
    const majorX = isPolar ? polarMajor : niceGridUnit(68 / scene.transform.scaleX)
    const majorY = isPolar ? polarMajor : niceGridUnit(68 / scene.transform.scaleY)
    const chPos = scene.snapHit
      ? { x: scene.snapHit.screenX, y: scene.snapHit.screenY }
      : scene.pointerScreen

    // 1. Background (complex domain-coloring OR standard grid/axes/heatmap)
    if (complexDomain) {
      if (this.#complexExprKey !== complexDomain.exprKey || !this.#complexProg) {
        const fs = makeShader(gl, gl.FRAGMENT_SHADER, buildComplexGlslFragment(complexDomain.glslExpr))
        const vs = makeShader(gl, gl.VERTEX_SHADER, COMPLEX_GLSL_VS)
        if (vs && fs) {
          const nextProg = makeProgram(gl, vs, fs)
          if (nextProg) {
            if (this.#complexProg) gl.deleteProgram(this.#complexProg)
            this.#complexProg = nextProg
            this.#complexDataLoc = gl.getUniformLocation(nextProg, "u_data")
            this.#complexExprKey = complexDomain.exprKey
          }
        }
      }
      if (this.#complexProg) {
        gl.useProgram(this.#complexProg)
        gl.bindVertexArray(this.#bgVao)
        if (this.#complexDataLoc) {
          gl.uniform4fv(
            this.#complexDataLoc,
            packComplexUniforms(
              scene,
              cssWidth,
              cssHeight,
              majorX,
              majorY,
              complexDomain.config,
              complexDomain.knownNonHolomorphic,
            ),
          )
        }
        gl.drawArrays(gl.TRIANGLES, 0, 6)
      }
    } else {
      gl.useProgram(this.#bgProg)
      gl.bindVertexArray(this.#bgVao)
      gl.uniform2f(gl.getUniformLocation(this.#bgProg, "u_resolution"), cssWidth, cssHeight)
      gl.uniform2f(
        gl.getUniformLocation(this.#bgProg, "u_scale"),
        scene.transform.scaleX,
        scene.transform.scaleY,
      )
      gl.uniform2f(
        gl.getUniformLocation(this.#bgProg, "u_translate"),
        scene.transform.offsetX,
        scene.transform.offsetY,
      )
      gl.uniform2f(gl.getUniformLocation(this.#bgProg, "u_majorUnit"), majorX, majorY)
      gl.uniform4f(
        gl.getUniformLocation(this.#bgProg, "u_flags"),
        scene.axisLayout === "border" ? 1 : 0,
        scene.showCrosshair && chPos ? 1 : 0,
        chPos ? chPos.x : -9999,
        chPos ? chPos.y : -9999,
      )
      gl.uniform4fv(gl.getUniformLocation(this.#bgProg, "u_bgColor"), scene.theme.background)
      gl.uniform4fv(gl.getUniformLocation(this.#bgProg, "u_minorColor"), scene.theme.minorGrid)
      gl.uniform4fv(gl.getUniformLocation(this.#bgProg, "u_majorColor"), scene.theme.majorGrid)
      gl.uniform4fv(gl.getUniformLocation(this.#bgProg, "u_axisColor"), scene.theme.axis)
      gl.uniform4fv(gl.getUniformLocation(this.#bgProg, "u_crosshairColor"), scene.theme.crosshair)
      gl.uniform4fv(gl.getUniformLocation(this.#bgProg, "u_borderColor"), scene.theme.borderLine)
      gl.uniform4f(
        gl.getUniformLocation(this.#bgProg, "u_heatmapParams"),
        scene.heatmap ? 1 : 0,
        isPolar ? 1 : 0,
        scene.angleUnit === "deg" ? 1 : 0,
        0,
      )
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.#heatmapTex)
      gl.uniform1i(gl.getUniformLocation(this.#bgProg, "u_heatmap"), 0)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }

    // 2. Integral fill triangles
    if (scene.integralTriangles.length > 0) {
      const fillData = packFillVertices(scene)
      gl.useProgram(this.#fillProg)
      gl.bindVertexArray(this.#fillVao)
      gl.uniform2f(gl.getUniformLocation(this.#fillProg, "u_resolution"), cssWidth, cssHeight)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#fillBuf)
      gl.bufferData(gl.ARRAY_BUFFER, fillData, gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.TRIANGLES, 0, scene.integralTriangles.length)
    }

    // 3. Instanced SDF strokes
    if (scene.strokes.length > 0) {
      const strokeData = packStrokes(scene)
      gl.useProgram(this.#strokeProg)
      gl.bindVertexArray(this.#strokeVao)
      gl.uniform2f(gl.getUniformLocation(this.#strokeProg, "u_resolution"), cssWidth, cssHeight)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#strokeBuf)
      gl.bufferData(gl.ARRAY_BUFFER, strokeData, gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, scene.strokes.length)
    }

    // 4. Instanced SDF circle markers
    if (scene.markers.length > 0) {
      const markerData = packMarkers(scene)
      gl.useProgram(this.#markerProg)
      gl.bindVertexArray(this.#markerVao)
      gl.uniform2f(gl.getUniformLocation(this.#markerProg, "u_resolution"), cssWidth, cssHeight)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#markerBuf)
      gl.bufferData(gl.ARRAY_BUFFER, markerData, gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, scene.markers.length)
    }

    // 5. Label backing boxes & 6. GPU glyph-atlas labels
    const { boxes, quads } = layoutLabelsToQuads(this.#atlas, scene.labels)
    if (boxes.length > 0) {
      const boxData = packBoxes(boxes)
      gl.useProgram(this.#boxProg)
      gl.bindVertexArray(this.#boxVao)
      gl.uniform2f(gl.getUniformLocation(this.#boxProg, "u_resolution"), cssWidth, cssHeight)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#boxBuf)
      gl.bufferData(gl.ARRAY_BUFFER, boxData, gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, boxes.length)
    }

    if (quads.length > 0) {
      const textData = packTextQuads(quads)
      gl.useProgram(this.#textProg)
      gl.bindVertexArray(this.#textVao)
      gl.uniform2f(gl.getUniformLocation(this.#textProg, "u_resolution"), cssWidth, cssHeight)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.#atlasTex)
      gl.uniform1i(gl.getUniformLocation(this.#textProg, "u_atlas"), 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#textBuf)
      gl.bufferData(gl.ARRAY_BUFFER, textData, gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, quads.length)
    }

    gl.bindVertexArray(null)
  }

  dispose() {
    const gl = this.#gl
    gl.deleteProgram(this.#bgProg)
    gl.deleteProgram(this.#fillProg)
    gl.deleteProgram(this.#strokeProg)
    gl.deleteProgram(this.#markerProg)
    gl.deleteProgram(this.#boxProg)
    gl.deleteProgram(this.#textProg)
    if (this.#complexProg) gl.deleteProgram(this.#complexProg)
    gl.deleteBuffer(this.#cornerQuadBuf)
    gl.deleteBuffer(this.#cornerCenterBuf)
    gl.deleteBuffer(this.#fillBuf)
    gl.deleteBuffer(this.#strokeBuf)
    gl.deleteBuffer(this.#markerBuf)
    gl.deleteBuffer(this.#boxBuf)
    gl.deleteBuffer(this.#textBuf)
    gl.deleteTexture(this.#atlasTex)
    gl.deleteTexture(this.#heatmapTex)
  }
}

// ============================================================================
// Public Gpu2dPlot Facade (WebGPU primary + WebGL2 fallback, single canvas)
// ============================================================================

export class Gpu2dPlot {
  #canvas: HTMLCanvasElement
  #backend: GpuBackend | null = null
  #atlas: GlyphAtlas | null = null
  #scene: PlotSceneData | null = null
  #rafId: number | null = null
  #dirty = false
  #disposed = false
  #cssWidth = 1
  #cssHeight = 1
  #dpr = 1

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas
  }

  async init(): Promise<GpuBackendKind> {
    this.#atlas = createGlyphAtlas()
    this.syncSize()

    try {
      this.#backend = await WebGPUBackend.create(this.#canvas, this.#atlas)
    } catch {
      this.#backend = new WebGL2Backend(this.#canvas, this.#atlas)
    }

    if (this.#disposed) {
      this.#backend.dispose()
      this.#backend = null
      throw new Error("ShaderPlot2d disposed during init")
    }

    if (this.#scene) {
      this.requestRender()
    }
    return this.#backend.kind
  }

  getBackend(): GpuBackendKind | null {
    return this.#backend?.kind ?? null
  }

  getCanvas(): HTMLCanvasElement {
    return this.#canvas
  }

  getSize(): { width: number; height: number; dpr: number } {
    return { width: this.#cssWidth, height: this.#cssHeight, dpr: this.#dpr }
  }

  syncSize(): { width: number; height: number; dpr: number } {
    const rect = this.#canvas.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.max(1, Math.round(rect.width))
    const height = Math.max(1, Math.round(rect.height))
    const backingW = Math.max(1, Math.round(width * dpr))
    const backingH = Math.max(1, Math.round(height * dpr))

    if (this.#canvas.width !== backingW || this.#canvas.height !== backingH) {
      this.#canvas.width = backingW
      this.#canvas.height = backingH
    }
    this.#cssWidth = width
    this.#cssHeight = height
    this.#dpr = dpr
    return { width, height, dpr }
  }

  renderScene(scene: PlotSceneData) {
    this.#scene = scene
    this.requestRender()
  }

  requestRender() {
    if (this.#disposed || this.#dirty) return
    this.#dirty = true
    this.#rafId = requestAnimationFrame(() => {
      this.#dirty = false
      this.#rafId = null
      if (this.#disposed || !this.#backend || !this.#scene) return
      const { width, height, dpr } = this.syncSize()
      this.#backend.render(this.#scene, width, height, dpr)
    })
  }

  dispose() {
    this.#disposed = true
    if (this.#rafId !== null) {
      cancelAnimationFrame(this.#rafId)
      this.#rafId = null
    }
    this.#backend?.dispose()
    this.#backend = null
  }
}
