import { REFERENDUM_QUESTIONS } from './referendum-questions'
import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { DEFAULT_MAYORALTY_PAIR, ELECTIONS_LOCAL_POWER_BALLOTS, ELECTIONS_MAP_BALLOTS, type ElectionsMapBallotKey, type ElectionsAnalyticsSearch } from '@/schemas/elections-search'

/**
 * The elections the Putere map switches between (`ELECTIONS_MAP_BALLOTS`, the one list): every election the API
 * serves by county (owner, 29 and 30 November 2026). The Chamber 2012, 2020 and 2024 are the only Chambers with county
 * contests; the European elections serve county scopes from 2007; the county councils are a contest per county
 * (2004–2024); the presidential rounds serve county scopes only in 2000 (second round) and from 2014.
 */
export type MapBallot = ElectionsMapBallotKey
/** The Chamber's elections: read from the 42 county contests. */
export type ChamberBallot = 'c2012' | 'c2020' | 'c2024'
/** The county councils' elections: read from the 41 county contests and București's General Council. */
export type CountyCouncilBallot = Extract<MapBallot, `cj${string}`>
/** The presidential rounds: a read of their own (`PresidentMap`), by candidate rather than by party line. */
export type PresidentBallot = Extract<MapBallot, `p${string}`>
/** The elections drawn by party line. */
export type ReferendumBallot = Extract<MapBallot, `r${string}`>
export const isReferendumBallot = (ballot: MapBallot): ballot is ReferendumBallot => ballot.startsWith('r')
export type PartyBallot = Exclude<MapBallot, PresidentBallot | ReferendumBallot>
export const DEFAULT_MAP_BALLOT: MapBallot = 'c2024'

export const isChamberBallot = (ballot: MapBallot): ballot is ChamberBallot => ballot === 'c2012' || ballot === 'c2020' || ballot === 'c2024'
export const isCountyCouncilBallot = (ballot: MapBallot): ballot is CountyCouncilBallot => ballot.startsWith('cj')
export const isPresidentBallot = (ballot: MapBallot): ballot is PresidentBallot => ballot.startsWith('p')

/** The kinds of election, in the picker's order: the Chamber, European, county councils, local councils, president. */
export type MapKind = 'c' | 's' | 'eu' | 'cj' | 'lc' | 'm' | 'p' | 'r'
export const MAP_KINDS: readonly MapKind[] = ['c', 's', 'eu', 'cj', 'lc', 'm', 'p', 'r']

/** Every validated key begins with its kind, followed by its four-digit year. */
export const mapKindOf = (ballot: MapBallot): MapKind => ballot.slice(0, ballot.search(/\d/u)) as MapKind

/** A kind's elections, newest first (the list's own order). */
export const ballotsOfKind = (kind: MapKind): readonly MapBallot[] => ELECTIONS_MAP_BALLOTS.filter((ballot) => mapKindOf(ballot) === kind)

export function mapKindLabel(kind: MapKind): string {
  return {
    c: t({ message: 'Camera', context: 'Chamber of Deputies, election kind' }),
    s: t`Senat`, eu: t`Europarlamentare`, cj: t`Consilii județene`, lc: t`Consilii locale`,
    m: t`Primari`, p: t`Președinte`, r: t`Referendumuri`,
  }[kind]
}

/** Each election's ballot day. */
export const MAP_BALLOT_OCCURRENCE: Readonly<Record<Exclude<MapBallot, ReferendumBallot>, string>> = {
  c2012: 'ro:parliamentary:2012:2012-12-09',
  c2020: 'ro:parliamentary:2020:2020-12-06',
  c2024: 'ro:parliamentary:2024:2024-12-01',
  eu2007: 'ro:european:2007:2007-11-25',
  eu2009: 'ro:european:2009:2009-06-07',
  eu2014: 'ro:european:2014:2014-05-25',
  eu2019: 'ro:european:2019:2019-05-26',
  eu2024: 'ro:european:2024:2024-06-09',
  cj2004: 'ro:local:2004:2004-06-06',
  cj2012: 'ro:local:2012:2012-06-10',
  cj2016: 'ro:local:2016:2016-06-05',
  cj2020: 'ro:local:2020:2020-09-27',
  cj2024: 'ro:local:2024:2024-06-09',
  lc2024: 'ro:local:2024:2024-06-09',
  p2000a: 'ro:presidential:2000:2000-11-26',
  s2020: 'ro:parliamentary:2020:2020-12-06',
  s2024: 'ro:parliamentary:2024:2024-12-01',
  m2004a: 'ro:local:2004:2004-06-06',
  m2004b: 'ro:local:2004:2004-06-20',
  lc2004: 'ro:local:2004:2004-06-06',
  lc2012: 'ro:local:2012:2012-06-10',
  lc2016: 'ro:local:2016:2016-06-05',
  lc2020: 'ro:local:2020:2020-09-27',
  m2012: 'ro:local:2012:2012-06-10',
  m2016: 'ro:local:2016:2016-06-05',
  m2020: 'ro:local:2020:2020-09-27',
  m2024: 'ro:local:2024:2024-06-09',
  p2000b: 'ro:presidential:2000:2000-12-10',
  p2014a: 'ro:presidential:2014:2014-11-02',
  p2014b: 'ro:presidential:2014:2014-11-16',
  p2019a: 'ro:presidential:2019:2019-11-10',
  p2019b: 'ro:presidential:2019:2019-11-24',
  p2024a: 'ro:presidential:2024:2024-11-24',
  p2025a: 'ro:presidential:2025:2025-05-04',
  p2025b: 'ro:presidential:2025:2025-05-18',
}

/** The annulled round (owner, 29 November 2026: shown, marked annulled). */
export const isAnnulledBallot = (ballot: MapBallot): boolean => ballot === 'p2024a'

export const ballotOccurrence = (ballot: MapBallot) => isReferendumBallot(ballot) ? REFERENDUM_QUESTIONS[ballot].occurrence : MAP_BALLOT_OCCURRENCE[ballot]
const yearOf = (ballot: MapBallot) => ballotOccurrence(ballot).slice(-10, -6)
const roundOf = (ballot: PresidentBallot) => (ballot.endsWith('a') ? '1' : '2')

export const mapBallotMessage = (ballot: MapBallot) => {
  const year = yearOf(ballot)
  if (isPresidentBallot(ballot)) {
    const round = roundOf(ballot)
    return isAnnulledBallot(ballot) ? msg`Președinte ${year}, turul ${round} (anulat)` : msg`Președinte ${year}, turul ${round}`
  }
  const kind = mapKindOf(ballot)
  if (isReferendumBallot(ballot)) {
    const { day, question } = REFERENDUM_QUESTIONS[ballot]
    return msg`Referendum · ${day} · întrebarea ${question.slice(1)}`
  }
  if (kind === 's') return msg`Senat ${year}`
  if (kind === 'm') {
    if (ballot === 'm2004a' || ballot === 'm2004b') return msg`Primari ${year}, turul ${ballot.endsWith('a') ? '1' : '2'}`
    return msg`Primari ${year}`
  }
  return kind === 'c' ? msg`Camera ${year}` : kind === 'cj' ? msg`Consilii județene ${year}` : kind === 'lc' ? msg`Consilii locale ${year}` : msg`Europarlamentare ${year}`
}

export const mapBallotLabel = (ballot: MapBallot): string => i18n._(mapBallotMessage(ballot))

/** An election's chip on the year row: its year, a presidential round's round, the annulled one marked. */
export const mapBallotChip = (ballot: MapBallot): string => {
  const year = yearOf(ballot)
  if (isReferendumBallot(ballot)) {
    const { day, question } = REFERENDUM_QUESTIONS[ballot]
    return t`${day} · întrebarea ${question.slice(1)}`
  }
  if (ballot === 'm2004a' || ballot === 'm2004b') return t`${year} · t${ballot.endsWith('a') ? '1' : '2'}`
  if (!isPresidentBallot(ballot)) return year
  const round = roundOf(ballot)
  return isAnnulledBallot(ballot) ? t`${year} · t${round} · tur anulat` : t`${year} · t${round}`
}

const OFFICES = { c: 'chamber', s: 'senate', m: 'mayor', lc: 'local_council', cj: 'county_council', eu: 'european_parliament', p: 'president' } as const

export function ballotOffice(ballot: MapBallot): string {
  const kind = mapKindOf(ballot)
  return kind === 'r' ? `referendum:${REFERENDUM_QUESTIONS[ballot as ReferendumBallot].question}` : OFFICES[kind]
}

// Older local returns have no county vote breakdown or party keys for a locality map (`ELECTIONS_LOCAL_POWER_BALLOTS`).
export function hasPowerBreakdown(ballot: MapBallot) {
  const kind = mapKindOf(ballot)
  return (kind !== 'lc' && kind !== 'm') || ELECTIONS_LOCAL_POWER_BALLOTS.includes(ballot)
}

export const hasLocalities = (ballot: MapBallot) => ballot !== 'c2012' && !isCountyCouncilBallot(ballot)

export function localityTurnoutBallot(scrutin?: MapBallot) {
  return scrutin && hasLocalities(scrutin) ? scrutin : 'p2025b'
}

export function hartaFocusBallot(search: Pick<ElectionsAnalyticsSearch, 'alegere' | 'dupa' | 'nivel' | 'scrutin' | 'an'>): MapBallot {
  if (search.dupa === 'prezenta' && search.nivel === 'localitati') return localityTurnoutBallot(search.scrutin)
  if (search.dupa === 'diferente') {
    if (search.an === '2004a' || search.an === '2004b') return `m${search.an}`
    return search.an === 2012 || search.an === 2020 ? `m${search.an}` : 'm2024'
  }
  return search.alegere ?? DEFAULT_MAP_BALLOT
}


export function hartaHeading(search: ElectionsAnalyticsSearch) {
  if (search.dupa === 'schimbare') return { comparison: true, message: msg`Cât a câștigat sau a pierdut un partid, la Cameră, 2020–2024` }
  if (search.dupa === 'prezenta' && search.nivel !== 'localitati') return { comparison: true, message: msg`Prezența la prezidențiale, turul 2 față de turul 1, 2025, pe județe` }
  if (search.dupa === 'primarii' || search.dupa === 'fluxuri') {
    const pair = (search.pereche ?? DEFAULT_MAYORALTY_PAIR).replace('-', ' → ')
    return { comparison: true, message: search.dupa === 'primarii' ? msg`Primării · ${pair}` : msg`Fluxuri · ${pair}` }
  }
  return { comparison: false, message: mapBallotMessage(hartaFocusBallot(search)) }
}
