/* eslint-disable react-refresh/only-export-components -- the styles component
   and the hook that drives it are one contract; splitting them would let the
   CSS and the attribute state machine drift apart. */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { cn } from '@/lib/utils'
import {
  fieldCells,
  fieldGeometry,
  introPeakOpacity,
  introPeakScale,
  type FieldCell,
} from '@/features/landing/lib/pixel-art'
import { CONTENT_FRAME, INTRO_DELAY_MS, timeScaleFor } from '@/features/landing/lib/field-motion'
import { marginFieldQuery } from '@/features/landing/lib/margin-field'
import { createFieldDriver, drawFrame, type FieldTarget, type PackedField, type RipplePoint } from '@/features/landing/lib/field-render'
import {
  attachToFieldWorker,
  fieldWorkerAvailable,
  handedOver,
  introInFieldWorker,
  onFieldWorkerFailure,
  releaseFromFieldWorker,
  rippleInFieldWorker,
  settleFieldWorker,
} from '@/features/landing/lib/field-worker-client'

/**
 * The same margin field, drawn into a canvas instead of into SVG rectangles.
 *
 * ## Why it is not SVG any more
 *
 * It was, and the reason it stopped is measured rather than assumed. Giving
 * every cell an element and its own CSS animation is legible and, at the 24px
 * module, affordable: 494 animated elements per side, and the intro wave runs
 * at full rate. Cutting the field to a 12px module — the look this page
 * wanted — takes that to 1,943 a side, and the wave collapsed to 66 frames
 * across the 2.2 seconds it occupies, against 196 at 24px. An 8px module got
 * four frames. The cost is not the drawing; it is asking the engine to
 * recalculate style and composite several thousand elements sixty times a
 * second.
 *
 * A canvas moves the per-cell work into one numeric loop and hands the engine
 * one element. At 12px it delivers 230 frames across the same window — more
 * than the 24px SVG it replaces, at four times the cell count — and the draw
 * loop costs about 0.7ms a frame with the main thread better than half idle.
 *
 * The animation was transcribed rather than reinvented. The keyframes, easing
 * curves, per-cell delays and durations, and the ripple's distance maths are
 * the ones this page was already tuned to; they are evaluated here instead of
 * being declared in a stylesheet, and every value the two could disagree about
 * is imported from `field-motion.ts` rather than copied. The port was
 * checked by diffing a screenshot of the field against the SVG renderer it
 * replaced: one pixel in 239,400 differed, by one level.
 *
 * ## Two things this gives up, both deliberately
 *
 * **It is not server-rendered.** A canvas is empty until script runs, where the
 * SVG field was painted in the first frame. That is acceptable here and only
 * here: the field is `aria-hidden` atmosphere that carries no information, so
 * nothing a reader could need is behind the wait. It is not a counterexample to
 * the rule in DESIGN.md that the server must never send hidden state — that
 * rule is about content, and about state JavaScript has to arrive to *undo*.
 * Nothing here is hidden; there is simply nothing drawn yet, and the first
 * paint after hydration is the resting field rather than a blank one. It is
 * also, incidentally, why the page's SSR HTML dropped from 692 KB to 137 KB.
 *
 * **It is not inspectable.** A cell is no longer an element, so it cannot be
 * found in the elements panel or targeted by a stylesheet. Anything that needs
 * to be verified about the field has to be verified by drawing it and looking
 * at the pixels, which is what the diff above does.
 */

function pack(edge: 'left' | 'right', cell: FieldCell): PackedField {
  const { columns, rows } = fieldGeometry(cell)
  const squares = fieldCells(edge, cell)

  // Build order, which is the SVG's document order. Sorting by fill would cut
  // the number of fillStyle assignments per frame from one per cell to about
  // eight, and it was tried — but cells scale past their own bounds at the peak
  // of the intro and of a ripple, and two overlapping semi-transparent cells
  // composite differently depending which is drawn first. That difference is
  // invisible at rest, which is where the port was diffed against the SVG, so
  // the optimisation would have bought a few microseconds in exchange for a
  // discrepancy the verification could not see. The draw loop costs about
  // 0.7ms a frame against a 16.7ms budget; it does not need the microseconds.
  const order = squares.map((s, i) => ({ s, i }))

  const count = order.length
  const f = () => new Float32Array(count)
  const packed = {
    count,
    x: f(),
    y: f(),
    size: f(),
    o: f(),
    oi: f(),
    s: f(),
    dw: f(),
    du: f(),
    cx: f(),
    cy: f(),
    jitter: f(),
    dp: f(),
    op: f(),
    sp: f(),
    width: columns * cell,
    height: rows * cell,
    drift: edge === 'left' ? 6 : -6,
    cell,
  }

  const runs: { start: number; end: number; fill: string }[] = []
  let introEndMs = 0

  order.forEach(({ s }, i) => {
    packed.x[i] = s.x
    packed.y[i] = s.y
    packed.size[i] = s.size
    packed.o[i] = s.opacity
    packed.oi[i] = introPeakOpacity(s.opacity)
    packed.s[i] = introPeakScale(s.seed)
    packed.dw[i] = s.introDelay
    packed.du[i] = s.duration
    const cx = s.x + s.size / 2
    const cy = s.y + s.size / 2
    packed.cx[i] = cx
    packed.cy[i] = cy
    // Positional rather than index-based: derived from the cell's centre, so
    // it stays put if the build order ever changes and two cells at the same
    // radius still refuse to fire together.
    const noise = Math.sin(cx * 12.9898 + cy * 78.233) * 43758.5453
    packed.jitter[i] = noise - Math.floor(noise)

    introEndMs = Math.max(introEndMs, s.introDelay + s.duration)

    const last = runs[runs.length - 1]
    if (last && last.fill === s.fill) last.end = i + 1
    else runs.push({ start: i, end: i + 1, fill: s.fill })
  })

  return { ...packed, runs, introEndMs }
}

/** Deterministic, so each side is packed once and reused across mounts. */
const packCache = new Map<string, PackedField>()

function getPacked(edge: 'left' | 'right', cell: FieldCell): PackedField {
  const key = `${edge}:${cell}`
  const cached = packCache.get(key)
  if (cached) return cached
  const built = pack(edge, cell)
  packCache.set(key, built)
  return built
}

/**
 * A canvas whose field is built, and where it is drawn: on the page, or by the
 * field's worker under the handle it was given (`field-worker-client.ts`).
 */
type Registered = {
  readonly packed: PackedField
  readonly worker: number | null
}

/** A canvas is in here only once its field is built, which is only where the field is shown. */
const registry = new WeakMap<HTMLCanvasElement, Registered>()

/** A built field inside the host, ready to animate: drawn on the page (`target`) or by the worker (`worker`). */
type Field = {
  readonly canvas: HTMLCanvasElement
  readonly target: FieldTarget | null
  readonly worker: number | null
}

/**
 * The built fields inside the host, ready to animate.
 *
 * Each is checked against the module the caller animates, not just taken. The
 * canvases register in their own layout effect, which runs before the motion
 * hook's effect on mount and on update, so a mismatch means the two have gone
 * out of step — and animating a field that is not the one on screen ends with
 * the wrong field left painted when the loop draws its last frame.
 */
function collectFields(host: HTMLElement, cell: FieldCell): Field[] {
  const fields: Field[] = []
  for (const canvas of host.querySelectorAll<HTMLCanvasElement>('canvas[data-field-canvas]')) {
    const registered = registry.get(canvas)
    if (!registered || registered.packed.cell !== cell) continue
    if (registered.worker !== null) {
      fields.push({ canvas, target: null, worker: registered.worker })
      continue
    }
    const ctx = canvas.getContext('2d')
    if (ctx) fields.push({ canvas, target: { ctx, packed: registered.packed }, worker: null })
  }
  return fields
}

/**
 * Size the backing store to the device's pixels while keeping the CSS box at
 * the field's own dimensions, so a square lands on whole device pixels and
 * stays as crisp as the SVG it replaces.
 */
function sizeCanvas(canvas: HTMLCanvasElement, packed: PackedField): CanvasRenderingContext2D | null {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(packed.width * dpr)
  canvas.height = Math.round(packed.height * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

/**
 * Whether this canvas is drawn by the field's worker: where the browser can
 * hand a canvas to a worker, and where there is motion for it to run. Under
 * reduced motion the field is one resting frame, which the page draws.
 */
function drawsOffMainThread(): boolean {
  return fieldWorkerAvailable() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * How far past its edge a field starts so its cells sit on the lattice.
 *
 * The lattice is counted from the frame's left rule (`TwoLayerLattice`). Where
 * the field shows, the frame is centred: that rule is half the hero's width
 * less 576px from the hero's edge, and 576 is a whole number of cells. So the
 * remainder of the half width over one cell is how far the edge is from the
 * lattice, and the field starts that much short of a whole cell outside it.
 * `cqw` is the width of the container the landing wraps both fields in.
 */
function latticeOffset(cell: FieldCell): string {
  return `calc(mod(50cqw, ${cell}px) - ${cell}px)`
}

/**
 * One margin field — both the square band and the tail — on one canvas.
 *
 * They used to be two elements so that a stylesheet could reach each layer on
 * its own. A canvas has no stylesheet to satisfy, so they are one.
 */
export function PixelFieldCanvas({
  edge,
  cell = 24,
  className,
}: {
  readonly edge: 'left' | 'right'
  readonly cell?: FieldCell
  readonly className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { columns, rows } = fieldGeometry(cell)
  // Bumped when the field's worker fails after this canvas was handed to it. A
  // canvas handed over cannot be drawn on the page again, so a new one replaces
  // it (the `key` below) and the page draws that.
  const [generation, setGeneration] = useState(0)

  // Layout rather than passive, so the resting field is on screen in the same
  // frame the canvas is inserted rather than one frame later.
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return

    const field = marginFieldQuery()
    let sized = false
    const replace = () => setGeneration((value) => value + 1)
    const stopListening = onFieldWorkerFailure(() => {
      if (handedOver(canvas)) replace()
    })
    const paint = () => {
      // Where the field is hidden (`lib/margin-field.ts`) nothing is built,
      // sized or drawn: building the field costs tens of milliseconds on a
      // phone, and a backing store of width x height x dpr^2 x 4 bytes would be
      // about 7MB per side at DPR 2 for something never composited. A media
      // query answers without reading a box, so no layout is forced here.
      if (!field.matches) return
      // Registered only once built: the motion hook animates what is in the
      // registry, and a canvas in it always has a field to draw.
      const packed = getPacked(edge, cell)
      if (drawsOffMainThread()) {
        const worker = attachToFieldWorker(canvas, `${edge}:${cell}`, packed, window.devicePixelRatio || 1)
        if (worker !== null) {
          registry.set(canvas, { packed, worker })
          sized = true
          return
        }
      }
      // Handed over to a worker that has since failed: nothing can draw into
      // this canvas any more, and its replacement is on the way.
      if (handedOver(canvas)) {
        replace()
        return
      }
      registry.set(canvas, { packed, worker: null })
      const ctx = sizeCanvas(canvas, packed)
      if (!ctx) return
      drawFrame({ ctx, packed }, null)
      sized = true
    }
    paint()

    // The field appears when the window grows past the breakpoint.
    const onBreakpoint = () => {
      if (!sized) paint()
    }
    field.addEventListener('change', onBreakpoint)

    // A window dragged to a display of a different density needs the backing
    // store rebuilt; nothing else about the field depends on the viewport.
    let dpr = window.devicePixelRatio
    const onResize = () => {
      if (window.devicePixelRatio === dpr) return
      dpr = window.devicePixelRatio
      sized = false
      paint()
    }
    window.addEventListener('resize', onResize)

    return () => {
      stopListening()
      field.removeEventListener('change', onBreakpoint)
      window.removeEventListener('resize', onResize)
      registry.delete(canvas)
      releaseFromFieldWorker(canvas)
    }
  }, [edge, cell, generation])

  return (
    <canvas
      key={generation}
      ref={ref}
      aria-hidden="true"
      data-field-canvas=""
      style={{ width: `${columns * cell}px`, height: `${rows * cell}px`, [edge]: latticeOffset(cell) }}
      className={cn('pointer-events-none absolute', className)}
    />
  )
}

/**
 * Drives every canvas field inside the host.
 *
 * The frame loop itself is `createFieldDriver` (`lib/field-render.ts`): one
 * loop for both margins, which stops once the last cell has settled. It runs
 * here for fields drawn on the page, and in the field's worker for fields
 * handed over to it; this hook decides when, and measures where a click
 * landed, which only the page can do.
 */
export function useCanvasFieldMotion(
  hostRef: RefObject<HTMLElement | null>,
  {
    cell,
    enabled = true,
    intro = true,
  }: {
    readonly cell: FieldCell
    readonly enabled?: boolean
    /** Whether the wave at load plays. The ripple from a click always does. */
    readonly intro?: boolean
  },
) {
  useEffect(() => {
    const host = hostRef.current
    if (!host || !enabled) return

    // The resting field is drawn by each canvas as it is built, which is also
    // the only point at which it has a backing store to draw into. Under
    // reduced motion that is the whole of what this renderer does — the
    // counterpart of the stylesheet resolving every cell to opacity: var(--o).
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    // The fields built at load. A canvas is built only where the field is
    // shown, so an empty list means a viewport below the breakpoint; a field
    // built later, by a window widened past it, joins on the first click.
    let fields = collectFields(host, cell)

    // A requestAnimationFrame loop knows nothing about display:none and will
    // happily spend two seconds drawing several thousand rectangles into a
    // canvas that is never composited (measured before the first such guard:
    // 590 drawFrame samples at 1600px against 456 at 1920px). So nothing starts
    // while the field is hidden, and a running animation stops when it hides.
    const field = marginFieldQuery()
    const driver = createFieldDriver({
      requestFrame: (callback) => requestAnimationFrame(callback),
      cancelFrame: (frame) => cancelAnimationFrame(frame),
      shown: () => field.matches,
    })

    /** The fields drawn on the page, as the driver takes them. */
    const onPage = (list: readonly Field[]) => list.flatMap((f) => (f.target ? [f.target] : []))
    /** The handles of the fields drawn by the worker. */
    const inWorker = (list: readonly Field[]) => list.flatMap((f) => (f.worker !== null ? [f.worker] : []))

    // The intro is a load-time event: it plays for the fields built at load
    // and never for one that appears later. The query is asked again because
    // the window can narrow between the canvases' layout effects and this one.
    if (intro && fields.length > 0 && field.matches) {
      const introStart = performance.now() + INTRO_DELAY_MS
      driver.intro(onPage(fields), introStart)
      introInFieldWorker(inWorker(fields), introStart)
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      const target = event.target
      if (target instanceof Element && target.closest(CONTENT_FRAME)) return
      if (!field.matches) return
      // Collected again when a canvas has been replaced: the worker failed
      // and its canvases are now drawn on the page.
      if (fields.length === 0 || fields.some((f) => !f.canvas.isConnected)) fields = collectFields(host, cell)
      if (fields.length === 0) return

      // Read per click rather than once when the listener is attached. The
      // span this scales by is the margin beside the frame, which changes with
      // every window resize; measured once, a page resized after load would
      // ripple on the old width's schedule. A click is rare enough that the
      // layout read costs nothing, and the bounding rects below force one
      // anyway.
      const scale = timeScaleFor(fields[0].canvas.parentElement?.clientWidth ?? 0)

      // Where the click landed on each field, in that field's own pixels.
      const points = new Map<Field, RipplePoint>()
      for (const f of fields) {
        const rect = f.canvas.getBoundingClientRect()
        points.set(f, { px: event.clientX - rect.left, py: event.clientY - rect.top })
      }

      const now = performance.now()
      const pageFields = fields.filter((f) => f.target)
      driver.ripple(onPage(pageFields), pageFields.map((f) => points.get(f) as RipplePoint), scale, now)
      const workerFields = fields.filter((f) => f.worker !== null)
      rippleInFieldWorker(inWorker(workerFields), workerFields.map((f) => points.get(f) as RipplePoint), scale, now)
    }

    host.addEventListener('pointerdown', onPointerDown)

    return () => {
      host.removeEventListener('pointerdown', onPointerDown)
      // Torn down mid-flight, cells would stay stranded at their peak scale and
      // opacity; both loops settle on the resting field.
      driver.settle()
      if (inWorker(fields).length > 0) settleFieldWorker()
    }
  }, [hostRef, enabled, intro, cell])
}
