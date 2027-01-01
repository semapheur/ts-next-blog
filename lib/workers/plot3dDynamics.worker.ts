import { Plot3dDynamicsWorkerRuntime } from "../graphing/plot3dDynamicsJobRunner"
import type { Dynamics3DWorkerRequest } from "../graphing/plot3dDynamicsWorkerProtocol"

const workerScope = self as unknown as {
  postMessage: (message: unknown) => void
  onmessage: ((event: MessageEvent<Dynamics3DWorkerRequest>) => void) | null
}

const runtime = new Plot3dDynamicsWorkerRuntime((msg) => {
  workerScope.postMessage(msg)
})

workerScope.onmessage = (event: MessageEvent<Dynamics3DWorkerRequest>) => {
  runtime.handleMessage(event.data)
}
