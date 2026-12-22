import { uatHitTest } from '@/components/maps/uat/uat-map-hit'
import type { UatMapGeometry } from '@/components/maps/uat/uat-map-geometry'
import type { Layer, Step } from './d02.rings.data'
import { GRID, LINE_WIDTH, MAP_INKS, type Ink } from './map-style'
import { pixelRatio, resolveInk } from './d01.morph-painter'
import type { CanvasPainter } from './map-canvas'

/**
 * The rings map's canvas painter: the 3,181 UATs, grey, and the 100
 * territories coloured layer by layer: the municipalities, the first ring, the
 * second. A layer arrives as a wave out from its municipalities, each UAT
 * fading in after a delay set by its distance; it leaves all at once. The grey
 * ground and the borders are drawn once per size and theme; a frame fills only
 * the layers' UATs, and a layer at rest is one path.
 */

export const RINGS_INKS: { readonly layers: readonly Ink[]; readonly outside: Ink } = {
  layers: [{ token: 'choropleth-5' }, { token: 'choropleth-3' }, { token: 'choropleth-1' }],
  outside: { token: 'muted' },
}

/** County lines a little stronger than finding 1's: here they cross coloured land, not white. */
const COUNTY_LINES: Ink = { ...MAP_INKS.counties, alpha: (MAP_INKS.counties.alpha ?? 1) + 0.15 }

/** A UAT's own fade, the wave's length over a layer, the wait before the next layer, a layer's exit. */
const FADE = 420
const SPREAD = 900
const NEXT = 1100
const OUT = 280

export interface RingsData {
  readonly geometry: UatMapGeometry
  readonly layers: Uint8Array
  /** Per UAT, 0–1: how far into its layer's wave it lights up. */
  readonly wave: Float32Array
}

interface LayerTime {
  shown: boolean
  showAt: number
  hideAt: number
}

function clamp(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

export class RingsPainter implements CanvasPainter {
  private readonly ctx: CanvasRenderingContext2D
  /** Only the two animated rings need individual paths. Layer zero is always drawn as one path. */
  private readonly shapes: readonly (Path2D | null)[]
  private dimmed: readonly number[] = []
  private readonly members: readonly (readonly number[])[]
  private readonly whole: readonly Path2D[]
  private readonly allShapes: Path2D
  private readonly counties: Path2D
  private readonly hit: ReturnType<typeof uatHitTest>
  private readonly times: LayerTime[]
  private ground: HTMLCanvasElement | null = null
  private borders: HTMLCanvasElement | null = null
  private inks: string[] = []
  private frame = 0

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly data: RingsData,
    step: Step,
    private readonly palette = RINGS_INKS,
  ) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No 2D canvas')
    this.ctx = ctx
    const { geometry, layers } = data
    this.shapes = geometry.paths.map((d, index) => (layers[index] === 1 || layers[index] === 2 ? new Path2D(d) : null))
    this.allShapes = new Path2D(geometry.paths.join(''))
    this.counties = new Path2D(geometry.countyBorders)
    const members: number[][] = [[], [], []]
    layers.forEach((layer, index) => {
      if (layer < 3) members[layer]?.push(index)
    })
    this.members = members
    this.whole = members.map((list) => new Path2D(list.map((index) => geometry.paths[index] ?? '').join('')))
    this.hit = uatHitTest(geometry)
    this.times = [0, 1, 2].map((layer) => ({ shown: layer <= step, showAt: layer <= step ? -Infinity : Infinity, hideAt: -Infinity }))
  }

  resize(cssWidth: number): void {
    const dpr = pixelRatio()
    const width = Math.round(cssWidth * dpr)
    const height = Math.round((width * GRID.height) / GRID.width)
    if (width === 0 || (width === this.canvas.width && height === this.canvas.height && this.ground)) return
    this.canvas.width = width
    this.canvas.height = height
    this.restyle()
  }

  restyle(): void {
    const host = this.canvas
    this.inks = this.palette.layers.map((ink) => resolveInk(host, ink))
    this.ground = this.layerCanvas((ctx) => {
      ctx.fillStyle = resolveInk(host, this.palette.outside)
      ctx.fill(this.allShapes)
    })
    this.borders = this.layerCanvas((ctx, scale) => {
      ctx.lineJoin = 'round'
      ctx.strokeStyle = resolveInk(host, MAP_INKS.edge)
      ctx.lineWidth = Math.min((LINE_WIDTH.edge * pixelRatio()) / scale, 4)
      ctx.stroke(this.allShapes)
      ctx.strokeStyle = resolveInk(host, COUNTY_LINES)
      ctx.lineWidth = (LINE_WIDTH.counties * pixelRatio()) / scale
      ctx.stroke(this.counties)
    })
    this.paint(performance.now())
  }

  private layerCanvas(draw: (ctx: CanvasRenderingContext2D, scale: number) => void): HTMLCanvasElement {
    const { width, height } = this.canvas
    const layer = document.createElement('canvas')
    layer.width = width
    layer.height = height
    const ctx = layer.getContext('2d')
    if (!ctx) return layer
    const scale = width / GRID.width
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    draw(ctx, scale)
    return layer
  }

  /** Shows the layers up to `step`; new ones arrive one after another, from the inside out. */
  to(step: Step, dimmed: readonly number[] = []): void {
    this.dimmed = dimmed
    const now = performance.now()
    const still = dimmed.length > 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let next = now
    this.times.forEach((time, layer) => {
      const want = layer <= step
      if (want && !time.shown) {
        time.shown = true
        time.showAt = still ? -Infinity : Math.max(now, next)
      } else if (!want && time.shown) {
        time.shown = false
        time.hideAt = still ? -Infinity : now
      }
      if (still && time.shown) time.showAt = -Infinity
      if (time.shown && Number.isFinite(time.showAt)) next = Math.max(next, time.showAt + NEXT)
    })
    if (still) {
      this.stop()
      this.paint(now)
      return
    }
    if (!this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  pick(x: number, y: number): number {
    return this.hit.at(x, y) ?? -1
  }

  stop(): void {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private readonly tick = (now: number): void => {
    this.frame = 0
    if (!this.paint(now)) this.frame = requestAnimationFrame(this.tick)
  }

  private shownAlpha(time: LayerTime, index: number, at: number): number {
    return clamp((at - time.showAt - (this.data.wave[index] ?? 0) * SPREAD) / FADE)
  }

  /** Paints one frame; true when every layer is at rest. */
  private paint(now: number): boolean {
    const { ctx, canvas, ground, borders } = this
    if (!ground || !borders || canvas.width === 0) return true
    const scale = canvas.width / GRID.width
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(ground, 0, 0)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)

    let rest = true
    this.times.forEach((time, layer) => {
      ctx.fillStyle = this.inks[layer] ?? ''
      const whole = this.whole[layer]
      if (time.shown && now >= time.showAt + SPREAD + FADE) {
        ctx.globalAlpha = this.dimmed.includes(layer) ? MAP_INKS.dim : 1
        if (whole) ctx.fill(whole)
        return
      }
      // Arriving: each UAT on its own wave delay. Leaving: all at once, from wherever the wave had got to.
      const fading = time.shown ? 1 : 1 - clamp((now - time.hideAt) / OUT)
      if (fading <= 0) return
      rest = false
      const at = time.shown ? now : time.hideAt
      for (const index of this.members[layer] ?? []) {
        const alpha = Math.min(this.shownAlpha(time, index, at), fading)
        const shape = this.shapes[index]
        if (alpha <= 0 || !shape) continue
        ctx.globalAlpha = alpha
        ctx.fill(shape)
      }
    })

    ctx.globalAlpha = 1
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(borders, 0, 0)
    return rest
  }
}

/** The layer each UAT is drawn in, for the legend's inks. */
export function layerInk(layer: Layer): Ink {
  return RINGS_INKS.layers[layer] ?? RINGS_INKS.outside
}
