import { createContext, useContext, useEffect, useMemo } from 'react'
import { DA_QUERY_CACHE } from '../lib/disclosure-cache'
import { retryOnlyWhenAsked } from '@/lib/queryClient'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { isOlderThanNewest, newestKey, StaleDisclosureError, subscribeNewestKey } from '@/lib/disclosure-key'
import { DisclosureMismatchError } from '../api/procurement-da-release-status'
import { privacyPartOf } from '../lib/disclosure-seed'
import { hashKey, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useGeoJsonData } from '@/hooks/useGeoJson'
import { SEARCH_DEBOUNCE_MS } from '@/features/landing/hooks/use-landing-search'
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue'
import { COMPANY_HUB_SNAPSHOT } from '@/features/private-companies/lib/hub-snapshot'
import {
  isStaleBuild,
  nameKeys,
  planAnswer,
  planNames,
  type Names,
  type NameKeys,
  type PlannedRead,
  planRecords,
  readAnalyticsCutoff,
  readCaSupplierNames,
  readCpvDivisions,
  readCpvMatches,
  type AnalyticsCutoff,
  type Concentration,
  type Figures,
  type Point,
  type Ranking,
  type RecordsSort,
  type Scope,
} from '../api/procurement-analytics-api'
import { forgetProcurementCutoff } from '../api/procurement-cutoff'
import { fetchProcurementGeographyOptions } from '../api/procurement-reference-api'
import { procurementAnalyticsKeys } from '../lib/analytics-keys'
import { siteSearchOf } from '../lib/analytics-legacy'
import {
  analyticsSearchOf,
  carriedOnSwitch,
  POPULATION_ORDER,
  POPULATIONS,
  populationQuestion,
  queryOf,
  recordsViewOf,
  recordsViewSearch,
  repaired,
  urlSearchOf,
  withoutRecordsView,
  type AnalyticsSearch,
  type PopulationId,
  type Query,
  type RecordsView,
  type ResolvedPeriod,
} from '../lib/analytics-model'
import type { Namer } from '../lib/analytics-text'
import type { InTurn } from '../lib/in-turn'
import { bucharestOwnLabel, countyOwnCode, placeIndexOf, type PlaceFeatures, type PlaceIndex } from '../lib/analytics-places'
import { homeYear } from '../lib/home-model'
import { formatProcurementCountyName } from '../lib/procurement-geography'

/**
 * The analytics page's state and reads: the query its address holds, the
 * names of what it shows, the answer (each read on its own, planned in
 * `procurement-analytics-api.ts`) and the records, a page at a time. On the
 * first render each read starts from what the route's loader read on the
 * server under the same key (the seed), and reads only what it lacks.
 */

const STALE = 10 * 60 * 1000

// ────────────────────────────────────────────────────────────────── seed ──

/** What the route's loader read on the server: each read's key and its data. */
export type AnalyticsSeed = readonly { readonly key: readonly unknown[]; readonly data: unknown }[]

export interface AnalyticsSeedValue {
  /** The server's reads by their keys' hashes. */
  readonly reads: ReadonlyMap<string, unknown>
  /** The year the server planned the cutoff's key under; null for none. */
  readonly latest: number | null
  /** How the reads the server did not get are asked: one after another (`in-turn.ts`); null or absent: as usual. */
  readonly inTurn?: InTurn | null
}

export const AnalyticsSeedContext = createContext<AnalyticsSeedValue>({ reads: new Map(), latest: null })

/** The seed by each key's hash, for the page's provider. */
export function seedMap(seed: AnalyticsSeed | undefined): ReadonlyMap<string, unknown> {
  return new Map((seed ?? []).map((read) => [hashKey(read.key), read.data]))
}

/** A read's initial data when the server read it under the same key; nothing otherwise. */
function useSeeded(): <T>(read: { readonly key: readonly unknown[]; readonly read?: (signal: AbortSignal) => Promise<T> }) => { readonly initialData?: T } {
  const { reads } = useContext(AnalyticsSeedContext)
  return <T>(read: { readonly key: readonly unknown[] }) => {
    const hash = hashKey(read.key)
    return reads.has(hash) ? { initialData: reads.get(hash) as T } : {}
  }
}

/** A planned read as its query's function: in its turn on a page its server could not finish, else at once. */
function useReading(): <T>(read: PlannedRead<T>) => (context: { readonly signal: AbortSignal }) => Promise<T> {
  const { inTurn } = useContext(AnalyticsSeedContext)
  return (read) => ({ signal }) => (inTurn ? inTurn(() => read.read(signal), signal) : read.read(signal))
}

// ───────────────────────────────────────────────────────────────── state ──

/** The address's values as the model reads them: a number the URL carries bare is its digits. */
export function useSearchStrings(): AnalyticsSearch {
  return analyticsSearchOf(useSearch({ from: '/procurement/analytics' }))
}

/** The query the address holds, a way to move to another (pushed: Back undoes a drill), and a move to another population. */
export function useAnalyticsQuery(): readonly [Query, (next: Query) => void, AnalyticsSearch, (next: Query) => void] {
  const strings = useSearchStrings()
  const query = queryOf(strings)
  const navigate = useNavigate({ from: '/procurement/analytics' })
  // A change of question stays where the reader is: the page answers in place, it is not a new page.
  // The site's own keys stay with it: without `?lang=en` the next render would be in Romanian.
  const go = (next: Query, carry: boolean) =>
    void navigate({
      search: (previous) => {
        const query = repaired(next)
        return { ...siteSearchOf(previous), ...(carry ? carriedOnSwitch(analyticsSearchOf(previous), query) : {}), ...urlSearchOf(query) }
      },
      resetScroll: false,
    })
  const move = (next: Query) => go(next, false)
  // Only a population control's move keeps the filters the new population cannot take in the address, said unread
  // (PROC-003): a ready question or a cleared sheet is a question of its own.
  const switchTo = (next: Query) => go(next, true)
  return [query, move, strings, switchTo] as const
}

/** The records list's order and page, from the address, and a way to move them (pushed: Back returns to the page before, and to it from a record). */
export function useRecordsView(query: Query, strings: AnalyticsSearch): readonly [RecordsView, (next: RecordsView) => void] {
  const navigate = useNavigate({ from: '/procurement/analytics' })
  const move = (next: RecordsView) => void navigate({ search: (previous) => ({ ...withoutRecordsView(previous), ...recordsViewSearch(next, query) }), resetScroll: false })
  return [recordsViewOf(strings, query), move] as const
}

// ──────────────────────────────────────────────────────────────── cutoff ──

/** Each population's newest complete month, from the shared national read (never from a narrow selection). */
export function useCutoff() {
  // The server's year when it read: its clock and a reader's can straddle the new year.
  const latest = useContext(AnalyticsSeedContext).latest ?? homeYear()
  const seeded = useSeeded()
  const key = procurementAnalyticsKeys.cutoff(latest)
  return useQuery({ queryKey: key, queryFn: () => readAnalyticsCutoff(latest), staleTime: STALE, ...seeded<AnalyticsCutoff>({ key }) })
}

/** The builds the page has already started over from, once each: a recovery that lands on the same build stops, said. */
const recoveredBuilds = new Set<string>()
/** The newest disclosure publications the page has re-planned for, once each (D6): a refusal under the same one stops, said. */
const recoveredKeys = new Set<string>()

/** A read refused for its D6 publication: served under another than its plan's, or older than one already seen. */
function isDisclosureRefusal(error: unknown): boolean {
  return error instanceof DisclosureMismatchError || error instanceof StaleDisclosureError
}

/** A pinned read, as the page's recovery sees it. */
interface PinnedRead {
  readonly error: unknown
  readonly refetch: () => Promise<unknown>
}

/**
 * The page's generation guard. Every analysis read is pinned to the build its
 * cutoff was read from; when the API refuses one (a publication since), the
 * cutoff is forgotten and read again, ONCE per refused build, and every read
 * follows the new build under new keys — the figures, the rankings, the list
 * and the tabs' counts alike, the server's seeds included (keyed by the old
 * build, they no longer answer). A recovery that comes back with the same
 * build stops there: the reads stay failed, with a retry. The retry starts
 * over from the cutoff whenever the cutoff, or the build, is the problem.
 */
function usePinGuard(reads: readonly PinnedRead[]) {
  const latest = useContext(AnalyticsSeedContext).latest ?? homeYear()
  const client = useQueryClient()
  const cutoff = useCutoff()
  const build = cutoff.data?.build
  const stale = reads.some((read) => isStaleBuild(read.error))
  const refused = reads.some((read) => isDisclosureRefusal(read.error))
  const restart = () => {
    forgetProcurementCutoff(latest)
    return client.invalidateQueries({ queryKey: procurementAnalyticsKeys.cutoff(latest) })
  }
  useEffect(() => {
    if (!stale || build === undefined || recoveredBuilds.has(build)) return
    recoveredBuilds.add(build)
    forgetProcurementCutoff(latest)
    void client.invalidateQueries({ queryKey: procurementAnalyticsKeys.cutoff(latest) })
  }, [stale, build, latest, client])
  // D6: the plan follows the newest publication. Re-planned once per newest key — when it moves, when a read is refused
  // for its publication, or when the cutoff's own publication is already older than one seen (cached before) — so a
  // refusal under the same key stops, said, and two reads advancing the key cannot loop.
  const planned = cutoff.data?.disclosure ?? null
  const behind = isOlderThanNewest(privacyPartOf(planned))
  useEffect(() => {
    const replan = () => {
      const key = newestKey() ?? 'none'
      if (recoveredKeys.has(key)) return
      recoveredKeys.add(key)
      forgetProcurementCutoff(latest)
      void client.invalidateQueries({ queryKey: procurementAnalyticsKeys.cutoff(latest) })
    }
    if (refused || behind) replan()
    return subscribeNewestKey(replan)
  }, [refused, behind, latest, client])
  return {
    cutoff,
    /** The cutoff could not be read: no read runs, and the page says so with a retry. */
    cutoffFailed: cutoff.isError,
    /** Retry a read: from the cutoff when it failed or the read's build was refused, else the read alone. */
    retry: (read?: PinnedRead) => {
      if (cutoff.isError) return void cutoff.refetch()
      if (read === undefined) return
      if (isStaleBuild(read.error) || isDisclosureRefusal(read.error)) return void restart().then(() => read.refetch())
      void read.refetch()
    },
  }
}

/** For tests: a page load starts with no build recovered. */
export function resetRecoveredBuilds(): void {
  recoveredBuilds.clear()
  recoveredKeys.clear()
}

/** Two ranking keys of one population and one build (with, for direct purchases, one disclosure publication). */
function samePublication(previous: readonly unknown[] | undefined, next: readonly unknown[]): boolean {
  if (!previous) return false
  const grainOf = (key: readonly unknown[]) => (key[4] as { readonly grain?: unknown } | null | undefined)?.grain
  return previous[3] === next[3] && grainOf(previous) === grainOf(next)
}

// ───────────────────────────────────────────────────────────────── names ──

/** Names for everything on screen: the filters' values, the answer's keys. */
export function useNamer(query: Query, answer: Pick<Answer, 'ranking'>, extra: readonly Ranking[] = []): Namer {
  const disclosure = useCutoff().data?.disclosure ?? null
  const names = useNames(nameKeys(query, [answer.ranking.data, ...extra], disclosure))
  const caSuppliers = useCaSupplierNames(query, disclosure)
  const counties = useCounties()
  const divisions = useCpvDivisions()
  const needLocalities =
    query.filters.loc?.level === 'localitate' ||
    query.filters.loc_firma?.level === 'localitate' ||
    ((query.dupa.axis === 'loc' || query.dupa.axis === 'loc_firma') && query.dupa.level === 'localitate')
  const localities = useLocalities(needLocalities)
  return useMemo(
    () => ({
      // A contract supplier's own name, also when no other name is asked (the general names read is then off).
      names: caSuppliers.data ? { ...(names.data ?? { orgs: new Map(), cpv: new Map(), daSuppliers: new Map() }), caSuppliers: caSuppliers.data } : names.data,
      divisions: divisions.data ?? new Map<string, { readonly ro: string | null; readonly en: string | null }>(),
      counties: new Map((counties.data?.counties ?? []).map((county) => [county.countyCode, formatProcurementCountyName(county.countyName)])),
      localities,
    }),
    [names.data, caSuppliers.data, divisions.data, counties.data, localities],
  )
}

/** The names of what the page shows — the answer's keys, plus the filters' own values. */
export function useNames(keys: NameKeys) {
  const seeded = useSeeded()
  const plan = planNames(keys)
  return useQuery({
    queryKey: plan.key,
    queryFn: ({ signal }) => plan.read(signal),
    enabled: plan.enabled,
    // D6: a direct-purchase supplier's name is kept only while shown, never past its read. The registry's and the categories' keep the hour.
    // A direct-purchase question's names (a DA ranking's firms, a DA supplier's own answers, dated: API doc 10) follow the direct-purchase rules.
    ...((keys.daSuppliers?.length ?? 0) > 0 || keys.direct ? DA_QUERY_CACHE : { staleTime: 60 * 60 * 1000 }),
    // While the next names load: the registry's and the categories' stay; no direct-purchase supplier's name outlives its read (D6).
    placeholderData: (previous: Names | undefined) => (previous ? { ...previous, daSuppliers: new Map<string, string>() } : undefined),
    ...seeded(plan),
  })
}

/**
 * The contract suppliers the address names, as their own winner summaries name
 * them (`readCaSupplierNames`): in the browser only, nothing on the server
 * render, and kept only while shown (a winner's name can be withdrawn without
 * the publication moving, as on the contract-award pages).
 */
function useCaSupplierNames(query: Query, disclosure: string | null) {
  const codes = POPULATIONS[query.tip].grain === 'direct_acquisition' ? [] : [...new Set(query.filters.furnizor?.values ?? [])].sort()
  return useQuery({
    queryKey: procurementAnalyticsKeys.caSupplierNames(codes, disclosure),
    queryFn: ({ signal }) => readCaSupplierNames(codes, disclosure!, signal),
    enabled: codes.length > 0 && disclosure !== null && typeof window !== 'undefined',
    ...DA_QUERY_CACHE,
  })
}

/** Every CPV division's name (the client's own list names nine). */
export function useCpvDivisions() {
  const seeded = useSeeded()
  const key = procurementAnalyticsKeys.cpvDivisions()
  return useQuery({ queryKey: key, queryFn: ({ signal }) => readCpvDivisions(signal), staleTime: 24 * 60 * 60 * 1000, ...seeded<ReadonlyMap<string, { readonly ro: string | null; readonly en: string | null }>>({ key }) })
}

export function useCounties() {
  const seeded = useSeeded()
  const key = procurementAnalyticsKeys.counties()
  return useQuery({ queryKey: key, queryFn: () => fetchProcurementGeographyOptions(), staleTime: 24 * 60 * 60 * 1000, ...seeded<Awaited<ReturnType<typeof fetchProcurementGeographyOptions>>>({ key }) })
}

/**
 * Localities by SIRUTA from the map's own files (the API has no locality
 * names), only when a locality is on screen — a county's own code included:
 * the institutions registered at it (the county council) are the county's.
 */
export function useLocalities(enabled: boolean) {
  const geo = useGeoJsonData('UAT', { enabled })
  const counties = useGeoJsonData('County', { enabled })
  // Built once per read of the files: a map built on every render would give the namer a new identity each time.
  return useMemo(() => {
    const features = (geo.data as PlaceFeatures)?.features
    if (!features) return null
    const names = new Map<string, { name: string; kind: string | null; county: string | null; population: number | null }>()
    for (const feature of (counties.data as PlaceFeatures)?.features ?? []) {
      const props = feature.properties ?? {}
      if (props.countyCode === undefined || props.countyCode === null) continue
      const county = String(props.name ?? '')
      const mnemonic = typeof props.mnemonic === 'string' ? props.mnemonic : null
      names.set(mnemonic ? countyOwnCode(mnemonic, String(props.countyCode)) : String(props.countyCode), { name: mnemonic === 'B' ? bucharestOwnLabel() : t`Județul ${county}`, kind: 'judet', county: mnemonic, population: null })
    }
    for (const feature of features) {
      const props = feature.properties ?? {}
      const code = props.natcode
      if (code === undefined || code === null) continue
      names.set(String(code), {
        name: String(props.name ?? code),
        kind: typeof props.natLevName === 'string' ? props.natLevName : null,
        county: typeof props.countyMn === 'string' ? props.countyMn : null,
        population: typeof props.insPop2021 === 'number' ? props.insPop2021 : null,
      })
    }
    return names
  }, [geo.data, counties.data])
}

/** The place index's reads, each with its state: the API's regions and counties, and the map's files. */
export interface PlaceReads {
  readonly index: PlaceIndex
  /** The map's files are being read. */
  readonly loading: boolean
  /** The map's files could not be read: the regions and the counties still stand, from the API. */
  readonly failed: boolean
  readonly retry: () => void
  readonly countiesLoading: boolean
  /** The API's regions and counties could not be read. */
  readonly countiesFailed: boolean
  readonly retryCounties: () => void
}

/** The last index built, by its reads: the institution's and the firm's pickers share one (3,186 UATs each time otherwise). */
let lastPlaceIndex: { readonly reads: readonly unknown[]; readonly index: PlaceIndex } | null = null

function sharedPlaceIndex(geography: Parameters<typeof placeIndexOf>[0], uat: unknown, counties: unknown): PlaceIndex {
  const reads = [geography, uat, counties]
  if (lastPlaceIndex && lastPlaceIndex.reads.every((read, position) => read === reads[position])) return lastPlaceIndex.index
  const index = placeIndexOf(geography, uat as PlaceFeatures, counties as PlaceFeatures)
  lastPlaceIndex = { reads, index }
  return index
}

/**
 * Every region, county and locality a location filter can name, for the
 * filters' place picker (`analytics-places.ts`). The map's files (3 MB) are
 * read only once a place is being looked for, or a locality is on screen.
 */
export function usePlaceIndex(enabled: boolean): PlaceReads {
  const geography = useCounties()
  const uat = useGeoJsonData('UAT', { enabled })
  const counties = useGeoJsonData('County', { enabled })
  const index = useMemo(() => sharedPlaceIndex(geography.data, uat.data, counties.data), [geography.data, uat.data, counties.data])
  const failed = enabled && (uat.isError || counties.isError)
  return {
    index,
    // From the files' own reads, not the index: a failed read of the API's counties must not pass for localities loading.
    loading: enabled && !failed && (uat.data === undefined || counties.data === undefined),
    failed,
    retry: () => {
      if (uat.isError) void uat.refetch()
      if (counties.isError) void counties.refetch()
    },
    countiesLoading: geography.isPending,
    countiesFailed: geography.isError,
    retryCounties: () => void geography.refetch(),
  }
}

/** Residents on 1 January 2025 by county (INS POP105A, the companies hub's snapshot), for lei per resident. */
export const COUNTY_POPULATION: ReadonlyMap<string, number> = new Map(COMPANY_HUB_SNAPSHOT.counties.map((county) => [county.code, county.population]))
export function countyPopulationNote(): string {
  return t`INS POP105A, 1 ianuarie 2025`
}

/** The shortest term a category search asks about. */
export const CPV_SEARCH_MIN = 3

/**
 * Categories whose name holds a reader's words, for the quick filter and
 * the filters' category field. Read once the typing pauses (as the site's
 * search does); the last answer stays on screen while the next is read, so a
 * list does not flicker between keystrokes. `settled` says the answer on
 * screen is the one for what is typed now.
 */
export function useCpvSearch(term: string) {
  const trimmed = term.trim()
  const asked = useDebouncedValue(trimmed, SEARCH_DEBOUNCE_MS)
  const read = useQuery({
    queryKey: procurementAnalyticsKeys.cpvSearch(asked),
    queryFn: ({ signal }) => readCpvMatches(asked, signal),
    enabled: asked.length >= CPV_SEARCH_MIN,
    staleTime: 60 * 60 * 1000,
    placeholderData: (previous) => previous,
  })
  const current = asked === trimmed && trimmed.length >= CPV_SEARCH_MIN
  return {
    data: trimmed.length >= CPV_SEARCH_MIN ? read.data : undefined,
    isError: current && read.isError,
    settled: current && read.isSuccess && !read.isPlaceholderData && !read.isFetching,
    retry: () => void read.refetch(),
  }
}

// ────────────────────────────────────────────────────────── the answer ──

export interface Answer {
  readonly period: ResolvedPeriod | null
  /** Each population's cutoff and the build every read is pinned to; null until read. */
  readonly cutoff: AnalyticsCutoff | null
  /** The cutoff could not be read: nothing is read, and the page says so with `retryCutoff`. */
  readonly cutoffFailed: boolean
  readonly retryCutoff: () => void
  readonly figures: { readonly data: { readonly now: Figures | null; readonly before: Figures | null } | undefined; readonly isError: boolean; readonly retry: () => void }
  readonly concentration: { readonly data: Concentration | null | undefined; readonly isError: boolean }
  readonly ranking: { readonly data: Ranking | undefined; readonly isError: boolean; readonly isFetching: boolean; readonly retry: () => void }
  readonly series: { readonly data: readonly Point[] | undefined; readonly isError: boolean; readonly retry: () => void }
  readonly years: { readonly data: readonly Point[] | undefined; readonly isError: boolean; readonly retry: () => void }
  /** The reads it made, for „Cum am calculat". */
  readonly scopes: { readonly now: Scope | null; readonly years: Scope | null }
}

/** Everything the page reads for a query, each read on its own. */
export function useAnswer(query: Query, options: { readonly topN: number; readonly years: boolean }): Answer {
  const seeded = useSeeded()
  const reading = useReading()
  const cutoffRead = useCutoff()
  const plan = planAnswer(query, cutoffRead.data ?? null, options)
  const dimension = plan.dimension
  const [figures, concentration, ranking, series, years] = useQueries({
    queries: [
      { queryKey: plan.figures.key, queryFn: reading(plan.figures), enabled: plan.figures.enabled, ...DA_QUERY_CACHE, ...seeded(plan.figures) },
      { queryKey: plan.concentration.key, queryFn: reading(plan.concentration), enabled: plan.concentration.enabled, ...DA_QUERY_CACHE, ...seeded(plan.concentration) },
      {
        queryKey: plan.ranking.key,
        queryFn: reading(plan.ranking),
        enabled: plan.ranking.enabled,
        ...DA_QUERY_CACHE,
        // Kept while the next one loads only within one population and publication: never a contracts ranking, or an older publication's, under direct purchases (D6).
        placeholderData: (previous: Ranking | undefined, previousQuery?: { readonly queryKey: readonly unknown[] }) =>
          previous && previous.dimension === dimension && samePublication(previousQuery?.queryKey, plan.ranking.key) ? previous : undefined,
        ...seeded(plan.ranking),
      },
      { queryKey: plan.series.key, queryFn: reading(plan.series), enabled: plan.series.enabled, ...DA_QUERY_CACHE, ...seeded(plan.series) },
      { queryKey: plan.years.key, queryFn: reading(plan.years), enabled: plan.years.enabled, ...DA_QUERY_CACHE, ...seeded(plan.years) },
    ],
  })
  const guard = usePinGuard([figures, concentration, ranking, series, years])
  // No cutoff, no build: every read is off, and each says it failed rather than wait forever.
  const failed = guard.cutoffFailed
  return {
    period: plan.period,
    cutoff: cutoffRead.data ?? null,
    cutoffFailed: failed,
    retryCutoff: () => guard.retry(),
    figures: { data: figures.data as Answer['figures']['data'], isError: failed || figures.isError, retry: () => guard.retry(figures) },
    concentration: { data: plan.supplierFixed ? null : (concentration.data as Concentration | null | undefined), isError: failed || concentration.isError },
    ranking: { data: ranking.data as Ranking | undefined, isError: failed || ranking.isError, isFetching: ranking.isFetching, retry: () => guard.retry(ranking) },
    series: { data: series.data as readonly Point[] | undefined, isError: failed || series.isError, retry: () => guard.retry(series) },
    years: { data: years.data as readonly Point[] | undefined, isError: failed || years.isError, retry: () => guard.retry(years) },
    scopes: { now: plan.scopes.now, years: plan.scopes.years },
  }
}

/** A population's count for the question, on its tab. */
export interface PopulationCount {
  /** The count; `null` when there is none to show (unknown, withheld, or a wider question's); `undefined` while it is read. */
  readonly value: number | null | undefined
  /** The months it counts: each population its own, through its own cutoff. */
  readonly period: ResolvedPeriod | null
  /** The population would drop one of the question's filters: its count is not drawn, never a wider question's. */
  readonly drops: boolean
}

export type PopulationCounts = Readonly<Record<PopulationId, PopulationCount>>

/**
 * A tab's count from its read. What was read stands, though a later read
 * failed; a population that would drop one of the question's filters says
 * nothing — its count would answer a wider question under this one's
 * headline.
 */
export function populationCountOf(
  read: { readonly data: unknown; readonly isError: boolean },
  state: { readonly drops: boolean; readonly enabled: boolean; readonly cutoffPending: boolean },
): number | null | undefined {
  if (state.drops) return null
  if (read.data !== undefined) return (read.data as Answer['figures']['data'])?.now?.records ?? null
  if (read.isError) return null
  return state.enabled || state.cutoffPending ? undefined : null
}

/**
 * Each population's count for the question's filters, as its own tab would
 * answer it: the very figures read the tab opens on (its own months, its own
 * filters — a procedure has no direct purchases), so a click on a tab is
 * answered at once.
 */
export function usePopulationCounts(strings: AnalyticsSearch): PopulationCounts {
  const cutoffRead = useCutoff()
  const seeded = useSeeded()
  const reading = useReading()
  // Each tab counts the question a click on it lands on, the filters it carries unread included (PROC-003).
  const plans = POPULATION_ORDER.map((tip) => {
    const { query, drops } = populationQuestion(strings, tip)
    const plan = planAnswer(query, cutoffRead.data ?? null, { topN: 25, years: false })
    return { period: plan.period, figures: plan.figures, drops }
  })
  const reads = useQueries({
    queries: plans.map(({ figures, drops }) => ({ queryKey: figures.key, queryFn: reading(figures), enabled: figures.enabled && !drops, ...DA_QUERY_CACHE, ...seeded(figures) })),
  })
  usePinGuard(reads)
  const countOf = (index: number): PopulationCount => {
    const { period, figures, drops } = plans[index]!
    return { value: populationCountOf(reads[index]!, { drops, enabled: figures.enabled, cutoffPending: cutoffRead.isPending }), period, drops }
  }
  return { directe: countOf(0), contracte: countOf(1), acorduri: countOf(2) }
}

// ─────────────────────────────────────────────────────────────── records ──

/** A page of the records the figures count: their scope, their build, 25 rows; a retry that starts over from the cutoff when it must. */
export function useRecords(query: Query, cutoff: AnalyticsCutoff | null, sort: RecordsSort, page: number) {
  const seeded = useSeeded()
  const reading = useReading()
  const plan = planRecords(query, cutoff, sort, page)
  const read = useQuery({
    queryKey: plan.key,
    queryFn: reading(plan),
    enabled: plan.enabled,
    ...DA_QUERY_CACHE,
    // DA-007: a busy API's answer is read once more after the wait it asks; any other failure is the pin guard's.
    retry: retryOnlyWhenAsked,
    // A later page is a signed-in reader's (owner, 1 December 2026): dropped when the reader changes; still a D6 read.
    ...(page > 1 ? { meta: { ...DA_QUERY_CACHE.meta, ...AUTH_SCOPED_META } } : {}),
    ...seeded(plan),
  })
  const guard = usePinGuard([read])
  return { read, retry: () => guard.retry(read) }
}
