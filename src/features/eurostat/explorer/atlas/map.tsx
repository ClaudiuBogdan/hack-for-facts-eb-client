import { useId, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  EU,
  getPlaces,
  getPoint,
  homeOf,
  type Comparable,
  type Observation,
  type Series,
} from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, percent } from '../chart/math'
import { countryName, flagLabel, type Measure } from '../labels'
import geography from './geography.json'
import { classOf, classesOf, flagGroups, rangeOf, thresholdsOf, withoutPercent, type Classes } from './scale'

/** `d` is the outline on a `width` × `height` sheet, from `top` to `bottom`; `x` and `y` are a point inside the country. */
type Shape = {
  readonly d: string
  readonly x: number
  readonly y: number
  readonly top: number
  readonly bottom: number
}

const { width: WIDTH, height: HEIGHT, land: LAND } = geography
const SHAPES: Readonly<Record<string, Shape>> = geography.countries

/**
 * South to north, which is also the keyboard order. The order paints too: Malta's wide target stays under Italy, and
 * Luxembourg's stays over its three neighbours.
 */
const STATES = [
  ['MT', 'CY', 'EL', 'PT', 'ES', 'IT', 'BG', 'RO', 'HR', 'SI', 'HU', 'AT', 'SK', 'CZ'],
  ['FR', 'BE', 'DE', 'LU', 'NL', 'PL', 'IE', 'DK', 'LT', 'LV', 'EE', 'SE', 'FI'],
].flat()

/** Radius of the target around a state too small to press, in map units. */
const TARGETS: Readonly<Record<string, number>> = { MT: 34, CY: 34, LU: 20 }
/** Malta's outline is a few pixels wide, so its colour is also painted on a dot. */
const DOTS: Readonly<Record<string, number>> = { MT: 9 }
/** The smallest states are marked with a ring around them: an accent on their own border would hide their colour. */
const RINGS: Readonly<Record<string, number>> = {
  MT: 18,
  CY: 30,
  LU: 16,
  SI: 28,
}

type Spot = readonly [x: number, y: number, align: 'start' | 'center' | 'end']

/** Where the name of a chosen state goes on the wide map: beside it, over sea or neutral land where there is any. The
 * large states are not listed, because a name fits inside them. */
const NAME_SPOTS: Readonly<Record<string, Spot>> = {
  RO: [706, 498, 'start'],
  BG: [697, 608, 'start'],
  EL: [600, 762, 'end'],
  CY: [809, 688, 'center'],
  MT: [503, 775, 'start'],
  HR: [515, 600, 'start'],
  SI: [472, 515, 'center'],
  HU: [546, 480, 'center'],
  SK: [527, 458, 'center'],
  CZ: [461, 437, 'center'],
  AT: [466, 478, 'center'],
  LU: [346, 449, 'center'],
  BE: [308, 435, 'end'],
  NL: [318, 405, 'end'],
  IE: [124, 380, 'end'],
  DK: [370, 335, 'end'],
  LT: [612, 342, 'start'],
  LV: [622, 306, 'start'],
  EE: [608, 262, 'start'],
  PT: [105, 735, 'center'],
}

/** Half the height of a name on the wide map, in map units. */
const NAME_HALF = 12

/** A state whose top is nearer than this to the top of the sheet has its reading below it. */
const READING_ROOM = 150

const FILLS = [
  'fill-choropleth-1',
  'fill-choropleth-2',
  'fill-choropleth-3',
  'fill-choropleth-4',
  'fill-choropleth-5',
] as const
const SWATCHES = [
  'bg-choropleth-1',
  'bg-choropleth-2',
  'bg-choropleth-3',
  'bg-choropleth-4',
  'bg-choropleth-5',
] as const
const NOT_NEGATIVE = {
  fill: 'fill-background',
  swatch: 'border border-foreground/40 bg-background',
}

/** Fewer classes than five still run from the first tone to the last. */
function toneOf({ breaks }: Classes, step: number | null) {
  if (step === null) return NOT_NEGATIVE
  const tone = breaks.length === 0 ? 2 : Math.round((step * (FILLS.length - 1)) / breaks.length)
  return { fill: FILLS[tone], swatch: SWATCHES[tone] }
}

type Props = {
  readonly series: Comparable
  readonly metric: Measure
  readonly peer: string
  /** The peer when the reader has chosen none. */
  readonly defaultPeer?: string
  readonly year: number
  readonly onPeer: (geo: string) => void
  /** Decimals of the thresholds: see `classesOf`. */
  readonly digits?: number
}

/** The comparison of one indicator: the chosen state beside the home place, and the EU when none is chosen. */
export function EuropeMap({ series, metric, peer, defaultPeer = EU, year, onPeer, digits }: Props) {
  const peerName = metric.placeName(peer)
  const defaultName = metric.placeName(defaultPeer)
  const period = metric.periodName(year)
  const published = getPlaces(series)
  return (
    <StatesMap
      series={series}
      year={year}
      peer={peer}
      home={homeOf(series)}
      // A second press on the chosen state goes back to the default.
      onChoose={(geo) => onPeer(peer === geo ? defaultPeer : geo)}
      canChoose={(geo) => published.has(geo)}
      title={<Trans>Statele UE în {period}</Trans>}
      unit={metric.unit}
      format={metric.format}
      print={(value) => withoutPercent(metric.format(value))}
      printShort={(value) => withoutPercent(metric.formatShort(value))}
      digits={digits}
      gradesDeficit={metric.isBalance}
      note={
        metric.isAnnual ? (
          <Trans>Culorile au aceleași praguri în toți anii.</Trans>
        ) : (
          <Trans>Culorile au aceleași praguri în toate perioadele.</Trans>
        )
      }
      hint={
        peer === defaultPeer || !STATES.includes(peer) ? (
          <Trans>Alege o țară pentru comparație.</Trans>
        ) : (
          <Trans>
            Alege din nou {peerName} pentru a reveni la {defaultName}.
          </Trans>
        )
      }
    />
  )
}

type MapProps = {
  /** The states' values. The classes are made from all of them, so they can cover more than the year shown. */
  readonly series: Pick<Series, 'observations'>
  readonly year: number
  /** Marked beside the home place. `EU`, which has no outline, marks the home place alone. */
  readonly peer: string
  /** The state in the accent colour. */
  readonly home?: string
  readonly onChoose: (geo: string) => void
  /** The home place can be chosen like any other state. */
  readonly canChooseHome?: boolean
  /** Whether a press on a state leads anywhere. */
  readonly canChoose?: (geo: string) => boolean
  readonly title: ReactNode
  readonly unit: string
  /** A whole figure, with its unit sign where it has one. */
  readonly format: (value: number) => string
  /** A boundary between classes, without the sign. */
  readonly print: (value: number) => string
  /** The same under the colour strip, where there is little room. */
  readonly printShort?: (value: number) => string
  readonly digits?: number
  /** With values below zero, the colours grade only those: right for a deficit, not for any other measure. */
  readonly gradesDeficit?: boolean
  /** What the classes stand for, among the notes. */
  readonly note?: ReactNode
  /** What a press on the map does. */
  readonly hint: ReactNode
}

/**
 * The EU as a choropleth. At rest it marks only the two places compared, and names them where there is room; pointing
 * at a state, or reaching it with the keyboard, shows its figure. Exact classes and notes open from the colour key.
 */
export function StatesMap({
  series,
  year,
  peer,
  home = HOME,
  onChoose,
  canChooseHome = false,
  canChoose = () => true,
  title,
  unit,
  format,
  print,
  printShort = print,
  digits,
  gradesDeficit,
  note,
  hint,
}: MapProps) {
  const id = useId()
  const uid = id.replace(/\W/gu, '')
  const hatchId = `hatch-${uid}`
  const landId = `land-${uid}`
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  // Escape closes the reading; the focused state keeps its outline.
  const [dismissed, setDismissed] = useState(false)
  const classes = classesOf(series, { digits, gradesDeficit })
  const points = STATES.map((geo) => getPoint(series, geo, year))
  // The home place is painted last, over a border it shares with the peer. Places without an outline are left out.
  const pinned = (canChooseHome || peer === home ? [peer] : [peer, home]).filter((geo) => STATES.includes(geo))
  const read = hovered ?? (dismissed ? null : focused)
  // The reading carries the name of its state, so the name at rest and its leader give way to it.
  const named = pinned.filter((geo) => geo !== read)
  const marked = [...new Set([...pinned, hovered, focused])].filter((geo) => geo !== null)

  return (
    <section aria-labelledby={`${id}-title`} className="@container min-w-0">
      <h2 id={`${id}-title`} className="sr-only">
        {title}
      </h2>

      <div className="relative mx-auto max-w-xl">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="group"
          aria-labelledby={`${id}-title`}
          className="block h-auto w-full touch-manipulation overflow-hidden"
        >
          <defs>
            <pattern id={hatchId} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="10" height="10" className="fill-background" />
              <line x1="0" y1="0" x2="0" y2="10" strokeWidth="5" className="stroke-muted-foreground/60" />
            </pattern>
            {/* An ellipse that ends at the sheet's edges: the land around the EU fades out before it is cut off. */}
            <radialGradient
              id={landId}
              gradientUnits="userSpaceOnUse"
              cx="0"
              cy="0"
              r="1"
              gradientTransform="translate(440 420) scale(450 375)"
              className="text-foreground"
            >
              <stop offset="0.4" stopColor="currentColor" stopOpacity="0.09" />
              <stop offset="0.75" stopColor="currentColor" stopOpacity="0.045" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path d={LAND} fillRule="evenodd" fill={`url(#${landId})`} className="pointer-events-none" />

          {points.map((point) => {
            const { geo, value } = point
            const isFixed = (geo === home && !canChooseHome) || !canChoose(geo)
            const { x, y } = SHAPES[geo]
            const target = TARGETS[geo]
            return (
              <g
                key={geo}
                aria-label={spokenOf(point, format)}
                onPointerEnter={(event) => {
                  // A tap chooses the state, and the page then prints its figure.
                  if (event.pointerType !== 'touch') setHovered(geo)
                }}
                onPointerLeave={() => setHovered(null)}
                {...(isFixed
                  ? { role: 'img' }
                  : {
                      role: 'button',
                      tabIndex: 0,
                      'aria-pressed': peer === geo,
                      // The thick outline drawn below is the focus mark; a box around a country is not.
                      className: 'cursor-pointer outline-none',
                      onClick: () => onChoose(geo),
                      onFocus: (event: FocusEvent<SVGGElement>) => {
                        if (!event.currentTarget.matches(':focus-visible')) return
                        setFocused(geo)
                        setDismissed(false)
                      },
                      onBlur: () => setFocused(null),
                      onKeyDown: (event: KeyboardEvent) => {
                        // A state focused by a click shows its focus from the first key on.
                        setFocused(geo)
                        if (event.key === 'Escape') {
                          setHovered(null)
                          setDismissed(true)
                        }
                        if (event.key !== 'Enter' && event.key !== ' ') return
                        event.preventDefault()
                        if (!event.repeat) onChoose(geo)
                      },
                    })}
              >
                {target === undefined ? null : <circle cx={x} cy={y} r={target} className="fill-transparent" />}
                <Outline
                  geo={geo}
                  width={value !== null && classOf(classes, value) === null ? 1.25 : 0.75}
                  fill={value === null ? `url(#${hatchId})` : undefined}
                  className={cn(
                    'transition-colors duration-200 motion-reduce:transition-none',
                    value === null
                      ? 'stroke-muted-foreground'
                      : [
                          toneOf(classes, classOf(classes, value)).fill,
                          classOf(classes, value) === null ? 'stroke-foreground/50' : 'stroke-background',
                        ]
                  )}
                />
              </g>
            )
          })}

          {/* Painted after every fill, so a neighbour cannot cover a shared border. */}
          <g className="pointer-events-none" aria-hidden="true">
            {marked.map((geo) => (
              <g key={geo}>
                <Accent geo={geo} width={geo === focused ? 6 : 4} className="stroke-background" />
                <Accent
                  geo={geo}
                  width={geo === focused ? 3.5 : 2}
                  className={geo === home ? 'stroke-primary' : 'stroke-foreground'}
                />
              </g>
            ))}
            {named.map((geo) => (
              <Leader key={geo} geo={geo} own={geo === home} />
            ))}
          </g>
        </svg>

        <div className="pointer-events-none absolute inset-0 select-none" aria-hidden="true">
          {named.map((geo) => (
            <Name key={geo} geo={geo} own={geo === home} />
          ))}
          {read === null ? null : <Reading point={getPoint(series, read, year)} format={format} />}
        </div>
      </div>

      <ColorKey
        classes={classes}
        unit={unit}
        print={print}
        printShort={printShort}
        note={note}
        points={[getPoint(series, EU, year), ...points]}
        hatchId={hatchId}
      >
        {hint}
      </ColorKey>
    </section>
  )
}

/** „Belgia, −5,2%, provizoriu": the whole reading of a state, for its accessible name. */
function spokenOf({ geo, value, flag }: Observation, format: MapProps['format']): string {
  if (value === null) return `${countryName(geo)}, ${t`fără valoare`}`
  return [countryName(geo), format(value), flagLabel(flag)].filter(Boolean).join(', ')
}

type OutlineProps = {
  readonly geo: string
  /** In screen pixels, at any size of the map. */
  readonly width: number
  readonly fill?: string
  readonly className: string
}

function Outline({ geo, width, fill, className }: OutlineProps) {
  const { d, x, y } = SHAPES[geo]
  const dot = DOTS[geo]
  const paint = {
    fill,
    className,
    strokeWidth: width,
    vectorEffect: 'non-scaling-stroke',
  } as const
  return (
    <>
      <path d={d} fillRule="evenodd" strokeLinejoin="round" {...paint} />
      {dot === undefined ? null : <circle cx={x} cy={y} r={dot} {...paint} />}
    </>
  )
}

type AccentProps = Pick<OutlineProps, 'geo' | 'width' | 'className'>

/** The line that singles a state out: its border, or a ring around it when it is too small for one. */
function Accent({ geo, width, className }: AccentProps) {
  const { x, y } = SHAPES[geo]
  const ring = RINGS[geo]
  if (ring === undefined) return <Outline geo={geo} width={width} fill="none" className={className} />
  return (
    <circle
      cx={x}
      cy={y}
      r={ring}
      fill="none"
      strokeWidth={width}
      vectorEffect="non-scaling-stroke"
      className={className}
    />
  )
}

type LabelProps = { readonly geo: string; readonly own: boolean }

/** The name of a place compared. A phone's map has no room for it, and the page prints it above in the same colour. */
function Name({ geo, own }: LabelProps) {
  const { x, y } = SHAPES[geo]
  const [left, top, align] = NAME_SPOTS[geo] ?? [x, y, 'center']
  return (
    <span
      style={{ left: percent(left / WIDTH), top: percent(top / HEIGHT) }}
      className={cn(
        'absolute hidden -translate-y-1/2 whitespace-nowrap rounded-sm bg-background/90 px-1 py-0.5 text-xs font-semibold leading-none @xl:block',
        align === 'center' && '-translate-x-1/2',
        align === 'end' && '-translate-x-full',
        own ? 'text-primary' : 'text-foreground'
      )}
    >
      {countryName(geo)}
    </span>
  )
}

/** Ties a name that sits beside its state to a point inside it. Shown at the same widths as the name. */
function Leader({ geo, own }: LabelProps) {
  const spot = NAME_SPOTS[geo]
  if (spot === undefined) return null
  const { x, y } = SHAPES[geo]
  const [left, middle, align] = spot
  // From the side of the name, or from its top or bottom edge when it is centred above or below the state.
  const from = align === 'center' ? middle + Math.sign(y - middle) * NAME_HALF : middle
  const line = {
    x1: left,
    y1: from,
    x2: x,
    y2: y,
    vectorEffect: 'non-scaling-stroke',
  } as const
  return (
    <g className="hidden @xl:block">
      {/* The pale edge keeps the line and the point legible on the darkest colours. */}
      <line {...line} strokeWidth={2.5} className="stroke-background" />
      <line {...line} strokeWidth={1} className={own ? 'stroke-primary' : 'stroke-foreground'} />
      <circle
        cx={x}
        cy={y}
        r={3}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
        className={cn('stroke-background', own ? 'fill-primary' : 'fill-foreground')}
      />
    </g>
  )
}

/** The top and bottom of a state's mark on the sheet. */
function spanOf(geo: string): {
  readonly top: number
  readonly bottom: number
} {
  const { y, top, bottom } = SHAPES[geo]
  const ring = RINGS[geo]
  return ring === undefined ? { top, bottom } : { top: y - ring, bottom: y + ring }
}

/**
 * The figure of the state pointed at or focused, clear of the state itself. It is HTML, so the text keeps its size when
 * the map shrinks. Shifting it left by the same fraction as its anchor keeps it between the sides at any width.
 */
function Reading({ point, format }: { readonly point: Observation } & Pick<MapProps, 'format'>) {
  const { geo, value, flag } = point
  const { top, bottom } = spanOf(geo)
  const across = SHAPES[geo].x / WIDTH
  const below = top < READING_ROOM
  return (
    <div
      style={{
        left: percent(across),
        top: percent((below ? bottom : top) / HEIGHT),
        translate: `${percent(-across)} ${below ? '0%' : '-100%'}`,
      }}
      className={cn(
        'absolute z-10 whitespace-nowrap rounded-sm border bg-popover px-2.5 py-2 text-xs font-semibold leading-none text-popover-foreground shadow-md',
        below ? 'mt-1.5' : '-mt-1.5'
      )}
    >
      {countryName(geo)}
      <span className="ml-2 tabular-nums">{value === null ? <Trans>fără valoare</Trans> : format(value)}</span>
      {value !== null && flag !== '' ? (
        <span className="mt-1.5 block font-normal text-muted-foreground">{flagLabel(flag)}</span>
      ) : null}
    </div>
  )
}

type ColorKeyProps = Pick<MapProps, 'unit' | 'print' | 'note'> & {
  readonly classes: Classes
  readonly printShort: MapProps['print']
  readonly points: readonly Observation[]
  readonly hatchId: string
  /** What a press on the map does, printed under the key. */
  readonly children: ReactNode
}

/** The strip prints the thresholds between colours; which side holds each one, and the notes, are a press away. */
function ColorKey({ classes, unit, print, printShort, note, points, hatchId, children }: ColorKeyProps) {
  const { breaks, signed } = classes
  const steps = [...(signed ? [null] : []), ...Array.from({ length: breaks.length + 1 }, (_, step) => step)]
  const thresholds = [...(signed ? ['0'] : []), ...thresholdsOf(classes, printShort)]
  const missing = points.filter(({ geo, value }) => geo !== EU && value === null)
  const missingCount = missing.length
  const namesOf = (geos: readonly string[]) => geos.map(countryName).join(', ')

  return (
    <div className="mx-auto mt-2 max-w-sm text-xs text-muted-foreground @xl:mt-0">
      <div className="flex items-center justify-between gap-4">
        <span>{unit}</span>
        <Popover>
          <PopoverTrigger asChild>
            {/* On a phone the target is taller than the row it sits in. */}
            <Button
              variant="link"
              className="-my-2.5 h-11 px-0 text-xs text-foreground underline decoration-foreground/30 underline-offset-4 sm:my-0 sm:h-6"
            >
              <Trans>Praguri și note</Trans>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            aria-label={t`Praguri și note`}
            className="max-h-(--radix-popover-content-available-height) space-y-3 overflow-y-auto text-xs leading-relaxed"
          >
            <p className="font-semibold">{unit}</p>
            <ul className="space-y-1.5">
              {steps.map((step) => {
                const { label, spoken } = rangeOf(classes, step, print)
                return (
                  <li key={step ?? 'not-negative'} className="flex items-center gap-2.5 tabular-nums">
                    <span className={cn('h-3 w-5 shrink-0', toneOf(classes, step).swatch)} aria-hidden="true" />
                    <span className="sr-only">{spoken}</span>
                    <span aria-hidden="true">{label}</span>
                  </li>
                )
              })}
            </ul>
            <div className="space-y-2 border-t pt-3 text-muted-foreground">
              {note ? <p>{note}</p> : null}
              {missingCount > 0 ? (
                <p>
                  <span className="font-medium text-foreground">
                    <Trans>Fără date:</Trans>
                  </span>{' '}
                  {namesOf(missing.map(({ geo }) => geo))}
                </p>
              ) : null}
              {flagGroups(points).map(({ flag, geos }) => (
                <p key={flag}>
                  <span className="font-medium text-foreground">{flagLabel(flag)}:</span> {namesOf(geos)}
                </p>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <div className="mt-1 flex gap-px pb-5" aria-hidden="true">
        {steps.map((step, index) => (
          <div key={step ?? 'not-negative'} className="relative flex-1">
            <div className={cn('h-2.5', toneOf(classes, step).swatch)} />
            {thresholds[index] === undefined ? null : (
              <span className="absolute right-0 top-full mt-1 translate-x-1/2 text-[11px] leading-none tabular-nums text-foreground">
                {thresholds[index]}
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center">
        {missingCount > 0 ? (
          <span className="flex items-center gap-1.5 tabular-nums">
            <HatchSwatch hatchId={hatchId} />
            <Trans>Fără date: {missingCount}</Trans>
          </span>
        ) : null}
        <p>{children}</p>
      </div>
    </div>
  )
}

/** Drawn at the scale of the wide map, so the hatch matches the one on the countries. */
function HatchSwatch({ hatchId }: { readonly hatchId: string }) {
  return (
    <svg viewBox="0 0 32 18" className="h-3 w-5 shrink-0" aria-hidden="true">
      <rect width="32" height="18" fill={`url(#${hatchId})`} />
    </svg>
  )
}
