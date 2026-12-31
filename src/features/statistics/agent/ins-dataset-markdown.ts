import { msg } from '@lingui/core/macro'
import { translatorFor } from '@/lib/i18n'
import { cell, mdText } from '@/lib/markdown-text'
import type { SeoLocale } from '@/lib/page-head'
import type { StatisticsDatasetDetailLoaderData } from '@/routes/ins/seturi/$cod'
import { parseStatisticsDatasetDetailSearch } from '@/schemas/statistics-search'
import { insShareView, type InsShareView } from '../lib/ins-share-view'
import { insTempoDatasetUrl } from '../lib/ins-tempo'
import { publishedTextPlain } from '../lib/published-text'

/**
 * `/ins/seturi/$cod` for agents, in markdown (owner, 6 Dec 2026: the content "as drafted"; D3: the page's own data).
 *
 * Written from the server's own reads (`tier0`, the resolved series) through the page's view of the address
 * (`insShareView`), so its figures are the page's tiles and its table the page's year window, every row. INS's texts
 * (definition, methodology, observations) are D2's heavy sections: on the page behind a toggle, here in full.
 */

export type InsDatasetMarkdownInput = {
  readonly loaderData: StatisticsDatasetDetailLoaderData
  readonly head: { readonly title?: string; readonly description?: string; readonly canonical?: string }
  readonly locale: SeoLocale
  readonly siteUrl: string
  /** This view's query, re-encoded by the caller (`?teritoriu=siruta%3A65342`), or empty: for links only. */
  readonly search: string
  /** The matched route's validated search: the selection the loader read (review finding 6). */
  readonly matchSearch: Readonly<Record<string, unknown>>
  /** The route's params, for the code when the read failed. */
  readonly params?: Readonly<Record<string, string>>
  readonly now?: Date
}

/**
 * A set the server read, or a read that failed: the latter answers a retry, uncached as its page is (review finding 7),
 * never the "no markdown version" 404 an agent would take as final.
 */
export function hasInsDatasetMarkdown(loaderData: StatisticsDatasetDetailLoaderData): boolean {
  return loaderData.failed || (loaderData.tier0?.dataset !== undefined && loaderData.tier0.dataset !== null)
}

const CADENCE = { ANNUAL: 'annual', QUARTERLY: 'quarterly', MONTHLY: 'monthly' } as const

export function renderInsDatasetMarkdown(input: InsDatasetMarkdownInput): string {
  const { loaderData, head, locale, siteUrl, search } = input
  const now = input.now ?? new Date()
  const dataset = loaderData.failed ? null : (loaderData.tier0?.dataset ?? null)
  const code = (dataset?.code ?? input.params?.cod ?? '').toUpperCase()
  const path = `/ins/seturi/${encodeURIComponent(code)}`
  const t = translatorFor(locale, path)
  // Every address is built from the code and the re-encoded query, never from the raw request.
  const htmlUrl = `${siteUrl}${path}${search}`
  const canonicalPage = `${siteUrl}${path}${locale === 'en' ? '?lang=en' : ''}`
  if (!dataset) {
    // The read failed: the page serves its retry, uncached; so does this.
    return ['---', `url: ${JSON.stringify(htmlUrl)}`, `canonical: ${JSON.stringify(canonicalPage)}`, `language: ${locale}`, `dataset: ${JSON.stringify(code)}`, `retrieved: ${now.toISOString()}`, '---', '', `# ${mdText(code)}`, '', t._(msg`Setul de date nu a putut fi citit acum. Încercați din nou peste câteva secunde.`), ''].join('\n')
  }
  // The selection the loader read, from the match: the re-encoded query is withheld whole when it holds a CNP.
  const pageSearch = parseStatisticsDatasetDetailSearch(input.matchSearch)
  const view = insShareView({ dataset, latest: loaderData.tier0!.latest, resolved: loaderData.series ?? null, search: pageSearch, locale })
  const cadence = view ? (CADENCE as Record<string, string>)[view.cadence] : undefined
  const updated = view?.updated ?? null

  const front = [
    '---',
    `title: ${JSON.stringify(head.title ?? code)}`,
    `description: ${JSON.stringify(head.description ?? '')}`,
    `url: ${JSON.stringify(htmlUrl)}`,
    // The set without a selection, as approved; a selection's head has none of its own (review finding 8).
    `canonical: ${JSON.stringify(head.canonical ?? canonicalPage)}`,
    `language: ${locale}`,
    `dataset: ${JSON.stringify(code)}`,
    // The place whose figures these are, never one the address only brings along; none where there are no figures.
    ...(view?.state.kind === 'series' && view.territory ? [`territory: ${JSON.stringify(view.territory)}`] : []),
    ...(cadence && view?.state.kind === 'series' ? [`periodicity: ${cadence}`] : []),
    ...(view?.unitName ? [`unit: ${JSON.stringify(view.unitName)}`] : []),
    'source: "INS Tempo"',
    ...(updated ? [`source_updated: ${updated}`] : []),
    `retrieved: ${now.toISOString()}`,
    '---',
    '',
  ]

  const name = view?.officialName ?? code
  const context = (locale === 'en' ? dataset.context_name_en : null) || dataset.context_name_ro
  const facts = [
    t._(msg`Cod: ${code}`),
    context ? t._(msg`Domeniu: ${mdText(context)}`) : null,
    updated ? t._(msg`Sursa: INS Tempo, actualizată ${longDate(updated, locale)}`) : t._(msg`Sursa: INS Tempo`),
  ].filter((fact): fact is string => fact !== null)
  const lines = [...front, `# ${mdText(name)}`, '', facts.join(' · '), '']

  if (!view) {
    // The page refuses this address: say so, and point at the set without it.
    lines.push(t._(msg`Selecția din adresă nu poate fi aplicată acestui set de date.`), '')
  } else {
    lines.push(...selectionLines(view, t))
    if (view.state.kind === 'card') lines.push(mdText(view.state.reason), '')
    else lines.push(...summaryLines(view, t), ...seriesLines(view, t))
  }

  for (const [heading, text] of [
    [t._(msg`Definiție`), locale === 'en' ? dataset.definition_en || dataset.definition_ro : dataset.definition_ro],
    [t._(msg`Metodologie`), locale === 'en' ? dataset.methodology_en || dataset.methodology_ro : dataset.methodology_ro],
    [t._(msg`Observații INS`), locale === 'en' ? dataset.observations_en || dataset.observations_ro : dataset.observations_ro],
  ] as const) {
    const plain = text ? publishedTextPlain(text).trim() : ''
    if (plain) lines.push(`## ${heading}`, '', mdText(plain), '')
  }

  lines.push(
    `## ${t._(msg`Linkuri`)}`,
    '',
    `- ${t._(msg`Pagina`)}: ${htmlUrl}`,
    `- ${t._(msg`Setul fără selecție`)}: ${canonicalPage}`,
    ...(view?.siruta ? [`- ${t._(msg`Statisticile localității`)}: ${siteUrl}/ins/teritorii/${encodeURIComponent(view.siruta)}${locale === 'en' ? '?lang=en' : ''}`] : []),
    `- ${t._(msg`Setul în INS Tempo`)}: ${insTempoDatasetUrl(code, locale)}`,
    `- ${t._(msg`Alt teritoriu: adaugă \`?teritoriu=siruta:<cod SIRUTA>\` la adresa paginii sau a acestui fișier.`)}`,
    `- ${t._(msg`Ghid pentru agenți`)}: ${siteUrl}/llms.txt`,
    '',
  )
  return lines.join('\n')
}

type Translator = ReturnType<typeof translatorFor>

function selectionLines(view: InsShareView, t: Translator): string[] {
  const cadence = { ANNUAL: t._(msg`anual`), QUARTERLY: t._(msg`trimestrial`), MONTHLY: t._(msg`lunar`) } as Record<string, string>
  return [
    `## ${t._(msg`Selecție`)}`,
    '',
    `| ${t._(msg`Dimensiune`)} | ${t._(msg`Valoare`)} |`,
    '|---|---|',
    `| ${t._(msg`Teritoriu`)} | ${cell(view.place)} |`,
    ...view.selection.map((item) => `| ${cell(item.label)} | ${cell(item.value)} |`),
    ...(view.unitName ? [`| ${t._(msg`Unitate de măsură`)} | ${cell(view.unitName)} |`] : []),
    ...(cadence[view.cadence] ? [`| ${t._(msg`Frecvență`)} | ${cadence[view.cadence]} |`] : []),
    '',
  ]
}

function summaryLines(view: InsShareView, t: Translator): string[] {
  if (view.state.kind !== 'series') return []
  const { latest, trough, peak, meanText, rows } = view.state
  const latestPeriod = latest.status ? `${latest.periodText} · ${latest.status}` : latest.periodText
  const span = rows.length ? `${rows[0]!.periodText} – ${rows[rows.length - 1]!.periodText}` : ''
  return [
    `## ${t._(msg`Pe scurt`)}`,
    '',
    `| ${t._(msg`Indicator`)} | ${t._(msg`Valoare`)} | ${t._(msg`Perioadă`)} |`,
    '|---|---:|---|',
    `| ${t._(msg`Ultima valoare`)} | ${cell(latest.text)} | ${cell(latestPeriod)} |`,
    ...(trough ? [`| ${t._(msg`Minim`)} | ${cell(trough.text)} | ${cell(trough.periodText)} |`] : []),
    ...(peak ? [`| ${t._(msg`Maxim`)} | ${cell(peak.text)} | ${cell(peak.periodText)} |`] : []),
    ...(meanText ? [`| ${t._(msg`Medie`)} | ${cell(meanText)} | ${cell(span)} |`] : []),
    '',
  ]
}

function seriesLines(view: InsShareView, t: Translator): string[] {
  if (view.state.kind !== 'series' || view.state.rows.length === 0) return []
  const { rows } = view.state
  const withStatus = rows.some((row) => row.status !== null)
  return [
    `## ${t._(msg`Seria ${rows[0]!.periodText} – ${rows[rows.length - 1]!.periodText}`)}`,
    '',
    withStatus ? `| ${t._(msg`Perioadă`)} | ${t._(msg`Valoare`)} | ${t._(msg`Stare`)} |` : `| ${t._(msg`Perioadă`)} | ${t._(msg`Valoare`)} |`,
    withStatus ? '|---|---:|---|' : '|---|---:|',
    ...rows.map((row) => (withStatus ? `| ${cell(row.periodText)} | ${cell(row.text)} | ${cell(row.status ?? '')} |` : `| ${cell(row.periodText)} | ${cell(row.text)} |`)),
    '',
  ]
}

function longDate(iso: string, locale: SeoLocale): string {
  const [year, month, day] = iso.split('-').map(Number)
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(year!, month! - 1, day!))
}
