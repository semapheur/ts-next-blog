"use client"

import { useState } from "react"
import { PlotSegmented } from "lib/components/plot/PlotUiPrimitives"
import {
  cIsFinite,
  formatComplexAngle,
  formatComplexPolar,
  formatComplexRect,
  formatRealFixed,
} from "lib/graphing/complexEngine"
import {
  complexFromPolar,
  complexToPolar,
  evaluateComplexExpressionWithEnv,
  formatComplexExponential,
  sanitizeComplexLabel,
} from "lib/graphing/complexNumbers"
import {
  COMPLEX_NUMBER_PALETTE,
  type Complex,
  type ComplexArithmeticOp,
  type ComplexNumberInputForm,
  type ComplexNumberObject,
  type ComplexNumbersGuideConfig,
  type ComplexOperationConfig,
  type ComplexOperationEvaluation,
  type ResolvedComplexNumber,
} from "lib/graphing/complexTypes"
import type { AngleUnit } from "lib/graphing/types"

interface ComplexNumbersPanelProps {
  numbers: ComplexNumberObject[]
  resolvedNumbers: ResolvedComplexNumber[]
  resolvedMap: Map<string, ResolvedComplexNumber>
  selectedId: string | null
  opConfig: ComplexOperationConfig
  opEval: ComplexOperationEvaluation
  guides: ComplexNumbersGuideConfig
  angleUnit: AngleUnit
  precision: number
  onSelectNumber: (id: string | null) => void
  onAddNumber: (initial?: Partial<ComplexNumberObject>) => void
  onUpdateNumber: (id: string, patch: Partial<ComplexNumberObject>) => void
  onRemoveNumber: (id: string) => void
  onUnlinkNumber: (id: string) => void
  onUpdateOpConfig: (patch: Partial<ComplexOperationConfig>) => void
  onUpdateGuides: (patch: Partial<ComplexNumbersGuideConfig>) => void
  onSaveResultAsIndependent: () => void
  onSaveResultAsLinked: () => void
  onUpdatePrecision: (precision: number) => void
}

function PanelSection({
  title,
  defaultOpen = false,
  summary,
  children,
}: {
  title: string
  defaultOpen?: boolean
  summary?: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-text/12 dark:border-white/12">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-text/3 dark:hover:bg-white/4 focus-visible:outline-2 focus-visible:outline-secondary"
      >
        <span className="text-xs font-semibold uppercase tracking-wider text-text/75">
          {title}
        </span>
        <span className="flex items-center gap-2 text-[11px] text-text/50 tabular-nums shrink-0">
          {summary && <span>{summary}</span>}
          <span aria-hidden="true">{open ? "−" : "+"}</span>
        </span>
      </button>
      {open && <div className="px-3.5 pb-3.5 pt-0.5 space-y-2.5">{children}</div>}
    </div>
  )
}

function CompactNumInput({
  label,
  value,
  step = 0.25,
  precision = 4,
  disabled = false,
  onChange,
}: {
  label: string
  value: number
  step?: number
  precision?: number
  disabled?: boolean
  onChange: (v: number) => void
}) {
  return (
    <label className="flex flex-col gap-0.5 min-w-0">
      <span className="text-[10px] font-mono text-text/60 truncate">{label}</span>
      <input
        type="number"
        step={step}
        disabled={disabled}
        value={Number.isFinite(value) ? Number(value.toFixed(precision)) : 0}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isFinite(n)) onChange(n)
        }}
        className="w-full min-w-0 rounded-sm border border-text/18 dark:border-white/18 bg-primary px-1.5 py-1 text-[11px] font-mono tabular-nums text-text disabled:opacity-55 focus:border-secondary focus:outline-none"
      />
    </label>
  )
}

const OP_GROUPS: Array<{
  label: string
  ops: Array<{ value: ComplexArithmeticOp; label: string }>
}> = [
  {
    label: "Basic Arithmetic",
    ops: [
      { value: "add", label: "z₁ + z₂ (Addition)" },
      { value: "sub", label: "z₁ − z₂ (Subtraction)" },
      { value: "mul", label: "z₁ · z₂ (Multiplication)" },
      { value: "div", label: "z₁ / z₂ (Division)" },
    ],
  },
  {
    label: "Powers & Roots",
    ops: [
      { value: "pow", label: "z^p (Power)" },
      { value: "nthRoot", label: "ⁿ√z (n-th Root)" },
      { value: "sqrt", label: "√z (Square Root)" },
    ],
  },
  {
    label: "Transforms & Norms",
    ops: [
      { value: "conj", label: "conj(z) (Conjugate)" },
      { value: "reciprocal", label: "1 / z (Reciprocal)" },
      { value: "abs", label: "|z| (Modulus)" },
      { value: "arg", label: "arg(z) (Argument)" },
    ],
  },
  {
    label: "Exponential & Logarithms",
    ops: [
      { value: "exp", label: "exp(z)" },
      { value: "log", label: "log(z) / ln(z)" },
      { value: "log2", label: "log₂(z)" },
      { value: "log10", label: "log₁₀(z)" },
    ],
  },
  {
    label: "Trigonometric",
    ops: [
      { value: "sin", label: "sin(z)" },
      { value: "cos", label: "cos(z)" },
      { value: "tan", label: "tan(z)" },
      { value: "sec", label: "sec(z)" },
      { value: "csc", label: "csc(z)" },
      { value: "cot", label: "cot(z)" },
    ],
  },
  {
    label: "Hyperbolic",
    ops: [
      { value: "sinh", label: "sinh(z)" },
      { value: "cosh", label: "cosh(z)" },
      { value: "tanh", label: "tanh(z)" },
      { value: "sech", label: "sech(z)" },
      { value: "csch", label: "csch(z)" },
      { value: "coth", label: "coth(z)" },
    ],
  },
  {
    label: "Inverse Functions",
    ops: [
      { value: "asin", label: "asin(z)" },
      { value: "acos", label: "acos(z)" },
      { value: "atan", label: "atan(z)" },
      { value: "asinh", label: "asinh(z)" },
      { value: "acosh", label: "acosh(z)" },
      { value: "atanh", label: "atanh(z)" },
    ],
  },
]

const BINARY_OPS = new Set<ComplexArithmeticOp>(["add", "sub", "mul", "div"])

export default function ComplexNumbersPanel({
  numbers,
  resolvedNumbers,
  resolvedMap,
  selectedId,
  opConfig,
  opEval,
  guides,
  angleUnit,
  precision,
  onSelectNumber,
  onAddNumber,
  onUpdateNumber,
  onRemoveNumber,
  onUnlinkNumber,
  onUpdateOpConfig,
  onUpdateGuides,
  onSaveResultAsIndependent,
  onSaveResultAsLinked,
  onUpdatePrecision,
}: ComplexNumbersPanelProps) {
  const [quickInput, setQuickInput] = useState("")
  const [quickError, setQuickError] = useState<string | null>(null)
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null)
  const [labelDraft, setLabelDraft] = useState("")

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const raw = quickInput.trim()
    if (!raw) {
      onAddNumber()
      setQuickError(null)
      return
    }
    const env: Record<string, Complex | null> = {}
    for (const entry of resolvedNumbers) {
      env[entry.object.label] = entry.value
    }
    const parsed = evaluateComplexExpressionWithEnv(raw, env, 0, angleUnit)
    if (!parsed.ok || !parsed.value) {
      setQuickError(parsed.error ?? "Could not parse complex number")
      return
    }
    setQuickError(null)
    setQuickInput("")
    onAddNumber({
      value: parsed.value,
      inputForm: raw.includes("∠") ? "polar" : raw.includes("e^") ? "exponential" : "cartesian",
    })
  }

  const needsB = opConfig.mode === "builder" && BINARY_OPS.has(opConfig.op)
  const isPow = opConfig.mode === "builder" && opConfig.op === "pow"
  const isNthRoot = opConfig.mode === "builder" && opConfig.op === "nthRoot"

  return (
    <div className="divide-y-0 text-text">
      {/* 1. Complex Numbers List & Direct Form Editor */}
      <PanelSection
        title="Complex Numbers"
        defaultOpen={true}
        summary={`${numbers.length}`}
      >
        <form onSubmit={handleQuickAdd} className="flex items-center gap-1.5">
          <input
            type="text"
            value={quickInput}
            onChange={(e) => {
              setQuickInput(e.target.value)
              if (quickError) setQuickError(null)
            }}
            placeholder="e.g. 2 - 3i, 2∠45, 3*e^(i*pi/3)"
            aria-label="Parse new complex number"
            className="min-w-0 flex-1 rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-1 text-[11px] font-mono text-text focus:border-secondary focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-sm bg-secondary px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 whitespace-nowrap shrink-0"
          >
            + Add
          </button>
        </form>
        {quickError && (
          <div className="text-[11px] text-rose-600 dark:text-rose-400">
            ⚠ {quickError}
          </div>
        )}

        <div className="divide-y divide-text/10 dark:divide-white/10">
          {resolvedNumbers.map((entry) => {
            const obj = entry.object
            const isSelected = obj.id === selectedId
            const val = entry.value ?? { re: 0, im: 0 }
            const polar = complexToPolar(val, angleUnit)
            const isEditingLabel = editingLabelId === obj.id

            return (
              <div
                key={obj.id}
                onClick={() => onSelectNumber(obj.id)}
                className={`py-2.5 space-y-2 transition-colors ${
                  isSelected
                    ? "bg-secondary/6 dark:bg-white/[0.04] -mx-3.5 px-3.5"
                    : "cursor-pointer"
                }`}
              >
                {/* Header row: Swatch, Label, Linked tag, Visibility, Vector, Remove */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      title="Cycle vector color"
                      onClick={(e) => {
                        e.stopPropagation()
                        const idx = COMPLEX_NUMBER_PALETTE.indexOf(obj.color)
                        const nextCol =
                          COMPLEX_NUMBER_PALETTE[(idx + 1) % COMPLEX_NUMBER_PALETTE.length]
                        onUpdateNumber(obj.id, { color: nextCol })
                      }}
                      className="h-3 w-3 rounded-full shrink-0 border border-black/20 dark:border-white/30"
                      style={{ backgroundColor: obj.color }}
                      aria-label={`Color for ${obj.label}`}
                    />

                    {isEditingLabel ? (
                      <input
                        type="text"
                        value={labelDraft}
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setLabelDraft(e.target.value)}
                        onBlur={() => {
                          const next = sanitizeComplexLabel(labelDraft, obj.label)
                          onUpdateNumber(obj.id, { label: next })
                          setEditingLabelId(null)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const next = sanitizeComplexLabel(labelDraft, obj.label)
                            onUpdateNumber(obj.id, { label: next })
                            setEditingLabelId(null)
                          } else if (e.key === "Escape") {
                            setEditingLabelId(null)
                          }
                        }}
                        className="w-16 rounded-sm border border-secondary bg-primary px-1 py-0.5 text-xs font-mono text-text focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        title="Rename variable (must be valid identifier)"
                        onClick={(e) => {
                          e.stopPropagation()
                          setEditingLabelId(obj.id)
                          setLabelDraft(obj.label)
                        }}
                        className="text-xs font-mono font-semibold text-text hover:text-secondary truncate"
                      >
                        {obj.label}
                      </button>
                    )}

                    {obj.linked && (
                      <span className="text-[10.5px] font-mono text-text/55 truncate">
                        · linked
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title={obj.showVector ? "Hide origin vector" : "Show vector from origin"}
                      onClick={(e) => {
                        e.stopPropagation()
                        onUpdateNumber(obj.id, { showVector: !obj.showVector })
                      }}
                      className={`px-1.5 py-0.5 rounded-sm text-[10px] font-medium border whitespace-nowrap ${
                        obj.showVector
                          ? "border-secondary/60 text-secondary bg-secondary/10"
                          : "border-text/15 dark:border-white/15 text-text/55"
                      }`}
                    >
                      Vec
                    </button>
                    <button
                      type="button"
                      title={obj.visible ? "Hide point" : "Show point"}
                      onClick={(e) => {
                        e.stopPropagation()
                        onUpdateNumber(obj.id, { visible: !obj.visible })
                      }}
                      className={`px-1.5 py-0.5 rounded-sm text-[10px] font-medium border whitespace-nowrap ${
                        obj.visible
                          ? "border-text/20 dark:border-white/20 text-text/80"
                          : "border-text/12 dark:border-white/12 text-text/40 line-through"
                      }`}
                    >
                      {obj.visible ? "Shown" : "Hidden"}
                    </button>
                    {numbers.length > 1 && (
                      <button
                        type="button"
                        title={`Delete ${obj.label}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          onRemoveNumber(obj.id)
                        }}
                        className="px-1.5 py-0.5 text-xs text-text/50 hover:text-rose-600 dark:hover:text-rose-400"
                        aria-label={`Remove ${obj.label}`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>

                {/* Linked banner & Unlink option */}
                {obj.linked && (
                  <div className="flex items-center justify-between gap-2 text-[10.5px] text-text/65">
                    <span className="font-mono truncate">
                      = {obj.linked.mode === "expression" ? obj.linked.expression : obj.linked.op}
                      {obj.linked.branchK !== 0 ? ` (k=${obj.linked.branchK})` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onUnlinkNumber(obj.id)
                      }}
                      className="text-secondary hover:underline shrink-0 whitespace-nowrap"
                    >
                      Detach
                    </button>
                  </div>
                )}

                {/* Form Switcher: Cartesian | Polar | Exponential */}
                <div
                  className="flex items-center justify-between gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <PlotSegmented<ComplexNumberInputForm>
                    size="xs"
                    fullWidth={true}
                    ariaLabel={`Representation for ${obj.label}`}
                    value={obj.inputForm}
                    onChange={(nextForm) =>
                      onUpdateNumber(obj.id, { inputForm: nextForm })
                    }
                    options={[
                      { value: "cartesian", label: "a + bi" },
                      { value: "polar", label: "r ∠ θ" },
                      { value: "exponential", label: "r·e^(iθ)" },
                    ]}
                  />
                </div>

                {/* Synchronized Value Editors */}
                {!entry.error && (
                  <div onClick={(e) => e.stopPropagation()}>
                    {obj.inputForm === "cartesian" ? (
                      <div className="grid grid-cols-2 gap-2">
                        <CompactNumInput
                          label="Re(z)"
                          value={val.re}
                          step={0.1}
                          precision={precision}
                          disabled={Boolean(obj.linked)}
                          onChange={(re) =>
                            onUpdateNumber(obj.id, { value: { re, im: val.im } })
                          }
                        />
                        <CompactNumInput
                          label="Im(z)"
                          value={val.im}
                          step={0.1}
                          precision={precision}
                          disabled={Boolean(obj.linked)}
                          onChange={(im) =>
                            onUpdateNumber(obj.id, { value: { re: val.re, im } })
                          }
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <CompactNumInput
                          label="Modulus r = |z|"
                          value={polar.r}
                          step={0.1}
                          precision={precision}
                          disabled={Boolean(obj.linked)}
                          onChange={(nextR) => {
                            const r = Math.max(0, nextR)
                            onUpdateNumber(obj.id, {
                              value: complexFromPolar(r, polar.theta, angleUnit),
                            })
                          }}
                        />
                        <CompactNumInput
                          label={`Arg θ (${angleUnit === "deg" ? "deg" : "rad"})`}
                          value={polar.theta}
                          step={angleUnit === "deg" ? 5 : 0.1}
                          precision={precision}
                          disabled={Boolean(obj.linked)}
                          onChange={(nextTheta) => {
                            const safeR = polar.r < 1e-9 ? 1 : polar.r
                            onUpdateNumber(obj.id, {
                              value: complexFromPolar(safeR, nextTheta, angleUnit),
                            })
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Unified Readouts & Status */}
                {entry.error ? (
                  <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    ✖ {entry.error}
                  </div>
                ) : (
                  <div className="space-y-0.5 text-[10.5px] font-mono tabular-nums text-text/75">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{formatComplexRect(val, precision)}</span>
                      <span aria-hidden="true" className="text-text/35">·</span>
                      <span>{formatComplexPolar(val, angleUnit, precision)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-text/60">
                      <span>{formatComplexExponential(val, angleUnit, precision)}</span>
                      {entry.realScalar !== null && (
                        <>
                          <span aria-hidden="true" className="text-text/35">·</span>
                          <span>scalar = {formatRealFixed(entry.realScalar, precision)}</span>
                        </>
                      )}
                    </div>
                    {entry.warning && (
                      <div className="text-amber-600 dark:text-amber-400 font-sans text-[10.5px]">
                        ▲ {entry.warning}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </PanelSection>

      {/* 2. Arithmetic & Complex Functions Panel */}
      <PanelSection
        title="Arithmetic & Functions"
        defaultOpen={true}
        summary={opEval.labelText}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-text/65">Input mode</span>
          <PlotSegmented<"builder" | "expression">
            size="xs"
            fullWidth={false}
            ariaLabel="Arithmetic composer mode"
            value={opConfig.mode}
            onChange={(mode) => onUpdateOpConfig({ mode })}
            options={[
              { value: "builder", label: "Operation" },
              { value: "expression", label: "Expression" },
            ]}
          />
        </div>

        {opConfig.mode === "builder" ? (
          <div className="space-y-2">
            <label className="block">
              <span className="text-[10.5px] font-medium text-text/60">Operation</span>
              <select
                value={opConfig.op}
                onChange={(e) =>
                  onUpdateOpConfig({ op: e.target.value as ComplexArithmeticOp })
                }
                className="mt-0.5 w-full rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-1.5 text-xs text-text focus:border-secondary focus:outline-none"
              >
                {OP_GROUPS.map((grp) => (
                  <optgroup key={grp.label} label={grp.label}>
                    {grp.ops.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>

            <div className={`grid gap-2 ${needsB ? "grid-cols-2" : "grid-cols-1"}`}>
              <label className="block min-w-0">
                <span className="text-[10px] font-mono text-text/60">
                  {needsB ? "Operand z₁" : "Operand z"}
                </span>
                <select
                  value={opConfig.operandAId}
                  onChange={(e) => onUpdateOpConfig({ operandAId: e.target.value })}
                  className="mt-0.5 w-full rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-1 text-xs font-mono text-text focus:border-secondary focus:outline-none"
                >
                  {numbers.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label}
                    </option>
                  ))}
                </select>
              </label>

              {needsB && (
                <label className="block min-w-0">
                  <span className="text-[10px] font-mono text-text/60">Operand z₂</span>
                  <select
                    value={opConfig.operandBId}
                    onChange={(e) => onUpdateOpConfig({ operandBId: e.target.value })}
                    className="mt-0.5 w-full rounded-sm border border-text/18 dark:border-white/18 bg-primary px-2 py-1 text-xs font-mono text-text focus:border-secondary focus:outline-none"
                  >
                    {numbers.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {isPow && (
              <div className="grid grid-cols-2 gap-2">
                <CompactNumInput
                  label="Exponent Re(p)"
                  value={opConfig.exponent.re}
                  step={0.5}
                  precision={4}
                  onChange={(re) =>
                    onUpdateOpConfig({
                      exponent: { re, im: opConfig.exponent.im },
                    })
                  }
                />
                <CompactNumInput
                  label="Exponent Im(p)"
                  value={opConfig.exponent.im}
                  step={0.25}
                  precision={4}
                  onChange={(im) =>
                    onUpdateOpConfig({
                      exponent: { re: opConfig.exponent.re, im },
                    })
                  }
                />
              </div>
            )}

            {isNthRoot && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-text/75">Root degree n</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOpConfig({
                        rootDegree: Math.max(2, Math.round(opConfig.rootDegree) - 1),
                      })
                    }
                    className="h-6 w-6 rounded-sm border border-text/18 dark:border-white/18 text-xs hover:bg-text/5 dark:hover:bg-white/10"
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-xs font-mono tabular-nums">
                    {Math.max(2, Math.round(opConfig.rootDegree))}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOpConfig({
                        rootDegree: Math.min(24, Math.round(opConfig.rootDegree) + 1),
                      })
                    }
                    className="h-6 w-6 rounded-sm border border-text/18 dark:border-white/18 text-xs hover:bg-text/5 dark:hover:bg-white/10"
                  >
                    +
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <input
              type="text"
              value={opConfig.expression}
              onChange={(e) => onUpdateOpConfig({ expression: e.target.value })}
              placeholder="e.g. z1 * z2 + conj(z1) or log(z1)"
              aria-label="Complex arithmetic expression"
              className={`w-full rounded-sm border bg-primary px-2.5 py-1.5 text-xs font-mono text-text focus:outline-none ${
                opEval.error
                  ? "border-rose-500"
                  : "border-text/18 dark:border-white/18 focus:border-secondary"
              }`}
            />
            <div className="flex flex-wrap items-center gap-1 text-[10.5px] font-mono text-text/65">
              <span>Vars:</span>
              {numbers.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() =>
                    onUpdateOpConfig({
                      expression: opConfig.expression
                        ? `${opConfig.expression} ${n.label}`
                        : n.label,
                    })
                  }
                  className="px-1.5 py-0.5 rounded-sm border border-text/14 dark:border-white/14 hover:border-secondary hover:text-secondary"
                >
                  {n.label}
                </button>
              ))}
              {["conj(", "log(", "nthRoot(", "exp(", "sin("].map((fnTok) => (
                <button
                  key={fnTok}
                  type="button"
                  onClick={() =>
                    onUpdateOpConfig({
                      expression: `${opConfig.expression}${fnTok}`,
                    })
                  }
                  className="px-1.5 py-0.5 rounded-sm border border-text/14 dark:border-white/14 hover:border-secondary hover:text-secondary"
                >
                  {fnTok.replace("(", "")}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Multi-Valued Branch Selector */}
        {opEval.isMultiValued && (
          <div className="pt-1 border-t border-text/10 dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-text/75">
                Branch index k {opConfig.branchK === 0 ? "(Principal)" : `(k = ${opConfig.branchK})`}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOpConfig({ branchK: Math.max(-20, opConfig.branchK - 1) })
                  }
                  className="h-6 w-6 rounded-sm border border-text/18 dark:border-white/18 text-xs hover:bg-text/5 dark:hover:bg-white/10"
                >
                  −
                </button>
                <span className="w-8 text-center text-xs font-mono tabular-nums">
                  {opConfig.branchK}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOpConfig({ branchK: Math.min(20, opConfig.branchK + 1) })
                  }
                  className="h-6 w-6 rounded-sm border border-text/18 dark:border-white/18 text-xs hover:bg-text/5 dark:hover:bg-white/10"
                >
                  +
                </button>
              </div>
            </div>

            {opEval.allRoots.length > 0 && (
              <div className="space-y-1.5">
                <label className="flex items-center justify-between gap-2 text-xs text-text/80 cursor-pointer">
                  <span>Show all {opEval.allRoots.length} distinct roots</span>
                  <input
                    type="checkbox"
                    checked={guides.showAllRoots}
                    onChange={(e) => onUpdateGuides({ showAllRoots: e.target.checked })}
                    className="h-3.5 w-3.5 accent-secondary"
                  />
                </label>

                <div className="max-h-28 overflow-y-auto divide-y divide-text/8 dark:divide-white/8 text-[10.5px] font-mono tabular-nums">
                  {opEval.allRoots.map((rt, idx) => {
                    const activeK =
                      ((Math.round(opConfig.branchK) % opEval.allRoots.length) +
                        opEval.allRoots.length) %
                      opEval.allRoots.length
                    const isActive = idx === activeK
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onUpdateOpConfig({ branchK: idx })}
                        className={`flex w-full items-center justify-between py-1 px-1 text-left ${
                          isActive
                            ? "text-secondary font-semibold"
                            : "text-text/70 hover:text-text"
                        }`}
                      >
                        <span>w{idx}</span>
                        <span>{formatComplexRect(rt, precision)}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Calculated Result Readout + Save Actions */}
        <div className="pt-1.5 border-t border-text/12 dark:border-white/12 space-y-2">
          {opEval.error ? (
            <div className="text-xs text-rose-600 dark:text-rose-400">
              ✖ {opEval.error}
            </div>
          ) : opEval.value && cIsFinite(opEval.value) ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-text/65">
                <span className="font-mono">{opEval.labelText}</span>
                <span>Result</span>
              </div>
              <div className="text-xs font-mono tabular-nums text-text font-semibold">
                {opEval.realScalar !== null
                  ? formatRealFixed(opEval.realScalar, precision)
                  : formatComplexRect(opEval.value, precision)}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-mono tabular-nums text-text/70">
                <span>{formatComplexPolar(opEval.value, angleUnit, precision)}</span>
                <span aria-hidden="true" className="text-text/35">·</span>
                <span>{formatComplexExponential(opEval.value, angleUnit, precision)}</span>
              </div>
              <div className="text-[10.5px] font-mono tabular-nums text-text/55">
                |w| = {formatRealFixed(Math.hypot(opEval.value.re, opEval.value.im), precision)}
                {" · "}
                arg = {formatComplexAngle(Math.atan2(opEval.value.im, opEval.value.re), angleUnit, precision)}
              </div>
              {opEval.warning && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400">
                  ▲ {opEval.warning}
                </div>
              )}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              disabled={!opEval.valid}
              onClick={onSaveResultAsIndependent}
              className="rounded-sm border border-text/18 dark:border-white/18 px-2 py-1.5 text-[11px] font-medium text-text hover:bg-text/5 dark:hover:bg-white/10 disabled:opacity-45 whitespace-nowrap"
            >
              Add Independent
            </button>
            <button
              type="button"
              disabled={!opEval.valid}
              onClick={onSaveResultAsLinked}
              className="rounded-sm bg-secondary px-2 py-1.5 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-45 whitespace-nowrap"
            >
              Add Linked
            </button>
          </div>
        </div>
      </PanelSection>

      {/* 3. Geometric Guides & Precision */}
      <PanelSection title="Geometric Guides & Display" defaultOpen={true}>
        <label className="flex items-center justify-between gap-2 text-xs text-text/85 cursor-pointer">
          <span>Cartesian component projections</span>
          <input
            type="checkbox"
            checked={guides.showCartesianGuides}
            onChange={(e) => onUpdateGuides({ showCartesianGuides: e.target.checked })}
            className="h-3.5 w-3.5 accent-secondary"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-xs text-text/85 cursor-pointer">
          <span>Polar modulus ring & argument arc</span>
          <input
            type="checkbox"
            checked={guides.showPolarGuides}
            onChange={(e) => onUpdateGuides({ showPolarGuides: e.target.checked })}
            className="h-3.5 w-3.5 accent-secondary"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-xs text-text/85 cursor-pointer">
          <span>Unit circle |z| = 1</span>
          <input
            type="checkbox"
            checked={guides.showUnitCircle}
            onChange={(e) => onUpdateGuides({ showUnitCircle: e.target.checked })}
            className="h-3.5 w-3.5 accent-secondary"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-xs text-text/85 cursor-pointer">
          <span>Operation geometry overlays</span>
          <input
            type="checkbox"
            checked={guides.showOperationGeometry}
            onChange={(e) => onUpdateGuides({ showOperationGeometry: e.target.checked })}
            className="h-3.5 w-3.5 accent-secondary"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-xs text-text/85 cursor-pointer">
          <span>Point & vector labels</span>
          <input
            type="checkbox"
            checked={guides.showLabels}
            onChange={(e) => onUpdateGuides({ showLabels: e.target.checked })}
            className="h-3.5 w-3.5 accent-secondary"
          />
        </label>

        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-text/75">
          <span>Decimal precision</span>
          <div className="flex items-center gap-1">
            {[2, 3, 4, 5].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onUpdatePrecision(p)}
                className={`px-2 py-0.5 rounded-sm font-mono text-[11px] border ${
                  precision === p
                    ? "border-secondary bg-secondary/12 text-secondary font-semibold"
                    : "border-text/15 dark:border-white/15 text-text/65 hover:text-text"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </PanelSection>
    </div>
  )
}
