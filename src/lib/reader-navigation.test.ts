import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { trackReaderInput } from './reader-input'
import { paintBeforeReaderNavigation } from './reader-navigation'

// jsdom never marks an event trusted; the tracker takes the test's word for it.
const trusted = (event: Event) => (event as Event & { testTrusted?: boolean }).testTrusted === true
function readerClicks(): void {
  window.dispatchEvent(Object.assign(new MouseEvent('click'), { testTrusted: true }))
}

/** A router with two pages and a search the pages accept as is; its history is in memory. */
function makeRouter() {
  const root = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const pages = ['/', '/privacy', '/public-institutions'].map((path) => createRoute({ getParentRoute: () => root, path }))
  const router = createRouter({ routeTree: root.addChildren(pages), history: createMemoryHistory({ initialEntries: ['/'] }) })
  // As the app's <Transitioner> does: a router loads on its own only while nothing listens to its history.
  router.history.subscribe(() => void router.load())
  paintBeforeReaderNavigation(router)
  return router
}
type TestRouter = ReturnType<typeof makeRouter>

const at = (router: TestRouter) => router.history.location.pathname
const entries = (router: TestRouter) => {
  const { __TSR_index: index } = router.history.location.state
  return { index, href: router.history.location.href }
}
/** Let a painted frame and the task after it go by. */
async function paint(): Promise<void> {
  // The frame is asked for in a promise callback: let those run first.
  await vi.advanceTimersByTimeAsync(0)
  vi.advanceTimersToNextFrame()
  // A zero-delay timer set inside a fake frame needs the clock to move.
  await vi.advanceTimersByTimeAsync(1)
}

let stop: () => void
let router: TestRouter

beforeEach(async () => {
  vi.useFakeTimers()
  stop = trackReaderInput({ target: window, isTrusted: trusted })
  router = makeRouter()
  await router.load()
})

afterEach(async () => {
  stop()
  // Nothing a test started may outlive it: run every timer and frame still due, and what their promises start, on the
  // fake clock. One left for the real clock ran after the test's document was gone ("document is not defined", CI,
  // 11 Dec 2026).
  await vi.runAllTimersAsync()
  expect(vi.getTimerCount()).toBe(0)
  vi.useRealTimers()
})

describe('paintBeforeReaderNavigation', () => {
  it('commits a navigation no reader started at once, as the router does', () => {
    void router.navigate({ to: '/privacy' })
    expect(at(router)).toBe('/privacy')
  })

  it('lets the browser paint the answer to a click before it commits the click’s navigation', async () => {
    readerClicks()
    const navigation = router.navigate({ to: '/privacy' })
    expect(at(router)).toBe('/')
    await vi.advanceTimersByTimeAsync(0)
    expect(at(router)).toBe('/')
    await paint()
    expect(at(router)).toBe('/privacy')
    await navigation
    expect(router.state.location.pathname).toBe('/privacy')
  })

  it('commits two quick clicks in order, and the last one wins', async () => {
    readerClicks()
    void router.navigate({ to: '/privacy' })
    await vi.advanceTimersByTimeAsync(0)
    readerClicks()
    void router.navigate({ to: '/public-institutions' })
    await paint()
    await paint()
    expect(at(router)).toBe('/public-institutions')
    expect(entries(router).index).toBe(2)
    router.history.back()
    expect(at(router)).toBe('/privacy')
  })

  it('commits a navigation no reader started at once while a click’s waits, and the click’s after it', async () => {
    // A search box's debounced filter firing during the paint wait: it must not land on top of the page the click opened.
    readerClicks()
    void router.navigate({ to: '/privacy' })
    await vi.advanceTimersByTimeAsync(0)
    void router.navigate({ to: '.', search: { q: 'buget' }, replace: true })
    expect(router.history.location.href).toBe('/?q=buget')
    await paint()
    expect(at(router)).toBe('/privacy')
    expect(entries(router).index).toBe(1)
    router.history.back()
    expect(router.history.location.href).toBe('/?q=buget')
  })

  it('drops a click’s waiting navigation when the reader goes Back or Forward meanwhile', async () => {
    await router.navigate({ to: '/privacy' })
    readerClicks()
    void router.navigate({ to: '/public-institutions' })
    await vi.advanceTimersByTimeAsync(0)
    router.history.back()
    await paint()
    await paint()
    expect(at(router)).toBe('/')
    expect(entries(router).index).toBe(0)
    router.history.forward()
    expect(at(router)).toBe('/privacy')
  })

  it('commits every navigation one click asks for in one go, so no page in between is ever drawn', async () => {
    // The chart editor's "add series": the series goes into the address, then the view switches to its settings. As on
    // a router without the wait, nothing (React's sync render, which runs in a microtask) may see the first alone.
    const seen: string[] = []
    router.history.subscribe(() => {
      seen.push(router.history.location.href)
      queueMicrotask(() => seen.push('microtask'))
    })
    readerClicks()
    void router.navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, serie: 'noua' }), replace: true })
    void router.navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, view: 'serie' }), replace: true })
    await paint()
    expect(seen.slice(0, 3)).toEqual(['/?serie=noua', '/?serie=noua&view=serie', 'microtask'])
  })

  it('builds a search update made during the wait on top of the one waiting', async () => {
    readerClicks()
    void router.navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, harta: 'venituri' }), replace: true })
    await vi.advanceTimersByTimeAsync(0)
    void router.navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, an: 2025 }), replace: true })
    await paint()
    expect(router.state.location.search).toEqual({ harta: 'venituri', an: 2025 })
  })

  it('keeps a search update made during the wait when a link names the location it was drawn on', async () => {
    // As `<Link>` does: a filter typed just before the click reaches the address while the click waits.
    const drawnOn = router.latestLocation
    readerClicks()
    void router.navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, view: 'interventii' }), _fromLocation: drawnOn })
    await vi.advanceTimersByTimeAsync(0)
    void router.navigate({ to: '.', search: { q: 'buget' }, replace: true })
    await paint()
    expect(router.state.location.search).toEqual({ q: 'buget', view: 'interventii' })
  })

  it('leaves the history unwatched while no click waits, so a router nothing listens to yet still loads its pages', async () => {
    // Before <Transitioner> mounts, the router loads a commit itself only while its history has no listener: a
    // redirect thrown at the start (a placeholder chart link) would otherwise never load its page.
    const root = createRootRoute()
    const pages = ['/', '/privacy'].map((path) => createRoute({ getParentRoute: () => root, path }))
    const early = createRouter({ routeTree: root.addChildren(pages), history: createMemoryHistory({ initialEntries: ['/'] }) })
    paintBeforeReaderNavigation(early)
    await early.load()
    void early.navigate({ to: '/privacy' })
    await vi.advanceTimersByTimeAsync(10)
    expect(early.state.location.pathname).toBe('/privacy')
  })
})
