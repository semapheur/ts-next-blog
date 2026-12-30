"use client"

import type {
  BivariateIntegrationBounds,
  BivariateIntegrationHandle,
  BivariateIntegrationResult,
} from "../../graphing/bivariateIntegration"
import type { ExplicitSurfaceIntegrationConfig3D } from "../../graphing/plot3dTypes"
import { ScalarIntegrationPanel } from "./ScalarCalculusPanels"

export default function ScalarIntegration2DControls({
  itemId,
  integration,
  result,
  defaultBounds,
  selectedHandle = null,
  onChange,
  onSelectHandle,
}: {
  itemId: string
  integration?: ExplicitSurfaceIntegrationConfig3D
  result?: BivariateIntegrationResult
  defaultBounds?: BivariateIntegrationBounds
  selectedHandle?: BivariateIntegrationHandle | null
  onChange: (next: ExplicitSurfaceIntegrationConfig3D) => void
  onSelectHandle?: (handle: BivariateIntegrationHandle | null) => void
}) {
  return (
    <ScalarIntegrationPanel
      integration={integration}
      defaultBounds={defaultBounds}
      lineResult={result?.line}
      doubleResult={result?.double}
      surfaceResult={result?.surface}
      onChange={onChange}
      selectedLineVertexIndex={
        selectedHandle?.kind === "lineVertex" && selectedHandle.itemId === itemId
          ? selectedHandle.index
          : null
      }
      selectedDoubleVertexIndex={
        selectedHandle?.kind === "doublePolyVertex" &&
        selectedHandle.itemId === itemId
          ? selectedHandle.index
          : null
      }
      selectedSurfaceVertexIndex={
        selectedHandle?.kind === "surfacePolyVertex" &&
        selectedHandle.itemId === itemId
          ? selectedHandle.index
          : null
      }
      onSelectVertex={(kind, index) =>
        onSelectHandle?.({
          kind:
            kind === "line"
              ? "lineVertex"
              : kind === "double"
                ? "doublePolyVertex"
                : "surfacePolyVertex",
          itemId,
          index,
        })
      }
      show3dSurfaceOptions={false}
    />
  )
}
