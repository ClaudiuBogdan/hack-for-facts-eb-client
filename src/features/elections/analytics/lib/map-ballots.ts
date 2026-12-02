import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { ELECTIONS_MAP_BALLOTS, type ElectionsMapBallotKey } from '@/schemas/elections-search'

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
export type PartyBallot = Exclude<MapBallot, PresidentBallot>
export const DEFAULT_MAP_BALLOT: MapBallot = 'c2024'

export const isChamberBallot = (ballot: MapBallot): ballot is ChamberBallot => ballot === 'c2012' || ballot === 'c2020' || ballot === 'c2024'
export const isCountyCouncilBallot = (ballot: MapBallot): ballot is CountyCouncilBallot => ballot.startsWith('cj')
export const isPresidentBallot = (ballot: MapBallot): ballot is PresidentBallot => ballot.startsWith('p')

/** The kinds of election, in the picker's order: the Chamber, European, county councils, local councils, president. */
export type MapKind = 'c' | 'eu' | 'cj' | 'lc' | 'p'
export const MAP_KINDS: readonly MapKind[] = ['c', 'eu', 'cj', 'lc', 'p']

export const mapKindOf = (ballot: MapBallot): MapKind => (ballot.startsWith('eu') ? 'eu' : ballot.startsWith('cj') ? 'cj' : ballot.startsWith('lc') ? 'lc' : ballot.startsWith('p') ? 'p' : 'c')

/** A kind's elections, newest first (the list's own order). */
export const ballotsOfKind = (kind: MapKind): readonly MapBallot[] => ELECTIONS_MAP_BALLOTS.filter((ballot) => mapKindOf(ballot) === kind)

export const mapKindLabel = (kind: MapKind): string =>
  // Its own context: the bare „Camera” elsewhere (parliament) keeps the Romanian word in English.
  kind === 'c' ? t({ message: 'Camera', context: 'Chamber of Deputies, election kind' }) : kind === 'eu' ? t`Europarlamentare` : kind === 'cj' ? t`Consilii județene` : kind === 'lc' ? t`Consilii locale` : t`Președinte`

/** Each election's ballot day. */
export const MAP_BALLOT_OCCURRENCE: Readonly<Record<MapBallot, string>> = {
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

const yearOf = (ballot: MapBallot) => MAP_BALLOT_OCCURRENCE[ballot].slice(-10, -6)
const roundOf = (ballot: PresidentBallot) => (ballot.endsWith('a') ? '1' : '2')

export const mapBallotMessage = (ballot: MapBallot) => {
  const year = yearOf(ballot)
  if (isPresidentBallot(ballot)) {
    const round = roundOf(ballot)
    return isAnnulledBallot(ballot) ? msg`Președinte ${year}, turul ${round} (anulat)` : msg`Președinte ${year}, turul ${round}`
  }
  const kind = mapKindOf(ballot)
  return kind === 'c' ? msg`Camera ${year}` : kind === 'cj' ? msg`Consilii județene ${year}` : kind === 'lc' ? msg`Consilii locale ${year}` : msg`Europarlamentare ${year}`
}

export const mapBallotLabel = (ballot: MapBallot): string => i18n._(mapBallotMessage(ballot))

/** An election's chip on the year row: its year, a presidential round's round, the annulled one marked. */
export const mapBallotChip = (ballot: MapBallot): string => {
  const year = yearOf(ballot)
  if (!isPresidentBallot(ballot)) return year
  const round = roundOf(ballot)
  return isAnnulledBallot(ballot) ? t`${year} · t${round} · tur anulat` : t`${year} · t${round}`
}
