import { createFieldDriver, drawFrame, type FieldContext, type FieldTarget, type PackedField, type RipplePoint } from '@/features/landing/lib/field-render'

/**
 * The margin field's worker: the main thread's renderer (`field-render.ts`),
 * running against `OffscreenCanvas`es the page has handed over.
 *
 * The page keeps everything that needs the DOM — the breakpoint, the click and
 * where it landed, the canvas's box — and sends the worker numbers. The worker
 * keeps the frame loop, the per-cell ripple schedule and the drawing, which is
 * what took 2.7 ms of every main-thread frame at a 4x CPU through the intro and
 * a ripple, plus 6 ms of per-cell maths inside the click handler.
 *
 * Kept apart from `field.worker.ts`, which only binds it to the worker's
 * global, so a test can run it with a scope of its own.
 */

/** An `OffscreenCanvas`, as far as the field uses one. */
export type FieldOffscreenCanvas = {
  width: number
  height: number
  getContext(type: '2d'): (FieldContext & { setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void }) | null
}

/** Messages from the page. Times are the page's `performance.now()`, with the page's time origin beside them. */
export type FieldWorkerMessage =
  /** A server-rendered canvas, handed over before hydration, its field to follow in an `attach`. */
  | { readonly type: 'adopt'; readonly id: number; readonly canvas: FieldOffscreenCanvas }
  | {
      readonly type: 'attach'
      readonly id: number
      /** Only on the first attach of a canvas: it is transferred once. */
      readonly canvas?: FieldOffscreenCanvas
      /** `edge:cell`, which the packed field is cached under, as on the page. */
      readonly key: string
      /** Only the first time a key is sent. */
      readonly packed?: PackedField
      readonly dpr: number
    }
  | { readonly type: 'release'; readonly id: number }
  | { readonly type: 'intro'; readonly ids: readonly number[]; readonly at: number; readonly origin: number }
  | {
      readonly type: 'ripple'
      readonly ids: readonly number[]
      readonly points: readonly RipplePoint[]
      readonly scale: number
      readonly at: number
      readonly origin: number
    }
  | { readonly type: 'settle' }
  | { readonly type: 'shown'; readonly shown: boolean }

/** Messages to the page: ready to take canvases, or unable to. */
export type FieldWorkerReply = { readonly type: 'ready' } | { readonly type: 'failed'; readonly reason: string }

/** The worker's global, as far as the field uses it. */
export type FieldWorkerScope = {
  onmessage: ((event: MessageEvent<FieldWorkerMessage>) => void) | null
  postMessage(message: FieldWorkerReply): void
  readonly requestAnimationFrame?: (callback: (now: number) => void) => number
  readonly cancelAnimationFrame?: (frame: number) => void
  readonly performance: { readonly timeOrigin: number }
}

export function startFieldWorker(scope: FieldWorkerScope) {
  const requestFrame = scope.requestAnimationFrame
  const cancelFrame = scope.cancelAnimationFrame
  /** Fields by key, shared across canvases and attaches as the page's cache is. */
  const fields = new Map<string, PackedField>()
  const canvases = new Map<number, { readonly canvas: FieldOffscreenCanvas; readonly target: FieldTarget }>()
  /** Canvases adopted and not yet given their field. */
  const waiting = new Map<number, FieldOffscreenCanvas>()
  let shown = true
  let failed = false

  const fail = (reason: string) => {
    failed = true
    scope.postMessage({ type: 'failed', reason })
  }

  const driver =
    requestFrame && cancelFrame
      ? createFieldDriver({
          requestFrame: (callback) => requestFrame.call(scope, callback),
          cancelFrame: (frame) => cancelFrame.call(scope, frame),
          shown: () => shown,
        })
      : null

  /**
   * A time on the page's clock, on this one. The two origins are subtracted
   * first: they are close, so their difference is exact, where adding the
   * page's origin to a time and taking this one's away would round both.
   */
  const local = (at: number, origin: number) => at + (origin - scope.performance.timeOrigin)

  const targetsFor = (ids: readonly number[]) => ids.flatMap((id) => {
    const entry = canvases.get(id)
    return entry ? [entry.target] : []
  })

  scope.onmessage = (event) => {
    if (failed) return
    const message = event.data
    switch (message.type) {
      case 'adopt': {
        // The first draw into a canvas handed to a worker waits for a task on
        // the page's main thread. Made now, invisibly, it is over before the
        // page is busy hydrating, and the field's first frame does not wait.
        const ctx = message.canvas.getContext('2d')
        if (!ctx) return fail('no 2D context')
        ctx.clearRect(0, 0, 1, 1)
        waiting.set(message.id, message.canvas)
        return
      }
      case 'attach': {
        // Without its own frames the worker could only animate on a timer,
        // out of step with the display. The page draws instead.
        if (!driver) return fail('no requestAnimationFrame in this worker')
        if (message.packed) fields.set(message.key, message.packed)
        const packed = fields.get(message.key)
        const canvas = message.canvas ?? canvases.get(message.id)?.canvas ?? waiting.get(message.id)
        if (!packed || !canvas) return fail('attach without a field or a canvas')
        waiting.delete(message.id)
        // Sized to the device's pixels, as `sizeCanvas` does on the page.
        canvas.width = Math.round(packed.width * message.dpr)
        canvas.height = Math.round(packed.height * message.dpr)
        const ctx = canvas.getContext('2d')
        if (!ctx) return fail('no 2D context')
        ctx.setTransform(message.dpr, 0, 0, message.dpr, 0, 0)
        // The same target while the field is the same one, so an animation in
        // flight keeps drawing it after a density change, as it does on the page.
        const existing = canvases.get(message.id)
        if (!existing || existing.target.packed !== packed) canvases.set(message.id, { canvas, target: { ctx, packed } })
        drawFrame({ ctx, packed }, null)
        return
      }
      case 'release':
        canvases.delete(message.id)
        waiting.delete(message.id)
        return
      case 'intro':
        driver?.intro(targetsFor(message.ids), local(message.at, message.origin))
        return
      case 'ripple': {
        const points = message.ids.flatMap((id, i) => (canvases.has(id) ? [message.points[i]] : []))
        driver?.ripple(targetsFor(message.ids), points, message.scale, local(message.at, message.origin))
        return
      }
      case 'settle':
        driver?.settle()
        return
      case 'shown':
        shown = message.shown
        return
    }
  }

  // Without its own frames the worker could only animate on a timer, out of
  // step with the display. The page keeps its canvases and draws them itself.
  if (driver) scope.postMessage({ type: 'ready' })
  else fail('no requestAnimationFrame in this worker')
}
