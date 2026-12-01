import { useId, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import type { UatMapGeometry } from '@/features/statistics/lib/uat-map-snapshot'
import { countyNameRo } from '@/lib/territory-counties'
import type { ElectionsMapBallotKey, ElectionsMapParty } from '@/schemas/elections-search'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { useChamberPlaces, useCountyMayorRaces, useCountyTurnout, useMapCounties, useMapGeometry, usePresidentMap } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { lineLabel, type Line } from '../lib/lines'
import { DIVERGING, DIVERGING_SWATCHES, NOT_SHADED, NO_CHANGE, NO_CHANGE_SWATCH, SHADES, SHADE_SWATCHES } from '../lib/map-shades'
import {
  DEFAULT_MAP_BALLOT,
  candidateOf,
  countyChangesOf,
  isPresidentBallot,
  presidentShare,
  divergingSteps,
  equalSteps,
  isNoChange,
  mapBallotLabel,
  mapLinesOf,
  placeShare,
  placeSuspect,
  placesDrawable,
  shadeOf,
  countyOutlines,
  type PlaceLines,
  type PresidentBallot,
} from '../lib/party-map'
import type { Race } from '../lib/races'
import { CountyPickerTiles } from './analytics-charts'
import { HartaBallotPicker } from './harta-ballot-picker'
import { CountyPlacesShapes, CountyShapesMap, MapLegend, MapTable, type MapCell } from './harta-maps'

/**
 * The Hartă view (owner, 29 November 2026; `docs/design/elections/pages.md`, Hartă): where each party is strong
 * (Putere), how its share moved at the Chamber from 2020 to 2024 (Schimbare), how turnout moved between the two
 * presidential rounds of 2025 (Prezență), and the gap between the two most voted for mayor inside a county
 * (Diferențe). The election (`alegere`) and the party (`partid`) are in the address; the county (`judet`) draws its
 * localities.
 *
 * Three ways a place has no shade, never confused: not served by the read („nu e în date", dashed), served but the
 * party did not run there („fără listă", grey), or a change that rounds to nothing (light grey). Every table lists
 * every county, the ones not served too.
 */

export type MapChoice = {
  readonly alegere: ElectionsMapBallotKey | undefined
  readonly partid: ElectionsMapParty | undefined
  /** A presidential round's candidate, by national place (1 = most voted). */
  readonly candidat: number | undefined
}

const SELECT = 'h-11 rounded-md border bg-background px-2 text-base text-foreground sm:h-9 sm:text-sm'
const pending = <div className="h-64 animate-pulse bg-muted/30" aria-hidden="true" />
const NOTE = 'text-sm text-muted-foreground'

/** The party drawn: the address's when the election names it, otherwise the election's most voted. */
function partyOf(lines: readonly Line[], partid: ElectionsMapParty | undefined): Line | undefined {
  return partid && lines.includes(partid) ? partid : lines[0]
}

/** When the address names a party the election has no line for, the map says which it draws instead. */
function PartySwap({ partid, line, election }: { readonly partid: ElectionsMapParty | undefined; readonly line: Line; readonly election: string }) {
  if (!partid || partid === line) return null
  return <p className={NOTE}>{t`${lineLabel(partid)} nu are o listă proprie la ${election}; harta arată ${lineLabel(line)}.`}</p>
}

function Picker({ label, value, options, onChange }: { readonly label: string; readonly value: string; readonly options: readonly (readonly [string, string])[]; readonly onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={SELECT}>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </div>
  )
}

/** Shares in five equal steps between the lowest and the highest place: the legend says what each spans. */
function shareSteps(values: readonly number[], pct: (value: number) => string) {
  const edges = equalSteps(values)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const bounds = [lo, ...edges, hi]
  return {
    edges,
    legend: SHADE_SWATCHES.map((swatch, index) => ({ swatch, text: t`${pct(bounds[index] ?? lo)} – ${pct(bounds[index + 1] ?? hi)}` })),
  }
}

/** A share as a table or a label says it: with the known-defect mark where a row behind it is SUSPECT. */
function shareText(place: PlaceLines, line: Line, pct: (value: number) => string): string {
  const share = placeShare(place, line)
  if (share === null) return t`fără listă`
  return placeSuspect(place, line) ? `${pct(share)} · ${t`defect cunoscut`}` : pct(share)
}

/** Share cells for a party over places: the shade, and the label with the share or why there is none. */
function shareCells(places: readonly PlaceLines[], line: Line, nameOf: (place: PlaceLines) => string, pct: (value: number) => string) {
  const values = places.flatMap((place) => {
    const share = placeShare(place, line)
    return share === null ? [] : [share]
  })
  const steps = values.length ? shareSteps(values, pct) : null
  const cells = new Map<string, MapCell>()
  for (const place of places) {
    const share = placeShare(place, line)
    const name = nameOf(place)
    if (share === null || !steps) cells.set(place.code, { className: NOT_SHADED, label: t`${name}: ${lineLabel(line)} fără listă aici` })
    else cells.set(place.code, { className: SHADES[shadeOf(share, steps.edges)] ?? SHADES[0], label: `${name}: ${lineLabel(line)} ${shareText(place, line, pct)}` })
  }
  return { cells, legend: steps?.legend ?? [] }
}

type Query = { readonly status: 'pending' | 'error' | 'success'; readonly refetch: () => unknown }

/** A failed read says so with a retry, never an empty map; a pending one holds the map's place. */
function stateOf(queries: readonly Query[], failure: string): ReactNode | null {
  const failed = queries.find((query) => query.status === 'error')
  if (failed) return <ElectionsLoadError onRetry={() => void failed.refetch()}>{failure}</ElectionsLoadError>
  if (queries.some((query) => query.status === 'pending')) return pending
  return null
}

const countyName = (code: string) => (code === 'B' ? 'București' : (countyNameRo(code) ?? code))

/** Every county the map draws, by name: the tables list all of them, a county not served included. */
const countyCodes = (geometry: UatMapGeometry) => Object.keys(geometry.counties).sort((a, b) => countyName(a).localeCompare(countyName(b), 'ro'))

type PutereProps = { readonly choice: MapChoice; readonly judet: string | undefined; readonly onChoice: (next: MapChoice) => void; readonly onJudet: (code: string | undefined) => void }

/** Putere: a party's share by county, or a presidential round's candidate's (owner, 30 November 2026). */
function Putere(props: PutereProps) {
  const { choice, onChoice } = props
  const ballot = choice.alegere ?? DEFAULT_MAP_BALLOT
  // One election switch above both kinds of map: turning from parties to a presidential round keeps it, and its focus.
  return (
    <div className="space-y-6">
      {/* A new election keeps the party, and drops the candidate: a place in one round is another person in the next. */}
      <HartaBallotPicker ballot={ballot} onBallot={(next) => onChoice({ alegere: next, partid: choice.partid, candidat: undefined })} />
      {isPresidentBallot(ballot) ? <PresidentPutere {...props} ballot={ballot} /> : <PartyPutere {...props} />}
    </div>
  )
}

/**
 * A presidential round: one candidate's share of the county's valid votes (owner, 30 November 2026: candidates named
 * as on the front door, the browser's read). The address holds the candidate's national place, never a name.
 */
function PresidentPutere({ ballot, choice, judet, onChoice, onJudet }: PutereProps & { readonly ballot: PresidentBallot }) {
  const format = useAnalyticsFormat()
  const map = usePresidentMap(ballot)
  const geometry = useMapGeometry()
  const pct = (value: number) => format.pct(value)
  const picked = map.data ? candidateOf(map.data, choice.candidat) : null
  const candidates = map.data?.candidates ?? []
  const pickers = (
    <div className="flex flex-col gap-4 sm:items-start">
      {picked && candidates.length ? (
        <Picker
          label={t`Candidatul`}
          value={String(picked.index + 1)}
          options={candidates.map((candidate, index) => [String(index + 1), candidate.label] as const)}
          onChange={(value) => onChoice({ ...choice, candidat: Number(value) })}
        />
      ) : null}
    </div>
  )
  const state = stateOf([map, geometry], t`Nu am putut citi harta.`)
  if (state || !map.data || !geometry.data || !picked) {
    return (
      <div className="space-y-6">
        {pickers}
        {state}
      </div>
    )
  }
  const candidate = candidates[picked.index]
  if (!candidate) {
    return (
      <div className="space-y-6">
        {pickers}
        <p className={NOTE}>{t`Niciun candidat în datele acestui tur.`}</p>
      </div>
    )
  }
  const shares = map.data.counties.flatMap((county) => {
    const share = presidentShare(county, picked.index)
    return share === null ? [] : [share]
  })
  const steps = shares.length ? shareSteps(shares, pct) : null
  const served = new Map(map.data.counties.map((county) => [county.code, county]))
  const shareAt = (code: string) => {
    const county = served.get(code)
    return county ? presidentShare(county, picked.index) : null
  }
  // A share with the known-defect mark where the candidate's row in the county is SUSPECT.
  const shareOf = (code: string, share: number) => (served.get(code)?.suspect[picked.index] ? `${pct(share)} · ${t`defect cunoscut`}` : pct(share))
  const cells = new Map<string, MapCell>()
  for (const county of map.data.counties) {
    const share = presidentShare(county, picked.index)
    const name = countyName(county.code)
    cells.set(
      county.code,
      share === null || !steps
        ? { className: NOT_SHADED, label: t`${name}: ${candidate.label} nu e în date aici` }
        : { className: SHADES[shadeOf(share, steps.edges)] ?? SHADES[0], label: `${name}: ${candidate.label} ${shareOf(county.code, share)}` },
    )
  }
  const rows = countyCodes(geometry.data).sort((a, b) => (shareAt(b) ?? -1) - (shareAt(a) ?? -1))
  const title = t`${candidate.label}, ${mapBallotLabel(ballot)}: partea din voturile valabile, pe județe`
  return (
    <div className="space-y-6">
      {pickers}
      {picked.swapped && choice.candidat !== undefined ? <p className={NOTE}>{t`Locul ${choice.candidat} nu există în acest tur; harta arată primul la voturi.`}</p> : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        <CountyShapesMap geometry={geometry.data} cells={cells} chosen={judet} onChoose={(code) => onJudet(code === judet ? undefined : code)} label={title} />
        <MapLegend steps={steps?.legend ?? []} extra={[t`gri: fără voturi în date pentru candidat`, t`punctat: nu e în date`]} />
      </div>
      <MapTable
        summary={t`Toate județele`}
        caption={title}
        columns={[t`Județ`, t`Partea din voturi`]}
        rows={rows.map((code) => {
          const share = shareAt(code)
          return { key: code, name: countyName(code), cells: [share === null ? t`nu e în date` : shareOf(code, share)] }
        })}
      />
      {judet ? <p className={NOTE}>{t`Localitățile unui județ se văd doar la Camera 2024: la celelalte alegeri, API-ul nu le dă pe județ.`}</p> : null}
    </div>
  )
}

/** One party's share of the valid votes by county; with a county chosen, its localities at the Chamber 2024. */
function PartyPutere({ choice, judet, onChoice, onJudet }: PutereProps) {
  const format = useAnalyticsFormat()
  const ballot = choice.alegere ?? DEFAULT_MAP_BALLOT
  const map = useMapCounties(isPresidentBallot(ballot) ? undefined : ballot)
  const geometry = useMapGeometry()
  const chamber = ballot === 'c2024'
  const places = useChamberPlaces(chamber ? judet : undefined)
  const pct = (value: number) => format.pct(value)
  const lines = map.data ? mapLinesOf(map.data) : []
  const line = partyOf(lines, choice.partid)
  // The election switch stays whatever the read does: a failed election can be left for another.
  const pickers = (
    <div className="flex flex-col gap-4 sm:items-start">
      {line ? (
        <Picker label={t`Partidul`} value={line} options={lines.map((key) => [key, lineLabel(key)] as const)} onChange={(value) => onChoice({ ...choice, partid: value as ElectionsMapParty })} />
      ) : null}
    </div>
  )
  const state = stateOf([map, geometry], t`Nu am putut citi harta.`)
  if (state || !map.data || !geometry.data) {
    return (
      <div className="space-y-6">
        {pickers}
        {state}
      </div>
    )
  }
  if (!line) {
    return (
      <div className="space-y-6">
        {pickers}
        <p className={NOTE}>{t`Niciun partid în datele acestei alegeri.`}</p>
      </div>
    )
  }
  const { cells, legend } = shareCells(map.data.counties, line, (place) => countyName(place.code), pct)
  const served = new Map(map.data.counties.map((county) => [county.code, county]))
  const rows = countyCodes(geometry.data)
    .map((code) => ({ code, county: served.get(code) }))
    .sort((a, b) => (b.county ? (placeShare(b.county, line) ?? -1) : -2) - (a.county ? (placeShare(a.county, line) ?? -1) : -2))
  return (
    <div className="space-y-6">
      {pickers}
      <PartySwap partid={choice.partid} line={line} election={mapBallotLabel(ballot)} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        <CountyShapesMap
          geometry={geometry.data}
          cells={cells}
          chosen={judet}
          onChoose={(code) => onJudet(code === judet ? undefined : code)}
          label={t`${lineLabel(line)}, ${mapBallotLabel(ballot)}: partea din voturile valabile, pe județe`}
        />
        <MapLegend steps={legend} extra={[t`gri: fără listă în județ`, t`punctat: nu e în date`]} />
      </div>
      <MapTable
        summary={t`Toate județele`}
        caption={t`${lineLabel(line)}, ${mapBallotLabel(ballot)}: partea din voturile valabile, pe județe`}
        columns={[t`Județ`, t`Partea din voturi`]}
        rows={rows.map(({ code, county }) => ({ key: code, name: countyName(code), cells: [county ? shareText(county, line, pct) : t`nu e în date`] }))}
      />
      {judet ? (
        chamber ? (
          <PlacesShare county={judet} line={line} places={places} geometry={geometry.data} />
        ) : (
          <p className={NOTE}>{t`Localitățile unui județ se văd doar la Camera 2024: la celelalte alegeri, API-ul nu le dă pe județ.`}</p>
        )
      ) : chamber ? (
        <p className={NOTE}>{t`Alege un județ pe hartă ca să-i vezi localitățile.`}</p>
      ) : null}
    </div>
  )
}

/** A county whose figures come by units the INS outlines do not draw (București by sector): the table alone, open. */
function NoOutlines({ name }: { readonly name: string }) {
  return <p className={NOTE}>{t`${name}: rezultatele vin pe unități care nu au contur separat pe hartă (sectoarele); cifrele lor sunt în tabel.`}</p>
}

function PlacesShare({
  county,
  line,
  places,
  geometry,
}: {
  readonly county: string
  readonly line: Line
  readonly places: ReturnType<typeof useChamberPlaces>
  readonly geometry: UatMapGeometry
}) {
  const format = useAnalyticsFormat()
  if (places.status === 'pending') return pending
  if (places.status === 'error') return <ElectionsLoadError onRetry={() => void places.refetch()}>{t`Nu am putut citi localitățile.`}</ElectionsLoadError>
  const pct = (value: number) => format.pct(value)
  const { cells, legend } = shareCells(places.data, line, (place) => place.name ?? place.code, pct)
  const name = countyName(county)
  const drawable = placesDrawable(geometry, county, cells.keys())
  const sorted = [...places.data].sort((a, b) => (placeShare(b, line) ?? -1) - (placeShare(a, line) ?? -1))
  return (
    <div className="space-y-4 border-t pt-6">
      <h3 className="text-lg font-semibold text-foreground">{t`${name}, pe localități: ${lineLabel(line)}, Camera 2024`}</h3>
      {drawable ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
          <CountyPlacesShapes geometry={geometry} county={county} cells={cells} label={t`${lineLabel(line)}, Camera 2024: partea din voturile valabile, în localitățile din ${name}`} />
          <MapLegend steps={legend} extra={[t`pașii: doar localitățile din ${name}`, t`punctat: nu e în date`]} />
        </div>
      ) : (
        <NoOutlines name={name} />
      )}
      <MapTable
        open={!drawable}
        summary={t`Toate localitățile din ${name}`}
        caption={t`${lineLabel(line)}, Camera 2024: partea din voturile valabile, în localitățile din ${name}`}
        columns={[t`Localitate`, t`Partea din voturi`]}
        rows={[
          ...sorted.map((place) => ({ key: place.code, name: place.name ?? place.code, cells: [shareText(place, line, pct)] })),
          // The localities the map draws dashed: in the table too, as not in the data.
          ...(drawable ? countyOutlines(geometry, county).filter((outline) => !cells.has(outline.code)) : []).map((outline) => ({ key: outline.code, name: outline.name, cells: [t`nu e în date`] })),
        ]}
      />
    </div>
  )
}

/** A change's shade: none for a change that shows as 0.0 points, otherwise its side and size. */
const changeClass = (delta: number, edges: readonly number[]) => (isNoChange(delta) ? NO_CHANGE : (DIVERGING[shadeOf(delta, edges)] ?? DIVERGING[3]))

/** A change either way, on a map: the legend in points, three steps each side, only the steps a place falls in. */
function changeLegend(deltas: readonly number[], points: (value: number) => string) {
  const moved = deltas.filter((delta) => !isNoChange(delta))
  const edges = divergingSteps(moved)
  const most = Math.max(0, ...moved.map(Math.abs))
  const bounds = [-most, ...edges, most]
  const used = new Set(moved.map((delta) => shadeOf(delta, edges)))
  return {
    edges,
    legend: [
      ...DIVERGING_SWATCHES.flatMap((swatch, index) => (used.has(index) ? [{ swatch, text: t`${points(bounds[index] ?? 0)} – ${points(bounds[index + 1] ?? 0)}` }] : [])),
      ...(moved.length < deltas.length ? [{ swatch: NO_CHANGE_SWATCH, text: t`fără schimbare (0,0 pp)` }] : []),
    ],
  }
}

/** Schimbare: a party's change in share at the Chamber, 2020 to 2024, by county. */
function Schimbare({ choice, onChoice }: { readonly choice: MapChoice; readonly onChoice: (next: MapChoice) => void }) {
  const format = useAnalyticsFormat()
  const before = useMapCounties('c2020')
  const after = useMapCounties('c2024')
  const geometry = useMapGeometry()
  const state = stateOf([before, after, geometry], t`Nu am putut citi harta.`)
  if (state || !before.data || !after.data || !geometry.data) return <>{state}</>
  const lines = [...new Set([...mapLinesOf(after.data), ...mapLinesOf(before.data)])]
  const line = partyOf(lines, choice.partid)
  if (!line) return <p className={NOTE}>{t`Niciun partid în date.`}</p>
  const changes = new Map(countyChangesOf(before.data, after.data, line).map((change) => [change.code, change]))
  const deltas = [...changes.values()].flatMap((change) => (change.delta === null ? [] : [change.delta]))
  const { edges, legend } = changeLegend(deltas, format.points)
  const cells = new Map<string, MapCell>()
  for (const change of changes.values()) {
    const name = countyName(change.code)
    const mark = change.suspect ? ` · ${t`defect cunoscut`}` : ''
    if (!change.served.before || !change.served.after) continue
    if (change.delta !== null) cells.set(change.code, { className: changeClass(change.delta, edges), label: `${name}: ${lineLabel(line)} ${format.points(change.delta)}${mark}` })
    else if (change.before !== null) cells.set(change.code, { className: NOT_SHADED, label: t`${name}: ${lineLabel(line)} doar în 2020` })
    else if (change.after !== null) cells.set(change.code, { className: NOT_SHADED, label: t`${name}: ${lineLabel(line)} nou în 2024` })
    else cells.set(change.code, { className: NOT_SHADED, label: t`${name}: ${lineLabel(line)} fără listă în niciun an` })
  }
  const share = (served: boolean, value: number | null, suspect: boolean) =>
    !served ? t`nu e în date` : value === null ? t`fără listă` : suspect ? `${format.pct(value)} · ${t`defect cunoscut`}` : format.pct(value)
  const rows = countyCodes(geometry.data)
    .map((code) => ({ code, change: changes.get(code) }))
    .sort((a, b) => (b.change?.delta ?? -Infinity) - (a.change?.delta ?? -Infinity))
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-4">
        <Picker label={t`Partidul`} value={line} options={lines.map((key) => [key, lineLabel(key)] as const)} onChange={(value) => onChoice({ ...choice, partid: value as ElectionsMapParty })} />
      </div>
      <PartySwap partid={choice.partid} line={line} election={t`Camera 2020 și 2024`} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        <CountyShapesMap geometry={geometry.data} cells={cells} label={t`${lineLabel(line)}, Camera: schimbarea părții din voturi, 2020–2024, pe județe`} />
        <MapLegend steps={legend} extra={[t`chihlimbar: a pierdut; albastru: a câștigat`, t`gri: fără listă într-unul din ani sau în amândoi`, t`punctat: nu e în date`]} />
      </div>
      <MapTable
        summary={t`Toate județele`}
        caption={t`${lineLabel(line)}, Camera: partea din voturi în 2020 și 2024, pe județe`}
        columns={[t`Județ`, '2020', '2024', t`Schimbare`]}
        rows={rows.map(({ code, change }) => ({
          key: code,
          name: countyName(code),
          cells: [
            share(change?.served.before ?? false, change?.before ?? null, change?.suspectBefore ?? false),
            share(change?.served.after ?? false, change?.after ?? null, change?.suspectAfter ?? false),
            change?.delta == null ? '—' : `${format.points(change.delta)}${change.suspect ? ` · ${t`defect cunoscut`}` : ''}`,
          ],
        }))}
      />
    </div>
  )
}

/** Prezență: how turnout moved between the two presidential rounds of 2025, by county, from the rates the API serves. */
function PrezentaChange() {
  const format = useAnalyticsFormat()
  const counties = useCountyTurnout()
  const geometry = useMapGeometry()
  const state = stateOf([counties, geometry], t`Nu am putut citi prezența pe județe.`)
  if (state || !counties.data || !geometry.data) return <>{state}</>
  const first = new Map((counties.data.days.p2025a?.rates ?? []).map((county) => [county.code, county.rate]))
  const second = new Map((counties.data.days.p2025b?.rates ?? []).map((county) => [county.code, county.rate]))
  const rows = countyCodes(geometry.data).map((code) => {
    const before = first.get(code)
    const after = second.get(code)
    return { code, before, after, delta: before !== undefined && after !== undefined ? after - before : undefined }
  })
  const { edges, legend } = changeLegend(
    rows.flatMap((row) => (row.delta === undefined ? [] : [row.delta])),
    format.points,
  )
  const cells = new Map<string, MapCell>(
    rows.flatMap((row) =>
      row.delta === undefined || row.before === undefined || row.after === undefined
        ? []
        : [[row.code, { className: changeClass(row.delta, edges), label: `${countyName(row.code)}: ${format.pct(row.before, 2)} → ${format.pct(row.after, 2)} (${format.points(row.delta)})` }] as const],
    ),
  )
  const rate = (value: number | undefined) => (value === undefined ? t`rata nu e în date` : format.pct(value, 2))
  const sorted = [...rows].sort((a, b) => (b.delta ?? -Infinity) - (a.delta ?? -Infinity))
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        <CountyShapesMap geometry={geometry.data} cells={cells} label={t`Prezența la prezidențiale, turul 2 față de turul 1, 2025, pe județe`} />
        <MapLegend steps={legend} extra={[t`albastru: au venit mai mulți în turul 2`, t`punctat: rata nu e în date`]} />
      </div>
      <MapTable
        summary={t`Toate județele`}
        caption={t`Prezența la prezidențiale 2025, turul 1 și turul 2, pe județe`}
        columns={[t`Județ`, t`Turul 1`, t`Turul 2`, t`Schimbare`]}
        rows={sorted.map((row) => ({ key: row.code, name: countyName(row.code), cells: [rate(row.before), rate(row.after), row.delta === undefined ? '—' : format.points(row.delta)] }))}
      />
    </div>
  )
}

/** The gap between the two most voted for mayor, in points: the closest the darkest. */
const GAP_EDGES = [40, 20, 10, 5] as const

function gapShade(points: number): number {
  // 0: 40 points or more (lightest) … 4: under 5 points (darkest).
  let shade = 0
  for (const edge of GAP_EDGES) if (points < edge) shade += 1
  return shade
}

/** A race's gap as the map and the table say it: a tie, one candidate, a gap the API did not compute, or the points. */
function gapText(race: Race, n: (value: number) => string): string {
  if (race.tied) return t`egalitate`
  if (!race.runnerUp) return t`un singur candidat`
  if (race.marginPoints === null) return t`diferența nu e în date`
  return t`${n(race.marginPoints)} puncte`
}

/** Diferențe: inside a county, the gap between the two most voted for mayor, 2024, on the county's localities. */
function Diferente({ judet, onJudet }: { readonly judet: string | undefined; readonly onJudet: (code: string | undefined) => void }) {
  const format = useAnalyticsFormat()
  const races = useCountyMayorRaces(judet)
  const geometry = useMapGeometry(judet !== undefined)
  if (!judet) {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <CountyPickerTiles onChoose={onJudet} />
        <p className="max-w-[46ch] text-sm leading-relaxed text-muted-foreground">{t`Cursele se citesc județ cu județ: alege un județ pe hartă sau din întrebare.`}</p>
      </div>
    )
  }
  const state = stateOf([races, geometry], t`Nu am putut citi cursele județului.`)
  if (state || !races.data || !geometry.data) return <>{state}</>
  const name = countyName(judet)
  const cells = new Map<string, MapCell>()
  for (const race of races.data.races) {
    const text = gapText(race, format.n)
    const className = race.tied ? SHADES[4] : race.runnerUp && race.marginPoints !== null ? (SHADES[gapShade(race.marginPoints)] ?? SHADES[0]) : NOT_SHADED
    cells.set(race.siruta, { className, label: `${race.place}: ${text}` })
  }
  const drawable = placesDrawable(geometry.data, judet, cells.keys())
  const legend = [
    { swatch: SHADE_SWATCHES[4], text: t`sub 5 puncte` },
    { swatch: SHADE_SWATCHES[3], text: t`5–10 puncte` },
    { swatch: SHADE_SWATCHES[2], text: t`10–20 puncte` },
    { swatch: SHADE_SWATCHES[1], text: t`20–40 puncte` },
    { swatch: SHADE_SWATCHES[0], text: t`40 de puncte sau mai mult` },
  ]
  const sorted = [...races.data.races].sort((a, b) => (a.marginPoints ?? Infinity) - (b.marginPoints ?? Infinity))
  const without = races.data.withoutRace + races.data.annulled
  return (
    <div className="space-y-6">
      {drawable ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
          <CountyPlacesShapes geometry={geometry.data} county={judet} cells={cells} label={t`Diferența dintre primii doi la primărie, 2024, în localitățile din ${name}`} />
          <MapLegend steps={legend} extra={[t`gri: un singur candidat sau diferența nu e în date`, without ? t`punctat: fără cursă în date (${format.n(without)})` : t`punctat: nu e în date`]} />
        </div>
      ) : (
        <NoOutlines name={name} />
      )}
      <MapTable
        open={!drawable}
        summary={t`Toate cursele din ${name}`}
        caption={t`Diferența dintre primii doi la primărie, 2024, în localitățile din ${name}`}
        columns={[t`Localitate`, t`Diferența`]}
        rows={[
          ...sorted.map((race) => ({ key: race.siruta, name: race.place, cells: [gapText(race, format.n)] })),
          ...(drawable ? countyOutlines(geometry.data, judet).filter((outline) => !cells.has(outline.code)) : []).map((outline) => ({ key: outline.code, name: outline.name, cells: [t`fără cursă în date`] })),
        ]}
      />
    </div>
  )
}

/** One section of the Hartă view. */
export function HartaSection({
  section,
  judet,
  choice,
  onChoice,
  onJudet,
}: {
  readonly section: string
  readonly judet: string | undefined
  readonly choice: MapChoice
  readonly onChoice: (next: MapChoice) => void
  readonly onJudet: (code: string | undefined) => void
}) {
  switch (section) {
    case 'putere':
      return <Putere choice={choice} judet={judet} onChoice={onChoice} onJudet={onJudet} />
    case 'schimbare':
      return <Schimbare choice={choice} onChoice={onChoice} />
    case 'prezenta':
      return <PrezentaChange />
    case 'diferente':
      return <Diferente judet={judet} onJudet={onJudet} />
    default:
      return null
  }
}
