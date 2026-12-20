import { useLayoutEffect, useRef } from 'react'
import { fox, train, effects, finale } from './sprites'
import { landscape, WIDTH, HEIGHT } from './valley'

export function Postcard({
  phase,
  correct,
  paused,
  finalScore,
}: {
  readonly phase: number
  readonly correct: boolean | null
  readonly paused: boolean
  readonly finalScore?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const time = useRef(0)
  const moveStart = useRef(0)
  const backdrop = useRef<HTMLCanvasElement | null>(null)
  useLayoutEffect(() => {
    const layer = document.createElement('canvas')
    layer.width = WIDTH
    layer.height = HEIGHT
    const ctx = layer.getContext('2d')
    if (ctx) landscape(ctx, phase)
    backdrop.current = layer
  }, [phase])
  useLayoutEffect(() => {
    moveStart.current = time.current
  }, [phase, correct, finalScore])
  useLayoutEffect(() => {
    const node = ref.current
    const ctx = node?.getContext('2d')
    const layer = backdrop.current
    if (!node || !ctx || !layer) return
    let visible = false
    let timer: number | undefined
    const start = moveStart.current
    // Convert the score badge's position to pixels in the cropped artwork.
    const scale = Math.max(node.clientWidth / WIDTH, node.clientHeight / HEIGHT)
    const target = {
      x: (WIDTH - node.clientWidth / scale) * 0.38 + 42 / scale,
      y: (HEIGHT - node.clientHeight / scale) * 0.72 + 36 / scale,
    }
    const draw = () => {
      ctx.drawImage(layer, 0, 0)
      const elapsed = paused ? Infinity : time.current - start
      train(ctx, time.current)
      fox(ctx, time.current, correct, elapsed)
      effects(ctx, time.current, finalScore === undefined && correct, elapsed, target)
      if (finalScore !== undefined) finale(ctx, elapsed, finalScore)
    }
    const sync = () => {
      window.clearInterval(timer)
      if (!paused && visible && !document.hidden)
        timer = window.setInterval(() => {
          time.current += 80
          draw()
        }, 80)
    }
    draw()
    if (paused || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(node)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      window.clearInterval(timer)
    }
  }, [phase, correct, paused, finalScore])
  return (
    <canvas
      aria-hidden
      ref={ref}
      width={WIDTH}
      height={HEIGHT}
      className="absolute inset-0 size-full object-cover object-[38%_72%] [image-rendering:pixelated]"
    />
  )
}
