import { getInsDatasetDetails } from './ins-bootstrap-fetchers'
import { inspectSourceSeries } from '@/lib/ins/source-series'
import { InsSourcePageError } from '@/lib/ins/source-pages'
import {
  fetchInsSourceVector,
  fetchInsSourceInspection,
} from './ins-source-fetcher'
import { createLogger } from '@/lib/logger'
import { graphqlQuery, isRefusedInput } from '@/lib/graphql/graphql-client'
import { insSourceDescriptorSchema } from '@/lib/ins/source-contract'
import { SERIES_MAX_ROWS } from '../../lib/dataset-selection'
import type {
  InsDatasetFilterInput,
  InsEntitySelectorInput,
  InsObservationFilterInput,
  InsTerritoryFilterInput,
  NativeInsUatDatasetGroup,
} from '@/schemas/ins'
import type {
  StatisticsContextNode,
  StatisticsDatasetPage,
  StatisticsDatasetSeries,
  StatisticsDatasetTier0,
  StatisticsLatestValue,
  StatisticsLandingCatalog,
  StatisticsRelatedDatasets,
  StatisticsTerritorySearchResult,
  StatisticsTerritorySearchRow,
} from '@/schemas/statistics'
import {
  INS_DATASETS_EXPLORER_QUERY,
  INS_TERRITORIES_QUERY,
  STATISTICS_CONTEXT_TREE_QUERY,
  STATISTICS_RELATED_DATASETS_QUERY,
  STATISTICS_DATASET_TIER0_QUERY,
  STATISTICS_TERRITORY_HUB_CONTEXT_QUERY,
  STATISTICS_TERRITORY_HUB_QUERY,
  STATISTICS_LANDING_CATALOG_QUERY,
} from './ins-queries'
import {
  mapDatasetDetails,
  mapDatasetSummary,
  mapLatestValue,
  mapRelatedDatasets,
  mapTerritorySearchRow,
} from './statistics-mappers'
import {
  insDatasetsExplorerResponseRawSchema,
  insTerritoriesResponseRawSchema,
  statisticsContextTreeResponseRawSchema,
  statisticsRelatedDatasetsRawSchema,
  statisticsDatasetTier0ResponseRawSchema,
  statisticsTerritoryHubContextResponseRawSchema,
  statisticsTerritoryHubResponseRawSchema,
  statisticsLandingCatalogResponseRawSchema,
} from './statistics-raw-schemas'

/**
 * Validated fetchers for the statistics product surfaces (territory search and
 * the dataset explorer). Unlike the unvalidated fetchers in `legacy/ins-fetchers.ts`, these
 * parse the wire payload before mapping it, so a server contract change fails
 * loudly at the query boundary instead of rendering as blank cells.
 */

const logger = createLogger('statistics-fetchers')

export async function searchInsTerritories(params: {
  filter?: InsTerritoryFilterInput
  limit?: number
  offset?: number
  signal?: AbortSignal
}): Promise<StatisticsTerritorySearchResult> {
  const response = await graphqlQuery<unknown>(
    INS_TERRITORIES_QUERY,
    {
      filter: params.filter,
      limit: params.limit ?? 20,
      offset: params.offset ?? 0,
    },
    { auth: 'none', signal: params.signal },
  )

  const { insTerritories } = insTerritoriesResponseRawSchema.parse(response)

  return {
    rows: insTerritories.nodes.map(mapTerritorySearchRow),
    totalCount: insTerritories.pageInfo.totalCount,
    hasNextPage: insTerritories.pageInfo.hasNextPage,
  }
}

export async function fetchInsDatasetPage(params: {
  filter: InsDatasetFilterInput
  limit: number
  offset: number
  signal?: AbortSignal
}): Promise<StatisticsDatasetPage> {
  const response = await graphqlQuery<unknown>(
    INS_DATASETS_EXPLORER_QUERY,
    {
      filter: params.filter,
      limit: params.limit,
      offset: params.offset,
    },
    { auth: 'none', signal: params.signal },
  )

  const { insDatasets } = insDatasetsExplorerResponseRawSchema.parse(response)

  return {
    datasets: insDatasets.nodes.map(mapDatasetSummary),
    totalCount: insDatasets.pageInfo.totalCount,
    hasNextPage: insDatasets.pageInfo.hasNextPage,
  }
}

/** Landing POST 2 — loaded/catalog counts + the eight theme counts. */
export async function fetchStatisticsLandingCatalog(
  params: {
    signal?: AbortSignal
  } = {},
): Promise<StatisticsLandingCatalog> {
  const response = await graphqlQuery<unknown>(
    STATISTICS_LANDING_CATALOG_QUERY,
    undefined,
    { auth: 'none', signal: params.signal },
  )

  params.signal?.throwIfAborted()
  const parsed = statisticsLandingCatalogResponseRawSchema.parse(response)
  const counts = Object.values(parsed).map((entry) => entry.pageInfo.totalCount)
  if (
    counts.some((count) => !Number.isSafeInteger(count) || count < 0) ||
    parsed.loaded.pageInfo.totalCount > parsed.catalog.pageInfo.totalCount
  )
    throw new Error('Invalid native INS catalog counts')

  return {
    nativeContract: 'native-v2',
    loadedCount: parsed.loaded.pageInfo.totalCount,
    catalogCount: parsed.catalog.pageInfo.totalCount,
    themes: (['1', '2', '3', '4', '5', '6', '7', '8'] as const).map((code) => ({
      code,
      count: parsed[`t${code}`].pageInfo.totalCount,
    })),
  }
}

/**
 * The INS context tree — the domain hierarchy the catalog rail is drawn from.
 *
 * Two aliased pages because the server caps a context page at 200 rows. A tree
 * that outgrows both pages would silently lose its tail, so the truncation is
 * logged rather than swallowed; the rail still draws what arrived.
 */
export async function fetchStatisticsContextTree(
  params: {
    signal?: AbortSignal
  } = {},
): Promise<readonly StatisticsContextNode[]> {
  const response = await graphqlQuery<unknown>(
    STATISTICS_CONTEXT_TREE_QUERY,
    undefined,
    {
      auth: 'none',
      operationName: 'StatisticsContextTree',
      signal: params.signal,
    },
  )

  params.signal?.throwIfAborted()
  const parsed = statisticsContextTreeResponseRawSchema.parse(response)
  const nodes = [...parsed.firstPage.nodes, ...parsed.secondPage.nodes]

  if (parsed.firstPage.pageInfo.totalCount > nodes.length) {
    logger.warn('INS context tree truncated by the two-page read', {
      fetched: nodes.length,
      totalCount: parsed.firstPage.pageInfo.totalCount,
    })
  }

  return nodes.flatMap((node) =>
    node.level === null || node.level === undefined
      ? []
      : [
          {
            code: node.code,
            nameRo: node.name_ro ?? null,
            nameEn: node.name_en ?? null,
            level: node.level,
            parentCode: node.parent_code ?? null,
          },
        ],
  )
}

/** Detail POST A — dataset metadata + the resolved tier-0 latest value. */
export async function fetchStatisticsDatasetTier0(params: {
  code: string
  entity: InsEntitySelectorInput | null
  signal?: AbortSignal
}): Promise<StatisticsDatasetTier0> {
  if (params.entity === null)
    return {
      nativeContract: 'native-v1',
      dataset: await getInsDatasetDetails(params.code, params.signal),
      latest: null,
    }
  const response = await graphqlQuery<unknown>(
    STATISTICS_DATASET_TIER0_QUERY,
    { code: params.code, codes: [params.code], entity: params.entity },
    { auth: 'none', signal: params.signal },
  ).catch((error: unknown) => {
    // A place the API does not know is refused, the same way every time: an answer about the address, not a failed read.
    if (isRefusedInput(error) && error.graphQLErrors.every((entry) => entry.extensions?.field === 'entity')) return null
    throw error
  })
  // The set is then read without the place, so the page can name it and refuse the address.
  if (response === null)
    return {
      nativeContract: 'native-v1',
      dataset: await getInsDatasetDetails(params.code, params.signal),
      latest: null,
      territoryRefused: true,
    }

  const parsed = statisticsDatasetTier0ResponseRawSchema.parse(response)
  const latestNode = parsed.latest.find(
    (node) => node.dataset.code === params.code,
  )

  return {
    nativeContract: 'native-v1',
    dataset: parsed.dataset ? mapDatasetDetails(parsed.dataset) : null,
    latest: latestNode ? mapLatestValue(latestNode) : null,
  }
}

/** Detail POST B — the source vector of one cell, or a bounded inspection page. */
export async function fetchStatisticsDatasetSeries(params: {
  code: string
  filter: InsObservationFilterInput
  inspection?: boolean
  limit?: number
  signal?: AbortSignal
}): Promise<StatisticsDatasetSeries> {
  const vector = params.inspection
    ? await fetchInsSourceInspection({
        datasetCode: params.code,
        filter: params.filter,
        signal: params.signal,
      })
    : await fetchInsSourceVector({
        datasetCode: params.code,
        filter: params.filter,
        pageSize: params.limit ?? SERIES_MAX_ROWS,
        signal: params.signal,
      })
  if (inspectSourceSeries(vector).status === 'INVALID')
    throw new InsSourcePageError('INVALID_PAGE')
  return {
    nativeContract: 'native-v1',
    readMode: params.inspection ? 'inspection' : 'complete',
    inspectionTruncated: 'truncated' in vector && vector.truncated === true,
    sourceDescriptor: vector.descriptor,
    observations: vector.observations,
    totalCount: vector.observations.length,
  }
}

/**
 * The matrices of one INS context, the current one included: a fact about
 * the catalog, read once per context rather than once per scope change.
 */
export async function fetchStatisticsRelatedDatasets(params: {
  contextCode: string
  signal?: AbortSignal
}): Promise<StatisticsRelatedDatasets> {
  const response = await graphqlQuery<unknown>(
    STATISTICS_RELATED_DATASETS_QUERY,
    { contextCode: params.contextCode },
    { auth: 'none', signal: params.signal },
  )
  const { related } = statisticsRelatedDatasetsRawSchema.parse(response)
  return {
    datasets: mapRelatedDatasets(related ?? null),
    totalCount: related?.pageInfo.totalCount ?? null,
  }
}

/** Hub POST 1 — dashboard groups + territory identity, one operation. */
export async function fetchStatisticsTerritoryHubData(params: {
  siruta: string
  signal?: AbortSignal
}): Promise<{
  readonly groups: readonly NativeInsUatDatasetGroup[]
  readonly identity: StatisticsTerritorySearchRow | null
}> {
  const response = await graphqlQuery<unknown>(
    STATISTICS_TERRITORY_HUB_QUERY,
    { sirutaCode: params.siruta },
    { auth: 'none', signal: params.signal },
  )

  const parsed = statisticsTerritoryHubResponseRawSchema.parse(response)
  const identityNode = parsed.identity.nodes[0]

  return {
    groups: parsed.dashboard.map((group) => ({
      dataset: mapDatasetDetails(group.dataset),
      descriptor: insSourceDescriptorSchema.parse(group.dataset),
      latestPeriod: group.latestPeriod,
      observations: group.observations,
      status: group.status,
      geographicWitnesses: group.geographicWitnesses,
      truncated: group.truncated,
    })),
    identity: identityNode ? mapTerritorySearchRow(identityNode) : null,
  }
}

/** Hub POST 2 — the county and national references for the headline matrices, one operation. */
export async function fetchStatisticsTerritoryHubContext(params: {
  countyCode: string | null
  benchmarkCodes: readonly string[]
  signal?: AbortSignal
}): Promise<{
  readonly county: readonly StatisticsLatestValue[]
  readonly national: readonly StatisticsLatestValue[]
}> {
  const response = await graphqlQuery<unknown>(
    STATISTICS_TERRITORY_HUB_CONTEXT_QUERY,
    {
      countyCode: params.countyCode,
      benchmarkCodes: params.benchmarkCodes,
      withCounty: params.countyCode !== null,
    },
    { auth: 'none', signal: params.signal },
  )

  const parsed = statisticsTerritoryHubContextResponseRawSchema.parse(response)

  return {
    county: (parsed.county ?? []).map(mapLatestValue),
    national: parsed.national.map(mapLatestValue),
  }
}
