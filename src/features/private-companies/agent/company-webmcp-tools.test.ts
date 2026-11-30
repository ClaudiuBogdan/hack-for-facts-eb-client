import { describe, expect, it, vi } from 'vitest'
import { isValidToolName } from '@/lib/webmcp/model-context'
import { toCompanyProcurementRead } from '../lib/company-procurement-read'
import { companyProcurement, companyProfile, financialYear } from '../lib/company-profile.fixture'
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

  it('says the payers are loading while the page reads them, never another view’s figures', async () => {
    const money = await run(buildCompanyWebMcpTools(context()), 'get_company_public_money')
    expect(money).toMatchObject({ status: 'ready', payers: { status: 'loading' } })
  })

  it('gives no direct-purchase fields when the API withholds them', async () => {
    const read = toCompanyProcurementRead(companyProcurement({ withheld: true }))
    const money = await run(buildCompanyWebMcpTools(context({ procurement: { status: 'ready', read } })), 'get_company_public_money')
    expect(money.payers).toMatchObject({ status: 'ready' })
    expect(money.payers).not.toHaveProperty('directPurchases')
  })

  it('switches the payments view through the page’s own URL state', async () => {
    const choose = vi.fn()
    const result = await run(buildCompanyWebMcpTools(context({ choose })), 'show_company_payments', { plati: 'achizitii-directe' })
    expect(choose).toHaveBeenCalledWith({ plati: 'achizitii-directe' })
    expect(result).toMatchObject({ url: 'https://transparenta.eu/companies/22202108?plati=achizitii-directe' })
    await expect(run(buildCompanyWebMcpTools(context({ choose })), 'show_company_payments', { plati: 'granturi' })).rejects.toThrow(/Invalid input/u)
  })
})
