import { useMemo, useRef } from 'react'
import type { ParliamentSpeechesSearch, ParliamentStenogrameView } from '@/schemas/parliament'
import type { StenogramePerson } from '../api/stenograme-speaker-api'
import { buildParliamentSpeechesFilter, countActiveParliamentSpeechFilters, getParliamentSpeechQ, type ParliamentSpeechesFilterInput } from '../lib/parliament-speeches-filter'
import { isSearchUnavailable } from '../lib/parliament-stenogram-error'
import { buildStenogramSessionsFilter, countActiveStenogramSessionFilters, getStenogrameView } from '../lib/parliament-stenogram-filter'
import { useListSearchUpdate } from './use-list-search-update'
import { useParliamentSpeechActivity } from './use-parliament-data'
import { useStenogramePerson, useStenogrameSpeechSearch, useStenogrameSpeeches } from './use-stenograme-lists'

export type StenogramePatch = { readonly [K in keyof ParliamentSpeechesSearch]?: ParliamentSpeechesSearch[K] | undefined }

/**
 * The speaker the lists are bound to. `vorbitor` is one mandate (today's key, from a member's page); `persoana` is a
 * person across legislatures, read from the API before any list can ask for their rows.
 */
export type StenogrameSpeaker =
  | { readonly kind: 'none' }
  | { readonly kind: 'mandate'; readonly mandateKey: string }
  | { readonly kind: 'person'; readonly state: 'loading' | 'failed' | 'unknown'; readonly retry: () => void }
  | { readonly kind: 'person'; readonly state: 'ready'; readonly person: StenogramePerson; readonly retry: () => void }

export type StenogrameModel = {
  readonly search: ParliamentSpeechesSearch
  readonly view: ParliamentStenogrameView
  readonly q: string | undefined
  /** The ranked search over every speech, read on the interventions while there are words. */
  readonly speechSearch: ReturnType<typeof useStenogrameSpeechSearch>
  /**
   * The interventions are the ranked search's: every year, best match first. False without words, and when the API has
   * no such search; the list by year then keeps its own.
   */
  readonly ranked: boolean
  readonly speaker: StenogrameSpeaker
  /** The person's mandates, for the filters; `undefined` without a person. */
  readonly mandateKeys: readonly string[] | undefined
  /** The lists may read: no person, or the person's mandates are known. */
  readonly speakerReady: boolean
  /** Every year the chosen chamber's transcripts cover, newest first. */
  readonly years: readonly number[]
  /** The year the interventions list is bound to: the address's, else the newest with turns. */
  readonly year: number
  /** The year changes the list: unless a speaker or explicit dates already bound the interventions. */
  readonly yearApplies: boolean
  /**
   * The year the list reads is known. False only while the words matched nothing in the current year and the newest year
   * with a match is being asked for: the list then pulses, and never says that nothing was recorded.
   */
  readonly yearReady: boolean
  /** The speech filter without dates: what the activity aggregate takes. */
  readonly activityFilter: ParliamentSpeechesFilterInput | undefined
  /** Filters set, as the view counts them (the search words are not one). */
  readonly activeCount: number
  /** `from` = `to`: one day chosen. */
  readonly selectedDay: string | undefined
  readonly commit: (patch: StenogramePatch) => void
  readonly clearAll: () => void
}

/** The first year with a transcript (1996; the Senate's own from 2002). Every year since has turns (22 Dec 2026). */
const FIRST_YEAR = { any: 1996, senat: 2002 }

/** Keys written as numbers, so the address says `an=2026` and `persoana=29283`, never quoted. */
const NUMBER_KEYS: readonly string[] = ['an', 'persoana']

function useSpeaker(search: ParliamentSpeechesSearch): StenogrameSpeaker {
  // `vorbitor` wins when both are set: it is the narrower statement, and the person is not read at all.
  const personId = search.vorbitor || search.persoana === undefined ? undefined : String(search.persoana)
  const person = useStenogramePerson(personId)
  if (search.vorbitor) return { kind: 'mandate', mandateKey: search.vorbitor }
  if (!personId) return { kind: 'none' }
  const retry = () => void person.refetch()
  // A person with no mandate could bound no list: it would read as "everyone", so it is said as not found.
  if (person.data && person.data.mandates.length > 0) return { kind: 'person', state: 'ready', person: person.data, retry }
  if (person.data !== undefined) return { kind: 'person', state: 'unknown', retry }
  return { kind: 'person', state: person.isError ? 'failed' : 'loading', retry }
}

export function useStenogrameModel(search: ParliamentSpeechesSearch): StenogrameModel {
  const commit = useListSearchUpdate({ numberKeys: NUMBER_KEYS })
  const view = getStenogrameView(search)
  const q = getParliamentSpeechQ(search)
  const currentYear = new Date().getFullYear()
  const speaker = useSpeaker(search)
  const person = speaker.kind === 'person' && speaker.state === 'ready' ? speaker.person : undefined
  const mandateKeys = useMemo(() => person?.mandates.map((mandate) => mandate.mandateKey), [person])
  const speakerReady = speaker.kind !== 'person' || speaker.state === 'ready'

  // The same filters as the sittings'; the availability is theirs alone. A period that ends before it starts is not read.
  const searchFilter = useMemo(() => buildStenogramSessionsFilter({ ...search, disponibilitate: undefined }, { mandateKeys }), [search, mandateKeys])
  const reversed = Boolean(search.from && search.to && search.from > search.to)
  const speechSearch = useStenogrameSpeechSearch(searchFilter, q, view === 'interventii' && speakerReady && !reversed)
  // Off until an answer says otherwise: new words over a search that is off do not flash its screen while they are
  // asked. Rows already read stay, so a later page refused is the list's own failure, not the search being off.
  const searchOff = useRef(false)
  if (speechSearch.data !== undefined) searchOff.current = false
  else if (isSearchUnavailable(speechSearch.error)) searchOff.current = true
  const ranked = view === 'interventii' && q !== undefined && !searchOff.current

  const activityFilter = useMemo(() => buildParliamentSpeechesFilter(search, { stripDate: true, year: currentYear, mandateKeys }), [search, currentYear, mandateKeys])
  const period = Boolean(search.from || search.to)
  const yearApplies = view === 'sedinte' || (!period && (ranked || speaker.kind === 'none'))
  // The interventions list sends the year's window unless a date or a speaker bounds it. With no year in the address it
  // is the current one, read at once (the list's own read). When that year has nothing, as in January, it is the year
  // before: every year has turns. Under words that says nothing about a match, so there the activity aggregate names
  // the newest year with one. That read takes seconds; nothing else waits for it.
  const openYear = view === 'interventii' && yearApplies && !ranked && search.an === undefined
  const currentYearFilter = useMemo(() => buildParliamentSpeechesFilter(search, { year: currentYear }), [search, currentYear])
  const thisYear = useStenogrameSpeeches(currentYearFilter, q, openYear)
  const nothingYet = openYear && thisYear.data?.pages[0]?.total === 0
  // Year 0 leaves the read idle (the hook's own `enabled`).
  const matches = useParliamentSpeechActivity(nothingYet && q ? currentYear : 0, activityFilter, q)
  const yearsWithMatches = matches.data?.availableYears ?? []
  const newestYear = !nothingYet ? currentYear : !q ? currentYear - 1 : yearsWithMatches.length > 0 ? Math.max(...yearsWithMatches) : currentYear
  const year = search.an ?? newestYear
  const yearReady = !nothingYet || !q || matches.data !== undefined || matches.isError
  const firstYear = search.camera === 'senat' ? FIRST_YEAR.senat : FIRST_YEAR.any
  const years = Array.from({ length: currentYear - firstYear + 1 }, (_, index) => currentYear - index)

  return {
    search,
    view,
    q,
    speechSearch,
    ranked,
    speaker,
    mandateKeys,
    speakerReady,
    years,
    year,
    yearApplies,
    yearReady,
    activityFilter,
    // The ranked search counts as the sittings do: its year is a choice, not the list's bound.
    activeCount: view === 'sedinte' ? countActiveStenogramSessionFilters(search) : ranked ? countActiveStenogramSessionFilters({ ...search, disponibilitate: undefined }) : countActiveParliamentSpeechFilters(search),
    selectedDay: search.from && search.from === search.to ? search.from : undefined,
    commit,
    // On the interventions by year, the year is the list's bound, so a clear keeps it; elsewhere it is a filter.
    clearAll: () =>
      commit({
        vorbitor: undefined,
        persoana: undefined,
        camera: undefined,
        disponibilitate: undefined,
        from: undefined,
        to: undefined,
        q: undefined,
        ...(view === 'sedinte' || ranked ? { an: undefined } : {}),
      }),
  }
}
