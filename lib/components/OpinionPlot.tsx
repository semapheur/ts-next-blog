"use client";

import { useEffect, useRef } from "react";
import { observer } from "mobx-react-lite";

import SvgTernaryPlot, {
  Opinion,
} from "lib/controller/svgTernaryPlotController";
import StaticSvgPlot from "lib/components/StaticSvgPlot";

const initialState = {
  point: new DOMPoint(1 / 3, 1 / 3, 1 / 3),
  director: 0.5,
};

const opinion = new Opinion(initialState.point, initialState.director);

function OpinionPlot() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const ternaryPlot = useRef<SvgTernaryPlot | null>(null);

  useEffect(() => {
    const wrapper = wrapRef.current;
    if (!ternaryPlot.current && wrapper) {
      ternaryPlot.current = new SvgTernaryPlot(wrapper, initialState);
      ternaryPlot.current.grid();
      ternaryPlot.current.axis();
      ternaryPlot.current.director(undefined, opinion);
      ternaryPlot.current.point(undefined, opinion);

      //return () => {
      //  ternaryRef.current?.cleanup()
      //}
    }
  });

  return (
    <div className="grid h-full grid-rows-2 lg:grid-cols-2 lg:grid-rows-none">
      <div
        ref={wrapRef}
        className="relative h-full w-full bg-primary shadow-inner-l dark:shadow-black/50"
      >
        <ul className="absolute top-2 right-2 rounded-md p-2 text-text shadow-sm">
          <b>Opinion</b>
          <li>
            <b>Belief: </b>
            {opinion.belief.toFixed(2)}
          </li>
          <li>
            <b>Disbelief: </b>
            {opinion.disbelief.toFixed(2)}
          </li>
          <li>
            <b>Uncertainty: </b>
            {opinion.uncertainty.toFixed(2)}
          </li>
          <li>
            <b>Base rate: </b>
            {opinion.baseRate.toFixed(2)}
          </li>
          <li>
            <b>Probability: </b>
            {opinion.probability.toFixed(2)}
          </li>
        </ul>
      </div>
      <StaticSvgPlot
        data={opinion.distribution}
        xAxis={{ scale: "linear", domain: [0, 1] }}
        yAxis={{ scale: "linear" }}
      />
    </div>
  );
}

export default observer(OpinionPlot);
