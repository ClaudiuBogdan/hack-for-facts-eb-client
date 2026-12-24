import { serializeForInlineScript } from '@/lib/inline-script-json'

export type SeoLocale = 'ro' | 'en'

/**
 * The head of a page no search index should keep, whose links are still followed: a reader's own tool (the chart and
 * map editors, the datasets), a filtered view. It names no canonical (GSC-001).
 */
export const NOINDEX_FOLLOW_HEAD = { meta: [{ name: 'robots', content: 'noindex,follow' }] }

/** Where a search engine cuts a description. */
export const DESCRIPTION_MAX_LENGTH = 160

/**
 * The page's address in one language: Romanian is the bare path, English the
 * same path with `?lang=en`, the pattern the NGO, companies-hub and
 * public-enterprise heads already use. Never any other search parameter, but
 * the one a page's own address carries: a list tab (`/parlament?tab=voturi`)
 * takes `&lang=en` after it.
 */
export function localizedPageUrl({ siteUrl, path, locale }: { readonly siteUrl: string; readonly path: string; readonly locale: SeoLocale }): string {
  const url = `${siteUrl.replace(/\/+$/u, '')}${path}`
  if (locale !== 'en') return url
  return `${url}${url.includes('?') ? '&' : '?'}lang=en`
}

/** A description cut at a word boundary, with an ellipsis, when it runs past what a search engine shows. */
export function clampDescription(text: string, maxLength: number = DESCRIPTION_MAX_LENGTH): string {
  // Only ordinary whitespace collapses or breaks: a no-break space (Intl puts one in "6,66 mil. RON") keeps a figure whole.
  const clean = text.replace(/[ \t\r\n]+/gu, ' ').trim()
  if (clean.length <= maxLength) return clean
  const cut = clean.slice(0, maxLength - 1).replace(/ [^ ]*$/u, '').replace(/[ ,;:.–—-]+$/u, '')
  return `${cut}…`
}

/**
 * A record's description, its title inside a sentence: where the whole one (`say`) is too long, the shorter one with the
 * title cut, so what is said of the title (who bought it) always stands.
 */
export function describeTitled(title: string, say: (title: string) => string, sayShort: (title: string) => string): string {
  const whole = say(title)
  if (whole.length <= DESCRIPTION_MAX_LENGTH) return whole
  return sayShort(clampDescription(title, Math.max(DESCRIPTION_MAX_LENGTH - sayShort('').length, 20)))
}

export type RouteHeadImage = {
  readonly url: string
  readonly alt: string
  readonly width?: number
  readonly height?: number
}

export type RouteHeadInput = {
  /** The site's origin, e.g. `https://transparenta.eu`. */
  readonly siteUrl: string
  /** The page's path without a query, e.g. `/entities/4267117`. */
  readonly path: string
  /** The language this response is rendered in. */
  readonly locale: SeoLocale
  readonly title: string
  readonly description: string
  /**
   * False for a page search engines should not keep: a view-state variant
   * (`?year=2023`), a page kept out of the index by policy, a placeholder.
   * Such a page gets `noindex,follow` and names no canonical, `og:url` or
   * language alternates, so it never claims another URL's place.
   */
  readonly indexable: boolean
  /** The page exists in both languages under `?lang=en` (default true). */
  readonly languageAlternates?: boolean
  /**
   * The page's path in each language, where the language is in the path (`/ro/learning/…`, `/en/learning/…`) rather
   * than `?lang=en`: the canonical is this language's path, the alternates both (GSC-001 A2).
   */
  readonly languagePaths?: { readonly ro: string; readonly en: string }
  readonly image?: RouteHeadImage
  /** JSON-LD objects, each written as its own `application/ld+json` script. */
  readonly jsonLd?: readonly object[]
  /** Where the page stands (`breadcrumbList`): the pages above it, and its own name. Written on an indexed page only. */
  readonly breadcrumb?: { readonly above: readonly BreadcrumbLevel[]; readonly name: string }
  /**
   * The page answers in markdown too (`src/server/agent/`): an indexed page
   * names its `.md` address as an alternate (llmstxt.org's convention).
   */
  readonly markdownAlternate?: boolean
  /**
   * Write the Open Graph and Twitter tags (default true). False leaves the
   * site's generic ones in place, so a link preview of the page carries
   * nothing of it: a page that must not spread its subject's name (a person's
   * business, `/companies/$cui` while PRIV-GC4D is open).
   */
  readonly social?: boolean
}

/** One level of a breadcrumb: a page's name, as the visible page writes it, and its path. */
export type BreadcrumbLevel = { readonly name: string; readonly path: string }

/**
 * Where a page stands, for a search result: the levels from the top down to the page itself. Only a page a search
 * engine may keep is a level, so a filtered list or a reader's own page is left out, though the visible page links it.
 */
export function breadcrumbList(levels: readonly { readonly name: string; readonly url: string }[]): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: levels.map(({ name, url }, index) => ({ '@type': 'ListItem', position: index + 1, name, item: url })),
  }
}

/** The markdown twin of a page's address: `/entities/1.md`, `/entities/1.md?lang=en`. */
export function markdownPageUrl({ siteUrl, path, locale }: { readonly siteUrl: string; readonly path: string; readonly locale: SeoLocale }): string {
  return localizedPageUrl({ siteUrl, path: `${path}.md`, locale })
}

/**
 * The full head for a public page: title, description, robots, canonical,
 * language alternates, Open Graph and Twitter tags, and JSON-LD. One builder,
 * so every domain answers crawlers, link unfurlers and agents the same way.
 *
 * - TanStack reads `head` only from the route file (`createFileRoute`), never
 *   from a `.lazy.tsx` one: there, the page is served as "Transparenta.eu".
 * - The canonical is the page's own address in the response's language
 *   (`localizedPageUrl`), with `hreflang` ro / en / x-default beside it.
 * - Every tag the root route sets generically (`og:title`, `og:image:alt`,
 *   `twitter:*`…) is set here too, so none of the site's defaults survives on
 *   a page that names itself.
 * - JSON-LD goes through `serializeForInlineScript`: source data can hold `</script>`.
 * - `siteUrl` must be the same on the server and in the browser, or the
 *   browser's head re-run adds a second canonical beside the server's: pass
 *   `match.context.siteUrl`, from the root's `beforeLoad` (or the request's
 *   origin in the page's own loader data), not `getSiteUrl()` alone, whose
 *   fallback differs between the two when `VITE_SITE_URL` is unset (CI, local).
 */
export function buildRouteHead(input: RouteHeadInput) {
  const { siteUrl, path, locale, title, indexable, image } = input
  const description = clampDescription(input.description)
  const origin = siteUrl.replace(/\/+$/u, '')
  const urlIn = (language: SeoLocale) =>
    input.languagePaths ? `${origin}${input.languagePaths[language]}` : localizedPageUrl({ siteUrl, path, locale: language })
  const canonical = urlIn(locale)
  const alternates = indexable && input.languageAlternates !== false

  const social = input.social !== false
  const meta: Array<Record<string, string>> = [{ title }, { name: 'description', content: description }, { name: 'robots', content: indexable ? 'index,follow' : 'noindex,follow' }]
  if (social) {
    meta.push(
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:locale', content: locale === 'en' ? 'en_US' : 'ro_RO' },
      ...(alternates ? [{ property: 'og:locale:alternate', content: locale === 'en' ? 'ro_RO' : 'en_US' }] : []),
      ...(indexable ? [{ property: 'og:url', content: canonical }] : []),
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
    )
  }
  if (social && image) {
    meta.push(
      { property: 'og:image', content: image.url },
      { property: 'og:image:alt', content: image.alt },
      ...(image.width ? [{ property: 'og:image:width', content: String(image.width) }] : []),
      ...(image.height ? [{ property: 'og:image:height', content: String(image.height) }] : []),
      { name: 'twitter:image', content: image.url },
      { name: 'twitter:image:alt', content: image.alt },
    )
  }

  const links: Array<Record<string, string>> = indexable ? [{ rel: 'canonical', href: canonical }] : []
  if (alternates) {
    const romanianUrl = urlIn('ro')
    links.push(
      { rel: 'alternate', hrefLang: 'ro', href: romanianUrl },
      { rel: 'alternate', hrefLang: 'en', href: urlIn('en') },
      { rel: 'alternate', hrefLang: 'x-default', href: romanianUrl },
    )
  }

  if (indexable && input.markdownAlternate) {
    links.push({ rel: 'alternate', type: 'text/markdown', href: markdownPageUrl({ siteUrl, path, locale }) })
  }

  const breadcrumb = indexable && input.breadcrumb
  const trail = breadcrumb && [
    // Where the language is in the path, a level's path carries it already.
    ...breadcrumb.above.map(({ name, path: above }) => ({ name, url: input.languagePaths ? `${origin}${above}` : localizedPageUrl({ siteUrl, path: above, locale }) })),
    { name: breadcrumb.name, url: canonical },
  ]
  const scripts = [...(input.jsonLd ?? []), ...(trail ? [breadcrumbList(trail)] : [])].map((value) => ({ type: 'application/ld+json', children: serializeForInlineScript(value) }))

  return { meta, links, scripts }
}

/**
 * An amount in a head's sentence, in the response's language: compact ("30,12 mld. RON", "€30.12B"), never cut.
 * Romanian's compact thousands are "K": "mii", as the site's own `formatCurrency` writes them.
 */
export function formatCompactAmount(value: number, currency: string, locale: SeoLocale): string {
  const formatted = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO', {
    style: 'currency',
    currency,
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value)
  return locale === 'ro' ? formatted.replace(/\sK(?=\s|$)/u, '\u00a0mii') : formatted
}
