import { t } from '@lingui/core/macro'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { COUNTY_TILES } from '../lib/county-tiles'
import { PLACE_KINDS, placeKindLabel } from '../lib/races'
import {
  COUNTY_DAYS,
  RATE_BIN,
  countsNoteText,
  dayDate,
  dayLabel,
  familyLabel,
  specOf,
  rateBins,
  rateSpan,
  ratedOf,
  NOTE_COUNT,
  servedRangesByKind,
  type CountsNote,
  type CountyCounts,
  type CountyDay,
  type CountyPlaces,
  type CountyTurnout,
  type PlaceTurnout,
  type RatedPlace,
  type TurnoutDay,
  type TurnoutDayKey,
} from '../lib/turnout'
import type { TurnoutFamily } from '../lib/turnout-days'
import { Absent } from './analytics-charts'

/**
 * The Prezență view's charts. A rate is drawn only where the API serves it; elsewhere the counts the source gives,
 * each with a numbered note on what it takes in. Abroad is votes and a share, never a rate.
 */

/** The notes' numbers beside a count: the place of each note in the section's own list. */
function NoteMarks({ notes, all }: { readonly notes: readonly CountsNote[]; readonly all: readonly CountsNote[] }) {
  if (notes.length === 0) return null
  return <sup className="ml-0.5 text-[10px] text-muted-foreground">{notes.map((note) => all.indexOf(note) + 1).join(',')}</sup>
}

/** A section's notes, numbered as the marks beside its counts. */
function CountsNotes({ notes }: { readonly notes: readonly CountsNote[] }) {
  if (notes.length === 0) return null
  return (
    <ol className="mt-4 max-w-3xl space-y-1 text-xs leading-relaxed text-muted-foreground">
      {notes.map((note, index) => (
        <li key={note}>
          <sup className="mr-1">{index + 1}</sup>
          {countsNoteText(note)}
        </li>
      ))}
    </ol>
  )
}

/** The distinct notes of many rows, in the order the notes are listed. */
const distinctNotes = (lists: readonly (readonly CountsNote[])[]): readonly CountsNote[] => {
  const found = new Set(lists.flat())
  return (['protocol-lists', 'domestic-roll', 'supplementary', 'postal'] as const).filter((note) => found.has(note))
}

const HATCH = 'bg-[repeating-linear-gradient(135deg,hsl(var(--muted-foreground)/0.45)_0_2px,transparent_2px_6px)]'

function useDayDate() {
  const { locale } = useAnalyticsFormat()
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  return (key: TurnoutDayKey) => date.format(new Date(`${dayDate(key)}T00:00:00Z`))
}

/** Millions with two decimals: „9,45 mil.". */
function useMillions() {
  const { locale } = useAnalyticsFormat()
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return (value: number) => t`${number.format(value / 1_000_000)} mil.`
}

/** How a day's rate reads: served, or not in the data. */
function useRateText() {
  const format = useAnalyticsFormat()
  return (day: TurnoutDay) => (day.rate === null ? t`rata nu e în date` : format.pct(day.rate))
}

/** The kinds of election the day rows are grouped by, in the order they are listed. */
const FAMILIES: readonly TurnoutFamily[] = ['presidential', 'european', 'parliamentary', 'local']

/**
 * One row per ballot day, grouped by kind of election and in date order within each: a bar as long as the number who
 * voted (a count, on one scale for every day), the served rate beside it, and under it who is on the lists, numbered
 * to what the source says the counts take in.
 */
export function DayBars({ days, annulled }: { readonly days: readonly TurnoutDay[]; readonly annulled: ReadonlySet<TurnoutDayKey> }) {
  const millions = useMillions()
  const rateText = useRateText()
  const dateOf = useDayDate()
  const notes = distinctNotes(days.map((day) => day.notes))
  const widest = Math.max(1, ...days.map((day) => day.voted ?? 0))
  // Each note beside the count it qualifies; the image's name carries the same numbers as the list under it.
  const notesOn = (day: TurnoutDay, count: 'registered' | 'voted') => day.notes.filter((note) => NOTE_COUNT[note] === count)
  const numbers = (day: TurnoutDay, count: 'registered' | 'voted') => {
    const on = notesOn(day, count)
    return on.length ? ` [${on.map((note) => notes.indexOf(note) + 1).join(',')}]` : ''
  }
  const votedText = (day: TurnoutDay) => (day.voted === null ? t`nu e în date` : millions(day.voted))
  const listed = (day: TurnoutDay) => (day.registered === null ? t`înscriși pe liste: nu e în date` : t`înscriși pe liste: ${millions(day.registered)}`)
  const describe = (group: readonly TurnoutDay[]) =>
    group
      .map((day) => `${dayLabel(day.key)}, ${dateOf(day.key)}: ${votedText(day)}${numbers(day, 'voted')}, ${rateText(day)}, ${listed(day)}${numbers(day, 'registered')}${annulled.has(day.key) ? `, ${t`tur anulat`}` : ''}`)
      .join('; ')
  const groups = FAMILIES.map((family) => ({ family, days: days.filter((day) => specOf(day.key).family === family) })).filter((group) => group.days.length > 0)
  return (
    <div className="space-y-10">
    {groups.map(({ family, days: group }) => (
    <section key={family} aria-label={familyLabel(family)}>
    <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{familyLabel(family)}</h3>
    <ol className="max-w-4xl space-y-3" role="img" aria-label={`${t`Câți au votat`}, ${familyLabel(family)}: ${describe(group)}`}>
      {group.map((day) => (
        <li key={day.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 sm:grid-cols-[19rem_minmax(0,1fr)_9rem] sm:items-center">
          <p className="min-w-0 text-sm sm:col-start-1 sm:row-start-1">
            <span className="font-medium text-foreground">{dayLabel(day.key)}</span>
            <span className="ml-2 whitespace-nowrap text-xs text-muted-foreground">{dateOf(day.key)}</span>
            {annulled.has(day.key) ? <span className="ml-2 whitespace-nowrap text-xs text-amber-800 dark:text-amber-300">{t`tur anulat`}</span> : null}
          </p>
          <p className={cn('text-right text-xs tabular-nums sm:col-start-3 sm:row-start-1', day.rate === null ? 'text-muted-foreground' : 'text-foreground')}>{rateText(day)}</p>
          <div className="col-span-2 flex items-center gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <span className="h-5 min-w-0 flex-1 bg-muted/60">
              <span
                data-day={day.key}
                className={cn('block h-full', annulled.has(day.key) ? cn(HATCH, 'border border-muted-foreground/60') : 'bg-primary/80')}
                style={{ width: `${(100 * (day.voted ?? 0)) / widest}%` }}
              />
            </span>
            <span className={cn('w-24 shrink-0 whitespace-nowrap text-right text-sm tabular-nums', day.voted === null ? 'text-muted-foreground' : 'font-semibold text-foreground')}>
              {votedText(day)}
              <NoteMarks notes={notesOn(day, 'voted')} all={notes} />
            </span>
          </div>
          <p className="col-span-2 text-xs tabular-nums text-muted-foreground sm:col-span-1 sm:col-start-2 sm:row-start-2">
            {listed(day)}
            <NoteMarks notes={notesOn(day, 'registered')} all={notes} />
          </p>
        </li>
      ))}
    </ol>
    </section>
    ))}
    <CountsNotes notes={notes} />
    </div>
  )
}

/** The rate steps the county tiles are coloured by, 5 points each; the same steps on every day. */
const STEPS: readonly { readonly from: number; readonly className: string }[] = [
  { from: 0, className: 'bg-sky-100 text-foreground' },
  { from: 0.45, className: 'bg-sky-200 text-foreground' },
  { from: 0.5, className: 'bg-sky-300 text-foreground' },
  { from: 0.55, className: 'bg-sky-500 text-white' },
  { from: 0.6, className: 'bg-sky-700 text-white' },
  { from: 0.65, className: 'bg-sky-900 text-white' },
]
const stepOf = (rate: number) => [...STEPS].reverse().find((step) => rate >= step.from) ?? STEPS[0]

/** A county day without a served rate: every county's two counts, by name, numbered to the day's notes. */
function CountyCountsTable({ day, counts }: { readonly day: CountyDay; readonly counts: readonly CountyCounts[] }) {
  const format = useAnalyticsFormat()
  const rows = counts.map((county) => ({ ...county, name: countyNameRo(county.code) ?? county.code })).sort((a, b) => a.name.localeCompare(b.name, 'ro'))
  const count = (value: number | null) => (value === null ? t`nu e în date` : format.n(value))
  return (
    <div className="max-h-[28rem] max-w-xl overflow-auto border-y">
      <table className="w-full text-sm">
        <caption className="sr-only">{t`${dayLabel(day)}: cei care au votat și înscrișii pe liste, pe județe`}</caption>
        <thead className="sticky top-0 bg-background text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="py-2 pr-3 text-left font-medium">{t`Județ`}</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">{t`Au votat`}</th>
            <th scope="col" className="py-2 text-right font-medium">{t`Înscriși pe liste`}</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((county) => (
            <tr key={county.code} className="border-t">
              <th scope="row" className="py-1.5 pr-3 text-left font-normal text-foreground">{county.name}</th>
              <td className="py-1.5 pr-3 text-right text-foreground">{count(county.voted)}</td>
              <td className="py-1.5 text-right text-foreground">{count(county.registered)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * One small map per day with served county rates: each county in its rate's step, a county without one dashed. A day
 * without any county rate gets no map: its counties' counts as a table instead.
 */
export function CountyTurnoutMaps({
  counties,
  annulled,
  chosen,
  onChoose,
}: {
  readonly counties: CountyTurnout
  readonly annulled: ReadonlySet<TurnoutDayKey>
  readonly chosen: string | undefined
  readonly onChoose: (code: string) => void
}) {
  const format = useAnalyticsFormat()
  const served = COUNTY_DAYS.filter((key) => counties.days[key] !== undefined)
  const dayOf = (key: CountyDay) => counties.days[key] ?? { rates: [], counts: [], notes: [] }
  const mapped = served.filter((key) => dayOf(key).rates.length > 0)
  const tabled = served.filter((key) => dayOf(key).rates.length === 0 && dayOf(key).counts.length > 0)
  const caption = (key: CountyDay) => (
    <figcaption className="mb-2 text-sm font-medium text-foreground">
      {dayLabel(key)}
      {annulled.has(key) ? <span className="ml-1.5 text-xs font-normal text-amber-800 dark:text-amber-300">{t`tur anulat`}</span> : null}
    </figcaption>
  )
  return (
    <div className="space-y-10">
      {mapped.length ? (
    <div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-5">
        {mapped.map((key) => {
          const rates = new Map(dayOf(key).rates.map((county) => [county.code, county.rate]))
          // A county with counts but no served rate keeps its counts: in its tile's name and in a line under the map.
          const unrated = dayOf(key).counts.filter((county) => !rates.has(county.code))
          const countsOf = new Map(unrated.map((county) => [county.code, county]))
          const count = (value: number | null) => (value === null ? t`nu e în date` : format.n(value))
          const countsText = (county: CountyCounts) => t`fără rată; au votat ${count(county.voted)}, înscriși pe liste ${count(county.registered)}`
          return (
            <figure key={key} className="min-w-0">
              {caption(key)}
              <ul className="grid grid-cols-7 gap-0.5" aria-label={dayLabel(key)}>
                {Object.entries(COUNTY_TILES).map(([code, [column, row]]) => {
                  const rate = rates.get(code)
                  const name = countyNameRo(code) ?? code
                  const counts = countsOf.get(code)
                  // The served precision (two decimals): 44,96 % never reads as the 45 % its step leaves out.
                  const label = rate !== undefined ? `${name}: ${format.pct(rate, 2)}` : counts ? `${name}: ${countsText(counts)}` : t`${name}: nu e încă în date`
                  return (
                    <li key={code} style={{ gridColumn: column + 1, gridRow: row + 1 }}>
                      <button
                        type="button"
                        title={label}
                        aria-label={label}
                        aria-pressed={chosen === code}
                        onClick={() => onChoose(code)}
                        className={cn(
                          'grid aspect-square w-full place-items-center rounded-[1px] font-mono text-[8px] font-medium',
                          rate === undefined ? 'border border-dashed text-muted-foreground' : stepOf(rate)?.className,
                          chosen === code && 'ring-2 ring-foreground ring-offset-1 ring-offset-background',
                        )}
                      >
                        {code}
                      </button>
                    </li>
                  )
                })}
              </ul>
              {unrated.length ? (
                <ul className="mt-2 space-y-0.5 text-[11px] leading-snug text-muted-foreground">
                  {unrated.map((county) => (
                    <li key={county.code}>{`${countyNameRo(county.code) ?? county.code}: ${countsText(county)}`}</li>
                  ))}
                </ul>
              ) : null}
            </figure>
          )
        })}
      </div>
      <ul className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label={t`Pașii prezenței`}>
        {STEPS.map((step, index) => {
          const next = STEPS[index + 1]
          return (
            <li key={step.from} className="inline-flex items-center gap-1.5">
              <span className={cn('size-3 rounded-[2px]', step.className)} aria-hidden="true" />
              {index === 0 ? t`sub ${format.pct(next?.from ?? 0, 0)}` : next ? t`de la ${format.pct(step.from, 0)}, sub ${format.pct(next.from, 0)}` : t`de la ${format.pct(step.from, 0)}`}
            </li>
          )
        })}
      </ul>
    </div>
      ) : null}
      {tabled.map((key) => (
        <figure key={key} className="min-w-0">
          {caption(key)}
          <p className="mb-3 text-xs text-muted-foreground">
            {t`Fără rate pe județe în date: cei care au votat și înscrișii pe liste.`}
            <NoteMarks notes={dayOf(key).notes} all={dayOf(key).notes} />
          </p>
          <CountyCountsTable day={key} counts={dayOf(key).counts} />
          <CountsNotes notes={dayOf(key).notes} />
        </figure>
      ))}
    </div>
  )
}

/** Votes cast abroad, each day: the count and its share of all votes; never a rate. The annulled round marked. */
export function AbroadBars({ days, annulled }: { readonly days: readonly TurnoutDay[]; readonly annulled: ReadonlySet<TurnoutDayKey> }) {
  const format = useAnalyticsFormat()
  const millions = useMillions()
  const rows = days.filter((day) => day.abroad !== null && day.abroadShare !== null)
  if (rows.length === 0) return <Absent label={t`Votul din străinătate`} />
  const widest = Math.max(...rows.map((day) => day.abroadShare ?? 0), 1e-9)
  return (
    <ol className="max-w-3xl space-y-3">
      {rows.map((day) => (
        <li key={day.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm sm:grid-cols-[16rem_minmax(0,1fr)_auto] sm:items-center">
          <span className="min-w-0 text-foreground">
            {dayLabel(day.key)}
            {annulled.has(day.key) ? <span className="ml-2 whitespace-nowrap text-xs text-amber-800 dark:text-amber-300">{t`tur anulat`}</span> : null}
          </span>
          <span className="col-span-2 row-start-2 h-4 bg-muted sm:col-span-1 sm:row-start-auto" aria-hidden="true">
            <span className={cn('block h-full', annulled.has(day.key) ? cn(HATCH, 'border border-muted-foreground/60') : 'bg-primary/80')} style={{ width: `${(100 * (day.abroadShare ?? 0)) / widest}%` }} />
          </span>
          <span className="text-right tabular-nums text-foreground">
            {format.pct(day.abroadShare ?? 0)}
            <span className="ml-2 text-muted-foreground">{t`${millions(day.abroad ?? 0)} voturi`}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

/** A histogram of the localities' rates, in 5-point steps over the span both years share. */
function RateHistogram({ label, places, span, tallest }: { readonly label: string; readonly places: readonly RatedPlace[]; readonly span: readonly [number, number]; readonly tallest: number }) {
  const format = useAnalyticsFormat()
  const bins = rateBins(places, span[0], span[1])
  const describe = bins.map((bin) => `${format.pct(bin.from, 0)}–${format.pct(bin.from + RATE_BIN, 0)}: ${format.n(bin.count)}`).join(', ')
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex items-baseline justify-between text-sm">
        <span className="font-medium text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">{t`${format.n(places.length)} localități`}</span>
      </figcaption>
      <div className="flex h-40 items-end gap-[3px] border-b" role="img" aria-label={`${label}: ${describe}`}>
        {bins.map((bin) => (
          <div key={bin.from} className="flex h-full min-w-0 flex-1 items-end" title={`${format.pct(bin.from, 0)}–${format.pct(bin.from + RATE_BIN, 0)}: ${format.n(bin.count)}`}>
            <span className="block w-full bg-primary/80" style={{ height: `${(100 * bin.count) / tallest}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
        <span>{format.pct(span[0], 0)}</span>
        <span>{format.pct(span[1], 0)}</span>
      </div>
    </figure>
  )
}

/** The served rates of a county's localities, 2020 beside 2024, on the same steps; the five lowest and highest in 2024. */
function PlaceRates({ c2020, c2024 }: { readonly c2020: readonly RatedPlace[]; readonly c2024: readonly RatedPlace[] }) {
  const format = useAnalyticsFormat()
  const span = rateSpan(c2020, c2024)
  const tallest = Math.max(1, ...[c2020, c2024].flatMap((places) => rateBins(places, span[0], span[1]).map((bin) => bin.count)))
  const sorted = [...c2024].sort((a, b) => a.rate - b.rate)
  const before = new Map(c2020.map((place) => [place.siruta, place.rate]))
  const list = (places: readonly RatedPlace[], title: string) => (
    <div className="min-w-0">
      <p className="mb-2 text-sm font-medium text-foreground">{title}</p>
      <ol className="space-y-1 text-sm">
        {places.map((place) => {
          const was = before.get(place.siruta)
          return (
            <li key={place.siruta} className="flex items-baseline justify-between gap-3">
              <span className="truncate text-foreground">{place.name}</span>
              <span className="shrink-0 tabular-nums">
                {format.pct(place.rate)}
                <span className="ml-2 text-xs text-muted-foreground">{was === undefined ? t`2020: nu e în date` : t`2020: ${format.pct(was)}`}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        {c2020.length ? <RateHistogram label={t`Camera 2020`} places={c2020} span={span} tallest={tallest} /> : <Absent label={t`Camera 2020`} />}
        {c2024.length ? <RateHistogram label={t`Camera 2024`} places={c2024} span={span} tallest={tallest} /> : <Absent label={t`Camera 2024`} />}
      </div>
      {sorted.length >= 10 ? (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          {list(sorted.slice(0, 5), t`Cea mai mică prezență, 2024`)}
          {list([...sorted].reverse().slice(0, 5), t`Cea mai mare prezență, 2024`)}
        </div>
      ) : null}
    </div>
  )
}

/** Every locality either year names, by name: who voted and who is on the lists, 2024 beside 2020. */
function PlaceCounts({ c2020, c2024 }: { readonly c2020: readonly PlaceTurnout[]; readonly c2024: readonly PlaceTurnout[] }) {
  const format = useAnalyticsFormat()
  const rows = new Map<string, { name: string; c2020?: PlaceTurnout; c2024?: PlaceTurnout }>()
  for (const place of c2020) rows.set(place.siruta, { name: place.name, c2020: place })
  for (const place of c2024) rows.set(place.siruta, { ...rows.get(place.siruta), name: place.name, c2024: place })
  const sorted = [...rows.entries()].sort(([, a], [, b]) => a.name.localeCompare(b.name, 'ro'))
  const count = (value: number | null | undefined) => (value === null || value === undefined ? t`nu e în date` : format.n(value))
  const cell = 'py-1.5 pl-3 text-right text-foreground'
  return (
    <div className="max-h-[36rem] overflow-auto border-y">
      <table className="w-full min-w-[34rem] text-sm">
        <caption className="sr-only">{t`Localitățile, la Cameră: cei care au votat și înscrișii pe liste, 2024 și 2020`}</caption>
        <colgroup>
          <col />
        </colgroup>
        <colgroup span={2} />
        <colgroup span={2} />
        <thead className="sticky top-0 bg-background text-xs text-muted-foreground">
          <tr>
            <th scope="col" rowSpan={2} className="py-2 pr-3 text-left align-bottom font-medium">{t`${format.n(sorted.length)} localități`}</th>
            <th scope="colgroup" colSpan={2} className="pt-2 pl-3 text-right font-medium">2024</th>
            <th scope="colgroup" colSpan={2} className="pt-2 pl-3 text-right font-medium">2020</th>
          </tr>
          <tr>
            {/* Each column names its year too: a screen reader moving across a row hears which year a count is. */}
            {(['2024', '2020'] as const).flatMap((year) => [
              <th key={`${year}-voted`} scope="col" className="pb-2 pl-3 text-right font-normal">
                {t`Au votat`}
                <span className="sr-only">{`, ${year}`}</span>
              </th>,
              <th key={`${year}-listed`} scope="col" className="pb-2 pl-3 text-right font-normal">
                {t`Înscriși pe liste`}
                <span className="sr-only">{`, ${year}`}</span>
              </th>,
            ])}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {sorted.map(([siruta, row]) => (
            <tr key={siruta} className="border-t">
              <th scope="row" className="py-1.5 pr-3 text-left font-normal text-foreground">{row.name}</th>
              <td className={cell}>{count(row.c2024?.voted)}</td>
              <td className={cell}>{count(row.c2024?.registered)}</td>
              <td className={cell}>{count(row.c2020?.voted)}</td>
              <td className={cell}>{count(row.c2020?.registered)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * A county's localities at the Chamber: the served rates' steps and extremes where the API gives rates, and always
 * every locality's two counts, numbered to what the source says they take in.
 */
export function PlaceTurnoutSection({ places }: { readonly places: CountyPlaces }) {
  const rated2020 = ratedOf(places.c2020)
  const rated2024 = ratedOf(places.c2024)
  return (
    <div className="space-y-10">
      {rated2020.length || rated2024.length ? <PlaceRates c2020={rated2020} c2024={rated2024} /> : null}
      <div>
        <p className="mb-3 text-xs text-muted-foreground">
          {rated2020.length || rated2024.length ? t`Cei care au votat și înscrișii pe liste, în fiecare localitate.` : t`Fără rate pe localități în date: cei care au votat și înscrișii pe liste, în fiecare localitate.`}
          <NoteMarks notes={places.notes} all={places.notes} />
        </p>
        <PlaceCounts c2020={places.c2020} c2024={places.c2024} />
        <CountsNotes notes={places.notes} />
      </div>
    </div>
  )
}

/**
 * The served rates by type of place, 2020 and 2024 at the Chamber: each type's lowest to highest served rate, as a
 * span on a 0–100 % scale. No rate is made from the counts.
 */
export function KindRates({ c2020, c2024, kinds, sectors }: { readonly c2020: readonly PlaceTurnout[]; readonly c2024: readonly PlaceTurnout[]; readonly kinds: ReadonlyMap<string, string>; readonly sectors: boolean }) {
  const format = useAnalyticsFormat()
  const rated = [ratedOf(c2020), ratedOf(c2024)] as const
  if (rated[0].length === 0 && rated[1].length === 0)
    return <Absent label={t`Felul localităților`}>{t`API-ul nu dă rate pe localitățile acestui județ; cifrele fiecărei localități sunt la Localități.`}</Absent>
  const years = [
    { year: '2020', ...servedRangesByKind(rated[0], kinds) },
    { year: '2024', ...servedRangesByKind(rated[1], kinds) },
  ]
  // Every type either year names, each year with its own count of localities: a type missing one year says so.
  const shown = PLACE_KINDS.filter((kind) => years.some((year) => year.kinds.some((row) => row.kind === kind)))
  const unknown = Math.max(...years.map((year) => year.unknown))
  const apart = unknown ? (sectors ? t`${format.n(unknown)} sectoare, fără un fel în nomenclator` : t`${format.n(unknown)} fără un fel în nomenclator`) : null
  if (shown.length === 0) return <Absent label={t`Felul localităților`}>{apart ? t`Nicio localitate de împărțit după fel: ${apart}.` : t`Nicio localitate de împărțit după fel.`}</Absent>
  return (
    <div className="max-w-3xl space-y-5">
      {shown.map((kind) => (
        <figure key={kind} className="min-w-0">
          <figcaption className="text-sm font-medium text-foreground">{placeKindLabel(kind)}</figcaption>
          {years.map(({ year, kinds: rows }) => {
            const row = rows.find((item) => item.kind === kind)
            return (
              <div key={year} className="mt-1.5 grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                <span className="tabular-nums text-muted-foreground">{year}</span>
                <span className="relative h-3 bg-muted" aria-hidden="true">
                  {row ? (
                    <span
                      className={cn('absolute inset-y-0 block min-w-[3px]', year === '2024' ? 'bg-primary/80' : 'bg-primary/40')}
                      style={{ left: `${100 * row.low}%`, width: `${100 * (row.high - row.low)}%` }}
                    />
                  ) : null}
                </span>
                <span className="min-w-[11rem] text-right tabular-nums text-foreground">
                  {row ? (row.low === row.high ? format.pct(row.low) : t`${format.pct(row.low)} – ${format.pct(row.high)}`) : t`nu e în date`}
                  {row ? <span className="ml-2 text-xs text-muted-foreground">{t`${format.n(row.places)} localități`}</span> : null}
                </span>
              </div>
            )
          })}
        </figure>
      ))}
      {apart ? <p className="text-xs text-muted-foreground">{t`În afara barelor: ${apart}.`}</p> : null}
    </div>
  )
}
