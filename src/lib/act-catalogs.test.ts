import { afterEach, describe, expect, it, vi } from 'vitest'

const act = { pathname: '/legislation/acts/105735' }
const bill = { pathname: '/parlament/proiecte/23698' }

async function setup() {
  vi.resetModules()
  const api = await import('./i18n')
  const { i18n } = await import('@lingui/core')
  const full = { shell: 'Home', title: 'Law', bill: 'Bill', other: 'Company' }
  const main = vi.fn(async () => ({ messages: full }))
  const section = vi.fn(async (): Promise<{ messages: Record<string, string> }> => ({ messages: { title: 'Law' } }))
  api.registerServerCatalogs({
    messages: { '../locales/en/messages.po': main },
    admin: { '../locales/en/admin.po': { messages: { title: 'Admin' } } },
    pnrr: {},
    parts: {
      '../locales/en/parts/catalog-core.js': { messages: { shell: 'Home' } },
      '../locales/en/parts/catalog-legislation.js': section,
      '../locales/en/parts/catalog-parliament.js': { messages: { bill: 'Bill' } },
    },
  })
  return { ...api, main, section, i18n, full }
}

describe('split catalogues', () => {
  afterEach(() => {
    vi.stubEnv('SSR', false)
    vi.restoreAllMocks()
  })

  it('splits only act pages within legislation', async () => {
    const { getCatalogNamesForPathname } = await setup()
    expect(getCatalogNamesForPathname(act.pathname)).toEqual(['core', 'legislation'])
    expect(getCatalogNamesForPathname(act.pathname + '/')).toEqual(['core', 'legislation'])
    for (const other of ['/legislation', '/legislation/acts/', '/legislation/search', act.pathname + '/text', act.pathname + '/share-image.png', '/companies/1590082']) {
      expect(getCatalogNamesForPathname(other)).toEqual(['messages'])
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
    expect(getCatalogNamesForPathname('/companies/1')).toEqual(['messages'])
    expect(getCatalogNamesForPathname('/legislation/acts/1')).toEqual(['core', 'legislation'])
  })

  it('keeps both sections on a visit from an act to a bill and back', async () => {
    const { dynamicActivate, preloadCatalogs, main, i18n } = await setup()
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    await dynamicActivate('en', act)
    await preloadCatalogs({ locale: 'en', ...bill })
    expect(activate).toHaveBeenCalledTimes(1)
    await dynamicActivate('en', bill)
    await dynamicActivate('en', act)
    expect(activate).toHaveBeenCalledTimes(2)
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: { shell: 'Home', title: 'Law', bill: 'Bill' } })
    expect(main).not.toHaveBeenCalled()
  })

  it('reuses the full catalogue on both sections and their heads after visiting an unsplit page', async () => {
    const { dynamicActivate, translatorFor, preloadCatalogs, main, section, i18n } = await setup()
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    await dynamicActivate('en', { pathname: '/companies' })
    await preloadCatalogs({ locale: 'en', ...act })
    await dynamicActivate('en', act)
    await dynamicActivate('en', bill)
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
    await dynamicActivate('en', { pathname: '/companies' })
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

  it.each([act, bill])('still installs the full catalogue when a hover on $pathname lands mid-navigation', async (page) => {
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
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    const navigation = dynamicActivate('en', { pathname: '/companies' })
    // The root's beforeLoad of an intent preload for the same section, while the full catalogue downloads.
    await dynamicActivate('en', page)
    finish()
    await navigation
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: full })
  })

  it('does not evaluate unsplit code with just the act pair active', async () => {
    const { dynamicActivate } = await setup()
    await dynamicActivate('en', act)
    const { warmRouteCode } = await import('./route-code-warmup')
    const { createRootRoute, createRoute, createRouter, createMemoryHistory } = await import('@tanstack/react-router')
    const root = createRootRoute()
    const page = createRoute({ getParentRoute: () => root, path: 'companies' })
    const router = createRouter({ routeTree: root.addChildren([page]), history: createMemoryHistory({ initialEntries: [act.pathname] }) })
    const preload = vi.fn()
    page.options.component = Object.assign(() => null, { preload })
    await warmRouteCode(router, [page])
    expect(preload).not.toHaveBeenCalled()
  })

  it('does not let a hover cancel the next section loading during a navigation', async () => {
    const { dynamicActivate, i18n } = await setup()
    await dynamicActivate('en', act)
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
    const page = createRoute({ getParentRoute: () => root, path: 'companies' })
    page.options.component = Object.assign(() => null, { preload: vi.fn() })
    const router = createRouter({ routeTree: root.addChildren([page]), history: createMemoryHistory({ initialEntries: [act.pathname] }) })
    quietRoutePreloads(router)
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    const navigation = dynamicActivate('en', bill)
    void router.preloadRoute({ to: '/companies', search: { lang: 'en' } } as never)
    // Let the hover's preload run its course (in the router, the root's beforeLoad) before the bill arrives.
    await new Promise((resolve) => setTimeout(resolve, 20))
    finish()
    await navigation
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: { shell: 'Home', title: 'Law', bill: 'Bill' } })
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
