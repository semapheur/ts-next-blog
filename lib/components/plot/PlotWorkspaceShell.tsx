"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

interface PlotWorkspaceShellProps {
  title: string;
  subtitle?: string;
  panelOpen: boolean;
  onTogglePanel: () => void;
  toolbarOpen: boolean;
  onToggleToolbar: () => void;
  toolbar?: ReactNode;
  viewportHint?: string;
  sidebar: ReactNode;
  viewport: ReactNode;
  dockedBottom?: ReactNode;
  initialSidebarWidth?: number;
  minSidebarWidth?: number;
  maxSidebarWidth?: number;
  className?: string;
}

export default function PlotWorkspaceShell({
  title,
  subtitle,
  panelOpen,
  onTogglePanel,
  toolbarOpen,
  onToggleToolbar,
  toolbar,
  viewportHint,
  sidebar,
  viewport,
  dockedBottom,
  initialSidebarWidth = 336,
  minSidebarWidth = 250,
  maxSidebarWidth = 560,
  className = "",
}: PlotWorkspaceShellProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sidebarWidth, setSidebarWidth] = useState(initialSidebarWidth);
  const [isDragging, setIsDragging] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);

  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);

  useEffect(() => {
    const update = () => {
      setIsDesktop(!window.matchMedia("(max-width: 767px)").matches);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const clampSidebarWidth = useCallback(
    (nextWidth: number) => {
      const containerWidth = containerRef.current?.clientWidth ?? 1200;
      const maxAllowed = Math.max(
        minSidebarWidth,
        Math.min(maxSidebarWidth, containerWidth - 280),
      );
      return Math.max(minSidebarWidth, Math.min(maxAllowed, nextWidth));
    },
    [maxSidebarWidth, minSidebarWidth],
  );

  const handleDividerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDesktop) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startWidth: sidebarWidth,
    };
    setIsDragging(true);
  };

  const handleDividerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    setSidebarWidth(clampSidebarWidth(drag.startWidth + dx));
  };

  const handleDividerPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStartRef.current = null;
    setIsDragging(false);
  };

  return (
    <main
      className={`flex flex-1 min-h-0 w-full flex-col overflow-hidden bg-primary text-text ${className}`}
    >
      {toolbarOpen && toolbar && (
        <header className="shrink-0 border-b border-text/15 dark:border-white/15 bg-primary z-20">
          {toolbar}
        </header>
      )}

      <div
        ref={containerRef}
        className="relative flex flex-1 min-h-0 w-full flex-col md:flex-row overflow-hidden"
      >
        {panelOpen && (
          <>
            <div
              className="group/sidebar relative z-20 flex shrink-0 flex-col border-b md:border-b-0 border-text/15 dark:border-white/15 bg-primary max-h-[45vh] md:max-h-none"
              style={isDesktop ? { width: sidebarWidth } : undefined}
            >
              <aside
                aria-label="Graph controls"
                className="flex h-full min-h-0 flex-col overflow-hidden bg-black/[0.015] dark:bg-white/[0.02]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-text/12 dark:border-white/12 px-3 py-2 shrink-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <h1 className="truncate text-sm font-semibold tracking-tight text-text">
                      {title}
                    </h1>
                    {subtitle && (
                      <span className="shrink-0 rounded-sm border border-text/15 dark:border-white/15 px-1.5 py-0.5 text-[10px] font-medium text-text/65">
                        {subtitle}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={onTogglePanel}
                      aria-expanded={panelOpen}
                      aria-label="Collapse controls panel"
                      title="Collapse controls panel"
                      className="flex h-6 w-6 items-center justify-center rounded-sm text-text/65 hover:bg-text/10 hover:text-text dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M9.5 3.5 5 8l4.5 4.5" />
                        <path d="M12.5 3.5 8 8l4.5 4.5" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto">{sidebar}</div>
              </aside>
            </div>

            {/* Resizable split divider (desktop horizontal) */}
            <div
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label="Resize controls panel"
              aria-valuemin={minSidebarWidth}
              aria-valuemax={maxSidebarWidth}
              aria-valuenow={Math.round(sidebarWidth)}
              onPointerDown={handleDividerPointerDown}
              onPointerMove={handleDividerPointerMove}
              onPointerUp={handleDividerPointerUp}
              onPointerCancel={handleDividerPointerUp}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  setSidebarWidth((w) => clampSidebarWidth(w - 16));
                } else if (e.key === "ArrowRight") {
                  e.preventDefault();
                  setSidebarWidth((w) => clampSidebarWidth(w + 16));
                }
              }}
              className={`hidden md:flex relative z-20 w-1.5 -ml-[3px] shrink-0 cursor-col-resize items-center justify-center border-l border-text/15 dark:border-white/15 select-none touch-none transition-colors focus-visible:outline-2 focus-visible:outline-secondary ${
                isDragging
                  ? "bg-secondary/30"
                  : "hover:bg-secondary/20"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-8 w-0.5 rounded-full transition-colors ${
                  isDragging
                    ? "bg-secondary"
                    : "bg-text/20 group-hover:bg-text/40"
                }`}
              />
            </div>
          </>
        )}

        {/* Right column: viewport + optional docked bottom tray (math keyboard) */}
        <div className="flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden bg-primary">
          <section
            key="viewport"
            aria-label="Interactive graph viewport"
            className="relative flex-1 min-w-0 min-h-[220px] overflow-hidden bg-primary"
          >
            {viewport}

            {/* Top-left viewport overlay: collapsed Toolbar toggle + mode hint banner */}
            {((toolbar && !toolbarOpen) || viewportHint) && (
              <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-30 flex flex-wrap items-center gap-2">
                {toolbar && !toolbarOpen && (
                  <button
                    type="button"
                    onClick={onToggleToolbar}
                    aria-expanded={false}
                    aria-label="Show top toolbar"
                    title="Show top toolbar"
                    className="pointer-events-auto inline-flex items-center gap-1.5 rounded-sm border border-text/20 dark:border-white/20 bg-primary/92 px-2.5 py-1 text-xs font-medium text-text/85 shadow-sm backdrop-blur-sm hover:bg-primary hover:text-text whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 12 12"
                      className="h-3 w-3 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M2.5 4.5 6 8l3.5-3.5" />
                    </svg>
                    <span>Toolbar</span>
                  </button>
                )}
                {viewportHint && (
                  <div className="pointer-events-none max-w-[min(28rem,calc(100%-1.5rem))] rounded-sm border border-text/15 dark:border-white/15 bg-primary/88 px-2.5 py-1 text-[11.5px] text-text/85 shadow-xs backdrop-blur-sm">
                    {viewportHint}
                  </div>
                )}
              </div>
            )}

            {/* Reopen handle when sidebar is collapsed */}
            {!panelOpen && (
              <div className="absolute left-2.5 bottom-2.5 z-30 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePanel}
                  aria-expanded={false}
                  aria-label="Expand controls panel"
                  className="flex items-center gap-1.5 rounded-sm border border-text/20 dark:border-white/20 bg-primary/92 px-2.5 py-1 text-xs font-medium text-text/85 shadow-sm backdrop-blur-sm hover:bg-primary hover:text-text cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6.5 3.5 11 8l-4.5 4.5" />
                    <path d="M3.5 3.5 8 8l-4.5 4.5" />
                  </svg>
                  <span>Controls</span>
                </button>
              </div>
            )}
          </section>
          {dockedBottom}
        </div>
      </div>
    </main>
  );
}
