import type { FieldOffscreenCanvas, FieldWorkerMessage, FieldWorkerReply } from '@/features/landing/lib/field-worker-host'
import type { PackedField, RipplePoint } from '@/features/landing/lib/field-render'
import { marginFieldQuery } from '@/features/landing/lib/margin-field'

/**
 * The page's side of the margin field's worker (`field-worker-host.ts`).
 *
 * The field's canvases are handed to one dedicated worker where the browser
 * can do that, and drawn on the page where it cannot. Measured on the landing
 * at 1920px and a 4x CPU, the worker took the load window's main thread from
 * 666 to 597 ms a second, its frame p95 from 36 to 25 ms, and a click on the
 * field from 48 to 36 ms; with a software canvas it also takes the raster off
 * the main thread (139 to 8 ms a second).
 *
 * **A canvas is handed over only to a worker that is already running.** A
 * canvas handed to a worker can never be drawn on the page again, so handing
 * it to one still loading would leave the margin blank for as long as the
 * script takes to arrive — a round trip after hydration, and on a slow link
 * long enough to eat the intro's 150 ms delay. So the worker is started as
 * the landing's code is evaluated, before hydration, and says when it is
 * ready; a canvas that mounts before that is drawn on the page exactly as it
 * always was, and keeps being drawn there. A worker that fails to load (a
 * 404 on a stale deploy, an HTML page in its place) never reaches a canvas.
 *
 * **Failing is always safe.** Any failure — the worker's script throwing, a
 * message it cannot read, no animation frames in a worker — marks the worker
 * broken for the rest of the page's life. Canvases already handed over are
 * told, and remount as fresh canvases drawn on the page. The error is
 * cancelled where it is caught: an uncancelled worker error is reported again
 * on the window, where `src/lib/chunk-recovery.ts` would read a message like
 * `Unexpected token '<'` as a stale deploy and reload the page.
 */

let worker: Worker | null = null
let broken = false
/** Whether the worker has said it can take canvases. */
let ready = false
let nextId = 1
/** The handle of every canvas handed over. A canvas is transferred once. */
const handles = new WeakMap<HTMLCanvasElement, number>()
/** Handles of the canvases still in the document. The worker stops with the last. */
const live = new Set<number>()
/** Field keys the worker already holds. */
const sent = new Set<string>()
const failureListeners = new Set<() => void>()
/** Stops forwarding the breakpoint to the worker. */
let stopForwarding: (() => void) | null = null

/** Ends the worker, which holds nothing the page still shows. */
function disconnect() {
  stopForwarding?.()
  stopForwarding = null
  worker?.terminate()
  worker = null
  ready = false
  sent.clear()
  live.clear()
}

/** Whether canvases can be drawn off the main thread here. */
export function fieldWorkerAvailable(): boolean {
  return (
    !broken &&
    typeof Worker === 'function' &&
    typeof OffscreenCanvas === 'function' &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function'
  )
}

function fail() {
  if (broken) return
  broken = true
  disconnect()
  for (const listener of [...failureListeners]) listener()
}

function post(message: FieldWorkerMessage, transfer: Transferable[] = []) {
  if (!worker) return
  try {
    worker.postMessage(message, transfer)
  } catch {
    fail()
  }
}

function connect(): Worker | null {
  if (worker || !fieldWorkerAvailable()) return worker
  try {
    const created = new Worker(new URL('./field.worker.ts', import.meta.url), { type: 'module' })
    created.addEventListener('error', (event) => {
      event.preventDefault()
      fail()
    })
    created.addEventListener('messageerror', fail)
    created.addEventListener('message', (event: MessageEvent<FieldWorkerReply>) => {
      if (event.data.type === 'ready') ready = true
      else fail()
    })
    worker = created
    // The worker has no `matchMedia`. It hears the breakpoint from here, and
    // asks it on every frame as the page's loop does (`createFieldDriver`).
    const field = marginFieldQuery()
    const forward = () => post({ type: 'shown', shown: field.matches })
    field.addEventListener('change', forward)
    stopForwarding = () => field.removeEventListener('change', forward)
    return worker
  } catch {
    fail()
    return null
  }
}

/**
 * Hands `canvas` to the worker, or tells it again about one handed over before
 * (a density change, an effect run twice), and has the resting field drawn.
 * Returns the canvas's handle, or null when the page has to draw it.
 */
export function attachToFieldWorker(canvas: HTMLCanvasElement, key: string, packed: PackedField, dpr: number): number | null {
  const known = handles.get(canvas)
  // Never to a worker still loading (see above); a canvas handed over before
  // keeps its worker while the worker lives.
  if (!worker) return null
  if (!ready && known === undefined) {
    // Too late for this load: the page draws the field, and a worker no canvas
    // will ever reach only holds a thread.
    disconnect()
    return null
  }
  const fresh = sent.has(key) ? undefined : packed
  if (known !== undefined) {
    post({ type: 'attach', id: known, key, packed: fresh, dpr })
    sent.add(key)
    return broken ? null : known
  }
  let offscreen: OffscreenCanvas
  try {
    offscreen = canvas.transferControlToOffscreen()
  } catch {
    // Already drawn on the page, so it cannot be handed over. Not the
    // worker's failure: other canvases may still use it.
    return null
  }
  const id = nextId
  nextId += 1
  handles.set(canvas, id)
  live.add(id)
  post({ type: 'attach', id, key, packed: fresh, dpr, canvas: offscreen as unknown as FieldOffscreenCanvas }, [offscreen])
  sent.add(key)
  return broken ? null : id
}

/** Whether `canvas` was handed over, and so can no longer be drawn on the page. */
export function handedOver(canvas: HTMLCanvasElement): boolean {
  return handles.has(canvas)
}

/**
 * Lets the worker drop a canvas that has left the document, and ends the
 * worker with the last one, so a reader who navigates away from the landing is
 * not left holding a thread and two backing stores. Checked once the commit is
 * over, because an effect torn down and run again on the same element (a
 * density change, StrictMode) keeps its canvas.
 */
export function releaseFromFieldWorker(canvas: HTMLCanvasElement) {
  const id = handles.get(canvas)
  if (id === undefined) return
  setTimeout(() => {
    if (canvas.isConnected || !live.has(id)) return
    live.delete(id)
    if (live.size === 0) disconnect()
    else post({ type: 'release', id })
  }, 0)
}

export function introInFieldWorker(ids: readonly number[], at: number) {
  if (ids.length > 0) post({ type: 'intro', ids, at, origin: performance.timeOrigin })
}

export function rippleInFieldWorker(ids: readonly number[], points: readonly RipplePoint[], scale: number, at: number) {
  if (ids.length > 0) post({ type: 'ripple', ids, points, scale, at, origin: performance.timeOrigin })
}

export function settleFieldWorker() {
  post({ type: 'settle' })
}

/** Calls `listener` once if the worker fails. Returns the way to stop listening. */
export function onFieldWorkerFailure(listener: () => void): () => void {
  failureListeners.add(listener)
  return () => failureListeners.delete(listener)
}

/**
 * Starts the worker, where it will have canvases to take: the field is shown
 * at this width, motion is allowed, and the browser can hand a canvas over.
 */
export function startFieldWorker() {
  if (!fieldWorkerAvailable()) return
  if (!marginFieldQuery().matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  connect()
}

// As the landing's code is evaluated, which on a first load is before
// hydration: the server-rendered canvases are already in the document, and the
// worker has the whole of hydration to load. A page that only preloads this
// code has no canvases, and starts nothing.
if (typeof document !== 'undefined' && document.querySelector('canvas[data-field-canvas]')) startFieldWorker()
