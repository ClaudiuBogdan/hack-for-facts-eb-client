import { Suspense, lazy, useEffect, useRef, useState, type ComponentType, type LazyExoticComponent, type RefObject } from 'react'
import { ErrorBoundary } from '@/components/errors/ErrorBoundary'
import type { StudyFigureDefinition } from '../registry/study-figure-types'
import type { StudyLocale } from '../registry/study-types'
import { useStudy } from './use-study'

type InteractiveView = LazyExoticComponent<ComponentType<{ readonly locale: StudyLocale }>>

type StaticView = StudyFigureDefinition['Static']
type FallbackView = ComponentType<{ readonly error: Error; readonly resetError: () => void }>

/**
 * One lazy component per figure, made once: a new one per render would remount the view. Keyed by the loader
 * itself, not the figure id: two studies may both have a figure called `harta`.
 */
const interactiveViews = new WeakMap<NonNullable<StudyFigureDefinition['loadInteractive']>, InteractiveView>()

function interactiveViewFor(figure: StudyFigureDefinition): InteractiveView | null {
  const load = figure.loadInteractive
  if (!load) return null
  const existing = interactiveViews.get(load)
  if (existing) return existing
  const view = lazy(load)
  interactiveViews.set(load, view)
  return view
}

/** The error boundary's fallback: the figure's static view, one stable component per figure so a rerender keeps it. */
const fallbackViews = new WeakMap<StaticView, FallbackView>()

function fallbackViewFor(Static: StaticView): FallbackView {
  const existing = fallbackViews.get(Static)
  if (existing) return existing
  function StudyFigureFallback() {
    const { locale } = useStudy()
    return <Static locale={locale} />
  }
  fallbackViews.set(Static, StudyFigureFallback)
  return StudyFigureFallback
}

/** True once the element is within a screen of the viewport; stays true. */
function useNearViewport(): [RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement | null>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element || near) return
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true)
          observer.disconnect()
        }
      },
      { rootMargin: '100% 0px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [near])
  return [ref, near]
}

/**
 * A figure's view in its reserved box. The server renders the static view; in
 * the browser the interactive view loads once the figure is near the viewport
 * and takes the static view's place in the same box, with the static view as
 * its fallback, so nothing blanks or moves. The static view is ordinary
 * hydrated markup, never a dehydrated boundary waiting for its code
 * (docs/studies/README.md).
 */
export function StudyFigureView({ figure }: { readonly figure: StudyFigureDefinition }) {
  const { locale } = useStudy()
  const [ref, near] = useNearViewport()
  const Interactive = near ? interactiveViewFor(figure) : null
  const Static = figure.Static
  return (
    <div ref={ref} className={figure.boxClassName} data-study-figure-view={Interactive ? 'interactive' : 'static'}>
      {Interactive ? (
        // A failed upgrade (its chunk does not load, or the view throws) keeps the static view, never the route's error page.
        <ErrorBoundary fallback={fallbackViewFor(Static)}>
          <Suspense fallback={<Static locale={locale} />}>
            <Interactive locale={locale} />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <Static locale={locale} />
      )}
    </div>
  )
}
