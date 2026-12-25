"use client";

import {
  MATH_KEYBOARD_CATEGORIES,
  getTemplatesByCategory,
  type MathKeyboardCategoryId,
} from "lib/mathEditor/mathCatalog";
import { useState } from "react";
import { useMathKeyboard } from "./MathKeyboardContext";

const DIGITS = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", "."];

export default function MathKeyboardTray() {
  const kb = useMathKeyboard();
  const [category, setCategory] = useState<MathKeyboardCategoryId>("arithmetic");

  if (!kb || !kb.isOpen) return null;

  const templates = getTemplatesByCategory(category);
  const disabled = !kb.activeId;

  return (
    <section
      aria-label="On-screen mathematical keyboard"
      className="shrink-0 border-t border-text/15 dark:border-white/15 bg-primary text-text z-20"
    >
      {/* Header strip: category tabs + active target + nav/close */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-text/10 dark:border-white/10 px-2.5 py-1.5 bg-black/[0.02] dark:bg-white/[0.03]">
        <div
          role="tablist"
          aria-label="Math keyboard categories"
          className="flex flex-wrap items-center gap-1"
        >
          {MATH_KEYBOARD_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={cat.label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setCategory(cat.id)}
                className={`rounded-sm px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-secondary text-white"
                    : "text-text/70 hover:bg-text/10 hover:text-text dark:hover:bg-white/10"
                }`}
              >
                {cat.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] ${
              disabled
                ? "border-text/15 text-text/45"
                : kb.activeIncomplete
                  ? "border-amber-500/50 text-amber-600 dark:text-amber-400"
                  : "border-text/15 dark:border-white/15 text-text/70"
            }`}
          >
            <span className="truncate max-w-[160px]">
              {disabled ? "Select an expression" : kb.activeLabel}
            </span>
            {kb.activeHasSelection && (
              <span className="text-secondary dark:text-indigo-300">· sel</span>
            )}
          </span>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={disabled}
              title="Move cursor left"
              aria-label="Cursor left"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => kb.dispatch((h) => h.moveCursor("left"))}
              className="rounded-sm border border-text/15 dark:border-white/15 px-1.5 py-0.5 font-mono text-[11px] text-text/80 hover:bg-text/10 disabled:opacity-35 cursor-pointer"
            >
              ←
            </button>
            <button
              type="button"
              disabled={disabled}
              title="Move cursor right"
              aria-label="Cursor right"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => kb.dispatch((h) => h.moveCursor("right"))}
              className="rounded-sm border border-text/15 dark:border-white/15 px-1.5 py-0.5 font-mono text-[11px] text-text/80 hover:bg-text/10 disabled:opacity-35 cursor-pointer"
            >
              →
            </button>
            <button
              type="button"
              disabled={disabled}
              title="Jump to next placeholder (Tab)"
              aria-label="Next placeholder"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => kb.dispatch((h) => h.jumpPlaceholder(1))}
              className="rounded-sm border border-text/15 dark:border-white/15 px-1.5 py-0.5 font-mono text-[10.5px] text-text/80 hover:bg-text/10 disabled:opacity-35 cursor-pointer"
            >
              □ Tab
            </button>
            <button
              type="button"
              disabled={disabled}
              title="Backspace"
              aria-label="Backspace"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => kb.dispatch((h) => h.backspace())}
              className="rounded-sm border border-text/15 dark:border-white/15 px-1.5 py-0.5 font-mono text-[11px] text-text/80 hover:bg-text/10 disabled:opacity-35 cursor-pointer"
            >
              ⌫
            </button>
            <button
              type="button"
              disabled={disabled}
              title="Clear expression"
              aria-label="Clear expression"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => kb.dispatch((h) => h.clear())}
              className="rounded-sm border border-text/15 dark:border-white/15 px-1.5 py-0.5 font-mono text-[10.5px] text-text/70 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-35 cursor-pointer"
            >
              AC
            </button>
            <button
              type="button"
              title="Hide math keyboard"
              aria-label="Hide math keyboard"
              onMouseDown={(e) => e.preventDefault()}
              onClick={kb.close}
              className="ml-1 rounded-sm px-1.5 py-0.5 text-xs text-text/60 hover:bg-text/10 hover:text-text dark:hover:bg-white/10 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      </div>

      {/* Body: categorized function keys + compact numeric pad */}
      <div className="flex flex-col sm:flex-row gap-2 p-2 max-h-[168px] overflow-y-auto">
        <div className="flex-1 min-w-0 grid grid-cols-[repeat(auto-fill,minmax(62px,1fr))] gap-1 content-start">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              disabled={disabled}
              title={tpl.signature ? `${tpl.title} — ${tpl.signature}` : tpl.title}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => kb.dispatch((h) => h.insertTemplate(tpl))}
              className="flex flex-col items-center justify-center rounded-sm border border-text/15 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.03] px-1.5 py-1 text-[11.5px] font-mono text-text hover:border-secondary/60 hover:bg-secondary/10 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <span className="leading-tight whitespace-nowrap">{tpl.label}</span>
              {tpl.sub && (
                <span className="text-[9px] text-text/45 leading-none mt-0.5">
                  {tpl.sub}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Compact numeric keypad */}
        <div className="shrink-0 grid grid-cols-4 sm:grid-cols-3 gap-1 w-full sm:w-[132px] content-start border-t sm:border-t-0 sm:border-l border-text/10 dark:border-white/10 pt-2 sm:pt-0 sm:pl-2">
          {DIGITS.map((d) => (
            <button
              key={d}
              type="button"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => kb.dispatch((h) => h.insertText(d))}
              className="rounded-sm border border-text/15 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.03] py-1 font-mono text-xs tabular-nums text-text hover:border-secondary/60 hover:bg-secondary/10 disabled:opacity-35 cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            disabled={disabled}
            title="Variable x"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => kb.dispatch((h) => h.insertText("x"))}
            className="rounded-sm border border-text/15 dark:border-white/15 bg-secondary/10 py-1 font-serif italic text-xs text-secondary dark:text-indigo-300 hover:bg-secondary/20 disabled:opacity-35 cursor-pointer"
          >
            x
          </button>
        </div>
      </div>
    </section>
  );
}
