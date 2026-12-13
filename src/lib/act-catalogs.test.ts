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

  it('loads the full catalogue on intent without changing the open page and reapplies the right wording on return', async () => {
    const { dynamicActivate, preloadCatalogs, main, section, i18n } = await setup()
    const load = vi.spyOn(i18n, 'load')
    await dynamicActivate('en', act)
    expect(main).not.toHaveBeenCalled()
    expect(load).toHaveBeenLastCalledWith('en', { shell: 'Home', title: 'Law' })
    await preloadCatalogs({ locale: 'en', pathname: '/admin' })
    expect(main).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledTimes(1)
    await dynamicActivate('en', { pathname: '/admin' })
    expect(load).toHaveBeenLastCalledWith('en', { shell: 'Home', title: 'Admin', other: 'Company' })
    await dynamicActivate('en', act)
    expect(load).toHaveBeenLastCalledWith('en', { shell: 'Home', title: 'Law' })
    await dynamicActivate('en', { pathname: '/companies' })
    expect(load).toHaveBeenLastCalledWith('en', { shell: 'Home', title: 'Law', other: 'Company' })
    expect(section).toHaveBeenCalledTimes(1)
    expect(main).toHaveBeenCalledTimes(1)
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
