import { useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { Link, type LinkOptions } from '@tanstack/react-router'
import { CountyChoropleth } from '@/components/maps/county/county-choropleth'
import { useCountyReading } from '@/components/maps/county/use-county-reading'
import type { CountyShapes } from '@/features/statistics/lib/county-shapes'
import { countyNameRo } from '@/lib/territory-counties'
import { SHADES } from '../lib/map-shades'
import type { MapCell } from './harta-maps'

/** One overview reading per county. A linked county also offers its destination on a pinned touch reading. */
export function ElectionCountyOverview({ geometry, label, cells }: {
  readonly geometry: CountyShapes
  readonly label: string
  readonly cells: ReadonlyMap<string, MapCell & { readonly link?: LinkOptions }>
}) {
  const reading = useCountyReading()
  const marks = useMemo(() => new Map(geometry.counties.map(({ code }) => {
    const cell = cells.get(code)
    const name = countyNameRo(code) ?? code
    return [code, {
      name: cell?.label ?? t`${name}: nu e în date`,
      readingName: name,
      fillClass: cell?.className,
      labelClass: cell?.labelClass,
      onDark: cell?.className === SHADES[3] || cell?.className === SHADES[4],
      link: cell?.link,
    }]
  })), [geometry, cells])
  return <CountyChoropleth
    geometry={geometry}
    label={label}
    reading={reading}
    countyAt={(code) => marks.get(code)!}
    countyLink={(code) => marks.get(code)?.link}
    missingClass="fill-background stroke-muted-foreground [stroke-dasharray:2_1]"
    renderReading={(code, held) => {
      const { name, link } = marks.get(code)!
      return <>
        <p className="text-sm font-medium leading-snug text-foreground">{name}</p>
        {held && link && <Link {...link} className="mt-2 block border-t pt-2 font-medium text-primary underline-offset-4 hover:underline">
          {t`Deschide localitățile pe hartă`} →
        </Link>}
      </>
    }}
  />
}
