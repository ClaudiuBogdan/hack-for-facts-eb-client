import { useMediaQuery } from '@/hooks/use-media-query'
import type { ElectionsAnalyticsSearch } from '@/schemas/elections-search'
import { useLocalityTable } from './use-elections-analytics'
import { ballotOffice, DEFAULT_MAP_BALLOT, hasLocalities, localityTurnoutBallot, ballotOccurrence, isReferendumBallot } from '../lib/map-ballots'
import { candidateOf, mapLinesOf, publicActorKey, type MapCounties, type PresidentMap } from '../lib/party-map'
import { CURSE_YEAR_OCCURRENCE } from '../lib/races'
import type { LocalityMeasure } from '../lib/locality-map'

export type MapChoice = Partial<Pick<ElectionsAnalyticsSearch, 'pereche' | 'dupa' | 'intindere' | 'raspuns' | 'nivel' | 'scrutin' | 'an' | 'judet'>> &
  Pick<ElectionsAnalyticsSearch, 'alegere' | 'partid' | 'candidat'>

export function localitySection(choice: MapChoice, section: string) {
  return choice.nivel === 'localitati' && (choice.dupa ?? 'putere') === section
}

export function useHartaLocalities(choice: MapChoice, county: string | undefined, enabled: boolean, map?: MapCounties, president?: PresidentMap) {
  const wide = useMediaQuery('(min-width: 640px)')
  const needsCounty = enabled && choice.nivel === 'localitati' && !county && choice.intindere !== 'tara' && !wide
  const ballot = choice.alegere ?? DEFAULT_MAP_BALLOT
  const lines = map ? mapLinesOf(map) : []
  const line = choice.partid && lines.includes(choice.partid) ? choice.partid : lines[0]
  const candidate = president?.candidates[candidateOf(president, choice.candidat).index]?.competitor
  const key = candidate && publicActorKey(candidate.actorKey)
  const referendum = isReferendumBallot(ballot)
  const actors = key ? [key] : line ? map?.actors?.[line] ?? [] : []
  const keyless = hasLocalities(ballot) && Boolean(line) && actors.length === 0
  const powerMeasure: LocalityMeasure = referendum ? { kind: 'option', answer: choice.raspuns ?? 'da' } : { kind: 'power', actors, candidate }
  const drill = enabled && choice.nivel === undefined && Boolean(county)
  const showPower = enabled && hasLocalities(ballot) && (localitySection(choice, 'putere') || (drill && ballot === 'c2024'))
  const day = localityTurnoutBallot(choice.scrutin)
  const turnout = useLocalityTable(enabled && !needsCounty && localitySection(choice, 'prezenta') ? { office: ballotOffice(day), occurrence: ballotOccurrence(day), county, actorKeys: [] } : undefined)
  const year = choice.an ?? 2024
  const showGap = enabled && (localitySection(choice, 'diferente') || drill)
  const gap = useLocalityTable(showGap && !needsCounty ? { occurrence: CURSE_YEAR_OCCURRENCE[year], office: 'mayor', county, actorKeys: [] } : undefined)
  const power = useLocalityTable(showPower && !needsCounty && (candidate || actors.length || referendum) ? { occurrence: ballotOccurrence(ballot), office: ballotOffice(ballot), county, actorKeys: actors } : undefined)
  return { keyless, needsCounty, power, turnout, gap, showGap, showPower, powerMeasure, day, year }
}
/** Section reads together with the page's already loaded public issue dictionary. */
export type HartaLocalities = ReturnType<typeof useHartaLocalities> & { readonly issueDescriptions: ReadonlyMap<string, string> }
