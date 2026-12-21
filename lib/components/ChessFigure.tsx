"use client";
import { useEffect, useRef, useState } from "react";
import { SvgChess } from "lib/controller/svgChessController";

interface Props {
  fen: string;
  caption: string;
  showCoverage?: boolean;
}

export default function ChessFigure({
  fen,
  caption,
  showCoverage: initialShowCoverage = false,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SvgChess | null>(null);
  const [showCoverage, setShowCoverage] = useState(initialShowCoverage);

  useEffect(() => {
    const wrapper = wrapRef.current;
    if (!wrapper) return;

    if (!svgRef.current) {
      svgRef.current = new SvgChess(
        wrapper,
        undefined,
        undefined,
        initialShowCoverage,
      );
    }
    svgRef.current.boardPosition(fen);
  }, [fen, initialShowCoverage]);

  useEffect(() => {
    svgRef.current?.setShowCoverage(showCoverage);
  }, [showCoverage]);

  return (
    <figure className="relative">
      <div ref={wrapRef} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <figcaption
          className="m-0 before:font-bold before:[counter-increment:fig]
          before:content-['Figure_'_counter(fig)_':_']"
        >
          {caption}
        </figcaption>
        <label className="inline-flex cursor-pointer select-none items-center gap-2 rounded border border-text/20 px-2.5 py-1 text-text text-xs hover:border-secondary">
          <input
            type="checkbox"
            checked={showCoverage}
            onChange={(e) => setShowCoverage(e.target.checked)}
            className="accent-secondary"
          />
          <span>Show square coverage</span>
        </label>
      </div>
    </figure>
  );
}
