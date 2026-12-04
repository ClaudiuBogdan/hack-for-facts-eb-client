import type { CountyShapes } from '@/features/statistics/lib/county-shapes'
import { COUNTY_MAP_WIDTH } from '@/features/statistics/lib/county-map'
import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ChevronRight } from 'lucide-react'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'

/**
 * The Hartă view's maps (owner, 29 November 2026: real shapes): county outlines for the overview, with the INS hub's
 * locality outlines for a county or the whole country. A map is coloured from cells the section
 * computes; a county or locality without a cell is not in the data and is drawn dashed, never in a shade. Every map
 * ships with a table of what it draws (DESIGN.md, Chart colors), for reading and for a screen reader.
 */

export type MapCell = {
  /** Omit the shade to keep a dashed outline with a supplied reason. */
  readonly className?: string
  /** What the shape says on hover and to a screen reader: the place's name and its figure. */
  readonly label: string
}

/** Read-only overview on the front door and standalone referendum panels. Hartă uses HartaCountyMap. */
export function CountyShapesMap({
  geometry,
  cells,
  label,
}: {
  readonly geometry: CountyShapes
  readonly cells: ReadonlyMap<string, MapCell>
  readonly label: string
}) {
  return (
    <svg viewBox={`0 0 ${COUNTY_MAP_WIDTH} ${geometry.height}`} className="h-auto w-full" role="img" aria-label={label}>
      {geometry.counties.map(({ code, d }) => {
        const cell = cells.get(code)
        const name = countyNameRo(code) ?? code
        return <path key={code} d={d} data-county={code}
          className={cell?.className ? cn(cell.className, 'stroke-background') : 'fill-background stroke-muted-foreground [stroke-dasharray:2_1]'}
          strokeWidth={0.7}>
          <title>{cell?.label ?? t`${name}: nu e în date`}</title>
        </path>
      })}
    </svg>
  )
}

/** A map's key: each shade with what it spans, and what the dashed and the grey shapes mean. */
export function MapLegend({ steps, extra }: { readonly steps: readonly { readonly swatch: string; readonly text: string }[]; readonly extra?: readonly string[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground" aria-label={t`Legenda hărții`}>
      {steps.map((step, index) => (
        <li key={index} className="inline-flex items-center gap-1.5">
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
