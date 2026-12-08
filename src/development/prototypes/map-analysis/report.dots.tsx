import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import { buildGridIndex, nearestPoint } from './report.stats'

/**
 * Dots on a canvas, for the charts that draw one mark per UAT (3,186 of them on the TEST map): the strip plot and the
 * scatter. An SVG with that many nodes would be slow to lay out and heavy to keep; a canvas is one element.
 *
 * - The canvas is sized by its parent's measured CSS size times the device's pixel ratio, so the dots are sharp on a
 *   phone and never stretched (audit 3.3).
 * - It is drawn once per change of data, size or pixel ratio. Hover draws nothing here: the ring is an SVG mark above.
 * - The hit test is a grid index (`buildGridIndex`), so a pointer move looks at a few cells, not at every dot.
 */

function subscribeToPixelRatio(onChange: () => void): () => void {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** The device's pixel ratio; 1 on the server. A browser zoom fires `resize`, which reads it again. */
export function useDevicePixelRatio(): number {
  return useSyncExternalStore(
    subscribeToPixelRatio,
    () => window.devicePixelRatio || 1,
    () => 1,
  )
}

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
  const fullWidth = width + OVERDRAW * 2
  const fullHeight = height + OVERDRAW * 2

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || width <= 0 || height <= 0) return
    canvas.width = Math.round(fullWidth * ratio)
    canvas.height = Math.round(fullHeight * ratio)
    const context = canvas.getContext('2d')
    if (!context) return
    // The tokens are bare HSL triplets (`220 80% 35%`), read once per draw.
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
  }, [width, height, fullWidth, fullHeight, ratio, layers])

  return <canvas ref={ref} aria-hidden="true" className="absolute block" style={{ left: left - OVERDRAW, top: top - OVERDRAW, width: fullWidth, height: fullHeight }} />
}

/**
 * The dot nearest to the pointer, within `radius` CSS px: hover with a mouse, a tap on a touch screen (a tap elsewhere
 * clears it). State changes only when the nearest dot changes, at most once a frame.
 */
export function useNearestDot(x: ArrayLike<number>, y: ArrayLike<number>, radius = 16) {
  const index = useMemo(() => buildGridIndex(x, y, 24), [x, y])
  const [hovered, setHovered] = useState(-1)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const find = (event: PointerEvent<Element>, reach: number): number => {
    const box = event.currentTarget.getBoundingClientRect()
    return nearestPoint(index, event.clientX - box.left, event.clientY - box.top, reach)
  }
  const handlers = {
    onPointerMove: (event: PointerEvent<Element>) => {
      if (event.pointerType === 'touch') return
      const next = find(event, radius)
      cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(() => setHovered((previous) => (previous === next ? previous : next)))
    },
    onPointerLeave: (event: PointerEvent<Element>) => {
      if (event.pointerType === 'touch') return
      cancelAnimationFrame(frame.current)
      setHovered(-1)
    },
    // A finger is wider than a mouse pointer: a larger reach, and the dot stays until the next tap.
    onPointerDown: (event: PointerEvent<Element>) => {
      if (event.pointerType !== 'touch') return
      setHovered(find(event, Math.max(radius, 28)))
    },
  }
  // A dot index from before the data changed is not this data's.
  const valid = hovered >= 0 && hovered < Math.min(x.length, y.length) ? hovered : -1
  return { hovered: valid, handlers, clear: () => setHovered(-1) }
}
