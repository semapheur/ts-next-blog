import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeLineIntegralParametric,
  computeLineIntegralPolyline,
  computeSurfaceFlux3D,
  computeSurfaceIntegral3D,
  detectCriticalPoints3D,
  evaluateDifferentialProbe,
  evaluateDivergence3D,
  evaluateSurfaceDiffPoint,
  sampleSurfaceGradientField,
  classifyHessianEigenvalues,
} from "./plot3dCalculus";
import {
  buildAxesAndGrid3D,
  buildComplex3DSurfaceGeometry,
  buildExplicitSurfaceGeometry,
  buildParametricCurveGeometry,
  buildParametricSurfaceGeometry,
  buildQuiver3DGeometryWithRange,
  clipSegmentToBounds3D,
  evaluateComplexHeight,
  extractGridIsolines,
  intersectRayPlaneZ,
  pickScene3D,
  selectBackWalls3D,
  sortTrianglesBackToFront,
} from "./plot3dGeometry";
import {
  boundsApproxEqual,
  buildColormapLegendCss,
  cartesianToCylindrical,
  cartesianToSpherical,
  clampPowerOf2Resolution3D,
  compileExplicitSurfaceExpr,
  computeDynamicBounds3D,
  cylindricalToCartesian,
  detectNearestAxis3D,
  detectShiftPanAxis,
  fromNativeCoords3D,
  getAxisSegments3D,
  getCameraAxisScale,
  getMeshResolutionRange3D,
  getViewProjectionMatrix,
  mat4Ortho,
  orbitCamera3D,
  panCamera3D,
  panCamera3DXY,
  panCamera3DZ,
  projectWorldToScreen,
  sampleColormap3D,
  scaleBoundsAlongAxis,
  screenToRay3D,
  snapPowerOf2Exp3D,
  sphericalToCartesian,
  toNativeCoords3D,
  zoomCamera3D,
} from "./plot3dMath";
import { buildLut, getRampDef, makeRamp, RAMPS, rampCss } from "./ramp";
import { pack3dUniforms, PLOT3D_UNIFORM_FLOATS } from "./plot3dShaders";
import {
  buildComplex3DGlslFragment,
  buildComplex3DWgslShader,
  buildComplexGlslFragment,
  buildComplexWgslShader,
  COMPLEX_UNIFORM_FLOATS,
  packComplex3DUniforms,
} from "./complexShaders";
import {
  DEFAULT_BOUNDS_3D,
  DEFAULT_CAMERA_3D,
  DEFAULT_COMPLEX_3D_CONFIG,
  INITIAL_PLOT3D_ITEMS,
  SURFACE_VERTEX_FLOATS,
  LINE_VERTEX_FLOATS,
  type ExplicitSurface3DItem,
  type Vec3,
} from "./plot3dTypes";
import { DEFAULT_COMPLEX_RENDER_CONFIG } from "./complexTypes";
import { LIGHT_THEME_PALETTE } from "./types";

function approx(actual: number, expected: number, tol = 1e-4, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? `${msg}: ` : ""}expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`,
  );
}

describe("3D coordinate transformations", () => {
  it("round-trips cylindrical <-> cartesian coordinates", () => {
    const samples = [
      { x: 3, y: 4, z: -2.5 },
      { x: -1.5, y: 2.2, z: 0.7 },
      { x: 0, y: 0, z: 1.2 },
    ];
    for (const p of samples) {
      const cyl = cartesianToCylindrical(p);
      const back = cylindricalToCartesian(cyl.r, cyl.theta, cyl.z);
      approx(back.x, p.x, 1e-6);
      approx(back.y, p.y, 1e-6);
      approx(back.z, p.z, 1e-6);
    }
  });

  it("round-trips spherical <-> cartesian including poles and origin", () => {
    const samples = [
      { x: 1, y: 2, z: 2 },
      { x: -2.5, y: -1.1, z: 0.5 },
      { x: 0, y: 0, z: 3 },
      { x: 0, y: 0, z: -3 },
      { x: 0, y: 0, z: 0 },
    ];
    for (const p of samples) {
      const sph = cartesianToSpherical(p);
      const back = sphericalToCartesian(sph.rho, sph.theta, sph.phi);
      approx(back.x, p.x, 1e-6);
      approx(back.y, p.y, 1e-6);
      approx(back.z, p.z, 1e-6);
    }
  });

  it("converts native coordinate triples symmetrically", () => {
    const p = { x: 2, y: -2, z: 1.5 };
    for (const sys of ["cartesian", "cylindrical", "spherical"] as const) {
      const native = toNativeCoords3D(p, sys);
      const back = fromNativeCoords3D(native.c1, native.c2, native.c3, sys);
      approx(back.x, p.x, 1e-6, `${sys}.x`);
      approx(back.y, p.y, 1e-6, `${sys}.y`);
      approx(back.z, p.z, 1e-6, `${sys}.z`);
    }
  });
});

describe("3D surface mesh & contour generation", () => {
  it("builds explicit surface geometry and skips NaN singularities safely", () => {
    const item: ExplicitSurface3DItem = {
      ...(INITIAL_PLOT3D_ITEMS[0] as ExplicitSurface3DItem),
      resolution: 12,
      surfaceContours: {
        enabled: true,
        interval: 0.5,
        color: "#000000",
        width: 1.2,
      },
      projectedContours: {
        xy: true,
        xz: true,
        yz: true,
        interval: 0.5,
        color: "#2563eb",
        width: 1.1,
      },
    };
    const fn = (x: number, y: number) =>
      Math.abs(x) < 0.1 && Math.abs(y) < 0.1
        ? Number.NaN
        : Math.sin(x) * Math.cos(y);
    const built = buildExplicitSurfaceGeometry(
      item,
      fn,
      "cartesian",
      DEFAULT_BOUNDS_3D,
    );
    assert.ok(built.opaque.length + built.translucent.length > 0);
    assert.equal(
      (built.opaque.length + built.translucent.length) % SURFACE_VERTEX_FLOATS,
      0,
    );
    assert.ok(built.lines.length > 0);
    assert.equal(built.lines.length % LINE_VERTEX_FLOATS, 0);
    for (let i = 0; i < built.opaque.length; i++) {
      assert.ok(
        Number.isFinite(built.opaque[i]),
        `non-finite opaque float at ${i}`,
      );
    }
  });

  it("extracts marching-squares isolines cleanly and skips NaN cells", () => {
    const nu = 4;
    const nv = 4;
    const positions: Vec3[] = [];
    const scalars = new Float64Array((nu + 1) * (nv + 1));
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const x = i - 2;
        const y = j - 2;
        positions.push({ x, y, z: x + y });
        scalars[j * (nu + 1) + i] = i === 0 && j === 0 ? Number.NaN : x + y;
      }
    }
    const segs = extractGridIsolines(positions, scalars, nu, nv, 0);
    assert.ok(segs.length > 0);
    for (const s of segs) {
      assert.ok(
        Number.isFinite(s.a.x) &&
          Number.isFinite(s.a.y) &&
          Number.isFinite(s.a.z),
      );
      approx(s.a.x + s.a.y, 0, 1e-6);
      approx(s.b.x + s.b.y, 0, 1e-6);
    }
  });

  it("builds axes and grids for cartesian, cylindrical, and spherical modes", () => {
    for (const sys of ["cartesian", "cylindrical", "spherical"] as const) {
      for (const layout of ["cross", "border"] as const) {
        const res = buildAxesAndGrid3D(
          DEFAULT_BOUNDS_3D,
          sys,
          layout,
          "rad",
          LIGHT_THEME_PALETTE,
        );
        assert.ok(res.lines.length > 0);
        assert.equal(res.lines.length % LINE_VERTEX_FLOATS, 0);
        assert.ok(res.labels.length > 0);
      }
    }
  });

  it("compiles native cylindrical and spherical expressions", () => {
    const cyl = compileExplicitSurfaceExpr(
      "2 * r + cos(θ)",
      "cylindrical",
      "z",
    );
    assert.equal(cyl.error, null);
    assert.ok(cyl.fn);
    approx(cyl.fn!(1.5, 0), 4, 1e-6);

    const sph = compileExplicitSurfaceExpr(
      "1 + 0.5 * cos(φ)",
      "spherical",
      "z",
    );
    assert.equal(sph.error, null);
    assert.ok(sph.fn);
    approx(sph.fn!(0, 0), 1.5, 1e-6);
  });
});

describe("3D differential calculus", () => {
  it("computes accurate gradient, directional derivative, and Hessian", () => {
    const fn = (x: number, y: number) => x * x + 2 * y * y;
    const probe = evaluateDifferentialProbe(fn, 1, -1, 1, 0);
    assert.equal(probe.valid, true);
    assert.ok(probe.gradient);
    approx(probe.gradient!.gx, 2, 1e-3);
    approx(probe.gradient!.gy, -4, 1e-3);
    approx(probe.directionalDerivative!, 2, 1e-3);
    assert.ok(probe.hessian);
    approx(probe.hessian!.fxx, 2, 1e-2);
    approx(probe.hessian!.fyy, 4, 1e-2);
    approx(probe.hessian!.fxy, 0, 1e-2);
  });

  it("classifies min, max, saddle, and inconclusive Hessians", () => {
    assert.equal(classifyHessianEigenvalues(2, 4).kind, "min");
    assert.equal(classifyHessianEigenvalues(-2, -1).kind, "max");
    assert.equal(classifyHessianEigenvalues(-1, 3).kind, "saddle");
    assert.equal(classifyHessianEigenvalues(0, 0).kind, "inconclusive");
  });

  it("detects critical points of sin(x)*cos(y)", () => {
    const cps = detectCriticalPoints3D(
      (x, y) => Math.sin(x) * Math.cos(y),
      -3.5,
      3.5,
      -3.5,
      3.5,
      16,
    );
    assert.ok(cps.length >= 4);
    const hasMax = cps.some((c) => c.kind === "max");
    const hasMin = cps.some((c) => c.kind === "min");
    const hasSaddle = cps.some((c) => c.kind === "saddle");
    assert.ok(hasMax && hasMin && hasSaddle);
  });
});

describe("3D integral & vector calculus", () => {
  it("computes scalar line integral on polyline and parametric helix", () => {
    const poly = computeLineIntegralPolyline(
      () => 1,
      [
        { x: 0, y: 0, z: 0 },
        { x: 3, y: 4, z: 0 },
      ],
      32,
    );
    assert.equal(poly.valid, true);
    approx(poly.value!, 5, 1e-4);

    // Helix (cos t, sin t, t) from 0 to 2π has arc length 2π√2
    const param = computeLineIntegralParametric(
      () => 1,
      (t) => Math.cos(t),
      (t) => Math.sin(t),
      (t) => t,
      0,
      Math.PI * 2,
      64,
    );
    assert.equal(param.valid, true);
    approx(param.value!, 2 * Math.PI * Math.SQRT2, 1e-2);
  });

  it("computes scalar surface integral area of square and hemisphere", () => {
    const sq = computeSurfaceIntegral3D(
      (u, v) => ({ x: u, y: v, z: 0 }),
      () => 1,
      -1,
      1,
      -1.5,
      1.5,
      12,
    );
    assert.equal(sq.valid, true);
    approx(sq.value!, 6, 1e-3);

    const hemi = computeSurfaceIntegral3D(
      (theta, phi) => sphericalToCartesian(2, theta, phi),
      () => 1,
      0,
      Math.PI * 2,
      0.01,
      Math.PI * 0.5,
      24,
    );
    assert.equal(hemi.valid, true);
    // Area of hemisphere of radius 2 is 2πR² = 8π
    approx(hemi.value!, 8 * Math.PI, 0.25);
  });

  it("computes divergence and flux matching analytic expectations", () => {
    const div = evaluateDivergence3D(
      (x) => x,
      (_x, y) => y,
      (_x, _y, z) => z,
      1.2,
      -0.4,
      2.1,
    );
    assert.equal(div.valid, true);
    approx(div.value!, 3, 1e-3);

    // Flux of F=(0,0,5) through flat 2x3 patch in XY plane is 30
    const flux = computeSurfaceFlux3D(
      (u, v) => ({ x: u, y: v, z: 0 }),
      () => 0,
      () => 0,
      () => 5,
      0,
      2,
      0,
      3,
      10,
      false,
    );
    assert.equal(flux.valid, true);
    approx(flux.value!, 30, 1e-3);

    const flipped = computeSurfaceFlux3D(
      (u, v) => ({ x: u, y: v, z: 0 }),
      () => 0,
      () => 0,
      () => 5,
      0,
      2,
      0,
      3,
      10,
      true,
    );
    approx(flipped.value!, -30, 1e-3);
  });
});

describe("3D complex relief, picking, camera, and uniforms", () => {
  it("maps and clamps complex height modes gracefully", () => {
    const w = { re: 3, im: 4 }; // |w| = 5
    const hAbs = evaluateComplexHeight(w, "abs", 1, 3);
    assert.equal(hAbs.clipped, true);
    approx(hAbs.height, 3, 1e-6);

    const hLog = evaluateComplexHeight(w, "logAbs", 1, 5);
    assert.equal(hLog.clipped, false);
    approx(hLog.height, Math.log(5), 1e-5);

    const hRe = evaluateComplexHeight(w, "re", 1, 10);
    approx(hRe.height, 3, 1e-6);

    const hIm = evaluateComplexHeight(w, "im", 1, 10);
    approx(hIm.height, 4, 1e-6);

    const built = buildComplex3DSurfaceGeometry(
      (z) => ({ re: z.re, im: z.im }),
      DEFAULT_COMPLEX_RENDER_CONFIG,
      { ...DEFAULT_COMPLEX_3D_CONFIG, resolution: 12 },
      DEFAULT_BOUNDS_3D,
    );
    assert.ok(built.opaque.length + built.translucent.length > 0);
  });

  it("intersects planes and picks explicit surfaces accurately", () => {
    const hitZ = intersectRayPlaneZ(
      { x: 0, y: 0, z: 5 },
      { x: 0, y: 0, z: -1 },
      1.5,
    );
    assert.ok(hitZ);
    approx(hitZ!.z, 1.5, 1e-6);

    const item: ExplicitSurface3DItem = {
      ...(INITIAL_PLOT3D_ITEMS[0] as ExplicitSurface3DItem),
      resolution: 16,
    };
    const built = buildExplicitSurfaceGeometry(
      item,
      () => 0,
      "cartesian",
      DEFAULT_BOUNDS_3D,
    );
    const pick = pickScene3D(
      { x: 0, y: 0, z: 6 },
      { x: 0, y: 0, z: -1 },
      [built.pickable],
      [],
    );
    assert.ok(pick);
    approx(pick!.world.z, 0, 1e-3);
  });

  it("orbits, pans, zooms camera and packs uniform buffers for WebGPU and WebGL2", () => {
    const orbited = orbitCamera3D(DEFAULT_CAMERA_3D, 40, 20);
    assert.notEqual(orbited.azimuth, DEFAULT_CAMERA_3D.azimuth);
    const panned = panCamera3D(DEFAULT_CAMERA_3D, 30, -15, 600);
    assert.notEqual(panned.target.x, DEFAULT_CAMERA_3D.target.x);
    const zoomed = zoomCamera3D(DEFAULT_CAMERA_3D, -120);
    assert.ok(zoomed.distance < DEFAULT_CAMERA_3D.distance);

    const scene = {
      camera: DEFAULT_CAMERA_3D,
      bounds: DEFAULT_BOUNDS_3D,
      coordSystem: "cartesian" as const,
      angleUnit: "rad" as const,
      axisLayout: "cross" as const,
      theme: LIGHT_THEME_PALETTE,
      meshes: {
        opaqueVertices: new Float32Array(0),
        translucentVertices: new Float32Array(0),
        lineVertices: new Float32Array(0),
        wireframeMask: 0,
      },
      screenLabels: [],
      screenMarkers: [],
    };
    const uGpu = pack3dUniforms(scene, 800, 600, true);
    const uGl = pack3dUniforms(scene, 800, 600, false);
    assert.equal(uGpu.length, PLOT3D_UNIFORM_FLOATS);
    assert.equal(uGl.length, PLOT3D_UNIFORM_FLOATS);
    assert.notEqual(uGpu[10], uGl[10]); // WebGPU [0,1] vs WebGL2 [-1,1] NDC depth projection
  });
});

describe("3D dynamic bounds, back-wall grids, depth sorting, and color ramps", () => {
  it("computes dynamic bounds tracking zoom/pan with fixed aspect ratio", () => {
    const closeBounds = computeDynamicBounds3D({
      ...DEFAULT_CAMERA_3D,
      distance: 8,
    });
    const farBounds = computeDynamicBounds3D({
      ...DEFAULT_CAMERA_3D,
      distance: 24,
    });
    const closeSpanX = closeBounds.xMax - closeBounds.xMin;
    const farSpanX = farBounds.xMax - farBounds.xMin;
    assert.ok(
      farSpanX > closeSpanX * 2,
      `expected far span ${farSpanX} > 2 * close span ${closeSpanX}`,
    );

    // Preserves X:Y equality and approximate Z:XY ratio
    approx(
      farBounds.xMax - farBounds.xMin,
      farBounds.yMax - farBounds.yMin,
      1e-6,
    );
    const zRatio =
      (farBounds.zMax - farBounds.zMin) / (farBounds.xMax - farBounds.xMin);
    assert.ok(zRatio > 0.45 && zRatio < 0.65, `unexpected zRatio ${zRatio}`);

    // Pan shifts center cleanly
    const panned = computeDynamicBounds3D({
      ...DEFAULT_CAMERA_3D,
      target: { x: 4, y: -3, z: 1 },
    });
    assert.ok(0.5 * (panned.xMin + panned.xMax) > 3.5);
    assert.ok(0.5 * (panned.yMin + panned.yMax) < -2.5);
    assert.ok(0.5 * (panned.zMin + panned.zMax) > 0.5);

    assert.equal(boundsApproxEqual(closeBounds, { ...closeBounds }), true);
    assert.equal(boundsApproxEqual(closeBounds, farBounds), false);
  });

  it("selects camera-opposite back walls across octants and draws them in cross mode", () => {
    const b = DEFAULT_BOUNDS_3D;
    const wPos = selectBackWalls3D(b, { x: 10, y: 10, z: 10 });
    assert.equal(wPos.xWall, b.xMin);
    assert.equal(wPos.yWall, b.yMin);
    assert.equal(wPos.zWall, b.zMin);

    const wNeg = selectBackWalls3D(b, { x: -10, y: -10, z: -10 });
    assert.equal(wNeg.xWall, b.xMax);
    assert.equal(wNeg.yWall, b.yMax);
    assert.equal(wNeg.zWall, b.zMax);
    assert.notEqual(wPos.octantKey, wNeg.octantKey);

    const wMix = selectBackWalls3D(b, { x: 10, y: -10, z: 10 });
    assert.equal(wMix.xWall, b.xMin);
    assert.equal(wMix.yWall, b.yMax);
    assert.equal(wMix.zWall, b.zMin);

    const cross = buildAxesAndGrid3D(
      b,
      "cartesian",
      "cross",
      "rad",
      LIGHT_THEME_PALETTE,
      { x: 10, y: 10, z: 10 },
    );
    assert.ok(cross.lines.length > 0);
    assert.equal(cross.lines.length % LINE_VERTEX_FLOATS, 0);
    // Verify back-wall grid lines actually sit on xMin, yMin, and zMin walls
    let hasXWall = false;
    let hasYWall = false;
    let hasZWall = false;
    for (let i = 0; i < cross.lines.length; i += LINE_VERTEX_FLOATS) {
      const x = cross.lines[i];
      const y = cross.lines[i + 1];
      const z = cross.lines[i + 2];
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
      if (Math.abs(x - b.xMin) < 1e-4) hasXWall = true;
      if (Math.abs(y - b.yMin) < 1e-4) hasYWall = true;
      if (Math.abs(z - b.zMin) < 1e-4) hasZWall = true;
    }
    assert.ok(
      hasXWall && hasYWall && hasZWall,
      "cross mode must emit all 3 back-wall grid planes",
    );
  });

  it("sorts translucent triangles strictly back-to-front from opposing camera eyes", () => {
    const verts = new Float32Array(SURFACE_VERTEX_FLOATS * 3 * 3);
    const writeTri = (idx: number, x: number) => {
      const o = idx * SURFACE_VERTEX_FLOATS * 3;
      // 3 vertices centered at (x, 0, 0)
      verts[o] = x;
      verts[o + 1] = 0;
      verts[o + 2] = 0;
      verts[o + SURFACE_VERTEX_FLOATS] = x;
      verts[o + SURFACE_VERTEX_FLOATS + 1] = 1;
      verts[o + SURFACE_VERTEX_FLOATS + 2] = 0;
      verts[o + SURFACE_VERTEX_FLOATS * 2] = x;
      verts[o + SURFACE_VERTEX_FLOATS * 2 + 1] = 0;
      verts[o + SURFACE_VERTEX_FLOATS * 2 + 2] = 1;
    };
    writeTri(0, 0);
    writeTri(1, 5);
    writeTri(2, -5);

    const fromPosX = sortTrianglesBackToFront(verts, { x: 20, y: 0, z: 0 });
    assert.equal(fromPosX[0], -5);
    assert.equal(fromPosX[SURFACE_VERTEX_FLOATS * 3], 0);
    assert.equal(fromPosX[SURFACE_VERTEX_FLOATS * 6], 5);

    const fromNegX = sortTrianglesBackToFront(verts, { x: -20, y: 0, z: 0 });
    assert.equal(fromNegX[0], 5);
    assert.equal(fromNegX[SURFACE_VERTEX_FLOATS * 3], 0);
    assert.equal(fromNegX[SURFACE_VERTEX_FLOATS * 6], -5);
  });

  it("produces tight bounds-aware near/far depth planes", () => {
    const tightPersp = getViewProjectionMatrix(
      { ...DEFAULT_CAMERA_3D, projection: "perspective" },
      800,
      600,
      true,
      DEFAULT_BOUNDS_3D,
    );
    assert.ok(tightPersp.near > 0 && tightPersp.far > tightPersp.near);
    const ratio = tightPersp.far / tightPersp.near;
    assert.ok(
      ratio < 200,
      `expected tight perspective far/near ratio < 200, got ${ratio}`,
    );

    const tightOrtho = getViewProjectionMatrix(
      DEFAULT_CAMERA_3D,
      800,
      600,
      true,
      DEFAULT_BOUNDS_3D,
    );
    assert.ok(tightOrtho.far > tightOrtho.near);
    assert.ok(
      tightOrtho.far - tightOrtho.near < 120,
      `expected tight ortho depth span < 120, got ${tightOrtho.far - tightOrtho.near}`,
    );
  });

  it("syncs explicit surfaces to bounds, clips strictly on Z, separates contourLines, and reverses colormap", () => {
    const customBounds = {
      xMin: -2,
      xMax: 2,
      yMin: -2,
      yMax: 2,
      zMin: -0.5,
      zMax: 0.5,
    };
    const item: ExplicitSurface3DItem = {
      ...(INITIAL_PLOT3D_ITEMS[0] as ExplicitSurface3DItem),
      resolution: 14,
      opacity: 1,
      colormap: "viridis",
      reverseColormap: false,
      surfaceContours: {
        enabled: true,
        interval: 0.25,
        color: "#111111",
        width: 1.2,
      },
    };
    const normal = buildExplicitSurfaceGeometry(
      item,
      (x) => 0.4 * x,
      "cartesian",
      customBounds,
      undefined,
      { syncToDomain: true, strictClipZ: true, eye: { x: 8, y: 8, z: 8 } },
    );
    assert.ok(normal.opaque.length > 0);
    assert.ok(normal.contourLines.length > 0);
    assert.equal(normal.contourLines.length % LINE_VERTEX_FLOATS, 0);
    // Strict Z clip keeps vertices within [zMin, zMax] (plus tiny epsilon)
    let sawClipped = false;
    for (let i = 0; i < normal.opaque.length; i += SURFACE_VERTEX_FLOATS) {
      const z = normal.opaque[i + 2];
      assert.ok(
        z >= customBounds.zMin - 1e-4 && z <= customBounds.zMax + 1e-4,
        `z=${z} out of clipped bounds`,
      );
      if (Math.abs(Math.abs(z) - 0.5) < 1e-4) sawClipped = true;
    }
    assert.ok(
      sawClipped,
      "expected overflowing Z values to be clamped onto zMin/zMax",
    );

    const reversed = buildExplicitSurfaceGeometry(
      { ...item, reverseColormap: true },
      (x) => 0.4 * x,
      "cartesian",
      customBounds,
      undefined,
      { syncToDomain: true, strictClipZ: true, eye: { x: 8, y: 8, z: 8 } },
    );
    assert.equal(reversed.opaque.length, normal.opaque.length);
    // Unclipped vertices should differ when colormap is reversed
    let maxColorDiff = 0;
    for (let i = 0; i < normal.opaque.length; i += SURFACE_VERTEX_FLOATS) {
      const diff =
        Math.abs(normal.opaque[i + 6] - reversed.opaque[i + 6]) +
        Math.abs(normal.opaque[i + 7] - reversed.opaque[i + 7]) +
        Math.abs(normal.opaque[i + 8] - reversed.opaque[i + 8]);
      if (diff > maxColorDiff) maxColorDiff = diff;
    }
    assert.ok(
      maxColorDiff > 0.2,
      `expected reversed colormap to change vertex colors (max diff ${maxColorDiff})`,
    );
  });

  it("supports all 9 color ramps, LUT generation, CSS gradients, and reverse mapping", () => {
    const expectedIds = [
      "geoid",
      "viridis",
      "plasma",
      "inferno",
      "magma",
      "cividis",
      "turbo",
      "coolwarm",
      "greys",
    ];
    assert.deepEqual(
      RAMPS.map((r) => r.id),
      expectedIds,
    );

    for (const def of RAMPS) {
      const lut = buildLut(def, false);
      const revLut = buildLut(def, true);
      assert.equal(lut.length, 256 * 4);
      assert.equal(lut[0], revLut[255 * 4]);
      assert.equal(lut[255 * 4], revLut[0]);

      const css = rampCss(def, false);
      const revCss = rampCss(def, true);
      assert.ok(css.startsWith("linear-gradient(90deg,"));
      assert.ok(revCss.startsWith("linear-gradient(90deg,"));
      assert.notEqual(css, revCss);
    }

    const greys = makeRamp(getRampDef("greys"), false);
    assert.deepEqual(greys(0), [0, 0, 0]);
    assert.deepEqual(greys(1), [255, 255, 255]);

    const c0 = sampleColormap3D("geoid", 0, 1, false);
    const c1Rev = sampleColormap3D("geoid", 1, 1, true);
    approx(c0[0], c1Rev[0], 1e-4);
    approx(c0[1], c1Rev[1], 1e-4);
    approx(c0[2], c1Rev[2], 1e-4);
    assert.equal(
      buildColormapLegendCss("geoid", true),
      rampCss(getRampDef("geoid"), true),
    );
  });

  it("colors 3D surface contours, projected contours, and vector fields with chosen color ramps", () => {
    const bounds = { xMin: -2, xMax: 2, yMin: -2, yMax: 2, zMin: -2, zMax: 2 };
    const built = buildExplicitSurfaceGeometry(
      {
        id: "sc-ramp",
        kind: "surface",
        name: "S",
        expression: "x * y",
        uMin: -2,
        uMax: 2,
        vMin: -2,
        vMax: 2,
        resolution: 20,
        renderStyle: "solid",
        colormap: "viridis",
        color: "#2563eb",
        opacity: 0.9,
        surfaceContours: {
          enabled: true,
          interval: 0.5,
          color: "#000000",
          width: 1.2,
          useColormap: true,
          colormap: "turbo",
        },
        projectedContours: {
          xy: true,
          xz: false,
          yz: false,
          interval: 0.5,
          color: "#000000",
          width: 1.0,
          useColormap: true,
          colormap: "inferno",
        },
        visible: true,
      },
      (x, y) => 0.4 * x * y,
      "cartesian",
      bounds,
    );
    assert.ok(built.contourLines.length > 0);
    const contourColors = new Set<string>();
    for (let i = 0; i < built.contourLines.length; i += 7) {
      contourColors.add(
        `${built.contourLines[i + 3].toFixed(2)},${built.contourLines[i + 4].toFixed(2)},${built.contourLines[i + 5].toFixed(2)}`,
      );
    }
    assert.ok(
      contourColors.size >= 3,
      `Expected multiple ramped 3D contour colors, got ${contourColors.size}`,
    );

    const qTurbo = buildQuiver3DGeometryWithRange(
      {
        id: "vf-1",
        kind: "quiver",
        name: "F",
        pExpr: "-y",
        qExpr: "x",
        rExpr: "0.3*z",
        density: 4,
        scale: 0.85,
        colorByMagnitude: true,
        showDivergenceColors: false,
        colormap: "turbo",
        color: "#2563eb",
        visible: true,
      },
      (_x, y) => -y,
      (x) => x,
      (_x, _y, z) => 0.3 * z,
      bounds,
    );
    const qMagma = buildQuiver3DGeometryWithRange(
      {
        id: "vf-2",
        kind: "quiver",
        name: "F",
        pExpr: "-y",
        qExpr: "x",
        rExpr: "0.3*z",
        density: 4,
        scale: 0.85,
        colorByMagnitude: true,
        showDivergenceColors: false,
        colormap: "magma",
        color: "#2563eb",
        visible: true,
      },
      (_x, y) => -y,
      (x) => x,
      (_x, _y, z) => 0.3 * z,
      bounds,
    );
    assert.ok(qTurbo.lines.length > 0 && qTurbo.maxMag > qTurbo.minMag);
    assert.notDeepEqual(
      [qTurbo.lines[3], qTurbo.lines[4], qTurbo.lines[5]],
      [qMagma.lines[3], qMagma.lines[4], qMagma.lines[5]],
    );
  });
});

describe("3D complex domain coloring AA shaders, uniform packing, and strict clipping", () => {
  it("packs complex 3D uniforms with opacity, clamp ceiling, z clips, and pattern flags", () => {
    const cfg = {
      ...DEFAULT_COMPLEX_RENDER_CONFIG,
      modulusMode: "bands" as const,
      transformedPattern: "checkerboard" as const,
      domainGrid: "polar" as const,
    };
    const u = packComplex3DUniforms(cfg, false, 1, 1, 0.85, 3.5, -1.2, 2.4);
    assert.equal(u.length, COMPLEX_UNIFORM_FLOATS);
    approx(u[0], 0.85, 1e-5);
    approx(u[1], 3.5, 1e-5);
    approx(u[2], -1.2, 1e-5);
    approx(u[3], 2.4, 1e-5);
    approx(u[6], 1, 1e-5); // majorX
    approx(u[7], 1, 1e-5); // majorY
  });

  it("emits bandSawAA and full domain-coloring features in both 2D and 3D WGSL/GLSL shaders", () => {
    const wgsl2d = buildComplexWgslShader("z");
    const glsl2d = buildComplexGlslFragment("z");
    assert.ok(wgsl2d.includes("fn bandSawAA("));
    assert.ok(wgsl2d.includes("bandSawAA(log2R * freq, fwBand)"));
    assert.ok(glsl2d.includes("float bandSawAA("));
    assert.ok(glsl2d.includes("bandSawAA(log2R * freq, fwBand)"));

    const wgsl3d = buildComplex3DWgslShader(
      "c_div(c_sub(c_pow_real(z, 2.0), vec2f(1.0, 0.0)), c_add(c_pow_real(z, 2.0), vec2f(1.0, 0.0)))",
    );
    const glsl3d = buildComplex3DGlslFragment(
      "c_div(c_sub(c_pow_real(z, 2.0), vec2(1.0, 0.0)), c_add(c_pow_real(z, 2.0), vec2(1.0, 0.0)))",
    );
    for (const token of ["bandSawAA", "eval_f", "oklchToSrgb"]) {
      assert.ok(wgsl3d.includes(token), `WGSL 3D shader missing ${token}`);
      assert.ok(glsl3d.includes(token), `GLSL 3D shader missing ${token}`);
    }
    assert.equal(
      wgsl3d.includes("u.view0.x"),
      false,
      "WGSL 3D shader must rewrite u.view0.x to c.view0.x",
    );
    assert.ok(wgsl3d.includes("c.view0.x"));
  });

  it("strictly clamps complex 3D relief heights inside custom z bounds when strictClipZ is true", () => {
    const customBounds = {
      xMin: -2,
      xMax: 2,
      yMin: -2,
      yMax: 2,
      zMin: -0.4,
      zMax: 0.9,
    };
    const built = buildComplex3DSurfaceGeometry(
      (z) => ({ re: z.re * z.re - z.im * z.im, im: 2 * z.re * z.im }),
      DEFAULT_COMPLEX_RENDER_CONFIG,
      {
        heightMode: "re",
        heightScale: 1,
        clampMax: 5,
        resolution: 16,
        opacity: 1,
        renderStyle: "colormap",
        surfaceContours: false,
        projectedContoursXY: false,
        contourInterval: 0.5,
      },
      customBounds,
      { x: 6, y: 6, z: 6 },
      { strictClipZ: true },
    );
    assert.ok(built.opaque.length > 0);
    let hitMin = false;
    let hitMax = false;
    for (let i = 0; i < built.opaque.length; i += SURFACE_VERTEX_FLOATS) {
      const z = built.opaque[i + 2];
      assert.ok(
        z >= customBounds.zMin - 1e-4 && z <= customBounds.zMax + 1e-4,
        `complex 3D vertex z=${z} out of custom bounds`,
      );
      if (Math.abs(z - customBounds.zMin) < 1e-4) hitMin = true;
      if (Math.abs(z - customBounds.zMax) < 1e-4) hitMax = true;
    }
    assert.ok(
      hitMin && hitMax,
      "expected Re(z^2) to clip cleanly at both zMin and zMax",
    );
  });
});

describe("3D AABB clipping, persistent XY contours, Shift XY/Z pan, and Ctrl axis scaling", () => {
  it("clips parametric surfaces and curves strictly inside bounds (including wholly outside meshes)", () => {
    const bounds = { xMin: -2, xMax: 2, yMin: -2, yMax: 2, zMin: -2, zMax: 2 };
    // Torus shifted far right (center x=10) must be completely culled
    const torusOutside = buildParametricSurfaceGeometry(
      {
        id: "p-out",
        kind: "parametricSurface",
        name: "P",
        comp1Expr: "10 + (2 + 0.65*cos(v))*cos(u)",
        comp2Expr: "(2 + 0.65*cos(v))*sin(u)",
        comp3Expr: "0.65*sin(v)",
        uMin: 0,
        uMax: Math.PI * 2,
        vMin: 0,
        vMax: Math.PI * 2,
        uSteps: 16,
        vSteps: 12,
        renderStyle: "colormap",
        colormap: "turbo",
        color: "#2563eb",
        opacity: 1,
        flipNormal: false,
        surfaceContours: {
          enabled: false,
          interval: 0.5,
          color: "#000000",
          width: 1,
        },
        projectedContours: {
          xy: false,
          xz: false,
          yz: false,
          interval: 0.5,
          color: "#000000",
          width: 1,
        },
        visible: true,
      },
      (u, v) => 10 + (2 + 0.65 * Math.cos(v)) * Math.cos(u),
      (u, v) => (2 + 0.65 * Math.cos(v)) * Math.sin(u),
      (_u, v) => 0.65 * Math.sin(v),
      "cartesian",
      bounds,
    );
    assert.equal(torusOutside.opaque.length, 0);
    assert.equal(torusOutside.translucent.length, 0);

    // Torus centered at origin with radius 2.65 must clip strictly to [-2, 2]^3
    const torusStraddle = buildParametricSurfaceGeometry(
      {
        id: "p-in",
        kind: "parametricSurface",
        name: "P",
        comp1Expr: "(2 + 0.65*cos(v))*cos(u)",
        comp2Expr: "(2 + 0.65*cos(v))*sin(u)",
        comp3Expr: "0.65*sin(v)",
        uMin: 0,
        uMax: Math.PI * 2,
        vMin: 0,
        vMax: Math.PI * 2,
        uSteps: 20,
        vSteps: 12,
        renderStyle: "colormap",
        colormap: "turbo",
        color: "#2563eb",
        opacity: 1,
        flipNormal: false,
        surfaceContours: {
          enabled: false,
          interval: 0.5,
          color: "#000000",
          width: 1,
        },
        projectedContours: {
          xy: false,
          xz: false,
          yz: false,
          interval: 0.5,
          color: "#000000",
          width: 1,
        },
        visible: true,
      },
      (u, v) => (2 + 0.65 * Math.cos(v)) * Math.cos(u),
      (u, v) => (2 + 0.65 * Math.cos(v)) * Math.sin(u),
      (_u, v) => 0.65 * Math.sin(v),
      "cartesian",
      bounds,
    );
    assert.ok(torusStraddle.opaque.length > 0);
    for (
      let i = 0;
      i < torusStraddle.opaque.length;
      i += SURFACE_VERTEX_FLOATS
    ) {
      const x = torusStraddle.opaque[i];
      const y = torusStraddle.opaque[i + 1];
      const z = torusStraddle.opaque[i + 2];
      assert.ok(
        x >= bounds.xMin - 1e-4 && x <= bounds.xMax + 1e-4,
        `x=${x} outside bounds`,
      );
      assert.ok(
        y >= bounds.yMin - 1e-4 && y <= bounds.yMax + 1e-4,
        `y=${y} outside bounds`,
      );
      assert.ok(
        z >= bounds.zMin - 1e-4 && z <= bounds.zMax + 1e-4,
        `z=${z} outside bounds`,
      );
    }

    // Parametric curve & segment clipper stay strictly inside bounds
    const seg = clipSegmentToBounds3D(
      { x: -5, y: 0, z: 0 },
      { x: 5, y: 0, z: 0 },
      bounds,
    );
    assert.ok(seg);
    approx(seg![0].x, -2, 1e-5);
    approx(seg![1].x, 2, 1e-5);

    const curve = buildParametricCurveGeometry(
      {
        id: "c-1",
        kind: "curve",
        name: "C",
        comp1Expr: "t",
        comp2Expr: "0",
        comp3Expr: "0",
        tMin: -6,
        tMax: 6,
        samples: 40,
        color: "#ef4444",
        lineWidth: 2,
        visible: true,
      },
      (t) => t,
      () => 0,
      () => 0,
      "cartesian",
      bounds,
    );
    assert.ok(curve.lines.length > 0);
    for (let i = 0; i < curve.lines.length; i += LINE_VERTEX_FLOATS) {
      assert.ok(curve.lines[i] >= -2 - 1e-4 && curve.lines[i] <= 2 + 1e-4);
    }
  });

  it("keeps XY-plane projected contours visible when Z bounds shift far above or below surface", () => {
    const item: ExplicitSurface3DItem = {
      ...(INITIAL_PLOT3D_ITEMS[0] as ExplicitSurface3DItem),
      resolution: 20,
      surfaceContours: {
        enabled: false,
        interval: 0.4,
        color: "#000000",
        width: 1,
      },
      projectedContours: {
        xy: true,
        xz: false,
        yz: false,
        interval: 0.4,
        color: "#2563eb",
        width: 1,
      },
    };
    const fn = (x: number, y: number) => Math.sin(x) * Math.cos(y);

    for (const [zMin, zMax] of [
      [-30, -20],
      [20, 30],
    ] as const) {
      const shiftedBounds = {
        xMin: -4,
        xMax: 4,
        yMin: -4,
        yMax: 4,
        zMin,
        zMax,
      };
      const built = buildExplicitSurfaceGeometry(
        item,
        fn,
        "cartesian",
        shiftedBounds,
        null,
        {
          syncToDomain: true,
          strictClipZ: true,
          eye: { x: 10, y: 10, z: zMax + 8 },
        },
      );
      // Surface itself lies entirely outside [zMin, zMax], so mesh must be culled
      assert.equal(built.opaque.length, 0);
      assert.equal(built.translucent.length, 0);
      // Projected XY contours MUST still render on the XY back wall
      assert.ok(
        built.lines.length > 0,
        `expected XY contours for z=[${zMin}, ${zMax}]`,
      );
      for (let i = 0; i < built.lines.length; i += LINE_VERTEX_FLOATS) {
        const z = built.lines[i + 2];
        assert.ok(
          z >= zMin - 1e-4 && z <= zMax + 1e-4,
          `projected contour z=${z} out of [${zMin}, ${zMax}]`,
        );
      }
    }

    // Complex 3D surface also keeps XY contours when Z bounds shift far below [0, 3]
    const shiftedComplex = buildComplex3DSurfaceGeometry(
      (z) => ({ re: z.re, im: z.im }),
      DEFAULT_COMPLEX_RENDER_CONFIG,
      {
        ...DEFAULT_COMPLEX_3D_CONFIG,
        resolution: 18,
        surfaceContours: false,
        projectedContoursXY: true,
        contourInterval: 0.5,
      },
      { xMin: -3, xMax: 3, yMin: -3, yMax: 3, zMin: -25, zMax: -15 },
      { x: 10, y: 10, z: -10 },
      { strictClipZ: true },
    );
    assert.equal(shiftedComplex.opaque.length, 0);
    assert.ok(
      shiftedComplex.lines.length > 0,
      "expected complex 3D XY contours when Z shifted down",
    );
  });

  it("supports smooth dynamic bounds, per-axis scaling, constrained Shift XY/Z pan, and axis hit-testing", () => {
    const camA = { ...DEFAULT_CAMERA_3D, target: { x: 0.01, y: 0, z: 0 } };
    const camB = { ...DEFAULT_CAMERA_3D, target: { x: 0.08, y: 0, z: 0 } };
    const bA = computeDynamicBounds3D(camA);
    const bB = computeDynamicBounds3D(camB);
    // Smooth continuous tracking (no quantized 0.25 jump)
    approx(0.5 * (bB.xMin + bB.xMax) - 0.5 * (bA.xMin + bA.xMax), 0.07, 1e-5);

    const scaledZ = computeDynamicBounds3D(DEFAULT_CAMERA_3D, {
      axisScale: { x: 1, y: 1, z: 2 },
    });
    const base = computeDynamicBounds3D(DEFAULT_CAMERA_3D);
    approx(scaledZ.xMax - scaledZ.xMin, base.xMax - base.xMin, 1e-5);
    approx(scaledZ.zMax - scaledZ.zMin, (base.zMax - base.zMin) * 2, 1e-5);

    const sb = scaleBoundsAlongAxis(DEFAULT_BOUNDS_3D, "y", 2);
    approx(
      sb.yMax - sb.yMin,
      (DEFAULT_BOUNDS_3D.yMax - DEFAULT_BOUNDS_3D.yMin) * 2,
      1e-5,
    );
    approx(
      sb.xMax - sb.xMin,
      DEFAULT_BOUNDS_3D.xMax - DEFAULT_BOUNDS_3D.xMin,
      1e-5,
    );

    const { viewProj, eye } = getViewProjectionMatrix(
      DEFAULT_CAMERA_3D,
      800,
      600,
      false,
      DEFAULT_BOUNDS_3D,
    );
    const segs = getAxisSegments3D(DEFAULT_BOUNDS_3D, "cross", eye);
    const zMid = projectWorldToScreen(
      { x: 0, y: 0, z: 0.5 * (segs.z[0].z + segs.z[1].z) },
      viewProj,
      800,
      600,
    )!;
    assert.equal(
      detectShiftPanAxis(
        zMid,
        DEFAULT_BOUNDS_3D,
        "cross",
        eye,
        viewProj,
        800,
        600,
        28,
      ),
      "z",
    );
    assert.equal(
      detectShiftPanAxis(
        { x: 60, y: 550 },
        DEFAULT_BOUNDS_3D,
        "cross",
        eye,
        viewProj,
        800,
        600,
        28,
      ),
      "xy",
    );

    const xEnd = projectWorldToScreen(segs.x[1], viewProj, 800, 600)!;
    const yEnd = projectWorldToScreen(segs.y[1], viewProj, 800, 600)!;
    const zEnd = projectWorldToScreen(segs.z[1], viewProj, 800, 600)!;
    assert.equal(
      detectNearestAxis3D(
        xEnd,
        DEFAULT_BOUNDS_3D,
        "cross",
        eye,
        viewProj,
        800,
        600,
      ),
      "x",
    );
    assert.equal(
      detectNearestAxis3D(
        yEnd,
        DEFAULT_BOUNDS_3D,
        "cross",
        eye,
        viewProj,
        800,
        600,
      ),
      "y",
    );
    assert.equal(
      detectNearestAxis3D(
        zEnd,
        DEFAULT_BOUNDS_3D,
        "cross",
        eye,
        viewProj,
        800,
        600,
      ),
      "z",
    );

    const ray = screenToRay3D(450, 320, DEFAULT_CAMERA_3D, 800, 600);
    const startHit = intersectRayPlaneZ(
      screenToRay3D(400, 300, DEFAULT_CAMERA_3D, 800, 600).origin,
      screenToRay3D(400, 300, DEFAULT_CAMERA_3D, 800, 600).dir,
      DEFAULT_CAMERA_3D.target.z,
    );
    const panXY = panCamera3DXY(
      DEFAULT_CAMERA_3D,
      startHit,
      ray,
      DEFAULT_CAMERA_3D.target.z,
      50,
      20,
      600,
    );
    approx(panXY.target.z, DEFAULT_CAMERA_3D.target.z, 1e-6);

    const panZ = panCamera3DZ(DEFAULT_CAMERA_3D, 0, -40, { x: 0, y: -50 }, 600);
    approx(panZ.target.x, DEFAULT_CAMERA_3D.target.x, 1e-6);
    approx(panZ.target.y, DEFAULT_CAMERA_3D.target.y, 1e-6);
    assert.notEqual(panZ.target.z, DEFAULT_CAMERA_3D.target.z);
  });

  it("preserves viewable 3D box aspect ratio and screen-to-world ray mapping under non-uniform axisScale", () => {
    const baseScale = getCameraAxisScale(DEFAULT_CAMERA_3D);
    assert.equal(baseScale.isScaled, false);
    assert.deepEqual(baseScale, { sx: 1, sy: 1, sz: 1, isScaled: false });

    const clamped = getCameraAxisScale({
      ...DEFAULT_CAMERA_3D,
      axisScale: { x: 0.001, y: 100, z: 2.5 },
    });
    assert.equal(clamped.isScaled, true);
    approx(clamped.sx, 0.12, 1e-6);
    approx(clamped.sy, 12, 1e-6);
    approx(clamped.sz, 2.5, 1e-6);

    const axisScale = { x: 2.2, y: 0.6, z: 1.8 };
    const camScaled = { ...DEFAULT_CAMERA_3D, axisScale };
    const bBase = computeDynamicBounds3D(DEFAULT_CAMERA_3D);
    const bScaled = computeDynamicBounds3D(camScaled, { axisScale });

    const vpBase = getViewProjectionMatrix(
      DEFAULT_CAMERA_3D,
      800,
      600,
      false,
      bBase,
    );
    const vpScaled = getViewProjectionMatrix(
      camScaled,
      800,
      600,
      false,
      bScaled,
    );

    // Every corner of the dynamic box must project to the EXACT same screen coordinates
    for (const [bx, by, bz] of [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [1, 1, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 0],
    ] as const) {
      const pBase = {
        x: bx ? bBase.xMax : bBase.xMin,
        y: by ? bBase.yMax : bBase.yMin,
        z: bz ? bBase.zMax : bBase.zMin,
      };
      const pScaled = {
        x: bx ? bScaled.xMax : bScaled.xMin,
        y: by ? bScaled.yMax : bScaled.yMin,
        z: bz ? bScaled.zMax : bScaled.zMin,
      };
      const sBase = projectWorldToScreen(pBase, vpBase.viewProj, 800, 600)!;
      const sScaled = projectWorldToScreen(
        pScaled,
        vpScaled.viewProj,
        800,
        600,
      )!;
      approx(sScaled.x, sBase.x, 1e-3, `corner (${bx},${by},${bz}).x`);
      approx(sScaled.y, sBase.y, 1e-3, `corner (${bx},${by},${bz}).y`);
    }

    // screenToRay3D round-trip: a ray cast through a projected world point must pass through it
    const targetPt = { x: 2.4, y: -0.9, z: 1.5 };
    const screenPt = projectWorldToScreen(
      targetPt,
      vpScaled.viewProj,
      800,
      600,
    )!;
    const ray = screenToRay3D(screenPt.x, screenPt.y, camScaled, 800, 600);
    const hitZ = intersectRayPlaneZ(ray.origin, ray.dir, targetPt.z)!;
    approx(hitZ.x, targetPt.x, 1e-3);
    approx(hitZ.y, targetPt.y, 1e-3);
    approx(hitZ.z, targetPt.z, 1e-6);

    // panCamera3DZ scales world Z deltas proportionally to axisScale both with projected zScreenVec and null fallback
    const p0Base = projectWorldToScreen(
      DEFAULT_CAMERA_3D.target,
      vpBase.viewProj,
      800,
      600,
    )!;
    const p1Base = projectWorldToScreen(
      { ...DEFAULT_CAMERA_3D.target, z: DEFAULT_CAMERA_3D.target.z + 0.01 },
      vpBase.viewProj,
      800,
      600,
    )!;
    const p0Scaled = projectWorldToScreen(
      camScaled.target,
      vpScaled.viewProj,
      800,
      600,
    )!;
    const p1Scaled = projectWorldToScreen(
      { ...camScaled.target, z: camScaled.target.z + 0.01 },
      vpScaled.viewProj,
      800,
      600,
    )!;
    const zVecBase = {
      x: (p1Base.x - p0Base.x) * 100,
      y: (p1Base.y - p0Base.y) * 100,
    };
    const zVecScaled = {
      x: (p1Scaled.x - p0Scaled.x) * 100,
      y: (p1Scaled.y - p0Scaled.y) * 100,
    };
    const panZBase = panCamera3DZ(DEFAULT_CAMERA_3D, 0, -40, zVecBase, 600);
    const panZScaled = panCamera3DZ(camScaled, 0, -40, zVecScaled, 600);
    approx(
      panZScaled.target.z - camScaled.target.z,
      (panZBase.target.z - DEFAULT_CAMERA_3D.target.z) * axisScale.z,
      1e-3,
    );
    const panZFallbackBase = panCamera3DZ(DEFAULT_CAMERA_3D, 0, -40, null, 600);
    const panZFallbackScaled = panCamera3DZ(camScaled, 0, -40, null, 600);
    approx(
      panZFallbackScaled.target.z - camScaled.target.z,
      (panZFallbackBase.target.z - DEFAULT_CAMERA_3D.target.z) * axisScale.z,
      1e-5,
    );

    const panBase = panCamera3D(DEFAULT_CAMERA_3D, 30, -20, 600);
    const panScaled = panCamera3D(camScaled, 30, -20, 600);
    approx(
      panScaled.target.x - camScaled.target.x,
      (panBase.target.x - DEFAULT_CAMERA_3D.target.x) * axisScale.x,
      1e-5,
    );
    approx(
      panScaled.target.y - camScaled.target.y,
      (panBase.target.y - DEFAULT_CAMERA_3D.target.y) * axisScale.y,
      1e-5,
    );
    approx(
      panScaled.target.z - camScaled.target.z,
      (panBase.target.z - DEFAULT_CAMERA_3D.target.z) * axisScale.z,
      1e-5,
    );
  });
});

describe("3D orthographic projection, separated AA line layers, and power-of-2 mesh resolution", () => {
  it("defaults to orthographic projection with parallel rays and matches perspective scale at target", () => {
    assert.equal(DEFAULT_CAMERA_3D.projection, "orthographic");

    const oGpu = mat4Ortho(-4, 4, -3, 3, 0.5, 20, true);
    const oGl = mat4Ortho(-4, 4, -3, 3, 0.5, 20, false);
    assert.notEqual(oGpu[10], oGl[10]);
    assert.equal(oGpu[11], 0);
    assert.equal(oGpu[15], 1);

    const vpOrtho = getViewProjectionMatrix(
      DEFAULT_CAMERA_3D,
      800,
      600,
      true,
      DEFAULT_BOUNDS_3D,
    );
    const vpPersp = getViewProjectionMatrix(
      { ...DEFAULT_CAMERA_3D, projection: "perspective" },
      800,
      600,
      true,
      DEFAULT_BOUNDS_3D,
    );
    approx(vpOrtho.viewProj[11], 0, 1e-6);
    approx(vpOrtho.viewProj[15], 1, 1e-6);
    assert.notEqual(vpPersp.viewProj[11], 0);

    // At the target plane, orthographic and perspective project the target to identical screen coords
    const sOrtho = projectWorldToScreen(
      DEFAULT_CAMERA_3D.target,
      vpOrtho.viewProj,
      800,
      600,
    )!;
    const sPersp = projectWorldToScreen(
      DEFAULT_CAMERA_3D.target,
      vpPersp.viewProj,
      800,
      600,
    )!;
    approx(sOrtho.x, sPersp.x, 1e-3);
    approx(sOrtho.y, sPersp.y, 1e-3);

    // Orthographic screen rays are parallel; perspective rays diverge
    const rA = screenToRay3D(150, 120, DEFAULT_CAMERA_3D, 800, 600);
    const rB = screenToRay3D(650, 480, DEFAULT_CAMERA_3D, 800, 600);
    approx(rA.dir.x, rB.dir.x, 1e-6);
    approx(rA.dir.y, rB.dir.y, 1e-6);
    approx(rA.dir.z, rB.dir.z, 1e-6);

    const pCam = { ...DEFAULT_CAMERA_3D, projection: "perspective" as const };
    const pA = screenToRay3D(150, 120, pCam, 800, 600);
    const pB = screenToRay3D(650, 480, pCam, 800, 600);
    const dirDiff = Math.hypot(
      pA.dir.x - pB.dir.x,
      pA.dir.y - pB.dir.y,
      pA.dir.z - pB.dir.z,
    );
    assert.ok(
      dirDiff > 0.2,
      `expected diverging perspective rays, got diff ${dirDiff}`,
    );
  });

  it("separates gridLines, frameLines, and axisLines cleanly inside buildAxesAndGrid3D", () => {
    for (const layout of ["cross", "border"] as const) {
      const res = buildAxesAndGrid3D(
        DEFAULT_BOUNDS_3D,
        "cartesian",
        layout,
        "rad",
        LIGHT_THEME_PALETTE,
      );
      assert.ok(res.gridLines.length > 0);
      assert.ok(res.axisLines.length > 0);
      assert.equal(res.gridLines.length % LINE_VERTEX_FLOATS, 0);
      assert.equal(res.frameLines.length % LINE_VERTEX_FLOATS, 0);
      assert.equal(res.axisLines.length % LINE_VERTEX_FLOATS, 0);
      assert.equal(
        res.gridLines.length + res.frameLines.length + res.axisLines.length,
        res.lines.length,
      );
    }
  });

  it("scales mesh resolution range by powers of 2 as boundary extent grows", () => {
    const smallBounds = {
      xMin: -4,
      xMax: 4,
      yMin: -4,
      yMax: 4,
      zMin: -2,
      zMax: 2,
    };
    const hugeBounds = {
      xMin: -40,
      xMax: 40,
      yMin: -40,
      yMax: 40,
      zMin: -20,
      zMax: 20,
    };
    const small = getMeshResolutionRange3D(smallBounds);
    const med = getMeshResolutionRange3D({
      xMin: -8,
      xMax: 8,
      yMin: -8,
      yMax: 8,
      zMin: -4,
      zMax: 4,
    });
    const large = getMeshResolutionRange3D({
      xMin: -15,
      xMax: 15,
      yMin: -15,
      yMax: 15,
      zMin: -8,
      zMax: 8,
    });
    const huge = getMeshResolutionRange3D(hugeBounds);

    assert.equal(small.min, 16);
    assert.equal(small.max, 128);
    assert.equal(med.max, 256);
    assert.equal(large.min, 32);
    assert.equal(large.max, 256);
    assert.equal(huge.min, 64);
    assert.equal(huge.max, 512);

    for (const r of [small, med, large, huge]) {
      for (const s of r.steps) {
        assert.equal(s & (s - 1), 0, `expected power of 2 step, got ${s}`);
      }
    }

    assert.equal(snapPowerOf2Exp3D(50, small.minExp, small.maxExp), 6); // 64
    assert.equal(clampPowerOf2Resolution3D(16, hugeBounds), 64);
    assert.equal(clampPowerOf2Resolution3D(999, hugeBounds), 512);
    assert.equal(clampPowerOf2Resolution3D(50, smallBounds), 64);
  });
});

describe("multi-point surface differential calculus and gradient field", () => {
  const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
  const makePt = (u: number, v: number, dirAngleDeg = 0) => ({
    id: "dp-test",
    label: "P₁",
    color: "#f97316",
    visible: true,
    surfaceId: "s-1",
    u,
    v,
    showTangentPlane: true,
    showNormal: true,
    showGradient: true,
    showDirectional: true,
    dirAngleDeg,
    planeSize: 0.9,
    vectorScale: 1,
  });

  it("computes exact tangent-plane gradient, normal, directional derivative, and Hessian on Cartesian paraboloid", () => {
    const fn = (x: number, y: number) => x * x + y * y;
    const posFn = (x: number, y: number) => ({ x, y, z: fn(x, y) });
    const res = evaluateSurfaceDiffPoint(makePt(1, 2, 0), {
      surfaceKind: "surface",
      explicitCartesianFn: fn,
      posFn,
      uSpan: 6,
      vSpan: 6,
    });
    assert.equal(res.valid, true);
    assert.ok(
      res.world &&
        res.normal &&
        res.surfaceGradient &&
        res.directionalVec &&
        res.gradient2d &&
        res.hessian,
    );
    approx(res.world.z, 5, 1e-6);
    approx(res.gradient2d.gx, 2, 1e-3);
    approx(res.gradient2d.gy, 4, 1e-3);
    approx(res.gradient2d.norm, Math.hypot(2, 4), 1e-3);
    // Surface gradient and directional vector must lie in the tangent plane
    approx(
      dot(res.surfaceGradient, res.normal),
      0,
      1e-5,
      "surfaceGradient ⊥ normal",
    );
    approx(
      dot(res.directionalVec, res.normal),
      0,
      1e-5,
      "directionalVec ⊥ normal",
    );
    approx(dot(res.basisE1!, res.normal), 0, 1e-5, "basisE1 ⊥ normal");
    approx(dot(res.basisE2!, res.normal), 0, 1e-5, "basisE2 ⊥ normal");
    // At angle 0° (along +x), D_u f = fx = 2
    approx(res.directionalDerivative!, 2, 1e-3);
    approx(res.hessian.det, 4, 1e-2);
  });

  it("detects negative Hessian determinant on a saddle surface", () => {
    const fn = (x: number, y: number) => x * x - y * y;
    const res = evaluateSurfaceDiffPoint(makePt(0, 0, 90), {
      surfaceKind: "surface",
      explicitCartesianFn: fn,
      posFn: (x, y) => ({ x, y, z: fn(x, y) }),
      uSpan: 4,
      vSpan: 4,
    });
    assert.equal(res.valid, true);
    assert.ok(res.hessian);
    assert.ok(
      res.hessian.det < 0,
      `expected negative det(H), got ${res.hessian.det}`,
    );
    approx(res.directionalDerivative!, 0, 1e-3);
  });

  it("computes intrinsic Riemannian height gradient on a parametric sphere and guards singular poles", () => {
    const sphere = (u: number, v: number): Vec3 => ({
      x: Math.sin(v) * Math.cos(u),
      y: Math.sin(v) * Math.sin(u),
      z: Math.cos(v),
    });

    // Equator point at (1, 0, 0): outward normal along +x, steepest ascent of z along +z
    const eq = evaluateSurfaceDiffPoint(makePt(0, Math.PI / 2, 45), {
      surfaceKind: "parametricSurface",
      posFn: sphere,
      uSpan: Math.PI * 2,
      vSpan: Math.PI,
    });
    assert.equal(eq.valid, true);
    assert.ok(eq.normal && eq.surfaceGradient && eq.directionalVec);
    approx(Math.abs(eq.normal.x), 1, 1e-3);
    approx(eq.surfaceGradient.z, 1, 1e-3);
    approx(
      dot(eq.surfaceGradient, eq.normal),
      0,
      1e-5,
      "sphere gradient ⊥ normal",
    );
    approx(
      dot(eq.directionalVec, eq.normal),
      0,
      1e-5,
      "sphere dirVec ⊥ normal",
    );

    // North pole v = 0 is a singular parameterization (r_u = 0)
    const pole = evaluateSurfaceDiffPoint(makePt(0, 0, 0), {
      surfaceKind: "parametricSurface",
      posFn: sphere,
      uSpan: Math.PI * 2,
      vSpan: Math.PI,
    });
    assert.equal(pole.valid, false);
    assert.ok(pole.note && pole.note.length > 0);
  });

  it("samples surface-tangent gradient fields with finite maxMag and respects bounds clipping", () => {
    const fn = (x: number, y: number) => 0.3 * (x * x - y * y);
    const explicitField = sampleSurfaceGradientField({
      surfaceKind: "surface",
      explicitCartesianFn: fn,
      posFn: (x, y) => ({ x, y, z: fn(x, y) }),
      uMin: -3,
      uMax: 3,
      vMin: -3,
      vMax: 3,
      density: 6,
      bounds: { xMin: -2, xMax: 2, yMin: -2, yMax: 2, zMin: -2, zMax: 2 },
    });
    assert.ok(explicitField.samples.length > 0);
    assert.ok(
      Number.isFinite(explicitField.maxMag) && explicitField.maxMag > 0,
    );
    for (const s of explicitField.samples) {
      assert.ok(s.world.x >= -2.01 && s.world.x <= 2.01);
      assert.ok(s.world.y >= -2.01 && s.world.y <= 2.01);
      approx(
        dot(s.gradient, s.normal),
        0,
        1e-4,
        "explicit field gradient ⊥ normal",
      );
    }

    const sphere = (u: number, v: number): Vec3 => ({
      x: 2 * Math.sin(v) * Math.cos(u),
      y: 2 * Math.sin(v) * Math.sin(u),
      z: 2 * Math.cos(v),
    });
    const paramField = sampleSurfaceGradientField({
      surfaceKind: "parametricSurface",
      posFn: sphere,
      uMin: 0,
      uMax: Math.PI * 2,
      vMin: 0.1,
      vMax: Math.PI - 0.1,
      density: 5,
    });
    assert.ok(paramField.samples.length > 0);
    assert.ok(Number.isFinite(paramField.maxMag) && paramField.maxMag > 0);
    for (const s of paramField.samples) {
      approx(
        dot(s.gradient, s.normal),
        0,
        1e-4,
        "parametric field gradient ⊥ normal",
      );
    }
  });
});
