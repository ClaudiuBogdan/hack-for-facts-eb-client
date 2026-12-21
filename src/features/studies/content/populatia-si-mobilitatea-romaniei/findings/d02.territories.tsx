import type { MapData } from './territory-data'
import { useId, type RefObject } from 'react'
import { UatTooltipFrame } from '@/components/maps/uat/uat-tooltip-frame'
import { countyNameRo } from '@/lib/territory-counties'
import { TooltipKey } from './d01.morph-tooltip'
import { useTooltipPlacement } from './map-tooltip'
import { cssColor, GRID, LINE_WIDTH } from './map-style'
import { RINGS_WORDS, type Layer, type Step } from './d02.rings.data'
import { layerInk } from './d02.rings.painter'

export function TerritoryOutline({ data, index, step }: { readonly data: MapData; readonly index: number; readonly step: Step }) {
  const mask = useId()
  const { paths } = data.geometry
  const members = new Set<number>()
  for (const territory of data.memberOf[index] ?? []) {
    const { core, listed } = data.territories[territory] ?? { core: -1, listed: new Map() }
    members.add(core)
    for (const [member, ring] of listed) if (ring <= step) members.add(member)
  }
  const union = [...members].map((member) => paths[member] ?? '').join('')
  return (
    <svg
      viewBox={`0 0 ${GRID.width} ${GRID.height}`}
      className="pointer-events-none absolute inset-0 size-full"
      aria-hidden="true"
    >
      {union ? (
        <>
          <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width={GRID.width} height={GRID.height}>
            <rect width={GRID.width} height={GRID.height} fill="white" />
            <path d={union} fill="black" />
          </mask>
          {/* Twice the width, masked to the outside: only the territory's outer edge shows. */}
          <path
            d={union}
            fill="none"
            stroke="hsl(var(--foreground))"
            strokeWidth={5}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            mask={`url(#${mask})`}
          />
        </>
      ) : null}
      <path
        d={paths[index]}
        fill="hsl(var(--foreground) / 0.12)"
        stroke="hsl(var(--foreground))"
        strokeWidth={LINE_WIDTH.outline}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

export function RingsTooltip({
  data,
  index,
  box,
  color,
}: {
  readonly color?: string
  readonly data: MapData
  readonly index: number
  readonly box: RefObject<HTMLElement | null>
}) {
  const { geometry, layers, residents, territories, memberOf } = data
  const x = geometry.labels[3 * index] ?? 0
  const y = geometry.labels[3 * index + 1] ?? 0
  const name = geometry.name[index] ?? ''
  const tooltipRef = useTooltipPlacement(box, x, y, index)
  const code = geometry.county[index] ?? ''
  const county = code === 'B' ? null : countyNameRo(code)
  const layer = (layers[index] ?? 3) as Layer
  const listings = (memberOf[index] ?? [])
    .map((territory) => {
      const { core, listed } = territories[territory] ?? { core: -1, listed: new Map<number, 1 | 2>() }
      const ring = listed.get(index)
      return core === index || !ring ? null : { ring, core: geometry.name[core] ?? '' }
    })
    .filter((listing) => listing !== null)
    .sort((a, b) => a.ring - b.ring)

  return (
    <UatTooltipFrame tooltipRef={tooltipRef} name={name} pinned={false}>
      <p className="text-sm leading-5 font-semibold">{name}</p>
      <p className="leading-4 text-muted-foreground">
        {RINGS_WORDS.kind(geometry.kind[index] ?? '')}
        {county ? ` · județul ${county}` : null}
      </p>
      <p className="mt-1.5 leading-4 font-medium tabular-nums">{RINGS_WORDS.residentsOf(residents[index] ?? 0)}</p>
      {layer === 0 ? <TooltipKey color={color ?? cssColor(layerInk(0))}>{RINGS_WORDS.role.core}</TooltipKey> : null}
      {listings.map(({ ring, core }) => (
        <TooltipKey key={`${ring}${core}`} color={color ?? cssColor(layerInk(ring))}>
          {RINGS_WORDS.role.ring(ring, core)}
        </TooltipKey>
      ))}
      {layer === 3 ? <TooltipKey color={color ?? cssColor(layerInk(3))}>{RINGS_WORDS.role.outside}</TooltipKey> : null}
    </UatTooltipFrame>
  )
}
