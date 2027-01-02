import { describe, expect, it } from 'vitest'
import type { PnrrProject } from '@/schemas/pnrr'
import { computeAggregates, flattenPnrrProjectRecords, processPnrrApiObservations } from '../lib/data-transform'
import { makeObservation } from '../lib/pnrr-api-snapshot.fixture'
import {
  buildBeneficiaryPage,
  buildComparisonModel,
  buildCsv,
  buildFilterFacets,
  buildMapModel,
  buildOverviewSummary,
  buildTopBeneficiaries,
  findBeneficiaryDetail,
} from './pnrr-query-model'
import type { PnrrWorkerModel } from './pnrr-worker-types'

function makeProject(
  index: number,
  overrides: Partial<PnrrProject> = {},
): PnrrProject {
  const id = String(index).padStart(2, '0')

  return {
    id: `engagement:${id}`,
    engagementId: id,
    title: `Project ${id}`,
    beneficiary: `Beneficiary ${id}`,
    cui: `100${id}`,
    county: 'București',
    locality: 'București',
    fundingSource: 'grant',
    listedFundingRon: 1_000_000 - index,
    techProgress: 50,
    finProgress: 40,
    status: 'mid-progress',
    componentCode: 'C4',
    measureCode: 'I3',
    measureFullCode: 'C4-I3',
    cri: 'MTI',
    comparisons: [],
    isReform: false,
    entityType: 'public',
    beneficiaryType: 'uat',
    sirutaCode: null,
    ...overrides,
  }
}

describe('buildComparisonModel', () => {
  const observations = [
    // Two records: only the smaller one raises comparisons, at 0%.
    makeObservation({ projectKey: 'two', sourceObservationId: 'a', euContributionRon: '900', physicalProgressRatio: 0.9, financialProgressRatio: null, endDate: '2025-01-01' }),
    makeObservation({ projectKey: 'two', sourceObservationId: 'b', euContributionRon: '100', physicalProgressRatio: 0, financialProgressRatio: 0.6, endDate: '2025-06-19', measureCode: 'I9' }),
    makeObservation({ projectKey: 'late', sourceObservationId: 'c', euContributionRon: '5000', physicalProgressRatio: 0.1, financialProgressRatio: null, endDate: '2025-06-19' }),
    makeObservation({ projectKey: 'over', sourceObservationId: 'd', euContributionRon: '10', physicalProgressRatio: 1, financialProgressRatio: 1.2 }),
    makeObservation({ projectKey: 'plain', sourceObservationId: 'e', physicalProgressRatio: 0.5, financialProgressRatio: 0.5 }),
  ]
  const { projects } = processPnrrApiObservations(observations)
  const keys = (search: Parameters<typeof buildComparisonModel>[1]) =>
    buildComparisonModel(projects, search).page.rows.map((row) => row.projectKey)

  it('lists the projects of the comparisons chosen, largest first whatever the address says', () => {
    expect(keys({})).toEqual(['late', 'two', 'over'])
    expect(keys({ sortBy: 'title', sortOrder: 'asc' })).toEqual(['late', 'two', 'over'])
    expect(keys({ comparisons: ['over-100-paid', 'paid-at-zero'] })).toEqual(['two', 'over'])
    expect(keys({ pageSize: 2, page: 2 })).toEqual(['over'])
  })

  it('names in the export the record behind a comparison, beside the figures of the largest one', () => {
    const [header, row] = buildCsv(projects.filter((project) => project.projectKey === 'two'), {}, 'release-1').split('\r\n')
    expect(header).toContain(',Ce merită verificat')
    expect(row).toContain('Plăți la 0% realizat (C12-I9: realizat 0%, plătit 60%, finalizare 2025-06-19)')
  })

  it('counts every project of the other filters, whichever comparison is chosen', () => {
    expect(buildComparisonModel(projects, { comparisons: ['over-100-paid'] })).toMatchObject({
      projectCount: 4,
      comparedProjectCount: 3,
      comparisonCounts: { 'low-after-end': 2, 'paid-at-zero': 1, 'over-100-paid': 1, 'paid-far-ahead': 1 },
      lowAfterEndAtZeroCount: 1,
      withoutPaidPercentageCount: 1,
      withPartialPaidPercentageCount: 1,
      page: { totalCount: 1 },
    })
  })

  it('gives with a project the figures of the record that raised the comparison, not of its largest one', () => {
    const [row] = buildComparisonModel(projects, { comparisons: ['paid-at-zero'] }).page.rows

    expect(row).toMatchObject({ techProgress: 90, recordCount: 2 })
    expect(row?.comparisonMatches?.map(({ comparison, measureFullCode, techProgress, finProgress, endDate }) => [comparison, measureFullCode, techProgress, finProgress, endDate])).toEqual(
      ['low-after-end', 'paid-at-zero', 'paid-far-ahead'].map((comparison) => [comparison, 'C12-I9', 0, 60, '2025-06-19']),
    )
  })
})

describe('buildFilterFacets', () => {
  it('says of the whole list what its total value is made of, a repeated record only once', () => {
    const parts = { euContributionRon: '100', nationalPublicValueRon: '20', vatRon: '30', ineligibleValueRon: '5' }
    const { projectRecords } = processPnrrApiObservations([
      makeObservation({ projectKey: 'one', sourceObservationId: 'a', ...parts }),
      { ...makeObservation({ projectKey: 'one', sourceObservationId: 'b', ...parts }), repeatsObservationId: 'a' },
      makeObservation({ projectKey: 'two', sourceObservationId: 'c', ...parts, vatRon: null }),
    ])

    expect(buildFilterFacets(projectRecords).list).toEqual({
      projectCount: 2,
      recordCount: 3,
      valueParts: { eu: 200, national: 40, vat: 30, notCovered: 10 },
    })
  })
})

describe('buildTopBeneficiaries', () => {
  it('enriches payment beneficiaries outside the aggregate top 20', () => {
    const projects = Array.from({ length: 25 }, (_, index) =>
      makeProject(index + 1),
    )
    const targetProject = projects[24]
    const model: PnrrWorkerModel = {
      projects,
      records: [],
      beneficiaryPayments: [
        {
          id: 'payment:10025',
          beneficiary: targetProject.beneficiary,
          cui: targetProject.cui,
          valueRon: 5_000_000,
          lastPaymentDate: null,
        },
      ],
      indicators: null,
      exchangeRates: null,
      projectCount: projects.length,
      projectRecordCount: projects.length,
    }

    const [target] = buildTopBeneficiaries(
      model,
      projects,
      computeAggregates(projects),
    )

    expect(target.count).toBe(1)
    expect(target.secondaryListedFundingRon).toBe(targetProject.listedFundingRon)
  })
})

describe('buildBeneficiaryPage', () => {
  it('uses CUI-first identity and retains published name aliases', () => {
    const page = buildBeneficiaryPage(
      [
        makeProject(1, {
          beneficiary: 'COMPANIA EXEMPLU',
          cui: 'RO 12345678',
          listedFundingRon: 100,
        }),
        makeProject(2, {
          beneficiary: 'COMPANIA EXEMPLU S.A.',
          cui: '12345678',
          listedFundingRon: 200,
        }),
      ],
      {},
    )

    expect(page.rows).toHaveLength(1)
    expect(page.rows[0]).toMatchObject({
      cui: '12345678',
      count: 2,
      value: 300,
    })
    expect([page.rows[0].name, ...page.rows[0].aliases].sort()).toEqual([
      'COMPANIA EXEMPLU',
      'COMPANIA EXEMPLU S.A.',
    ])
  })

  it('keeps masked beneficiaries and their detail totals distinct while grouping known aliases', () => {
    const projects = [
      makeProject(1, { beneficiary: 'FI***V EX****U', cui: null, beneficiaryGroupKey: 'obs-1', listedFundingRon: 100 }),
      makeProject(2, { beneficiary: 'FI***V EX****U', cui: null, beneficiaryGroupKey: 'obs-2', listedFundingRon: 200 }),
      makeProject(3, { beneficiary: 'Fi***v Ex****u', cui: null, beneficiaryGroupKey: 'obs-3',
        beneficiaryNormalizedGroupKey: 'obs-1', listedFundingRon: 50 }),
    ]
    const page = buildBeneficiaryPage(projects, {})
    expect(page.rows.map((row) => [row.selectionKey, row.count, row.value])).toEqual([
      ['observation:obs-2', 1, 200],
      ['observation:obs-1', 2, 150],
    ])
    const detail = findBeneficiaryDetail(projects, { key: 'observation:obs-1' })
    expect(detail?.projects).toHaveLength(2)
    expect(detail?.value).toBe(150)
  })

  it('computes progress averages once per grouped project', () => {
    const first = makeProject(1, {
      beneficiary: 'BENEFICIAR',
      cui: '123',
      techProgress: 50,
    })
    const firstDuplicateSlice = {
      ...first,
      id: 'first-duplicate-slice',
      listedFundingRon: 25,
    }
    const groupedFirst: PnrrProject = {
      ...first,
      listedFundingRon: first.listedFundingRon + firstDuplicateSlice.listedFundingRon,
      listedFundingTotalRon: first.listedFundingRon + firstDuplicateSlice.listedFundingRon,
      recordCount: 2,
      records: [first, firstDuplicateSlice],
    }
    const second = makeProject(2, {
      beneficiary: 'BENEFICIAR',
      cui: '123',
      techProgress: 100,
    })

    const page = buildBeneficiaryPage([groupedFirst, second], {})

    expect(page.rows[0].count).toBe(2)
    expect(page.rows[0].techProgressAvg).toBe(75)
  })

  it('keeps mixed-beneficiary project values scoped in beneficiary details', () => {
    const firstRecord = makeProject(1, {
      beneficiary: 'BENEFICIAR A',
      cui: '111',
      listedFundingRon: 100,
      techProgress: 10,
    })
    const secondRecord = {
      ...makeProject(1, {
        beneficiary: 'BENEFICIAR B',
        cui: '222',
        listedFundingRon: 300,
        techProgress: 90,
      }),
      id: 'engagement:01-second-record',
    }
    const groupedProject: PnrrProject = {
      ...firstRecord,
      listedFundingRon: 400,
      listedFundingTotalRon: 400,
      recordCount: 2,
      records: [firstRecord, secondRecord],
    }

    const page = buildBeneficiaryPage([groupedProject], {})
    expect(page.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          cui: '111',
          count: 1,
          value: 100,
          techProgressAvg: 10,
        }),
        expect.objectContaining({
          cui: '222',
          count: 1,
          value: 300,
          techProgressAvg: 90,
        }),
      ]),
    )

    const detail = findBeneficiaryDetail([groupedProject], { cui: '111' })
    expect(detail?.projects).toHaveLength(1)
    expect(detail?.projects[0]).toMatchObject({
      beneficiary: 'BENEFICIAR A',
      listedFundingRon: 100,
      recordCount: 1,
    })
  })

  it('counts every project worth checking when the beneficiary\'s rows are capped', () => {
    const projects = Array.from({ length: 101 }, (_, index) =>
      makeProject(index + 1, {
        beneficiary: 'BENEFICIAR MARE',
        cui: '999',
        comparisons: ['over-100-paid'],
      }),
    )

    const detail = findBeneficiaryDetail(projects, { cui: '999' })

    expect(detail?.count).toBe(101)
    expect(detail?.projects).toHaveLength(100)
    expect(detail?.comparedProjectCount).toBe(101)
  })
})

describe('buildOverviewSummary', () => {
  it('counts exactly 100% in the bar that ends there, and only more than that as over 100%', () => {
    const projects = [99.99, 100, 100.01].map((progress, index) =>
      makeProject(index + 1, { techProgress: progress, finProgress: progress }),
    )
    projects.push(
      makeProject(4, { techProgress: 100, finProgress: 0 }),
      makeProject(5, { techProgress: 100.01, finProgress: 0 }),
    )

    const records = flattenPnrrProjectRecords(projects)
    const model: PnrrWorkerModel = {
      projects,
      records,
      beneficiaryPayments: [],
      indicators: null,
      exchangeRates: null,
      projectCount: projects.length,
      projectRecordCount: records.length,
    }

    const { histogram } = buildOverviewSummary(
      model,
      projects,
      records,
      computeAggregates(projects),
    )
    const counts = (metric: 'tech' | 'fin' | 'gap') =>
      Object.fromEntries(histogram[metric].data.map(({ label, count }) => [label, count]))

    expect(counts('tech')).toMatchObject({ '90–100%': 3, '> 100%': 2 })
    expect(counts('fin')).toMatchObject({ '90–100%': 2, '> 100%': 1 })
    expect(counts('gap')).toMatchObject({ '50–100%': 1, '> 100%': 1 })
  })

  it('names each bar as a range, not as a change from one percentage to another', () => {
    const projects = [makeProject(1, { techProgress: 50, finProgress: 50 })]
    const records = flattenPnrrProjectRecords(projects)
    const { histogram } = buildOverviewSummary(
      {
        projects,
        records,
        beneficiaryPayments: [],
        indicators: null,
        exchangeRates: null,
        projectCount: projects.length,
        projectRecordCount: records.length,
      },
      projects,
      records,
      computeAggregates(projects),
    )
    const labels = (metric: 'tech' | 'fin' | 'gap') => histogram[metric].data.map(({ label }) => label)

    const progress = ['0–10%', '10–25%', '25–50%', '50–75%', '75–90%', '90–100%', '> 100%']
    expect(labels('tech')).toEqual(progress)
    expect(labels('fin')).toEqual(progress)
    expect(labels('gap')).toEqual(['< −50%', '−50 … −20%', '−20 … 0%', '0–20%', '20–50%', '50–100%', '> 100%'])
  })
})

describe('buildMapModel', () => {
  it('counts a place the locality map cannot draw as unmapped, not as mapped', () => {
    const cityHall = makeProject(1, {
      sirutaCode: '179132',
      listedFundingRon: 123_000,
    })
    const sector = makeProject(2, {
      sirutaCode: '179141',
      listedFundingRon: 1_000,
    })

    const population = { byTerritory: new Map([['179132', 2_000], ['179141', 10]]), year: 2026, sectorsYear: 2025 }
    for (const seriesId of ['total-value', 'per-capita'] as const) {
      const model = buildMapModel([cityHall, sector], {}, seriesId, 'uat', population)

      expect(model).toMatchObject({
        unmappedCount: 1,
        unmappedValue: 123_000,
        mappedValue: 1_000,
        uatProjectCount: 1,
        series: { totalUnitCount: 1, coveredUnitCount: 1, excludedValue: 0 },
      })
      expect(model.series.data).toMatchObject([{ siruta_code: '179141' }])
    }
  })

  it.each([
    ['county', 'IF', { year: 2026, sectorsYear: null }],
    ['uat', '100790', { year: 2026, sectorsYear: 2025 }],
  ] as const)('divides by the residents of each territory and names their year (%s)', (level, code, years) => {
    const projects = [
      makeProject(1, { county: 'Ilfov', sirutaCode: '100790', listedFundingRon: 1_000 }),
      makeProject(2, { county: 'Cluj', sirutaCode: '54975', listedFundingRon: 700 }),
    ]
    const population = { byTerritory: new Map([[code, 50]]), ...years }

    const model = buildMapModel(projects, {}, 'per-capita', level, population)
    expect(model.series.data.map((point) => point.amount)).toEqual([20])
    expect(model.series).toMatchObject({ totalUnitCount: 2, coveredUnitCount: 1, excludedValue: 700 })
    expect(model.populationYears).toEqual(years)

    expect(buildMapModel(projects, {}, 'total-value', level, population).populationYears).toBeUndefined()
  })

  it.each([
    ['only grants', { grant: 200 }, 100, undefined],
    ['only loans', { loan: 200 }, 0, undefined],
    ['only money without a split', { 'grant/loan': 200 }, 0, 100],
    ['all three', { grant: 100, loan: 40, 'grant/loan': 60 }, 50, 30],
  ] as const)('gives the grant share as a minimum, beside the share without a split: %s', (_name, money, share, unknown) => {
    const projects = Object.entries(money).map(([fundingSource, listedFundingRon], index) =>
      makeProject(index, {
        county: 'Ilfov',
        sirutaCode: '100790',
        fundingSource: fundingSource as PnrrProject['fundingSource'],
        listedFundingRon,
      }),
    )

    for (const [level, code] of [['county', 'IF'], ['uat', '100790']] as const) {
      const { series } = buildMapModel(projects, {}, 'grant-share', level)
      expect(series.data.map((point) => point.amount)).toEqual([share])
      expect(series.unknownShares?.[code]).toBe(unknown)
    }
    expect(buildMapModel(projects, {}, 'total-value', 'county').series.unknownShares).toBeUndefined()
  })

  it('builds the lists of a county panel from all of its projects, not from the largest ones it sends along', () => {
    // 150 projects of 1,000 lei at one city hall in C10, and one of 5,000 lei at another in C4.
    const projects = [
      ...Array.from({ length: 150 }, (_, index) =>
        makeProject(index, { county: 'Cluj', beneficiary: 'A', cui: '1', componentCode: 'C10', listedFundingRon: 1_000, comparisons: ['over-100-paid'] }),
      ),
      makeProject(999, { county: 'Cluj', beneficiary: 'B', cui: '2', componentCode: 'C4', listedFundingRon: 5_000 }),
      makeProject(1000, { county: 'Cluj', beneficiary: 'JUDEȚUL ALBA', cui: '3', componentCode: 'C4', listedFundingRon: 20, beneficiaryType: 'county-council' }),
      makeProject(1001, { county: 'Cluj', beneficiary: 'JUDETUL CLUJ', cui: '4', componentCode: 'C4', listedFundingRon: 10, beneficiaryType: 'county-council' }),
    ]
    const model = buildMapModel(projects, { panel: 'map-county', panelCountyCode: 'CJ' }, 'total-value', 'county')

    expect(model.selectedCountyProjects).toHaveLength(100)
    expect(model.selectedCountySummary).toMatchObject({
      projectCount: 153,
      totalValue: 155_030,
      topBeneficiaries: [
        { name: 'A', count: 150, value: 150_000 },
        { name: 'B', count: 1, value: 5_000 },
        { name: 'JUDEȚUL ALBA' },
        { name: 'JUDETUL CLUJ' },
      ],
      components: [
        { code: 'C10', value: 150_000 },
        { code: 'C4', value: 5_030 },
      ],
      comparedProjectCount: 150,
      comparisonCounts: { 'low-after-end': 0, 'paid-at-zero': 0, 'over-100-paid': 150, 'paid-far-ahead': 0 },
      countyCouncil: { name: 'JUDETUL CLUJ', cui: '4' },
    })
    // A council of another county is not offered in its place.
    const withoutOwn = projects.filter((project) => project.beneficiary !== 'JUDETUL CLUJ')
    const panel = { panel: 'map-county', panelCountyCode: 'CJ' } as const
    expect(buildMapModel(withoutOwn, panel, 'total-value', 'county').selectedCountySummary?.countyCouncil).toBeNull()
  })

  it('gives no grant share to a territory without money, and does not count it as omitted', () => {
    const { series } = buildMapModel(
      [makeProject(1, { county: 'Ilfov', listedFundingRon: 0 }), makeProject(2, { county: 'Cluj', fundingSource: 'loan' })],
      {},
      'grant-share',
      'county',
    )

    expect(series.data).toMatchObject([{ county_code: 'CJ', amount: 0 }])
    expect(series).toMatchObject({ totalUnitCount: 1, coveredUnitCount: 1, unknownShares: {} })
  })

  it('leaves every territory out of the per-resident figures when the population is unavailable', () => {
    const model = buildMapModel([makeProject(1, { county: 'Ilfov' })], {}, 'per-capita', 'county')

    expect(model.series).toMatchObject({ data: [], totalUnitCount: 1, coveredUnitCount: 0 })
    expect(model.populationYears).toBeUndefined()
  })

  it('weights implementation progress once per project within a territory', () => {
    const firstSlice = makeProject(1, {
      sirutaCode: '179141',
      techProgress: 0,
    })
    const secondSlice = {
      ...firstSlice,
      id: 'first-second-slice',
      techProgress: 100,
    }
    const secondProject = makeProject(2, {
      sirutaCode: '179141',
      techProgress: 100,
    })

    const model = buildMapModel(
      [firstSlice, secondSlice, secondProject],
      {},
      'implementation-rate',
      'uat',
    )

    expect(model.series.data).toHaveLength(1)
    expect(model.series.data[0].amount).toBe(75)
  })
})

describe('buildCsv', () => {
  it('neutralizes spreadsheet formulas and includes source provenance', () => {
    const csv = buildCsv(
      [
        makeProject(1, {
          title: '=2+2',
          beneficiary: '\tCMD',
          sourceValueRon: 5_000_000,
          sourceUrl: 'https://mfe.gov.ro/pnrr-dashboard',
        }),
      ],
      { sortBy: 'title', sortOrder: 'asc' },
      'release-1',
    )

    expect(csv).toContain('source_fileset_id,source_url,scope_note')
    expect(csv).toContain('release-1,')
    expect(csv).toContain('https://mfe.gov.ro/pnrr-dashboard')
    expect(csv).toContain("'=2+2")
    expect(csv).toContain("'\tCMD")
    expect(csv).toContain('\r\n')
  })

  it('names MIPE’s dashboard page in source_url, never the JSON file it reads (owner, 5 Dec 2026)', () => {
    const csv = buildCsv([makeProject(1, { sourceUrl: 'https://mfe.gov.ro/pnrr-dashboard/generator/data/20261015-progres_tehnic_proiecte.json.gz' })], {}, 'release-1')
    expect(csv).toContain(',https://mfe.gov.ro/pnrr-dashboard,')
    expect(csv).not.toContain('.json')
  })

  it('dates each paid percentage in the last column, and leaves the date empty where there is none (owner, 2 January 2027)', () => {
    const [header, paid, unpaid, none, unpublished] = buildCsv(
      [makeProject(1, { finProgress: 37.5 }), makeProject(2, { finProgress: 0 }), makeProject(3, { finProgress: null }), makeProject(4, { finProgress: 'in-implementation' })],
      { sortBy: 'title', sortOrder: 'asc' },
      'release-1',
    ).split('\r\n')
    expect(header).toBe(
      'source_fileset_id,source_url,scope_note,id_angajament,contract_number,record_count,Title,Beneficiary,CUI,County,Locality,Component,Measure,All components,All measures,All funding sources,All counties,CRI,CRI name,Funding source,Listed EU funding (RON),Commitment date,Start date,End date,Source beneficiary type,Impact,Progres tehnic raportat,Progres financiar raportat,Ce merită verificat,Title note,Data progresului financiar',
    )
    expect(paid).toMatch(/,37.5,,,2025-10-31$/u)
    expect(unpaid).toMatch(/,0,,,2025-10-31$/u)
    expect(none).toMatch(/,,,,$/u)
    expect(unpublished).toMatch(/,IN IMPLEMENTATION \(PERCENTAGE NOT PUBLISHED\),,,$/u)
  })
})
