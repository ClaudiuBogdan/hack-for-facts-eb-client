import { act, type ReactNode } from 'react'
import { dehydrate, hydrate, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CommitteesChambersList } from '@/features/parliament/components/committees-chambers-list'
import { ParliamentAgendaPage } from '@/features/parliament/components/parliament-agenda-page'
import { ParliamentMembersListPage, ParliamentMembersListSource } from '@/features/parliament/components/parliament-members-list-page'
import { ParliamentStenogramePage } from '@/features/parliament/components/parliament-stenograme-page'

/**
 * The agenda, committees, groups and transcripts lists as the server sends them (the mock lane's records): the first
 * page's rows are links to the records in the HTML, and the browser takes the same rows over.
 */

const stage = vi.hoisted(() => ({ browser: false }))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => !stage.browser }))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: () => 'https://transparenta.eu' }))

type Loaded = { readonly siteUrl?: string; readonly complete?: boolean }
type RouteOptions = {
  readonly loader: (input: { readonly context: { readonly queryClient: QueryClient }; readonly deps: { readonly firstPage: boolean } }) => Promise<Loaded>
  readonly headers: (input: { readonly loaderData?: Loaded }) => Record<string, string>
}
const LISTS = [
  { page: 'agenda', record: /^\/parlament\/agenda\/[^/?]+$/u, route: () => import('./agenda/index'), view: () => <ParliamentAgendaPage search={{}} /> },
  { page: 'comisii', record: /^\/parlament\/comisii\/[^/?]+$/u, route: () => import('./comisii/index'), view: () => <CommitteesChambersList search={{}} /> },
  {
    page: 'grupuri',
    record: /^\/parlament\/grupuri\/[^/?]+$/u,
    route: () => import('./grupuri/index'),
    view: () => (
      <>
        <ParliamentMembersListSource />
        <ParliamentMembersListPage search={{} as never} />
      </>
    ),
  },
  { page: 'stenograme', record: /^\/parlament\/stenograme\/sedinte\/[^/?]+$/u, route: () => import('./stenograme/index'), view: () => <ParliamentStenogramePage search={{}} /> },
] as const
type List = (typeof LISTS)[number]

async function pageOf(list: List, queryClient: QueryClient): Promise<ReactNode> {
  const root = createRootRoute()
  const at = `/parlament/${list.page}`
  const paths = [at, '/parlament/agenda/$agendaKey', '/parlament/proiecte/$billId', '/parlament/comisii/$committeeKey', '/parlament/grupuri/$groupId', '/parlament/membri/$memberId', '/parlament/stenograme/sedinte/$sessionKey']
  const router = createRouter({
    routeTree: root.addChildren(paths.map((path) => createRoute({ getParentRoute: () => root, path, component: list.view }))),
    history: createMemoryHistory({ initialEntries: [at] }),
  })
  await router.load()
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router as never} />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
const optionsOf = async (list: List) => ((await list.route()).Route as unknown as { readonly options: RouteOptions }).options
const linksIn = (box: Element) => [...box.querySelectorAll('a')].map((link) => link.getAttribute('href') ?? '')

let root: Root | null = null

describe('a Parliament list in the server\'s HTML', () => {
  beforeEach(() => {
    stage.browser = false
    vi.stubEnv('VITE_USE_MOCK_DATA', 'false')
    vi.stubEnv('VITE_MOCK_DATASETS', 'political-parliament')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    act(() => root?.unmount())
    root = null
    document.body.innerHTML = ''
  })

  it.each(LISTS)('$page: the rows are links to the records, and the browser keeps them', async (list) => {
    const server = new QueryClient()
    const loaded = await (await optionsOf(list)).loader({ context: { queryClient: server }, deps: { firstPage: true } })
    expect(loaded.complete).toBe(true)

    const box = document.createElement('div')
    box.innerHTML = renderToString(await pageOf(list, server))
    document.body.append(box)
    const records = linksIn(box).filter((href) => list.record.test(href))
    expect(records.length).toBeGreaterThan(1)

    stage.browser = true
    const browser = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } })
    hydrate(browser, JSON.parse(JSON.stringify(dehydrate(server))))
    const errors: unknown[] = []
    const nodes = [...box.querySelectorAll('a, h2, h3')]
    const page = await pageOf(list, browser)
    await act(async () => {
      root = hydrateRoot(box, page, { onRecoverableError: (error) => errors.push(error) })
    })
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(errors).toEqual([])
    expect(nodes.filter((node) => !node.isConnected)).toEqual([])
    // The members' rows, which the browser reads, link to their groups too: under the rows the server sent.
    expect(linksIn(box).filter((href) => list.record.test(href)).slice(0, records.length)).toEqual(records)
  })

  it('the groups page names no member in the HTML: the seats and the list of members stay the browser\'s', async () => {
    const list = LISTS[2]
    const server = new QueryClient()
    await (await optionsOf(list)).loader({ context: { queryClient: server }, deps: { firstPage: true } })
    const box = document.createElement('div')
    box.innerHTML = renderToString(await pageOf(list, server))
    expect(linksIn(box).filter((href) => href.includes('/parlament/membri/'))).toEqual([])
    expect(JSON.stringify(dehydrate(server))).not.toContain('members-list')
  })

  it.each(LISTS)('$page: reads nothing for a filter or a later page', async (list) => {
    const server = new QueryClient()
    const loaded = await (await optionsOf(list)).loader({ context: { queryClient: server }, deps: { firstPage: false } })
    expect(loaded.complete).toBe(true)
    expect(server.getQueryCache().getAll()).toEqual([])
  })

  it.each(LISTS)('$page: a render without its rows is stored by no cache; a whole one as before', async (list) => {
    const { headers } = await optionsOf(list)
    expect(headers({ loaderData: { complete: false } })).toMatchObject({ 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' })
    expect(headers({ loaderData: { complete: true } })).toEqual(createPublicPageCacheHeaders({ sharedMaxAgeSeconds: 600, staleWhileRevalidateSeconds: 3600 }))
  })
})
