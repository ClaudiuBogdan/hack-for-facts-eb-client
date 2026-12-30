import type { ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  EU,
  MEMBERS,
  getPoint,
  getYears,
  latestCommonYear,
  type MetricId,
  type Series,
} from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, caveatsOf, differenceOf, hasOtherDefinition, rankingOf } from '../chart/math'
import {
  countryName,
  flagLabel,
  flaggedYearsText,
  formatValue,
  metricGroups,
  metricList,
  type Metric,
} from '../labels'
import { gapText } from './scale'
import { Whole } from './whole'

type PickerProps = {
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  /** The options. */
  readonly children: ReactNode
  /** What is seen: the native list lies over it. */
  readonly face: ReactNode
  readonly className?: string
}

/** A native list laid over a drawn control, so a long title can wrap and the system picker still opens. */
function Picker({ label, value, onChange, children, face, className }: PickerProps) {
  return (
    <div
      className={cn(
        'group relative min-w-0 rounded-md has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
        className
      )}
    >
      {face}
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 size-full cursor-pointer appearance-none bg-background text-base text-foreground opacity-0"
      >
        {children}
      </select>
    </div>
  )
}

export function MetricTitle({
  metric,
  onSelect,
}: {
  readonly metric: Metric
  readonly onSelect: (id: MetricId) => void
}) {
  return (
    <Picker
      label={t`Schimbă indicatorul`}
      value={metric.id}
      onChange={(value) => {
        const picked = metricList().find(({ id }) => id === value)
        if (picked) onSelect(picked.id)
      }}
      className="w-fit"
      face={
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h1 className="min-w-0 text-balance text-xl font-bold leading-[1.15] tracking-tight @xl/comparison:text-2xl">
            {metric.title}
          </h1>
          <span
            className="flex h-9 shrink-0 items-center gap-1 rounded-md border px-2 text-xs font-medium text-primary group-hover:border-primary @5xl/comparison:gap-1.5 @5xl/comparison:px-2.5 @5xl/comparison:text-sm"
            aria-hidden="true"
          >
            <Trans>Schimbă</Trans>
            <ChevronDown className="size-4" />
          </span>
        </div>
      }
    >
      {metricGroups().map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.metrics.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </optgroup>
      ))}
    </Picker>
  )
}

type ChoiceProps = {
  readonly peer: string
  readonly year: number
  readonly years: readonly number[]
  readonly onPeer: (geo: string) => void
  readonly onYear: (year: number) => void
}

/** Two cells of the header's row of controls. */
export function Choices({ peer, year, years, onPeer, onYear }: ChoiceProps) {
  const states = MEMBERS.filter((geo) => geo !== HOME)
    .map((geo) => ({ geo, name: countryName(geo) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ro'))
  const face = (label: string, value: string | number) => (
    <span
      className="flex h-11 items-center justify-between gap-1 rounded-md border px-2 @xl/comparison:px-2.5 group-hover:border-primary"
      aria-hidden="true"
    >
      <span className="min-w-0">
        <span className="block whitespace-nowrap text-[11px] leading-3.5 text-muted-foreground">{label}</span>
        <span className="block truncate text-sm font-semibold leading-4.5 tabular-nums">{value}</span>
      </span>
      <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
    </span>
  )
  return (
    <>
      <Picker
        label={t`Compară cu o țară sau cu UE-27`}
        value={peer}
        onChange={onPeer}
        face={face(t`Compară cu`, countryName(peer))}
      >
        <option value={EU}>{countryName(EU)}</option>
        {states.map(({ geo, name }) => (
          <option key={geo} value={geo}>
            {name}
          </option>
        ))}
      </Picker>
      <Picker
        label={t`Anul`}
        value={String(year)}
        onChange={(value) => onYear(Number(value))}
        face={face(t`Anul`, year)}
      >
        {[...years].reverse().map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </Picker>
    </>
  )
}

type AnswerProps = {
  readonly series: Series
  readonly peer: string
  readonly year: number
  readonly metric: Metric
  /** False while the pointer only passes over the years: nothing is announced then. */
  readonly settled: boolean
  readonly onYear: (year: number) => void
}

type Balance = 'deficit' | 'surplus' | 'even'

/** What the sign of a public balance means, using the same signed value as the ranking. */
function balanceOf(value: number | null, id: MetricId): Balance | null {
  if (id !== 'B9' || value === null) return null
  if (value === 0) return 'even'
  return value < 0 ? 'deficit' : 'surplus'
}

function balanceLabel(balance: Balance): string {
  if (balance === 'deficit') return t`deficit`
  return balance === 'surplus' ? t`excedent` : t`echilibru`
}

/** What the first place stands for: the highest value, which is not always the best one. */
function rankOrderText(id: MetricId): string {
  if (id === 'UNE') return t`Ordinea începe cu rata cea mai mare.`
  if (id === 'B9') return t`Ordinea începe cu soldul cel mai mare.`
  return t`Ordinea începe cu valoarea cea mai mare.`
}

/** Romania against the peer in one sentence. Two deficits are compared by size: „sub" would read as a smaller one. */
function Comparison({
  series,
  peer,
  year,
  metric,
}: Pick<AnswerProps, 'series' | 'peer' | 'year' | 'metric'>) {
  const difference = differenceOf(series, peer, year)
  if (difference === null) return <Trans>Date insuficiente pentru comparație.</Trans>

  const peerName = countryName(peer)
  if (difference === 0) {
    return (
      <Trans>
        Aceeași valoare ca <Whole>{peerName}</Whole>.
      </Trans>
    )
  }

  const gap = gapText(difference, metric.id)
  const above = difference > 0
  const own = balanceOf(getPoint(series, HOME, year).value, metric.id)
  const peerBalance = balanceOf(getPoint(series, peer, year).value, metric.id)
  if (own === 'deficit' && peerBalance === 'deficit') {
    return above ? (
      <Trans>
        Deficit mai mic cu {gap} decât în <Whole>{peerName}</Whole>.
      </Trans>
    ) : (
      <Trans>
        Deficit mai mare cu {gap} decât în <Whole>{peerName}</Whole>.
      </Trans>
    )
  }
  if (own === 'surplus' && peerBalance === 'surplus') {
    return above ? (
      <Trans>
        Excedent mai mare cu {gap} decât în <Whole>{peerName}</Whole>.
      </Trans>
    ) : (
      <Trans>
        Excedent mai mic cu {gap} decât în <Whole>{peerName}</Whole>.
      </Trans>
    )
  }
  if (own !== null) {
    return above ? (
      <Trans>
        Sold cu {gap} peste cel din <Whole>{peerName}</Whole>.
      </Trans>
    ) : (
      <Trans>
        Sold cu {gap} sub cel din <Whole>{peerName}</Whole>.
      </Trans>
    )
  }
  return above ? (
    <Trans>
      Cu {gap} peste <Whole>{peerName}</Whole>.
    </Trans>
  ) : (
    <Trans>
      Cu {gap} sub <Whole>{peerName}</Whole>.
    </Trans>
  )
}

/** The year in two figures and one sentence. */
export function Answer({ series, peer, year, metric, settled, onYear }: AnswerProps) {
  const home = getPoint(series, HOME, year)
  const other = getPoint(series, peer, year)
  const difference = differenceOf(series, peer, year)
  const { ranked, total } = rankingOf(series, year)
  const place = ranked.find(({ geo }) => geo === HOME)
  const commonYear = latestCommonYear(series, peer)
  const offersCommonYear = difference === null && differenceOf(series, peer, commonYear) !== null

  const rank = place?.rank
  // Said once, beside the gap, for the gap and the rank alike: the peer first, then the other ranked states.
  const differing = place
    ? [
        ...new Set(
          [other, ...ranked.map(({ point }) => point)].filter(hasOtherDefinition).map(({ geo }) => geo)
        ),
      ]
    : []
  const differingNames = differing.map(countryName)
  const lastName = differingNames[differingNames.length - 1]
  const earlierNames = differingNames.slice(0, -1).join(', ')
  const differingText = earlierNames ? t`${earlierNames} și ${lastName}` : lastName
  // The states without data are left out of the count, and the line says so.
  const field =
    total === MEMBERS.length
      ? t`${total} în UE`
      : plural(total, {
          one: '# stat UE cu date',
          few: '# state UE cu date',
          other: '# de state UE cu date',
        })

  return (
    <div data-answer="" tabIndex={-1} aria-live={settled ? 'polite' : 'off'} className="focus:outline-none">
      <p className="text-sm tabular-nums text-muted-foreground">
        <span className="font-semibold text-foreground">{year}</span> · <Whole>{metric.unit}</Whole>
      </p>
      <dl className="mt-1 flex @5xl/comparison:mt-3 flex-wrap items-end gap-x-6 gap-y-2 tabular-nums">
        {[home, other].map(({ geo, value, flag }) => {
          const own = geo === HOME
          const balance = balanceOf(value, metric.id)
          // The sentence below already names a different definition; every other mark stays with its figure.
          const marks = differing.includes(geo) ? flag.replace('d', '') : flag
          const note = value === null ? '' : flagLabel(marks)
          return (
            <div key={geo} className={own ? 'text-primary' : undefined}>
              <dt className="text-sm font-semibold">
                <Whole>{countryName(geo)}</Whole>
              </dt>
              <dd>
                {value === null ? (
                  <span className="block py-1 text-lg font-medium text-muted-foreground">
                    <Trans>Fără valoare</Trans>
                  </span>
                ) : (
                  <span
                    className={cn(
                      'block whitespace-nowrap font-bold leading-none',
                      own
                        ? 'text-4xl tracking-tighter @5xl/comparison:text-5xl'
                        : 'pb-0.5 text-2xl tracking-tight'
                    )}
                  >
                    {formatValue(value, metric.id)}
                  </span>
                )}
                {balance || note ? (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {balance ? (
                      <span className={cn('text-sm font-medium', own ? 'text-primary' : 'text-foreground')}>
                        {balanceLabel(balance)}
                      </span>
                    ) : null}
                    {balance && note ? ' · ' : null}
                    {note}
                  </span>
                ) : null}
              </dd>
            </div>
          )
        })}
      </dl>

      <p className="mt-2 text-pretty text-base font-medium @5xl/comparison:mt-4 leading-snug tabular-nums">
        <Comparison series={series} peer={peer} year={year} metric={metric} />
        {differingText ? (
          <span className="text-sm font-normal">
            {' '}
            <Trans>Definiție diferită pentru {differingText}.</Trans>
          </span>
        ) : null}
        {difference !== null && metric.id === 'PPS' ? (
          <span className="text-sm font-normal">
            {' '}
            <Trans>PIB-ul nu măsoară direct bunăstarea gospodăriilor.</Trans>
          </span>
        ) : null}
      </p>
      {place && total > 1 ? (
        <p className="mt-1 text-pretty text-sm tabular-nums text-muted-foreground">
          {place.tied ? (
            <Trans>
              Locul {rank} din {field}, la egalitate.
            </Trans>
          ) : (
            <Trans>
              Locul {rank} din {field}.
            </Trans>
          )}{' '}
          {rankOrderText(metric.id)}
        </p>
      ) : null}
      {offersCommonYear ? (
        <Button
          type="button"
          variant="link"
          className="h-11 px-0 underline @5xl/comparison:h-9"
          onClick={(event) => {
            // The button leaves once used; the focus stays at the figures it changed.
            event.currentTarget.closest<HTMLElement>('[data-answer]')?.focus({ preventScroll: true })
            onYear(commonYear)
          }}
        >
          <Trans>Compară în {commonYear}</Trans>
        </Button>
      ) : null}
    </div>
  )
}

/** The years when Romania was farthest from the peer and closest to it. Each opens its year. */
export function Extremes({ series, peer, metric, onYear }: Omit<AnswerProps, 'year' | 'settled'>) {
  const periods = getYears(series)
  const gaps = periods.flatMap((year) => {
    const difference = differenceOf(series, peer, year)
    return difference === null ? [] : [{ year, difference, size: Math.abs(difference) }]
  })
  // The latest year wins a tie.
  const ordered = [...gaps].sort((a, b) => a.size - b.size || b.year - a.year)
  const closest = ordered[0]
  const largest = ordered[ordered.length - 1]?.size
  const farthest = ordered.find(({ size }) => size === largest)
  if (gaps.length < 3 || !closest || !farthest || closest.size === farthest.size) return null
  const tied = [closest, farthest].some(({ size }) => gaps.filter((gap) => gap.size === size).length > 1)
  const peerName = countryName(peer)
  const firstYear = gaps[0].year
  const lastYear = gaps[gaps.length - 1].year
  // Include missing pairs at either end of the source period as well as internal gaps.
  const sparse =
    gaps.length < periods[periods.length - 1] - periods[0] + 1
      ? plural(gaps.length, {
          one: '# an cu ambele valori',
          few: '# ani cu ambele valori',
          other: '# de ani cu ambele valori',
        })
      : null
  const caveats = caveatsOf(series, peer)
  const breaks = flaggedYearsText(caveats.breaks)
  const definitions = flaggedYearsText(caveats.definitions)

  return (
    <section aria-labelledby="eurostat-extremes">
      <h2 id="eurostat-extremes" className="text-sm font-semibold">
        <Trans>
          Distanța față de <Whole>{peerName}</Whole>
        </Trans>
      </h2>
      <div className="mt-0.5 space-y-1 text-pretty text-xs tabular-nums text-muted-foreground">
        <p>
          {firstYear}–{lastYear}
          {sparse ? ` · ${sparse}` : null}
        </p>
        {metric.id === 'PPS' ? (
          <p>
            <Trans>
              Potrivit Eurostat, indicele este destinat în principal comparațiilor între țări, nu celor în
              timp.
            </Trans>
          </p>
        ) : null}
        {breaks ? (
          <p>
            <Trans>
              Eurostat semnalează rupturi de serie pentru {breaks}. Diferențele de dinainte și de după nu sunt
              direct comparabile.
            </Trans>
          </p>
        ) : null}
        {definitions ? (
          <p>
            <Trans>
              Eurostat indică o definiție diferită pentru {definitions}. Aceasta poate influența comparația.
            </Trans>
          </p>
        ) : null}
      </div>
      <ul className="mt-1">
        {[
          { id: 'farthest', label: t`Cel mai departe`, year: farthest.year },
          { id: 'closest', label: t`Cel mai aproape`, year: closest.year },
        ].map(({ id, label, year }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onYear(year)}
              className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b py-1.5 text-left text-sm hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span>
                <span className="block text-muted-foreground">{label}</span>
                <span className="block text-pretty tabular-nums">
                  <Comparison series={series} peer={peer} year={year} metric={metric} />
                </span>
              </span>
              <span className="font-semibold tabular-nums underline underline-offset-4">{year}</span>
            </button>
          </li>
        ))}
      </ul>
      {tied ? (
        <p className="mt-2 text-xs text-muted-foreground">
          <Trans>La distanțe egale, apare anul cel mai recent.</Trans>
        </p>
      ) : null}
    </section>
  )
}
