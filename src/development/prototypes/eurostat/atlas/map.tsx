import { useId } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { EU, getPoint, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, rankingOf } from '../chart/math'
import { PairMark, YearChange } from '../comparison/view'
import { Whole } from '../comparison/whole'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import { bareValue, classOf, classesOf, flagNote, type Classes } from './scale'

/** Column and row of each state: neighbours stay neighbours, and every state gets the same area to be read in. */
const PLACES: readonly (readonly [geo: string, column: number, row: number])[] = [
  ['SE', 5, 1],
  ['FI', 6, 1],
  ['EE', 6, 2],
  ['IE', 1, 3],
  ['DK', 4, 3],
  ['LV', 6, 3],
  ['NL', 3, 4],
  ['DE', 4, 4],
  ['PL', 5, 4],
  ['LT', 6, 4],
  ['BE', 2, 5],
  ['LU', 3, 5],
  ['CZ', 4, 5],
  ['SK', 5, 5],
  ['FR', 2, 6],
  ['AT', 4, 6],
  ['HU', 5, 6],
  ['RO', 6, 6],
  ['PT', 1, 7],
  ['ES', 2, 7],
  ['IT', 3, 7],
  ['SI', 4, 7],
  ['HR', 5, 7],
  ['BG', 6, 7],
  ['MT', 3, 8],
  ['EL', 6, 8],
  ['CY', 7, 8],
]

/** A fill with the text colour that reads on it, in both themes (DESIGN.md, choropleth). */
const TONES = [
  'bg-choropleth-1 text-foreground',
  'bg-choropleth-2 text-foreground',
  'bg-choropleth-3 text-foreground',
  'bg-choropleth-4 text-background',
  'bg-choropleth-5 text-background',
] as const
const SURPLUS = 'border border-foreground/30 bg-background text-foreground'
const MISSING = 'border border-dashed border-foreground/30 text-muted-foreground'

/** Fewer classes than five still run from the first tone to the last. */
function toneOf(classes: Classes, step: number | null): string {
  if (step === null) return SURPLUS
  const { breaks } = classes
  return TONES[breaks.length === 0 ? 2 : Math.round((step * (TONES.length - 1)) / breaks.length)]
}

type Props = {
  readonly series: Series
  readonly metric: Metric
  readonly peer: string
  readonly year: number
  readonly onPeer: (geo: string) => void
}

/**
 * The EU as a tile map: colour gives the pattern, the printed figure gives the value, a dot finds the two compared.
 * On a narrow page the tiles come first, and the annual change and the colour key follow them.
 */
export function EuropeMap({ series, metric, peer, year, onPeer }: Props) {
  const id = useId()
  const { total } = rankingOf(series, year)
  const classes = classesOf(series)
  const union = getPoint(series, EU, year)
  const states = PLACES.map(([geo, column, row]) => ({ point: getPoint(series, geo, year), column, row }))
  const notes = flagNote([union, ...states.map(({ point }) => point)])
  const members = PLACES.length

  return (
    <section aria-labelledby={`${id}-title`} className="@container flex min-w-0 flex-col">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 id={`${id}-title`} className="text-base font-semibold tabular-nums">
          <Trans>Statele UE în {year}</Trans>
        </h2>
        {/* On a narrow page the unit is with the colour key. */}
        <p className="hidden text-xs text-muted-foreground @3xl/comparison:block">{metric.unit}</p>
        <p className="ml-auto text-xs tabular-nums text-muted-foreground">
          <Trans>
            {total} din {members} cu date
          </Trans>
        </p>
      </div>

      <ColorKey classes={classes} metric={metric} />

      <ul className="mt-2 grid auto-rows-[2.5rem] grid-cols-7 gap-1 @xl:auto-rows-[3.25rem] @xl:gap-1.5 @3xl/comparison:mt-4">
        <li className="col-span-2 col-start-1 row-start-1">
          <Tile
            point={union}
            metric={metric}
            classes={classes}
            selected={peer === EU}
            onSelect={() => onPeer(EU)}
          />
        </li>
        {states.map(({ point, column, row }) => (
          <li key={point.geo} style={{ gridColumn: column, gridRow: row }}>
            <Tile
              point={point}
              metric={metric}
              classes={classes}
              selected={peer === point.geo}
              // A second press on the chosen state goes back to the EU.
              onSelect={point.geo === HOME ? undefined : () => onPeer(peer === point.geo ? EU : point.geo)}
            />
          </li>
        ))}
      </ul>

      <YearChange
        series={series}
        peer={peer}
        metric={metric}
        year={year}
        className="order-1 mt-3 flex @3xl/comparison:hidden"
      />

      <p className="order-3 mt-3 min-h-8 text-xs text-muted-foreground">
        <Trans>Alege o țară pentru comparație. Culorile au aceleași praguri în toți anii.</Trans> {notes}
      </p>
    </section>
  )
}

/** Match classOf at each boundary. Screen readers get the same inequalities in words. */
function ColorKey({ classes, metric }: { readonly classes: Classes; readonly metric: Metric }) {
  const { id, unit } = metric
  const { breaks, signed } = classes
  const rangeOf = (step: number): { readonly label: string; readonly spoken: string } => {
    // The end nearer zero is part of the class, the further one is not. Undefined where the class is open.
    const near = step === 0 ? undefined : breaks[step - 1]
    const far = breaks[step]
    const nearText = near === undefined ? '' : bareValue(signed ? -near : near, id)
    const farText = far === undefined ? '' : bareValue(signed ? -far : far, id)

    if (signed) {
      const nearSpoken = near === undefined ? '' : bareValue(near, id)
      const farSpoken = far === undefined ? '' : bareValue(far, id)
      if (near === undefined) {
        return far === undefined
          ? { label: '< 0', spoken: t`sub 0` }
          : { label: t`< 0 și > ${farText}`, spoken: t`sub 0 și peste minus ${farSpoken}` }
      }
      return far === undefined
        ? { label: `≤ ${nearText}`, spoken: t`cel mult minus ${nearSpoken}` }
        : {
            label: t`≤ ${nearText} și > ${farText}`,
            spoken: t`cel mult minus ${nearSpoken} și peste minus ${farSpoken}`,
          }
    }
    if (near === undefined) {
      return far === undefined
        ? { label: t`toate valorile`, spoken: t`toate valorile` }
        : { label: `< ${farText}`, spoken: t`sub ${farText}` }
    }
    return far === undefined
      ? { label: `≥ ${nearText}`, spoken: t`cel puțin ${nearText}` }
      : { label: t`≥ ${nearText} și < ${farText}`, spoken: t`cel puțin ${nearText} și sub ${farText}` }
  }
  const steps = Array.from({ length: breaks.length + 1 }, (_, step) => step)
  const entries = [
    ...(signed ? [{ label: '≥ 0', spoken: t`0 sau peste`, tone: SURPLUS }] : []),
    ...steps.map((step) => ({ ...rangeOf(step), tone: toneOf(classes, step) })),
  ]
  return (
    <div className="order-2 mt-3 @3xl/comparison:order-none @3xl/comparison:mt-2.5">
      <p className="mb-1.5 text-xs text-muted-foreground @3xl/comparison:hidden">
        <Trans>Legenda culorilor</Trans> · <Whole>{unit}</Whole>
      </p>
      <ul
        aria-label={t`Legenda culorilor`}
        className="grid grid-cols-2 gap-x-3 gap-y-1 @md:grid-cols-3 @2xl:flex @2xl:gap-x-1"
      >
        {entries.map(({ label, spoken, tone }) => (
          <li key={label} className="flex min-w-0 items-center gap-1.5 @2xl:block @2xl:flex-1">
            <span
              className={cn('block h-3.5 w-5 shrink-0 rounded-[2px] @2xl:h-2.5 @2xl:w-full', tone)}
              aria-hidden="true"
            />
            <span className="sr-only">{spoken}</span>
            <span
              className="block text-xs tabular-nums tracking-tight text-foreground @2xl:mt-1 @2xl:text-[11px] @3xl:text-xs"
              aria-hidden="true"
            >
              {label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

type TileProps = {
  readonly point: Observation
  readonly metric: Metric
  readonly classes: Classes
  readonly selected: boolean
  readonly onSelect?: () => void
}

function Tile({ point, metric, classes, selected, onSelect }: TileProps) {
  const { geo, value, flag } = point
  const own = geo === HOME
  const compared = own || selected
  const name = countryName(geo)
  const spoken = [
    name,
    value === null ? t`fără valoare` : formatValue(value, metric.id),
    value !== null && flag !== '' ? flagLabel(flag) : '',
  ]
    .filter(Boolean)
    .join(', ')

  const className = cn(
    'relative flex size-full flex-col justify-between rounded-sm px-1 py-1 text-left leading-none transition-colors duration-200 motion-reduce:transition-none @xl:px-1.5 @xl:py-2 @3xl:px-2',
    value === null ? MISSING : toneOf(classes, classOf(classes, value)),
    compared && 'ring-2 ring-offset-1 ring-offset-background @xl:ring-offset-2',
    own ? 'ring-primary' : selected && 'ring-foreground'
  )
  const content = (
    <>
      <span className="sr-only">{spoken}</span>
      <span aria-hidden="true">
        {geo === EU ? (
          <span className="block text-[11px] font-medium @xl:text-xs">{name}</span>
        ) : (
          <>
            <span className={cn('block text-[10px] @2xl:hidden', compared && 'font-semibold')}>{geo}</span>
            <span
              className={cn(
                'hidden whitespace-nowrap text-[11px] tracking-normal @2xl:block @3xl:text-xs',
                compared && 'font-semibold'
              )}
            >
              {name}
            </span>
          </>
        )}
      </span>
      {/* The timeline's marks: filled for Romania, hollow for the peer. Beside the code on a narrow map; beside the
          figure on a wide one, where the name needs the whole line. */}
      {compared ? (
        <PairMark
          own={own}
          className="absolute right-1 top-1 size-2.5 @2xl:bottom-2.5 @2xl:right-2 @2xl:top-auto @2xl:size-2"
        />
      ) : null}
      <span
        className="whitespace-nowrap text-[11px] font-semibold tabular-nums tracking-tight @xs:text-xs @xl:text-xl @xl:leading-none"
        aria-hidden="true"
      >
        {bareValue(value, metric.id)}
        {value !== null && flag !== '' ? (
          <span className="ml-0.5 text-[9px] font-normal @xl:text-[11px]">{flag}</span>
        ) : null}
      </span>
    </>
  )

  if (!onSelect) return <div className={className}>{content}</div>
  return (
    <button
      type="button"
      aria-pressed={selected}
      title={name}
      onClick={onSelect}
      className={cn(
        className,
        'cursor-pointer focus-visible:z-10',
        // The focus outline stays clear of the ring that marks the peer.
        selected ? 'focus-visible:outline-offset-4' : 'hover:ring-2 hover:ring-foreground/60'
      )}
    >
      {content}
    </button>
  )
}
