import { companyProfile, financialYear } from '@/features/private-companies/lib/company-profile.fixture'
import { READER_CATEGORIES, type CategoryFigure } from './home-categories'
import type { RecentRecord } from './home-model'
import type { PartyYears } from './profile-model'
import { supplierView, type ContractPicture, type SupplierAwardsState, type SupplierProfile, type SupplierView } from './supplier-model'
import type { SupplierAwardRecord, SupplierAwards } from './supplier-awards-model'
import { yearPeriod } from './profile-period.fixture'

/**
 * Builders for a firm's page's reads, shaped like the dev API's answers for
 * Costalex Construct SRL in 2025 (a small Ilfov builder in insolvency, sold
 * mostly directly) and — through `consortiumContracts` — for a road and
 * water builder that wins with partners, trimmed to what a test reads
 * (measured 2026-09-27/28). The contract awards are v3's shape (PROC-KB0Z
 * step 1).
 */

const category = (key: string) => READER_CATEGORIES.find((entry) => entry.key === key)!

function figure(key: string, value: number | null, count: number, share: number | null): CategoryFigure {
  return { category: category(key), value, count, share }
}

function years(values: Readonly<Record<number, number | null>>): PartyYears['years'] {
  return [2019, 2020, 2021, 2022, 2023, 2024, 2025].map((year) => ({ year, value: values[year] ?? null }))
}

export function supplierContracts(overrides: Partial<ContractPicture> = {}): ContractPicture {
  return {
    count: 1,
    valued: 0,
    identityReview: 0,
    undated: 0,
    scanned: 1,
    complete: true,
    together: 0,
    partners: [],
    clients: [{ code: '4364446', label: 'Orasul Otopeni', authority: true, count: 1, share: 1 }],
    buyers: 1,
    largest: [],
    categories: [],
    counties: [],
    ...overrides,
  }
}

/** Sixteen awards, fourteen won with partners, in four counties. */
export function consortiumContracts(): ContractPicture {
  const largest: SupplierAwardRecord[] = [
    {
      recordId: 'ca-1',
      day: '2024-11-06',
      title: null,
      cpvCode: '45233120',
      amountLei: 451_166_312,
      valueKind: 'awarded',
      buyer: { label: 'Compania Națională de Administrare a Infrastructurii Rutiere SA', code: '16054368', link: { to: 'buyer', code: '16054368' } },
      partners: [{ label: '„Patstroy VDH" EAD', code: '206474936', link: null }],
      winnerCount: 2,
    },
  ]
  return {
    count: 16,
    valued: 16,
    identityReview: 0,
    undated: 0,
    scanned: 16,
    complete: true,
    together: 14,
    partners: [
      { key: '15993042', label: 'Dexamart', link: { to: 'supplier', code: '15993042' }, contracts: 6, buyers: ['SC Compania Regionala de Apa Bacau SA'] },
      { key: '206474936', label: '„Patstroy VDH" EAD', link: null, contracts: 1, buyers: ['Compania Națională de Administrare a Infrastructurii Rutiere SA'] },
    ],
    clients: [
      { code: '2665900', label: 'Compania Regională de Apă Bacău SA', authority: true, count: 11, share: 0.69 },
      { code: '16054368', label: 'Compania Națională de Administrare a Infrastructurii Rutiere SA', authority: true, count: 1, share: 0.06 },
    ],
    buyers: 4,
    largest,
    categories: [figure('retele', null, 14, null), figure('drumuri', null, 1, null)],
    counties: [
      { code: 'BC', count: 11, value: null, share: 0.69 },
      { code: 'B', count: 1, value: null, share: 0.06 },
    ],
  }
}

/** A read of the firm's contract awards: the period's picture, the years, a window from the 2021 floor. */
export function supplierAwards(picture: ContractPicture = supplierContracts(), overrides: Partial<SupplierAwards> = {}): SupplierAwards {
  return {
    window: { floor: '2021-01-01', from: '2025-01-01', to: '2025-12-31' },
    beforeFloor: false,
    clipped: false,
    depthLimited: false,
    picture,
    // The six years counted (the 2021 floor through the year in progress); 2019 and 2020 are not.
    years: [
      { year: 2021, value: null, count: 2 },
      { year: 2022, value: null, count: 0 },
      { year: 2023, value: null, count: 0 },
      { year: 2024, value: null, count: 4 },
      { year: 2025, value: null, count: picture.count },
      { year: 2026, value: null, count: 0 },
    ],
    dataAsOf: '2026-11-28T09:00:00Z',
    ...overrides,
  }
}

/** The page's view of a profile with its contract awards read (or in another state). */
export function supplierViewOf(profile: Partial<SupplierProfile> = {}, state: SupplierAwardsState = { status: 'ready', awards: supplierAwards() }): SupplierView {
  return supplierView(supplierProfile(profile), state)
}

export function supplierProfile(overrides: Partial<SupplierProfile> = {}): SupplierProfile {
  return {
    cui: '9813902',
    period: yearPeriod(2025),
    latest: 2025,
    name: 'Costalex Construct SRL',
    registryFailed: false,
    registry: companyProfile({
      organizationId: 'cui:9813902',
      cui: '9813902',
      codInmatriculare: 'J23/1596/2002',
      legalName: 'COSTALEX CONSTRUCT SRL',
      registrationDate: '2002-05-14',
      status: { code: '1107', label: 'insolvență' },
      address: { display: '', county: 'Ilfov', locality: 'Oraș Otopeni' },
      geography: { uatSirutaCode: '179230', uatName: 'Oraș Otopeni', countyName: 'Ilfov', matchConfidence: 'safe' },
      caenActivities: [{ code: '4120', rev: 'rev2', label: 'Lucrări de construcții a clădirilor rezidențiale și nerezidențiale', source: 'onrc' }],
      financials: [financialYear(2025, { turnover: 13_400_000, employees: 44 })],
    }),
    direct: { count: 11, valued: 11, value: 4_835_000, clients: 5, clientsAtLeast: false },
    directPrev: { count: 12, valued: 12, value: 4_740_000 },
    directYears: [
      { year: 2019, value: 8_400_000, count: 30 },
      { year: 2024, value: 4_740_000, count: 12 },
      { year: 2025, value: 4_835_000, count: 11 },
    ],
    // The years above, month by month: a firm that sells in spring and at the year's end.
    directMonths: [
      { month: '2019-03', value: 2_400_000, count: 10 },
      { month: '2019-12', value: 6_000_000, count: 20 },
      { month: '2024-04', value: 1_740_000, count: 5 },
      { month: '2024-12', value: 3_000_000, count: 7 },
      { month: '2025-05', value: 1_835_000, count: 4 },
      { month: '2025-12', value: 3_000_000, count: 7 },
    ],
    buyersByYear: [
      { year: 2019, count: 9 },
      { year: 2024, count: 6 },
      { year: 2025, count: 5 },
    ],
    cutoff: { direct: '2026-06', contract: '2026-05' },
    directClients: {
      rankedBy: 'value',
      rows: [
        { cui: '4364446', count: 6, value: 2_960_000, share: 0.61 },
        { cui: '4420465', count: 1, value: 704_950, share: 0.15 },
        { cui: '4540054', count: 2, value: 663_935, share: 0.13 },
        { cui: '4540313', count: 1, value: 491_597, share: 0.1 },
      ],
    },
    weights: new Map([
      ['4364446', { share: 0.08, first: false }],
      ['4540313', { share: 0.29, first: true }],
    ]),
    clientYears: [
      { cui: '4364446', years: years({ 2019: 3_100_000, 2020: 2_900_000, 2021: 400_000, 2022: 600_000, 2023: 1_500_000, 2024: 2_400_000, 2025: 2_960_000 }), total: 13_860_000 },
      { cui: '4420465', years: years({ 2025: 704_950 }), total: 704_950 },
    ],
    directCategories: [figure('drumuri', 1_800_000, 5, 0.38), figure('retele', 1_800_000, 4, 0.37), figure('cladiri', 1_200_000, 2, 0.25)],
    directCounties: [
      { code: 'IF', count: 10, value: 4_110_000, share: 0.85 },
      { code: 'DB', count: 1, value: 704_950, share: 0.15 },
    ],
    directCountiesRankedBy: 'value',
    names: new Map([
      ['4364446', 'Orasul Otopeni'],
      ['4420465', 'Comuna Dragodana'],
      ['4540054', 'Liceul Teoretic Ioan Petrus Otopeni'],
      ['4540313', 'Gradinita Nr 1 Otopeni'],
      ['2665900', 'Compania Regională de Apă Bacău SA'],
      ['16054368', 'Compania Națională de Administrare a Infrastructurii Rutiere SA'],
    ]),
    partial: false,
    ...overrides,
  }
}

export function supplierDirect(): readonly RecentRecord[] {
  return [
    {
      id: 'd1',
      grain: 'direct',
      date: '2025-12-16',
      title: 'Stație pompare ape pluviale Aleea Tuberozelor',
      cpvCode: '45232150',
      buyer: { cui: '4364446', name: 'Orasul Otopeni' },
      winners: [{ cui: '9813902', name: 'Costalex Construct SRL' }],
      value: 899_122,
    },
  ]
}
