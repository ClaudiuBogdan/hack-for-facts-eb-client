import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { translationSchema } from './translation'
import { getApiBaseUrl } from '@/config/env'
import { RELEASE_ID } from '@/features/eurostat/explorer/release'
import { officialUrl } from '@/features/eurostat/explorer/search/catalog-data'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { fetchPublicApi } from '@/lib/api/ssr-visitor'

/** The API's code for a dataset, or a pinned release, that it does not have. An unknown endpoint has another one. */
const NOT_FOUND = 'NotFound'

const count = z.number().int().nonnegative()
/** Cell counts are 64-bit, so the API writes them as text. */
const cellCount = z.string().regex(/^\d+$/u)

const described = {
  cacheStatus: z.enum(['pending', 'fresh', 'stale', 'pinned', 'held', 'failed']).optional(),
  checkedAt: z.string().nullish(),
  publication: z.string().regex(RELEASE_ID),
  code: z.string().min(1),
  title: z.string().min(1),
  sourceUrl: z.string(),
  updated: z.string(),
  /** When our copy of the catalogue was taken. Older servers do not say. */
  catalogueCapturedAt: z.string().nullish(),
  metadata: z.object({
    unofficialRo: translationSchema,
    paths: z.array(z.string()).readonly(),
    /** `null` means not known, never no. */
    hasRomania: z.boolean().nullable(),
    hasUnion: z.boolean().nullable(),
    start: z.string().nullable(),
    end: z.string().nullable(),
  }),
}

const datasetSchema = z.discriminatedUnion('available', [
  /** Only the catalogue entry is in the release. It does not mean that Eurostat has no values. */
  z.object({ ...described, available: z.literal(false), reason: z.literal('not_loaded') }),
  z.object({
    ...described,
    available: z.literal(true),
    /**
     * Only for values kept apart from the release, which does not fix their version. Every later read sends it back, or
     * a newer version could answer.
     */
    snapshot: z.string().regex(RELEASE_ID).optional(),
    provenance: z.object({ capturedAt: z.string() }),
    /** In the source's order. `sample` has only the first members. */
    axes: z.array(z.object({ axis: z.string(), count, sample: z.array(z.string()).readonly() })).readonly(),
    periods: z.array(z.object({ frequency: z.string(), count, first: z.string(), last: z.string() })).readonly(),
    /** `missing` includes `flaggedMissing`. */
    counts: z.object({
      series: count,
      numeric: cellCount,
      flagged: cellCount,
      missing: cellCount,
      flaggedMissing: cellCount,
    }),
  }),
])

/** One dataset as a published release describes it; with the shape of its values when the release has them. */
export type Dataset = Readonly<z.infer<typeof datasetSchema>>

/** The catalogue has no such dataset, or the pinned release is not published. Another release is never shown instead. */
export class DatasetMissingError extends Error {
  constructor(code: string) {
    super(`Eurostat dataset ${code} is not in the published catalogue`)
    this.name = 'DatasetMissingError'
  }
}

const problemSchema = z.object({ error: z.literal(NOT_FOUND) })

interface DatasetRequest {
  /** In capitals, as the catalogue has it. */
  readonly code: string
  /** Undefined asks the latest published catalogue. */
  readonly publication?: string
  /** One exact version of values kept apart from the release. Undefined asks the latest. */
  readonly snapshot?: string
  readonly signal?: AbortSignal
}

/** From our own published copy. Eurostat is never asked. */
export async function fetchDataset({ code, publication, snapshot, signal }: DatasetRequest): Promise<Dataset> {
  const params = new URLSearchParams({ code })
  if (publication !== undefined) params.set('publication', publication)
  if (snapshot !== undefined) params.set('snapshot', snapshot)
  const response = await fetchPublicApi(`${getApiBaseUrl()}/api/v1/eurostat/describe?${params}`, {
    signal,
    referrerPolicy: API_FETCH_REFERRER_POLICY,
  })
  // Only the API's own answer counts. Any other 404, such as an API without this endpoint, stays a failure.
  if (response.status === 404 && problemSchema.safeParse(await response.json().catch(() => null)).success) {
    throw new DatasetMissingError(code)
  }
  if (!response.ok) throw new Error(`Eurostat dataset request failed (${response.status})`)
  const dataset = datasetSchema.parse(await response.json())
  if (dataset.code !== code) throw new Error('The Eurostat catalogue answered with another dataset')
  if (publication !== undefined && dataset.publication !== publication) {
    throw new Error('The Eurostat catalogue answered from another publication')
  }
  if (snapshot !== undefined && (!dataset.available || dataset.snapshot !== snapshot)) {
    throw new Error('The Eurostat catalogue answered with another version')
  }
  // Printed as a link, so only a page of Eurostat's own data browser will do.
  return { ...dataset, sourceUrl: officialUrl(code, dataset.sourceUrl) }
}

/** An explicit snapshot stays fixed. Poll briefly for the first load or a stale copy, then stop. */
export const datasetQueryOptions = ({ code, publication, snapshot }: Omit<DatasetRequest, 'signal'>) =>
  queryOptions({
    queryKey: ['eurostat', 'dataset', code, publication ?? 'current', ...(snapshot === undefined ? [] : [snapshot])],
    queryFn: ({ signal }) => fetchDataset({ code, publication, snapshot, signal }),
    staleTime: snapshot ? Infinity : 60_000,
    refetchInterval: (query) => {
      const current = query.state.data
      if (snapshot || query.state.dataUpdateCount >= 10 || query.state.status === 'error') return false
      if (current?.cacheStatus === 'pending') return query.state.dataUpdateCount < 5 ? 1500 : 5000
      return current?.cacheStatus === 'stale' ? 5000 : false
    },
    refetchOnReconnect: false,
    retry: (failures, error) => failures < 1 && !(error instanceof DatasetMissingError),
  })
