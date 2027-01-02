import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { buildPdeSceneGeometry } from "./pdeGeometry"
import { normalizePdeExpression, validatePdeItem } from "./pdeParser"
import {
  interpolatePdeBuffer,
  samplePdeField,
  solvePdeItem,
} from "./pdeSolvers"
import {
  getPdePresetById,
  makePdeItemFromPreset,
  makeUniformBoundaries,
  type Pde3DItem,
} from "./pdeTypes"
import { LineBufferBuilder, SurfaceMeshBuilder } from "./plot3dGeometry"
import type { Bounds3D, Plot3DSceneData } from "./plot3dTypes"
import type { ThemePalette } from "./types"

const TEST_BOUNDS: Bounds3D = {
  xMin: -4,
  xMax: 4,
  yMin: -4,
  yMax: 4,
  zMin: -4,
  zMax: 4,
}

const TEST_PALETTE: ThemePalette = {
  background: [0.05, 0.06, 0.09, 1],
  minorGrid: [0.2, 0.22, 0.26, 0.4],
  majorGrid: [0.35, 0.38, 0.45, 0.6],
  axis: [0.85, 0.88, 0.92, 0.95],
  tickMark: [0.7, 0.75, 0.82, 0.9],
  labelText: [0.95, 0.96, 0.98, 1],
  labelBg: [0.05, 0.06, 0.09, 0.8],
  crosshair: [0.9, 0.9, 0.9, 0.5],
  positiveFill: [0.2, 0.6, 0.9, 0.25],
  negativeFill: [0.9, 0.3, 0.4, 0.25],
  snapRing: [0.9, 0.9, 0.9, 0.8],
  borderLine: [0.4, 0.45, 0.55, 0.7],
}

function assertFiniteFloat32(arr: Float32Array, label: string) {
  for (let i = 0; i < arr.length; i++) {
    assert.ok(Number.isFinite(arr[i]), `${label}[${i}] is not finite: ${arr[i]}`)
  }
}

describe("PDE dual-syntax parser and validator", () => {
  it("normalizes subscript shorthand and pderiv() identically", () => {
    const vars = ["u"]
    assert.equal(
      normalizePdeExpression("u_t = 0.2 * (u_xx + u_yy)", vars).normalized,
      normalizePdeExpression("pderiv(u, t) = 0.2 * (pderiv(u, x, 2) + pderiv(u, y, 2))", vars).normalized,
    )
    assert.equal(
      normalizePdeExpression("u_xy", vars).normalized,
      normalizePdeExpression("pderiv(u, x, 1, y, 1)", vars).normalized,
    )
    assert.equal(
      normalizePdeExpression("u_yx", vars).normalized,
      normalizePdeExpression("u_xy", vars).normalized,
    )
  })

  it("rejects spatial/temporal derivatives above order 2", () => {
    const base = makePdeItemFromPreset("t-err", getPdePresetById("heat-2d")!)
    const bad: Pde3DItem = {
      ...base,
      equations: { u: "u_t = u_xxx" },
    }
    const res = validatePdeItem(bad)
    assert.equal(res.valid, false)
    assert.ok(res.errors.length > 0)
  })
})

describe("PDE analytical benchmarks", () => {
  it("1D Heat equation matches exact decaying sine mode", () => {
    const preset = getPdePresetById("heat-1d-spacetime")!
    const D = 0.2
    const L = Math.PI
    const item: Pde3DItem = {
      ...makePdeItemFromPreset("heat-1d-exact", preset),
      dimension: 1,
      timeDependent: true,
      variables: ["u"],
      equations: { u: `u_t = ${D} * u_xx` },
      initialConditions: { u: { valueExpr: "sin(x)", velocityExpr: "0" } },
      boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
      domain: {
        xMin: 0, xMax: L, yMin: -2, yMax: 2, zMin: -2, zMax: 2,
        nx: 41, ny: 1, nz: 1, tStart: 0, tEnd: 1.0,
      },
      solver: {
        solverId: "crank-nicolson",
        timeStep: 0.01,
        maxIterations: 60,
        tolerance: 1e-7,
        relaxation: 1.7,
        snapshotCount: 11,
        backend: "worker",
        memoryBudgetMb: 32,
        autoSolve: false,
      },
    }
    const sol = solvePdeItem(item)
    assert.equal(sol.status, "converged", `Expected converged, got ${sol.status}: ${sol.message}`)
    const finalSnap = sol.snapshots[sol.snapshots.length - 1]
    const decay = Math.exp(-D * finalSnap.time)
    let maxErr = 0
    for (let ix = 0; ix < sol.nx; ix++) {
      const x = (ix / (sol.nx - 1)) * L
      const exact = Math.sin(x) * decay
      const num = finalSnap.values.u[ix]
      maxErr = Math.max(maxErr, Math.abs(num - exact))
    }
    assert.ok(maxErr < 0.01, `1D Heat max error ${maxErr} exceeded 0.01`)
  })

  it("2D Poisson manufactured solution converges with CG and SOR", () => {
    const preset = getPdePresetById("poisson-2d")!
    const base: Pde3DItem = {
      ...makePdeItemFromPreset("poisson-exact", preset),
      equations: { u: "pderiv(u, x, 2) + pderiv(u, y, 2) = -2 * pi^2 * sin(pi * x) * sin(pi * y)" },
      boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
      domain: {
        xMin: 0, xMax: 1, yMin: 0, yMax: 1, zMin: -1, zMax: 1,
        nx: 25, ny: 25, nz: 1, tStart: 0, tEnd: 1,
      },
    }
    for (const solverId of ["cg", "sor"] as const) {
      const item: Pde3DItem = {
        ...base,
        solver: { ...base.solver, solverId, maxIterations: 2000, tolerance: 1e-6, relaxation: 1.72 },
      }
      const sol = solvePdeItem(item)
      assert.equal(sol.status, "converged", `${solverId} status=${sol.status} msg=${sol.message}`)
      const arr = sol.snapshots[0].values.u
      let maxErr = 0
      for (let iy = 0; iy < sol.ny; iy++) {
        const y = iy / (sol.ny - 1)
        for (let ix = 0; ix < sol.nx; ix++) {
          const x = ix / (sol.nx - 1)
          const exact = Math.sin(Math.PI * x) * Math.sin(Math.PI * y)
          maxErr = Math.max(maxErr, Math.abs(arr[iy * sol.nx + ix] - exact))
        }
      }
      assert.ok(maxErr < 0.01, `Poisson ${solverId} max error ${maxErr} exceeded 0.01`)
    }
  })

  it("1D Wave standing mode matches d'Alembert analytical solution via Leapfrog", () => {
    const preset = getPdePresetById("wave-2d")!
    const c = 1.0
    const item: Pde3DItem = {
      ...makePdeItemFromPreset("wave-1d-exact", preset),
      dimension: 1,
      timeDependent: true,
      equations: { u: `u_tt = ${c * c} * u_xx` },
      initialConditions: { u: { valueExpr: "sin(pi * x)", velocityExpr: "0" } },
      boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
      domain: {
        xMin: 0, xMax: 1, yMin: -1, yMax: 1, zMin: -1, zMax: 1,
        nx: 41, ny: 1, nz: 1, tStart: 0, tEnd: 0.5,
      },
      solver: {
        solverId: "leapfrog",
        timeStep: 0.005,
        maxIterations: 40,
        tolerance: 1e-6,
        relaxation: 1.7,
        snapshotCount: 11,
        backend: "worker",
        memoryBudgetMb: 32,
        autoSolve: false,
      },
    }
    const sol = solvePdeItem(item)
    assert.equal(sol.status, "converged", `Wave status=${sol.status}: ${sol.message}`)
    const snap = sol.snapshots[sol.snapshots.length - 1]
    let maxErr = 0
    for (let ix = 0; ix < sol.nx; ix++) {
      const x = ix / (sol.nx - 1)
      const exact = Math.cos(Math.PI * c * snap.time) * Math.sin(Math.PI * x)
      maxErr = Math.max(maxErr, Math.abs(snap.values.u[ix] - exact))
    }
    assert.ok(maxErr < 0.02, `Wave max error ${maxErr} exceeded 0.02`)
  })

  it("1D Advection with periodic BCs transports pulse (Upwind and Lax-Wendroff)", () => {
    const preset = getPdePresetById("advection-2d")!
    for (const solverId of ["upwind", "lax-wendroff"] as const) {
      const item: Pde3DItem = {
        ...makePdeItemFromPreset(`adv-${solverId}`, preset),
        dimension: 1,
        equations: { u: "u_t = -1.0 * u_x" },
        initialConditions: { u: { valueExpr: "sin(2 * pi * x)", velocityExpr: "0" } },
        boundaryConditions: { u: makeUniformBoundaries("periodic", "0") },
        domain: {
          xMin: 0, xMax: 1, yMin: -1, yMax: 1, zMin: -1, zMax: 1,
          nx: 48, ny: 1, nz: 1, tStart: 0, tEnd: 0.25,
        },
        solver: {
          solverId,
          timeStep: 0.004,
          maxIterations: 40,
          tolerance: 1e-6,
          relaxation: 1.7,
          snapshotCount: 6,
          backend: "worker",
          memoryBudgetMb: 32,
          autoSolve: false,
        },
      }
      const sol = solvePdeItem(item)
      assert.equal(sol.status, "converged", `${solverId} status=${sol.status}`)
      const snap = sol.snapshots[sol.snapshots.length - 1]
      let maxErr = 0
      for (let ix = 0; ix < sol.nx; ix++) {
        const x = ix / (sol.nx - 1)
        const exact = Math.sin(2 * Math.PI * (x - snap.time))
        maxErr = Math.max(maxErr, Math.abs(snap.values.u[ix] - exact))
      }
      const tol = solverId === "lax-wendroff" ? 0.06 : 0.28
      assert.ok(maxErr < tol, `${solverId} advection error ${maxErr} >= ${tol}`)
    }
  })

  it("reports diverged honestly for unstable explicit Euler step", () => {
    const item = makePdeItemFromPreset("unstable", getPdePresetById("heat-2d")!)
    item.solver.solverId = "explicit-euler"
    item.solver.timeStep = 0.5 // far above CFL/diffusion stability limit
    item.domain.tEnd = 4.0
    const sol = solvePdeItem(item)
    assert.equal(sol.status, "diverged", `Expected diverged, got ${sol.status}`)
  })
})

describe("Coupled, nonlinear, 3D solvers and geometry builder", () => {
  it("runs coupled Gray-Scott 2D and nonlinear Burgers 2D without NaNs", () => {
    for (const pid of ["reaction-diffusion-2d", "burgers-2d"]) {
      const item = makePdeItemFromPreset(pid, getPdePresetById(pid)!)
      item.domain.nx = 21
      item.domain.ny = 21
      item.domain.tEnd = pid === "burgers-2d" ? 0.6 : 1.0
      item.solver.snapshotCount = 6
      const sol = solvePdeItem(item)
      assert.equal(sol.status, "converged", `${pid} failed: ${sol.status} ${sol.message}`)
      for (const v of item.variables) {
        assertFiniteFloat32(sol.snapshots[sol.snapshots.length - 1].values[v], `${pid}.${v}`)
      }
    }
  })

  it("solves 3D Heat, interpolates trilinearly, and builds clipped scene geometry", () => {
    const item = makePdeItemFromPreset("heat-3d-test", getPdePresetById("heat-3d")!)
    item.domain.nx = 13
    item.domain.ny = 13
    item.domain.nz = 13
    item.domain.tEnd = 0.3
    item.solver.snapshotCount = 5
    item.probes = [
      { id: "p1", label: "P1", u: 0.5, v: 0.5, w: 0.5, color: "#ff0000", visible: true, showGradient: true },
    ]
    const sol = solvePdeItem(item)
    assert.equal(sol.status, "converged", `heat-3d failed: ${sol.status} ${sol.message}`)

    const sample = samplePdeField(sol, "u", 0, 0, 0, 0)
    assert.equal(sample.interpolated, true)
    assert.ok(sample.valid && sample.value > 1.5, `Expected center hotspot > 1.5, got ${sample.value}`)
    const interp = interpolatePdeBuffer(sol.snapshots[0].values.u, sol, 0.2, -0.1, 0.1)
    assert.ok(Number.isFinite(interp))

    for (const mode of ["slices-iso", "volumetric", "vector-field", "streamlines"] as const) {
      item.visual.mode = mode
      const lb = new LineBufferBuilder()
      const smb = new SurfaceMeshBuilder()
      const markers: Plot3DSceneData["screenMarkers"] = []
      const labels: Plot3DSceneData["screenLabels"] = []
      buildPdeSceneGeometry({
        item,
        field: sol,
        bounds: TEST_BOUNDS,
        palette: TEST_PALETTE,
        lineBuilder: lb,
        surfaceBuilder: smb,
        screenMarkers: markers,
        screenLabels: labels,
        selectedHandle: null,
      })
      assertFiniteFloat32(lb.toArray(), `heat-3d.${mode}.lines`)
      const { opaque, translucent } = smb.toArrays()
      assertFiniteFloat32(opaque, `heat-3d.${mode}.opaque`)
      assertFiniteFloat32(translucent, `heat-3d.${mode}.translucent`)
    }
  })
})
