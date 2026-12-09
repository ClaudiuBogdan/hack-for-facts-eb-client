import { UAT_COUNTIES, UAT_ROWS_SOURCE } from './pages.uats.data'

/**
 * Mock data for the maps pages prototype, shaped like the API's summaries (`AdvancedMapAnalyticsMapSummary`,
 * `AdvancedMapDatasetSummary`, rows keyed by SIRUTA). Every title and value here is invented; nothing comes from an
 * account. Deterministic, so the server and the browser render the same thing.
 */

/** The prototype's "now": every relative date is measured from it, never from the clock. */
export const NOW_ISO = '2026-12-08T18:00:00.000Z'
const NOW = Date.parse(NOW_ISO)

export type MapVisibility = 'private' | 'public'
export type SeriesVisibility = 'private' | 'unlisted' | 'public'

export interface MapItem {
  readonly id: string
  readonly title: string
  readonly state: MapVisibility
  readonly publicId: string | null
  readonly snapshotCount: number
  readonly updatedAt: string
  /** The series the map draws (ids of `SeriesItem`). */
  readonly seriesIds: readonly string[]
}

export interface SeriesItem {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly unit: string
  readonly visibility: SeriesVisibility
  readonly referenceCount: number
  readonly updatedAt: string
  /** Mine, or someone else's public series. */
  readonly mine: boolean
  /** SIRUTA → the value as typed (Romanian decimal comma allowed). */
  readonly values: Readonly<Record<string, string>>
  readonly notes: Readonly<Record<string, string>>
}

/** A new series kept only in this browser until its first save. */
export interface LocalDraft {
  readonly id: string
  readonly title: string
  readonly unit: string
  readonly description: string
  readonly updatedAt: string
  readonly values: Readonly<Record<string, string>>
  readonly notes: Readonly<Record<string, string>>
}

export const UAT_TYPES = ['Comună', 'Oraș', 'Municipiu', 'Reședință de județ', 'Sector'] as const

export interface Uat {
  readonly siruta: string
  readonly name: string
  readonly county: string
  readonly type: (typeof UAT_TYPES)[number]
}

const collator = new Intl.Collator('ro', { sensitivity: 'base', numeric: true })

/** All 3,186 UATs, by name in Romanian order (then county), as the new page already lists them (R13-I3). */
export const UATS: readonly Uat[] = UAT_ROWS_SOURCE.split('\n')
  .map((line) => {
    const [siruta = '', name = '', county = '0', type = '0'] = line.split('|')
    return { siruta, name, county: UAT_COUNTIES[Number(county)] ?? '', type: UAT_TYPES[Number(type)] ?? 'Comună' }
  })
  .sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.county, b.county))

export const COUNTIES: readonly string[] = [...UAT_COUNTIES].sort((a, b) => collator.compare(a, b))

export const compareRo = (a: string, b: string) => collator.compare(a, b)

/** A small deterministic hash, so a series' values are the same on every render and on the server. */
function hash(text: string, seed: number): number {
  let h = seed
  for (let index = 0; index < text.length; index += 1) h = Math.imul(h ^ text.charCodeAt(index), 2654435761) >>> 0
  return h
}

function seededValues(seed: number, share: number, scale: number, decimals: number): Record<string, string> {
  const values: Record<string, string> = {}
  for (const uat of UATS) {
    const h = hash(uat.siruta, seed)
    if (h % 1000 >= share * 1000) continue
    const value = ((h >>> 10) % 10_000) / 10_000
    values[uat.siruta] = (scale * (0.2 + value * value * 1.8)).toFixed(decimals).replace('.', ',')
  }
  return values
}

const isoDaysAgo = (days: number, hours = 0) => new Date(NOW - days * 86_400_000 - hours * 3_600_000).toISOString()

const CAPITAL_VALUES = seededValues(7, 0.098, 1400, 1)

export const SEED_SERIES: readonly SeriesItem[] = [
  {
    id: 'ser-capital',
    title: 'Cheltuieli de capital pe locuitor, 2025',
    description: 'Cheltuielile de capital ale bugetului local împărțite la populația din 2021.',
    unit: 'lei/locuitor',
    visibility: 'public',
    referenceCount: 2,
    updatedAt: isoDaysAgo(0, 3),
    mine: true,
    values: { ...CAPITAL_VALUES, '1017': '1204,6', '54975': '812,4' },
    notes: { '1017': 'Include investiția în centura ocolitoare.', '54975': 'Valoare corectată după rectificarea din octombrie.' },
  },
  {
    id: 'ser-scoli',
    title: 'Școli reabilitate prin PNRR',
    description: '',
    unit: 'școli',
    visibility: 'unlisted',
    referenceCount: 1,
    updatedAt: isoDaysAgo(2, 5),
    mine: true,
    values: seededValues(11, 0.06, 4, 0),
    notes: {},
  },
  {
    id: 'ser-iluminat',
    title: 'Contracte de iluminat public, valoare medie',
    description: 'Media contractelor atribuite în 2024–2025.',
    unit: 'lei',
    visibility: 'private',
    referenceCount: 0,
    updatedAt: isoDaysAgo(9),
    mine: true,
    values: seededValues(19, 0.03, 240_000, 0),
    notes: {},
  },
  {
    id: 'ser-gol',
    title: 'Proiect: autobuze electrice',
    description: '',
    unit: '',
    visibility: 'private',
    referenceCount: 0,
    updatedAt: isoDaysAgo(41),
    mine: true,
    values: {},
    notes: {},
  },
]

const PUBLIC_TITLES = [
  ['Rata de colectare a impozitului pe clădiri', '%'],
  ['Locuri în creșe la 1.000 de copii', 'locuri'],
  ['Kilometri de drum comunal asfaltat', 'km'],
  ['Primării cu buget participativ', 'da/nu'],
  ['Investiții în apă și canalizare, 2020–2025', 'lei/locuitor'],
  ['Distanța până la cel mai apropiat spital', 'km'],
  ['Ponderea veniturilor proprii în buget', '%'],
  ['Posturi ocupate în primărie la 1.000 de locuitori', 'posturi'],
  ['Granturi PNRR atrase pe locuitor', 'lei/locuitor'],
  ['Proiecte cu finanțare europeană în derulare', 'proiecte'],
  ['Arierate la sfârșitul anului', 'lei'],
  ['Cheltuieli cu salariile pe locuitor', 'lei/locuitor'],
] as const

export const SEED_PUBLIC_SERIES: readonly SeriesItem[] = PUBLIC_TITLES.map(([title, unit], index) => ({
  id: `pub-${index + 1}`,
  title,
  description: '',
  unit,
  visibility: 'public',
  referenceCount: (index * 7) % 5,
  updatedAt: isoDaysAgo(3 + index * 6),
  mine: false,
  values: seededValues(100 + index, 0.05 + (index % 4) * 0.2, 100, 1),
  notes: {},
}))

export const SEED_MAPS: readonly MapItem[] = [
  { id: 'map-capital', title: 'Investiții locale 2025', state: 'public', publicId: 'Hx7Qm2Lp', snapshotCount: 4, updatedAt: isoDaysAgo(0, 2), seriesIds: ['ser-capital'] },
  { id: 'map-scoli', title: 'Școli reabilitate, pe județe', state: 'private', publicId: null, snapshotCount: 2, updatedAt: isoDaysAgo(2, 4), seriesIds: ['ser-scoli', 'ser-capital'] },
  { id: 'map-gol', title: 'Hartă fără titlu', state: 'private', publicId: null, snapshotCount: 0, updatedAt: isoDaysAgo(3, 1), seriesIds: [] },
  { id: 'map-iluminat', title: 'Iluminat public: cine plătește cât', state: 'private', publicId: null, snapshotCount: 1, updatedAt: isoDaysAgo(9, 2), seriesIds: [] },
  {
    id: 'map-lung',
    title: 'Comparație între zonele metropolitane: cheltuieli de capital, populație și proiecte europene',
    state: 'private',
    publicId: null,
    snapshotCount: 7,
    updatedAt: isoDaysAgo(48),
    seriesIds: [],
  },
]

export const SEED_DRAFTS: readonly LocalDraft[] = [
  {
    id: 'draft-k4p9',
    title: 'Biblioteci comunale deschise',
    unit: 'biblioteci',
    description: '',
    updatedAt: isoDaysAgo(0, 1),
    values: seededValues(23, 0.004, 2, 0),
    notes: {},
  },
]

/** Many rows: the lists at their busiest (the server's first page is 20; the rest comes with "Încarcă mai multe"). */
export function manyMaps(): MapItem[] {
  const words = ['Buget', 'Investiții', 'Școli', 'Drumuri', 'Apă', 'Spitale', 'Transport', 'Granturi', 'Datorii', 'Iluminat']
  return Array.from({ length: 48 }, (_, index) => ({
    id: `map-many-${index}`,
    title: `${words[index % words.length]} — ${['nord-est', 'sud', 'vest', 'centru', 'București-Ilfov'][index % 5]} ${2019 + (index % 7)}`,
    state: index % 4 === 0 ? 'public' : 'private',
    publicId: index % 4 === 0 ? `pub${index}` : null,
    snapshotCount: index % 4 === 0 ? 1 + ((index * 3) % 9) : (index * 3) % 9,
    updatedAt: isoDaysAgo(index * 2, index),
    seriesIds: [],
  }))
}

export function manySeries(): SeriesItem[] {
  return Array.from({ length: 36 }, (_, index) => ({
    ...SEED_SERIES[index % SEED_SERIES.length]!,
    id: `ser-many-${index}`,
    title: `${SEED_SERIES[index % SEED_SERIES.length]!.title} (${2015 + (index % 11)})`,
    referenceCount: 0,
    updatedAt: isoDaysAgo(index * 3, index),
  }))
}

// ————— Formatting (the active locale in the real pages; Romanian here) —————

const numberFormat = new Intl.NumberFormat('ro', { maximumFractionDigits: 2 })
export const formatCount = (count: number) => numberFormat.format(count)

const dayFormat = new Intl.DateTimeFormat('ro', { day: 'numeric', month: 'short', timeZone: 'Europe/Bucharest' })
const dayYearFormat = new Intl.DateTimeFormat('ro', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Bucharest' })
const timeFormat = new Intl.DateTimeFormat('ro', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest' })
const fullFormat = new Intl.DateTimeFormat('ro', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Bucharest' })

/** "acum 5 min", "azi, 14:20", "ieri, 09:12", "5 dec.", "15 sept. 2025": short, no seconds (R13-M7). */
export function formatWhen(iso: string): string {
  const time = Date.parse(iso)
  const minutes = Math.round((NOW - time) / 60_000)
  if (minutes < 1) return 'acum'
  if (minutes < 60) return `acum ${minutes} min`
  const days = Math.floor((NOW - time) / 86_400_000)
  if (days === 0) return `azi, ${timeFormat.format(time)}`
  if (days === 1) return `ieri, ${timeFormat.format(time)}`
  if (new Date(time).getUTCFullYear() === new Date(NOW).getUTCFullYear()) return dayFormat.format(time)
  return dayYearFormat.format(time)
}

/** For the tooltip and `<time title>`. */
export const formatFull = (iso: string) => fullFormat.format(Date.parse(iso))

export function plural(count: number, one: string, few: string, many: string): string {
  if (count === 1) return `1 ${one}`
  const rest = count % 100
  const word = count === 0 || (rest >= 1 && rest <= 19) ? few : many
  return `${formatCount(count)} ${word}`
}

/** A value as the server takes it: a number with a dot. "12,5" and "12.5" are both fine; "1.234,5" too. */
export function parseValue(typed: string): number | null {
  const text = typed.trim().replace(/\s/g, '')
  if (text === '') return null
  const normalised = /,\d+$/.test(text) ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '')
  return /^-?\d+(\.\d+)?$/.test(normalised) ? Number(normalised) : Number.NaN
}

export const isBadValue = (typed: string) => Number.isNaN(parseValue(typed) ?? 0)
