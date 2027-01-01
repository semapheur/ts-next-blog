import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compileParametricFunction,
  compileRealFunction,
  compileScalarField,
} from "../graphing/mathEngine";
import {
  compileExplicitSurfaceExpr,
  compileParametricCurveComponent,
  compileParametricSurfaceComponent,
  compileScalarField3D,
} from "../graphing/plot3dMath";
import { compilePolarFunction } from "../graphing/polarMath";
import {
  deleteBackwardAtCursor,
  findPlaceholderCursors,
  getIdentifierPrefixBeforeCursor,
  getLatexCommandBeforeCursor,
  insertFractionAtCursor,
  insertTemplateAtCursor,
  insertTextAtCursor,
  jumpPlaceholder,
  moveCursorLeft,
  moveCursorRight,
  moveCursorVertical,
  parseMathJsToAst,
  replaceIdentifierWithAutocomplete,
  replaceLatexCommandAtCursor,
  serializeAst,
  type MathCursor,
} from "./mathAst";
import {
  filterAutocompleteItems,
  filterGreekLatexCommands,
  getTemplatesByCategory,
  MATH_KEYBOARD_CATEGORIES,
  replaceLatexGreekCommands,
} from "./mathCatalog";
import {
  DEFAULT_PARAM_CONFIG,
  clampParamValue,
  extractParametersFromExpression,
  extractParametersFromExpressions,
  formatParamValue,
} from "./mathParameters";

describe("mathAst bidirectional conversion", () => {
  it("round-trips fractions, superscripts, roots, abs, and nested functions", () => {
    const cases = [
      "a*sin(k*x)+c",
      "(x^2+1)/(x-2)",
      "sqrt(x^2+y^2)",
      "nthRoot(x+1, 3)",
      "abs(sin(x))",
      "exp(-0.5*x^2)",
      "log(x, 2)",
    ];
    for (const expr of cases) {
      const ast = parseMathJsToAst(expr);
      const ser = serializeAst(ast);
      assert.equal(ser.incomplete, false, `Expected complete AST for ${expr}`);
      assert.ok(ser.expression.length > 0, `Expected non-empty serialization for ${expr}`);
      // Re-parsing serialized expression should succeed without throwing
      const reParsed = parseMathJsToAst(ser.expression);
      assert.equal(serializeAst(reParsed).incomplete, false);
    }
  });

  it("handles invalid / partial expressions gracefully without throwing", () => {
    const ast = parseMathJsToAst("sin(x +");
    assert.ok(ast.children.length > 0);
    const ser = serializeAst(ast);
    assert.equal(ser.expression, "sin(x+");
  });
});

describe("mathAst editing, placeholders, and navigation", () => {
  it("wraps preceding term when inserting fraction or superscript", () => {
    let root = parseMathJsToAst("");
    let cursor: MathCursor = { path: [], index: 0 };

    ({ root, cursor } = insertTextAtCursor(root, cursor, "x"));
    ({ root, cursor } = insertTextAtCursor(root, cursor, "^"));
    assert.equal(root.children[0].type, "superscript");
    assert.equal(serializeAst(root).incomplete, true);

    ({ root, cursor } = insertTextAtCursor(root, cursor, "2"));
    const ser = serializeAst(root);
    assert.equal(ser.incomplete, false);
    assert.equal(ser.expression, "x^2");

    // Wrap into fraction
    ({ root, cursor } = insertFractionAtCursor(root, { path: [], index: 1 }));
    assert.equal(root.children[0].type, "fraction");
    assert.equal(serializeAst(root).incomplete, true);

    ({ root, cursor } = insertTextAtCursor(root, cursor, "3"));
    assert.equal(serializeAst(root).incomplete, false);
    assert.equal(serializeAst(root).expression, "(x^2)/3");
  });

  it("navigates into and out of nested function arguments and jumps placeholders", () => {
    let root = parseMathJsToAst("");
    let cursor: MathCursor = { path: [], index: 0 };

    ({ root, cursor } = insertTemplateAtCursor(root, cursor, {
      id: "log_b",
      label: "log_b",
      title: "Log base b",
      kind: "function",
      fnName: "log",
      arity: 2,
      category: "exp_log",
    }));

    const placeholders = findPlaceholderCursors(root);
    assert.equal(placeholders.length, 2);
    assert.equal(serializeAst(root).incomplete, true);

    // Tab jumps to second placeholder
    const second = jumpPlaceholder(root, cursor, 1);
    assert.ok(second);
    assert.deepEqual(second!.path[0].slot, { kind: "arg", argIndex: 1 });

    // Fill first & second args
    ({ root, cursor } = insertTextAtCursor(root, placeholders[0], "x"));
    const remaining = findPlaceholderCursors(root);
    assert.equal(remaining.length, 1);
    ({ root, cursor } = insertTextAtCursor(root, remaining[0], "2"));
    assert.equal(serializeAst(root).incomplete, false);
    assert.equal(serializeAst(root).expression, "log(x, 2)");

    // Left/Right enter and exit nested structure
    const afterEnd = { path: [], index: 1 };
    const enteredArg2 = moveCursorLeft(root, afterEnd);
    assert.deepEqual(enteredArg2.path[0].slot, { kind: "arg", argIndex: 1 });
    const exited = moveCursorRight(root, enteredArg2);
    assert.equal(exited.path.length, 0);
    assert.equal(exited.index, 1);
  });

  it("supports vertical Up/Down jumps inside fractions", () => {
    const root = parseMathJsToAst("(x+1)/(y+2)");
    const inNum: MathCursor = {
      path: [{ index: 0, slot: { kind: "numerator" } }],
      index: 1,
    };
    const inDen = moveCursorVertical(root, inNum, "down");
    assert.ok(inDen);
    assert.deepEqual(inDen!.path[0].slot, { kind: "denominator" });
    const backUp = moveCursorVertical(root, inDen!, "up");
    assert.ok(backUp);
    assert.deepEqual(backUp!.path[0].slot, { kind: "numerator" });
  });

  it("unwraps empty denominator on Backspace without losing numerator", () => {
    let root = parseMathJsToAst("");
    let cursor: MathCursor = { path: [], index: 0 };
    ({ root, cursor } = insertTextAtCursor(root, cursor, "x"));
    ({ root, cursor } = insertTextAtCursor(root, cursor, "/"));
    assert.equal(root.children[0].type, "fraction");
    ({ root, cursor } = deleteBackwardAtCursor(root, cursor));
    assert.equal(serializeAst(root).expression, "x");
    assert.equal(serializeAst(root).incomplete, false);
  });

  it("supports identifier prefix detection and autocomplete replacement", () => {
    let root = parseMathJsToAst("");
    let cursor: MathCursor = { path: [], index: 0 };
    ({ root, cursor } = insertTextAtCursor(root, cursor, "2+si"));
    const pref = getIdentifierPrefixBeforeCursor(root, cursor);
    assert.equal(pref.prefix, "si");
    assert.equal(pref.length, 2);

    const matches = filterAutocompleteItems(pref.prefix);
    assert.ok(matches.some((m) => m.name === "sin"));
    assert.ok(matches.some((m) => m.name === "sinh"));

    const sinItem = matches.find((m) => m.name === "sin")!;
    ({ root, cursor } = replaceIdentifierWithAutocomplete(
      root,
      cursor,
      pref.length,
      sinItem.name,
      sinItem.kind,
      sinItem.arity,
    ));
    assert.equal(serializeAst(root).incomplete, true);
    assert.equal(serializeAst(root).expression, "2+sin()");
  });
});

describe("mathCatalog keyboard categories", () => {
  it("provides all 6 thematic categories with mathjs templates", () => {
    assert.equal(MATH_KEYBOARD_CATEGORIES.length, 6);
    for (const cat of MATH_KEYBOARD_CATEGORIES) {
      const items = getTemplatesByCategory(cat.id);
      assert.ok(items.length >= 6, `Category ${cat.id} should have >= 6 keys`);
    }
  });
});

describe("mathParameters detection & clamping", () => {
  it("excludes coordinates, functions, and constants across 2D/Polar/3D contexts", () => {
    assert.deepEqual(
      extractParametersFromExpression("a * sin(k * x + pi) + e", "real2d"),
      ["a", "k"],
    );
    assert.deepEqual(
      extractParametersFromExpression("R + amp * cos(n * theta)", "polar2d"),
      ["R", "amp", "n"],
    );
    assert.deepEqual(
      extractParametersFromExpression("a * cos(w * t)", "parametric2d"),
      ["a", "w"],
    );
    assert.deepEqual(
      extractParametersFromExpression("c * (x^2 - y^2) + b", "scalar2d"),
      ["c", "b"],
    );
    // phi is golden ratio constant in real2d, coordinate in spherical/scalar3d
    assert.deepEqual(extractParametersFromExpression("phi * x", "real2d"), []);
    assert.deepEqual(
      extractParametersFromExpression("a * sin(phi) * cos(theta)", "surface3d_spherical"),
      ["a"],
    );
    assert.deepEqual(
      extractParametersFromExpression("k * (x^2 + y^2 + z^2 + r + rho + phi + theta)", "scalar3d"),
      ["k"],
    );
    // Deduplicate across multi-component expressions
    assert.deepEqual(
      extractParametersFromExpressions([
        { expr: "a * cos(u)", context: "parametric3d_surface" },
        { expr: "a * sin(v) + b", context: "parametric3d_surface" },
      ]),
      ["a", "b"],
    );
  });

  it("handles defaults, clamping, and value formatting cleanly", () => {
    assert.deepEqual(DEFAULT_PARAM_CONFIG, {
      value: 1,
      min: -5,
      max: 5,
      step: 0.1,
    });
    assert.equal(clampParamValue(10, -5, 5), 5);
    assert.equal(clampParamValue(-10, -5, 5), -5);
    assert.equal(formatParamValue(1.5, 0.1), "1.5");
    assert.equal(formatParamValue(-0, 0.1), "0");
  });

  it("recognizes Greek characters as independent parameters across contexts", () => {
    assert.deepEqual(
      extractParametersFromExpression("α * sin(γ * x) + β", "real2d"),
      ["α", "γ", "β"],
    );
    assert.deepEqual(
      extractParametersFromExpression("θ * x + φ + ρ", "real2d"),
      ["θ", "φ", "ρ"],
    );
    // π remains the constant pi
    assert.deepEqual(
      extractParametersFromExpression("α * sin(π * x)", "real2d"),
      ["α"],
    );
    // Lorenz Greek parameters in scalar3d vector field context
    assert.deepEqual(
      extractParametersFromExpressions([
        { expr: "σ * (y - x)", context: "scalar3d" },
        { expr: "x * (ρ - z) - y", context: "scalar3d" },
        { expr: "x * y - β * z", context: "scalar3d" },
      ]),
      ["σ", "ρ", "β"],
    );
    // Coordinate Greek symbols remain excluded in their native coordinate contexts
    assert.deepEqual(
      extractParametersFromExpression("α + β * cos(θ)", "polar2d"),
      ["α", "β"],
    );
    assert.deepEqual(
      extractParametersFromExpression("λ * sin(φ) * cos(θ)", "surface3d_spherical"),
      ["λ"],
    );
  });

  it("supports LaTeX-like Greek command detection, filtering, and replacement", () => {
    let root = parseMathJsToAst("");
    let cursor: MathCursor = { path: [], index: 0 };
    ({ root, cursor } = insertTextAtCursor(root, cursor, "\\sig"));
    const cmd = getLatexCommandBeforeCursor(root, cursor);
    assert.deepEqual(cmd, { command: "sig", length: 4 });
    // Should not trigger regular math function autocomplete while after backslash
    assert.deepEqual(getIdentifierPrefixBeforeCursor(root, cursor), { prefix: "", length: 0 });
    const matches = filterGreekLatexCommands(cmd!.command);
    assert.equal(matches[0]?.symbol, "σ");

    ({ root, cursor } = replaceLatexCommandAtCursor(root, cursor, cmd!.length, matches[0].symbol));
    ({ root, cursor } = insertTextAtCursor(root, cursor, "^2+\\beta"));
    const cmdBeta = getLatexCommandBeforeCursor(root, cursor);
    assert.deepEqual(cmdBeta, { command: "beta", length: 5 });
    ({ root, cursor } = replaceLatexCommandAtCursor(root, cursor, cmdBeta!.length, "β"));
    assert.equal(serializeAst(root).expression, "σ^2+β");

    assert.equal(
      replaceLatexGreekCommands("\\alpha * x + \\beta * \\Delta"),
      "α * x + β * Δ",
    );
    assert.equal(
      replaceLatexGreekCommands("\\alpha * x + \\bet", { onlyDelimited: true }),
      "α * x + \\bet",
    );
  });
});

describe("scoped parameter compilation across 2D, Polar, and 3D engines", () => {
  it("evaluates parameterized expressions accurately", () => {
    const f = compileRealFunction("a * x + b", { a: 2, b: 3 });
    assert.equal(f.ok, true);
    assert.equal(f.evaluator!(4), 11);

    const p = compilePolarFunction("a + b * cos(theta)", { a: 2, b: 1 });
    assert.equal(p.ok, true);
    assert.equal(p.evaluator!(0), 3);

    const param = compileParametricFunction("r * cos(t)", { r: 5 });
    assert.equal(param.ok, true);
    assert.equal(param.evaluator!(0), 5);

    const field = compileScalarField("k * (x + y)", { k: 2 });
    assert.equal(field.ok, true);
    assert.equal(field.evaluator!(1, 3), 8);

    const surf = compileExplicitSurfaceExpr("a * sin(x) + b", "cartesian", "z", { a: 2, b: 1 });
    assert.equal(surf.ok, true);
    assert.ok(Math.abs(surf.fn!(0, 0) - 1) < 1e-9);

    const ps = compileParametricSurfaceComponent("R * cos(u)", { R: 3 });
    assert.equal(ps.ok, true);
    assert.ok(Math.abs(ps.fn!(0, 0) - 3) < 1e-9);

    const pc = compileParametricCurveComponent("k * t", { k: 4 });
    assert.equal(pc.ok, true);
    assert.equal(pc.fn!(2), 8);

    const f3 = compileScalarField3D("m * z", { m: 3 });
    assert.equal(f3.ok, true);
    assert.equal(f3.fn!(0, 0, 2), 6);
  });

  it("preserves strict unknown-symbol errors when paramValues is omitted", () => {
    const badReal = compileRealFunction("a * x");
    assert.equal(badReal.ok, false);
    assert.match(badReal.error ?? "", /Unknown symbol/);

    const badPolar = compilePolarFunction("a * cos(theta)");
    assert.equal(badPolar.ok, false);
    assert.match(badPolar.error ?? "", /Unknown symbol/);
  });
});
