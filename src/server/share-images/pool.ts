import { types } from 'node:util'
import { Worker } from 'node:worker_threads'
import workerSource from 'virtual:share-image-worker'
import type { RenderMessage } from './worker'

type Png = Uint8Array<ArrayBuffer>
type Task = {
  readonly input: RenderMessage
  readonly finish: (png: Png | null) => void
}

type Slot = { readonly worker: Worker; task?: Task; retiring: boolean }

/** A timed-out native call can keep running until terminate settles. Its slot stays occupied until exit. */
export class ShareWorkerPool {
  private readonly slots = new Set<Slot>()
  private readonly queue: Task[] = []

  constructor(private readonly size = 1, private readonly queueLimit = 2,
    private readonly spawn = () => new Worker(workerSource, { eval: true, execArgv: [] })) {}

  run(input: RenderMessage, signal: AbortSignal): Promise<Png | null> {
    if (signal.aborted) return Promise.resolve(null)
    const busy = this.slots.size >= this.size && [...this.slots].every(slot => slot.task || slot.retiring)
    if (busy && this.queue.length >= this.queueLimit) return Promise.resolve(null)
    return new Promise(resolve => {
      const abort = () => {
        const index = this.queue.indexOf(task)
        if (index >= 0) this.queue.splice(index, 1)
        const slot = [...this.slots].find(item => item.task === task)
        if (slot) this.retire(slot)
        else task.finish(null)
      }
      const task: Task = {
        input,
        finish: png => {
          signal.removeEventListener('abort', abort)
          resolve(png)
        },
      }
      signal.addEventListener('abort', abort, { once: true })
      this.queue.push(task)
      this.pump()
    })
  }

  private retire(slot: Slot) {
    if (slot.retiring) return
    slot.retiring = true
    slot.task?.finish(null)
    slot.task = undefined
    void slot.worker.terminate()
  }

  private open(): Slot {
    const worker = this.spawn()
    const slot: Slot = { worker, retiring: false }
    this.slots.add(slot)
    worker.on('message', (png: unknown) => {
      if (slot.retiring || !slot.task) return
      slot.task.finish(types.isUint8Array(png) && types.isArrayBuffer(png.buffer) ? png as Png : null)
      slot.task = undefined
      worker.unref()
      this.pump()
    })
    worker.on('error', () => this.retire(slot))
    worker.on('exit', () => {
      slot.task?.finish(null)
      this.slots.delete(slot)
      this.pump()
    })
    return slot
  }

  private pump() {
    while (this.queue.length) {
      let slot = [...this.slots].find(item => !item.task && !item.retiring)
      if (!slot && this.slots.size >= this.size) return
      const task = this.queue.shift()!
      try {
        slot ??= this.open()
        slot.task = task
        slot.worker.ref()
        slot.worker.postMessage(task.input)
      } catch {
        if (slot) this.retire(slot)
        else task.finish(null)
      }
    }
  }
}
