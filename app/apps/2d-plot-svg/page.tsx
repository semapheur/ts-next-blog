import dynamic from "next/dynamic";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "2D plot",
  description: "An SVG-based plotting app for real-valued functions",
};

const Svg2dPlotApp = dynamic(() => import("lib/components/Svg2dPlotApp"));

export default function Page() {
  return <Svg2dPlotApp />;
}
