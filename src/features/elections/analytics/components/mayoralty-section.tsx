import { useCountyMapGeometry } from '@/components/maps/county/use-county-map-geometry'
import { t } from '@lingui/core/macro'
import { useRef } from 'react'
import type { UatMapControls } from '@/components/maps/uat/uat-choropleth'
import type { UatMapGeometry } from '@/components/maps/uat/uat-map-geometry'
import { DEFAULT_MAYORALTY_PAIR, isAvailableMayoraltyPair, MAYORALTY_PAIRS, type MayoraltyPair } from '@/schemas/elections-search'
import { useMapGeometry, useMayoralties } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { lineLabel } from '../lib/lines'
import { SHADES, SHADE_SWATCHES } from '../lib/map-shades'
import { isDerivedMayoraltyYear, keptShare, mayorFlows, type MayoraltyComparison, type MayoraltyNote, type MayoraltyPlace, type MayoraltyStatus } from '../lib/mayoralties'
import { shadeOf } from '../lib/party-map'
import { CountyPlacesShapes, LocalityTable, type LocalityMapRow } from './county-places-shapes'
import { MapLegend, MapTable } from './harta-maps'
import { HartaCountyMap, type CountyMapCell } from './harta-county-map'
import { countyCodes, countyName, shareSteps, stateOf } from './harta-shared'

const STATUS = {
  kept: { fill: 'fill-choropleth-5', swatch: 'bg-choropleth-5', label: () => t`Păstrată` },
  changed: { fill: 'fill-amber-500', swatch: 'bg-amber-500', label: () => t`Schimbată` },
  incomparable: { fill: 'fill-muted-foreground/40', swatch: 'bg-muted-foreground/40', label: () => t`Necomparabil` },
  missing: { fill: '', swatch: 'border border-dashed border-muted-foreground', label: () => t({ message: 'Lipsă', context: 'mayoralty status' }) },
} as const
const statusKeys = Object.keys(STATUS) as MayoraltyStatus[]
const NOTE = {
  'same-independent': {
    place: () => t`același candidat independent, reales`,
    count: (count: string) => t`Același candidat independent, reales: ${count}. Rămân la „Necomparabil”: „Păstrată” urmărește familia politică, nu persoana.`,
  },
  'ranking-withheld': {
    place: () => t`votul decisiv e în date, dar sursa nu identifică toți candidații, deci nu stabilim primul la voturi`,
    count: (count: string) => t`Fără clasament, pentru că la votul decisiv sursa nu identifică toți candidații: ${count}. Sunt numărate la „Lipsă”.`,
  },
} as const satisfies Record<MayoraltyNote, unknown>
const noteKeys = Object.keys(NOTE) as MayoraltyNote[]

function StatusMark({ status, detail }: { readonly status: MayoraltyStatus; readonly detail?: string }) {
  return (
    <>
      <span aria-hidden="true" className={`mr-1.5 inline-block size-2.5 rounded-[2px] ${STATUS[status].swatch}`} />
      {detail ? `${STATUS[status].label()} · ${detail}` : STATUS[status].label()}
    </>
  )
}

function situation(place: MayoraltyPlace) {
  const detail = [place.annulled ? t`scrutin anulat` : null, place.note ? NOTE[place.note].place() : null].filter(Boolean).join(' · ')
  return <StatusMark status={place.status} detail={detail} />
}

function countNotes(places: readonly MayoraltyPlace[], county?: string): Map<MayoraltyNote, number> {
  const counts = new Map<MayoraltyNote, number>()
  for (const place of places) if (place.note && (county === undefined || place.county === county)) counts.set(place.note, (counts.get(place.note) ?? 0) + 1)
  return counts
}
const yearLabel = (pair: MayoraltyPair) => pair.replace('-', ' → ')

function PairPicker({ pair, onPair }: { readonly pair: MayoraltyPair; readonly onPair: (pair: MayoraltyPair) => void }) {
  const options = isAvailableMayoraltyPair(pair) ? MAYORALTY_PAIRS : [...MAYORALTY_PAIRS, pair]
  return (
    <label className="flex flex-col items-start gap-1 text-sm">
      {t`Alegerile comparate`}
      <select className="h-11 rounded-md border bg-background px-2 text-base sm:text-sm" value={pair} onChange={(event) => onPair(event.target.value as MayoraltyPair)}>
        {options.map((key) => <option key={key} value={key}>{yearLabel(key)}</option>)}
      </select>
    </label>
  )
}

function Flows({ data }: { readonly data: MayoraltyComparison }) {
  const { n } = useAnalyticsFormat()
  const labels = new Map<string, string>([['ind', lineLabel('ind')], ['other', t`Alte`]])
  for (const { before, after } of data.places) {
    for (const winner of [before, after]) if (winner?.key && !labels.has(winner.key)) labels.set(winner.key, winner.label)
  }
  const rows = mayorFlows(data.places).map(({ from, to, status, count }) => ({
    key: JSON.stringify([from, to, status]), name: `${labels.get(from)} → ${labels.get(to)}`, cells: [<StatusMark key="status" status={status} />, n(count)],
  }))
  rows.push({ key: 'missing', name: '—', cells: [<StatusMark key="status" status="missing" />, n(data.totals.missing)] })
  return (
    <>
      <MapTable open summary={t`Fluxuri între alegeri`} caption={t`Numărul de primării pentru fiecare trecere`} columns={[t`De la → la`, t`Situație`, t`Primării`]} rows={rows} />
    </>
  )
}

function winnerLabel(winner: MayoraltyPlace['before']): string {
  if (!winner) return '—'
  return winner.key === 'ind' ? `${lineLabel('ind')} · ${winner.label}` : winner.label
}

function LocalMap({ data, geometry, county, pair }: {
  readonly data: MayoraltyComparison; readonly geometry: UatMapGeometry | undefined; readonly county: string; readonly pair: MayoraltyPair
}) {
  const controls = useRef<UatMapControls>(null)
  const columns = [t`Localitate`, ...pair.split('-').map((year) => isDerivedMayoraltyYear(year)
    ? t`Linia politică în ${year} (rezultat derivat din voturi)` : t`Linia câștigătoare în ${year}`), t`Situație`]
  const mapped = new Set(geometry?.siruta.filter((_, i) => geometry.county[i] === county))
  const rows: LocalityMapRow[] = data.places.map((place) => {
    return {
      siruta: place.siruta, name: place.name, mapped: !place.unmatched && mapped.has(place.siruta), shade: STATUS[place.status].fill,
      cells: [winnerLabel(place.before), winnerLabel(place.after), situation(place)],
    }
  })
  const served = new Set(rows.map((row) => row.siruta))
  geometry?.siruta.forEach((siruta, index) => {
    if (mapped.has(siruta) && !served.has(siruta)) rows.push({ siruta, name: geometry.name[index]!, mapped: true, cells: ['—', '—', <StatusMark key="status" status="missing" />] })
  })
  rows.sort((a, b) => a.name.localeCompare(b.name, 'ro'))
  const title = t`Primăriile din ${countyName(county)}, ${yearLabel(pair)}`
  return (
    <>
      {county !== 'B' && geometry && <CountyPlacesShapes geometry={geometry} county={county} rows={rows} columns={columns} label={title} controls={controls} />}
      {county !== 'B' && geometry && <MapLegend steps={statusKeys.map((key) => ({ swatch: STATUS[key].swatch, text: STATUS[key].label() }))} />}
      {county === 'B' && <p className="text-sm">{t`Sectoarele Bucureștiului apar în tabel.`}</p>}
      <LocalityTable key={title} open={!geometry || county === 'B'} title={title} columns={columns} rows={rows} controls={controls} />
    </>
  )
}

function NationalMap({ data, geometry, onCounty }: {
  readonly data: MayoraltyComparison; readonly geometry: ReturnType<typeof useCountyMapGeometry>; readonly onCounty: (code: string) => void
}) {
  const { pct, n } = useAnalyticsFormat()
  const cells = new Map<string, CountyMapCell>()
  const shares = [...data.counties.values()].map(keptShare).filter((share) => share !== null)
  const steps = shares.length ? shareSteps(shares, pct) : null
  const annulledCounts = new Map<string, number>()
  for (const place of data.places) {
    if (place.annulled && place.county) annulledCounts.set(place.county, (annulledCounts.get(place.county) ?? 0) + 1)
  }
  const codes = countyCodes(geometry.data)
  const rows = codes.map((code) => {
    const counts = data.counties.get(code)
    const share = keptShare(counts)
    const name = countyName(code)
    const shareLabel = share !== null ? pct(share) : counts?.incomparable ? t`fără primării comparabile` : t`nu e în date`
    if (counts) {
      const annulled = annulledCounts.get(code)
      const notes = countNotes(data.places, code)
      cells.set(code, {
        value: share,
        className: share !== null && steps ? SHADES[shadeOf(share, steps.edges)] : undefined,
        label: `${name}: ${shareLabel}`,
        details: [
          ...statusKeys.map((key) => `${STATUS[key].label()}: ${n(counts[key])}`),
          ...(annulled ? [t`Localități cu scrutin anulat în această comparație: ${n(annulled)}.`] : []),
          ...noteKeys.flatMap((key) => notes.get(key) ? [NOTE[key].count(n(notes.get(key) ?? 0))] : []),
        ],
      })
    }
    return { key: code, name, cells: [shareLabel, ...statusKeys.map((key) => counts ? n(counts[key]) : '—')] }
  })
  const caption = t`Ponderea primăriilor păstrate dintre cele comparabile`
  const legend = shares.length && shares.every((share) => share === shares[0])
    ? [{ swatch: SHADE_SWATCHES[4], text: pct(shares[0]) }]
    : steps?.legend ?? []
  return (
    <>
      <p className="text-sm">{caption}</p>
      <HartaCountyMap geometry={geometry} cells={cells} onActivate={onCounty} label={caption} />
      <MapLegend steps={legend} extra={[t`Punctat: fără primării comparabile sau fără date.`]} />
      <MapTable open={geometry.isError} summary={t`Toate județele`} caption={caption} columns={[t`Județ`, t`Pondere păstrată`, ...statusKeys.map((key) => STATUS[key].label())]} rows={rows} />
    </>
  )
}

function MayoraltyMap({ data, county, pair, localities, onCounty }: {
  readonly data: MayoraltyComparison; readonly county: string | undefined; readonly pair: MayoraltyPair; readonly localities: boolean; readonly onCounty: (code: string) => void
}) {
  const showGeometry = Boolean(county) && county !== 'B' && localities
  const geometry = useMapGeometry(showGeometry)
  const counties = useCountyMapGeometry({ enabled: !county })
  const state = stateOf(showGeometry ? [geometry] : [], t`Nu am putut citi harta.`)
  return (
    <>
      {state}
      {county && county !== 'B' && !localities && <button className="min-h-11 rounded-md border px-3 text-sm" onClick={() => onCounty(county)}>{t`Localități`}</button>}
      {county ? <LocalMap data={data} geometry={showGeometry ? geometry.data : undefined} county={county} pair={pair} /> : <NationalMap key={pair} data={data} geometry={counties} onCounty={onCounty} />}
    </>
  )
}

export function MayoraltySection({ section, county, localities, pair = DEFAULT_MAYORALTY_PAIR, onPair, onCounty }: {
  readonly section: 'primarii' | 'fluxuri'; readonly localities: boolean; readonly county: string | undefined; readonly pair: MayoraltyPair | undefined
  readonly onPair: (pair: MayoraltyPair) => void; readonly onCounty: (code: string) => void
}) {
  const query = useMayoralties(pair, county)
  const { n } = useAnalyticsFormat()
  const { data } = query
  const unavailable = !isAvailableMayoraltyPair(pair)
  const [year, secondDerivedYear] = pair.split('-').filter(isDerivedMayoraltyYear)
  const state = unavailable ? <p>{t`Încă nu e în date`}</p> : stateOf([query], t`Nu am putut citi rezultatele pentru primării.`)
  const annulled = data?.places.filter((place) => place.annulled).length ?? 0
  const notes = countNotes(data?.places ?? [])
  const noteLines = noteKeys.map((key) => notes.get(key) ? <p key={key} className="text-sm">{NOTE[key].count(n(notes.get(key) ?? 0))}</p> : null)
  return (
    <div className="space-y-4">
      <PairPicker pair={pair} onPair={onPair} />
      {year && <div className="space-y-1 text-sm">
        {pair === '2016-2024' && <p>{t`Comparația sare peste alegerile din 2020.`}</p>}
        <p>{secondDerivedYear
          ? t`Pentru 2020 și 2024 folosim „primul la voturi — ales după regula turului unic (derivat din voturi)”.`
          : t`Pentru ${year} folosim „primul la voturi — ales după regula turului unic (derivat din voturi)”.`}</p>
      </div>}
      {state}
      {!state && data && <>
        {section === 'primarii' ? <>
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            {statusKeys.map((key) => <div key={key}><dt className="text-sm text-muted-foreground"><StatusMark status={key} /></dt><dd className="text-xl tabular-nums">{n(data.totals[key])}</dd></div>)}
          </dl>
          {noteLines}
          <MayoraltyMap data={data} county={county} pair={pair} localities={localities} onCounty={onCounty} />
        </> : <><Flows data={data} />{noteLines}</>}
        {data.unmatched > 0 && <p className="text-sm">{t`Localități istorice fără corespondent în registrul actual, incluse la „Lipsă”: ${n(data.unmatched)}.`}</p>}
        {annulled > 0 && <p className="text-sm">{t`Localități cu scrutin anulat în această comparație: ${n(annulled)}.`}</p>}
      </>}
    </div>
  )
}
