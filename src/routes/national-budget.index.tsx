import { SHARE_IMAGE_VERSIONS, shareImageLang } from '@/lib/share-image-version'
import { createFileRoute } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { createNoStoreHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'

/** The years whose bulletins print the totals without their lines: the picture shows the total then, and not where 100 lei go. */
const TOTAL_ONLY_YEARS: ReadonlySet<number> = new Set([2008, 2011, 2013])

export type NationalBudgetHomeSearch = { readonly an?: number }

/**
 * The page's one key, the year (`an=2024`): a whole number in a plausible
 * range, as the router parsed it or as text. Anything else is dropped and the
 * page opens on its default year; the rest of an address (`lang`) is the
 * site's.
 */
export function validateNationalBudgetHomeSearch(search: Record<string, unknown>): NationalBudgetHomeSearch {
  const an = typeof search.an === 'number' || typeof search.an === 'string' ? Number(search.an) : Number.NaN
  return Number.isInteger(an) && an >= 2000 && an <= 2100 ? { an } : {}
}

/**
 * `/national-budget`: the national budget at one person's scale — where the
 * money comes from and what it goes on, the budgets it passes through, what
 * the state budget pays and through whom, the cash deficit year by year
 * and how the year in progress goes; one year at a time. Its questions open `/national-budget/analytics`.
 * Rendered on the server: the bands' suspense reads run there and reach the
 * browser through the router's query integration.
 *
 * No response is cached, by a CDN or by the browser: a render whose read
 * failed carries the band's error, and the API's snapshots move when a
 * bulletin or a law lands.
 */
export const Route = createFileRoute('/national-budget/')({
  ssr: true,
  validateSearch: validateNationalBudgetHomeSearch,
  // The layout's cache headers merge key by key: a CDN directive of its own would outlive this one. Private: the
  // render reads the reader's cookies (language, currency, theme), so no shared cache may keep it (CACHE-001).
  headers: () => ({ ...createNoStoreHeaders(), 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' }),
  // In the request's own language. The bare page is indexed; a chosen year is a view of it.
  head: ({ match }) => {
    const translator = translatorFor(match.context.locale, match.pathname)
    const an = (match.search as NationalBudgetHomeSearch).an
    const bare = an === undefined
    const title = translator._(msg`Bugetul național: de unde vin banii publici și pe ce se duc — Transparenta.eu`)
    const description = translator._(
      msg`De unde vin banii publici ai României, pe ce se duc și cât din cheltuieli revine fiecărui locuitor. Vezi și deficitul din 2006 încoace și anul în curs.`,
    )
    const siteUrl = match.context.siteUrl ?? getSiteUrl()
    // The share card for the year shown (server-made, `/national-budget/share-image.png`): in English only when the
    // page's URL says so, never by the request's language (owner, 3 Dec 2026).
    const lang = shareImageLang(match.search)
    const image = `${siteUrl}/national-budget/share-image.png?${an === undefined ? '' : `an=${an}&`}${lang ? `lang=${lang}&` : ''}iv=${SHARE_IMAGE_VERSIONS['national-budget']}`
    const imageAlt =
      an !== undefined && TOTAL_ONLY_YEARS.has(an)
        ? translator._(msg`Bugetul național: cheltuielile din toate bugetele publice în ${an}`)
        : translator._(msg`Bugetul național: pe ce se duc 100 de lei cheltuiți din toate bugetele publice`)
    return buildRouteHead({
      siteUrl,
      path: '/national-budget',
      locale: match.context.locale,
      title,
      description,
      indexable: bare,
      image: { url: image, alt: imageAlt, width: 1200, height: 630 },
    })
  },
})
