import { NonlinearSystemWorkerRuntime } from "../graphing/nonlinearSystemJobRunner"
import type { NonlinearWorkerRequest } from "../graphing/nonlinearSystemProtocol"

const workerScope = self as unknown as {
  postMessage: (message: unknown) => void
  onmessage: ((event: MessageEvent<NonlinearWorkerRequest>) => void) | null
}

const runtime = new NonlinearSystemWorkerRuntime((msg) => {
  workerScope.postMessage(msg)
})

workerScope.onmessage = (event: MessageEvent<NonlinearWorkerRequest>) => {
  runtime.handleMessage(event.data)
}
