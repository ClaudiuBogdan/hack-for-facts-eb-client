import { useContext, useEffect, useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { CountyChoropleth } from '@/components/maps/county/county-choropleth'
import { useCountyReading } from '@/components/maps/county/use-county-reading'
import { countyRanks } from '@/features/statistics/lib/county-map'
import type { useCountyMapGeometry } from '@/components/maps/county/use-county-map-geometry'
import type { MapCell } from './harta-maps'
import { CountyDrillFocus, countyName } from './harta-shared'
import type { ShareBasis } from '../lib/lines'
import { DIVERGING, SHADES } from '../lib/map-shades'

export interface CountyMapCell extends MapCell {
  /** A missing value has no place in the county ranking. */
  readonly value?: number | null
  readonly basis?: ShareBasis
  readonly details?: readonly string[]
}

/** The front door and the standalone referendum view retain their county overview until their own migration. */
export function HartaCountyMap({
  geometry,
  label,
  cells,
  chosen,
  onActivate,
}: {
  readonly geometry: ReturnType<typeof useCountyMapGeometry>
  readonly label: string
  readonly cells: ReadonlyMap<string, CountyMapCell>
  readonly chosen?: string
  readonly onActivate?: (code: string) => void
}) {
  const reading = useCountyReading()
  const drillFocus = useContext(CountyDrillFocus)
  const { frameRef } = reading
  useEffect(() => {
    if (!drillFocus?.current?.entered || !geometry.data) return
    const county = frameRef.current?.querySelector<SVGElement>(`[data-drill-county="${drillFocus.current.code}"]`)
    if (county) {
      drillFocus.current = null
      county.focus()
    }
  }, [drillFocus, frameRef, geometry.data])
  const activate = (code: string, input: 'keyboard' | 'pointer') => {
    if (drillFocus) drillFocus.current = input === 'keyboard' ? { code, entered: false } : null
    onActivate?.(code)
  }
  const ranks = useMemo(() => {
    const ranked = (geometry.data?.counties ?? []).flatMap(({ code }) => {
      const cell = cells.get(code)
      return cell?.value == null ? [] : [{ code, value: cell.value, basis: cell.basis }]
    })
    return countyRanks(new Set(ranked.map((county) => county.basis)).size > 1 ? [] : ranked)
  }, [cells, geometry.data])
  const readings = useMemo(
    () =>
      new Map(
        (geometry.data?.counties ?? []).map(({ code }) => {
          const cell = cells.get(code)
          const name = countyName(code)
          const summary = cell?.label ?? t`${name}: nu e în date`
          const rank = ranks.get(code)
          const details = [
            ...(cell?.details ?? []),
            ...(rank === undefined ? [] : [t`locul ${rank} din ${ranks.size}`]),
            ...(onActivate ? [] : [t`Această măsură este disponibilă numai pe județe.`]),
          ]
          const mark = {
            name: [summary, ...details].join(' · '),
            readingName: name,
            fillClass: cell?.className,
            onDark: cell?.className === SHADES[3] || cell?.className === SHADES[4],
            labelClass: cell?.className === DIVERGING[0] || cell?.className === DIVERGING[1] ? 'fill-foreground dark:fill-background' : undefined,
          }
          return [code, { summary, details, mark }]
        }),
      ),
    [geometry.data, cells, ranks, onActivate],
  )
  const map = (
    <CountyChoropleth
      geometry={geometry.data ?? null}
      minimumTargetPixels={24}
      label={label}
      chosen={chosen}
      reading={reading}
      onActivate={onActivate ? activate : undefined}
      missingClass="fill-background stroke-muted-foreground [stroke-dasharray:2_1]"
      countyAt={(code) => readings.get(code)!.mark}
      renderReading={(code) => {
        const { summary, details } = readings.get(code)!
        return (
          <>
            <p className="text-sm font-medium leading-snug text-foreground">{summary}</p>
            {details.map((detail) => (
              <p key={detail} className="mt-1 text-muted-foreground">
                {detail}
              </p>
            ))}
          </>
        )
      }}
    />
  )
  return (
    <div ref={reading.figureRef} className="relative min-w-0">
      {geometry.data ? map : geometry.fallback}
      {geometry.data && (
        <select
          aria-label={t`Alege un județ`}
          value={reading.pinned ?? ''}
          className="mt-2 h-11 max-w-full rounded-md border bg-background px-2 text-base"
          onChange={(event) => {
            const code = event.target.value
            if (onActivate && code) activate(code, 'keyboard')
            else {
              reading.pointAt()
              reading.setPinned(code || undefined)
            }
          }}
        >
          <option value="">{t`Alege un județ`}</option>
          {geometry.data.counties.map(({ code }) => (
            <option key={code} value={code}>{countyName(code)}</option>
          ))}
        </select>
      )}
    </div>
  )
}
