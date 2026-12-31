import { describe, expect, it, vi } from 'vitest'
import type { EntitySeoSnapshot } from '@/features/entities/seo/entity-share-seo'
import { entitySearchSchema } from '@/components/entities/validation'
import { parseAppSearch } from '@/lib/router-search-codec'
import { loadEntityMarkdownExtras, renderEntityMarkdown, type EntityMarkdownExtras, type EntityMarkdownLoaderData } from './entity-markdown'
import { buildEntityWebMcpTools } from './entity-webmcp-tools'

// `msg` is mocked to the interpolated Romanian source in tests; the stand-in
// translator marks English so the tests see which language was asked for.
const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({ _: (message: string) => (locale === 'en' ? `[en] ${message}` : message) })),
}))
vi.mock('@/lib/i18n', () => ({ translatorFor }))
vi.mock('@/lib/hooks/useEntityDetails', () => ({
  entityDetailsQueryOptions: () => ({ queryKey: ['entity-details'] }),
  entityExecutionLineItemsQueryOptions: (inputs: { inflation_adjusted?: boolean }) => ({ queryKey: ['line-items', inputs.inflation_adjusted] }),
}))
vi.mock('@/features/challenges/components/analysis/challenge-entity-analysis-queries', () => ({
  challengeEntitySubordinateRankingQueryOptions: (params: { normalizationOptions: { inflation_adjusted?: boolean } }) => ({
    queryKey: ['subordinates', params.normalizationOptions.inflation_adjusted],
  }),
}))
vi.mock('@/lib/classifications', () => ({ getClassificationName: (code: string) => ({ '65': 'Învățământ', '66': 'Sănătate' })[code] }))

const NOW = new Date('2026-11-28T12:00:00Z')

const SNAPSHOT: EntitySeoSnapshot = {
  cui: '4267117',
  name: 'MUNICIPIUL BUCURESTI',
  entityType: 'uat',
  countyName: 'MUNICIPIUL BUCUREȘTI',
  population: 2124150,
  totalIncome: 100,
  totalExpenses: 90,
  budgetBalance: 10,
  filterContext: { year: 2025, period: 'YEAR', normalization: 'total', currency: 'RON', inflationAdjusted: false, showPeriodGrowth: false },
}

const series = (points: Array<[string, number]>) => ({ data: points.map(([x, y]) => ({ x, y })) })

const DETAILS = {
  cui: '4267117',
  name: 'MUNICIPIUL BUCURESTI',
  // Not shown on the page: must never reach the markdown (C13).
  address: 'Bulevardul Regina Elisabeta 47',
  is_uat: true,
  annualPopulation: { metadata: { sourceUrl: 'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro' } },
  incomeTrend: series([['2024', 80], ['2025', 100], ['2026', 70]]),
  expenseTrend: series([['2024', 85], ['2025', 90], ['2026', 60]]),
  balanceTrend: series([['2024', -5], ['2025', 10], ['2026', 10]]),
}

function render(overrides: { snapshot?: Partial<EntitySeoSnapshot>; details?: unknown; locale?: 'ro' | 'en'; status?: string; canonical?: string; reportType?: string; search?: string; extras?: EntityMarkdownExtras } = {}) {
  const loaderData: EntityMarkdownLoaderData = {
    entityPageBootstrap: {
      executionContext: { effectiveReportType: (overrides.reportType ?? 'PRINCIPAL_AGGREGATED') as 'PRINCIPAL_AGGREGATED' },
      exactQueryInputs: { entityDetails: {} as never },
      loaderPayload: { entitySeoSnapshot: { ...SNAPSHOT, ...overrides.snapshot } },
    },
    ssrBootstrapStatus: overrides.status ?? 'complete',
  }
  return renderEntityMarkdown({
    loaderData,
    queryClient: { getQueryData: (() => ('details' in overrides ? overrides.details : DETAILS)) as never },
    head: { title: 'Municipiul Bucuresti — Buget 2025 — Transparenta.eu', description: 'Descriere.', canonical: overrides.canonical ?? 'https://transparenta.eu/entities/4267117' },
    locale: overrides.locale ?? 'ro',
    siteUrl: 'https://transparenta.eu',
    search: overrides.search ?? '',
    extras: overrides.extras,
    now: NOW,
  })
}

describe('renderEntityMarkdown', () => {
  it('keeps the view in its links to another year and to the other language: city hall alone never turns into the larger total', () => {
    const linksOf = (markdown: string) => [...markdown.matchAll(/\[(\d{4}|English|Română)\]\(([^)]+)\)/gu)].map(([, label, url]) => [label, url])
    const own = linksOf(render({ reportType: 'DETAILED', search: '?year=2024&report_type=DETAILED&currency=EUR' }))
    expect(own).toContainEqual(['English', 'https://transparenta.eu/entities/4267117?year=2024&report_type=DETAILED&currency=EUR&lang=en'])
    const years = own.filter(([label]) => /^\d/u.test(label!))
    expect(years.length).toBeGreaterThan(1)
    for (const [year, url] of years) expect(url).toBe(`https://transparenta.eu/entities/4267117.md?year=${year}&report_type=DETAILED&currency=EUR`)
    const english = linksOf(render({ locale: 'en', reportType: 'DETAILED', search: '?report_type=DETAILED&lang=en' }))
    expect(english).toContainEqual(['Română', 'https://transparenta.eu/entities/4267117?report_type=DETAILED'])
    for (const [year, url] of english.filter(([label]) => /^\d/u.test(label!))) expect(url).toBe(`https://transparenta.eu/entities/4267117.md?report_type=DETAILED&lang=en&year=${year}`)
    // A creditor as the site's own addresses write it, in quotation marks: its value stays.
    const creditor = linksOf(render({ reportType: 'DETAILED', search: '?year=2024&report_type=DETAILED&main_creditor_cui=%224267117%22' })).filter(([label]) => /^\d/u.test(label!))
    expect(creditor.length).toBeGreaterThan(1)
    for (const [, url] of creditor) expect(new URL(url!).searchParams.get('main_creditor_cui')).toBe('"4267117"')
    // English stays English where the query was withheld.
    for (const [year, url] of linksOf(render({ locale: 'en' })).filter(([label]) => /^\d/u.test(label!))) expect(url).toBe(`https://transparenta.eu/entities/4267117.md?lang=en&year=${year}`)
    // Without a view the addresses stay as short as they were.
    expect(linksOf(render())).toContainEqual(['English', 'https://transparenta.eu/entities/4267117?lang=en'])
  })

  it('opens with front matter from the head, then the heading the page shows', () => {
    const markdown = render()

    expect(markdown.startsWith('---\ntitle: "Municipiul Bucuresti — Buget 2025 — Transparenta.eu"\n')).toBe(true)
    expect(markdown).toMatch(/\nurl: "https:\/\/transparenta\.eu\/entities\/4267117\?year=2025&[^"]+"\ncanonical: "https:\/\/transparenta\.eu\/entities\/4267117"\n/u)
    expect(markdown).toContain('report_type: PRINCIPAL_AGGREGATED')
    expect(markdown).toContain('](https://extranet.anaf.mfinante.gov.ro/anaf/extranet/EXECUTIEBUGETARA/Rapoarte_Forexe/)')
    expect(markdown).toContain('retrieved: 2026-11-28T12:00:00.000Z')
    expect(markdown).toContain('\n# Municipiul Bucuresti\n')
    expect(markdown).toContain('Județ: Municipiul București · Populație: 2.124.150 (2025) · CUI: 4267117')
  })

  it('writes the KPI cards as a table with the change on the previous year', () => {
    const markdown = render()

    expect(markdown).toContain('| Indicator | Valoare | Față de anul anterior |')
    expect(markdown).toMatch(/\| Venituri \| 100(,00)?\s?RON \| \+25 % \|/u)
    expect(markdown).toContain('Sume în RON, la prețuri curente.')
  })

  it('writes the evolution chart as a table and marks the current year partial', () => {
    const markdown = render()

    expect(markdown).toContain('## Evoluție 2024–2026')
    expect(markdown).toMatch(/\| 2026 \(parțial\) \| 70/u)
    expect(markdown).toMatch(/\| 2025 \| 100/u)
  })

  it('marks a year partial until the data has all its months, as the chart does', () => {
    // In January 2027 with December 2026 not loaded, 2026 is still partial (the calendar alone would call it whole).
    const markdown = renderEntityMarkdown({
      loaderData: {
        entityPageBootstrap: {
          executionContext: { effectiveReportType: 'PRINCIPAL_AGGREGATED' },
          exactQueryInputs: { entityDetails: {} as never },
          loaderPayload: { entitySeoSnapshot: { ...SNAPSHOT, filterContext: { ...SNAPSHOT.filterContext, year: 2026 } } },
        },
        ssrBootstrapStatus: 'complete',
      },
      queryClient: { getQueryData: (() => ({ ...DETAILS, latestCompleteYear: 2025 })) as never },
      head: { title: 'Municipiul Bucuresti — Buget 2026 — Transparenta.eu', description: 'Descriere.' },
      locale: 'ro',
      siteUrl: 'https://transparenta.eu',
      search: '',
      now: new Date('2027-01-15T12:00:00Z'),
    })

    expect(markdown).toMatch(/\| 2026 \(parțial\) \| 70/u)
    expect(markdown).toMatch(/\| 2025 \| 100/u)
  })

  it('names the per-capita unit and drops the year-on-year column for a quarter view', () => {
    const perCapita = render({ snapshot: { filterContext: { ...SNAPSHOT.filterContext, normalization: 'per_capita' } } })
    const quarter = render({ snapshot: { filterContext: { ...SNAPSHOT.filterContext, period: 'QUARTER', quarter: 'Q2' } } })

    // The base is named where the figure is: an institution's amounts per inhabitant are divided by the population by domicile (POP107D), which the sources link.
    expect(perCapita).toContain('Sume în RON pe locuitor (populația după domiciliu), la prețuri curente.')
    expect(render({ snapshot: { filterContext: { ...SNAPSHOT.filterContext, normalization: 'per_capita', inflationAdjusted: true } } })).toContain('Sume în RON pe locuitor (populația după domiciliu), la prețuri constante.')
    expect(perCapita).not.toMatch(/reziden/u)
    // Total amounts are divided by nothing.
    expect(render()).toContain('Sume în RON, la prețuri curente.')
    expect(render()).not.toContain('domiciliu')
    expect(quarter).toContain('## Execuția bugetară Q2 2025')
    expect(quarter).not.toContain('Față de anul anterior')
  })

  it('labels a year with no price index yet as current prices, and the real evolution as constant ones', () => {
    const real = { filterContext: { ...SNAPSHOT.filterContext, year: 2026, inflationAdjusted: true } }
    const markdown = render({ snapshot: real, details: { ...DETAILS, notInflationAdjustedYear: 2026 } })
    const [figures, evolution] = markdown.split('## Evoluție')

    const note = '2026 nu este ajustat la inflație: indicele pentru 2026 nu este publicat încă.'
    expect(figures).toContain('Sume în RON, la prețuri curente.')
    expect(figures).toContain(note)
    expect(evolution).toContain('Sume în RON, la prețuri constante.')
    // A quarter view (its real evolution has no period) keeps the note with its totals.
    const quarter = render({
      snapshot: { filterContext: { ...real.filterContext, period: 'QUARTER', quarter: 'Q1' } },
      details: { ...DETAILS, incomeTrend: series([]), expenseTrend: series([]), balanceTrend: series([]), notInflationAdjustedYear: 2026 },
    })
    expect(quarter).toContain(note)
    expect(quarter).toContain('Sume în RON, la prețuri curente.')
    // No closing claim that the amounts are inflation-adjusted.
    expect(markdown).not.toMatch(/Sumele sunt ajustate la inflație/)
    // A year with an index: one line, constant prices, no note.
    const indexed = render({ snapshot: { filterContext: { ...SNAPSHOT.filterContext, inflationAdjusted: true } } })
    expect(indexed).toContain('Sume în RON, la prețuri constante.')
    expect(indexed).not.toContain('prețuri curente')
    expect(indexed).not.toContain('nu este ajustat')
  })

  it('repeats the page explainer for the report type, and names the sources it shows', () => {
    const markdown = render()

    expect(markdown).toContain('agregate la nivel de ordonator principal de credite')
    expect(markdown).toContain('[Populația, INS](https://transparenta.eu/ins/seturi/POP107D)')
  })

  it('names the secondary creditor in the explainer, also when only its own report is asked', () => {
    // As the loader hands them over: the shown report is the default one, and another report of the institution's own stands beside it.
    const secondary = (reportType: string, own?: string) => render({ reportType, snapshot: { defaultReportType: reportType, ownReportType: own }, details: { ...DETAILS, is_uat: false } })
    expect(secondary('SECONDARY_AGGREGATED')).toContain('agregate la nivel de ordonator secundar de credite')
    expect(secondary('DETAILED', 'SECONDARY_AGGREGATED')).toContain('Instituțiile finanțate prin ea nu sunt incluse.')
    expect(secondary('PRINCIPAL_AGGREGATED', 'SECONDARY_AGGREGATED')).toContain('agregate la nivel de ordonator principal de credite')
  })

  it('says of a court with two fiscal codes what the other one has, linked (ENT-Y1J0)', () => {
    const court = (holds: string, locale?: 'en') => render({ locale, details: { ...DETAILS, courtCostsCounterpart: { cui: '47373081', name: 'TRIBUNALUL CLUJ', holds } } })
    expect(court('STAFF_COSTS')).toContain('([Legea 304/2022](https://transparenta.eu/legislation/acts/133621), art. 142). Le găsiți la [Tribunalul Cluj, cod fiscal 47373081](https://transparenta.eu/entities/47373081.md).')
    expect(court('OTHER_COSTS')).toContain('Celelalte cheltuieli și achizițiile sunt la [Tribunalul Cluj, cod fiscal 47373081](https://transparenta.eu/entities/47373081.md).')
    const english = court('STAFF_COSTS', 'en')
    expect(english).toContain('](https://transparenta.eu/legislation/acts/133621?lang=en)')
    expect(english).toContain('](https://transparenta.eu/entities/47373081.md?lang=en)')
    expect(render()).not.toContain('cod fiscal')
  })

  it('never cites INS’s matrix API: our dataset page, another table’s TEMPO page, or the name alone (owner, 5 Dec 2026)', () => {
    const withSource = (sourceUrl: string) => render({ details: { ...DETAILS, annualPopulation: { metadata: { sourceUrl } } } })
    expect(render()).not.toContain('tempo-ins')
    expect(render({ locale: 'en' })).toContain('(https://transparenta.eu/ins/seturi/POP107D?lang=en)')
    expect(withSource('http://statistici.insse.ro:8077/tempo-ins/matrix/ACC101B')).toContain(
      '(http://statistici.insse.ro/tempoins/index.jsp?ind=ACC101B&lang=ro&page=tempo3)',
    )
    const apiOnly = withSource('https://example.org/population.json')
    expect(apiOnly).toContain('- Populația, INS\n')
    expect(apiOnly).not.toContain('population.json')
  })

  it('never prints a field the page does not show', () => {
    expect(render()).not.toContain('Regina Elisabeta')
  })

  it('says a year has no budget data, with no empty sources section', () => {
    const markdown = render({
      snapshot: { name: 'EXEMPLU FAMILIAL AF', countyName: null, population: null, totalIncome: null, totalExpenses: null, budgetBalance: null },
      details: { cui: '1', name: 'EXEMPLU FAMILIAL AF', is_uat: false },
    })

    expect(markdown).toContain('Nu există date de execuție bugetară pentru această perioadă.')
    expect(markdown).not.toContain('## Surse')
  })

  it('serves no nameless page past the SSR deadline', () => {
    const markdown = render({ snapshot: { name: undefined }, status: 'timed-out' })

    expect(markdown).toContain('# CUI 4267117')
    expect(markdown).toContain('nu au putut fi citite acum')
    expect(markdown).not.toContain('## Execuția')
  })

  it('writes in the request language and links the other one', () => {
    const markdown = render({ locale: 'en' })

    expect(translatorFor).toHaveBeenLastCalledWith('en', '/entities/4267117')
    expect(markdown).toContain('[en] Execuția bugetară 2025')
    expect(markdown).toContain('[Română](https://transparenta.eu/entities/4267117)')
  })

  it('keeps table rows whole whatever the data holds', () => {
    const markdown = render({ details: { ...DETAILS, incomeTrend: series([['20|25', 1]]) } })

    expect(markdown).toContain('20\\|25')
  })

  it('adds the markdown-only sections: top spending chapters and subordinate institutions, linked to their markdown', () => {
    const markdown = renderEntityMarkdownWithExtras({
      chapters: { status: 'ready', total: 12, items: [{ code: '65', name: 'Învățământ', amount: 50 }, { code: '95', name: '95', amount: 1 }] },
      subordinates: { status: 'ready', total: 1, items: [{ cui: '123', name: 'SCOALA GIMNAZIALA NR 1', amount: 7 }] },
    })

    expect(markdown).toContain('## Cheltuieli pe capitole funcționale')
    expect(markdown).toContain('Primele 2 din 12 capitole, după sumă.')
    // The code leads to its page; one the site's list does not name stays plain.
    expect(markdown).toMatch(/\| Învățământ \| \[65\]\(https:\/\/transparenta\.eu\/classifications\/functional\/65\) \| 50/u)
    expect(markdown).toMatch(/\| 95 \| 95 \| 1/u)
    expect(markdown).toContain('[Scoala Gimnaziala Nr 1](https://transparenta.eu/entities/123.md?')
  })

  it('says a section could not be read, never that there is none', () => {
    const markdown = renderEntityMarkdownWithExtras({ chapters: { status: 'unavailable' }, subordinates: { status: 'unavailable' } })

    expect(markdown).toContain('Cheltuielile pe capitole nu au putut fi citite acum')
    expect(markdown).toContain('Instituțiile subordonate nu au putut fi citite acum')
  })
})

describe('the address the markdown gives to cite', () => {
  const frontMatterOf = (markdown: string) =>
    Object.fromEntries(markdown.split('---\n')[1]!.trim().split('\n').map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 2)]))
  const addressOf = (markdown: string, key = 'url') => JSON.parse(frontMatterOf(markdown)[key] ?? 'null') as string | null
  const settingsOf = (url: string) => entitySearchSchema.parse(parseAppSearch(new URL(url).search))
  const context = SNAPSHOT.filterContext

  it('names every setting of the figures in its url, and leaves the canonical and the link to the page bare', () => {
    const markdown = render()

    expect(addressOf(markdown)).toBe('https://transparenta.eu/entities/4267117?year=2025&period=YEAR&report_type=PRINCIPAL_AGGREGATED&normalization=total&currency=RON&inflation_adjusted=false')
    expect(addressOf(markdown, 'canonical')).toBe('https://transparenta.eu/entities/4267117')
    expect(markdown).toContain('[Pagina (HTML)](https://transparenta.eu/entities/4267117)')
    // Of the request's own query it takes nothing.
    expect(addressOf(render({ search: '?year=2025&ref=popescu' }))).toBe(addressOf(markdown))
  })

  it.each([
    ['the default view', { context: {}, reportType: 'PRINCIPAL_AGGREGATED' }, {}],
    ['euro at constant prices, own report', { context: { currency: 'EUR', inflationAdjusted: true }, reportType: 'DETAILED' }, { currency: 'EUR', inflation_adjusted: true }],
    ['a quarter, per inhabitant', { context: { period: 'QUARTER', quarter: 'Q2', normalization: 'per_capita' }, reportType: 'PRINCIPAL_AGGREGATED' }, { period: 'QUARTER', quarter: 'Q2', normalization: 'per_capita' }],
    ['a month and a creditor', { context: { period: 'MONTH', month: '11', mainCreditorCui: '4305857' }, reportType: 'DETAILED' }, { period: 'MONTH', month: '11', main_creditor_cui: '4305857', report_type: 'DETAILED' }],
    ['the evolution as growth', { context: { showPeriodGrowth: true }, reportType: 'SECONDARY_AGGREGATED' }, { show_period_growth: true }],
  ] as const)('is the address the page tool gives for the same view: %s', async (_name, view, search) => {
    for (const locale of ['ro', 'en'] as const) {
      const markdown = render({ locale, reportType: view.reportType, snapshot: { filterContext: { ...context, ...view.context } } })
      const tools = buildEntityWebMcpTools({
        cui: '4267117',
        locale,
        siteUrl: 'https://transparenta.eu',
        snapshot: SNAPSHOT,
        readDetails: () => ({ ...DETAILS, totalIncome: 1, default_report_type: view.reportType }) as never,
        search: { year: 2025, ...search },
        navigate: vi.fn(),
        searchEntities: vi.fn(),
      })
      const summary = (await tools.find((tool) => tool.name === 'get_entity_summary')!.execute({}, { signal: new AbortController().signal })) as { readonly url: string }

      expect(addressOf(markdown)).toBe(summary.url)
    }
  })

  it('in a year with no price index yet, names current prices for its totals and constant ones for the evolution', () => {
    const real = { filterContext: { ...context, year: 2026, inflationAdjusted: true } }
    const markdown = render({ snapshot: real, details: { ...DETAILS, notInflationAdjustedYear: 2026, cpiBaseYear: 2025 } })

    expect(settingsOf(addressOf(markdown)!)).toMatchObject({ year: 2026, inflation_adjusted: false })
    expect(settingsOf(addressOf(markdown, 'evolution_url')!)).toMatchObject({ year: 2026, inflation_adjusted: true })
    // The year of those prices is the index's newest: no address keeps it.
    expect(frontMatterOf(markdown)).toMatchObject({ price_base_year: '2025' })
    // One address where both were read alike.
    const indexed = render({ snapshot: { filterContext: { ...context, inflationAdjusted: true } }, details: { ...DETAILS, cpiBaseYear: 2025 } })
    expect(settingsOf(addressOf(indexed)!)).toMatchObject({ inflation_adjusted: true })
    expect(frontMatterOf(indexed)).toMatchObject({ price_base_year: '2025' })
    expect(frontMatterOf(indexed)).not.toHaveProperty('evolution_url')
    expect(frontMatterOf(render())).not.toHaveProperty('price_base_year')
    // A quarter of that year has no evolution at constant prices: nothing more to cite.
    const none = { incomeTrend: series([]), expenseTrend: series([]), balanceTrend: series([]), notInflationAdjustedYear: 2026, cpiBaseYear: 2025 }
    const quarter = frontMatterOf(render({ snapshot: { filterContext: { ...real.filterContext, period: 'QUARTER', quarter: 'Q1' } }, details: { ...DETAILS, ...none } }))
    expect(quarter).not.toHaveProperty('evolution_url')
    expect(quarter).not.toHaveProperty('price_base_year')
  })

  it('keeps the address asked for in an answer that read nothing', () => {
    expect(addressOf(render({ snapshot: { name: undefined }, status: 'timed-out', search: '?year=2025' }))).toBe('https://transparenta.eu/entities/4267117?year=2025')
  })

  it('names the settings without totals too, and nothing else of the address asked for', () => {
    const none = { totalIncome: null, totalExpenses: null, budgetBalance: null }
    const nothing = { ...DETAILS, incomeTrend: series([]), expenseTrend: series([]), balanceTrend: series([]) }
    for (const details of [DETAILS, nothing]) expect(addressOf(render({ snapshot: none, details, search: '?year=2025&expenseSearch=text&other=1' }))).toBe(addressOf(render()))
  })

  describe('of a subordinate institution', () => {
    const rowAddress = (overrides: Parameters<typeof render>[0], amount: number | null = 7) => {
      const markdown = render({ ...overrides, extras: { subordinates: { status: 'ready', total: 1, items: [{ cui: '123', name: 'SCOALA', amount }] } } })
      return markdown.match(/\[Scoala\]\(([^)]+)\)/u)![1]!
    }

    it('opens the detailed report under this institution, as its amount was read', () => {
      expect(rowAddress({})).toBe(
        'https://transparenta.eu/entities/123.md?year=2025&period=YEAR&report_type=DETAILED&main_creditor_cui=%224267117%22&normalization=total&currency=RON&inflation_adjusted=false',
      )
      const quarter = rowAddress({
        locale: 'en',
        snapshot: {
          filterContext: { ...context, period: 'QUARTER', quarter: 'Q3', currency: 'EUR', inflationAdjusted: true, normalization: 'per_capita', showPeriodGrowth: true },
        },
      })
      expect(quarter).toBe(
        'https://transparenta.eu/entities/123.md?year=2025&period=QUARTER&quarter=Q3&report_type=DETAILED&main_creditor_cui=%224267117%22&normalization=per_capita&currency=EUR&inflation_adjusted=true&lang=en',
      )
    })

    it('keeps this institution as the creditor when the view itself is under another one', () => {
      // The rows are always the reports made under this institution (`fetchRedesignEntitySubordinateRanking`).
      expect(settingsOf(rowAddress({ reportType: 'DETAILED', snapshot: { filterContext: { ...context, mainCreditorCui: '4305857' } } }))).toMatchObject({
        main_creditor_cui: '4267117',
        report_type: 'DETAILED',
      })
    })

    it('names current prices in a year with no price index yet', () => {
      const real = { filterContext: { ...context, year: 2026, inflationAdjusted: true } }
      expect(settingsOf(rowAddress({ snapshot: real, details: { ...DETAILS, notInflationAdjustedYear: 2026 } }))).toMatchObject({ year: 2026, inflation_adjusted: false })
    })

    it('opens the total where there is no amount per inhabitant, as the page itself does', () => {
      expect(settingsOf(rowAddress({ snapshot: { filterContext: { ...context, normalization: 'per_capita' } } }, null))).toMatchObject({ normalization: 'total' })
    })
  })
})

function renderEntityMarkdownWithExtras(extras: Parameters<typeof renderEntityMarkdown>[0]['extras']) {
  return renderEntityMarkdown({
    loaderData: {
      entityPageBootstrap: {
        executionContext: { effectiveReportType: 'PRINCIPAL_AGGREGATED' },
        exactQueryInputs: { entityDetails: {} as never },
        loaderPayload: { entitySeoSnapshot: SNAPSHOT },
      },
      ssrBootstrapStatus: 'complete',
    },
    queryClient: { getQueryData: (() => DETAILS) as never },
    head: { title: 'T', description: 'D', canonical: 'https://transparenta.eu/entities/4267117' },
    locale: 'ro',
    siteUrl: 'https://transparenta.eu',
    search: '',
    extras,
    now: NOW,
  })
}

describe('loadEntityMarkdownExtras', () => {
  const loaderData = (lineItems: boolean): EntityMarkdownLoaderData => ({
    entityPageBootstrap: {
      executionContext: { effectiveReportType: 'PRINCIPAL_AGGREGATED' },
      exactQueryInputs: {
        entityDetails: { reportPeriod: {}, currency: 'RON', inflation_adjusted: false, normalization: 'total' } as never,
        ...(lineItems ? { entityExecutionLineItems: {} as never } : {}),
      },
      loaderPayload: { entitySeoSnapshot: SNAPSHOT },
    },
  })

  it('sums the spending lines by functional chapter, largest first, and takes the ranking as served', async () => {
    const fetchQuery = vi.fn(async ({ queryKey }: { queryKey: readonly string[] }) =>
      queryKey[0] === 'line-items'
        ? {
            nodes: [
              { account_category: 'ch', amount: 10, functionalClassification: { functional_code: '66.02.01' } },
              { account_category: 'ch', amount: 40, functionalClassification: { functional_code: '65.04.02' } },
              { account_category: 'ch', amount: 5, functionalClassification: { functional_code: '65.03' } },
              { account_category: 'vn', amount: 999, functionalClassification: { functional_code: '04.02' } },
            ],
          }
        : { nodes: [{ entity_cui: '1', entity_name: 'A', amount: 3 }], pageInfo: { totalCount: 4 } },
    )

    const extras = await loadEntityMarkdownExtras({ loaderData: loaderData(true), queryClient: { fetchQuery, cancelQueries: vi.fn(), getQueryData: vi.fn() } as never })

    expect(extras.chapters).toEqual({ status: 'ready', total: 2, items: [{ code: '65', name: 'Învățământ', amount: 45 }, { code: '66', name: 'Sănătate', amount: 10 }] })
    expect(extras.subordinates).toEqual({ status: 'ready', total: 4, items: [{ cui: '1', name: 'A', amount: 3 }] })
  })

  it('takes the per-inhabitant amount in a per-capita view, as the page does (unknown stays unknown)', async () => {
    const data = loaderData(false)
    const perCapita: EntityMarkdownLoaderData = {
      ...data,
      entityPageBootstrap: {
        ...data.entityPageBootstrap,
        exactQueryInputs: { entityDetails: { reportPeriod: {}, currency: 'RON', inflation_adjusted: false, normalization: 'per_capita' } as never },
      },
    }
    const fetchQuery = vi.fn(async () => ({
      nodes: [
        { entity_cui: '1', entity_name: 'A', amount: 1_000_000, total_amount: 1_000_000, per_capita_amount: 12.5 },
        { entity_cui: '2', entity_name: 'B', amount: 2_000_000, total_amount: 2_000_000, per_capita_amount: null },
      ],
      pageInfo: { totalCount: 2 },
    }))

    const extras = await loadEntityMarkdownExtras({ loaderData: perCapita, queryClient: { fetchQuery, cancelQueries: vi.fn(), getQueryData: vi.fn() } as never })

    expect(extras.subordinates).toMatchObject({ items: [{ cui: '1', amount: 12.5 }, { cui: '2', amount: null }] })
  })

  it('reads the ranking and the spending lines nominal in a year with no price index yet, as the page', async () => {
    const real = loaderData(true)
    const data: EntityMarkdownLoaderData = {
      ...real,
      entityPageBootstrap: {
        ...real.entityPageBootstrap,
        exactQueryInputs: {
          entityDetails: { reportPeriod: {}, currency: 'RON', inflation_adjusted: true, normalization: 'total' } as never,
          entityExecutionLineItems: { inflation_adjusted: true } as never,
        },
      },
    }
    const fetchQuery = vi.fn(async ({ queryKey }: { queryKey: readonly unknown[] }) =>
      queryKey[0] === 'line-items' ? { nodes: [] } : { nodes: [], pageInfo: { totalCount: 0 } })

    await loadEntityMarkdownExtras({ loaderData: data, queryClient: { fetchQuery, cancelQueries: vi.fn(), getQueryData: () => ({ notInflationAdjustedYear: 2026 }) } as never })
    expect(fetchQuery.mock.calls.map(([options]) => options.queryKey)).toEqual([['line-items', false], ['subordinates', false]])

    fetchQuery.mockClear()
    await loadEntityMarkdownExtras({ loaderData: data, queryClient: { fetchQuery, cancelQueries: vi.fn(), getQueryData: () => ({ notInflationAdjustedYear: null }) } as never })
    expect(fetchQuery.mock.calls.map(([options]) => options.queryKey)).toEqual([['line-items', true], ['subordinates', true]])
  })

  it('marks a failed read unavailable instead of empty', async () => {
    const fetchQuery = vi.fn(async () => {
      throw new Error('API down')
    })

    const extras = await loadEntityMarkdownExtras({ loaderData: loaderData(true), queryClient: { fetchQuery, cancelQueries: vi.fn(), getQueryData: vi.fn() } as never })

    expect(extras).toEqual({ chapters: { status: 'unavailable' }, subordinates: { status: 'unavailable' } })
  })
})
