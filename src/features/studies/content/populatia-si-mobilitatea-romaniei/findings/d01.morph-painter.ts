import type { GroupKey } from './d01.data'
import { DOT, GRID, GROUP_RANGES, LINE_WIDTH, MAP_INKS, peopleRadius, type Ink, type MapState } from './map-style'

/**
 * The canvas painter for finding 1's morph map. Browser-only: it is created in
 * an effect, after the dots module has loaded.
 *
 * Paint order, one rule: the larger a circle, the earlier. Groups follow rank,
 * so that is the 204, then the county lines (no line crosses a city), then the
 * 476, then the 2,501, each largest first. The 680 larger circles are drawn one
 * at a time; the 2,501 near-equal dots are one path. The county lines are
 * stroked once per size into an offscreen layer. Nothing runs while at rest.
 */

export interface DotsModule {
  readonly DOTS_XY: readonly number[]
  readonly DOTS_RESIDENTS: readonly number[]
  readonly DOTS_COUNTY_BORDERS: string
}

const MAX_DPR = 2
const DURATION = 1100
/** The west-to-east sweep: the eastmost circle starts this much later. */
const SWEEP = 450
const FADE = 280

function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

export function pixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, MAX_DPR)
}

interface GroupBuffers {
  readonly key: GroupKey
  /** The rank of the group's first circle. */
  readonly start: number
  readonly x: Float32Array
  readonly y: Float32Array
  readonly rPlaces: number
  readonly rPeople: Float32Array
  readonly delay: Float32Array
  /** Per circle: 0 is the equal dot, 1 the sized circle. */
  readonly at: Float32Array
  readonly from: Float32Array
  /** Per circle, this frame's radius. */
  readonly radius: Float32Array
}

/** Splits the ranked dots into the three groups, checking each against its claim. */
function buffersFrom(dots: DotsModule): readonly GroupBuffers[] {
  const total = GROUP_RANGES[GROUP_RANGES.length - 1]?.end
  if (dots.DOTS_RESIDENTS.length !== total || dots.DOTS_XY.length !== 2 * total) {
    throw new Error(`The dots do not match the claims: ${dots.DOTS_RESIDENTS.length} units, the claims count ${total}`)
  }
  return GROUP_RANGES.map(({ key, start, end, residents }) => {
    const size = end - start
    const group: GroupBuffers = {
      key,
      start,
      x: new Float32Array(size),
      y: new Float32Array(size),
      rPlaces: DOT,
      rPeople: new Float32Array(size),
      delay: new Float32Array(size),
      at: new Float32Array(size),
      from: new Float32Array(size),
      radius: new Float32Array(size).fill(DOT),
    }
    let sum = 0
    for (let index = 0; index < size; index += 1) {
      const rank = start + index
      const x = dots.DOTS_XY[2 * rank] ?? 0
      const people = dots.DOTS_RESIDENTS[rank] ?? 0
      sum += people
      group.x[index] = x
      group.y[index] = dots.DOTS_XY[2 * rank + 1] ?? 0
      group.rPeople[index] = peopleRadius(people)
      group.delay[index] = (x / GRID.width) * SWEEP
    }
    if (sum !== residents) throw new Error(`Group ${key}: the dots sum to ${sum} residents, the claim to ${residents}`)
    return group
  })
}

/** A theme token as a CSS colour, read from the host so the theme follows. */
export function resolveInk(host: Element, ink: Ink): string {
  const value = getComputedStyle(host).getPropertyValue(`--${ink.token}`).trim()
  return `hsl(${value} / ${ink.alpha ?? 1})`
}

export class MorphPainter {
  private readonly ctx: CanvasRenderingContext2D
  private readonly groups: readonly GroupBuffers[]
  private readonly counties: Path2D
  private readonly alpha: Record<GroupKey, number> = { top: 1, middle: 1, small: 1 }
  private alphaFrom: Record<GroupKey, number> = { top: 1, middle: 1, small: 1 }
  private alphaTo: Record<GroupKey, number> = { top: 1, middle: 1, small: 1 }
  private target = 0
  private start = -Infinity
  private frame = 0
  private layer: HTMLCanvasElement | null = null
  private colors: Record<GroupKey, string> = { top: '', middle: '', small: '' }
  private edge = ''

  constructor(
    private readonly canvas: HTMLCanvasElement,
    dots: DotsModule,
    state: MapState,
    focus: GroupKey | null,
  ) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No 2D canvas')
    this.ctx = ctx
    this.groups = buffersFrom(dots)
    this.counties = new Path2D(dots.DOTS_COUNTY_BORDERS)
    // Starts where the reader already is, without playing.
    this.jump(state, focus)
  }

  /**
   * Matches the backing store to the box's CSS size; a no-op when the pixel
   * size has not changed. Repaints the line layer and the current frame.
   */
  resize(cssWidth: number): void {
    const dpr = pixelRatio()
    const width = Math.round(cssWidth * dpr)
    const height = Math.round((width * GRID.height) / GRID.width)
    if (width === 0 || (width === this.canvas.width && height === this.canvas.height && this.layer)) return
    this.canvas.width = width
    this.canvas.height = height
    this.restyle()
  }

  /** Reads the theme's colours again and repaints. */
  restyle(): void {
    const { groups } = MAP_INKS
    this.colors = { top: resolveInk(this.canvas, groups.top), middle: resolveInk(this.canvas, groups.middle), small: resolveInk(this.canvas, groups.small) }
    this.edge = resolveInk(this.canvas, MAP_INKS.edge)
    this.layer = this.paintLayer()
    this.paint(performance.now())
  }

  private paintLayer(): HTMLCanvasElement {
    const { width, height } = this.canvas
    const layer = document.createElement('canvas')
    layer.width = width
    layer.height = height
    const ctx = layer.getContext('2d')
    if (!ctx) return layer
    const scale = width / GRID.width
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.lineJoin = 'round'
    ctx.strokeStyle = resolveInk(this.canvas, MAP_INKS.counties)
    ctx.lineWidth = (LINE_WIDTH.counties * pixelRatio()) / scale
    ctx.stroke(this.counties)
    return layer
  }

  /** Moves toward a state and a focus; instant under reduced motion. */
  to(state: MapState, focus: GroupKey | null): void {
    const target = state === 'people' ? 1 : 0
    const focused = (key: GroupKey) => (focus === null || focus === key ? 1 : MAP_INKS.dim)
    if (target === this.target && this.alphaTo.top === focused('top') && this.alphaTo.middle === focused('middle') && this.alphaTo.small === focused('small')) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.jump(state, focus)
      this.paint(performance.now())
      return
    }
    for (const group of this.groups) group.from.set(group.at)
    this.alphaFrom = { ...this.alpha }
    this.aim(state, focus)
    this.start = performance.now()
    if (!this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  private jump(state: MapState, focus: GroupKey | null): void {
    this.aim(state, focus)
    for (const group of this.groups) group.from.fill(this.target)
    this.alphaFrom = { ...this.alphaTo }
    this.start = -Infinity
  }

  private aim(state: MapState, focus: GroupKey | null): void {
    this.target = state === 'people' ? 1 : 0
    const shown = (key: GroupKey) => (focus === null || focus === key ? 1 : MAP_INKS.dim)
    this.alphaTo = { top: shown('top'), middle: shown('middle'), small: shown('small') }
  }

  /**
   * The rank of the locality under a point on the grid, or -1. Of the circles
   * within reach (their radius, or `slop` for those smaller), the one the point
   * is most inside: near a small dot over a big circle, the dot. Groups dimmed
   * by the picker are skipped. One pass over this frame's radii, so it is right
   * mid-animation too; microseconds for 3,181 circles.
   */
  pick(x: number, y: number, slop: number): number {
    let best = -1
    let bestScore = 1
    for (const group of this.groups) {
      if (this.alphaTo[group.key] < 1) continue
      for (let index = 0; index < group.x.length; index += 1) {
        const reach = Math.max(group.radius[index] ?? 0, slop)
        const dx = (group.x[index] ?? 0) - x
        const dy = (group.y[index] ?? 0) - y
        const squared = dx * dx + dy * dy
        if (squared > reach * reach) continue
        const score = Math.sqrt(squared) / reach
        if (score <= bestScore) {
          bestScore = score
          best = group.start + index
        }
      }
    }
    return best
  }

  stop(): void {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private readonly tick = (now: number): void => {
    this.frame = 0
    if (!this.paint(now)) this.frame = requestAnimationFrame(this.tick)
  }

  /** Advances a group to this frame's radii; false while any circle is still moving. */
  private advance(group: GroupBuffers, elapsed: number): boolean {
    let settled = true
    for (let index = 0; index < group.x.length; index += 1) {
      const progress = clamp01((elapsed - (group.delay[index] ?? 0)) / DURATION)
      if (progress < 1) settled = false
      const from = group.from[index] ?? 0
      const at = from + (this.target - from) * ease(progress)
      group.at[index] = at
      group.radius[index] = group.rPlaces + ((group.rPeople[index] ?? 0) - group.rPlaces) * at
    }
    return settled
  }

  private circle(group: GroupBuffers, index: number): void {
    const x = group.x[index] ?? 0
    const y = group.y[index] ?? 0
    const r = group.radius[index] ?? 0
    this.ctx.moveTo(x + r, y)
    this.ctx.arc(x, y, r, 0, Math.PI * 2)
  }

  /** Paints one frame; true when nothing is moving any more. */
  private paint(now: number): boolean {
    const { ctx, canvas, layer } = this
    if (!layer || canvas.width === 0) return true
    const elapsed = now - this.start
    const fade = ease(clamp01(elapsed / FADE))
    let settled = fade >= 1
    const scale = canvas.width / GRID.width

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.strokeStyle = this.edge
    ctx.lineWidth = (LINE_WIDTH.edge * pixelRatio()) / scale

    for (const group of this.groups) {
      const key = group.key
      if (!this.advance(group, elapsed)) settled = false
      if (key === 'middle') {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        ctx.drawImage(layer, 0, 0)
        ctx.setTransform(scale, 0, 0, scale, 0, 0)
      }
      this.alpha[key] = this.alphaFrom[key] + (this.alphaTo[key] - this.alphaFrom[key]) * fade
      ctx.globalAlpha = this.alpha[key]
      ctx.fillStyle = this.colors[key]
      if (key === 'small') {
        ctx.beginPath()
        for (let index = 0; index < group.x.length; index += 1) this.circle(group, index)
        ctx.fill()
        ctx.stroke()
        continue
      }
      for (let index = 0; index < group.x.length; index += 1) {
        ctx.beginPath()
        this.circle(group, index)
        ctx.fill()
        ctx.stroke()
      }
    }
    return settled
  }
}
