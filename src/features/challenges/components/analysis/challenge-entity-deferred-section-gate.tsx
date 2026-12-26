import {
  Suspense,
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useInView } from 'react-intersection-observer'
import { cn } from '@/lib/utils'

type DeferredSectionGateProps = {
  readonly fallback: ReactNode
  readonly children: ReactNode
  readonly onPrefetch?: () => void
  readonly prefetchMargin?: string
  readonly renderMargin?: string
  readonly className?: string
}

export const DEFAULT_PREFETCH_MARGIN = '0px 0px 3000px 0px'
export const DEFAULT_RENDER_MARGIN = '0px 0px 2000px 0px'
/**
 * A page's map starts (borders, code, figures) this far from the screen. Its section begins about 1550px down the page,
 * so the wider margins above, or 500px on a 1080px tall window, would start it with the page.
 */
export const MAP_START_MARGIN = '400px 0px'

export function DeferredSectionGate({
  fallback,
  children,
  onPrefetch,
  prefetchMargin = DEFAULT_PREFETCH_MARGIN,
  renderMargin = DEFAULT_RENDER_MARGIN,
  className,
}: DeferredSectionGateProps) {
  const [shouldRender, setShouldRender] = useState(false)
  const didPrefetchRef = useRef(false)
  const { ref: prefetchRef, inView: isPrefetchInView } = useInView({
    triggerOnce: true,
    rootMargin: prefetchMargin,
  })
  const { ref: renderRef, inView: isRenderInView } = useInView({
    triggerOnce: true,
    rootMargin: renderMargin,
  })

  const setGateRef = useCallback(
    (node: Element | null) => {
      prefetchRef(node)
      renderRef(node)
    },
    [prefetchRef, renderRef],
  )

  useEffect(() => {
    if (!isPrefetchInView || !onPrefetch || didPrefetchRef.current) {
      return
    }

    didPrefetchRef.current = true
    onPrefetch()
  }, [isPrefetchInView, onPrefetch])

  useEffect(() => {
    if (!isRenderInView || shouldRender) {
      return
    }

    startTransition(() => {
      setShouldRender(true)
    })
  }, [isRenderInView, shouldRender])

  return (
    <div ref={setGateRef} className={cn(className)}>
      {shouldRender ? (
        <Suspense fallback={fallback}>{children}</Suspense>
      ) : (
        fallback
      )}
    </div>
  )
}
