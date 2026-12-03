import { describe, expect, it, vi } from 'vitest'
import { companyProfile, financialYear } from '@/features/private-companies/lib/company-profile.fixture'
import { legalFormName } from '@/features/private-companies/lib/company-legal-forms'
import { mockRegistryEvidence, MOCK_REGISTRY_ENVELOPE } from '@/features/private-companies/mocks/fixtures/registry'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import { translatorFor } from '@/lib/i18n'
import { companyShareModel, loadCompanyShare } from './company'

// The test setup stubs Lingui's runtime: a translator that tags each message with its language shows which one was asked.
vi.mock('@/lib/i18n', () => ({
  translatorFor: (locale: string) => ({ _: (descriptor: { readonly message?: string; readonly id?: string } | string) => `${locale}:${typeof descriptor === 'string' ? descriptor : (descriptor.message ?? descriptor.id)}` }),
}))

const NB = ' '
const SIGNAL = new AbortController().signal

/** An invented joint-stock company: no real person's or company's data. */
function profile(overrides: Partial<PrivateCompanyProfile> = {}): PrivateCompanyProfile {
  return companyProfile({
    cui: '22202108',
    legalName: 'FABRICA DE TEST SA',
    legalForm: 'SA',
    registry: mockRegistryEvidence({ identifier: 'J12/3094/2007', legalForm: 'SA', recordedDate: '2007-11-26', countyCode: 'CJ', uatSirutaCode: '55384', statusCodes: ['1048'] }),
    financials: [2019, 2020, 2021, 2022, 2023, 2024, 2025].map((year, index) =>
      financialYear(year, { turnover: 20_000_000_000 + index * 1_000_000_000, netProfit: year === 2025 ? 3_067_559_914 : 1_000_000, netLoss: 0, employees: year === 2025 ? 6701 : 7000 }),
    ),
    publicMoney: {
      totalRon: null,
      flowCount: 0,
      byFlowType: [
        { flowType: 'procurement_contract', totalRon: 514_500, count: 7 },
        { flowType: 'direct_acquisition', totalRon: 3_400, count: 2 },
        { flowType: 'pnrr_commitment', totalRon: 900_000, count: 1 },
      ],
      byYear: [
        { year: 2024, flowType: 'procurement_contract', totalRon: 514_500, count: 7 },
        { year: 2025, flowType: 'direct_acquisition', totalRon: 3_400, count: 2 },
      ],
    },
    ...overrides,
  })
}

describe('companyShareModel: what the open company page shows, in the request\'s language', () => {
  it('states the latest filed year as the page\'s figure row does', () => {
    const model = companyShareModel({ profile: profile(), locale: 'ro' })
    expect(model).toMatchObject({
      section: 'Firme',
      period: '2025',
      source: 'ANAF',
      title: 'Fabrica de Test SA',
      headline: { value: `26,00${NB}mld.${NB}lei`, label: 'cifra de afaceri în 2025' },
      series: { caption: 'Cifra de afaceri, an de an' },
    })
    expect(model?.subtitle?.startsWith(legalFormName('SA', (descriptor) => translatorFor('ro')._(descriptor))!)).toBe(true)
    expect(model?.series?.points).toHaveLength(7)
    expect(model?.figures).toEqual([
      { label: 'Profit net', value: `3,07${NB}mld.${NB}lei` },
      { label: 'Salariați', value: '6.701' },
      // The page's own figure: the published receipts it sums, named by its instruments, with their period.
      { label: 'Valori din contracte și achiziții directe', value: `517.900${NB}lei`, note: '2024–2025', wrap: true },
    ])
  })

  it('names a loss and a zero result as the page does, with the amount unsigned', () => {
    const loss = profile({ financials: [financialYear(2025, { turnover: 48_210_330, netProfit: 0, netLoss: 7_904_115, employees: 412 })] })
    const zero = profile({ financials: [financialYear(2025, { turnover: 48_210_330, netProfit: 0, netLoss: 0, employees: 412 })] })
    expect(companyShareModel({ profile: loss, locale: 'ro' })?.figures[0]).toEqual({ label: 'Pierdere netă', value: `7,90${NB}mil.${NB}lei` })
    expect(companyShareModel({ profile: zero, locale: 'ro' })?.figures[0]).toEqual({ label: 'Rezultat net', value: `0${NB}lei` })
  })

  it('serves the static image for anything the page does not open', () => {
    const closed = (registry: PrivateCompanyProfile['registry']) => companyShareModel({ profile: profile({ registry }), locale: 'ro' })
    for (const legalPersonEligibility of ['excluded', 'unresolved', null] as const) {
      expect(closed(mockRegistryEvidence({ identifier: 'J1/1/2007', legalForm: 'SA', recordedDate: null, countyCode: 'CJ', statusCodes: ['1048'], legalPersonEligibility })), String(legalPersonEligibility)).toBeNull()
    }
    expect(closed(mockRegistryEvidence({ identifier: 'J1/1/2007', legalForm: 'SA', recordedDate: null, countyCode: 'CJ', statusCodes: ['1048'] }, { ...MOCK_REGISTRY_ENVELOPE, state: 'withdrawn' } as typeof MOCK_REGISTRY_ENVELOPE))).toBeNull()
    expect(companyShareModel({ profile: null, locale: 'ro' })).toBeNull()
  })

  it('serves the static image without a turnover, or for an implausible span of years, without building the model', () => {
    expect(companyShareModel({ profile: profile({ financials: [financialYear(2025, { employees: 4 })] }), locale: 'ro' })).toBeNull()
    expect(companyShareModel({ profile: profile({ financials: [financialYear(1800, { turnover: 1 }), financialYear(2025, { turnover: 2 })] }), locale: 'ro' })).toBeNull()
  })

  it('speaks English only when asked', () => {
    const model = companyShareModel({ profile: profile(), locale: 'en' })
    expect(model).toMatchObject({ section: 'Companies', headline: { value: `26.00${NB}bn${NB}RON`, label: 'turnover in 2025' } })
    expect(model?.subtitle?.startsWith(legalFormName('SA', (descriptor) => translatorFor('en')._(descriptor))!)).toBe(true)
    expect(model?.figures.map((figure) => figure.label)).toEqual(['Net profit', 'Employees', 'Values from contracts and direct purchases'])
  })
})

describe('loadCompanyShare: the page\'s read, gated on every request', () => {
  it('reads through the given reader and applies the gate', async () => {
    const read = vi.fn(async () => profile())
    expect((await loadCompanyShare({ params: { cui: '22202108' }, locale: 'ro', signal: SIGNAL }, read))?.title).toBe('Fabrica de Test SA')
    expect(read).toHaveBeenCalledWith('22202108', SIGNAL)
  })

  it('serves the static image when the read is from a superseded publication (the reader answers null)', async () => {
    expect(await loadCompanyShare({ params: { cui: '22202108' }, locale: 'ro', signal: SIGNAL }, async () => null)).toBeNull()
  })
})
