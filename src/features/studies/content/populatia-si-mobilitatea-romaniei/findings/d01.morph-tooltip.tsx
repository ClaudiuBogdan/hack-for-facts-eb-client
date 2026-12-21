import type { ReactNode, RefObject } from 'react'
import { type Names, useTooltipPlacement } from './map-tooltip'
import { UatTooltipFrame } from '@/components/maps/uat/uat-tooltip-frame'
import { D01_WORDS, PLACE_GROUPS, count, type GroupKey } from './d01.data'
import { DOT, GRID, GROUP_RANGES, MAP_INKS, cssColor, peopleRadius, type MapState } from './map-style'

/**
 * The findings maps' tooltip: one locality's name, kind, county and residents,
 * beside its circle, with a last line each map fills. The names (about 15 KB
 * gzipped) load on the first touch of a map; the box reuses the UAT map's frame
 * and placement.
 */

type Kind = keyof typeof D01_WORDS.kinds

function isKind(value: string): value is Kind {
  return value in D01_WORDS.kinds
}

export interface Hovered {
  readonly rank: number
  readonly x: number
  readonly y: number
  readonly residents: number
}

function percentOf(value: number, whole: number): string {
  return `${(value / whole) * 100}%`
}

export function LocalityTooltip({ hovered, radius, names, box, children }: {
  readonly hovered: Hovered
  /** The circle's radius on the grid, for the ring. */
  readonly radius: number
  readonly names: Names | null
  readonly box: RefObject<HTMLElement | null>
  readonly children?: ReactNode
}) {
  const { rank, x, y, residents } = hovered
  const tooltipRef = useTooltipPlacement(box, x, y, names?.name[rank])

  const name = names?.name[rank]
  const code = names?.kind[rank] ?? ''
  const county = names?.county[names.countyOf[rank] ?? -1]
  const kind = isKind(code) ? code : null

  return (
    <>
      <span
        className="pointer-events-none absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground"
        style={{ left: percentOf(x, GRID.width), top: percentOf(y, GRID.height), width: `max(${percentOf(2 * radius, GRID.width)} + 4px, 10px)` }}
        aria-hidden="true"
      />
      {name ? (
        <UatTooltipFrame tooltipRef={tooltipRef} name={name} pinned={false}>
          <p className="text-sm leading-5 font-semibold">{name}</p>
          <p className="leading-4 text-muted-foreground">
            {kind ? D01_WORDS.kinds[kind] : null}
            {kind !== 'b' && county ? ` · ${D01_WORDS.county(county)}` : null}
          </p>
          <p className="mt-1.5 leading-4 font-medium tabular-nums">{D01_WORDS.residentsOf(residents)}</p>
          {children}
        </UatTooltipFrame>
      ) : null}
    </>
  )
}

/** The tooltip's last line: a colour dot and its words. */
export function TooltipKey({ color, children }: { readonly color: string; readonly children: ReactNode }) {
  return (
    <p className="mt-0.5 flex items-center gap-1.5 leading-4 text-muted-foreground">
      <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
      {children}
    </p>
  )
}

function groupOf(rank: number): GroupKey | null {
  return GROUP_RANGES.find((range) => rank >= range.start && rank < range.end)?.key ?? null
}

/** Finding 1: the locality's size group. */
export function MorphTooltip({ hovered, names, state, box }: {
  readonly hovered: Hovered
  readonly names: Names | null
  readonly state: MapState
  readonly box: RefObject<HTMLElement | null>
}) {
  const group = groupOf(hovered.rank)
  const place = group ? PLACE_GROUPS.find((candidate) => candidate.key === group) : undefined
  return (
    <LocalityTooltip hovered={hovered} radius={state === 'people' ? peopleRadius(hovered.residents) : DOT} names={names} box={box}>
      {group && place ? <TooltipKey color={cssColor(MAP_INKS.groups[group])}>{D01_WORDS.short[group](count(place.units))}</TooltipKey> : null}
    </LocalityTooltip>
  )
}
