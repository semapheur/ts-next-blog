import { parse, type MathNode } from "mathjs";
import { isGreekLetter, type MathTemplateSpec } from "./mathCatalog";

// ============================================================================
// Visual Mathematical AST (Immutable Tree)
// ============================================================================

let nodeUid = 1;
export function nextMathNodeId(prefix = "n"): string {
  return `${prefix}_${nodeUid++}`;
}

export interface MathAtomNode {
  id: string;
  type: "atom";
  value: string; // single char or symbol like "pi", "theta", "+", "2", "x"
  kind: "number" | "letter" | "operator" | "symbol" | "comma";
}

export interface MathPlaceholderNode {
  id: string;
  type: "placeholder";
  hint?: string;
}

export interface MathSequence {
  id: string;
  type: "sequence";
  children: MathExprNode[];
}

export interface MathFractionNode {
  id: string;
  type: "fraction";
  numerator: MathSequence;
  denominator: MathSequence;
}

export interface MathSuperscriptNode {
  id: string;
  type: "superscript";
  base: MathSequence;
  exponent: MathSequence;
}

export interface MathRootNode {
  id: string;
  type: "root";
  index: MathSequence | null; // null => sqrt, sequence => nthRoot
  radicand: MathSequence;
}

export interface MathParensNode {
  id: string;
  type: "parens";
  style: "round" | "abs";
  inner: MathSequence;
}

export interface MathFunctionCallNode {
  id: string;
  type: "functionCall";
  name: string;
  args: MathSequence[];
}

export type MathExprNode =
  | MathAtomNode
  | MathPlaceholderNode
  | MathFractionNode
  | MathSuperscriptNode
  | MathRootNode
  | MathParensNode
  | MathFunctionCallNode;

/** Path steps from root sequence down to a sequence + offset index. */
export type SlotRef =
  | { kind: "numerator" }
  | { kind: "denominator" }
  | { kind: "base" }
  | { kind: "exponent" }
  | { kind: "index" }
  | { kind: "radicand" }
  | { kind: "inner" }
  | { kind: "arg"; argIndex: number };

export interface PathSegment {
  index: number; // index of container node in current sequence
  slot: SlotRef;
}

export interface MathCursor {
  path: PathSegment[];
  index: number; // insertion offset inside target sequence (0..children.length)
}

export interface MathSelection {
  anchor: MathCursor;
  focus: MathCursor;
}

// ============================================================================
// Node Constructors
// ============================================================================

export function makeSequence(children: MathExprNode[] = []): MathSequence {
  return { id: nextMathNodeId("s"), type: "sequence", children };
}

export function makePlaceholder(hint?: string): MathPlaceholderNode {
  return { id: nextMathNodeId("p"), type: "placeholder", hint };
}

export function makeSequenceWithPlaceholder(hint?: string): MathSequence {
  return makeSequence([makePlaceholder(hint)]);
}

export function makeAtom(value: string, kind?: MathAtomNode["kind"]): MathAtomNode {
  let inferred: MathAtomNode["kind"] = kind ?? "letter";
  if (!kind) {
    if (value === ",") inferred = "comma";
    else if (/^[0-9.]$/.test(value)) inferred = "number";
    else if (/^[+\-*/^!\\]$/.test(value)) inferred = "operator";
    else if (value === "π") inferred = "symbol";
    else if (isGreekLetter(value)) inferred = "letter";
    else if (value.length > 1) inferred = "symbol";
    else inferred = "letter";
  }
  return { id: nextMathNodeId("a"), type: "atom", value, kind: inferred };
}

export function makeFraction(
  numerator: MathSequence = makeSequenceWithPlaceholder(),
  denominator: MathSequence = makeSequenceWithPlaceholder(),
): MathFractionNode {
  return {
    id: nextMathNodeId("f"),
    type: "fraction",
    numerator,
    denominator,
  };
}

export function makeSuperscript(
  base: MathSequence = makeSequenceWithPlaceholder(),
  exponent: MathSequence = makeSequenceWithPlaceholder(),
): MathSuperscriptNode {
  return {
    id: nextMathNodeId("e"),
    type: "superscript",
    base,
    exponent,
  };
}

export function makeRoot(
  radicand: MathSequence = makeSequenceWithPlaceholder(),
  index: MathSequence | null = null,
): MathRootNode {
  return {
    id: nextMathNodeId("r"),
    type: "root",
    index,
    radicand,
  };
}

export function makeParens(
  inner: MathSequence = makeSequenceWithPlaceholder(),
  style: "round" | "abs" = "round",
): MathParensNode {
  return {
    id: nextMathNodeId("g"),
    type: "parens",
    style,
    inner,
  };
}

export function makeFunctionCall(
  name: string,
  args?: MathSequence[],
  arity = 1,
): MathFunctionCallNode {
  const safeArgs =
    args && args.length > 0
      ? args
      : Array.from({ length: Math.max(1, arity) }, () =>
          makeSequenceWithPlaceholder(),
        );
  return {
    id: nextMathNodeId("fn"),
    type: "functionCall",
    name,
    args: safeArgs,
  };
}

export function isPlaceholderOnlySequence(seq: MathSequence): boolean {
  return seq.children.length === 1 && seq.children[0].type === "placeholder";
}

export function isEmptySequence(seq: MathSequence): boolean {
  return seq.children.length === 0 || isPlaceholderOnlySequence(seq);
}

// ============================================================================
// Slot & Path Helpers
// ============================================================================

export function getSlots(node: MathExprNode): Array<{ slot: SlotRef; seq: MathSequence }> {
  switch (node.type) {
    case "fraction":
      return [
        { slot: { kind: "numerator" }, seq: node.numerator },
        { slot: { kind: "denominator" }, seq: node.denominator },
      ];
    case "superscript":
      return [
        { slot: { kind: "base" }, seq: node.base },
        { slot: { kind: "exponent" }, seq: node.exponent },
      ];
    case "root":
      return node.index
        ? [
            { slot: { kind: "index" }, seq: node.index },
            { slot: { kind: "radicand" }, seq: node.radicand },
          ]
        : [{ slot: { kind: "radicand" }, seq: node.radicand }];
    case "parens":
      return [{ slot: { kind: "inner" }, seq: node.inner }];
    case "functionCall":
      return node.args.map((seq, argIndex) => ({
        slot: { kind: "arg", argIndex },
        seq,
      }));
    default:
      return [];
  }
}

export function getSlotSequence(node: MathExprNode, slot: SlotRef): MathSequence | null {
  switch (node.type) {
    case "fraction":
      if (slot.kind === "numerator") return node.numerator;
      if (slot.kind === "denominator") return node.denominator;
      return null;
    case "superscript":
      if (slot.kind === "base") return node.base;
      if (slot.kind === "exponent") return node.exponent;
      return null;
    case "root":
      if (slot.kind === "index") return node.index;
      if (slot.kind === "radicand") return node.radicand;
      return null;
    case "parens":
      return slot.kind === "inner" ? node.inner : null;
    case "functionCall":
      if (slot.kind === "arg") return node.args[slot.argIndex] ?? null;
      return null;
    default:
      return null;
  }
}

export function replaceSlotSequence(
  node: MathExprNode,
  slot: SlotRef,
  nextSeq: MathSequence,
): MathExprNode {
  switch (node.type) {
    case "fraction":
      if (slot.kind === "numerator") return { ...node, numerator: nextSeq };
      if (slot.kind === "denominator") return { ...node, denominator: nextSeq };
      return node;
    case "superscript":
      if (slot.kind === "base") return { ...node, base: nextSeq };
      if (slot.kind === "exponent") return { ...node, exponent: nextSeq };
      return node;
    case "root":
      if (slot.kind === "index") return { ...node, index: nextSeq };
      if (slot.kind === "radicand") return { ...node, radicand: nextSeq };
      return node;
    case "parens":
      if (slot.kind === "inner") return { ...node, inner: nextSeq };
      return node;
    case "functionCall":
      if (slot.kind === "arg") {
        const nextArgs = node.args.map((a, i) => (i === slot.argIndex ? nextSeq : a));
        return { ...node, args: nextArgs };
      }
      return node;
    default:
      return node;
  }
}

export function getSequenceAtPath(root: MathSequence, path: PathSegment[]): MathSequence | null {
  let current: MathSequence = root;
  for (const seg of path) {
    const child = current.children[seg.index];
    if (!child) return null;
    const next = getSlotSequence(child, seg.slot);
    if (!next) return null;
    current = next;
  }
  return current;
}

export function updateSequenceAtPath(
  root: MathSequence,
  path: PathSegment[],
  updater: (seq: MathSequence) => MathSequence,
): MathSequence {
  if (path.length === 0) return updater(root);
  const [head, ...rest] = path;
  const target = root.children[head.index];
  if (!target) return root;
  const slotSeq = getSlotSequence(target, head.slot);
  if (!slotSeq) return root;
  const updatedSlot = updateSequenceAtPath(slotSeq, rest, updater);
  const updatedTarget = replaceSlotSequence(target, head.slot, updatedSlot);
  const nextChildren = [...root.children];
  nextChildren[head.index] = updatedTarget;
  return { ...root, children: nextChildren };
}

export function cursorsEqual(a: MathCursor, b: MathCursor): boolean {
  if (a.index !== b.index || a.path.length !== b.path.length) return false;
  for (let i = 0; i < a.path.length; i++) {
    const pa = a.path[i];
    const pb = b.path[i];
    if (pa.index !== pb.index || pa.slot.kind !== pb.slot.kind) return false;
    if (
      pa.slot.kind === "arg" &&
      pb.slot.kind === "arg" &&
      pa.slot.argIndex !== pb.slot.argIndex
    ) {
      return false;
    }
  }
  return true;
}

export function samePath(a: PathSegment[], b: PathSegment[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].index !== b[i].index || a[i].slot.kind !== b[i].slot.kind) return false;
    if (
      a[i].slot.kind === "arg" &&
      b[i].slot.kind === "arg" &&
      (a[i].slot as { kind: "arg"; argIndex: number }).argIndex !==
        (b[i].slot as { kind: "arg"; argIndex: number }).argIndex
    ) {
      return false;
    }
  }
  return true;
}

export function clampCursor(root: MathSequence, cursor: MathCursor): MathCursor {
  let seq = getSequenceAtPath(root, cursor.path);
  if (!seq) {
    return { path: [], index: root.children.length };
  }
  const idx = Math.max(0, Math.min(cursor.index, seq.children.length));
  return { path: cursor.path, index: idx };
}

// ============================================================================
// Placeholder Discovery & Navigation
// ============================================================================

export function findPlaceholderCursors(root: MathSequence): MathCursor[] {
  const result: MathCursor[] = [];
  const walk = (seq: MathSequence, path: PathSegment[]) => {
    seq.children.forEach((child, i) => {
      if (child.type === "placeholder") {
        result.push({ path, index: i });
      } else {
        for (const s of getSlots(child)) {
          walk(s.seq, [...path, { index: i, slot: s.slot }]);
        }
      }
    });
  };
  walk(root, []);
  return result;
}

export function hasPlaceholders(root: MathSequence): boolean {
  return findPlaceholderCursors(root).length > 0;
}

export function jumpPlaceholder(
  root: MathSequence,
  cursor: MathCursor,
  direction: 1 | -1,
): MathCursor | null {
  const list = findPlaceholderCursors(root);
  if (list.length === 0) return null;
  const currentIdx = list.findIndex((c) => samePath(c.path, cursor.path));
  if (currentIdx >= 0) {
    const nextIdx = (currentIdx + direction + list.length) % list.length;
    return list[nextIdx];
  }
  return direction === 1 ? list[0] : list[list.length - 1];
}

// ============================================================================
// Cursor Navigation (Left/Right enter/exit nested structures, Up/Down jumps)
// ============================================================================

function findFirstCursorInSeq(seq: MathSequence, path: PathSegment[]): MathCursor {
  if (isPlaceholderOnlySequence(seq)) {
    return { path, index: 0 };
  }
  return { path, index: 0 };
}

function findLastCursorInSeq(seq: MathSequence, path: PathSegment[]): MathCursor {
  if (isPlaceholderOnlySequence(seq)) {
    return { path, index: 0 };
  }
  return { path, index: seq.children.length };
}

export function moveCursorRight(root: MathSequence, cursor: MathCursor): MathCursor {
  const c = clampCursor(root, cursor);
  const seq = getSequenceAtPath(root, c.path);
  if (!seq) return c;

  // If on placeholder-only slot, exit this slot into next sibling slot or after container
  if (isPlaceholderOnlySequence(seq)) {
    if (c.path.length === 0) return c;
    return exitSlotRight(root, c.path);
  }

  if (c.index < seq.children.length) {
    const nextNode = seq.children[c.index];
    const slots = getSlots(nextNode);
    if (slots.length > 0) {
      return findFirstCursorInSeq(slots[0].seq, [
        ...c.path,
        { index: c.index, slot: slots[0].slot },
      ]);
    }
    return { path: c.path, index: c.index + 1 };
  }

  // At end of sequence: exit slot
  if (c.path.length === 0) return c;
  return exitSlotRight(root, c.path);
}

function exitSlotRight(root: MathSequence, path: PathSegment[]): MathCursor {
  const parentPath = path.slice(0, -1);
  const last = path[path.length - 1];
  const parentSeq = getSequenceAtPath(root, parentPath);
  if (!parentSeq) return { path: [], index: root.children.length };
  const container = parentSeq.children[last.index];
  if (!container) return { path: parentPath, index: Math.min(last.index + 1, parentSeq.children.length) };
  const slots = getSlots(container);
  const curSlotIdx = slots.findIndex(
    (s) =>
      s.slot.kind === last.slot.kind &&
      (s.slot.kind !== "arg" ||
        (last.slot.kind === "arg" && s.slot.argIndex === last.slot.argIndex)),
  );
  if (curSlotIdx >= 0 && curSlotIdx + 1 < slots.length) {
    const nextSlot = slots[curSlotIdx + 1];
    return findFirstCursorInSeq(nextSlot.seq, [
      ...parentPath,
      { index: last.index, slot: nextSlot.slot },
    ]);
  }
  return { path: parentPath, index: last.index + 1 };
}

export function moveCursorLeft(root: MathSequence, cursor: MathCursor): MathCursor {
  const c = clampCursor(root, cursor);
  const seq = getSequenceAtPath(root, c.path);
  if (!seq) return c;

  if (isPlaceholderOnlySequence(seq)) {
    if (c.path.length === 0) return c;
    return exitSlotLeft(root, c.path);
  }

  if (c.index > 0) {
    const prevNode = seq.children[c.index - 1];
    const slots = getSlots(prevNode);
    if (slots.length > 0) {
      const lastSlot = slots[slots.length - 1];
      return findLastCursorInSeq(lastSlot.seq, [
        ...c.path,
        { index: c.index - 1, slot: lastSlot.slot },
      ]);
    }
    return { path: c.path, index: c.index - 1 };
  }

  if (c.path.length === 0) return c;
  return exitSlotLeft(root, c.path);
}

function exitSlotLeft(root: MathSequence, path: PathSegment[]): MathCursor {
  const parentPath = path.slice(0, -1);
  const last = path[path.length - 1];
  const parentSeq = getSequenceAtPath(root, parentPath);
  if (!parentSeq) return { path: [], index: 0 };
  const container = parentSeq.children[last.index];
  if (!container) return { path: parentPath, index: Math.max(0, last.index) };
  const slots = getSlots(container);
  const curSlotIdx = slots.findIndex(
    (s) =>
      s.slot.kind === last.slot.kind &&
      (s.slot.kind !== "arg" ||
        (last.slot.kind === "arg" && s.slot.argIndex === last.slot.argIndex)),
  );
  if (curSlotIdx > 0) {
    const prevSlot = slots[curSlotIdx - 1];
    return findLastCursorInSeq(prevSlot.seq, [
      ...parentPath,
      { index: last.index, slot: prevSlot.slot },
    ]);
  }
  return { path: parentPath, index: last.index };
}

/** Vertical navigation across stacked structures (fraction num↔den, superscript exp↔base, root idx↔rad). */
export function moveCursorVertical(
  root: MathSequence,
  cursor: MathCursor,
  dir: "up" | "down",
): MathCursor | null {
  for (let depth = cursor.path.length - 1; depth >= 0; depth--) {
    const seg = cursor.path[depth];
    const parentPath = cursor.path.slice(0, depth);
    const parentSeq = getSequenceAtPath(root, parentPath);
    if (!parentSeq) continue;
    const node = parentSeq.children[seg.index];
    if (!node) continue;

    if (node.type === "fraction") {
      if (dir === "down" && seg.slot.kind === "numerator") {
        const idx = isPlaceholderOnlySequence(node.denominator)
          ? 0
          : Math.min(cursor.index, node.denominator.children.length);
        return { path: [...parentPath, { index: seg.index, slot: { kind: "denominator" } }], index: idx };
      }
      if (dir === "up" && seg.slot.kind === "denominator") {
        const idx = isPlaceholderOnlySequence(node.numerator)
          ? 0
          : Math.min(cursor.index, node.numerator.children.length);
        return { path: [...parentPath, { index: seg.index, slot: { kind: "numerator" } }], index: idx };
      }
    }
    if (node.type === "superscript") {
      if (dir === "down" && seg.slot.kind === "exponent") {
        const idx = isPlaceholderOnlySequence(node.base)
          ? 0
          : node.base.children.length;
        return { path: [...parentPath, { index: seg.index, slot: { kind: "base" } }], index: idx };
      }
      if (dir === "up" && seg.slot.kind === "base") {
        const idx = isPlaceholderOnlySequence(node.exponent)
          ? 0
          : node.exponent.children.length;
        return { path: [...parentPath, { index: seg.index, slot: { kind: "exponent" } }], index: idx };
      }
    }
    if (node.type === "root" && node.index) {
      if (dir === "down" && seg.slot.kind === "index") {
        return { path: [...parentPath, { index: seg.index, slot: { kind: "radicand" } }], index: 0 };
      }
      if (dir === "up" && seg.slot.kind === "radicand") {
        return { path: [...parentPath, { index: seg.index, slot: { kind: "index" } }], index: 0 };
      }
    }
  }
  return null;
}

// ============================================================================
// Editing Operations (Immutable)
// ============================================================================

export function getNormalizedSelectionRange(
  sel: MathSelection | null,
): { path: PathSegment[]; start: number; end: number } | null {
  if (!sel) return null;
  if (!samePath(sel.anchor.path, sel.focus.path)) return null;
  if (sel.anchor.index === sel.focus.index) return null;
  return {
    path: sel.anchor.path,
    start: Math.min(sel.anchor.index, sel.focus.index),
    end: Math.max(sel.anchor.index, sel.focus.index),
  };
}

export function deleteSelection(
  root: MathSequence,
  selection: MathSelection,
): { root: MathSequence; cursor: MathCursor; extracted: MathExprNode[] } {
  const range = getNormalizedSelectionRange(selection);
  if (!range) {
    return { root, cursor: selection.focus, extracted: [] };
  }
  let extracted: MathExprNode[] = [];
  const nextRoot = updateSequenceAtPath(root, range.path, (seq) => {
    extracted = seq.children.slice(range.start, range.end).filter((n) => n.type !== "placeholder");
    const next = [
      ...seq.children.slice(0, range.start),
      ...seq.children.slice(range.end),
    ];
    if (next.length === 0 && range.path.length > 0) {
      return { ...seq, children: [makePlaceholder()] };
    }
    return { ...seq, children: next };
  });
  return {
    root: nextRoot,
    cursor: { path: range.path, index: range.start },
    extracted,
  };
}

function insertNodesIntoSeq(
  root: MathSequence,
  cursor: MathCursor,
  nodes: MathExprNode[],
): { root: MathSequence; cursor: MathCursor } {
  const c = clampCursor(root, cursor);
  const nextRoot = updateSequenceAtPath(root, c.path, (seq) => {
    if (isPlaceholderOnlySequence(seq)) {
      return { ...seq, children: [...nodes] };
    }
    return {
      ...seq,
      children: [
        ...seq.children.slice(0, c.index),
        ...nodes,
        ...seq.children.slice(c.index),
      ],
    };
  });
  const seqWasPlaceholder = (() => {
    const s = getSequenceAtPath(root, c.path);
    return s ? isPlaceholderOnlySequence(s) : false;
  })();
  return {
    root: nextRoot,
    cursor: {
      path: c.path,
      index: (seqWasPlaceholder ? 0 : c.index) + nodes.length,
    },
  };
}

/** Extracts the term immediately before cursor (for `/` fraction or `^` superscript wrapping). */
function takePrecedingTerm(
  seq: MathSequence,
  endIndex: number,
): { remaining: MathExprNode[]; term: MathExprNode[] } {
  if (isPlaceholderOnlySequence(seq) || endIndex <= 0) {
    return { remaining: seq.children, term: [] };
  }
  const prev = seq.children[endIndex - 1];
  if (prev.type === "placeholder") {
    return { remaining: seq.children, term: [] };
  }
  // If single container (parens, functionCall, root, fraction, superscript), grab just it
  if (prev.type !== "atom") {
    return {
      remaining: [...seq.children.slice(0, endIndex - 1), ...seq.children.slice(endIndex)],
      term: [prev],
    };
  }
  // Grab contiguous digits/decimal or letters/symbols (stop at operators/commas)
  let start = endIndex - 1;
  if (prev.kind === "number") {
    while (start > 0) {
      const ch = seq.children[start - 1];
      if (ch.type === "atom" && ch.kind === "number") start--;
      else break;
    }
  } else if (prev.kind === "letter" || prev.kind === "symbol") {
    while (start > 0) {
      const ch = seq.children[start - 1];
      if (ch.type === "atom" && (ch.kind === "letter" || ch.kind === "symbol" || ch.kind === "number")) start--;
      else break;
    }
  } else {
    return { remaining: seq.children, term: [] };
  }
  const term = seq.children.slice(start, endIndex);
  const remaining = [...seq.children.slice(0, start), ...seq.children.slice(endIndex)];
  return { remaining, term };
}

export function insertTextAtCursor(
  root: MathSequence,
  cursor: MathCursor,
  text: string,
  selection: MathSelection | null = null,
): { root: MathSequence; cursor: MathCursor } {
  let curRoot = root;
  let curCursor = cursor;
  let selectedNodes: MathExprNode[] = [];
  if (selection && getNormalizedSelectionRange(selection)) {
    const res = deleteSelection(curRoot, selection);
    curRoot = res.root;
    curCursor = res.cursor;
    selectedNodes = res.extracted;
  }

  // Smart single-char triggers
  if (text === "/" && selectedNodes.length === 0) {
    return insertFractionAtCursor(curRoot, curCursor);
  }
  if (text === "/" && selectedNodes.length > 0) {
    const frac = makeFraction(makeSequence(selectedNodes), makeSequenceWithPlaceholder());
    const ins = insertNodesIntoSeq(curRoot, curCursor, [frac]);
    return {
      root: ins.root,
      cursor: { path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "denominator" } }], index: 0 },
    };
  }
  if (text === "^") {
    return insertSuperscriptAtCursor(curRoot, curCursor, selectedNodes);
  }
  if (text === "(") {
    const p = makeParens(
      selectedNodes.length > 0 ? makeSequence(selectedNodes) : makeSequenceWithPlaceholder(),
      "round",
    );
    const ins = insertNodesIntoSeq(curRoot, curCursor, [p]);
    return {
      root: ins.root,
      cursor: {
        path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "inner" } }],
        index: selectedNodes.length > 0 ? selectedNodes.length : 0,
      },
    };
  }
  if (text === "|") {
    const p = makeParens(
      selectedNodes.length > 0 ? makeSequence(selectedNodes) : makeSequenceWithPlaceholder(),
      "abs",
    );
    const ins = insertNodesIntoSeq(curRoot, curCursor, [p]);
    return {
      root: ins.root,
      cursor: {
        path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "inner" } }],
        index: selectedNodes.length > 0 ? selectedNodes.length : 0,
      },
    };
  }

  // Regular atoms
  const atoms: MathExprNode[] = [];
  for (const ch of text) {
    if (ch === " ") continue;
    atoms.push(makeAtom(ch));
  }
  if (atoms.length === 0) return { root: curRoot, cursor: curCursor };
  return insertNodesIntoSeq(curRoot, curCursor, atoms);
}

export function insertFractionAtCursor(
  root: MathSequence,
  cursor: MathCursor,
  selection: MathSelection | null = null,
): { root: MathSequence; cursor: MathCursor } {
  if (selection && getNormalizedSelectionRange(selection)) {
    const del = deleteSelection(root, selection);
    const numSeq = del.extracted.length > 0 ? makeSequence(del.extracted) : makeSequenceWithPlaceholder();
    const frac = makeFraction(numSeq, makeSequenceWithPlaceholder());
    const ins = insertNodesIntoSeq(del.root, del.cursor, [frac]);
    return {
      root: ins.root,
      cursor: {
        path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "denominator" } }],
        index: 0,
      },
    };
  }

  const c = clampCursor(root, cursor);
  const seq = getSequenceAtPath(root, c.path);
  if (!seq) return { root, cursor: c };

  const { remaining, term } = takePrecedingTerm(seq, c.index);
  if (term.length > 0) {
    const frac = makeFraction(makeSequence(term), makeSequenceWithPlaceholder());
    const insertIdx = c.index - term.length;
    const nextRoot = updateSequenceAtPath(root, c.path, (s) => ({
      ...s,
      children: [...remaining.slice(0, insertIdx), frac, ...remaining.slice(insertIdx)],
    }));
    return {
      root: nextRoot,
      cursor: {
        path: [...c.path, { index: insertIdx, slot: { kind: "denominator" } }],
        index: 0,
      },
    };
  }

  const frac = makeFraction();
  const ins = insertNodesIntoSeq(root, c, [frac]);
  return {
    root: ins.root,
    cursor: {
      path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "numerator" } }],
      index: 0,
    },
  };
}

export function insertSuperscriptAtCursor(
  root: MathSequence,
  cursor: MathCursor,
  selectedNodes: MathExprNode[] = [],
  fixedExponent?: string,
): { root: MathSequence; cursor: MathCursor } {
  const c = clampCursor(root, cursor);
  const seq = getSequenceAtPath(root, c.path);
  if (!seq) return { root, cursor: c };

  const expSeq = fixedExponent
    ? makeSequence([...fixedExponent].map((ch) => makeAtom(ch)))
    : makeSequenceWithPlaceholder();

  if (selectedNodes.length > 0) {
    const sup = makeSuperscript(makeSequence(selectedNodes), expSeq);
    const ins = insertNodesIntoSeq(root, c, [sup]);
    return {
      root: ins.root,
      cursor: fixedExponent
        ? ins.cursor
        : { path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "exponent" } }], index: 0 },
    };
  }

  const { remaining, term } = takePrecedingTerm(seq, c.index);
  if (term.length > 0) {
    const sup = makeSuperscript(makeSequence(term), expSeq);
    const insertIdx = c.index - term.length;
    const nextRoot = updateSequenceAtPath(root, c.path, (s) => ({
      ...s,
      children: [...remaining.slice(0, insertIdx), sup, ...remaining.slice(insertIdx)],
    }));
    return {
      root: nextRoot,
      cursor: fixedExponent
        ? { path: c.path, index: insertIdx + 1 }
        : { path: [...c.path, { index: insertIdx, slot: { kind: "exponent" } }], index: 0 },
    };
  }

  const sup = makeSuperscript(makeSequenceWithPlaceholder(), expSeq);
  const ins = insertNodesIntoSeq(root, c, [sup]);
  return {
    root: ins.root,
    cursor: {
      path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "base" } }],
      index: 0,
    },
  };
}

export function insertTemplateAtCursor(
  root: MathSequence,
  cursor: MathCursor,
  template: MathTemplateSpec,
  selection: MathSelection | null = null,
): { root: MathSequence; cursor: MathCursor } {
  const hasSel = Boolean(selection && getNormalizedSelectionRange(selection));
  if (template.kind === "fraction") {
    return insertFractionAtCursor(root, cursor, selection);
  }
  if (template.kind === "superscript") {
    let curRoot = root;
    let curCursor = cursor;
    let extracted: MathExprNode[] = [];
    if (hasSel && selection) {
      const del = deleteSelection(root, selection);
      curRoot = del.root;
      curCursor = del.cursor;
      extracted = del.extracted;
    }
    return insertSuperscriptAtCursor(curRoot, curCursor, extracted, template.exponent);
  }
  if (template.kind === "power_template" && template.base) {
    let curRoot = root;
    let curCursor = cursor;
    let extracted: MathExprNode[] = [];
    if (hasSel && selection) {
      const del = deleteSelection(root, selection);
      curRoot = del.root;
      curCursor = del.cursor;
      extracted = del.extracted;
    }
    const baseSeq = makeSequence([...template.base].map((ch) => makeAtom(ch)));
    const expSeq =
      extracted.length > 0 ? makeSequence(extracted) : makeSequenceWithPlaceholder();
    const sup = makeSuperscript(baseSeq, expSeq);
    const ins = insertNodesIntoSeq(curRoot, curCursor, [sup]);
    return {
      root: ins.root,
      cursor: {
        path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "exponent" } }],
        index: extracted.length > 0 ? extracted.length : 0,
      },
    };
  }

  let curRoot = root;
  let curCursor = cursor;
  let extracted: MathExprNode[] = [];
  if (hasSel && selection) {
    const del = deleteSelection(root, selection);
    curRoot = del.root;
    curCursor = del.cursor;
    extracted = del.extracted;
  }

  if (template.kind === "sqrt") {
    const rad = extracted.length > 0 ? makeSequence(extracted) : makeSequenceWithPlaceholder();
    const r = makeRoot(rad, null);
    const ins = insertNodesIntoSeq(curRoot, curCursor, [r]);
    return {
      root: ins.root,
      cursor: {
        path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "radicand" } }],
        index: extracted.length > 0 ? extracted.length : 0,
      },
    };
  }
  if (template.kind === "nthRoot") {
    const rad = extracted.length > 0 ? makeSequence(extracted) : makeSequenceWithPlaceholder();
    const r = makeRoot(rad, makeSequenceWithPlaceholder());
    const ins = insertNodesIntoSeq(curRoot, curCursor, [r]);
    return {
      root: ins.root,
      cursor: {
        path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "index" } }],
        index: 0,
      },
    };
  }
  if (template.kind === "abs") {
    const inner = extracted.length > 0 ? makeSequence(extracted) : makeSequenceWithPlaceholder();
    const p = makeParens(inner, "abs");
    const ins = insertNodesIntoSeq(curRoot, curCursor, [p]);
    return {
      root: ins.root,
      cursor: {
        path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "inner" } }],
        index: extracted.length > 0 ? extracted.length : 0,
      },
    };
  }
  if (template.kind === "parens") {
    const inner = extracted.length > 0 ? makeSequence(extracted) : makeSequenceWithPlaceholder();
    const p = makeParens(inner, "round");
    const ins = insertNodesIntoSeq(curRoot, curCursor, [p]);
    return {
      root: ins.root,
      cursor: {
        path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "inner" } }],
        index: extracted.length > 0 ? extracted.length : 0,
      },
    };
  }
  if (template.kind === "function" && template.fnName) {
    const arity = Math.max(1, template.arity ?? 1);
    const args: MathSequence[] = Array.from({ length: arity }, (_, idx) =>
      idx === 0 && extracted.length > 0 ? makeSequence(extracted) : makeSequenceWithPlaceholder(),
    );
    const fn = makeFunctionCall(template.fnName, args, arity);
    const ins = insertNodesIntoSeq(curRoot, curCursor, [fn]);
    const targetArgIdx = extracted.length > 0 && arity > 1 ? 1 : 0;
    return {
      root: ins.root,
      cursor: {
        path: [
          ...ins.cursor.path,
          { index: ins.cursor.index - 1, slot: { kind: "arg", argIndex: targetArgIdx } },
        ],
        index: extracted.length > 0 && targetArgIdx === 0 ? extracted.length : 0,
      },
    };
  }
  if (template.kind === "symbol" && template.insert) {
    return insertNodesIntoSeq(curRoot, curCursor, [makeAtom(template.insert, "symbol")]);
  }
  if (template.kind === "operator" && template.insert) {
    return insertNodesIntoSeq(curRoot, curCursor, [makeAtom(template.insert, template.insert === "," ? "comma" : "operator")]);
  }
  if (template.kind === "text" && template.insert) {
    if (template.id === "exp_i") {
      const fn = makeFunctionCall(
        "exp",
        [makeSequence([makeAtom("i", "letter"), makeAtom("*", "operator"), makePlaceholder()])],
        1,
      );
      const ins = insertNodesIntoSeq(curRoot, curCursor, [fn]);
      return {
        root: ins.root,
        cursor: {
          path: [...ins.cursor.path, { index: ins.cursor.index - 1, slot: { kind: "arg", argIndex: 0 } }],
          index: 2,
        },
      };
    }
    return insertTextAtCursor(curRoot, curCursor, template.insert);
  }
  return { root: curRoot, cursor: curCursor };
}

/** Replaces a typed identifier word immediately before cursor with a function call / root / abs / symbol. */
export function replaceIdentifierWithAutocomplete(
  root: MathSequence,
  cursor: MathCursor,
  prefixLength: number,
  name: string,
  kind: "function" | "symbol" | "sqrt" | "nthRoot" | "abs",
  arity: number,
): { root: MathSequence; cursor: MathCursor } {
  const c = clampCursor(root, cursor);
  const start = Math.max(0, c.index - prefixLength);
  const stripped = updateSequenceAtPath(root, c.path, (seq) => {
    const next = [...seq.children.slice(0, start), ...seq.children.slice(c.index)];
    return { ...seq, children: next.length === 0 && c.path.length > 0 ? [makePlaceholder()] : next };
  });
  const afterStripCursor: MathCursor = { path: c.path, index: start };
  const resolvedName = name === "ln" ? "log" : name;
  return insertTemplateAtCursor(stripped, afterStripCursor, {
    id: `ac_${name}`,
    label: name,
    title: name,
    kind:
      kind === "symbol"
        ? "symbol"
        : kind === "sqrt"
          ? "sqrt"
          : kind === "nthRoot"
            ? "nthRoot"
            : kind === "abs"
              ? "abs"
              : "function",
    insert: kind === "symbol" ? resolvedName : undefined,
    fnName: resolvedName,
    arity,
    category: "arithmetic",
  });
}

/** Returns contiguous identifier prefix immediately before the cursor for autocomplete. */
export function getIdentifierPrefixBeforeCursor(
  root: MathSequence,
  cursor: MathCursor,
): { prefix: string; length: number } {
  const seq = getSequenceAtPath(root, cursor.path);
  if (!seq || isPlaceholderOnlySequence(seq)) return { prefix: "", length: 0 };
  let start = cursor.index;
  const parts: string[] = [];
  while (start > 0) {
    const node = seq.children[start - 1];
    if (node.type === "atom" && (node.kind === "letter" || node.kind === "number")) {
      parts.push(node.value);
      start--;
    } else {
      break;
    }
  }
  if (parts.length === 0) return { prefix: "", length: 0 };
  // If preceded by a backslash, this is a LaTeX command rather than a math function identifier.
  if (start > 0) {
    const prev = seq.children[start - 1];
    if (prev.type === "atom" && prev.value === "\\") {
      return { prefix: "", length: 0 };
    }
  }
  const prefix = parts.reverse().join("");
  // Must start with an ASCII letter (Greek letters are treated as standalone parameters)
  if (!/^[a-zA-Z]/.test(prefix)) return { prefix: "", length: 0 };
  return { prefix, length: parts.length };
}

/** Detects a LaTeX-like command immediately before the cursor (e.g. `\alpha`, `\sigma`, `\`). */
export function getLatexCommandBeforeCursor(
  root: MathSequence,
  cursor: MathCursor,
): { command: string; length: number } | null {
  const seq = getSequenceAtPath(root, cursor.path);
  if (!seq || isPlaceholderOnlySequence(seq)) return null;
  let start = cursor.index;
  const parts: string[] = [];
  while (start > 0) {
    const node = seq.children[start - 1];
    if (node.type === "atom" && node.value === "\\") {
      const command = parts.reverse().join("");
      return { command, length: parts.length + 1 };
    }
    if (node.type === "atom" && /^[a-zA-Z]$/.test(node.value)) {
      parts.push(node.value);
      start--;
    } else {
      return null;
    }
  }
  return null;
}

/** Replaces a LaTeX-like command (`\alpha`, `\beta`, etc.) before the cursor with a Greek character atom. */
export function replaceLatexCommandAtCursor(
  root: MathSequence,
  cursor: MathCursor,
  commandLength: number,
  symbol: string,
): { root: MathSequence; cursor: MathCursor } {
  const c = clampCursor(root, cursor);
  const start = Math.max(0, c.index - commandLength);
  const stripped = updateSequenceAtPath(root, c.path, (seq) => {
    const next = [...seq.children.slice(0, start), ...seq.children.slice(c.index)];
    return {
      ...seq,
      children: next.length === 0 && c.path.length > 0 ? [makePlaceholder()] : next,
    };
  });
  const atomKind: MathAtomNode["kind"] = symbol === "π" ? "symbol" : "letter";
  return insertNodesIntoSeq(stripped, { path: c.path, index: start }, [
    makeAtom(symbol, atomKind),
  ]);
}

export function deleteBackwardAtCursor(
  root: MathSequence,
  cursor: MathCursor,
  selection: MathSelection | null = null,
): { root: MathSequence; cursor: MathCursor } {
  if (selection && getNormalizedSelectionRange(selection)) {
    const del = deleteSelection(root, selection);
    return { root: del.root, cursor: del.cursor };
  }

  const c = clampCursor(root, cursor);
  const seq = getSequenceAtPath(root, c.path);
  if (!seq) return { root, cursor: c };

  // If cursor is inside an empty/placeholder slot, unwrap the parent container
  if (isPlaceholderOnlySequence(seq) || c.index === 0) {
    if (c.path.length === 0) return { root, cursor: c };
    const parentPath = c.path.slice(0, -1);
    const last = c.path[c.path.length - 1];
    const parentSeq = getSequenceAtPath(root, parentPath);
    if (!parentSeq) return { root, cursor: c };
    const container = parentSeq.children[last.index];
    if (!container) return { root, cursor: c };

    // If inside an empty container, remove the container entirely;
    // otherwise unwrap its meaningful content or step out.
    const slots = getSlots(container);
    const allEmpty = slots.every((s) => isEmptySequence(s.seq));
    if (allEmpty) {
      const nextRoot = updateSequenceAtPath(root, parentPath, (s) => {
        const next = [...s.children.slice(0, last.index), ...s.children.slice(last.index + 1)];
        return {
          ...s,
          children: next.length === 0 && parentPath.length > 0 ? [makePlaceholder()] : next,
        };
      });
      return { root: nextRoot, cursor: { path: parentPath, index: last.index } };
    }

    // For fraction/superscript/root/parens, unwrap remaining non-empty slot content
    if (
      (container.type === "fraction" && last.slot.kind === "denominator" && isEmptySequence(container.denominator)) ||
      (container.type === "superscript" && last.slot.kind === "exponent" && isEmptySequence(container.exponent))
    ) {
      const keep =
        container.type === "fraction"
          ? container.numerator.children.filter((n) => n.type !== "placeholder")
          : container.base.children.filter((n) => n.type !== "placeholder");
      const nextRoot = updateSequenceAtPath(root, parentPath, (s) => {
        const next = [
          ...s.children.slice(0, last.index),
          ...keep,
          ...s.children.slice(last.index + 1),
        ];
        return {
          ...s,
          children: next.length === 0 && parentPath.length > 0 ? [makePlaceholder()] : next,
        };
      });
      return { root: nextRoot, cursor: { path: parentPath, index: last.index + keep.length } };
    }

    if (container.type === "parens" || container.type === "root") {
      if (isEmptySequence(seq)) {
        const keep =
          container.type === "parens"
            ? container.inner.children.filter((n) => n.type !== "placeholder")
            : container.radicand.children.filter((n) => n.type !== "placeholder");
        const nextRoot = updateSequenceAtPath(root, parentPath, (s) => {
          const next = [
            ...s.children.slice(0, last.index),
            ...keep,
            ...s.children.slice(last.index + 1),
          ];
          return {
            ...s,
            children: next.length === 0 && parentPath.length > 0 ? [makePlaceholder()] : next,
          };
        });
        return { root: nextRoot, cursor: { path: parentPath, index: last.index + keep.length } };
      }
    }

    // Fallback: move left out of slot
    return { root, cursor: moveCursorLeft(root, c) };
  }

  // Delete previous node in sequence (if container, step into its end instead of nuking blindly)
  const prevNode = seq.children[c.index - 1];
  if (prevNode.type !== "atom" && prevNode.type !== "placeholder") {
    const slots = getSlots(prevNode);
    const allEmpty = slots.every((s) => isEmptySequence(s.seq));
    if (!allEmpty) {
      const lastSlot = slots[slots.length - 1];
      return {
        root,
        cursor: findLastCursorInSeq(lastSlot.seq, [
          ...c.path,
          { index: c.index - 1, slot: lastSlot.slot },
        ]),
      };
    }
  }

  const nextRoot = updateSequenceAtPath(root, c.path, (s) => {
    const next = [...s.children.slice(0, c.index - 1), ...s.children.slice(c.index)];
    return {
      ...s,
      children: next.length === 0 && c.path.length > 0 ? [makePlaceholder()] : next,
    };
  });
  return { root: nextRoot, cursor: { path: c.path, index: Math.max(0, c.index - 1) } };
}

export function deleteForwardAtCursor(
  root: MathSequence,
  cursor: MathCursor,
  selection: MathSelection | null = null,
): { root: MathSequence; cursor: MathCursor } {
  if (selection && getNormalizedSelectionRange(selection)) {
    const del = deleteSelection(root, selection);
    return { root: del.root, cursor: del.cursor };
  }
  const c = clampCursor(root, cursor);
  const seq = getSequenceAtPath(root, c.path);
  if (!seq || isPlaceholderOnlySequence(seq) || c.index >= seq.children.length) {
    return { root, cursor: c };
  }
  const nextNode = seq.children[c.index];
  if (nextNode.type !== "atom" && nextNode.type !== "placeholder") {
    const slots = getSlots(nextNode);
    const allEmpty = slots.every((s) => isEmptySequence(s.seq));
    if (!allEmpty) {
      return {
        root,
        cursor: findFirstCursorInSeq(slots[0].seq, [
          ...c.path,
          { index: c.index, slot: slots[0].slot },
        ]),
      };
    }
  }
  const nextRoot = updateSequenceAtPath(root, c.path, (s) => {
    const next = [...s.children.slice(0, c.index), ...s.children.slice(c.index + 1)];
    return {
      ...s,
      children: next.length === 0 && c.path.length > 0 ? [makePlaceholder()] : next,
    };
  });
  return { root: nextRoot, cursor: { path: c.path, index: c.index } };
}

// ============================================================================
// Bidirectional Serialization: AST <-> MathJS Expression String
// ============================================================================

export function serializeSequenceToMathJs(seq: MathSequence): string {
  const parts: string[] = [];
  for (let i = 0; i < seq.children.length; i++) {
    const node = seq.children[i];
    parts.push(serializeNodeToMathJs(node));
  }
  return parts.join("");
}

function wrapIfNeededForPow(seq: MathSequence): string {
  const raw = serializeSequenceToMathJs(seq).trim();
  if (!raw) return "";
  // Single number/identifier (including Greek letters)/parens/functionCall needs no extra parens
  if (/^[\p{L}\p{N}_.]+$/u.test(raw)) return raw;
  if (seq.children.length === 1 && (seq.children[0].type === "parens" || seq.children[0].type === "functionCall")) {
    return raw;
  }
  return `(${raw})`;
}

function wrapIfNeededForFrac(seq: MathSequence): string {
  const raw = serializeSequenceToMathJs(seq).trim();
  if (!raw) return "";
  if (/^[\p{L}\p{N}_.]+$/u.test(raw)) return raw;
  if (seq.children.length === 1 && (seq.children[0].type === "parens" || seq.children[0].type === "functionCall")) {
    return raw;
  }
  return `(${raw})`;
}

function serializeNodeToMathJs(node: MathExprNode): string {
  switch (node.type) {
    case "placeholder":
      return "";
    case "atom": {
      if (node.value === "π") return "pi";
      if (node.value === "−") return "-";
      if (node.value === "×") return "*";
      if (node.value === "÷") return "/";
      if (node.value === ",") return ", ";
      return node.value;
    }
    case "fraction": {
      const num = wrapIfNeededForFrac(node.numerator);
      const den = wrapIfNeededForFrac(node.denominator);
      return `${num || "?"}/${den || "?"}`;
    }
    case "superscript": {
      const base = wrapIfNeededForPow(node.base);
      const expRaw = serializeSequenceToMathJs(node.exponent).trim();
      const exp = expRaw
        ? /^[\p{L}\p{N}_.]+$/u.test(expRaw)
          ? expRaw
          : `(${expRaw})`
        : "?";
      return `${base || "?"}^${exp}`;
    }
    case "root": {
      const rad = serializeSequenceToMathJs(node.radicand).trim();
      if (node.index) {
        const idx = serializeSequenceToMathJs(node.index).trim();
        return `nthRoot(${rad || "?"}, ${idx || "?"})`;
      }
      return `sqrt(${rad || "?"})`;
    }
    case "parens": {
      const inner = serializeSequenceToMathJs(node.inner).trim();
      if (node.style === "abs") {
        return `abs(${inner || "?"})`;
      }
      return `(${inner})`;
    }
    case "functionCall": {
      const argsStr = node.args.map((a) => serializeSequenceToMathJs(a).trim() || "?").join(", ");
      return `${node.name}(${argsStr})`;
    }
  }
}

/**
 * Clean serialization for mathjs compilation. Returns `incomplete: true` if
 * any placeholder slot exists so the UI can show a graceful incomplete notice.
 */
export function serializeAst(root: MathSequence): {
  expression: string;
  incomplete: boolean;
} {
  const incomplete = hasPlaceholders(root);
  const expression = serializeSequenceToMathJs(root).replace(/\?\s*/g, "").replace(/\s+/g, " ").trim();
  return { expression, incomplete };
}

// ============================================================================
// MathJS -> Visual AST Parser (with graceful plain-text fallback)
// ============================================================================

const PRECEDENCE: Record<string, number> = {
  "+": 1,
  "-": 1,
  "*": 2,
  "/": 2,
  "^": 4,
};

function mathJsNodeToNodes(node: MathNode, parentOp?: string, isRightChild = false): MathExprNode[] {
  switch (node.type) {
    case "ParenthesisNode": {
      const inner = (node as unknown as { content: MathNode }).content;
      return [makeParens(makeSequence(mathJsNodeToNodes(inner)), "round")];
    }
    case "ConstantNode": {
      const value = String((node as unknown as { value: unknown }).value);
      return [...value].map((ch) => makeAtom(ch, "number"));
    }
    case "SymbolNode": {
      const name = (node as unknown as { name: string }).name;
      if (["pi", "tau", "phi", "theta", "rho", "LN2", "LN10", "LOG2E", "LOG10E", "SQRT1_2", "SQRT2", "Infinity"].includes(name)) {
        return [makeAtom(name, "symbol")];
      }
      return [...name].map((ch) => makeAtom(ch, "letter"));
    }
    case "FunctionNode": {
      const fnNode = node as unknown as { fn: MathNode; args: MathNode[] };
      const fnName = fnNode.fn.type === "SymbolNode"
        ? (fnNode.fn as unknown as { name: string }).name
        : fnNode.fn.toString();
      if (fnName === "sqrt" && fnNode.args.length === 1) {
        return [makeRoot(makeSequence(mathJsNodeToNodes(fnNode.args[0])), null)];
      }
      if (fnName === "nthRoot" && fnNode.args.length === 2) {
        return [
          makeRoot(
            makeSequence(mathJsNodeToNodes(fnNode.args[0])),
            makeSequence(mathJsNodeToNodes(fnNode.args[1])),
          ),
        ];
      }
      if (fnName === "abs" && fnNode.args.length === 1) {
        return [makeParens(makeSequence(mathJsNodeToNodes(fnNode.args[0])), "abs")];
      }
      const args = fnNode.args.map((a) => {
        const inner = mathJsNodeToNodes(a);
        return makeSequence(inner.length > 0 ? inner : [makePlaceholder()]);
      });
      return [makeFunctionCall(fnName, args, args.length)];
    }
    case "OperatorNode": {
      const opNode = node as unknown as {
        op: string;
        fn: string;
        args: MathNode[];
        implicit?: boolean;
      };
      if (opNode.args.length === 1) {
        if (opNode.fn === "unaryMinus") {
          return [makeAtom("-", "operator"), ...mathJsNodeToNodes(opNode.args[0], "unary")];
        }
        if (opNode.fn === "unaryPlus") {
          return [makeAtom("+", "operator"), ...mathJsNodeToNodes(opNode.args[0], "unary")];
        }
        if (opNode.fn === "factorial") {
          return [...mathJsNodeToNodes(opNode.args[0]), makeAtom("!", "operator")];
        }
      }
      const [left, right] = opNode.args;
      if (opNode.op === "/") {
        const num = mathJsNodeToNodes(left);
        const den = mathJsNodeToNodes(right);
        return [
          makeFraction(
            makeSequence(num.length > 0 ? num : [makePlaceholder()]),
            makeSequence(den.length > 0 ? den : [makePlaceholder()]),
          ),
        ];
      }
      if (opNode.op === "^") {
        const base = mathJsNodeToNodes(left, "^", false);
        const exp = mathJsNodeToNodes(right);
        return [
          makeSuperscript(
            makeSequence(base.length > 0 ? base : [makePlaceholder()]),
            makeSequence(exp.length > 0 ? exp : [makePlaceholder()]),
          ),
        ];
      }
      const leftNodes = mathJsNodeToNodes(left, opNode.op, false);
      const rightNodes = mathJsNodeToNodes(right, opNode.op, true);
      const inner: MathExprNode[] =
        opNode.op === "*" && opNode.implicit
          ? [...leftNodes, ...rightNodes]
          : [...leftNodes, makeAtom(opNode.op, "operator"), ...rightNodes];

      const myPrec = PRECEDENCE[opNode.op] ?? 0;
      const parentPrec = parentOp ? (PRECEDENCE[parentOp] ?? 0) : 0;
      const needsParens =
        parentOp &&
        parentOp !== "unary" &&
        (myPrec < parentPrec || (isRightChild && myPrec === parentPrec && (parentOp === "-" || parentOp === "/")));
      if (needsParens) {
        return [makeParens(makeSequence(inner), "round")];
      }
      return inner;
    }
    default: {
      const raw = node.toString();
      return [...raw].filter((c) => c !== " ").map((ch) => makeAtom(ch));
    }
  }
}

export function parseMathJsToAst(expression: string): MathSequence {
  const trimmed = expression.trim();
  if (!trimmed) return makeSequence([]);
  try {
    const parsed = parse(trimmed);
    return makeSequence(mathJsNodeToNodes(parsed));
  } catch {
    // Graceful fallback: keep characters editable so mid-typing never breaks
    const nodes: MathExprNode[] = [];
    for (const ch of trimmed) {
      if (ch === " ") continue;
      nodes.push(makeAtom(ch));
    }
    return makeSequence(nodes);
  }
}

/** Deep clone a sequence (used for undo/redo snapshots). */
export function cloneSequence(seq: MathSequence): MathSequence {
  return {
    id: seq.id,
    type: "sequence",
    children: seq.children.map(cloneNode),
  };
}

function cloneNode(node: MathExprNode): MathExprNode {
  switch (node.type) {
    case "atom":
    case "placeholder":
      return { ...node };
    case "fraction":
      return {
        ...node,
        numerator: cloneSequence(node.numerator),
        denominator: cloneSequence(node.denominator),
      };
    case "superscript":
      return {
        ...node,
        base: cloneSequence(node.base),
        exponent: cloneSequence(node.exponent),
      };
    case "root":
      return {
        ...node,
        index: node.index ? cloneSequence(node.index) : null,
        radicand: cloneSequence(node.radicand),
      };
    case "parens":
      return {
        ...node,
        inner: cloneSequence(node.inner),
      };
    case "functionCall":
      return {
        ...node,
        args: node.args.map(cloneSequence),
      };
  }
}
