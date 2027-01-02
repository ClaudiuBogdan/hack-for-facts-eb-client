import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { createMemoryHistory, createRootRouteWithContext, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseRouterSearch, stringifyAppSearch } from '@/lib/router-search-codec'

/**
 * Whether the act page offers its quoting tool, with the real router and the route's own loader: an answer kept from an
 * earlier opening allows nothing while the act is read again. Every render counts, as one that offers the tool is enough
 * for an agent to take it.
 */
const renders = vi.hoisted(() => [] as { readonly actId: string; readonly quotable: boolean; readonly nod: string | undefined }[])
vi.mock('@/features/legal/components/legal-act-page', () => ({
  LegalActPage: ({ actId, quotable, nod }: { readonly actId: string; readonly quotable: boolean; readonly nod?: string }) => {
    renders.push({ actId, quotable, nod })
    return <p>{`act ${actId} ${quotable ? 'quotable' : 'closed'}`}</p>
  },
}))
const api = vi.hoisted(() => ({ act: vi.fn(), access: vi.fn() }))
vi.mock('@/features/legal/api/legal-act-api', () => ({ fetchLegalActDetail: api.act }))
vi.mock('@/features/legal/api/legal-act-access-api', () => ({ fetchLegalActAccess: api.access }))
vi.mock('@/features/legal/seo/legal-act-seo-snapshot', () => ({ buildLegalActSeoSnapshot: () => ({ knownAs: null }) }))
vi.mock('@/features/legal/seo/legal-act-seo', () => ({ legalActRouteId: (actId: string) => actId, buildLegalActRouteHead: () => ({}) }))

/** The server's word on an act: open to all, or closed to quoting. */
const signal = (open: boolean) => (open ? { indexing: 'OPEN', indexingReason: 'OPEN', subject: null } : { indexing: 'CLOSED', indexingReason: 'INDIVIDUAL', subject: null })

const { Route: ActRoute } = await import('./$actId')
const { Route: ActLazyRoute } = await import('./$actId.lazy')

/** Act 1, opened in the browser, on the site's own two routes of the act page beside an empty one. */
async function openAct({ staleTime = 0 } = {}) {
  /** The loader's own code, which the build splits off: a test may hold it back. */
  let loaderCode: Promise<void> = Promise.resolve()
  const loader = ActRoute.options.loader as (input: never) => Promise<unknown>
  const queryClient = new QueryClient()
  const root = createRootRouteWithContext<{ readonly queryClient: QueryClient; readonly locale: string; readonly siteUrl: string }>()({
    component: () => (
      <QueryClientProvider client={queryClient}>
        <Outlet />
      </QueryClientProvider>
    ),
  })
  const page = ActRoute.update({ id: '/legislation/acts/$actId', path: '/legislation/acts/$actId', getParentRoute: () => root, loader: async (input: never) => loaderCode.then(() => loader(input)) } as never).lazy(async () => ActLazyRoute)
  const other = createRoute({ getParentRoute: () => root, path: '/other', component: () => <p>other</p> })
  const router = createRouter({
    routeTree: root.addChildren([page as never, other]),
    history: createMemoryHistory({ initialEntries: ['/legislation/acts/1'] }),
    context: { queryClient, locale: 'ro', siteUrl: 'https://transparenta.eu' },
    parseSearch: parseRouterSearch,
    stringifySearch: stringifyAppSearch,
    defaultStaleTime: staleTime,
    defaultPreloadStaleTime: staleTime,
  })
  render(<RouterProvider router={router as never} />)
  await waitFor(() => expect(text()).toBe('act 1 quotable'))
  return {
    go: (href: string) => act(async () => void router.history.push(href)),
    hover: (actId: string) => router.preloadRoute({ to: '/legislation/acts/$actId', params: { actId } } as never),
    /** A click with nothing that waits for the page to settle. */
    click: (href: string) => router.history.push(href),
    holdLoaderCode: () => {
      let arrive = () => undefined as void
      loaderCode = new Promise((resolve) => (arrive = resolve))
      return () => act(async () => arrive())
    },
  }
}

/** The next reads of the access signal, answered by hand. */
function accessReads() {
  const waiting: ((open: boolean) => void)[] = []
  api.access.mockImplementation(() => new Promise((resolve) => waiting.push((open) => resolve(signal(open)))))
  return { count: () => waiting.length, answer: (open: boolean) => waiting.forEach((resolve) => resolve(open)), answerOne: (index: number, open: boolean) => waiting[index]!(open) }
}
const text = () => document.body.textContent
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))))
const offers = () => renders.filter(({ quotable }) => quotable)

beforeEach(() => {
  renders.length = 0
  api.act.mockReset().mockImplementation(async (actId: string) => ({ actId }))
  api.access.mockReset().mockImplementation(async () => signal(true))
})
afterEach(cleanup)

describe('an open act, left and opened again', () => {
  async function left() {
    const page = await openAct()
    await page.go('/other')
    await waitFor(() => expect(text()).toBe('other'))
    renders.length = 0
    return { ...page, reads: accessReads() }
  }

  it('offers nothing until it is read, and nothing after it if it was closed meanwhile', async () => {
    const { go, reads } = await left()
    await go('/legislation/acts/1')
    await waitFor(() => expect(reads.count()).toBe(1))
    await settle()
    expect(text()).toBe('act 1 closed')

    await act(async () => reads.answer(false))
    await settle()
    expect(text()).toBe('act 1 closed')
    expect(offers()).toEqual([])
  })

  it('offers the tool again once it is read as open', async () => {
    const { go, reads } = await left()
    await go('/legislation/acts/1')
    await waitFor(() => expect(reads.count()).toBe(1))
    expect(offers()).toEqual([])
    await act(async () => reads.answer(true))
    await waitFor(() => expect(text()).toBe('act 1 quotable'))
  })

  it('offers nothing when the reader jumps within the page before the answer', async () => {
    const { go, reads } = await left()
    await go('/legislation/acts/1')
    await waitFor(() => expect(reads.count()).toBe(1))
    await go('/legislation/acts/1?nod=art_5')
    await settle()
    expect(renders[renders.length - 1]).toMatchObject({ nod: 'art_5', quotable: false })

    await act(async () => reads.answer(false))
    await settle()
    expect(text()).toBe('act 1 closed')
    expect(offers()).toEqual([])
  })

  it.each(['answer, then click', 'click, then answer'])('offers nothing when a hover’s read ends with the click (%s)', async (order) => {
    const { hover, click, reads } = await left()
    void hover('1')
    await waitFor(() => expect(reads.count()).toBe(1))

    const open = () => click('/legislation/acts/1')
    const answer = () => reads.answer(false)
    for (const step of order.startsWith('answer') ? [answer, open] : [open, answer]) step()
    await settle()
    reads.answer(false)
    await settle()
    expect(text()).toBe('act 1 closed')
    expect(offers()).toEqual([])
  })

  it('offers nothing while the loader’s own code is still on its way', async () => {
    const { go, holdLoaderCode, reads } = await left()
    const arrive = holdLoaderCode()
    await go('/legislation/acts/1')
    await settle()
    expect(text()).toBe('act 1 closed')
    expect(reads.count()).toBe(0)

    await arrive()
    await waitFor(() => expect(reads.count()).toBe(1))
    await act(async () => reads.answer(false))
    await settle()
    expect(text()).toBe('act 1 closed')
    expect(offers()).toEqual([])
  })

  it('offers nothing when the reader leaves during the read and comes back, whatever that read still says', async () => {
    const { go, reads } = await left()
    await go('/legislation/acts/1')
    await waitFor(() => expect(reads.count()).toBe(1))
    await go('/other')
    await go('/legislation/acts/1')
    await waitFor(() => expect(reads.count()).toBe(2))
    await act(async () => reads.answerOne(0, true))
    await settle()
    expect(text()).toBe('act 1 closed')

    await act(async () => reads.answerOne(1, false))
    await settle()
    expect(text()).toBe('act 1 closed')
    expect(offers()).toEqual([])
  })

  it('offers nothing when the act itself cannot be read', async () => {
    const { go } = await left()
    api.act.mockRejectedValue(new Error('API down'))
    await go('/legislation/acts/1')
    await settle()
    expect(offers()).toEqual([])
  })

  it('offers nothing when its signal cannot be read', async () => {
    const { go } = await left()
    api.access.mockRejectedValue(new Error('API down'))
    await go('/legislation/acts/1')
    await settle()
    expect(text()).toBe('act 1 closed')
    expect(offers()).toEqual([])
  })
})

describe('an open act on screen', () => {
  it('keeps the tool through a jump within the page, which reads nothing again', async () => {
    const { go } = await openAct({ staleTime: 30_000 })
    renders.length = 0
    await go('/legislation/acts/1?nod=art_5')
    await settle()
    expect(renders[renders.length - 1]).toMatchObject({ nod: 'art_5', quotable: true })
    expect(renders.every(({ quotable }) => quotable)).toBe(true)
    expect(api.access).toHaveBeenCalledTimes(1)
  })

  it('gives its word to no other act, nor takes one', async () => {
    const { go } = await openAct()
    await go('/legislation/acts/2')
    await waitFor(() => expect(text()).toBe('act 2 quotable'))
    const reads = accessReads()
    renders.length = 0
    // From one act the router still holds to the other, both being read again.
    await go('/legislation/acts/1')
    await waitFor(() => expect(reads.count()).toBe(1))
    await go('/legislation/acts/2')
    await waitFor(() => expect(reads.count()).toBe(2))
    await act(async () => reads.answerOne(0, true))
    await settle()
    expect(text()).toBe('act 2 closed')
    expect(offers()).toEqual([])
    await act(async () => reads.answerOne(1, true))
    await waitFor(() => expect(text()).toBe('act 2 quotable'))
  })
})
