import { describe, expect, it, vi } from 'vitest'
import type { MessageDescriptor } from '@lingui/core'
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

/** A translator that tags each message with the language it was asked in: shows which one the image used. */
const tagger = (locale: string) => (descriptor: MessageDescriptor) => `${locale}:${descriptor.message ?? descriptor.id}`
const model = (input: Omit<Parameters<typeof companyShareModel>[0], 'translate'>) => companyShareModel({ ...input, translate: tagger(input.locale) })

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
    const view = model({ profile: profile(), locale: 'ro' })
    expect(view).toMatchObject({
      section: 'Firme',
      period: '2025',
      source: 'ANAF',
      title: 'Fabrica de Test SA',
      headline: { value: `26,0${NB}mld.${NB}lei`, label: 'cifra de afaceri în 2025' },
      series: { caption: 'Cifra de afaceri, an de an' },
    })
    expect(view?.subtitle?.startsWith('ro:')).toBe(true)
    expect(view?.series?.points).toHaveLength(7)
    expect(view?.figures).toEqual([
      // The page's figures band (`moneyFigure`): billions and millions to one decimal (final review, #5).
      { label: 'Profit net', value: `3,1${NB}mld.${NB}lei` },
      { label: 'Salariați', value: '6.701' },
      // The page's own figure: the published receipts it sums, named by its instruments, with their period.
      { label: 'Valori din contracte și achiziții directe', value: `517.900${NB}lei`, note: '2024–2025', wrap: true },
    ])
  })

  it('names a loss and a zero result as the page does, with the amount unsigned', () => {
    const loss = profile({ financials: [financialYear(2025, { turnover: 48_210_330, netProfit: 0, netLoss: 7_904_115, employees: 412 })] })
    const zero = profile({ financials: [financialYear(2025, { turnover: 48_210_330, netProfit: 0, netLoss: 0, employees: 412 })] })
    expect(model({ profile: loss, locale: 'ro' })?.figures[0]).toEqual({ label: 'Pierdere netă', value: `7,9${NB}mil.${NB}lei` })
    expect(model({ profile: zero, locale: 'ro' })?.figures[0]).toEqual({ label: 'Rezultat net', value: `0${NB}lei` })
  })

  it('serves the static image for anything the page does not open', () => {
    const closed = (registry: PrivateCompanyProfile['registry']) => model({ profile: profile({ registry }), locale: 'ro' })
    for (const legalPersonEligibility of ['excluded', 'unresolved', null] as const) {
      expect(closed(mockRegistryEvidence({ identifier: 'J1/1/2007', legalForm: 'SA', recordedDate: null, countyCode: 'CJ', statusCodes: ['1048'], legalPersonEligibility })), String(legalPersonEligibility)).toBeNull()
    }
    expect(closed(mockRegistryEvidence({ identifier: 'J1/1/2007', legalForm: 'SA', recordedDate: null, countyCode: 'CJ', statusCodes: ['1048'] }, { ...MOCK_REGISTRY_ENVELOPE, state: 'withdrawn' } as typeof MOCK_REGISTRY_ENVELOPE))).toBeNull()
    expect(model({ profile: null, locale: 'ro' })).toBeNull()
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
    expect(model({ profile: filed, locale: 'ro' })?.source).toBe('ANAF · Ministerul Finanțelor')
    expect(model({ profile: filed, locale: 'ro' })?.series?.points).toEqual([
      { label: '2016', value: 16_000_000 },
      { label: '2017', value: 17_000_000 },
      { label: '2018', value: 18_000_000 },
      { label: '2019', value: 19_000_000 },
    ])
  })

  it('credits only the headline\'s publisher when the chart is not drawn (post-final review, #6)', () => {
    const two = profile({
      financials: [financialYear(2025, { turnover: 25_000_000 })],
      ifrsFormYears: [{ fiscalYear: 2024, publisher: 'mfp', turnover: '24000000', netResult: null, employees: null, sourceUrl: null }],
    })
    expect(model({ profile: two, locale: 'ro' })?.source).toBe('ANAF')
  })

  it('words receipts with no year as the page does in English (review of Task 5, #7)', () => {
    const undated = profile({ publicMoney: { totalRon: null, flowCount: 0, byFlowType: [{ flowType: 'procurement_contract', totalRon: 514_500, count: 7 }], byYear: [{ year: null, flowType: 'procurement_contract', totalRon: 514_500, count: 7 }] } })
    const figures = model({ profile: undated, locale: 'en' })?.figures ?? []
    expect(figures[figures.length - 1]?.note).toBe('no year in the source')
  })

  it('speaks English only when asked', () => {
    const view = model({ profile: profile(), locale: 'en' })
    expect(view).toMatchObject({ section: 'Companies', headline: { value: `26.0${NB}bn${NB}lei`, label: 'turnover in 2025' } })
    expect(view?.subtitle?.startsWith('en:')).toBe(true)
    expect(view?.figures.map((figure) => figure.label)).toEqual(['Net profit', 'Employees', 'Values from contracts and direct purchases'])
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

  it('serves the static image, reading nothing, when the companies data are mocked (review of Task 5, #2)', async () => {
    const read = vi.fn(async () => profile())
    expect(await loadCompanyShare({ params: { cui: '22202108' }, locale: 'ro', signal: SIGNAL }, read, { isMock: () => true })).toBeNull()
    expect(read).not.toHaveBeenCalled()
  })

  it('names the legal form with a translator whose catalogs are loaded for the request language (review of Task 5, #3)', async () => {
    const translator = vi.fn(async (locale: string) => tagger(locale))
    const view = await loadCompanyShare({ params: { cui: '22202108' }, locale: 'en', signal: SIGNAL }, async () => profile(), { isMock: () => false, translator })
    expect(translator).toHaveBeenCalledWith('en')
    expect(view?.subtitle?.startsWith('en:')).toBe(true)
  })
})
