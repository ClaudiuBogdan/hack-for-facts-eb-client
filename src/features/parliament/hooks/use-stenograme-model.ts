import { useMemo } from 'react'
import type { ParliamentSpeechesSearch, ParliamentStenogrameView } from '@/schemas/parliament'
import type { StenogramePerson } from '../api/stenograme-speaker-api'
import { buildParliamentSpeechesFilter, countActiveParliamentSpeechFilters, getParliamentSpeechQ, type ParliamentSpeechesFilterInput } from '../lib/parliament-speeches-filter'
import { countActiveStenogramSessionFilters, getStenogrameView } from '../lib/parliament-stenogram-filter'
import { useListSearchUpdate } from './use-list-search-update'
import { useParliamentSpeechActivity } from './use-parliament-data'
import { useStenogramePerson } from './use-stenograme-lists'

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
  readonly speaker: StenogrameSpeaker
  /** The person's mandates, for the filters; `undefined` without a person. */
  readonly mandateKeys: readonly string[] | undefined
  /** The lists may read: no person, or the person's mandates are known. */
  readonly speakerReady: boolean
  /** Years with any recorded turn (the activity aggregate), or twelve years back if that read failed. */
  readonly years: readonly number[]
  /** The year the interventions list is bound to: the address's, else the newest with turns. */
  readonly year: number
  /** The year changes the list: not on interventions with a speaker and no period, where the list is the whole record. */
  readonly yearApplies: boolean
  /**
   * The year the list reads is known: the address's, or the activity read has said which years have turns (or failed).
   * Until then the interventions list waits, so January never reads an empty current year first.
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

  // One aggregate names every year with turns (today's bootstrap). It waits for the person's mandates, as the lists do.
  const bootstrapYear = search.an ?? currentYear
  const activityFilter = useMemo(() => buildParliamentSpeechesFilter(search, { stripDate: true, year: bootstrapYear, mandateKeys }), [search, bootstrapYear, mandateKeys])
  // Year 0 leaves the read idle (the hook's own `enabled`).
  const bootstrap = useParliamentSpeechActivity(speakerReady ? bootstrapYear : 0, activityFilter, q)
  const serverYears = bootstrap.data?.availableYears ?? []
  const years = serverYears.length > 0 ? serverYears : Array.from({ length: 12 }, (_, index) => currentYear - index)
  const year = search.an ?? (serverYears.length > 0 ? Math.max(...serverYears) : currentYear)
  const period = Boolean(search.from || search.to)
  const yearApplies = view === 'sedinte' || speaker.kind === 'none' || period
  // The interventions list sends the year's window unless a full period or a speaker (with no period) bounds it.
  const yearBoundsList = view === 'interventii' && !(search.from && search.to) && (speaker.kind === 'none' || period)
  const yearReady = search.an !== undefined || !yearBoundsList || bootstrap.data !== undefined || bootstrap.isError

  return {
    search,
    view,
    q,
    speaker,
    mandateKeys,
    speakerReady,
    years,
    year,
    yearApplies,
    yearReady,
    activityFilter,
    activeCount: view === 'sedinte' ? countActiveStenogramSessionFilters(search) : countActiveParliamentSpeechFilters(search),
    selectedDay: search.from && search.from === search.to ? search.from : undefined,
    commit,
    // Today's rule: on interventions the year is the list's bound, so a clear keeps it.
    clearAll: () =>
      commit({
        vorbitor: undefined,
        persoana: undefined,
        camera: undefined,
        disponibilitate: undefined,
        from: undefined,
        to: undefined,
        q: undefined,
        ...(view === 'sedinte' ? { an: undefined } : {}),
      }),
  }
}
