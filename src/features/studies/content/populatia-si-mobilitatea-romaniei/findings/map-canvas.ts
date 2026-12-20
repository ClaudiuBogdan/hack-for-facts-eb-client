import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { GRID } from './map-style'
import { pixelRatio } from './d01.morph-painter'

/**
 * What the findings' canvas maps share: data loaded as the map nears the
 * screen, a painter kept to the box's size, density and theme, and a hover
 * that picks at most once a frame.
 */

export interface CanvasPainter {
  /** Matches the backing store to the box's CSS width; a no-op when unchanged. */
  resize(cssWidth: number): void
  /** Reads the theme's colours again and repaints. */
  restyle(): void
  stop(): void
  /** The rank under a point on the grid, or -1. */
  pick(x: number, y: number, slop: number): number
}

/** Loads once the box is within a screen's height of the viewport. `load` must be stable (module level). */
export function useLoadNear<T>(box: RefObject<HTMLElement | null>, load: () => Promise<T>): T | null {
  const [data, setData] = useState<T | null>(null)
  useEffect(() => {
    const node = box.current
    if (!node) return
    let live = true
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        load().then(
          (module) => {
            if (live) setData(module)
          },
          () => {
            // The outline stays; the data try again on the next visit.
          },
        )
      },
      { rootMargin: '100% 0px' },
    )
    observer.observe(node)
    return () => {
      live = false
      observer.disconnect()
    }
  }, [box, load])
  return data
}

/**
 * Creates the painter once the data are in, and keeps it sized: one repaint
 * per frame at most on resize, one on a move to a screen with another pixel
 * density, one on a theme change. `create` must be stable (module level).
 */
export function useCanvasPainter<D, P extends CanvasPainter>(
  box: RefObject<HTMLElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  data: D | null,
  create: (canvas: HTMLCanvasElement, data: D) => P,
): RefObject<P | null> {
  const painterRef = useRef<P | null>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    const node = box.current
    if (data === null || !canvas || !node) return
    const painter = create(canvas, data)
    painterRef.current = painter

    let frame = 0
    const resize = () => {
      frame = 0
      painter.resize(node.clientWidth)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(resize)
    }
    const sized = new ResizeObserver(schedule)
    sized.observe(node)

    // A move to a screen with another pixel density changes no CSS size.
    let density: MediaQueryList | null = null
    const onDensity = () => {
      schedule()
      watchDensity()
    }
    function watchDensity() {
      density?.removeEventListener('change', onDensity)
      density = window.matchMedia(`(resolution: ${pixelRatio()}dppx)`)
      density.addEventListener('change', onDensity)
    }
    watchDensity()

    // The theme lives in a class on <html>.
    const theme = new MutationObserver(() => painter.restyle())
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    painter.resize(node.clientWidth)
    canvas.dataset.ready = ''
    return () => {
      cancelAnimationFrame(frame)
      sized.disconnect()
      density?.removeEventListener('change', onDensity)
      theme.disconnect()
      painter.stop()
      painterRef.current = null
      delete canvas.dataset.ready
    }
  }, [data, box, canvasRef, create])
  return painterRef
}

/** How near, in CSS pixels, the pointer must come to a dot smaller than that. */
const PICK_SLOP = 7

/**
 * Hover: the pointer is read at most once a frame, and React renders only when
 * the circle under it changes. The canvas is never repainted for it. A finger's
 * tap ends with a leave; its box stays until the next tap.
 */
export function useHoverPick(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  painterRef: RefObject<CanvasPainter | null>,
  onTouch: () => void,
) {
  const [rank, setRank] = useState(-1)
  const pointer = useRef({ x: 0, y: 0 })
  const pickFrame = useRef(0)

  const pickNow = () => {
    pickFrame.current = 0
    const canvas = canvasRef.current
    const painter = painterRef.current
    if (!canvas || !painter) return
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0) return
    const scale = GRID.width / rect.width
    setRank(painter.pick((pointer.current.x - rect.left) * scale, (pointer.current.y - rect.top) * scale, PICK_SLOP * scale))
  }
  const onPointer = (event: PointerEvent<HTMLCanvasElement>) => {
    pointer.current = { x: event.clientX, y: event.clientY }
    onTouch()
    if (!pickFrame.current) pickFrame.current = requestAnimationFrame(pickNow)
  }
  const clear = () => {
    cancelAnimationFrame(pickFrame.current)
    pickFrame.current = 0
    setRank(-1)
  }
  useEffect(() => () => cancelAnimationFrame(pickFrame.current), [])
  const onLeave = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'mouse') clear()
  }
  return { rank, onPointer, onLeave, clear }
}

/** Plays a change once, the first time most of the box is on screen. `onPlay` must be stable. */
export function useAutoplay(box: RefObject<HTMLElement | null>, onPlay: () => void) {
  useEffect(() => {
    const node = box.current
    if (!node) return
    let timer = 0
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        timer = window.setTimeout(onPlay, 700)
      },
      { threshold: 0.6 },
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [box, onPlay])
}
