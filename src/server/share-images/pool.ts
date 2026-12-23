import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants, setPriority } from 'node:os'
import { types } from 'node:util'
import workerSource from 'virtual:share-image-worker'
import type { RenderMessage } from './worker'

type Png = Uint8Array<ArrayBuffer>
/** The picture; null when this data gives none (refused, or it ended the process); 'busy' when nothing can be drawn now. */
export type Drawing = Png | null | 'busy'

type Task = { readonly input: RenderMessage; readonly finish: (drawing: Drawing) => void }
type Drawer = { readonly process: ChildProcess; ready: boolean; task?: Task; limit?: NodeJS.Timeout }

/** The pause after a failed start, doubled by each further one. */
const PAUSE_MS = 1_000
const LONGEST_PAUSE_MS = 60_000
/** How long the data of a drawing that ended the process are not drawn again. */
const REMEMBER_MS = 600_000
/** Drawings use up to 110 MB of heap (400 cards, a map of 1 MB among them). Past this the process ends itself, long before
 * the pod's memory, which it shares with the server, does. */
const HEAP_MB = 256
/** Data remembered for ending the process. The oldest is forgotten first. */
const REMEMBERED = 500

/**
 * The drawing program, in a process of its own: resvg is native code, and an abort in it ends the whole process it runs
 * in, a worker thread's server included. The program comes on stdin, so nothing is written and no path in the built
 * output is needed; packages and assets resolve from the working directory, as in the server.
 */
function startDrawing(program: string): ChildProcess {
  const env: Partial<NodeJS.ProcessEnv> = { NODE_ENV: process.env.NODE_ENV, TZ: process.env.TZ }
  const options: SpawnOptions = {
    // No output: a native error may quote what it was drawing. No settings of the server either: it needs none.
    stdio: ['pipe', 'ignore', 'ignore', 'ipc'], serialization: 'advanced', env: env as NodeJS.ProcessEnv,
  }
  // The shell only forbids a memory dump, which would hold names, and then becomes the Node process itself.
  const child = spawn('/bin/sh', ['-c', `ulimit -c 0; exec "$0" --max-old-space-size=${HEAP_MB} --input-type=commonjs -`, process.execPath], options)
  child.stdin!.on('error', () => {}).end(program)
  try {
    // The pages come first when both want the processor.
    if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL)
  } catch {
    // Gone already: its exit is on the way.
  }
  return child
}

/** One line for the operator, with nothing of the data in it. */
function report(line: { readonly event: string; readonly kind?: string; readonly code: number | null; readonly signal: string | null }) {
  process.stderr.write(JSON.stringify(line) + '\n')
}

const digest = (input: RenderMessage) => createHash('sha256').update(JSON.stringify(input)).digest('hex')

/**
 * One drawing process and the jobs that wait for it. The process may die at any moment: the job it had gets no picture
 * and is remembered for a while, so that the same data does not end it again; those who wait are drawn by the next one.
 * A process that cannot start is tried again after a pause that doubles; until then every job is told at once.
 */
export class ShareWorkerPool {
  private readonly waiting: Task[] = []
  private readonly deadly = new Map<string, number>()
  private drawer: Drawer | null = null
  private failedStarts = 0
  private startAgainAt = 0

  /** `startMs`, `drawMs`: how long a start and one drawing may take. The slowest cards, maps, take about 0.1 s. */
  constructor(private readonly limits: { readonly program?: string; readonly startMs?: number; readonly drawMs?: number } = {}) {}

  run(input: RenderMessage, signal: AbortSignal): Promise<Drawing> {
    if (signal.aborted || this.isDeadly(input)) return Promise.resolve(null)
    if (!this.drawer && Date.now() < this.startAgainAt) return Promise.resolve('busy')
    return new Promise(resolve => {
      const task: Task = {
        input,
        finish: drawing => {
          signal.removeEventListener('abort', leave)
          resolve(drawing)
        },
      }
      // A drawing under way is let finish: it takes less time than a new start would cost the others.
      const leave = () => {
        const index = this.waiting.indexOf(task)
        if (index < 0) return
        this.waiting.splice(index, 1)
        task.finish(null)
      }
      signal.addEventListener('abort', leave, { once: true })
      this.waiting.push(task)
      this.next()
    })
  }

  private next(): void {
    if (!this.drawer) {
      if (this.waiting.length) this.start()
      return
    }
    const drawer = this.drawer
    // One that was just ended, or has lost its channel, will report its exit: the job waits for the next process.
    if (!drawer.ready || drawer.task || drawer.process.killed || !drawer.process.connected) return
    const task = this.waiting.shift()
    if (!task) {
      // Idle: it must not keep a server alive that has closed.
      drawer.process.unref()
      drawer.process.channel?.unref()
      return
    }
    if (this.isDeadly(task.input)) {
      task.finish(null)
      return this.next()
    }
    drawer.task = task
    drawer.process.ref()
    drawer.process.channel?.ref()
    drawer.limit = setTimeout(() => drawer.process.kill('SIGKILL'), this.limits.drawMs ?? 3_000)
    drawer.process.send(task.input)
  }

  private start(): void {
    let drawer: Drawer
    try {
      drawer = { process: startDrawing(this.limits.program ?? workerSource), ready: false }
    } catch {
      return this.startFailed(null, null)
    }
    this.drawer = drawer
    drawer.limit = setTimeout(() => drawer.process.kill('SIGKILL'), this.limits.startMs ?? 10_000)
    drawer.process.on('message', message => {
      clearTimeout(drawer.limit)
      if (!drawer.ready) {
        drawer.ready = true
        this.failedStarts = 0
      }
      const { task } = drawer
      drawer.task = undefined
      task?.finish(types.isUint8Array(message) && types.isArrayBuffer(message.buffer) ? message as Png : null)
      this.next()
    })
    const end = (code: number | null, signal: string | null) => {
      if (this.drawer !== drawer) return
      this.drawer = null
      clearTimeout(drawer.limit)
      if (!drawer.ready) return this.startFailed(code, signal)
      if (drawer.task) {
        this.remember(drawer.task.input)
        report({ event: 'transparenta.share-image.process-died', kind: drawer.task.input.id, code, signal })
        drawer.task.finish(null)
      }
      this.next()
    }
    drawer.process.on('exit', end)
    drawer.process.on('error', () => {
      drawer.process.kill('SIGKILL')
      end(null, null)
    })
  }

  private startFailed(code: number | null, signal: string | null) {
    report({ event: 'transparenta.share-image.start-failed', code, signal })
    this.startAgainAt = Date.now() + Math.min(LONGEST_PAUSE_MS, PAUSE_MS * 2 ** this.failedStarts)
    this.failedStarts += 1
    for (const task of this.waiting.splice(0)) task.finish('busy')
  }

  private remember(input: RenderMessage) {
    this.deadly.set(digest(input), Date.now() + REMEMBER_MS)
    if (this.deadly.size > REMEMBERED) this.deadly.delete(this.deadly.keys().next().value!)
  }

  private isDeadly(input: RenderMessage): boolean {
    if (!this.deadly.size) return false
    const key = digest(input)
    const until = this.deadly.get(key)
    if (until === undefined) return false
    if (Date.now() < until) return true
    this.deadly.delete(key)
    return false
  }
}
