import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Link, type LinkOptions } from '@tanstack/react-router'
import { plural } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { cn } from '@/lib/utils'
import type { StatisticsHubCountyLayer, StatisticsHubCountyValue } from '@/schemas/statistics'
import { insCountyLink } from '../../lib/county-link'
import { countyRanks, layerDecimals, layerScale } from '../../lib/county-map'
import { formatHubValue, hubUnitWord, isAdditiveUnit } from '../../lib/units'

/**
 * The counties of one layer, highest first: the first and last five, the
 * rest a click away. Each row carries the map's colour for the county, so
 * the list is the map's key, and shares its highlight.
 *
 * The bar says where the county stands against the country. A rate or an
 * average runs from the national value — the dashed line — to the county's,
 * left when below, right when above; a bar from zero would draw 42 almost
 * equal bars for life expectancies between 74 and 82 years. A count runs
 * from zero, as a share of a total does. With no national value to measure
 * a rate against, the county is a dot on the range of the 42.
 */
export function HubCountyRank({
  layer,
  unit,
  edge = 5,
  activeCode,
  onActiveChange,
  swatchOf,
  countyLink,
  open,
  className,
}: {
  readonly layer: StatisticsHubCountyLayer
  /** The column's unit as the band resolved it (a count's from the band's definition); by default, the layer's own. */
  readonly unit?: string
  /** Where a county's row opens; the INS series by default; `null`, a plain row. */
  readonly countyLink?: ((code: string) => LinkOptions) | null
  /** What a row's link opens, where it is not the county's data: said to a screen reader after the row (the map's tooltip shows it). */
  readonly open?: string
  /** How many counties each end of the collapsed list shows. */
  readonly edge?: number
  readonly activeCode?: string
  readonly onActiveChange?: (code: string | undefined) => void
  /** The county's swatch: the map's colour for it, so the list is the map's key. */
  readonly swatchOf: (county: StatisticsHubCountyValue) => { readonly className: string; readonly opacity: number }
  readonly className?: string
}) {
  const [expanded, setExpanded] = useState(false)
  const linkOf = countyLink === null ? null : (countyLink ?? ((code: string) => insCountyLink(layer.code, code)))
  const listRef = useRef<HTMLDivElement>(null)
  const scale = layerScale(layer)
  const ranked = [...layer.values].sort((a, b) => b.value - a.value)
  // Equal values share a place, as the map's tooltip says.
  const place = countyRanks(layer.values)
  if (ranked.length === 0) {
    return (
      <p className={cn('text-sm text-muted-foreground', className)}>
        <Trans>Niciun județ cu valoare pentru {layer.period}.</Trans>
      </p>
    )
  }

  const digits = layerDecimals(layer)
  const additive = isAdditiveUnit(layer.unit)
  const reference = additive ? 0 : layer.national
  const from = Math.min(scale.min, reference ?? scale.min)
  const to = Math.max(scale.max, reference ?? scale.max)
  const at = (value: number) => (to > from ? ((value - from) / (to - from)) * 100 : 50)
  const collapsible = ranked.length > edge * 2 + 1
  const hidden = collapsible && !expanded ? ranked.length - edge * 2 : 0
  const unitWord = unit ?? hubUnitWord(layer.unit, layer.unitLabel)
  const hoverOnly = (event: PointerEvent, code: string | undefined) => {
    if (event.pointerType !== 'touch') onActiveChange?.(code)
  }
  // The control that was pressed leaves the page. From the keyboard (`detail`
  // 0) focus goes where the reader is headed; a mouse needs no focus moved,
  // and focusing a row would make it the map's county.
  const toggle = (next: boolean, keyboard: boolean) => {
    setExpanded(next)
    if (!keyboard) return
    requestAnimationFrame(() => {
      // Plain rows take no focus: the collapse control does.
      const target = next
        ? (listRef.current?.querySelectorAll<HTMLElement>('ol a')[edge] ?? listRef.current?.querySelector<HTMLElement>('[data-county-collapse]'))
        : listRef.current?.querySelector<HTMLElement>('[data-county-expander]')
      target?.focus()
    })
  }

  const row = (county: StatisticsHubCountyValue, rank: number) => {
    const active = activeCode === county.code
    const swatch = swatchOf(county)
    const value = at(county.value)
    const base = reference === null ? null : at(reference)
    const rowClass = cn('group col-span-5 grid min-h-11 grid-cols-subgrid items-center transition-colors hover:bg-muted/50', active && 'bg-muted/50')
    const cells = (
      <>
        <MonoLabel className="pl-1 tabular-nums text-muted-foreground">{String(rank).padStart(2, '0')}</MonoLabel>
        <span
          className={cn('size-2.5 rounded-[2px] ring-1 ring-inset ring-foreground/10', swatch.className)}
          style={{ opacity: swatch.opacity }}
          aria-hidden="true"
        />
        <span className={cn('truncate text-sm text-foreground', active && 'font-medium')}>{county.name}</span>
        <span className="relative h-2" aria-hidden="true">
          {base === null ? (
            <span
              className={cn(
                'absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/70 group-hover:bg-primary',
                active && 'bg-primary',
              )}
              style={{ left: `${value.toFixed(2)}%` }}
            />
          ) : (
            <span
              className={cn('absolute inset-y-0 bg-primary/70 transition-colors group-hover:bg-primary', active && 'bg-primary')}
              style={{ left: `${Math.min(base, value).toFixed(2)}%`, width: `${Math.max(Math.abs(value - base), 0.6).toFixed(2)}%` }}
            />
          )}
          {base !== null && !additive ? (
            <span className="absolute -inset-y-1.5 border-l border-dashed border-foreground/60" style={{ left: `${base.toFixed(2)}%` }} />
          ) : null}
        </span>
        <span className="pr-1 text-right text-sm tabular-nums text-foreground">
          {formatHubValue(county.value, layer.unit, layer.unitLabel, { digits }).value}
        </span>
      </>
    )
    return (
      <li key={county.code} value={rank} className="col-span-5 grid grid-cols-subgrid">
        {linkOf ? (
          <Link
            {...linkOf(county.code)}
            onPointerEnter={(event) => hoverOnly(event, county.code)}
            onPointerLeave={(event) => hoverOnly(event, undefined)}
            onFocus={() => onActiveChange?.(county.code)}
            onBlur={() => onActiveChange?.(undefined)}
            className={rowClass}
          >
            {cells}
            {open ? <span className="sr-only">. {open}</span> : null}
          </Link>
        ) : (
          <div onPointerEnter={(event) => hoverOnly(event, county.code)} onPointerLeave={(event) => hoverOnly(event, undefined)} className={rowClass}>
            {cells}
          </div>
        )}
      </li>
    )
  }

  const nationalAt = !additive && layer.national !== null ? at(layer.national) : null
  return (
    <div
      ref={listRef}
      className={cn(
        'grid grid-cols-[auto_auto_minmax(0,7rem)_minmax(3rem,1fr)_auto] gap-x-2.5 sm:grid-cols-[auto_auto_minmax(0,9rem)_minmax(3rem,1fr)_auto] sm:gap-x-3',
        className,
      )}
    >
      <div className="col-span-5 grid grid-cols-subgrid items-end border-b border-border/70 pb-2">
        <span className="col-span-3 pl-1 text-xs leading-none text-muted-foreground">
          <Trans>Județ</Trans>
        </span>
        <span className="relative h-2.5">
          {nationalAt !== null && layer.national !== null ? (
            <span
              className={cn(
                'absolute top-0 whitespace-nowrap text-xs leading-none text-foreground',
                nationalAt < 25 ? 'translate-x-0' : nationalAt > 75 ? '-translate-x-full' : '-translate-x-1/2',
              )}
              style={{ left: `${nationalAt.toFixed(2)}%` }}
            >
              <Trans>Media {formatHubValue(layer.national, layer.unit, layer.unitLabel, { digits }).value}</Trans>
            </span>
          ) : null}
        </span>
        <span className="pr-1 text-right text-xs leading-none text-muted-foreground">{unitWord === '%' ? '' : unitWord}</span>
      </div>
      <ol className="col-span-5 grid grid-cols-subgrid divide-y divide-border/70">
        {(hidden > 0 ? ranked.slice(0, edge) : ranked).map((county) => row(county, place.get(county.code)!))}
      </ol>
      {hidden > 0 ? (
        <>
          {/* Between two lists, not an item of one: the collapsed ranking reads as its ten counties. */}
          <button
            type="button"
            data-county-expander
            onClick={(event) => toggle(true, event.detail === 0)}
            className="col-span-5 flex min-h-11 w-full items-center gap-3 border-y border-border/70 text-sm font-medium text-foreground transition-colors hover:bg-muted/50"
          >
            <span className="h-px flex-1 border-t border-dashed border-border" aria-hidden="true" />
            {plural(hidden, { one: 'Încă un județ', few: 'Încă # județe', other: 'Încă # de județe' })}
            <span className="h-px flex-1 border-t border-dashed border-border" aria-hidden="true" />
          </button>
          <ol start={place.get(ranked[ranked.length - edge]!.code)} className="col-span-5 grid grid-cols-subgrid divide-y divide-border/70">
            {ranked.slice(-edge).map((county) => row(county, place.get(county.code)!))}
          </ol>
        </>
      ) : null}
      {collapsible && expanded ? (
        <button
          type="button"
          data-county-collapse
          onClick={(event) => toggle(false, event.detail === 0)}
          className="col-span-5 mt-3 inline-flex min-h-9 items-center justify-self-start text-sm font-medium text-foreground underline-offset-4 hover:underline"
        >
          <Trans>Doar primele și ultimele {edge}</Trans>
        </button>
      ) : null}
    </div>
  )
}
