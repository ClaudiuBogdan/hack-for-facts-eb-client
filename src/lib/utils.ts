import { ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { setPreferenceCookie } from '@/lib/user-preferences';
import { i18n } from "@lingui/core";
import { msg as t } from "@lingui/core/macro";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  normalizeLocale,
  readBrowserLocaleCookie,
  readBrowserStoredLocale,
  type SupportedLocale,
} from "@/lib/i18n";

// i18n messages for normalization units
const normalizationMessages = {
  percentOfGdp: t`% of GDP`,
  perCapita: t`/capita`,
  real: t`(real)`,
};

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const numberFormatterCache = new Map<string, Intl.NumberFormat>();

function getCachedNumberFormatter(
  locale: string,
  options: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const cacheKey = `${locale}:${JSON.stringify(options)}`;
  const cachedFormatter = numberFormatterCache.get(cacheKey);
  if (cachedFormatter) {
    return cachedFormatter;
  }

  const formatter = new Intl.NumberFormat(locale, options);
  numberFormatterCache.set(cacheKey, formatter);
  return formatter;
}

export function formatCurrency(amount: number, notation?: "standard" | "compact", currency: "RON" | "EUR" | "USD" = "RON"): string {
  const locale = getUserLocale();
  const numberLocale = locale === "ro" ? "ro-RO" : "en-US";
  const formatted = getCachedNumberFormatter(numberLocale, {
    style: "currency",
    currency: currency,
    notation: notation || "standard",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
  // ro-RO compact uses "K" for thousands — replace with "mii". The currency
  // string ends in " RON", not "K", so this must not be anchored to the end
  // (formatNumber's decimal output does end in "K", so its copy is correct).
  if (notation === 'compact' && locale === 'ro') {
    return formatted.replace(/\sK(?=\s|$)/, ' mii');
  }
  return formatted;
}

/**
 * Formats a number according to locale settings.
 * Handles thousands separators (.) and decimal comma (,).
 */
export const formatNumber = (value: number | null | undefined, notation?: "standard" | "compact"): string => {
  if (value === null || value === undefined || isNaN(value)) return 'N/A';

  const locale = getUserLocale();

  const numberLocale = locale === "ro" ? "ro-RO" : "en-GB";
  const formatted = getCachedNumberFormatter(numberLocale, {
    style: "decimal",
    notation: notation || "standard",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
  // ro-RO compact uses "K" for thousands — replace with "mii"
  if (notation === 'compact' && locale === 'ro') {
    return formatted.replace(/\sK$/, ' mii');
  }
  return formatted;
};

export function generateHash(message: string): string {
  let hash = 0x811c9dc5; // FNV1a 32-bit offset basis

  for (let i = 0; i < message.length; i++) {
    hash ^= message.charCodeAt(i);
    // Math.imul performs a 32-bit integer multiplication.
    // This helps keep the hash within 32-bit integer behavior
    // and is efficient.
    hash = Math.imul(hash, 0x01000193); // FNV1a 32-bit prime
  }

  return Math.abs(hash).toString(16).padStart(8, '0');
}

export function capitalize(str: string) {
  return str.toLocaleLowerCase().split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

function createSeededRandomGenerator(seed: number): () => number {
  let currentSeed = Math.abs(Math.trunc(seed)) || 1;

  return () => {
    currentSeed = (currentSeed * 1664525 + 1013904223) % 4294967296;
    return currentSeed / 4294967296;
  };
}

export function shuffleArray<T>(items: readonly T[], seed?: number): T[] {
  const shuffledItems = [...items];
  const random =
    typeof seed === 'number' && Number.isFinite(seed)
      ? createSeededRandomGenerator(seed)
      : Math.random;

  for (let index = shuffledItems.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffledItems[index], shuffledItems[swapIndex]] = [
      shuffledItems[swapIndex],
      shuffledItems[index],
    ];
  }

  return shuffledItems;
}

export function convertDaysToMs(days: number): number {
  return days * 24 * 60 * 60 * 1000;
}

/**
 * Converts input into a URL-friendly slug.
 * Lowercases, trims, replaces non-alphanumerics with dashes, and collapses repeats.
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

type Locale = SupportedLocale;

function getLocaleFromCookie(): Locale | null {
  return normalizeLocale(readBrowserLocaleCookie());
}

/**
 * Gets the user's locale with the following priority:
 * 0. Activated Lingui locale (when available)
 * 1. URL query parameter `lang` (for shareable links)
 * 2. Cookie value
 * 3. localStorage value
 * 4. Default to 'ro'
 */
export function getUserLocale(): Locale {
  const activeLocale = normalizeLocale(i18n.locale);
  if (activeLocale) return activeLocale;

  // Check URL query parameter first
  if (typeof window !== 'undefined') {
    const urlParams = new URLSearchParams(window.location.search);
    const langParam = normalizeLocale(urlParams.get('lang'));
    if (langParam) return langParam;

    const cookieLocale = getLocaleFromCookie();
    if (cookieLocale) return cookieLocale;
  }

  // Fall back to localStorage
  return normalizeLocale(readBrowserStoredLocale()) || DEFAULT_LOCALE;
}

export function setUserLocale(locale: Locale): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LOCALE_COOKIE_NAME, locale);
    setPreferenceCookie(LOCALE_COOKIE_NAME, locale);
  }
}

type NormalizationUnitCurrency = 'RON' | 'EUR' | 'USD'

type NormalizationUnitInput =
  | {
      normalization?: 'total' | 'per_capita' | 'percent_gdp' | 'total_euro' | 'per_capita_euro'
      currency?: NormalizationUnitCurrency
      show_period_growth?: boolean
      /** The values ARE inflation-adjusted: the applied setting, never the requested one. */
      inflation_adjusted?: boolean
      /** The API's CPI base year (`EntityDetailsData.cpiBaseYear`): „RON (real 2025)"; without it „RON (real)". */
      real_base_year?: number | null
    }
  | undefined

export function getNormalizationUnit(
  normalization: 'total' | 'per_capita' | 'percent_gdp' | 'total_euro' | 'per_capita_euro' | undefined,
  currency?: NormalizationUnitCurrency,
  showPeriodGrowth?: boolean,
): string
export function getNormalizationUnit(options: NormalizationUnitInput): string
export function getNormalizationUnit(
  normalizationOrOptions:
    | 'total'
    | 'per_capita'
    | 'percent_gdp'
    | 'total_euro'
    | 'per_capita_euro'
    | NormalizationUnitInput,
  currencyArg?: NormalizationUnitCurrency,
  showPeriodGrowthArg?: boolean,
): string {
  const normalization =
    typeof normalizationOrOptions === 'string'
      ? normalizationOrOptions
      : normalizationOrOptions?.normalization
  const currency =
    typeof normalizationOrOptions === 'string'
      ? currencyArg
      : normalizationOrOptions?.currency
  const showPeriodGrowth =
    typeof normalizationOrOptions === 'string'
      ? showPeriodGrowthArg
      : normalizationOrOptions?.show_period_growth

  if (showPeriodGrowth) return '%'
  if (normalization === 'percent_gdp') return i18n._(normalizationMessages.percentOfGdp)

  const effectiveCurrency: NormalizationUnitCurrency =
    normalization === 'total_euro' || normalization === 'per_capita_euro'
      ? 'EUR'
      : (currency ?? 'RON')

  const isPerCapita = normalization === 'per_capita' || normalization === 'per_capita_euro'
  const unit = isPerCapita ? `${effectiveCurrency}${i18n._(normalizationMessages.perCapita)}` : effectiveCurrency
  if (typeof normalizationOrOptions === 'string' || !normalizationOrOptions?.inflation_adjusted) return unit
  const year = normalizationOrOptions.real_base_year
  return `${unit} ${year == null ? i18n._(normalizationMessages.real) : i18n._(t`(real ${year})`)}`
}

type ValueNotation = 'standard' | 'compact'

export function formatValueWithUnit(value: number, unit: string, notation: ValueNotation = 'compact'): string {
  if (value == null || Number.isNaN(value)) return 'N/A'

  if (unit === '%') {
    return `${formatNumber(value, notation)}%`
  }

  // A money unit starts with its currency, then any per-capita or real suffix: „RON/locuitor (real 2025)".
  const currency = (['RON', 'EUR', 'USD'] as const).find((code) => unit === code || unit.startsWith(`${code}/`) || unit.startsWith(`${code} `))
  if (currency) {
    return `${formatCurrency(value, notation, currency)}${unit.slice(currency.length)}`
  }

  if (unit.includes('%')) {
    return `${formatNumber(value, notation)}${unit}`.trim()
  }

  return `${formatNumber(value, notation)} ${unit}`.trim()
}

export function formatNormalizedValue(value: number, options: NormalizationUnitInput, notation: ValueNotation = 'compact'): string {
  return formatValueWithUnit(value, getNormalizationUnit(options), notation)
}

/**
 * Returns a Tailwind color class based on the sign of a numeric value.
 * Negative → red, Positive → green, Zero/undefined → muted.
 */
export function getSignClass(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return 'text-muted-foreground';
  if (value < 0) return 'text-red-600';
  if (value > 0) return 'text-green-600';
  return 'text-muted-foreground';
}

/**
 * Extracts a prefix of a budget code at a given segment depth.
 * Codes like "01.02.03" are split by dots, then rejoined with the specified number of segments.
 *
 * @param code - The full budget code (e.g., "01.02.03")
 * @param segmentCount - Number of segments to include (e.g., 1 returns "01", 2 returns "01.02", 3 returns "01.02.03")
 */
export function getCodeAtDepth(code: string, segmentCount: number): string {
  const parts = code.replace(/[^0-9.]/g, '').split('.').filter(Boolean)
  return parts.slice(0, segmentCount).join('.')
}
