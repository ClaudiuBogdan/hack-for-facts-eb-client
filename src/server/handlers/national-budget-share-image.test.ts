import { ShareWorkerPool } from '../share-images/pool'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REVENUE_PARTS, SAFE_SPENDING_ITEM, SPENDING_PARTS, TOTAL_ITEMS, viewOfYear } from '@/features/national-budget/home/lib/home-data'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { budgetNationalCatalogSchema, type BudgetNationalCatalog } from '@/schemas/national-budget-api'
import {
  askedYearOf,
  buildNationalBudgetShareImageResponseHeaders,
  handleNationalBudgetShareImageRequest,
  nationalBudgetShareData,
  readNationalBudgetShareFacts,
  sharePeriodText,
  shareLangOf,
  type NationalBudgetShareFacts,
} from './national-budget-share-image'

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: vi.fn(),
}))

const SNAPSHOT = 'e1.share-image-test'

/** A catalog that passes the API's schema: bulletins from January 2006 to September 2026. */
const catalog: BudgetNationalCatalog = budgetNationalCatalogSchema.parse({
  snapshots: { approved: 'a1.test', execution: SNAPSHOT },
  approved: { editions: [], totals: [] },
  execution: {
    coverage: { firstMonth: '2006-01', lastMonth: '2026-09', calendarMonthCount: 249, selectedMonthCount: 249, missingMonths: [], note: '' },
    seriesItems: [],
  },
})

const E = (key: string) => `mfin.bgc.expenditure.${key}`

/** 2025 as the dev API serves it (snapshot e1.fe393d8b64562ac4d4925039fff5bd97). */
const VALUES_2025: Readonly<Record<string, string>> = {
  [TOTAL_ITEMS.spending]: '808731414960.09985',
  [TOTAL_ITEMS.balance]: '-146033241858.74988',
  // Revenue: test values (not the API's), so the 100-lei flow stands as on the page.
  [TOTAL_ITEMS.revenue]: '662698173101.35',
  [REVENUE_PARTS[0]]: '208000000000',
  [E('social_assistance')]: '250878858021.00002',
  [E('personnel')]: '167715883910',
  [E('goods_services')]: '100634391118',
  [E('nonfinancial_assets')]: '63961295094.999994',
  [E('interest')]: '50498241738.189994',
  [E('external_grant_projects')]: '47211241948.999996',
  [E('eu_2014_2020_modernisation_projects')]: '14311419593.910003',
  [E('pnrr_grant_projects')]: '28748537346.000012',
  [E('pnrr_loan_projects')]: '13720288186.999998',
  [E('other_transfers')]: '36611489714.000003',
}

/** Test values (not the API's) for the other periods the reads touch. */
const VALUES_BY_DATE: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '2025': VALUES_2025,
  '2024': {
    [TOTAL_ITEMS.spending]: '727316168300.94974',
    [TOTAL_ITEMS.balance]: '-152717412186.84975',
    [E('personnel')]: '150000000000',
    [E('social_assistance')]: '220000000000',
    [E('interest')]: '40000000000',
    [E('goods_services')]: '90000000000',
  },
  '2026-09': {
    [TOTAL_ITEMS.revenue]: '510000000000',
    [TOTAL_ITEMS.spending]: '600000000000',
    [TOTAL_ITEMS.balance]: '-90000000000',
    [E('social_assistance')]: '190000000000',
    [E('personnel')]: '130000000000',
    [E('goods_services')]: '75000000000',
    [SAFE_SPENDING_ITEM]: '100000000',
  },
  // 2012: the bulletins don't finish it (no value, a reason).
}

type GridInput = {
  readonly itemIds: readonly string[]
  readonly basis: string
  readonly period: { readonly type: string; readonly selection: { readonly dates: readonly string[] } }
}

function gridAnswer(input: GridInput, snapshot: string) {
  const dates = input.period.selection.dates
  return {
    budgetNationalExecutionSeries: {
      snapshot,
      results: input.itemIds.map((itemId) => {
        const data = dates.flatMap((date) => {
          const value = VALUES_BY_DATE[date]?.[itemId]
          return value === undefined ? [] : [{ date, value }]
        })
        return {
          item: { itemId },
          component: 'general_consolidated_budget',
          basis: input.basis,
          unit: 'RON',
          series: { data },
          periods: dates.map((date) => {
            const available = data.some((point) => point.date === date)
            return {
              date,
              periodStart: `${date.slice(0, 4)}-01-01`,
              periodEnd: `${date.slice(0, 4)}-12-31`,
              status: available ? 'AVAILABLE' : 'UNAVAILABLE',
              reason: available ? null : 'missing_selected_release',
              valueBasis: available ? 'REPORTED_CUMULATIVE' : null,
            }
          }),
        }
      }),
    },
  }
}

function answerGraphql({
  catalogRead = () => ({ budgetNationalCatalog: catalog }),
  failGrid = () => false,
}: {
  readonly catalogRead?: () => unknown
  /** A grid read that fails. */
  readonly failGrid?: (input: GridInput) => boolean
} = {}) {
  vi.mocked(graphqlQuery).mockImplementation((async (
    _query: string,
    variables?: Record<string, unknown>,
    options?: { readonly operationName?: string; readonly signal?: AbortSignal },
  ) => {
    // As fetch does: a read whose signal has aborted fails.
    if (options?.signal?.aborted) throw options.signal.reason
    switch (options?.operationName) {
      case 'budgetNationalCatalog':
        return catalogRead()
      case 'budgetNationalExecutionSeries': {
        const input = (variables as { input: GridInput }).input
        if (failGrid(input)) throw new Error('grid read failed')
        return gridAnswer(input, String((variables as { expectedSnapshot: string }).expectedSnapshot))
      }
      default:
        throw new Error(`Unexpected national budget read ${options?.operationName}`)
    }
  }) as typeof graphqlQuery)
}

/** The grid reads made, by request: basis, period type, dates, items and the snapshot asserted. */
const gridReads = () =>
  vi
    .mocked(graphqlQuery)
    .mock.calls.filter(([, , options]) => options?.operationName === 'budgetNationalExecutionSeries')
    .map(([, variables]) => {
      const { input, expectedSnapshot } = variables as { input: GridInput; expectedSnapshot: string }
      return { basis: input.basis, type: input.period.type, dates: input.period.selection.dates, itemIds: input.itemIds, expectedSnapshot }
    })

function makeFacts(overrides: { readonly year?: number; readonly snapshot?: string; readonly now?: Readonly<Record<string, string | null>>; readonly complete?: boolean } = {}): NationalBudgetShareFacts {
  const { year = 2025, snapshot = SNAPSHOT, now = {}, complete = true } = overrides
  const view = viewOfYear(catalog, year)
  const values = VALUES_BY_DATE[view.label] ?? {}
  return { snapshot, view, now: { ...values, ...now }, complete }
}

describe('the share card request', () => {
  it('reads the year as the page route does and the language as ro unless en', () => {
    expect(askedYearOf('2024')).toBe(2024)
    expect(askedYearOf('2024.5')).toBeUndefined()
    expect(askedYearOf('abc')).toBeUndefined()
    expect(askedYearOf('')).toBeUndefined()
    expect(askedYearOf(null)).toBeUndefined()
    expect(askedYearOf('1990')).toBeUndefined()
    expect(shareLangOf('en')).toBe('en')
    expect(shareLangOf('ro')).toBe('ro')
    expect(shareLangOf('fr')).toBe('ro')
    expect(shareLangOf(null)).toBe('ro')
  })
})

// The card's model (nationalBudgetShareData) is tested on real years in src/server/share-images/templates/national-budget.test.tsx.
it('names the year in progress by its months, in either language', () => {
  const { view } = makeFacts({ year: 2026 })
  expect(view).toMatchObject({ partial: true, label: '2026-09' })
  expect(sharePeriodText(view, 'ro')).toBe('ianuarie–septembrie 2026')
  expect(sharePeriodText(view, 'en')).toBe('January–September 2026')
  expect(sharePeriodText({ year: 2026, partial: true, month: '2026-01' }, 'ro')).toBe('ianuarie 2026')
})

describe('readNationalBudgetShareFacts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('reads the asked year with the page input: its basis and period, under the catalog snapshot', async () => {
    answerGraphql()

    const facts = await readNationalBudgetShareFacts(2024)

    expect(facts?.view.year).toBe(2024)
    expect(facts?.snapshot).toBe(SNAPSHOT)
    expect(facts?.now[TOTAL_ITEMS.spending]).toBe('727316168300.94974')
    expect(facts?.now[TOTAL_ITEMS.balance]).toBe('-152717412186.84975')
    // The page's own three reads (useOfficialTotals, useHundred spending and revenue), with its inputs, so a page
    // that has read them leaves the image nothing to read (review of Task 3, #5). Twelve items at most per request.
    const chunks = (ids: readonly string[]) => Array.from({ length: Math.ceil(ids.length / 12) }, (_, i) => ids.slice(i * 12, i * 12 + 12))
    const spendingIds = [TOTAL_ITEMS.spending, ...SPENDING_PARTS.filter((id) => id !== SAFE_SPENDING_ITEM)]
    const expected = [[TOTAL_ITEMS.revenue, TOTAL_ITEMS.spending, TOTAL_ITEMS.balance], ...chunks(spendingIds), ...chunks([TOTAL_ITEMS.revenue, ...REVENUE_PARTS])]
    const reads = gridReads()
    expect([...reads.map((read) => read.itemIds.join())].sort()).toEqual(expected.map((ids) => ids.join()).sort())
    for (const read of reads) expect(read).toMatchObject({ basis: 'FULL_YEAR', type: 'YEAR', dates: ['2023', '2024'], expectedSnapshot: SNAPSHOT })
  })

  it('reads SAFE from the v2 catalog and keeps it as a separate spending line', async () => {
    const v2: BudgetNationalCatalog = {
      ...catalog,
      execution: {
        ...catalog.execution,
        seriesItems: [{ itemId: SAFE_SPENDING_ITEM, section: 'EXPENDITURE', sourceLabel: 'cheltuieli aferente planului safe', relatedScopeItemId: null }],
      },
    }
    answerGraphql({ catalogRead: () => ({ budgetNationalCatalog: v2 }) })

    const facts = await readNationalBudgetShareFacts(2026)

    expect(gridReads().some((read) => read.itemIds.includes(SAFE_SPENDING_ITEM))).toBe(true)
    expect(facts?.now[SAFE_SPENDING_ITEM]).toBe('100000000')
    expect(facts?.now[TOTAL_ITEMS.spending]).toBe('600000000000')
  })

  it('reads the default year for a year the page does not offer', async () => {
    for (const asked of [undefined, 1990, 2031]) {
      vi.clearAllMocks()
      answerGraphql()
      const facts = await readNationalBudgetShareFacts(asked)
      expect(facts?.view.year).toBe(2025)
      expect(facts?.now[TOTAL_ITEMS.spending]).toBe(VALUES_2025[TOTAL_ITEMS.spending])
      expect(gridReads()[0]).toMatchObject({ basis: 'FULL_YEAR', type: 'YEAR', dates: ['2024', '2025'] })
    }
  })

  it('reads the year in progress from 1 January against the same months a year earlier', async () => {
    answerGraphql()

    const facts = await readNationalBudgetShareFacts(2026)

    expect(facts?.view).toMatchObject({ year: 2026, partial: true, label: '2026-09' })
    expect(facts?.now[TOTAL_ITEMS.spending]).toBe('600000000000')
    expect(gridReads()[0]).toMatchObject({ basis: 'YTD', type: 'MONTH', dates: ['2025-09', '2026-09'] })
  })

  it('opens the default year for a year without its 1 January population, as the page does', async () => {
    const later = { ...catalog, execution: { ...catalog.execution, coverage: { ...catalog.execution.coverage, lastMonth: '2027-02' } } }
    answerGraphql({ catalogRead: () => ({ budgetNationalCatalog: later }) })

    const facts = await readNationalBudgetShareFacts(2027)

    expect(facts?.view).toMatchObject({ year: 2026, partial: false })
    expect(gridReads()[0]).toMatchObject({ basis: 'FULL_YEAR', type: 'YEAR', dates: ['2025', '2026'] })
  })

  it('opens the default year for a full year the bulletins do not finish, as the page does', async () => {
    answerGraphql()

    const facts = await readNationalBudgetShareFacts(2012)

    expect(facts?.view.year).toBe(2025)
    expect(facts?.now[TOTAL_ITEMS.spending]).toBe(VALUES_2025[TOTAL_ITEMS.spending])
    expect([...new Set(gridReads().map((read) => read.dates.join()))]).toEqual(['2011,2012', '2024,2025'])
  })

  it('opens the default year for an unfinished year even when one of its lines reads fails (review of Task 4, #3)', async () => {
    answerGraphql({ failGrid: (input) => input.period.selection.dates.includes('2012') && input.itemIds.includes(REVENUE_PARTS[0]!) })

    const facts = await readNationalBudgetShareFacts(2012)

    expect(facts?.view.year).toBe(2025)
    expect(facts?.now[TOTAL_ITEMS.spending]).toBe(VALUES_2025[TOTAL_ITEMS.spending])
  })

  it('keeps the year without its lines when only a lines read fails: the totals stand alone', async () => {
    answerGraphql({ failGrid: (input) => input.itemIds.includes(SPENDING_PARTS[0]!) })

    const facts = await readNationalBudgetShareFacts(2025)

    expect(facts?.now[TOTAL_ITEMS.spending]).toBe(VALUES_2025[TOTAL_ITEMS.spending])
    expect(facts?.now[SPENDING_PARTS[0]!]).toBeUndefined()
    expect(nationalBudgetShareData({ facts: facts!, locale: 'ro' })).toMatchObject({ complete: false, figure: '809', hundred: null })
  })

  it('does not hold the totals for a lines read that does not answer: the lines are optional (final review, #4)', async () => {
    answerGraphql()
    const standard = vi.mocked(graphqlQuery).getMockImplementation()!
    vi.mocked(graphqlQuery).mockImplementation(((query: string, variables?: Record<string, unknown>, options?: { readonly operationName?: string; readonly signal?: AbortSignal }) => {
      const input = (variables as { input?: GridInput } | undefined)?.input
      const lines = options?.operationName === 'budgetNationalExecutionSeries' && input !== undefined && !input.itemIds.includes(TOTAL_ITEMS.balance)
      return lines
        ? new Promise((_resolve, reject) => {
            if (options?.signal?.aborted) reject(options.signal.reason)
            options?.signal?.addEventListener('abort', () => reject(options.signal?.reason))
          })
        : standard(query, variables, options as never)
    }) as typeof graphqlQuery)

    const started = Date.now()
    const facts = await readNationalBudgetShareFacts(2025, 1000)
    expect(facts?.now[TOTAL_ITEMS.spending]).toBe(VALUES_2025[TOTAL_ITEMS.spending])
    expect(facts?.now[SPENDING_PARTS[0]!]).toBeUndefined()
    // Inside the read's time: the lines get their own deadline (half of it here), and the year is incomplete.
    expect(Date.now() - started).toBeLessThan(800)
    expect(facts?.complete).toBe(false)
  })

  it('marks the year complete only when every read answered: a failed lines read leaves it incomplete (release pass, 3 Dec)', async () => {
    answerGraphql()
    expect((await readNationalBudgetShareFacts(2025))?.complete).toBe(true)
    vi.clearAllMocks()
    answerGraphql({ failGrid: (input) => input.itemIds.includes(SPENDING_PARTS[0]!) })
    expect((await readNationalBudgetShareFacts(2025))?.complete).toBe(false)
  })

  it('counts the optional reads time from the start of the read, the catalog included (post-final review, #2)', async () => {
    answerGraphql()
    const standard = vi.mocked(graphqlQuery).getMockImplementation()!
    vi.mocked(graphqlQuery).mockImplementation(((query: string, variables?: Record<string, unknown>, options?: { readonly operationName?: string; readonly signal?: AbortSignal }) => {
      const input = (variables as { input?: GridInput } | undefined)?.input
      if (options?.operationName === 'budgetNationalCatalog') return new Promise<void>((resolve) => setTimeout(resolve, 300)).then(() => standard(query, variables, options as never))
      const lines = options?.operationName === 'budgetNationalExecutionSeries' && input !== undefined && !input.itemIds.includes(TOTAL_ITEMS.balance)
      return lines
        ? new Promise((_resolve, reject) => {
            if (options?.signal?.aborted) reject(options.signal.reason)
            options?.signal?.addEventListener('abort', () => reject(options.signal?.reason))
          })
        : standard(query, variables, options as never)
    }) as typeof graphqlQuery)

    const started = Date.now()
    const facts = await readNationalBudgetShareFacts(2025, 1000)
    // Half the read's time (500 ms) from its start, not from after the 300 ms catalog read.
    expect(Date.now() - started).toBeLessThan(700)
    expect(facts?.complete).toBe(false)
  })

  it('fails when the API fails', async () => {
    answerGraphql({
      catalogRead: () => {
        throw new Error('API down')
      },
    })

    await expect(readNationalBudgetShareFacts(2025)).rejects.toThrow('API down')
    expect(gridReads()).toEqual([])
  })

  it('gives up at its deadline instead of holding the request open', async () => {
    vi.mocked(graphqlQuery).mockImplementation(((
      _query: string,
      _variables?: Record<string, unknown>,
      options?: { readonly signal?: AbortSignal },
    ) =>
      new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => reject(options.signal?.reason))
      })) as typeof graphqlQuery)

    await expect(readNationalBudgetShareFacts(2025, 10)).rejects.toThrow()
  })
})

describe('handleNationalBudgetShareImageRequest', () => {
  afterEach(() => vi.restoreAllMocks())
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47])

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('passes the asked year to the reads, and none for an unreadable one', async () => {
    const readFacts = vi.fn().mockResolvedValue(null)

    await handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png?an=2024'), { readFacts })
    await handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png?an=nope'), { readFacts })
    await handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png'), { readFacts })

    expect(readFacts.mock.calls).toEqual([[2024], [undefined], [undefined]])
  })

  it('serves a cacheable card and renders it once per snapshot, year and language', async () => {
    const render = vi.spyOn(ShareWorkerPool.prototype, 'run').mockResolvedValue(png)
    const facts = makeFacts({ snapshot: 'e1.render-once' })
    const readFacts = vi.fn().mockResolvedValue(facts)

    const first = await handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png?an=2025'), { readFacts })
    const second = await handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png'), { readFacts })
    const english = await handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png?lang=en'), { readFacts })

    for (const response of [first, second, english]) {
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toBe('image/png')
      expect(response.headers.get('cache-control')).toBe('public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400')
      expect(response.headers.get('cdn-cache-control')).toBe('max-age=3600, stale-while-revalidate=86400')
    }
    expect(render).toHaveBeenCalledTimes(2)
    expect(render.mock.calls[0]?.[0].data).toMatchObject({ name: 'Bugetul național', hundred: { line: 'Din 100 de lei cheltuiți în 2025' } })
    expect(render.mock.calls[1]?.[0].data).toMatchObject({ name: 'National budget', hundred: { line: 'Of every 100 lei spent in 2025' } })
  })

  it('serves a card drawn without one of its reads uncached, so the next request reads again (release pass, 3 Dec)', async () => {
    const render = vi.spyOn(ShareWorkerPool.prototype, 'run').mockResolvedValue(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))
    const readFacts = vi.fn(async () => makeFacts({ now: { [SPENDING_PARTS[0]!]: null }, complete: false }))
    const request = () => handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png?an=2024&lang=en'), { readFacts })
    expect((await request()).headers.get('cache-control')).toBe('no-store')
    await request()
    expect(readFacts).toHaveBeenCalledTimes(2)
    expect(render).toHaveBeenCalledTimes(2)
    render.mockRestore()
  })

  it('asks to come again, with the section card, when the API fails', async () => {
    answerGraphql({
      catalogRead: () => {
        throw new Error('API down')
      },
    })
    const render = vi.spyOn(ShareWorkerPool.prototype, 'run').mockResolvedValue(png)

    const response = await handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png?an=2025'))

    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('cdn-cache-control')).toBeNull()
    expect(render).not.toHaveBeenCalled()
  })

  it('asks to come again when the card could not be drawn', async () => {
    vi.spyOn(ShareWorkerPool.prototype, 'run').mockRejectedValue(new Error('no fonts'))
    const response = await handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png'), {
      readFacts: async () => makeFacts({ snapshot: 'e1.render-fails', now: { [TOTAL_ITEMS.spending]: '40000000' } }),
    })

    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('draws a real 1200 × 630 PNG with the Romanian letters', async () => {
    const response = await handleNationalBudgetShareImageRequest(new Request('https://transparenta.eu/national-budget/share-image.png?an=2025'), {
      readFacts: async () => makeFacts({ snapshot: 'e1.real-render', now: { [TOTAL_ITEMS.spending]: '50000000' } }),
    })
    const bytes = new Uint8Array(await response.arrayBuffer())
    const view = new DataView(bytes.buffer)

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('s-maxage')
    expect([...bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
    expect(view.getUint32(16)).toBe(1200)
    expect(view.getUint32(20)).toBe(630)
  }, 20_000)
})

describe('buildNationalBudgetShareImageResponseHeaders', () => {
  it('builds cacheable and fallback response headers', () => {
    expect(buildNationalBudgetShareImageResponseHeaders({ cacheable: true })).toMatchObject({
      'content-type': 'image/png',
      'cdn-cache-control': expect.stringContaining('max-age=3600'),
    })
    expect(buildNationalBudgetShareImageResponseHeaders({ cacheable: false })).toEqual({
      'content-type': 'image/png',
      'cache-control': 'no-store',
    })
  })
})
