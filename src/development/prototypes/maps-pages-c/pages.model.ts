/**
 * Mock data for direction C, shaped like the API's map and data-series summaries (`AdvancedMapAnalyticsMapSummary`,
 * `AdvancedMapDatasetSummary`) and the UAT directory (3,186 rows from `public/assets/geojson/uat.json`, compacted into
 * `uats.fixture.json`). Everything is derived from fixed dates and the SIRUTA code, so the server and the browser draw
 * the same page.
 */

export type MapVisibility = 'private' | 'public'
export type SeriesVisibility = 'private' | 'unlisted' | 'public'

export interface MapSummary {
  readonly id: string
  readonly title: string
  readonly state: MapVisibility
  readonly publicId: string | null
  readonly snapshotCount: number
  readonly updatedAt: string
}

export interface SeriesSummary {
  readonly id: string
  readonly publicId: string | null
  readonly title: string
  readonly unit: string
  readonly description: string
  readonly visibility: SeriesVisibility
  readonly rowCount: number
  readonly referenceCount: number
  readonly createdAt: string
  readonly updatedAt: string
  /** Someone else's series, listed because it is public. */
  readonly shared?: boolean
}

/** A new series kept in this browser only (today's `draftId`), or a copy not yet saved. */
export interface LocalDraft {
  readonly id: string
  readonly title: string
  readonly unit: string
  readonly rowCount: number
  readonly updatedAt: string
  /** The saved series it was copied from, when it is a copy. */
  readonly copyOf?: string
}

export type NoteKind = 'text' | 'link' | 'markdown'
export interface RowNote {
  readonly kind: NoteKind
  readonly text: string
  readonly label?: string
}

export interface SeriesContent {
  readonly title: string
  readonly unit: string
  readonly description: string
  readonly markdown: string
  readonly visibility: SeriesVisibility
  readonly values: Readonly<Record<string, string>>
  readonly notes: Readonly<Record<string, RowNote>>
}

export interface Uat {
  readonly siruta: string
  readonly name: string
  readonly level: string
  readonly county: string
  readonly cui: string
}

/** The prototype's clock: every "azi" and "acum 2 ore" is measured from here. */
export const NOW = '2026-12-08T16:00:00Z'
const NOW_MS = Date.parse(NOW)
const TIME_ZONE = 'Europe/Bucharest'

export const TOTAL_UATS = 3186

// ---------------------------------------------------------------------------------------------------------------------
// Formatting

const dayKey = new Intl.DateTimeFormat('ro-RO', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const timeFormat = new Intl.DateTimeFormat('ro-RO', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' })
const shortDate = new Intl.DateTimeFormat('ro-RO', { timeZone: TIME_ZONE, day: 'numeric', month: 'short' })
const longDate = new Intl.DateTimeFormat('ro-RO', { timeZone: TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric' })
const fullDate = new Intl.DateTimeFormat('ro-RO', { timeZone: TIME_ZONE, dateStyle: 'long', timeStyle: 'short' })
const integer = new Intl.NumberFormat('ro-RO')

/** „azi, 14:32”, „ieri, 09:10”, „5 dec.”, „14 oct. 2025”: no seconds, the year only when it is not this one (R13-M7). */
export function formatWhen(iso: string): string {
  const at = Date.parse(iso)
  const today = dayKey.format(NOW_MS)
  const yesterday = dayKey.format(NOW_MS - 86_400_000)
  const day = dayKey.format(at)
  if (day === today) return `azi, ${timeFormat.format(at)}`
  if (day === yesterday) return `ieri, ${timeFormat.format(at)}`
  if (new Date(at).getUTCFullYear() === new Date(NOW_MS).getUTCFullYear()) return shortDate.format(at)
  return longDate.format(at)
}

/** The tooltip under a relative date: the full date and time. */
export function formatFull(iso: string): string {
  return fullDate.format(Date.parse(iso))
}

/** „acum 2 ore”, „ieri”: for local drafts, where the age is what matters. */
export function formatAge(iso: string): string {
  const minutes = Math.round((NOW_MS - Date.parse(iso)) / 60_000)
  if (minutes < 1) return 'acum'
  if (minutes < 60) return minutes === 1 ? 'acum un minut' : `acum ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return hours === 1 ? 'acum o oră' : `acum ${hours} ore`
  return formatWhen(iso)
}

export function formatCount(value: number): string {
  return integer.format(value)
}

/** Romanian plural with „de” from 20 on: „1 valoare”, „3 valori”, „214 de valori”. */
export function plural(count: number, one: string, few: string, many = `de ${few}`): string {
  if (count === 1) return `1 ${one}`
  const rest = count % 100
  return `${formatCount(count)} ${count === 0 || (rest >= 1 && rest <= 19) ? few : many}`
}

// ---------------------------------------------------------------------------------------------------------------------
// Values

/** A value as typed: „12,5”, „12.5”, „1.234,5”, „-3”. Returns null when it is not a number. */
export function parseValue(raw: string): number | null {
  const text = raw.trim().replace(/\s/g, '')
  if (text === '') return null
  let normal = text
  if (text.includes(',') && text.includes('.')) normal = text.replace(/\./g, '').replace(',', '.')
  else if (text.includes(',')) normal = text.replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(normal)) return null
  const value = Number(normal)
  return Number.isFinite(value) ? value : null
}

const valueFormat = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 6, useGrouping: false })

/** The way a valid value is shown once the field is left: Romanian decimals, no grouping (it stays editable). */
export function tidyValue(raw: string): string {
  const value = parseValue(raw)
  return value === null ? raw.trim() : valueFormat.format(value)
}

export function isInvalidValue(raw: string | undefined): boolean {
  return raw !== undefined && raw.trim() !== '' && parseValue(raw) === null
}

// ---------------------------------------------------------------------------------------------------------------------
// Deterministic helpers

export function hash(text: string): number {
  let value = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 0x01000193)
  }
  return value >>> 0
}

const LEVELS: Readonly<Record<string, string>> = {
  Comuna: 'Comună',
  'Municipiu resedinta de judet': 'Municipiu reședință',
  'Municipiu, altul decat resedinta de judet': 'Municipiu',
  Oras: 'Oraș',
  'Sectoarele municipiului Bucuresti': 'Sector',
}

const collator = new Intl.Collator('ro', { sensitivity: 'base' })

/** The directory as the API gives it, sorted by name (then county) as the new page does today (R13-I3). */
export function toDirectory(rows: ReadonlyArray<readonly [string, string, string, string, string]>): readonly Uat[] {
  return rows
    .map(([siruta, name, level, county, cui]) => ({ siruta, name, level: LEVELS[level] ?? level, county, cui }))
    .sort((first, second) => collator.compare(first.name, second.name) || collator.compare(first.county, second.county))
}

export function compareNames(first: string, second: string): number {
  return collator.compare(first, second)
}

export function foldText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

// ---------------------------------------------------------------------------------------------------------------------
// Fixtures

const at = (day: string, time: string) => `2026-${day}T${time}:00Z`

export const MAPS: readonly MapSummary[] = [
  { id: 'm-metro', title: 'Cheltuieli pe locuitor în zonele metropolitane', state: 'public', publicId: 'Xk3pQm81Ra', snapshotCount: 7, updatedAt: at('12-08', '12:10') },
  { id: 'm-somaj', title: 'Rata șomajului pe județe, 2025', state: 'private', publicId: null, snapshotCount: 3, updatedAt: at('12-07', '08:40') },
  { id: 'm-turism', title: 'Turism: înnoptări în 2024 față de 2019', state: 'public', publicId: 'Tr8vNa2Lw5', snapshotCount: 12, updatedAt: at('12-02', '17:05') },
  { id: 'm-pnrr', title: 'Investiții PNRR pe UAT', state: 'private', publicId: null, snapshotCount: 2, updatedAt: at('11-28', '10:22') },
  { id: 'm-gol', title: 'Hartă fără titlu', state: 'private', publicId: null, snapshotCount: 0, updatedAt: at('11-27', '15:51') },
  { id: 'm-biblio', title: 'Biblioteci publice și cititori', state: 'private', publicId: null, snapshotCount: 1, updatedAt: at('10-14', '09:03') },
]

export const MY_SERIES: readonly SeriesSummary[] = [
  {
    id: 's-asistenta',
    publicId: null,
    title: 'Cheltuieli cu asistența socială pe locuitor, 2024',
    unit: 'lei/locuitor',
    description: 'Plăți din capitolul 68, împărțite la populația din 1 ianuarie 2024.',
    visibility: 'private',
    rowCount: 214,
    referenceCount: 2,
    createdAt: at('11-03', '10:00'),
    updatedAt: at('12-08', '09:05'),
  },
  {
    id: 's-biblioteci',
    publicId: 'Bb4nRt9Ka2',
    title: 'Biblioteci publice active',
    unit: 'biblioteci',
    description: 'Biblioteci publice deschise în 2025, după raportările județene.',
    visibility: 'public',
    rowCount: 1240,
    referenceCount: 1,
    createdAt: at('09-12', '12:00'),
    updatedAt: at('11-30', '19:44'),
  },
  {
    id: 's-vot',
    publicId: 'Pv2Ls7Qe4n',
    title: 'Secții de vot noi, 2026',
    unit: 'secții',
    description: '',
    visibility: 'unlisted',
    rowCount: 37,
    referenceCount: 0,
    createdAt: at('11-20', '08:00'),
    updatedAt: at('11-20', '08:31'),
  },
]

const SHARED_TITLES: ReadonlyArray<readonly [string, string, number]> = [
  ['Populația rezidentă la 1 ianuarie 2025', 'persoane', 3186],
  ['Venituri proprii pe locuitor, 2024', 'lei/locuitor', 3180],
  ['Școli cu autorizație ISU', 'școli', 2410],
  ['Distanța până la cel mai apropiat spital', 'km', 3186],
  ['Locuințe noi autorizate, 2025', 'locuințe', 1876],
  ['Rețea de canalizare: lungime', 'km', 2244],
  ['Gradul de colectare separată a deșeurilor', '%', 912],
  ['Medici de familie la 1.000 de locuitori', 'medici', 2970],
  ['Fonduri PNRR contractate', 'mil. lei', 1688],
  ['Primari aleși în 2024: vârsta', 'ani', 3186],
  ['Suprafața împădurită', '%', 3010],
  ['Firme noi înregistrate, 2025', 'firme', 2833],
]

export const SHARED_SERIES: readonly SeriesSummary[] = SHARED_TITLES.map(([title, unit, rowCount], index) => ({
  id: `p-${index + 1}`,
  publicId: `Pub${(hash(title) % 90_000) + 10_000}`,
  title,
  unit,
  description: '',
  visibility: 'public',
  rowCount,
  referenceCount: (hash(title) % 9) + 1,
  createdAt: at('10-01', '10:00'),
  updatedAt: `2026-${String(11 - (index % 3)).padStart(2, '0')}-${String(28 - index).padStart(2, '0')}T10:00:00Z`,
  shared: true,
}))

export const DRAFTS: readonly LocalDraft[] = [
  { id: 'd-somaj', title: 'Șomaj înregistrat, octombrie 2026', unit: '%', rowCount: 37, updatedAt: at('12-08', '14:02') },
  { id: 'd-copie', title: 'Biblioteci publice active (copie)', unit: 'biblioteci', rowCount: 1240, updatedAt: at('12-07', '18:20'), copyOf: 's-biblioteci' },
]

// The "many" state: enough rows for the search, the sort and „Arată încă 20” (the API's pages are 20 long, R13-I14).
const MANY_TOPICS = ['Cheltuieli', 'Venituri', 'Investiții', 'Populație', 'Șomaj', 'Școli', 'Turism', 'Sănătate', 'Transport', 'Deșeuri', 'Locuințe', 'Energie']
const MANY_SCOPES = ['pe județe', 'pe UAT', 'în zonele metropolitane', 'în mediul rural', 'pe regiuni']

export function manyMaps(): readonly MapSummary[] {
  return Array.from({ length: 48 }, (_, index) => {
    const topic = MANY_TOPICS[index % MANY_TOPICS.length]
    const scope = MANY_SCOPES[index % MANY_SCOPES.length]
    const h = hash(`map-${index}`)
    return {
      id: `mm-${index}`,
      title: `${topic} ${scope}, ${2019 + (index % 7)}`,
      state: h % 3 === 0 ? 'public' : 'private',
      publicId: h % 3 === 0 ? `Mm${h % 100_000}` : null,
      snapshotCount: h % 15,
      updatedAt: new Date(NOW_MS - (index * 37 + (h % 30)) * 3_600_000).toISOString(),
    }
  })
}

export function manySeries(): readonly SeriesSummary[] {
  return Array.from({ length: 60 }, (_, index) => {
    const topic = MANY_TOPICS[(index + 5) % MANY_TOPICS.length]
    const scope = MANY_SCOPES[(index + 2) % MANY_SCOPES.length]
    const h = hash(`series-${index}`)
    const visibility: SeriesVisibility = h % 4 === 0 ? 'public' : h % 4 === 1 ? 'unlisted' : 'private'
    return {
      id: `ms-${index}`,
      publicId: visibility === 'private' ? null : `Ms${h % 100_000}`,
      title: `${topic} ${scope}, ${2018 + (index % 8)}`,
      unit: index % 2 === 0 ? 'lei/locuitor' : '%',
      description: '',
      visibility,
      rowCount: (h % TOTAL_UATS) + 1,
      referenceCount: h % 5,
      createdAt: at('06-01', '10:00'),
      updatedAt: new Date(NOW_MS - (index * 29 + (h % 20)) * 3_600_000).toISOString(),
    }
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// A series' values

const SAMPLE_NOTES: readonly RowNote[] = [
  { kind: 'text', text: 'Valoare estimată: raportul anual lipsește.' },
  { kind: 'link', text: 'https://example.org/raport-2024', label: 'Raportul primăriei' },
  { kind: 'markdown', text: 'Include **două** centre de zi deschise în 2024.' },
]

/** The saved values of a series (or of a draft): `rowCount` UATs picked by hash, values in a range per unit. */
export function initialContent({
  id,
  title,
  unit,
  description,
  visibility,
  rowCount,
  directory,
}: {
  readonly id: string
  readonly title: string
  readonly unit: string
  readonly description: string
  readonly visibility: SeriesVisibility
  readonly rowCount: number
  readonly directory: readonly Uat[]
}): SeriesContent {
  const picked = [...directory].sort((first, second) => hash(`${id}:${first.siruta}`) - hash(`${id}:${second.siruta}`)).slice(0, rowCount)
  const values: Record<string, string> = {}
  const notes: Record<string, RowNote> = {}
  const scale = unit === '%' ? 40 : unit === 'lei/locuitor' ? 2400 : unit === 'km' ? 60 : 30
  picked.forEach((uat, index) => {
    const h = hash(`${id}#${uat.siruta}`)
    const value = unit === '%' || unit === 'lei/locuitor' || unit === 'km' ? Math.round((h % (scale * 100)) + 100) / 100 : (h % scale) + 1
    values[uat.siruta] = valueFormat.format(value)
    if (index % 23 === 0) notes[uat.siruta] = SAMPLE_NOTES[index % SAMPLE_NOTES.length]
  })
  return { title, unit, description, markdown: '', visibility, values, notes }
}

export const EMPTY_CONTENT: SeriesContent = {
  title: '',
  unit: '',
  description: '',
  markdown: '',
  visibility: 'private',
  values: {},
  notes: {},
}

export const VISIBILITY_NAMES: Readonly<Record<SeriesVisibility, string>> = {
  private: 'Privată',
  unlisted: 'Nelistată',
  public: 'Publică',
}

export const VISIBILITY_MEANING: Readonly<Record<SeriesVisibility, string>> = {
  private: 'Doar tu o vezi.',
  unlisted: 'O vede oricine are linkul; nu apare în liste.',
  public: 'Apare în seriile publice; oricine o poate folosi.',
}
