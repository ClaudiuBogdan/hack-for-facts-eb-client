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
 * **The server-rendered canvases go over before hydration.** A worker's first
 * draw into a canvas it was handed waits for a task on the page's main thread.
 * Handed over in the hydration commit, that task queued behind the rest of
 * hydration, and the resting field showed 140 ms later than the page drew it
 * (a 4x CPU; 50 ms at 1x). So the canvases already in the document are handed
 * over as soon as the worker is ready, while the page still has gaps between
 * its tasks, and the worker makes one invisible draw into each (`adopt`). The
 * component then finds its canvas handed over and only sends the field. That
 * first send, and whatever follows it in the same task (the intro), waits for
 * the page's next frame: drawn by the worker at once, the field would show
 * before the frame in which the page used to show it.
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
/** The canvases handed over, by handle, while the worker holds them. The worker stops with the last. */
const live = new Map<number, HTMLCanvasElement>()
/** Handles of server-rendered canvases handed over before their component sent their field. */
const adopted = new Set<number>()
/** Messages kept for the page's next frame (see above), or null when sending at once. */
let held: [FieldWorkerMessage, Transferable[]][] | null = null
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
  held = null
  sent.clear()
  live.clear()
  adopted.clear()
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
  if (held) {
    held.push([message, transfer])
    return
  }
  try {
    worker.postMessage(message, transfer)
  } catch {
    fail()
  }
}

/** Keeps every message from now until the page's next frame, then sends them in order. */
function holdUntilNextFrame() {
  if (held) return
  held = []
  requestAnimationFrame(() => {
    const queued = held ?? []
    held = null
    for (const [message, transfer] of queued) post(message, transfer)
  })
}

const fieldShown = () => marginFieldQuery().matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Hands the server-rendered canvases over to a worker that has just said it is ready (see above). */
function adoptRendered() {
  if (!fieldShown()) return
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>('canvas[data-field-canvas]')) {
    if (handles.has(canvas)) continue
    let offscreen: OffscreenCanvas
    try {
      offscreen = canvas.transferControlToOffscreen()
    } catch {
      // Already drawn on the page: hydration was first. The page keeps it.
      continue
    }
    const id = nextId
    nextId += 1
    handles.set(canvas, id)
    live.set(id, canvas)
    adopted.add(id)
    post({ type: 'adopt', id, canvas: offscreen as unknown as FieldOffscreenCanvas }, [offscreen])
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
      if (event.data.type !== 'ready') return fail()
      ready = true
      adoptRendered()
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
    if (adopted.delete(known)) holdUntilNextFrame()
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
  live.set(id, canvas)
  post({ type: 'attach', id, key, packed: fresh, dpr, canvas: offscreen as unknown as FieldOffscreenCanvas }, [offscreen])
  sent.add(key)
  return broken ? null : id
}

/** Whether `canvas` was handed over, and so can no longer be drawn on the page. */
export function handedOver(canvas: HTMLCanvasElement): boolean {
  return handles.has(canvas)
}

/**
 * Lets the worker drop the canvases that have left the document, and ends the
 * worker with the last one, so a reader who navigates away from the landing is
 * not left holding a thread and two backing stores. Checked once the commit is
 * over, because an effect torn down and run again on the same element (a
 * density change, StrictMode) keeps its canvas. Every canvas is checked, so a
 * server-rendered one that hydration replaced is let go too.
 */
export function releaseFromFieldWorker(canvas: HTMLCanvasElement) {
  if (!handles.has(canvas)) return
  setTimeout(() => {
    for (const [id, element] of live) {
      if (element.isConnected) continue
      live.delete(id)
      adopted.delete(id)
      if (live.size > 0) post({ type: 'release', id })
    }
    if (live.size === 0) disconnect()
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
  if (!fieldWorkerAvailable() || !fieldShown()) return
  connect()
}

// As the landing's code is evaluated, which on a first load is before
// hydration: the server-rendered canvases are already in the document, and the
// worker has the whole of hydration to load. A page that only preloads this
// code has no canvases, and starts nothing.
if (typeof document !== 'undefined' && document.querySelector('canvas[data-field-canvas]')) startFieldWorker()
