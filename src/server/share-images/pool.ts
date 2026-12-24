import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { createHash } from 'node:crypto'
import type { Socket } from 'node:net'
import { constants, setPriority } from 'node:os'
import workerSource from 'virtual:share-image-worker'
import type { CardId } from './registry'
import type { RenderMessage } from './worker'

type Png = Uint8Array<ArrayBuffer>
/** The picture; null when these data give none (refused, or known to end the process); 'busy' when it cannot be drawn now. */
export type Drawing = Png | null | 'busy'

/** `text` is what is sent: the service names a kept picture by the same words, so nothing is drawn that its name lacks. */
type Task = { readonly kind: CardId; readonly text: string; readonly finish: (drawing: Drawing) => void }
/** `awaited`: the number of the job whose answer is due; 0 while the process starts, null while it is idle. */
type Drawer = { readonly process: ChildProcess; readonly channel?: Socket; awaited: number | null; task?: Task; limit?: NodeJS.Timeout }

/** The pause after a failed start, doubled by each further one. */
const PAUSE_MS = 1_000
const LONGEST_PAUSE_MS = 60_000
/** How long the data of a drawing that ended the process are remembered. */
const REMEMBER_MS = 600_000
/** The signals of a process that ended by its own fault. Any other end may be ours, or the machine's. */
const OWN_FAULT: ReadonlySet<string | null> = new Set(['SIGABRT', 'SIGSEGV', 'SIGILL', 'SIGBUS', 'SIGFPE'])
/** So many deaths in a row over one kind of card, and that kind pauses: it may not keep the others from being drawn. */
const KIND_DEATHS = 3
const KIND_PAUSE_MS = 30_000
/** Drawings use up to 110 MB of heap (400 cards, a map of 1 MB among them). Past this the process ends itself, long before
 * the pod's memory, which it shares with the server, does. */
const HEAP_MB = 256
/** The memory of the whole process, native memory included; it stays under 350 MB over thousands of cards. */
const MEMORY_MB = 600
const HEAD_BYTES = 12
/** The longest answer taken; a card has at most 0.2 MB. */
const LARGEST_PNG = 8 * 1024 * 1024
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

/** No drawing process outlives the server, not even one that hangs. (One whose server was killed ends with its channel.) */
const running = new Set<ChildProcess>()
process.on('exit', () => { for (const child of running) child.kill('SIGKILL') })

/**
 * The drawing program, in a process of its own: resvg is native code, and an abort in it ends the whole process it runs
 * in, a worker thread's server included. The program comes on stdin, so nothing is written and no path in the built
 * output is needed; packages and assets resolve from the working directory, as in the server. Jobs and answers cross on
 * a plain pipe: Node's own channel throws into the server on bytes it cannot read.
 */
function startDrawing(program: string): ChildProcess {
  const env: Partial<NodeJS.ProcessEnv> = { NODE_ENV: process.env.NODE_ENV, TZ: process.env.TZ }
  const options: SpawnOptions = {
    // No output: a native error may quote what it was drawing. No settings of the server either: it needs none.
    stdio: ['pipe', 'ignore', 'ignore', 'pipe'], env: env as NodeJS.ProcessEnv,
  }
  // The shell only forbids a memory dump, which would hold names, and then becomes the Node process itself.
  const child = spawn('/bin/sh', ['-c', `ulimit -c 0; exec "$0" --max-old-space-size=${HEAP_MB} --input-type=commonjs -`, process.execPath], options)
  // A start that failed is told by an `error` event, and leaves the child without its streams.
  child.on('error', () => {})
  child.stdin?.on('error', () => {}).end(program)
  if (!child.pid) return child
  running.add(child)
  child.on('exit', () => running.delete(child))
  try {
    // The pages come first when both want the processor.
    setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL)
  } catch {
    // Gone already: its exit is on the way.
  }
  return child
}

/** One line for the operator, with nothing of the data in it. */
function report(line: { readonly event: string; readonly kind?: string; readonly code?: number | null; readonly signal?: string | null }) {
  process.stderr.write(JSON.stringify(line) + '\n')
}

const digest = (text: string) => createHash('sha256').update(text).digest('hex')

/**
 * One drawing process and the jobs that wait for it. The process may die at any moment: its job is told to ask again, and
 * those who wait are drawn by the next one. Data that ended it are not drawn again for a while (`died`), a kind of card
 * that ends it again and again pauses, and a process that cannot start is tried again after a pause that doubles.
 */
export class ShareWorkerPool {
  private readonly waiting: Task[] = []
  /** By the digest of the data: how often they ended the process, whether it ever ended by its own fault, and until when that counts. */
  private readonly deadly = new Map<string, { readonly deaths: number; readonly ownFault: boolean; readonly until: number }>()
  /** By the kind of card: the deaths in a row over it, and until when it pauses. */
  private readonly kinds = new Map<CardId, { readonly deaths: number; readonly until: number }>()
  private drawer: Drawer | null = null
  private jobs = 0
  private failedStarts = 0
  private startAgainAt = 0

  /** `startMs`, `drawMs`: how long a start and one drawing may take; the slowest cards, maps, take about 0.1 s. */
  constructor(private readonly limits: { readonly program?: string; readonly startMs?: number; readonly drawMs?: number; readonly remembered?: number } = {}) {}

  run(input: RenderMessage, signal: AbortSignal): Promise<Drawing> {
    if (signal.aborted) return Promise.resolve(null)
    let text: string
    try {
      text = JSON.stringify(input)
    } catch {
      return Promise.resolve('busy')
    }
    const refusal = this.refusal(input.id, text)
    if (refusal !== undefined) return Promise.resolve(refusal)
    if (!this.drawer && performance.now() < this.startAgainAt) return Promise.resolve('busy')
    return new Promise(resolve => {
      const task: Task = {
        kind: input.id, text,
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

  /**
   * The answer to a job that is not drawn: null for data known to break the process; 'busy' for data it was only killed over
   * twice (a machine under load, or from outside: a wrong picture must not come from that), and for a kind that pauses.
   */
  private refusal(kind: CardId, text: string): null | 'busy' | undefined {
    const now = performance.now()
    const known = this.deadly.size ? this.deadly.get(digest(text)) : undefined
    if (known && known.deaths >= 2 && now < known.until) return known.ownFault ? null : 'busy'
    return now < (this.kinds.get(kind)?.until ?? 0) ? 'busy' : undefined
  }

  private next(): void {
    const { drawer } = this
    if (!drawer) {
      if (this.waiting.length) this.start()
      return
    }
    // One that was just ended, or has lost its channel, will report its exit: the jobs wait for the next process.
    if (drawer.awaited !== null || drawer.process.killed || drawer.channel?.destroyed) return
    const task = this.waiting.shift()
    if (!task) {
      // Idle: it must not keep a server alive that has closed.
      drawer.process.unref()
      drawer.channel?.unref()
      return
    }
    const refusal = this.refusal(task.kind, task.text)
    if (refusal !== undefined) {
      task.finish(refusal)
      return this.next()
    }
    // Four bytes in the answer, and never 0.
    this.jobs = this.jobs % 0xffffffff + 1
    drawer.awaited = this.jobs
    drawer.task = task
    drawer.process.ref()
    drawer.channel?.ref()
    drawer.limit = setTimeout(() => drawer.process.kill('SIGKILL'), this.limits.drawMs ?? 3_000)
    drawer.channel?.write(`{"job":${this.jobs},"input":${task.text}}\n`)
  }

  private start(): void {
    let child: ChildProcess
    try {
      child = startDrawing(this.limits.program ?? workerSource)
    } catch {
      return this.startFailed(null, null)
    }
    const channel = child.stdio?.[3] as Socket | undefined
    const drawer: Drawer = { process: child, channel, awaited: 0 }
    this.drawer = drawer
    drawer.limit = setTimeout(() => child.kill('SIGKILL'), this.limits.startMs ?? 10_000)
    // Without its channel the process is of no use, whatever closed it.
    channel?.on('error', () => {}).on('close', () => child.kill('SIGKILL'))
    this.listen(drawer)
    const end = (code: number | null, signal: string | null) => {
      if (this.drawer !== drawer) return
      this.drawer = null
      clearTimeout(drawer.limit)
      if (drawer.awaited === 0) return this.startFailed(code, signal)
      if (drawer.task) this.died(drawer.task, code, signal)
      this.next()
    }
    child.on('exit', end).on('error', () => {
      child.kill('SIGKILL')
      end(null, null)
    })
  }

  /** Takes the one answer that is due. Anything else ends the process: no picture may come under another job's name. */
  private listen(drawer: Drawer): void {
    let got = Buffer.alloc(0)
    drawer.channel?.on('data', (part: Buffer) => {
      if (drawer.process.killed) return
      got = Buffer.concat([got, part])
      if (got.length < HEAD_BYTES) return
      const [job, memoryMb, length] = [got.readUInt32LE(0), got.readUInt32LE(4), got.readUInt32LE(8)]
      const png = got.subarray(HEAD_BYTES)
      const { task } = drawer
      const whole = png.length === length
      if (job !== drawer.awaited || length > LARGEST_PNG || png.length > length || (whole && length && !png.subarray(0, 8).equals(PNG_SIGNATURE))) {
        drawer.process.kill('SIGKILL')
        report({ event: 'transparenta.share-image.answer-refused', kind: task?.kind })
        drawer.task = undefined
        task?.finish('busy')
        return
      }
      if (!whole) return
      got = Buffer.alloc(0)
      clearTimeout(drawer.limit)
      drawer.awaited = null
      drawer.task = undefined
      if (task) {
        this.kinds.delete(task.kind)
        task.finish(length ? png as Png : null)
      } else this.failedStarts = 0
      if (memoryMb > MEMORY_MB) drawer.process.kill('SIGKILL')
      this.next()
    })
  }

  /**
   * The process died over this job. The data are blamed at once if it ended by its own fault; else, killed for its time or
   * from outside, only at the second time: a machine under load is not their doing.
   */
  private died({ kind, text, finish }: Task, code: number | null, signal: string | null): void {
    report({ event: 'transparenta.share-image.process-died', kind, code, signal })
    const now = performance.now()
    const key = digest(text)
    const known = this.deadly.get(key)
    const before = known && now < known.until ? known : undefined
    const ownFault = OWN_FAULT.has(signal)
    this.deadly.delete(key)
    this.deadly.set(key, { deaths: (before?.deaths ?? 0) + (ownFault ? 2 : 1), ownFault: ownFault || (before?.ownFault ?? false), until: now + REMEMBER_MS })
    if (this.deadly.size > (this.limits.remembered ?? 500)) this.deadly.delete(this.deadly.keys().next().value!)
    const deaths = (this.kinds.get(kind)?.deaths ?? 0) + 1
    this.kinds.set(kind, { deaths, until: deaths >= KIND_DEATHS ? now + KIND_PAUSE_MS : 0 })
    finish('busy')
  }

  private startFailed(code: number | null, signal: string | null): void {
    report({ event: 'transparenta.share-image.start-failed', code, signal })
    this.startAgainAt = performance.now() + Math.min(LONGEST_PAUSE_MS, PAUSE_MS * 2 ** this.failedStarts)
    this.failedStarts += 1
    for (const task of this.waiting.splice(0)) task.finish('busy')
  }
}
