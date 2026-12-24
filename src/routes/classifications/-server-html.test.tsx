import { act } from 'react'
import { i18n } from '@lingui/core'
import { dehydrate, hydrate, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, isNotFound, RouterProvider } from '@tanstack/react-router'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ClassificationExplorer } from '@/components/classification-explorer/ClassificationExplorer'
import type { ClassificationType } from '@/types/classification-explorer'

/**
 * The classification pages as the server sends them: the code's name as the page's heading, the path above it, the codes
 * under it and the page's own text, all in the HTML — and the same page once the browser has taken it over.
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
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => !stage.browser }))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: async () => 'https://transparenta.eu' }))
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
async function serve(type: ClassificationType, code?: string, { search = {} }: { readonly search?: object } = {}) {
  const queryClient = new QueryClient()
  const { Route } = await (code ? ROUTES[type].code() : ROUTES[type].list())
  const loaded = await (Route.options as unknown as { loader: Loader }).loader({ params: { code: code ?? '' }, context: { locale: 'ro', queryClient }, location: { search } })
  const html = renderToString(await pageAt(type, code, queryClient))
  return { html, loaded, queryClient, state: JSON.parse(JSON.stringify(dehydrate(queryClient))) as unknown }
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

let root: Root | null = null
async function open(served: Awaited<ReturnType<typeof serve>>, type: ClassificationType, code?: string) {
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
  await act(async () => vi.waitFor(() => expect(queryClient.getQueryState(['native-classifications', type])?.fetchStatus).toBe('idle')))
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

  it('a chapter with a text: one heading, the text, its codes and the way back, all as links', async () => {
    const page = read((await serve('functional', '65')).html)
    expect(page.headings).toEqual(['Capitol 65 - Învățământ'])
    expect(page.text).toContain('Definiție și scop')
    expect(page.links).toEqual(expect.arrayContaining(['/classifications/functional', '/classifications/functional/65.02', '/classifications/functional/65.03']))
  })

  it('a code without a text: its number and name are the heading, under the codes above it', async () => {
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
    const head = (Route.options as unknown as { head: (input: object) => { meta?: readonly { title?: string }[] } }).head({ loaderData: loaded, match: { context: { locale: 'ro' } } })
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

  it('hides nothing until the scripts run', async () => {
    for (const code of ['65', '65.02.99', undefined]) {
      const view = document.createElement('div')
      view.innerHTML = (await serve('functional', code)).html
      const drawn = [...view.querySelectorAll('h1, h2, p, a')]
      expect(drawn.length).toBeGreaterThan(5)
      expect(drawn.filter((element) => element.closest('[style*="opacity:0"]'))).toEqual([])
    }
  })

  it('a code neither list holds is not found; while the API is silent the browser decides', async () => {
    await expect(serve('functional', '999')).rejects.toSatisfy(isNotFound)
    await expect(serve('economic', 'abc')).rejects.toSatisfy(isNotFound)
    vi.resetModules()
    api.functional.mockRejectedValue(new Error('down'))
    await expect(serve('functional', '999')).resolves.toBeDefined()
  })

  it('a text the server could not read is the browser\'s to ask for, not a page without one', async () => {
    const folder = vi.spyOn(process, 'cwd').mockReturnValue('/nowhere')
    const { state } = await serve('functional', '65').finally(() => folder.mockRestore())
    expect(JSON.stringify(state)).not.toContain('classification-description')
    expect(JSON.stringify((await serve('functional', '65')).state)).toContain('classification-description')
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
})
