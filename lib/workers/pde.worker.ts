import { PdeWorkerRuntime } from "../graphing/pdeJobRunner"
import type { PdeWorkerRequest } from "../graphing/pdeWorkerProtocol"

const workerScope = self as unknown as {
  postMessage: (message: unknown) => void
  onmessage: ((event: MessageEvent<PdeWorkerRequest>) => void) | null
}

const runtime = new PdeWorkerRuntime((msg) => {
  workerScope.postMessage(msg)
})

workerScope.onmessage = (event: MessageEvent<PdeWorkerRequest>) => {
  runtime.handleMessage(event.data)
}
