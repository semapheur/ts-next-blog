import { parse, type MathNode } from "mathjs";
import { useCallback, useMemo, useState } from "react";
import {
  MATH_CONSTANTS_NO_PHI_SET,
  MATH_CONSTANTS_SET,
  MATH_CONTEXT_VARS,
  RECOGNIZED_FUNCTION_NAMES,
  contextUsesPhiAsCoord,
  type MathExprContextKind,
} from "./mathCatalog";

// ============================================================================
// Dynamic Parameter Detection & Persistent Slider Store
// ============================================================================

export interface ParameterConfig {
  value: number;
  min: number;
  max: number;
  step: number;
}

export interface ParameterSpec extends ParameterConfig {
  name: string;
}

export const DEFAULT_PARAM_CONFIG: ParameterConfig = {
  value: 1,
  min: -5,
  max: 5,
  step: 0.1,
};

/** Normalizes unicode symbols before parsing for parameter extraction. */
function normalizeForParse(raw: string): string {
  return raw
    .trim()
    .replaceAll("θ", "theta")
    .replaceAll("φ", "phi")
    .replaceAll("ρ", "rho")
    .replaceAll("π", "pi")
    .replaceAll("τ", "tau")
    .replaceAll("−", "-")
    .replaceAll("×", "*")
    .replaceAll("÷", "/");
}

/**
 * Extracts unique user-defined parameter names from a single expression string.
 * Excludes predefined coordinate variables, recognized functions, and math constants.
 * Returns empty array safely for empty or syntactically incomplete expressions.
 */
export function extractParametersFromExpression(
  expression: string,
  context: MathExprContextKind,
): string[] {
  const normalized = normalizeForParse(expression);
  if (!normalized) return [];
  let ast: MathNode;
  try {
    ast = parse(normalized);
  } catch {
    return [];
  }
  const coords = MATH_CONTEXT_VARS[context];
  const constants = contextUsesPhiAsCoord(context)
    ? MATH_CONSTANTS_NO_PHI_SET
    : MATH_CONSTANTS_SET;

  const fnPositions = new Set<MathNode>();
  ast.traverse((node, _path, parent) => {
    if (
      parent &&
      parent.type === "FunctionNode" &&
      (parent as unknown as { fn?: MathNode }).fn === node
    ) {
      fnPositions.add(node);
    }
  });

  const found: string[] = [];
  const seen = new Set<string>();
  ast.traverse((node) => {
    if (node.type !== "SymbolNode") return;
    if (fnPositions.has(node)) return;
    const name = (node as unknown as { name: string }).name;
    if (!name || seen.has(name)) return;
    if (coords.has(name)) return;
    if (constants.has(name)) return;
    if (RECOGNIZED_FUNCTION_NAMES.has(name)) return;
    seen.add(name);
    found.push(name);
  });
  return found;
}

/** Deduplicates detected parameters across multiple expressions belonging to one item. */
export function extractParametersFromExpressions(
  expressions: Array<{ expr: string; context: MathExprContextKind }>,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const { expr, context } of expressions) {
    for (const p of extractParametersFromExpression(expr, context)) {
      if (!seen.has(p)) {
        seen.add(p);
        out.push(p);
      }
    }
  }
  return out;
}

/** Builds a numeric scope record for the given parameter names using stored configs. */
export function buildParamScope(
  paramNames: string[],
  store: Record<string, ParameterConfig>,
): Record<string, number> {
  const scope: Record<string, number> = {};
  for (const name of paramNames) {
    const cfg = store[name];
    scope[name] = cfg ? cfg.value : DEFAULT_PARAM_CONFIG.value;
  }
  return scope;
}

/** Builds a full flat scope object for all parameters currently in a store. */
export function paramStoreToValues(
  store: Record<string, ParameterConfig>,
): Record<string, number> {
  const values: Record<string, number> = {};
  for (const [k, v] of Object.entries(store)) {
    values[k] = v.value;
  }
  return values;
}

/** Clamp a numeric value cleanly inside [min, max]. */
export function clampParamValue(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export interface ParameterStoreController {
  configs: Record<string, ParameterConfig>;
  values: Record<string, number>;
  getSpec: (name: string) => ParameterSpec;
  setValue: (name: string, value: number) => void;
  setConfig: (name: string, patch: Partial<ParameterConfig>) => void;
  resetConfig: (name: string) => void;
}

/**
 * Persistent parameter store hook. Retains values and slider bounds across
 * expression edits as long as the page is open, keyed by parameter name.
 */
export function useExpressionParameters(
  initial: Record<string, ParameterConfig> = {},
): ParameterStoreController {
  const [configs, setConfigs] = useState<Record<string, ParameterConfig>>(initial);

  const values = useMemo(() => paramStoreToValues(configs), [configs]);

  const getSpec = useCallback(
    (name: string): ParameterSpec => {
      const cfg = configs[name] ?? DEFAULT_PARAM_CONFIG;
      return { name, ...cfg };
    },
    [configs],
  );

  const setValue = useCallback((name: string, value: number) => {
    setConfigs((prev) => {
      const existing = prev[name] ?? DEFAULT_PARAM_CONFIG;
      const nextVal = clampParamValue(value, existing.min, existing.max);
      if (existing.value === nextVal && prev[name]) return prev;
      return {
        ...prev,
        [name]: { ...existing, value: nextVal },
      };
    });
  }, []);

  const setConfig = useCallback((name: string, patch: Partial<ParameterConfig>) => {
    setConfigs((prev) => {
      const existing = prev[name] ?? DEFAULT_PARAM_CONFIG;
      const min = patch.min !== undefined && Number.isFinite(patch.min) ? patch.min : existing.min;
      const max = patch.max !== undefined && Number.isFinite(patch.max) ? patch.max : existing.max;
      const validMin = min < max ? min : existing.min;
      const validMax = min < max ? max : existing.max;
      const rawStep = patch.step !== undefined && Number.isFinite(patch.step) ? patch.step : existing.step;
      const step = rawStep > 0 ? rawStep : existing.step;
      const rawVal = patch.value !== undefined && Number.isFinite(patch.value) ? patch.value : existing.value;
      const value = clampParamValue(rawVal, validMin, validMax);
      return {
        ...prev,
        [name]: { value, min: validMin, max: validMax, step },
      };
    });
  }, []);

  const resetConfig = useCallback((name: string) => {
    setConfigs((prev) => ({
      ...prev,
      [name]: { ...DEFAULT_PARAM_CONFIG },
    }));
  }, []);

  return { configs, values, getSpec, setValue, setConfig, resetConfig };
}

/** Formats a parameter value concisely using step precision. */
export function formatParamValue(value: number, step: number): string {
  if (!Number.isFinite(value)) return "0";
  const decimals = Math.max(
    0,
    Math.min(4, step < 1 ? Math.ceil(-Math.log10(step)) : 1),
  );
  const rounded = Number(value.toFixed(decimals));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}
