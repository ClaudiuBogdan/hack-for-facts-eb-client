import { describe, expect, it, vi } from 'vitest'
import { companyProfile, financialYear } from '@/features/private-companies/lib/company-profile.fixture'
import { mockRegistryEvidence, MOCK_REGISTRY_ENVELOPE } from '@/features/private-companies/mocks/fixtures/registry'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import { companyShareModel, loadCompanyShare } from './company'

const built = vi.hoisted(() => ({ count: 0 }))
vi.mock('@/features/private-companies/lib/company-profile-model', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/features/private-companies/lib/company-profile-model')>()
  return {
    ...original,
    buildCompanyProfileModel: (...args: Parameters<typeof original.buildCompanyProfileModel>) => {
      built.count += 1
      return original.buildCompanyProfileModel(...args)
    },
  }
})

const model = companyShareModel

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
  it('states the turnover of the latest filed year, and the years before it', () => {
    expect(model({ profile: profile(), locale: 'ro' })).toEqual({
      source: 'ANAF',
      who: 'Firmă din Gherla, județul Cluj',
      shortWho: 'Gherla, județul Cluj',
      name: 'Fabrica de Test SA',
      figure: '26',
      unit: 'de miliarde de lei',
      line: 'vânzări (cifra de afaceri) în 2025',
      columns: [2021, 2022, 2023, 2024, 2025].map((year, index) => ({ label: String(year), value: (22 + index) * 1e9, amount: `${22 + index},0\u00a0mld.${index === 0 ? '\u00a0lei' : ''}` })),
    })
  })

  it('says nothing of a loss, of no profit, or of public money: those need the page\'s own words', () => {
    const years = (fields: Parameters<typeof financialYear>[1]) => profile({ financials: [financialYear(2025, { turnover: 48_210_330, ...fields })] })
    const profit = model({ profile: years({ netProfit: 7_904_115, netLoss: 0 }), locale: 'ro' })
    expect(model({ profile: years({ netProfit: 0, netLoss: 7_904_115, employees: 412 }), locale: 'ro' })).toEqual(profit)
    expect(model({ profile: years({ netProfit: 0, netLoss: 0 }), locale: 'ro' })).toEqual(profit)
    expect(profit).toEqual({ source: 'ANAF', who: 'Firmă din Gherla, județul Cluj', shortWho: 'Gherla, județul Cluj', name: 'Fabrica de Test SA', figure: '48,2', unit: 'milioane de lei', line: 'vânzări (cifra de afaceri) în 2025', columns: [] })
  })

  it('writes a small turnover out', () => {
    expect(model({ profile: profile({ financials: [financialYear(2025, { turnover: 184_320 })] }), locale: 'ro' })).toMatchObject({ figure: '184.320', unit: 'lei' })
  })

  it('states the last year with a turnover, by its name, where a later one has none: that stands among the columns as zero', () => {
    const of = (...turnovers: readonly (number | null)[]) =>
      model({ profile: profile({ financials: turnovers.flatMap((turnover, index) => (turnover === null ? [] : [financialYear(2026 - turnovers.length + index, { turnover })])) }), locale: 'ro' })
    const idle = of(1_843_299, 218_720, 0)
    expect(idle).toMatchObject({ figure: '218.720', unit: 'lei', line: 'vânzări (cifra de afaceri) în 2024' })
    expect(idle?.columns.map(({ label, value, own }) => [label, value, own])).toEqual([['2023', 1_843_299, undefined], ['2024', 218_720, true], ['2025', 0, undefined]])
    // The last year as any other: no column is marked, for the last is the figure's.
    expect(of(0, 5_000)?.columns.some(({ own }) => own)).toBe(false)
    // Not one year above zero among those shown: the section card, also when an older year had some.
    for (const turnovers of [[0], [0, 0], [0, null, 0], [9_000_000, 0, 0, 0, 0, 0]]) expect(of(...turnovers), String(turnovers)).toBeNull()
  })

  it('credits the publisher of the year it states first', () => {
    const two = profile({ financials: [financialYear(2018, { turnover: 7_000 }), financialYear(2019, { turnover: 0 })] })
    expect(model({ profile: two, locale: 'ro' })).toMatchObject({ source: 'Ministerul Finanțelor', otherSource: 'ANAF' })
    expect(model({ profile: profile(), locale: 'ro' })).not.toHaveProperty('otherSource')
  })

  it('says whose figures they are by the place the page names, as far as it is known', () => {
    const at = (uatName: string | null, county: string | null, locale: 'ro' | 'en' = 'ro') =>
      model({ profile: profile({ geography: uatName ? { uatSirutaCode: '1', uatName, countyName: county ?? '', matchConfidence: 'safe' } : null, address: { display: '', county, locality: null } }), locale })?.who
    expect(at('Municipiul Ploiești', 'Prahova')).toBe('Firmă din Ploiești, județul Prahova')
    expect(at('Municipiul Bacău', 'Bacău')).toBe('Firmă din Bacău')
    expect(at('Filipeștii De Târg', 'Prahova')).toBe('Firmă din Filipeștii de Târg, județul Prahova')
    expect(at('Cluj-Napoca', 'Cluj')).toBe('Firmă din Cluj-Napoca')
    expect(at('Bucureşti Sectorul 1', 'București')).toBe('Firmă din București, sectorul 1')
    expect(at('Sectorul 3', 'București')).toBe('Firmă din București, sectorul 3')
    expect(at(null, 'Gorj')).toBe('Firmă din județul Gorj')
    expect(at(null, 'București')).toBe('Firmă din București')
    expect(at(null, null)).toBe('Firmă')
    expect(at('Municipiul Ploiești', 'Prahova', 'en')).toBe('Company in Ploiești, Prahova County')
    expect(at('Sectorul 3', 'București', 'en')).toBe('Company in Bucharest, sector 3')
    expect(at(null, 'București', 'en')).toBe('Company in Bucharest')
    expect(at(null, null, 'en')).toBe('Company')
  })

  it('serves the static image for anything the page does not open', () => {
    const closed = (registry: PrivateCompanyProfile['registry']) => model({ profile: profile({ registry }), locale: 'ro' })
    for (const legalPersonEligibility of ['excluded', 'unresolved', null] as const) {
      expect(closed(mockRegistryEvidence({ identifier: 'J1/1/2007', legalForm: 'SA', recordedDate: null, countyCode: 'CJ', statusCodes: ['1048'], legalPersonEligibility })), String(legalPersonEligibility)).toBeNull()
    }
    expect(closed(mockRegistryEvidence({ identifier: 'J1/1/2007', legalForm: 'SA', recordedDate: null, countyCode: 'CJ', statusCodes: ['1048'] }, { ...MOCK_REGISTRY_ENVELOPE, state: 'withdrawn' } as typeof MOCK_REGISTRY_ENVELOPE))).toBeNull()
    expect(model({ profile: null, locale: 'ro' })).toBeNull()
  })

  it('serves the static image for a name that is not written out in full, as for any institution', () => {
    for (const legalName of ['EX****U SRL', '22202108', '\u200b', '2000']) expect(model({ profile: profile({ legalName }), locale: 'ro' }), legalName).toBeNull()
    expect(model({ profile: profile({ legalName: 'FABRICA\u200b DE TEST SA' }), locale: 'ro' })?.name).toBe('Fabrica de Test SA')
  })

  it('serves the static image without a turnover', () => {
    expect(model({ profile: profile({ financials: [financialYear(2025, { employees: 4 })] }), locale: 'ro' })).toBeNull()
  })

  it('serves the static image, without building the model, for any implausible span the model would walk (review of Task 5, #1)', () => {
    const money = (year: number) => ({ totalRon: null, flowCount: 0, byFlowType: [], byYear: [{ year: 2024, flowType: 'procurement_contract' as const, totalRon: 1, count: 1 }, { year, flowType: 'procurement_contract' as const, totalRon: 1, count: 1 }] })
    const ifrs = (fiscalYear: number) => [{ fiscalYear, publisher: 'mfp' as const, turnover: '1', netResult: null, employees: null, sourceUrl: null }]
    built.count = 0
    expect(model({ profile: profile({ financials: [financialYear(1800, { turnover: 1 }), financialYear(2025, { turnover: 2 })] }), locale: 'ro' })).toBeNull()
    expect(model({ profile: profile({ publicMoney: money(10_000_000) }), locale: 'ro' })).toBeNull()
    expect(model({ profile: profile({ ifrsFormYears: ifrs(1) }), locale: 'ro' })).toBeNull()
    // Many rows of one year: refused by their count, before a single row is walked (final review, #7).
    const many = Array.from({ length: 200_000 }, () => financialYear(2025, { turnover: 2 }))
    for (const walk of ['map', 'forEach', 'filter', 'reduce', 'some', 'every', Symbol.iterator] as const) {
      Object.defineProperty(many, walk, { value: () => { throw new Error(`walked ${String(walk)}`) } })
    }
    expect(model({ profile: profile({ financials: many }), locale: 'ro' })).toBeNull()
    expect(built.count).toBe(0)
  })

  it('names an unnamed publisher as the page does (review of Task 5, #4)', () => {
    const unnamed = profile({ financials: [financialYear(2025, { turnover: 48_210_330, sourceSystem: null })] })
    expect(model({ profile: unnamed, locale: 'ro' })?.source).toBe('sursă nenumită')
    expect(model({ profile: unnamed, locale: 'en' })?.source).toBe('unnamed source')
  })

  it('charts a year held only in the IFRS file, as the page does, instead of a gap (review of Task 5, #6)', () => {
    const filed = profile({
      financials: [2016, 2017, 2019].map((year) => financialYear(year, { turnover: 1_000_000 * (year - 2000) })),
      ifrsFormYears: [{ fiscalYear: 2018, publisher: 'mfp', turnover: '18000000', netResult: null, employees: null, sourceUrl: null }],
    })
    // The source names every publisher of the years shown, the headline's first (final review, #6).
    expect(model({ profile: filed, locale: 'ro' })).toMatchObject({ source: 'ANAF', otherSource: 'Ministerul Finanțelor' })
    expect(model({ profile: filed, locale: 'ro' })?.columns.map(({ label, value }) => [label, value])).toEqual([['2016', 16_000_000], ['2017', 17_000_000], ['2018', 18_000_000], ['2019', 19_000_000]])
  })

  it('credits only the publishers of the years it draws (post-final review, #6)', () => {
    const file = (fiscalYear: number) => ({ fiscalYear, publisher: 'mfp' as const, turnover: '24000000', netResult: null, employees: null, sourceUrl: null })
    const years = [2021, 2022, 2023, 2024, 2025].map((year) => financialYear(year, { turnover: 25_000_000 }))
    // A year the card has no room for, and one after the figure's own.
    for (const other of [2020, 2026]) {
      const view = model({ profile: profile({ financials: years, ifrsFormYears: [file(other)] }), locale: 'ro' })
      expect(view?.source, String(other)).toBe('ANAF')
      expect(view?.columns.map(({ label }) => label), String(other)).toEqual(['2021', '2022', '2023', '2024', '2025'])
    }
  })

  it('keeps a year without a turnover as a gap', () => {
    const gap = profile({ financials: [2022, 2024, 2025].map((year) => financialYear(year, { turnover: 5_000_000 })) })
    expect(model({ profile: gap, locale: 'ro' })?.columns.map(({ amount }) => amount)).toEqual(['5,00\u00a0mil.\u00a0lei', 'fără date', '5,00\u00a0mil.', '5,00\u00a0mil.'])
  })

  it('speaks English only when asked', () => {
    expect(model({ profile: profile(), locale: 'en' })).toMatchObject({ source: 'ANAF', who: 'Company in Gherla, Cluj County', figure: '26', unit: 'billion RON', line: 'sales (turnover) in 2025' })
  })
})

describe('loadCompanyShare: the page\'s read, gated on every request', () => {
  it('reads through the given reader and applies the gate', async () => {
    const read = vi.fn(async () => profile())
    expect((await loadCompanyShare({ params: { cui: '22202108' }, locale: 'ro', signal: SIGNAL }, read))?.name).toBe('Fabrica de Test SA')
    expect(read).toHaveBeenCalledWith('22202108', SIGNAL)
  })

  it('serves the section card for a company the API does not have (the reader answers null)', async () => {
    expect(await loadCompanyShare({ params: { cui: '22202108' }, locale: 'ro', signal: SIGNAL }, async () => null)).toBeNull()
  })

  it('serves the static image, reading nothing, when the companies data are mocked (review of Task 5, #2)', async () => {
    const read = vi.fn(async () => profile())
    expect(await loadCompanyShare({ params: { cui: '22202108' }, locale: 'ro', signal: SIGNAL }, read, { isMock: () => true })).toBeNull()
    expect(read).not.toHaveBeenCalled()
  })
})
