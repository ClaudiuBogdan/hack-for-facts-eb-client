import { describe, expect, it, vi } from 'vitest'

// `msg` and `t` are mocked to the Romanian source (`src/test/mocks/lingui-core-macro.ts`); the stand-in translator
// marks English, as in the company and entity markdown's tests.
const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({ _: (message: string) => (locale === 'en' ? `[en] ${message}` : message) })),
}))
vi.mock('@/lib/i18n', () => ({ translatorFor }))

import { insShareRead, type InsShareReadName } from '../test/ins-share-fixtures'
import { hasInsDatasetMarkdown, renderInsDatasetMarkdown } from './ins-dataset-markdown'

const NOW = new Date('2026-12-06T18:00:00.000Z')
const SITE = 'https://transparenta.eu'

function render(name: InsShareReadName, { search = '?teritoriu=siruta%3A65342', matchSearch, locale = 'ro' as 'ro' | 'en', edit = (read: ReturnType<typeof insShareRead>) => read }: { search?: string; matchSearch?: Record<string, unknown>; locale?: 'ro' | 'en'; edit?: (read: ReturnType<typeof insShareRead>) => ReturnType<typeof insShareRead> } = {}) {
  const read = edit(insShareRead(name))
  const loaderData = { tier0: read.tier0, series: read.series, scopeKey: 'k', siteUrl: SITE, failed: false }
  const head = { title: 'Populatia dupa domiciliu (POP107D) — Transparenta.eu', description: 'D.', ...(search ? {} : { canonical: `${SITE}/ins/seturi/POP107D` }) }
  const fromSearch = Object.fromEntries(new URLSearchParams(search))
  return renderInsDatasetMarkdown({ loaderData, head, locale, siteUrl: SITE, search, matchSearch: matchSearch ?? fromSearch, params: { cod: 'POP107D' }, now: NOW })
}

/** The recorded national read as of a set that has no axis of places: its classifications, the year and the unit. */
function withoutGeography(read: ReturnType<typeof insShareRead>): ReturnType<typeof insShareRead> {
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk)
    if (typeof value !== 'object' || value === null) return value
    const copy: Record<string, unknown> = Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, key === 'geography' ? null : walk(inner)]))
    if (Array.isArray(copy['dimensions'])) {
      const dimensions = (copy['dimensions'] as readonly { readonly type: string }[]).filter(({ type }) => type !== 'TERRITORIAL').map((dimension, index) => ({ ...dimension, index }))
      return { ...copy, dimensions, dimension_count: dimensions.length }
    }
    if (Array.isArray(copy['classifications'])) {
      const members = copy['classifications'] as readonly { readonly type_code?: string }[]
      return { ...copy, classifications: members.filter(({ type_code }) => type_code !== 'D2' && type_code !== 'D3') }
    }
    return copy
  }
  return walk(read) as ReturnType<typeof insShareRead>
}

const headings = (markdown: string) => markdown.split('\n').filter((line) => line.startsWith('#'))
const section = (markdown: string, heading: string) => {
  const start = markdown.indexOf(`\n${heading}\n`)
  const next = markdown.indexOf('\n## ', start + heading.length + 2)
  return markdown.slice(start, next < 0 ? undefined : next)
}

describe('renderInsDatasetMarkdown', () => {
  it('renders the approved sections, in order, from the page view', () => {
    const markdown = render('POP107D-siruta-65342')
    expect(markdown.startsWith('---\n')).toBe(true)
    for (const line of ['dataset: "POP107D"', 'territory: "siruta:65342"', 'periodicity: annual', 'unit: "Numar persoane"', 'source: "INS Tempo"', 'source_updated: 2026-04-02', 'retrieved: 2026-12-06T18:00:00.000Z', `url: "${SITE}/ins/seturi/POP107D?teritoriu=siruta%3A65342"`])
      expect(markdown).toContain(`\n${line}\n`)
    expect(headings(markdown)).toEqual([
      '# Populatia dupa domiciliu la 1 ianuarie pe grupe de varsta si varste, sexe, judete si localitati',
      '## Selecție',
      '## Pe scurt',
      '## Seria 1992 – 2026',
      '## Definiție',
      '## Metodologie',
      '## Observații INS',
      '## Linkuri',
    ])
    expect(section(markdown, '## Selecție')).toContain('| Teritoriu | Târgoviște, Dâmbovița |')
    expect(section(markdown, '## Selecție')).toContain('| Sexe | Total |')
    const summary = section(markdown, '## Pe scurt')
    expect(summary).toContain('| Ultima valoare | 85.122 | 2026 |')
    expect(summary).toContain('| Maxim | 100.971 | 1997 |')
    const series = section(markdown, '## Seria 1992 – 2026').split('\n').filter((line) => /^\| \d{4} \|/.test(line))
    expect(series).toHaveLength(35)
    expect(series[0]).toBe('| 1992 | 98.155 |')
    const links = section(markdown, '## Linkuri')
    expect(links).toContain(`${SITE}/ins/seturi/POP107D\n`)
    expect(links).toContain(`${SITE}/ins/teritorii/65342`)
    expect(links).toContain('statistici.insse.ro/tempoins/index.jsp?ind=POP107D')
    expect(links).toContain(`${SITE}/llms.txt`)
  })

  it('prints a status column only when a row has a status', () => {
    expect(section(render('POP107D-siruta-65342'), '## Seria 1992 – 2026')).toContain('| Perioadă | Valoare |\n')
    const flagged = render('POP107D-siruta-65342', {
      edit: (read) => {
        const rows = read.series.series!.observations.filter((row) => row.time_period.iso_period === '2026')
        for (const row of rows) (row as { value_status: string | null }).value_status = 'p'
        return read
      },
    })
    expect(section(flagged, '## Seria 1992 – 2026')).toContain('| Perioadă | Valoare | Stare |')
    expect(flagged).toContain('| 2026 | 85.122 | date provizorii |')
  })

  it('prints the page reason where the page shows no figure', () => {
    const markdown = render('POP107D', {
      search: '',
      edit: (read) => {
        ;(read.tier0.dataset as { data_status: string }).data_status = 'CATALOG_ONLY'
        return read
      },
    })
    expect(markdown).toContain('Set de date fără observații încărcate')
    expect(headings(markdown)).not.toContain('## Pe scurt')
    expect(markdown).toContain(`canonical: "${SITE}/ins/seturi/POP107D"`)
  })

  it('writes its own words in English for lang=en', () => {
    const markdown = render('POP107D-siruta-65342', { search: '?teritoriu=siruta%3A65342&lang=en', locale: 'en' })
    expect(headings(markdown)).toContain('## [en] Pe scurt')
    expect(markdown).toContain('# Legally resident population, by age group and ages, sex, counties and localities at January 1st.')
    expect(markdown).toContain('Legally resident population represents')
    expect(markdown).toContain('statistici.insse.ro/tempoins/index.jsp?ind=POP107D&lang=en')
    expect(markdown).toContain(`${SITE}/ins/teritorii/65342?lang=en`)
  })

  it("reads the page's own selection, not the query it may repeat (review finding 6)", () => {
    // A query holding a valid CNP is withheld from the renderer's `search`; the match's validated selection is not.
    const markdown = render('POP107D-siruta-65342', { search: '', matchSearch: { teritoriu: 'siruta:65342', din: 2000, pana: 2010 } })
    expect(section(markdown, '## Selecție')).toContain('| Teritoriu | Târgoviște, Dâmbovița |')
    expect(headings(markdown)).toContain('## Seria 2000 – 2010')
    expect(markdown).toContain(`${SITE}/ins/teritorii/65342`)
  })

  it('names the place whose figures it gives, never one the address only brings along', () => {
    const territoryLine = (markdown: string) => markdown.split('\n').find((line) => line.startsWith('territory: ')) ?? null
    expect(territoryLine(render('POP107D-siruta-65342'))).toBe('territory: "siruta:65342"')
    expect(territoryLine(render('POP107D', { search: '', matchSearch: {} }))).toBe('territory: "cod:RO"')

    // The source may name a locality by its code alone, which is its SIRUTA.
    const byCode = render('POP107D-siruta-65342', {
      edit: (read) => JSON.parse(JSON.stringify(read, (key, value: unknown) => (key === 'sirutaCode' || key === 'siruta_code' ? null : value))) as typeof read,
    })
    expect(territoryLine(byCode)).toBe('territory: "siruta:65342"')
    expect(byCode).toContain(`${SITE}/ins/teritorii/65342`)

    // A set with no geography gives the country's figures: header and selection say so, whatever place is asked for.
    const carried = render('POP107D', { search: '?teritoriu=siruta%3A65342', edit: withoutGeography })
    expect(territoryLine(carried)).toBe('territory: "cod:RO"')
    expect(section(carried, '## Selecție')).toContain('| Teritoriu | România |')
  })

  it('names the set without a selection as its canonical (review finding 8)', () => {
    expect(render('POP107D-siruta-65342')).toContain(`\ncanonical: "${SITE}/ins/seturi/POP107D"\n`)
    expect(render('POP107D-siruta-65342', { search: '?teritoriu=siruta%3A65342&lang=en', locale: 'en' })).toContain(`\ncanonical: "${SITE}/ins/seturi/POP107D?lang=en"\n`)
  })

  it('answers a failed read with a retry, not a missing page (review finding 7)', () => {
    expect(hasInsDatasetMarkdown({ scopeKey: 'k', failed: true })).toBe(true)
    const markdown = renderInsDatasetMarkdown({ loaderData: { scopeKey: 'k', failed: true }, head: {}, locale: 'ro', siteUrl: SITE, search: '', matchSearch: {}, params: { cod: 'POP107D' }, now: NOW })
    expect(markdown).toContain('# POP107D')
    expect(markdown).toContain('nu a putut fi citit acum')
  })

  it('names the set and says the address cannot be applied for a place the API refused: no retry', () => {
    const read = insShareRead('POP107D-siruta-65342')
    const loaderData = {
      tier0: { ...read.tier0, latest: null, territoryRefused: true as const },
      series: { nativeContract: 'resolved-v1' as const, series: null, representative: null, issues: ['territory' as const] },
      scopeKey: 'k',
      failed: false,
    }
    expect(hasInsDatasetMarkdown(loaderData)).toBe(true)
    const markdown = renderInsDatasetMarkdown({ loaderData, head: {}, locale: 'ro', siteUrl: SITE, search: '?teritoriu=siruta%3A999999', matchSearch: { teritoriu: 'siruta:999999' }, params: { cod: 'POP107D' }, now: NOW })
    // As for any address the page refuses: the set by its code, its published texts, no figures.
    expect(headings(markdown)[0]).toBe('# POP107D')
    expect(headings(markdown)).toContain('## Linkuri')
    expect(markdown).toContain('Selecția din adresă nu poate fi aplicată acestui set de date.')
    expect(markdown).not.toContain('\nterritory: ')
    expect(markdown).not.toContain('nu a putut fi citit acum')
  })

  it('has a Markdown form only for a set the server read', () => {
    const read = insShareRead('POP107D')
    expect(hasInsDatasetMarkdown({ tier0: read.tier0, series: read.series, scopeKey: 'k', failed: false })).toBe(true)
    // A not-found or client-side load has neither the set nor a failed read: no markdown form.
    expect(hasInsDatasetMarkdown({ scopeKey: 'k', failed: false })).toBe(false)
  })
})
