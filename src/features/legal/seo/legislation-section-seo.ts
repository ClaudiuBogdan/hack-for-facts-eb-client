import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, type SeoLocale } from '@/lib/page-head'
import { DEFAULT_QUESTION, searchOfQuestion } from '../lib/analytics-question'

export type LegislationSection = 'hub' | 'search' | 'changes' | 'analytics'

const PAGES: Readonly<Record<LegislationSection, { readonly path: string; readonly title: MessageDescriptor; readonly description: MessageDescriptor }>> = {
  hub: {
    path: '/legislation',
    title: msg`Legislația României`,
    description: msg`Legi, ordonanțe și hotărâri din Portalul Legislativ: textul lor, cine le emite și cum se schimbă.`,
  },
  search: {
    path: '/legislation/search',
    title: msg`Caută în legislație`,
    description: msg`Găsește un act normativ după număr (Legea 98/2016), după nume (Codul civil) sau după cuvinte din textul lui, cu statutul lui actual.`,
  },
  changes: {
    path: '/legislation/changes',
    title: msg`Modificări legislative`,
    description: msg`Fluxul modificărilor legislative: ce act s-a schimbat, prin ce act, felul schimbării și data intrării în vigoare — inclusiv modificările anunțate pentru viitor și cele fără dată înregistrată.`,
  },
  analytics: {
    path: '/legislation/analytics',
    title: msg`Analiza legislației`,
    description: msg`Legile României numărate: ce fac actele, cine le emite, cum se schimbă și cum se leagă între ele.`,
  },
}

/**
 * The keys each page reads from its address: the hub's ranking (`legislation-hub.tsx`), the search's and the changes'
 * schemas (`legal-search.ts`), and every key of the analytics question (`readQuestion`, listed by `searchOfQuestion`
 * from the default question).
 */
const OWN_KEYS: Readonly<Record<LegislationSection, readonly string[]>> = {
  hub: ['clasament'],
  search: ['q', 'historical', 'stare', 'tip', 'an', 'domeniu', 'categorie', 'sanctiuni'],
  changes: ['fila', 'fel', 'de', 'pana', 'view', 'since', 'until', 'kind', 'source'],
  analytics: Object.keys(searchOfQuestion(DEFAULT_QUESTION)),
}

/**
 * A view of the page rather than the page (D1): any of the page's own keys present — the hub's ranking, a search
 * term or filter, a changes window or tab, an analytics question, even one written out at its defaults. Only the
 * page's own keys count: never `lang`, `utm_*` or the root's.
 */
export function isLegislationSectionVariant(section: LegislationSection, search: Readonly<Record<string, unknown>>): boolean {
  return OWN_KEYS[section].some((key) => search[key] !== undefined)
}

/**
 * A legislation section page's head (legislation-plan.md §4.3): its own title and description in the request's
 * language, one canonical with hreflang, and its own social tags (the root's are generic and English). The site's
 * share image stays.
 */
export function buildLegislationSectionHead({ section, locale, search, siteUrl = getSiteUrl() }: {
  readonly section: LegislationSection
  readonly locale: SeoLocale
  readonly search: Readonly<Record<string, unknown>>
  readonly siteUrl?: string
}) {
  const page = PAGES[section]
  const translator = translatorFor(locale, page.path)
  return buildRouteHead({
    siteUrl,
    path: page.path,
    locale,
    title: `${translator._(page.title)} — Transparenta.eu`,
    description: translator._(page.description),
    indexable: !isLegislationSectionVariant(section, search),
  })
}
