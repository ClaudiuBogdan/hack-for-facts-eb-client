import { useEffect, useRef } from 'react'
import { useDarkTheme, useDevicePixelRatio } from './use-canvas-environment'

/**
 * Dots on a canvas, for the charts that draw one mark per UAT (3,186 of them on a national map): the strip plot and the
 * scatter. An SVG with that many nodes would be slow to lay out and heavy to keep; a canvas is one element.
 *
 * - The canvas is its box's CSS size times the device's pixel ratio, so the dots are sharp on a phone, never stretched.
 * - It is drawn once per change of data, size, pixel ratio or theme. Hover draws nothing here: the ring is SVG above.
 */

/** A set of dots in one colour: a design token's name, an opacity, a radius. `order` draws a subset, in its order. */
export interface DotLayer {
  readonly x: ArrayLike<number>
  readonly y: ArrayLike<number>
  readonly order?: ArrayLike<number>
  readonly token: 'primary' | 'muted-foreground' | 'foreground'
  readonly alpha: number
  readonly radius: number
}

/** Room around the plot for the dots on its edges: a dot at the axis' end is drawn whole, not cut by the canvas. */
const OVERDRAW = 6

export function DotCanvas({ left, top, width, height, layers }: Readonly<{ left: number; top: number; width: number; height: number; layers: readonly DotLayer[] }>) {
  const ref = useRef<HTMLCanvasElement>(null)
  const ratio = useDevicePixelRatio()
  const dark = useDarkTheme()
  const fullWidth = width + OVERDRAW * 2
  const fullHeight = height + OVERDRAW * 2

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || width <= 0 || height <= 0) return
    canvas.width = Math.round(fullWidth * ratio)
    canvas.height = Math.round(fullHeight * ratio)
    const context = canvas.getContext('2d')
    if (!context) return
    // The tokens are bare HSL triplets (`220 80% 35%`), read at each draw: the theme decides them.
    const style = getComputedStyle(canvas)
    context.setTransform(ratio, 0, 0, ratio, OVERDRAW * ratio, OVERDRAW * ratio)
    context.clearRect(-OVERDRAW, -OVERDRAW, fullWidth, fullHeight)
    for (const layer of layers) {
      const triplet = style.getPropertyValue(`--${layer.token}`).trim() || '0 0% 40%'
      context.fillStyle = `hsl(${triplet} / ${layer.alpha})`
      const count = layer.order ? layer.order.length : Math.min(layer.x.length, layer.y.length)
      for (let step = 0; step < count; step += 1) {
        const index = layer.order ? layer.order[step]! : step
        const x = layer.x[index]!
        const y = layer.y[index]!
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue
        // One fill per dot, so overlapping dots add up: density reads as depth of colour.
        context.beginPath()
        context.arc(x, y, layer.radius, 0, Math.PI * 2)
        context.fill()
      }
    }
  }, [width, height, fullWidth, fullHeight, ratio, dark, layers])

  return <canvas ref={ref} aria-hidden="true" className="absolute block" style={{ left: left - OVERDRAW, top: top - OVERDRAW, width: fullWidth, height: fullHeight }} />
}
