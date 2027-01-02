import type { Bounds3D, SurfaceColormap3D, Vec3 } from "./plot3dTypes"

export type PdeDimension = 1 | 2 | 3

export type PdeFamily =
  | "elliptic"
  | "parabolic"
  | "hyperbolic"
  | "reaction-diffusion"
  | "coupled"
  | "nonlinear"
  | "unsupported"

export type PdeBoundaryType = "dirichlet" | "neumann" | "periodic"

export type PdeFaceKey = "xMin" | "xMax" | "yMin" | "yMax" | "zMin" | "zMax"

export type PdeSolverId =
  | "jacobi"
  | "gauss-seidel"
  | "sor"
  | "cg"
  | "explicit-euler"
  | "rk2"
  | "crank-nicolson"
  | "leapfrog"
  | "upwind"
  | "lax-wendroff"

export type PdeComputeBackend = "auto" | "worker" | "gpu"

export type PdeSolverStatus =
  | "idle"
  | "running"
  | "converged"
  | "diverged"
  | "cancelled"
  | "unsupported"
  | "error"

export type PdeVisualMode =
  | "curve"
  | "spacetime"
  | "height"
  | "heatmap"
  | "height-contours"
  | "slices"
  | "isosurface"
  | "slices-iso"
  | "volumetric"
  | "vector-field"
  | "streamlines"

export interface PdeBoundaryFaceConfig {
  type: PdeBoundaryType
  valueExpr: string
}

export type PdeVariableBoundaries = Record<PdeFaceKey, PdeBoundaryFaceConfig>

export interface PdeInitialCondition {
  valueExpr: string
  /** Used for second-order-in-time PDEs such as the wave equation (u_t at t=0). */
  velocityExpr: string
}

export interface PdeDomainConfig {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
  zMin: number
  zMax: number
  nx: number
  ny: number
  nz: number
  tStart: number
  tEnd: number
}

export interface PdeSolverConfig {
  solverId: PdeSolverId
  timeStep: number
  maxIterations: number
  tolerance: number
  /** Relaxation factor ω for SOR (typically 1.0–1.95). */
  relaxation: number
  /** Maximum cached time snapshots for playback scrubbing. */
  snapshotCount: number
  backend: PdeComputeBackend
  /** Soft memory budget in megabytes for snapshot storage. */
  memoryBudgetMb: number
  /** Auto-solve when mathematical or solver inputs change. */
  autoSolve: boolean
}

export interface PdeSlicePlaneConfig {
  enabled: boolean
  /** Normalized slice offset in [0, 1] across the corresponding spatial axis. */
  offset: number
}

export interface PdeSlicePlanesConfig {
  x: PdeSlicePlaneConfig
  y: PdeSlicePlaneConfig
  z: PdeSlicePlaneConfig
}

export interface PdePlaybackConfig {
  playing: boolean
  currentTime: number
  speed: number
  loop: boolean
}

export interface PdeProbe3D {
  id: string
  label: string
  /** Normalized coordinates [0, 1] inside the PDE spatial domain. */
  u: number
  v: number
  w: number
  color: string
  visible: boolean
  showGradient: boolean
}

export interface PdeVisualConfig {
  activeVariable: string
  mode: PdeVisualMode
  colormap: SurfaceColormap3D
  reverseColormap: boolean
  valueRangeMode: "auto" | "manual"
  valueMin: number
  valueMax: number
  opacity: number
  surfaceHeightScale: number
  showContours: boolean
  contourInterval: number
  projectedContoursXY: boolean
  slicePlanes: PdeSlicePlanesConfig
  isoValues: number[]
  /** Component variable names for vector-field/streamline modes (falls back to gradient if empty). */
  vectorCompX: string
  vectorCompY: string
  vectorCompZ: string
  vectorDensity: number
  vectorScale: number
  /** Subsampling stride >= 1 for visualization meshes. */
  viewStride: number
}

export interface Pde3DItem {
  id: string
  kind: "pde"
  name: string
  color: string
  visible: boolean
  presetId: string | null
  dimension: PdeDimension
  timeDependent: boolean
  variables: string[]
  /** Keyed by variable name; supports shorthand (u_t, u_xx) and pderiv(u, x, 2). */
  equations: Record<string, string>
  initialConditions: Record<string, PdeInitialCondition>
  boundaryConditions: Record<string, PdeVariableBoundaries>
  domain: PdeDomainConfig
  solver: PdeSolverConfig
  visual: PdeVisualConfig
  playback: PdePlaybackConfig
  probes: PdeProbe3D[]
}

export interface PdeSnapshot {
  time: number
  /** Flattened grid data per variable in row-major order: idx = (iz * ny + iy) * nx + ix. */
  values: Record<string, Float32Array>
  minByVar: Record<string, number>
  maxByVar: Record<string, number>
}

export interface PdeDiagnostics {
  iterations: number
  residual: number | null
  residualHistory: number[]
  cfl: number | null
  diffusionNumber: number | null
  stabilityNote: string | null
  energyHistory: number[]
  wallTimeMs: number
  backendUsed: "worker" | "gpu" | "sync"
  memoryBytes: number
  solverLabel: string
  warnings: string[]
}

export interface PdeSolutionField {
  itemId: string
  solverHash: string
  dimension: PdeDimension
  timeDependent: boolean
  variables: string[]
  nx: number
  ny: number
  nz: number
  dx: number
  dy: number
  dz: number
  domain: {
    xMin: number
    xMax: number
    yMin: number
    yMax: number
    zMin: number
    zMax: number
  }
  tStart: number
  tEnd: number
  snapshots: PdeSnapshot[]
  status: PdeSolverStatus
  message: string | null
  diagnostics: PdeDiagnostics
}

export interface PdeSampleResult {
  valid: boolean
  interpolated: true
  value: number
  gradient: Vec3
  partials: {
    ux: number
    uy: number
    uz: number
    uxx: number
    uyy: number
    uzz: number
    uxy: number
    uxz: number
    uyz: number
  }
  laplacian: number
  time: number
}

/**
 * Pluggable solver interface designed so finite-element or spectral methods
 * can be registered without modifying visualization or inspection modules.
 */
export interface PdeSolverDescriptor {
  id: PdeSolverId
  label: string
  methodFamily: "finite-difference" | "finite-element" | "spectral"
  supportedFamilies: PdeFamily[]
  timeDependent: boolean
  implicit: boolean
  description: string
}

export interface PdePresetDefinition {
  id: string
  name: string
  category: "Elliptic" | "Parabolic" | "Hyperbolic" | "Coupled & Nonlinear" | "1D & 3D"
  shortDesc: string
  dimension: PdeDimension
  timeDependent: boolean
  variables: string[]
  equations: Record<string, string>
  initialConditions: Record<string, PdeInitialCondition>
  boundaryConditions: Record<string, PdeVariableBoundaries>
  domain: PdeDomainConfig
  solver: Partial<PdeSolverConfig>
  visual: Partial<PdeVisualConfig>
}

export const PDE_SOLVER_DESCRIPTORS: PdeSolverDescriptor[] = [
  {
    id: "sor",
    label: "SOR (Successive Over-Relaxation)",
    methodFamily: "finite-difference",
    supportedFamilies: ["elliptic"],
    timeDependent: false,
    implicit: true,
    description: "Fast iterative relaxation solver for stationary Laplace and Poisson equations.",
  },
  {
    id: "cg",
    label: "Conjugate Gradient (CG)",
    methodFamily: "finite-difference",
    supportedFamilies: ["elliptic"],
    timeDependent: false,
    implicit: true,
    description: "Krylov solver for symmetric positive-definite linear elliptic systems.",
  },
  {
    id: "gauss-seidel",
    label: "Gauss–Seidel",
    methodFamily: "finite-difference",
    supportedFamilies: ["elliptic"],
    timeDependent: false,
    implicit: true,
    description: "In-place stationary relaxation solver.",
  },
  {
    id: "jacobi",
    label: "Jacobi",
    methodFamily: "finite-difference",
    supportedFamilies: ["elliptic"],
    timeDependent: false,
    implicit: true,
    description: "Parallel-friendly simultaneous relaxation solver.",
  },
  {
    id: "explicit-euler",
    label: "Explicit Euler (FTCS)",
    methodFamily: "finite-difference",
    supportedFamilies: ["parabolic", "reaction-diffusion", "coupled", "nonlinear"],
    timeDependent: true,
    implicit: false,
    description: "Forward-time central-space scheme; requires small stable time steps.",
  },
  {
    id: "rk2",
    label: "Runge–Kutta 2 (Heun)",
    methodFamily: "finite-difference",
    supportedFamilies: ["parabolic", "reaction-diffusion", "coupled", "nonlinear", "hyperbolic"],
    timeDependent: true,
    implicit: false,
    description: "Second-order explicit time integration with improved phase and amplitude accuracy.",
  },
  {
    id: "crank-nicolson",
    label: "Crank–Nicolson (Implicit)",
    methodFamily: "finite-difference",
    supportedFamilies: ["parabolic", "reaction-diffusion", "coupled", "nonlinear"],
    timeDependent: true,
    implicit: true,
    description: "Second-order implicit time integrator solved with inner relaxation sweeps.",
  },
  {
    id: "leapfrog",
    label: "Leapfrog / Velocity Verlet",
    methodFamily: "finite-difference",
    supportedFamilies: ["hyperbolic", "nonlinear"],
    timeDependent: true,
    implicit: false,
    description: "Energy-preserving second-order time integrator for wave equations (u_tt).",
  },
  {
    id: "upwind",
    label: "Upwind (First-Order)",
    methodFamily: "finite-difference",
    supportedFamilies: ["hyperbolic", "nonlinear"],
    timeDependent: true,
    implicit: false,
    description: "Monotone directional difference scheme for first-order advection.",
  },
  {
    id: "lax-wendroff",
    label: "Lax–Wendroff (Second-Order)",
    methodFamily: "finite-difference",
    supportedFamilies: ["hyperbolic", "nonlinear"],
    timeDependent: true,
    implicit: false,
    description: "Second-order low-diffusion advection scheme.",
  },
]

export const DEFAULT_PDE_MEMORY_BUDGET_MB = 64
export const PDE_MAX_CELLS_2D = 160 * 160
export const PDE_MAX_CELLS_3D = 44 * 44 * 44
export const PDE_MAX_CELLS_1D = 512

export function makeUniformBoundaries(
  type: PdeBoundaryType = "dirichlet",
  valueExpr = "0",
): PdeVariableBoundaries {
  return {
    xMin: { type, valueExpr },
    xMax: { type, valueExpr },
    yMin: { type, valueExpr },
    yMax: { type, valueExpr },
    zMin: { type, valueExpr },
    zMax: { type, valueExpr },
  }
}

export const PDE_PRESETS: PdePresetDefinition[] = [
  {
    id: "heat-2d",
    name: "Heat 2D",
    category: "Parabolic",
    shortDesc: "2D thermal diffusion of a Gaussian hotspot with Dirichlet edges.",
    dimension: 2,
    timeDependent: true,
    variables: ["u"],
    equations: { u: "u_t = 0.25 * (u_xx + u_yy)" },
    initialConditions: {
      u: { valueExpr: "2.2 * exp(-((x - 0.5)^2 + (y + 0.3)^2) / 0.65)", velocityExpr: "0" },
    },
    boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
    domain: {
      xMin: -3, xMax: 3, yMin: -3, yMax: 3, zMin: -2, zMax: 2,
      nx: 45, ny: 45, nz: 1, tStart: 0, tEnd: 2.4,
    },
    solver: { solverId: "explicit-euler", timeStep: 0.015, snapshotCount: 36, tolerance: 1e-5 },
    visual: { mode: "height-contours", colormap: "inferno", surfaceHeightScale: 1.0, showContours: true, contourInterval: 0.25 },
  },
  {
    id: "laplace-2d",
    name: "Laplace 2D",
    category: "Elliptic",
    shortDesc: "Stationary harmonic field driven by sinusoidal boundary temperatures.",
    dimension: 2,
    timeDependent: false,
    variables: ["u"],
    equations: { u: "u_xx + u_yy = 0" },
    initialConditions: { u: { valueExpr: "0", velocityExpr: "0" } },
    boundaryConditions: {
      u: {
        xMin: { type: "dirichlet", valueExpr: "0" },
        xMax: { type: "dirichlet", valueExpr: "0" },
        yMin: { type: "dirichlet", valueExpr: "-1.5 * sin(pi * (x + 3) / 6)" },
        yMax: { type: "dirichlet", valueExpr: "1.8 * sin(pi * (x + 3) / 6)" },
        zMin: { type: "dirichlet", valueExpr: "0" },
        zMax: { type: "dirichlet", valueExpr: "0" },
      },
    },
    domain: {
      xMin: -3, xMax: 3, yMin: -3, yMax: 3, zMin: -2, zMax: 2,
      nx: 49, ny: 49, nz: 1, tStart: 0, tEnd: 1,
    },
    solver: { solverId: "sor", maxIterations: 2500, tolerance: 1e-5, relaxation: 1.78 },
    visual: { mode: "height-contours", colormap: "coolwarm", surfaceHeightScale: 1.0, showContours: true, contourInterval: 0.25 },
  },
  {
    id: "poisson-2d",
    name: "Poisson 2D",
    category: "Elliptic",
    shortDesc: "Elliptic potential field u_xx + u_yy = -f(x, y) with zero Dirichlet boundary.",
    dimension: 2,
    timeDependent: false,
    variables: ["u"],
    equations: { u: "pderiv(u, x, 2) + pderiv(u, y, 2) = -2 * sin(pi * x / 3) * cos(pi * y / 3)" },
    initialConditions: { u: { valueExpr: "0", velocityExpr: "0" } },
    boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
    domain: {
      xMin: -3, xMax: 3, yMin: -3, yMax: 3, zMin: -2, zMax: 2,
      nx: 49, ny: 49, nz: 1, tStart: 0, tEnd: 1,
    },
    solver: { solverId: "cg", maxIterations: 1500, tolerance: 1e-6, relaxation: 1.75 },
    visual: { mode: "height-contours", colormap: "viridis", surfaceHeightScale: 1.2, showContours: true, contourInterval: 0.15 },
  },
  {
    id: "wave-2d",
    name: "Wave 2D",
    category: "Hyperbolic",
    shortDesc: "Vibrating membrane governed by the second-order wave equation u_tt = c²Δu.",
    dimension: 2,
    timeDependent: true,
    variables: ["u"],
    equations: { u: "u_tt = 1.6 * (u_xx + u_yy)" },
    initialConditions: {
      u: {
        valueExpr: "1.8 * exp(-(x^2 + y^2) / 0.55) - 0.7 * exp(-((x - 1.4)^2 + (y - 1.1)^2) / 0.5)",
        velocityExpr: "0",
      },
    },
    boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
    domain: {
      xMin: -3.2, xMax: 3.2, yMin: -3.2, yMax: 3.2, zMin: -2, zMax: 2,
      nx: 49, ny: 49, nz: 1, tStart: 0, tEnd: 4.5,
    },
    solver: { solverId: "leapfrog", timeStep: 0.025, snapshotCount: 45 },
    visual: { mode: "height", colormap: "coolwarm", surfaceHeightScale: 1.0, showContours: false },
  },
  {
    id: "advection-2d",
    name: "Advection 2D",
    category: "Hyperbolic",
    shortDesc: "Transport of a scalar pulse by constant velocity using periodic boundaries.",
    dimension: 2,
    timeDependent: true,
    variables: ["u"],
    equations: { u: "u_t = -1.1 * u_x - 0.65 * u_y" },
    initialConditions: {
      u: { valueExpr: "2.0 * exp(-((x + 1.1)^2 + (y + 0.6)^2) / 0.7)", velocityExpr: "0" },
    },
    boundaryConditions: { u: makeUniformBoundaries("periodic", "0") },
    domain: {
      xMin: -3.2, xMax: 3.2, yMin: -3.2, yMax: 3.2, zMin: -2, zMax: 2,
      nx: 48, ny: 48, nz: 1, tStart: 0, tEnd: 4.0,
    },
    solver: { solverId: "lax-wendroff", timeStep: 0.025, snapshotCount: 40 },
    visual: { mode: "height-contours", colormap: "viridis", surfaceHeightScale: 0.9, showContours: true, contourInterval: 0.3 },
  },
  {
    id: "reaction-diffusion-2d",
    name: "Gray–Scott 2D",
    category: "Coupled & Nonlinear",
    shortDesc: "Coupled nonlinear activator–inhibitor reaction-diffusion pattern generator.",
    dimension: 2,
    timeDependent: true,
    variables: ["u", "v"],
    equations: {
      u: "u_t = 0.16 * (u_xx + u_yy) - u * v^2 + 0.035 * (1 - u)",
      v: "v_t = 0.08 * (v_xx + v_yy) + u * v^2 - (0.035 + 0.060) * v",
    },
    initialConditions: {
      u: { valueExpr: "1 - 0.5 * exp(-(x^2 + y^2) / 0.6)", velocityExpr: "0" },
      v: { valueExpr: "0.25 * exp(-(x^2 + y^2) / 0.5) + 0.22 * exp(-((x - 1.1)^2 + (y + 0.8)^2) / 0.35)", velocityExpr: "0" },
    },
    boundaryConditions: {
      u: makeUniformBoundaries("periodic", "0"),
      v: makeUniformBoundaries("periodic", "0"),
    },
    domain: {
      xMin: -3.5, xMax: 3.5, yMin: -3.5, yMax: 3.5, zMin: -2, zMax: 2,
      nx: 48, ny: 48, nz: 1, tStart: 0, tEnd: 120,
    },
    solver: { solverId: "rk2", timeStep: 0.05, snapshotCount: 30 },
    visual: { activeVariable: "v", mode: "heatmap", colormap: "plasma", surfaceHeightScale: 2.2, valueRangeMode: "auto" },
  },
  {
    id: "burgers-2d",
    name: "Viscous Burgers 2D",
    category: "Coupled & Nonlinear",
    shortDesc: "Nonlinear advection-diffusion steepening a smooth wave front.",
    dimension: 2,
    timeDependent: true,
    variables: ["u"],
    equations: { u: "u_t = 0.12 * (u_xx + u_yy) - u * u_x - 0.4 * u * u_y" },
    initialConditions: {
      u: { valueExpr: "1.6 * exp(-(x^2 + y^2) / 1.1)", velocityExpr: "0" },
    },
    boundaryConditions: { u: makeUniformBoundaries("periodic", "0") },
    domain: {
      xMin: -3.2, xMax: 3.2, yMin: -3.2, yMax: 3.2, zMin: -2, zMax: 2,
      nx: 46, ny: 46, nz: 1, tStart: 0, tEnd: 2.8,
    },
    solver: { solverId: "rk2", timeStep: 0.012, snapshotCount: 36 },
    visual: { mode: "height-contours", colormap: "turbo", surfaceHeightScale: 1.0, showContours: true, contourInterval: 0.2 },
  },
  {
    id: "coupled-diffusion-2d",
    name: "Coupled Diffusion 2D",
    category: "Coupled & Nonlinear",
    shortDesc: "Two-species linear diffusion with mutual exchange coupling.",
    dimension: 2,
    timeDependent: true,
    variables: ["u", "v"],
    equations: {
      u: "u_t = 0.22 * (u_xx + u_yy) - 0.6 * (u - v)",
      v: "v_t = 0.08 * (v_xx + v_yy) + 0.6 * (u - v)",
    },
    initialConditions: {
      u: { valueExpr: "2.0 * exp(-((x + 1.0)^2 + y^2) / 0.7)", velocityExpr: "0" },
      v: { valueExpr: "-1.6 * exp(-((x - 1.0)^2 + y^2) / 0.7)", velocityExpr: "0" },
    },
    boundaryConditions: {
      u: makeUniformBoundaries("neumann", "0"),
      v: makeUniformBoundaries("neumann", "0"),
    },
    domain: {
      xMin: -3.2, xMax: 3.2, yMin: -3.2, yMax: 3.2, zMin: -2, zMax: 2,
      nx: 44, ny: 44, nz: 1, tStart: 0, tEnd: 2.8,
    },
    solver: { solverId: "crank-nicolson", timeStep: 0.035, snapshotCount: 32, tolerance: 1e-4, maxIterations: 35 },
    visual: { activeVariable: "u", mode: "height-contours", colormap: "coolwarm", surfaceHeightScale: 1.0, showContours: true, contourInterval: 0.2 },
  },
  {
    id: "heat-1d-spacetime",
    name: "Heat 1D (Space-Time)",
    category: "1D & 3D",
    shortDesc: "1D heat equation rendered as an extruded u(x, t) space-time surface.",
    dimension: 1,
    timeDependent: true,
    variables: ["u"],
    equations: { u: "u_t = 0.28 * u_xx" },
    initialConditions: {
      u: { valueExpr: "sin(pi * (x + 3) / 6) + 0.9 * sin(3 * pi * (x + 3) / 6)", velocityExpr: "0" },
    },
    boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
    domain: {
      xMin: -3, xMax: 3, yMin: -2, yMax: 2, zMin: -2, zMax: 2,
      nx: 96, ny: 1, nz: 1, tStart: 0, tEnd: 4.0,
    },
    solver: { solverId: "crank-nicolson", timeStep: 0.025, snapshotCount: 48, tolerance: 1e-5, maxIterations: 40 },
    visual: { mode: "spacetime", colormap: "plasma", surfaceHeightScale: 1.1, showContours: true, contourInterval: 0.25 },
  },
  {
    id: "heat-3d",
    name: "Heat 3D",
    category: "1D & 3D",
    shortDesc: "3D heat diffusion viewed with interactive slicing planes and isosurface shells.",
    dimension: 3,
    timeDependent: true,
    variables: ["u"],
    equations: { u: "u_t = 0.22 * (u_xx + u_yy + u_zz)" },
    initialConditions: {
      u: { valueExpr: "2.4 * exp(-(x^2 + y^2 + z^2) / 0.85)", velocityExpr: "0" },
    },
    boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
    domain: {
      xMin: -2.8, xMax: 2.8, yMin: -2.8, yMax: 2.8, zMin: -2.0, zMax: 2.0,
      nx: 21, ny: 21, nz: 19, tStart: 0, tEnd: 2.0,
    },
    solver: { solverId: "explicit-euler", timeStep: 0.02, snapshotCount: 22 },
    visual: {
      mode: "slices-iso",
      colormap: "inferno",
      opacity: 0.72,
      isoValues: [0.6, 1.2],
      slicePlanes: {
        x: { enabled: false, offset: 0.5 },
        y: { enabled: false, offset: 0.5 },
        z: { enabled: true, offset: 0.5 },
      },
    },
  },
  {
    id: "poisson-3d",
    name: "Poisson 3D",
    category: "1D & 3D",
    shortDesc: "3D electrostatic potential from opposite Gaussian source charges.",
    dimension: 3,
    timeDependent: false,
    variables: ["u"],
    equations: {
      u: "u_xx + u_yy + u_zz = -4 * exp(-((x + 0.9)^2 + y^2 + z^2) / 0.35) + 4 * exp(-((x - 0.9)^2 + y^2 + z^2) / 0.35)",
    },
    initialConditions: { u: { valueExpr: "0", velocityExpr: "0" } },
    boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
    domain: {
      xMin: -2.8, xMax: 2.8, yMin: -2.8, yMax: 2.8, zMin: -2.0, zMax: 2.0,
      nx: 21, ny: 21, nz: 19, tStart: 0, tEnd: 1,
    },
    solver: { solverId: "cg", maxIterations: 600, tolerance: 1e-5, relaxation: 1.65 },
    visual: {
      mode: "slices-iso",
      colormap: "coolwarm",
      opacity: 0.68,
      isoValues: [-0.28, 0.28],
      slicePlanes: {
        x: { enabled: false, offset: 0.5 },
        y: { enabled: true, offset: 0.5 },
        z: { enabled: true, offset: 0.5 },
      },
    },
  },
  {
    id: "wave-3d",
    name: "Wave 3D",
    category: "1D & 3D",
    shortDesc: "Spherical acoustic wave pulse expanding in a 3D cavity.",
    dimension: 3,
    timeDependent: true,
    variables: ["u"],
    equations: { u: "u_tt = 1.1 * (u_xx + u_yy + u_zz)" },
    initialConditions: {
      u: { valueExpr: "2.2 * exp(-(x^2 + y^2 + z^2) / 0.45)", velocityExpr: "0" },
    },
    boundaryConditions: { u: makeUniformBoundaries("dirichlet", "0") },
    domain: {
      xMin: -2.8, xMax: 2.8, yMin: -2.8, yMax: 2.8, zMin: -2.0, zMax: 2.0,
      nx: 21, ny: 21, nz: 19, tStart: 0, tEnd: 2.4,
    },
    solver: { solverId: "leapfrog", timeStep: 0.03, snapshotCount: 22 },
    visual: {
      mode: "slices-iso",
      colormap: "coolwarm",
      opacity: 0.65,
      isoValues: [0.35],
      slicePlanes: {
        x: { enabled: false, offset: 0.5 },
        y: { enabled: false, offset: 0.5 },
        z: { enabled: true, offset: 0.5 },
      },
    },
  },
]

export function getPdePresetById(id: string): PdePresetDefinition | undefined {
  return PDE_PRESETS.find((p) => p.id === id)
}

export function makeDefaultPdeVisualConfig(
  dimension: PdeDimension,
  activeVariable: string,
  patch: Partial<PdeVisualConfig> = {},
): PdeVisualConfig {
  return {
    activeVariable,
    mode:
      dimension === 1
        ? "spacetime"
        : dimension === 3
          ? "slices-iso"
          : "height-contours",
    colormap: "inferno",
    reverseColormap: false,
    valueRangeMode: "auto",
    valueMin: -1,
    valueMax: 1,
    opacity: dimension === 3 ? 0.72 : 0.94,
    surfaceHeightScale: 1.0,
    showContours: dimension === 2,
    contourInterval: 0.25,
    projectedContoursXY: false,
    slicePlanes: {
      x: { enabled: false, offset: 0.5 },
      y: { enabled: false, offset: 0.5 },
      z: { enabled: true, offset: 0.5 },
    },
    isoValues: [0.5],
    vectorCompX: "",
    vectorCompY: "",
    vectorCompZ: "",
    vectorDensity: 6,
    vectorScale: 0.65,
    viewStride: 1,
    ...patch,
  }
}

export function makePdeItemFromPreset(
  id: string,
  preset: PdePresetDefinition,
  name?: string,
  color = "#0ea5e9",
): Pde3DItem {
  const activeVar = preset.visual.activeVariable ?? preset.variables[0] ?? "u"
  const solver: PdeSolverConfig = {
    solverId: preset.timeDependent ? "explicit-euler" : "sor",
    timeStep: preset.dimension === 3 ? 0.02 : 0.015,
    maxIterations: preset.timeDependent ? 40 : 2000,
    tolerance: 1e-5,
    relaxation: 1.75,
    snapshotCount: preset.dimension === 3 ? 22 : 36,
    backend: "auto",
    memoryBudgetMb: DEFAULT_PDE_MEMORY_BUDGET_MB,
    autoSolve: true,
    ...preset.solver,
  }
  const visual = makeDefaultPdeVisualConfig(preset.dimension, activeVar, preset.visual)
  return {
    id,
    kind: "pde",
    name: name ?? preset.name,
    color,
    visible: true,
    presetId: preset.id,
    dimension: preset.dimension,
    timeDependent: preset.timeDependent,
    variables: [...preset.variables],
    equations: { ...preset.equations },
    initialConditions: Object.fromEntries(
      Object.entries(preset.initialConditions).map(([k, v]) => [k, { ...v }]),
    ),
    boundaryConditions: Object.fromEntries(
      Object.entries(preset.boundaryConditions).map(([k, faces]) => [
        k,
        {
          xMin: { ...faces.xMin },
          xMax: { ...faces.xMax },
          yMin: { ...faces.yMin },
          yMax: { ...faces.yMax },
          zMin: { ...faces.zMin },
          zMax: { ...faces.zMax },
        },
      ]),
    ),
    domain: { ...preset.domain },
    solver,
    visual,
    playback: {
      playing: false,
      currentTime: preset.timeDependent ? preset.domain.tStart : 0,
      speed: 1.0,
      loop: true,
    },
    probes: [],
  }
}

export function makeDefaultPde3DItem(
  id: string,
  existingCount = 0,
  presetId = "heat-2d",
): Pde3DItem {
  const preset = getPdePresetById(presetId) ?? PDE_PRESETS[0]
  const palette = ["#0ea5e9", "#8b5cf6", "#10b981", "#f97316", "#ec4899"]
  return makePdeItemFromPreset(
    id,
    preset,
    `${preset.name}${existingCount > 0 ? ` ${existingCount + 1}` : ""}`,
    palette[existingCount % palette.length],
  )
}

/** Deterministic hash of mathematical and solver inputs (excludes visualization & playback). */
export function computePdeSolverHash(
  item: Pde3DItem,
  paramValues: Record<string, number>,
): string {
  const sortedParams = Object.keys(paramValues)
    .sort()
    .map((k) => [k, Number(paramValues[k]?.toFixed(6) ?? 0)])
  return JSON.stringify({
    d: item.dimension,
    t: item.timeDependent,
    v: item.variables,
    e: item.equations,
    ic: item.initialConditions,
    bc: item.boundaryConditions,
    dom: item.domain,
    s: {
      id: item.solver.solverId,
      dt: item.solver.timeStep,
      mi: item.solver.maxIterations,
      tol: item.solver.tolerance,
      rel: item.solver.relaxation,
      sn: item.solver.snapshotCount,
      be: item.solver.backend,
      mb: item.solver.memoryBudgetMb,
    },
    p: sortedParams,
  })
}

export function pdeNormalizedToWorld(
  domain: PdeSolutionField["domain"] | PdeDomainConfig,
  u: number,
  v: number,
  w: number,
): Vec3 {
  return {
    x: domain.xMin + u * (domain.xMax - domain.xMin),
    y: domain.yMin + v * (domain.yMax - domain.yMin),
    z: domain.zMin + w * (domain.zMax - domain.zMin),
  }
}

export function pdeWorldToNormalized(
  domain: PdeSolutionField["domain"] | PdeDomainConfig,
  p: Vec3,
): { u: number; v: number; w: number } {
  const sx = domain.xMax - domain.xMin
  const sy = domain.yMax - domain.yMin
  const sz = domain.zMax - domain.zMin
  return {
    u: Math.max(0, Math.min(1, sx > 1e-9 ? (p.x - domain.xMin) / sx : 0.5)),
    v: Math.max(0, Math.min(1, sy > 1e-9 ? (p.y - domain.yMin) / sy : 0.5)),
    w: Math.max(0, Math.min(1, sz > 1e-9 ? (p.z - domain.zMin) / sz : 0.5)),
  }
}

export function getPdeEffectiveBounds(item: Pde3DItem, fallback: Bounds3D): Bounds3D {
  return {
    xMin: Number.isFinite(item.domain.xMin) ? item.domain.xMin : fallback.xMin,
    xMax: Number.isFinite(item.domain.xMax) ? item.domain.xMax : fallback.xMax,
    yMin: item.dimension >= 2 ? item.domain.yMin : item.domain.tStart,
    yMax: item.dimension >= 2 ? item.domain.yMax : item.domain.tEnd,
    zMin: Number.isFinite(item.domain.zMin) ? item.domain.zMin : fallback.zMin,
    zMax: Number.isFinite(item.domain.zMax) ? item.domain.zMax : fallback.zMax,
  }
}

export function estimatePdeMemoryBytes(item: Pde3DItem): number {
  const nx = Math.max(2, Math.floor(item.domain.nx))
  const ny = item.dimension >= 2 ? Math.max(2, Math.floor(item.domain.ny)) : 1
  const nz = item.dimension >= 3 ? Math.max(2, Math.floor(item.domain.nz)) : 1
  const cells = nx * ny * nz
  const snaps = item.timeDependent ? Math.max(2, Math.floor(item.solver.snapshotCount)) : 1
  const vars = Math.max(1, item.variables.length)
  return cells * vars * snaps * 4
}
