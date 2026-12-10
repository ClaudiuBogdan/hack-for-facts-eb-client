import { useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { mapStenogramSessions } from '@/features/parliament/api/graphql/parliament-stenograms-mappers'
import { PARLIAMENT_STENOGRAM_SESSIONS_QUERY, parliamentStenogramSessionsResponseSchema } from '@/features/parliament/api/graphql/parliament-stenograms-queries'
import { PARLIAMENT_QUERY_KEY } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentSpeechActivity } from '@/features/parliament/hooks/use-parliament-data'
import { buildParliamentSpeechesFilter, countActiveParliamentSpeechFilters, getParliamentSpeechQ, type ParliamentSpeechesFilterInput } from '@/features/parliament/lib/parliament-speeches-filter'
import { countActiveStenogramSessionFilters, getStenogrameView, type ParliamentStenogramSessionsFilterInput } from '@/features/parliament/lib/parliament-stenogram-filter'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { ParliamentSpeechesSearch, ParliamentStenogrameView } from '@/schemas/parliament'
import { ParliamentSpeechesSearchSchema } from '@/schemas/parliament-search'
import { useTabSearch } from './tabs.shared'

/**
 * The Stenograme tab's state, read from the address with the real route's own schema, so every key today's
 * `/parlament/stenograme` accepts (`view`, `an`, `camera`, `vorbitor`, `from`, `to`, `q`, `disponibilitate`) means
 * the same here. The filter rules are the feature's own (`lib/parliament-stenogram-filter`,
 * `lib/parliament-speeches-filter`); nothing is re-derived.
 */

export type StenoPatch = Partial<ParliamentSpeechesSearch>

export type StenoModel = {
  readonly search: ParliamentSpeechesSearch
  readonly view: ParliamentStenogrameView
  readonly q: string | undefined
  /** Years with any recorded turn (the activity aggregate), or twelve years back if that read failed. */
  readonly years: readonly number[]
  /** The year the interventions list is bound to: the address's, else the newest with turns. */
  readonly year: number
  /** The speech filter without dates: what the activity aggregate takes. */
  readonly activityFilter: ParliamentSpeechesFilterInput | undefined
  /** Filters set, as the view counts them (the search words are not one). */
  readonly activeCount: number
  /** `from` = `to`: one day chosen. */
  readonly selectedDay: string | undefined
  readonly commit: (patch: StenoPatch) => void
  readonly clearAll: () => void
}

export function useStenoModel(): StenoModel {
  const raw = useTabSearch()
  const navigate = useNavigate()
  const key = JSON.stringify(raw)
  // Unknown keys (the variant) are dropped by the schema; a value it cannot read falls back to "not set".
  const search = useMemo<ParliamentSpeechesSearch>(() => ParliamentSpeechesSearchSchema.parse(JSON.parse(key)), [key])
  const view = getStenogrameView(search)
  const q = getParliamentSpeechQ(search)
  const currentYear = new Date().getFullYear()

  // The same bootstrap as today's page: one aggregate names every year with turns.
  const bootstrapYear = search.an ?? currentYear
  const activityFilter = useMemo(() => buildParliamentSpeechesFilter(search, { stripDate: true, year: bootstrapYear }), [search, bootstrapYear])
  const bootstrap = useParliamentSpeechActivity(bootstrapYear, activityFilter, q)
  const serverYears = bootstrap.data?.availableYears ?? []
  const years = serverYears.length > 0 ? serverYears : Array.from({ length: 12 }, (_, index) => currentYear - index)
  const year = search.an ?? (serverYears.length > 0 ? Math.max(...serverYears) : currentYear)

  const commit = (patch: StenoPatch) => {
    void navigate({
      to: '.',
      // The whole current address is kept (the variant too); a key set to undefined leaves it.
      search: ((previous: Record<string, unknown>) => Object.fromEntries(Object.entries({ ...previous, ...patch }).filter(([, value]) => value !== undefined))) as never,
      replace: true,
      resetScroll: false,
    })
  }

  return {
    search,
    view,
    q,
    years,
    year,
    activityFilter,
    activeCount: view === 'sedinte' ? countActiveStenogramSessionFilters(search) : countActiveParliamentSpeechFilters(search),
    selectedDay: search.from && search.from === search.to ? search.from : undefined,
    commit,
    // Today's rule: on interventions the year is the query's bound, so a clear keeps it.
    clearAll: () =>
      commit({ vorbitor: undefined, camera: undefined, disponibilitate: undefined, from: undefined, to: undefined, q: undefined, ...(view === 'sedinte' ? { an: undefined } : {}) }),
  }
}

/**
 * The sittings list with a first page longer than today's ten: the same query, fields, filter and gate as
 * `useParliamentStenogramSessions`; only `first` differs (a compact row list of ten ends after one screen). The real
 * page would change `SESSIONS_PAGE_SIZE`; the API serves up to a hundred rows to an anonymous reader.
 */
export function useSittings(filter: ParliamentStenogramSessionsFilterInput | undefined, q: string | undefined, pageSize: number) {
  return useInfiniteQuery({
    queryKey: [...PARLIAMENT_QUERY_KEY, 'proto-stenogram-sessions', pageSize, filter ?? null, q ?? null],
    queryFn: async ({ pageParam }) => {
      const data = await graphqlQuery<unknown>(
        PARLIAMENT_STENOGRAM_SESSIONS_QUERY,
        { first: pageSize, ...(pageParam !== undefined && { after: pageParam }), ...(filter ? { filter } : {}), ...(q ? { q } : {}) },
        { operationName: 'parliamentStenogramSessions', auth: pageParam ? 'gated' : 'none' },
      )
      const parsed = parliamentStenogramSessionsResponseSchema.parse(data)
      if (!parsed.parliamentStenogramSessions) throw new Error('parliamentStenogramSessions resolved null')
      return mapStenogramSessions(parsed.parliamentStenogramSessions)
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasNextPage && lastPage.endCursor ? lastPage.endCursor : undefined),
    meta: AUTH_SCOPED_META,
  })
}

// ───────────────────────────────────────────────────────────── dates ──
// Dates are printed as the API gives them (a calendar day, no time zone): formatted in UTC so no day shifts.

function formatDay(iso: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('ro-RO', { ...options, timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** „Noiembrie 2026", from `2026-11` or a day in it. */
export const monthTitle = (iso: string) => capitalized(formatDay(`${iso.slice(0, 7)}-01`, { month: 'long', year: 'numeric' }))
/** „miercuri 25": the day under its month's heading. */
export const weekdayAndDay = (iso: string) => `${formatDay(iso, { weekday: 'long' })} ${String(Number(iso.slice(8, 10)))}`
/** „mie. 25": the same, where a phone's row has no room for the whole word. */
export const weekdayShortAndDay = (iso: string) => `${formatDay(iso, { weekday: 'short' })} ${String(Number(iso.slice(8, 10)))}`
/** „25 noiembrie 2026". */
export const longDay = (iso: string) => formatDay(iso, { day: 'numeric', month: 'long', year: 'numeric' })
/** „25 nov. 2026". */
export const shortDay = (iso: string) => formatDay(iso, { day: 'numeric', month: 'short', year: 'numeric' })
/** „ian.", „feb." … for a month number from 1. */
export const monthShort = (month: number) => formatDay(`2000-${String(month).padStart(2, '0')}-01`, { month: 'short' })

/** The first and the last day of a month, as the address keeps them. */
export function monthBounds(year: number, month: number): { readonly from: string; readonly to: string } {
  const mm = String(month).padStart(2, '0')
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { from: `${String(year)}-${mm}-01`, to: `${String(year)}-${mm}-${String(last).padStart(2, '0')}` }
}

export function isoOf(date: Date): string {
  return `${String(date.getUTCFullYear())}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}
