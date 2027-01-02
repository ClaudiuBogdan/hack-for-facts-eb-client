import { i18n, setupI18n, type I18n, type Messages } from "@lingui/core";
import { FULL_CATALOGUE_STORED, SPLIT_SCOPES } from './catalog-scopes'
import { readCookieValue } from "@/lib/user-preferences";

export const DEFAULT_LOCALE = "ro" as const;
export const LOCALE_COOKIE_NAME = "user-locale";
export type SupportedLocale = "ro" | "en";

type CatalogGroup = 'messages' | 'admin' | 'pnrr' | 'proposal'
type CatalogName = CatalogGroup | (typeof SPLIT_SCOPES)[number]['scope'][number]
type CatalogLoader = () => Promise<unknown>;
type CatalogEntry = unknown | CatalogLoader;
type ActivationOptions = {
  readonly pathname?: string;
};

const DEFAULT_CATALOG = 'messages'
const ADMIN_CATALOG = 'admin'
const PNRR_CATALOG = 'pnrr'
const loadedCatalogs = new Map<string, Messages>();
const loadingCatalogs = new Map<string, Promise<Messages>>();
let activeBrowserScopes: (readonly CatalogName[])[] = []
let activation = 0
let pendingActivations = 0

// The client's loaders: one chunk per language and catalog, fetched when a page
// needs it. Eager globs here would compile into static imports, so both
// languages' catalogs would load on every page, whatever this module picks at
// runtime (2026-10-27 audit, PERF-004). The server compiles them in instead:
// see `registerServerCatalogs`.
const localeCatalogs: Record<CatalogGroup | 'parts', Record<string, CatalogEntry>> = {
  parts: import.meta.glob('../locales/*/parts/catalog-*.js'),
  messages: import.meta.glob("../locales/*/messages.po") as Record<string, CatalogLoader>,
  admin: import.meta.glob("../locales/*/admin.po") as Record<string, CatalogLoader>,
  proposal: import.meta.glob("../locales/*/proposal.po"),
  pnrr: import.meta.glob("../locales/*/pnrr.po") as Record<string, CatalogLoader>,
};

const DEFAULT_SCOPE = [DEFAULT_CATALOG] as const
const ADMIN_SCOPE = [DEFAULT_CATALOG, ADMIN_CATALOG] as const
const PROPOSAL_SCOPE = ['core', 'proposal'] as const
const PNRR_SCOPE = [DEFAULT_CATALOG, PNRR_CATALOG] as const

/**
 * The server's catalogs, every language compiled in, from
 * `i18n-server-catalogs.ts`, which only the server entry imports. They replace
 * the lazy loaders, and the default language is loaded and active before the
 * first request.
 */
export function registerServerCatalogs(
  catalogs: Readonly<Record<'messages' | 'admin' | 'pnrr', Record<string, unknown>>> & {
    readonly parts?: Record<string, unknown>
    readonly proposal?: Record<string, unknown>
  },
): void {
  localeCatalogs.proposal = catalogs.proposal ?? {}
  localeCatalogs.parts = catalogs.parts ?? {}
  localeCatalogs.messages = catalogs.messages;
  localeCatalogs.admin = catalogs.admin;
  localeCatalogs.pnrr = catalogs.pnrr;
  const defaultEntry =
    localeCatalogs.messages[`../locales/${DEFAULT_LOCALE}/messages.po`];
  if (defaultEntry && typeof defaultEntry !== "function") {
    loadedCatalogs.set(
      getCatalogCacheKey(DEFAULT_LOCALE, DEFAULT_CATALOG),
      extractMessages(defaultEntry),
    );
    // Active too: each request's Lingui state starts from this one, so a page
    // that renders before the root's `beforeLoad` activates its language (an
    // error there) still translates. Replaced, not merged (`load`): a dev
    // server that reloads its entry runs this again over the frozen catalog.
    i18n.loadAndActivate({
      locale: DEFAULT_LOCALE,
      messages: serverMessagesFor(DEFAULT_LOCALE, DEFAULT_SCOPE),
    });
  }
}

function extractMessages(module: unknown): Messages {
  if (!module || typeof module !== "object") return {};
  const record = module as { messages?: unknown; default?: unknown };
  if (record.messages && typeof record.messages === "object") {
    return record.messages as Messages;
  }
  const def = record.default;
  if (def && typeof def === "object") {
    const defRecord = def as { messages?: unknown };
    if (defRecord.messages && typeof defRecord.messages === "object") {
      return defRecord.messages as Messages;
    }
    return def as Messages;
  }
  return {};
}

function isCatalogLoader(entry: CatalogEntry): entry is CatalogLoader {
  return typeof entry === "function";
}

function getCatalogCacheKey(locale: string, catalogName: CatalogName): string {
  return `${locale}:${catalogName}`;
}

function getCatalogLoader(
  locale: string,
  catalogName: CatalogName,
): (() => Promise<unknown>) | undefined {
  const entry = catalogName === DEFAULT_CATALOG || catalogName === ADMIN_CATALOG || catalogName === PNRR_CATALOG || catalogName === 'proposal'
    ? localeCatalogs[catalogName][`../locales/${locale}/${catalogName}.po`]
    : localeCatalogs.parts[`../locales/${locale}/parts/catalog-${catalogName}.js`]
  if (!entry) return undefined;
  if (isCatalogLoader(entry)) {
    return entry;
  }
  return async () => entry;
}

function buildMergedMessages(
  locale: string,
  catalogNames: readonly CatalogName[],
): Messages {
  return catalogNames.reduce<Messages>((allMessages, catalogName) => {
    const catalogMessages = loadedCatalogs.get(
      getCatalogCacheKey(locale, catalogName),
    );
    if (!catalogMessages) return allMessages;
    return {
      ...allMessages,
      ...catalogMessages,
    };
  }, {});
}

/** The server's merged catalogs, per language and catalog set: built once, read by every request. */
const serverMergedMessages = new Map<string, Messages>();

/**
 * `buildMergedMessages` for the server, where every request activates its
 * language anew: copying the main catalog's ~11,000 messages took 4 ms a
 * request, 8 ms with a second catalog. Frozen, since requests share them: a
 * stray `i18n.load` in a request would merge into them and fails instead.
 * A set with a catalog not loaded yet is built afresh, not kept.
 */
function serverMessagesFor(
  locale: string,
  catalogNames: readonly CatalogName[],
): Messages {
  const key = `${locale}|${catalogNames.join(",")}`;
  const cached = serverMergedMessages.get(key);
  if (cached) return cached;
  const messages = buildMergedMessages(locale, catalogNames);
  const complete = catalogNames.every((catalogName) =>
    loadedCatalogs.has(getCatalogCacheKey(locale, catalogName)),
  );
  if (!complete) return messages;
  Object.freeze(messages);
  serverMergedMessages.set(key, messages);
  return messages;
}

/** The catalogues a page at `pathname` activates, on the server and in the browser. */
export function getCatalogNamesForPathname(pathname?: string): readonly CatalogName[] {
  // The router matches a path in any letter case.
  const path = pathname?.toLowerCase() ?? ''
  for (const { pattern, scope } of SPLIT_SCOPES) if (pattern.test(path)) return scope
  if (/^\/national-budget\/2027\/proiect\/?$/u.test(path)) return PROPOSAL_SCOPE
  if (path.startsWith('/admin')) return ADMIN_SCOPE
  if (path === '/pnrr' || path.startsWith('/pnrr/')) return PNRR_SCOPE
  return DEFAULT_SCOPE
}

// The full catalogue includes every section message, including the ones read by route heads. A page whose section
// is not on screen yet takes the full one when it is loaded, or stored in the browser: that needs no download.
// The server always uses the request's exact set, even when another request loaded the full file.
function catalogsFor({ locale, pathname }: { readonly locale: string; readonly pathname?: string }) {
  const names = getCatalogNamesForPathname(pathname)
  // The proposal is an independent catalogue. Even a cached main catalogue lacks its terms.
  if (import.meta.env.SSR || names[0] !== 'core' || names === PROPOSAL_SCOPE || activeBrowserScopes.includes(names)) return names
  const loaded = (name: CatalogName) => loadedCatalogs.has(getCatalogCacheKey(locale, name))
  const stored = Reflect.get(globalThis, FULL_CATALOGUE_STORED) === locale
  return loaded(DEFAULT_CATALOG) || (stored && !names.every(loaded)) ? DEFAULT_SCOPE : names
}

export function onlySplitCatalogsActive(): boolean {
  return activeBrowserScopes[0]?.[0] === 'core'
}

/** The catalogues of the page at `pathname` are already active, so its code can run without losing translations. */
export function catalogsActiveFor(pathname: string): boolean {
  return activeBrowserScopes.includes(catalogsFor({ locale: i18n.locale, pathname }))
}

/** A browser activation is still downloading its catalogues. */
export function catalogActivationPending(): boolean {
  return pendingActivations > 0
}

export function catalogOverride(pathname?: string) {
  const names = getCatalogNamesForPathname(pathname)
  return names === PNRR_SCOPE || names === ADMIN_SCOPE ? names[1] : undefined
}

async function ensureCatalogLoaded(
  locale: string,
  catalogName: CatalogName,
): Promise<void> {
  const cacheKey = getCatalogCacheKey(locale, catalogName);
  if (loadedCatalogs.has(cacheKey)) return;

  const existingLoad = loadingCatalogs.get(cacheKey);
  if (existingLoad) {
    await existingLoad;
    return;
  }

  const loader = getCatalogLoader(locale, catalogName);
  if (!loader) {
    if (catalogName === ADMIN_CATALOG || catalogName === PNRR_CATALOG) {
      loadedCatalogs.set(cacheKey, {});
      return;
    }
    throw new Error(
      `Missing i18n catalog "${catalogName}" for locale "${locale}"`,
    );
  }

  const loadPromise = (async () => {
    const module = await loader();
    // A chunk error that the app's handler took over (it reloads the page, and
    // cancels the error) resolves the import to nothing: kept, it would be an
    // empty catalog for the rest of the visit (REV-03).
    if (!module || typeof module !== "object") {
      throw new Error(
        `The i18n catalog "${catalogName}" for "${locale}" did not load`,
      );
    }
    const messages = extractMessages(module);
    if (Object.keys(messages).length === 0) throw new Error(`Empty i18n catalog "${catalogName}" for "${locale}"`)
    loadedCatalogs.set(cacheKey, messages);
    return messages;
  })();

  loadingCatalogs.set(cacheKey, loadPromise);
  try {
    await loadPromise;
  } finally {
    loadingCatalogs.delete(cacheKey);
  }
}

export function normalizeLocale(
  value: string | null | undefined,
): SupportedLocale | null {
  if (value === "ro" || value === "en") {
    return value;
  }
  return null;
}

/**
 * The language of an address, from the address alone (owner, 3 Dec 2026): the `/en/` or `/ro/` prefix of a learning
 * page (its course reads the language from its path), else one `lang=en`, else Romanian. A repeated `lang` names no
 * language: the router hands the server an array and the browser's raw query would give its first value. A cookie,
 * storage or the browser's language never decide it, so a shared link shows every reader, and every crawler, the
 * same page.
 */
export function resolveLocale(options: {
  pathname: string;
  searchStr?: string;
}): SupportedLocale {
  const pathLocale = normalizeLocale(options.pathname.split("/")[1]);
  if (pathLocale) return pathLocale;

  const values = new URLSearchParams(options.searchStr ?? "").getAll("lang");
  const searchLocale = values.length === 1 ? normalizeLocale(values[0]) : null;
  if (searchLocale) return searchLocale;

  return DEFAULT_LOCALE;
}

/** The locale cookie as the browser holds it; null on the server. */
export function readBrowserLocaleCookie(): string | null {
  return readCookieValue(LOCALE_COOKIE_NAME);
}

/** The locale this browser stored; null on the server or without storage. */
export function readBrowserStoredLocale(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LOCALE_COOKIE_NAME);
  } catch {
    return null;
  }
}

/** The language a load of this address activates in the browser: the root route's own resolution, the address alone. */
export function browserLocaleFor(location: {
  readonly pathname: string;
  readonly searchStr?: string;
}): SupportedLocale {
  return resolveLocale({ pathname: location.pathname, searchStr: location.searchStr });
}

/**
 * Whether a page read on intent may add its texts to those of the page on screen: the same language, no wording of its
 * own on either (`catalogOverride`), and no navigation still loading its section, which an activation would supersede.
 */
export function addsTextsOnIntent(locale: string, pathname: string): boolean {
  if (import.meta.env.SSR || i18n.locale !== locale || catalogActivationPending()) return false
  return catalogOverride(pathname) === catalogOverride(window.location.pathname)
}

// Intent may download another scope, but it must never change the page being read.
export async function preloadCatalogs({ locale, pathname }: { readonly locale: string; readonly pathname?: string }): Promise<void> {
  await Promise.all(catalogsFor({ locale, pathname }).map((name) => ensureCatalogLoaded(locale, name)))
}

export async function dynamicActivate(locale: string, options?: ActivationOptions): Promise<void> {
  const catalogNames = catalogsFor({ locale, pathname: options?.pathname })
  if (import.meta.env.SSR) {
    await preloadCatalogs({ locale, pathname: options?.pathname })
    i18n.loadAndActivate({ locale, messages: serverMessagesFor(locale, catalogNames) })
    return
  }

  // A call that changes nothing (an intent preload's root beforeLoad looks the same) must not
  // supersede a navigation still loading its catalogues.
  if (i18n.locale === locale && activeBrowserScopes.includes(catalogNames)) return
  const current = ++activation
  pendingActivations++
  try {
    await preloadCatalogs({ locale, pathname: options?.pathname })
  } finally {
    pendingActivations--
  }
  if (current !== activation) return
  const messages = buildMergedMessages(locale, catalogNames)
  // The proposal can extend the full catalogue too. Its contextual terms never replace existing messages
  // (parts.test.ts). Keep the previous page's texts until the router has finished switching screens.
  const addingProposal = catalogNames === PROPOSAL_SCOPE && activeBrowserScopes.includes(DEFAULT_SCOPE)
  if (i18n.locale === locale && (onlySplitCatalogsActive() || addingProposal) && !catalogOverride(options?.pathname)) {
    // Another section, or the full catalogue, only adds to the texts on screen. Add them without Lingui's change
    // event: it renders the whole page again, and React drops the server's HTML wherever code is still loading.
    Object.assign(i18n.messages, messages)
    activeBrowserScopes = catalogNames === DEFAULT_SCOPE ? [DEFAULT_SCOPE] : [...activeBrowserScopes, catalogNames]
    return
  }
  activeBrowserScopes = [catalogNames]
  i18n.loadAndActivate({ locale, messages })
}

/**
 * A translator pinned to one locale, whatever the shared instance holds by
 * then: for a route's `head`, which gets the request's own locale from the
 * root's context (`match.context.locale`). The server now scopes `i18n` to
 * each request (`i18n-request-scope.ts`), so this is a second guard there; in
 * the browser a head can run while another language loads. Built from the
 * catalogs already loaded for that locale (the root loaded them for this
 * request); a message missing from them resolves to its source text.
 */
export function translatorFor(locale: string, pathname: string): I18n {
  const translator = setupI18n()
  const catalogNames = catalogsFor({ locale, pathname })
  translator.load(
    locale,
    import.meta.env.SSR ? serverMessagesFor(locale, catalogNames) : buildMergedMessages(locale, catalogNames),
  )
  translator.activate(locale)
  return translator
}

/**
 * `translatorFor`, once the locale's catalogs are loaded: for a server reader
 * with no page render behind it (a share image), where no root loaded them.
 * At start the server holds only the default language's catalog.
 */
export async function loadedTranslatorFor(locale: string, pathname: string): Promise<I18n> {
  await preloadCatalogs({ locale, pathname })
  return translatorFor(locale, pathname)
}
