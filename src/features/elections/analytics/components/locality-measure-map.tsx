import { t } from '@lingui/core/macro'
import { useRef } from 'react'
import type { UatMapControls } from '@/components/maps/uat/uat-choropleth'
import { useMapGeometry, type useLocalityTable } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { localityRanks, localityRows, type LocalityMeasure } from '../lib/locality-map'
import { shareLabel } from '../lib/lines'
import { NOT_SHADED, SHADES, SHADE_SWATCHES } from '../lib/map-shades'
import { shadeOf } from '../lib/party-map'
import { MapLegend } from './harta-maps'
import { CountyPlacesShapes, LocalityTable, type LocalityMapRow } from './county-places-shapes'
import { countyName, shareSteps, stateOf } from './harta-shared'

export function LocalityMeasureMap({ query, measure, county, title, onCounty, issueDescriptions }: {
  readonly query: ReturnType<typeof useLocalityTable>
  readonly measure: LocalityMeasure
  readonly county?: string
  readonly issueDescriptions: ReadonlyMap<string, string>
  readonly onCounty: (county: string) => void
  readonly title: string
}) {
  const controls = useRef<UatMapControls>(null)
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
  const table = new Map<string, LocalityMapRow>()
  const ranks = localityRanks(rows.filter((row) => outlines.has(row.siruta) && !row.annulled), gap)
  const rankText = (ranks: ReadonlyMap<string, number> | undefined, code: string) => {
    const rank = ranks?.get(code)
    return ranks && rank ? t`locul ${rank} din ${ranks.size}` : '—'
  }
  const hasNotes = rows.some((row) => row.unchecked || row.annulled || row.partial || row.provisional || row.issues.length || row.basis === 'published')
  const metric = gap ? t`Diferența` : turnout ? t`Prezență` : t`Partea din voturi`
  const columns = [t`Localitate`, metric, ...(turnout ? [t`Au votat`, t`Înscriși pe liste`] : gap ? [t`Diferența în voturi`, t`Voturile primului clasat`, t`Voturile celui de-al doilea clasat`, t`Voturi valabile`]
    : [t`Voturi`, t`Voturi valabile`, ...(measure.kind === 'power' ? [t`Total voturi raportate`] : [])]),
    t`Locul în județ`, ...(!county ? [t`Locul în țară`] : []), ...(hasNotes ? [t`Precizări`] : []), ...(!county ? [t`Județ`] : [])]
  const ordered = rows.sort((a, b) => {
    if (a.value === null && b.value === null) return a.name.localeCompare(b.name, 'ro')
    if (a.value === null) return 1
    if (b.value === null) return -1
    return gap ? a.value - b.value : b.value - a.value
  })
  for (const row of ordered) {
    const { value } = row
    const valueText = value === null ? undefined : gap ? t`${format.n(value)} puncte` : format.pct(value, turnout ? 2 : 1)
    const text = gap ? (row.annulled ? t`scrutin anulat` : row.tied ? t`egalitate` : row.single ? t`un singur candidat` : valueText ?? '—')
      : valueText && row.basis ? shareLabel(valueText, row.basis) : valueText ?? '—'
    const label = gap && row.names && !row.annulled ? `${row.names} · ${text}` : text
    const shade = gap && row.tied && !row.annulled ? 4 : value === null ? undefined : gap ? [40, 20, 10, 5].filter((edge) => value < edge).length : shadeOf(value, steps?.edges ?? [])
    const counts = turnout ? [row.voted, row.registered] : gap ? [row.marginVotes, row.leaderVotes, row.runnerVotes, row.valid].map((v) => row.annulled ? null : v)
      : [row.votes, row.valid, ...(measure.kind === 'power' ? [row.reported] : [])]
    const notes = [
      ...(row.basis === 'published' ? [t`Pondere publicată`] : []),
      ...(row.annulled ? [t`scrutin anulat`] : []),
      ...(row.unchecked ? [t`Cifre neverificate integral`] : []),
      ...row.issues.map((code) => issueDescriptions.get(code) ?? code),
      ...(row.partial ? [t`Date parțiale`] : []),
      ...(row.provisional ? [t`date provizorii`] : []),
    ]
    table.set(row.siruta, {
      siruta: row.siruta, name: row.name, county: row.county ?? undefined, mapped: outlines.has(row.siruta),
      shade: shade === undefined ? (gap && row.names && !row.annulled ? NOT_SHADED : undefined) : SHADES[shade],
      valueText,
      cells: [label, ...counts.map(number), rankText(ranks.counties.get(row.county ?? ''), row.siruta),
        ...(!county ? [rankText(ranks.country, row.siruta)] : []), ...(hasNotes ? [notes.join(' · ') || '—'] : []), ...(!county ? [row.county ? countyName(row.county) : '—'] : [])],
    })
  }
  const drawable = county !== 'B' || rows.some((row) => outlines.has(row.siruta) && row.value !== null)
  if (geo && !drawable) {
    // The full roster also includes the city itself when only sectors returned figures.
    const emptyCity = rows.find((row) => outlines.has(row.siruta))
    if (emptyCity) {
      if (emptyCity.votes === null && emptyCity.valid === null && emptyCity.voted === null && emptyCity.registered === null && !emptyCity.names) table.delete(emptyCity.siruta)
      else table.set(emptyCity.siruta, { ...table.get(emptyCity.siruta)!, mapped: false })
    }
  }
  if (drawable) {
    for (const [siruta, outline] of outlines) {
      if (!table.has(siruta)) table.set(siruta, { siruta, ...outline, mapped: true, cells: columns.slice(1).map((_, i) => !county && i === columns.length - 2 ? countyName(outline.county) : '—') })
    }
  }
  const mapRows = [...table.values()]
  return <div className="space-y-4">
    <h3 className="text-lg font-semibold">{title}</h3>
    {!geo ? stateOf([geometry], t`Nu am putut citi harta.`) : drawable ? <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
      <CountyPlacesShapes geometry={geo} county={county} rows={mapRows} columns={columns} label={title} controls={controls} onCounty={onCounty} />
      <MapLegend steps={legend} extra={gap ? [t`gri: un singur candidat sau diferența nu e în date`, t`punctat: nu e în date`] : [t`punctat: nu e în date`]} />
    </div> : <p>{t`Sectoarele Bucureștiului apar în tabel.`}</p>}
    <LocalityTable key={title + (county ?? '')} controls={controls} rows={mapRows} columns={columns} title={title} />
  </div>
}
