import { DiscreteMapWorkerRuntime } from "../graphing/discreteMapJobRunner"
import type {
  DiscreteMapWorkerRequest,
  DiscreteMapWorkerResponse,
} from "../graphing/discreteMapWorkerProtocol"

const workerScope = self as unknown as {
  postMessage: (message: DiscreteMapWorkerResponse, transfer?: Transferable[]) => void
  onmessage: ((event: MessageEvent<DiscreteMapWorkerRequest>) => void) | null
}

const runtime = new DiscreteMapWorkerRuntime((msg, transfer) => {
  if (transfer && transfer.length > 0) {
    workerScope.postMessage(msg, transfer)
  } else {
    workerScope.postMessage(msg)
  }
})

workerScope.onmessage = (event: MessageEvent<DiscreteMapWorkerRequest>) => {
  runtime.handleMessage(event.data)
}
