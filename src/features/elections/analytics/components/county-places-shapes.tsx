import { useMemo, useState, type ReactNode, type RefObject } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import type { UatMapGeometry } from '@/components/maps/uat/uat-map-geometry'
import { UatChoropleth, type UatMapControls } from '@/components/maps/uat/uat-choropleth'
import { classLayers } from '@/components/maps/uat/uat-map-layers'
import { MapTable } from './harta-maps'

export interface LocalityMapRow {
  readonly siruta: string
  readonly name: string
  readonly county?: string
  readonly mapped: boolean
  readonly shade?: string
  readonly valueText?: string
  /** Formatted in table column order, including basis, counts and qualifications. */
  readonly cells: readonly ReactNode[]
}

type MapRef = RefObject<UatMapControls | null>

export function CountyPlacesShapes({ geometry, county, rows, columns, label, controls, onCounty }: {
  readonly geometry: UatMapGeometry
  readonly county?: string
  readonly rows: readonly LocalityMapRow[]
  readonly columns: readonly string[]
  readonly label: string
  readonly controls: MapRef
  readonly onCounty?: (code: string) => void
}) {
  const byCode = useMemo(() => new Map(rows.filter((r) => r.mapped).map((row) => [row.siruta, row])), [rows])
  const layers = useMemo(() => {
    const shades = [...new Set(rows.flatMap((row) => row.mapped && row.shade ? [row.shade] : []))]
    const steps = new Map(shades.map((shade, step) => [shade, step]))
    return classLayers({
      classes: shades.map((shade) => ({ fill: `${shade} stroke-background`, opacity: 1 })),
      classAt: (i) => steps.get(byCode.get(geometry.siruta[i]!)?.shade ?? '') ?? null,
    }, geometry.paths, county ? (i) => geometry.county[i] === county : undefined)
  }, [byCode, rows, county, geometry])
  return <UatChoropleth key={label + (county ?? '')} geometry={geometry} county={county} label={label} layers={layers} controls={controls} onCounty={onCounty}
    missingClass="fill-background stroke-muted-foreground [stroke-dasharray:2_1]"
    valueAt={(i) => byCode.get(geometry.siruta[i]!)?.valueText}
    nameAt={(i) => byCode.get(geometry.siruta[i]!)?.name ?? geometry.name[i]!}
    renderReading={(i, pinned) => {
      const siruta = geometry.siruta[i]!
      const row = byCode.get(siruta)
      return <>
        <p className="text-sm font-medium">{row?.name ?? geometry.name[i]}</p>
        {row ? row.cells.map((value, j) => <p key={j} className="tabular-nums">{columns[j + 1]}: {value}</p>) : <p>{t`Încă nu e în date`}</p>}
        {pinned && <Link to="/alegeri/loc/$siruta" params={{ siruta }} preload={false} className="mt-2 inline-block border-t pt-2 text-primary underline">
          {t`Pagina localității`} →
        </Link>}
      </>
    }} />
}

export function LocalityTable({ rows, columns, title, controls, open = true }: {
  readonly rows: readonly LocalityMapRow[]
  readonly columns: readonly string[]
  readonly title: string
  readonly controls: MapRef
  readonly open?: boolean
}) {
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(120)
  const search = filter.trim().toLocaleLowerCase('ro')
  const filtered = search ? rows.filter((row) => row.name.toLocaleLowerCase('ro').includes(search) || row.siruta.includes(search) || row.county?.toLowerCase() === search) : rows
  return <>
    <label className="flex flex-col items-start gap-1 text-sm">{t`Caută o localitate`}
      <input type="search" value={filter} onChange={(event) => {
        setFilter(event.target.value)
        setLimit(120)
      }} className="h-11 rounded-md border bg-background px-2" />
    </label>
    <MapTable open={open || !!search} summary={t`Toate localitățile`} caption={title} columns={columns} rows={filtered.slice(0, limit).map((row) => ({
      key: row.siruta, cells: row.cells, name: row.mapped ? <button className="text-left underline underline-offset-2"
        onFocus={() => controls.current?.preview(row.siruta)} onBlur={() => controls.current?.preview(null)}
        onClick={(event) => controls.current?.pin(row.siruta, event.currentTarget)}>{row.name}</button> : row.name,
    }))} />
    {filtered.length > limit && <button className="min-h-11 rounded-md border px-3 text-sm" onClick={() => setLimit(limit + 120)}>{t`Arată mai multe localități`}</button>}
  </>
}
