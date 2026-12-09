import type { FieldCell } from '@/features/landing/lib/pixel-art'
import {
  OPACITY_HEADROOM,
  PEAK_SCALE,
  RIPPLE_CELL_FACTOR,
  RIPPLE_DISTANCE_EXPONENT,
  RIPPLE_FALLOFF_PX,
  RIPPLE_JITTER_MS,
  RIPPLE_MS_PER_PX,
  smoothstep,
} from '@/features/landing/lib/field-motion'

/**
 * How the margin field is drawn and animated, with no DOM in it.
 *
 * This is the one copy of the drawing code. The page runs it on the main
 * thread, and the field's worker (`field.worker.ts`) runs the same functions
 * against an `OffscreenCanvas` — which is why nothing here may touch `window`,
 * `document` or an element: a worker has none of them. Everything that does
 * (the breakpoint, the click, the canvas's box) stays in `pixel-canvas.tsx`
 * and reaches this module as numbers.
 *
 * Why the field is a canvas at all, and how the motion was transcribed from
 * the stylesheet it replaced, is in `pixel-canvas.tsx`.
 */

/** Below this a cell is invisible, and the tail holds thousands of them. */
const MIN_ALPHA = 0.004

/** Samples in each easing lookup table. Well past what a 60Hz frame resolves. */
const EASE_SAMPLES = 256

/**
 * A cubic-bezier timing function, sampled once into a table.
 *
 * Solving the curve exactly needs Newton-Raphson per call, and this is called
 * once per cell per frame — nearly four thousand times at 12px. The table is
 * built once and interpolated, which is a rounding difference no display can
 * show and a cost that does not scale with the field.
 */
function easing(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx

  const table = new Float32Array(EASE_SAMPLES + 1)
  for (let i = 0; i <= EASE_SAMPLES; i += 1) {
    const x = i / EASE_SAMPLES
    let t = x
    for (let n = 0; n < 8; n += 1) {
      const dx = sampleX(t) - x
      if (Math.abs(dx) < 1e-6) break
      const d = slopeX(t)
      if (Math.abs(d) < 1e-6) break
      t -= dx / d
    }
    table[i] = sampleY(t)
  }

  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    const pos = x * EASE_SAMPLES
    const i = Math.floor(pos)
    const f = pos - i
    return table[i] + (table[i + 1] - table[i]) * f
  }
}

/** The two curves the stylesheet names, in the same order it names them. */
const INTRO_EASE = easing(0.22, 0.9, 0.3, 1)
const RIPPLE_EASE = easing(0.16, 0.84, 0.24, 1)

/** Keyframe offsets, matching `tpz-intro` and `tpz-ripple`. */
const INTRO_STOPS = [0, 0.3, 0.64, 1] as const
const RIPPLE_STOPS = [0, 0.28, 0.62, 1] as const

/** The recoil each animation settles back through, as a fraction of its peak. */
const INTRO_RECOIL = 0.13
const RIPPLE_RECOIL = 0.16

/** Opacity at the recoil, as a fraction of resting. */
const INTRO_RECOIL_OPACITY = 0.74
const RIPPLE_RECOIL_OPACITY = 0.76

/**
 * One side's field, flattened into typed arrays.
 *
 * Arrays of numbers rather than an array of objects because the draw loop
 * touches every cell on every frame: this keeps the hot path reading contiguous
 * memory instead of chasing four thousand pointers. Typed arrays also cross to
 * the worker as one copy each.
 */
export type PackedField = {
  readonly count: number
  readonly x: Float32Array
  readonly y: Float32Array
  readonly size: Float32Array
  /** Resting opacity, the value everything else is built on top of. */
  readonly o: Float32Array
  /** Intro peak opacity and scale. */
  readonly oi: Float32Array
  readonly s: Float32Array
  /** Intro delay and this cell's own duration. */
  readonly dw: Float32Array
  readonly du: Float32Array
  /** Centres and jitter, for the ripple. */
  readonly cx: Float32Array
  readonly cy: Float32Array
  readonly jitter: Float32Array
  /** Ripple delay, peak opacity and peak scale. Rewritten on every click. */
  readonly dp: Float32Array
  readonly op: Float32Array
  readonly sp: Float32Array
  /** Contiguous index ranges sharing a fill, so fillStyle is set eight times a
      frame rather than once per cell. */
  readonly runs: readonly { readonly start: number; readonly end: number; readonly fill: string }[]
  /** When the last cell of the intro finishes, measured from the wave's start. */
  readonly introEndMs: number
  readonly width: number
  readonly height: number
  /** The intro's sideways displacement, inward for whichever edge this is. */
  readonly drift: number
  /** The module this was built at, so a driver can check it is animating the
      field that is actually on screen. */
  readonly cell: FieldCell
}

/**
 * The part of a 2D context the field draws with. A `CanvasRenderingContext2D`
 * on the page and an `OffscreenCanvasRenderingContext2D` in the worker both
 * are one.
 */
export type FieldContext = {
  clearRect(x: number, y: number, width: number, height: number): void
  fillRect(x: number, y: number, width: number, height: number): void
  fillStyle: unknown
  globalAlpha: number
}

/** A canvas's context and the field drawn into it. */
export type FieldTarget = {
  readonly ctx: FieldContext
  readonly packed: PackedField
}

/** Which animation is running and how long it has run; null is the resting field. */
export type FieldPhase = { readonly mode: 'intro' | 'ripple'; readonly elapsed: number } | null

/**
 * Draw one frame.
 *
 * `phase` is null for the resting field. Otherwise it carries which animation
 * is running and how long it has been running, and each cell is placed on its
 * own segment of the keyframe list from there. A cell whose delay has not
 * elapsed, or whose duration is spent, evaluates to its resting values — which
 * is what `animation-fill-mode: both` means in the stylesheet.
 */
export function drawFrame({ ctx, packed }: FieldTarget, phase: FieldPhase) {
  ctx.clearRect(0, 0, packed.width, packed.height)

  const intro = phase?.mode === 'intro'
  const stops = intro ? INTRO_STOPS : RIPPLE_STOPS
  const ease = intro ? INTRO_EASE : RIPPLE_EASE
  const recoil = intro ? INTRO_RECOIL : RIPPLE_RECOIL
  const recoilOpacity = intro ? INTRO_RECOIL_OPACITY : RIPPLE_RECOIL_OPACITY

  for (const run of packed.runs) {
    ctx.fillStyle = run.fill
    for (let i = run.start; i < run.end; i += 1) {
      const rest = packed.o[i]
      let alpha = rest
      let scale = 1
      let dx = 0

      if (phase) {
        const delay = intro ? packed.dw[i] : packed.dp[i]
        const duration = intro ? packed.du[i] : packed.du[i] * RIPPLE_CELL_FACTOR
        const p = duration > 0 ? (phase.elapsed - delay) / duration : 1

        if (p > 0 && p < 1) {
          const peakAlpha = intro ? packed.oi[i] : packed.op[i]
          const peakScale = intro ? packed.s[i] : packed.sp[i]
          const settled = 1 - (peakScale - 1) * recoil

          // Which pair of keyframes this instant falls between. The easing is
          // applied per segment, as CSS applies it, not across the whole run.
          if (p < stops[1]) {
            const e = ease(p / stops[1])
            alpha = rest + (peakAlpha - rest) * e
            scale = 1 + (peakScale - 1) * e
            if (intro) dx = packed.drift * e
          } else if (p < stops[2]) {
            const e = ease((p - stops[1]) / (stops[2] - stops[1]))
            alpha = peakAlpha + (rest * recoilOpacity - peakAlpha) * e
            scale = peakScale + (settled - peakScale) * e
            if (intro) dx = packed.drift * (1 - e)
          } else {
            const e = ease((p - stops[2]) / (1 - stops[2]))
            alpha = rest * recoilOpacity + (rest - rest * recoilOpacity) * e
            scale = settled + (1 - settled) * e
          }
        }
      }

      if (alpha < MIN_ALPHA) continue

      ctx.globalAlpha = alpha > 1 ? 1 : alpha
      const size = packed.size[i]
      if (scale === 1) {
        ctx.fillRect(packed.x[i] + dx, packed.y[i], size, size)
      } else {
        // Scaled about the cell's own centre, which is what the stylesheet's
        // transform-box: fill-box and transform-origin: center produce.
        const grown = size * scale
        const off = (grown - size) / 2
        ctx.fillRect(packed.x[i] - off + dx, packed.y[i] - off, grown, grown)
      }
    }
  }
  ctx.globalAlpha = 1
}

/**
 * Schedules a ripple from `(px, py)`, in the field's own pixels: each cell's
 * delay, peak opacity and peak scale. Returns when its last cell settles,
 * measured from the click.
 *
 * `scale` stretches the delays for the span on screen (`timeScaleFor`).
 */
export function scheduleRipple(packed: PackedField, px: number, py: number, scale: number): number {
  let latest = 0
  for (let i = 0; i < packed.count; i += 1) {
    const distance = Math.hypot(packed.cx[i] - px, packed.cy[i] - py)
    const amplitude = smoothstep(Math.max(0, 1 - distance / RIPPLE_FALLOFF_PX))
    const delay =
      (Math.pow(distance, RIPPLE_DISTANCE_EXPONENT) * RIPPLE_MS_PER_PX + packed.jitter[i] * RIPPLE_JITTER_MS) *
      scale
    packed.dp[i] = delay
    packed.op[i] = Math.min(1, packed.o[i] + OPACITY_HEADROOM * amplitude)
    packed.sp[i] = 1 + (PEAK_SCALE - 1) * amplitude
    latest = Math.max(latest, delay + packed.du[i] * RIPPLE_CELL_FACTOR)
  }
  return latest
}

/** Where a click landed on each target, in that target's own pixels. */
export type RipplePoint = { readonly px: number; readonly py: number }

/**
 * One animation frame loop for every field it is handed.
 *
 * One loop for both margins rather than one each: two loops would double the
 * per-frame overhead and, more to the point, a ripple has to reach both sides
 * from the same instant and the same click.
 *
 * Nothing runs when nothing is animating. The loop stops itself once the last
 * cell has settled, exactly as the stylesheet's classes are dropped, so an idle
 * page holds no animation frame at all.
 *
 * The clock is the caller's: `at` and the frame times are on the same
 * timeline, which on the page is `performance.now()` and in the worker is the
 * worker's own. `shown` is asked on every frame, because a loop knows nothing
 * about `display: none` (see `useCanvasFieldMotion`).
 */
export function createFieldDriver({
  requestFrame,
  cancelFrame,
  shown,
}: {
  readonly requestFrame: (callback: (now: number) => void) => number
  readonly cancelFrame: (frame: number) => void
  readonly shown: () => boolean
}) {
  let targets: readonly FieldTarget[] = []
  let frame = 0
  let mode: 'intro' | 'ripple' = 'intro'
  let startAt = 0
  let endAt = 0

  const tick = (now: number) => {
    // Ended, or hidden mid-flight: settle on the resting field, so a window
    // widened again shows the field at rest rather than a stranded frame.
    if (now >= endAt || !shown()) {
      for (const target of targets) drawFrame(target, null)
      frame = 0
      return
    }
    const elapsed = now - startAt
    if (elapsed >= 0) for (const target of targets) drawFrame(target, { mode, elapsed })
    frame = requestFrame(tick)
  }

  const run = (next: 'intro' | 'ripple', from: number, until: number) => {
    mode = next
    startAt = from
    endAt = until
    if (frame === 0) frame = requestFrame(tick)
  }

  return {
    /** Plays the intro over `fields`, starting at `at`. */
    intro(fields: readonly FieldTarget[], at: number) {
      if (fields.length === 0) return
      targets = fields
      run('intro', at, at + Math.max(...fields.map((t) => t.packed.introEndMs)))
    },
    /** Ripples `fields` from a click at `at`, `points[i]` being where it landed on `fields[i]`. */
    ripple(fields: readonly FieldTarget[], points: readonly RipplePoint[], scale: number, at: number) {
      if (fields.length === 0) return
      targets = fields
      let latest = 0
      fields.forEach(({ packed }, i) => {
        latest = Math.max(latest, scheduleRipple(packed, points[i].px, points[i].py, scale))
      })
      run('ripple', at, at + latest)
    },
    /**
     * Stops mid-flight and leaves every field at rest. Torn down mid-flight,
     * cells would stay stranded at their peak scale and opacity; the
     * stylesheet got this for free — dropping the class snapped every cell
     * back to rest — so the canvas has to do it explicitly.
     */
    settle() {
      if (frame === 0) return
      cancelFrame(frame)
      frame = 0
      for (const target of targets) drawFrame(target, null)
    },
  }
}

export type FieldDriver = ReturnType<typeof createFieldDriver>
