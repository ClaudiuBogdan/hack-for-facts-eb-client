import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { getApiBaseUrl } from '@/config/env'
import { EU, MEMBERS, type MetricId } from '@/features/eurostat/model'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { fetchPublicApi } from '@/lib/api/ssr-visitor'
import type { Release } from './publication'

const METRIC_IDS = [
  'B9',
  'GD',
  'TE',
  'TR',
  'GF09',
  'GF07',
  'GF10',
  'GF02',
  'AROPE',
  'UNE',
  'PPS',
] as const satisfies readonly MetricId[]

const HOME = 'RO'
const GEOS: ReadonlySet<string> = new Set([...MEMBERS, EU])
export const RELEASE_ID = /^[0-9a-f]{64}$/u
/** The API's code for a catalogue that is published before any release with figures. */
const CATALOGUE_ONLY = 'CATALOGUE_ONLY'
const CATALOGUE_ONLY_STALE_MS = 60_000

/** Every cached search of the catalogue. Here, so that the explorer can drop them without loading the search. */
export const CATALOGUE_SEARCH_KEY = ['eurostat', 'catalog-search'] as const

/** A date, alone or at the start of a time: the page prints the day. */
const stampSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}(?:$|[T ])/u)

const observationSchema = z.object({
  geo: z.string().refine((geo) => GEOS.has(geo), 'unknown geography'),
  year: z.number().int().min(1900).max(2100),
  value: z.number().nullable(),
  flag: z.string().regex(/^[a-z, ]*$/iu),
})

const seriesSchema = z.object({
  id: z.enum(METRIC_IDS),
  code: z.string().min(1).toLowerCase(),
  updated: stampSchema,
  retrieved: stampSchema,
  // Printed as a link, so only Eurostat's own address will do.
  url: z.url({
    protocol: /^https$/u,
    hostname: /^(?:[a-z0-9-]+\.)*ec\.europa\.eu$/u,
  }),
  observations: z
    .array(observationSchema)
    // The page takes the first value it finds for a place and a year, so a second one would go unseen.
    .refine(
      (rows) => new Set(rows.map(({ geo, year }) => `${geo}-${year}`)).size === rows.length,
      'repeated observation'
    )
    // Every comparison starts from Romania.
    .refine((rows) => rows.some(({ geo, value }) => geo === HOME && value !== null), 'no value for Romania'),
})

const releaseSchema = z.object({
  publication: z.string().regex(RELEASE_ID),
  series: z
    .array(seriesSchema)
    .length(METRIC_IDS.length)
    .refine((items) => new Set(items.map(({ id }) => id)).size === METRIC_IDS.length, 'repeated indicator'),
})

export type PublishedRelease = Release & { readonly publication: string }

/** The release the address asks for is not published, or has no figures. Another one is never shown in its place. */
export class ReleaseMissingError extends Error {
  constructor(publication: string) {
    super(`Eurostat release ${publication} has no published figures`)
    this.name = 'ReleaseMissingError'
  }
}

/** The release in the address: undefined follows the current one, null is not a release identifier. */
export function readPin(value: unknown): string | undefined | null {
  if (value === undefined) return undefined
  return typeof value === 'string' && RELEASE_ID.test(value) ? value : null
}

const problemSchema = z.object({ code: z.unknown().optional(), error: z.unknown().optional() })

/** Only the API's own code counts. Any other 404, such as an API without this endpoint, stays a failure. */
async function isCatalogueOnly(response: Response): Promise<boolean> {
  const problem = problemSchema.safeParse(await response.json().catch(() => null))
  return problem.success && [problem.data.code, problem.data.error].includes(CATALOGUE_ONLY)
}

/**
 * Our own published copy, whole: the pinned release, or the current one. Eurostat is never asked. `null` is an answer
 * too, and only to a request without a pin: the catalogue is published, and no release with figures is.
 */
export async function fetchRelease(publication?: string, signal?: AbortSignal): Promise<PublishedRelease | null> {
  const query = publication === undefined ? '' : `?${new URLSearchParams({ publication })}`
  const response = await fetchPublicApi(`${getApiBaseUrl()}/api/v1/eurostat/explorer${query}`, {
    signal,
    referrerPolicy: API_FETCH_REFERRER_POLICY,
  })
  if (response.status === 404) {
    if (publication !== undefined) throw new ReleaseMissingError(publication)
    if (await isCatalogueOnly(response)) return null
  }
  if (!response.ok) throw new Error(`Eurostat explorer request failed (${response.status})`)
  const release = releaseSchema.parse(await response.json())
  if (publication !== undefined && release.publication !== publication) {
    throw new Error('The Eurostat explorer answered with another release')
  }
  return release
}

/**
 * A published release never changes. The current one is also kept for the visit, so the figures do not move under the
 * reader; `ReleaseControls` looks for a newer one when asked. The catalogue alone has no such control, so a later visit
 * asks again whether figures are published, but never under a reader who is searching.
 */
export const releaseQueryOptions = (publication?: string) =>
  queryOptions({
    queryKey: ['eurostat', 'explorer', publication ?? 'current'],
    queryFn: ({ signal }) => fetchRelease(publication, signal),
    staleTime: (query) => (query.state.data === null ? CATALOGUE_ONLY_STALE_MS : Infinity),
    refetchOnReconnect: false,
    retry: (failures, error) => failures < 1 && !(error instanceof ReleaseMissingError),
  })
