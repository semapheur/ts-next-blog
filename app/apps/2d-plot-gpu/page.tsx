"use client";

import dynamic from "next/dynamic";

const Gpu2dPlotApp = dynamic(() => import("lib/components/Gpu2dPlotApp"), {
  ssr: false,
});

export default function Page() {
  return <Gpu2dPlotApp />;
}
