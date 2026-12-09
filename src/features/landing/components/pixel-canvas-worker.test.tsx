import { act, fireEvent, render } from '@testing-library/react'
import { StrictMode, useRef, type ComponentType } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INTRO_DELAY_MS } from '@/features/landing/lib/field-motion'
import { MARGIN_FIELD_QUERY } from '@/features/landing/lib/margin-field'
import { startFieldWorker, type FieldWorkerScope } from '@/features/landing/lib/field-worker-host'

/**
 * The margin field drawn off the main thread must be the field drawn on it:
 * the same draw calls, frame for frame, for the intro, ripples, a narrowing
 * mid-flight and a change of pixel density. And a worker that fails must never
 * leave the margin blank or reload the page.
 *
 * The worker here runs the real worker code (`startFieldWorker`) in this
 * thread, with its own frame queue, so a test can step both renderers to the
 * same instants and compare what each drew.
 */

/**
 * A 2D context that records every call that changes what it draws, frame by
 * frame. A frame starts at each `clearRect` and is kept as its call count and a
 * hash of every call and argument, so a whole visit fits in memory.
 */
function recordingContext() {
  const frames: string[] = []
  let calls: string[] = []
  const flush = () => {
    if (calls.length === 0) return
    let hash = 0x811c9dc5
    const text = calls.join('|')
    for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0
    frames.push(`${calls.length}:${hash.toString(16)}`)
    calls = []
  }
  return {
    /** Every frame drawn so far, the current one included. */
    frames: () => {
      flush()
      return frames.slice()
    },
    /** Whether any cell was drawn since the last `frames()`. */
    drewCells: () => calls.some((call) => call.startsWith('fillRect')) || frames.length > 0,
    clearRect: (...args: number[]) => {
      flush()
      calls.push(`clearRect,${args.join(',')}`)
    },
    fillRect: (...args: number[]) => calls.push(`fillRect,${args.join(',')}`),
    setTransform: (...args: number[]) => calls.push(`setTransform,${args.join(',')}`),
    set fillStyle(value: string) {
      calls.push(`fillStyle,${value}`)
    },
    set globalAlpha(value: number) {
      calls.push(`globalAlpha,${value}`)
    },
  }
}

type Recorder = ReturnType<typeof recordingContext>

/** The one frame the worker's invisible first draw records. */
function recordedPrime() {
  const recorder = recordingContext()
  recorder.clearRect(0, 0, 1, 1)
  return recorder.frames()[0]
}

/** A media query a test can flip, firing `change` on every list as a browser does. */
function controllableQuery(initial: boolean) {
  type Listener = (event: MediaQueryListEvent) => void
  let matches = initial
  const listeners = new Set<Listener>()
  window.matchMedia = vi.fn((query: string) => {
    if (query !== MARGIN_FIELD_QUERY) return { matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList
    const mine = new Set<Listener>()
    return {
      get matches() {
        return matches
      },
      media: query,
      addEventListener: (_type: string, listener: Listener) => {
        mine.add(listener)
        listeners.add(listener)
      },
      removeEventListener: (_type: string, listener: Listener) => {
        mine.delete(listener)
        listeners.delete(listener)
      },
    } as unknown as MediaQueryList
  })
  return {
    set(next: boolean) {
      matches = next
      for (const listener of [...listeners]) listener({ matches: next } as MediaQueryListEvent)
    },
  }
}

/** The frames each side has asked for. Run together, at the same instant. */
let mainFrames: FrameRequestCallback[] = []
let workerFrames: ((now: number) => void)[] = []
const NOW = 1_000

const runFrames = (at: number) => {
  for (const callback of mainFrames.splice(0)) callback(at)
  for (const callback of workerFrames.splice(0)) callback(at)
}

/** What each canvas has drawn, by its position in the document. */
let recorders: Recorder[] = []
let workers: FakeWorker[] = []
/**
 * How the next worker behaves: `ok`; `no-frames`, a worker without
 * `requestAnimationFrame`; `fails-to-load`, a script that never runs (a 404 or
 * an HTML page on a stale deploy); `throws-later`, a worker that starts and
 * then throws once it has the canvases.
 */
let workerBehaviour: 'ok' | 'no-frames' | 'fails-to-load' | 'throws-later' = 'ok'

/** A worker script error as the browser reports it, cancellable. */
const scriptError = () => new ErrorEvent('error', { message: "Uncaught SyntaxError: Unexpected token '<'", cancelable: true })

/**
 * The worker, running the real worker code (`startFieldWorker`) in this
 * thread. As with a real worker, everything it sends arrives later, as a
 * task, and what the page sends it is cloned.
 */
class FakeWorker {
  readonly listeners = new Map<string, Set<(event: Event) => void>>()
  readonly errors: Event[] = []
  /** The type of every message the page sent, in order. */
  readonly received: string[] = []
  readonly scope: FieldWorkerScope & { onmessage: ((event: MessageEvent) => void) | null }
  terminated = false

  constructor() {
    workers.push(this)
    const toPage = (data: unknown) => setTimeout(() => this.dispatch('message', new MessageEvent('message', { data })), 0)
    this.scope = {
      onmessage: null,
      postMessage: toPage,
      requestAnimationFrame: workerBehaviour === 'no-frames' ? undefined : (callback) => workerFrames.push(callback),
      cancelAnimationFrame: () => {
        workerFrames = []
      },
      performance: { timeOrigin: performance.timeOrigin },
    }
    if (workerBehaviour === 'fails-to-load') setTimeout(() => this.fail(), 0)
    else startFieldWorker(this.scope)
  }

  fail() {
    if (this.terminated) return
    const error = scriptError()
    this.errors.push(error)
    this.dispatch('error', error)
  }

  addEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.set(type, (this.listeners.get(type) ?? new Set()).add(listener))
  }

  removeEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.get(type)?.delete(listener)
  }

  dispatch(type: string, event: Event) {
    if (this.terminated) return event
    for (const listener of this.listeners.get(type) ?? []) listener(event)
    return event
  }

  postMessage(message: { readonly canvas?: unknown }) {
    if (this.terminated) return
    if (workerBehaviour === 'throws-later' && message.canvas) {
      setTimeout(() => this.fail(), 0)
      return
    }
    this.received.push(String((message as { readonly type?: unknown }).type))
    const { canvas, ...rest } = message
    const data = { ...structuredClone(rest), ...(canvas ? { canvas } : {}) }
    this.scope.onmessage?.(new MessageEvent('message', { data }))
  }

  terminate() {
    this.terminated = true
  }
}

/** Lets the worker's messages (its `ready`, a failure) reach the page. */
const settleMessages = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

/** Transfer to "offscreen": a canvas-like object whose context records. */
function enableOffscreen() {
  vi.stubGlobal('OffscreenCanvas', function OffscreenCanvas() {})
  vi.stubGlobal('Worker', FakeWorker)
  Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', {
    configurable: true,
    value(this: HTMLCanvasElement) {
      const index = [...document.querySelectorAll('canvas')].indexOf(this)
      const recorder = recordingContext()
      recorders[index] = recorder
      return { width: 300, height: 150, getContext: () => recorder }
    },
  })
}

function disableOffscreen() {
  delete (HTMLCanvasElement.prototype as { transferControlToOffscreen?: unknown }).transferControlToOffscreen
}

/** The canvases side by side, as in the hero: the first at x 0, the second at x 1200. */
function canvasRect(this: Element): DOMRect {
  const left = [...document.querySelectorAll('canvas')].indexOf(this as HTMLCanvasElement) === 1 ? 1200 : 0
  return { x: left, y: 0, left, top: 0, right: left + 720, bottom: 624, width: 720, height: 624, toJSON: () => ({}) }
}

beforeEach(() => {
  mainFrames = []
  workerFrames = []
  recorders = []
  workers = []
  workerBehaviour = 'ok'
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => mainFrames.push(callback))
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    mainFrames = []
  })
  vi.spyOn(performance, 'now').mockReturnValue(NOW)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(canvasRect)
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(420)
  // On the main thread, each canvas draws into its own recorder too.
  const contexts = new WeakMap<HTMLCanvasElement, Recorder>()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    if (!contexts.has(this)) {
      const recorder = recordingContext()
      contexts.set(this, recorder)
      recorders[[...document.querySelectorAll('canvas')].indexOf(this)] = recorder
    }
    return contexts.get(this) as never
  })
})

/** Server markup a test put in the document itself, removed even when the test fails. */
const served: HTMLElement[] = []

afterEach(() => {
  for (const element of served.splice(0)) element.remove()
  disableOffscreen()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/**
 * The hero's two fields with their motion, from a fresh copy of the modules:
 * the worker client keeps module state (the worker, and whether it has
 * failed), and every test starts from a page that has never had one.
 */
async function loadFieldHost(): Promise<ComponentType> {
  vi.resetModules()
  const { PixelFieldCanvas, useCanvasFieldMotion } = await import('./pixel-canvas')
  // What the module does when it is evaluated over server-rendered canvases.
  const { startFieldWorker: start } = await import('@/features/landing/lib/field-worker-client')
  start()
  await settleMessages()
  return fieldHost(PixelFieldCanvas, useCanvasFieldMotion)
}

function fieldHost(PixelFieldCanvas: typeof import('./pixel-canvas').PixelFieldCanvas, useCanvasFieldMotion: typeof import('./pixel-canvas').useCanvasFieldMotion): ComponentType {
  return function FieldHost() {
    const ref = useRef<HTMLElement>(null)
    useCanvasFieldMotion(ref, { cell: 12 })
    return (
      <section ref={ref} data-testid="host">
        <PixelFieldCanvas edge="left" cell={12} />
        <PixelFieldCanvas edge="right" cell={12} />
      </section>
    )
  }
}

/** Where two frame lists part, for a readable failure. */
function firstDifference(a: readonly string[], b: readonly string[]) {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1
  return i === a.length && i === b.length ? null : { at: i, lengths: [a.length, b.length], a: a.slice(Math.max(0, i - 2), i + 3), b: b.slice(Math.max(0, i - 2), i + 3) }
}

/**
 * One scripted visit: the intro frame by frame, three ripples, a density
 * change mid-ripple, and a narrowing mid-ripple. Returns every op each canvas
 * drew, in order.
 */
async function scriptedVisit() {
  vi.stubGlobal('devicePixelRatio', 1)
  const query = controllableQuery(true)
  const FieldHost = await loadFieldHost()
  const view = render(<FieldHost />)
  const host = view.getByTestId('host')
  const step = (from: number, to: number) => {
    for (let at = from; at <= to; at += 24) runFrames(at)
  }
  step(NOW, NOW + INTRO_DELAY_MS + 2600)
  for (const [x, y] of [
    [40, 300],
    [1300, 20],
    [700, 600],
  ]) {
    fireEvent.pointerDown(host, { button: 0, clientX: x, clientY: y })
    step(NOW, NOW + 1800)
  }
  fireEvent.pointerDown(host, { button: 0, clientX: 100, clientY: 100 })
  step(NOW, NOW + 200)
  vi.stubGlobal('devicePixelRatio', 2)
  window.dispatchEvent(new Event('resize'))
  step(NOW + 200, NOW + 400)
  query.set(false)
  step(NOW + 400, NOW + 600)
  query.set(true)
  fireEvent.pointerDown(host, { button: 0, clientX: 60, clientY: 60 })
  step(NOW, NOW + 1800)
  const drawn = recorders.map((recorder) => recorder.frames())
  view.unmount()
  return drawn
}

describe('the margin field off the main thread', () => {
  it('draws exactly what the main thread draws, frame for frame', async () => {
    const onMain = await scriptedVisit()
    expect(workers).toHaveLength(0)
    expect(onMain).toHaveLength(2)
    // The resting field, the intro, four ripples, the density change and the
    // narrowing: several hundred distinct frames a side.
    expect(new Set(onMain[0]).size).toBeGreaterThan(300)

    recorders = []
    enableOffscreen()
    const offMain = await scriptedVisit()
    expect(workers).toHaveLength(1)
    // Nothing drawn on the page's own frames once the canvases are handed over.
    expect(mainFrames).toEqual([])
    expect(offMain).toHaveLength(2)
    expect(firstDifference(onMain[0], offMain[0])).toBeNull()
    expect(firstDifference(onMain[1], offMain[1])).toBeNull()
  })

  it('keeps the canvas on the page under reduced motion, where there is nothing to animate', async () => {
    enableOffscreen()
    controllableQuery(true)
    const matchMedia = window.matchMedia
    window.matchMedia = vi.fn((query: string) => (query.includes('prefers-reduced-motion') ? ({ matches: true, media: query } as MediaQueryList) : matchMedia(query)))
    const FieldHost = await loadFieldHost()
    render(<FieldHost />)
    expect(workers).toHaveLength(0)
    expect(recorders[0]?.drewCells()).toBe(true)
  })

  it('starts no worker below the breakpoint', async () => {
    enableOffscreen()
    controllableQuery(false)
    const FieldHost = await loadFieldHost()
    render(<FieldHost />)
    expect(workers).toHaveLength(0)
    expect(recorders).toEqual([])
  })

  it('hands each canvas over once, even when its effect runs twice', async () => {
    enableOffscreen()
    controllableQuery(true)
    const FieldHost = await loadFieldHost()
    const transfer = vi.spyOn(HTMLCanvasElement.prototype as { transferControlToOffscreen: () => unknown }, 'transferControlToOffscreen')
    render(
      <StrictMode>
        <FieldHost />
      </StrictMode>,
    )
    expect(transfer).toHaveBeenCalledTimes(2)
    runFrames(NOW + INTRO_DELAY_MS + 400)
    expect(recorders[0].drewCells()).toBe(true)
  })

  it('takes the server-rendered canvases before hydration, and draws them on the frame the page would have', async () => {
    enableOffscreen()
    controllableQuery(true)
    vi.resetModules()
    // The server's markup, in the document before the landing's code runs.
    const { PixelFieldCanvas, useCanvasFieldMotion } = await import('./pixel-canvas')
    const FieldHost = fieldHost(PixelFieldCanvas, useCanvasFieldMotion)
    const container = document.createElement('div')
    container.innerHTML = renderToString(<FieldHost />)
    document.body.append(container)
    served.push(container)
    const servedCanvases = [...container.querySelectorAll('canvas')]
    const transfer = vi.spyOn(HTMLCanvasElement.prototype as { transferControlToOffscreen: () => unknown }, 'transferControlToOffscreen')
    const { startFieldWorker: start } = await import('@/features/landing/lib/field-worker-client')
    start()
    await settleMessages()
    // Handed over as soon as the worker is ready, while the page is still
    // free to answer the worker's first use of each canvas, and touched with
    // one invisible draw so that first use is over before hydration.
    expect(transfer).toHaveBeenCalledTimes(2)
    expect(workers[0].received).toEqual(['adopt', 'adopt'])
    const prime = recordedPrime()
    const drewField = (recorder: Recorder) => recorder.frames().some((frame) => frame !== prime)
    expect(recorders.map((recorder) => recorder.frames())).toEqual([[prime], [prime]])

    let root: ReturnType<typeof hydrateRoot> | null = null
    act(() => {
      root = hydrateRoot(container, <FieldHost />)
    })
    // The same nodes, not handed over again.
    expect([...container.querySelectorAll('canvas')]).toEqual(servedCanvases)
    expect(transfer).toHaveBeenCalledTimes(2)
    // On the page the resting field is drawn in the commit and shows on the
    // next frame; drawn in the worker at once it would show before the page's
    // frame. So the page sends the canvases and the intro on its next frame.
    expect(workers[0].received).toEqual(['adopt', 'adopt'])
    expect(drewField(recorders[0])).toBe(false)
    runFrames(NOW)
    expect(workers[0].received).toEqual(['adopt', 'adopt', 'attach', 'attach', 'intro'])
    expect(drewField(recorders[0])).toBe(true)
    expect(drewField(recorders[1])).toBe(true)
    act(() => root?.unmount())
  })

  it('draws on the page, and stops the worker, when the canvases mount before the worker is ready', async () => {
    enableOffscreen()
    controllableQuery(true)
    vi.resetModules()
    const { PixelFieldCanvas } = await import('./pixel-canvas')
    const { startFieldWorker: start } = await import('@/features/landing/lib/field-worker-client')
    start()
    // No turn of the event loop: the worker has not said it is ready.
    const view = render(<PixelFieldCanvas edge="left" cell={12} />)
    expect(workers).toHaveLength(1)
    expect(workers[0].terminated).toBe(true)
    expect(recorders[0].drewCells()).toBe(true)
    expect(view.container.querySelector('canvas')?.isConnected).toBe(true)
  })

  it('draws on the page when the worker has no animation frames', async () => {
    enableOffscreen()
    workerBehaviour = 'no-frames'
    controllableQuery(true)
    const FieldHost = await loadFieldHost()
    const transfer = vi.spyOn(HTMLCanvasElement.prototype as { transferControlToOffscreen: () => unknown }, 'transferControlToOffscreen')
    const view = render(<FieldHost />)
    expect(transfer).not.toHaveBeenCalled()
    expect(recorders[0].drewCells()).toBe(true)
    fireEvent.pointerDown(view.getByTestId('host'), { button: 0, clientX: 40, clientY: 40 })
    expect(mainFrames.length).toBe(1)
  })

  it('swallows a worker that fails to load, so the page never reloads for it, and draws on the page', async () => {
    enableOffscreen()
    workerBehaviour = 'fails-to-load'
    controllableQuery(true)
    const FieldHost = await loadFieldHost()
    // Cancelled, so the browser does not report it again on the window, where
    // its message would match the stale-deploy markers and reload the page.
    expect(workers[0].errors.map((error) => error.defaultPrevented)).toEqual([true])
    expect(workers[0].terminated).toBe(true)
    const transfer = vi.spyOn(HTMLCanvasElement.prototype as { transferControlToOffscreen: () => unknown }, 'transferControlToOffscreen')
    render(<FieldHost />)
    expect(transfer).not.toHaveBeenCalled()
    expect(recorders[0].drewCells()).toBe(true)
  })

  it('replaces canvases handed to a worker that then fails, and draws them on the page', async () => {
    enableOffscreen()
    workerBehaviour = 'throws-later'
    controllableQuery(true)
    const FieldHost = await loadFieldHost()
    const view = render(<FieldHost />)
    const [handed] = [...view.container.querySelectorAll('canvas')]
    await settleMessages()
    expect(workers[0].errors.map((error) => error.defaultPrevented)).toEqual([true])
    const [fresh] = [...view.container.querySelectorAll('canvas')]
    expect(fresh).not.toBe(handed)
    expect(recorders[0].drewCells()).toBe(true)
    fireEvent.pointerDown(view.getByTestId('host'), { button: 0, clientX: 40, clientY: 40 })
    expect(mainFrames.length).toBe(1)
  })
})
