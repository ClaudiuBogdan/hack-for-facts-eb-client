import { useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { CountyChoropleth, type CountyMark } from '@/components/maps/county/county-choropleth'
import { useCountyDragGuard } from '@/components/maps/county/use-county-drag-guard'
import { useCountyReading } from '@/components/maps/county/use-county-reading'
import { countyNameRo } from '@/lib/territory-counties'
import { describeAgainstNational } from '../../lib/change'
import { STEP_FILL, STEP_STROKE, STEP_TEXT } from '../../lib/county-map'
import { formatHubPeriod } from '../../lib/period'
import { formatHubValue } from '../../lib/units'
import { CountyMapFrame, type CountyDrawingProps, type CountyMapProps } from './county-map-frame'

export type { CountyMapSelection } from '@/components/maps/county/county-choropleth'

export function CountyMap(props: CountyMapProps) {
  return <CountyMapFrame {...props} loadedDrawing={CountyMapDrawing} />
}

export function CountyMapDrawing(props: CountyDrawingProps) {
  const { layer, selection, scale, digits, geometry, fallback, legend } = props
  const reading = useCountyReading(props)
  const { handlers: toggleDragGuard } = useCountyDragGuard()
  const counties = useMemo(() => {
    const ranked = [...layer.values].sort((a, b) => b.value - a.value)
    return new Map(ranked.map((county, index) => [county.code, { ...county, rank: index + 1 }]))
  }, [layer.values])
  if (!geometry) return fallback
  const period = layer.period ? formatHubPeriod(layer.period) : ''
  const total = layer.values.length
  const format = (value: number) => {
    const { value: formatted, unit } = formatHubValue(value, layer.unit, layer.unitLabel, { digits })
    return unit ? `${formatted} ${unit}` : formatted
  }
  const countyAt = (code: string): CountyMark => {
    const county = counties.get(code)
    if (!county) {
      const name = countyNameRo(code) ?? code
      return { name: t`${name}: fără valoare`, readingName: name, labelClass: 'fill-muted-foreground', labelHalo: 'stroke-muted' }
    }
    const step = scale.stepOf(county.value)
    return {
      name: `${county.name}: ${format(county.value)}`,
      readingName: county.name,
      fillClass: STEP_FILL[step],
      labelClass: STEP_TEXT[step],
      labelHalo: STEP_STROKE[step],
      selectable: true,
    }
  }
  const renderReading = (code: string, held: boolean) => {
    const county = counties.get(code)
    if (!county)
      return (
        <>
          <p className="text-sm font-medium">{countyNameRo(code) ?? code}</p>
          <p className="mt-1 text-muted-foreground">
            <Trans>Fără valoare pentru {period}</Trans>
          </p>
        </>
      )
    const { rank } = county
    const note = layer.national === null ? null : describeAgainstNational(county.value, layer.national, layer.unit, layer.unitLabel, digits)
    const checked = selection.colors.has(code)
    return (
      <>
        <p className="text-sm font-medium">{t`${county.name} · locul ${rank} din ${total}`}</p>
        <p className="mt-1 text-lg font-semibold tabular-nums">{format(county.value)}</p>
        {note && <p className="text-muted-foreground">{note}</p>}
        {checked && (
          <p className="mt-1 inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ backgroundColor: selection.colors.get(code) }} aria-hidden="true" />
            <Trans>în comparație</Trans>
          </p>
        )}
        {held ? (
          <button
            type="button"
            {...toggleDragGuard}
            disabled={!checked && !selection.canAdd}
            onClick={() => selection.onToggle(code)}
            className="mt-2 block min-h-11 w-full rounded-sm border px-3 font-medium text-foreground hover:bg-muted disabled:text-muted-foreground"
          >
            {checked ? t`Scoate ${county.name} din comparație` : selection.canAdd ? t`Adaugă` : t`comparația e plină`}
          </button>
        ) : (
          !checked && <p className="mt-1 text-muted-foreground">{selection.canAdd ? t`apasă ca să-l adaugi` : t`comparația e plină`}</p>
        )}
      </>
    )
  }
  return (
    <CountyChoropleth
      geometry={geometry}
      label={legend}
      reading={reading}
      countyAt={countyAt}
      selection={selection}
      renderReading={renderReading}
    />
  )
}
