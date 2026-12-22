import { i18n } from '@lingui/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { browserLocaleFor, dynamicActivate, resolveLocale } from './i18n'

// The test build's Lingui is a writable stand-in; the real one's locale is read-only.
const lingui = i18n as { locale: string }

describe('dynamicActivate', () => {
  const initialLocale = i18n.locale

  beforeEach(() => {
    // The test build's Lingui is a stand-in whose `activate` does nothing: make it switch.
    vi.spyOn(i18n, 'loadAndActivate').mockImplementation(({ locale }) => {
      lingui.locale = locale
    })
    vi.spyOn(i18n, 'load')
  })
  afterEach(() => {
    vi.restoreAllMocks()
    lingui.locale = initialLocale
  })

  it('activates a language, and again only when the language or its catalogs change', async () => {
    lingui.locale = 'ro'
    await dynamicActivate('en', { pathname: '/ins' })
    expect(i18n.loadAndActivate).toHaveBeenCalledTimes(1)
    expect(i18n.locale).toBe('en')

    // Every navigation and every hover preload runs this: nothing to do, so nothing emitted.
    await dynamicActivate('en', { pathname: '/ins/seturi/POP107D' })
    expect(i18n.loadAndActivate).toHaveBeenCalledTimes(1)
    expect(i18n.load).not.toHaveBeenCalled()

    // PNRR pages bring a catalog of their own.
    await dynamicActivate('en', { pathname: '/pnrr' })
    expect(i18n.loadAndActivate).toHaveBeenCalledTimes(2)

    await dynamicActivate('ro', { pathname: '/ins' })
    expect(i18n.locale).toBe('ro')
    expect(i18n.loadAndActivate).toHaveBeenCalledTimes(3)
  })
})

describe('dynamicActivate on the server', () => {
  beforeEach(() => {
    vi.stubEnv('SSR', true)
    vi.spyOn(i18n, 'load')
    vi.spyOn(i18n, 'activate')
  })
  afterEach(() => {
    // Not `unstubAllEnvs`: that would also drop the stubs `src/test/setup.ts` makes for every test.
    vi.stubEnv('SSR', false)
    vi.restoreAllMocks()
  })

  it('replaces the language with exactly the page catalogs on every request, never merging', async () => {
    const loadAndActivate = vi.spyOn(i18n, 'loadAndActivate')
    await dynamicActivate('ro', { pathname: '/pnrr' })
    await dynamicActivate('en', { pathname: '/companies' })
    await dynamicActivate('ro', { pathname: '/companies' })
    await dynamicActivate('ro', { pathname: '/cookie-policy' })
    await dynamicActivate('ro', { pathname: '/pnrr' })

    expect(i18n.load).not.toHaveBeenCalled()
    expect(i18n.activate).not.toHaveBeenCalled()
    expect(loadAndActivate.mock.calls.map(([options]) => options.locale)).toEqual(['ro', 'en', 'ro', 'ro', 'ro'])
    const [firstPnrr, , companies, unsplit, secondPnrr] = loadAndActivate.mock.calls.map(([options]) => options.messages)
    // Built once per language and catalog set, and shared by every request, so frozen.
    expect(secondPnrr).toBe(firstPnrr)
    expect(Object.isFrozen(secondPnrr)).toBe(true)
    expect(Object.isFrozen(companies)).toBe(true)
    expect(Object.keys(companies).length).toBeLessThan(Object.keys(unsplit).length)

    // The ids both catalogs translate, differently: a PNRR page gets the PNRR wording, every other page the main one,
    // whatever ran in between.
    const { messages: main } = await import('../locales/ro/messages.po')
    const { messages: pnrr } = await import('../locales/ro/pnrr.po')
    const conflicting = Object.keys(pnrr).filter((id) => id in main && JSON.stringify(main[id]) !== JSON.stringify(pnrr[id]))
    expect(conflicting.length).toBeGreaterThan(0)
    for (const id of conflicting) {
      expect(secondPnrr[id], id).toEqual(pnrr[id])
      expect(unsplit[id], id).toEqual(main[id])
      if (id in companies) expect(companies[id], id).toEqual(main[id])
    }
  })
})

describe('browserLocaleFor', () => {
  afterEach(() => {
    document.cookie = 'user-locale=; path=/; max-age=0'
    localStorage.removeItem('user-locale')
  })

  it('reads the language from the address only, never from the cookie or storage (owner, 3 Dec 2026)', () => {
    localStorage.setItem('user-locale', 'en')
    document.cookie = 'user-locale=en; path=/'
    expect(browserLocaleFor({ pathname: '/ins' })).toBe('ro')
    expect(resolveLocale({ pathname: '/ins', searchStr: '' })).toBe('ro')
    expect(browserLocaleFor({ pathname: '/en/learning' })).toBe('en')
    expect(browserLocaleFor({ pathname: '/ins', searchStr: '?lang=en' })).toBe('en')
    expect(browserLocaleFor({ pathname: '/ins', searchStr: '?lang=ro' })).toBe('ro')
  })

  it('reads one language from the address, the same on the server and in the browser (language review, #2 and #3)', () => {
    // A repeated `lang` names no language: the router hands the server an array, the browser's raw query its first value.
    expect(resolveLocale({ pathname: '/', searchStr: '?lang=en&lang=ro' })).toBe('ro')
    expect(resolveLocale({ pathname: '/', searchStr: '?lang=%5B%22en%22%2C%22ro%22%5D' })).toBe('ro')
    // A learning page's language is its path's, as its course reads it.
    expect(resolveLocale({ pathname: '/ro/learning/budget-basics', searchStr: '?lang=en' })).toBe('ro')
    expect(resolveLocale({ pathname: '/en/learning/budget-basics', searchStr: '?lang=ro' })).toBe('en')
  })

  it('falls back to Romanian with nothing saved', () => {
    expect(browserLocaleFor({ pathname: '/ins' })).toBe('ro')
  })
})

describe('registerServerCatalogs', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('serves every catalog from the compiled-in modules, and activates the default language at once', async () => {
    vi.resetModules()
    vi.stubEnv('SSR', true)
    const { i18n: lingui } = await import('@lingui/core')
    const loadAndActivate = vi.spyOn(lingui, 'loadAndActivate')
    const { dynamicActivate, registerServerCatalogs } = await import('./i18n')

    registerServerCatalogs({
      messages: {
        '../locales/ro/messages.po': { messages: { greeting: 'Salut' } },
        '../locales/en/messages.po': { messages: { greeting: 'Hello' } },
      },
      admin: {},
      pnrr: { '../locales/en/pnrr.po': { messages: { plan: 'Recovery plan' } } },
    })
    expect(loadAndActivate).toHaveBeenCalledWith({ locale: 'ro', messages: { greeting: 'Salut' } })

    // No loader runs: the language and the route's catalog come from the modules registered above.
    await dynamicActivate('en', { pathname: '/pnrr' })
    expect(loadAndActivate).toHaveBeenLastCalledWith({ locale: 'en', messages: { greeting: 'Hello', plan: 'Recovery plan' } })

    // A dev server that reloads its entry registers again, over the frozen catalog: replaced, so no error.
    expect(() => registerServerCatalogs({ messages: { '../locales/ro/messages.po': { messages: { greeting: 'Salut' } } }, admin: {}, pnrr: {} })).not.toThrow()
    vi.stubEnv('SSR', false)
  })

  it('translates in a language no render has loaded yet once its catalog is in, for a server reader with no page (a share image)', async () => {
    vi.resetModules()
    vi.stubEnv('SSR', true)
    const { loadedTranslatorFor, registerServerCatalogs, translatorFor } = await import('./i18n')
    registerServerCatalogs({
      messages: {
        '../locales/ro/messages.po': { messages: { form: 'Societate pe acțiuni' } },
        '../locales/en/messages.po': { messages: { form: 'Full catalogue' } },
      },
      admin: {},
      pnrr: {},
      parts: {
        '../locales/en/parts/catalog-core.js': { messages: { shell: 'Home' } },
        '../locales/en/parts/catalog-companies.js': { messages: { form: 'Joint-stock company' } },
      },
    })
    const descriptor = { id: 'form', message: 'Societate pe acțiuni' }

    // Only Romanian is in at start: a bare translator falls back to the source text.
    expect(translatorFor('en', '/companies/1')._(descriptor)).toBe('Societate pe acțiuni')
    expect((await loadedTranslatorFor('en', '/companies/1'))._(descriptor)).toBe('Joint-stock company')
    vi.stubEnv('SSR', false)
  })
})
