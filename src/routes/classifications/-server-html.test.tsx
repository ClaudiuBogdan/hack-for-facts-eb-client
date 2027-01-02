import { act } from 'react'
import { i18n } from '@lingui/core'
import { dehydrate, hydrate, QueryClient, QueryClientProvider, type DehydratedState } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, isNotFound, RouterProvider } from '@tanstack/react-router'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ClassificationExplorer } from '@/components/classification-explorer/ClassificationExplorer'
import type { ClassificationType } from '@/types/classification-explorer'

/**
 * The classification pages as the server sends them: the code's name as the page's heading, what the official list says of
 * it, the path above it and the codes under it, all in the HTML — and the same page once the browser has taken it over.
 */

const stage = vi.hoisted(() => ({ browser: false }))
vi.mock('#classification-trees', async () => {
  const [server, { createClassificationTrees }] = await Promise.all([import('@/lib/classification-trees.server'), import('@/lib/classification-trees.browser')])
  let inBrowser = createClassificationTrees()
  return {
    classificationTree: (...args: Parameters<typeof server.classificationTree>) => (stage.browser ? inBrowser(...args) : server.classificationTree(...args)),
    /** A page opened anew: its lists have not loaded. */
    openPage: () => void (inBrowser = createClassificationTrees()),
  }
})
// The request: a loader marks a page it could not read as a 503 (`markRecordUnread`).
const request = vi.hoisted(() => ({ setResponseStatus: vi.fn() }))
vi.mock('@tanstack/react-start/server', () => request)
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => !stage.browser }))
const api = vi.hoisted(() => ({ functional: vi.fn(), economic: vi.fn() }))
vi.mock('@/lib/api/labels', () => ({ getAllFunctionalClassifications: api.functional, getAllEconomicClassifications: api.economic }))

type Loader = (input: { readonly params: { readonly code: string }; readonly context: { readonly locale: 'ro' | 'en'; readonly queryClient: QueryClient }; readonly location: { readonly search: object } }) => Promise<unknown>
const ROUTES = {
  functional: { code: () => import('./functional/$code'), list: () => import('./functional/index') },
  economic: { code: () => import('./economic/$code'), list: () => import('./economic/index') },
} as const

/** The page at its address, in a router of its own. */
async function pageAt(type: ClassificationType, code: string | undefined, queryClient: QueryClient, search = '') {
  const root = createRootRoute()
  const page = () => <ClassificationExplorer type={type} selectedCode={code} />
  const paths = ['functional', 'economic'].flatMap((kind) => ['', '/$code'].map((rest) => `/classifications/${kind}${rest}`))
  const router = createRouter({
    routeTree: root.addChildren(paths.map((path) => createRoute({ getParentRoute: () => root, path, component: page }))),
    history: createMemoryHistory({ initialEntries: [`/classifications/${type}${code ? `/${code}` : ''}${search}`] }),
  })
  await router.load()
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>
  )
}

/** The loader, then the render, as the server runs them. */
async function serve(type: ClassificationType, code?: string, { search = {}, locale = 'ro' }: { readonly search?: object; readonly locale?: 'ro' | 'en' } = {}) {
  const queryClient = new QueryClient()
  const { Route } = await (code ? ROUTES[type].code() : ROUTES[type].list())
  const loaded = await (Route.options as unknown as { loader: Loader }).loader({ params: { code: code ?? '' }, context: { locale, queryClient }, location: { search } })
  const html = renderToString(await pageAt(type, code, queryClient))
  return { html, loaded, queryClient, state: JSON.parse(JSON.stringify(dehydrate(queryClient))) as DehydratedState }
}
function read(html: string) {
  const view = document.createElement('div')
  view.innerHTML = html
  return {
    headings: [...view.querySelectorAll('h1')].map((heading) => heading.textContent?.replace(/\s+/gu, ' ').trim()),
    links: [...view.querySelectorAll('a')].map((link) => link.getAttribute('href')),
    text: view.textContent ?? '',
  }
}

/** How long a wait may last: a busy machine is slow, not wrong. */
const PATIENT = { timeout: 10_000 }

let root: Root | null = null
async function open(served: Awaited<ReturnType<typeof serve>>, type: ClassificationType, code?: string, { waitForApi = true }: { readonly waitForApi?: boolean } = {}) {
  const { openPage } = (await import('#classification-trees')) as unknown as { openPage: () => void }
  openPage()
  stage.browser = true
  const box = document.createElement('div')
  box.innerHTML = served.html
  document.body.append(box)
  const before = { heading: box.querySelector('h1'), links: [...box.querySelectorAll('a')], text: box.textContent }
  const errors: unknown[] = []
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } })
  hydrate(queryClient, served.state)
  const page = await pageAt(type, code, queryClient)
  const texts = new Set<string | null>()
  const watch = new MutationObserver(() => texts.add(box.textContent))
  watch.observe(box, { childList: true, subtree: true, characterData: true })
  await act(async () => {
    root = hydrateRoot(box, page, { onRecoverableError: (error) => errors.push(error) })
  })
  // The lists and the API's names arrive after the first render.
  const settled = (key: string) => vi.waitFor(() => expect(queryClient.getQueryCache().findAll({ queryKey: [key] }).map((query) => query.state.fetchStatus)).toEqual(['idle']), PATIENT)
  await act(async () => settled('static-classifications'))
  if (waitForApi) await act(async () => settled('native-classifications'))
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))
  watch.disconnect()
  return { box, before, errors, texts: [...texts] }
}

describe('a classification page in the server\'s HTML', () => {
  beforeEach(() => {
    vi.resetModules()
    stage.browser = false
    ;(i18n as { locale: string }).locale = 'ro'
    api.functional.mockResolvedValue([
      { code: '65', name: 'Invatamant' },
      { code: '65.02.99', name: 'Alte servicii' },
    ])
    api.economic.mockResolvedValue([{ code: '10', name: 'TITLUL I CHELTUIELI DE PERSONAL' }])
  })
  afterEach(() => {
    act(() => root?.unmount())
    root = null
    document.body.innerHTML = ''
    vi.clearAllMocks()
  })

  it('a chapter: one heading, what the list says of it, its codes and the way back, all as links', async () => {
    const page = read((await serve('functional', '65')).html)
    expect(page.headings).toEqual(['65 Învățământ'])
    expect(page.text).toContain('Cod din clasificația funcțională a bugetelor publice, la cheltuieli.')
    expect(page.text).not.toMatch(/Definiție și scop|Loading|Se încarcă/u)
    expect(page.links).toEqual(expect.arrayContaining(['/classifications/functional', '/classifications/functional/65.02', '/classifications/functional/65.03']))
  })

  it('a code only the API holds: its number and name are the heading, under the codes above it', async () => {
    const page = read((await serve('functional', '65.02.99')).html)
    expect(page.headings).toEqual(['65.02.99 Alte servicii'])
    expect(page.links).toEqual(expect.arrayContaining(['/classifications/functional/65', '/classifications/functional/65.02']))
    expect(page.text).toContain('Învățământ')
    expect(page.text).not.toMatch(/Invatamant|Missing/u)
  })

  it('a code the list files under another chapter names that chapter above it', async () => {
    const page = read((await serve('economic', '91.01')).html)
    expect(page.links).toContain('/classifications/economic/90')
    expect(page.links).not.toContain('/classifications/economic/91')
  })

  it('a code no list names shows its number alone, in the heading, the lists and the tab', async () => {
    // The API lists 72.09.01 only: 72.09 is a level the page makes up for it.
    api.functional.mockResolvedValue([{ code: '72.09.01', name: 'Alte servicii' }])
    const { html, loaded } = await serve('functional', '72.09')
    expect(read(html).headings).toEqual(['72.09'])
    expect(read(html).text).not.toMatch(/Missing|Titlu lipsă/u)
    const { Route } = await ROUTES.functional.code()
    const head = (Route.options as unknown as { head: (input: object) => { meta?: readonly { title?: string }[] } }).head({ loaderData: loaded, match: { context: { locale: 'ro', siteUrl: 'https://transparenta.eu' } } })
    expect(head.meta?.find((tag) => tag.title)?.title).toBe('72.09 — Clasificația funcțională — Transparenta.eu')
    const chapter = document.createElement('div')
    chapter.innerHTML = (await serve('functional', '72')).html
    expect(chapter.querySelector('a[href="/classifications/functional/72.09"]')?.textContent?.trim()).toBe('72.09')
  })

  it('a list page: every chapter as a link', async () => {
    const page = read((await serve('functional')).html)
    expect(page.headings).toEqual(['Classifications'])
    expect(page.links.filter((href) => /^\/classifications\/functional\/\d+$/u.test(href ?? ''))).toHaveLength(68)
  })

  it('an English page leads to the English pages of its codes', async () => {
    for (const code of ['65.02', undefined]) {
      const html = renderToString(await pageAt('functional', code, (await serve('functional', code)).queryClient, '?lang=en'))
      const codes = read(html).links.filter((href) => href?.startsWith('/classifications/'))
      expect(codes.length).toBeGreaterThan(3)
      expect(codes.filter((href) => !href?.endsWith('?lang=en'))).toEqual([])
    }
  })

  it.each(['ro', 'en'] as const)('every page has one h1 in the HTML, in %s: the lists, a code of each level, one the API alone holds, and one without a name', async (locale) => {
    ;(i18n as { locale: string }).locale = locale
    api.functional.mockResolvedValue([
      { code: '65.02.99', name: 'Alte servicii' },
      { code: '72.09.01', name: 'Alte servicii' },
    ])
    const pages = [undefined, '65', '65.06', '03', '65.02.99', '72.09'].map((code) => ['functional', code] as const).concat([undefined, '20', '20.04', '91.01'].map((code) => ['economic', code] as const) as never)
    for (const [type, code] of pages) {
      const { headings } = read((await serve(type, code, { locale })).html)
      expect(headings, `${type} ${code ?? 'list'}`).toHaveLength(1)
      expect(headings[0], `${type} ${code ?? 'list'}`).toMatch(code ? new RegExp(`^${code.replace('.', '\\.')}`, 'u') : /\p{L}/u)
    }
  })

  it('the Romanian list names no code in English', async () => {
    expect(read((await serve('economic', '00')).html).headings).toEqual(['00 Fără clasificație economică'])
  })

  it('hides nothing until the scripts run', async () => {
    for (const code of ['65', '65.02.99', undefined]) {
      const view = document.createElement('div')
      view.innerHTML = (await serve('functional', code)).html
      const drawn = [...view.querySelectorAll('h1, h2, p, a')]
      expect(drawn.length).toBeGreaterThan(5)
      expect(drawn.filter((element) => element.closest('[style*="opacity:0"]'))).toEqual([])
    }
  })

  it('a code neither list holds is not found; while the API is silent the answer is a 503 that names nothing', async () => {
    await expect(serve('functional', '999')).rejects.toSatisfy(isNotFound)
    await expect(serve('economic', 'abc')).rejects.toSatisfy(isNotFound)
    expect(request.setResponseStatus).not.toHaveBeenCalled()
    vi.resetModules()
    api.functional.mockRejectedValue(new Error('down'))
    const { loaded, html } = await serve('functional', '65.02.99')
    expect(loaded).toEqual({ facts: undefined, unlisted: undefined, recordUnread: true })
    expect(request.setResponseStatus).toHaveBeenCalledExactlyOnceWith(503)
    expect(read(html).headings).toEqual([])
    request.setResponseStatus.mockClear()
    await serve('functional', '65')
    expect(request.setResponseStatus).not.toHaveBeenCalled()
  })

  it('reads nothing for a search or the tree, which the browser draws from its lists', async () => {
    expect(JSON.stringify((await serve('functional', undefined, { search: { q: 'spital' } })).state)).not.toContain('classification-served')
    expect(JSON.stringify((await serve('functional', undefined, { search: { view: 'tree' } })).state)).not.toContain('classification-served')
  })
})

describe('the same page once the browser has it', () => {
  beforeEach(() => {
    vi.resetModules()
    stage.browser = false
    ;(i18n as { locale: string }).locale = 'ro'
    api.functional.mockResolvedValue([
      { code: '65', name: 'Invatamant' },
      { code: '65.02.99', name: 'Alte servicii' },
    ])
  })
  afterEach(() => {
    act(() => root?.unmount())
    root = null
    document.body.innerHTML = ''
    vi.clearAllMocks()
  })

  it.each([['65'], ['65.02.99'], [undefined]])('code %s: the server\'s own markup stays, and no word of it changes', async (code) => {
    const page = await open(await serve('functional', code), 'functional', code)
    expect(page.errors).toEqual([])
    expect(page.before.heading).not.toBeNull()
    expect(page.box.querySelector('h1')).toBe(page.before.heading)
    expect(page.before.links.filter((link) => !link.isConnected)).toEqual([])
    expect(page.box.textContent).toBe(page.before.text)
    expect(page.texts.filter((text) => text !== page.before.text)).toEqual([])
  })

  it('a page the server drew without the API\'s codes gets them, and never goes blank meanwhile', async () => {
    api.functional.mockRejectedValueOnce(new Error('down'))
    const served = await serve('functional', '65.02')
    expect(read(served.html).links).not.toContain('/classifications/functional/65.02.99')
    const page = await open(served, 'functional', '65.02')
    expect(page.errors).toEqual([])
    expect(read(page.box.innerHTML).links).toContain('/classifications/functional/65.02.99')
    expect(page.texts.every((text) => text?.includes('65.02'))).toBe(true)
  })

  it('a page the server drew whole stays whole when the browser\'s own read fails', async () => {
    const served = await serve('functional', '65.02')
    api.functional.mockRejectedValue(new Error('down'))
    const page = await open(served, 'functional', '65.02')
    expect(read(page.box.innerHTML).links).toContain('/classifications/functional/65.02.99')
    expect(page.box.textContent).toBe(page.before.text)
  })

  it.each([
    ['refuses', () => Promise.reject(new Error('down'))],
    ['never answers', () => new Promise(() => undefined)],
  ] as const)('the API %s, on the server and in the browser: a full load keeps the code\'s name and codes', async (_how, answer) => {
    api.functional.mockImplementation(answer)
    const page = await open(await serve('functional', '65'), 'functional', '65', { waitForApi: false })
    expect(page.errors).toEqual([])
    expect(page.box.querySelector('h1')).toBe(page.before.heading)
    expect(read(page.box.innerHTML).links).toEqual(expect.arrayContaining(['/classifications/functional/65.02', '/classifications/functional/65.06']))
    expect(page.texts.filter((text) => text !== page.before.text)).toEqual([])
  })

  it.each([
    ['refuses', () => Promise.reject(new Error('down'))],
    ['never answers', () => new Promise(() => undefined)],
  ] as const)('the API %s: a click from the list opens the code with its name and codes', async (_how, answer) => {
    api.functional.mockImplementation(answer)
    stage.browser = true
    const box = document.createElement('div')
    document.body.append(box)
    // The API's second try comes after the test: the code may not wait for it.
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 60_000 } } })
    const root_ = createRootRoute()
    const code = createRoute({ getParentRoute: () => root_, path: '/classifications/functional/$code', component: () => <ClassificationExplorer type="functional" selectedCode={code.useParams().code} /> })
    const list = createRoute({ getParentRoute: () => root_, path: '/classifications/functional', component: () => <ClassificationExplorer type="functional" /> })
    const router = createRouter({ routeTree: root_.addChildren([list, code]), history: createMemoryHistory({ initialEntries: ['/classifications/functional'] }) })
    await act(async () => {
      root = createRoot(box)
      root.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router as never} />
        </QueryClientProvider>,
      )
    })
    const link = await vi.waitFor(() => {
      const found = box.querySelector<HTMLAnchorElement>('a[href="/classifications/functional/65"]')
      expect(found).not.toBeNull()
      return found!
    }, PATIENT)
    await act(async () => link.click())
    await act(async () => vi.waitFor(() => expect(read(box.innerHTML).headings).toEqual(['65 Învățământ']), PATIENT))
    expect(read(box.innerHTML).links).toEqual(expect.arrayContaining(['/classifications/functional/65.02', '/classifications/functional/65.06']))
  })

  it('a code the server could not read fills in once the browser has the API\'s list', async () => {
    api.functional.mockRejectedValueOnce(new Error('down'))
    const page = await open(await serve('functional', '65.02.99'), 'functional', '65.02.99')
    expect(page.before.heading).toBeNull()
    expect(page.errors).toEqual([])
    expect(read(page.box.innerHTML).headings).toEqual(['65.02.99 Alte servicii'])
  })

  it('a code whose list the API refuses could not be read: never \u201enot found\u201d, and a press asks again', async () => {
    api.functional.mockRejectedValue(new Error('down'))
    const { box, errors } = await open(await serve('functional', '65.02.99'), 'functional', '65.02.99')
    expect(errors).toEqual([])
    expect(box.textContent).toContain('The classification code "65.02.99" could not be read.')
    expect(box.textContent).not.toMatch(/not found/iu)
    const again = () => [...box.querySelectorAll('button')].find((button) => button.textContent === 'Try again')!
    await act(async () => again().click())
    expect(box.textContent).toContain('could not be read')
    api.functional.mockResolvedValue([{ code: '65.02.99', name: 'Alte servicii' }])
    await act(async () => again().click())
    await act(async () => vi.waitFor(() => expect(read(box.innerHTML).headings).toEqual(['65.02.99 Alte servicii']), PATIENT))
  })

  it.each([
    ['not found once the API\'s list was read whole', [{ code: '65', name: 'Invatamant' }], /Classification Not Found/u, /could not be read/u],
    ['unread while the API gives an empty list', [], /could not be read/u, /Not Found/u],
  ] as const)('a code no list holds is %s', async (_what, list, said, unsaid) => {
    api.functional.mockResolvedValue(list)
    stage.browser = true
    const { box } = await open({ html: '', loaded: {}, queryClient: new QueryClient(), state: { mutations: [], queries: [] } }, 'functional', '999')
    expect(box.textContent).toMatch(said)
    expect(box.textContent).not.toMatch(unsaid)
  })

  it('does not say that a code has none under it before the API\'s codes are known', async () => {
    api.functional.mockRejectedValue(new Error('down'))
    const served = await serve('functional', '65.06')
    expect(read(served.html).text).not.toContain('This classification has no subcategories')
    vi.resetModules()
    stage.browser = false
    api.functional.mockResolvedValue([{ code: '65', name: 'Invatamant' }])
    expect(read((await serve('functional', '65.06')).html).text).toContain('This classification has no subcategories')
  })
})
