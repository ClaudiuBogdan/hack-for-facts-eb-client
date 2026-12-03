import { useMemo, type ReactNode } from 'react'
import { CountyChoropleth, type CountyMark } from '@/components/maps/county/county-choropleth'
import { useCountyReading } from '@/components/maps/county/use-county-reading'
import { Link, type LinkOptions } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import type { StatisticsHubCountyLayer, StatisticsHubCountyValue } from '@/schemas/statistics'
import { useCountyMapGeometry } from '@/components/maps/county/use-county-map-geometry'
import { insCountyLink } from '../../lib/county-link'
import { countyRanks, layerDecimals } from '../../lib/county-map'
import { formatHubValue, hubUnitWord } from '../../lib/units'
import { ColourLegend } from '../uat-map/uat-map-legend'
import { countyLabel } from '../uat-map/uat-map-series'
import { HubCountyRank } from './hub-county-rank'
import { countyScale } from './hub-county-scale'

/**
 * The county band: the map beside the ranked list, both coloured against the
 * national figure — orange below it, blue above, grey around it (the other way
 * round where more is the concern: unemployment, age) — which is
 * what the section asks: where the county stands. A layer read as more or
 * fewer (`ramp: 'steps'`, the NGO hub's) is drawn in the choropleth ramp's
 * five blues instead, the national figure a mark on the legend. As the UAT map does it: a
 * tooltip under the pointer (a tap holds it, with its link; a second tap
 * opens), the legend's swatches the map's colours with every class named in
 * the figure's own terms and the national figure marked where the colours
 * turn. The county under the pointer is the band's state, not the page's: a
 * hover renders the band alone.
 */

/**
 * What the band says about its layer, resolved for the page's language. The
 * INS hub builds it from its layer definition; another hub (procurement)
 * builds its own.
 */
export interface HubCountyBandDefinition {
  /** What the colours are, and when: the legend's title and the map's name. */
  readonly legend: string
  /** The word after a figure where the layer's own unit name would read badly („‰", „lei"). */
  readonly unit?: string
  /** Decimals where the source's are noise: money in whole lei. */
  readonly digits?: number
  /** Orange above the national figure and blue below: where more is the concern. */
  readonly reversed?: boolean
  /** `steps`: the choropleth ramp's five blues by quintile, the national figure only marked on the legend. */
  readonly ramp?: 'national' | 'steps'
  /** A count's unit agreed with its figure, where the language wants it („1 ONG", „2.653 de ONG-uri"); `unit` otherwise. */
  readonly countUnit?: (value: number) => string
  /** One line against the likeliest misreading. */
  readonly caveat: ReactNode
  /** The source, after the caveat; `null` where the page names it once already. */
  readonly source: ReactNode
  /**
   * What a county's link does, where it does not open the county's data
   * („Deschide datele județului"): the held tooltip's link, a line in the
   * hover tooltip and the end of the county's name.
   */
  readonly open?: string
}

/** The layer as the band reads it: „‰" for a rate per 1,000, money in whole lei — in the list too. */
function shownLayer(layer: StatisticsHubCountyLayer, definition: HubCountyBandDefinition, unit: string | null): StatisticsHubCountyLayer {
  const round = (value: number) => (definition.digits === undefined ? value : Number(value.toFixed(definition.digits)))
  return {
    ...layer,
    unitLabel: unit ?? layer.unitLabel,
    values: layer.values.map((county) => ({ ...county, value: round(county.value) })),
    national: layer.national === null ? null : round(layer.national),
  }
}

export function HubCountyBand({
  layer: read,
  definition,
  countyLink,
  list = true,
}: {
  readonly layer: StatisticsHubCountyLayer
  readonly definition: HubCountyBandDefinition
  /**
   * The ranked list beside the map. Without it — where the page shows its own
   * list in place of the map — the map and its legend side by side.
   */
  readonly list?: boolean
  /**
   * Where a county opens, on the map, in its held tooltip and in the list; the
   * INS series by default. `null` where there is nowhere to go: the counties
   * are then named shapes and plain rows, and a tap still holds the tooltip.
   */
  readonly countyLink?: ((code: string) => LinkOptions) | null
}) {
  const layer = useMemo(() => shownLayer(read, definition, definition.unit ?? null), [read, definition])
  const linkOf = countyLink === null ? null : (countyLink ?? ((code: string) => insCountyLink(layer.code, code)))
  const geo = useCountyMapGeometry()
  const shapes = geo.data ?? null
  const values = layer.values
  const indexOf = useMemo(() => new Map(values.map((county, index) => [county.code, index])), [values])
  const digits = layerDecimals(layer)
  const { scale, decimals } = useMemo(
    () => countyScale(values.map((county) => county.value), layer.national, { reversed: definition.reversed, digits, ramp: definition.ramp }),
    [values, layer.national, definition.reversed, digits, definition.ramp],
  )
  const rank = useMemo(() => countyRanks(values), [values])

  // The legend's title names the figure already; a count's unit has no word of its own, so the definition's
  // names it for the tooltip and the ranking („ONG-uri"), agreed with each figure where it says how („de ONG-uri").
  const ownUnit = hubUnitWord(layer.unit, layer.unitLabel)
  const unit = ownUnit || (definition.unit ?? '')
  const unitFor = (value: number) => definition.countUnit?.(value) ?? unit
  const percent = layer.unit === 'percent'
  const figure = (value: number) => formatHubValue(value, layer.unit, layer.unitLabel, { digits }).value
  const withUnit = (value: number) => (percent || !unit ? figure(value) : `${figure(value)} ${unitFor(value)}`)
  // A bound at its rounding's decimals: 76,2, not 76,20.
  const bound = (value: number) => formatHubValue(value, layer.unit, layer.unitLabel, { digits: decimals }).value
  const legendTitle = definition.legend
  /** A county against the national figure, in the reader's words: „1,49 ani peste media națională". */
  const againstAverage = (value: number, national: number) => {
    if (value === national) return t`la media națională`
    const gap = Math.abs(value - national)
    const amount = percent ? t`${formatHubValue(gap, 'other', null, { digits }).value} puncte procentuale` : withUnit(gap)
    return value > national ? t`${amount} peste media națională` : t`${amount} sub media națională`
  }

  const reading = useCountyReading()
  const { active, pointAt, figureRef } = reading
  const countyAt = (code: string): CountyMark => {
    const index = indexOf.get(code)
    const readingName = countyLabel(code)
    if (index === undefined) return { name: readingName, hoverOnly: true }
    const county = values[index]!
    const step = scale.classAt(index)
    const drawn = step === null ? null : scale.classes[step]
    const name = [
      `${readingName}: ${withUnit(county.value)}`,
      t`locul ${rank.get(code) ?? '—'} din ${values.length}`,
      ...(layer.national !== null ? [againstAverage(county.value, layer.national)] : []),
    ].join(', ')
    return { name: linkOf && definition.open ? `${name}. ${definition.open}` : name, readingName, fillClass: drawn?.fill, opacity: drawn?.opacity, onDark: drawn?.onDark }
  }
  const swatchOf = (county: StatisticsHubCountyValue) => {
    const step = scale.classAt(indexOf.get(county.code)!)
    const drawn = step === null ? null : scale.classes[step]!
    return { className: drawn?.swatch ?? 'bg-muted', opacity: drawn?.opacity ?? 1 }
  }
  const renderReading = (code: string, held: boolean) => {
    const activeCounty = values[indexOf.get(code) ?? -1]
    if (!activeCounty) return <>
      <p className="text-sm font-medium leading-snug text-foreground">{countyLabel(code)}</p>
      <p className="mt-1 text-muted-foreground">{layer.period ? t`Fără valoare în ${layer.period}` : t`Fără valoare`}</p>
    </>
    return <>
      <p className="text-sm font-medium leading-snug text-foreground">{countyLabel(activeCounty.code)}</p>
      <p className="mt-1.5">
        <span className="text-lg font-semibold tabular-nums tracking-tight text-foreground">{figure(activeCounty.value)}</span>{' '}
        <span className="text-muted-foreground">
          {percent || !unit ? '' : `${unitFor(activeCounty.value)} `}
          {layer.period ? t`în ${layer.period}` : ''}
        </span>
      </p>
      <p className="text-muted-foreground">
        {t`locul ${rank.get(activeCounty.code) ?? '—'} din ${values.length}`}
        {layer.national !== null ? ` · ${againstAverage(activeCounty.value, layer.national)}` : ''}
      </p>
      {layer.national !== null ? (
        <dl className="mt-1.5 grid grid-cols-[1fr_auto] gap-x-4 border-t pt-1.5">
          <dt className="text-muted-foreground">{t`Media națională`}</dt>
          <dd className="text-right tabular-nums text-foreground">{withUnit(layer.national)}</dd>
        </dl>
      ) : null}
      {!held && linkOf && definition.open ? (
        // What a click opens, where it is not the county's own data: the pointer's reader sees it before clicking.
        <p className="mt-2 border-t pt-2 text-muted-foreground">{definition.open} →</p>
      ) : null}
      {held && linkOf ? (
        <p className="mt-2 border-t pt-2">
          <Link {...linkOf(activeCounty.code)} className="font-medium text-primary underline-offset-4 hover:underline">
            {definition.open ?? t`Deschide datele județului`} →
          </Link>
          <span className="block text-muted-foreground">{t`sau atinge-l încă o dată pe hartă`}</span>
        </p>
      ) : null}
    </>
  }

  return (
    <div className={cn(list && 'mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8')}>
      {/* The map stays in view beside the full list of 42, where the window is tall enough to hold all of it (legend included). */}
      <div
        ref={figureRef}
        className={
          list
            ? 'min-w-0 lg:top-16 lg:col-span-7 lg:self-start lg:[@media(min-height:42rem)]:sticky'
            : // Alone, the map as tall as a window holds; its legend in the room beside it.
              'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,52rem)_minmax(16rem,1fr)] lg:gap-10'
        }
        data-reveal
      >
        <CountyChoropleth geometry={shapes} label={legendTitle} reading={reading} countyAt={countyAt} variant="hub"
          renderReading={renderReading} countyLink={linkOf} fallback={geo.fallback} />
        <div className={list ? 'mt-6 space-y-6' : 'min-w-0 max-w-md space-y-6 lg:self-end'}>
          <ColourLegend
            title={legendTitle}
            unit={percent ? '' : ownUnit}
            format={bound}
            scale={scale}
            figures={{ values: values.map((county) => county.value), national: layer.national, counties: {} }}
            active={active ? indexOf.get(active) ?? null : null}
            county={null}
            keys={{
              noData: layer.missingCounties.length,
              territoryLevel: 'county',
              // Named where few: a hatched county can be neither focused nor tapped. Past five, the count.
              ...(layer.missingCounties.length <= 5
                ? { noDataNames: layer.missingCounties.map((code) => countyNameRo(code) ?? code).sort((a, b) => a.localeCompare(b, 'ro')) }
                : {}),
            }}
            {...(layer.national !== null
              ? {
                  reference: {
                    value: layer.national,
                    label: t`Media națională ${figure(layer.national)}`,
                    // Sides only where the colours part at the average; on the ramp it is a mark among the steps.
                    ...(definition.ramp === 'steps' ? {} : { sides: { below: t`sub medie`, above: t`peste medie` } }),
                  },
                }
              : {})}
          />
          {definition.caveat || definition.source ? (
            <p className="text-xs leading-relaxed text-muted-foreground" data-source-line>
              {definition.caveat} {definition.source}
            </p>
          ) : null}
        </div>
      </div>
      {list ? (
        <div className="min-w-0 lg:col-span-5 lg:col-start-8" data-reveal>
          <HubCountyRank
            layer={layer}
            unit={unit}
            activeCode={active ?? undefined}
            onActiveChange={pointAt}
            swatchOf={swatchOf}
            countyLink={linkOf}
            {...(definition.open ? { open: definition.open } : {})}
          />
        </div>
      ) : null}
    </div>
  )
}
