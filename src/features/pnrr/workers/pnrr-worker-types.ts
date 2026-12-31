import type {
  PnrrAggregates,
  PnrrBeneficiaryPayment,
  PnrrBeneficiarySortBy,
  PnrrComparison,
  PnrrGranularity,
  PnrrOfficialIndicators,
  PnrrProject,
  PnrrProjectRecord,
  PnrrProjectSortBy,
  PnrrSearchState,
} from '@/schemas/pnrr'
import type {
  HeatmapCountyDataPoint,
  HeatmapUATDataPoint,
} from '@/schemas/heatmap'
import type { PnrrExchangeRates } from '@/schemas/pnrr-live'
import type { PnrrPopulation } from '../lib/pnrr-population'

export type PnrrMapSeriesId =
  | 'total-value'
  | 'project-count'
  | 'per-capita'
  | 'grant-share'
  | 'implementation-rate'

export type PnrrWorkerMeta = {
  readonly projectCount: number
  readonly projectRecordCount: number
  readonly source: 'worker'
  readonly paymentSource: 'worker'
  readonly indicatorSource: 'worker'
  readonly beneficiaryPaymentCount: number
  readonly officialAllocatedTotalEur: number | null
  readonly officialReceivedTotalEur?: number | null
  readonly officialPaidTotalEur: number | null
  readonly exchangeRates: PnrrExchangeRates | null
  readonly paidBeneficiaryCount: number | null
  readonly projectCapability: 'legacy_unversioned'
  readonly paymentCapability: 'legacy_unversioned' | 'degraded'
  readonly indicatorCapability: 'legacy_unversioned' | 'degraded'
  readonly laneFreshness: {
    readonly projects: 'legacy_unversioned'
    readonly payments: 'legacy_unversioned' | 'degraded'
    readonly indicators: 'legacy_unversioned' | 'degraded'
  }
  readonly capabilityReasonCodes?: readonly string[]
}

export type PnrrWorkerQueryPayload = {
  readonly search?: Partial<PnrrSearchState>
  readonly mapSeriesId?: PnrrMapSeriesId
}

export type PnrrWorkerProjectRow = Omit<PnrrProject, 'records' | 'primaryRecord'>

export type PnrrWorkerRankedItem = {
  readonly id: string
  readonly itemKey?: string
  readonly label: string
  readonly beneficiaryCui?: string | null
  readonly prefix?: string
  readonly listedFundingRon: number
  readonly count: number
  readonly pct: number
  readonly color?: string
  readonly secondaryListedFundingRon?: number
}

export type PnrrWorkerHistogramBucket = {
  readonly label: string
  readonly count: number
  readonly value: number
  readonly color: string
}

export type PnrrWorkerHistogramMetric = {
  readonly data: readonly PnrrWorkerHistogramBucket[]
  readonly countCoveragePercent: number
  readonly valueCoveragePercent: number
  readonly validCount: number
  readonly validValue: number
  readonly totalRecordCount: number
  readonly totalValue: number
}

export type PnrrWorkerMapSeries = {
  readonly id: PnrrMapSeriesId
  readonly data:
    | readonly HeatmapCountyDataPoint[]
    | readonly HeatmapUATDataPoint[]
  readonly min: number
  readonly max: number
  readonly coveredUnitCount?: number
  readonly totalUnitCount?: number
  readonly excludedValue?: number
  /** With the grant share, which is a minimum here: percent of the money without a published split, by territory. */
  readonly unknownShares?: Readonly<Record<string, number>>
}

export type PnrrWorkerMapSelectionSummary = {
  readonly projectCount: number
  readonly totalValue: number
  readonly comparedProjectCount: number
  readonly topBeneficiaries: readonly {
    readonly key: string
    readonly name: string
    readonly cui: string | null
    readonly count: number
    readonly value: number
  }[]
  readonly components: readonly {
    readonly code: string
    readonly name: string
    readonly color: string
    readonly value: number
  }[]
  readonly comparisonCounts: Readonly<Record<PnrrComparison, number>>
  /** The council of the county, when it has a project there. */
  readonly countyCouncil: { readonly name: string; readonly cui: string } | null
}

export type PnrrWorkerMapModel = {
  readonly seriesId: PnrrMapSeriesId
  readonly granularity: PnrrGranularity
  readonly series: PnrrWorkerMapSeries
  readonly nationalCount: number
  readonly nationalValue?: number
  readonly unmappedCount: number
  readonly unmappedValue?: number
  readonly mappedValue?: number
  readonly uatProjectCount: number
  /** Only with the per-resident figures: the years of the population they use. */
  readonly populationYears?: Pick<PnrrPopulation, 'year' | 'sectorsYear'>
  readonly selectedUat:
    | {
        readonly name: string
        readonly county: string
        readonly natcode: string
      }
    | null
  readonly selectedCountySummary?: PnrrWorkerMapSelectionSummary | null
  readonly selectedUatSummary?: PnrrWorkerMapSelectionSummary | null
  readonly selectedCountyProjects: readonly PnrrWorkerProjectRow[]
  readonly selectedUatProjects: readonly PnrrWorkerProjectRow[]
}

export type PnrrWorkerProjectPage = {
  readonly rows: readonly PnrrWorkerProjectRow[]
  readonly totalCount: number
  readonly page: number
  readonly pageSize: number
  readonly totalPages: number
  readonly sortBy: PnrrProjectSortBy
  readonly sortOrder: 'asc' | 'desc'
}

export type PnrrWorkerBeneficiaryRow = {
  readonly selectionKey?: string
  readonly name: string
  readonly cui: string | null
  readonly aliases: readonly string[]
  readonly count: number
  readonly value: number
  readonly techProgressAvg: number | null
  readonly finProgressAvg: number | null
  readonly primaryComponentCode: string
  readonly extraComponentCount: number
}

export type PnrrWorkerBeneficiaryPage = {
  readonly rows: readonly PnrrWorkerBeneficiaryRow[]
  readonly totalCount: number
  readonly page: number
  readonly pageSize: number
  readonly totalPages: number
  readonly sortBy: PnrrBeneficiarySortBy
  readonly sortOrder: 'asc' | 'desc'
}

export type PnrrWorkerBeneficiaryDetail = PnrrWorkerBeneficiaryRow & {
  readonly projects: readonly PnrrWorkerProjectRow[]
  readonly comparedProjectCount: number
  readonly componentValues: readonly { readonly code: string; readonly value: number }[]
}

export type PnrrWorkerComparisonModel = {
  /** All projects of the other filters: the counts do not change with the comparisons chosen. */
  readonly projectCount: number
  readonly comparedProjectCount: number
  readonly comparisonCounts: Readonly<Record<PnrrComparison, number>>
  /** Of the projects under 30% after the end date, those that stand at 0%. */
  readonly lowAfterEndAtZeroCount: number
  readonly withoutPaidPercentageCount: number
  readonly withPartialPaidPercentageCount: number
  /** The projects of the comparisons chosen, or of all of them. */
  readonly page: PnrrWorkerProjectPage
}

/** Of the whole list, whatever the filters: what the page's help says of it. */
export type PnrrWorkerListFigures = {
  readonly projectCount: number
  readonly recordCount: number
  /** What the projects' total value is made of, in lei. */
  readonly valueParts: {
    readonly eu: number
    readonly national: number
    readonly vat: number
    readonly notCovered: number
  }
}

export type PnrrWorkerFilterFacets = {
  readonly list: PnrrWorkerListFigures
  readonly components: readonly string[]
  readonly counties: readonly string[]
  readonly uats: readonly {
    readonly value: string
    readonly label: string
    readonly description: string
    readonly searchText: string
  }[]
  readonly measures: readonly string[]
  readonly cris: readonly string[]
}

export type PnrrWorkerOverviewModel = {
  readonly aggregates: PnrrAggregates
  readonly topComponents: readonly PnrrWorkerRankedItem[]
  readonly topCounties: readonly PnrrWorkerRankedItem[]
  readonly topBeneficiaries: readonly PnrrWorkerRankedItem[]
  readonly beneficiaryRankingSource: 'reported-payments' | 'listed-project-value'
  readonly beneficiaryRankingScope: 'national' | 'filtered'
  readonly projectPreviewRows: readonly PnrrWorkerProjectRow[]
  readonly emblematicProjectRows: readonly PnrrWorkerProjectRow[]
  readonly histogram: {
    readonly tech: PnrrWorkerHistogramMetric
    readonly fin: PnrrWorkerHistogramMetric
    readonly gap: PnrrWorkerHistogramMetric
  }
  readonly mapPreview: PnrrWorkerMapModel
}

export type PnrrWorkerOverviewSummary = Omit<
  PnrrWorkerOverviewModel,
  'mapPreview'
>

/** What the overview needs from the query meta (the server builds it with the worker's code). */
export type PnrrOverviewMeta = Pick<
  PnrrWorkerMeta,
  | 'projectCount'
  | 'projectRecordCount'
  | 'beneficiaryPaymentCount'
  | 'officialAllocatedTotalEur'
  | 'officialPaidTotalEur'
  | 'officialReceivedTotalEur'
  | 'exchangeRates'
  | 'paidBeneficiaryCount'
  | 'paymentCapability'
  | 'indicatorCapability'
>

/**
 * The overview the server builds for `/pnrr` (SSR and `/api/pnrr/overview`),
 * so the default view needs no raw dataset. `labels` names the active UAT and
 * beneficiary filters the way the worker's facets and beneficiary page would.
 */
export type PnrrServerOverview = {
  readonly fileSetId: string
  readonly overview: PnrrWorkerOverviewSummary
  readonly meta: PnrrOverviewMeta
  readonly labels: {
    readonly uats: readonly { readonly siruta: string; readonly label: string }[]
    readonly beneficiaries: readonly {
      readonly cui: string
      readonly name: string
    }[]
  }
}

export type PnrrServerOverviewMapPreview = {
  readonly fileSetId: string
  readonly mapPreview: PnrrWorkerMapModel
}

export type PnrrWorkerQueryResult = {
  readonly overview: PnrrWorkerOverviewModel
  readonly projectPage: PnrrWorkerProjectPage
  readonly beneficiaryPage: PnrrWorkerBeneficiaryPage
  readonly comparisonModel: PnrrWorkerComparisonModel
  readonly mapModel: PnrrWorkerMapModel
  readonly filterFacets: PnrrWorkerFilterFacets
  readonly meta: PnrrWorkerMeta
}

export type PnrrWorkerProjectResult = {
  readonly project: PnrrProject | null
}

export type PnrrWorkerBeneficiaryResult = {
  readonly beneficiary: PnrrWorkerBeneficiaryDetail | null
}

export type PnrrWorkerCsvResult = {
  readonly csv: string
}

export type PnrrWorkerRequest =
  | {
      readonly id: number
      readonly type: 'query'
      readonly payload: PnrrWorkerQueryPayload
    }
  | {
      readonly id: number
      readonly type: 'getProject'
      readonly payload: { readonly projectId: string }
    }
  | {
      readonly id: number
      readonly type: 'getBeneficiary'
      readonly payload: {
        readonly key?: string | null
        readonly cui?: string | null
        readonly search?: Partial<PnrrSearchState>
      }
    }
  | {
      readonly id: number
      readonly type: 'exportCsv'
      readonly payload: {
        readonly search?: Partial<PnrrSearchState>
      }
    }

export type PnrrWorkerResponse =
  | {
      readonly id: number
      readonly type: 'query'
      readonly payload: PnrrWorkerQueryResult
    }
  | {
      readonly id: number
      readonly type: 'getProject'
      readonly payload: PnrrWorkerProjectResult
    }
  | {
      readonly id: number
      readonly type: 'getBeneficiary'
      readonly payload: PnrrWorkerBeneficiaryResult
    }
  | {
      readonly id: number
      readonly type: 'exportCsv'
      readonly payload: PnrrWorkerCsvResult
    }
  | {
      readonly id: number
      readonly type: 'error'
      readonly error: string
    }

export type PnrrWorkerModel = {
  readonly projects: readonly PnrrProject[]
  readonly records: readonly PnrrProjectRecord[]
  readonly beneficiaryPayments: readonly PnrrBeneficiaryPayment[]
  readonly indicators: PnrrOfficialIndicators | null
  readonly exchangeRates: PnrrExchangeRates | null
  readonly projectCount: number
  readonly projectRecordCount: number
  readonly paymentCapability?: 'legacy_unversioned' | 'degraded'
  readonly indicatorCapability?: 'legacy_unversioned' | 'degraded'
  readonly capabilityReasonCodes?: readonly string[]
}
