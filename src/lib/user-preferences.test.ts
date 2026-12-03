import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { normalizeLocale, readBrowserLocaleCookie } from './i18n'
import {
  readClientCurrencyPreference,
  readCookieValue,
  forgetStoredLocale,
  removeDefaultPreferenceCookies,
  setPreferenceCookie,
  readClientInflationAdjustedPreference,
  USER_CURRENCY_STORAGE_KEY,
  USER_INFLATION_ADJUSTED_STORAGE_KEY,
} from './user-preferences'

const originalLocalStorage = window.localStorage

describe('user preference readers', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: originalLocalStorage,
    })
    window.localStorage.clear()
    document.cookie = `${USER_CURRENCY_STORAGE_KEY}=; Max-Age=0; Path=/`
    document.cookie = `${USER_INFLATION_ADJUSTED_STORAGE_KEY}=; Max-Age=0; Path=/`
  })

  afterEach(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: originalLocalStorage,
    })
  })

  it('falls back to the currency cookie when localStorage is unavailable', () => {
    document.cookie = `${USER_CURRENCY_STORAGE_KEY}=EUR; Path=/`
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => {
          throw new Error('localStorage blocked')
        },
      },
    })

    expect(readClientCurrencyPreference()).toBe('EUR')
  })

  it('falls back to the inflation cookie when localStorage is unavailable', () => {
    document.cookie = `${USER_INFLATION_ADJUSTED_STORAGE_KEY}=true; Path=/`
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => {
          throw new Error('localStorage blocked')
        },
      },
    })

    expect(readClientInflationAdjustedPreference()).toBe(true)
  })
})

describe('browser cookie readers (ERR-003)', () => {
  afterEach(() => {
    for (const name of ['probe', 'user-locale']) document.cookie = `${name}=; max-age=0; path=/`
  })

  it('decodes a percent-encoded value', () => {
    document.cookie = 'probe=a%2Cb'
    expect(readCookieValue('probe')).toBe('a,b')
  })

  it('reads a value that is not valid percent-encoding as written instead of throwing', () => {
    document.cookie = 'probe=%E0'
    expect(readCookieValue('probe')).toBe('%E0')
  })

  it('reads null when the cookie is absent', () => {
    expect(readCookieValue('probe')).toBeNull()
  })

  it('reads a malformed locale cookie as no locale', () => {
    document.cookie = 'user-locale=%E0'
    expect(readBrowserLocaleCookie()).toBe('%E0')
    expect(normalizeLocale(readBrowserLocaleCookie())).toBeNull()
  })
})

describe('preference cookies for returning visitors', () => {
  afterEach(() => {
    for (const key of ['user-locale', 'ui-theme', 'user-currency', 'user-inflation-adjusted', 'page-notices-dismissed']) {
      document.cookie = `${key}=; Max-Age=0; Path=/`
      window.localStorage.removeItem(key)
    }
  })

  // The language is no saved preference any more (owner, 3 Dec 2026): see forgetStoredLocale.
  it.each([
    ['ui-theme', 'light', 'dark'],
    ['user-currency', 'RON', 'EUR'],
    ['user-inflation-adjusted', 'false', 'true'],
    ['page-notices-dismissed', '', 'ins'],
  ])('persists a nondefault %s and clears it when the default is chosen', (key, fallback, preference) => {
    setPreferenceCookie(key, fallback)
    expect(readCookieValue(key)).toBeNull()
    setPreferenceCookie(key, preference)
    removeDefaultPreferenceCookies()
    expect(readCookieValue(key)).toBe(preference)
    setPreferenceCookie(key, fallback)
    expect(readCookieValue(key)).toBeNull()
  })

  it('migrates old defaults while preserving locale and theme precedence and nondefault choices', () => {
    document.cookie = 'user-locale=ro; Path=/'
    document.cookie = 'ui-theme=light; Path=/'
    document.cookie = 'user-inflation-adjusted=false; Path=/'
    document.cookie = 'user-currency=USD; Path=/'
    window.localStorage.setItem('user-locale', 'en')
    window.localStorage.setItem('ui-theme', 'dark')
    removeDefaultPreferenceCookies()
    expect(readCookieValue('user-locale')).toBeNull()
    expect(readCookieValue('ui-theme')).toBeNull()
    expect(readCookieValue('user-inflation-adjusted')).toBeNull()
    expect(readCookieValue('user-currency')).toBe('USD')
    // The language is the address's alone (owner, 3 Dec 2026): its stale storage key is forgotten, not migrated.
    expect(window.localStorage.getItem('user-locale')).toBeNull()
    expect(window.localStorage.getItem('ui-theme')).toBe('light')
  })

  it('forgets a stale English language cookie and storage key when it cleans the preferences on mount', () => {
    document.cookie = 'user-locale=en; Path=/'
    window.localStorage.setItem('user-locale', 'en')
    removeDefaultPreferenceCookies()
    expect(readCookieValue('user-locale')).toBeNull()
    expect(window.localStorage.getItem('user-locale')).toBeNull()
  })
})

describe('forgetStoredLocale', () => {
  it('deletes a stale language cookie and storage key: the address alone decides the language (owner, 3 Dec 2026)', () => {
    document.cookie = 'user-locale=en; Path=/'
    window.localStorage.setItem('user-locale', 'en')
    forgetStoredLocale()
    expect(readCookieValue('user-locale')).toBeNull()
    expect(window.localStorage.getItem('user-locale')).toBeNull()
  })
})
