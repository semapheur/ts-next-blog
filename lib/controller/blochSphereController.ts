import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type {
  BlochVec3,
  PlaybackCursorSnapshot,
  SequenceEvaluation,
} from "lib/quantum/blochMath";

export type CameraPreset3D = "iso" | "x" | "y" | "z" | "top";

export interface TrajectoryNodePick {
  kind: "initial" | "step";
  stepIndex: number | null;
  cursor: number;
  label: string;
  bloch: BlochVec3;
  screenX: number;
  screenY: number;
}

export interface BlochSceneOptions {
  showGrid: boolean;
  showAxisLabels: boolean;
  showTrajectories: boolean;
  showRotationAxis: boolean;
  showProjection: boolean;
  inspectedCursor: number | null;
  activeStepIndex: number | null;
}

interface ControllerCallbacks {
  onSelectNode?: (pick: TrajectoryNodePick) => void;
  onHoverNode?: (pick: TrajectoryNodePick | null) => void;
  onContextLost?: (lost: boolean) => void;
}

interface ControllerInit {
  wrapper: HTMLDivElement;
  canvas: HTMLCanvasElement;
  callbacks?: ControllerCallbacks;
}

// Reusable math scratchpad (zero GC inside animation loop)
const _upY = new THREE.Vector3(0, 1, 0);
const _dirVec = new THREE.Vector3();
const _axisVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _camTargetPos = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _projVec = new THREE.Vector3();

const CAMERA_DISTANCE = 2.65;
const SPHERE_RADIUS = 1.0;
const ARC_RADIUS = 1.006;
const INTERACTIVE_LAYER = 1;

/**
 * Standard physics Bloch (rx, ry, rz) -> Three.js right-handed Y-up (sceneX, sceneY, sceneZ):
 * |0⟩  (0, 0, +1) -> (0, +1, 0)  [+Y]
 * |+⟩  (+1, 0, 0) -> (0, 0, +1)  [+Z]
 * |+i⟩ (0, +1, 0) -> (+1, 0, 0)  [+X]
 * Cross product: (+Z) x (+X) = (+Y)  <=>  |+⟩ x |+i⟩ = |0⟩
 */
export function blochToScene(
  bloch: BlochVec3,
  out = new THREE.Vector3(),
): THREE.Vector3 {
  return out.set(bloch[1], bloch[2], bloch[0]);
}

function detectSoftwareGl(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] })
      .material;
    if (mat) {
      const list = Array.isArray(mat) ? mat : [mat];
      for (const m of list) {
        const spriteMat = m as THREE.SpriteMaterial;
        if (spriteMat.map) spriteMat.map.dispose();
        m.dispose();
      }
    }
  });
}

export class BlochSphereController {
  #wrapper: HTMLDivElement;
  #canvas: HTMLCanvasElement;
  #callbacks: ControllerCallbacks;

  #isSoftwareGl: boolean;
  #renderer: THREE.WebGLRenderer;
  #scene = new THREE.Scene();
  #camera: THREE.PerspectiveCamera;
  #controls: OrbitControls;
  #pmremEnv: THREE.WebGLRenderTarget | null = null;
  #resizeObserver: ResizeObserver;

  #staticGroup = new THREE.Group();
  #gridGroup = new THREE.Group();
  #labelsGroup = new THREE.Group();
  #trajectoryGroup = new THREE.Group();
  #stateVectorGroup = new THREE.Group();
  #rotationAxisGroup = new THREE.Group();
  #projectionGroup = new THREE.Group();

  #cursorBead!: THREE.Mesh;
  #projectionLine!: THREE.Line;
  #projectionDot!: THREE.Mesh;
  #axisRingMesh!: THREE.Mesh;
  #axisLine!: THREE.Line;
  #interactiveNodes: THREE.Object3D[] = [];

  #raycaster = new THREE.Raycaster();
  #lastHoverTs = 0;
  #pointerDownPos: { x: number; y: number } | null = null;

  #frameId = 0;
  #isTimeoutFrame = false;
  #renderBusy = false;
  #renderDirty = false;
  #needsContinuousRender = false;
  #camAnimating = false;
  #camDesiredPos = new THREE.Vector3(1.55, 1.32, 1.65);
  #lastFrameTime = 0;

  #options: BlochSceneOptions = {
    showGrid: true,
    showAxisLabels: true,
    showTrajectories: true,
    showRotationAxis: true,
    showProjection: true,
    inspectedCursor: null,
    activeStepIndex: null,
  };

  #currentEvaluation: SequenceEvaluation | null = null;
  #currentCursor: PlaybackCursorSnapshot | null = null;

  constructor({ wrapper, canvas, callbacks }: ControllerInit) {
    this.#wrapper = wrapper;
    this.#canvas = canvas;
    this.#callbacks = callbacks ?? {};
    this.#isSoftwareGl = detectSoftwareGl();

    const rect = wrapper.getBoundingClientRect();
    const width = Math.max(240, rect.width || 640);
    const height = Math.max(220, rect.height || 480);

    this.#renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.#isSoftwareGl,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.#renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.#renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.#renderer.toneMappingExposure = 1.08;
    this.#renderer.setPixelRatio(
      this.#isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.#renderer.setSize(width, height, false);
    this.#renderer.setClearColor(0x0b0e17, 1);

    this.#scene.background = new THREE.Color(0x0b0e17);
    this.#scene.fog = new THREE.FogExp2(0x0b0e17, 0.045);

    const pmremGenerator = new THREE.PMREMGenerator(this.#renderer);
    this.#pmremEnv = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.#scene.environment = this.#pmremEnv.texture;
    pmremGenerator.dispose();

    this.#camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.#camera.position.copy(this.#camDesiredPos);

    this.#controls = new OrbitControls(this.#camera, this.#renderer.domElement);
    this.#controls.enableDamping = !this.#isSoftwareGl;
    this.#controls.dampingFactor = 0.07;
    this.#controls.rotateSpeed = 0.72;
    this.#controls.minDistance = 1.55;
    this.#controls.maxDistance = 6.5;
    this.#controls.enablePan = false;
    this.#controls.target.set(0, 0, 0);
    this.#controls.addEventListener("change", this.#onControlsChange);
    this.#controls.addEventListener("start", this.#onControlsStart);

    this.#raycaster.layers.set(INTERACTIVE_LAYER);

    this.#buildLighting();
    this.#buildStaticSphere();
    this.#buildStateVectorPointer();
    this.#buildProjectionHelper();
    this.#buildRotationAxisIndicator();

    this.#scene.add(this.#staticGroup);
    this.#scene.add(this.#trajectoryGroup);
    this.#scene.add(this.#rotationAxisGroup);
    this.#scene.add(this.#projectionGroup);
    this.#scene.add(this.#stateVectorGroup);

    if (!this.#isSoftwareGl) {
      this.#renderer.compile(this.#scene, this.#camera);
    }

    this.#canvas.addEventListener("pointerdown", this.#onPointerDown);
    this.#canvas.addEventListener("pointermove", this.#onPointerMove);
    this.#canvas.addEventListener("pointerup", this.#onPointerUp);
    this.#canvas.addEventListener("webglcontextlost", this.#onWebglLost);
    this.#canvas.addEventListener(
      "webglcontextrestored",
      this.#onWebglRestored,
    );

    this.#resizeObserver = new ResizeObserver(() => this.#onResize());
    this.#resizeObserver.observe(wrapper);

    this.#requestRender();
  }

  public setCallbacks(callbacks: ControllerCallbacks) {
    this.#callbacks = callbacks;
  }

  public setOptions(options: Partial<BlochSceneOptions>) {
    const prev = this.#options;
    this.#options = { ...prev, ...options };
    this.#gridGroup.visible = this.#options.showGrid;
    this.#labelsGroup.visible = this.#options.showAxisLabels;
    this.#trajectoryGroup.visible = this.#options.showTrajectories;
    this.#projectionGroup.visible = this.#options.showProjection;

    const needsRebuild =
      prev.showTrajectories !== this.#options.showTrajectories ||
      prev.inspectedCursor !== this.#options.inspectedCursor ||
      prev.activeStepIndex !== this.#options.activeStepIndex;

    if (needsRebuild && this.#currentEvaluation) {
      this.#rebuildTrajectories(this.#currentEvaluation);
    }
    this.#updateRotationAxisVisibility();
    this.#requestRender();
  }

  public setSequenceData(evaluation: SequenceEvaluation) {
    this.#currentEvaluation = evaluation;
    this.#rebuildTrajectories(evaluation);
    if (this.#currentCursor) {
      this.setCursorState(this.#currentCursor);
    } else {
      this.#applyBlochVector(evaluation.initialState.bloch, false);
    }
    this.#requestRender();
  }

  public setCursorState(cursorSnap: PlaybackCursorSnapshot) {
    this.#currentCursor = cursorSnap;
    const isMoving =
      cursorSnap.activeStep !== null &&
      cursorSnap.localFraction > 0 &&
      cursorSnap.localFraction < 1;
    this.#applyBlochVector(cursorSnap.currentState.bloch, isMoving);
    this.#updateRotationAxisForCursor(cursorSnap);
    this.#requestRender();
  }

  public setCameraPreset(preset: CameraPreset3D) {
    const d = CAMERA_DISTANCE;
    switch (preset) {
      case "iso":
        this.#camDesiredPos.set(1.55, 1.32, 1.65);
        break;
      case "x": // +X Bloch (+|+) sits on +Z_scene
        this.#camDesiredPos.set(0.02, 0.25, d);
        break;
      case "y": // +Y Bloch (+|i>) sits on +X_scene
        this.#camDesiredPos.set(d, 0.25, 0.02);
        break;
      case "z": // +Z Bloch (|0>) sits on +Y_scene
        this.#camDesiredPos.set(0.02, d, 0.32);
        break;
      case "top":
        this.#camDesiredPos.set(0.01, d, 0.01);
        break;
    }
    if (this.#isSoftwareGl) {
      this.#camera.position.copy(this.#camDesiredPos);
      this.#controls.target.set(0, 0, 0);
      this.#controls.update();
      this.#requestRender();
      return;
    }
    this.#camAnimating = true;
    this.#lastFrameTime = performance.now();
    this.#requestRender();
  }

  #buildLighting() {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.85);
    this.#scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ed, 1.65);
    key.position.set(3.5, 4.5, 3.0);
    this.#scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rim.position.set(-3.2, -1.5, -3.5);
    this.#scene.add(rim);
  }

  #buildStaticSphere() {
    // Glass Bloch shell
    const sphereGeom = new THREE.SphereGeometry(SPHERE_RADIUS, 48, 36);
    const sphereMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.04,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const shell = new THREE.Mesh(sphereGeom, sphereMat);
    shell.renderOrder = 1;
    this.#staticGroup.add(shell);

    // Subtle latitude/longitude grid + highlighted equator
    const minorLineMat = new THREE.LineBasicMaterial({
      color: 0x475569,
      transparent: true,
      opacity: 0.38,
    });
    const equatorMat = new THREE.LineBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.65,
    });

    const latSteps = 6;
    for (let i = 1; i < latSteps; i++) {
      const polar = (Math.PI * i) / latSteps;
      const y = SPHERE_RADIUS * Math.cos(polar);
      const r = SPHERE_RADIUS * Math.sin(polar);
      const isEquator = i === latSteps / 2;
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 96; j++) {
        const a = (2 * Math.PI * j) / 96;
        pts.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)));
      }
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        isEquator ? equatorMat : minorLineMat,
      );
      this.#gridGroup.add(line);
    }

    const lonSteps = 6;
    for (let i = 0; i < lonSteps; i++) {
      const az = (Math.PI * i) / lonSteps;
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 96; j++) {
        const polar = (2 * Math.PI * j) / 96;
        const r = SPHERE_RADIUS * Math.sin(polar);
        pts.push(
          new THREE.Vector3(
            r * Math.sin(az),
            SPHERE_RADIUS * Math.cos(polar),
            r * Math.cos(az),
          ),
        );
      }
      const isPrime = i === 0 || i === lonSteps / 2;
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        isPrime ? equatorMat : minorLineMat,
      );
      this.#gridGroup.add(line);
    }
    this.#staticGroup.add(this.#gridGroup);

    // Calibrated Coordinate Axes
    // Physics X (|+⟩/|-⟩) -> Scene Z; Physics Y (|+i⟩/|-i⟩) -> Scene X; Physics Z (|0⟩/|1⟩) -> Scene Y
    this.#addAxisPair([1, 0, 0], 0xf43f5e); // Bloch X (Scene +Z) - coral red
    this.#addAxisPair([0, 1, 0], 0x10b981); // Bloch Y (Scene +X) - emerald
    this.#addAxisPair([0, 0, 1], 0x38bdf8); // Bloch Z (Scene +Y) - sky cyan

    // Cardinal basis dots
    const basisDotGeom = new THREE.SphereGeometry(0.022, 14, 14);
    const basisDirs: Array<[BlochVec3, number]> = [
      [[0, 0, 1], 0x7dd3fc],
      [[0, 0, -1], 0x38bdf8],
      [[1, 0, 0], 0xfda4af],
      [[-1, 0, 0], 0xf43f5e],
      [[0, 1, 0], 0x6ee7b7],
      [[0, -1, 0], 0x10b981],
    ];
    for (const [b, col] of basisDirs) {
      const m = new THREE.Mesh(
        basisDotGeom,
        new THREE.MeshBasicMaterial({ color: col }),
      );
      blochToScene(b, m.position);
      this.#staticGroup.add(m);
    }

    // Crisp labels
    this.#createAxisLabel("|0⟩", [0, 0, 1.18], "#e0f2fe");
    this.#createAxisLabel("|1⟩", [0, 0, -1.18], "#bae6fd");
    this.#createAxisLabel("|+⟩  x", [1.2, 0, 0], "#fecdd3");
    this.#createAxisLabel("|−⟩", [-1.18, 0, 0], "#fda4af");
    this.#createAxisLabel("|+i⟩  y", [0, 1.2, 0], "#d1fae5");
    this.#createAxisLabel("|−i⟩", [0, -1.18, 0], "#a7f3d0");
    this.#staticGroup.add(this.#labelsGroup);
  }

  #addAxisPair(blochDir: BlochVec3, colorHex: number) {
    const pos = blochToScene(blochDir, new THREE.Vector3());
    const neg = pos.clone().negate();
    const axisLen = 1.07;
    const matPos = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.78,
    });
    const matNeg = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.3,
    });

    const posGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      pos.clone().multiplyScalar(axisLen),
    ]);
    const negGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      neg.clone().multiplyScalar(axisLen),
    ]);
    this.#staticGroup.add(new THREE.Line(posGeom, matPos));
    this.#staticGroup.add(new THREE.Line(negGeom, matNeg));

    const coneGeom = new THREE.ConeGeometry(0.028, 0.08, 12);
    const coneMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const cone = new THREE.Mesh(coneGeom, coneMat);
    cone.position.copy(pos).multiplyScalar(axisLen);
    cone.quaternion.setFromUnitVectors(_upY, pos);
    this.#staticGroup.add(cone);
  }

  #createAxisLabel(text: string, blochPos: BlochVec3, color: string) {
    const canvas2d = document.createElement("canvas");
    canvas2d.width = 160;
    canvas2d.height = 64;
    const ctx = canvas2d.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas2d.width, canvas2d.height);
    ctx.font = "600 28px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas2d.width / 2, canvas2d.height / 2);

    const texture = new THREE.CanvasTexture(canvas2d);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.#renderer.capabilities.getMaxAnisotropy();

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
      }),
    );
    sprite.scale.set(0.46, 0.185, 1);
    blochToScene(blochPos, sprite.position);
    this.#labelsGroup.add(sprite);
  }

  #buildStateVectorPointer() {
    // 3-part calibrated state needle aligned along +Y by default
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.75,
      roughness: 0.25,
    });
    const collar = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 18, 18),
      collarMat,
    );

    const shaftLength = 0.84;
    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0x78350f,
      emissiveIntensity: 0.45,
      metalness: 0.35,
      roughness: 0.28,
    });
    const shaftGeom = new THREE.CylinderGeometry(0.017, 0.02, shaftLength, 16);
    shaftGeom.translate(0, shaftLength / 2, 0);
    const shaft = new THREE.Mesh(shaftGeom, shaftMat);

    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      metalness: 0.25,
      roughness: 0.22,
    });
    const tipGeom = new THREE.ConeGeometry(0.044, 0.145, 20);
    tipGeom.translate(0, shaftLength + 0.072, 0);
    const tip = new THREE.Mesh(tipGeom, tipMat);

    this.#stateVectorGroup.add(collar, shaft, tip);

    // Active surface bead at exact unit radius
    this.#cursorBead = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    this.#scene.add(this.#cursorBead);
  }

  #buildProjectionHelper() {
    const geom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.45,
    });
    this.#projectionLine = new THREE.Line(geom, mat);
    this.#projectionDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 12, 12),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.75,
      }),
    );
    this.#projectionGroup.add(this.#projectionLine, this.#projectionDot);
  }

  #buildRotationAxisIndicator() {
    const lineGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.18, 0),
      new THREE.Vector3(0, 1.18, 0),
    ]);
    const lineMat = new THREE.LineDashedMaterial({
      color: 0xe2e8f0,
      dashSize: 0.06,
      gapSize: 0.04,
      transparent: true,
      opacity: 0.65,
    });
    this.#axisLine = new THREE.Line(lineGeom, lineMat);
    this.#axisLine.computeLineDistances();

    const ringGeom = new THREE.TorusGeometry(0.16, 0.008, 10, 32);
    ringGeom.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.55,
    });
    this.#axisRingMesh = new THREE.Mesh(ringGeom, ringMat);
    this.#axisRingMesh.position.set(0, 1.08, 0);

    this.#rotationAxisGroup.add(this.#axisLine, this.#axisRingMesh);
    this.#rotationAxisGroup.visible = false;
  }

  #rebuildTrajectories(evaluation: SequenceEvaluation) {
    disposeObjectTree(this.#trajectoryGroup);
    this.#trajectoryGroup.clear();
    this.#interactiveNodes = [];

    if (!this.#options.showTrajectories) return;

    // 1. Initial state node marker
    const isInitialInspected =
      this.#options.inspectedCursor !== null &&
      Math.abs(this.#options.inspectedCursor - 0) < 1e-4;
    const initGeom = new THREE.OctahedronGeometry(
      isInitialInspected ? 0.052 : 0.038,
      0,
    );
    const initMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x38bdf8,
      emissiveIntensity: isInitialInspected ? 0.85 : 0.4,
      roughness: 0.2,
      metalness: 0.4,
    });
    const initMarker = new THREE.Mesh(initGeom, initMat);
    blochToScene(evaluation.initialState.bloch, initMarker.position);
    initMarker.position.multiplyScalar(ARC_RADIUS);
    initMarker.layers.enable(INTERACTIVE_LAYER);
    initMarker.userData = {
      kind: "initial",
      stepIndex: null,
      cursor: 0,
      label: "Initial state |ψ₀⟩",
      bloch: evaluation.initialState.bloch,
    };
    this.#trajectoryGroup.add(initMarker);
    this.#interactiveNodes.push(initMarker);

    // 2. Per-step trajectory tubes + output state markers
    for (const stepEval of evaluation.activeSteps) {
      const k = stepEval.stepIndex;
      const colorHex = new THREE.Color(stepEval.step.color);
      const isActive = this.#options.activeStepIndex === k;
      const isInspected =
        this.#options.inspectedCursor !== null &&
        Math.abs(this.#options.inspectedCursor - (k + 1)) < 1e-4;

      const scenePts: THREE.Vector3[] = [];
      let totalArcChord = 0;
      for (let i = 0; i < stepEval.arcPoints.length; i++) {
        const pt = blochToScene(
          stepEval.arcPoints[i],
          new THREE.Vector3(),
        ).multiplyScalar(ARC_RADIUS);
        if (scenePts.length > 0) {
          totalArcChord += pt.distanceTo(scenePts[scenePts.length - 1]);
        }
        scenePts.push(pt);
      }

      if (totalArcChord > 0.015 && scenePts.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(
          scenePts,
          false,
          "centripetal",
          0.2,
        );
        const radius = isActive ? 0.014 : 0.0095;
        const tubeGeom = new THREE.TubeGeometry(
          curve,
          Math.min(180, Math.max(24, scenePts.length)),
          radius,
          8,
          false,
        );
        const tubeMat = new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: isActive ? 0.55 : 0.22,
          roughness: 0.35,
          metalness: 0.15,
          transparent: true,
          opacity: isActive ? 1.0 : 0.85,
        });
        const tubeMesh = new THREE.Mesh(tubeGeom, tubeMat);
        tubeMesh.renderOrder = 2;
        this.#trajectoryGroup.add(tubeMesh);
      } else {
        // Stationary / global phase-only gate (e.g. I or K(alpha)): draw subtle halo ring at state point
        const haloGeom = new THREE.TorusGeometry(0.065, 0.005, 8, 28);
        const haloMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: isActive ? 0.95 : 0.65,
        });
        const halo = new THREE.Mesh(haloGeom, haloMat);
        blochToScene(stepEval.outputState.bloch, halo.position).multiplyScalar(
          ARC_RADIUS,
        );
        halo.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 0, 1),
          halo.position.clone().normalize(),
        );
        this.#trajectoryGroup.add(halo);
      }

      // Output node sphere (clickable on raycast layer)
      const isFinal = k === evaluation.activeSteps.length - 1;
      const nodeRadius = isInspected ? 0.048 : isFinal ? 0.04 : 0.031;
      const nodeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(nodeRadius, 18, 18),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: isInspected || isActive ? 0.7 : 0.3,
          roughness: 0.25,
          metalness: 0.3,
        }),
      );
      blochToScene(
        stepEval.outputState.bloch,
        nodeMesh.position,
      ).multiplyScalar(ARC_RADIUS);
      nodeMesh.layers.enable(INTERACTIVE_LAYER);
      nodeMesh.userData = {
        kind: "step",
        stepIndex: k,
        cursor: k + 1,
        label: `After #${k + 1} ${stepEval.displayLabel}`,
        bloch: stepEval.outputState.bloch,
      };
      this.#trajectoryGroup.add(nodeMesh);
      this.#interactiveNodes.push(nodeMesh);

      if (isFinal) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.06, 0.006, 8, 24),
          new THREE.MeshBasicMaterial({ color: 0xfef08a }),
        );
        ring.position.copy(nodeMesh.position);
        ring.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 0, 1),
          nodeMesh.position.clone().normalize(),
        );
        this.#trajectoryGroup.add(ring);
      }
    }
  }

  #applyBlochVector(bloch: BlochVec3, highlight: boolean) {
    blochToScene(bloch, _dirVec).normalize();
    _quat.setFromUnitVectors(_upY, _dirVec);
    this.#stateVectorGroup.quaternion.copy(_quat);
    this.#cursorBead.position.copy(_dirVec).multiplyScalar(ARC_RADIUS);
    this.#cursorBead.scale.setScalar(highlight ? 1.28 : 1.0);

    // Update equatorial projection helper line: tip -> equatorial point (x, 0, z) -> origin
    const posAttr = this.#projectionLine.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    posAttr.setXYZ(0, _dirVec.x, _dirVec.y, _dirVec.z);
    posAttr.setXYZ(1, _dirVec.x, 0, _dirVec.z);
    posAttr.setXYZ(2, 0, 0, 0);
    posAttr.needsUpdate = true;
    this.#projectionDot.position.set(_dirVec.x, 0, _dirVec.z);
  }

  #updateRotationAxisForCursor(cursorSnap: PlaybackCursorSnapshot) {
    const step = cursorSnap.activeStep;
    if (
      !this.#options.showRotationAxis ||
      !step ||
      Math.abs(step.axisAngle.angle) < 1e-6
    ) {
      this.#rotationAxisGroup.visible = false;
      return;
    }
    blochToScene(step.axisAngle.axis, _axisVec).normalize();
    _quat.setFromUnitVectors(_upY, _axisVec);
    this.#rotationAxisGroup.quaternion.copy(_quat);
    const col = new THREE.Color(step.step.color);
    (this.#axisLine.material as THREE.LineDashedMaterial).color.copy(col);
    (this.#axisRingMesh.material as THREE.MeshBasicMaterial).color.copy(col);
    this.#rotationAxisGroup.visible = true;
  }

  #updateRotationAxisVisibility() {
    if (this.#currentCursor) {
      this.#updateRotationAxisForCursor(this.#currentCursor);
    } else {
      this.#rotationAxisGroup.visible = false;
    }
  }

  #pickNodeFromEvent(event: PointerEvent): TrajectoryNodePick | null {
    if (this.#interactiveNodes.length === 0) return null;
    const rect = this.#canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    _pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.#raycaster.setFromCamera(_pointerNdc, this.#camera);
    const hits = this.#raycaster.intersectObjects(
      this.#interactiveNodes,
      false,
    );
    if (hits.length === 0) return null;

    const hit = hits[0];
    const data = hit.object.userData as {
      kind: "initial" | "step";
      stepIndex: number | null;
      cursor: number;
      label: string;
      bloch: BlochVec3;
    };
    _projVec.copy(hit.object.position).project(this.#camera);
    return {
      kind: data.kind,
      stepIndex: data.stepIndex,
      cursor: data.cursor,
      label: data.label,
      bloch: data.bloch,
      screenX: ((_projVec.x + 1) / 2) * rect.width,
      screenY: ((-_projVec.y + 1) / 2) * rect.height,
    };
  }

  #onPointerDown = (e: PointerEvent) => {
    this.#pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  #onPointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.#lastHoverTs < 45) return;
    this.#lastHoverTs = now;

    const pick = this.#pickNodeFromEvent(e);
    this.#canvas.style.cursor = pick ? "pointer" : "grab";
    this.#callbacks.onHoverNode?.(pick);
  };

  #onPointerUp = (e: PointerEvent) => {
    const down = this.#pointerDownPos;
    this.#pointerDownPos = null;
    if (!down) return;
    const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (dist > 5) return; // User was orbiting camera

    const pick = this.#pickNodeFromEvent(e);
    if (pick) {
      this.#callbacks.onSelectNode?.(pick);
    }
  };

  #onWebglLost = (e: Event) => {
    e.preventDefault();
    this.#callbacks.onContextLost?.(true);
  };

  #onWebglRestored = () => {
    this.#callbacks.onContextLost?.(false);
    this.#requestRender();
  };

  #onControlsStart = () => {
    this.#camAnimating = false;
  };

  #onControlsChange = () => {
    this.#requestRender();
  };

  #onResize() {
    const rect = this.#wrapper.getBoundingClientRect();
    const width = Math.max(200, Math.floor(rect.width));
    const height = Math.max(200, Math.floor(rect.height));
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.#renderer.setSize(width, height, false);
    this.#requestRender();
  }

  #afterDraw(cb: () => void) {
    try {
      const gl = this.#renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        this.#isTimeoutFrame = true;
        this.#frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.#isTimeoutFrame = true;
          this.#frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.#isTimeoutFrame = true;
          this.#frameId = window.setTimeout(cb, 80);
        }
      };
      this.#isTimeoutFrame = true;
      this.#frameId = window.setTimeout(poll, 5);
    } catch {
      this.#isTimeoutFrame = true;
      this.#frameId = window.setTimeout(cb, 80);
    }
  }

  #requestRender() {
    if (this.#renderBusy) {
      this.#renderDirty = true;
      return;
    }
    this.#renderBusy = true;
    this.#isTimeoutFrame = false;
    this.#frameId = requestAnimationFrame(() => {
      this.#renderDirty = false;
      const now = performance.now();
      const dt = Math.min(
        0.05,
        Math.max(0.001, (now - (this.#lastFrameTime || now)) / 1000),
      );
      this.#lastFrameTime = now;

      let keepGoing = false;
      if (this.#camAnimating) {
        const alpha = 1 - Math.exp(-9 * dt);
        this.#camera.position.lerp(this.#camDesiredPos, alpha);
        if (
          this.#camera.position.distanceTo(
            _camTargetPos.copy(this.#camDesiredPos),
          ) < 0.005
        ) {
          this.#camera.position.copy(this.#camDesiredPos);
          this.#camAnimating = false;
        } else {
          keepGoing = true;
        }
      }

      const controlsMoving = this.#controls.update();
      if (controlsMoving || this.#needsContinuousRender) {
        keepGoing = true;
      }

      this.#renderer.render(this.#scene, this.#camera);

      const done = () => {
        this.#renderBusy = false;
        if (this.#renderDirty || keepGoing) {
          this.#requestRender();
        }
      };

      if (this.#isSoftwareGl) {
        this.#afterDraw(done);
      } else {
        done();
      }
    });
  }

  public dispose() {
    if (this.#isTimeoutFrame) {
      clearTimeout(this.#frameId);
    } else {
      cancelAnimationFrame(this.#frameId);
    }
    this.#resizeObserver.disconnect();
    this.#canvas.removeEventListener("pointerdown", this.#onPointerDown);
    this.#canvas.removeEventListener("pointermove", this.#onPointerMove);
    this.#canvas.removeEventListener("pointerup", this.#onPointerUp);
    this.#canvas.removeEventListener("webglcontextlost", this.#onWebglLost);
    this.#canvas.removeEventListener(
      "webglcontextrestored",
      this.#onWebglRestored,
    );

    this.#controls.removeEventListener("change", this.#onControlsChange);
    this.#controls.removeEventListener("start", this.#onControlsStart);
    this.#controls.dispose();

    disposeObjectTree(this.#scene);
    this.#pmremEnv?.dispose();
    this.#renderer.dispose();
  }
}
