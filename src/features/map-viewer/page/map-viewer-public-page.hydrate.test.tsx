import { describe, expect, it, vi } from 'vitest'
import { act, createContext, useSyncExternalStore, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { decodePublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api'
import publicRead from '../model/__fixtures__/public-read-test-map.json'

/**
 * The Analysis view's server HTML kept through hydration (Task 4 review, I-1). Right after hydrating, the page renders
 * again (the model's `isHydrated` flips, the frame measures its cards) and a context above it may change (the app
 * shell's, on a phone). A boundary still waiting for the view's code would take that as an update, and React would drop
 * the server's sections for the skeleton: the view's code must be at hand when the page hydrates.
 */

const chunk = vi.hoisted(() => {
  let open: () => void = () => {}
  const state = { gate: Promise.resolve(), close: () => {}, open: () => open() }
  state.close = () => {
    state.gate = new Promise<void>((resolve) => {
      open = resolve
    })
  }
  return state
})

vi.mock('maplibre-gl', () => {
  throw new Error('MapLibre must not load in this test')
})
vi.mock('@/lib/auth', () => ({ useOptionalUser: () => null, hasAuthSession: () => false, useAuth: () => ({ isSignedIn: false }) }))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: unknown }) => <a href="/">{children as never}</a>,
}))
vi.mock('@/lib/api/map-population', () => ({ fetchMapPopulation: vi.fn(async () => []) }))
// The analysis chunk arrives when the test says so.
vi.mock('./map-viewer-analysis', async (importOriginal) => {
  await chunk.gate
  return importOriginal()
})

type RecordedState = Record<string, unknown> & { series: Array<Record<string, unknown>> }

/** The TEST map without its population series: every value is in the bundle, so the server renders the report. */
function bundledRead(): unknown {
  const data = structuredClone(publicRead.data) as unknown as { snapshot: { state: RecordedState } }
  const population = data.snapshot.state.series.find((series) => series.id === 'population-2021')
  if (population) population.enabled = false
  return data
}

const ShellContext = createContext(false)
const noSubscription = () => () => {}

/**
 * A context above the page whose value changes right after hydrating, as the app shell's do on a phone (its
 * width read in the browser only). React renders again any boundary below it still waiting for its code.
 */
function Shell({ children }: Readonly<{ children: ReactNode }>) {
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false)
  return <ShellContext.Provider value={hydrated}>{children}</ShellContext.Provider>
}

async function page() {
  const { MapViewerPublicPage } = await import('./map-viewer-public-page')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['advanced-map-analytics', 'public', '73dyMJXG1FLg'], decodePublicMapPayload(bundledRead()))
  client.setQueryData(['map-viewer-uat-names', 'UAT'], [['155243', 'Municipiu Timișoara', 'Timiș']])
  return (
    <Shell>
      <QueryClientProvider client={client}>
        <MapViewerPublicPage publicId="73dyMJXG1FLg" search={{ view: 'analysis' }} onSearchChange={() => {}} />
      </QueryClientProvider>
    </Shell>
  )
}

describe('the Analysis view through hydration', () => {
  it('keeps the server’s sections while the view’s code arrives, never swapping in the skeleton', async () => {
    // The server's render, with the view's code at hand (a first render starts a lazy view's load, the second has it).
    renderToString(await page())
    await import('./map-viewer-analysis')
    await new Promise((resolve) => setTimeout(resolve, 0))
    const html = renderToString(await page())
    expect(html).toContain('data-report-section="distribution"')

    // The browser: a fresh module graph, the page's own code loaded; a chunk of its own would arrive only when let.
    vi.resetModules()
    const element = await page()
    chunk.close()
    const container = document.createElement('div')
    container.innerHTML = html
    document.body.append(container)
    const serverSection = container.querySelector('[data-report-section="distribution"]')
    const skeletons: Node[] = []
    const watch = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if (node instanceof Element && node.matches('[role="status"]')) skeletons.push(node)
    })
    watch.observe(container, { childList: true, subtree: true })
    const onRecoverableError = vi.fn()
    let root: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      root = hydrateRoot(container, element, { onRecoverableError })
    })
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(skeletons).toEqual([])
    expect(serverSection?.isConnected).toBe(true)

    await act(async () => {
      chunk.open()
      await chunk.gate
    })
    await act(async () => {})
    watch.disconnect()
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(skeletons).toEqual([])
    expect(container.querySelector('[data-report-section="distribution"]')).toBe(serverSection)
    await act(async () => root?.unmount())
    container.remove()
  })
})
