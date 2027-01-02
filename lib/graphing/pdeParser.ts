import { compile, parse, type EvalFunction, type MathNode } from "mathjs"
import {
  PDE_MAX_CELLS_1D,
  PDE_MAX_CELLS_2D,
  PDE_MAX_CELLS_3D,
  PDE_SOLVER_DESCRIPTORS,
  estimatePdeMemoryBytes,
  type Pde3DItem,
  type PdeDimension,
  type PdeFaceKey,
  type PdeFamily,
  type PdeSolverId,
} from "./pdeTypes"

export type PdeDerivativeAxis = "t" | "x" | "y" | "z"

export interface PdeDerivativeRef {
  variable: string
  /** Canonical sorted derivative string, e.g., "t", "tt", "x", "xx", "xy". */
  multiIndex: string
  order: number
  isTime: boolean
  isMixed: boolean
  symbol: string
}

export interface ParsedPdeEquation {
  variable: string
  raw: string
  normalizedLhs: string
  normalizedRhs: string
  timeOrder: 0 | 1 | 2
  maxSpatialOrder: number
  hasMixedSpatial: boolean
  derivatives: PdeDerivativeRef[]
  coupledVariables: string[]
  isNonlinear: boolean
  /** Detected constant isotropic/anisotropic diffusion coefficients on RHS (for stability & elliptic). */
  diffCoeffs: { xx: number; yy: number; zz: number }
  /** Detected advection velocity components on RHS (coeff of u_x, u_y, u_z with negative sign for u_t + a·∇u = 0). */
  advectionVel: { x: number; y: number; z: number }
  /** Compiled RHS evaluator given canonical scope object. */
  evalRhs: ((scope: Record<string, number>) => number) | null
  /** For elliptic equations: normalized source term `f` in `∇·(D∇u) = f` (so `Δu = f`). */
  evalEllipticSource: ((scope: Record<string, number>) => number) | null
  /** Reaction/residual AST normalized expression for diagnostics. */
  errors: string[]
  warnings: string[]
}

export interface PdeValidationResult {
  valid: boolean
  family: PdeFamily
  timeDependent: boolean
  maxTimeOrder: 0 | 1 | 2
  maxSpatialOrder: number
  equations: Record<string, ParsedPdeEquation>
  compatibleSolvers: PdeSolverId[]
  errors: string[]
  warnings: string[]
  estimatedMemoryBytes: number
  cflEstimate: number | null
  diffusionNumberEstimate: number | null
  stabilityNote: string | null
  /** Extracted external parameter names (excluding x, y, z, t, variables, constants). */
  parameterNames: string[]
}

const RESERVED_CONSTANTS = new Set([
  "pi", "e", "tau", "phi", "inf", "Infinity", "NaN", "true", "false",
  "sin", "cos", "tan", "asin", "acos", "atan", "atan2",
  "sinh", "cosh", "tanh", "asinh", "acosh", "atanh",
  "exp", "log", "log10", "log2", "sqrt", "abs", "sign", "floor", "ceil", "round",
  "min", "max", "pow", "mod", "hypot", "erf", "gamma",
  "pderiv", "laplacian", "lap", "grad", "div",
])

const AXIS_ORDER: Record<string, number> = { t: 0, x: 1, y: 2, z: 3 }

export function canonicalMultiIndex(rawAxes: string): string {
  return rawAxes
    .split("")
    .sort((a, b) => (AXIS_ORDER[a] ?? 9) - (AXIS_ORDER[b] ?? 9))
    .join("")
}

export function pdeDerivSymbol(variable: string, multiIndex: string): string {
  return `__pd_${variable}_${canonicalMultiIndex(multiIndex)}`
}

/**
 * Rewrites both functional syntax `pderiv(u, x, 2)` / `pderiv(u, x, 1, y, 1)`
 * and subscript shorthand `u_t`, `u_xx`, `u_xy`, `u_tt` into canonical `__pd_*` symbols.
 */
export function normalizePdeExpression(
  expr: string,
  variables: string[],
  outDerivs?: Map<string, PdeDerivativeRef>,
): { normalized: string; errors: string[] } {
  const errors: string[] = []
  const varSet = new Set(variables)
  let s = expr.trim()

  const recordDeriv = (variable: string, rawAxes: string): string => {
    const canon = canonicalMultiIndex(rawAxes)
    const symbol = pdeDerivSymbol(variable, canon)
    const axes = new Set(canon.split(""))
    const isTime = axes.has("t")
    const spatialAxes = canon.split("").filter((a) => a !== "t")
    const isMixed = new Set(spatialAxes).size > 1
    if (outDerivs && !outDerivs.has(symbol)) {
      outDerivs.set(symbol, {
        variable,
        multiIndex: canon,
        order: canon.length,
        isTime,
        isMixed,
        symbol,
      })
    }
    return symbol
  }

  // 1. Expand pderiv(var, axis1 [, order1, axis2, order2, ...])
  let guard = 0
  while (/pderiv\s*\(/i.test(s) && guard++ < 64) {
    const match = /pderiv\s*\(/i.exec(s)
    if (!match) break
    const startIdx = match.index
    const openIdx = match.index + match[0].length - 1
    let depth = 0
    let closeIdx = -1
    for (let i = openIdx; i < s.length; i++) {
      if (s[i] === "(") depth++
      else if (s[i] === ")") {
        depth--
        if (depth === 0) {
          closeIdx = i
          break
        }
      }
    }
    if (closeIdx === -1) {
      errors.push("Unclosed parenthesis in pderiv(...).")
      break
    }
    const inner = s.slice(openIdx + 1, closeIdx)
    const args = inner.split(",").map((a) => a.trim()).filter(Boolean)
    if (args.length < 2) {
      errors.push(`pderiv(${inner}) requires at least a variable and an axis, e.g. pderiv(u, x, 2).`)
      s = s.slice(0, startIdx) + "0" + s.slice(closeIdx + 1)
      continue
    }
    const vName = args[0]
    if (!varSet.has(vName)) {
      errors.push(`Unknown dependent variable "${vName}" in pderiv(${inner}).`)
    }
    let axesStr = ""
    let i = 1
    let valid = true
    while (i < args.length) {
      const axisTok = args[i].toLowerCase()
      if (!/^[txyz]$/.test(axisTok)) {
        errors.push(`Invalid differentiation variable "${args[i]}" in pderiv(${inner}). Use x, y, z, or t.`)
        valid = false
        break
      }
      let order = 1
      if (i + 1 < args.length && /^\d+$/.test(args[i + 1])) {
        order = Number(args[i + 1])
        i += 2
      } else {
        i += 1
      }
      if (!Number.isInteger(order) || order < 1 || order > 6) {
        errors.push(`Invalid derivative order ${order} in pderiv(${inner}).`)
        valid = false
        break
      }
      axesStr += axisTok.repeat(order)
    }
    if (!valid || !axesStr) {
      s = s.slice(0, startIdx) + "0" + s.slice(closeIdx + 1)
      continue
    }
    const sym = recordDeriv(vName, axesStr)
    s = s.slice(0, startIdx) + sym + s.slice(closeIdx + 1)
  }

  // 2. Expand subscript shorthand: e.g. u_t, u_tt, u_x, u_xx, u_xy, v_yy
  if (variables.length > 0) {
    const escaped = [...variables]
      .sort((a, b) => b.length - a.length)
      .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    const re = new RegExp(`\\b(${escaped.join("|")})_([txyz]+)\\b`, "g")
    s = s.replace(re, (_full, vName: string, rawAxes: string) => {
      return recordDeriv(vName, rawAxes)
    })
  }

  return { normalized: s, errors }
}

function splitTopLevelEquals(eq: string): [string, string] | null {
  let depth = 0
  let eqIdx = -1
  for (let i = 0; i < eq.length; i++) {
    const ch = eq[i]
    if (ch === "(") depth++
    else if (ch === ")") depth--
    else if (ch === "=" && depth === 0) {
      if (eq[i + 1] === "=" || eq[i - 1] === "=" || eq[i - 1] === "!" || eq[i - 1] === "<" || eq[i - 1] === ">") {
        continue
      }
      if (eqIdx !== -1) return null
      eqIdx = i
    }
  }
  if (eqIdx === -1) return null
  return [eq.slice(0, eqIdx).trim(), eq.slice(eqIdx + 1).trim()]
}

function safeCompile(expr: string): { fn: EvalFunction | null; error: string | null } {
  try {
    return { fn: compile(expr), error: null }
  } catch (err) {
    return { fn: null, error: err instanceof Error ? err.message : String(err) }
  }
}

function collectSymbols(expr: string): Set<string> {
  const out = new Set<string>()
  try {
    const node = parse(expr)
    node.traverse((n: MathNode, path: string) => {
      if (n.type === "SymbolNode" && path !== "fn") {
        out.add((n as unknown as { name: string }).name)
      }
    })
  } catch {
    // Ignore parse failure here (reported separately)
  }
  return out
}

function detectNonlinear(
  expr: string,
  variables: string[],
  derivSymbols: Set<string>,
): boolean {
  const dep = new Set<string>([...variables, ...derivSymbols])
  const dependsOnField = (node: MathNode): boolean => {
    let found = false
    node.traverse((n: MathNode, path: string) => {
      if (found) return
      if (n.type === "SymbolNode" && path !== "fn") {
        if (dep.has((n as unknown as { name: string }).name)) found = true
      }
    })
    return found
  }
  try {
    const root = parse(expr)
    let nonlinear = false
    root.traverse((n: MathNode) => {
      if (nonlinear) return
      if (n.type === "OperatorNode") {
        const op = n as unknown as { op: string; args: MathNode[] }
        if (op.op === "*" && op.args.length >= 2) {
          const hits = op.args.filter((a) => dependsOnField(a)).length
          if (hits >= 2) nonlinear = true
        } else if (op.op === "^" && op.args.length >= 2) {
          if (dependsOnField(op.args[0]) || dependsOnField(op.args[1])) {
            const expNode = op.args[1]
            if (expNode.type !== "ConstantNode" || Number((expNode as unknown as { value: unknown }).value) !== 1) {
              nonlinear = true
            }
          }
        } else if (op.op === "/" && op.args.length >= 2) {
          if (dependsOnField(op.args[1])) nonlinear = true
        }
      } else if (n.type === "FunctionNode") {
        const fn = n as unknown as { args: MathNode[] }
        if (fn.args.some((a) => dependsOnField(a))) nonlinear = true
      }
    })
    return nonlinear
  } catch {
    return false
  }
}

/**
 * Numerically probes a compiled RHS expression at zero field state to extract
 * constant linear diffusion (D_xx, D_yy, D_zz) and advection (a_x, a_y, a_z) coefficients.
 */
function probeLinearCoefficients(
  evalFn: (scope: Record<string, number>) => number,
  variable: string,
  variables: string[],
  derivSymbols: PdeDerivativeRef[],
  paramValues: Record<string, number>,
): { diffCoeffs: { xx: number; yy: number; zz: number }; advectionVel: { x: number; y: number; z: number } } {
  const baseScope: Record<string, number> = {
    x: 0.13,
    y: -0.17,
    z: 0.09,
    t: 0,
    ...paramValues,
  }
  for (const v of variables) baseScope[v] = 0
  for (const d of derivSymbols) baseScope[d.symbol] = 0
  for (const ax of ["x", "y", "z", "xx", "yy", "zz", "xy", "xz", "yz"]) {
    baseScope[pdeDerivSymbol(variable, ax)] = 0
  }

  const probe = (multiIndex: string): number => {
    const sym = pdeDerivSymbol(variable, multiIndex)
    const f0 = evalFn(baseScope)
    const s1 = { ...baseScope, [sym]: 1 }
    const f1 = evalFn(s1)
    if (!Number.isFinite(f0) || !Number.isFinite(f1)) return 0
    return f1 - f0
  }

  const diffCoeffs = {
    xx: probe("xx"),
    yy: probe("yy"),
    zz: probe("zz"),
  }
  // In u_t = -a_x u_x - a_y u_y, the advection velocity is -coeff(u_x)
  const advectionVel = {
    x: -probe("x"),
    y: -probe("y"),
    z: -probe("z"),
  }
  return { diffCoeffs, advectionVel }
}

function makeEvaluator(fn: EvalFunction): (scope: Record<string, number>) => number {
  return (scope) => {
    try {
      const val = fn.evaluate(scope)
      return typeof val === "number" && Number.isFinite(val) ? val : NaN
    } catch {
      return NaN
    }
  }
}

export function validatePdeItem(
  item: Pde3DItem,
  paramValues: Record<string, number> = {},
): PdeValidationResult {
  const errors: string[] = []
  const warnings: string[] = []
  const equations: Record<string, ParsedPdeEquation> = {}
  const vars = item.variables.map((v) => v.trim()).filter(Boolean)

  if (vars.length === 0) {
    errors.push("Declare at least one dependent variable (e.g., u).")
  }
  const uniqueVars = new Set(vars)
  if (uniqueVars.size !== vars.length) {
    errors.push("Dependent variable names must be unique.")
  }

  const domain = item.domain
  if (!(domain.xMax > domain.xMin)) errors.push("Domain requires xMax > xMin.")
  if (item.dimension >= 2 && !(domain.yMax > domain.yMin)) errors.push("Domain requires yMax > yMin.")
  if (item.dimension >= 3 && !(domain.zMax > domain.zMin)) errors.push("Domain requires zMax > zMin.")
  if (item.timeDependent && !(domain.tEnd > domain.tStart)) {
    errors.push("Time-dependent PDE requires tEnd > tStart.")
  }

  const nx = Math.floor(domain.nx)
  const ny = item.dimension >= 2 ? Math.floor(domain.ny) : 1
  const nz = item.dimension >= 3 ? Math.floor(domain.nz) : 1
  const totalCells = nx * ny * nz
  const maxCells =
    item.dimension === 1
      ? PDE_MAX_CELLS_1D
      : item.dimension === 2
        ? PDE_MAX_CELLS_2D
        : PDE_MAX_CELLS_3D
  if (nx < 5 || (item.dimension >= 2 && ny < 5) || (item.dimension >= 3 && nz < 5)) {
    errors.push("Grid resolution must be at least 5 points along each active spatial axis.")
  }
  if (totalCells > maxCells) {
    errors.push(
      `Grid has ${totalCells.toLocaleString()} cells, exceeding the ${item.dimension}D safety limit of ${maxCells.toLocaleString()}.`,
    )
  }

  const estimatedMemoryBytes = estimatePdeMemoryBytes(item)
  const budgetBytes = Math.max(4, item.solver.memoryBudgetMb) * 1024 * 1024
  if (estimatedMemoryBytes > budgetBytes) {
    warnings.push(
      `Estimated snapshot cache (${(estimatedMemoryBytes / (1024 * 1024)).toFixed(1)} MB) exceeds budget (${item.solver.memoryBudgetMb} MB); snapshots will be automatically subsampled.`,
    )
  }

  let maxTimeOrder: 0 | 1 | 2 = 0
  let maxSpatialOrder = 0
  let anyNonlinear = false
  let anyCoupled = false
  let anyMixedSpatial = false
  let maxDiffX = 0
  let maxDiffY = 0
  let maxDiffZ = 0
  let maxAdvX = 0
  let maxAdvY = 0
  let maxAdvZ = 0
  let hasReactionTerm = false
  const parameterNames = new Set<string>()
  const activeSpatialAxes = new Set(
    item.dimension === 1 ? ["x"] : item.dimension === 2 ? ["x", "y"] : ["x", "y", "z"],
  )

  for (const v of vars) {
    const raw = (item.equations[v] ?? "").trim()
    const eqErrors: string[] = []
    const eqWarnings: string[] = []
    if (!raw) {
      eqErrors.push(`Equation for "${v}" is empty.`)
      equations[v] = {
        variable: v, raw, normalizedLhs: "", normalizedRhs: "",
        timeOrder: 0, maxSpatialOrder: 0, hasMixedSpatial: false,
        derivatives: [], coupledVariables: [], isNonlinear: false,
        diffCoeffs: { xx: 0, yy: 0, zz: 0 }, advectionVel: { x: 0, y: 0, z: 0 },
        evalRhs: null, evalEllipticSource: null, errors: eqErrors, warnings: eqWarnings,
      }
      errors.push(...eqErrors)
      continue
    }

    const parts = splitTopLevelEquals(raw)
    if (!parts) {
      eqErrors.push(`Equation for "${v}" must contain exactly one "=" sign.`)
      equations[v] = {
        variable: v, raw, normalizedLhs: "", normalizedRhs: "",
        timeOrder: 0, maxSpatialOrder: 0, hasMixedSpatial: false,
        derivatives: [], coupledVariables: [], isNonlinear: false,
        diffCoeffs: { xx: 0, yy: 0, zz: 0 }, advectionVel: { x: 0, y: 0, z: 0 },
        evalRhs: null, evalEllipticSource: null, errors: eqErrors, warnings: eqWarnings,
      }
      errors.push(...eqErrors)
      continue
    }

    const derivMap = new Map<string, PdeDerivativeRef>()
    const normL = normalizePdeExpression(parts[0], vars, derivMap)
    const normR = normalizePdeExpression(parts[1], vars, derivMap)
    eqErrors.push(...normL.errors, ...normR.errors)

    const derivs = Array.from(derivMap.values())
    const derivSymSet = new Set(derivs.map((d) => d.symbol))

    // Check derivative orders & active spatial dimensions
    let eqTimeOrder: 0 | 1 | 2 = 0
    let eqMaxSpatial = 0
    let eqMixed = false
    for (const d of derivs) {
      if (d.isTime) {
        if (d.order > 2 || d.multiIndex !== "t".repeat(d.order)) {
          eqErrors.push(`Unsupported time derivative "${d.variable}_${d.multiIndex}". Only first (u_t) and second (u_tt) time derivatives are supported.`)
        } else {
          eqTimeOrder = Math.max(eqTimeOrder, d.order) as 0 | 1 | 2
        }
      } else {
        if (d.order > 2) {
          eqErrors.push(`Unsupported spatial derivative order ${d.order} (${d.variable}_${d.multiIndex}). Finite-difference solvers currently support up to 2nd order.`)
        }
        eqMaxSpatial = Math.max(eqMaxSpatial, d.order)
        if (d.isMixed) eqMixed = true
        for (const ch of d.multiIndex) {
          if (!activeSpatialAxes.has(ch)) {
            eqErrors.push(`Derivative along "${ch}" used in a ${item.dimension}D spatial domain.`)
          }
        }
      }
    }

    // Check variable dependencies & external parameters
    const usedSymbols = new Set([...collectSymbols(normL.normalized), ...collectSymbols(normR.normalized)])
    const coupledVariables: string[] = []
    for (const sym of usedSymbols) {
      if (derivSymSet.has(sym)) continue
      if (sym === "x" || sym === "y" || sym === "z" || sym === "t") continue
      if (RESERVED_CONSTANTS.has(sym)) continue
      if (uniqueVars.has(sym)) {
        if (sym !== v) coupledVariables.push(sym)
      } else {
        parameterNames.add(sym)
      }
    }
    if (coupledVariables.length > 0) anyCoupled = true
    if (eqMixed) anyMixedSpatial = true

    const isTimeLhs1 = normL.normalized === pdeDerivSymbol(v, "t")
    const isTimeLhs2 = normL.normalized === pdeDerivSymbol(v, "tt")

    let evalRhs: ((scope: Record<string, number>) => number) | null = null
    let evalEllipticSource: ((scope: Record<string, number>) => number) | null = null
    let diffCoeffs = { xx: 0, yy: 0, zz: 0 }
    let advectionVel = { x: 0, y: 0, z: 0 }
    let isNonlinear = false

    if (eqTimeOrder > 0) {
      if (!isTimeLhs1 && !isTimeLhs2) {
        eqErrors.push(
          `Time-dependent equation for "${v}" should isolate ${v}_t or ${v}_tt on the left-hand side (e.g., "${v}_t = ...").`,
        )
      } else {
        const compiled = safeCompile(normR.normalized)
        if (compiled.error || !compiled.fn) {
          eqErrors.push(`Syntax error in RHS of "${v}": ${compiled.error ?? "invalid expression"}`)
        } else {
          evalRhs = makeEvaluator(compiled.fn)
          isNonlinear = detectNonlinear(normR.normalized, vars, derivSymSet)
          const probed = probeLinearCoefficients(evalRhs, v, vars, derivs, paramValues)
          diffCoeffs = probed.diffCoeffs
          advectionVel = probed.advectionVel
          // Check if RHS has any non-derivative reaction / source term
          const hasVarOrConst = usedSymbols.has(v) || coupledVariables.length > 0
          if (hasVarOrConst && eqMaxSpatial >= 2) hasReactionTerm = true
        }
      }
    } else {
      // Elliptic stationary form: e.g. u_xx + u_yy = f(x,y)  OR  u_xx + u_yy + u_zz = 0
      const combined = `(${normL.normalized}) - (${normR.normalized})`
      const compiledLhs = safeCompile(normL.normalized)
      const compiledRhs = safeCompile(normR.normalized)
      if (compiledLhs.error || !compiledLhs.fn) {
        eqErrors.push(`Syntax error in LHS of "${v}": ${compiledLhs.error ?? "invalid expression"}`)
      } else if (compiledRhs.error || !compiledRhs.fn) {
        eqErrors.push(`Syntax error in RHS of "${v}": ${compiledRhs.error ?? "invalid expression"}`)
      } else {
        const lhsEval = makeEvaluator(compiledLhs.fn)
        const probed = probeLinearCoefficients(lhsEval, v, vars, derivs, paramValues)
        diffCoeffs = probed.diffCoeffs
        const rhsEval = makeEvaluator(compiledRhs.fn)
        evalEllipticSource = rhsEval
        evalRhs = makeEvaluator(compile(combined))
        isNonlinear = detectNonlinear(combined, vars, derivSymSet)
        if (Math.abs(diffCoeffs.xx) < 1e-12 && item.dimension >= 1) {
          eqErrors.push(`Stationary elliptic equation for "${v}" must contain ${v}_xx.`)
        }
        if (Math.abs(diffCoeffs.yy) < 1e-12 && item.dimension >= 2) {
          eqErrors.push(`Stationary elliptic equation for "${v}" must contain ${v}_yy.`)
        }
        if (Math.abs(diffCoeffs.zz) < 1e-12 && item.dimension >= 3) {
          eqErrors.push(`Stationary elliptic equation for "${v}" must contain ${v}_zz.`)
        }
        if (diffCoeffs.xx < 0 || diffCoeffs.yy < 0 || diffCoeffs.zz < 0) {
          eqWarnings.push(`Negative Laplacian sign detected on LHS for "${v}"; normalize as +u_xx + u_yy = f for standard elliptic solvers.`)
        }
      }
    }

    if (isNonlinear) anyNonlinear = true
    maxTimeOrder = Math.max(maxTimeOrder, eqTimeOrder) as 0 | 1 | 2
    maxSpatialOrder = Math.max(maxSpatialOrder, eqMaxSpatial)
    maxDiffX = Math.max(maxDiffX, Math.abs(diffCoeffs.xx))
    maxDiffY = Math.max(maxDiffY, Math.abs(diffCoeffs.yy))
    maxDiffZ = Math.max(maxDiffZ, Math.abs(diffCoeffs.zz))
    maxAdvX = Math.max(maxAdvX, Math.abs(advectionVel.x))
    maxAdvY = Math.max(maxAdvY, Math.abs(advectionVel.y))
    maxAdvZ = Math.max(maxAdvZ, Math.abs(advectionVel.z))

    // Validate IC and BC expression syntax
    const ic = item.initialConditions[v]
    if (item.timeDependent && ic) {
      const cVal = safeCompile(ic.valueExpr || "0")
      if (cVal.error) eqErrors.push(`Invalid initial condition for "${v}": ${cVal.error}`)
      if (eqTimeOrder === 2) {
        const cVel = safeCompile(ic.velocityExpr || "0")
        if (cVel.error) eqErrors.push(`Invalid initial velocity for "${v}_t": ${cVel.error}`)
      }
    }
    const bc = item.boundaryConditions[v]
    if (bc) {
      const activeFaces: PdeFaceKey[] =
        item.dimension === 1
          ? ["xMin", "xMax"]
          : item.dimension === 2
            ? ["xMin", "xMax", "yMin", "yMax"]
            : ["xMin", "xMax", "yMin", "yMax", "zMin", "zMax"]
      for (const face of activeFaces) {
        const f = bc[face]
        if (f && f.type !== "periodic") {
          const cf = safeCompile(f.valueExpr || "0")
          if (cf.error) eqErrors.push(`Invalid boundary expression (${v} at ${face}): ${cf.error}`)
        }
      }
      // Periodic pairing check
      if (bc.xMin.type === "periodic" !== (bc.xMax.type === "periodic")) {
        eqErrors.push(`Periodic boundary on xMin and xMax for "${v}" must be enabled together.`)
      }
      if (item.dimension >= 2 && (bc.yMin.type === "periodic") !== (bc.yMax.type === "periodic")) {
        eqErrors.push(`Periodic boundary on yMin and yMax for "${v}" must be enabled together.`)
      }
      if (item.dimension >= 3 && (bc.zMin.type === "periodic") !== (bc.zMax.type === "periodic")) {
        eqErrors.push(`Periodic boundary on zMin and zMax for "${v}" must be enabled together.`)
      }
    }

    equations[v] = {
      variable: v,
      raw,
      normalizedLhs: normL.normalized,
      normalizedRhs: normR.normalized,
      timeOrder: eqTimeOrder,
      maxSpatialOrder: eqMaxSpatial,
      hasMixedSpatial: eqMixed,
      derivatives: derivs,
      coupledVariables,
      isNonlinear,
      diffCoeffs,
      advectionVel,
      evalRhs,
      evalEllipticSource,
      errors: eqErrors,
      warnings: eqWarnings,
    }
    errors.push(...eqErrors)
    warnings.push(...eqWarnings)
  }

  // Classify PDE family
  let family: PdeFamily = "unsupported"
  if (errors.length === 0) {
    if (maxTimeOrder === 0 && maxSpatialOrder === 2) {
      family = "elliptic"
    } else if (maxTimeOrder === 2 && maxSpatialOrder === 2) {
      family = "hyperbolic"
    } else if (maxTimeOrder === 1 && maxSpatialOrder === 1) {
      family = "hyperbolic"
    } else if (maxTimeOrder === 1 && maxSpatialOrder === 2) {
      if (anyCoupled || vars.length > 1) family = "coupled"
      else if (hasReactionTerm && !anyNonlinear) family = "reaction-diffusion"
      else if (anyNonlinear) family = "nonlinear"
      else family = "parabolic"
    } else if (maxTimeOrder === 1 && maxSpatialOrder === 0) {
      family = anyCoupled ? "coupled" : "reaction-diffusion"
    } else {
      family = "unsupported"
      errors.push(
        `Unsupported PDE combination (time order ${maxTimeOrder}, max spatial order ${maxSpatialOrder}).`,
      )
    }
  }

  if (anyMixedSpatial) {
    warnings.push("Mixed spatial derivatives detected; solved with central 4-point cross stencils (explicit schemes recommended).")
  }

  if (item.timeDependent && maxTimeOrder === 0) {
    warnings.push("No time derivative detected, but time-dependent mode is enabled. Switch to Stationary or add u_t / u_tt.")
  } else if (!item.timeDependent && maxTimeOrder > 0) {
    warnings.push("Time derivative detected, but Stationary mode is selected. Switch to Time-dependent.")
  }

  // Compatible solvers
  const compatibleSolvers = PDE_SOLVER_DESCRIPTORS.filter((d) => {
    if (family === "unsupported") return false
    if (maxTimeOrder === 2) return d.id === "leapfrog"
    if (family === "elliptic") return d.supportedFamilies.includes("elliptic")
    if (family === "hyperbolic" && maxTimeOrder === 1) {
      return d.id === "upwind" || d.id === "lax-wendroff" || d.id === "rk2" || d.id === "explicit-euler"
    }
    if (family === "coupled" || family === "reaction-diffusion" || family === "nonlinear" || family === "parabolic") {
      return d.id === "explicit-euler" || d.id === "rk2" || d.id === "crank-nicolson"
    }
    return false
  }).map((d) => d.id)

  if (compatibleSolvers.length > 0 && !compatibleSolvers.includes(item.solver.solverId)) {
    warnings.push(
      `Selected solver "${item.solver.solverId}" is not ideal for ${family} PDEs; recommended: ${compatibleSolvers[0]}.`,
    )
  }

  // Stability estimates (CFL & diffusion number)
  const dx = nx > 1 ? (domain.xMax - domain.xMin) / (nx - 1) : 1
  const dy = item.dimension >= 2 && ny > 1 ? (domain.yMax - domain.yMin) / (ny - 1) : Infinity
  const dz = item.dimension >= 3 && nz > 1 ? (domain.zMax - domain.zMin) / (nz - 1) : Infinity
  const dt = item.solver.timeStep
  let cflEstimate: number | null = null
  let diffusionNumberEstimate: number | null = null
  let stabilityNote: string | null = null

  if (item.timeDependent && maxTimeOrder === 2) {
    const c2 =
      (maxDiffX > 0 ? maxDiffX / (dx * dx) : 0) +
      (item.dimension >= 2 && maxDiffY > 0 ? maxDiffY / (dy * dy) : 0) +
      (item.dimension >= 3 && maxDiffZ > 0 ? maxDiffZ / (dz * dz) : 0)
    cflEstimate = dt * Math.sqrt(Math.max(0, c2))
    if (cflEstimate > 0.98) {
      stabilityNote = `Wave CFL = ${cflEstimate.toFixed(3)} exceeds 1.0; reduce Δt below ${(0.85 / Math.sqrt(Math.max(1e-9, c2))).toFixed(4)}.`
      warnings.push(stabilityNote)
    } else {
      stabilityNote = `Wave CFL = ${cflEstimate.toFixed(3)} (stable < 1.0).`
    }
  } else if (item.timeDependent && maxTimeOrder === 1) {
    const r =
      (maxDiffX > 0 ? (maxDiffX * dt) / (dx * dx) : 0) +
      (item.dimension >= 2 && maxDiffY > 0 ? (maxDiffY * dt) / (dy * dy) : 0) +
      (item.dimension >= 3 && maxDiffZ > 0 ? (maxDiffZ * dt) / (dz * dz) : 0)
    if (r > 0) diffusionNumberEstimate = r
    const cfl =
      (maxAdvX * dt) / dx +
      (item.dimension >= 2 && Number.isFinite(dy) ? (maxAdvY * dt) / dy : 0) +
      (item.dimension >= 3 && Number.isFinite(dz) ? (maxAdvZ * dt) / dz : 0)
    if (cfl > 0) cflEstimate = cfl

    if (item.solver.solverId === "crank-nicolson") {
      stabilityNote = `Implicit Crank–Nicolson (r=${r.toFixed(2)}${cfl > 0 ? `, CFL=${cfl.toFixed(2)}` : ""}).`
    } else if (r > 0.49) {
      stabilityNote = `Explicit diffusion number r = ${r.toFixed(3)} exceeds 0.5 stability limit; reduce Δt or switch to Crank–Nicolson.`
      warnings.push(stabilityNote)
    } else if (cfl > 0.98 && maxSpatialOrder === 1) {
      stabilityNote = `Advection CFL = ${cfl.toFixed(3)} exceeds 1.0; reduce Δt for stability.`
      warnings.push(stabilityNote)
    } else if (r > 0 || cfl > 0) {
      stabilityNote = `r = ${r.toFixed(3)}${cfl > 0 ? `, CFL = ${cfl.toFixed(3)}` : ""} (stable).`
    }
  }

  return {
    valid: errors.length === 0 && family !== "unsupported",
    family,
    timeDependent: maxTimeOrder > 0,
    maxTimeOrder,
    maxSpatialOrder,
    equations,
    compatibleSolvers,
    errors,
    warnings,
    estimatedMemoryBytes,
    cflEstimate,
    diffusionNumberEstimate,
    stabilityNote,
    parameterNames: Array.from(parameterNames).sort(),
  }
}
