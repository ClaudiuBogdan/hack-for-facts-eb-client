/**
 * Draws what moves in the Christmas scenery beyond CSS: the falling snow, at
 * most sixty times a second, and only while it is on screen.
 *
 * It knows nothing of the page. Everything it needs is told to it in messages,
 * so the same code runs in a worker (`christmas-motion.worker.ts`) or, where
 * a worker cannot draw, on the page (`christmas-motion.ts`).
 */

export type Surface = HTMLCanvasElement | OffscreenCanvas
export type Size = { readonly width: number; readonly height: number; readonly ratio: number }

export type MotionMessage =
  | { readonly type: 'snow'; readonly canvas: Surface; readonly crystals: ImageBitmap; readonly dark: boolean; readonly size: Size }
  | { readonly type: 'theme'; readonly dark: boolean }
  | { readonly type: 'size'; readonly size: Size }
  | { readonly type: 'seen'; readonly seen: boolean }
  | { readonly type: 'stop' }

type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
const brushOf = (canvas: Surface) => (canvas as OffscreenCanvas).getContext('2d') as Brush | null

const TAU = Math.PI * 2
const mix = (a: number, b: number, k: number) => a + (b - a) * k

function seeded(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let v = Math.imul(a ^ (a >>> 15), 1 | a)
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
}

// ─────────────────────────────────────────────────────────── the snow ──

const KINDS = 6
/** A crystal fills this much of its square in the picture. */
const FILL = 0.88

/**
 * From the farthest to the nearest: soft clumps, then single crystals. `count`
 * is for a hero of 1280 × 720. `loose` is how much a flake is at the wind's mercy.
 */
const LAYERS = [
  { crystal: false, count: 120, size: [1.5, 2.8], speed: [24, 34], loose: 0.36, alpha: 0.85 },
  { crystal: false, count: 64, size: [3, 5.4], speed: [38, 56], loose: 0.65, alpha: 0.95 },
  { crystal: true, count: 34, size: [11, 18], speed: [38, 54], loose: 0.8, alpha: 0.95 },
  { crystal: true, count: 13, size: [20, 32], speed: [56, 78], loose: 1.1, alpha: 1 },
] as const

type Flake = { readonly crystal: boolean; readonly loose: number; readonly kind: number; readonly x: number; readonly y: number; readonly size: number; readonly speed: number; readonly alpha: number; readonly pace: number; readonly phase: number; readonly rock: number; readonly spin: number }

function scatter(area: number): readonly Flake[] {
  const next = seeded(24)
  return LAYERS.flatMap((layer) =>
    Array.from({ length: Math.max(3, Math.round(layer.count * area)) }, (): Flake => {
      const large = next() ** 1.5
      return {
        crystal: layer.crystal, loose: layer.loose, kind: Math.floor(next() * KINDS), x: next(), y: next(),
        size: mix(layer.size[0], layer.size[1], large), speed: mix(layer.speed[0], layer.speed[1], 0.7 * large + 0.3 * next()), alpha: layer.alpha * (0.78 + 0.22 * next()),
        // A large crystal rocks slowly, a small one quickly.
        pace: mix(2.2, 1.1, large) * (0.8 + 0.4 * next()) * (next() < 0.5 ? -1 : 1), phase: next() * TAU, rock: 0.5 + 0.6 * next(), spin: (next() - 0.5) * 0.7,
      }
    }),
  )
}

/** White snow does not show on a white page: by day it is the blue of ice in shade. */
const inkOf = (dark: boolean) => (dark ? '248 251 255' : '158 187 224')

/** Somewhere to draw that is never shown, on the page or in a worker. */
function sheetOf(width: number, height: number): Surface {
  if (typeof document === 'undefined') return new OffscreenCanvas(width, height)
  return Object.assign(document.createElement('canvas'), { width, height })
}

function clumpOf(dark: boolean): Surface {
  const canvas = sheetOf(32, 32)
  const c = brushOf(canvas)
  if (c) {
    const ink = inkOf(dark)
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, `rgb(${ink})`)
    g.addColorStop(0.42, `rgb(${ink} / 0.95)`)
    g.addColorStop(0.7, `rgb(${ink} / 0.5)`)
    g.addColorStop(1, `rgb(${ink} / 0)`)
    c.fillStyle = g
    c.fillRect(0, 0, 32, 32)
  }
  return canvas
}

/** The picture's own crystals, with their light and shade, tinted for the page they fall over. */
function crystalsOf(picture: ImageBitmap, dark: boolean): Surface {
  const canvas = sheetOf(picture.width, picture.height)
  const c = brushOf(canvas)
  if (c) {
    c.drawImage(picture, 0, 0)
    c.globalCompositeOperation = 'multiply'
    c.fillStyle = `rgb(${inkOf(dark)})`
    c.fillRect(0, 0, canvas.width, canvas.height)
    // Multiplying paints the empty ground as well; keep only where the picture is.
    c.globalCompositeOperation = 'destination-in'
    c.drawImage(picture, 0, 0)
  }
  return canvas
}

function createSnow(canvas: Surface, picture: ImageBitmap) {
  const c = brushOf(canvas)
  if (!c) return undefined
  let clump: Surface | undefined
  let crystals: Surface | undefined
  let width = 0
  let height = 0
  let ratio = 1
  let flakes: readonly Flake[] = []

  const tint = (dark: boolean) => {
    clump = clumpOf(dark)
    crystals = crystalsOf(picture, dark)
  }
  const fit = (size: Size) => {
    width = size.width
    height = size.height
    // Flakes are soft: past one and a half, more pixels cost fill and show nothing.
    ratio = Math.min(size.ratio, 1.5)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    // A small screen gets more than its share, or it would hardly be snowing.
    flakes = scatter(0.85 * ((width * height) / (1280 * 720)) ** 0.75)
  }

  /**
   * A flat crystal falls as a leaf does. It rocks: in the middle of the swing
   * the air holds it up and it slides across, at either end it stands a little
   * on its edge and slips down. Eddies carry neighbours along together. All of
   * it is a function of the time, so a dropped frame loses nothing.
   */
  const draw = (t: number) => {
    if (!clump || !crystals) return
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, canvas.width, canvas.height)
    const wind = 17 * t + 9 * Math.sin(t * 0.52) + 5 * Math.sin(t * 1.21 + 1.1)
    for (const f of flakes) {
      const room = f.size + 24
      const down = height + 2 * room
      const over = width + 2 * room
      const beat = f.phase + f.pace * t
      const slip = f.crystal ? (0.15 * f.speed * Math.sin(2 * beat)) / f.pace : 0
      const y = ((f.y * down + (f.speed + 10) * t - slip) % down) - room
      const slide = f.crystal ? (0.8 * f.rock * f.speed * Math.cos(beat)) / Math.abs(f.pace) : 3 * f.loose * Math.sin(beat)
      const eddy = f.loose * (13 * Math.sin(y / 170 + t * 0.55 + f.x * 2.2) + 6 * Math.sin(y / 74 - t * 0.9 + f.x * 5))
      const raw = f.x * over + f.loose * wind + slide + eddy
      const x = (((raw % over) + over) % over) - room
      c.globalAlpha = f.alpha
      if (!f.crystal) {
        c.setTransform(ratio, 0, 0, ratio, 0, 0)
        c.drawImage(clump, x - f.size * 0.72, y - f.size * 0.72, f.size * 1.44, f.size * 1.44)
        continue
      }
      const cell = crystals.width / KINDS
      const full = f.size / FILL
      const on = f.phase + f.spin * t + 0.22 * Math.sin(beat + 0.6)
      const flat = Math.cos(f.rock * Math.sin(beat))
      const cos = Math.cos(on)
      const sin = Math.sin(on)
      c.setTransform(ratio * cos, ratio * sin, -ratio * sin * flat, ratio * cos * flat, ratio * x, ratio * y)
      c.drawImage(crystals, f.kind * cell, 0, cell, cell, -full / 2, -full / 2, full, full)
    }
  }
  return { draw, fit, tint }
}

// ─────────────────────────────────────────────────────────── the loop ──

const FRAME_MS = 1000 / 60

/** Gives back what to tell it things with. */
export function createMotion(): (message: MotionMessage) => void {
  let seen = false
  let snow: ReturnType<typeof createSnow>
  let frame = 0
  let drawn = 0
  /** Seconds of motion so far: time off screen does not count, so nothing jumps on the way back. */
  let age = 60

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop)
    const since = now - drawn
    // A faster screen gets every other frame; a little early is on time.
    if (since < FRAME_MS - 3) return
    drawn = now
    age += Math.min(since, 100) / 1000
    snow?.draw(age)
  }
  const pace = () => {
    const wanted = snow && seen
    if (wanted && !frame) {
      drawn = performance.now()
      frame = requestAnimationFrame(loop)
    } else if (!wanted && frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
  }

  return (message) => {
    switch (message.type) {
      case 'snow':
        snow = createSnow(message.canvas, message.crystals)
        snow?.tint(message.dark)
        snow?.fit(message.size)
        break
      case 'theme':
        snow?.tint(message.dark)
        break
      case 'size':
        snow?.fit(message.size)
        break
      case 'seen':
        seen = message.seen
        break
      case 'stop':
        seen = false
        break
    }
    pace()
  }
}
