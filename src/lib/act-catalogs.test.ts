import { afterEach, describe, expect, it, vi } from 'vitest'
import { FULL_CATALOGUE_STORED } from './catalog-scopes'

// The real Lingui: the shared test stand-in neither keeps messages nor fires change.
vi.mock('@lingui/core', async () => {
  const file = process.cwd() + '/node_modules/@lingui/core/dist/index.mjs'
  const core: typeof import('@lingui/core') = await import(/* @vite-ignore */ file)
  return { ...core, i18n: core.setupI18n() }
})

const act = { pathname: '/legislation/acts/105735' }
const company = { pathname: '/companies/1590082' }
const bill = { pathname: '/parlament/proiecte/23698' }
const entity = { pathname: '/entities/4305857' }
const visitsToBill = [
  { ...act, messages: { shell: 'Home', title: 'Law', bill: 'Bill' } },
  { ...company, messages: { shell: 'Home', other: 'Company', bill: 'Bill' } },
]

async function setup() {
  vi.resetModules()
  const api = await import('./i18n')
  const { i18n } = await import('@lingui/core')
  const full = { shell: 'Home', title: 'Law', bill: 'Bill', other: 'Company', place: 'Town hall' }
  const main = vi.fn(async () => ({ messages: full }))
  const section = vi.fn(async (): Promise<{ messages: Record<string, string> }> => ({ messages: { title: 'Law' } }))
  api.registerServerCatalogs({
    messages: { '../locales/en/messages.po': main },
    admin: { '../locales/en/admin.po': { messages: { title: 'Admin' } } },
    pnrr: { '../locales/en/pnrr.po': { messages: { title: 'Plan' } } },
    proposal: { '../locales/en/proposal.po': { messages: { draft: 'Filed' } } },
    parts: {
      '../locales/en/parts/catalog-core.js': { messages: { shell: 'Home' } },
      '../locales/en/parts/catalog-legislation.js': section,
      '../locales/en/parts/catalog-budget.js': { messages: { budget: 'Budget' } },
      '../locales/en/parts/catalog-parliament.js': { messages: { bill: 'Bill' } },
      '../locales/en/parts/catalog-companies.js': { messages: { other: 'Company' } },
      '../locales/en/parts/catalog-entities.js': { messages: { place: 'Town hall' } },
    },
  })
  return { ...api, main, section, i18n, full }
}

describe('split catalogues', () => {
  afterEach(() => {
    vi.stubEnv('SSR', false)
    vi.restoreAllMocks()
  })

  it('keeps both budget views translated during navigation, including after a full-catalogue visit', async () => {
    const { dynamicActivate, preloadCatalogs, translatorFor, main, i18n } = await setup()
    const budget = { pathname: '/national-budget' }
    const proposal = { pathname: '/national-budget/2027/proiect' }
    await dynamicActivate('en', budget)
    const changed = vi.fn()
    i18n.on('change', changed)
    await preloadCatalogs({ locale: 'en', ...proposal })
    expect(i18n.messages).not.toHaveProperty('draft')
    await dynamicActivate('en', proposal)
    expect(i18n.messages).toMatchObject({ budget: 'Budget', draft: 'Filed' })
    await dynamicActivate('en', budget)
    expect(i18n._('budget')).toBe('Budget')
    expect(main).not.toHaveBeenCalled()
    await dynamicActivate('en', { pathname: '/cookie-policy' })
    expect(i18n._('title')).toBe('Law')
    await dynamicActivate('en', proposal)
    expect(translatorFor('en', proposal.pathname)._('draft')).toBe('Filed')
    await dynamicActivate('en', act)
    expect(i18n._('title')).toBe('Law')
    expect(changed).not.toHaveBeenCalled()
  })

  it('uses the legislation pair for the hub, search, changes, analytics and act pages alone', async () => {
    const { getCatalogNamesForPathname } = await setup()
    const pair = getCatalogNamesForPathname(act.pathname)
    expect(pair).toEqual(['core', 'legislation'])
    for (const path of ['/legislation', '/legislation/search', '/legislation/changes', '/legislation/analytics', act.pathname]) {
      expect(getCatalogNamesForPathname(path)).toBe(pair)
      expect(getCatalogNamesForPathname(path + '/')).toBe(pair)
    }
    for (const path of ['/legislation/acts', '/legislation/acts/', '/legislation/gazette', '/legislation/guide', '/legislation-old', act.pathname + '/text', act.pathname + '/share-image.png']) {
      expect(getCatalogNamesForPathname(path)).toEqual(['messages'])
    }
  })

  it('uses one parliament scope for bills, tabs and the rest of the family', async () => {
    const { getCatalogNamesForPathname } = await setup()
    const pair = getCatalogNamesForPathname(bill.pathname)
    expect(pair).toEqual(['core', 'parliament'])
    for (const path of ['/parlament', '/parlament/', bill.pathname + '/documente', '/parlament/voturi', '/parlament/membri/1', '/parlament/stenograme', '/parlament/comisii']) {
      expect(getCatalogNamesForPathname(path)).toBe(pair)
    }
    expect(getCatalogNamesForPathname('/parlamentar')).toEqual(['messages'])
    expect(getCatalogNamesForPathname('/legislation/acts/1')).toEqual(['core', 'legislation'])
  })

  it('uses the company pair only within the companies family', async () => {
    const { getCatalogNamesForPathname } = await setup()
    const pair = getCatalogNamesForPathname(company.pathname)
    expect(pair).toEqual(['core', 'companies'])
    for (const path of ['/companies', '/companies/', company.pathname + '/', '/companies/analytics', '/companies/search', company.pathname + '/share-image.png']) {
      expect(getCatalogNamesForPathname(path)).toBe(pair)
    }
    for (const path of ['/public-enterprises/1', '/companies-search', '/procurement/suppliers/1590082']) {
      expect(getCatalogNamesForPathname(path)).toEqual(['messages'])
    }
  })

  it('uses the entity pair for profiles, groups, analytics and the local-budget challenge', async () => {
    const { getCatalogNamesForPathname } = await setup()
    const pair = getCatalogNamesForPathname(entity.pathname)
    expect(pair).toEqual(['core', 'entities'])
    for (const path of ['/entities', '/entities/group', '/entities/group/4305857,4221306', '/entity-analytics', '/provocare', '/provocare/notificari', '/primarie/4305857/buget/provocari']) {
      expect(getCatalogNamesForPathname(path)).toBe(pair)
    }
    for (const path of ['/entities-map', '/entity-analytics-old', '/primarii', '/public-institutions']) {
      expect(getCatalogNamesForPathname(path)).toEqual(['messages'])
    }
  })

  it('uses the landing pair for the landing page alone', async () => {
    const { getCatalogNamesForPathname } = await setup()
    expect(getCatalogNamesForPathname('/')).toEqual(['core', 'landing'])
    for (const path of ['/landing', '/privacy', undefined]) expect(getCatalogNamesForPathname(path)).toEqual(['messages'])
  })

  it('takes the full catalogue the browser has stored over downloading another section, but not over the one on screen', async () => {
    const { dynamicActivate, main, i18n, full } = await setup()
    await dynamicActivate('en', company)
    vi.stubGlobal(FULL_CATALOGUE_STORED, 'en')
    await dynamicActivate('en', { pathname: '/companies/analytics' })
    expect(main).not.toHaveBeenCalled()
    await dynamicActivate('en', bill)
    expect(main).toHaveBeenCalledTimes(1)
    expect(i18n.messages).toEqual(full)
  })

  it('downloads just the section when the stored catalogue is in the other language', async () => {
    const { dynamicActivate, main } = await setup()
    vi.stubGlobal(FULL_CATALOGUE_STORED, 'ro')
    await dynamicActivate('en', bill)
    expect(main).not.toHaveBeenCalled()
  })

  it('keeps reading a section already downloaded when the full catalogue is stored after it', async () => {
    const { dynamicActivate, preloadCatalogs, translatorFor } = await setup()
    await dynamicActivate('en', company)
    await preloadCatalogs({ locale: 'en', ...bill })
    vi.stubGlobal(FULL_CATALOGUE_STORED, 'en')
    expect(translatorFor('en', bill.pathname)._('bill')).toBe('Bill')
  })

  it('ignores letter case, as the router does', async () => {
    const { getCatalogNamesForPathname } = await setup()
    for (const pathname of [act.pathname, bill.pathname, company.pathname, entity.pathname, '/pnrr', '/pnrr/proiecte', '/admin']) {
      expect(getCatalogNamesForPathname(pathname.toUpperCase())).toBe(getCatalogNamesForPathname(pathname))
    }
  })

  it.each(visitsToBill)('keeps both sections on a visit from $pathname to a bill and back', async (start) => {
    const { dynamicActivate, preloadCatalogs, main, i18n } = await setup()
    await dynamicActivate('en', start)
    await preloadCatalogs({ locale: 'en', ...bill })
    expect(i18n.messages).not.toHaveProperty('bill')
    await dynamicActivate('en', bill)
    await dynamicActivate('en', start)
    expect(i18n.messages).toEqual(start.messages)
    expect(main).not.toHaveBeenCalled()
  })

  it('reuses the full catalogue on split sections and their heads after visiting an unsplit page', async () => {
    const { dynamicActivate, translatorFor, preloadCatalogs, main, section, i18n } = await setup()
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    await dynamicActivate('en', { pathname: '/cookie-policy' })
    await preloadCatalogs({ locale: 'en', ...act })
    await dynamicActivate('en', act)
    await dynamicActivate('en', bill)
    await dynamicActivate('en', company)
    expect(translatorFor('en', company.pathname)._('other')).toBe('Company')
    expect(translatorFor('en', bill.pathname)._('bill')).toBe('Bill')
    expect(main).toHaveBeenCalledTimes(1)
    expect(section).not.toHaveBeenCalled()
    expect(activate).toHaveBeenCalledTimes(1)
    expect(translatorFor('en', act.pathname)._('title')).toBe('Law')
  })

  it('reapplies override wording only when entering and leaving admin', async () => {
    const { dynamicActivate, main, section, i18n, full } = await setup()
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    await dynamicActivate('en', act)
    await dynamicActivate('en', { pathname: '/admin' })
    await dynamicActivate('en', { pathname: '/admin/campaigns/funky' })
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: { ...full, title: 'Admin' } })
    await dynamicActivate('en', act)
    await dynamicActivate('en', { pathname: '/cookie-policy' })
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: full })
    expect(activate).toHaveBeenCalledTimes(3)
    expect(main).toHaveBeenCalledTimes(1)
    expect(section).toHaveBeenCalledTimes(1)
  })

  it('does not undo a later admin navigation when the act finishes loading', async () => {
    const { dynamicActivate, section, i18n, full } = await setup()
    let finish!: () => void
    section.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ messages: { title: 'Law' } })
        }),
    )
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    const slow = dynamicActivate('en', act)
    await dynamicActivate('en', { pathname: '/admin' })
    finish()
    await slow
    expect(activate).toHaveBeenCalledTimes(1)
    expect(activate).toHaveBeenCalledWith({ locale: 'en', messages: { ...full, title: 'Admin' } })
  })

  it.each([act, bill, company])('still installs the full catalogue when a hover on $pathname lands mid-navigation', async (page) => {
    const { dynamicActivate, main, i18n, full } = await setup()
    await dynamicActivate('en', page)
    expect(main).not.toHaveBeenCalled()
    let finish!: () => void
    main.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ messages: full })
        }),
    )
    const navigation = dynamicActivate('en', { pathname: '/cookie-policy' })
    // The root's beforeLoad of an intent preload for the same section, while the full catalogue downloads.
    await dynamicActivate('en', page)
    finish()
    await navigation
    expect(i18n.messages).toEqual(full)
  })

  // A change event renders the whole page again, and React drops the server's HTML wherever code is still loading.
  it('adds the texts of another section, or of the full catalogue, without rendering the page on screen again', async () => {
    const { dynamicActivate, i18n, full } = await setup()
    await dynamicActivate('en', company)
    const changed = vi.fn()
    i18n.on('change', changed)
    await dynamicActivate('en', entity)
    expect(i18n.messages).toEqual({ shell: 'Home', other: 'Company', place: 'Town hall' })
    await dynamicActivate('en', { pathname: '/cookie-policy' })
    expect(i18n.messages).toEqual(full)
    expect(changed).not.toHaveBeenCalled()

    // PNRR rewords texts already on screen, so going there and back renders again.
    await dynamicActivate('en', { pathname: '/pnrr' })
    expect(i18n._('title')).toBe('Plan')
    await dynamicActivate('en', entity)
    expect(i18n._('title')).toBe('Law')
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('does not evaluate unsplit code with just the act pair active', async () => {
    const { dynamicActivate } = await setup()
    await dynamicActivate('en', act)
    const { warmRouteCode } = await import('./route-code-warmup')
    const { createRootRoute, createRoute, createRouter, createMemoryHistory } = await import('@tanstack/react-router')
    const root = createRootRoute()
    const page = createRoute({ getParentRoute: () => root, path: 'cookie-policy' })
    const router = createRouter({ routeTree: root.addChildren([page]), history: createMemoryHistory({ initialEntries: [act.pathname] }) })
    const preload = vi.fn()
    page.options.component = Object.assign(() => null, { preload })
    await warmRouteCode(router, [page])
    expect(preload).not.toHaveBeenCalled()
  })

  it('warms a page of another section once its translations have joined those on screen', async () => {
    const { dynamicActivate, i18n } = await setup()
    await dynamicActivate('en', company)
    const { quietRoutePreloads, warmRouteCode } = await import('./route-code-warmup')
    const { createRootRoute, createRoute, createRouter, createMemoryHistory } = await import('@tanstack/react-router')
    const root = createRootRoute({ beforeLoad: ({ location }) => dynamicActivate('en', { pathname: location.pathname }) })
    const pages = ['companies/analytics', 'companies/search', 'parlament/voturi'].map((path) => {
      const preload = vi.fn(async () => {})
      const route = createRoute({ getParentRoute: () => root, path })
      route.options.component = Object.assign(() => null, { preload })
      return { route, preload }
    })
    const [analytics, search, votes] = pages
    const router = createRouter({ routeTree: root.addChildren(pages.map(({ route }) => route)), history: createMemoryHistory({ initialEntries: [company.pathname] }) })
    quietRoutePreloads(router)

    expect(await warmRouteCode(router, [analytics.route], '/companies/analytics')).toBe(true)
    expect(analytics.preload).toHaveBeenCalled()
    expect(await router.preloadRoute({ to: '/companies/search', search: { lang: 'en' } } as never)).toBeDefined()
    expect(search.preload).toHaveBeenCalled()

    // Code alone would run before its translations are active.
    expect(await warmRouteCode(router, [votes.route], '/parlament/voturi')).toBe(false)
    expect(votes.preload).not.toHaveBeenCalled()
    expect(i18n.messages).not.toHaveProperty('bill')

    votes.preload.mockImplementationOnce(async () => expect(i18n._('bill')).toBe('Bill'))
    expect(await router.preloadRoute({ to: '/parlament/voturi', search: { lang: 'en' } } as never)).toBeDefined()
    expect(votes.preload).toHaveBeenCalled()
    expect(i18n.messages).toEqual({ shell: 'Home', other: 'Company', bill: 'Bill' })
  })

  it.each([company, { pathname: '/cookie-policy' }])('drops a hover from $pathname whose code arrives after the reader has gone to another page', async (start) => {
    const { dynamicActivate, i18n, full } = await setup()
    const { quietRoutePreloads } = await import('./route-code-warmup')
    const { createRootRoute, createRoute, createRouter, createMemoryHistory } = await import('@tanstack/react-router')
    const root = createRootRoute({ beforeLoad: ({ location }) => dynamicActivate('en', { pathname: location.pathname }) })
    const [analytics, ...others] = ['companies/analytics', 'companies/$cui', 'cookie-policy', 'pnrr'].map((path) => createRoute({ getParentRoute: () => root, path }))
    let arrive!: () => void
    const chunk = new Promise<void>((resolve) => (arrive = resolve))
    const preload = vi.fn(() => chunk)
    analytics.options.component = Object.assign(() => null, { preload })
    const router = createRouter({ routeTree: root.addChildren([analytics, ...others]), history: createMemoryHistory({ initialEntries: [`${start.pathname}?lang=en`] }) })
    quietRoutePreloads(router)
    await router.load()

    const hover = router.preloadRoute({ to: '/companies/analytics', search: { lang: 'en' } } as never)
    await vi.waitFor(() => expect(preload).toHaveBeenCalled())
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    await router.navigate({ to: '/pnrr', search: { lang: 'en' } } as never)
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: { ...full, title: 'Plan' } })
    arrive()
    await hover
    expect(activate).toHaveBeenCalledTimes(1)
  })

  it.each(visitsToBill)('does not let a hover cancel the next section loading during navigation from $pathname', async (start) => {
    const { dynamicActivate, i18n } = await setup()
    await dynamicActivate('en', start)
    const fullLoad = vi.fn(() => new Promise<never>(() => {}))
    const parts = (await import('./i18n')) as typeof import('./i18n')
    let finish!: () => void
    const slowBill = new Promise<{ messages: Record<string, string> }>((resolve) => {
      finish = () => resolve({ messages: { bill: 'Bill' } })
    })
    parts.registerServerCatalogs({
      messages: { '../locales/en/messages.po': fullLoad },
      admin: {},
      pnrr: {},
      parts: { '../locales/en/parts/catalog-parliament.js': () => slowBill },
    })
    const { quietRoutePreloads } = await import('./route-code-warmup')
    const { createRootRoute, createRoute, createRouter, createMemoryHistory } = await import('@tanstack/react-router')
    const root = createRootRoute({ beforeLoad: ({ location }) => dynamicActivate('en', { pathname: location.pathname }) })
    const page = createRoute({ getParentRoute: () => root, path: 'cookie-policy' })
    page.options.component = Object.assign(() => null, { preload: vi.fn() })
    const router = createRouter({ routeTree: root.addChildren([page]), history: createMemoryHistory({ initialEntries: [start.pathname] }) })
    quietRoutePreloads(router)
    const navigation = dynamicActivate('en', bill)
    void router.preloadRoute({ to: '/cookie-policy', search: { lang: 'en' } } as never)
    // Let the hover's preload run its course (in the router, the root's beforeLoad) before the bill arrives.
    await new Promise((resolve) => setTimeout(resolve, 20))
    finish()
    await navigation
    expect(fullLoad).not.toHaveBeenCalled()
    expect(i18n.messages).toEqual(start.messages)
  })

  it('activates only the frozen pair on the server and pins the same translator for the head', async () => {
    vi.stubEnv('SSR', true)
    const { dynamicActivate, main, translatorFor, i18n } = await setup()
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    await dynamicActivate('en', act)
    expect(activate).toHaveBeenCalledWith({ locale: 'en', messages: { shell: 'Home', title: 'Law' } })
    expect(Object.isFrozen(activate.mock.calls[0][0].messages)).toBe(true)
    expect(translatorFor('en', act.pathname)._('title')).toBe('Law')
    await dynamicActivate('en', bill)
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: { shell: 'Home', bill: 'Bill' } })
    expect(Object.isFrozen(activate.mock.calls[1][0].messages)).toBe(true)
    expect(translatorFor('en', bill.pathname)._('bill')).toBe('Bill')
    await dynamicActivate('en', act)
    expect(activate.mock.calls[2][0].messages).toBe(activate.mock.calls[0][0].messages)
    expect(main).not.toHaveBeenCalled()
  })

  it('rejects an empty section before hydration and retries it on the next load', async () => {
    const { dynamicActivate, section } = await setup()
    section.mockResolvedValueOnce({ messages: {} })
    await expect(dynamicActivate('en', act)).rejects.toThrow(/legislation/)
    await dynamicActivate('en', act)
    expect(section).toHaveBeenCalledTimes(2)
  })
})
