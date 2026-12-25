"use client";

import type { MathTemplateSpec } from "lib/mathEditor/mathCatalog";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export interface MathEditorHandle {
  id: string;
  label: string;
  hasSelection: boolean;
  incomplete: boolean;
  insertTemplate: (template: MathTemplateSpec) => void;
  insertText: (text: string) => void;
  backspace: () => void;
  deleteForward: () => void;
  moveCursor: (dir: "left" | "right" | "up" | "down" | "home" | "end") => void;
  jumpPlaceholder: (dir: 1 | -1) => void;
  clear: () => void;
  focus: () => void;
}

export interface MathKeyboardContextValue {
  isOpen: boolean;
  activeId: string | null;
  activeLabel: string;
  activeHasSelection: boolean;
  activeIncomplete: boolean;
  registerActive: (handle: MathEditorHandle) => void;
  updateActiveMeta: (id: string, meta: { label: string; hasSelection: boolean; incomplete: boolean }) => void;
  unregister: (id: string) => void;
  toggleForEditor: (handle: MathEditorHandle) => void;
  close: () => void;
  open: () => void;
  dispatch: (action: (handle: MathEditorHandle) => void) => void;
}

const MathKeyboardContext = createContext<MathKeyboardContextValue | null>(null);

export function MathKeyboardProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeLabel, setActiveLabel] = useState("");
  const [activeHasSelection, setActiveHasSelection] = useState(false);
  const [activeIncomplete, setActiveIncomplete] = useState(false);

  const activeHandleRef = useRef<MathEditorHandle | null>(null);

  const registerActive = useCallback((handle: MathEditorHandle) => {
    activeHandleRef.current = handle;
    setActiveId((prev) => (prev === handle.id ? prev : handle.id));
    setActiveLabel((prev) => (prev === handle.label ? prev : handle.label));
    setActiveHasSelection((prev) =>
      prev === handle.hasSelection ? prev : handle.hasSelection,
    );
    setActiveIncomplete((prev) =>
      prev === handle.incomplete ? prev : handle.incomplete,
    );
  }, []);

  const updateActiveMeta = useCallback(
    (id: string, meta: { label: string; hasSelection: boolean; incomplete: boolean }) => {
      if (activeHandleRef.current?.id !== id) return;
      activeHandleRef.current = { ...activeHandleRef.current, ...meta };
      setActiveLabel((prev) => (prev === meta.label ? prev : meta.label));
      setActiveHasSelection((prev) =>
        prev === meta.hasSelection ? prev : meta.hasSelection,
      );
      setActiveIncomplete((prev) =>
        prev === meta.incomplete ? prev : meta.incomplete,
      );
    },
    [],
  );

  const unregister = useCallback((id: string) => {
    if (activeHandleRef.current?.id === id) {
      activeHandleRef.current = null;
      setActiveId(null);
      setActiveLabel("");
      setActiveHasSelection(false);
      setActiveIncomplete(false);
    }
  }, []);

  const toggleForEditor = useCallback((handle: MathEditorHandle) => {
    const sameEditor = activeHandleRef.current?.id === handle.id;
    activeHandleRef.current = handle;
    setActiveId(handle.id);
    setActiveLabel(handle.label);
    setActiveHasSelection(handle.hasSelection);
    setActiveIncomplete(handle.incomplete);
    setIsOpen((prev) => {
      if (sameEditor && prev) return false;
      return true;
    });
    handle.focus();
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const open = useCallback(() => {
    setIsOpen(true);
  }, []);

  const dispatch = useCallback((action: (handle: MathEditorHandle) => void) => {
    const h = activeHandleRef.current;
    if (!h) return;
    action(h);
    h.focus();
  }, []);

  const value = useMemo<MathKeyboardContextValue>(
    () => ({
      isOpen,
      activeId,
      activeLabel,
      activeHasSelection,
      activeIncomplete,
      registerActive,
      updateActiveMeta,
      unregister,
      toggleForEditor,
      close,
      open,
      dispatch,
    }),
    [
      isOpen,
      activeId,
      activeLabel,
      activeHasSelection,
      activeIncomplete,
      registerActive,
      updateActiveMeta,
      unregister,
      toggleForEditor,
      close,
      open,
      dispatch,
    ],
  );

  return (
    <MathKeyboardContext.Provider value={value}>
      {children}
    </MathKeyboardContext.Provider>
  );
}

export function useMathKeyboard(): MathKeyboardContextValue | null {
  return useContext(MathKeyboardContext);
}
