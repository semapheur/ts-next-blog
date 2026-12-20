import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Graphing calculator",
  description:
    "A WebGPU-based interactive 2D graphing calculator with WebGL2 fallback, supporting functions, parametric curves, contours, quiver fields, heatmaps, tangents, and definite integrals.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
