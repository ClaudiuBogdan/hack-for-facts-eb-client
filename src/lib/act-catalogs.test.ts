import { afterEach, describe, expect, it, vi } from 'vitest'

const act = { pathname: '/legislation/acts/105735' }

async function setup() {
  vi.resetModules()
  const api = await import('./i18n')
  const { i18n } = await import('@lingui/core')
  const main = vi.fn(async () => ({ messages: { shell: 'Home', title: 'Law', other: 'Company' } }))
  const section = vi.fn(async (): Promise<{ messages: Record<string, string> }> => ({ messages: { title: 'Law' } }))
  api.registerServerCatalogs({
    messages: { '../locales/en/messages.po': main },
    admin: { '../locales/en/admin.po': { messages: { title: 'Admin' } } },
    pnrr: {},
    parts: {
      '../locales/en/parts/core.js': { messages: { shell: 'Home' } },
      '../locales/en/parts/legislation.js': section,
    },
  })
  return { ...api, main, section, i18n }
}

describe('the act catalogue pilot', () => {
  afterEach(() => {
    vi.stubEnv('SSR', false)
    vi.restoreAllMocks()
  })

  it('only splits the act page', async () => {
    const { getCatalogNamesForPathname } = await setup()
    expect(getCatalogNamesForPathname(act.pathname)).toEqual(['core', 'legislation'])
    expect(getCatalogNamesForPathname(act.pathname + '/')).toEqual(['core', 'legislation'])
    for (const other of ['/legislation', '/legislation/acts/', '/legislation/search', act.pathname + '/text', act.pathname + '/share-image.png', '/companies/1590082']) {
      expect(getCatalogNamesForPathname(other)).toEqual(['messages'])
    }
  })

  it('uses the full catalogue for an act reached from an unsplit page, including its head', async () => {
    const { dynamicActivate, translatorFor, preloadCatalogs, main, section, i18n } = await setup()
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    await dynamicActivate('en', { pathname: '/companies' })
    await preloadCatalogs({ locale: 'en', ...act })
    await dynamicActivate('en', act)
    expect(main).toHaveBeenCalledTimes(1)
    expect(section).not.toHaveBeenCalled()
    expect(activate).toHaveBeenCalledTimes(1)
    expect(translatorFor('en', act.pathname)._('title')).toBe('Law')
  })

  it('reapplies override wording only when entering and leaving admin', async () => {
    const { dynamicActivate, main, section, i18n } = await setup()
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    await dynamicActivate('en', act)
    await dynamicActivate('en', { pathname: '/admin' })
    await dynamicActivate('en', { pathname: '/admin/campaigns/funky' })
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: { shell: 'Home', title: 'Admin', other: 'Company' } })
    await dynamicActivate('en', act)
    await dynamicActivate('en', { pathname: '/companies' })
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: { shell: 'Home', title: 'Law', other: 'Company' } })
    expect(activate).toHaveBeenCalledTimes(3)
    expect(main).toHaveBeenCalledTimes(1)
    expect(section).toHaveBeenCalledTimes(1)
  })

  it('does not undo a later admin navigation when the act finishes loading', async () => {
    const { dynamicActivate, section, i18n } = await setup()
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
    expect(activate).toHaveBeenCalledWith({ locale: 'en', messages: { shell: 'Home', title: 'Admin', other: 'Company' } })
  })

  it('still installs the full catalogue when a hover on the act page lands mid-navigation', async () => {
    const { dynamicActivate, main, i18n } = await setup()
    await dynamicActivate('en', act)
    let finish!: () => void
    main.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ messages: { shell: 'Home', title: 'Law', other: 'Company' } })
        }),
    )
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    const navigation = dynamicActivate('en', { pathname: '/companies' })
    // The root's beforeLoad of an intent preload for another act, while the full catalogue downloads.
    await dynamicActivate('en', act)
    finish()
    await navigation
    expect(activate).toHaveBeenLastCalledWith({ locale: 'en', messages: { shell: 'Home', title: 'Law', other: 'Company' } })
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

  it('activates only the frozen pair on the server and pins the same translator for the head', async () => {
    vi.stubEnv('SSR', true)
    const { dynamicActivate, main, translatorFor, i18n } = await setup()
    const activate = vi.spyOn(i18n, 'loadAndActivate')
    await dynamicActivate('en', act)
    expect(activate).toHaveBeenCalledWith({ locale: 'en', messages: { shell: 'Home', title: 'Law' } })
    expect(Object.isFrozen(activate.mock.calls[0][0].messages)).toBe(true)
    expect(translatorFor('en', act.pathname)._('title')).toBe('Law')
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
