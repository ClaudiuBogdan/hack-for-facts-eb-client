import { useCountyMapGeometry } from '@/components/maps/county/use-county-map-geometry'
import { useId, useLayoutEffect, useRef } from 'react'
import { t } from '@lingui/core/macro'
import { ELECTIONS_MAP_BALLOTS } from '@/schemas/elections-search'
import { localitySection, type MapChoice, type HartaLocalities } from '../hooks/use-harta-localities'
import { hasPowerBreakdown, hasLocalities, isReferendumBallot } from '../lib/map-ballots'
import { curseYearLabel } from '../lib/curse-notes'
import { ReferendumAnswerMap } from './referendum-view'
import { LocalityMeasureMap } from './locality-measure-map'
import type { ElectionsMapParty } from '@/schemas/elections-search'
import { useCountyTurnout, useMapCounties, usePresidentMap } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { lineLabel, shareLabel, type Line, type ShareBasis } from '../lib/lines'
import { DIVERGING, DIVERGING_SWATCHES, NOT_SHADED, NO_CHANGE, NO_CHANGE_SWATCH, SHADES } from '../lib/map-shades'
import {
  DEFAULT_MAP_BALLOT,
  candidateOf,
  countyChangesOf,
  isPresidentBallot,
  presidentShare,
  presidentVoteShare,
  divergingSteps,
  isNoChange,
  mapBallotLabel,
  mapLinesOf,
  placeShare,
  placeVoteShare,
  placeSuspect,
  shadeOf,
  type PlaceLines,
  type PresidentBallot,
  type PresidentCounty,
} from '../lib/party-map'
import { CountyPickerTiles } from './analytics-charts'
import { MayoraltySection } from './mayoralty-section'
import { HartaBallotPicker } from './harta-ballot-picker'
import { CountyDrillFocus, type KeyboardCountyDrill, countyCodes, countyName, shareSteps, stateOf, turnoutCounts, voteDetails } from './harta-shared'
import { MapLegend, MapTable } from './harta-maps'
import { HartaCountyMap, type CountyMapCell } from './harta-county-map'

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

const SELECT = 'h-11 rounded-md border bg-background px-2 text-base text-foreground sm:h-9 sm:text-sm'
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

function Picker({ label, value, options, onChange }: { readonly label: string; readonly value: string; readonly options: readonly (readonly [string, string, boolean?])[]; readonly onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={SELECT}>
        {options.map(([key, text, disabled]) => (
          <option key={key} value={key} disabled={disabled}>
            {text}
          </option>
        ))}
      </select>
    </div>
  )
}

/** A share as a table or a label says it: with the known-defect mark where a row behind it is SUSPECT. */
function shareText(place: PlaceLines, line: Line, pct: (value: number) => string): string {
  const share = placeVoteShare(place, line)
  if (share === null) return place.votes.some((row) => row.line === line) ? t`0 voturi` : t`fără listă`
  const value = shareLabel(pct(share.value), share.basis)
  return placeSuspect(place, line) ? `${value} · ${t`defect cunoscut`}` : value
}

/** Share cells for a party over places: the shade, and the label with the share or why there is none. */
function shareCells(places: readonly PlaceLines[], line: Line, format: ReturnType<typeof useAnalyticsFormat>) {
  const values = places.flatMap((place) => {
    const share = placeShare(place, line)
    return share === null ? [] : [share]
  })
  const steps = values.length ? shareSteps(values, format.pct) : null
  const cells = new Map<string, CountyMapCell>()
  for (const place of places) {
    const share = placeVoteShare(place, line)
    const votes = place.votes.find((row) => row.line === line)?.value
    cells.set(place.code, {
      value: share?.value,
      basis: share?.basis,
      className: share && steps ? SHADES[shadeOf(share.value, steps.edges)] : NOT_SHADED,
      label: `${countyName(place.code)}: ${lineLabel(line)} ${shareText(place, line, format.pct)}`,
      details: voteDetails(votes, place.whole, share?.basis === 'published', place.verified, format.n),
    })
  }
  return { cells, legend: steps?.legend ?? [] }
}

type PutereProps = { readonly local: HartaLocalities; readonly choice: MapChoice; readonly judet: string | undefined; readonly onChoice: (next: MapChoice) => void }

function openPowerCounty(choice: MapChoice, onChoice: (next: MapChoice) => void) {
  return (judet: string) => onChoice({ ...choice, dupa: 'putere', nivel: 'localitati', judet, intindere: undefined })
}

function LevelPicker({ section, choice, local, onChoice }: PutereProps & { readonly section: string }) {
  const countyOnly = section === 'putere' && local.keyless
  return <Picker label={t`Nivel geografic`} value={!countyOnly && localitySection(choice, section) ? 'localitati' : 'judete'}
    options={[['judete', t`Județe`], ['localitati', t`Localități`, countyOnly]]}
    onChange={(value) => onChoice({ ...choice, dupa: section, nivel: value === 'localitati' ? 'localitati' : 'judete' })} />
}

function LocalityScopePicker({ section, choice, onChoice }: PutereProps & { readonly section: string }) {
  const select = (judet?: string) => onChoice({ ...choice, dupa: section, nivel: 'localitati', judet, intindere: judet ? undefined : 'tara' })
  return <div className="space-y-3">
    <CountyPickerTiles onChoose={select} />
    <button className="min-h-11 rounded-md border px-3 text-sm" onClick={() => select()}>{t`Toată țara`}</button>
  </div>
}

/** Putere: a party's share by county, or a presidential round's candidate's (owner, 30 November 2026). */
function Putere(props: PutereProps) {
  const { choice, onChoice } = props
  const ballot = choice.alegere ?? DEFAULT_MAP_BALLOT
  const canDrill = hasPowerBreakdown(ballot) && hasLocalities(ballot)
  // One election switch above both kinds of map: turning from parties to a presidential round keeps it, and its focus.
  return (
    <div className="space-y-6">
      {/* A new election keeps the party, and drops the candidate: a place in one round is another person in the next. */}
      <HartaBallotPicker ballot={ballot} onBallot={(next) => onChoice({ ...choice, alegere: next, partid: choice.partid, candidat: undefined })} />
      {canDrill && <LevelPicker {...props} section="putere" />}
      {props.local.needsCounty && !props.local.keyless && localitySection(choice, 'putere') && canDrill ? <LocalityScopePicker {...props} section="putere" /> :
        isReferendumBallot(ballot) ? <ReferendumPower {...props} ballot={ballot} /> : isPresidentBallot(ballot) ? <PresidentPutere {...props} ballot={ballot} /> : <PartyPutere {...props} />}
    </div>
  )
}

/**
 * A presidential round: one candidate's share of the county vote (owner, 30 November 2026: candidates named
 * as on the front door, the browser's read). The address holds the candidate's national place, never a name.
 */
function PresidentPutere({ ballot, choice, judet, onChoice, local }: PutereProps & { readonly ballot: PresidentBallot }) {
  const format = useAnalyticsFormat()
  const map = usePresidentMap(ballot)
  const pct = (value: number) => format.pct(value)
  const picked = map.data ? candidateOf(map.data, choice.candidat) : null
  const candidates = map.data?.candidates ?? []
  const localityOnly = local.showPower && !!picked && !!candidates[picked.index]?.competitor
  const geometry = useCountyMapGeometry({ enabled: !localityOnly })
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
      {picked?.swapped && choice.candidat !== undefined ? <p className={NOTE}>{t`Locul ${choice.candidat} nu există în acest tur; harta arată primul la voturi.`}</p> : null}
    </div>
  )
  const state = stateOf([map], t`Nu am putut citi harta.`, geometry.placeholder)
  if (state || !map.data || !picked) {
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
  if (local.showPower && candidate.competitor) return <div className="space-y-6">{pickers}
    <LocalityMeasureMap issueDescriptions={local.issueDescriptions} onCounty={openPowerCounty(choice, onChoice)} query={local.power} measure={local.powerMeasure} county={judet} title={t`${candidate.label}, ${mapBallotLabel(ballot)} · localități`} />
  </div>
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
  const candidateShareText = (county: PresidentCounty | undefined) => {
    if (!county || county.votes[picked.index] == null) return t`nu e în date`
    const share = presidentVoteShare(county, picked.index)
    const value = share ? shareLabel(pct(share.value), share.basis) : t`0 voturi`
    return county.suspect[picked.index] ? `${value} · ${t`defect cunoscut`}` : value
  }
  const cells = new Map<string, CountyMapCell>()
  for (const county of map.data.counties) {
    const share = presidentVoteShare(county, picked.index)
    cells.set(county.code, {
      value: share?.value,
      basis: share?.basis,
      details: [
        ...voteDetails(county.votes[picked.index], county.whole, share?.basis === 'published', county.verified, format.n),
        ...(ballot === 'p2024a' ? [t`scrutin anulat`] : []),
      ],
      className: share === null || !steps ? NOT_SHADED : (SHADES[shadeOf(share.value, steps.edges)] ?? SHADES[0]),
      label: `${countyName(county.code)}: ${candidate.label} ${candidateShareText(county)}`,
    })
  }
  const rows = countyCodes(geometry.data).sort((a, b) => (shareAt(b) ?? -1) - (shareAt(a) ?? -1))
  const title = t`${candidate.label}, ${mapBallotLabel(ballot)}: ponderea voturilor, pe județe`
  return (
    <div className="space-y-6">
      {pickers}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        <HartaCountyMap key={`${ballot}-${picked.index}-${judet}`} geometry={geometry} cells={cells} chosen={judet} onActivate={candidate.competitor ? openPowerCounty(choice, onChoice) : undefined} label={title} />
        <MapLegend steps={steps?.legend ?? []} extra={[t`gri: fără pondere pentru candidat`, t`punctat: nu e în date`]} />
      </div>
      <MapTable open={geometry.isError}
        summary={t`Toate județele`}
        caption={title}
        columns={[t`Județ`, t`Partea din voturi`]}
        rows={rows.map((code) => ({ key: code, name: countyName(code), cells: [candidateShareText(served.get(code))] }))}
      />
    </div>
  )
}

/** One party's vote share by county; with a county chosen, its localities at the Chamber 2024. */
function PartyPutere({ choice, judet, onChoice, local }: PutereProps) {
  const format = useAnalyticsFormat()
  const ballot = choice.alegere ?? DEFAULT_MAP_BALLOT
  const map = useMapCounties(isPresidentBallot(ballot) || isReferendumBallot(ballot) ? undefined : ballot)
  const localityOnly = localitySection(choice, 'putere') && local.power.isEnabled
  const geometry = useCountyMapGeometry({ enabled: !localityOnly })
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
  const state = stateOf([map], t`Nu am putut citi harta.`, geometry.placeholder)
  if (state || !map.data) {
    return (
      <div className="space-y-6">
        {pickers}
        {state}
      </div>
    )
  }
  if (map.data.noBreakdown) return <p className={NOTE}>{t`Nu avem voturile pe partide și județe pentru această alegere.`}</p>
  if (!line) {
    return (
      <div className="space-y-6">
        {pickers}
        <p className={NOTE}>{t`Niciun partid în datele acestei alegeri.`}</p>
      </div>
    )
  }
  const localityMap = local.showPower && local.power.isEnabled
    ? <LocalityMeasureMap issueDescriptions={local.issueDescriptions} onCounty={openPowerCounty(choice, onChoice)} query={local.power} measure={local.powerMeasure} county={judet} title={t`${lineLabel(line)}, ${mapBallotLabel(ballot)} · localități`} /> : null
  if (localitySection(choice, 'putere') && localityMap) return <div className="space-y-6">{pickers}<PartySwap partid={choice.partid} line={line} election={mapBallotLabel(ballot)} />{localityMap}</div>
  const { cells, legend } = shareCells(map.data.counties, line, format)
  const served = new Map(map.data.counties.map((county) => [county.code, county]))
  const rows = countyCodes(geometry.data)
    .map((code) => ({ code, county: served.get(code) }))
    .sort((a, b) => (b.county ? (placeShare(b.county, line) ?? -1) : -2) - (a.county ? (placeShare(a.county, line) ?? -1) : -2))
  return (
    <div className="space-y-6">
      {pickers}
      <PartySwap partid={choice.partid} line={line} election={mapBallotLabel(ballot)} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        <HartaCountyMap
          key={`${ballot}-${line}-${judet}`}
          geometry={geometry}
          cells={cells}
          chosen={judet}
          onActivate={hasLocalities(ballot) && !local.keyless ? openPowerCounty(choice, onChoice) : undefined}
          label={t`${lineLabel(line)}, ${mapBallotLabel(ballot)}: ponderea voturilor, pe județe`}
        />
        <MapLegend steps={legend} extra={[t`gri: fără listă sau fără pondere în județ`, t`punctat: nu e în date`]} />
      </div>
      <MapTable open={geometry.isError}
        summary={t`Toate județele`}
        caption={t`${lineLabel(line)}, ${mapBallotLabel(ballot)}: ponderea voturilor, pe județe`}
        columns={[t`Județ`, t`Partea din voturi`]}
        rows={rows.map(({ code, county }) => ({ key: code, name: countyName(code), cells: [county ? shareText(county, line, pct) : t`nu e în date`] }))}
      />
      {localityMap}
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
function Schimbare({ choice, judet, onChoice }: PutereProps) {
  const format = useAnalyticsFormat()
  const before = useMapCounties('c2020')
  const after = useMapCounties('c2024')
  const geometry = useCountyMapGeometry()
  const state = stateOf([before, after], t`Nu am putut citi harta.`, geometry.placeholder)
  if (state || !before.data || !after.data) return <>{state}</>
  const lines = [...new Set([...mapLinesOf(after.data), ...mapLinesOf(before.data)])]
  const line = partyOf(lines, choice.partid)
  if (!line) return <p className={NOTE}>{t`Niciun partid în date.`}</p>
  const changes = new Map(countyChangesOf(before.data, after.data, line).map((change) => [change.code, change]))
  const deltas = [...changes.values()].flatMap((change) => (change.delta === null ? [] : [change.delta]))
  const { edges, legend } = changeLegend(deltas, format.points)
  const cells = new Map<string, CountyMapCell>()
  const deltaText = (delta: number, basis: ShareBasis, suspect: boolean) =>
    [format.points(delta), ...(basis === 'reported' ? [t`ponderi din voturile raportate`] : []), ...(suspect ? [t`defect cunoscut`] : [])].join(' · ')
  for (const change of changes.values()) {
    const name = countyName(change.code)
    if (!change.served.before || !change.served.after) continue
    if (change.delta !== null && change.before !== null && change.after !== null) {
      cells.set(change.code, {
        value: change.delta,
        basis: change.basis,
        className: changeClass(change.delta, edges),
        label: `${name}: ${lineLabel(line)} ${deltaText(change.delta, change.basis, change.suspect)}`,
        details: [
          `2020: ${shareLabel(format.pct(change.before), change.basis)}`,
          `2024: ${shareLabel(format.pct(change.after), change.basis)}`,
          ...(change.basis === 'published' ? [t`Pondere publicată`] : []),
        ],
      })
    } else if (change.zeroWithoutShareBefore || change.zeroWithoutShareAfter) cells.set(change.code, { className: NOT_SHADED, label: t`${name}: ${lineLabel(line)}, schimbarea ponderii nu e în date` })
    else if (change.before !== null) cells.set(change.code, { className: NOT_SHADED, label: t`${name}: ${lineLabel(line)} doar în 2020` })
    else if (change.after !== null) cells.set(change.code, { className: NOT_SHADED, label: t`${name}: ${lineLabel(line)} nou în 2024` })
    else cells.set(change.code, { className: NOT_SHADED, label: t`${name}: ${lineLabel(line)} fără listă în niciun an` })
  }
  const share = (served: boolean, value: number | null, basis: ShareBasis | undefined, suspect: boolean, zeroWithoutShare?: boolean) => {
    if (value === null || !basis) return zeroWithoutShare ? t`0 voturi` : served ? t`fără listă` : t`nu e în date`
    const text = shareLabel(format.pct(value), basis)
    return suspect ? `${text} · ${t`defect cunoscut`}` : text
  }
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
        <HartaCountyMap key={`${line}-${judet}`} geometry={geometry} cells={cells} chosen={judet} label={t`${lineLabel(line)}, Camera: schimbarea părții din voturi, 2020–2024, pe județe`} />
        <MapLegend steps={legend} extra={[t`chihlimbar: a pierdut; albastru: a câștigat`, t`gri: fără listă sau fără pondere în cel puțin un an`, t`punctat: nu e în date`]} />
      </div>
      <MapTable open={geometry.isError}
        summary={t`Toate județele`}
        caption={t`${lineLabel(line)}, Camera: partea din voturi în 2020 și 2024, pe județe`}
        columns={[t`Județ`, '2020', '2024', t`Schimbare`]}
        rows={rows.map(({ code, change }) => ({
          key: code,
          name: countyName(code),
          cells: [
            share(change?.served.before ?? false, change?.before ?? null, change?.basis, change?.suspectBefore ?? false, change?.zeroWithoutShareBefore),
            share(change?.served.after ?? false, change?.after ?? null, change?.basis, change?.suspectAfter ?? false, change?.zeroWithoutShareAfter),
            change?.delta == null ? '—' : deltaText(change.delta, change.basis, change.suspect),
          ],
        }))}
      />
    </div>
  )
}

/** Prezență: how turnout moved between the two presidential rounds of 2025, by county, from the rates the API serves. */
function PrezentaChange({ judet }: Pick<PutereProps, 'judet'>) {
  const format = useAnalyticsFormat()
  const counties = useCountyTurnout()
  const geometry = useCountyMapGeometry()
  const state = stateOf([counties], t`Nu am putut citi prezența pe județe.`, geometry.placeholder)
  if (state || !counties.data) return <>{state}</>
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
  const firstCounts = new Map(counties.data.days.p2025a?.counts.map((row) => [row.code, row]))
  const secondCounts = new Map(counties.data.days.p2025b?.counts.map((row) => [row.code, row]))
  const cells = new Map<string, CountyMapCell>()
  for (const { code, before, after, delta } of rows) {
    const name = countyName(code)
    const details = [firstCounts.get(code), secondCounts.get(code)].flatMap((count, i) => count
      ? [`${i === 0 ? t`Turul 1` : t`Turul 2`}: ${turnoutCounts(count.voted, count.registered, format.n)}`] : [])
    cells.set(code, {
      value: delta, className: delta === undefined ? undefined : changeClass(delta, edges),
      label: delta === undefined || before === undefined || after === undefined ? t`${name}: rata nu e în date`
        : `${name}: ${format.pct(before, 2)} → ${format.pct(after, 2)} (${format.points(delta)})`,
      details,
    })
  }
  const rate = (value: number | undefined) => (value === undefined ? t`rata nu e în date` : format.pct(value, 2))
  const sorted = [...rows].sort((a, b) => (b.delta ?? -Infinity) - (a.delta ?? -Infinity))
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        <HartaCountyMap key={judet} geometry={geometry} cells={cells} chosen={judet} label={t`Prezența la prezidențiale, turul 2 față de turul 1, 2025, pe județe`} />
        <MapLegend steps={legend} extra={[t`albastru: au venit mai mulți în turul 2`, t`punctat: rata nu e în date`]} />
      </div>
      <MapTable open={geometry.isError}
        summary={t`Toate județele`}
        caption={t`Prezența la prezidențiale 2025, turul 1 și turul 2, pe județe`}
        columns={[t`Județ`, t`Turul 1`, t`Turul 2`, t`Schimbare`]}
        rows={sorted.map((row) => ({ key: row.code, name: countyName(row.code), cells: [rate(row.before), rate(row.after), row.delta === undefined ? '—' : format.points(row.delta)] }))}
      />
    </div>
  )
}

function ReferendumPower({ ballot, choice, judet, onChoice, local }: PutereProps & { readonly ballot: Extract<NonNullable<MapChoice['alegere']>, `r${string}`> }) {
  const answer = choice.raspuns ?? 'da'
  const label = answer === 'da' ? t`Da` : t`Nu`
  return <div className="space-y-4">
    <Picker label={t`Răspunsul`} value={answer} options={[['da', t`Da`], ['nu', t`Nu`]]}
      onChange={(value) => onChoice({ ...choice, raspuns: value === 'nu' ? 'nu' : 'da' })} />
    {local.showPower ?
      <LocalityMeasureMap issueDescriptions={local.issueDescriptions} onCounty={openPowerCounty(choice, onChoice)} query={local.power} measure={local.powerMeasure} county={judet} title={t`${label}, ${mapBallotLabel(ballot)} · localități`} />
      : <ReferendumAnswerMap question={ballot} answer={answer} chosen={judet} onActivate={openPowerCounty(choice, onChoice)} />}
  </div>
}

function LocalTurnout(props: PutereProps) {
  const { local, choice, judet, onChoice } = props
  return <div className="space-y-4">
    <LevelPicker {...props} section="prezenta" />
    {localitySection(choice, 'prezenta') && local.needsCounty ? <LocalityScopePicker {...props} section="prezenta" /> : localitySection(choice, 'prezenta') ? <>
      <Picker label={t`Alegerea`} value={local.day}
        options={ELECTIONS_MAP_BALLOTS.filter(hasLocalities).map((key) => [key, mapBallotLabel(key)])}
        onChange={(value) => onChoice({ ...choice, scrutin: value as MapChoice['scrutin'] })} />
      <LocalityMeasureMap issueDescriptions={local.issueDescriptions} onCounty={(judet) => onChoice({ ...choice, dupa: 'prezenta', nivel: 'localitati', judet, intindere: undefined })} query={local.turnout} measure={{ kind: 'turnout' }} county={judet} title={t`Prezență · ${mapBallotLabel(local.day)}`} />
    </> : <PrezentaChange judet={judet} />}
  </div>
}

function Diferente(props: PutereProps) {
  const { local, judet, choice, onChoice } = props
  return <div className="space-y-4">
    {local.showGap && !local.needsCounty ? <>
      {judet && <button className="min-h-11 rounded-md border px-3 text-sm"
        onClick={() => onChoice({ ...choice, dupa: 'diferente', nivel: 'localitati', intindere: 'tara', judet: undefined })}>{t`Toată țara`}</button>}
      <Picker label={t`Anul`} value={String(local.year)} options={([2024, 2020, 2012, '2004b', '2004a'] as const).map((year) => [String(year), curseYearLabel(year)])}
        onChange={(value) => onChoice({ ...choice, dupa: 'diferente', nivel: 'localitati', an: value === '2004b' || value === '2004a' ? value : value === '2012' ? 2012 : value === '2020' ? 2020 : 2024 })} />
      <LocalityMeasureMap issueDescriptions={local.issueDescriptions} onCounty={(judet) => onChoice({ ...choice, dupa: 'diferente', nivel: 'localitati', judet, intindere: undefined })} query={local.gap} county={judet} measure={{ kind: 'gap' }} title={t`Diferența dintre primii doi la primărie · ${curseYearLabel(local.year)}`} />
    </> : <LocalityScopePicker {...props} section="diferente" />}
  </div>
}

/** One section of the Hartă view. */
export function HartaSection(props: PutereProps & { readonly section: string }) {
  const { section, choice, judet, onChoice } = props
  const focus = useRef<KeyboardCountyDrill | null>(null)
  const localities = localitySection(choice, section)
  useLayoutEffect(() => {
    const drill = focus.current
    if (drill && !drill.entered && localities && judet === drill.code) {
      drill.entered = true
      document.getElementById(`harta-${section}-titlu`)?.focus()
    }
  }, [localities, section, judet])
  switch (section) {
    case 'putere':
      return (
        <CountyDrillFocus.Provider value={focus}>
          <Putere {...props} />
        </CountyDrillFocus.Provider>
      )
    case 'primarii':
    case 'fluxuri':
      return (
        <CountyDrillFocus.Provider value={focus}>
          <MayoraltySection section={section} pair={choice.pereche} county={judet}
            localities={choice.nivel === undefined || localitySection(choice, 'primarii')}
            onPair={(pereche) => onChoice({ ...choice, pereche })}
            onCounty={(county) => onChoice({ ...choice, dupa: 'primarii', nivel: 'localitati', judet: county, intindere: undefined })} />
        </CountyDrillFocus.Provider>
      )
    case 'schimbare':
      return <Schimbare {...props} />
    case 'prezenta':
      return <LocalTurnout {...props} />
    case 'diferente':
      return <Diferente {...props} />
    default:
      return null
  }
}
