// What the share card of an INS set says, from the page's own view of the address (`insShareView`): one figure that stands for the whole,
// or for the part the address names, its year and place, and what it was a year before. Null (the section's card) wherever that figure
// would need an explanation: the set is not in the list of titles, the page picked one part of many by itself, the unit is not a plain one.
import type { InsDatasetDetails, InsObservation } from '@/schemas/ins'
import type { InsShareView } from '@/features/statistics/lib/ins-share-view'
import type { InsShareViewSearch } from '@/features/statistics/lib/ins-share-address'
import type { ShareImageLocale } from '../types'
import type { InsSetCard } from '../templates/ins-dataset'
import { isPeriodStale } from '@/features/statistics/lib/period'
import { comparableFrom } from './ins-set-changes'
import { insSetTitle } from './ins-set-titles'
import { linked, MONTHS, SHORT_MONTHS } from './words'

const NB = '\u00a0'
type Unit = { readonly times: number; readonly ro: string; readonly en: string; readonly money?: true }
/** INS's units in plain words, `times` for one that counts in thousands or millions; '' where the title says what is counted. No other unit has a card. */
const UNITS: Readonly<Record<string, Unit>> = {
  'numar persoane': { times: 1, ro: 'persoane', en: 'people' }, 'mii persoane': { times: 1e3, ro: 'persoane', en: 'people' },
  numar: { times: 1, ro: '', en: '' }, procente: { times: 1, ro: '%', en: '%' }, locuri: { times: 1, ro: 'locuri', en: 'places' }, 'mii locuri': { times: 1e3, ro: 'locuri', en: 'places' },
  lei: { times: 1, ro: 'lei', en: 'lei', money: true }, 'lei ron': { times: 1, ro: 'lei', en: 'lei', money: true }, 'lei / persoana': { times: 1, ro: 'lei', en: 'lei', money: true },
  'mii lei': { times: 1e3, ro: 'lei', en: 'lei', money: true }, 'mii lei ron': { times: 1e3, ro: 'lei', en: 'lei', money: true }, 'milioane lei': { times: 1e6, ro: 'lei', en: 'lei', money: true },
  'milioane lei ron': { times: 1e6, ro: 'lei', en: 'lei', money: true }, 'miliarde lei': { times: 1e9, ro: 'lei', en: 'lei', money: true },
  'mii euro': { times: 1e3, ro: 'euro', en: 'euros' }, 'milioane euro': { times: 1e6, ro: 'euro', en: 'euros' }, 'mii dolari (usd)': { times: 1e3, ro: 'dolari', en: 'US dollars' }, 'milioane dolari (usd)': { times: 1e6, ro: 'dolari', en: 'US dollars' },
  hectare: { times: 1, ro: 'hectare', en: 'hectares' }, 'mii hectare': { times: 1e3, ro: 'hectare', en: 'hectares' }, tone: { times: 1, ro: 'tone', en: 'tonnes' }, 'mii tone': { times: 1e3, ro: 'tone', en: 'tonnes' },
  kilograme: { times: 1, ro: 'kilograme', en: 'kilograms' }, kilometri: { times: 1, ro: 'kilometri', en: 'kilometres' }, 'metri patrati': { times: 1, ro: 'metri pătrați', en: 'square metres' },
  'metri patrati arie desfasurata': { times: 1, ro: 'metri pătrați', en: 'square metres' }, 'metri cubi pe zi': { times: 1, ro: 'metri cubi pe zi', en: 'cubic metres a day' }, ani: { times: 1, ro: 'ani', en: 'years' },
  'decedati la 1000 locuitori': { times: 1, ro: 'la 1.000 de locuitori', en: 'per 1,000 people' },
  'nascuti vii la 1000 locuitori': { times: 1, ro: 'la 1.000 de locuitori', en: 'per 1,000 people' }, 'spor natural la 1000 locuitori': { times: 1, ro: 'la 1.000 de locuitori', en: 'per 1,000 people' },
  'decedati sub 1 an la 1000 nascuti vii': { times: 1, ro: 'la 1.000 de născuți vii', en: 'per 1,000 live births' }, 'mii metri cubi': { times: 1e3, ro: 'metri cubi', en: 'cubic metres' },
}
const folded = (text: string | null | undefined) => (text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/gu, ' ').trim()
/** The member of an axis that is all of it. */
const isWhole = (name: string | null | undefined) => /^total(?: economie| persoane|,? ?din care:?)?$/u.test(folded(name))

const TEXT = {
  ro: { country: 'România', county: (name: string) => (name === 'București' ? name : `Județul ${name}`), in: 'în', against: 'față de', same: 'la fel ca', near: 'aproape cât', sample: 'estimare dintr-o anchetă statistică', current: 'în prețurile fiecărui an', last: { year: 'cel mai nou an publicat în acest set', quarter: 'cel mai nou trimestru publicat în acest set', month: 'cea mai nouă lună publicată în acest set' }, million: ['milion', 'milioane', 'mil.'], billion: ['miliard', 'miliarde', 'mld.'], quarter: (n: string) => `trimestrul ${['I', 'II', 'III', 'IV'][Number(n) - 1]}`, shortQuarter: (n: string) => `trim. ${['I', 'II', 'III', 'IV'][Number(n) - 1]}` },
  en: { country: 'Romania', county: (name: string) => (name === 'București' ? 'Bucharest' : `${name} County`), in: 'in', against: 'compared with', same: 'the same as', near: 'nearly the same as', sample: 'an estimate from a sample survey', current: 'in the prices of each year', last: { year: 'the latest year published in this set', quarter: 'the latest quarter published in this set', month: 'the latest month published in this set' }, million: ['million', 'million', 'm'], billion: ['billion', 'billion', 'bn'], quarter: (n: string) => `quarter ${n} of`, shortQuarter: (n: string) => `Q${n}` },
} as const

const periodOf = (iso: string) => /^(\d{4})(?:-(?:Q([1-4])|(\d{2})))?$/u.exec(iso)
/** „2025", „iulie 2026", „trimestrul II 2026"; `short` for a column: „iul. 2026", „trim. II 2026". */
function periodWords(iso: string, locale: ShareImageLocale, short = false): string {
  const [, year, quarter, month] = periodOf(iso) ?? [iso, iso]
  if (quarter) return `${short ? TEXT[locale].shortQuarter(quarter) : TEXT[locale].quarter(quarter)} ${year}`
  return month ? `${(short ? SHORT_MONTHS : MONTHS)[locale][Number(month) - 1]} ${year}` : year!
}
const yearBefore = (iso: string) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4)}`

/**
 * How the figures of a card are written, all by the largest of the two it says: in full below ten million, with as many decimals as INS
 * gives; above it, and where INS itself counts in thousands or millions, with three digits and a word.
 */
function writer(locale: ShareImageLocale, { times }: Unit, largest: number) {
  const short = Math.abs(largest * times) >= (times === 1 ? 1e7 : 1e6)
  const number = (value: number, options: Intl.NumberFormatOptions = {}) => new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { useGrouping: true, ...options }).format(value).replace(/^-/u, '−')
  return (raw: number, digits = 3): { readonly figure: string; readonly size: 'million' | 'billion' | null } => {
    const value = Number((raw * times).toPrecision(12))
    if (!short || Math.abs(value) < 1e6) return { figure: number(value, { maximumFractionDigits: times === 1 ? 6 : 0 }), size: null }
    const rounded = Number(value.toPrecision(digits))
    const size = Math.abs(rounded) >= 1e9 ? 'billion' : 'million'
    return { figure: number(rounded / (size === 'billion' ? 1e9 : 1e6), { maximumFractionDigits: digits }), size }
  }
}
/** The axes the address itself pins, by their code. */
const pinnedBy = (search: InsShareViewSearch) => new Set((Array.isArray(search.clasificari) ? search.clasificari : []).map((pin) => String(pin).split(':')[0]))

export function insSetCard({ view, dataset, sample, search, locale }: {
  readonly view: InsShareView
  readonly dataset: InsDatasetDetails
  /** The row of the newest figure: its unit, its place and the part of the set it is of. */
  readonly sample: InsObservation | null
  readonly search: InsShareViewSearch
  readonly locale: ShareImageLocale
}): InsSetCard | null {
  const text = TEXT[locale]
  const { state } = view
  const named = insSetTitle(dataset.code, dataset.name_ro, locale)
  const unit = UNITS[folded(sample?.unit?.name_ro)]
  if (!named || !unit || !sample || state.kind !== 'series' || state.latest.value === null || state.latest.status) return null

  // One figure for the whole, or for the part the address names: never one the page had to pick.
  const pinned = pinnedBy(search)
  const members = (dataset.dimensions ?? []).flatMap((axis) => {
    if (axis.type !== 'CLASSIFICATION') return []
    const member = sample.classifications?.find(({ type_code }) => type_code === `D${axis.index}`)
    return isWhole(member?.name_ro) || axis.option_count === 1 ? [] : [{ named: pinned.has(`D${axis.index}`), name: ((locale === 'en' ? member?.name_en : null) ?? member?.name_ro ?? '').trim() }]
  })
  const units = dataset.dimensions?.find(({ type }) => type === 'UNIT_OF_MEASURE')
  if (members.some(({ named, name }) => !named || !name) || ((units?.option_count ?? 1) > 1 && search.unitate === undefined)) return null

  const last = state.latest.period
  const lastYear = Number(last.slice(0, 4))
  const comparable = comparableFrom([dataset.methodology_ro, dataset.observations_ro, dataset.definition_ro], lastYear)
  // Before July 2005 an amount is in old lei, ten thousand to one.
  const from = Math.max(comparable ?? lastYear, unit.money ? (last.length === 4 ? 2005 : 2006) : 0)
  if (unit.money && lastYear < 2005) return null
  const known = state.points.filter(({ period, value }) => value !== null && Number(period.slice(0, 4)) >= from) as readonly { readonly period: string; readonly value: number }[]

  const write = writer(locale, unit, state.latest.value)
  // The same quarter or month a year before; of a set that is not published every year, the time before.
  const before = known.find(({ period }) => period === yearBefore(last)) ?? (last.length === 4 ? known.filter(({ period }) => period < last).pop() : undefined)
  const alike = (digits: number) => before !== undefined && write(before.value, digits).figure === write(state.latest.value!, digits).figure
  // A fourth digit where three would hide the change; where that hides it too, the two are nearly the same.
  const digits = alike(3) && !alike(4) ? 4 : 3
  // „Decedați", „Judecători": such a title says who is counted; „Populația", „Personalul" does not.
  const counted = unit.ro === 'persoane' && !COUNTS_PEOPLE.test(named.title) && !COUNTS_PEOPLE.test(insSetTitle(dataset.code, dataset.name_ro, 'ro')!.title) ? '' : unit[locale]
  const words = (value: number) => {
    const { figure, size } = write(value, digits)
    const count = size && text[size][figure === '1' ? 0 : 1]
    if (locale === 'en') return { figure, unit: [count, counted].filter(Boolean).join(' ') }
    return { figure, unit: count ? `${linked(figure, count)}${counted ? ` de ${counted}` : ''}` : linked(figure, counted) }
  }
  const brief = (value: number) => {
    const { figure, size } = write(value, digits)
    return `${figure}${unit[locale] === '%' ? '%' : ''}${size ? `${NB}${text[size][2]}` : ''}`
  }

  const place = sample.dimensions && (sample.dimensions as { readonly geography?: { readonly resolvedTerritory?: { readonly level?: string } | null } }).geography?.resolvedTerritory?.level
  const where = view.place === 'România' || view.place === 'Romania' ? text.country : place === 'NUTS3' ? text.county(view.place) : view.place
  const [figure, says] = [words(state.latest.value), `${text.in} ${periodWords(last, locale)}`]
  const cadence = last.length === 4 ? 'year' : last.includes('Q') ? 'quarter' : 'month'
  const read = new Date(dataset.last_sync_at ?? NaN)
  // An old quarter or month by the page's own measure; a year from the third after it.
  const isLast = search.pana === undefined && (cadence === 'year' ? read.getUTCFullYear() - lastYear >= 3 : isPeriodStale({ latestPeriod: last, referenceDate: read }))
  const shown = known.slice(-SHOWN[cadence])
  // Columns compare: one alone compares nothing, and zeros have no height.
  const columns = shown.length > 1 && shown.some(({ value }) => value !== 0) ? shown : []
  return {
    source: `INS, ${dataset.code}`,
    who: [where, ...members.map(({ name }) => name!)].join(' · '),
    title: named.title,
    figure: unit[locale] === '%' ? `${figure.figure}%` : figure.figure,
    unit: unit[locale] === '%' ? '' : figure.unit,
    when: says,
    against: before ? `${before.value === state.latest.value ? text.same : alike(digits) ? text.near : `${text.against} ${brief(before.value)}`} ${text.in} ${periodWords(before.period, locale)}` : null,
    notes: [...(named.note && lastYear >= named.since ? [named.note] : []), ...(isSample(dataset) ? [text.sample] : []), ...(isLast ? [text.last[cadence]] : []), ...(unit.money && before ? [text.current] : [])],
    columns: spread(columns.map(({ period, value }) => ({ period, value }))).map(({ period, value }) => ({ label: periodWords(period, locale, true), value })),
    first: columns[0] ? brief(columns[0].value) : null,
  }
}
const COUNTS_PEOPLE = /^(?:Popula|Personalul|Sporul|Numărul mediu de membri)/u
/** How many periods are drawn: with quarters and months whole years, so that a season is never read as a trend. */
const SHOWN = { year: 36, quarter: 21, month: 37 } as const

/** A survey asks a part of the people and estimates the whole. */
const isSample = ({ data_sources_ro }: InsDatasetDetails) => /ancheta|\bamigo\b|bugetelor de familie/u.test(folded(data_sources_ro))

/** Every period from the first to the last, an empty place where INS has none. */
function spread(points: readonly { readonly period: string; readonly value: number }[]): readonly { readonly period: string; readonly value: number | null }[] {
  const [first] = points
  if (!first) return []
  const next = (period: string) => {
    const [, year, quarter, month] = periodOf(period)!
    if (quarter) return quarter === '4' ? `${Number(year) + 1}-Q1` : `${year}-Q${Number(quarter) + 1}`
    if (month) return month === '12' ? `${Number(year) + 1}-01` : `${year}-${String(Number(month) + 1).padStart(2, '0')}`
    return String(Number(year) + 1)
  }
  const values = new Map(points.map(({ period, value }) => [period, value]))
  const all: { period: string; value: number | null }[] = []
  for (let period = first.period; period <= points[points.length - 1]!.period && all.length < 60; period = next(period)) all.push({ period, value: values.get(period) ?? null })
  return all
}
