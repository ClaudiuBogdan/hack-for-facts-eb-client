import { useId, useMemo, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ChevronRight } from 'lucide-react'
import type { UatMapGeometry } from '@/features/statistics/lib/uat-map-snapshot'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'

/**
 * The Hartă view's maps (owner, 29 November 2026: real shapes): Romania by county, each county the INS hub's
 * locality outlines joined, and one county's localities on their own. A map is coloured from cells the section
 * computes; a county or locality without a cell is not in the data and is drawn dashed, never in a shade. Every map
 * ships with a table of what it draws (DESIGN.md, Chart colors), for reading and for a screen reader.
 */

export type MapCell = {
  /** Omit the shade to keep a dashed outline with a supplied reason. */
  readonly className?: string
  /** What the shape says on hover and to a screen reader: the place's name and its figure. */
  readonly label: string
}

const MISSING = 'fill-background stroke-muted-foreground [stroke-dasharray:12_8]'

/** Each county's shape: its localities' paths joined (they share edges, so no seam shows). */
function useCountyPaths(geometry: UatMapGeometry) {
  return useMemo(() => {
    const byCounty = new Map<string, string[]>()
    geometry.paths.forEach((path, index) => {
      const code = geometry.county[index] ?? ''
      byCounty.set(code, [...(byCounty.get(code) ?? []), path])
    })
    return [...byCounty].map(([code, paths]) => ({ code, d: paths.join('') }))
  }, [geometry])
}

/** Romania by county. A click on a county chooses it (the county picker in the head does the same, by keyboard too). */
export function CountyShapesMap({
  geometry,
  cells,
  label,
  chosen,
  onChoose,
}: {
  readonly geometry: UatMapGeometry
  readonly cells: ReadonlyMap<string, MapCell>
  readonly label: string
  readonly chosen?: string
  readonly onChoose?: (code: string) => void
}) {
  const counties = useCountyPaths(geometry)
  const ring = counties.find((county) => county.code === chosen)
  const maskId = `ring${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg viewBox={`0 0 ${geometry.width} ${geometry.height}`} className="h-auto w-full" role="img" aria-label={label}>
      {ring ? (
        // The chosen county's ring: a thick stroke of its shape, shown only outside it, so its localities' edges stay hidden.
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={geometry.width} height={geometry.height}>
            <rect width={geometry.width} height={geometry.height} fill="white" />
            <path d={ring.d} fill="black" />
          </mask>
        </defs>
      ) : null}
      {counties.map((county) => {
        const cell = cells.get(county.code)
        const name = countyNameRo(county.code) ?? county.code
        return (
          <path
            key={county.code}
            d={county.d}
            data-county={county.code}
            onClick={onChoose ? () => onChoose(county.code) : undefined}
            className={cn(cell?.className ?? MISSING, onChoose && 'cursor-pointer', 'transition-opacity hover:opacity-80')}
            strokeWidth={cell?.className ? undefined : 4}
          >
            <title>{cell?.label ?? t`${name}: nu e în date`}</title>
          </path>
        )
      })}
      <path d={geometry.countyBorders} className="pointer-events-none fill-none stroke-background" strokeWidth={5} />
      <path d={geometry.outline} className="pointer-events-none fill-none stroke-foreground/50" strokeWidth={4} />
      {/* A county not in the data keeps its dashes over the shared borders, which would cover them. */}
      {counties
        .filter((county) => !cells.get(county.code)?.className)
        .map((county) => (
          <path key={`dash-${county.code}`} d={county.d} className="pointer-events-none fill-none stroke-muted-foreground [stroke-dasharray:12_8]" strokeWidth={6} />
        ))}
      {ring ? <path d={ring.d} mask={`url(#${maskId})`} className="pointer-events-none fill-none stroke-foreground" strokeWidth={22} /> : null}
    </svg>
  )
}

/** One county's localities, framed on the county. */
export function CountyPlacesShapes({
  geometry,
  county,
  cells,
  label,
}: {
  readonly geometry: UatMapGeometry
  readonly county: string
  readonly cells: ReadonlyMap<string, MapCell>
  readonly label: string
}) {
  const places = useMemo(
    () => geometry.paths.flatMap((d, index) => (geometry.county[index] === county ? [{ siruta: geometry.siruta[index] ?? '', name: geometry.name[index] ?? '', d }] : [])),
    [geometry, county],
  )
  const box = geometry.counties[county]
  if (!box || places.length === 0) return null
  const pad = 20
  const [x0, y0, x1, y1] = box
  return (
    <svg viewBox={`${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`} className="h-auto max-h-[36rem] w-full" role="img" aria-label={label}>
      {places.map((place) => {
        const cell = cells.get(place.siruta)
        return (
          <path key={place.siruta} d={place.d} data-siruta={place.siruta} className={cell?.className ? cn(cell.className, 'stroke-background') : MISSING} strokeWidth={cell?.className ? 1.5 : 2}>
            <title>{cell?.label ?? t`${place.name}: nu e în date`}</title>
          </path>
        )
      })}
    </svg>
  )
}

/** A map's key: each shade with what it spans, and what the dashed and the grey shapes mean. */
export function MapLegend({ steps, extra }: { readonly steps: readonly { readonly swatch: string; readonly text: string }[]; readonly extra?: readonly string[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground" aria-label={t`Legenda hărții`}>
      {steps.map((step) => (
        <li key={step.text} className="inline-flex items-center gap-1.5">
          <span className={cn('size-3 rounded-[2px]', step.swatch)} aria-hidden="true" />
          {step.text}
        </li>
      ))}
      {(extra ?? []).map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ul>
  )
}

/** The table beside a map: every place it draws with its figures, behind a disclosure so the map leads. */
export function MapTable({
  summary,
  caption,
  columns,
  rows,
  open = false,
}: {
  /** Open from the start: where the table stands in for a map that cannot be drawn. */
  readonly open?: boolean
  readonly summary: string
  readonly caption: string
  readonly columns: readonly string[]
  readonly rows: readonly { readonly key: string; readonly name: ReactNode; readonly cells: readonly ReactNode[] }[]
}) {
  return (
    <details className="group mt-6 max-w-3xl" open={open}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground sm:min-h-0 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />
        {summary}
      </summary>
      <div className="mt-3 max-h-[28rem] overflow-auto border-y">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-background text-xs text-muted-foreground">
            <tr>
              {columns.map((column, index) => (
                <th key={column} scope="col" className={cn('py-2 font-medium', index === 0 ? 'pr-3 text-left' : 'pl-3 text-right')}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((row) => (
              <tr key={row.key} className="border-t">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal text-foreground">
                  {row.name}
                </th>
                {row.cells.map((cell, index) => (
                  <td key={index} className="py-1.5 pl-3 text-right text-foreground">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
