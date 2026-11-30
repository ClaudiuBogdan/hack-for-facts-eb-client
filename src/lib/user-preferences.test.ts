import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { normalizeLocale, readBrowserLocaleCookie } from './i18n'
import {
  readClientCurrencyPreference,
  readCookieValue,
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
