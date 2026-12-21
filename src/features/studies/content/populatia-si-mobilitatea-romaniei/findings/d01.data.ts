import { CLAIMS } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { findClaim } from '@/features/studies/components/use-study'
import { formatStudyCount, formatStudyPercent } from '@/features/studies/lib/study-format'
import type { StudyClaim } from '@/features/studies/registry/study-types'

/**
 * Finding 1: the 3,181 units ranked by 2021 residents, in three groups that add
 * up to the whole. Every number is a ledger claim (`PS.*`, from
 * population-shares/rank-size.csv); the map takes its group sizes from the
 * claims' exact counts, never from their rounded shares.
 */

export type GroupKey = 'top' | 'middle' | 'small'

export interface PlaceGroup {
  readonly key: GroupKey
  readonly units: StudyClaim
  readonly residents: StudyClaim
}

function counted(claim: StudyClaim): number {
  if (claim.numerator === undefined) throw new Error(`Claim ${claim.id} has no count`)
  return claim.numerator
}

export function count(claim: StudyClaim): string {
  return formatStudyCount(counted(claim), 'ro')
}

export function percent(claim: StudyClaim): string {
  return formatStudyPercent(claim.value, 'ro')
}

export const PLACE_GROUPS: readonly PlaceGroup[] = [
  { key: 'top', units: findClaim(CLAIMS, 'PS.top.units'), residents: findClaim(CLAIMS, 'PS.top.residents') },
  { key: 'middle', units: findClaim(CLAIMS, 'PS.middle.units'), residents: findClaim(CLAIMS, 'PS.middle.residents') },
  { key: 'small', units: findClaim(CLAIMS, 'PS.small.units'), residents: findClaim(CLAIMS, 'PS.small.residents') },
]

/** The study's words for this figure: Romanian, the reader's text. */
export const D01_WORDS = {
  title: 'Patru din cinci localități au sub 5.000 de rezidenți. În ele locuiește o treime dintre oameni.',
  source: 'Sursa: INS, Recensământul Populației și Locuințelor 2021, populația rezidentă. Bucureștiul este numărat o singură dată.',
  group: {
    top: (units: string) => `Cele mai populate ${units}`,
    middle: (units: string) => `Alte ${units}, cu cel puțin 5.000 de rezidenți`,
    small: (units: string) => `${units} cu mai puțin de 5.000 de rezidenți`,
  },
  short: {
    top: (units: string) => `cele mai populate ${units}`,
    middle: (units: string) => `alte ${units}, cu cel puțin 5.000`,
    small: (units: string) => `${units}, sub 5.000 de rezidenți`,
  },
  table: {
    caption: 'Orașe, comune și populația lor, pe grupe de mărime',
    columns: ['Grupa', 'Unități', 'Ponderea în unități', 'Rezidenți', 'Ponderea în rezidenți'],
  },
  asPlaces: 'Numărăm localitățile',
  asPlacesNote: 'fiecare are același punct',
  asPeople: 'Numărăm oamenii',
  asPeopleNote: 'fiecare localitate are un cerc pe măsura rezidenților ei',
  pickHint: 'Alege o grupă ca s-o vezi singură pe hartă.',
  switchLabel: 'Ce numărăm',
  placesShort: 'Localitățile',
  peopleShort: 'Oamenii',
  mapLabelPlaces: 'Harta României cu toate cele 3.181 de orașe și comune, fiecare cu același punct.',
  mapLabelPeople: 'Harta României cu toate cele 3.181 de orașe și comune, fiecare cu un cerc pe măsura rezidenților ei.',
  // The tooltip, one letter per kind as in d01.morph.names.
  kinds: {
    c: 'comună',
    o: 'oraș',
    m: 'municipiu',
    r: 'municipiu, reședință de județ',
    b: 'capitala',
  },
  county: (name: string) => `județul ${name}`,
  residentsOf: (residents: number) => `${formatStudyCount(residents, 'ro')}${residents % 100 === 0 || residents % 100 >= 20 ? ' de' : ''} rezidenți`,
} as const

/** The rows of the figure's accessible table. */
export function d01TableRows(): readonly (readonly string[])[] {
  return PLACE_GROUPS.map((group) => [
    D01_WORDS.group[group.key](count(group.units)),
    count(group.units),
    percent(group.units),
    count(group.residents),
    percent(group.residents),
  ])
}
