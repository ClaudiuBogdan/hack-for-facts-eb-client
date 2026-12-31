import { getApiBaseUrl } from '@/config/env'
import {
  computeAggregates,
  flattenPnrrProjectRecords,
} from '@/features/pnrr/lib/data-transform'
import {
  buildPnrrDashboardPartSearch,
  buildPnrrOverviewMapSearchKey,
  buildPnrrOverviewSearchKey,
  isPnrrGatedPartRequest,
  PNRR_DASHBOARD_RELEASE_HEADER,
  PNRR_DETAIL_PARAM_MAX_LENGTH,
  PNRR_MAP_SERIES_IDS,
  PNRR_OVERVIEW_PARTS,
  PNRR_RELEASE_ID_PATTERN,
  pickPnrrOverviewMapSelection,
  type PnrrOverviewPart,
} from '@/features/pnrr/lib/pnrr-overview-request'
import { AUTH_REQUIRED_CODE } from '@/lib/api/auth-required'
import {
  normalizePnrrSeoSnapshotSearch,
  type PnrrSeoSnapshotSearch,
} from '@/features/pnrr/seo/pnrr-seo'
import { PnrrReleaseDivergenceError } from '@/features/pnrr/hooks/use-pnrr-live-data'
import {
  buildAnomalyModel,
  buildBeneficiaryPage,
  buildCsv,
  buildFilterFacets,
  buildMapModel,
  buildOverviewMapPreview,
  buildOverviewSummary,
  buildProjectPage,
  buildQueryMeta,
  findBeneficiaryDetail,
  findPnrrProject,
  getFilteredProjects,
} from '@/features/pnrr/workers/pnrr-query-model'
import type {
  PnrrMapSeriesId,
  PnrrOverviewMeta,
  PnrrServerOverview,
  PnrrServerOverviewMapPreview,
} from '@/features/pnrr/workers/pnrr-worker-types'
import { createLogger } from '@/lib/logger'
import {
  parsePnrrSearchString,
  type PnrrProject,
  type PnrrSearchState,
} from '@/schemas/pnrr'
import {
  loadPnrrReleaseModel,
  PnrrReleaseAbstainedError,
  readPnrrActiveRelease,
  readReadyPnrrReleaseModel,
  setPnrrDashboardModelBuiltHook,
  warmPnrrReleaseModel,
  type PnrrReleaseModel,
} from './pnrr-dashboard-release'
import { readPnrrPopulations, type PnrrPopulations } from './pnrr-population'

/*
 * The PNRR dashboard's answers, built on the web server with the worker's own
 * code (`pnrr-query-model.ts`) from the active API release's model, so the
 * browser downloads no dataset. `/api/pnrr/overview` serves the overview, its
 * map preview and the explorer parts (project/beneficiary pages, anomalies,
 * map, filter options, details and the CSV export); the server render reads
 * the overview from memory only.
 *
 * Every answer is pinned to one release: the request names it, the answer's
 * header repeats it, and a request for a release that is no longer active is
 * refused with 409 so the page re-reads the release instead of mixing two.
 *
 * Memory: the answer caches live on the release model and are bounded (LRU);
 * an overview is ~64 KB of JSON, a map preview ~650 KB (kept as its JSON).
 */

const OVERVIEW_CACHE_LIMIT = 32
const MAP_PREVIEW_CACHE_LIMIT = 8
const MAX_OVERVIEW_QUERY_LENGTH = 4096
/** Pinned to a release, an answer cannot change: the CDN may keep it. */
const RELEASE_PINNED_CACHE_CONTROL =
  'public, max-age=60, s-maxage=3600, stale-while-revalidate=600'
/** Without a release in the URL, the answer follows the active release. */
const UNPINNED_CACHE_CONTROL = 'public, max-age=0, s-maxage=60'
/**
 * A later page or the full CSV, served to one verified visitor (or refused):
 * never kept by the CDN or a shared cache, which would serve it to anyone.
 */
const VISITOR_CACHE_CONTROL = 'private, no-store'

const logger = createLogger('pnrr-overview')
const PART_SET: ReadonlySet<string> = new Set(PNRR_OVERVIEW_PARTS)
const SERIES_SET: ReadonlySet<string> = new Set(PNRR_MAP_SERIES_IDS)

function rememberInCache<TEntry>(
  cache: Map<string, TEntry>,
  key: string,
  entry: TEntry,
  limit: number,
): void {
  cache.delete(key)
  cache.set(key, entry)
  while (cache.size > limit) {
    const oldestKey = cache.keys().next().value
    if (oldestKey === undefined) break
    cache.delete(oldestKey)
  }
}

function readFromCache<TEntry>(
  cache: Map<string, TEntry>,
  key: string,
): TEntry | undefined {
  const entry = cache.get(key)
  if (entry === undefined) return undefined
  cache.delete(key)
  cache.set(key, entry)
  return entry
}

function readUatLabels(model: PnrrReleaseModel): ReadonlyMap<string, string> {
  if (model.uatLabels) return model.uatLabels
  const labels = new Map(
    buildFilterFacets(model.model.records).uats.map((uat) => [
      uat.value,
      uat.label,
    ]),
  )
  model.uatLabels = labels
  return labels
}

function readFacetsJson(model: PnrrReleaseModel): string {
  model.facetsJson ??= JSON.stringify(buildFilterFacets(model.model.records))
  return model.facetsJson
}

function pickOverviewMeta(
  meta: ReturnType<typeof buildQueryMeta>,
): PnrrOverviewMeta {
  return {
    projectCount: meta.projectCount,
    projectRecordCount: meta.projectRecordCount,
    beneficiaryPaymentCount: meta.beneficiaryPaymentCount,
    officialAllocatedTotalEur: meta.officialAllocatedTotalEur,
    officialPaidTotalEur: meta.officialPaidTotalEur,
    exchangeRates: meta.exchangeRates,
    officialReceivedTotalEur: meta.officialReceivedTotalEur,
    paidBeneficiaryCount: meta.paidBeneficiaryCount,
    paymentCapability: meta.paymentCapability,
    indicatorCapability: meta.indicatorCapability,
  }
}

function buildOverviewLabels(
  model: PnrrReleaseModel,
  search: PnrrSeoSnapshotSearch,
  projects: readonly PnrrProject[],
): PnrrServerOverview['labels'] {
  const sirutas = [search.uatSiruta, ...(search.uatSirutas ?? [])].filter(
    (siruta): siruta is string => Boolean(siruta),
  )
  const uatLabels = sirutas.length > 0 ? readUatLabels(model) : null
  const beneficiary = search.beneficiaryCui
    ? findBeneficiaryDetail(projects, { cui: search.beneficiaryCui })
    : null

  return {
    uats: sirutas.flatMap((siruta) => {
      const label = uatLabels?.get(siruta)
      return label ? [{ siruta, label }] : []
    }),
    beneficiaries:
      beneficiary?.cui && beneficiary.name
        ? [{ cui: beneficiary.cui, name: beneficiary.name }]
        : [],
  }
}

function filteredProjects(
  model: PnrrReleaseModel,
  search: Partial<PnrrSearchState>,
): readonly PnrrProject[] {
  return getFilteredProjects(model.model, search, model.filteredProjectsCache)
}

/** The worker's `query()` overview for these filters, without the map preview. */
export function buildServerOverview(
  model: PnrrReleaseModel,
  search: PnrrSeoSnapshotSearch,
): PnrrServerOverview {
  const projects = filteredProjects(model, search)
  const records = flattenPnrrProjectRecords(projects)
  const aggregates = computeAggregates(projects)

  return {
    fileSetId: model.releaseId,
    overview: buildOverviewSummary(model.model, projects, records, aggregates),
    meta: pickOverviewMeta(buildQueryMeta(model.model, aggregates)),
    labels: buildOverviewLabels(model, search, projects),
  }
}

const DEFAULT_OVERVIEW_KEY = buildPnrrOverviewSearchKey(normalizePnrrSeoSnapshotSearch({}))
/**
 * Each model's overview without filters, for as long as the model lives. It stands outside `overviewCache`, where readers'
 * filters push each other out: the share image reads it and never builds one, so its card would be refused from then on.
 */
const defaultOverviews = new WeakMap<PnrrReleaseModel, PnrrServerOverview>()

function readOrBuildOverview(
  model: PnrrReleaseModel,
  search: Partial<PnrrSearchState>,
): PnrrServerOverview {
  const normalizedSearch = normalizePnrrSeoSnapshotSearch(search)
  const key = buildPnrrOverviewSearchKey(normalizedSearch)
  const isDefault = key === DEFAULT_OVERVIEW_KEY
  const cached = isDefault ? defaultOverviews.get(model) : readFromCache(model.overviewCache, key)
  if (cached) return cached

  const value = buildServerOverview(model, normalizedSearch)
  if (isDefault) {
    defaultOverviews.set(model, value)
    return value
  }
  rememberInCache(model.overviewCache, key, value, OVERVIEW_CACHE_LIMIT)
  return value
}

function readOrBuildMapPreviewJson(
  model: PnrrReleaseModel,
  search: Partial<PnrrSearchState>,
): string {
  const key = buildPnrrOverviewMapSearchKey(search)
  const cached = readFromCache(model.mapPreviewCache, key)
  if (cached) return cached

  const normalizedSearch = normalizePnrrSeoSnapshotSearch(search)
  const projects = filteredProjects(model, normalizedSearch)
  const body = JSON.stringify({
    fileSetId: model.releaseId,
    mapPreview: buildOverviewMapPreview(flattenPnrrProjectRecords(projects), {
      ...normalizedSearch,
      ...pickPnrrOverviewMapSelection(search),
    }),
  } satisfies PnrrServerOverviewMapPreview)
  rememberInCache(model.mapPreviewCache, key, body, MAP_PREVIEW_CACHE_LIMIT)
  return body
}

// The unfiltered overview is the arithmetic every first visit needs: build
// it with the model, before any page asks for it.
setPnrrDashboardModelBuiltHook((model) => {
  readOrBuildOverview(model, {})
  void readPnrrPopulations(model)
})

/** Starts loading a release's model beside the request, if it is the active one; a load under way is not started again. */
export function warmPnrrOverview(releaseId: string): void {
  void readPnrrActiveRelease(releaseId)
    .then((active) => {
      if (active.releaseId === releaseId) warmPnrrReleaseModel(active)
    })
    .catch(() => {
      // The page's own request reports the failure.
    })
}

/**
 * The overview for the server render of `/pnrr`, from memory only: null while
 * this release's model is not built yet (the load starts in the background and
 * the page asks `/api/pnrr/overview`). The release is the one the route read
 * from the API for this render.
 */
export function readPnrrOverviewForSsr(
  search: Partial<PnrrSearchState>,
  releaseId: string,
): PnrrServerOverview | null {
  const model = readReadyPnrrReleaseModel(releaseId)
  if (model) return readOrBuildOverview(model, search)
  warmPnrrOverview(releaseId)
  return null
}

/**
 * The `/pnrr` default overview (no filters) when a page render has already built it in this server's memory, else
 * null. It never loads a model and never builds an overview: building scans the release on the request thread, which
 * the share image must not do (final review, #3).
 */
export function readReadyPnrrOverview(releaseId: string): PnrrServerOverview | null {
  const model = readReadyPnrrReleaseModel(releaseId)
  if (!model) return null
  return defaultOverviews.get(model) ?? null
}

type PartAnswer = {
  readonly body: string
  readonly contentType: string
  readonly disposition?: string
  /** Something it needs could not be read: the next request must build it again. */
  readonly incomplete?: boolean
}

const json = (value: unknown): PartAnswer => ({
  body: JSON.stringify(value),
  contentType: 'application/json',
})

function readDetailParam(url: URL, name: string): string | null {
  const value = url.searchParams.get(name)?.trim()
  return value ? value : null
}

const readMapSeries = (url: URL): string => url.searchParams.get('series') ?? 'total-value'

/** `partSearch`: the part's own keys, as the client sent them (`buildPnrrDashboardPartSearch`). */
function answerPart(
  model: PnrrReleaseModel,
  part: PnrrOverviewPart,
  partSearch: Partial<PnrrSearchState>,
  url: URL,
  populations: PnrrPopulations | null,
): PartAnswer | null {
  switch (part) {
    case 'summary':
      return json(readOrBuildOverview(model, partSearch))
    case 'map-preview':
      return {
        body: readOrBuildMapPreviewJson(model, partSearch),
        contentType: 'application/json',
      }
    case 'projects':
      return json(buildProjectPage(filteredProjects(model, partSearch), partSearch))
    case 'beneficiaries':
      return json(
        buildBeneficiaryPage(filteredProjects(model, partSearch), partSearch),
      )
    case 'anomalies':
      // As the worker: the signal filters pick rows, not the base set.
      return json(
        buildAnomalyModel(
          filteredProjects(model, {
            ...partSearch,
            onlyAnomalies: undefined,
            anomalyTypes: undefined,
            dataQualitySignalTypes: undefined,
          }),
          partSearch,
        ),
      )
    case 'map': {
      const series = readMapSeries(url)
      if (!SERIES_SET.has(series)) return null
      const granularity = partSearch.granularity === 'uat' ? 'uat' : 'county'
      return {
        ...json({
          mapModel: buildMapModel(
            flattenPnrrProjectRecords(filteredProjects(model, partSearch)),
            partSearch,
            series as PnrrMapSeriesId,
            granularity,
            populations?.[granularity],
          ),
        }),
        incomplete: series === 'per-capita' && populations === null,
      }
    }
    case 'facets':
      return { body: readFacetsJson(model), contentType: 'application/json' }
    case 'project': {
      const projectId = readDetailParam(url, 'projectId')
      if (!projectId) return null
      return json({ project: findPnrrProject(model.model, projectId) })
    }
    case 'beneficiary': {
      const key = readDetailParam(url, 'detailKey')
      const cui = readDetailParam(url, 'detailCui')
      if (!key && !cui) return null
      return json({
        beneficiary: findBeneficiaryDetail(filteredProjects(model, partSearch), {
          key,
          cui,
        }),
      })
    }
    case 'csv': {
      const safeReleaseId = model.releaseId.replace(/[^a-zA-Z0-9._-]/g, '_')
      return {
        body: buildCsv(
          filteredProjects(model, partSearch),
          partSearch,
          model.releaseId,
        ),
        contentType: 'text/csv; charset=utf-8',
        disposition: `attachment; filename="pnrr-projects-${safeReleaseId}.csv"`,
      }
    }
  }
}

function errorResponse(
  status: number,
  error: string,
  extra: Readonly<Record<string, string>> = {},
): Response {
  return new Response(JSON.stringify({ error, ...extra }), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  })
}

function hasInvalidPartInput(part: string, url: URL): boolean {
  if (
    ['projectId', 'detailKey', 'detailCui'].some(
      (name) =>
        (url.searchParams.get(name)?.length ?? 0) > PNRR_DETAIL_PARAM_MAX_LENGTH,
    )
  ) {
    return true
  }
  if (part === 'project') return readDetailParam(url, 'projectId') === null
  if (part === 'beneficiary') {
    return (
      readDetailParam(url, 'detailKey') === null &&
      readDetailParam(url, 'detailCui') === null
    )
  }
  return part === 'map' && !SERIES_SET.has(readMapSeries(url))
}

/*
 * The paging rule (owner, 1 December 2026): the first page of the projects,
 * anomalies and beneficiaries lists is open to everyone; a later page and the
 * full CSV need a signed-in visitor. The answers are built here, from the
 * release model, so the API's own rule never sees these reads: the handler
 * applies it itself. The summary, maps, filter options, details and release
 * checks stay open.
 */

/**
 * Who asks for a later page or the export: `signed-in` when our API accepted
 * the visitor's token, `anonymous` with no token or one the API refused, and
 * `unavailable` when the API could not say (an outage, a timeout, an answer it
 * never gives), which is never read as either.
 */
export type PnrrVisitorCheck = 'signed-in' | 'anonymous' | 'unavailable'

/** Verifies the visitor a request comes from; injectable for tests. */
export type PnrrVisitorVerifier = (request: Request) => Promise<PnrrVisitorCheck>

/**
 * The API's session check (owner, 1 December 2026): 204 for a valid session,
 * 401 `AUTH_REQUIRED` otherwise, always `private, no-store`, no database
 * read. The handler reads only its status: 204 signed in, 401/403 anonymous,
 * anything else unavailable (503).
 */
export const PNRR_VISITOR_CHECK_PATH = '/api/v1/auth/session'
const VISITOR_CHECK_TIMEOUT_MS = 5_000

function bearerTokenOf(request: Request): string | null {
  const header = request.headers.get('authorization')?.trim()
  const match = header ? /^Bearer\s+(\S+)$/i.exec(header) : null
  return match?.[1] ?? null
}

/**
 * The check's address on our configured API origin: absolute http(s) only,
 * the check's path on the base's own path, with no query or fragment the base
 * may carry; else none (the token goes nowhere else).
 */
function visitorCheckUrl(readBase: () => string): string | null {
  try {
    const url = new URL(readBase())
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    url.pathname = `${url.pathname.replace(/\/+$/, '')}${PNRR_VISITOR_CHECK_PATH}`
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    // A malformed or missing API address (`getApiBaseUrl` throws on one) is a check that cannot be made: 503.
    return null
  }
}

/**
 * Asks our API whether the visitor's credentials belong to a signed-in
 * user: the token goes to the configured API origin only, with no redirect
 * followed, under a deadline, and the answer is not kept for another request.
 */
export async function verifyPnrrVisitorWithApi(
  request: Request,
  {
    apiBaseUrl = getApiBaseUrl,
    fetchImpl = fetch,
  }: { readonly apiBaseUrl?: () => string; readonly fetchImpl?: typeof fetch } = {},
): Promise<PnrrVisitorCheck> {
  const token = bearerTokenOf(request)
  if (!token) return 'anonymous'
  const target = visitorCheckUrl(apiBaseUrl)
  if (!target) return 'unavailable'
  try {
    const response = await fetchImpl(target, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${token}`,
      },
      redirect: 'error',
      signal: AbortSignal.timeout(VISITOR_CHECK_TIMEOUT_MS),
    })
    // Only the status matters: the body is the visitor's own and is not read. Signed in is the check's own 204,
    // nothing else: another 2xx (a gateway's fallback page) proves nothing.
    void response.body?.cancel().catch(() => undefined)
    if (response.status === 204) return 'signed-in'
    if (response.status === 401 || response.status === 403) return 'anonymous'
    return 'unavailable'
  } catch {
    return 'unavailable'
  }
}

export type PnrrOverviewDeps = {
  readonly verifyVisitor: PnrrVisitorVerifier
}

const defaultOverviewDeps: PnrrOverviewDeps = {
  verifyVisitor: (request) => verifyPnrrVisitorWithApi(request),
}

/** The refusal the client's `apiFetch` reads as `AUTH_REQUIRED` (`@/lib/api/auth-required`). */
function authRequiredResponse(): Response {
  return new Response(JSON.stringify({ code: AUTH_REQUIRED_CODE }), {
    status: 401,
    headers: {
      'content-type': 'application/json',
      'cache-control': VISITOR_CACHE_CONTROL,
    },
  })
}

export async function handlePnrrOverviewRequest(
  request: Request,
  deps: PnrrOverviewDeps = defaultOverviewDeps,
): Promise<Response> {
  const url = new URL(request.url)
  if (url.search.length > MAX_OVERVIEW_QUERY_LENGTH) {
    return errorResponse(414, 'query_too_long')
  }

  const part = url.searchParams.get('part') ?? 'summary'
  const declaredRelease = url.searchParams.get('release')
  if (
    !PART_SET.has(part) ||
    (declaredRelease !== null && !PNRR_RELEASE_ID_PATTERN.test(declaredRelease)) ||
    hasInvalidPartInput(part, url)
  ) {
    return errorResponse(400, 'invalid_request')
  }

  let search: Partial<PnrrSearchState>
  try {
    search = parsePnrrSearchString(url.search)
  } catch {
    return errorResponse(400, 'invalid_search')
  }

  // Each part reads only the keys it depends on, as the client sent them; the gate judges the same values.
  const partSearch = buildPnrrDashboardPartSearch(part as PnrrOverviewPart, search)
  const gated = isPnrrGatedPartRequest(part as PnrrOverviewPart, partSearch)
  if (gated) {
    const visitor = await deps.verifyVisitor(request)
    if (visitor === 'anonymous') return authRequiredResponse()
    // Never the page, and never a refusal a signed-in visitor would be asked to sign in again for.
    if (visitor !== 'signed-in') return errorResponse(503, 'visitor_check_unavailable')
  }

  try {
    const active = await readPnrrActiveRelease(declaredRelease)
    if (declaredRelease && declaredRelease !== active.releaseId) {
      return errorResponse(409, 'release_mismatch', {
        releaseId: active.releaseId,
      })
    }
    const model = await loadPnrrReleaseModel(active)
    const populations =
      part === 'map' && readMapSeries(url) === 'per-capita' ? await readPnrrPopulations(model) : null
    const answer = answerPart(model, part as PnrrOverviewPart, partSearch, url, populations)
    if (!answer) return errorResponse(400, 'invalid_request')

    return new Response(answer.body, {
      status: 200,
      headers: {
        'content-type': answer.contentType,
        'cache-control': answer.incomplete
          ? 'no-store'
          : gated
            ? VISITOR_CACHE_CONTROL
            : declaredRelease
              ? RELEASE_PINNED_CACHE_CONTROL
              : UNPINNED_CACHE_CONTROL,
        vary: gated ? 'Accept-Encoding, Authorization' : 'Accept-Encoding',
        [PNRR_DASHBOARD_RELEASE_HEADER]: model.releaseId,
        ...(answer.disposition
          ? { 'content-disposition': answer.disposition }
          : {}),
      },
    })
  } catch (error) {
    if (error instanceof PnrrReleaseAbstainedError) {
      return errorResponse(503, 'release_abstained', {
        releaseId: error.releaseId,
      })
    }
    if (error instanceof PnrrReleaseDivergenceError) {
      return errorResponse(503, 'release_changing')
    }
    logger.error('PNRR dashboard request failed', {
      part,
      error: error instanceof Error ? error.message : String(error),
    })
    return errorResponse(502, 'fetch_failed')
  }
}
