import { solvePdeItem } from "./pdeSolvers"
import type { PdeWorkerRequest, PdeWorkerResponse } from "./pdeWorkerProtocol"

export class PdeWorkerRuntime {
  #activeGenByItem = new Map<string, number>()

  constructor(private readonly post: (msg: PdeWorkerResponse) => void) {}

  handleMessage(req: PdeWorkerRequest): void {
    if (req.type === "cancel") {
      if (req.itemId) {
        const cur = this.#activeGenByItem.get(req.itemId)
        if (req.gen === undefined || cur === req.gen) {
          this.#activeGenByItem.set(req.itemId, (cur ?? 0) + 1)
        }
      } else {
        this.#activeGenByItem.clear()
      }
      return
    }

    const { gen, itemId, item, paramValues, solverHash } = req
    this.#activeGenByItem.set(itemId, gen)

    try {
      const solution = solvePdeItem(item, {
        paramValues,
        solverHash,
        backendUsed: "worker",
        shouldCancel: () => this.#activeGenByItem.get(itemId) !== gen,
        onProgress: (fraction, label, partial) => {
          if (this.#activeGenByItem.get(itemId) !== gen) return
          this.post({ type: "progress", gen, itemId, fraction, label, partial })
        },
      })
      if (this.#activeGenByItem.get(itemId) !== gen) return
      this.post({ type: "done", gen, itemId, solution })
    } catch (err) {
      if (this.#activeGenByItem.get(itemId) !== gen) return
      this.post({
        type: "error",
        gen,
        itemId,
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }
}
