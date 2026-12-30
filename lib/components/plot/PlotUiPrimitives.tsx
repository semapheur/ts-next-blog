"use client";

import { CrossIcon } from "lib/utils/icons";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function PlotSection({
  title,
  defaultOpen = true,
  summary,
  right,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  summary?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-text/12 dark:border-white/12">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-text/75 hover:text-text transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary rounded-sm"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className={`h-3 w-3 shrink-0 text-text/50 transition-transform duration-150 ${
              open ? "rotate-90" : ""
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4.5 2.5 8 6l-3.5 3.5" />
          </svg>
          <span className="truncate whitespace-nowrap">{title}</span>
          {summary !== undefined && (
            <span className="ml-auto font-mono text-[10.5px] font-normal normal-case tracking-normal text-text/50 tabular-nums shrink-0">
              {summary}
            </span>
          )}
        </button>
        {right && <div className="shrink-0">{right}</div>}
      </div>
      {open && (
        <div className="px-3 pb-3 pt-0.5 flex flex-col gap-2.5">{children}</div>
      )}
    </div>
  );
}

export function PlotSegmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = "sm",
  variant = "subtle",
  fullWidth = true,
}: {
  value: T;
  options: Array<{ value: T; label: string; title?: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: "xs" | "sm";
  variant?: "subtle" | "solid" | "accent";
  fullWidth?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-0.5 rounded-sm border border-text/15 dark:border-white/15 bg-text/4 dark:bg-white/5 p-0.5 ${
        fullWidth ? "w-full" : "shrink-0"
      }`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const activeClasses =
          variant === "accent"
            ? "bg-secondary text-white shadow-xs"
            : variant === "solid"
              ? "bg-text text-primary dark:bg-white dark:text-stone-900 shadow-xs"
              : "bg-primary text-text shadow-xs dark:bg-white/15";
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.title}
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`${
              fullWidth ? "flex-1" : "shrink-0"
            } whitespace-nowrap rounded-[0.2rem] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
              size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
            } ${
              active
                ? activeClasses
                : "text-text/65 hover:text-text hover:bg-text/4 dark:hover:bg-white/6"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function PlotColorSwatch({
  color,
  onChange,
  label,
}: {
  color: string;
  onChange: (hex: string) => void;
  label: string;
}) {
  return (
    <label
      title={label}
      className="relative h-4.5 w-4.5 shrink-0 cursor-pointer overflow-hidden rounded-full border border-text/25 dark:border-white/25"
      style={{ backgroundColor: color }}
    >
      <input
        type="color"
        aria-label={label}
        value={color}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

export function PlotVisibilityButton({
  visible,
  onToggle,
  label,
}: {
  visible: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-pressed={visible}
      title={visible ? "Hide" : "Show"}
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
        visible
          ? "text-text/80 hover:bg-text/10 dark:hover:bg-white/10"
          : "text-text/35 hover:bg-text/10 dark:hover:bg-white/10"
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {visible ? (
          <>
            <path d="M1.5 8s2.5-4.2 6.5-4.2S14.5 8 14.5 8s-2.5 4.2-6.5 4.2S1.5 8 1.5 8Z" />
            <circle cx="8" cy="8" r="1.9" />
          </>
        ) : (
          <>
            <path d="M2 2l12 12" />
            <path d="M6.2 4.1A6.6 6.6 0 0 1 8 3.8c4 0 6.5 4.2 6.5 4.2a11.3 11.3 0 0 1-2.2 2.6" />
            <path d="M9.8 11.9a6.6 6.6 0 0 1-1.8.3c-4 0-6.5-4.2-6.5-4.2a11.7 11.7 0 0 1 2.7-3" />
          </>
        )}
      </svg>
    </button>
  );
}

export function PlotRemoveButton({
  onClick,
  label,
}: {
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-text/50 hover:bg-text/10 hover:text-red-600 dark:hover:bg-white/10 dark:hover:text-red-400 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
    >
      <CrossIcon className="h-3.5 w-3.5 stroke-current" />
    </button>
  );
}

export function PlotMoveButtons({
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  label,
}: {
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  label: string;
}) {
  return (
    <div className="flex shrink-0 items-center">
      <button
        type="button"
        onClick={onMoveUp}
        disabled={!canMoveUp}
        aria-label={`Move ${label} up (draw earlier)`}
        title="Move up (draw earlier / underneath)"
        className={`flex h-6 w-4.5 shrink-0 items-center justify-center rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-secondary ${
          canMoveUp
            ? "cursor-pointer text-text/55 hover:bg-text/10 hover:text-text dark:hover:bg-white/10"
            : "cursor-not-allowed text-text/20 dark:text-white/20"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className="h-3 w-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 7.5 6 4l3.5 3.5" />
        </svg>
      </button>
      <button
        type="button"
        onClick={onMoveDown}
        disabled={!canMoveDown}
        aria-label={`Move ${label} down (draw later)`}
        title="Move down (draw later / on top)"
        className={`flex h-6 w-4.5 shrink-0 items-center justify-center rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-secondary ${
          canMoveDown
            ? "cursor-pointer text-text/55 hover:bg-text/10 hover:text-text dark:hover:bg-white/10"
            : "cursor-not-allowed text-text/20 dark:text-white/20"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className="h-3 w-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
    </div>
  );
}

export function PlotExpandButton({
  expanded,
  onToggle,
  closedLabel = "Edit",
  openLabel = "Done",
}: {
  expanded: boolean;
  onToggle: () => void;
  closedLabel?: string;
  openLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className={`inline-flex h-6 shrink-0 items-center gap-0.5 rounded-sm px-1.5 text-[10.5px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary ${
        expanded
          ? "bg-text/10 text-text dark:bg-white/15"
          : "text-text/60 hover:bg-text/10 hover:text-text dark:hover:bg-white/10"
      }`}
    >
      <span>{expanded ? openLabel : closedLabel}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 12 12"
        className={`h-2.5 w-2.5 transition-transform duration-150 ${
          expanded ? "rotate-180" : ""
        }`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
    </button>
  );
}

export function PlotNumField({
  label,
  value,
  step = 0.5,
  min,
  max,
  onChange,
  inline = false,
}: {
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onChange: (n: number) => void;
  inline?: boolean;
}) {
  const formatDraft = (n: number) =>
    Number.isFinite(n) ? String(Number(n.toFixed(4))) : "0";
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatDraft(value));
  const displayValue = focused ? draft : formatDraft(value);

  return (
    <label
      className={
        inline
          ? "flex min-w-0 items-center gap-1.5"
          : "flex min-w-0 flex-1 flex-col gap-0.5"
      }
    >
      <span className="whitespace-nowrap shrink-0 text-[10.5px] text-text/65">
        {label}
      </span>
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={displayValue}
        onFocus={() => {
          setFocused(true);
          setDraft(formatDraft(value));
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number.parseFloat(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="w-full min-w-0 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-1.5 py-1 font-mono text-[11px] tabular-nums text-text focus-visible:border-secondary focus-visible:outline-none"
      />
    </label>
  );
}

export function PlotAddMenu<T extends string>({
  options,
  onSelect,
  buttonLabel = "+ Add",
  optionToggle,
}: {
  options: Array<{ kind: T; label: string }>;
  onSelect: (kind: T) => void;
  buttonLabel?: string;
  optionToggle?: {
    targetKind: T;
    label: string;
    title?: string;
    onSelectWithToggle: (checked: boolean) => void;
  };
}) {
  const [open, setOpen] = useState(false);
  const [toggleChecked, setToggleChecked] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="whitespace-nowrap rounded-sm border border-text/20 dark:border-white/20 px-2 py-0.5 text-[11px] font-medium text-text/85 hover:border-text/35 hover:bg-text/5 dark:hover:bg-white/10 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-secondary"
      >
        {buttonLabel}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 w-56 rounded-sm border border-text/25 dark:border-white/25 bg-primary p-1 shadow-lg"
        >
          {options.map((opt) => {
            const hasToggle =
              optionToggle && optionToggle.targetKind === opt.kind;
            if (!hasToggle) {
              return (
                <button
                  key={opt.kind}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onSelect(opt.kind);
                  }}
                  className="block w-full rounded-[0.2rem] px-2.5 py-1.5 text-left text-xs text-text/85 hover:bg-text/10 dark:hover:bg-white/10 cursor-pointer transition-colors"
                >
                  {opt.label}
                </button>
              );
            }
            return (
              <div
                key={opt.kind}
                className="flex items-center justify-between gap-1.5 rounded-[0.2rem] px-1 py-0.5 hover:bg-text/5 dark:hover:bg-white/5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    optionToggle.onSelectWithToggle(toggleChecked);
                    setToggleChecked(false);
                  }}
                  className="min-w-0 flex-1 rounded-[0.2rem] px-1.5 py-1 text-left text-xs text-text/85 hover:bg-text/10 dark:hover:bg-white/10 cursor-pointer transition-colors"
                >
                  {toggleChecked ? "Function y′(x) (ODE)" : opt.label}
                </button>
                <label
                  title={optionToggle.title}
                  onClick={(e) => e.stopPropagation()}
                  className="flex shrink-0 items-center gap-1 rounded-[0.2rem] border border-text/15 dark:border-white/15 px-1.5 py-0.5 text-[10px] font-medium text-text/75 hover:bg-text/10 dark:hover:bg-white/10 cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={toggleChecked}
                    onChange={(e) => setToggleChecked(e.target.checked)}
                    className="h-3 w-3 accent-secondary cursor-pointer"
                  />
                  <span>{optionToggle.label}</span>
                </label>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
