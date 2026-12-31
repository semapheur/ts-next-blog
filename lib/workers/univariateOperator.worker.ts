import { UnivariateWorkerRuntime } from "../graphing/univariateOperatorJobRunner";
import type { OperatorWorkerRequest } from "../graphing/univariateWorkerProtocol";

const workerScope = self as unknown as {
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<OperatorWorkerRequest>) => void) | null;
};

const runtime = new UnivariateWorkerRuntime((msg, transfer) => {
  if (transfer && transfer.length > 0) {
    workerScope.postMessage(msg, transfer);
  } else {
    workerScope.postMessage(msg);
  }
});

workerScope.onmessage = (event: MessageEvent<OperatorWorkerRequest>) => {
  runtime.handleMessage(event.data);
};
