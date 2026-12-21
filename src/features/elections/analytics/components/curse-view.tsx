import { useId, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { countyNameRo } from '@/lib/territory-counties'
import { reloadForFreshCode } from '@/lib/chunk-recovery'
import { cn } from '@/lib/utils'
import { ELECTIONS_CURSE_YEARS, type ElectionsCurseYear } from '@/schemas/elections-search'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { useCountyMayorRaces, usePlaceKinds } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { lineLabel, lineStyle, type LineCount } from '../lib/lines'
import { curseYearLabel, unrankedText as yearUnrankedText } from '../lib/curse-notes'
import { BIN_POINTS, candidateBins, closestRaces, isRankedYear, leadersByKind, marginBins, raceSideLabel, raceSummary, placeKindLabel as kindLabel, type Race, type RaceSide } from '../lib/races'
import { Absent, CountyPickerTiles, LegendRow, SectionPending } from './analytics-charts'
import type { SectionLink } from './mandate-view'

/**
 * The Curse view: how close the mayor races of 2024 were, one county at a time (owner, 2026-11-28: county first;
 * the whole country joins with the server cache). Each county is one read of its races; the most voted is never
 * called the winner. Independents are named as on the ballot.
 */

const countyName = (code: string) => (code === 'B' ? 'București' : (countyNameRo(code) ?? code))

const CHIP = 'h-11 px-3 text-sm data-[state=on]:bg-foreground data-[state=on]:text-background sm:h-8'

/** The year chips (owner, 1 December 2026): every local election, newest first; a chosen chip stays chosen. */
function YearChips({ year, onYear }: { readonly year: ElectionsCurseYear; readonly onYear: (year: ElectionsCurseYear) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1 pt-6">
      <span id={id} className="text-xs font-medium text-muted-foreground">
        {t`Anul`}
      </span>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-labelledby={id}
        className="flex-wrap justify-start"
        value={String(year)}
        onValueChange={(next) => {
          // The chips' values are text; a plain year goes back to the address as a number.
          const chosen = ELECTIONS_CURSE_YEARS.find((key) => String(key) === next)
          if (chosen !== undefined && chosen !== year) onYear(chosen)
        }}
      >
        {ELECTIONS_CURSE_YEARS.map((key) => (
          <ToggleGroupItem key={key} value={String(key)} className={CHIP}>
            {curseYearLabel(key)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

/** The year's chips above the view's figures. */
export function CurseFigures(props: {
  readonly judet: string | undefined
  readonly year: ElectionsCurseYear
  readonly sectionLink: SectionLink
  readonly onJudet: (code: string) => void
  /** Without it (a prototype drawing one year), no year chips. */
  readonly onYear?: (year: ElectionsCurseYear) => void
}) {
  return (
    <>
      {props.onYear ? <YearChips year={props.year} onYear={props.onYear} /> : null}
      {isRankedYear(props.year) ? <CurseFacts {...props} /> : <p className="max-w-[60ch] py-8 text-sm leading-relaxed text-muted-foreground">{yearUnrankedText(props.year)}</p>}
    </>
  )
}

/** The view's figures, or the prompt to choose a county. */
function CurseFacts({
  judet,
  year,
  sectionLink,
  onJudet,
}: {
  readonly judet: string | undefined
  readonly year: ElectionsCurseYear
  readonly sectionLink: SectionLink
  readonly onJudet: (code: string) => void
}) {
  const format = useAnalyticsFormat()
  const races = useCountyMayorRaces(judet, year)
  if (!judet) {
    return (
      <div className="grid gap-6 py-8 sm:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] sm:items-start">
        <CountyPickerTiles onChoose={onJudet} />
        <p className="max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
          {t`Cursele pentru primărie se citesc județ cu județ: alege unul pe hartă sau din întrebare. Țara întreagă vine odată cu harta alegerilor.`}
        </p>
      </div>
    )
  }
  if (races.isPending) return <div className="h-36 animate-pulse bg-muted/30" aria-hidden="true" />
  if (races.isError) return null
  const { withoutRace, annulled } = races.data
  // No race to count: said, never a band of zeros.
  if (races.data.races.length === 0) return <p className="py-8 text-sm text-muted-foreground">{apartText(countyName(judet), withoutRace, annulled)}</p>
  const summary = raceSummary(races.data.races)
  const where = judet === 'B' ? t`sectoarele Bucureștiului` : t`în județul ${countyName(judet)}`
  // The counts the figures leave out, said under them: contests without figures, annulled counts, unknown gaps.
  const apart = unrankedText(withoutRace, annulled)
  const facts: HubFact[] = [
    { key: 'curse', value: summary.races, digits: 0, label: t`Curse pentru primărie`, note: apart ? `${where}; ${apart}` : where, link: sectionLink('diferente') },
    {
      key: 'stranse',
      value: summary.close,
      digits: 0,
      label: t`Diferență sub ${BIN_POINTS} puncte`,
      note: summary.gapUnknown ? t`între primii doi; ${format.n(summary.gapUnknown)} fără diferență în date` : t`între primii doi`,
      link: sectionLink('stranse'),
    },
    { key: 'singur', value: summary.solo, digits: 0, label: t`Cu un singur candidat`, note: t`fără al doilea`, link: sectionLink('candidati') },
    ...(summary.meanCandidates !== null
      ? [{ key: 'medie', value: Math.round(summary.meanCandidates * 10) / 10, digits: 1, label: t`Candidați pe cursă, în medie`, note: where, link: sectionLink('candidati') }]
      : []),
  ]
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow />
}

/** Annulled contests, counted in Romanian's three plural forms. */
const placesText = (count: number): string => plural(count, { one: '# localitate', few: '# localități', other: '# de localități' })
const annulledText = (count: number): string => plural(count, { one: '# anulată', few: '# anulate', other: '# de anulate' })

/** A county without a race to draw: what the API lists instead. */
function unrankedText(withoutRace: number, annulled: number): string {
  return [withoutRace ? t`${withoutRace} fără clasament disponibil` : null, annulled ? annulledText(annulled) : null].filter(Boolean).join(', ')
}

function apartText(county: string, withoutRace: number, annulled: number): string {
  const detail = unrankedText(withoutRace, annulled)
  return detail ? `${county}: ${detail}.` : t`${county}: nu e nicio cursă pentru primărie în date.`
}

/** A section before a county is chosen: one quiet line, the picker is above. */
function ChooseCounty() {
  return <p className="text-sm text-muted-foreground">{t`Alege un județ mai sus.`}</p>
}

export function CurseSection({ section, judet, year }: { readonly section: string; readonly judet: string | undefined; readonly year: ElectionsCurseYear }) {
  const races = useCountyMayorRaces(judet, year)
  const ranked = isRankedYear(year)
  const kinds = usePlaceKinds(ranked && section === 'tip' && judet !== undefined)
  // A year the source does not rank: said once above the sections, never drawn from anything else.
  if (!ranked) return <SectionPending state="waits" />
  if (!judet) return <ChooseCounty />
  if (races.isPending) return <div className="h-48 animate-pulse bg-muted/30" aria-hidden="true" />
  if (races.isError) return <ElectionsLoadError onRetry={() => void races.refetch()}>{t`Nu am putut citi cursele.`}</ElectionsLoadError>
  const list = races.data.races
  if (list.length === 0) return <Absent label={countyName(judet)}>{apartText(countyName(judet), races.data.withoutRace, races.data.annulled)}</Absent>
  switch (section) {
    case 'diferente':
      return <MarginHistogram races={list} />
    case 'stranse':
      return <ClosestList races={list} />
    case 'candidati':
      return <CandidateBars races={list} />
    case 'tip':
      if (kinds.isPending) return <div className="h-48 animate-pulse bg-muted/30" aria-hidden="true" />
      // A chunk that failed stays failed in this document: a retry loads fresh code, or (offline, already tried) reads again.
      if (kinds.isError)
        return (
          <ElectionsLoadError
            onRetry={() => {
              if (!reloadForFreshCode()) void kinds.refetch()
            }}
          >
            {t`Nu am putut citi felul localităților.`}
          </ElectionsLoadError>
        )
      return <KindBars races={list} kinds={kinds.data} sectors={judet === 'B'} />
    default:
      return null
  }
}

/** Phones get ten 10-point columns, wide enough to tap; from `sm` up, twenty of 5 points (owner, 21 December 2026). */
const NARROW_BIN_POINTS = 10

/**
 * Both groups render, so the server and the first render need no window: CSS shows one, and the other is
 * display:none, which also keeps it from assistive technology.
 */
function MarginHistogram({ races }: { readonly races: readonly Race[] }) {
  return (
    <>
      <div className="sm:hidden">
        <MarginBinsFigure races={races} points={NARROW_BIN_POINTS} />
      </div>
      <div className="hidden sm:block">
        <MarginBinsFigure races={races} points={BIN_POINTS} />
      </div>
    </>
  )
}

/** Columns of `points` each, stacked by the most voted's line; single candidates and ties said under it. */
function MarginBinsFigure({ races, points }: { readonly races: readonly Race[]; readonly points: number }) {
  const format = useAnalyticsFormat()
  // The bin under the pointer, and the one focused or tapped: the pointer leaving falls back to the held bin.
  const [hovered, setHovered] = useState<number | null>(null)
  const [held, setHeld] = useState<number | null>(null)
  const active = hovered ?? held
  const { bins, solo, ties, unknown } = marginBins(races, points)
  const tallest = Math.max(1, ...bins.map((bin) => bin.reduce((sum, row) => sum + row.value, 0)))
  const lines = new Map<string, LineCount>()
  for (const row of bins.flat()) {
    const was = lines.get(row.line)
    lines.set(row.line, { ...row, value: (was?.value ?? 0) + row.value })
  }
  const readings = bins.map((bin, index) => {
    const count = bin.reduce((sum, row) => sum + row.value, 0)
    const from = index * points
    const split = bin.map(row => `${lineLabel(row.line)} ${format.n(row.value)}`).join(', ')
    return `${from}–${from + points} ${t`puncte`}: ${format.n(count)}${split ? ` (${split})` : ''}`
  })
  return (
    <figure className="min-w-0">
      <div className="flex h-48 items-end gap-[3px] border-b" role="group" aria-label={t`Cursele, după diferența dintre primii doi, în pași de ${points} puncte`}>
        {bins.map((bin, index) => {
          return (
            <button
              type="button"
              key={index}
              className="flex h-full min-w-0 flex-1 flex-col-reverse hover:bg-muted focus-visible:ring-2 focus-visible:ring-foreground"
              aria-label={readings[index]}
              onPointerEnter={() => setHovered(index)}
              onPointerLeave={() => setHovered(null)}
              onFocus={() => setHeld(index)}
              onBlur={() => setHeld(null)}
              onClick={() => setHeld(index)}
              onKeyDown={event => {
                if (event.key !== 'Escape') return
                setHovered(null)
                setHeld(null)
              }}
            >
              {bin.map((row) => (
                <span key={row.line} className={cn('block w-full', lineStyle(row.line).swatch)} style={{ height: `${(100 * row.value) / tallest}%` }} />
              ))}
            </button>
          )
        })}
      </div>
      {/* Each label on a column edge: quarters for 5-point columns; for 10-point ones 0–30–50–70–100, which keeps clear of „100 puncte” on a phone. */}
      <div className="relative mt-1 h-4 text-xs tabular-nums text-muted-foreground" aria-hidden="true">
        {(points === NARROW_BIN_POINTS ? [0, 30, 50, 70, 100] : [0, 25, 50, 75, 100]).map((tick) => (
          <span key={tick} data-tick className={cn('absolute top-0', tick === 0 ? 'left-0' : tick === 100 ? 'right-0' : '-translate-x-1/2')} style={tick > 0 && tick < 100 ? { left: `${tick}%` } : undefined}>
            {tick === 100 ? t`100 puncte` : tick}
          </span>
        ))}
      </div>
      {/* For the eye only: each bin's name already carries its reading, so a screen reader hears it once. */}
      <p className="mt-2 min-h-5 text-sm tabular-nums" aria-hidden="true" data-testid={points === NARROW_BIN_POINTS ? 'curse-diferente-reading-phone' : 'curse-diferente-reading'}>
        {active === null ? null : readings[active]}
      </p>
      <figcaption className="mt-4 space-y-2">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {[...lines.values()]
            .sort((a, b) => b.value - a.value)
            .map((row) => (
              <LegendRow key={row.line} row={row} />
            ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          {t`Fiecare coloană: ${points} puncte de diferență, în culoarea celui mai votat.`} {solo ? t`În afara graficului: ${format.n(solo)} cu un singur candidat.` : null}{' '}
          {ties ? t`${format.n(ties)} la egalitate.` : null} {unknown ? t`${format.n(unknown)} fără diferență în date.` : null}
        </p>
      </figcaption>
    </figure>
  )
}

/** A competitor in a row: its line's swatch and short name; a party outside the named lines by its ballot label; an independent by ballot name. */
function Side({ side }: { readonly side: RaceSide }) {
  const name = raceSideLabel(side)
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className={cn('size-2.5 shrink-0 rounded-[2px]', lineStyle(side.line).swatch)} aria-hidden="true" />
      {/* As the API spells it, as the contest pages show it. */}
      <span className={cn('truncate', side.line === 'other' && 'text-xs')} title={name}>
        {name}
      </span>
    </span>
  )
}

const CLOSEST = 10

function ClosestList({ races }: { readonly races: readonly Race[] }) {
  const format = useAnalyticsFormat()
  const rows = closestRaces(races, CLOSEST)
  if (rows.length === 0) return <Absent label={t`Nicio cursă cu o diferență în date`} />
  const points = new Intl.NumberFormat(format.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return (
    <ol className="max-w-3xl divide-y border-y">
      {rows.map((race, index) => (
        <li key={race.siruta} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 py-3 text-sm sm:grid-cols-[1.5rem_minmax(0,14rem)_minmax(0,1fr)_auto]">
          <span className="tabular-nums text-muted-foreground">{index + 1}</span>
          <span className="font-medium text-foreground">{race.place}</span>
          <span className="col-start-2 flex min-w-0 flex-wrap items-center gap-x-2 text-muted-foreground sm:col-start-auto">
            <Side side={race.leader} />
            <span aria-hidden="true">·</span>
            {race.runnerUp ? <Side side={race.runnerUp} /> : null}
          </span>
          <span className="col-start-3 row-start-1 text-right tabular-nums sm:col-start-auto sm:row-start-auto">
            {race.tied ? t`egalitate` : t`${points.format(race.marginPoints ?? 0)} puncte`}
            {race.marginVotes !== null && !race.tied ? <span className="block text-xs text-muted-foreground">{t`${format.n(race.marginVotes)} voturi`}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  )
}

function CandidateBars({ races }: { readonly races: readonly Race[] }) {
  const format = useAnalyticsFormat()
  const bins = candidateBins(races)
  const widest = Math.max(1, ...bins.map((bin) => bin.count))
  return (
    <ul className="max-w-2xl space-y-1.5" aria-label={t`Cursele, după numărul de candidați`}>
      {bins.map((bin) => (
        <li key={bin.label} className="grid grid-cols-[2.5rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
          <span className="text-right tabular-nums text-muted-foreground">{bin.label}</span>
          <span className="block h-4 bg-muted">
            <span className={cn('block h-full', bin.label === '1' ? 'bg-foreground' : 'bg-foreground/45')} style={{ width: `${(100 * bin.count) / widest}%` }} />
          </span>
          <span className="tabular-nums text-foreground">{format.n(bin.count)}</span>
        </li>
      ))}
      <li className="pt-2 text-xs text-muted-foreground">{t`Candidați la primărie în fiecare localitate; bara închisă: un singur candidat.`}</li>
    </ul>
  )
}

function KindBars({ races, kinds, sectors }: { readonly races: readonly Race[]; readonly kinds: ReadonlyMap<string, string>; readonly sectors: boolean }) {
  const format = useAnalyticsFormat()
  const { kinds: rows, unknown, ties } = leadersByKind(races, kinds)
  // What the bars leave out: ties (no single most voted) and places the INS map has no type for (București's sectors are not localities there).
  const apart = [
    ties ? t`${format.n(ties)} la egalitate` : null,
    unknown ? (sectors ? t`${format.n(unknown)} sectoare, fără un fel în nomenclator` : t`${format.n(unknown)} fără un fel în nomenclator`) : null,
  ]
    .filter(Boolean)
    .join('; ')
  if (rows.length === 0) return <Absent label={t`Felul localităților`}>{apart ? t`Nicio localitate de împărțit după fel: ${apart}.` : t`Nicio localitate de împărțit după fel.`}</Absent>
  return (
    <div className="max-w-3xl space-y-6">
      {rows.map(({ kind, rows: lines }) => {
        const whole = lines.reduce((sum, row) => sum + row.value, 0)
        return (
          <figure key={kind} className="min-w-0">
            <figcaption className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-foreground">{kindLabel(kind)}</span>
              <span className="tabular-nums text-muted-foreground">{placesText(whole)}</span>
            </figcaption>
            <div className="mt-2 flex h-5 overflow-hidden bg-muted" role="img" aria-label={`${kindLabel(kind)}: ${lines.map((row) => `${lineLabel(row.line)} ${format.n(row.value)}`).join(', ')}`}>
              {lines.map((row) => (
                <span key={row.line} className={cn('block h-full', lineStyle(row.line).swatch)} style={{ width: `${(100 * row.value) / whole}%` }} />
              ))}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {lines.map((row) => (
                <LegendRow key={row.line} row={row} />
              ))}
            </ul>
          </figure>
        )
      })}
      <p className="text-xs text-muted-foreground">
        {t`Câte primării a avut fiecare partid pe primul loc, după felul localității.`} {apart ? t`În afara barelor: ${apart}.` : null}
      </p>
    </div>
  )
}
