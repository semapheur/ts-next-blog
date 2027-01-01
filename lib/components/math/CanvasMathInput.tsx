"use client";

import {
  clampCursor,
  cloneSequence,
  deleteBackwardAtCursor,
  deleteForwardAtCursor,
  getIdentifierPrefixBeforeCursor,
  getLatexCommandBeforeCursor,
  getNormalizedSelectionRange,
  insertSuperscriptAtCursor,
  insertTemplateAtCursor,
  insertTextAtCursor,
  jumpPlaceholder,
  makeSequence,
  moveCursorLeft,
  moveCursorRight,
  moveCursorVertical,
  parseMathJsToAst,
  replaceIdentifierWithAutocomplete,
  replaceLatexCommandAtCursor,
  serializeAst,
  type MathCursor,
  type MathSelection,
  type MathSequence,
} from "lib/mathEditor/mathAst";
import {
  DARK_MATH_THEME,
  LIGHT_MATH_THEME,
  hitTestMathCursor,
  layoutAndRenderMath,
  type LayoutResult,
} from "lib/mathEditor/mathCanvasLayout";
import {
  GREEK_COMMAND_MAP,
  filterAutocompleteItems,
  filterGreekLatexCommands,
  replaceLatexGreekCommands,
  type GreekLatexAutocompleteItem,
  type MathAutocompleteItem,
  type MathTemplateSpec,
} from "lib/mathEditor/mathCatalog";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useMathKeyboard, type MathEditorHandle } from "./MathKeyboardContext";

interface HistorySnap {
  root: MathSequence;
  cursor: MathCursor;
}

export interface CanvasMathInputProps {
  value: string;
  onChange: (nextExpression: string) => void;
  ariaLabel: string;
  placeholder?: string;
  fontSize?: number;
  className?: string;
  showKeyboardButton?: boolean;
  keyboardLabel?: string;
  hasError?: boolean;
  compact?: boolean;
  onIncompleteChange?: (incomplete: boolean) => void;
}

function detectDark(): boolean {
  if (typeof document === "undefined") return false;
  const bodyTheme = document.body?.getAttribute("data-theme");
  if (bodyTheme === "dark") return true;
  if (bodyTheme === "light") return false;
  return document.documentElement.classList.contains("dark");
}

export default function CanvasMathInput({
  value,
  onChange,
  ariaLabel,
  placeholder = "Enter expression",
  fontSize = 14,
  className = "",
  showKeyboardButton = true,
  keyboardLabel,
  hasError = false,
  compact = false,
  onIncompleteChange,
}: CanvasMathInputProps) {
  const reactId = useId();
  const editorId = `cmi_${reactId}`;
  const kb = useMathKeyboard();
  const label = keyboardLabel ?? ariaLabel;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const hiddenInputRef = useRef<HTMLInputElement>(null);
  const layoutRef = useRef<LayoutResult | null>(null);

  const [isDark, setIsDark] = useState(false);
  const [focused, setFocused] = useState(false);
  const [caretVisible, setCaretVisible] = useState(true);
  const [acIndex, setAcIndex] = useState(0);
  const [acDismissed, setAcDismissed] = useState(false);
  const [containerWidth, setContainerWidth] = useState(0);
  const [canvasDim, setCanvasDim] = useState<{
    width: number;
    height: number;
    fitsContainer: boolean;
  }>({
    width: 120,
    height: compact ? 26 : 30,
    fitsContainer: true,
  });

  const [root, setRoot] = useState<MathSequence>(() => parseMathJsToAst(value));
  const [cursor, setCursor] = useState<MathCursor>(() => ({
    path: [],
    index: parseMathJsToAst(value).children.length,
  }));
  const [selection, setSelection] = useState<MathSelection | null>(null);

  const rootRef = useRef(root);
  const cursorRef = useRef(cursor);
  const selectionRef = useRef(selection);
  const lastEmittedRef = useRef<string>(value);
  const dragAnchorRef = useRef<MathCursor | null>(null);
  const pendingShiftCaretRef = useRef<{
    at: number;
    mode: "dead" | "caret";
    cursorPathKey?: string;
  } | null>(null);
  const undoRef = useRef<HistorySnap[]>([]);
  const redoRef = useRef<HistorySnap[]>([]);

  const onChangeRef = useRef(onChange);
  const onIncompleteChangeRef = useRef(onIncompleteChange);
  const kbRegister = kb?.registerActive;
  const kbUpdateMeta = kb?.updateActiveMeta;
  const kbUnregisterRef = useRef(kb?.unregister);

  rootRef.current = root;
  cursorRef.current = cursor;
  selectionRef.current = selection;
  onChangeRef.current = onChange;
  onIncompleteChangeRef.current = onIncompleteChange;
  kbUnregisterRef.current = kb?.unregister;

  // Watch light/dark theme toggle
  useEffect(() => {
    setIsDark(detectDark());
    const observer = new MutationObserver(() => setIsDark(detectDark()));
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  // Sync external value changes (presets, resets) without clobbering mid-edit cursor
  useEffect(() => {
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    const parsed = parseMathJsToAst(value);
    setRoot(parsed);
    setCursor({ path: [], index: parsed.children.length });
    setSelection(null);
    undoRef.current = [];
    redoRef.current = [];
  }, [value]);

  const serialized = useMemo(() => serializeAst(root), [root]);
  const incomplete = serialized.incomplete;

  useEffect(() => {
    onIncompleteChangeRef.current?.(incomplete);
  }, [incomplete]);

  const latexCmdInfo = useMemo(
    () => (focused ? getLatexCommandBeforeCursor(root, cursor) : null),
    [focused, root, cursor],
  );

  const prefixInfo = useMemo(
    () =>
      focused && !latexCmdInfo
        ? getIdentifierPrefixBeforeCursor(root, cursor)
        : { prefix: "", length: 0 },
    [focused, latexCmdInfo, root, cursor],
  );

  const acItems = useMemo<
    Array<MathAutocompleteItem | GreekLatexAutocompleteItem>
  >(() => {
    if (!focused || acDismissed) return [];
    if (latexCmdInfo) {
      return filterGreekLatexCommands(latexCmdInfo.command, 8);
    }
    if (prefixInfo.prefix.length < 2) return [];
    return filterAutocompleteItems(prefixInfo.prefix, 6);
  }, [focused, acDismissed, latexCmdInfo, prefixInfo.prefix]);

  useEffect(() => {
    setAcIndex(0);
  }, [prefixInfo.prefix, latexCmdInfo?.command]);

  const commit = useCallback(
    (
      nextRoot: MathSequence,
      nextCursor: MathCursor,
      nextSelection: MathSelection | null = null,
      recordUndo = true,
    ) => {
      if (recordUndo) {
        undoRef.current.push({
          root: cloneSequence(rootRef.current),
          cursor: cursorRef.current,
        });
        if (undoRef.current.length > 60) undoRef.current.shift();
        redoRef.current = [];
      }
      const clamped = clampCursor(nextRoot, nextCursor);
      rootRef.current = nextRoot;
      cursorRef.current = clamped;
      selectionRef.current = nextSelection;
      setRoot(nextRoot);
      setCursor(clamped);
      setSelection(nextSelection);
      setCaretVisible(true);
      setAcDismissed(false);

      const { expression } = serializeAst(nextRoot);
      lastEmittedRef.current = expression;
      onChangeRef.current(expression);
    },
    [],
  );

  const focusInput = useCallback(() => {
    hiddenInputRef.current?.focus({ preventScroll: true });
    setFocused(true);
    setCaretVisible(true);
  }, []);

  const hasSel = Boolean(getNormalizedSelectionRange(selection));

  const buildHandle = useCallback(
    (): MathEditorHandle => ({
      id: editorId,
      label,
      hasSelection: Boolean(getNormalizedSelectionRange(selectionRef.current)),
      incomplete: serializeAst(rootRef.current).incomplete,
      insertTemplate: (template: MathTemplateSpec) => {
        const res = insertTemplateAtCursor(
          rootRef.current,
          cursorRef.current,
          template,
          selectionRef.current,
        );
        commit(res.root, res.cursor, null);
      },
      insertText: (text: string) => {
        const res = insertTextAtCursor(
          rootRef.current,
          cursorRef.current,
          text,
          selectionRef.current,
        );
        commit(res.root, res.cursor, null);
      },
      backspace: () => {
        const res = deleteBackwardAtCursor(
          rootRef.current,
          cursorRef.current,
          selectionRef.current,
        );
        commit(res.root, res.cursor, null);
      },
      deleteForward: () => {
        const res = deleteForwardAtCursor(
          rootRef.current,
          cursorRef.current,
          selectionRef.current,
        );
        commit(res.root, res.cursor, null);
      },
      moveCursor: (dir) => {
        let next = cursorRef.current;
        if (dir === "left") next = moveCursorLeft(rootRef.current, next);
        else if (dir === "right") next = moveCursorRight(rootRef.current, next);
        else if (dir === "up")
          next = moveCursorVertical(rootRef.current, next, "up") ?? next;
        else if (dir === "down")
          next = moveCursorVertical(rootRef.current, next, "down") ?? next;
        else if (dir === "home") next = { path: [], index: 0 };
        else if (dir === "end")
          next = { path: [], index: rootRef.current.children.length };
        setCursor(next);
        setSelection(null);
        setCaretVisible(true);
      },
      jumpPlaceholder: (dir) => {
        const next = jumpPlaceholder(rootRef.current, cursorRef.current, dir);
        if (next) {
          setCursor(next);
          setSelection(null);
          setCaretVisible(true);
        }
      },
      clear: () => {
        commit(makeSequence([]), { path: [], index: 0 }, null);
      },
      focus: focusInput,
    }),
    [editorId, label, commit, focusInput],
  );

  // Sync active editor metadata with docked keyboard context
  useEffect(() => {
    if (!kbRegister) return;
    if (focused) {
      kbRegister(buildHandle());
    }
  }, [kbRegister, focused, buildHandle]);

  useEffect(() => {
    if (!kbUpdateMeta) return;
    kbUpdateMeta(editorId, { label, hasSelection: hasSel, incomplete });
  }, [kbUpdateMeta, editorId, label, hasSel, incomplete]);

  useEffect(() => {
    return () => {
      kbUnregisterRef.current?.(editorId);
    };
  }, [editorId]);

  // Blink caret while focused
  useEffect(() => {
    if (!focused) return;
    setCaretVisible(true);
    const id = window.setInterval(() => {
      setCaretVisible((v) => !v);
    }, 530);
    return () => window.clearInterval(id);
  }, [focused, cursor, root]);

  // Track container width independently to avoid canvas sizing feedback loops
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measureContainer = () => {
      const rectW = el.getBoundingClientRect().width;
      const next = Math.max(
        80,
        Math.floor(rectW > 0 ? rectW : el.clientWidth || 120),
      );
      setContainerWidth((prev) => (prev === next ? prev : next));
    };
    measureContainer();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measureContainer);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Measure and render DPR-scaled canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const theme = isDark ? DARK_MATH_THEME : LIGHT_MATH_THEME;
    const dpr =
      typeof window !== "undefined"
        ? Math.max(1, window.devicePixelRatio || 1)
        : 1;
    const rectW = scrollRef.current?.getBoundingClientRect().width ?? 0;
    const measuredContainerW =
      containerWidth > 0
        ? containerWidth
        : Math.max(
            80,
            Math.floor(
              rectW > 0 ? rectW : (scrollRef.current?.clientWidth ?? 120),
            ),
          );
    const minH = compact ? 26 : 30;

    const measured = layoutAndRenderMath(ctx, root, fontSize, theme, {
      focused,
      caretVisible,
      cursor,
      selection,
      placeholderText: placeholder,
      minWidth: measuredContainerW,
      minHeight: minH,
      draw: false,
    });

    const w = measured.width;
    const h = measured.height;
    const fitsContainer = w <= measuredContainerW;
    setCanvasDim((prev) =>
      prev.width === w &&
      prev.height === h &&
      prev.fitsContainer === fitsContainer
        ? prev
        : { width: w, height: h, fitsContainer },
    );
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layoutRef.current = layoutAndRenderMath(ctx, root, fontSize, theme, {
      focused,
      caretVisible,
      cursor,
      selection,
      placeholderText: placeholder,
      minWidth: w,
      minHeight: h,
      draw: true,
    });
  }, [
    root,
    cursor,
    selection,
    focused,
    caretVisible,
    isDark,
    fontSize,
    placeholder,
    compact,
    containerWidth,
  ]);

  const acceptAutocomplete = useCallback(
    (item: MathAutocompleteItem | GreekLatexAutocompleteItem) => {
      if (item.kind === "greek") {
        const info = getLatexCommandBeforeCursor(
          rootRef.current,
          cursorRef.current,
        );
        if (!info) return;
        const res = replaceLatexCommandAtCursor(
          rootRef.current,
          cursorRef.current,
          info.length,
          item.symbol,
        );
        commit(res.root, res.cursor, null);
        setAcDismissed(true);
        focusInput();
        return;
      }
      const info = getIdentifierPrefixBeforeCursor(
        rootRef.current,
        cursorRef.current,
      );
      const res = replaceIdentifierWithAutocomplete(
        rootRef.current,
        cursorRef.current,
        info.length,
        item.name,
        item.kind,
        item.arity,
      );
      commit(res.root, res.cursor, null);
      setAcDismissed(true);
      focusInput();
    },
    [commit, focusInput],
  );

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    const mod = e.ctrlKey || e.metaKey;

    // Autocomplete keyboard control (functions & LaTeX Greek commands)
    if (acItems.length > 0 && !mod) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setAcIndex((i) => (i + 1) % acItems.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setAcIndex((i) => (i - 1 + acItems.length) % acItems.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        acceptAutocomplete(acItems[acIndex] ?? acItems[0]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setAcDismissed(true);
        return;
      }
    }

    // Auto-convert exact LaTeX Greek commands (e.g. \alpha, \beta, \sigma, \rho)
    // when followed by space, operator, or delimiter.
    if (!mod && !e.altKey) {
      const cmdInfo = getLatexCommandBeforeCursor(
        rootRef.current,
        cursorRef.current,
      );
      const exactGreek = cmdInfo?.command
        ? GREEK_COMMAND_MAP[cmdInfo.command]
        : undefined;
      if (
        cmdInfo &&
        exactGreek &&
        (e.key === " " ||
          e.key === "+" ||
          e.key === "-" ||
          e.key === "*" ||
          e.key === "/" ||
          e.key === "^" ||
          e.key === "(" ||
          e.key === ")" ||
          e.key === "," ||
          e.key === "|")
      ) {
        e.preventDefault();
        const replaced = replaceLatexCommandAtCursor(
          rootRef.current,
          cursorRef.current,
          cmdInfo.length,
          exactGreek,
        );
        if (e.key === " ") {
          commit(replaced.root, replaced.cursor, null);
        } else if (e.key === ")") {
          commit(
            replaced.root,
            moveCursorRight(replaced.root, replaced.cursor),
            null,
          );
        } else {
          const withNext = insertTextAtCursor(
            replaced.root,
            replaced.cursor,
            e.key,
            null,
          );
          commit(withNext.root, withNext.cursor, null);
        }
        setAcDismissed(true);
        return;
      }
    }

    // Undo / Redo
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) {
        const snap = redoRef.current.pop();
        if (snap) {
          undoRef.current.push({
            root: cloneSequence(rootRef.current),
            cursor: cursorRef.current,
          });
          commit(snap.root, snap.cursor, null, false);
        }
      } else {
        const snap = undoRef.current.pop();
        if (snap) {
          redoRef.current.push({
            root: cloneSequence(rootRef.current),
            cursor: cursorRef.current,
          });
          commit(snap.root, snap.cursor, null, false);
        }
      }
      return;
    }
    if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      const snap = redoRef.current.pop();
      if (snap) {
        undoRef.current.push({
          root: cloneSequence(rootRef.current),
          cursor: cursorRef.current,
        });
        commit(snap.root, snap.cursor, null, false);
      }
      return;
    }
    // Select all
    if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      setSelection({
        anchor: { path: [], index: 0 },
        focus: { path: [], index: rootRef.current.children.length },
      });
      setCursor({ path: [], index: rootRef.current.children.length });
      return;
    }
    // Copy expression text
    if (mod && e.key.toLowerCase() === "c") {
      const { expression } = serializeAst(rootRef.current);
      if (expression && navigator.clipboard) {
        navigator.clipboard.writeText(expression).catch(() => {});
      }
      return;
    }
    // Paste plain expression
    if (mod && e.key.toLowerCase() === "v") {
      return; // handled via onPaste
    }

    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = moveCursorRight(rootRef.current, cursorRef.current);
      if (e.shiftKey) {
        setSelection((prev) => ({
          anchor: prev?.anchor ?? cursorRef.current,
          focus: next,
        }));
      } else {
        setSelection(null);
      }
      setCursor(next);
      setCaretVisible(true);
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      const next = moveCursorLeft(rootRef.current, cursorRef.current);
      if (e.shiftKey) {
        setSelection((prev) => ({
          anchor: prev?.anchor ?? cursorRef.current,
          focus: next,
        }));
      } else {
        setSelection(null);
      }
      setCursor(next);
      setCaretVisible(true);
      return;
    }
    if (e.key === "ArrowUp") {
      const vert = moveCursorVertical(rootRef.current, cursorRef.current, "up");
      if (vert) {
        e.preventDefault();
        setCursor(vert);
        setSelection(null);
        setCaretVisible(true);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      const vert = moveCursorVertical(
        rootRef.current,
        cursorRef.current,
        "down",
      );
      if (vert) {
        e.preventDefault();
        setCursor(vert);
        setSelection(null);
        setCaretVisible(true);
      }
      return;
    }
    if (e.key === "Tab") {
      const nextPh = jumpPlaceholder(
        rootRef.current,
        cursorRef.current,
        e.shiftKey ? -1 : 1,
      );
      if (nextPh) {
        e.preventDefault();
        setCursor(nextPh);
        setSelection(null);
        setCaretVisible(true);
      }
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      const next = { path: [], index: 0 };
      setSelection(
        e.shiftKey
          ? {
              anchor: selectionRef.current?.anchor ?? cursorRef.current,
              focus: next,
            }
          : null,
      );
      setCursor(next);
      setCaretVisible(true);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      const next = { path: [], index: rootRef.current.children.length };
      setSelection(
        e.shiftKey
          ? {
              anchor: selectionRef.current?.anchor ?? cursorRef.current,
              focus: next,
            }
          : null,
      );
      setCursor(next);
      setCaretVisible(true);
      return;
    }
    if (e.key === "Backspace") {
      e.preventDefault();
      const res = deleteBackwardAtCursor(
        rootRef.current,
        cursorRef.current,
        selectionRef.current,
      );
      commit(res.root, res.cursor, null);
      return;
    }
    if (e.key === "Delete") {
      e.preventDefault();
      const res = deleteForwardAtCursor(
        rootRef.current,
        cursorRef.current,
        selectionRef.current,
      );
      commit(res.root, res.cursor, null);
      return;
    }
    if (e.key === ")") {
      // Step out of enclosing parens/function arg instead of inserting literal ")"
      e.preventDefault();
      pendingShiftCaretRef.current = null;
      const next = moveCursorRight(rootRef.current, cursorRef.current);
      setCursor(next);
      setSelection(null);
      setCaretVisible(true);
      return;
    }

    // Superscript via Shift + ^ + ^ (handles US keyboards, dead-key layouts, and single ^ cleanly)
    const now = Date.now();
    const pending = pendingShiftCaretRef.current;
    const isPendingFresh = Boolean(pending && now - pending.at < 1500);
    if (!isPendingFresh) pendingShiftCaretRef.current = null;

    if (e.key === "Shift") {
      return;
    }

    const isCaretDeadKey =
      !mod &&
      !e.altKey &&
      e.key === "Dead" &&
      (e.shiftKey ||
        e.code === "Digit6" ||
        e.code === "Backquote" ||
        e.code === "BracketRight");

    if (isCaretDeadKey) {
      e.preventDefault();
      if (isPendingFresh && pending?.mode === "dead") {
        pendingShiftCaretRef.current = null;
        const res = insertSuperscriptAtCursor(
          rootRef.current,
          cursorRef.current,
        );
        commit(res.root, res.cursor, null);
      } else {
        pendingShiftCaretRef.current = { at: now, mode: "dead" };
      }
      return;
    }

    if (!mod && !e.altKey && e.key === "^^") {
      e.preventDefault();
      pendingShiftCaretRef.current = null;
      const res = insertSuperscriptAtCursor(rootRef.current, cursorRef.current);
      commit(res.root, res.cursor, null);
      return;
    }

    if (!mod && !e.altKey && e.key === "^") {
      e.preventDefault();
      if (isPendingFresh && pending?.mode === "dead") {
        pendingShiftCaretRef.current = null;
        const res = insertSuperscriptAtCursor(
          rootRef.current,
          cursorRef.current,
        );
        commit(res.root, res.cursor, null);
        return;
      }
      const curPathKey = JSON.stringify(cursorRef.current.path);
      if (
        isPendingFresh &&
        pending?.mode === "caret" &&
        e.shiftKey &&
        pending.cursorPathKey === curPathKey
      ) {
        // Absorb the second ^ of Shift + ^ + ^ so it doesn't double-nest an exponent
        pendingShiftCaretRef.current = null;
        return;
      }
      const res = insertTextAtCursor(
        rootRef.current,
        cursorRef.current,
        "^",
        selectionRef.current,
      );
      commit(res.root, res.cursor, null);
      if (e.shiftKey) {
        pendingShiftCaretRef.current = {
          at: now,
          mode: "caret",
          cursorPathKey: JSON.stringify(res.cursor.path),
        };
      } else {
        pendingShiftCaretRef.current = null;
      }
      return;
    }

    pendingShiftCaretRef.current = null;

    if (!mod && !e.altKey && e.key.length === 1) {
      e.preventDefault();
      const res = insertTextAtCursor(
        rootRef.current,
        cursorRef.current,
        e.key,
        selectionRef.current,
      );
      commit(res.root, res.cursor, null);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const raw = e.clipboardData.getData("text");
    if (!raw) return;
    e.preventDefault();
    const text = replaceLatexGreekCommands(raw);
    // If empty expression, parse full math structure nicely
    if (rootRef.current.children.length === 0) {
      const parsed = parseMathJsToAst(text);
      commit(parsed, { path: [], index: parsed.children.length }, null);
      return;
    }
    const res = insertTextAtCursor(
      rootRef.current,
      cursorRef.current,
      text,
      selectionRef.current,
    );
    commit(res.root, res.cursor, null);
  };

  const pointerToCursor = (
    e: ReactPointerEvent<HTMLCanvasElement>,
  ): MathCursor => {
    const canvas = canvasRef.current;
    const layout = layoutRef.current;
    if (!canvas || !layout) return cursorRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return hitTestMathCursor(layout, x, y);
  };

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    focusInput();
    const hit = pointerToCursor(e);
    dragAnchorRef.current = hit;
    setCursor(hit);
    setSelection(null);
    setCaretVisible(true);
    setAcDismissed(false);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const anchor = dragAnchorRef.current;
    if (!anchor) return;
    const hit = pointerToCursor(e);
    setCursor(hit);
    setSelection({ anchor, focus: hit });
  };

  const handleCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragAnchorRef.current = null;
  };

  const isKbActiveForThis = Boolean(kb?.isOpen && kb.activeId === editorId);

  const borderClass = hasError
    ? "border-red-500/70 dark:border-red-400/70"
    : incomplete
      ? "border-amber-500/70 dark:border-amber-400/60"
      : focused
        ? "border-secondary"
        : "border-text/20 dark:border-white/20";

  return (
    <div className={`relative min-w-0 flex-1 ${className}`}>
      <div
        className={`flex items-stretch rounded-sm border bg-primary transition-colors ${borderClass}`}
      >
        <div
          ref={scrollRef}
          onClick={focusInput}
          className="relative flex min-w-0 flex-1 cursor-text items-center overflow-x-auto overflow-y-hidden"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            style={{
              width: canvasDim.fitsContainer ? "100%" : `${canvasDim.width}px`,
              height: `${canvasDim.height}px`,
              display: "block",
            }}
            className="shrink-0 select-none touch-none"
          />
          <input
            ref={hiddenInputRef}
            type="text"
            value=""
            readOnly
            aria-label={ariaLabel}
            onFocus={() => {
              setFocused(true);
              setCaretVisible(true);
              kb?.registerActive(buildHandle());
            }}
            onBlur={() => {
              pendingShiftCaretRef.current = null;
              setFocused(false);
              setSelection(null);
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            className="pointer-events-none absolute h-px w-px opacity-0"
          />
        </div>

        {showKeyboardButton && kb && (
          <button
            type="button"
            tabIndex={-1}
            title={
              isKbActiveForThis ? "Hide math keyboard" : "Open math keyboard"
            }
            aria-label={
              isKbActiveForThis ? "Hide math keyboard" : "Open math keyboard"
            }
            aria-pressed={isKbActiveForThis}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => kb.toggleForEditor(buildHandle())}
            className={`flex shrink-0 items-center justify-center border-l border-text/12 dark:border-white/12 px-1.5 transition-colors cursor-pointer ${
              isKbActiveForThis
                ? "bg-secondary/15 text-secondary dark:text-indigo-300"
                : "text-text/50 hover:bg-text/5 hover:text-text/85 dark:hover:bg-white/10"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 18 14"
              className="h-3.5 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="1" y="1" width="16" height="12" rx="1.5" />
              <path d="M4 4.5h1.5M7.25 4.5h1.5M10.5 4.5H12M13.75 4.5H14" />
              <path d="M4 7.5h1.5M7.25 7.5h1.5M10.5 7.5H12M13.75 7.5H14" />
              <path d="M5 10.5h8" />
            </svg>
          </button>
        )}
      </div>

      {/* Autocomplete dropdown */}
      {acItems.length > 0 && (
        <ul
          role="listbox"
          aria-label={
            latexCmdInfo
              ? "Greek letter suggestions"
              : "Math function suggestions"
          }
          className="absolute left-0 right-0 top-full z-50 mt-0.5 max-h-48 overflow-y-auto rounded-sm border border-text/20 dark:border-white/20 bg-primary shadow-md"
        >
          {acItems.map((item, idx) => {
            const key =
              item.kind === "greek" ? `greek_${item.command}` : item.name;
            return (
              <li
                key={key}
                role="option"
                aria-selected={idx === acIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  acceptAutocomplete(item);
                }}
                onMouseEnter={() => setAcIndex(idx)}
                className={`flex items-center justify-between gap-2 px-2 py-1 text-[11px] cursor-pointer ${
                  idx === acIndex
                    ? "bg-secondary/15 text-text"
                    : "text-text/80 hover:bg-text/5 dark:hover:bg-white/5"
                }`}
              >
                <span className="font-mono font-medium text-secondary dark:text-indigo-300">
                  {item.signature}
                </span>
                <span className="truncate text-[10px] text-text/55">
                  {item.kind === "greek" ? (
                    <>
                      <span className="font-serif italic text-[12px] text-text/90 mr-1.5">
                        {item.symbol}
                      </span>
                      {item.name}
                    </>
                  ) : (
                    item.description
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
