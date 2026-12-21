import * as fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import KaTeX from "katex";
import { SITE_KATEX_MACROS, SITE_KATEX_OPTIONS } from "lib/utils/katexConfig";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import type { Node } from "unist";

export type DiagnosticSeverity = "error" | "warning";
export type DiagnosticKind =
  "syntax" | "delimiter" | "stray-command" | "unknown-katex";

export interface LatexDiagnostic {
  severity: DiagnosticSeverity;
  kind: DiagnosticKind;
  message: string;
  line: number;
  column: number;
  snippet?: string;
  command?: string;
}

export interface FileValidationResult {
  filePath: string;
  slug: string;
  errors: LatexDiagnostic[];
  warnings: LatexDiagnostic[];
  checkedExpressions: number;
}

export interface NotesValidationReport {
  totalFiles: number;
  totalExpressions: number;
  filesWithErrors: number;
  filesWithWarnings: number;
  totalErrors: number;
  totalWarnings: number;
  results: Record<string, FileValidationResult>;
}

export type LatexFixRule =
  | "excess-newline"
  | "wrap-align"
  | "wrap-gather"
  | "stray-ampersand"
  | "operator-backslash"
  | "command-spelling"
  | "missing-left-right"
  | "balance-enclosure";

export interface AppliedLatexFix {
  rule: LatexFixRule;
  line: number;
  column: number;
  description: string;
  before: string;
  after: string;
}

export interface FileFixResult {
  filePath: string;
  slug: string;
  changed: boolean;
  written: boolean;
  fixes: AppliedLatexFix[];
  skippedCandidates: number;
  errorsBefore: number;
  errorsAfter: number;
  warningsBefore: number;
  warningsAfter: number;
  content: string;
}

export interface NotesFixReport {
  dryRun: boolean;
  totalFiles: number;
  filesChanged: number;
  filesWritten: number;
  totalFixes: number;
  totalSkipped: number;
  totalErrorsBefore: number;
  totalErrorsAfter: number;
  totalWarningsBefore: number;
  totalWarningsAfter: number;
  results: Record<string, FileFixResult>;
}

interface MdxPositionPoint {
  line: number;
  column: number;
  offset?: number;
}

interface MdxNode extends Node {
  value?: string;
  name?: string;
  attributes?: MdxJsxAttributeNode[];
  children?: MdxNode[];
}

interface MdxJsxAttributeNode {
  type: string;
  name?: string;
  value?:
    | string
    | {
        type?: string;
        value?: string;
      }
    | null;
  position?: {
    start?: MdxPositionPoint;
    end?: MdxPositionPoint;
  };
}

const IGNORED_JSX_CONTAINERS = new Set(["LatexFigure", "TikzFigure"]);
const NON_TEXT_JSX_ATTRS = new Set([
  "src",
  "href",
  "alt",
  "id",
  "tag",
  "className",
  "style",
  "type",
  "packages",
  "boxType",
  "width",
  "fallbackImage",
  "errorColor",
]);

const LATEX_COMMAND_REGEX = /\\([a-zA-Z]+)(?![a-zA-Z])/g;

function maskPreservingNewlines(text: string): string {
  return text.replace(/[^\n]/g, " ");
}

function stripFrontmatterPreservingLines(source: string): string {
  const match = source.match(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/);
  if (!match) return source;
  return maskPreservingNewlines(match[0]) + source.slice(match[0].length);
}

function computeLineIndex(source: string): number[] {
  const starts = [0];
  for (let i = 0; i < source.length; i++) {
    if (source[i] === "\n") {
      starts.push(i + 1);
    }
  }
  return starts;
}

function offsetToLineCol(
  lineStarts: number[],
  offset: number,
): { line: number; column: number } {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lineStarts[mid] <= offset) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const lineIdx = Math.max(0, high);
  return {
    line: lineIdx + 1,
    column: offset - lineStarts[lineIdx] + 1,
  };
}

function advanceLineCol(
  startLine: number,
  startColumn: number,
  text: string,
  index: number,
): { line: number; column: number } {
  let line = startLine;
  let column = startColumn;
  const limit = Math.min(Math.max(0, index), text.length);
  for (let i = 0; i < limit; i++) {
    if (text[i] === "\n") {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

function createSnippet(lines: string[], line: number, raw?: string): string {
  const lineText = lines[line - 1]?.trim();
  const target = lineText || (raw ?? "").replace(/\s+/g, " ").trim();
  if (target.length <= 120) return target;
  return `${target.slice(0, 117)}...`;
}

function countPrecedingBackslashes(text: string, index: number): number {
  let count = 0;
  let cursor = index - 1;
  while (cursor >= 0 && text[cursor] === "\\") {
    count++;
    cursor--;
  }
  return count;
}

function findTagEnd(
  source: string,
  startIndex: number,
): {
  tagEnd: number;
  selfClosing: boolean;
} {
  let i = startIndex;
  let braceDepth = 0;
  let quote: string | null = null;

  while (i < source.length) {
    const ch = source[i];
    if (quote) {
      if (ch === "\\" && quote !== "`") {
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i++;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      i++;
      continue;
    }
    if (ch === "{") {
      braceDepth++;
      i++;
      continue;
    }
    if (ch === "}") {
      if (braceDepth > 0) braceDepth--;
      i++;
      continue;
    }
    if (braceDepth === 0 && ch === ">") {
      const selfClosing = i > 0 && source[i - 1] === "/";
      return { tagEnd: i, selfClosing };
    }
    i++;
  }

  return { tagEnd: -1, selfClosing: false };
}

/**
 * Masks inner children of `<LatexFigure>...</LatexFigure>` and `<TikzFigure>...</TikzFigure>`
 * while keeping opening tags/attributes and newline counts intact.
 */
function maskIgnoredJsxBodies(source: string): string {
  const chars = source.split("");
  let i = 0;

  while (i < chars.length) {
    if (source[i] === "<") {
      let matchedTag: string | null = null;
      for (const tagName of IGNORED_JSX_CONTAINERS) {
        if (source.startsWith(`<${tagName}`, i)) {
          const nextChar = source[i + 1 + tagName.length];
          if (nextChar === undefined || /\s|>|\//.test(nextChar)) {
            matchedTag = tagName;
            break;
          }
        }
      }

      if (matchedTag) {
        const { tagEnd, selfClosing } = findTagEnd(
          source,
          i + 1 + matchedTag.length,
        );
        if (tagEnd !== -1 && !selfClosing) {
          const bodyStart = tagEnd + 1;
          const closeTag = `</${matchedTag}>`;
          const closeIdx = source.indexOf(closeTag, bodyStart);
          const bodyEnd = closeIdx === -1 ? source.length : closeIdx;
          for (let k = bodyStart; k < bodyEnd; k++) {
            if (chars[k] !== "\n") chars[k] = " ";
          }
          i = closeIdx === -1 ? source.length : closeIdx + closeTag.length;
          continue;
        }
      }
    }
    i++;
  }

  return chars.join("");
}

/**
 * Masks unrendered sections (`LatexFigure` / `TikzFigure` bodies, JSX comments,
 * and `String.raw` template literals) while keeping newline offsets identical.
 */
function maskUnrenderedRegionsForDelimiterScan(source: string): string {
  const withMaskedBodies = maskIgnoredJsxBodies(source);
  const chars = withMaskedBodies.split("");
  let i = 0;

  while (i < chars.length) {
    // JSX comment `{/* ... */}`
    if (withMaskedBodies.startsWith("{/*", i)) {
      const closeIdx = withMaskedBodies.indexOf("*/}", i + 3);
      const end = closeIdx === -1 ? withMaskedBodies.length : closeIdx + 3;
      for (let k = i; k < end; k++) {
        if (chars[k] !== "\n") chars[k] = " ";
      }
      i = end;
      continue;
    }

    // `String.raw` template literal
    if (withMaskedBodies.startsWith("String.raw`", i)) {
      const start = i;
      i += "String.raw`".length;
      while (i < withMaskedBodies.length && withMaskedBodies[i] !== "`") {
        i++;
      }
      const end = i < withMaskedBodies.length ? i + 1 : withMaskedBodies.length;
      for (let k = start; k < end; k++) {
        if (chars[k] !== "\n") chars[k] = " ";
      }
      i = end;
      continue;
    }

    i++;
  }

  return chars.join("");
}

function scanUnclosedDelimiters(
  source: string,
  lines: string[],
): LatexDiagnostic[] {
  const diagnostics: LatexDiagnostic[] = [];
  const masked = maskUnrenderedRegionsForDelimiterScan(source);
  const lineStarts = computeLineIndex(masked);

  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let fenceOpenLine = 1;
  let fenceOpenCol = 1;

  let inInlineCode = false;
  let inlineCodeLen = 0;

  let inDisplayMath = false;
  let displayOpenOffset = -1;

  let inInlineMath = false;
  let inlineOpenOffset = -1;

  let pos = 0;
  while (pos < masked.length) {
    const atLineStart = pos === 0 || masked[pos - 1] === "\n";

    // Handle fenced code blocks at line start
    if (atLineStart && !inDisplayMath && !inInlineMath) {
      const lineEndIdx = masked.indexOf("\n", pos);
      const rawLine =
        lineEndIdx === -1 ? masked.slice(pos) : masked.slice(pos, lineEndIdx);
      const fenceMatch = rawLine.match(/^[ ]{0,3}(`{3,}|~{3,})(.*)$/);

      if (!inFence && fenceMatch) {
        inFence = true;
        fenceChar = fenceMatch[1][0];
        fenceLen = fenceMatch[1].length;
        const loc = offsetToLineCol(lineStarts, pos);
        fenceOpenLine = loc.line;
        fenceOpenCol = loc.column;
        pos = lineEndIdx === -1 ? masked.length : lineEndIdx + 1;
        continue;
      }

      if (
        inFence &&
        fenceMatch &&
        fenceMatch[1][0] === fenceChar &&
        fenceMatch[1].length >= fenceLen &&
        fenceMatch[2].trim() === ""
      ) {
        inFence = false;
        pos = lineEndIdx === -1 ? masked.length : lineEndIdx + 1;
        continue;
      }
    }

    if (inFence) {
      pos++;
      continue;
    }

    // Blank line resets unclosed inline math and inline code (remark-math never spans blank lines for $...$)
    if (masked[pos] === "\n") {
      if (inInlineMath) {
        const nextLineEnd = masked.indexOf("\n", pos + 1);
        const nextLine =
          nextLineEnd === -1
            ? masked.slice(pos + 1)
            : masked.slice(pos + 1, nextLineEnd);
        if (nextLine.trim() === "") {
          const loc = offsetToLineCol(lineStarts, inlineOpenOffset);
          diagnostics.push({
            severity: "error",
            kind: "delimiter",
            message: "Unclosed inline math delimiter ($)",
            line: loc.line,
            column: loc.column,
            snippet: createSnippet(lines, loc.line),
          });
          inInlineMath = false;
          inlineOpenOffset = -1;
        }
      }
      if (inInlineCode) {
        const nextLineEnd = masked.indexOf("\n", pos + 1);
        const nextLine =
          nextLineEnd === -1
            ? masked.slice(pos + 1)
            : masked.slice(pos + 1, nextLineEnd);
        if (nextLine.trim() === "") {
          inInlineCode = false;
        }
      }
      pos++;
      continue;
    }

    // Inline code backticks outside math
    if (!inDisplayMath && !inInlineMath && masked[pos] === "`") {
      let tickCount = 0;
      while (
        pos + tickCount < masked.length &&
        masked[pos + tickCount] === "`"
      ) {
        tickCount++;
      }
      if (!inInlineCode) {
        inInlineCode = true;
        inlineCodeLen = tickCount;
      } else if (tickCount === inlineCodeLen) {
        inInlineCode = false;
      }
      pos += tickCount;
      continue;
    }

    if (inInlineCode) {
      pos++;
      continue;
    }

    // Math delimiters (`$$` or `$`) when not escaped
    if (
      masked[pos] === "$" &&
      countPrecedingBackslashes(masked, pos) % 2 === 0
    ) {
      const isDouble = pos + 1 < masked.length && masked[pos + 1] === "$";
      if (isDouble) {
        if (inInlineMath) {
          const loc = offsetToLineCol(lineStarts, inlineOpenOffset);
          diagnostics.push({
            severity: "error",
            kind: "delimiter",
            message: "Unclosed inline math delimiter ($) before $$",
            line: loc.line,
            column: loc.column,
            snippet: createSnippet(lines, loc.line),
          });
          inInlineMath = false;
          inlineOpenOffset = -1;
        }
        if (inDisplayMath) {
          inDisplayMath = false;
          displayOpenOffset = -1;
        } else {
          inDisplayMath = true;
          displayOpenOffset = pos;
        }
        pos += 2;
        continue;
      }

      if (!inDisplayMath) {
        if (inInlineMath) {
          inInlineMath = false;
          inlineOpenOffset = -1;
        } else {
          inInlineMath = true;
          inlineOpenOffset = pos;
        }
      }
      pos++;
      continue;
    }

    pos++;
  }

  if (inFence) {
    diagnostics.push({
      severity: "error",
      kind: "delimiter",
      message: "Unclosed fenced code block",
      line: fenceOpenLine,
      column: fenceOpenCol,
      snippet: createSnippet(lines, fenceOpenLine),
    });
  }

  if (inDisplayMath && displayOpenOffset !== -1) {
    const loc = offsetToLineCol(lineStarts, displayOpenOffset);
    diagnostics.push({
      severity: "error",
      kind: "delimiter",
      message: "Unclosed display math block ($$)",
      line: loc.line,
      column: loc.column,
      snippet: createSnippet(lines, loc.line),
    });
  }

  if (inInlineMath && inlineOpenOffset !== -1) {
    const loc = offsetToLineCol(lineStarts, inlineOpenOffset);
    diagnostics.push({
      severity: "error",
      kind: "delimiter",
      message: "Unclosed inline math delimiter ($)",
      line: loc.line,
      column: loc.column,
      snippet: createSnippet(lines, loc.line),
    });
  }

  return diagnostics;
}

function formatKatexErrorMessage(rawMessage: string): string {
  return rawMessage.replace(/^KaTeX parse error:\s*/i, "").trim();
}

function validateMathExpression(
  expr: string,
  displayMode: boolean,
  baseLine: number,
  baseColumn: number,
  lines: string[],
): { errors: LatexDiagnostic[]; warnings: LatexDiagnostic[] } {
  const errors: LatexDiagnostic[] = [];
  const warnings: LatexDiagnostic[] = [];

  const trimmed = expr.trim();
  if (!trimmed) {
    errors.push({
      severity: "error",
      kind: "syntax",
      message: "Empty math expression",
      line: baseLine,
      column: baseColumn,
      snippet: createSnippet(lines, baseLine),
    });
    return { errors, warnings };
  }

  const strictWarnings: Array<{ code: string; message: string }> = [];
  const origWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    const first = typeof args[0] === "string" ? args[0] : "";
    if (first.startsWith("No character metrics for")) return;
    origWarn(...args);
  };

  try {
    // Validate rendering with configured site macros, trust options, and mhchem
    try {
      KaTeX.renderToString(expr, {
        displayMode,
        macros: { ...SITE_KATEX_MACROS },
        maxExpand: SITE_KATEX_OPTIONS.maxExpand,
        trust: SITE_KATEX_OPTIONS.trust,
        throwOnError: true,
        strict: (errorCode, errorMsg) => {
          if (errorCode !== "htmlExtension") {
            strictWarnings.push({ code: errorCode, message: errorMsg });
          }
          return "ignore";
        },
      });
    } catch (err) {
      const parseErr = err as { position?: number; message?: string };
      const errOffset =
        typeof parseErr.position === "number" ? parseErr.position : 0;
      const loc = advanceLineCol(baseLine, baseColumn, expr, errOffset);
      errors.push({
        severity: "error",
        kind: "syntax",
        message: formatKatexErrorMessage(
          parseErr.message ?? "Unknown KaTeX parse error",
        ),
        line: loc.line,
        column: loc.column,
        snippet: createSnippet(lines, loc.line, expr),
      });
      return { errors, warnings };
    }
  } finally {
    console.warn = origWarn;
  }

  const seenStrictMessages = new Set<string>();
  for (const w of strictWarnings) {
    const key = `${w.code}:${w.message}`;
    if (seenStrictMessages.has(key)) continue;
    seenStrictMessages.add(key);
    warnings.push({
      severity: "warning",
      kind: "unknown-katex",
      message: `KaTeX strict warning (${w.code}): ${w.message}`,
      line: baseLine,
      column: baseColumn,
      snippet: createSnippet(lines, baseLine, expr),
    });
  }

  return { errors, warnings };
}

function scanStringForInlineAndDisplayMath(
  text: string,
  baseLine: number,
  baseColumn: number,
  lines: string[],
  checkStrayCommands: boolean,
): {
  errors: LatexDiagnostic[];
  warnings: LatexDiagnostic[];
  checkedExpressions: number;
} {
  const errors: LatexDiagnostic[] = [];
  const warnings: LatexDiagnostic[] = [];
  let checkedExpressions = 0;

  let i = 0;
  let proseStart = 0;

  const inspectProseSegment = (segmentStart: number, segmentEnd: number) => {
    if (!checkStrayCommands || segmentEnd <= segmentStart) return;
    const segment = text.slice(segmentStart, segmentEnd);
    LATEX_COMMAND_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = LATEX_COMMAND_REGEX.exec(segment)) !== null) {
      const matchOffset = match.index;
      if (countPrecedingBackslashes(segment, matchOffset) % 2 !== 0) {
        continue;
      }
      const cmd = `\\${match[1]}`;
      const loc = advanceLineCol(
        baseLine,
        baseColumn,
        text,
        segmentStart + matchOffset,
      );
      errors.push({
        severity: "error",
        kind: "stray-command",
        command: cmd,
        message: `LaTeX command "${cmd}" found outside of math mode`,
        line: loc.line,
        column: loc.column,
        snippet: createSnippet(lines, loc.line, text),
      });
    }
  };

  while (i < text.length) {
    if (text[i] === "$" && countPrecedingBackslashes(text, i) % 2 === 0) {
      const isDouble = i + 1 < text.length && text[i + 1] === "$";
      const delim = isDouble ? "$$" : "$";
      const delimLen = delim.length;

      inspectProseSegment(proseStart, i);

      let closeIdx = -1;
      let cursor = i + delimLen;
      while (cursor < text.length) {
        if (
          text[cursor] === "$" &&
          countPrecedingBackslashes(text, cursor) % 2 === 0
        ) {
          if (
            isDouble &&
            cursor + 1 < text.length &&
            text[cursor + 1] === "$"
          ) {
            closeIdx = cursor;
            break;
          }
          if (!isDouble) {
            closeIdx = cursor;
            break;
          }
        }
        cursor++;
      }

      if (closeIdx === -1) {
        const loc = advanceLineCol(baseLine, baseColumn, text, i);
        errors.push({
          severity: "error",
          kind: "delimiter",
          message: `Unclosed ${isDouble ? "display" : "inline"} math delimiter (${delim}) in JSX prop`,
          line: loc.line,
          column: loc.column,
          snippet: createSnippet(lines, loc.line, text),
        });
        proseStart = text.length;
        break;
      }

      const expr = text.slice(i + delimLen, closeIdx);
      const exprStartLoc = advanceLineCol(
        baseLine,
        baseColumn,
        text,
        i + delimLen,
      );
      checkedExpressions++;
      const res = validateMathExpression(
        expr,
        isDouble,
        exprStartLoc.line,
        exprStartLoc.column,
        lines,
      );
      errors.push(...res.errors);
      warnings.push(...res.warnings);

      i = closeIdx + delimLen;
      proseStart = i;
      continue;
    }
    i++;
  }

  inspectProseSegment(proseStart, text.length);

  return { errors, warnings, checkedExpressions };
}

function getAstNodeContentStart(
  rawSource: string,
  node: MdxNode,
): { line: number; column: number } {
  const startLine = node.position?.start?.line ?? 1;
  const startColumn = node.position?.start?.column ?? 1;
  const startOffset = node.position?.start?.offset;
  if (typeof startOffset === "number" && node.value !== undefined) {
    const endOffset = node.position?.end?.offset ?? rawSource.length;
    const rawSlice = rawSource.slice(startOffset, endOffset);
    const valIdx = rawSlice.indexOf(node.value);
    if (valIdx >= 0) {
      return advanceLineCol(startLine, startColumn, rawSlice, valIdx);
    }
  }
  return { line: startLine, column: startColumn };
}

export function validateLatexContent(
  rawSource: string,
  filePath = "<memory>",
  slug?: string,
): FileValidationResult {
  const resolvedSlug = slug ?? filePath.replace(/\.mdx$/, "");
  const sourceWithoutFrontmatter = stripFrontmatterPreservingLines(rawSource);
  const sourceForAst = maskIgnoredJsxBodies(sourceWithoutFrontmatter);
  const lines = rawSource.split("\n");

  const errors: LatexDiagnostic[] = [];
  const warnings: LatexDiagnostic[] = [];
  let checkedExpressions = 0;

  // 1. Structural & unclosed delimiter pre-scan
  const delimiterDiagnostics = scanUnclosedDelimiters(
    sourceWithoutFrontmatter,
    lines,
  );
  errors.push(...delimiterDiagnostics);

  // 2. Parse MDX AST
  let tree: MdxNode;
  try {
    tree = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkMdx)
      .use(remarkMath)
      .parse(sourceForAst) as MdxNode;
  } catch (err) {
    const mdxErr = err as {
      line?: number;
      column?: number;
      reason?: string;
      message?: string;
    };
    const errLine = mdxErr.line ?? 1;
    const errCol = mdxErr.column ?? 1;
    errors.push({
      severity: "error",
      kind: "syntax",
      message: `MDX parse error: ${mdxErr.reason ?? mdxErr.message ?? "Invalid MDX syntax"}`,
      line: errLine,
      column: errCol,
      snippet: createSnippet(lines, errLine),
    });
    return {
      filePath,
      slug: resolvedSlug,
      errors: deduplicateDiagnostics(errors),
      warnings: deduplicateDiagnostics(warnings),
      checkedExpressions,
    };
  }

  // 3. Walk AST, skipping unrendered <LatexFigure> / <TikzFigure> bodies
  const walkAst = (node: MdxNode) => {
    if (node.type === "math" || node.type === "inlineMath") {
      const displayMode = node.type === "math";
      const expr = node.value ?? "";
      const loc = getAstNodeContentStart(sourceForAst, node);
      checkedExpressions++;
      const res = validateMathExpression(
        expr,
        displayMode,
        loc.line,
        loc.column,
        lines,
      );
      errors.push(...res.errors);
      warnings.push(...res.warnings);
      return;
    }

    if (node.type === "text") {
      const startOffset = node.position?.start?.offset;
      const endOffset = node.position?.end?.offset;
      const text =
        typeof startOffset === "number" && typeof endOffset === "number"
          ? sourceForAst.slice(startOffset, endOffset)
          : (node.value ?? "");
      const baseLine = node.position?.start?.line ?? 1;
      const baseColumn = node.position?.start?.column ?? 1;
      LATEX_COMMAND_REGEX.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = LATEX_COMMAND_REGEX.exec(text)) !== null) {
        const matchOffset = match.index;
        if (countPrecedingBackslashes(text, matchOffset) % 2 !== 0) {
          continue;
        }
        const cmd = `\\${match[1]}`;
        const loc = advanceLineCol(baseLine, baseColumn, text, matchOffset);
        errors.push({
          severity: "error",
          kind: "stray-command",
          command: cmd,
          message: `LaTeX command "${cmd}" found outside of math mode`,
          line: loc.line,
          column: loc.column,
          snippet: createSnippet(lines, loc.line, text),
        });
      }
      return;
    }

    if (
      node.type === "code" ||
      node.type === "inlineCode" ||
      node.type === "yaml" ||
      node.type === "mdxjsEsm" ||
      node.type === "mdxFlowExpression" ||
      node.type === "mdxTextExpression"
    ) {
      return;
    }

    if (
      node.type === "mdxJsxFlowElement" ||
      node.type === "mdxJsxTextElement"
    ) {
      const isDisplayBlockProp = Boolean(
        node.attributes?.some(
          (a) => a.type === "mdxJsxAttribute" && a.name === "block",
        ),
      );

      for (const attr of node.attributes ?? []) {
        if (attr.type !== "mdxJsxAttribute" || !attr.name) continue;
        if (NON_TEXT_JSX_ATTRS.has(attr.name)) continue;

        let stringValue: string | null = null;
        if (typeof attr.value === "string") {
          stringValue = attr.value;
        } else if (
          attr.value &&
          typeof attr.value === "object" &&
          typeof attr.value.value === "string"
        ) {
          const exprText = attr.value.value.trim();
          const rawMatch = exprText.match(/^String\.raw`([\s\S]*)`$/);
          const quotedMatch = exprText.match(/^(['"`])([\s\S]*)\1$/);
          if (rawMatch) stringValue = rawMatch[1];
          else if (quotedMatch) stringValue = quotedMatch[2];
        }

        if (stringValue === null) continue;

        const baseLine =
          attr.position?.start?.line ?? node.position?.start?.line ?? 1;
        const baseColumn =
          attr.position?.start?.column ?? node.position?.start?.column ?? 1;

        if (attr.name === "math") {
          checkedExpressions++;
          const res = validateMathExpression(
            stringValue,
            isDisplayBlockProp,
            baseLine,
            baseColumn,
            lines,
          );
          errors.push(...res.errors);
          warnings.push(...res.warnings);
        } else {
          const propRes = scanStringForInlineAndDisplayMath(
            stringValue,
            baseLine,
            baseColumn,
            lines,
            true,
          );
          checkedExpressions += propRes.checkedExpressions;
          errors.push(...propRes.errors);
          warnings.push(...propRes.warnings);
        }
      }

      if (node.name && IGNORED_JSX_CONTAINERS.has(node.name)) {
        return;
      }
    }

    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walkAst(child);
      }
    }
  };

  walkAst(tree);

  return {
    filePath,
    slug: resolvedSlug,
    errors: deduplicateDiagnostics(errors),
    warnings: deduplicateDiagnostics(warnings),
    checkedExpressions,
  };
}

function deduplicateDiagnostics(items: LatexDiagnostic[]): LatexDiagnostic[] {
  const seen = new Set<string>();
  const out: LatexDiagnostic[] = [];
  for (const item of items) {
    const key = `${item.severity}:${item.kind}:${item.line}:${item.column}:${item.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.sort((a, b) => a.line - b.line || a.column - b.column);
}

export function findLatexIssues(mdxFile: string): FileValidationResult {
  const mdxContent = fs.readFileSync(mdxFile, "utf8");
  return validateLatexContent(mdxContent, mdxFile);
}

function walkMdxFiles(rootDir: string): string[] {
  const files: string[] = [];

  function walk(currentDir: string) {
    if (!fs.existsSync(currentDir)) return;
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".mdx")) {
        files.push(fullPath);
      }
    }
  }

  walk(rootDir);
  return files.sort((a, b) => a.localeCompare(b));
}

export async function checkNotesForIssues(
  notesDir = path.join(process.cwd(), "content", "notes"),
): Promise<NotesValidationReport> {
  const mdxFiles = walkMdxFiles(notesDir);
  const results: Record<string, FileValidationResult> = {};

  let totalExpressions = 0;
  let filesWithErrors = 0;
  let filesWithWarnings = 0;
  let totalErrors = 0;
  let totalWarnings = 0;

  for (const fullPath of mdxFiles) {
    const relativePath = path.relative(notesDir, fullPath).replace(/\\/g, "/");
    const slug = relativePath.replace(/\.mdx$/, "");
    const content = fs.readFileSync(fullPath, "utf8");
    const fileResult = validateLatexContent(content, fullPath, slug);

    totalExpressions += fileResult.checkedExpressions;
    if (fileResult.errors.length > 0) {
      filesWithErrors++;
      totalErrors += fileResult.errors.length;
    }
    if (fileResult.warnings.length > 0) {
      filesWithWarnings++;
      totalWarnings += fileResult.warnings.length;
    }
    if (fileResult.errors.length > 0 || fileResult.warnings.length > 0) {
      results[slug] = fileResult;
    }
  }

  return {
    totalFiles: mdxFiles.length,
    totalExpressions,
    filesWithErrors,
    filesWithWarnings,
    totalErrors,
    totalWarnings,
    results,
  };
}

export function formatValidationReport(report: NotesValidationReport): string {
  const lines: string[] = [];

  if (report.totalWarnings > 0) {
    lines.push("=== LaTeX Warnings (Unknown KaTeX Syntax) ===");
    for (const [slug, fileRes] of Object.entries(report.results)) {
      if (fileRes.warnings.length === 0) continue;
      lines.push(`\n${slug}.mdx`);
      for (const warn of fileRes.warnings) {
        lines.push(
          `  [WARN]  ${warn.line}:${warn.column} (${warn.kind}) ${warn.message}`,
        );
      }
    }
  }

  if (report.totalErrors > 0) {
    lines.push("\n=== LaTeX Syntax Errors ===");
    for (const [slug, fileRes] of Object.entries(report.results)) {
      if (fileRes.errors.length === 0) continue;
      lines.push(`\n${slug}.mdx`);
      for (const err of fileRes.errors) {
        lines.push(
          `  [ERROR] ${err.line}:${err.column} (${err.kind}) ${err.message}`,
        );
        if (err.snippet) {
          lines.push(`          ${err.snippet}`);
        }
      }
    }
  }

  lines.push(
    `\nLaTeX check summary: ${report.totalFiles} files, ${report.totalExpressions} math expressions, ${report.totalErrors} error(s) in ${report.filesWithErrors} file(s), ${report.totalWarnings} warning(s) in ${report.filesWithWarnings} file(s).`,
  );

  return lines.join("\n");
}

const MULTILINE_ENVIRONMENTS = new Set([
  "align",
  "align*",
  "aligned",
  "alignat",
  "alignat*",
  "alignedat",
  "gather",
  "gather*",
  "gathered",
  "multline",
  "multline*",
  "split",
  "eqnarray",
  "eqnarray*",
  "cases",
  "rcases",
  "dcases",
  "matrix",
  "pmatrix",
  "bmatrix",
  "Bmatrix",
  "vmatrix",
  "Vmatrix",
  "smallmatrix",
  "array",
  "subarray",
  "CD",
]);

const SINGLELINE_DISPLAY_ENVIRONMENTS = new Set(["equation", "equation*"]);

interface OuterEnvironmentMatch {
  prefix: string;
  envName: string;
  inner: string;
  suffix: string;
}

interface TopLevelBreak {
  start: number;
  end: number;
}

interface TopLevelTag {
  start: number;
  end: number;
}

interface TopLevelStructure {
  breaks: TopLevelBreak[];
  ampersands: number[];
  tags: TopLevelTag[];
}

function readBalancedBraces(text: string, openBraceIndex: number): number {
  if (text[openBraceIndex] !== "{") return -1;
  let depth = 1;
  let i = openBraceIndex + 1;
  while (i < text.length) {
    if (text[i] === "\\") {
      i += 2;
      continue;
    }
    if (text[i] === "{") {
      depth++;
    } else if (text[i] === "}") {
      depth--;
      if (depth === 0) return i + 1;
    }
    i++;
  }
  return -1;
}

function unwrapOuterEnvironment(expr: string): OuterEnvironmentMatch | null {
  const leadingMatch = expr.match(/^\s*/);
  const trailingMatch = expr.match(/\s*$/);
  const prefixLen = leadingMatch ? leadingMatch[0].length : 0;
  const suffixLen = trailingMatch ? trailingMatch[0].length : 0;
  const contentEnd = expr.length - suffixLen;
  if (prefixLen >= contentEnd) return null;

  const trimmed = expr.slice(prefixLen, contentEnd);
  const beginMatch = trimmed.match(/^\\begin\{([a-zA-Z0-9*]+)\}/);
  if (!beginMatch) return null;

  const envName = beginMatch[1];
  const expectedEnd = `\\end{${envName}}`;
  if (!trimmed.endsWith(expectedEnd)) return null;

  const stack: string[] = [envName];
  let i = beginMatch[0].length;
  while (i < trimmed.length) {
    if (trimmed[i] === "%") {
      const nl = trimmed.indexOf("\n", i);
      i = nl === -1 ? trimmed.length : nl + 1;
      continue;
    }
    if (trimmed[i] === "\\") {
      const rest = trimmed.slice(i);
      const bMatch = rest.match(/^\\begin\{([a-zA-Z0-9*]+)\}/);
      if (bMatch) {
        stack.push(bMatch[1]);
        i += bMatch[0].length;
        continue;
      }
      const eMatch = rest.match(/^\\end\{([a-zA-Z0-9*]+)\}/);
      if (eMatch) {
        stack.pop();
        i += eMatch[0].length;
        if (stack.length === 0) {
          if (i !== trimmed.length) return null;
          const innerStart = prefixLen + beginMatch[0].length;
          const innerEnd = contentEnd - expectedEnd.length;
          return {
            prefix: expr.slice(0, prefixLen),
            envName,
            inner: expr.slice(innerStart, innerEnd),
            suffix: expr.slice(contentEnd),
          };
        }
        continue;
      }
      i += 2;
      continue;
    }
    i++;
  }

  return null;
}

function scanTopLevelLatexStructure(text: string): TopLevelStructure {
  const breaks: TopLevelBreak[] = [];
  const ampersands: number[] = [];
  const tags: TopLevelTag[] = [];

  const envStack: string[] = [];
  let braceDepth = 0;
  let i = 0;

  while (i < text.length) {
    if (text[i] === "%") {
      const nl = text.indexOf("\n", i);
      i = nl === -1 ? text.length : nl + 1;
      continue;
    }

    if (text[i] === "\\") {
      const rest = text.slice(i);

      if (rest.startsWith("\\\\")) {
        const after = text[i + 2];
        // Ignore accidental `\\cmd` typos (e.g. `\\tilde`) rather than treating as newline
        if (!after || !/[a-zA-Z]/.test(after)) {
          if (envStack.length === 0 && braceDepth === 0) {
            breaks.push({ start: i, end: i + 2 });
          }
          i += 2;
          continue;
        }
      }

      const bMatch = rest.match(/^\\begin\{([a-zA-Z0-9*]+)\}/);
      if (bMatch) {
        envStack.push(bMatch[1]);
        i += bMatch[0].length;
        continue;
      }

      const eMatch = rest.match(/^\\end\{([a-zA-Z0-9*]+)\}/);
      if (eMatch) {
        if (envStack.length > 0) envStack.pop();
        i += eMatch[0].length;
        continue;
      }

      const nlCmd = rest.match(/^\\newline(?![a-zA-Z])/);
      if (nlCmd) {
        if (envStack.length === 0 && braceDepth === 0) {
          breaks.push({ start: i, end: i + nlCmd[0].length });
        }
        i += nlCmd[0].length;
        continue;
      }

      if (envStack.length === 0 && braceDepth === 0) {
        const tagMatch = rest.match(/^\\tag\*?\s*(?=\{)/);
        if (tagMatch) {
          const braceIdx = i + tagMatch[0].length;
          const tagEnd = readBalancedBraces(text, braceIdx);
          if (tagEnd !== -1) {
            tags.push({ start: i, end: tagEnd });
            i = tagEnd;
            continue;
          }
        }
      }

      const cmdMatch = rest.match(/^\\[a-zA-Z]+/);
      if (cmdMatch) {
        i += cmdMatch[0].length;
        continue;
      }

      i += 2;
      continue;
    }

    if (text[i] === "{") {
      braceDepth++;
      i++;
      continue;
    }

    if (text[i] === "}") {
      if (braceDepth > 0) braceDepth--;
      i++;
      continue;
    }

    if (text[i] === "&" && envStack.length === 0 && braceDepth === 0) {
      ampersands.push(i);
    }

    i++;
  }

  return { breaks, ampersands, tags };
}

function segmentHasEquationContent(
  text: string,
  segStart: number,
  segEnd: number,
  tags: TopLevelTag[],
): boolean {
  let cleaned = "";
  let cursor = segStart;
  for (const tag of tags) {
    if (tag.end <= segStart) continue;
    if (tag.start >= segEnd) break;
    cleaned += text.slice(cursor, Math.max(cursor, tag.start));
    cursor = Math.min(segEnd, tag.end);
  }
  cleaned += text.slice(cursor, segEnd);
  cleaned = cleaned.replace(/%[^\n]*/g, "").trim();
  return cleaned.length > 0;
}

function removeRangesFromText(
  text: string,
  ranges: Array<{ start: number; end: number }>,
): string {
  if (ranges.length === 0) return text;
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  let out = "";
  let cursor = 0;

  for (const r of sorted) {
    let start = Math.max(cursor, r.start);
    let end = Math.max(start, r.end);

    // Trim horizontal spaces right before `\\` when removing a line break
    while (
      start > cursor &&
      (text[start - 1] === " " || text[start - 1] === "\t")
    ) {
      start--;
    }

    // Avoid leaving an extra blank space if preceded by newline and followed by spaces/newline
    if (
      (start === 0 || text[start - 1] === "\n") &&
      (end === text.length || text[end] === "\n" || text[end] === "\r")
    ) {
      if (end < text.length && text[end] === "\r") end++;
      if (end < text.length && text[end] === "\n") end++;
    }

    out += text.slice(cursor, start);
    cursor = end;
  }

  out += text.slice(cursor);
  return out;
}

function removeStrayAmpersandsFromText(
  text: string,
  ampersandIndices: number[],
): string {
  if (ampersandIndices.length === 0) return text;
  const chars = text.split("");
  const sortedDesc = [...ampersandIndices].sort((a, b) => b - a);
  for (const idx of sortedDesc) {
    if (chars[idx] !== "&") continue;
    const prev = idx > 0 ? chars[idx - 1] : "";
    const next = idx + 1 < chars.length ? chars[idx + 1] : "";
    if (prev === " " && next === " ") {
      chars.splice(idx, 2);
    } else {
      chars.splice(idx, 1);
    }
  }
  return chars.join("");
}

function isUndefinedControlSequence(cmd: string): boolean {
  const res = validateMathExpression(`\\${cmd}`, false, 1, 1, [""]);
  return res.errors.some((e) =>
    e.message.includes("Undefined control sequence"),
  );
}

function fixOperatorBackslashes(expr: string): {
  text: string;
  changed: boolean;
} {
  let changed = false;
  let result = "";
  let i = 0;

  while (i < expr.length) {
    if (expr[i] === "%") {
      const nl = expr.indexOf("\n", i);
      const end = nl === -1 ? expr.length : nl + 1;
      result += expr.slice(i, end);
      i = end;
      continue;
    }

    if (expr.startsWith("\\operatorname", i)) {
      const rest = expr.slice(i);
      const match = rest.match(/^\\operatorname\s*\{\s*\\([a-zA-Z]+)\s*\}/);
      if (match && isUndefinedControlSequence(match[1])) {
        result += `\\operatorname{${match[1]}}`;
        i += match[0].length;
        changed = true;
        continue;
      }
    }

    result += expr[i];
    i++;
  }

  return { text: result, changed };
}

const INTERNAL_TEX_PRIMITIVES = new Set([
  "show",
  "def",
  "edef",
  "gdef",
  "xdef",
  "let",
  "futurelet",
  "global",
  "long",
  "outer",
  "expandafter",
  "noexpand",
  "csname",
  "endcsname",
  "message",
  "errmessage",
  "TextOrMath",
  "makeatletter",
  "makeatother",
  "newcommand",
  "renewcommand",
  "providecommand",
  "bgroup",
  "egroup",
  "protect",
]);

const NON_SPELL_TARGET_COMMANDS = new Set([
  "url",
  "href",
  "htmlId",
  "htmlClass",
  "htmlStyle",
  "htmlData",
  "includegraphics",
  "tiny",
  "sixptsize",
  "scriptsize",
  "footnotesize",
  "normalsize",
  "large",
  "Large",
  "LARGE",
  "huge",
  "Huge",
  "relax",
]);

const UNPREFIXED_OPERATOR_NAMES = new Set([
  "curl",
  "grad",
  "div",
  "sign",
  "sgn",
  "supp",
  "ran",
  "diag",
  "span",
  "rank",
  "cov",
  "var",
  "ord",
  "dom",
  "cod",
  "img",
  "lcm",
  "erf",
  "atan",
  "asin",
  "acos",
  "acot",
  "asec",
  "acsc",
  "sech",
  "csch",
]);

const IDENTIFIER_ONLY_COMMANDS = new Set([
  "label",
  "ref",
  "eqref",
  "htmlId",
  "begin",
  "end",
]);

interface KatexCommandDictionary {
  knownCommands: Set<string>;
  spellTargets: string[];
  anagramIndex: Map<string, string[]>;
  collapsedIndex: Map<string, string[]>;
}

let cachedCommandDictionary: KatexCommandDictionary | null = null;

function collapseCharRuns(word: string): string {
  return word.replace(/(.)\1+/g, "$1");
}

function getCharRuns(word: string): Array<[string, number]> {
  const runs: Array<[string, number]> = [];
  for (const ch of word) {
    if (runs.length > 0 && runs[runs.length - 1][0] === ch) {
      runs[runs.length - 1][1]++;
    } else {
      runs.push([ch, 1]);
    }
  }
  return runs;
}

function isRepeatedCharExpansion(typo: string, candidate: string): boolean {
  const typoRuns = getCharRuns(typo);
  const candRuns = getCharRuns(candidate);
  if (typoRuns.length !== candRuns.length) return false;
  let hasExpansion = false;
  for (let i = 0; i < typoRuns.length; i++) {
    if (typoRuns[i][0] !== candRuns[i][0]) return false;
    if (typoRuns[i][1] < candRuns[i][1]) return false;
    if (typoRuns[i][1] > candRuns[i][1]) hasExpansion = true;
  }
  return hasExpansion;
}

function isValidKatexCommand(cmd: string): boolean {
  if (INTERNAL_TEX_PRIMITIVES.has(cmd)) return false;
  const katexInternal = KaTeX as unknown as {
    __parse?: (expr: string, options?: Record<string, unknown>) => unknown;
  };
  const checkParse = (snippet: string): boolean => {
    try {
      if (typeof katexInternal.__parse === "function") {
        katexInternal.__parse(snippet, {
          ...SITE_KATEX_OPTIONS,
          strict: "ignore",
        });
      } else {
        KaTeX.renderToString(snippet, {
          ...SITE_KATEX_OPTIONS,
          strict: "ignore",
        });
      }
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return !msg.includes("Undefined control sequence");
    }
  };
  return checkParse(`\\${cmd}`) || checkParse(`\\text{\\${cmd}}`);
}

function collectRawKatexCommandNames(): Set<string> {
  const raw = new Set<string>([
    "ce",
    "pu",
    "begin",
    "end",
    "left",
    "right",
    "middle",
    "big",
    "Big",
    "bigg",
    "Bigg",
    "bigl",
    "Bigl",
    "biggl",
    "Biggl",
    "bigr",
    "Bigr",
    "biggr",
    "Biggr",
    "bigm",
    "Bigm",
    "biggm",
    "Biggm",
    "limits",
    "nolimits",
    "displaylimits",
  ]);

  for (const key of Object.keys(SITE_KATEX_MACROS)) {
    const clean = key.replace(/^\\/, "");
    if (/^[a-zA-Z]+$/.test(clean)) raw.add(clean);
  }

  try {
    const req = createRequire(
      typeof import.meta.url === "string" && import.meta.url.length > 0
        ? import.meta.url
        : path.resolve(process.cwd(), "package.json"),
    );
    const katexDir = path.dirname(req.resolve("katex/package.json"));
    const katexSrc = path.join(katexDir, "src");

    if (fs.existsSync(katexSrc)) {
      const sourceFiles: string[] = [];
      for (const rel of ["symbols.ts", "macros.ts"]) {
        const p = path.join(katexSrc, rel);
        if (fs.existsSync(p)) sourceFiles.push(p);
      }
      const functionsDir = path.join(katexSrc, "functions");
      if (fs.existsSync(functionsDir)) {
        for (const entry of fs.readdirSync(functionsDir)) {
          const full = path.join(functionsDir, entry);
          if (fs.statSync(full).isFile() && full.endsWith(".ts")) {
            sourceFiles.push(full);
          }
        }
      }
      for (const file of sourceFiles) {
        const content = fs.readFileSync(file, "utf8");
        for (const m of content.matchAll(/["']\\\\([a-zA-Z]+)["']/g)) {
          raw.add(m[1]);
        }
      }
    }
  } catch {
    // Fallback cleanly to base + site macros if katex source introspection is unavailable
  }

  return raw;
}

function getKatexCommandDictionary(): KatexCommandDictionary {
  if (cachedCommandDictionary) return cachedCommandDictionary;

  const raw = collectRawKatexCommandNames();
  const knownCommands = new Set<string>();
  for (const cmd of raw) {
    if (isValidKatexCommand(cmd)) {
      knownCommands.add(cmd);
    }
  }

  const spellTargets = [...knownCommands].filter(
    (c) => !NON_SPELL_TARGET_COMMANDS.has(c),
  );
  const anagramIndex = new Map<string, string[]>();
  const collapsedIndex = new Map<string, string[]>();

  for (const cmd of spellTargets) {
    const sig = cmd.split("").sort().join("");
    const existingAnagrams = anagramIndex.get(sig);
    if (existingAnagrams) existingAnagrams.push(cmd);
    else anagramIndex.set(sig, [cmd]);

    const collapsed = collapseCharRuns(cmd);
    const existingCollapsed = collapsedIndex.get(collapsed);
    if (existingCollapsed) existingCollapsed.push(cmd);
    else collapsedIndex.set(collapsed, [cmd]);
  }

  cachedCommandDictionary = {
    knownCommands,
    spellTargets,
    anagramIndex,
    collapsedIndex,
  };
  return cachedCommandDictionary;
}

function isSingleCharEdit(typo: string, candidate: string): boolean {
  const lenDiff = typo.length - candidate.length;
  if (Math.abs(lenDiff) > 1) return false;

  if (lenDiff === 0) {
    let diffs = 0;
    for (let i = 0; i < typo.length; i++) {
      if (typo[i] !== candidate[i]) {
        diffs++;
        if (diffs > 1) return false;
      }
    }
    return diffs === 1;
  }

  if (lenDiff === 1) {
    // Typo has 1 extra character compared to candidate
    let i = 0;
    let j = 0;
    let skippedIdx = -1;
    while (i < typo.length && j < candidate.length) {
      if (typo[i] === candidate[j]) {
        i++;
        j++;
      } else if (skippedIdx === -1) {
        skippedIdx = i;
        i++;
      } else {
        return false;
      }
    }
    if (skippedIdx === -1 && i < typo.length) {
      skippedIdx = typo.length - 1;
    }
    // Reject deleting an uppercase variable suffix attached to a lowercase command (e.g. `\langleR`, `\leqO`)
    if (
      skippedIdx > 0 &&
      /[a-z]/.test(typo[skippedIdx - 1]) &&
      /[A-Z]/.test(typo[skippedIdx])
    ) {
      return false;
    }
    return true;
  }

  // Typo is missing 1 character compared to candidate
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < typo.length && j < candidate.length) {
    if (typo[i] === candidate[j]) {
      i++;
      j++;
    } else if (!skipped) {
      skipped = true;
      j++;
    } else {
      return false;
    }
  }
  return true;
}

export function resolveMisspelledCommand(rawCmd: string): {
  replacement: string;
  tier: "permutation" | "repeated-char" | "single-edit";
} | null {
  const cmd = rawCmd.replace(/^\\/, "");
  if (cmd.length < 3) return null;

  const dict = getKatexCommandDictionary();
  if (dict.knownCommands.has(cmd) || UNPREFIXED_OPERATOR_NAMES.has(cmd)) {
    return null;
  }
  // Skip missing-space concatenations where an uppercase variable follows a known lowercase command (e.g. `\leqO`, `\langleR`)
  if (/^[a-z]+[A-Z]$/.test(cmd) && dict.knownCommands.has(cmd.slice(0, -1))) {
    return null;
  }
  if (!isUndefinedControlSequence(cmd)) {
    return null;
  }

  // Tier 1: Exact letter permutation (allowed at length >= 3)
  const sig = cmd.split("").sort().join("");
  const anagrams = dict.anagramIndex.get(sig) ?? [];
  if (anagrams.length === 1) {
    return { replacement: anagrams[0], tier: "permutation" };
  }
  if (anagrams.length > 1) {
    return null;
  }

  // Tiers 2 & 3 require minimum command length of 4
  if (cmd.length < 4) return null;

  const dist1Matches = dict.spellTargets.filter((cand) =>
    isSingleCharEdit(cmd, cand),
  );

  // Tier 2: Multiple/single repeated identical characters added (e.g. `\partiall`, `\aaalpha`, `\boldssymbol`)
  const repeatCandidates = (
    dict.collapsedIndex.get(collapseCharRuns(cmd)) ?? []
  ).filter((cand) => isRepeatedCharExpansion(cmd, cand));

  if (repeatCandidates.length === 1) {
    const target = repeatCandidates[0];
    const conflictingDist1 = dist1Matches.filter((m) => m !== target);
    if (conflictingDist1.length === 0) {
      return { replacement: target, tier: "repeated-char" };
    }
    return null;
  }
  if (repeatCandidates.length > 1) {
    return null;
  }

  // Tier 3: Unambiguous single-character change, addition, or omission
  if (dist1Matches.length === 1) {
    return { replacement: dist1Matches[0], tier: "single-edit" };
  }

  return null;
}

function fixCommandMisspellings(expr: string): {
  text: string;
  changed: boolean;
  replacements: Array<{ from: string; to: string }>;
} {
  let out = "";
  let i = 0;
  let changed = false;
  const replacements: Array<{ from: string; to: string }> = [];

  while (i < expr.length) {
    if (expr[i] === "%") {
      const nl = expr.indexOf("\n", i);
      const end = nl === -1 ? expr.length : nl + 1;
      out += expr.slice(i, end);
      i = end;
      continue;
    }

    if (expr[i] === "\\") {
      if (expr.startsWith("\\\\", i)) {
        out += "\\\\";
        i += 2;
        continue;
      }

      const rest = expr.slice(i);
      const cmdMatch = rest.match(/^\\([a-zA-Z]+)/);
      if (cmdMatch) {
        const cmdName = cmdMatch[1];

        if (IDENTIFIER_ONLY_COMMANDS.has(cmdName)) {
          out += cmdMatch[0];
          let j = i + cmdMatch[0].length;
          if (expr[j] === "*") {
            out += "*";
            j++;
          }
          while (j < expr.length && (expr[j] === " " || expr[j] === "\t")) {
            out += expr[j];
            j++;
          }
          if (expr[j] === "{") {
            const braceEnd = readBalancedBraces(expr, j);
            if (braceEnd !== -1) {
              out += expr.slice(j, braceEnd);
              i = braceEnd;
              continue;
            }
          }
          i = j;
          continue;
        }

        const resolved = resolveMisspelledCommand(cmdName);
        if (resolved) {
          out += `\\${resolved.replacement}`;
          replacements.push({
            from: `\\${cmdName}`,
            to: `\\${resolved.replacement}`,
          });
          changed = true;
          i += cmdMatch[0].length;
          continue;
        }

        out += cmdMatch[0];
        i += cmdMatch[0].length;
        continue;
      }

      out += expr.slice(i, i + 2);
      i += 2;
      continue;
    }

    out += expr[i];
    i++;
  }

  return { text: out, changed, replacements };
}

function trimEdgeBlankLines(text: string): string {
  return text.replace(/^(?:[ \t]*\r?\n)+/, "").replace(/(?:\r?\n[ \t]*)+$/, "");
}

const LEFT_TO_RIGHT_DELIM: Record<string, string> = {
  "(": ")",
  "[": "]",
  "\\{": "\\}",
  "\\lvert": "\\rvert",
  "\\lVert": "\\rVert",
  "\\langle": "\\rangle",
  "\\lfloor": "\\rfloor",
  "\\lceil": "\\rceil",
  "\\lgroup": "\\rgroup",
  "\\lmoustache": "\\rmoustache",
  "|": "|",
  "\\|": "\\|",
  ".": ".",
};

const RIGHT_TO_LEFT_DELIM: Record<string, string> = {
  ")": "(",
  "]": "[",
  "\\}": "\\{",
  "\\rvert": "\\lvert",
  "\\rVert": "\\lVert",
  "\\rangle": "\\langle",
  "\\rfloor": "\\lfloor",
  "\\rceil": "\\lceil",
  "\\rgroup": "\\lgroup",
  "\\rmoustache": "\\lmoustache",
  "|": "|",
  "\\|": "\\|",
  ".": ".",
};

const SYMMETRIC_DELIMS = new Set(["|", "\\|"]);

const BARE_OPEN_DELIMS = new Set([
  "(",
  "[",
  "\\{",
  "\\lvert",
  "\\lVert",
  "\\langle",
  "\\lfloor",
  "\\lceil",
  "\\lgroup",
  "\\lmoustache",
]);

const BARE_CLOSE_DELIMS = new Set([
  ")",
  "]",
  "\\}",
  "\\rvert",
  "\\rVert",
  "\\rangle",
  "\\rfloor",
  "\\rceil",
  "\\rgroup",
  "\\rmoustache",
]);

const BALANCED_MULTILINE_ENVIRONMENTS = new Set([
  "align",
  "align*",
  "aligned",
  "alignedat",
  "alignat",
  "alignat*",
  "flalign",
  "flalign*",
  "gather",
  "gather*",
  "gathered",
  "multline",
  "multline*",
  "split",
  "eqnarray",
  "eqnarray*",
]);

const TEXT_OR_LABEL_COMMANDS = new Set([
  "text",
  "textrm",
  "textbf",
  "textit",
  "texttt",
  "textsf",
  "textnormal",
  "mbox",
  "hbox",
  "label",
  "ref",
  "eqref",
  "tag",
  "operatorname",
]);

const RELATION_COMMANDS = new Set([
  "le",
  "leq",
  "ge",
  "geq",
  "neq",
  "ne",
  "equiv",
  "approx",
  "sim",
  "simeq",
  "cong",
  "to",
  "rightarrow",
  "leftarrow",
  "leftrightarrow",
  "mapsto",
  "implies",
  "impliedby",
  "iff",
  "in",
  "notin",
  "subset",
  "subseteq",
  "supset",
  "supseteq",
  "propto",
  "doteq",
  "coloneqq",
  "eqqcolon",
]);

const EXTRA_CMD_DELIMS = new Set([
  "lvert",
  "rvert",
  "lVert",
  "rVert",
  "langle",
  "rangle",
  "lfloor",
  "rfloor",
  "lceil",
  "rceil",
  "lgroup",
  "rgroup",
  "lmoustache",
  "rmoustache",
  "backslash",
  "uparrow",
  "downarrow",
  "updownarrow",
  "Uparrow",
  "Downarrow",
  "Updownarrow",
]);

type DelimTokenKind =
  "left" | "right" | "bare-open" | "bare-close" | "bare-sym";

interface DelimToken {
  scopeId: number;
  rowIndex: number;
  kind: DelimTokenKind;
  delim: string;
  start: number;
  delimStart: number;
  end: number;
}

interface ScopeBreak {
  rowIndex: number;
  start: number;
  end: number;
}

interface ScopeSeparator {
  rowIndex: number;
  kind: "relation" | "operator";
  start: number;
  end: number;
}

interface ScopeInfo {
  id: number;
  parentId: number | null;
  kind: "root" | "brace" | "env";
  envName?: string;
  isMultilineEnv: boolean;
  innerStart: number;
  innerEnd: number;
  rowCount: number;
  breaks: ScopeBreak[];
  ampersands: Array<{ rowIndex: number; offset: number }>;
  separators: ScopeSeparator[];
  tags: Array<{ rowIndex: number; start: number; end: number }>;
}

interface PlannedEdit {
  offset: number;
  text: string;
  seq: number;
  rule: "missing-left-right" | "balance-enclosure";
}

function readDelimiterSymbolAt(
  text: string,
  pos: number,
  allowSpecialLeftRightDelims: boolean,
): { delim: string; start: number; end: number } | null {
  if (pos >= text.length) return null;
  const ch = text[pos];
  if (ch === "(" || ch === ")" || ch === "[" || ch === "]" || ch === "|") {
    return { delim: ch, start: pos, end: pos + 1 };
  }
  if (
    allowSpecialLeftRightDelims &&
    (ch === "." || ch === "/" || ch === "<" || ch === ">")
  ) {
    return { delim: ch, start: pos, end: pos + 1 };
  }
  if (ch === "\\") {
    const next = text[pos + 1];
    if (next === "{" || next === "}" || next === "|") {
      return { delim: `\\${next}`, start: pos, end: pos + 2 };
    }
    const rest = text.slice(pos + 1);
    const cmdMatch = rest.match(/^[a-zA-Z]+/);
    if (cmdMatch && EXTRA_CMD_DELIMS.has(cmdMatch[0])) {
      if (
        allowSpecialLeftRightDelims ||
        BARE_OPEN_DELIMS.has(`\\${cmdMatch[0]}`) ||
        BARE_CLOSE_DELIMS.has(`\\${cmdMatch[0]}`)
      ) {
        return {
          delim: `\\${cmdMatch[0]}`,
          start: pos,
          end: pos + 1 + cmdMatch[0].length,
        };
      }
    }
  }
  return null;
}

function tokenizeDelimitersAndScopes(expr: string): {
  scopes: ScopeInfo[];
  tokens: DelimToken[];
} {
  const scopes: ScopeInfo[] = [
    {
      id: 0,
      parentId: null,
      kind: "root",
      isMultilineEnv: false,
      innerStart: 0,
      innerEnd: expr.length,
      rowCount: 1,
      breaks: [],
      ampersands: [],
      separators: [],
      tags: [],
    },
  ];
  const tokens: DelimToken[] = [];

  interface ActiveScope {
    id: number;
    rowIndex: number;
    kind: "root" | "brace" | "env";
    envName?: string;
  }

  const stack: ActiveScope[] = [{ id: 0, rowIndex: 0, kind: "root" }];
  let i = 0;

  while (i < expr.length) {
    const currentScope = stack[stack.length - 1];
    const scopeInfo = scopes[currentScope.id];

    if (expr[i] === "%") {
      const nl = expr.indexOf("\n", i);
      i = nl === -1 ? expr.length : nl + 1;
      continue;
    }

    if (expr[i] === "{") {
      const newId = scopes.length;
      scopes.push({
        id: newId,
        parentId: currentScope.id,
        kind: "brace",
        isMultilineEnv: false,
        innerStart: i + 1,
        innerEnd: expr.length,
        rowCount: 1,
        breaks: [],
        ampersands: [],
        separators: [],
        tags: [],
      });
      stack.push({ id: newId, rowIndex: 0, kind: "brace" });
      i++;
      continue;
    }

    if (expr[i] === "}") {
      if (stack.length > 1 && currentScope.kind === "brace") {
        scopeInfo.innerEnd = i;
        scopeInfo.rowCount = currentScope.rowIndex + 1;
        stack.pop();
      }
      i++;
      continue;
    }

    if (expr[i] === "&") {
      scopeInfo.ampersands.push({ rowIndex: currentScope.rowIndex, offset: i });
      i++;
      continue;
    }

    if (expr[i] === "\\") {
      const rest = expr.slice(i);

      // Linebreak `\\` (unless followed by letter like `\\tilde` typo)
      if (rest.startsWith("\\\\")) {
        const after = expr[i + 2];
        if (!after || !/[a-zA-Z]/.test(after)) {
          scopeInfo.breaks.push({
            rowIndex: currentScope.rowIndex,
            start: i,
            end: i + 2,
          });
          currentScope.rowIndex++;
          scopeInfo.rowCount = currentScope.rowIndex + 1;
          i += 2;
          continue;
        }
      }

      const beginMatch = rest.match(/^\\begin\{([a-zA-Z0-9*]+)\}/);
      if (beginMatch) {
        const envName = beginMatch[1];
        const newId = scopes.length;
        const innerStart = i + beginMatch[0].length;
        scopes.push({
          id: newId,
          parentId: currentScope.id,
          kind: "env",
          envName,
          isMultilineEnv: BALANCED_MULTILINE_ENVIRONMENTS.has(envName),
          innerStart,
          innerEnd: expr.length,
          rowCount: 1,
          breaks: [],
          ampersands: [],
          separators: [],
          tags: [],
        });
        stack.push({ id: newId, rowIndex: 0, kind: "env", envName });
        i = innerStart;
        continue;
      }

      const endMatch = rest.match(/^\\end\{([a-zA-Z0-9*]+)\}/);
      if (endMatch) {
        const envName = endMatch[1];
        let matchIdx = -1;
        for (let s = stack.length - 1; s >= 1; s--) {
          if (stack[s].kind === "env" && stack[s].envName === envName) {
            matchIdx = s;
            break;
          }
        }
        if (matchIdx !== -1) {
          while (stack.length - 1 >= matchIdx) {
            const popped = stack.pop()!;
            scopes[popped.id].innerEnd = i;
            scopes[popped.id].rowCount = popped.rowIndex + 1;
          }
        }
        i += endMatch[0].length;
        continue;
      }

      const nlCmd = rest.match(/^\\newline(?![a-zA-Z])/);
      if (nlCmd) {
        scopeInfo.breaks.push({
          rowIndex: currentScope.rowIndex,
          start: i,
          end: i + nlCmd[0].length,
        });
        currentScope.rowIndex++;
        scopeInfo.rowCount = currentScope.rowIndex + 1;
        i += nlCmd[0].length;
        continue;
      }

      // `\left` and `\right`
      const lrMatch = rest.match(/^\\(left|right)(?![a-zA-Z])/);
      if (lrMatch) {
        let j = i + lrMatch[0].length;
        while (j < expr.length && (expr[j] === " " || expr[j] === "\t")) {
          j++;
        }
        const sym = readDelimiterSymbolAt(expr, j, true);
        if (sym) {
          tokens.push({
            scopeId: currentScope.id,
            rowIndex: currentScope.rowIndex,
            kind: lrMatch[1] as "left" | "right",
            delim: sym.delim,
            start: i,
            delimStart: sym.start,
            end: sym.end,
          });
          i = sym.end;
          continue;
        }
        i = j;
        continue;
      }

      // Sizing prefixes (`\big`, `\Big`, `\bigg`, `\Bigg` + optional `l|r|m`)
      const bigMatch = rest.match(/^\\(?:[Bb]ig{1,2}[lrm]?)(?![a-zA-Z])/);
      if (bigMatch) {
        let j = i + bigMatch[0].length;
        while (j < expr.length && (expr[j] === " " || expr[j] === "\t")) {
          j++;
        }
        const sym = readDelimiterSymbolAt(expr, j, true);
        i = sym ? sym.end : i + bigMatch[0].length;
        continue;
      }

      // Skip text/label/tag/operatorname brace contents so prose parentheses never look like math delimiters
      const cmdMatch = rest.match(/^\\([a-zA-Z]+)/);
      if (cmdMatch) {
        const cmdName = cmdMatch[1];
        if (TEXT_OR_LABEL_COMMANDS.has(cmdName)) {
          let j = i + cmdMatch[0].length;
          if (expr[j] === "*") j++;
          while (j < expr.length && (expr[j] === " " || expr[j] === "\t")) {
            j++;
          }
          if (expr[j] === "{") {
            const braceEnd = readBalancedBraces(expr, j);
            if (braceEnd !== -1) {
              if (cmdName === "tag") {
                scopeInfo.tags.push({
                  rowIndex: currentScope.rowIndex,
                  start: i,
                  end: braceEnd,
                });
              }
              i = braceEnd;
              continue;
            }
          }
        }

        if (RELATION_COMMANDS.has(cmdName)) {
          scopeInfo.separators.push({
            rowIndex: currentScope.rowIndex,
            kind: "relation",
            start: i,
            end: i + cmdMatch[0].length,
          });
          i += cmdMatch[0].length;
          continue;
        }

        if (cmdName === "pm" || cmdName === "mp") {
          scopeInfo.separators.push({
            rowIndex: currentScope.rowIndex,
            kind: "operator",
            start: i,
            end: i + cmdMatch[0].length,
          });
          i += cmdMatch[0].length;
          continue;
        }

        const cmdDelim = readDelimiterSymbolAt(expr, i, false);
        if (cmdDelim) {
          tokens.push({
            scopeId: currentScope.id,
            rowIndex: currentScope.rowIndex,
            kind: SYMMETRIC_DELIMS.has(cmdDelim.delim)
              ? "bare-sym"
              : BARE_OPEN_DELIMS.has(cmdDelim.delim)
                ? "bare-open"
                : "bare-close",
            delim: cmdDelim.delim,
            start: cmdDelim.start,
            delimStart: cmdDelim.start,
            end: cmdDelim.end,
          });
          i = cmdDelim.end;
          continue;
        }

        i += cmdMatch[0].length;
        continue;
      }

      // Single-char backslash escape (`\{`, `\}`, `\|`, `\,`, etc.)
      const escDelim = readDelimiterSymbolAt(expr, i, false);
      if (escDelim) {
        tokens.push({
          scopeId: currentScope.id,
          rowIndex: currentScope.rowIndex,
          kind: SYMMETRIC_DELIMS.has(escDelim.delim)
            ? "bare-sym"
            : BARE_OPEN_DELIMS.has(escDelim.delim)
              ? "bare-open"
              : "bare-close",
          delim: escDelim.delim,
          start: escDelim.start,
          delimStart: escDelim.start,
          end: escDelim.end,
        });
        i = escDelim.end;
        continue;
      }

      i += 2;
      continue;
    }

    // Bare single-char delimiters: `( ) [ ] |`
    const bareSym = readDelimiterSymbolAt(expr, i, false);
    if (bareSym) {
      tokens.push({
        scopeId: currentScope.id,
        rowIndex: currentScope.rowIndex,
        kind: SYMMETRIC_DELIMS.has(bareSym.delim)
          ? "bare-sym"
          : BARE_OPEN_DELIMS.has(bareSym.delim)
            ? "bare-open"
            : "bare-close",
        delim: bareSym.delim,
        start: bareSym.start,
        delimStart: bareSym.start,
        end: bareSym.end,
      });
      i = bareSym.end;
      continue;
    }

    // Relations and binary operators at current scope
    if (
      (expr[i] === ":" && expr[i + 1] === "=") ||
      (expr[i] === "=" && expr[i + 1] === ":")
    ) {
      scopeInfo.separators.push({
        rowIndex: currentScope.rowIndex,
        kind: "relation",
        start: i,
        end: i + 2,
      });
      i += 2;
      continue;
    }

    if (expr[i] === "=" || expr[i] === "<" || expr[i] === ">") {
      scopeInfo.separators.push({
        rowIndex: currentScope.rowIndex,
        kind: "relation",
        start: i,
        end: i + 1,
      });
      i++;
      continue;
    }

    if (expr[i] === "+" || expr[i] === "-" || expr[i] === ",") {
      scopeInfo.separators.push({
        rowIndex: currentScope.rowIndex,
        kind: "operator",
        start: i,
        end: i + 1,
      });
      i++;
      continue;
    }

    i++;
  }

  // Finalize any unclosed scopes (root scope or malformed missing `\end`)
  while (stack.length > 0) {
    const active = stack.pop()!;
    scopes[active.id].innerEnd = expr.length;
    scopes[active.id].rowCount = active.rowIndex + 1;
  }

  return { scopes, tokens };
}

function getRowBounds(
  scope: ScopeInfo,
  rowIndex: number,
): { start: number; end: number } {
  let start = scope.innerStart;
  let end = scope.innerEnd;
  for (const brk of scope.breaks) {
    if (brk.rowIndex === rowIndex - 1) {
      start = brk.end;
    } else if (brk.rowIndex === rowIndex) {
      end = brk.start;
    }
  }
  return { start, end };
}

function getMirrorRightDelim(leftDelim: string): string {
  return LEFT_TO_RIGHT_DELIM[leftDelim] ?? ".";
}

function getMirrorLeftDelim(rightDelim: string): string {
  return RIGHT_TO_LEFT_DELIM[rightDelim] ?? ".";
}

function isMatchingLeftRight(leftDelim: string, rightDelim: string): boolean {
  return LEFT_TO_RIGHT_DELIM[leftDelim] === rightDelim;
}

function findNextContentStart(
  text: string,
  from: number,
  limit: number,
): number {
  let pos = from;
  while (pos < limit) {
    if (text[pos] === "%") {
      const nl = text.indexOf("\n", pos);
      pos = nl === -1 ? limit : Math.min(limit, nl + 1);
      continue;
    }
    if (
      text[pos] === " " ||
      text[pos] === "\t" ||
      text[pos] === "\r" ||
      text[pos] === "\n"
    ) {
      pos++;
      continue;
    }
    break;
  }
  return pos;
}

function trimTrailingWhitespaceAndComments(
  text: string,
  from: number,
  to: number,
): number {
  let pos = to;
  while (pos > from) {
    const ch = text[pos - 1];
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      pos--;
      continue;
    }
    break;
  }
  return pos;
}

function hasNonWhitespace(text: string, from: number, to: number): boolean {
  for (let i = from; i < to; i++) {
    const ch = text[i];
    if (ch !== " " && ch !== "\t" && ch !== "\r" && ch !== "\n") {
      return true;
    }
  }
  return false;
}

function applyPlannedEdits(expr: string, edits: PlannedEdit[]): string {
  if (edits.length === 0) return expr;
  const sorted = [...edits].sort((a, b) => {
    if (b.offset !== a.offset) return b.offset - a.offset;
    return b.seq - a.seq;
  });
  let out = expr;
  for (const edit of sorted) {
    out = out.slice(0, edit.offset) + edit.text + out.slice(edit.offset);
  }
  return out;
}

function fixMismatchedEnclosures(expr: string): {
  text: string;
  changed: boolean;
  addedMissingLeftRight: boolean;
  balancedEnclosures: boolean;
} {
  const { scopes, tokens } = tokenizeDelimitersAndScopes(expr);
  const edits: PlannedEdit[] = [];
  let seqCounter = 0;

  const pushEdit = (
    offset: number,
    text: string,
    rule: "missing-left-right" | "balance-enclosure",
  ) => {
    edits.push({ offset, text, seq: seqCounter++, rule });
  };

  for (const scope of scopes) {
    const rowTokensMap = new Map<number, DelimToken[]>();
    for (const tok of tokens) {
      if (tok.scopeId !== scope.id) continue;
      let list = rowTokensMap.get(tok.rowIndex);
      if (!list) {
        list = [];
        rowTokensMap.set(tok.rowIndex, list);
      }
      list.push(tok);
    }

    const rowUnclosedLefts = new Map<number, DelimToken[]>();
    const rowUnmatchedRights = new Map<number, DelimToken[]>();
    const pairedRangesPerRow = new Map<
      number,
      Array<{ start: number; end: number }>
    >();

    // Stage 1: Within each (scopeId, rowIndex), match bare/command enclosures
    for (let r = 0; r < scope.rowCount; r++) {
      const rowToks = rowTokensMap.get(r) ?? [];
      if (rowToks.length === 0) {
        rowUnclosedLefts.set(r, []);
        rowUnmatchedRights.set(r, []);
        pairedRangesPerRow.set(r, []);
        continue;
      }

      const stack: DelimToken[] = [];
      const unmatchedRights: DelimToken[] = [];
      const bareSyms: DelimToken[] = [];
      const pairedRanges: Array<{ start: number; end: number }> = [];
      const matchedBareSymStarts = new Set<number>();

      for (let idx = 0; idx < rowToks.length; idx++) {
        const tok = rowToks[idx];

        if (tok.kind === "bare-sym") {
          bareSyms.push(tok);
          continue;
        }

        if (tok.kind === "left" || tok.kind === "bare-open") {
          stack.push(tok);
          continue;
        }

        if (tok.kind === "bare-close") {
          const neededLeft = RIGHT_TO_LEFT_DELIM[tok.delim];
          if (!neededLeft) continue;

          // Search top-down for matching bare-open first, or matching `left`
          let matchPos = -1;
          for (let s = stack.length - 1; s >= 0; s--) {
            const candidate = stack[s];
            if (candidate.delim === neededLeft) {
              // Avoid stealing a `left` if a later `\right` in the same row pairs with it cleanly
              if (candidate.kind === "left") {
                const laterExactRight = rowToks
                  .slice(idx + 1)
                  .some(
                    (later) =>
                      later.kind === "right" &&
                      isMatchingLeftRight(candidate.delim, later.delim),
                  );
                const laterBareOpenSame = rowToks
                  .slice(idx + 1)
                  .some(
                    (later) =>
                      later.kind === "bare-open" &&
                      later.delim === candidate.delim,
                  );
                if (laterExactRight && !laterBareOpenSame) {
                  continue;
                }
              }
              matchPos = s;
              break;
            }
          }

          if (matchPos !== -1) {
            const opened = stack[matchPos];
            stack.splice(matchPos, 1);
            pairedRanges.push({ start: opened.start, end: tok.end });
            if (opened.kind === "left") {
              pushEdit(tok.delimStart, "\\right", "missing-left-right");
            }
          }
          continue;
        }

        // tok.kind === "right"
        // 1. Check if a bare-open matching this `\right` sits above all `left` tokens on stack
        const neededLeft = RIGHT_TO_LEFT_DELIM[tok.delim];
        let lastLeftPos = -1;
        for (let s = stack.length - 1; s >= 0; s--) {
          if (stack[s].kind === "left") {
            lastLeftPos = s;
            break;
          }
        }

        let matchedBarePos = -1;
        if (neededLeft && !SYMMETRIC_DELIMS.has(neededLeft)) {
          for (let s = stack.length - 1; s > lastLeftPos; s--) {
            if (
              stack[s].kind === "bare-open" &&
              stack[s].delim === neededLeft
            ) {
              matchedBarePos = s;
              break;
            }
          }
        }

        if (matchedBarePos !== -1) {
          const opened = stack[matchedBarePos];
          stack.splice(matchedBarePos, 1);
          pairedRanges.push({ start: opened.start, end: tok.end });
          pushEdit(opened.delimStart, "\\left", "missing-left-right");
          continue;
        }

        // 2. Pair with top-most `left` on stack, unless it mismatches and a matching `\right` follows ahead
        if (lastLeftPos !== -1) {
          const topLeft = stack[lastLeftPos];
          const isExactOrDot =
            topLeft.delim === "." ||
            tok.delim === "." ||
            isMatchingLeftRight(topLeft.delim, tok.delim);

          if (!isExactOrDot) {
            const laterExactRightExists = rowToks
              .slice(idx + 1)
              .some(
                (later) =>
                  later.kind === "right" &&
                  isMatchingLeftRight(topLeft.delim, later.delim),
              );
            if (laterExactRightExists) {
              // This `\right<d>` is stray inside an outer `\left...\right` pair
              unmatchedRights.push(tok);
              continue;
            }
          }

          // Valid `\left ... \right` pair (including half-open like `\left[0,1\right)`)
          stack.splice(lastLeftPos, 1);
          pairedRanges.push({ start: topLeft.start, end: tok.end });
          continue;
        }

        // 3. No `left` on stack: check if ANY bare-open matches deeper on stack
        if (neededLeft && !SYMMETRIC_DELIMS.has(neededLeft)) {
          let deeperBarePos = -1;
          for (let s = stack.length - 1; s >= 0; s--) {
            if (
              stack[s].kind === "bare-open" &&
              stack[s].delim === neededLeft
            ) {
              deeperBarePos = s;
              break;
            }
          }
          if (deeperBarePos !== -1) {
            const opened = stack[deeperBarePos];
            stack.splice(deeperBarePos, 1);
            pairedRanges.push({ start: opened.start, end: tok.end });
            pushEdit(opened.delimStart, "\\left", "missing-left-right");
            continue;
          }
        }

        unmatchedRights.push(tok);
      }

      let unclosedLefts = stack.filter((t) => t.kind === "left");

      // Symmetric `|` and `\|` bare partner matching when parity is odd in remaining span
      if (
        bareSyms.length > 0 &&
        (unclosedLefts.length > 0 || unmatchedRights.length > 0)
      ) {
        const { start: rowStart, end: rowEnd } = getRowBounds(scope, r);

        const nextUnclosedLefts: DelimToken[] = [];
        for (const leftTok of unclosedLefts) {
          if (!SYMMETRIC_DELIMS.has(leftTok.delim)) {
            nextUnclosedLefts.push(leftTok);
            continue;
          }
          // Find forward boundary before next left/right token or `&`
          let fwdEnd = rowEnd;
          for (const amp of scope.ampersands) {
            if (
              amp.rowIndex === r &&
              amp.offset > leftTok.end &&
              amp.offset < fwdEnd
            ) {
              fwdEnd = amp.offset;
            }
          }
          for (const t of rowToks) {
            if (
              (t.kind === "left" || t.kind === "right") &&
              t.start > leftTok.end &&
              t.start < fwdEnd
            ) {
              fwdEnd = t.start;
            }
          }
          const candidates = bareSyms.filter(
            (b) =>
              b.delim === leftTok.delim &&
              !matchedBareSymStarts.has(b.start) &&
              b.start > leftTok.end &&
              b.end <= fwdEnd,
          );
          if (candidates.length % 2 === 1) {
            const target = candidates[candidates.length - 1];
            matchedBareSymStarts.add(target.start);
            pairedRanges.push({ start: leftTok.start, end: target.end });
            pushEdit(target.delimStart, "\\right", "missing-left-right");
          } else {
            nextUnclosedLefts.push(leftTok);
          }
        }
        unclosedLefts = nextUnclosedLefts;

        const nextUnmatchedRights: DelimToken[] = [];
        for (const rightTok of unmatchedRights) {
          if (!SYMMETRIC_DELIMS.has(rightTok.delim)) {
            nextUnmatchedRights.push(rightTok);
            continue;
          }
          let bwdStart = rowStart;
          for (const amp of scope.ampersands) {
            if (
              amp.rowIndex === r &&
              amp.offset < rightTok.start &&
              amp.offset + 1 > bwdStart
            ) {
              bwdStart = amp.offset + 1;
            }
          }
          for (const t of rowToks) {
            if (
              (t.kind === "left" || t.kind === "right") &&
              t.end <= rightTok.start &&
              t.end > bwdStart
            ) {
              bwdStart = t.end;
            }
          }
          const candidates = bareSyms.filter(
            (b) =>
              b.delim === rightTok.delim &&
              !matchedBareSymStarts.has(b.start) &&
              b.start >= bwdStart &&
              b.end <= rightTok.start,
          );
          if (candidates.length % 2 === 1) {
            const target = candidates[0];
            matchedBareSymStarts.add(target.start);
            pairedRanges.push({ start: target.start, end: rightTok.end });
            pushEdit(target.delimStart, "\\left", "missing-left-right");
          } else {
            nextUnmatchedRights.push(rightTok);
          }
        }
        rowUnmatchedRights.set(r, nextUnmatchedRights);
      } else {
        rowUnmatchedRights.set(r, unmatchedRights);
      }

      rowUnclosedLefts.set(r, unclosedLefts);
      pairedRangesPerRow.set(r, pairedRanges);
    }

    // Stage 2: Multi-row alignment balancing across `\\`
    if (scope.isMultilineEnv && scope.breaks.length > 0) {
      let carriedCount = 0;

      for (let r = 0; r < scope.rowCount; r++) {
        const unclosed = rowUnclosedLefts.get(r) ?? [];
        const unmatched = rowUnmatchedRights.get(r) ?? [];

        // Can carried `\left` from prior rows satisfy unmatched `\right` on this row?
        let balancedFromCarry = 0;
        if (carriedCount > 0 && unmatched.length > 0) {
          balancedFromCarry = Math.min(carriedCount, unmatched.length);
          const { start: rowStart, end: rowEnd } = getRowBounds(scope, r);
          const firstMatchedRight = unmatched[0];

          // Insert `\left.` after any `&` in this row preceding firstMatchedRight, else at row content start
          let insertAfter = rowStart;
          for (const amp of scope.ampersands) {
            if (amp.rowIndex === r && amp.offset < firstMatchedRight.start) {
              insertAfter = Math.max(insertAfter, amp.offset + 1);
            }
          }
          const insertPos = findNextContentStart(expr, insertAfter, rowEnd);
          for (let k = 0; k < balancedFromCarry; k++) {
            pushEdit(insertPos, "\\left.", "balance-enclosure");
          }
          unmatched.splice(0, balancedFromCarry);
          carriedCount -= balancedFromCarry;
        }

        // Check how many remaining unmatchedRights exist in future rows (> r)
        let futureUnmatchedCount = 0;
        for (let fr = r + 1; fr < scope.rowCount; fr++) {
          futureUnmatchedCount += (rowUnmatchedRights.get(fr) ?? []).length;
        }

        // If this row continues to a next row (has a break ending row r)
        const rowBreak = scope.breaks.find((b) => b.rowIndex === r);
        if (rowBreak) {
          const totalOpenToCarry = Math.min(
            carriedCount + unclosed.length,
            futureUnmatchedCount,
          );

          if (totalOpenToCarry > carriedCount && unclosed.length > 0) {
            const newlyCarried = Math.min(
              unclosed.length,
              totalOpenToCarry - carriedCount,
            );

            // If carried over intermediate row without closing yet, this row also needed `\left.` if carriedCount > 0
            // Wait: carriedCount > 0 implies prior rows already added `\right.` at their break; add `\left.` on intermediate row
            if (carriedCount > 0) {
              const { start: rowStart, end: rowEnd } = getRowBounds(scope, r);
              let insertAfter = rowStart;
              for (const amp of scope.ampersands) {
                if (amp.rowIndex === r && amp.offset < rowBreak.start) {
                  insertAfter = Math.max(insertAfter, amp.offset + 1);
                }
              }
              const insertPos = findNextContentStart(expr, insertAfter, rowEnd);
              for (let k = 0; k < carriedCount; k++) {
                pushEdit(insertPos, "\\left.", "balance-enclosure");
              }
            }

            const breakInsertPos = trimTrailingWhitespaceAndComments(
              expr,
              getRowBounds(scope, r).start,
              rowBreak.start,
            );
            for (let k = 0; k < totalOpenToCarry; k++) {
              pushEdit(breakInsertPos, "\\right.", "balance-enclosure");
            }

            unclosed.splice(unclosed.length - newlyCarried, newlyCarried);
            carriedCount = totalOpenToCarry;
          } else if (carriedCount > 0) {
            // Intermediate pass-through row carrying already-opened `\left` to a later row
            const { start: rowStart, end: rowEnd } = getRowBounds(scope, r);
            let insertAfter = rowStart;
            for (const amp of scope.ampersands) {
              if (amp.rowIndex === r && amp.offset < rowBreak.start) {
                insertAfter = Math.max(insertAfter, amp.offset + 1);
              }
            }
            const insertPos = findNextContentStart(expr, insertAfter, rowEnd);
            for (let k = 0; k < carriedCount; k++) {
              pushEdit(insertPos, "\\left.", "balance-enclosure");
            }
            const breakInsertPos = trimTrailingWhitespaceAndComments(
              expr,
              rowStart,
              rowBreak.start,
            );
            for (let k = 0; k < carriedCount; k++) {
              pushEdit(breakInsertPos, "\\right.", "balance-enclosure");
            }
          }
        }
      }
    }

    // Stage 3: Remaining stray `\left` or `\right` in each (scopeId, rowIndex)
    for (let r = 0; r < scope.rowCount; r++) {
      const unclosed = rowUnclosedLefts.get(r) ?? [];
      const unmatched = rowUnmatchedRights.get(r) ?? [];
      if (unclosed.length === 0 && unmatched.length === 0) continue;

      const { start: rowStart, end: rowEnd } = getRowBounds(scope, r);
      const rowBreak = scope.breaks.find((b) => b.rowIndex === r);
      const pairedRanges = pairedRangesPerRow.get(r) ?? [];

      // Close remaining stray `\left`s in LIFO order
      for (let u = unclosed.length - 1; u >= 0; u--) {
        const leftTok = unclosed[u];

        // Column upper bound: next `&` or next paired range start or rowEnd (excluding trailing `\tag{...}`)
        let colEnd = rowEnd;
        for (const amp of scope.ampersands) {
          if (
            amp.rowIndex === r &&
            amp.offset > leftTok.end &&
            amp.offset < colEnd
          ) {
            colEnd = amp.offset;
          }
        }
        for (const tag of scope.tags) {
          if (
            tag.rowIndex === r &&
            tag.start > leftTok.end &&
            tag.start < colEnd
          ) {
            colEnd = tag.start;
          }
        }

        // If a `\right.` / linebreak `\\` immediately terminates this row (e.g. `\left( ... \\`), close with `\right.`
        const hitsRowBreak = Boolean(rowBreak && colEnd === rowBreak.start);

        let insertOffset: number;
        let insertText: string;

        if (hitsRowBreak) {
          insertOffset = trimTrailingWhitespaceAndComments(
            expr,
            leftTok.end,
            colEnd,
          );
          insertText = "\\right.";
        } else {
          // Stop before any trailing top-level relation after `leftTok.end` within `colEnd`
          let effectiveEnd = colEnd;
          for (const sep of scope.separators) {
            if (
              sep.rowIndex === r &&
              sep.kind === "relation" &&
              sep.start > leftTok.end &&
              sep.start < effectiveEnd
            ) {
              effectiveEnd = sep.start;
              break;
            }
          }
          insertOffset = trimTrailingWhitespaceAndComments(
            expr,
            leftTok.end,
            effectiveEnd,
          );
          const mirrorRight = getMirrorRightDelim(leftTok.delim);
          insertText = `\\right${mirrorRight}`;
        }

        pushEdit(insertOffset, insertText, "balance-enclosure");
      }

      // Open remaining stray `\right`s in order
      for (let u = unmatched.length - 1; u >= 0; u--) {
        const rightTok = unmatched[u];
        let colStart = rowStart;

        for (const amp of scope.ampersands) {
          if (
            amp.rowIndex === r &&
            amp.offset + 1 > colStart &&
            amp.offset < rightTok.start
          ) {
            colStart = amp.offset + 1;
          }
        }

        // Respect enclosing `\left...\right` or earlier balanced pairs whose start < rightTok.start < end
        for (const pr of pairedRanges) {
          if (pr.start < rightTok.start && rightTok.end <= pr.end) {
            // Find the actual prefix length of opening token inside `pr`
            const openTok = (rowTokensMap.get(r) ?? []).find(
              (t) => t.start === pr.start,
            );
            if (openTok && openTok.end > colStart) {
              colStart = openTok.end;
            }
          } else if (pr.end <= rightTok.start && pr.end > colStart) {
            // Keep outside earlier closed pairs? Actually if `f(x) + b \right)`, `f(x)` is before `+`, so operator scan handles `+`;
            // only force past enclosing `\left` when inside!
          }
        }

        // Narrow insertion after last relation, else after last binary `+`/`-`/`,` within [colStart, rightTok.start]
        let narrowedStart = colStart;
        const relationsBefore = scope.separators.filter(
          (sep) =>
            sep.rowIndex === r &&
            sep.kind === "relation" &&
            sep.start >= narrowedStart &&
            sep.end <= rightTok.start,
        );
        if (relationsBefore.length > 0) {
          narrowedStart = relationsBefore[relationsBefore.length - 1].end;
        } else {
          const opsBefore = scope.separators.filter(
            (sep) =>
              sep.rowIndex === r &&
              sep.kind === "operator" &&
              sep.start >= narrowedStart &&
              sep.end <= rightTok.start &&
              hasNonWhitespace(expr, narrowedStart, sep.start),
          );
          if (opsBefore.length > 0) {
            narrowedStart = opsBefore[opsBefore.length - 1].end;
          }
        }

        const insertOffset = findNextContentStart(
          expr,
          narrowedStart,
          rightTok.start,
        );
        const mirrorLeft = getMirrorLeftDelim(rightTok.delim);
        pushEdit(insertOffset, `\\left${mirrorLeft}`, "balance-enclosure");
      }
    }
  }

  if (edits.length === 0) {
    return {
      text: expr,
      changed: false,
      addedMissingLeftRight: false,
      balancedEnclosures: false,
    };
  }

  const text = applyPlannedEdits(expr, edits);
  return {
    text,
    changed: text !== expr,
    addedMissingLeftRight: edits.some((e) => e.rule === "missing-left-right"),
    balancedEnclosures: edits.some((e) => e.rule === "balance-enclosure"),
  };
}

function buildCandidateFix(
  expr: string,
  displayMode: boolean,
): {
  candidate: string;
  rules: LatexFixRule[];
  description: string;
} | null {
  const rules = new Set<LatexFixRule>();
  const descriptions: string[] = [];
  let current = expr;

  // 1. Fix `\operatorname{\cmd}` where `\cmd` is an undefined control sequence
  const opFix = fixOperatorBackslashes(current);
  if (opFix.changed) {
    current = opFix.text;
    rules.add("operator-backslash");
    descriptions.push("Remove stray backslash inside \\operatorname{...}");
  }

  // 1b. Fix unambiguous misspellings of known KaTeX commands and site macros
  const spellFix = fixCommandMisspellings(current);
  if (spellFix.changed) {
    current = spellFix.text;
    rules.add("command-spelling");
    const summaryPairs = spellFix.replacements
      .map((r) => `${r.from} -> ${r.to}`)
      .join(", ");
    descriptions.push(`Fix misspelled command(s): ${summaryPairs}`);
  }

  // 2. Inspect outer environment wrapper (none, equation/equation*, or multiline)
  const outer = unwrapOuterEnvironment(current);
  const isMultilineOuter = Boolean(
    outer && MULTILINE_ENVIRONMENTS.has(outer.envName),
  );

  if (!isMultilineOuter) {
    const isSingleLineEnv = Boolean(
      outer && SINGLELINE_DISPLAY_ENVIRONMENTS.has(outer.envName),
    );
    const workingBody = outer ? outer.inner : current;
    const structure = scanTopLevelLatexStructure(workingBody);

    // Split workingBody at depth-0 breaks to classify logical equation rows (ignoring `\tag{...}`)
    const segments: Array<{ start: number; end: number; hasContent: boolean }> =
      [];
    let segCursor = 0;
    for (const brk of structure.breaks) {
      segments.push({
        start: segCursor,
        end: brk.start,
        hasContent: segmentHasEquationContent(
          workingBody,
          segCursor,
          brk.start,
          structure.tags,
        ),
      });
      segCursor = brk.end;
    }
    segments.push({
      start: segCursor,
      end: workingBody.length,
      hasContent: segmentHasEquationContent(
        workingBody,
        segCursor,
        workingBody.length,
        structure.tags,
      ),
    });

    const equationRowCount = segments.filter((s) => s.hasContent).length;

    // Find excess/trailing depth-0 breaks (those with no equation content after them, or all breaks when single row)
    const breaksToRemove: TopLevelBreak[] = [];
    if (structure.breaks.length > 0) {
      if (equationRowCount <= 1) {
        breaksToRemove.push(...structure.breaks);
      } else {
        for (let idx = 0; idx < structure.breaks.length; idx++) {
          const hasLaterContent = segments
            .slice(idx + 1)
            .some((s) => s.hasContent);
          const hasEarlierContent = segments
            .slice(0, idx + 1)
            .some((s) => s.hasContent);
          if (!hasLaterContent || !hasEarlierContent) {
            breaksToRemove.push(structure.breaks[idx]);
          }
        }
      }
    }

    let updatedBody = workingBody;
    if (breaksToRemove.length > 0) {
      updatedBody = removeRangesFromText(workingBody, breaksToRemove);
      rules.add("excess-newline");
      descriptions.push("Remove excess display-mode newline marker(s)");
    }

    const shouldWrapMultiline =
      displayMode && equationRowCount >= 2 && (!outer || isSingleLineEnv);

    if (shouldWrapMultiline) {
      const postStructure = scanTopLevelLatexStructure(updatedBody);
      const targetEnv =
        postStructure.ampersands.length > 0 ? "align*" : "gather*";
      const trimmedInner = trimEdgeBlankLines(updatedBody);
      const eol = expr.includes("\r\n") ? "\r\n" : "\n";

      if (outer && isSingleLineEnv) {
        current = `${outer.prefix}\\begin{${targetEnv}}${eol}${trimmedInner}${eol}\\end{${targetEnv}}${outer.suffix}`;
      } else {
        current = `${eol}\\begin{${targetEnv}}${eol}${trimmedInner}${eol}\\end{${targetEnv}}${eol}`;
      }

      rules.add(targetEnv === "align*" ? "wrap-align" : "wrap-gather");
      descriptions.push(
        `Enclose multiline display math in \\begin{${targetEnv}}...\\end{${targetEnv}}`,
      );
    } else {
      // Re-scan if body changed before removing stray top-level `&` in single-row math
      const bodyForAmp = updatedBody;
      const ampStructure =
        breaksToRemove.length > 0
          ? scanTopLevelLatexStructure(bodyForAmp)
          : structure;

      if (ampStructure.ampersands.length > 0 && (!outer || isSingleLineEnv)) {
        updatedBody = removeStrayAmpersandsFromText(
          bodyForAmp,
          ampStructure.ampersands,
        );
        rules.add("stray-ampersand");
        descriptions.push(
          "Remove stray alignment '&' outside alignment environment",
        );
      }

      if (outer && isSingleLineEnv) {
        current = `${outer.prefix}\\begin{${outer.envName}}${updatedBody}\\end{${outer.envName}}${outer.suffix}`;
      } else {
        current = updatedBody;
      }
    }
  }

  // 3. Balance mismatched `\left` / `\right` enclosures across scopes and multiline rows
  const encFix = fixMismatchedEnclosures(current);
  if (encFix.changed) {
    current = encFix.text;
    if (encFix.addedMissingLeftRight) {
      rules.add("missing-left-right");
      descriptions.push("Add missing \\left or \\right to matching enclosure");
    }
    if (encFix.balancedEnclosures) {
      rules.add("balance-enclosure");
      descriptions.push(
        "Balance stray or multi-row \\left/\\right enclosure delimiters",
      );
    }
  }

  if (current === expr || rules.size === 0) return null;

  return {
    candidate: current,
    rules: [...rules],
    description: descriptions.join("; "),
  };
}

interface EditableMathTarget {
  innerStart: number;
  innerEnd: number;
  expr: string;
  displayMode: boolean;
  line: number;
  column: number;
}

function collectEditableMathTargets(
  rawSource: string,
  tree: MdxNode,
): EditableMathTarget[] {
  const targets: EditableMathTarget[] = [];
  const lineStarts = computeLineIndex(rawSource);

  const walk = (node: MdxNode) => {
    if (node.type === "math" || node.type === "inlineMath") {
      const startOffset = node.position?.start?.offset;
      const endOffset = node.position?.end?.offset;
      if (typeof startOffset === "number" && typeof endOffset === "number") {
        const rawSlice = rawSource.slice(startOffset, endOffset);
        const delimLen =
          rawSlice.startsWith("$$") &&
          rawSlice.endsWith("$$") &&
          rawSlice.length >= 4
            ? 2
            : rawSlice.startsWith("$") &&
                rawSlice.endsWith("$") &&
                rawSlice.length >= 2
              ? 1
              : 0;
        if (delimLen > 0) {
          const innerStart = startOffset + delimLen;
          const innerEnd = endOffset - delimLen;
          const loc = offsetToLineCol(lineStarts, innerStart);
          targets.push({
            innerStart,
            innerEnd,
            expr: rawSource.slice(innerStart, innerEnd),
            displayMode: node.type === "math",
            line: loc.line,
            column: loc.column,
          });
        }
      }
      return;
    }

    if (
      node.type === "code" ||
      node.type === "inlineCode" ||
      node.type === "yaml" ||
      node.type === "mdxjsEsm" ||
      node.type === "mdxFlowExpression" ||
      node.type === "mdxTextExpression" ||
      node.type === "text"
    ) {
      return;
    }

    if (
      node.type === "mdxJsxFlowElement" ||
      node.type === "mdxJsxTextElement"
    ) {
      const isDisplayBlockProp = Boolean(
        node.attributes?.some(
          (a) => a.type === "mdxJsxAttribute" && a.name === "block",
        ),
      );

      for (const attr of node.attributes ?? []) {
        if (attr.type !== "mdxJsxAttribute" || !attr.name) continue;
        if (NON_TEXT_JSX_ATTRS.has(attr.name)) continue;

        const attrStart = attr.position?.start?.offset;
        const attrEnd = attr.position?.end?.offset;
        if (typeof attrStart !== "number" || typeof attrEnd !== "number")
          continue;

        let stringValue: string | null = null;
        if (typeof attr.value === "string") {
          stringValue = attr.value;
        } else if (
          attr.value &&
          typeof attr.value === "object" &&
          typeof attr.value.value === "string"
        ) {
          const exprText = attr.value.value.trim();
          const rawMatch = exprText.match(/^String\.raw`([\s\S]*)`$/);
          if (rawMatch) stringValue = rawMatch[1];
        }

        if (stringValue === null || stringValue.length === 0) continue;

        const attrSlice = rawSource.slice(attrStart, attrEnd);
        const valueRelIdx = attrSlice.indexOf(stringValue);
        if (valueRelIdx === -1) continue;

        const valAbsStart = attrStart + valueRelIdx;
        if (
          rawSource.slice(valAbsStart, valAbsStart + stringValue.length) !==
          stringValue
        ) {
          continue;
        }

        if (attr.name === "math") {
          const loc = offsetToLineCol(lineStarts, valAbsStart);
          targets.push({
            innerStart: valAbsStart,
            innerEnd: valAbsStart + stringValue.length,
            expr: stringValue,
            displayMode: isDisplayBlockProp,
            line: loc.line,
            column: loc.column,
          });
        } else {
          // Locate `$ ... $` and `$$ ... $$` segments within stringValue
          let i = 0;
          while (i < stringValue.length) {
            if (
              stringValue[i] === "$" &&
              countPrecedingBackslashes(stringValue, i) % 2 === 0
            ) {
              const isDouble =
                i + 1 < stringValue.length && stringValue[i + 1] === "$";
              const delimLen = isDouble ? 2 : 1;
              let cursor = i + delimLen;
              let closeIdx = -1;
              while (cursor < stringValue.length) {
                if (
                  stringValue[cursor] === "$" &&
                  countPrecedingBackslashes(stringValue, cursor) % 2 === 0
                ) {
                  if (
                    isDouble &&
                    cursor + 1 < stringValue.length &&
                    stringValue[cursor + 1] === "$"
                  ) {
                    closeIdx = cursor;
                    break;
                  }
                  if (!isDouble) {
                    closeIdx = cursor;
                    break;
                  }
                }
                cursor++;
              }
              if (closeIdx === -1) break;
              const innerStart = valAbsStart + i + delimLen;
              const innerEnd = valAbsStart + closeIdx;
              const loc = offsetToLineCol(lineStarts, innerStart);
              targets.push({
                innerStart,
                innerEnd,
                expr: stringValue.slice(i + delimLen, closeIdx),
                displayMode: isDouble,
                line: loc.line,
                column: loc.column,
              });
              i = closeIdx + delimLen;
              continue;
            }
            i++;
          }
        }
      }

      if (node.name && IGNORED_JSX_CONTAINERS.has(node.name)) {
        return;
      }
    }

    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child);
      }
    }
  };

  walk(tree);
  return targets.sort((a, b) => a.innerStart - b.innerStart);
}

export function fixLatexContent(
  rawSource: string,
  filePath = "<memory>",
  slug?: string,
): FileFixResult {
  const resolvedSlug = slug ?? filePath.replace(/\.mdx$/, "");
  const validationBefore = validateLatexContent(
    rawSource,
    filePath,
    resolvedSlug,
  );

  const sourceWithoutFrontmatter = stripFrontmatterPreservingLines(rawSource);
  const sourceForAst = maskIgnoredJsxBodies(sourceWithoutFrontmatter);
  const lines = rawSource.split("\n");

  let tree: MdxNode;
  try {
    tree = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkMdx)
      .use(remarkMath)
      .parse(sourceForAst) as MdxNode;
  } catch {
    return {
      filePath,
      slug: resolvedSlug,
      changed: false,
      written: false,
      fixes: [],
      skippedCandidates: 0,
      errorsBefore: validationBefore.errors.length,
      errorsAfter: validationBefore.errors.length,
      warningsBefore: validationBefore.warnings.length,
      warningsAfter: validationBefore.warnings.length,
      content: rawSource,
    };
  }

  const targets = collectEditableMathTargets(rawSource, tree);
  const accepted: Array<
    EditableMathTarget & {
      candidate: string;
      rules: LatexFixRule[];
      description: string;
    }
  > = [];
  let skippedCandidates = 0;
  let lastEnd = -1;

  for (const target of targets) {
    if (target.innerStart < lastEnd) continue;

    const exprBefore = validateMathExpression(
      target.expr,
      target.displayMode,
      target.line,
      target.column,
      lines,
    );
    const beforeTotal = exprBefore.errors.length + exprBefore.warnings.length;
    if (beforeTotal === 0) continue;

    const fixCandidate = buildCandidateFix(target.expr, target.displayMode);
    if (!fixCandidate) continue;

    // KaTeX Verification Gate: ensure candidate reduces issues without introducing new errors or warnings
    const exprAfter = validateMathExpression(
      fixCandidate.candidate,
      target.displayMode,
      target.line,
      target.column,
      fixCandidate.candidate.split("\n"),
    );

    const afterTotal = exprAfter.errors.length + exprAfter.warnings.length;
    const improvedWithoutRegression =
      exprAfter.errors.length <= exprBefore.errors.length &&
      exprAfter.warnings.length <= exprBefore.warnings.length &&
      afterTotal < beforeTotal;

    if (!improvedWithoutRegression) {
      skippedCandidates++;
      continue;
    }

    accepted.push({
      ...target,
      candidate: fixCandidate.candidate,
      rules: fixCandidate.rules,
      description: fixCandidate.description,
    });
    lastEnd = target.innerEnd;
  }

  if (accepted.length === 0) {
    return {
      filePath,
      slug: resolvedSlug,
      changed: false,
      written: false,
      fixes: [],
      skippedCandidates,
      errorsBefore: validationBefore.errors.length,
      errorsAfter: validationBefore.errors.length,
      warningsBefore: validationBefore.warnings.length,
      warningsAfter: validationBefore.warnings.length,
      content: rawSource,
    };
  }

  let updatedContent = rawSource;
  for (let i = accepted.length - 1; i >= 0; i--) {
    const item = accepted[i];
    updatedContent =
      updatedContent.slice(0, item.innerStart) +
      item.candidate +
      updatedContent.slice(item.innerEnd);
  }

  const validationAfter = validateLatexContent(
    updatedContent,
    filePath,
    resolvedSlug,
  );

  // Guard at whole-file level so AST/delimiter parsing never worsens
  if (
    validationAfter.errors.length > validationBefore.errors.length ||
    validationAfter.warnings.length > validationBefore.warnings.length
  ) {
    return {
      filePath,
      slug: resolvedSlug,
      changed: false,
      written: false,
      fixes: [],
      skippedCandidates: skippedCandidates + accepted.length,
      errorsBefore: validationBefore.errors.length,
      errorsAfter: validationBefore.errors.length,
      warningsBefore: validationBefore.warnings.length,
      warningsAfter: validationBefore.warnings.length,
      content: rawSource,
    };
  }

  const fixes: AppliedLatexFix[] = accepted.map((item) => ({
    rule: item.rules[0],
    line: item.line,
    column: item.column,
    description: item.description,
    before: item.expr,
    after: item.candidate,
  }));

  return {
    filePath,
    slug: resolvedSlug,
    changed: updatedContent !== rawSource,
    written: false,
    fixes,
    skippedCandidates,
    errorsBefore: validationBefore.errors.length,
    errorsAfter: validationAfter.errors.length,
    warningsBefore: validationBefore.warnings.length,
    warningsAfter: validationAfter.warnings.length,
    content: updatedContent,
  };
}

export function fixLatexFile(
  mdxFile: string,
  options?: { dryRun?: boolean },
): FileFixResult {
  const dryRun = options?.dryRun ?? false;
  const rawContent = fs.readFileSync(mdxFile, "utf8");
  const result = fixLatexContent(rawContent, mdxFile);

  if (result.changed && !dryRun) {
    fs.writeFileSync(mdxFile, result.content, "utf8");
    result.written = true;
  }

  return result;
}

export async function fixNotesIssues(
  notesDir = path.join(process.cwd(), "content", "notes"),
  options?: { dryRun?: boolean },
): Promise<NotesFixReport> {
  const dryRun = options?.dryRun ?? false;
  const mdxFiles = walkMdxFiles(notesDir);
  const results: Record<string, FileFixResult> = {};

  let filesChanged = 0;
  let filesWritten = 0;
  let totalFixes = 0;
  let totalSkipped = 0;
  let totalErrorsBefore = 0;
  let totalErrorsAfter = 0;
  let totalWarningsBefore = 0;
  let totalWarningsAfter = 0;

  for (const fullPath of mdxFiles) {
    const relativePath = path.relative(notesDir, fullPath).replace(/\\/g, "/");
    const slug = relativePath.replace(/\.mdx$/, "");
    const rawContent = fs.readFileSync(fullPath, "utf8");
    const fileResult = fixLatexContent(rawContent, fullPath, slug);

    if (fileResult.changed && !dryRun) {
      fs.writeFileSync(fullPath, fileResult.content, "utf8");
      fileResult.written = true;
      filesWritten++;
    }

    if (fileResult.changed) {
      filesChanged++;
    }
    totalFixes += fileResult.fixes.length;
    totalSkipped += fileResult.skippedCandidates;
    totalErrorsBefore += fileResult.errorsBefore;
    totalErrorsAfter += fileResult.errorsAfter;
    totalWarningsBefore += fileResult.warningsBefore;
    totalWarningsAfter += fileResult.warningsAfter;

    if (fileResult.changed || fileResult.skippedCandidates > 0) {
      results[slug] = fileResult;
    }
  }

  return {
    dryRun,
    totalFiles: mdxFiles.length,
    filesChanged,
    filesWritten,
    totalFixes,
    totalSkipped,
    totalErrorsBefore,
    totalErrorsAfter,
    totalWarningsBefore,
    totalWarningsAfter,
    results,
  };
}

export function formatFixReport(report: NotesFixReport): string {
  const lines: string[] = [];
  const modeLabel = report.dryRun ? "Dry Run" : "Applied";
  lines.push(`=== LaTeX Auto-Fix (${modeLabel}) ===`);

  for (const [slug, fileRes] of Object.entries(report.results)) {
    if (!fileRes.changed && fileRes.skippedCandidates === 0) continue;
    lines.push(
      `\n${slug}.mdx (errors: ${fileRes.errorsBefore} -> ${fileRes.errorsAfter}, warnings: ${fileRes.warningsBefore} -> ${fileRes.warningsAfter})`,
    );
    for (const fix of fileRes.fixes) {
      lines.push(
        `  [${report.dryRun ? "WOULD FIX" : "FIXED"}] ${fix.line}:${fix.column} (${fix.rule}) ${fix.description}`,
      );
    }
    if (fileRes.skippedCandidates > 0) {
      lines.push(
        `  [SKIPPED] ${fileRes.skippedCandidates} candidate(s) did not pass KaTeX verification`,
      );
    }
  }

  lines.push(
    `\nLaTeX fix summary (${modeLabel}): ${report.totalFixes} fix(es) across ${report.filesChanged}/${report.totalFiles} file(s) (${report.filesWritten} written, ${report.totalSkipped} skipped), errors ${report.totalErrorsBefore} -> ${report.totalErrorsAfter}, warnings ${report.totalWarningsBefore} -> ${report.totalWarningsAfter}.`,
  );

  return lines.join("\n");
}

export function relabelLatexEquations(mdxFile: string): void {
  let mdxContent = fs.readFileSync(mdxFile, "utf8");

  const labelRegex = /\\label\{equation-\d+\}/g;
  const equationLabels = mdxContent.match(labelRegex);
  if (!equationLabels) return;

  const labels: number[] = [];
  for (const eqLabel of equationLabels) {
    const equationNumber = eqLabel.match(/\d+/);
    if (!equationNumber) continue;
    labels.push(Number.parseInt(equationNumber[0], 10));
  }

  let labelCounter = 1;
  mdxContent = mdxContent.replace(labelRegex, () => {
    return `\\label{equation-${labelCounter++}}`;
  });

  for (let i = labels.length - 1; i >= 0; i--) {
    mdxContent = mdxContent.replace(
      new RegExp(String.raw`\\eqref\{equation-${labels[i]}\}`, "g"),
      `\\eqref{equation_${i + 1}}`,
    );
  }
  mdxContent = mdxContent.replace(
    /\\eqref\{equation_(\d+)\}/g,
    (_match: string, p1: string) => `\\eqref{equation-${p1}}`,
  );

  fs.writeFileSync(mdxFile, mdxContent, "utf8");
}

async function runCli(): Promise<void> {
  const args = process.argv.slice(2);
  const fixMode = args.includes("--fix");
  const dryRun = args.includes("--dry-run");

  if (fixMode) {
    console.log(
      dryRun
        ? "Previewing pattern-solvable LaTeX fixes (dry run)..."
        : "Applying pattern-solvable LaTeX fixes...",
    );
    const fixReport = await fixNotesIssues(undefined, { dryRun });
    console.log(formatFixReport(fixReport));
    return;
  }

  console.log("Checking notes for LaTeX syntax errors and warnings...");
  const report = await checkNotesForIssues();
  console.log(formatValidationReport(report));

  if (report.totalErrors > 0) {
    process.exitCode = 1;
  }
}

const isMainModule =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  runCli().catch((err) => {
    console.error("Failed to run LaTeX validation:", err);
    process.exitCode = 1;
  });
}
