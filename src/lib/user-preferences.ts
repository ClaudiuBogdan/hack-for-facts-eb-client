import type { Currency } from '@/schemas/charts';
import { createIsomorphicFn } from '@tanstack/react-start';

import { preferences } from '../../config/cloudflare-public-html.json';

const defaultCookies: Readonly<Record<string, string | undefined>> = preferences;

export const USER_CURRENCY_STORAGE_KEY = 'user-currency';
export const USER_INFLATION_ADJUSTED_STORAGE_KEY = 'user-inflation-adjusted';

export const DEFAULT_CURRENCY: Currency = 'RON';
export const DEFAULT_INFLATION_ADJUSTED = false;
const PREFERENCE_COOKIE_MAX_AGE_DAYS = 365;

const VALID_CURRENCIES: readonly Currency[] = ['RON', 'EUR', 'USD'];

function parseStoredValue(value: string | null): unknown | null {
  if (value === null) return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/**
 * One cookie's value in the browser, decoded; null on the server or when it is absent. A value that is not valid
 * percent-encoding (`%E0`) is returned as written, so a bad cookie reads as no preference instead of breaking every
 * page (ERR-003). Every browser cookie read goes through here.
 */
export function readCookieValue(name: string, cookies?: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = (cookies ?? document.cookie).match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function normalizeCurrency(value: unknown): Currency | null {
  if (typeof value !== 'string') return null;
  if (VALID_CURRENCIES.includes(value as Currency)) return value as Currency;
  return null;
}

function normalizeBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

/** The request's cookie on the server; null in the browser (read `document.cookie` there). */
export const readRequestCookie = createIsomorphicFn()
  .client(async (_name: string): Promise<string | null> => null)
  .server(async (name: string): Promise<string | null> => {
    const { getCookie } = await import('@tanstack/react-start/server');
    return getCookie(name) ?? null;
  });

export function readClientCurrencyPreference(): Currency | null {
  if (typeof window === 'undefined') return null;
  try {
    const localValue = normalizeCurrency(
      parseStoredValue(window.localStorage.getItem(USER_CURRENCY_STORAGE_KEY))
    );
    if (localValue) return localValue;
  } catch {
    // Fall back to the cookie when localStorage is unavailable.
  }
  return normalizeCurrency(readCookieValue(USER_CURRENCY_STORAGE_KEY));
}

export function readClientInflationAdjustedPreference(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const localValue = normalizeBoolean(
      parseStoredValue(window.localStorage.getItem(USER_INFLATION_ADJUSTED_STORAGE_KEY))
    );
    if (localValue !== null) return localValue;
  } catch {
    // Fall back to the cookie when localStorage is unavailable.
  }
  return normalizeBoolean(readCookieValue(USER_INFLATION_ADJUSTED_STORAGE_KEY));
}

export async function readUserCurrencyPreference(): Promise<Currency> {
  const requestCookieValue = await readRequestCookie(USER_CURRENCY_STORAGE_KEY);
  if (requestCookieValue !== null) {
    return normalizeCurrency(requestCookieValue) ?? DEFAULT_CURRENCY;
  }
  return readClientCurrencyPreference() ?? DEFAULT_CURRENCY;
}

export async function readUserInflationAdjustedPreference(): Promise<boolean> {
  const requestCookieValue = await readRequestCookie(
    USER_INFLATION_ADJUSTED_STORAGE_KEY
  );
  if (requestCookieValue !== null) {
    return normalizeBoolean(requestCookieValue) ?? DEFAULT_INFLATION_ADJUSTED;
  }
  const clientValue = readClientInflationAdjustedPreference();
  return clientValue ?? DEFAULT_INFLATION_ADJUSTED;
}

/** A year by default; `{ session: true }` leaves out the expiry, so the browser drops it when it closes. */
export function setPreferenceCookie(name: string, value: string, { session = false } = {}): void {
  if (typeof document === 'undefined') return;
  const isDefault = defaultCookies[name] === value;
  if (isDefault && readCookieValue(name) === null) return;
  const maxAgeSeconds = isDefault ? 0 : PREFERENCE_COOKIE_MAX_AGE_DAYS * 24 * 60 * 60;
  const cookieParts = [
    `${name}=${isDefault ? '' : encodeURIComponent(value)}`,
    'Path=/',
    ...(!session || isDefault ? [`Max-Age=${maxAgeSeconds}`] : []),
    'SameSite=Lax',
  ];
  if (window.location.protocol === 'https:') {
    cookieParts.push('Secure');
  }
  document.cookie = cookieParts.join('; ');
}

/**
 * Deletes a language preference saved before the address alone decided the language (owner, 3 Dec 2026): the
 * `user-locale` cookie and storage key are never read again, and a cookie left behind would only keep the page off
 * the shared cache.
 */
const LOCALE_PREFERENCE_KEY = 'user-locale'

export function forgetStoredLocale(): void {
  if (typeof document === 'undefined') return
  if (readCookieValue(LOCALE_PREFERENCE_KEY) !== null) {
    document.cookie = `${LOCALE_PREFERENCE_KEY}=; Path=/; Max-Age=0; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`
  }
  try {
    window.localStorage.removeItem(LOCALE_PREFERENCE_KEY)
  } catch {
    // Storage may be unavailable (private mode): nothing was kept there.
  }
}

/** Remove older explicit defaults once the browser can reproduce the same preference without a cookie. */
export function removeDefaultPreferenceCookies(): void {
  if (typeof document === 'undefined') return;
  // The language is the address's alone (owner, 3 Dec 2026): a saved one is forgotten, whatever it says.
  forgetStoredLocale();
  const cookies = document.cookie;
  if (!cookies) return;
  for (const [name, value] of Object.entries(preferences)) {
    if (name === LOCALE_PREFERENCE_KEY) continue;
    if (readCookieValue(name, cookies) !== value) continue;
    // The theme cookie wins over a conflicting localStorage preference. Keep that choice across reloads.
    if (name === 'ui-theme') {
      try {
        const stored = window.localStorage.getItem(name);
        if (stored !== null && stored !== value) window.localStorage.setItem(name, value);
      } catch {
        continue;
      }
    }
    setPreferenceCookie(name, value);
  }
}
