import { describe, expect, it, vi } from 'vitest'
import { isValidToolName } from '@/lib/webmcp/model-context'
import { toCompanyProcurementRead } from '../lib/company-procurement-read'
import { companyProcurement, companyProfile, financialYear, grainAnalytics } from '../lib/company-profile.fixture'
import { admittedQualification } from '../mocks/fixtures/qualification'
import { buildCompanyProfileModel } from '../lib/company-profile-model'
import { statusText } from '../lib/company-profile-text'
import { RECORD_ID, rawRow, rawWinnerAwards } from '@/features/procurement/lib/contract-award.fixture'
import { buildCompanyWebMcpTools, type CompanyWebMcpContext } from './company-webmcp-tools'

/**
 * The company profile's WebMCP tools (contract C11; owner's Q2: four tools): three read what the page shows, one
 * switches its payments view. Off for a closed company (PRIV-GC4D), and silent while the page shows no company.
 */

const OPEN = companyProfile({
  financials: [financialYear(2024, { turnover: 1_800_000, netProfit: 40_000, netLoss: 0, employees: 15, summary: null })],
  publicMoney: {
    totalRon: null,
    flowCount: 0,
    byFlowType: [
      { flowType: 'procurement_contract', totalRon: 514_500, count: 7 },
      { flowType: 'pnrr_commitment', totalRon: 900_000, count: 1 },
    ],
    byYear: [{ year: 2024, flowType: 'procurement_contract', totalRon: 514_500, count: 7 }],
  },
})
const CLOSED = { ...OPEN, registry: { ...OPEN.registry, profile: OPEN.registry.profile ? { ...OPEN.registry.profile, legalPersonEligibility: 'excluded' as const } : null } }

function context(overrides: Partial<CompanyWebMcpContext> = {}): CompanyWebMcpContext {
  return {
    cui: '22202108',
    locale: 'ro',
    siteUrl: 'https://transparenta.eu',
    shown: OPEN,
    procurement: { status: 'pending' },
    search: {},
    choose: vi.fn(),
    ...overrides,
  }
}

const run = (tools: ReturnType<typeof buildCompanyWebMcpTools>, name: string, input: Record<string, unknown> = {}) =>
  tools.find((tool) => tool.name === name)?.execute(input, { signal: new AbortController().signal }) as Promise<Record<string, unknown>>

describe('buildCompanyWebMcpTools', () => {
  it('offers four tools with valid names and short descriptions, the readers marked read-only', () => {
    const tools = buildCompanyWebMcpTools(context())
    expect(tools.map((tool) => tool.name)).toEqual(['get_company_summary', 'get_company_financials', 'get_company_public_money', 'show_company_payments'])
    for (const tool of tools) {
      expect(isValidToolName(tool.name)).toBe(true)
      expect(tool.description.length).toBeLessThanOrEqual(500)
    }
    expect(tools.slice(0, 3).every((tool) => tool.annotations?.readOnlyHint && tool.annotations.untrustedContentHint)).toBe(true)
  })

  it('describes SEAP buyers and awarded amounts in the page’s words, never as payers and payments', () => {
    const description = buildCompanyWebMcpTools(context()).find((tool) => tool.name === 'get_company_public_money')?.description
    expect(description).toContain('SEAP amounts are what was awarded, not what was paid')
    expect(description).toContain('counted separately')
    expect(description).not.toMatch(/who pays/iu)
  })

  it('registers no tools for a closed profile shown after client navigation', () => {
    expect(buildCompanyWebMcpTools(context({ shown: CLOSED }))).toEqual([])
  })

  it('answers nothing once the page shows no company', async () => {
    const tools = buildCompanyWebMcpTools(context({ shown: null }))
    // Registered for an open page, then the page hid the company (a withdrawn edition): the readers say so, with no figures.
    const registered = buildCompanyWebMcpTools(context())
    expect(tools).toEqual([])
    const hidden = buildCompanyWebMcpTools({ ...context(), shown: OPEN, readShown: () => null })
    expect(await run(hidden, 'get_company_summary')).toEqual({ status: 'unavailable' })
    expect(await run(hidden, 'get_company_financials')).toEqual({ status: 'unavailable' })
    expect(registered).toHaveLength(4)
  })

  it('summarises what the page shows, PNRR commitments apart', async () => {
    const summary = await run(buildCompanyWebMcpTools(context()), 'get_company_summary')
    expect(summary).toMatchObject({ status: 'ready', company: { cui: '22202108' }, latest: { year: 2024, turnover: 1_800_000, employees: 15 } })
    expect(summary.publicMoney).toMatchObject({ pnrrCommitments: { total: 900_000, count: 1 } })
    expect(JSON.stringify(summary)).not.toMatch(/organizationId|scopeKey|sourceSnapshotId/u)
  })

  it('lists every filed year', async () => {
    const financials = await run(buildCompanyWebMcpTools(context()), 'get_company_financials')
    expect(financials).toMatchObject({ status: 'ready', currency: 'RON', years: [{ year: 2024, turnover: 1_800_000, employees: 15 }] })
  })

  it('says the public money is loading or unreadable while the page’s own read of it is, never none', async () => {
    for (const [status, said] of [
      ['pending', 'loading'],
      ['failed', 'unreadable'],
    ] as const) {
      const tools = buildCompanyWebMcpTools(context({ money: { status } }))
      expect(await run(tools, 'get_company_public_money')).toEqual({ status: said })
      expect((await run(tools, 'get_company_summary')).publicMoney).toEqual({ status: said })
    }
    const ready = await run(buildCompanyWebMcpTools(context({ money: { status: 'ready', data: OPEN.publicMoney } })), 'get_company_public_money')
    expect(ready.status).toBe('ready')
  })

  it('says the payers are loading while the page reads them, never another view’s figures', async () => {
    const money = await run(buildCompanyWebMcpTools(context()), 'get_company_public_money')
    expect(money).toMatchObject({ status: 'ready', payers: { status: 'loading' } })
  })

  it('gives no direct-purchase list where the page has no tab for one', async () => {
    const read = toCompanyProcurementRead(companyProcurement())
    const money = await run(buildCompanyWebMcpTools(context({ procurement: { status: 'ready', read } })), 'get_company_public_money')
    expect(money.payers).toMatchObject({ status: 'ready' })
    expect(money.payers).not.toHaveProperty('directPurchases')
  })

  it('counts the records listed and those in the totals apart', async () => {
    const read = toCompanyProcurementRead(companyProcurement({ directAcquisition: grainAnalytics('direct_acquisition', { records: 121, withValue: 97 }) }))
    const money = await run(buildCompanyWebMcpTools(context({ procurement: { status: 'ready', read } })), 'get_company_public_money')
    expect((money.payers as { directPurchases: unknown }).directPurchases).toMatchObject({ count: 121, countInTotals: 97 })
  })

  it('links each newest record to its record page, a framework agreement with no amount (webmcp-procurement-07)', async () => {
    const buyer = { fiscalCode: '4364446', displayKind: 'authority', name: 'ORAȘUL OTOPENI' } as const
    const awards = rawWinnerAwards({
      rows: [
        { ...rawRow(), buyer },
        { ...rawRow({ recordId: 'e_licitatie:ca:100250:550030', contractKind: 'framework_agreement', valueKind: 'framework_ceiling', amountLei: '9000000.00', title: 'Acord-cadru reparații' }), buyer },
      ],
    })
    const read = toCompanyProcurementRead(companyProcurement({ contracts: awards }))
    const money = await run(buildCompanyWebMcpTools(context({ procurement: { status: 'ready', read } })), 'get_company_public_money')
    expect((money.payers as { contracts: unknown }).contracts).toMatchObject({
      status: 'ready',
      dataAsOf: '2026-11-20',
      newest: [
        { kind: 'contract-award', valueRon: 1250000.5, url: `https://transparenta.eu/procurement/contract-awards/${RECORD_ID}` },
        { kind: 'framework-agreement', valueRon: null, url: 'https://transparenta.eu/procurement/contract-awards/e_licitatie:ca:100250:550030' },
      ],
    })
    const english = await run(buildCompanyWebMcpTools(context({ locale: 'en', procurement: { status: 'ready', read } })), 'get_company_public_money')
    expect((english.payers as { contracts: { newest: { url: string }[] } }).contracts.newest[0]?.url).toBe(`https://transparenta.eu/procurement/contract-awards/${RECORD_ID}?lang=en`)
  })

  it('switches the payments view through the page’s own URL state, at the public-money band', async () => {
    const choose = vi.fn()
    const result = await run(buildCompanyWebMcpTools(context({ choose })), 'show_company_payments', { plati: 'achizitii-directe' })
    expect(choose).toHaveBeenCalledWith({ plati: 'achizitii-directe' })
    expect(result).toMatchObject({ url: 'https://transparenta.eu/companies/22202108?plati=achizitii-directe#bani-publici', shows: 'loading' })
    await expect(run(buildCompanyWebMcpTools(context({ choose })), 'show_company_payments', { plati: 'granturi' })).rejects.toThrow(/Invalid input/u)
  })

  it('reports the view the page shows, not the one asked, when it falls back', async () => {
    const contractsOnly = toCompanyProcurementRead(companyProcurement({ contracts: 'failed' }))
    const result = await run(buildCompanyWebMcpTools(context({ procurement: { status: 'ready', read: contractsOnly } })), 'show_company_payments', { plati: 'achizitii-directe' })
    expect(result).toMatchObject({ shows: 'contracte' })
    const none = toCompanyProcurementRead(companyProcurement())
    expect(await run(buildCompanyWebMcpTools(context({ procurement: { status: 'ready', read: none } })), 'show_company_payments', { plati: 'contracte' })).toMatchObject({ shows: null })
  })

  it('gives the period direct purchases are counted for: null before it, never zero, and none shown said as that', async () => {
    const money = (shown: boolean, rows: readonly [number, string, number][]) => ({
      totalRon: null,
      flowCount: 0,
      byFlowType: [...new Set(rows.map(([, flowType]) => flowType))].map((flowType) => ({ flowType, totalRon: 1_000, count: 1 })),
      byYear: rows.map(([year, flowType, totalRon]) => ({ year, flowType, totalRon, count: 1 })),
      directPurchases: { from: '2018-01-01', through: '2026-12-16', shown },
    })
    const tools = (publicMoney: ReturnType<typeof money>, procurement: CompanyWebMcpContext['procurement'] = { status: 'pending' }) =>
      buildCompanyWebMcpTools(context({ shown: companyProfile({ publicMoney }), procurement }))
    const period = { from: 2018, through: '2026-12-16', note: 'earlier years are not in the totals' }
    const some = tools(money(true, [[2016, 'procurement_contract', 500], [2025, 'direct_acquisition', 3_400]]))
    const answer = await run(some, 'get_company_public_money')
    expect(answer.directPurchasesPeriod).toEqual(period)
    expect(answer.byYear).toContainEqual(expect.objectContaining({ year: 2016, contracts: 500, directPurchases: null }))
    expect(answer.byYear).toContainEqual(expect.objectContaining({ year: 2020, directPurchases: 0 }))
    expect(answer.byYear).toContainEqual(expect.objectContaining({ year: 2025, directPurchases: 3_400 }))

    const contracts = money(false, [[2016, 'procurement_contract', 500]])
    const none = tools(contracts, { status: 'ready', read: toCompanyProcurementRead(companyProcurement()) })
    expect((await run(none, 'get_company_public_money')).directPurchasesPeriod).toEqual({
      ...period,
      note: 'no direct purchases are shown for this company in this period; earlier years are not included',
    })
    // The list not read, or listing records of which none is counted: not said to be none.
    const listed = toCompanyProcurementRead(companyProcurement({ directAcquisition: grainAnalytics('direct_acquisition', { records: 1, withValue: 0 }) }))
    for (const procurement of [{ status: 'pending' }, { status: 'failed' }, { status: 'ready', read: listed }] as const) {
      expect((await run(tools(contracts, procurement), 'get_company_public_money')).directPurchasesPeriod).toEqual(period)
    }
    expect(JSON.stringify((await run(none, 'get_company_summary')).publicMoney)).not.toContain('direct_acquisition')
  })

  it('never calls an admitted profit the net result', async () => {
    const held = financialYear(2024, { turnover: 2_000_000, netProfit: 120_000, employees: 7, summary: null })
    const shown = companyProfile({ financials: [{ ...held, qualification: admittedQualification(held, { gross_loss: 'held_profile', net_loss: 'missing', net_result: 'held_profile' }) }] })
    const tools = buildCompanyWebMcpTools(context({ shown }))
    expect((await run(tools, 'get_company_financials')).years).toEqual([expect.objectContaining({ year: 2024, netResult: null, netProfit: 120_000 })])
    expect((await run(tools, 'get_company_summary')).latest).toMatchObject({ year: 2024, netResult: null, netProfit: 120_000 })
    const result = await run(buildCompanyWebMcpTools(context()), 'get_company_financials')
    expect(result.years).toEqual([expect.objectContaining({ year: 2024, netResult: 40_000 })])
    expect((result.years as readonly object[])[0]).not.toHaveProperty('netProfit')
  })

  it('gives no directPurchases field when no year has a direct purchase: never a row of zeros (CSEO-034)', async () => {
    const money = await run(buildCompanyWebMcpTools(context()), 'get_company_public_money')
    expect(money.byYear).toEqual([expect.objectContaining({ year: 2024, contracts: 514_500 })])
    expect(JSON.stringify(money.byYear)).not.toContain('directPurchases')
  })

  it('keeps a year whose PNRR payments add up to 0: records, not an empty year', async () => {
    const cancelled = { flowType: 'pnrr_payment', totalRon: 0, count: 2, knownCount: 2 }
    const shown = companyProfile({ publicMoney: { totalRon: null, flowCount: 0, byFlowType: [cancelled], byYear: [{ year: 2024, ...cancelled }] } })
    expect((await run(buildCompanyWebMcpTools(context({ shown })), 'get_company_public_money')).byYear).toEqual([expect.objectContaining({ year: 2024, other: 0 })])
  })

  it('gives an amount that was not published as null with its records, never 0, and the receipts without a year apart', async () => {
    const byYear = [
      { year: 2023, flowType: 'procurement_contract', totalRon: null, count: 3 },
      { year: 2024, flowType: 'procurement_contract', totalRon: 514_500, count: 7 },
      { year: 2024, flowType: 'pnrr_payment', totalRon: null, count: 2 },
      { year: 2025, flowType: 'direct_acquisition', totalRon: 0, count: 4 },
      { year: null, flowType: 'budget_execution', totalRon: 1_200, count: 1 },
      { year: null, flowType: 'budget_execution', totalRon: null, count: 2 },
    ]
    const shown = companyProfile({ publicMoney: { totalRon: null, flowCount: 0, byFlowType: [], byYear } })
    const money = await run(buildCompanyWebMcpTools(context({ shown })), 'get_company_public_money')
    expect(money.byYear).toEqual([
      expect.objectContaining({ year: 2023, contracts: null, directPurchases: 0, other: 0, recordsWithoutAmount: 3 }),
      expect.objectContaining({ year: 2024, contracts: 514_500, directPurchases: 0, other: null, recordsWithoutAmount: 2 }),
      expect.objectContaining({ year: 2025, contracts: 0, directPurchases: null, other: 0, recordsWithoutAmount: 4 }),
    ])
    expect(money.undated).toEqual({ amount: 1_200, records: 3, recordsWithoutAmount: 2 })
    // A sum of some records: those without an amount are counted beside it.
    const part = { flowType: 'pnrr_payment', totalRon: 125, count: 3, knownCount: 1 }
    const partly = await run(buildCompanyWebMcpTools(context({ shown: companyProfile({ publicMoney: { totalRon: null, flowCount: 0, byFlowType: [], byYear: [{ year: 2024, ...part }, { year: null, ...part }] } }) })), 'get_company_public_money')
    expect(partly.byYear).toEqual([expect.objectContaining({ year: 2024, other: 125, recordsWithoutAmount: 2 })])
    expect(partly.undated).toEqual({ amount: 125, records: 3, recordsWithoutAmount: 2 })
    // A stored 0 beside a count is no amount, also where the source counts it as one: the null and the number agree.
    const zero = { flowType: 'procurement_contract', totalRon: 0, count: 4, knownCount: 4 }
    const zeros = await run(buildCompanyWebMcpTools(context({ shown: companyProfile({ publicMoney: { totalRon: null, flowCount: 0, byFlowType: [], byYear: [{ year: 2024, ...zero }, { year: null, ...zero }] } }) })), 'get_company_public_money')
    expect(zeros.byYear).toEqual([expect.objectContaining({ year: 2024, contracts: null, recordsWithoutAmount: 4 })])
    expect(zeros.undated).toEqual({ amount: null, records: 4, recordsWithoutAmount: 4 })
    const whole = await run(buildCompanyWebMcpTools(context()), 'get_company_public_money')
    expect(whole).not.toHaveProperty('undated')
    expect((whole.byYear as readonly object[])[0]).not.toHaveProperty('recordsWithoutAmount')
  })

  it('says beside a number of direct purchases that it holds early 2018, and beside no other', async () => {
    const note = { countNote: expect.stringContaining('January to March 2018') }
    const purchases = async (minMonth: string) => {
      const analytics = grainAnalytics('direct_acquisition', { records: 121, withValue: 97 })
      const read = toCompanyProcurementRead(companyProcurement({ directAcquisition: { ...analytics, stats: { ...analytics.stats, minMonth, maxMonth: '2026-10' } } }))
      const money = await run(buildCompanyWebMcpTools(context({ procurement: { status: 'ready', read } })), 'get_company_public_money')
      return (money.payers as { directPurchases: object }).directPurchases
    }
    expect(await purchases('2018-02')).toMatchObject({ count: 121, ...note })
    expect(await purchases('2018-04')).not.toHaveProperty('countNote')
    const direct = (year: number) => ({ year, flowType: 'direct_acquisition', totalRon: 900, count: 9 })
    const receipts = async (year: number) => {
      const shown = companyProfile({ publicMoney: { totalRon: null, flowCount: 0, byFlowType: [{ flowType: 'direct_acquisition', totalRon: 900, count: 9 }], byYear: [direct(year)] } })
      return ((await run(buildCompanyWebMcpTools(context({ shown })), 'get_company_summary')).publicMoney as { receipts: readonly object[] }).receipts[0]
    }
    expect(await receipts(2018)).toMatchObject({ count: 9, ...note })
    expect(await receipts(2019)).not.toHaveProperty('countNote')
  })

  it('lists the years a company has only on the IFRS form, marked, as the page’s chart does', async () => {
    const shown = companyProfile({ financials: [], ifrsFormYears: [{ fiscalYear: 2014, publisher: 'mfp', turnover: '5000', netResult: '-100', employees: '7', sourceUrl: 'https://data.gov.ro/web_ir_an2014.txt' }] })
    const tools = buildCompanyWebMcpTools(context({ shown }))
    expect((await run(tools, 'get_company_financials')).years).toEqual([{ year: 2014, turnover: 5000, netResult: -100, employees: 7, publisher: 'Ministry of Finance', form: 'IFRS' }])
    expect(await run(tools, 'get_company_summary')).toMatchObject({ latest: null, latestNote: expect.stringContaining('get_company_financials') })
    expect(await run(buildCompanyWebMcpTools(context()), 'get_company_summary')).not.toHaveProperty('latestNote')
  })

  it('keeps PNRR commitments with no published value: a count, a null total, never "none"', async () => {
    const shown = companyProfile({
      publicMoney: { totalRon: null, flowCount: 0, byFlowType: [{ flowType: 'pnrr_commitment', totalRon: null, count: 2 }], byYear: [] },
    })
    const tools = buildCompanyWebMcpTools(context({ shown }))
    expect((await run(tools, 'get_company_summary')).publicMoney).toMatchObject({ pnrrCommitments: { total: null, count: 2 } })
    expect(await run(tools, 'get_company_public_money')).toMatchObject({ pnrrCommitments: { total: null, count: 2, listDay: null } })
  })

  it('dates PNRR commitments by the ministry’s list they come from', async () => {
    const shown = companyProfile({
      publicMoney: { totalRon: 900, flowCount: 1, byFlowType: [{ flowType: 'pnrr_commitment', totalRon: 900, count: 1 }], byYear: [], pnrrCommitmentsAsOf: '2026-03-01' },
    })
    const tools = buildCompanyWebMcpTools(context({ shown }))
    expect((await run(tools, 'get_company_summary')).publicMoney).toMatchObject({ pnrrCommitments: { count: 1, listDay: '2026-03-01' } })
    expect(await run(tools, 'get_company_public_money')).toMatchObject({ pnrrCommitments: { count: 1, listDay: '2026-03-01' } })
  })

  it('leaves the company’s first list out of the address, as the page’s toggle does', async () => {
    const choose = vi.fn()
    const read = toCompanyProcurementRead(companyProcurement({ contracts: 'failed' }))
    const result = await run(buildCompanyWebMcpTools(context({ choose, procurement: { status: 'ready', read } })), 'show_company_payments', { plati: 'contracte' })
    expect(choose).toHaveBeenCalledWith({ plati: undefined })
    expect(result).toMatchObject({ url: 'https://transparenta.eu/companies/22202108#bani-publici', shows: 'contracte' })
  })

  it('says the registry status as the page’s head chip does, with its ONRC code', async () => {
    const model = buildCompanyProfileModel(OPEN)
    const summary = await run(buildCompanyWebMcpTools(context()), 'get_company_summary')
    expect(summary.company).toMatchObject({ registryStatus: statusText(model), registryStatusCode: model.status.code })
  })

  it('names ANAF’s fiscal CAEN code as a source observation, never a main activity', async () => {
    const tools = buildCompanyWebMcpTools(context())
    const summary = await run(tools, 'get_company_summary')
    expect(summary.company).toMatchObject({ fiscalCaen: { code: '5610', source: 'ANAF' } })
    expect(summary.company).not.toHaveProperty('mainActivity')
    expect(tools.map((tool) => tool.description).join(' ')).not.toMatch(/main activity/iu)
  })
})
