// Shared catalog of mathjs-compatible functions, constants, keyboard categories,
// and predefined coordinate variable sets for parameter detection.

export type MathKeyboardCategoryId =
  | "arithmetic"
  | "exp_log"
  | "trig"
  | "hyperbolic"
  | "complex"
  | "special";

export type MathExprContextKind =
  | "real2d" // x
  | "parametric2d" // t
  | "polar2d" // theta / θ
  | "scalar2d" // x, y (contour, heatmap, quiver P/Q)
  | "surface3d_cartesian" // x, y
  | "surface3d_cylindrical_z" // r, theta
  | "surface3d_cylindrical_r" // theta, z
  | "surface3d_spherical" // theta, phi
  | "parametric3d_surface" // u, v
  | "parametric3d_curve" // t
  | "scalar3d" // x, y, z, r, theta, phi, rho
  | "complex"; // z

export interface MathTemplateSpec {
  id: string;
  label: string;
  /** Accessible title / tooltip */
  title: string;
  /** Template insertion kind */
  kind:
    | "text"
    | "symbol"
    | "function"
    | "fraction"
    | "superscript"
    | "sqrt"
    | "nthRoot"
    | "abs"
    | "parens"
    | "power_template"
    | "operator";
  /** For function/symbol/text/operator */
  insert?: string;
  /** Function display name if different from insert */
  fnName?: string;
  /** Number of argument placeholders for function templates */
  arity?: number;
  /** Optional base for power_template (e.g. "e" or "10") */
  base?: string;
  /** Optional fixed exponent for superscript button (e.g. "2" or "-1") */
  exponent?: string;
  /** Brief signature hint shown in autocomplete & tooltips */
  signature?: string;
  /** Short description shown in autocomplete */
  description?: string;
  category: MathKeyboardCategoryId;
  /** Optional compact sub-label on button */
  sub?: string;
}

export interface MathKeyboardCategory {
  id: MathKeyboardCategoryId;
  label: string;
  shortLabel: string;
}

export const MATH_KEYBOARD_CATEGORIES: MathKeyboardCategory[] = [
  { id: "arithmetic", label: "Arithmetic & Algebraic", shortLabel: "Arith" },
  { id: "exp_log", label: "Exponential & Logarithmic", shortLabel: "Exp/Log" },
  { id: "trig", label: "Trigonometric & Inverse", shortLabel: "Trig" },
  { id: "hyperbolic", label: "Hyperbolic & Inverse", shortLabel: "Hyp" },
  { id: "complex", label: "Complex Numbers", shortLabel: "Complex" },
  { id: "special", label: "Special & Constants", shortLabel: "Special" },
];

export const MATH_CONSTANTS_SET = new Set<string>([
  "pi",
  "e",
  "tau",
  "phi",
  "i",
  "E",
  "LN2",
  "LN10",
  "LOG2E",
  "LOG10E",
  "SQRT1_2",
  "SQRT2",
  "Infinity",
  "NaN",
  "phi_const",
]);

/** Symbols excluded as constants when in spherical/3D-field mode (phi is a coordinate). */
export const MATH_CONSTANTS_NO_PHI_SET = new Set<string>(
  [...MATH_CONSTANTS_SET].filter((c) => c !== "phi"),
);

export const MATH_CONTEXT_VARS: Record<MathExprContextKind, ReadonlySet<string>> = {
  real2d: new Set(["x"]),
  parametric2d: new Set(["t"]),
  polar2d: new Set(["theta", "θ"]),
  scalar2d: new Set(["x", "y"]),
  surface3d_cartesian: new Set(["x", "y"]),
  surface3d_cylindrical_z: new Set(["r", "theta", "θ"]),
  surface3d_cylindrical_r: new Set(["theta", "θ", "z"]),
  surface3d_spherical: new Set(["theta", "θ", "phi", "φ"]),
  parametric3d_surface: new Set(["u", "v"]),
  parametric3d_curve: new Set(["t"]),
  scalar3d: new Set(["x", "y", "z", "r", "theta", "phi", "rho"]),
  complex: new Set(["z"]),
};

export function contextUsesPhiAsCoord(ctx: MathExprContextKind): boolean {
  return ctx === "surface3d_spherical" || ctx === "scalar3d";
}

export const MATH_TEMPLATES: MathTemplateSpec[] = [
  // ---- Arithmetic & Algebraic ----
  { id: "plus", label: "+", title: "Addition", kind: "operator", insert: "+", category: "arithmetic" },
  { id: "minus", label: "−", title: "Subtraction", kind: "operator", insert: "-", category: "arithmetic" },
  { id: "mul", label: "×", title: "Multiplication", kind: "operator", insert: "*", category: "arithmetic" },
  { id: "div", label: "a/b", title: "Fraction", kind: "fraction", signature: "(a)/(b)", description: "Fraction template", category: "arithmetic" },
  { id: "sq", label: "x²", title: "Square", kind: "superscript", exponent: "2", signature: "□²", category: "arithmetic" },
  { id: "pow", label: "xⁿ", title: "Exponent / Power", kind: "superscript", signature: "□^□", category: "arithmetic" },
  { id: "sqrt", label: "√□", title: "Square root", kind: "sqrt", fnName: "sqrt", signature: "sqrt(x)", description: "Square root", category: "arithmetic" },
  { id: "nthRoot", label: "ⁿ√□", title: "n-th root", kind: "nthRoot", fnName: "nthRoot", arity: 2, signature: "nthRoot(x, n)", description: "n-th root of x", category: "arithmetic" },
  { id: "abs", label: "|□|", title: "Absolute value / modulus", kind: "abs", fnName: "abs", signature: "abs(x)", description: "Absolute value", category: "arithmetic" },
  { id: "parens", label: "(□)", title: "Parentheses", kind: "parens", category: "arithmetic" },
  { id: "factorial", label: "n!", title: "Factorial", kind: "function", fnName: "factorial", arity: 1, signature: "factorial(n)", description: "Factorial of n", category: "arithmetic" },
  { id: "mod", label: "mod", title: "Modulo", kind: "function", fnName: "mod", arity: 2, signature: "mod(x, y)", description: "Remainder after division", category: "arithmetic" },
  { id: "ceil", label: "ceil", title: "Ceiling", kind: "function", fnName: "ceil", arity: 1, signature: "ceil(x)", description: "Round up to integer", category: "arithmetic" },
  { id: "floor", label: "floor", title: "Floor", kind: "function", fnName: "floor", arity: 1, signature: "floor(x)", description: "Round down to integer", category: "arithmetic" },
  { id: "round", label: "round", title: "Round", kind: "function", fnName: "round", arity: 1, signature: "round(x)", description: "Round to nearest integer", category: "arithmetic" },
  { id: "sign", label: "sign", title: "Sign function", kind: "function", fnName: "sign", arity: 1, signature: "sign(x)", description: "-1, 0, or 1", category: "arithmetic" },
  { id: "min", label: "min", title: "Minimum", kind: "function", fnName: "min", arity: 2, signature: "min(a, b)", description: "Smallest value", category: "arithmetic" },
  { id: "max", label: "max", title: "Maximum", kind: "function", fnName: "max", arity: 2, signature: "max(a, b)", description: "Largest value", category: "arithmetic" },
  { id: "gcd", label: "gcd", title: "Greatest common divisor", kind: "function", fnName: "gcd", arity: 2, signature: "gcd(a, b)", description: "Greatest common divisor", category: "arithmetic" },
  { id: "lcm", label: "lcm", title: "Least common multiple", kind: "function", fnName: "lcm", arity: 2, signature: "lcm(a, b)", description: "Least common multiple", category: "arithmetic" },

  // ---- Exponential & Logarithmic ----
  { id: "exp", label: "exp", title: "Exponential e^x", kind: "function", fnName: "exp", arity: 1, signature: "exp(x)", description: "Exponential function e^x", category: "exp_log" },
  { id: "e_pow", label: "e^□", title: "Base e power", kind: "power_template", base: "e", signature: "e^(□)", description: "Natural exponential", category: "exp_log" },
  { id: "ten_pow", label: "10^□", title: "Base 10 power", kind: "power_template", base: "10", signature: "10^(□)", description: "Power of 10", category: "exp_log" },
  { id: "two_pow", label: "2^□", title: "Base 2 power", kind: "power_template", base: "2", signature: "2^(□)", description: "Power of 2", category: "exp_log" },
  { id: "ln", label: "ln", title: "Natural logarithm (mathjs log)", kind: "function", fnName: "log", arity: 1, signature: "log(x)", description: "Natural logarithm", category: "exp_log" },
  { id: "log_base", label: "log_b", title: "Logarithm with custom base", kind: "function", fnName: "log", arity: 2, signature: "log(x, b)", description: "Log base b of x", category: "exp_log" },
  { id: "log10", label: "log₁₀", title: "Base-10 logarithm", kind: "function", fnName: "log10", arity: 1, signature: "log10(x)", description: "Common logarithm", category: "exp_log" },
  { id: "log2", label: "log₂", title: "Base-2 logarithm", kind: "function", fnName: "log2", arity: 1, signature: "log2(x)", description: "Binary logarithm", category: "exp_log" },
  { id: "log1p", label: "log1p", title: "log(1 + x)", kind: "function", fnName: "log1p", arity: 1, signature: "log1p(x)", description: "Accurate ln(1+x)", category: "exp_log" },
  { id: "expm1", label: "expm1", title: "exp(x) - 1", kind: "function", fnName: "expm1", arity: 1, signature: "expm1(x)", description: "Accurate e^x - 1", category: "exp_log" },
  { id: "pow_fn", label: "pow", title: "Power function", kind: "function", fnName: "pow", arity: 2, signature: "pow(x, y)", description: "x raised to y", category: "exp_log" },
  { id: "cbrt", label: "cbrt", title: "Cube root", kind: "function", fnName: "cbrt", arity: 1, signature: "cbrt(x)", description: "Cube root of x", category: "exp_log" },

  // ---- Trigonometric & Inverse ----
  { id: "sin", label: "sin", title: "Sine", kind: "function", fnName: "sin", arity: 1, signature: "sin(x)", description: "Sine", category: "trig" },
  { id: "cos", label: "cos", title: "Cosine", kind: "function", fnName: "cos", arity: 1, signature: "cos(x)", description: "Cosine", category: "trig" },
  { id: "tan", label: "tan", title: "Tangent", kind: "function", fnName: "tan", arity: 1, signature: "tan(x)", description: "Tangent", category: "trig" },
  { id: "cot", label: "cot", title: "Cotangent", kind: "function", fnName: "cot", arity: 1, signature: "cot(x)", description: "Cotangent", category: "trig" },
  { id: "sec", label: "sec", title: "Secant", kind: "function", fnName: "sec", arity: 1, signature: "sec(x)", description: "Secant", category: "trig" },
  { id: "csc", label: "csc", title: "Cosecant", kind: "function", fnName: "csc", arity: 1, signature: "csc(x)", description: "Cosecant", category: "trig" },
  { id: "asin", label: "asin", title: "Inverse sine", kind: "function", fnName: "asin", arity: 1, signature: "asin(x)", description: "Arcsine", category: "trig" },
  { id: "acos", label: "acos", title: "Inverse cosine", kind: "function", fnName: "acos", arity: 1, signature: "acos(x)", description: "Arccosine", category: "trig" },
  { id: "atan", label: "atan", title: "Inverse tangent", kind: "function", fnName: "atan", arity: 1, signature: "atan(x)", description: "Arctangent", category: "trig" },
  { id: "atan2", label: "atan2", title: "Two-argument arctangent", kind: "function", fnName: "atan2", arity: 2, signature: "atan2(y, x)", description: "Angle of (x, y)", category: "trig" },
  { id: "acot", label: "acot", title: "Inverse cotangent", kind: "function", fnName: "acot", arity: 1, signature: "acot(x)", description: "Arccotangent", category: "trig" },
  { id: "asec", label: "asec", title: "Inverse secant", kind: "function", fnName: "asec", arity: 1, signature: "asec(x)", description: "Arcsecant", category: "trig" },
  { id: "acsc", label: "acsc", title: "Inverse cosecant", kind: "function", fnName: "acsc", arity: 1, signature: "acsc(x)", description: "Arccosecant", category: "trig" },
  { id: "theta_sym", label: "θ", title: "Theta variable", kind: "symbol", insert: "theta", description: "Angle θ", category: "trig" },
  { id: "phi_sym", label: "φ", title: "Phi variable / golden ratio", kind: "symbol", insert: "phi", description: "Angle φ / golden ratio", category: "trig" },

  // ---- Hyperbolic & Inverse ----
  { id: "sinh", label: "sinh", title: "Hyperbolic sine", kind: "function", fnName: "sinh", arity: 1, signature: "sinh(x)", description: "Hyperbolic sine", category: "hyperbolic" },
  { id: "cosh", label: "cosh", title: "Hyperbolic cosine", kind: "function", fnName: "cosh", arity: 1, signature: "cosh(x)", description: "Hyperbolic cosine", category: "hyperbolic" },
  { id: "tanh", label: "tanh", title: "Hyperbolic tangent", kind: "function", fnName: "tanh", arity: 1, signature: "tanh(x)", description: "Hyperbolic tangent", category: "hyperbolic" },
  { id: "coth", label: "coth", title: "Hyperbolic cotangent", kind: "function", fnName: "coth", arity: 1, signature: "coth(x)", description: "Hyperbolic cotangent", category: "hyperbolic" },
  { id: "sech", label: "sech", title: "Hyperbolic secant", kind: "function", fnName: "sech", arity: 1, signature: "sech(x)", description: "Hyperbolic secant", category: "hyperbolic" },
  { id: "csch", label: "csch", title: "Hyperbolic cosecant", kind: "function", fnName: "csch", arity: 1, signature: "csch(x)", description: "Hyperbolic cosecant", category: "hyperbolic" },
  { id: "asinh", label: "asinh", title: "Inverse hyperbolic sine", kind: "function", fnName: "asinh", arity: 1, signature: "asinh(x)", description: "Area hyperbolic sine", category: "hyperbolic" },
  { id: "acosh", label: "acosh", title: "Inverse hyperbolic cosine", kind: "function", fnName: "acosh", arity: 1, signature: "acosh(x)", description: "Area hyperbolic cosine", category: "hyperbolic" },
  { id: "atanh", label: "atanh", title: "Inverse hyperbolic tangent", kind: "function", fnName: "atanh", arity: 1, signature: "atanh(x)", description: "Area hyperbolic tangent", category: "hyperbolic" },
  { id: "acoth", label: "acoth", title: "Inverse hyperbolic cotangent", kind: "function", fnName: "acoth", arity: 1, signature: "acoth(x)", description: "Area hyperbolic cotangent", category: "hyperbolic" },
  { id: "asech", label: "asech", title: "Inverse hyperbolic secant", kind: "function", fnName: "asech", arity: 1, signature: "asech(x)", description: "Area hyperbolic secant", category: "hyperbolic" },
  { id: "acsch", label: "acsch", title: "Inverse hyperbolic cosecant", kind: "function", fnName: "acsch", arity: 1, signature: "acsch(x)", description: "Area hyperbolic cosecant", category: "hyperbolic" },

  // ---- Complex Numbers ----
  { id: "imag_i", label: "i", title: "Imaginary unit", kind: "symbol", insert: "i", description: "Imaginary unit √−1", category: "complex" },
  { id: "re", label: "re", title: "Real part", kind: "function", fnName: "re", arity: 1, signature: "re(z)", description: "Real part of complex number", category: "complex" },
  { id: "im", label: "im", title: "Imaginary part", kind: "function", fnName: "im", arity: 1, signature: "im(z)", description: "Imaginary part of complex number", category: "complex" },
  { id: "c_abs", label: "|z|", title: "Modulus", kind: "abs", fnName: "abs", signature: "abs(z)", description: "Complex modulus", category: "complex" },
  { id: "arg", label: "arg", title: "Argument / phase", kind: "function", fnName: "arg", arity: 1, signature: "arg(z)", description: "Complex phase angle", category: "complex" },
  { id: "conj", label: "conj", title: "Complex conjugate", kind: "function", fnName: "conj", arity: 1, signature: "conj(z)", description: "Complex conjugate", category: "complex" },
  { id: "complex_fn", label: "complex", title: "Construct complex number", kind: "function", fnName: "complex", arity: 2, signature: "complex(re, im)", description: "a + bi", category: "complex" },
  { id: "exp_i", label: "e^(i□)", title: "Euler complex exponential", kind: "text", insert: "exp(i * )", sub: "Euler", signature: "exp(i * θ)", description: "cos(θ) + i sin(θ)", category: "complex" },

  // ---- Special Functions & Constants ----
  { id: "gamma", label: "Γ(x)", title: "Gamma function", kind: "function", fnName: "gamma", arity: 1, signature: "gamma(x)", description: "Gamma function", category: "special" },
  { id: "lgamma", label: "lgamma", title: "Log-gamma function", kind: "function", fnName: "lgamma", arity: 1, signature: "lgamma(x)", description: "Natural log of |Γ(x)|", category: "special" },
  { id: "erf", label: "erf", title: "Error function", kind: "function", fnName: "erf", arity: 1, signature: "erf(x)", description: "Gauss error function", category: "special" },
  { id: "hypot", label: "hypot", title: "Euclidean norm", kind: "function", fnName: "hypot", arity: 2, signature: "hypot(x, y)", description: "√(x² + y²)", category: "special" },
  { id: "square_fn", label: "square", title: "Square", kind: "function", fnName: "square", arity: 1, signature: "square(x)", description: "x²", category: "special" },
  { id: "cube_fn", label: "cube", title: "Cube", kind: "function", fnName: "cube", arity: 1, signature: "cube(x)", description: "x³", category: "special" },
  { id: "pi", label: "π", title: "Pi (3.14159…)", kind: "symbol", insert: "pi", description: "π ≈ 3.14159", category: "special" },
  { id: "e_const", label: "e", title: "Euler's number (2.71828…)", kind: "symbol", insert: "e", description: "e ≈ 2.71828", category: "special" },
  { id: "tau", label: "τ", title: "Tau (2π)", kind: "symbol", insert: "tau", description: "τ = 2π ≈ 6.28318", category: "special" },
  { id: "phi_const", label: "φ", title: "Golden ratio / angle φ", kind: "symbol", insert: "phi", description: "φ ≈ 1.61803", category: "special" },
  { id: "sqrt2", label: "√2", title: "Square root of 2", kind: "symbol", insert: "SQRT2", description: "SQRT2 ≈ 1.41421", category: "special" },
  { id: "ln2", label: "ln 2", title: "Natural log of 2", kind: "symbol", insert: "LN2", description: "LN2 ≈ 0.69315", category: "special" },
  { id: "comma", label: ",", title: "Argument separator", kind: "operator", insert: ",", category: "special" },
];

export interface MathAutocompleteItem {
  name: string;
  label: string;
  signature: string;
  description: string;
  arity: number;
  kind: "function" | "symbol" | "sqrt" | "nthRoot" | "abs";
}

const AUTOCOMPLETE_INDEX: MathAutocompleteItem[] = (() => {
  const seen = new Set<string>();
  const out: MathAutocompleteItem[] = [];
  for (const t of MATH_TEMPLATES) {
    if (t.kind === "function" && t.fnName && !seen.has(t.fnName)) {
      seen.add(t.fnName);
      out.push({
        name: t.fnName,
        label: t.fnName,
        signature: t.signature ?? `${t.fnName}(x)`,
        description: t.description ?? t.title,
        arity: t.arity ?? 1,
        kind: "function",
      });
    } else if (t.kind === "sqrt" && !seen.has("sqrt")) {
      seen.add("sqrt");
      out.push({
        name: "sqrt",
        label: "sqrt",
        signature: "sqrt(x)",
        description: "Square root",
        arity: 1,
        kind: "sqrt",
      });
    } else if (t.kind === "nthRoot" && !seen.has("nthRoot")) {
      seen.add("nthRoot");
      out.push({
        name: "nthRoot",
        label: "nthRoot",
        signature: "nthRoot(x, n)",
        description: "n-th root of x",
        arity: 2,
        kind: "nthRoot",
      });
    } else if (t.kind === "abs" && !seen.has("abs")) {
      seen.add("abs");
      out.push({
        name: "abs",
        label: "abs",
        signature: "abs(x)",
        description: "Absolute value / modulus",
        arity: 1,
        kind: "abs",
      });
    } else if (t.kind === "symbol" && t.insert && !seen.has(t.insert)) {
      seen.add(t.insert);
      out.push({
        name: t.insert,
        label: t.label === t.insert ? t.insert : `${t.insert} (${t.label})`,
        signature: t.insert,
        description: t.description ?? t.title,
        arity: 0,
        kind: "symbol",
      });
    }
  }
  // Extra mathjs functions commonly typed
  const extras: MathAutocompleteItem[] = [
    { name: "exp", label: "exp", signature: "exp(x)", description: "e^x", arity: 1, kind: "function" },
    { name: "log", label: "log", signature: "log(x)", description: "Natural logarithm", arity: 1, kind: "function" },
    { name: "ln", label: "ln → log", signature: "log(x)", description: "Alias for natural log", arity: 1, kind: "function" },
    { name: "sinc", label: "sinc", signature: "sin(x)/x", description: "Unnormalized sinc", arity: 1, kind: "function" },
    { name: "heaviside", label: "heaviside", signature: "heaviside(x)", description: "Step function", arity: 1, kind: "function" },
  ];
  for (const e of extras) {
    if (!seen.has(e.name)) {
      seen.add(e.name);
      out.push(e);
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
})();

/** Set of all recognized mathjs function names to exclude from parameter detection. */
export const RECOGNIZED_FUNCTION_NAMES = new Set<string>([
  ...AUTOCOMPLETE_INDEX.filter((item) => item.kind !== "symbol").map((i) => i.name),
  "sin", "cos", "tan", "cot", "sec", "csc",
  "asin", "acos", "atan", "atan2", "acot", "asec", "acsc",
  "sinh", "cosh", "tanh", "coth", "sech", "csch",
  "asinh", "acosh", "atanh", "acoth", "asech", "acsch",
  "exp", "expm1", "log", "log10", "log2", "log1p", "ln",
  "sqrt", "cbrt", "nthRoot", "pow", "square", "cube",
  "abs", "sign", "ceil", "floor", "round", "fix", "mod",
  "min", "max", "gcd", "lcm", "factorial", "gamma", "lgamma", "erf",
  "hypot", "re", "im", "arg", "conj", "complex", "norm",
  "heaviside", "clamp",
]);

export function filterAutocompleteItems(prefix: string, limit = 7): MathAutocompleteItem[] {
  const q = prefix.trim().toLowerCase();
  if (!q || q.length < 1) return [];
  const starts: MathAutocompleteItem[] = [];
  const contains: MathAutocompleteItem[] = [];
  for (const item of AUTOCOMPLETE_INDEX) {
    const n = item.name.toLowerCase();
    if (n === q && item.kind === "symbol") continue;
    if (n.startsWith(q)) starts.push(item);
    else if (n.includes(q)) contains.push(item);
  }
  return [...starts, ...contains].slice(0, limit);
}

export function getTemplatesByCategory(category: MathKeyboardCategoryId): MathTemplateSpec[] {
  return MATH_TEMPLATES.filter((t) => t.category === category);
}

// ============================================================================
// Greek Letters & LaTeX-like Command Insertion Catalog
// ============================================================================

export interface GreekLatexCommand {
  command: string; // e.g. "alpha" (entered as "\alpha")
  symbol: string; // e.g. "α"
  name: string; // e.g. "Alpha"
  uppercase?: boolean;
}

export const GREEK_LATEX_COMMANDS: GreekLatexCommand[] = [
  // Lowercase Greek
  { command: "alpha", symbol: "α", name: "alpha" },
  { command: "beta", symbol: "β", name: "beta" },
  { command: "gamma", symbol: "γ", name: "gamma" },
  { command: "delta", symbol: "δ", name: "delta" },
  { command: "epsilon", symbol: "ε", name: "epsilon" },
  { command: "varepsilon", symbol: "ε", name: "epsilon (variant)" },
  { command: "zeta", symbol: "ζ", name: "zeta" },
  { command: "eta", symbol: "η", name: "eta" },
  { command: "theta", symbol: "θ", name: "theta" },
  { command: "vartheta", symbol: "ϑ", name: "theta (variant)" },
  { command: "iota", symbol: "ι", name: "iota" },
  { command: "kappa", symbol: "κ", name: "kappa" },
  { command: "lambda", symbol: "λ", name: "lambda" },
  { command: "mu", symbol: "μ", name: "mu" },
  { command: "nu", symbol: "ν", name: "nu" },
  { command: "xi", symbol: "ξ", name: "xi" },
  { command: "omicron", symbol: "ο", name: "omicron" },
  { command: "pi", symbol: "π", name: "pi (constant)" },
  { command: "rho", symbol: "ρ", name: "rho" },
  { command: "varrho", symbol: "ϱ", name: "rho (variant)" },
  { command: "sigma", symbol: "σ", name: "sigma" },
  { command: "varsigma", symbol: "ς", name: "sigma (final)" },
  { command: "tau", symbol: "τ", name: "tau" },
  { command: "upsilon", symbol: "υ", name: "upsilon" },
  { command: "phi", symbol: "φ", name: "phi" },
  { command: "varphi", symbol: "ϕ", name: "phi (variant)" },
  { command: "chi", symbol: "χ", name: "chi" },
  { command: "psi", symbol: "ψ", name: "psi" },
  { command: "omega", symbol: "ω", name: "omega" },
  // Uppercase Greek
  { command: "Gamma", symbol: "Γ", name: "Gamma", uppercase: true },
  { command: "Delta", symbol: "Δ", name: "Delta", uppercase: true },
  { command: "Theta", symbol: "Θ", name: "Theta", uppercase: true },
  { command: "Lambda", symbol: "Λ", name: "Lambda", uppercase: true },
  { command: "Xi", symbol: "Ξ", name: "Xi", uppercase: true },
  { command: "Pi", symbol: "Π", name: "Pi", uppercase: true },
  { command: "Sigma", symbol: "Σ", name: "Sigma", uppercase: true },
  { command: "Upsilon", symbol: "Υ", name: "Upsilon", uppercase: true },
  { command: "Phi", symbol: "Φ", name: "Phi", uppercase: true },
  { command: "Psi", symbol: "Ψ", name: "Psi", uppercase: true },
  { command: "Omega", symbol: "Ω", name: "Omega", uppercase: true },
];

export const GREEK_COMMAND_MAP: Record<string, string> = Object.fromEntries(
  GREEK_LATEX_COMMANDS.map((entry) => [entry.command, entry.symbol]),
);

const GREEK_CHAR_RE = /^[\u0370-\u03FF\u1F00-\u1FFF]$/;
const GREEK_UPPER_RE = /^[\u0391-\u03A9]$/;

/** Returns true if `ch` is a single Unicode Greek letter. */
export function isGreekLetter(ch: string): boolean {
  return ch.length === 1 && GREEK_CHAR_RE.test(ch);
}

/** Returns true if `ch` is an uppercase Unicode Greek letter (rendered upright). */
export function isUppercaseGreekLetter(ch: string): boolean {
  return ch.length === 1 && GREEK_UPPER_RE.test(ch);
}

/**
 * Replaces LaTeX-like Greek commands (e.g. `\alpha`, `\beta`, `\sigma`, `\Delta`)
 * with their corresponding Unicode Greek characters.
 *
 * When `onlyDelimited` is true, only commands followed by a non-letter delimiter
 * (e.g. space, operator, paren) are converted so mid-typing in plain inputs stays smooth.
 */
export function replaceLatexGreekCommands(
  text: string,
  options?: { onlyDelimited?: boolean },
): string {
  if (!text.includes("\\")) return text;
  const pattern = options?.onlyDelimited
    ? /\\([a-zA-Z]+)(?=[^a-zA-Z])/g
    : /\\([a-zA-Z]+)/g;
  return text.replace(pattern, (full, cmd: string) => {
    const mapped = GREEK_COMMAND_MAP[cmd];
    return mapped ?? full;
  });
}

export interface GreekLatexAutocompleteItem {
  command: string;
  symbol: string;
  name: string;
  signature: string;
  description: string;
  kind: "greek";
}

/** Filters Greek LaTeX commands by prefix (case-sensitive priority for `\Gamma` vs `\gamma`). */
export function filterGreekLatexCommands(
  prefix: string,
  limit = 8,
): GreekLatexAutocompleteItem[] {
  const q = prefix.trim();
  const qLower = q.toLowerCase();
  const exact: GreekLatexAutocompleteItem[] = [];
  const startsCase: GreekLatexAutocompleteItem[] = [];
  const startsInsensitive: GreekLatexAutocompleteItem[] = [];
  const contains: GreekLatexAutocompleteItem[] = [];

  for (const entry of GREEK_LATEX_COMMANDS) {
    const item: GreekLatexAutocompleteItem = {
      command: entry.command,
      symbol: entry.symbol,
      name: entry.name,
      signature: `\\${entry.command}`,
      description: `${entry.symbol}  (${entry.name})`,
      kind: "greek",
    };
    if (!q) {
      startsCase.push(item);
      continue;
    }
    if (entry.command === q) {
      exact.push(item);
    } else if (entry.command.startsWith(q)) {
      startsCase.push(item);
    } else if (entry.command.toLowerCase().startsWith(qLower)) {
      startsInsensitive.push(item);
    } else if (entry.command.toLowerCase().includes(qLower)) {
      contains.push(item);
    }
  }
  return [...exact, ...startsCase, ...startsInsensitive, ...contains].slice(0, limit);
}
