import { t } from '@lingui/core/macro'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import type { TurnoutDayKey } from '@/schemas/elections-results'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { COUNTY_TILES } from '../lib/county-tiles'
import { PLACE_KINDS, placeKindLabel } from '../lib/races'
import { COUNTY_DAYS, RATE_BIN, dayDate, dayLabel, rateBins, ratesByKind, type CountyRates, type PlaceTurnout, type TurnoutDay } from '../lib/turnout'
import { Absent } from './analytics-charts'

/**
 * The Prezență view's charts. A rate is drawn only where the API serves it or where it is derived on the same base
 * (marked); the parliamentary days show how many voted and no rate; abroad is votes and a share, never a rate.
 */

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

/** How a day's rate reads: served, derived (marked), or not in the data. */
function useRateText() {
  const format = useAnalyticsFormat()
  return (day: TurnoutDay) => (day.rate === null ? t`rata nu e în date` : day.rateKind === 'derived' ? t`${format.pct(day.rate)}, calculată` : format.pct(day.rate))
}

/**
 * One row per ballot day, in date order: a bar as long as the number who voted (a count, on every day's own terms),
 * the rate beside it where the data gives one. Rows read at any width.
 */
export function DayBars({ days, annulled }: { readonly days: readonly TurnoutDay[]; readonly annulled: ReadonlySet<TurnoutDayKey> }) {
  const millions = useMillions()
  const rateText = useRateText()
  const dateOf = useDayDate()
  const widest = Math.max(1, ...days.map((day) => day.voted ?? 0))
  const describe = days.map((day) => `${dayLabel(day.key)}, ${dateOf(day.key)}: ${millions(day.voted ?? 0)}, ${rateText(day)}${annulled.has(day.key) ? `, ${t`tur anulat`}` : ''}`).join('; ')
  return (
    <ol className="max-w-4xl space-y-3" role="img" aria-label={`${t`Câți au votat, la fiecare zi de vot`}: ${describe}`}>
      {days.map((day) => (
        <li key={day.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 sm:grid-cols-[19rem_minmax(0,1fr)_9rem] sm:items-center">
          <p className="min-w-0 text-sm">
            <span className="font-medium text-foreground">{dayLabel(day.key)}</span>
            <span className="ml-2 whitespace-nowrap text-xs text-muted-foreground">{dateOf(day.key)}</span>
            {annulled.has(day.key) ? <span className="ml-2 whitespace-nowrap text-xs text-amber-800 dark:text-amber-300">{t`tur anulat`}</span> : null}
          </p>
          <p className={cn('text-right text-xs tabular-nums sm:order-last', day.rate === null ? 'text-muted-foreground' : 'text-foreground')}>{rateText(day)}</p>
          <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
            <span className="h-5 min-w-0 flex-1 bg-muted/60">
              <span
                data-day={day.key}
                className={cn('block h-full', annulled.has(day.key) ? cn(HATCH, 'border border-muted-foreground/60') : 'bg-primary/80')}
                style={{ width: `${(100 * (day.voted ?? 0)) / widest}%` }}
              />
            </span>
            <span className="w-20 shrink-0 whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">{millions(day.voted ?? 0)}</span>
          </div>
        </li>
      ))}
    </ol>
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

/** One small map per day: each county in its rate's step; a county without a served rate dashed. */
export function CountyTurnoutMaps({
  counties,
  annulled,
  chosen,
  onChoose,
}: {
  readonly counties: CountyRates
  readonly annulled: ReadonlySet<TurnoutDayKey>
  readonly chosen: string | undefined
  readonly onChoose: (code: string) => void
}) {
  const format = useAnalyticsFormat()
  return (
    <div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-5">
        {COUNTY_DAYS.map((key) => {
          const rates = new Map(counties[key].map((county) => [county.code, county.rate]))
          return (
            <figure key={key} className="min-w-0">
              <figcaption className="mb-2 text-sm font-medium text-foreground">
                {dayLabel(key)}
                {annulled.has(key) ? <span className="ml-1.5 text-xs font-normal text-amber-800 dark:text-amber-300">{t`tur anulat`}</span> : null}
              </figcaption>
              <ul className="grid grid-cols-7 gap-0.5" aria-label={dayLabel(key)}>
                {Object.entries(COUNTY_TILES).map(([code, [column, row]]) => {
                  const rate = rates.get(code)
                  const name = countyNameRo(code) ?? code
                  // The served precision (two decimals): 44,96 % never reads as the 45 % its step leaves out.
                  const label = rate === undefined ? t`${name}: nu e încă în date` : `${name}: ${format.pct(rate, 2)}`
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
function RateHistogram({ label, places, span, tallest }: { readonly label: string; readonly places: readonly PlaceTurnout[]; readonly span: readonly [number, number]; readonly tallest: number }) {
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

/** The county's localities at the Chamber, 2020 beside 2024, on the same steps; the five lowest and highest in 2024. */
export function PlaceRates({ c2020, c2024, span }: { readonly c2020: readonly PlaceTurnout[]; readonly c2024: readonly PlaceTurnout[]; readonly span: readonly [number, number] }) {
  const format = useAnalyticsFormat()
  const tallest = Math.max(1, ...[c2020, c2024].flatMap((places) => rateBins(places, span[0], span[1]).map((bin) => bin.count)))
  const sorted = [...c2024].sort((a, b) => a.rate - b.rate)
  const before = new Map(c2020.map((place) => [place.siruta, place.rate]))
  const list = (places: readonly PlaceTurnout[], title: string) => (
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

/** The rate by type of place, 2020 and 2024 at the Chamber: each type's votes over its registered. */
export function KindRates({ c2020, c2024, kinds, sectors }: { readonly c2020: readonly PlaceTurnout[]; readonly c2024: readonly PlaceTurnout[]; readonly kinds: ReadonlyMap<string, string>; readonly sectors: boolean }) {
  const format = useAnalyticsFormat()
  const years = [
    { year: '2020', ...ratesByKind(c2020, kinds) },
    { year: '2024', ...ratesByKind(c2024, kinds) },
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
                <span className="h-3 bg-muted" aria-hidden="true">
                  {row ? <span className={cn('block h-full', year === '2024' ? 'bg-primary/80' : 'bg-primary/40')} style={{ width: `${100 * row.rate}%` }} /> : null}
                </span>
                <span className="min-w-[9rem] text-right tabular-nums text-foreground">
                  {row ? format.pct(row.rate) : t`nu e în date`}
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
