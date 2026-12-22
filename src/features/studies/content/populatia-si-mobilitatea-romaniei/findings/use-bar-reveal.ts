import { useEffect, useRef } from 'react'

/** One shared reveal per plot. The final lengths are present in the HTML,
 * even without JavaScript. The transform origin marks each bar's zero. */
export function useBarReveal() {
  const plot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = plot.current
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!node || motion.matches || !('IntersectionObserver' in window)) return
    const animations: Animation[] = []
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      observer.disconnect()
      for (const bar of node.querySelectorAll('[data-bar]')) {
        animations.push(
          bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
            duration: 720,
            easing: 'cubic-bezier(.22, 1, .36, 1)',
          }),
        )
      }
    })
    observer.observe(node)
    const stop = () => {
      observer.disconnect()
      animations.forEach((animation) => animation.cancel())
      motion.removeEventListener('change', stop)
    }
    motion.addEventListener('change', stop)
    return stop
  }, [])

  return plot
}
