import { describe, expect, it, vi } from 'vitest'
import { isValidToolName, type WebMcpTool } from '@/lib/webmcp/model-context'
import { analyticsSearchOf, queryOf, recordsViewOf, resolvePeriod, type AnalyticsSearch } from '../lib/analytics-model'
import { mapContractAward, type ContractAward } from '../lib/contract-award-model'
import { rawAward, RECORD_ID } from '../lib/contract-award.fixture'
import { NO_NAMES } from '../lib/direct-purchase-model'
import { SEAP_WHOLE_YEAR } from '../lib/direct-years'
import { mapReleasePurchase } from '../lib/direct-purchase-release'
import { rawReleaseDetail } from '../lib/direct-purchase-release.fixture'
import {
  buildProcurementAnalyticsTools,
  ProcurementRecordsInput,
  recordsSearchOf,
  type ProcurementAnalyticsToolsContext,
  type RecordsPageRead,
} from './procurement-analytics-webmcp-tools'
import { CEILING_AWARD, CLOSED_WITHHELD_PURCHASE, CORRECTED_PURCHASE, recordRow, recordsPage, STANDALONE_AWARD, WITHHELD_ROW } from './procurement-webmcp.fixture'
import { buildProcurementRecordTools, type ProcurementRecordToolsContext } from './procurement-webmcp-tools'

/**
 * The Procurement WebMCP tools (contract C11; webmcp-procurement-07): select a records list on `/procurement/analytics`
 * and read its first page as the page holds it; read the record a record page shows. Withheld suppliers stay withheld,
 * and every amount keeps its basis.
 */

const SITE = 'https://transparenta.eu'
const DIRECTIVES = /\b(you|should|must|always|never call|first use|call this)\b/iu

const run = (tools: readonly WebMcpTool[], name: string, input: Record<string, unknown> = {}) =>
  tools.find((tool) => tool.name === name)?.execute(input, { signal: new AbortController().signal }) as Promise<Record<string, unknown>>

function analyticsContext(strings: AnalyticsSearch, overrides: Partial<ProcurementAnalyticsToolsContext> = {}): ProcurementAnalyticsToolsContext {
  const query = queryOf(strings)
  return {
    siteUrl: SITE,
    locale: 'ro',
    addressLang: null,
    readHref: () => '/procurement/analytics?dupa=inregistrari',
    strings,
    query,
    view: recordsViewOf(strings, query),
    period: { from: '2024-01', to: '2024-12', throughCutoff: false, replaced: false, previous: { from: '2023-01', to: '2023-12' } },
    dataThrough: '2026-10',
    contractFloor: '2021-01-01',
    cutoffFailed: false,
    readFirstPage: () => ({ status: 'pending' }),
    navigate: vi.fn(async () => '/procurement/analytics?dupa=inregistrari'),
    ...overrides,
  }
}

const ready = (rows = [recordRow(), WITHHELD_ROW], overrides = {}): RecordsPageRead => ({ status: 'ready', data: recordsPage(rows, overrides), fetching: false })

function recordContext(state: Pick<ProcurementRecordToolsContext, 'kind' | 'read'> & Partial<ProcurementRecordToolsContext>): ProcurementRecordToolsContext {
  return { siteUrl: SITE, locale: 'ro', addressLang: null, id: 'x', ...state } as ProcurementRecordToolsContext
}

describe('the tools themselves', () => {
  it('offers a page action and two readers, with short names and descriptions of their own behavior only', () => {
    const analytics = buildProcurementAnalyticsTools(analyticsContext({}))
    const record = buildProcurementRecordTools(recordContext({ kind: 'contract-award', read: { status: 'loading' } }))
    expect(analytics.map((tool) => tool.name)).toEqual(['select_procurement_records', 'get_procurement_records'])
    expect(record.map((tool) => tool.name)).toEqual(['get_procurement_record'])
    for (const tool of [...analytics, ...record]) {
      expect(isValidToolName(tool.name)).toBe(true)
      expect(tool.name.length).toBeLessThanOrEqual(30)
      expect(tool.description.length).toBeLessThanOrEqual(500)
      expect(tool.description).not.toMatch(DIRECTIVES)
      expect(tool.title).toBeTruthy()
    }
    // The action changes the page: no read-only hint. The readers carry SEAP's own names.
    expect(analytics[0]?.annotations).toBeUndefined()
    expect(analytics[1]?.annotations).toEqual({ readOnlyHint: true, untrustedContentHint: true })
    expect(record[0]?.annotations).toEqual({ readOnlyHint: true, untrustedContentHint: true })
  })
})

describe('select_procurement_records', () => {
  it('writes the page’s own address: the population, the parties, the period, the records list on its first page', () => {
    expect(recordsSearchOf({ type: 'contract-awards', supplierCui: 'RO14837428', year: 2024 })).toEqual({ tip: 'contracte', perioada: 2024, furnizor: 14837428, dupa: 'inregistrari' })
    expect(recordsSearchOf({ type: 'direct-purchases', buyerCui: '4305857', fromMonth: '2025-01', toMonth: '2025-06', order: 'newest' })).toEqual({
      perioada: '2025-01..2025-06',
      cumparator: 4305857,
      dupa: 'inregistrari',
      ordine: 'data',
    })
    // The page reads the address back as the same question, grouped as its records.
    const search = recordsSearchOf({ type: 'framework-agreements', buyerCui: '4305857', supplierCui: '14837428' })
    const query = queryOf(analyticsSearchOf(search))
    expect(query).toMatchObject({ tip: 'acorduri', dupa: { axis: 'inregistrari' }, filters: { cumparator: { values: ['4305857'] }, furnizor: { values: ['14837428'] } } })
    expect(recordsViewOf(analyticsSearchOf(search), query)).toEqual({ sort: 'date_desc', page: 1 })
  })

  it('moves the page through its router and returns the new address', async () => {
    const navigate = vi.fn(async () => '/procurement/analytics?tip=contracte&perioada=2024&furnizor=14837428&dupa=inregistrari')
    const out = await run(buildProcurementAnalyticsTools(analyticsContext({}, { navigate })), 'select_procurement_records', { type: 'contract-awards', supplierCui: '14837428', year: 2024 })
    expect(navigate).toHaveBeenCalledWith({ tip: 'contracte', perioada: 2024, furnizor: 14837428, dupa: 'inregistrari' })
    expect(out).toEqual({ status: 'navigated', url: `${SITE}/procurement/analytics?tip=contracte&perioada=2024&furnizor=14837428&dupa=inregistrari`, type: 'contract-awards' })
  })

  it('refuses an input it cannot use, naming the field, and moves nothing', async () => {
    const navigate = vi.fn(async () => '')
    const tools = buildProcurementAnalyticsTools(analyticsContext({}, { navigate }))
    await expect(run(tools, 'select_procurement_records', { type: 'framework-agreements', order: 'value' })).rejects.toThrow(/order value is not offered/u)
    await expect(run(tools, 'select_procurement_records', { type: 'contract-awards', fromMonth: '2024-01' })).rejects.toThrow(/fromMonth give both/u)
    await expect(run(tools, 'select_procurement_records', { type: 'contract-awards', year: 2024, fromMonth: '2024-01', toMonth: '2024-02' })).rejects.toThrow(/year give a year/u)
    await expect(run(tools, 'select_procurement_records', { type: 'contract-awards', buyerCui: 'Primăria Cluj' })).rejects.toThrow(/buyerCui must be a fiscal code/u)
    await expect(run(tools, 'select_procurement_records', { type: 'contract-awards', cpv: '45' })).rejects.toThrow(/Invalid input/u)
    expect(navigate).not.toHaveBeenCalled()
    expect(ProcurementRecordsInput.safeParse({ type: 'direct-purchases', fromMonth: '2006-12', toMonth: '2007-02' }).success).toBe(false)
  })
})

describe('get_procurement_records', () => {
  const RECORDS = { dupa: 'inregistrari', perioada: '2024' }

  it('reads only the records list: a grouped answer, a later page and a failed cutoff read no rows', async () => {
    const readFirstPage = vi.fn(() => ready())
    expect(await run(buildProcurementAnalyticsTools(analyticsContext({}, { readFirstPage })), 'get_procurement_records')).toMatchObject({ status: 'not-records-view', groupedBy: 'categorie' })
    // A later page is a signed-in reader's: never read, whatever the page holds.
    expect(await run(buildProcurementAnalyticsTools(analyticsContext({ ...RECORDS, pagina: '2' }, { readFirstPage })), 'get_procurement_records')).toMatchObject({ status: 'later-page-not-returned', page: 2 })
    expect(await run(buildProcurementAnalyticsTools(analyticsContext(RECORDS, { readFirstPage, cutoffFailed: true })), 'get_procurement_records')).toMatchObject({ status: 'error' })
    expect(readFirstPage).not.toHaveBeenCalled()
  })

  it('says loading, error and abstained apart, with no rows', async () => {
    const out = async (read: RecordsPageRead) => run(buildProcurementAnalyticsTools(analyticsContext(RECORDS, { readFirstPage: () => read })), 'get_procurement_records')
    expect(await out({ status: 'pending' })).toMatchObject({ status: 'loading' })
    expect(await out({ status: 'error' })).toMatchObject({ status: 'error' })
    expect(await out({ status: 'ready', data: recordsPage([], { abstained: true, total: null }), fetching: false })).toMatchObject({ status: 'abstained' })
    for (const read of [{ status: 'pending' }, { status: 'error' }] as const) expect(await out(read)).not.toHaveProperty('rows')
  })

  const readPeriod = async (tip: string, perioada: string, contractFloor: string | null, read = ready([], { total: 0 })) => {
    const strings = { ...RECORDS, tip, perioada }
    const period = resolvePeriod(queryOf(strings).period, '2026-10')
    const context = analyticsContext(strings, { period, contractFloor, readFirstPage: () => read, readHref: () => '/procurement/analytics?' + new URLSearchParams(strings).toString() })
    return run(buildProcurementAnalyticsTools(context), 'get_procurement_records')
  }

  it.each([
    ['directe', '2017', '2010-01-01', 'before-comparable-direct-purchases'],
    ['contracte', '2020', '2021-01-01', 'before-award-coverage'],
    ['acorduri', '2022-01..2022-04', '2022-05-12', 'before-award-coverage'],
  ] as const)('does not turn a gap in %s into zero', async (tip, period, floor, caveat) => {
    const result = await readPeriod(tip, period, floor)
    expect(result).toMatchObject({ status: 'ready', outcome: 'coverage-incomplete', totalRecords: null, rows: [], caveats: expect.arrayContaining([caveat]) })
  })

  it('keeps a visible 2017 direct purchase even though comparable records start in 2018', async () => {
    const read = ready([recordRow({ date: '2017-05-29', value: null })], { total: 1 })
    expect(await readPeriod('directe', '2017', null, read)).toMatchObject({
      status: 'ready', outcome: 'records', totalRecords: null, source: { directComparableFromYear: 2018, contractFloor: null },
      rows: [{ date: '2017-05-29', valueRon: null }],
      caveats: ['before-comparable-direct-purchases', 'records-may-include-refused-or-unconfirmed'],
    })
  })

  it('keeps loading, errors and abstentions distinct before the comparison year', async () => {
    const readFirstPage = vi.fn((): RecordsPageRead => ({ status: 'error' }))
    const strings = { ...RECORDS, perioada: '2017' }
    const context = analyticsContext(strings, { period: null, readFirstPage })
    expect(await run(buildProcurementAnalyticsTools(context), 'get_procurement_records')).toMatchObject({ status: 'loading' })
    expect(readFirstPage).not.toHaveBeenCalled()
    expect(await readPeriod('directe', '2017', null, { status: 'pending' })).toMatchObject({ status: 'loading' })
    expect(await readPeriod('directe', '2017', null, { status: 'error' })).toMatchObject({ status: 'error' })
    expect(await readPeriod('directe', '2017', null, ready([], { abstained: true }))).toMatchObject({ status: 'abstained' })
  })

  it('keeps recent totals when the page uses its fallback year and no exact award date', async () => {
    const read = ready([recordRow()], { total: 1 })
    expect(await readPeriod('contracte', '2025', null, read)).toMatchObject({ source: { contractFloor: null }, totalRecords: 1, outcome: 'records' })
  })

  it('explains why counts differ in the first months of 2018', async () => {
    const note = 'early-2018-records-count-products-separately'
    expect((await readPeriod('directe', '2018-03..2018-04', null))['caveats']).toContain(note)
    expect((await readPeriod('directe', '2018-04..2018-06', null))['caveats']).not.toContain(note)
  })

  it('distinguishes partial periods from measured zero, including the first day of a month', async () => {
    expect(await readPeriod('contracte', '2021-05..2021-05', '2021-05-03')).toMatchObject({
      status: 'ready', totalRecords: null, caveats: expect.arrayContaining(['before-award-coverage']),
    })
    for (const result of [await readPeriod('directe', '2018', null), await readPeriod('acorduri', '2021-05..2021-05', '2021-05-01')]) {
      expect(result).toMatchObject({ status: 'ready', outcome: 'none-listed', totalRecords: 0 })
    }
  })

  it('keeps visible rows in a partial period, with no total for the whole window', async () => {
    const read = ready([{ ...recordRow(), date: '2018-01-04' }], { total: 1 })
    expect(await readPeriod('directe', '2017-12..2018-01', null, read)).toMatchObject({
      outcome: 'records', totalRecords: null, rows: [{ date: '2018-01-04' }], caveats: expect.arrayContaining(['before-comparable-direct-purchases']),
    })
  })

  it('does not invent a first day when the award cutoff is unknown', async () => {
    expect(await readPeriod('contracte', '2010', null)).toMatchObject({
      source: { contractFloor: null }, totalRecords: null, caveats: expect.arrayContaining(['publication-start-unknown']),
    })
  })

  it('reports the resolved months after the data cutoff without calling them unpublished', async () => {
    expect(await readPeriod('directe', '2099', null)).toMatchObject({ totalRecords: 0, question: { period: { replacedWithRecentMonths: true } }, caveats: ['period-after-data-recent-months-shown'] })
  })

  it('keeps an unread range out of applied filters and retains the direct purchase caveat', async () => {
    const context = analyticsContext({ ...RECORDS, valoare: '5' }, { readFirstPage: () => ready() })
    expect(await run(buildProcurementAnalyticsTools(context), 'get_procurement_records')).toMatchObject({
      question: { otherFilters: [], unreadParams: [{ param: 'valoare', value: '5' }] },
      caveats: ['total-records-may-include-refused-or-unconfirmed-counted-total-not-given'],
    })
  })

  it('lists the first page as the list shows it: a withheld supplier with no name or code, values with their basis', async () => {
    const out = await run(buildProcurementAnalyticsTools(analyticsContext(RECORDS, { readFirstPage: () => ready([recordRow(), WITHHELD_ROW], { total: 120 }) })), 'get_procurement_records')
    expect(out).toMatchObject({
      status: 'ready',
      outcome: 'records',
      question: { type: 'direct-purchases', period: { from: '2024-01', to: '2024-12' }, order: 'value', otherFilters: [], unreadParams: [] },
      source: { name: 'SEAP', dataThrough: '2026-10', contractFloor: null },
      valueBasis: 'counted-direct-purchase-value-ron-excluding-vat',
      totalRecords: 120,
      laterPages: 'sign-in-required',
      refreshing: false,
      // 120 records match; how many of them carry the value is not in this answer.
      caveats: ['total-records-may-include-refused-or-unconfirmed-counted-total-not-given'],
    })
    expect(out['rows']).toEqual([
      {
        recordId: 'b'.repeat(64),
        url: `${SITE}/procurement/direct-acquisitions/${'b'.repeat(64)}`,
        detailsPending: false,
        title: 'Aranjamente florale',
        buyer: 'Banca Nationala a Romaniei',
        supplier: { name: 'FLORARIA IRIS SRL', withheld: false },
        date: '2025-06-02',
        valueRon: 12500,
      },
      expect.objectContaining({ recordId: 'c'.repeat(64), supplier: { name: null, withheld: true }, valueRon: 900 }),
    ])
    // No code is said for any supplier: the list prints none.
    expect(JSON.stringify(out)).not.toContain('14837428')
  })

  it('returns at most 25 rows, and says when there are no later pages', async () => {
    const rows = Array.from({ length: 30 }, (_, index) => recordRow({ id: `r${index}`, href: `/procurement/direct-acquisitions/r${index}` }))
    const out = await run(buildProcurementAnalyticsTools(analyticsContext(RECORDS, { readFirstPage: () => ready(rows, { total: 25 }) })), 'get_procurement_records')
    expect((out['rows'] as unknown[]).length).toBe(25)
    expect(out['laterPages']).toBe('none')
  })

  it('says nothing of refused records under a value range: that filter keeps the counted ones alone', async () => {
    const strings = { ...RECORDS, valoare: '1000..5000' }
    expect(queryOf(strings).valoare).toEqual({ min: 1000, max: 5000 })
    expect(await run(buildProcurementAnalyticsTools(analyticsContext(strings, { readFirstPage: () => ready() })), 'get_procurement_records')).toMatchObject({ caveats: [] })
  })

  it('keeps an unknown number of records apart from none: a full first page does not end the list', async () => {
    const full = Array.from({ length: 25 }, (_, index) => recordRow({ id: `r${index}`, href: `/procurement/direct-acquisitions/r${index}` }))
    const out = async (rows: typeof full) => run(buildProcurementAnalyticsTools(analyticsContext(RECORDS, { readFirstPage: () => ready(rows, { total: null }) })), 'get_procurement_records')
    expect(await out(full)).toMatchObject({ totalRecords: null, laterPages: 'unknown' })
    expect(await out(full.slice(0, 3))).toMatchObject({ totalRecords: null, laterPages: 'none' })
  })

  it('tells an agent what the total is, before it reads one', () => {
    const { description } = buildProcurementAnalyticsTools(analyticsContext(RECORDS)).find(({ name }) => name === 'get_procurement_records')!
    expect(description).toMatch(/totalRecords[^.]*not purchases made/u)
    expect(description).toMatch(/null when unknown/u)
    // The list has one mark for a supplier that is withheld and for a purchase with none recorded.
    expect(description).toMatch(/withheld:true: withheld or none recorded/u)
  })

  it('lists no amount for a framework agreement (a ceiling is not spend), and says what a joint award leaves out', async () => {
    const strings = { tip: 'acorduri', furnizor: '14837428', dupa: 'inregistrari' }
    const row = recordRow({ id: RECORD_ID, href: null, value: 9_000_000, supplier: { cui: '14837428', name: 'CONSTRUCT TEST SRL', displayKind: 'company' } })
    const out = await run(buildProcurementAnalyticsTools(analyticsContext(strings, { readFirstPage: () => ready([row]) })), 'get_procurement_records')
    expect(out).toMatchObject({ valueBasis: 'none-listed-framework-ceiling-is-not-spend', caveats: ['joint-award-member-shares-unavailable'], question: { type: 'framework-agreements', order: 'newest', supplierCui: '14837428' } })
    expect(out['rows']).toEqual([expect.objectContaining({ recordId: RECORD_ID, url: null, valueRon: null })])
  })

  it('never reads an empty list under a supplier as „none": a withheld code matches no record', async () => {
    const out = await run(buildProcurementAnalyticsTools(analyticsContext({ ...RECORDS, furnizor: '99999999' }, { readFirstPage: () => ready([], { total: 0 }) })), 'get_procurement_records')
    expect(out).toMatchObject({ status: 'ready', outcome: 'none-listed', rows: [], caveats: ['supplier-scope-empty-may-be-withheld'] })
  })

  it('says a refreshing list, a period after the data, an order the API withheld, and keeps the address’s language', async () => {
    const out = await run(
      buildProcurementAnalyticsTools(
        analyticsContext(RECORDS, {
          addressLang: 'ro',
          locale: 'en',
          period: { from: '2025-11', to: '2026-10', throughCutoff: true, replaced: true, previous: { from: '2024-11', to: '2025-10' } },
          readFirstPage: () => ({ status: 'ready', data: recordsPage([recordRow()], { valueOrderWithheld: true }), fetching: true }),
        }),
      ),
      'get_procurement_records',
    )
    expect(out).toMatchObject({ refreshing: true, caveats: ['value-order-withheld-newest-first', 'period-after-data-recent-months-shown', 'total-records-may-include-refused-or-unconfirmed-counted-total-not-given'], question: { period: { replacedWithRecentMonths: true } } })
    expect((out['rows'] as { url: string }[])[0]?.url).toBe(`${SITE}/procurement/direct-acquisitions/${'b'.repeat(64)}?lang=ro`)
  })

  it('names the address values the page could not use, and the filters a selection would turn off', async () => {
    const out = await run(buildProcurementAnalyticsTools(analyticsContext({ ...RECORDS, cpv: '45', judet: 'ZZZ' }, { readFirstPage: () => ready() })), 'get_procurement_records')
    expect(out['question']).toMatchObject({ otherFilters: ['cpv'], unreadParams: [{ param: 'judet', value: 'ZZZ' }] })
  })
})

describe('get_procurement_record', () => {
  it('reads a standalone award: its awarded value with VAT as stated, never a payment, and its SEAP notice', async () => {
    const out = await run(buildProcurementRecordTools(recordContext({ kind: 'contract-award', id: RECORD_ID, read: { status: 'ready', award: STANDALONE_AWARD } })), 'get_procurement_record')
    expect(out).toMatchObject({
      status: 'ready',
      type: 'contract-award',
      recordId: RECORD_ID,
      url: `${SITE}/procurement/contract-awards/${RECORD_ID}`,
      contractKind: 'standalone',
      title: 'Reabilitare școala gimnazială nr. 2',
      cpvCode: '45214200-2',
      buyer: { kind: 'institution', label: 'ORAȘUL OTOPENI', cui: null, url: `${SITE}/procurement/institutions/4364446?year=2024` },
      winners: [{ kind: 'company', label: 'CONSTRUCT TEST SRL', cui: null, url: `${SITE}/procurement/suppliers/14837428?year=2024` }],
      consortium: false,
      awardDate: '2024-03-08',
      noticeNumber: 'CAN1123456',
      offersReceived: 4,
      offersNote: null,
      amount: { basis: 'awarded-value', valueRon: 1250000.5, publishedCurrency: 'RON', vat: 'not-stated', inTotals: true, isPayment: false },
      latestPriceChange: null,
      lots: { total: 1, truncated: false, rows: [{ estimatedValue: 1300000, currency: 'RON' }] },
      source: { name: 'SEAP', url: 'https://www.e-licitatie.ro/pub/notices/contract-award-notices/view/100234', dataAsOf: '2026-11-20' },
    })
  })

  it('opens the buyer and the winner on the award’s year, where their pages have it, in the reader’s language', async () => {
    const winner = STANDALONE_AWARD.winners[0]!
    const urls = async (award: ContractAward, locale: 'ro' | 'en' = 'ro') => {
      const out = (await run(buildProcurementRecordTools(recordContext({ kind: 'contract-award', locale, read: { status: 'ready', award } })), 'get_procurement_record')) as unknown as {
        buyer: { url: string }
        winners: readonly { url: string | null }[]
      }
      return [out.buyer.url, out.winners[0]!.url]
    }
    const outside = { ...STANDALONE_AWARD, winners: [{ ...winner, disclosed: false }] }
    expect(await urls(outside)).toEqual([`${SITE}/procurement/institutions/4364446?year=2024`, `${SITE}/procurement/contract-awards/winners/14837428?year=2024`])
    expect(await urls(STANDALONE_AWARD, 'en')).toEqual([`${SITE}/procurement/institutions/4364446?year=2024&lang=en`, `${SITE}/procurement/suppliers/14837428?year=2024&lang=en`])
    // A supplier's page starts in 2018; the institution's and the winner's lists go further back.
    expect(await urls({ ...STANDALONE_AWARD, awardDay: '2017-03-08' })).toEqual([`${SITE}/procurement/institutions/4364446?year=2017`, `${SITE}/procurement/suppliers/14837428`])
    expect(await urls({ ...outside, awardDay: '2017-03-08' })).toEqual([`${SITE}/procurement/institutions/4364446?year=2017`, `${SITE}/procurement/contract-awards/winners/14837428?year=2017`])
    // No page goes past the year after the last whole one.
    expect(await urls({ ...STANDALONE_AWARD, awardDay: `${SEAP_WHOLE_YEAR + 2}-01-04` })).toEqual([`${SITE}/procurement/institutions/4364446`, `${SITE}/procurement/suppliers/14837428`])
    // No day, no year.
    expect(await urls({ ...STANDALONE_AWARD, awardDay: null })).toEqual([`${SITE}/procurement/institutions/4364446`, `${SITE}/procurement/suppliers/14837428`])
  })

  it('says that the offers are for all the lots only beside a number of them', async () => {
    const lots = [1, 2].map((lotOrder) => ({ ...rawAward().award.lots[0]!, lotOrder }))
    const read = (offersReceived: number | null) =>
      run(
        buildProcurementRecordTools(recordContext({ kind: 'contract-award', read: { status: 'ready', award: mapContractAward(rawAward({ record: { offersReceived }, lots }).award) } })),
        'get_procurement_record',
      )
    expect(await read(38)).toMatchObject({ offersReceived: 38, offersNote: 'Numărul e pentru toate loturile împreună.' })
    expect(await read(null)).toMatchObject({ offersReceived: null, offersNote: null })
  })

  it('reads a framework agreement’s amount as its ceiling, a consortium’s whole, and a masked winner by the label the page prints', async () => {
    const out = await run(buildProcurementRecordTools(recordContext({ kind: 'contract-award', read: { status: 'ready', award: CEILING_AWARD } })), 'get_procurement_record')
    expect(out).toMatchObject({
      contractKind: 'framework-agreement',
      consortium: true,
      amount: { basis: 'framework-ceiling', valueRon: 9000000, vat: 'excluded', wholeContractOfConsortium: true, isPayment: false },
      winners: [
        { kind: 'company', label: 'CONSTRUCT TEST SRL' },
        { kind: 'masked-person', label: 'Ion P*** PFA (CUI 30111222)', cui: '30111222', url: null },
      ],
    })
  })

  it('gives agents the SEAP page or no address, never an api-pub read (owner, 5 Dec 2026)', async () => {
    const withPage = mapContractAward(rawAward({ record: { sourceUrl: 'https://e-licitatie.ro/api-pub/C_PUBLIC_CANotice/get/100245309' } }).award)
    const noPage = mapContractAward(rawAward({ record: { sourceUrl: 'https://e-licitatie.ro/api-pub/NoticeCommon/GetCANoticeList/' } }).award)
    const purchase = mapReleasePurchase(rawReleaseDetail({ sourceUrl: 'https://e-licitatie.ro/api-pub/files/acq/abc' }), NO_NAMES)
    const tools = (read: ProcurementRecordToolsContext['read'], kind: 'contract-award' | 'direct-purchase') => buildProcurementRecordTools(recordContext({ kind, read } as ProcurementRecordToolsContext))
    expect((await run(tools({ status: 'ready', award: withPage }, 'contract-award'), 'get_procurement_record'))['source']).toMatchObject({
      url: 'https://e-licitatie.ro/pub/notices/ca-notices/view-c/100245309',
    })
    expect((await run(tools({ status: 'ready', award: noPage }, 'contract-award'), 'get_procurement_record'))['source']).toMatchObject({ name: 'SEAP', url: null })
    expect((await run(tools({ status: 'ready', purchase }, 'direct-purchase'), 'get_procurement_record'))['source']).toMatchObject({ name: 'SEAP', kind: 'none', url: null })
  })

  it('reads a counted purchase at its correction, with the portal’s reported value apart', async () => {
    const out = await run(buildProcurementRecordTools(recordContext({ kind: 'direct-purchase', read: { status: 'ready', purchase: CORRECTED_PURCHASE } })), 'get_procurement_record')
    expect(out).toMatchObject({
      type: 'direct-purchase',
      seapCode: 'DA37709621',
      isPurchase: true,
      titleIsCategoryLabel: true,
      amount: { basis: 'corrected-value-ron-excluding-vat', valueRon: 3150, reportedValue: 3150000, reportedBasis: 'currency-and-vat-unconfirmed', inTotals: true, rule: 'quantity_unit_mix', isPayment: false },
      source: { kind: 'page', url: 'https://e-licitatie.ro/pub/direct-acquisition/view/120000001' },
    })
  })

  it('reads a closed record: no purchase, its reported offer out of totals, its natural-person supplier withheld', async () => {
    const out = await run(buildProcurementRecordTools(recordContext({ kind: 'direct-purchase', read: { status: 'ready', purchase: CLOSED_WITHHELD_PURCHASE } })), 'get_procurement_record')
    expect(out).toMatchObject({
      status: 'ready',
      outcome: 'refused',
      isPurchase: false,
      buyer: { cui: '361684', withheld: null },
      supplier: { name: null, cui: null, withheld: 'natural-person' },
      amount: { basis: 'reported-value-not-counted', valueRon: null, reportedValue: 40000, reportedBasis: 'currency-and-vat-unconfirmed', inTotals: false, notCountedReason: 'not_accepted', isPayment: false },
    })
  })

  it('never labels a separate unverified or reported amount as confirmed lei', async () => {
    const legacy = { ...CORRECTED_PURCHASE, money: null, value: null, unverifiedValue: 20, estimate: 10 }
    for (const purchase of [legacy, CORRECTED_PURCHASE, CLOSED_WITHHELD_PURCHASE]) {
      const out = await run(buildProcurementRecordTools(recordContext({ kind: 'direct-purchase', read: { status: 'ready', purchase } })), 'get_procurement_record')
      expect(out['amount']).not.toHaveProperty('reportedValueRon')
      expect(out['amount']).not.toHaveProperty('unverifiedValueRon')
      if (purchase === legacy) expect(out['amount']).toMatchObject({ basis: null, valueRon: null, unverifiedValue: 20, unverifiedBasis: 'failed-value-checks', estimateRon: 10 })
    }
  })

  it('distinguishes a legacy offer from a checked purchase and an unknown outcome', async () => {
    const legacy = { ...CLOSED_WITHHELD_PURCHASE, money: null, value: 30, unverifiedValue: null }
    for (const [outcome, basis, made] of [
      [legacy.outcome, 'offer-ron-excluding-vat', false],
      [CORRECTED_PURCHASE.outcome, 'checked-value-ron-excluding-vat', true],
      [{ kind: 'unknown' }, 'seap-value-ron-excluding-vat', null],
    ] as const) {
      const purchase = { ...legacy, outcome }
      const out = await run(buildProcurementRecordTools(recordContext({ kind: 'direct-purchase', read: { status: 'ready', purchase } })), 'get_procurement_record')
      expect(out['amount']).toMatchObject({ basis, valueRon: 30, unverifiedBasis: null, isPayment: false })
      expect(out['isPurchase']).toBe(made)
    }
  })

  it('says a record not found, not published yet, not served now or loading, with nothing else', async () => {
    const award = (read: ProcurementRecordToolsContext['read']) => run(buildProcurementRecordTools(recordContext({ kind: 'contract-award', id: RECORD_ID, read } as ProcurementRecordToolsContext)), 'get_procurement_record')
    expect(await award({ status: 'not-found' })).toEqual({ status: 'not-found', type: 'contract-award', recordId: RECORD_ID })
    expect(await award({ status: 'not-published-yet', floor: '2021-01-01' })).toEqual({ status: 'not-published-yet', type: 'contract-award', recordId: RECORD_ID, publishedFrom: '2021-01-01' })
    expect(await award({ status: 'unavailable-now' })).toEqual({ status: 'unavailable-now', type: 'contract-award', recordId: RECORD_ID })
    expect(await run(buildProcurementRecordTools(recordContext({ kind: 'direct-purchase', id: 'd', read: { status: 'loading' } })), 'get_procurement_record')).toEqual({ status: 'loading', type: 'direct-purchase', recordId: 'd' })
  })

  it('keeps the address’s language on its links, an English reader’s otherwise', async () => {
    const out = await run(buildProcurementRecordTools(recordContext({ kind: 'contract-award', addressLang: 'ro', locale: 'en', read: { status: 'ready', award: STANDALONE_AWARD } })), 'get_procurement_record')
    expect(out['url']).toBe(`${SITE}/procurement/contract-awards/${RECORD_ID}?lang=ro`)
    const english = await run(buildProcurementRecordTools(recordContext({ kind: 'direct-purchase', locale: 'en', read: { status: 'ready', purchase: CORRECTED_PURCHASE } })), 'get_procurement_record')
    expect(english['url']).toBe(`${SITE}/procurement/direct-acquisitions/${'a'.repeat(64)}?lang=en`)
  })
})
