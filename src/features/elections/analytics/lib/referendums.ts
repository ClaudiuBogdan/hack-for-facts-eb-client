import type { ReferendumCountiesResponse, ReferendumsResponse } from '@/schemas/elections-results'
import { ELECTIONS_REFERENDUMS, type ElectionsReferendumKey } from '@/schemas/elections-search'
import { countsNotesOf, distinctNotes, type CountsNote } from './turnout'

/**
 * The national referendums (owner, 1 December 2026: a view of their own; `docs/design/elections/pages.md`,
 * Referendumuri): each question's wording as on the ballot, the API's shares of „Da” and „Nu”, the counts of who voted
 * and who is on the lists, and the day's validity as published. Nothing here is computed from the counts: no rate the
 * API does not serve, no validity.
 */

export type ReferendumValidity = 'valid_binding' | 'valid_consultative' | 'quorum_not_met'

/** Each question's ballot day, its question on that day, and the day. */
export const REFERENDUM_QUESTIONS: Readonly<Record<ElectionsReferendumKey, { readonly occurrence: string; readonly question: 'q1' | 'q2'; readonly day: string }>> = {
  r2019a: { occurrence: 'ro:referendum:2019:2019-05-26', question: 'q1', day: '2019-05-26' },
  r2019b: { occurrence: 'ro:referendum:2019:2019-05-26', question: 'q2', day: '2019-05-26' },
  r2018: { occurrence: 'ro:referendum:2018:2018-10-06', question: 'q1', day: '2018-10-06' },
  r2012: { occurrence: 'ro:referendum:2012:2012-07-29', question: 'q1', day: '2012-07-29' },
  r2009a: { occurrence: 'ro:referendum:2009:2009-11-22', question: 'q1', day: '2009-11-22' },
  r2009b: { occurrence: 'ro:referendum:2009:2009-11-22', question: 'q2', day: '2009-11-22' },
  r2007b: { occurrence: 'ro:referendum:2007:2007-11-25:2007-11-25', question: 'q1', day: '2007-11-25' },
  r2007a: { occurrence: 'ro:referendum:2007:2007-05-19', question: 'q1', day: '2007-05-19' },
  r2003: { occurrence: 'ro:referendum:2003:2003-10-18', question: 'q1', day: '2003-10-18' },
  r1991: { occurrence: 'ro:referendum:1991:1991-12-08', question: 'q1', day: '1991-12-08' },
}

/** The questions the map and the county turnout draw: 1991 is served nationally only. */
export const REFERENDUM_MAP_KEYS: readonly ElectionsReferendumKey[] = ELECTIONS_REFERENDUMS.filter((key) => key !== 'r1991')
export const DEFAULT_REFERENDUM: ElectionsReferendumKey = 'r2019a'

export const referendumOffice = (key: ElectionsReferendumKey) => `referendum:${REFERENDUM_QUESTIONS[key].question}`
export const referendumContestKey = (key: ElectionsReferendumKey) => `${REFERENDUM_QUESTIONS[key].occurrence}:${referendumOffice(key)}:national`
/** Whether the question shares its day with another (2009, 2019): the view names it „întrebarea 1/2”. */
export const isSecondQuestionDay = (key: ElectionsReferendumKey) => ELECTIONS_REFERENDUMS.some((other) => other !== key && REFERENDUM_QUESTIONS[other].occurrence === REFERENDUM_QUESTIONS[key].occurrence)

export type ReferendumQuestion = {
  readonly key: ElectionsReferendumKey
  /** As on the ballot; `null` where the API serves no wording. */
  readonly wording: string | null
  /** The API's shares of the valid votes (0–1); `null` where it serves none. */
  readonly yes: number | null
  readonly no: number | null
  readonly voted: number | null
  readonly registered: number | null
  /** What the counts take in, where it keeps them from making a rate. */
  readonly notes: readonly CountsNote[]
  /** Whether every vote row is verified by the platform. */
  readonly verified: boolean
}

export type ReferendumDay = {
  readonly occurrence: string
  readonly day: string
  /** As published, per ballot day; `null` where the API serves none. */
  readonly validity: ReferendumValidity | null
  readonly questions: readonly ReferendumQuestion[]
}

type TurnoutRows = Parameters<typeof countsNotesOf>[0]

type Tally = { readonly measure: string; readonly value: string; readonly status: string; readonly share: { readonly percent: string | null } | null; readonly competitor: { readonly kind: string; readonly label: string } }

const fold = (label: string) =>
  label
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toUpperCase()

/** An option's share as the API serves it (0–1). */
function optionShare(tallies: readonly Tally[] | undefined, option: 'DA' | 'NU'): number | null {
  const row = tallies?.find((tally) => tally.measure === 'votes' && tally.competitor.kind === 'ballot_option' && fold(tally.competitor.label) === option)
  const percent = row?.share?.percent
  return percent ? Number(percent) / 100 : null
}

/** Whether every vote row and every count behind a figure is verified by the platform (none read: not verified). */
const verifiedOf = (tallies: readonly Tally[] | undefined, turnout: TurnoutRows) =>
  tallies !== undefined && tallies.filter((tally) => tally.measure === 'votes').every((tally) => tally.status === 'VERIFIED') && (turnout ?? []).every((row) => row.status === 'VERIFIED')

const countOf = (turnout: TurnoutRows, measure: string): number | null => {
  const row = turnout?.find((item) => item.measure === measure)
  return row ? Number(row.value) : null
}

/**
 * The questions the read serves, grouped by ballot day, newest first, a day's questions in order. A question whose
 * result is not served is left out (missing, never zero); the validity comes from the events' list.
 */
export function referendumDaysOf(raw: ReferendumsResponse, validityOf: (occurrence: string) => ReferendumValidity | null): readonly ReferendumDay[] {
  const days: { occurrence: string; day: string; questions: ReferendumQuestion[] }[] = []
  for (const key of ELECTIONS_REFERENDUMS) {
    const result = raw[`n_${key}`]
    const wording = raw[`c_${key}`]?.ballotQuestion ?? null
    // A question with neither its result nor its wording served is not in the data; one with either is kept.
    if (!result?.tallies && wording === null) continue
    const { occurrence, day } = REFERENDUM_QUESTIONS[key]
    const question: ReferendumQuestion = {
      key,
      wording,
      yes: optionShare(result?.tallies, 'DA'),
      no: optionShare(result?.tallies, 'NU'),
      voted: countOf(result?.turnout, 'voted'),
      registered: countOf(result?.turnout, 'registered'),
      notes: countsNotesOf(result?.turnout),
      verified: verifiedOf(result?.tallies, result?.turnout),
    }
    const known = days.find((item) => item.occurrence === occurrence)
    if (known) known.questions.push(question)
    else days.push({ occurrence, day, questions: [question] })
  }
  return days
    .map((day) => ({ ...day, validity: validityOf(day.occurrence), questions: [...day.questions].sort((a, b) => REFERENDUM_QUESTIONS[a.key].question.localeCompare(REFERENDUM_QUESTIONS[b.key].question)) }))
    .sort((a, b) => b.day.localeCompare(a.day))
}

export type ReferendumCounty = {
  readonly code: string
  /** The API's share of „Da” in the county (0–1). */
  readonly yes: number | null
  /** The rate the API serves for the county (0–1); `null` where it serves none (never computed). */
  readonly rate: number | null
  readonly voted: number | null
  readonly registered: number | null
  /** What this county's counts take in, where it keeps them from making a rate. */
  readonly notes: readonly CountsNote[]
  readonly verified: boolean
}

/** One question's counties: whether any county has a served rate (a rate map) or none (a counts table). */
export function referendumCountiesOf(raw: ReferendumCountiesResponse): { readonly counties: readonly ReferendumCounty[]; readonly notes: readonly CountsNote[]; readonly rated: boolean } {
  const counties = raw.counties.items.flatMap((item): ReferendumCounty[] =>
    item.place.countyCode
      ? [
          {
            code: item.place.countyCode,
            yes: optionShare(item.tallies, 'DA'),
            rate: item.participation?.percent ? Number(item.participation.percent) / 100 : null,
            voted: countOf(item.turnout, 'voted'),
            registered: countOf(item.turnout, 'registered'),
            notes: countsNotesOf(item.turnout),
            verified: verifiedOf(item.tallies, item.turnout),
          },
        ]
      : [],
  )
  return { counties, notes: distinctNotes(raw.counties.items.map((item) => countsNotesOf(item.turnout))), rated: counties.some((county) => county.rate !== null) }
}
