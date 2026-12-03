import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMapGeometry, type useLocalityTable } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { localityRows, type LocalityMeasure } from '../lib/locality-map'
import { shareLabel } from '../lib/lines'
import { NOT_SHADED, SHADES, SHADE_SWATCHES } from '../lib/map-shades'
import { shadeOf } from '../lib/party-map'
import { CountyPlacesShapes, MapLegend, MapTable, type MapCell } from './harta-maps'
import { countyName, shareSteps, stateOf } from './harta-shared'

type TableRow = { readonly siruta: string; readonly name: string; readonly county?: string; readonly mapped: boolean; readonly cells: string[] }

function LocalityTable({ rows, columns, title }: { readonly rows: readonly TableRow[]; readonly columns: readonly string[]; readonly title: string }) {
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
    <MapTable open summary={t`Toate localitățile`} caption={title} columns={columns} rows={filtered.slice(0, limit).map((row) => ({
      key: row.siruta, cells: row.cells, name: row.mapped ? <Link to="/alegeri/loc/$siruta" params={{ siruta: row.siruta }} preload={false} className="underline underline-offset-2">{row.name}</Link> : row.name,
    }))} />
    {filtered.length > limit && <button className="min-h-11 rounded-md border px-3 text-sm" onClick={() => setLimit(limit + 120)}>{t`Arată mai multe localități`}</button>}
  </>
}

export function LocalityMeasureMap({ query, measure, county, title }: {
  readonly query: ReturnType<typeof useLocalityTable>
  readonly measure: LocalityMeasure
  readonly county?: string
  readonly title: string
}) {
  const format = useAnalyticsFormat()
  const geometry = useMapGeometry()
  const state = stateOf([query], t`Nu am putut citi localitățile.`)
  if (state || !query.data) return <>{state}</>
  const rows = localityRows(query.data, measure)
  const geo = geometry.data
  const outlines = new Map(geo?.siruta.flatMap((code, i) => !county || geo.county[i] === county ? [[code, { name: geo.name[i], county: geo.county[i] }] as const] : []) ?? [])
  const gap = measure.kind === 'gap'
  const turnout = measure.kind === 'turnout'
  const number = (v: number | null) => v == null ? '—' : format.n(v)
  const values = rows.flatMap(({ siruta, value }) => outlines.has(siruta) && value !== null ? [value] : [])
  const steps = values.length && !gap ? shareSteps(values, format.pct) : null
  const gapLegend = [t`40 de puncte sau mai mult`, t`20–40 puncte`, t`10–20 puncte`, t`5–10 puncte`, t`sub 5 puncte`]
  const legend = gap ? gapLegend.map((text, i) => ({ swatch: SHADE_SWATCHES[i], text })) : steps?.legend ?? []
  const cells = new Map<string, MapCell>()
  const table = new Map<string, TableRow>()
  const metric = gap ? t`Diferența` : turnout ? t`Prezență` : t`Partea din voturi`
  const columns = [t`Localitate`, metric, ...(turnout ? [t`Au votat`, t`Înscriși pe liste`] : gap ? [t`Diferența în voturi`] : [t`Voturi`, t`Voturi valabile`])]
  const ordered = rows.sort((a, b) => {
    if (a.value === null && b.value === null) return a.name.localeCompare(b.name, 'ro')
    if (a.value === null) return 1
    if (b.value === null) return -1
    return gap ? a.value - b.value : b.value - a.value
  })
  for (const row of ordered) {
    const { value } = row
    const text = gap ? (row.annulled ? t`scrutin anulat` : row.tied ? t`egalitate` : row.single ? t`un singur candidat` : value === null ? '—' : t`${format.n(value)} puncte`)
      : value === null ? '—' : row.basis ? shareLabel(format.pct(value, 1), row.basis) : format.pct(value, 2)
    const label = gap && row.names && !row.annulled ? `${row.names} · ${text}` : text
    const shade = gap && row.tied && !row.annulled ? 4 : value === null ? undefined : gap ? [40, 20, 10, 5].filter((edge) => value < edge).length : shadeOf(value, steps?.edges ?? [])
    cells.set(row.siruta, { label: `${row.name}: ${label}`, className: shade === undefined ? (gap && row.names && !row.annulled ? NOT_SHADED : undefined) : SHADES[shade] })
    table.set(row.siruta, { siruta: row.siruta, name: row.name, county: row.county ?? undefined, mapped: outlines.has(row.siruta), cells: [label, ...(turnout ? [number(row.voted), number(row.registered)] : gap ? [row.annulled ? '—' : number(row.marginVotes)] : [number(row.votes), number(row.valid)])] })
  }
  const drawable = county !== 'B' || rows.some((row) => outlines.has(row.siruta) && row.value !== null)
  if (geo && !drawable) {
    // The full roster also includes the city itself when only sectors returned figures.
    const emptyCity = rows.find((row) => outlines.has(row.siruta))
    if (emptyCity && emptyCity.votes === null && emptyCity.valid === null && emptyCity.voted === null && emptyCity.registered === null && !emptyCity.names) table.delete(emptyCity.siruta)
  }
  if (drawable) {
    for (const [siruta, outline] of outlines) {
      if (!cells.has(siruta)) cells.set(siruta, { label: `${outline.name}: —` })
      if (!table.has(siruta)) table.set(siruta, { siruta, ...outline, mapped: true, cells: columns.slice(1).map(() => '—') })
    }
  }
  if (!county) {
    columns.push(t`Județ`)
    for (const row of table.values()) row.cells.push(row.county ? countyName(row.county) : '—')
  }
  return <div className="space-y-4">
    <h3 className="text-lg font-semibold">{title}</h3>
    {!geo ? stateOf([geometry], t`Nu am putut citi harta.`) : drawable ? <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
      <CountyPlacesShapes geometry={geo} county={county} cells={cells} label={title} />
      <MapLegend steps={legend} extra={gap ? [t`gri: un singur candidat sau diferența nu e în date`, t`punctat: nu e în date`] : [t`punctat: nu e în date`]} />
    </div> : <p>{t`Sectoarele Bucureștiului apar în tabel.`}</p>}
    <LocalityTable key={title + (county ?? '')} rows={[...table.values()]} columns={columns} title={title} />
  </div>
}
