import { actions } from './animation'
import { useEffect, useRef } from 'react'
import { Commute, Generations } from './journeys'
import { Homes, Metropolis, Village } from './neighbourhoods'
import { Budget, Construction, TownHall } from './public-buildings'

const scenes = [Homes, Generations, Metropolis, Village, Construction, Commute, Budget, TownHall]

function prepare(svg: SVGSVGElement) {
  return Array.from(svg.querySelectorAll<SVGGraphicsElement>('[data-motion]'), (layer) => {
    const { frames, ...timing } = actions[layer.dataset.motion as keyof typeof actions]
    const animation = layer.animate(frames, { ...timing, fill: 'backwards' })
    animation.pause()
    return animation
  })
}

export function Pixel({ n, large = false }: { readonly n: number; readonly large?: boolean }) {
  const Scene = scenes[n - 1]
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = ref.current
    if (!large || !svg || !window.IntersectionObserver || !svg.animate) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduced.matches) return
    const animations = prepare(svg)
    // Keep the first frame ready below the fold. A partial scroll back across
    // the threshold must not restart an animation while the picture is visible.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          for (const animation of animations) {
            animation.pause()
            animation.currentTime = 0
          }
        } else if (entry.intersectionRatio >= 0.5) {
          for (const animation of animations) {
            if (animation.playState === 'paused') animation.play()
          }
        }
      },
      { threshold: [0, 0.5] },
    )
    const stop = () => {
      observer.disconnect()
      animations.forEach((a) => a.cancel())
      reduced.removeEventListener('change', stop)
    }
    observer.observe(svg)
    reduced.addEventListener('change', stop)
    return stop
  }, [large, n])
  if (!Scene) return null
  return (
    <svg
      ref={ref}
      viewBox="0 0 64 32"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      className={
        'block shrink-0 fill-foreground ' +
        (large ? 'order-last w-32 max-w-full @min-[22rem]/article:w-48 @4xl/article:mb-5 @7xl/article:w-64' : 'w-16')
      }
    >
      <Scene />
    </svg>
  )
}
