"use client";

import { useEffect, useId, useRef, useState } from "react";
import { RAMPS, rampCss, type RampDef, type RampId } from "lib/graphing/ramp";

interface RampSelectProps {
  value: RampId;
  reverse?: boolean;
  label?: string;
  onChange: (rampId: RampId) => void;
}

export default function RampSelect({
  value,
  reverse = false,
  label = "Colour ramp",
  onChange,
}: RampSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      RAMPS.findIndex((r) => r.id === value),
    ),
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const labelId = useId();
  const listId = useId();

  const selected: RampDef =
    RAMPS.find((r) => r.id === value) ?? RAMPS[0];

  useEffect(() => {
    if (!open) return;
    const idx = RAMPS.findIndex((r) => r.id === value);
    if (idx >= 0) setActiveIndex(idx);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  const commit = (ramp: RampDef) => {
    onChange(ramp.id as RampId);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "Enter" ||
        e.key === " "
      ) {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % RAMPS.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + RAMPS.length) % RAMPS.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(RAMPS.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const target = RAMPS[activeIndex];
      if (target) commit(target);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1">
      <span id={labelId} className="text-[11px] text-text/75">
        {label}
      </span>

      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className="flex w-full min-w-0 items-center justify-between gap-2.5 rounded-sm border border-text/20 dark:border-white/20 bg-primary px-2.5 py-1.5 text-left text-xs text-text cursor-pointer hover:border-text/35 dark:hover:border-white/35 focus-visible:outline-2 focus-visible:outline-secondary transition-colors"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-3.5 w-[4.5rem] shrink-0 rounded-[0.2rem] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.22)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)]"
            style={{ background: rampCss(selected, reverse) }}
          />
          <span className="truncate whitespace-nowrap">{selected.name}</span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className={`h-3 w-3 shrink-0 text-text/55 transition-transform duration-150 ${
            open ? "rotate-180" : ""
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

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          tabIndex={-1}
          onKeyDown={handleKeyDown}
          className="absolute left-0 right-0 top-full z-40 mt-1 max-h-64 overflow-y-auto rounded-[0.375rem] border border-text/35 dark:border-white/35 bg-primary p-1 shadow-lg"
        >
          {RAMPS.map((r, idx) => {
            const isSelected = r.id === value;
            const isActive = idx === activeIndex;
            return (
              <li
                key={r.id}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => commit(r)}
                className={`flex items-center gap-2.5 rounded-[0.25rem] px-2 py-1.5 text-xs cursor-pointer transition-colors ${
                  isActive
                    ? "bg-text/10 dark:bg-white/12"
                    : "hover:bg-text/8 dark:hover:bg-white/10"
                } ${isSelected ? "font-semibold text-text" : "text-text/85"}`}
              >
                <span
                  aria-hidden="true"
                  className="h-3.5 w-[4.5rem] shrink-0 rounded-[0.2rem] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.22)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)]"
                  style={{ background: rampCss(r, reverse) }}
                />
                <span className="truncate whitespace-nowrap">{r.name}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
