import { msg } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'
import { translatorFor } from '@/lib/i18n'
import { mdText } from '@/lib/markdown-text'
import type { SeoLocale } from '@/lib/page-head'
import { buildEntityDetailsPath } from '@/lib/entity-navigation'
import { stringifyAppSearch } from '@/lib/router-search-codec'
import { HERO_SUBTITLE } from '../lib/landing-copy'
import { visibleGroups } from '../lib/landing-groups'
import { NATIONAL_FACTS, formatValue, type NationalFactLink } from '../lib/national-facts'
import { START_HERE_INSTITUTIONS, describeInstitution } from '../lib/start-here-institutions'

/**
 * The landing page in markdown: `/index.md`, or `/` asked with `Accept: text/markdown`.
 *
 * Owner, 2 Dec 2026, by the question tool: "Landing .md + llms.txt".
 *
 * The landing has no loader. Everything here is read from the modules the page itself renders, so the two cannot
 * drift:
 * - the head's title and description;
 * - the hero line (`landing-copy.ts`);
 * - the national figures, with their sources (`national-facts.ts`);
 * - the start-here institutions (`start-here-institutions.ts`);
 * - every offered section, with its gate applied (`landing-groups.ts`).
 *
 * Left out:
 * - the team band, which names people;
 * - the budget map, which the browser fetches;
 * - the search.
 *
 * Every heading is a string the page already translates.
 */

export type LandingMarkdownInput = {
  readonly head: { readonly title?: string; readonly description?: string; readonly canonical?: string }
  readonly locale: SeoLocale
  readonly siteUrl: string
  /** The request's re-encoded query (`?lang=en`), or empty. */
  readonly search: string
  readonly now?: Date
}

// The page's own strings (the facts band, the start-here panel, the sections menu): the same message ids, so the same
// translations.
const FIGURES = msg`România în cifre`
const INSTITUTIONS = msg`Instituții`
const ALL_INSTITUTIONS = msg`Toate instituțiile`
const ALL_SECTIONS = msg`Toate secțiunile`
const SECTIONS_LEAD = msg`Legături către fiecare secțiune a platformei.`

/** A page address on this site, in the request's language: `?lang=en` joins the page's own query. */
function pageUrl(siteUrl: string, path: string, locale: SeoLocale, search: Record<string, unknown> = {}): string {
  const query = stringifyAppSearch(locale === 'en' ? { ...search, lang: 'en' } : search)
  return `${siteUrl.replace(/\/+$/u, '')}${path}${query}`
}

function factUrl(siteUrl: string, link: NationalFactLink, locale: SeoLocale): string {
  if ('release' in link) return link.release
  return 'dataset' in link ? pageUrl(siteUrl, `/ins/seturi/${encodeURIComponent(link.dataset)}`, locale) : pageUrl(siteUrl, '/national-budget/analytics', locale, link.budget)
}

export function renderLandingMarkdown({ head, locale, siteUrl, search, now = new Date() }: LandingMarkdownInput): string {
  const i18n = translatorFor(locale, '/')
  const t = (descriptor: MessageDescriptor) => i18n._(descriptor)
  const site = siteUrl.replace(/\/+$/u, '')
  const title = head.title ?? 'Transparenta.eu'

  const lines = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `description: ${JSON.stringify(head.description ?? '')}`,
    `url: ${JSON.stringify(`${site}/${search}`)}`,
    ...(head.canonical ? [`canonical: ${JSON.stringify(head.canonical)}`] : []),
    `language: ${locale}`,
    `retrieved: ${now.toISOString()}`,
    '---',
    '',
    `# ${mdText(title)}`,
    '',
    t(HERO_SUBTITLE),
    '',
    ...(head.description ? [head.description, ''] : []),
  ]

  // As the band shows them: the figure, its unit, and the source and period beside it.
  lines.push(`## ${t(FIGURES)}`, '')
  for (const fact of NATIONAL_FACTS) {
    lines.push(`- [${t(fact.label)}](${factUrl(site, fact.link, locale)}): ${formatValue(fact.value, fact.digits, locale)} ${t(fact.unit)} · ${t(fact.source)}`)
  }
  lines.push('')

  lines.push(`## ${t(INSTITUTIONS)}`, '')
  for (const institution of START_HERE_INSTITUTIONS) {
    lines.push(`- [${mdText(institution.name)}](${pageUrl(site, buildEntityDetailsPath(institution.cui), locale)}): ${describeInstitution(institution, t)}`)
  }
  lines.push('', `[${t(ALL_INSTITUTIONS)}](${pageUrl(site, '/public-institutions', locale)})`, '')

  lines.push(`## ${t(ALL_SECTIONS)}`, '', t(SECTIONS_LEAD), '')
  for (const group of visibleGroups()) {
    lines.push(`### ${t(group.title)}`, '')
    for (const entry of group.entries) lines.push(`- [${t(entry.title)}](${pageUrl(site, String(entry.to), locale)}): ${t(entry.blurb)}`)
    lines.push('')
  }

  lines.push('---', '', ['llms.txt', 'sitemap.xml', 'api-guide.md'].map((file) => `[${file}](${site}/${file})`).join(' · '), '')
  return lines.join('\n')
}
