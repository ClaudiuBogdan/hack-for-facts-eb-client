import { CLAIMS } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { findClaim } from '@/features/studies/components/use-study'
import { formatStudyCount, formatStudyPercent } from '@/features/studies/lib/study-format'
import type { StudyClaim } from '@/features/studies/registry/study-types'

/**
 * The 100 metropolitan territories of Annex 1 to Law 246/2022, drawn on the
 * UATs: the municipalities, then their first ring, then the second. Every
 * printed number is a ledger claim (`M01.*`, `GEO.units`); the per-UAT layers
 * are checked against them when they load. Only cumulative shares are printed:
 * the first ring alone has no register row.
 */

/** 0 the 100 municipalities, 1 with the first ring, 2 with the second. */
export type Step = 0 | 1 | 2

export const STEPS: readonly Step[] = [0, 1, 2]

/** Per UAT: 0–2 its layer, 3 outside the lists. */
export type Layer = 0 | 1 | 2 | 3

export const RINGS_CLAIMS = {
  cores: findClaim(CLAIMS, 'M01.residents.cores'),
  firstRing: findClaim(CLAIMS, 'M01.residents.first-ring'),
  firstRingUnits: findClaim(CLAIMS, 'M01.units.first-ring'),
  all: findClaim(CLAIMS, 'M01.residents'),
  allUnits: findClaim(CLAIMS, 'GEO.units'),
  outside: findClaim(CLAIMS, 'M01.residents.outside'),
  outsideUnits: findClaim(CLAIMS, 'M01.units.outside'),
}

function numerator(claim: StudyClaim): number {
  if (claim.numerator === undefined) throw new Error(`Claim ${claim.id} has no count`)
  return claim.numerator
}

const n = (value: number) => formatStudyCount(value, 'ro')
const pct = (claim: StudyClaim) => formatStudyPercent(claim.value, 'ro')

/** Romanian puts „de” between a number and its noun from 20 on, and after round hundreds. */
function counted(value: number, noun: string): string {
  return `${n(value)}${value % 100 === 0 || value % 100 >= 20 ? ' de' : ''} ${noun}`
}

/** Reads the generated layers (0, 1, 2, -) and checks their sums against the claims. */
export function layersFrom(codes: string, residents: readonly number[]): Uint8Array {
  if (codes.length !== residents.length) throw new Error(`The layers count ${codes.length} UATs, the residents ${residents.length}`)
  const layers = new Uint8Array(codes.length)
  const units = [0, 0, 0, 0]
  const people = [0, 0, 0, 0]
  for (let index = 0; index < codes.length; index += 1) {
    const code = codes[index]
    const layer = code === '0' ? 0 : code === '1' ? 1 : code === '2' ? 2 : code === '-' ? 3 : -1
    if (layer < 0) throw new Error(`Unknown layer ${code ?? ''} at ${index}`)
    layers[index] = layer
    units[layer] = (units[layer] ?? 0) + 1
    people[layer] = (people[layer] ?? 0) + (residents[index] ?? 0)
  }
  const [u0 = 0, u1 = 0, u2 = 0, u3 = 0] = units
  const [p0 = 0, p1 = 0, p2 = 0, p3 = 0] = people
  const { cores, firstRing, firstRingUnits, all, allUnits, outside, outsideUnits } = RINGS_CLAIMS
  const checks: readonly [string, number, number][] = [
    ['municipalities', u0, 100],
    ['their residents', p0, numerator(cores)],
    ['with the first ring', u0 + u1, firstRingUnits.value],
    ['their residents', p0 + p1, numerator(firstRing)],
    ['with the second ring', u0 + u1 + u2, allUnits.value],
    ['their residents', p0 + p1 + p2, numerator(all)],
    ['outside the lists', u3, outsideUnits.value],
    ['their residents', p3, numerator(outside)],
  ]
  for (const [what, found, claimed] of checks) {
    if (found !== claimed) throw new Error(`Rings map, ${what}: the data say ${found}, the claim ${claimed}`)
  }
  return layers
}

type Kind = 'comuna' | 'oras' | 'municipiu' | 'resedinta' | 'capitala'

const KINDS: Record<Kind, string> = {
  comuna: 'comună',
  oras: 'oraș',
  municipiu: 'municipiu',
  resedinta: 'municipiu, reședință de județ',
  capitala: 'capitala',
}

/** The study's words for this figure: Romanian, the reader's text. */
export const RINGS_WORDS = {
  title: () => `Cele 100 de municipii și coroanele lor cuprind ${pct(RINGS_CLAIMS.all)} dintre rezidenți.`,
  source:
    'Sursa: INS, Recensământul Populației și Locuințelor 2021, populația rezidentă; Legea nr. 246/2022, Anexa 1, forma consolidată la 24.12.2025; limitele UAT: ANCPI, prin geo-spatial.org. Lista Bucureștiului numește județul Ilfov, fără coroane: toate cele 40 de localități din Ilfov sunt în prima coroană. Listele descriu un teritoriu, nu apartenența la o asociație metropolitană și nici drumuri zilnice.',
  steps: {
    0: { short: 'Municipiile', title: 'Cele 100 de municipii', note: 'după care se numesc teritoriile metropolitane din lege' },
    1: { short: '+ Prima coroană', title: 'Și prima coroană', note: 'localitățile din jurul fiecărui municipiu; la București, tot județul Ilfov' },
    2: { short: '+ A doua coroană', title: 'Și a doua coroană', note: 'restul localităților de pe liste' },
  } satisfies Record<Step, { short: string; title: string; note: string }>,
  switchLabel: 'Până unde arătăm teritoriile',
  barLabel: 'Rezidenții României la recensământul din 2021',
  legend: {
    0: () => 'dintre rezidenți locuiesc în cele 100 de municipii',
    1: () => `cu prima coroană și județul Ilfov: ${counted(RINGS_CLAIMS.firstRingUnits.value, 'localități')}`,
    2: () => `cu a doua coroană: ${counted(RINGS_CLAIMS.allUnits.value, 'localități')}`,
    3: () => `în afara listelor: ${counted(RINGS_CLAIMS.outsideUnits.value, 'localități')}`,
  } satisfies Record<Layer, () => string>,
  shareOf: (layer: Layer) => pct([RINGS_CLAIMS.cores, RINGS_CLAIMS.firstRing, RINGS_CLAIMS.all, RINGS_CLAIMS.outside][layer] ?? RINGS_CLAIMS.all),
  overlap: 'O localitate trecută pe două liste e numărată o singură dată, în coroana cea mai apropiată.',
  hint: 'Atingeți o localitate sau treceți peste ea ca să vedeți teritoriul din care face parte.',
  kind: (code: string) => (code in KINDS ? KINDS[code as Kind] : ''),
  residentsOf: (residents: number) => counted(residents, 'rezidenți'),
  role: {
    core: 'municipiul care dă numele teritoriului',
    ring: (ring: 1 | 2, core: string) => `${ring === 1 ? 'prima' : 'a doua'} coroană · ${core}`,
    outside: 'pe nicio listă',
  },
  mapLabel: {
    0: 'Harta României pe unități administrative; cele 100 de municipii din Legea 246/2022 sunt colorate.',
    1: 'Aceeași hartă; se adaugă prima coroană a fiecărui municipiu și tot județul Ilfov.',
    2: 'Aceeași hartă; se adaugă a doua coroană. Restul localităților rămân gri.',
  } satisfies Record<Step, string>,
  table: {
    caption: 'Cele 100 de teritorii metropolitane, cumulat pe coroane (recensământul din 2021)',
    columns: ['Teritoriul', 'Localități', 'Rezidenți', 'Ponderea'],
  },
} as const

/** The rows of the figure's accessible table. */
export function ringsTableRows(): readonly (readonly string[])[] {
  const { cores, firstRing, firstRingUnits, all, allUnits, outside, outsideUnits } = RINGS_CLAIMS
  return [
    ['Cele 100 de municipii', '100', n(numerator(cores)), pct(cores)],
    ['Cu prima coroană și județul Ilfov', n(firstRingUnits.value), n(numerator(firstRing)), pct(firstRing)],
    ['Cu a doua coroană', n(allUnits.value), n(numerator(all)), pct(all)],
    ['În afara listelor', n(outsideUnits.value), n(numerator(outside)), pct(outside)],
  ]
}

// Within metropolitan boundaries, show the urban UATs first, then
// reveal the communes in their respective rings. Layer 3 stays blank.
export function metropolitanLayers(layers: Uint8Array, kinds: readonly string[]): Uint8Array {
  if (layers.length !== kinds.length) throw new Error('UAT geometry and metropolitan layers differ in length')
  return layers.map((layer, index) => layer === 3 || kinds[index] === 'comuna' ? layer : 0)
}
