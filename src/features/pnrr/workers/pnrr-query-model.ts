import {
  computeAggregates,
  filterProjectsBySearch,
  flattenPnrrProjectRecords,
  getProjectIdentity,
  groupPnrrProjects,
  processPnrrApiObservations,
  processPnrrBeneficiaryPayments,
  processPnrrData,
  processPnrrOfficialIndicators,
} from '../lib/data-transform'
import { PAID_PERCENTAGES_AS_OF } from '../lib/paid-month'
import { PNRR_TITLE_FLAG_SERVED } from '../lib/title-flag'
import { pnrrSourcePageUrl } from '../lib/pnrr-source-url'
import type { PnrrDashboardObservation, PnrrExchangeRates, PnrrLiveProgram } from '@/schemas/pnrr-live'
import { PNRR_COMPONENTS } from '../data/component-definitions'
import {
  EMBLEMATIC_PROJECTS,
  projectMatchesEmblematicConfig,
} from '../data/emblematic-projects'
import {
  COUNTY_NAME_TO_MNEMONIC,
  MNEMONIC_TO_COUNTY_NAME,
} from '../lib/county-mnemonics'
import { buildMapSelectionSummary } from '../lib/map-selection-summary'
import { getPnrrUatLabelsBySiruta } from '../lib/pnrr-uat-labels'
import type { PnrrPopulation } from '../lib/pnrr-population'
import { BUCHAREST_MUNICIPALITY_NATCODE } from '../lib/pnrr-uat-assignment'
import type {
  PnrrBeneficiaryPayment,
  PnrrBeneficiarySortBy,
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
import type {
  PnrrMapSeriesId,
  PnrrWorkerComparisonModel,
  PnrrWorkerBeneficiaryDetail,
  PnrrWorkerBeneficiaryPage,
  PnrrWorkerBeneficiaryRow,
  PnrrWorkerFilterFacets,
  PnrrWorkerHistogramMetric,
  PnrrWorkerListFigures,
  PnrrWorkerMapModel,
  PnrrWorkerMapSelectionSummary,
  PnrrWorkerMapSeries,
  PnrrWorkerMeta,
  PnrrWorkerModel,
  PnrrWorkerOverviewModel,
  PnrrWorkerOverviewSummary,
  PnrrWorkerProjectPage,
  PnrrWorkerProjectRow,
  PnrrWorkerQueryPayload,
  PnrrWorkerQueryResult,
  PnrrWorkerRankedItem,
} from './pnrr-worker-types'
import { PNRR_COMPARISON_VALUES, type PnrrComparison } from '@/schemas/pnrr'

/*
 * The PNRR dashboard's models, built from one release's projects. The server
 * (`server/handlers/pnrr-overview.ts`) runs them for the overview and for every
 * explorer tab. Keep this module free of side effects and of browser or
 * Node-only APIs.
 */

const PROJECT_PAGE_SIZE_DEFAULT = 25
const BENEFICIARY_PAGE_SIZE = 25
const MAP_DETAIL_LIMIT = 100

// Below zero "…" stands between the two limits: a dash beside a minus is hard to read.
const GAP_BUCKETS = [
  { min: -Infinity, max: -50, label: '< −50%', color: '#991b1b' },
  { min: -50, max: -20, label: '−50 … −20%', color: '#ef4444' },
  { min: -20, max: 0, label: '−20 … 0%', color: '#f59e0b' },
  { min: 0, max: 20, label: '0–20%', color: '#6f6f6f' },
  { min: 20, max: 50, label: '20–50%', color: '#3b82f6' },
  { min: 50, max: 100, label: '50–100%', color: '#1d4ed8' },
  { min: 100, max: Infinity, label: '> 100%', color: '#16a34a' },
] as const

const PROGRESS_BUCKETS = [
  { min: 0, max: 10, label: '0–10%', color: '#6f6f6f' },
  { min: 10, max: 25, label: '10–25%', color: '#d97706' },
  { min: 25, max: 50, label: '25–50%', color: '#f59e0b' },
  { min: 50, max: 75, label: '50–75%', color: '#3b82f6' },
  { min: 75, max: 90, label: '75–90%', color: '#1d4ed8' },
  { min: 90, max: 100, label: '90–100%', color: '#b6ff00' },
  { min: 100, max: Infinity, label: '> 100%', color: '#16a34a' },
] as const

type BeneficiarySummaryInternal = {
  readonly selectionKey?: string
  name: string
  readonly cui: string | null
  readonly aliases: Set<string>
  readonly aliasValues: Map<string, number>
  count: number
  value: number
  techProgressSum: number
  techProgressCount: number
  finProgressSum: number
  finProgressCount: number
  readonly componentValues: Map<string, number>
  readonly projects: Map<string, PnrrProject>
}

/**
 * Assembles the model from the processed files. The projects file is required;
 * a payments or indicators file that could not be read degrades the model.
 */
export function assemblePnrrWorkerModel({
  projects,
  projectRecords,
  projectCount,
  projectRecordCount,
  beneficiaryPayments,
  indicators,
  exchangeRates = null,
  baseReasonCodes = ['legacy_unversioned_fileset'],
}: {
  readonly projects: readonly PnrrProject[]
  readonly projectRecords: readonly PnrrProjectRecord[]
  readonly projectCount: number
  readonly projectRecordCount: number
  readonly beneficiaryPayments: {
    readonly available: boolean
    readonly data: readonly PnrrBeneficiaryPayment[]
  }
  readonly indicators: {
    readonly available: boolean
    readonly data: PnrrOfficialIndicators | null
  }
  readonly exchangeRates?: PnrrExchangeRates | null
  readonly baseReasonCodes?: readonly string[]
}): PnrrWorkerModel {
  const reasonCodes: string[] = [...baseReasonCodes]
  if (!beneficiaryPayments.available) {
    reasonCodes.push('beneficiary_payments_unavailable')
  }
  if (!indicators.available) {
    reasonCodes.push('official_indicators_unavailable')
  }

  return {
    projects,
    records: projectRecords,
    beneficiaryPayments: beneficiaryPayments.data,
    indicators: indicators.data,
    exchangeRates,
    projectCount,
    projectRecordCount,
    paymentCapability: beneficiaryPayments.available
      ? 'legacy_unversioned'
      : 'degraded',
    indicatorCapability: indicators.available
      ? 'legacy_unversioned'
      : 'degraded',
    capabilityReasonCodes: reasonCodes,
  }
}

/** The worker's reading of the raw files: processes them and assembles the model. */
export function buildPnrrWorkerModelFromRawFiles({
  rawProjects,
  payments,
  indicators,
}: {
  readonly rawProjects: unknown
  readonly payments: PromiseSettledResult<unknown>
  readonly indicators: PromiseSettledResult<unknown>
}): PnrrWorkerModel {
  const processed = processPnrrData(Array.isArray(rawProjects) ? rawProjects : [])
  const rawPayments = payments.status === 'fulfilled' ? payments.value : []
  const rawIndicators =
    indicators.status === 'fulfilled' ? indicators.value : null

  return assemblePnrrWorkerModel({
    projects: processed.projects,
    projectRecords: processed.projectRecords,
    projectCount: processed.meta.projectCount,
    projectRecordCount: processed.meta.projectRecordCount,
    beneficiaryPayments: {
      available: payments.status === 'fulfilled',
      data: processPnrrBeneficiaryPayments(
        Array.isArray(rawPayments) ? rawPayments : [],
      ),
    },
    indicators: {
      available: indicators.status === 'fulfilled',
      data: processPnrrOfficialIndicators(rawIndicators),
    },
  })
}

function moneyAmount(value: string | null): number | null {
  if (value === null) return null
  const amount = Number(value)
  return Number.isFinite(amount) ? amount : null
}

/**
 * The model of one API release, built on the web server from its dashboard
 * snapshot. The national indicators are the publisher-reported program
 * totals; a missing amount stays missing. The snapshot carries no ORDS fact,
 * so the beneficiary-payment source is unavailable (the dashboard says so)
 * and the beneficiary ranking falls back to listed MIPE project values.
 */
export function buildPnrrWorkerModelFromApiSnapshot({
  observations,
  program,
  exchangeRates,
}: {
  readonly observations: readonly PnrrDashboardObservation[]
  readonly program: PnrrLiveProgram
  readonly exchangeRates: PnrrExchangeRates | null
}): PnrrWorkerModel {
  const processed = processPnrrApiObservations(observations)

  return assemblePnrrWorkerModel({
    projects: processed.projects,
    projectRecords: processed.projectRecords,
    projectCount: processed.meta.projectCount,
    projectRecordCount: processed.meta.projectRecordCount,
    beneficiaryPayments: { available: false, data: [] },
    indicators: {
      available: true,
      data: {
        allocatedTotalEur: moneyAmount(program.allocationEur.amount),
        paidTotalEur: moneyAmount(program.paidEur.amount),
        receivedFromEuEur: moneyAmount(program.receivedEur.amount),
        prefinancingEur: null,
        suspendedEur: null,
        revokedEur: null,
        contractedBeneficiaryCount: null,
        paidBeneficiaryCount: null,
        projectCount: program.projectCount,
        nationalImpactProjectCount: null,
      },
    },
    exchangeRates,
    baseReasonCodes: ['ords_facts_not_in_dashboard_snapshot'],
  })
}

function stableSearchKey(search: Partial<PnrrSearchState> = {}): string {
  return JSON.stringify(
    Object.entries(search)
      .filter(([, value]) => value !== undefined && value !== null)
      .sort(([a], [b]) => a.localeCompare(b)),
  )
}

export type PnrrFilteredProjectsCache = Map<string, readonly PnrrProject[]>

export function createPnrrFilteredProjectsCache(): PnrrFilteredProjectsCache {
  return new Map()
}

export function getFilteredProjects(
  model: PnrrWorkerModel,
  search: Partial<PnrrSearchState> = {},
  filteredProjectsCache: PnrrFilteredProjectsCache,
): readonly PnrrProject[] {
  const key = stableSearchKey({
    ...search,
    page: undefined,
    pageSize: undefined,
    sortBy: undefined,
    sortOrder: undefined,
    beneficiaryPage: undefined,
    beneficiarySortBy: undefined,
    beneficiarySortOrder: undefined,
    panel: undefined,
    panelProjectId: undefined,
    panelBeneficiaryCui: undefined,
    panelCountyCode: undefined,
    panelUatSiruta: undefined,
    mapLat: undefined,
    mapLng: undefined,
    mapZoom: undefined,
    currency: undefined,
    view: undefined,
  })
  const cached = filteredProjectsCache.get(key)
  if (cached) return cached

  const filtered = filterProjectsBySearch(model.projects, search)
  filteredProjectsCache.set(key, filtered)
  if (filteredProjectsCache.size > 40) {
    const firstKey = filteredProjectsCache.keys().next().value
    if (firstKey) filteredProjectsCache.delete(firstKey)
  }
  return filtered
}

function projectToRow(project: PnrrProject): PnrrWorkerProjectRow {
  const { records: _records, primaryRecord: _primaryRecord, ...row } = project
  return row
}

function getProgressValue(
  progress: PnrrProject['techProgress'] | PnrrProject['finProgress'],
): number | null {
  return typeof progress === 'number' ? progress : null
}

function getProjectValue(project: PnrrProject): number {
  return project.listedFundingTotalRon ?? project.listedFundingRon
}

function sortProjects(
  projects: readonly PnrrProject[],
  sortBy: PnrrProjectSortBy,
  sortOrder: 'asc' | 'desc',
): readonly PnrrProject[] {
  return [...projects].sort((a, b) => {
    // A project without a title has no place in the alphabet: after the titled ones, in either direction.
    if (sortBy === 'title' && !a.title !== !b.title) return a.title ? -1 : 1
    let cmp = 0
    switch (sortBy) {
      case 'value':
        cmp = getProjectValue(a) - getProjectValue(b)
        break
      case 'title':
        cmp = a.title.localeCompare(b.title)
        break
      case 'techProgress':
        cmp =
          (getProgressValue(a.techProgress) ?? -1) -
          (getProgressValue(b.techProgress) ?? -1)
        break
      case 'finProgress':
        cmp =
          (getProgressValue(a.finProgress) ?? -1) -
          (getProgressValue(b.finProgress) ?? -1)
        break
      case 'county':
        cmp = a.county.localeCompare(b.county)
        break
      case 'beneficiary':
        cmp = a.beneficiary.localeCompare(b.beneficiary)
        break
      case 'component':
        cmp = a.componentCode.localeCompare(b.componentCode, 'ro', {
          numeric: true,
        })
        break
    }
    return sortOrder === 'asc' ? cmp : -cmp
  })
}

export function buildProjectPage(
  projects: readonly PnrrProject[],
  search: Partial<PnrrSearchState>,
): PnrrWorkerProjectPage {
  const sortBy = search.sortBy ?? 'value'
  const sortOrder = search.sortOrder ?? 'desc'
  const pageSize = Math.min(
    100,
    Math.max(1, search.pageSize ?? PROJECT_PAGE_SIZE_DEFAULT),
  )
  const sorted = sortProjects(projects, sortBy, sortOrder)
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const page = Math.min(Math.max(1, search.page ?? 1), totalPages)
  const start = (page - 1) * pageSize

  return {
    rows: sorted.slice(start, start + pageSize).map(projectToRow),
    totalCount: sorted.length,
    page,
    pageSize,
    totalPages,
    sortBy,
    sortOrder,
  }
}

function normalizeBeneficiaryCui(value: string | null): string | null {
  const normalized = value?.replace(/\D/g, '') ?? ''
  return normalized || null
}

function normalizeBeneficiaryName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

function getBeneficiaryKey(project: PnrrProjectRecord): string {
  const normalizedCui = normalizeBeneficiaryCui(project.cui)
  if (normalizedCui) return `cui:${normalizedCui}`
  const groupKey = project.beneficiaryNormalizedGroupKey ?? project.beneficiaryGroupKey
  if (groupKey) return `observation:${groupKey}`
  const normalizedName = normalizeBeneficiaryName(project.beneficiary)
  if (normalizedName) return `name:${normalizedName}`
  // No CUI and no name (a withheld or masked beneficiary): it stays apart per
  // project instead of merging every unnamed beneficiary into one row.
  return `project:${getProjectIdentity(project)}`
}

function chooseBeneficiaryName(
  aliasValues: ReadonlyMap<string, number>,
): string {
  return (
    [...aliasValues.entries()].sort(([nameA, valueA], [nameB, valueB]) => {
      return valueB - valueA || nameA.localeCompare(nameB, 'ro')
    })[0]?.[0] ?? ''
  )
}

function getPrimaryComponentCode(
  beneficiary: BeneficiarySummaryInternal,
): string {
  let primaryCode = ''
  let primaryValue = -1

  for (const [code, value] of beneficiary.componentValues) {
    if (
      value > primaryValue ||
      (value === primaryValue &&
        code.localeCompare(primaryCode, 'ro', { numeric: true }) < 0)
    ) {
      primaryCode = code
      primaryValue = value
    }
  }

  return primaryCode
}

function buildBeneficiarySummaries(
  projects: readonly PnrrProject[],
): readonly BeneficiarySummaryInternal[] {
  const map = new Map<string, BeneficiarySummaryInternal>()

  for (const project of projects) {
    const projectId = getProjectIdentity(project)
    const recordsByBeneficiary = new Map<string, PnrrProjectRecord[]>()

    for (const record of project.records ?? [project]) {
      const beneficiaryKey = getBeneficiaryKey(record)
      const scopedRecords = recordsByBeneficiary.get(beneficiaryKey)
      if (scopedRecords) {
        scopedRecords.push(record)
      } else {
        recordsByBeneficiary.set(beneficiaryKey, [record])
      }
      const normalizedCui = normalizeBeneficiaryCui(record.cui)
      const existing = map.get(beneficiaryKey)

      if (existing) {
        existing.value += record.listedFundingRon
        existing.aliases.add(record.beneficiary)
        existing.aliasValues.set(
          record.beneficiary,
          (existing.aliasValues.get(record.beneficiary) ?? 0) + record.listedFundingRon,
        )
        existing.componentValues.set(
          record.componentCode,
          (existing.componentValues.get(record.componentCode) ?? 0) +
            record.listedFundingRon,
        )
        continue
      }

      map.set(beneficiaryKey, {
        name: record.beneficiary,
        cui: normalizedCui,
        ...(!normalizedCui && (record.beneficiaryNormalizedGroupKey ?? record.beneficiaryGroupKey)
          ? { selectionKey: beneficiaryKey }
          : {}),
        aliases: new Set([record.beneficiary]),
        aliasValues: new Map([[record.beneficiary, record.listedFundingRon]]),
        count: 0,
        value: record.listedFundingRon,
        techProgressSum: 0,
        techProgressCount: 0,
        finProgressSum: 0,
        finProgressCount: 0,
        componentValues: new Map([[record.componentCode, record.listedFundingRon]]),
        projects: new Map(),
      })
    }

    for (const [beneficiaryKey, scopedRecords] of recordsByBeneficiary) {
      const beneficiary = map.get(beneficiaryKey)
      if (!beneficiary) continue
      const scopedProject = groupPnrrProjects(scopedRecords)[0]
      if (!scopedProject) continue
      beneficiary.projects.set(projectId, scopedProject)
      const techProgress = getProgressValue(scopedProject.techProgress)
      const finProgress = getProgressValue(scopedProject.finProgress)
      if (techProgress !== null) {
        beneficiary.techProgressSum += techProgress
        beneficiary.techProgressCount++
      }
      if (finProgress !== null) {
        beneficiary.finProgressSum += finProgress
        beneficiary.finProgressCount++
      }
    }
  }

  return Array.from(map.values()).map((beneficiary) => {
    beneficiary.name = chooseBeneficiaryName(beneficiary.aliasValues)
    beneficiary.count = beneficiary.projects.size
    return beneficiary
  })
}

function beneficiaryToRow(
  beneficiary: BeneficiarySummaryInternal,
): PnrrWorkerBeneficiaryRow {
  return {
    name: beneficiary.name,
    cui: beneficiary.cui,
    ...(beneficiary.selectionKey ? { selectionKey: beneficiary.selectionKey } : {}),
    aliases: [...beneficiary.aliases]
      .filter((alias) => alias !== beneficiary.name)
      .sort((a, b) => a.localeCompare(b, 'ro')),
    count: beneficiary.count,
    value: beneficiary.value,
    techProgressAvg:
      beneficiary.techProgressCount > 0
        ? beneficiary.techProgressSum / beneficiary.techProgressCount
        : null,
    finProgressAvg:
      beneficiary.finProgressCount > 0
        ? beneficiary.finProgressSum / beneficiary.finProgressCount
        : null,
    primaryComponentCode: getPrimaryComponentCode(beneficiary),
    extraComponentCount: Math.max(0, beneficiary.componentValues.size - 1),
  }
}

function sortBeneficiaries(
  beneficiaries: readonly BeneficiarySummaryInternal[],
  sortBy: PnrrBeneficiarySortBy,
  sortOrder: 'asc' | 'desc',
): readonly BeneficiarySummaryInternal[] {
  return [...beneficiaries].sort((a, b) => {
    let cmp = 0
    switch (sortBy) {
      case 'beneficiary':
        cmp = a.name.localeCompare(b.name)
        break
      case 'count':
        cmp = a.count - b.count
        break
      case 'value':
        cmp = a.value - b.value
        break
      case 'component':
        cmp = getPrimaryComponentCode(a).localeCompare(
          getPrimaryComponentCode(b),
          'ro',
          { numeric: true },
        )
        break
      case 'techProgress':
        cmp =
          (a.techProgressCount > 0
            ? a.techProgressSum / a.techProgressCount
            : -1) -
          (b.techProgressCount > 0
            ? b.techProgressSum / b.techProgressCount
            : -1)
        break
      case 'finProgress':
        cmp =
          (a.finProgressCount > 0
            ? a.finProgressSum / a.finProgressCount
            : -1) -
          (b.finProgressCount > 0 ? b.finProgressSum / b.finProgressCount : -1)
        break
    }
    return sortOrder === 'asc' ? cmp : -cmp
  })
}

export function buildBeneficiaryPage(
  projects: readonly PnrrProject[],
  search: Partial<PnrrSearchState>,
): PnrrWorkerBeneficiaryPage {
  const sortBy = search.beneficiarySortBy ?? 'value'
  const sortOrder = search.beneficiarySortOrder ?? 'desc'
  const pageSize = BENEFICIARY_PAGE_SIZE
  const sorted = sortBeneficiaries(
    buildBeneficiarySummaries(projects),
    sortBy,
    sortOrder,
  )
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const page = Math.min(Math.max(1, search.beneficiaryPage ?? 1), totalPages)
  const start = (page - 1) * pageSize

  return {
    rows: sorted.slice(start, start + pageSize).map(beneficiaryToRow),
    totalCount: sorted.length,
    page,
    pageSize,
    totalPages,
    sortBy,
    sortOrder,
  }
}

export function findBeneficiaryDetail(
  projects: readonly PnrrProject[],
  selector: {
    readonly key?: string | null
    readonly cui?: string | null
  },
): PnrrWorkerBeneficiaryDetail | null {
  const normalizedCui = normalizeBeneficiaryCui(selector.cui ?? null)
  const beneficiary = buildBeneficiarySummaries(projects).find((item) => {
    if (selector.key) {
      if (selector.key === item.selectionKey) return true
      const [selectedName = '', selectedCui = ''] = selector.key.split('\u0000')
      const selectedNormalizedCui = normalizeBeneficiaryCui(selectedCui)
      const sameIdentity = selectedNormalizedCui
        ? normalizeBeneficiaryCui(item.cui) === selectedNormalizedCui
        : item.cui === null
      if (
        sameIdentity &&
        (item.name === selectedName || item.aliases.has(selectedName))
      ) {
        return true
      }
    }
    return Boolean(
      normalizedCui && normalizeBeneficiaryCui(item.cui) === normalizedCui,
    )
  })
  if (!beneficiary) return null
  const beneficiaryProjects = [...beneficiary.projects.values()]

  return {
    ...beneficiaryToRow(beneficiary),
    projects: sortProjects(beneficiaryProjects, 'value', 'desc')
      .slice(0, 100)
      .map(projectToRow),
    comparedProjectCount: beneficiaryProjects.filter((project) => project.comparisons.length > 0).length,
    componentValues: Array.from(beneficiary.componentValues.entries())
      .map(([code, value]) => ({ code, value }))
      .sort((a, b) => b.value - a.value),
  }
}

function buildTopComponents(
  aggregates: ReturnType<typeof computeAggregates>,
): readonly PnrrWorkerRankedItem[] {
  return Object.entries(aggregates.componentStats)
    .map(([code, stats]) => ({
      id: code,
      label: PNRR_COMPONENTS[code]?.nameRo ?? code,
      prefix: PNRR_COMPONENTS[code]?.code ?? code,
      listedFundingRon: stats.value,
      count: stats.count,
      pct:
        aggregates.rawTotalValue > 0
          ? (stats.value / aggregates.rawTotalValue) * 100
          : 0,
      color: PNRR_COMPONENTS[code]?.color ?? '#94a3b8',
    }))
    .sort((a, b) => b.listedFundingRon - a.listedFundingRon)
}

function buildTopCounties(
  aggregates: ReturnType<typeof computeAggregates>,
): readonly PnrrWorkerRankedItem[] {
  return Object.entries(aggregates.countyStats)
    .map(([county, stats]) => ({
      id: county,
      label: county,
      listedFundingRon: stats.value,
      count: stats.count,
      pct:
        aggregates.rawTotalValue > 0
          ? (stats.value / aggregates.rawTotalValue) * 100
          : 0,
    }))
    .sort((a, b) => b.listedFundingRon - a.listedFundingRon)
}

export function buildTopBeneficiaries(
  model: PnrrWorkerModel,
  projects: readonly PnrrProject[],
  aggregates: ReturnType<typeof computeAggregates>,
): readonly PnrrWorkerRankedItem[] {
  const projectBeneficiaries = [...buildBeneficiarySummaries(projects)].sort(
    (a, b) => b.value - a.value,
  )
  const projectBeneficiariesByCui = new Map<
    string,
    BeneficiarySummaryInternal
  >()
  const projectBeneficiariesByName = new Map<
    string,
    BeneficiarySummaryInternal
  >()

  for (const beneficiary of projectBeneficiaries) {
    const cui = normalizeBeneficiaryCui(beneficiary.cui)
    if (cui && !projectBeneficiariesByCui.has(cui)) {
      projectBeneficiariesByCui.set(cui, beneficiary)
    }
    const nameKey = normalizeBeneficiaryName(beneficiary.name)
    if (!projectBeneficiariesByName.has(nameKey)) {
      projectBeneficiariesByName.set(nameKey, beneficiary)
    }
  }

  if (model.beneficiaryPayments.length > 0) {
    const listedPaymentTotalRon = model.beneficiaryPayments.reduce(
      (sum, payment) => sum + payment.valueRon,
      0,
    )
    const denominator = listedPaymentTotalRon

    return model.beneficiaryPayments.slice(0, 100).map((payment) => {
      const cui = normalizeBeneficiaryCui(payment.cui)
      const projectBeneficiary =
        (cui ? projectBeneficiariesByCui.get(cui) : undefined) ??
        projectBeneficiariesByName.get(
          normalizeBeneficiaryName(payment.beneficiary),
        )
      const listedFundingRon = payment.valueRon

      return {
        id: cui ?? payment.beneficiary,
        itemKey: payment.id,
        label: payment.beneficiary,
        beneficiaryCui: cui,
        listedFundingRon,
        count: projectBeneficiary?.count ?? 0,
        pct: denominator > 0 ? (listedFundingRon / denominator) * 100 : 0,
        secondaryListedFundingRon: projectBeneficiary?.value,
      }
    })
  }

  return projectBeneficiaries.slice(0, 100).map((beneficiary) => ({
    id: beneficiary.cui ?? beneficiary.selectionKey ?? beneficiary.name,
    itemKey: beneficiary.selectionKey ?? `${beneficiary.name}\u0000${beneficiary.cui ?? ''}`,
    label: beneficiary.name,
    beneficiaryCui: beneficiary.cui,
    listedFundingRon: beneficiary.value,
    count: beneficiary.count,
    pct:
      aggregates.rawTotalValue > 0
        ? (beneficiary.value / aggregates.rawTotalValue) * 100
        : 0,
  }))
}

function buildEmblematicRows(
  projects: readonly PnrrProject[],
): readonly PnrrWorkerProjectRow[] {
  const matched: PnrrProject[] = []

  for (const config of EMBLEMATIC_PROJECTS) {
    let bestMatch: PnrrProject | null = null

    for (const project of projects) {
      const projectComponentCodes = project.componentCodes ?? [
        project.componentCode,
      ]
      const isCandidate =
        projectComponentCodes.some((code) =>
          config.componentCodes.includes(code),
        ) && projectMatchesEmblematicConfig(project.title, config)

      if (
        isCandidate &&
        (!bestMatch || getProjectValue(project) > getProjectValue(bestMatch))
      ) {
        bestMatch = project
      }
    }

    if (bestMatch) matched.push(bestMatch)
  }

  return matched.slice(0, 9).map(projectToRow)
}

/** Exactly 100% counts in the bar that ends there; "> 100%" holds only more. */
function isInBucket(
  value: number,
  bucket: { readonly min: number; readonly max: number },
): boolean {
  if (value === 100) return bucket.max === 100
  return value >= bucket.min && value < bucket.max
}

function buildHistogramMetric(
  records: readonly PnrrProjectRecord[],
  metric: 'tech' | 'fin' | 'gap',
): PnrrWorkerHistogramMetric {
  const recordCount = records.length
  const totalValue = records.reduce((sum, p) => sum + p.listedFundingRon, 0)

  if (metric === 'gap') {
    const valid = records.filter(
      (p) =>
        typeof p.techProgress === 'number' && typeof p.finProgress === 'number',
    )
    const validValue = valid.reduce((sum, p) => sum + p.listedFundingRon, 0)

    return {
      data: GAP_BUCKETS.map((bucket) => {
        const matches = valid.filter((p) => {
          const gap = (p.techProgress as number) - (p.finProgress as number)
          return isInBucket(gap, bucket)
        })
        return {
          label: bucket.label,
          count: matches.length,
          value: matches.reduce((sum, p) => sum + p.listedFundingRon, 0),
          color: bucket.color,
        }
      }),
      countCoveragePercent:
        recordCount > 0 ? (valid.length / recordCount) * 100 : 0,
      valueCoveragePercent:
        totalValue > 0 ? (validValue / totalValue) * 100 : 0,
      validCount: valid.length,
      validValue,
      totalRecordCount: recordCount,
      totalValue,
    }
  }

  const key = metric === 'tech' ? 'techProgress' : 'finProgress'
  const valid = records.filter((p) => typeof p[key] === 'number')
  const validValue = valid.reduce((sum, p) => sum + p.listedFundingRon, 0)

  return {
    data: PROGRESS_BUCKETS.map((bucket) => {
      const matches = valid.filter((p) => isInBucket(p[key] as number, bucket))
      return {
        label: bucket.label,
        count: matches.length,
        value: matches.reduce((sum, p) => sum + p.listedFundingRon, 0),
        color: bucket.color,
      }
    }),
    countCoveragePercent:
      recordCount > 0 ? (valid.length / recordCount) * 100 : 0,
    valueCoveragePercent: totalValue > 0 ? (validValue / totalValue) * 100 : 0,
    validCount: valid.length,
    validValue,
    totalRecordCount: recordCount,
    totalValue,
  }
}

function buildHistogram(
  records: readonly PnrrProjectRecord[],
): PnrrWorkerOverviewModel['histogram'] {
  return {
    tech: buildHistogramMetric(records, 'tech'),
    fin: buildHistogramMetric(records, 'fin'),
    gap: buildHistogramMetric(records, 'gap'),
  }
}

function getTechnicalProgressValue(
  progress: PnrrProjectRecord['techProgress'],
): number | null {
  return typeof progress === 'number' ? progress : null
}

function countUniqueRecords(records: readonly PnrrProjectRecord[]): number {
  return new Set(records.map((record) => getProjectIdentity(record))).size
}

function buildMapSelection(
  records: readonly PnrrProjectRecord[],
  county: string | null = null,
): {
  readonly summary: PnrrWorkerMapSelectionSummary
  readonly projects: readonly PnrrWorkerProjectRow[]
} {
  const groupedProjects = sortProjects(
    groupPnrrProjects(records),
    'value',
    'desc',
  )

  return {
    summary: buildMapSelectionSummary(groupedProjects, county),
    projects: groupedProjects.slice(0, MAP_DETAIL_LIMIT).map(projectToRow),
  }
}

function buildMapSeries(
  records: readonly PnrrProjectRecord[],
  seriesId: PnrrMapSeriesId,
  granularity: PnrrGranularity,
  population: PnrrPopulation | null,
): PnrrWorkerMapSeries {
  if (granularity === 'uat') {
    return buildUatSeries(records, seriesId, population)
  }
  return buildCountySeries(records, seriesId, population)
}

type ProjectProgressAccumulator = Map<string, { sum: number; count: number }>

function addProjectProgress(
  accumulator: ProjectProgressAccumulator,
  projectId: string,
  value: number | null,
): void {
  if (value === null) return
  const existing = accumulator.get(projectId)
  if (existing) {
    existing.sum += value
    existing.count++
  } else {
    accumulator.set(projectId, { sum: value, count: 1 })
  }
}

function getProjectWeightedProgress(
  accumulator: ProjectProgressAccumulator,
): number | null {
  if (accumulator.size === 0) return null
  const projectMeans = [...accumulator.values()].map(
    ({ sum, count }) => sum / count,
  )
  return (
    projectMeans.reduce((sum, progress) => sum + progress, 0) /
    projectMeans.length
  )
}

type FundedTerritory = { readonly totalValue: number; readonly mixedValue: number }

/** A territory without money has no grant share, and is not one that lacks it either. */
function getSeriesEntries<TEntry extends FundedTerritory>(
  territories: ReadonlyMap<string, TEntry>,
  seriesId: PnrrMapSeriesId,
): readonly TEntry[] {
  const entries = [...territories.values()]
  return seriesId === 'grant-share' ? entries.filter((entry) => entry.totalValue > 0) : entries
}

/** Percent of each territory's money listed as grant and loan together, with no published split. */
function getUnknownShares(territories: ReadonlyMap<string, FundedTerritory>): Readonly<Record<string, number>> {
  return Object.fromEntries(
    [...territories].flatMap(([code, { totalValue, mixedValue }]) =>
      mixedValue > 0 ? [[code, (mixedValue / totalValue) * 100]] : [],
    ),
  )
}

function buildCountySeries(
  records: readonly PnrrProjectRecord[],
  seriesId: PnrrMapSeriesId,
  populations: PnrrPopulation | null,
): PnrrWorkerMapSeries {
  const agg = new Map<
    string,
    {
      countyName: string
      mnemonic: string
      totalValue: number
      projectIds: Set<string>
      grantValue: number
      mixedValue: number
      techProgressByProject: ProjectProgressAccumulator
    }
  >()

  for (const p of records) {
    if (p.county === 'Național') continue
    const mnemonic = COUNTY_NAME_TO_MNEMONIC[p.county]
    if (!mnemonic) continue
    const existing = agg.get(mnemonic)
    const techProgress = getTechnicalProgressValue(p.techProgress)
    const projectId = getProjectIdentity(p)

    if (existing) {
      existing.totalValue += p.listedFundingRon
      existing.projectIds.add(projectId)
      if (p.fundingSource === 'grant') existing.grantValue += p.listedFundingRon
      if (p.fundingSource === 'grant/loan') existing.mixedValue += p.listedFundingRon
      addProjectProgress(
        existing.techProgressByProject,
        projectId,
        techProgress,
      )
      continue
    }

    agg.set(mnemonic, {
      countyName: p.county,
      mnemonic,
      totalValue: p.listedFundingRon,
      projectIds: new Set([projectId]),
      grantValue: p.fundingSource === 'grant' ? p.listedFundingRon : 0,
      mixedValue: p.fundingSource === 'grant/loan' ? p.listedFundingRon : 0,
      techProgressByProject: new Map(),
    })
    addProjectProgress(
      agg.get(mnemonic)!.techProgressByProject,
      projectId,
      techProgress,
    )
  }

  let excludedValue = 0
  const entries = getSeriesEntries(agg, seriesId)
  const data: HeatmapCountyDataPoint[] = entries
    .flatMap((entry) => {
      const population = populations?.byTerritory.get(entry.mnemonic) ?? null
      const implementationRate = getProjectWeightedProgress(
        entry.techProgressByProject,
      )
      if (
        (seriesId === 'per-capita' && (!population || population <= 0)) ||
        (seriesId === 'implementation-rate' && implementationRate === null)
      ) {
        excludedValue += entry.totalValue
        return []
      }

      let amount = entry.totalValue
      if (seriesId === 'project-count') amount = entry.projectIds.size
      if (seriesId === 'per-capita') amount = entry.totalValue / population!
      if (seriesId === 'grant-share') {
        amount = (entry.grantValue / entry.totalValue) * 100
      }
      if (seriesId === 'implementation-rate') {
        amount = implementationRate!
      }

      return {
        county_code: entry.mnemonic,
        county_name: entry.countyName,
        county_population: population ?? 0,
        amount,
        total_amount: entry.totalValue,
        per_capita_amount:
          population && population > 0 ? entry.totalValue / population : 0,
        county_entity: { cui: '', name: entry.countyName },
      }
    })
    .sort((a, b) => b.amount - a.amount)

  return {
    ...makeMapSeries(seriesId, data, entries.length, excludedValue),
    ...(seriesId === 'grant-share' ? { unknownShares: getUnknownShares(agg) } : {}),
  }
}

/**
 * Whether the locality map draws this place. The city hall of Bucharest has no
 * shape of its own: the map shows the six sectors.
 */
function isDrawnLocality(sirutaCode: string | null): sirutaCode is string {
  return sirutaCode !== null && sirutaCode !== BUCHAREST_MUNICIPALITY_NATCODE
}

function buildUatSeries(
  records: readonly PnrrProjectRecord[],
  seriesId: PnrrMapSeriesId,
  populations: PnrrPopulation | null,
): PnrrWorkerMapSeries {
  const agg = new Map<
    string,
    {
      sirutaCode: string
      totalValue: number
      projectIds: Set<string>
      grantValue: number
      mixedValue: number
      techProgressByProject: ProjectProgressAccumulator
    }
  >()

  for (const p of records) {
    if (!isDrawnLocality(p.sirutaCode)) continue
    const existing = agg.get(p.sirutaCode)
    const techProgress = getTechnicalProgressValue(p.techProgress)
    const projectId = getProjectIdentity(p)

    if (existing) {
      existing.totalValue += p.listedFundingRon
      existing.projectIds.add(projectId)
      if (p.fundingSource === 'grant') existing.grantValue += p.listedFundingRon
      if (p.fundingSource === 'grant/loan') existing.mixedValue += p.listedFundingRon
      addProjectProgress(
        existing.techProgressByProject,
        projectId,
        techProgress,
      )
      continue
    }

    agg.set(p.sirutaCode, {
      sirutaCode: p.sirutaCode,
      totalValue: p.listedFundingRon,
      projectIds: new Set([projectId]),
      grantValue: p.fundingSource === 'grant' ? p.listedFundingRon : 0,
      mixedValue: p.fundingSource === 'grant/loan' ? p.listedFundingRon : 0,
      techProgressByProject: new Map(),
    })
    addProjectProgress(
      agg.get(p.sirutaCode)!.techProgressByProject,
      projectId,
      techProgress,
    )
  }

  let excludedValue = 0
  const entries = getSeriesEntries(agg, seriesId)
  const data: HeatmapUATDataPoint[] = entries
    .flatMap((entry) => {
      const population = populations?.byTerritory.get(entry.sirutaCode) ?? null
      const implementationRate = getProjectWeightedProgress(
        entry.techProgressByProject,
      )
      if (
        (seriesId === 'per-capita' && (!population || population <= 0)) ||
        (seriesId === 'implementation-rate' && implementationRate === null)
      ) {
        excludedValue += entry.totalValue
        return []
      }

      let amount = entry.totalValue
      if (seriesId === 'project-count') amount = entry.projectIds.size
      if (seriesId === 'per-capita') amount = entry.totalValue / population!
      if (seriesId === 'grant-share') {
        amount = (entry.grantValue / entry.totalValue) * 100
      }
      if (seriesId === 'implementation-rate') {
        amount = implementationRate!
      }

      return {
      uat_id: entry.sirutaCode,
      uat_code: entry.sirutaCode,
      uat_name: '',
        siruta_code: entry.sirutaCode,
        county_code: '',
        county_name: '',
        population: population ?? 0,
        amount,
        total_amount: entry.totalValue,
        per_capita_amount:
          population && population > 0 ? entry.totalValue / population : 0,
      }
    })
    .sort((a, b) => b.amount - a.amount)

  return {
    ...makeMapSeries(seriesId, data, entries.length, excludedValue),
    ...(seriesId === 'grant-share' ? { unknownShares: getUnknownShares(agg) } : {}),
  }
}

function makeMapSeries(
  seriesId: PnrrMapSeriesId,
  data: readonly HeatmapCountyDataPoint[] | readonly HeatmapUATDataPoint[],
  totalUnitCount: number,
  excludedValue: number,
): PnrrWorkerMapSeries {
  const amounts = data.map((point) => point.amount)
  return {
    id: seriesId,
    data,
    min: amounts.length > 0 ? amounts.reduce((a, b) => Math.min(a, b)) : 0,
    max: amounts.length > 0 ? amounts.reduce((a, b) => Math.max(a, b)) : 0,
    coveredUnitCount: data.length,
    totalUnitCount,
    excludedValue,
  }
}

export function buildMapModel(
  records: readonly PnrrProjectRecord[],
  search: Partial<PnrrSearchState>,
  seriesId: PnrrMapSeriesId,
  granularity: PnrrGranularity,
  /** For the per-resident figures only; without it their territories are left out. */
  population: PnrrPopulation | null = null,
): PnrrWorkerMapModel {
  const selectedCounty =
    search.panel === 'map-county' && search.panelCountyCode
      ? (MNEMONIC_TO_COUNTY_NAME[search.panelCountyCode] ?? null)
      : null
  const selectedUatLabel =
    search.panel === 'map-uat' && search.panelUatSiruta
      ? getPnrrUatLabelsBySiruta().get(search.panelUatSiruta)
      : undefined
  const matchingUatRecord =
    search.panel === 'map-uat' && search.panelUatSiruta
      ? records.find((record) => record.sirutaCode === search.panelUatSiruta)
      : undefined
  const selectedUat =
    search.panel === 'map-uat' && search.panelUatSiruta
      ? {
          name:
            selectedUatLabel?.name ??
            matchingUatRecord?.locality ??
            search.panelUatSiruta,
          county: selectedUatLabel?.county ?? matchingUatRecord?.county ?? '',
          natcode: search.panelUatSiruta,
        }
      : null
  const selectedCountySelection = selectedCounty
    ? buildMapSelection(
        records.filter((record) => record.county === selectedCounty),
        selectedCounty,
      )
    : null
  const selectedUatSelection = selectedUat
    ? buildMapSelection(
        records.filter((record) => record.sirutaCode === selectedUat.natcode),
      )
    : null
  const nationalRecords = records.filter(
    (record) => record.county === 'Național',
  )
  const mappedRecords = records.filter((record) => {
    if (record.county === 'Național') return false
    if (granularity === 'uat') return isDrawnLocality(record.sirutaCode)
    return Boolean(COUNTY_NAME_TO_MNEMONIC[record.county])
  })
  const unmappedRecords = records.filter((record) => {
    if (record.county === 'Național') return false
    if (granularity === 'uat') return !isDrawnLocality(record.sirutaCode)
    return !COUNTY_NAME_TO_MNEMONIC[record.county]
  })

  return {
    seriesId,
    granularity,
    series: buildMapSeries(records, seriesId, granularity, population),
    ...(seriesId === 'per-capita' && population
      ? { populationYears: { year: population.year, sectorsYear: population.sectorsYear } }
      : {}),
    nationalCount: countUniqueRecords(nationalRecords),
    nationalValue: nationalRecords.reduce(
      (sum, record) => sum + record.listedFundingRon,
      0,
    ),
    unmappedCount: countUniqueRecords(unmappedRecords),
    unmappedValue: unmappedRecords.reduce(
      (sum, record) => sum + record.listedFundingRon,
      0,
    ),
    mappedValue: mappedRecords.reduce(
      (sum, record) => sum + record.listedFundingRon,
      0,
    ),
    uatProjectCount: new Set(
      records
        .filter((record) => isDrawnLocality(record.sirutaCode))
        .map((record) => getProjectIdentity(record)),
    ).size,
    selectedUat,
    selectedCountySummary: selectedCountySelection?.summary ?? null,
    selectedUatSummary: selectedUatSelection?.summary ?? null,
    selectedCountyProjects: selectedCountySelection?.projects ?? [],
    selectedUatProjects: selectedUatSelection?.projects ?? [],
  }
}

function buildListFigures(records: readonly PnrrProjectRecord[]): PnrrWorkerListFigures {
  const sum = (read: (record: PnrrProjectRecord) => number | null | undefined) =>
    records.reduce((total, record) => total + (record.repeatsOtherRecord ? 0 : (read(record) ?? 0)), 0)
  return {
    projectCount: new Set(records.map(getProjectIdentity)).size,
    recordCount: records.length,
    valueParts: {
      eu: sum((record) => record.listedFundingRon),
      national: sum((record) => record.nationalContributionRon),
      vat: sum((record) => record.vatValueRon),
      notCovered: sum((record) => record.ineligibleValueRon),
    },
  }
}

export function buildFilterFacets(
  records: readonly PnrrProjectRecord[],
): PnrrWorkerFilterFacets {
  const uats = new Map<
    string,
    { readonly name: string; readonly county: string }
  >()
  for (const record of records) {
    if (!record.sirutaCode || !record.locality || record.county === 'Național')
      continue
    const existing = uats.get(record.sirutaCode)
    if (!existing || record.locality.localeCompare(existing.name, 'ro') < 0) {
      uats.set(record.sirutaCode, {
        name: record.locality,
        county: record.county,
      })
    }
  }

  return {
    list: buildListFigures(records),
    components: Array.from(
      new Set(records.map((record) => record.componentCode)),
    ).sort(),
    counties: Array.from(
      new Set(records.map((record) => record.county)),
    ).sort(),
    uats: Array.from(uats.entries())
      .map(([siruta, uat]) => ({
        value: siruta,
        label: uat.name,
        description: uat.county,
        searchText: `${uat.name} ${siruta}`,
      }))
      .sort((a, b) => {
        const countyCompare = a.description.localeCompare(b.description, 'ro')
        return countyCompare || a.label.localeCompare(b.label, 'ro')
      }),
    measures: Array.from(
      new Set(
        records.flatMap((record) => {
          const prefix = `${record.componentCode}.${record.measureCode}`
          return record.fundingSource === 'grant/loan'
            ? [`${prefix}.grant`, `${prefix}.loan`]
            : [`${prefix}.${record.fundingSource}`]
        }),
      ),
    ).sort(),
    cris: Array.from(new Set(records.map((record) => record.cri))).sort(),
  }
}

/**
 * The tab of the comparisons, largest projects first. `projects` are those of
 * the other filters: the comparisons chosen pick the rows, never the counts.
 */
export function buildComparisonModel(
  projects: readonly PnrrProject[],
  search: Partial<PnrrSearchState>,
): PnrrWorkerComparisonModel {
  const { comparisonCounts, comparedProjectCount } = computeAggregates(flattenPnrrProjectRecords(projects))
  const chosen = search.comparisons?.length ? search.comparisons : PNRR_COMPARISON_VALUES
  const matching = projects.filter((project) => chosen.some((comparison) => project.comparisons.includes(comparison)))
  const published = projects.map(getPaidPercentageState)

  return {
    projectCount: projects.length,
    comparedProjectCount,
    comparisonCounts,
    lowAfterEndAtZeroCount: projects.filter(isLowAfterEndAtZero).length,
    withoutPaidPercentageCount: published.filter((state) => state === 'none').length,
    withPartialPaidPercentageCount: published.filter((state) => state === 'part').length,
    page: buildProjectPage(matching, { ...search, sortBy: 'value', sortOrder: 'desc' }),
  }
}

/** Every record that raised the comparison stands at 0%: perhaps only its report is missing. */
function isLowAfterEndAtZero(project: PnrrProject): boolean {
  const raised = (project.records ?? [project]).filter((record) => record.comparisons.includes('low-after-end'))
  return raised.length > 0 && raised.every((record) => record.techProgress === 0)
}

function getPaidPercentageState(project: PnrrProject): 'all' | 'part' | 'none' {
  const records = (project.records ?? [project]).filter((record) => !record.repeatsOtherRecord)
  const published = records.filter((record) => typeof record.finProgress === 'number').length
  return published === 0 ? 'none' : published === records.length ? 'all' : 'part'
}

/** The overview without its map preview: what the server renders for `/pnrr`. */
export function buildOverviewSummary(
  model: PnrrWorkerModel,
  projects: readonly PnrrProject[],
  records: readonly PnrrProjectRecord[],
  aggregates: ReturnType<typeof computeAggregates>,
): PnrrWorkerOverviewSummary {
  return {
    aggregates,
    topComponents: buildTopComponents(aggregates),
    topCounties: buildTopCounties(aggregates),
    topBeneficiaries: buildTopBeneficiaries(model, projects, aggregates),
    beneficiaryRankingSource:
      model.beneficiaryPayments.length > 0
        ? 'reported-payments'
        : 'listed-project-value',
    beneficiaryRankingScope:
      model.beneficiaryPayments.length > 0 ? 'national' : 'filtered',
    projectPreviewRows: sortProjects(projects, 'value', 'desc')
      .slice(0, 8)
      .map(projectToRow),
    emblematicProjectRows: buildEmblematicRows(projects),
    histogram: buildHistogram(records),
  }
}

/** The overview's UAT map preview (a large series, so the server sends it apart). */
export function buildOverviewMapPreview(
  records: readonly PnrrProjectRecord[],
  search: Partial<PnrrSearchState>,
): PnrrWorkerMapModel {
  return buildMapModel(records, search, 'total-value', 'uat')
}

export function buildOverview(
  model: PnrrWorkerModel,
  projects: readonly PnrrProject[],
  records: readonly PnrrProjectRecord[],
  aggregates: ReturnType<typeof computeAggregates>,
  search: Partial<PnrrSearchState>,
): PnrrWorkerOverviewModel {
  return {
    ...buildOverviewSummary(model, projects, records, aggregates),
    mapPreview: buildOverviewMapPreview(records, search),
  }
}

function escapeCsv(value: string): string {
  const safeValue = /^(?:[\t\r]|\s*[=+\-@])/.test(value) ? `'${value}` : value
  if (
    safeValue.includes(',') ||
    safeValue.includes('\n') ||
    safeValue.includes('\r') ||
    safeValue.includes('"')
  ) {
    return `"${safeValue.replace(/"/g, '""')}"`
  }
  return safeValue
}

function formatProgressForCsv(
  progress: PnrrProject['techProgress'],
): string | number {
  if (progress === null) return ''
  if (progress === 'under-30-reported') return 'UNDER 30% (REPORTED CATEGORY)'
  if (progress === 'in-implementation') {
    return 'IN IMPLEMENTATION (PERCENTAGE NOT PUBLISHED)'
  }
  return progress
}

/** The file is Romanian whatever the page's language, like its other columns of this kind. */
const CSV_COMPARISON_NAMES: Readonly<Record<PnrrComparison, string>> = {
  'low-after-end': 'Sub 30% realizat, după data de finalizare',
  'paid-at-zero': 'Plăți la 0% realizat',
  'over-100-paid': 'Peste 100% plătit',
  'paid-far-ahead': 'Plătit cu mult peste realizat',
}

/** With several records, those that raised a comparison: the file's other columns are those of the largest. */
function formatComparisonsForCsv({ comparisonMatches = [], recordCount = 1 }: PnrrProject): string {
  return comparisonMatches
    .map(({ comparison, measureFullCode, techProgress, finProgress, endDate }) => {
      const name = CSV_COMPARISON_NAMES[comparison]
      const percent = (value: number | null) => (value === null ? 'fără procent' : `${value}%`)
      return recordCount < 2 ? name : `${name} (${measureFullCode}: realizat ${percent(techProgress)}, plătit ${percent(finProgress)}, finalizare ${endDate ?? 'nepublicată'})`
    })
    .join('; ')
}

export function buildCsv(
  projects: readonly PnrrProject[],
  search: Partial<PnrrSearchState>,
  /** The API release the rows come from. */
  sourceId: string,
): string {
  const headers = [
    'source_fileset_id',
    'source_url',
    'scope_note',
    'id_angajament',
    'contract_number',
    'record_count',
    'Title',
    'Beneficiary',
    'CUI',
    'County',
    'Locality',
    'Component',
    'Measure',
    'All components',
    'All measures',
    'All funding sources',
    'All counties',
    'CRI',
    'CRI name',
    'Funding source',
    'Listed EU funding (RON)',
    'Commitment date',
    'Start date',
    'End date',
    'Source beneficiary type',
    'Impact',
    'Progres tehnic raportat',
    'Progres financiar raportat',
    'Ce merită verificat',
    ...(PNRR_TITLE_FLAG_SERVED ? ['Title note'] : []),
    'Data progresului financiar',
  ]
  const rows = sortProjects(
    projects,
    search.sortBy ?? 'value',
    search.sortOrder ?? 'desc',
  ).map((project) => [
    sourceId,
    // The dashboard page, never MIPE's JSON file (owner, 5 Dec 2026).
    pnrrSourcePageUrl(project.sourceUrl),
    'Grouped project; listed EU funding includes only MIPE record slices matching the active filters',
    project.engagementId ?? '',
    project.contractNumber ?? '',
    project.recordCount ?? project.records?.length ?? 1,
    project.title,
    project.beneficiary,
    project.cui ?? '',
    project.county,
    project.locality,
    project.componentCode,
    project.measureFullCode,
    (project.componentCodes ?? [project.componentCode]).join(' + '),
    (project.measureFullCodes ?? [project.measureFullCode]).join(' + '),
    (project.fundingSources ?? [project.fundingSource]).join(' + '),
    (project.counties ?? [project.county]).join(' + '),
    project.cri,
    project.criName ?? '',
    project.fundingSource,
    project.listedFundingRon,
    project.commitmentDate ?? '',
    project.startDate ?? '',
    project.endDate ?? '',
    project.sourceBeneficiaryType ?? '',
    project.impact ?? '',
    formatProgressForCsv(project.techProgress),
    formatProgressForCsv(project.finProgress),
    formatComparisonsForCsv(project),
    // Beside an empty title, why: the API withholds it. Empty where the source gives none.
    ...(PNRR_TITLE_FLAG_SERVED ? [project.titleWithheld ? "The title is not shown because it may contain a person's name." : ''] : []),
    // The day the ministry's percentage describes; a row without one has nothing to date (owner, 2 January 2027).
    typeof project.finProgress === 'number' ? PAID_PERCENTAGES_AS_OF : '',
  ])

  return [
    headers.join(','),
    ...rows.map((row) =>
      row.map((value) => escapeCsv(String(value))).join(','),
    ),
  ].join('\r\n')
}

export function buildQueryMeta(
  model: PnrrWorkerModel,
  aggregates: ReturnType<typeof computeAggregates>,
): PnrrWorkerMeta {
  return {
    projectCount: aggregates.projectCount,
    projectRecordCount: aggregates.projectRecordCount,
    source: 'worker',
    paymentSource: 'worker',
    indicatorSource: 'worker',
    beneficiaryPaymentCount: model.beneficiaryPayments.length,
    officialAllocatedTotalEur: model.indicators?.allocatedTotalEur ?? null,
    officialReceivedTotalEur: model.indicators?.receivedFromEuEur ?? null,
    officialPaidTotalEur: model.indicators?.paidTotalEur ?? null,
    exchangeRates: model.exchangeRates,
    paidBeneficiaryCount: model.indicators?.paidBeneficiaryCount ?? null,
    projectCapability: 'legacy_unversioned',
    paymentCapability: model.paymentCapability ?? 'legacy_unversioned',
    indicatorCapability: model.indicatorCapability ?? 'legacy_unversioned',
    laneFreshness: {
      projects: 'legacy_unversioned',
      payments: model.paymentCapability ?? 'legacy_unversioned',
      indicators: model.indicatorCapability ?? 'legacy_unversioned',
    },
    capabilityReasonCodes: model.capabilityReasonCodes ?? [],
  }
}

export function buildPnrrQueryResult(
  model: PnrrWorkerModel,
  payload: PnrrWorkerQueryPayload,
  filteredProjectsCache: PnrrFilteredProjectsCache,
): PnrrWorkerQueryResult {
  const search = payload.search ?? {}
  const projects = getFilteredProjects(model, search, filteredProjectsCache)
  const comparisonBaseProjects = getFilteredProjects(model, { ...search, comparisons: undefined }, filteredProjectsCache)
  const records = flattenPnrrProjectRecords(projects)
  const aggregates = computeAggregates(projects)
  const mapSeriesId = payload.mapSeriesId ?? 'total-value'
  const granularity = search.granularity === 'uat' ? 'uat' : 'county'

  return {
    overview: buildOverview(model, projects, records, aggregates, search),
    projectPage: buildProjectPage(projects, search),
    beneficiaryPage: buildBeneficiaryPage(projects, search),
    comparisonModel: buildComparisonModel(comparisonBaseProjects, search),
    mapModel: buildMapModel(records, search, mapSeriesId, granularity),
    filterFacets: buildFilterFacets(model.records),
    meta: buildQueryMeta(model, aggregates),
  }
}

export function findPnrrProject(
  model: PnrrWorkerModel,
  projectId: string,
): PnrrProject | null {
  return model.projects.find((project) => project.id === projectId) ?? null
}
