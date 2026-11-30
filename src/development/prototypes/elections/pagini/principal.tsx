import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { formatPercent, placeName } from '@/features/elections/catalog/elections-catalog-text'
import { electionContestsQueryOptions, useElectionResult } from '@/features/elections/hooks/use-elections-catalog'
import { ArrowUpRight, Flag, Landmark, ListOrdered, Map as MapIcon, Users, Vote } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { useTurnoutDays } from '@/features/elections/analytics/hooks/use-elections-analytics'
import type { TurnoutDay } from '@/features/elections/analytics/lib/turnout'
import { ANNULLED_DAYS, dayDate, dayLabel, familyLabel, specOf, type TurnoutFamily } from '@/features/elections/analytics/lib/turnout-days'
import { HomeBand, HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { HubSectionHead, HubWayHome } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { cn } from '@/lib/utils'
import { lineStyle } from '../componente-fable/model'
import { useFormat } from '../shared/parts'
import { ElectionsHeadSearch } from './cautare'
import { FrontDoorMaps } from './harta'
import { total, useBallotDays, useLocalMandates, type DaySummary, type ElectionEvent, type Vote as VoteRow } from './data'
import { PROTOTYPE_MARKER, PhasePair, StackBar, lineLabel } from './parts'

/**
 * `/alegeri`, the elections front door (owner, 2026-11-28: like the legislation hub, the most relevant sections,
 * links to the analytics and details pages; the list of elections that is `/alegeri` today becomes a band). Every
 * figure is read live from the API; the shared hub parts as they are on dev (`HomeBand`, `HubSectionHead`
 * without a number, `HubFiguresBand` plain, `HubInfoNote`), the pinned bar a local copy of the national budget's
 * until the shared one gains icons. Ballot names only in the president's band (owner, 2026-11-28).
 */

const FAMILY: Readonly<Record<string, () => string>> = {
  parliamentary: () => t`Parlamentare`,
  presidential: () => t`Prezidențiale`,
  european: () => t`Europarlamentare`,
  local: () => t`Locale`,
  referendum: () => t`Referendum`,
}
const familyName = (family: string) => FAMILY[family]?.() ?? family
const eventHref = (eventKey: string) => `/alegeri/${encodeURIComponent(eventKey)}`
/** A view of the analytics page, and a section within it, as the page writes its own address. */
const analyze = (tip?: string, dupa?: string) => `/alegeri/analize${tip ? `?tip=${tip}${dupa ? `&dupa=${dupa}` : ''}` : ''}`
const SHORTCUT = 'inline-flex min-h-11 items-center text-sm font-medium text-foreground transition-colors hover:text-primary sm:min-h-0'
const MORE = 'inline-flex items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline'

function sections(): readonly HomeSection[] {
  return [
    { id: 'parlament', label: t`Parlament`, icon: Landmark },
    { id: 'primarii', label: t`Primării`, icon: Users },
    { id: 'presedinte', label: t`Președinte`, icon: Flag },
    { id: 'harta', label: t`Harta`, icon: MapIcon },
    { id: 'prezenta', label: t`Prezența`, icon: Vote },
    { id: 'toate', label: t`Toate alegerile`, icon: ListOrdered },
  ]
}

/** The day's name: „Prezidențiale 2025, turul 2". */
function dayName(day: Pick<DaySummary, 'family' | 'year' | 'round'>, rounds: number): string {
  const base = `${familyName(day.family)} ${day.year}`
  return rounds > 1 ? t`${base}, turul ${day.round.replace(/^r/, '')}` : base
}

function usePct() {
  const format = useFormat()
  const number = new Intl.NumberFormat(format.locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return (fraction: number) => number.format(fraction)
}

/** Rounds are the president's alone: a local runoff or repeat day is a handful of races, not a round of the election. */
function roundsOf(events: readonly ElectionEvent[], eventKey: string) {
  const event = events.find((item) => item.eventKey === eventKey)
  return event?.family === 'presidential' ? event.occurrences.length : 1
}

// ───────────────────────────────────────────────────────────── the head ──

/** A day's turnout figure beside its name and what it is; a dash, never a zero, when the data has none. */
function LatestTurnout({ value, label }: { readonly value?: string; readonly label: string }) {
  return (
    <span className="shrink-0 text-right">
      <span className="block font-semibold tabular-nums text-foreground">{value ?? '—'}</span>
      <span className="block text-xs text-muted-foreground">{label}</span>
    </span>
  )
}

/**
 * The national figure for a ballot day from the Prezență read (owner, 29 November 2026): the rate where the API
 * serves one, else how many voted, else a dash (a local by-election day has neither).
 */
function DayTurnout({ occurrenceKey }: { readonly occurrenceKey: string }) {
  const pct = usePct()
  const format = useFormat()
  const day = useTurnoutDays().data?.find((item) => specOf(item.key).occurrence === occurrenceKey)
  if (day?.rate != null) return <LatestTurnout value={pct(day.rate)} label={t`prezență`} />
  if (day?.voted != null) {
    const millions = new Intl.NumberFormat(format.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return <LatestTurnout value={t`${millions.format(day.voted / 1_000_000)} mil.`} label={t`au votat`} />
  }
  return <LatestTurnout label={t`prezență`} />
}

/** A referendum with a single contest has one reporting jurisdiction, which may be a commune. */
function SingleReferendumTurnout({ occurrenceKey, activatedAt }: { readonly occurrenceKey: string; readonly activatedAt: string }) {
  const { i18n } = useLingui()
  const { data } = useQuery(electionContestsQueryOptions(occurrenceKey, {}, activatedAt))
  const contest = data?.total === 1 && data.items.length === 1 && !data.hasMore ? data.items[0] : undefined
  const result = useElectionResult(contest ? { ...contest, activatedAt } : undefined)
  const percent = result.data?.participation?.percent
  const place = contest ? placeName(i18n, contest.jurisdiction) : undefined
  return <LatestTurnout value={percent == null ? undefined : formatPercent(i18n.locale, percent)} label={place ? t`prezență · ${place}` : t`prezență`} />
}

export function LatestPanel({ events }: { readonly events: readonly ElectionEvent[] }) {
  const format = useFormat()
  const rows = events.slice(0, 4).flatMap((event) => {
    const occurrence = event.occurrences.slice().sort((a, b) => b.ballotDate.localeCompare(a.ballotDate))[0]
    if (!occurrence) return []
    return [{ event, occurrence }]
  })
  return (
    <div className="border bg-background p-5 shadow-sm sm:p-6">
      <h2 className="text-sm font-semibold tracking-tight">{t`Ultimele alegeri`}</h2>
      <ul className="mt-4 divide-y">
        {rows.map(({ event, occurrence }) => (
          <li key={event.eventKey}>
            <a href={`${eventHref(event.eventKey)}?data=${occurrence.ballotDate}`} className="group flex items-baseline justify-between gap-4 py-3 text-sm">
              <span className="min-w-0">
                <span className="block font-medium text-foreground group-hover:underline group-hover:underline-offset-4">{dayName({ ...event, round: occurrence.round }, roundsOf(events, event.eventKey))}</span>
                <span className="block text-xs text-muted-foreground">{format.day(occurrence.ballotDate)}{occurrence.ballotEndDate ? ` – ${format.day(occurrence.ballotEndDate)}` : ''}{occurrence.status === 'annulled' ? ` · ${t`anulate`}` : ''}</span>
              </span>
              {event.family === 'referendum' && occurrence.offices.length === 1 && occurrence.offices[0]?.contests === 1 ? (
                <SingleReferendumTurnout occurrenceKey={occurrence.occurrenceKey} activatedAt={event.publication.activatedAt} />
              ) : (
                <DayTurnout occurrenceKey={occurrence.occurrenceKey} />
              )}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The publishers of the source files, as the national budget's head names its own: names, each a link. */
const AEP_URL = 'https://www.roaep.ro/'
const BEC_URL = 'https://www.bec.ro/'
const SOURCE_LINK = 'font-medium text-foreground underline-offset-4 hover:underline'

/** The head's few words of sources (the national budget's `SourcesLine`); dates and coverage are in the page's last line. */
function HeadSources({ className }: { readonly className?: string }) {
  return (
    <p className={cn('text-sm text-muted-foreground', className)}>
      {t`Surse:`}{' '}
      <a href={AEP_URL} target="_blank" rel="noreferrer" className={SOURCE_LINK}>
        {t`Autoritatea Electorală Permanentă`}
      </a>
      ,{' '}
      <a href={BEC_URL} target="_blank" rel="noreferrer" className={SOURCE_LINK}>
        {t`Biroul Electoral Central`}
      </a>
    </p>
  )
}

/** The page's full sources line, closing it as legislation's does: the publishers, what the data spans, when it was last published here. */
function PageSources({ events }: { readonly events: readonly ElectionEvent[] | undefined }) {
  const format = useFormat()
  const latest = events?.map((event) => event.publication.activatedAt).sort().reverse()[0]
  const years = events?.map((event) => event.year) ?? []
  return (
    <footer className="border-b bg-muted/20">
      <RuledFrame className="py-6">
        <p className="text-sm leading-relaxed text-muted-foreground">
          <span className="mr-3 font-medium text-foreground">{t`Surse`}</span>
          <a href={AEP_URL} target="_blank" rel="noreferrer" className={SOURCE_LINK}>
            {t`Autoritatea Electorală Permanentă`}
          </a>
          {' · '}
          <a href={BEC_URL} target="_blank" rel="noreferrer" className={SOURCE_LINK}>
            {t`Biroul Electoral Central`}
          </a>
          {events?.length ? ` · ${t`${events.length} alegeri, ${Math.min(...years)}–${Math.max(...years)}`}` : null}
          {latest ? ` · ${t`Ultima publicare în platformă: ${format.day(latest)}`}` : null}
        </p>
      </RuledFrame>
    </footer>
  )
}

function Head({ events }: { readonly events: readonly ElectionEvent[] | undefined }) {
  return (
    <section className="relative border-b">
      <TwoLayerLattice idPrefix="alegeri-principal" />
      <RuledFrame marker="hero" className="py-12 sm:py-16 lg:py-20">
        <CornerTicks />
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-8 lg:pb-10">
          <div className="min-w-0 lg:col-span-7">
            <HubWayHome here={t`Alegeri`} />
            <h1 className="mt-6 text-[2.75rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-6xl lg:text-7xl">
              {t`Cum a votat`}
              <br />
              {t`România`}
            </h1>
            <p className="mt-5 max-w-[46ch] text-balance text-lg leading-relaxed tracking-normal text-muted-foreground sm:text-xl">
              {t`Voturile, mandatele și prezența la alegerile publicate, pe județe și localități.`}
            </p>
            <div className="mt-6 sm:mt-7">
              <ElectionsHeadSearch />
            </div>
            <nav aria-label={t`Scurtături`} className="mt-4 flex flex-wrap items-baseline gap-x-4 sm:gap-x-5 sm:gap-y-1.5">
              <span className="basis-full text-sm text-muted-foreground sm:basis-auto">{t`Sau mergi direct la`}</span>
              <a href={analyze()} className={SHORTCUT}>
                {t`Analize`}
              </a>
              <a href="#harta" className={SHORTCUT}>
                {t`Harta`}
              </a>
              <a href="#toate" className={SHORTCUT}>
                {t`Toate alegerile`}
              </a>
            </nav>
          </div>
          <div className="min-w-0 lg:col-span-5">{events ? <LatestPanel events={events} /> : <div className="h-72 animate-pulse border bg-muted/40" />}</div>
          {/* The sources close the head: under the panel on a phone; from a wide screen, at the head's foot. */}
          <HeadSources className="min-w-0 lg:absolute lg:inset-x-8 lg:bottom-6" />
        </div>
        <span className="absolute inset-x-0 top-full z-30 mt-px">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}

// ───────────────────────────────────────────────────────────── figures ──

function Figures({ events, days }: { readonly events: readonly ElectionEvent[]; readonly days: readonly DaySummary[] }) {
  const format = useFormat()
  const mandates = useLocalMandates().data
  const ballotDays = events.reduce((sum, event) => sum + event.occurrences.length, 0)
  const years = events.map((event) => event.year)
  const runoff = days.filter((day) => day.family === 'presidential' && day.status !== 'annulled').sort((a, b) => b.ballotDate.localeCompare(a.ballotDate))[0]
  const chamber = days.filter((day) => day.office === 'chamber').sort((a, b) => b.ballotDate.localeCompare(a.ballotDate))[0]
  const first = chamber?.votes[0]
  const link = (hash: string) => (label: ReactNode, className: string) => (
    <a href={`#${hash}`} className={className}>
      {label}
    </a>
  )
  const facts: HubFact[] = [
    { key: 'zile', value: ballotDays, digits: 0, label: t`Perioade de vot publicate`, note: t`${events.length} alegeri, ${Math.min(...years)}–${Math.max(...years)}`, link: link('toate') },
    ...(runoff?.turnout
      ? [{ key: 'prezenta', value: runoff.turnout.value * 100, digits: 1, unit: '%', label: t`Prezență, ${dayName(runoff, roundsOf(events, runoff.eventKey))}`, note: t`au votat ÷ înscriși`, link: link('prezenta') }]
      : []),
    ...(mandates?.mayors ? [{ key: 'primari', value: total(mandates.mayors), digits: 0, label: t`Mandate de primar, 9 iunie 2024`, note: mandates.includesAnnulledMayorContest ? t`include scrutinul anulat din Costinești` : t`repartizarea finală`, link: link('primarii') }] : []),
    ...(first?.percent != null && chamber
      ? [{ key: 'camera', value: first.percent, digits: 2, unit: '%', label: t`${lineLabel(first.line)}, cele mai multe voturi la Cameră`, note: t`parlamentare ${chamber.year}`, link: link('parlament') }]
      : []),
  ]
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow />
}

// ───────────────────────────────────────────────────────────── bands ──

/** Vote shares as bars: the threshold drawn, an earlier year's share as a short mark on the same line. */
function ShareBars({
  votes,
  before,
  top = 6,
  names = false,
}: {
  readonly votes: readonly VoteRow[]
  readonly before?: readonly VoteRow[]
  readonly top?: number
  /** The president's rows: ballot names need the room, and there is no 5% threshold to draw. */
  readonly names?: boolean
}) {
  const pct = usePct()
  const shown = votes.filter((vote) => vote.percent !== null).slice(0, top)
  const max = Math.max(...shown.map((vote) => vote.percent ?? 0), ...(before ?? []).map((vote) => vote.percent ?? 0), 5)
  const beforeOf = (vote: VoteRow) => (vote.line === 'other' ? undefined : before?.find((item) => item.line === vote.line)?.percent)
  return (
    <ol className="space-y-2.5">
      {shown.map((vote, index) => {
        const name = vote.line === 'other' || vote.line === 'ind' ? vote.label : lineLabel(vote.line)
        const was = beforeOf(vote)
        return (
          <li
            key={`${vote.label}-${index}`}
            className={cn('grid items-center gap-3 text-sm', names ? 'grid-cols-[minmax(0,14rem)_minmax(0,1fr)_3.75rem]' : 'grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_3.75rem]')}
          >
            <span className="truncate text-foreground" title={vote.label}>
              {name}
            </span>
            <span className="relative h-3 bg-muted/60">
              <span className={cn('absolute inset-y-0 left-0', lineStyle(vote.line).swatch)} style={{ width: `${(100 * (vote.percent ?? 0)) / max}%` }} />
              {was != null ? <span className="absolute -inset-y-1 w-0.5 bg-foreground/60" style={{ left: `${(100 * was) / max}%` }} title={t`2020: ${pct(was / 100)}`} /> : null}
              {names ? null : <span className="absolute -inset-y-1.5 w-px bg-foreground/40" style={{ left: `${500 / max}%` }} aria-hidden="true" />}
            </span>
            <span className="text-right tabular-nums text-foreground">{pct((vote.percent ?? 0) / 100)}</span>
          </li>
        )
      })}
    </ol>
  )
}

function BandMore({ href, children }: { readonly href: string; readonly children: ReactNode }) {
  return (
    <a href={href} className={MORE}>
      {children}
      <ArrowUpRight className="size-4" aria-hidden="true" />
    </a>
  )
}

function ParliamentBand({ days }: { readonly days: readonly DaySummary[] }) {
  const latest = (office: string) => days.filter((day) => day.office === office).sort((a, b) => b.ballotDate.localeCompare(a.ballotDate))
  const [chamber, chamberBefore] = latest('chamber')
  const [senate, senateBefore] = latest('senate')
  if (!chamber) return null
  return (
    <HomeBand id="parlament" labelledBy="alegeri-parlament-titlu">
      <HubSectionHead
        titleId="alegeri-parlament-titlu"
        title={t`Parlamentul votat în ${chamber.year}`}
        lede={
          <>
            {t`Voturile la Camera Deputaților și la Senat. Linia subțire marchează 5%.`}
            {chamberBefore ? ' ' + t`Semnul scurt indică ponderea din ${chamberBefore.year}.` : null}{' '}
            <HubInfoNote>{t`Ponderile sunt cele servite de rezultate. O alianță din 2020 și un partid din 2024 sunt aceeași linie doar când au aceeași cheie de partid; listele nu au încă membri în date.`}</HubInfoNote>
          </>
        }
        aside={<BandMore href={eventHref(chamber.eventKey) + '?total=chamber#rezultate-nationale'}>{t`Rezultate naționale complete`}</BandMore>}
      />
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
        <section aria-label={t`Camera Deputaților`}>
          <h3 className="mb-4 text-sm font-medium">{t`Camera Deputaților`}</h3>
          <ShareBars votes={chamber.votes} before={chamberBefore?.votes} />
          {chamber.seats ? <div className="mt-8"><StackBar rows={chamber.seats} label={t`Mandate la Cameră`} /></div> : null}
        </section>
        {senate ? (
          <section aria-label={t`Senatul`}>
            <h3 className="mb-4 text-sm font-medium">{t`Senatul`}</h3>
            <ShareBars votes={senate.votes} before={senateBefore?.votes} />
            {senate.seats ? <div className="mt-8"><StackBar rows={senate.seats} label={t`Mandate la Senat`} /></div> : null}
          </section>
        ) : null}
      </div>
    </HomeBand>
  )
}

function LocalBand() {
  const mandates = useLocalMandates()
  const data = mandates.data
  return (
    <HomeBand id="primarii" labelledBy="alegeri-primarii-titlu">
      <HubSectionHead
        titleId="alegeri-primarii-titlu"
        title={t`Primăriile și consiliile, 2024`}
        lede={
          <>
            {t`Mandatele pe partide la scrutinul din 9 iunie 2024. Consiliile județene au două repartizări, arătate alăturat.`}{' '}
            <HubInfoNote>
              {t`Candidații independenți sunt grupați.`}
              {data?.missing.length ? ' ' + t`În totalurile raportate lipsesc date pentru: ${data.missing.join(', ')}.` : null}
              {data?.suspect ? ' ' + t`Unele mandate de primar au un defect cunoscut.` : null}
              {data?.nationalCouncilReportOmission ? ' ' + t`Raportul național omite trei mandate de consilier local. Totalul afișat le include pe baza procesului-verbal al Sectorului 3.` : null}
            </HubInfoNote>
          </>
        }
        aside={<BandMore href={analyze('mandate')}>{t`Mandatele, pe județe și localități`}</BandMore>}
      />
      {data ? (
        <div className="mt-10 space-y-10">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
            {data.mayors ? <StackBar rows={data.mayors} label={t`Primari`} /> : null}
            {data.councillors ? <StackBar rows={data.councillors} label={t`Consilieri locali`} /> : null}
          </div>
          <div>
            <h3 className="mb-4 text-sm font-medium">{t`Consilieri județeni`}</h3>
            <PhasePair first={data.countyCouncil.first} second={data.countyCouncil.second} />
          </div>
        </div>
      ) : (
        <div className="mt-10 h-48 animate-pulse bg-muted/30" />
      )}
    </HomeBand>
  )
}

function PresidentBand({ events, days }: { readonly events: readonly ElectionEvent[]; readonly days: readonly DaySummary[] }) {
  const pct = usePct()
  const format = useFormat()
  const event = events.find((item) => item.family === 'presidential' && item.occurrences.every((occurrence) => occurrence.status !== 'annulled'))
  if (!event) return null
  const rounds = days.filter((day) => day.eventKey === event.eventKey).sort((a, b) => a.ballotDate.localeCompare(b.ballotDate))
  const annulled = events.find((item) => item.family === 'presidential' && item.occurrences.length > 0 && item.occurrences.every((day) => day.status === 'annulled'))
  return (
    <HomeBand id="presedinte" labelledBy="alegeri-presedinte-titlu">
      <HubSectionHead
        titleId="alegeri-presedinte-titlu"
        title={t`Președintele, ${event.year}`}
        lede={annulled ? t`Alegerile din ${annulled.year} au fost anulate. Rezultatele publicate păstrează această mențiune.` : t`Rezultatele pe tururi de scrutin.`}
        aside={<BandMore href={eventHref(event.eventKey)}>{t`Pagina alegerii`}</BandMore>}
      />
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
        {rounds.map((day) => (
          <section key={day.occurrenceKey} aria-label={dayName(day, rounds.length)}>
            <div className="mb-4 flex items-baseline justify-between gap-4 text-sm">
              <h3 className="font-medium">{t`Turul ${day.round.replace(/^r/, '')} · ${format.day(day.ballotDate)}`}</h3>
              {day.turnout ? <span className="text-muted-foreground">{t`prezență ${pct(day.turnout.value)}`}</span> : null}
            </div>
            <ShareBars votes={day.votes} top={day.votes.length > 2 ? 5 : 2} names />
          </section>
        ))}
      </div>
    </HomeBand>
  )
}

/** The page's one map (owner, 2026-11-28): buttons switch the dataset, the map and the legend stay put. */
function MapBand({ days }: { readonly days: readonly DaySummary[] }) {
  const latest = (family: string) => days.filter((day) => day.family === family && day.status !== 'annulled').sort((a, b) => b.ballotDate.localeCompare(a.ballotDate))[0]
  return (
    <HomeBand id="harta" labelledBy="alegeri-harta-titlu">
      <HubSectionHead
        titleId="alegeri-harta-titlu"
        title={t`Harta, pe județe`}
        lede={t`Primăriile, președintele, prezența și europarlamentarele, județ cu județ. Treci cu mouse-ul peste un județ pentru cifrele lui.`}
        aside={<BandMore href={analyze('harta')}>{t`Harta, pe localități`}</BandMore>}
      />
      <div className="mt-10">
        <FrontDoorMaps runoff={latest('presidential')} european={latest('european')} />
      </div>
    </HomeBand>
  )
}

/** The colour of a kind of election in the turnout band: navy steps from the design system, the local days muted. */
const FAMILY_FILL: Readonly<Record<TurnoutFamily, string>> = {
  presidential: 'bg-choropleth-5',
  parliamentary: 'bg-choropleth-3',
  european: 'bg-choropleth-2',
  local: 'bg-muted-foreground/45',
}
const FAMILY_ORDER: readonly TurnoutFamily[] = ['presidential', 'parliamentary', 'european', 'local']

/**
 * How many voted on every national ballot day 1990-2025 (the Prezență view's read): a column per day, as tall as
 * the count, coloured by the kind of election. A rate only where the API serves one (owner, 29 November 2026).
 */
function TurnoutBand() {
  const format = useFormat()
  const pct = usePct()
  const days = useTurnoutDays()
  const millions = new Intl.NumberFormat(format.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const list = days.data ?? []
  const widest = Math.max(1, ...list.map((day) => day.voted ?? 0))
  const describe = (day: TurnoutDay) =>
    `${dayLabel(day.key)}: ${day.voted === null ? t`numărul votanților nu e în date` : t`${millions.format(day.voted / 1_000_000)} mil. au votat`}${day.rate === null ? '' : `, ${pct(day.rate)}`}`
  return (
    <HomeBand id="prezenta" labelledBy="alegeri-prezenta-titlu">
      <HubSectionHead
        titleId="alegeri-prezenta-titlu"
        title={t`Câți au votat, 1990–2025`}
        lede={
          <>
            {t`Fiecare zi de vot pe țară: prezidențiale, parlamentare, europarlamentare și locale. Rata, doar unde o dă sursa.`}{' '}
            <HubInfoNote>{t`Listele de alegători nu numără aceeași populație de la o alegere la alta (listele permanente, cele suplimentare, străinătatea), așa că rata pe țară apare doar unde sursa o publică.`}</HubInfoNote>
          </>
        }
        aside={<BandMore href={analyze('prezenta')}>{t`Prezența, zi cu zi și pe județe`}</BandMore>}
      />
      {days.isPending ? <div className="mt-10 h-56 animate-pulse bg-muted/30" /> : null}
      {days.isError ? <p className="mt-10 text-sm text-muted-foreground">{t`Nu am putut citi prezența. Reîncearcă peste câteva secunde.`}</p> : null}
      {list.length ? (
        <figure className="mt-10">
          <ol className="flex h-56 items-end gap-[3px] border-b" role="img" aria-label={`${t`Câți au votat`}: ${list.map(describe).join('; ')}`}>
            {list.map((day) => (
              <li key={day.key} className="flex h-full min-w-0 flex-1 items-end" title={describe(day)}>
                <span
                  className={cn('block w-full', FAMILY_FILL[specOf(day.key).family], ANNULLED_DAYS.includes(day.key) && 'opacity-40')}
                  style={{ height: `${(100 * (day.voted ?? 0)) / widest}%` }}
                />
              </li>
            ))}
          </ol>
          <div className="mt-1.5 flex justify-between text-xs tabular-nums text-muted-foreground" aria-hidden="true">
            <span>{dayDate(list[0]?.key ?? '').slice(0, 4)}</span>
            <span>{dayDate(list[list.length - 1]?.key ?? '').slice(0, 4)}</span>
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-foreground">
            {FAMILY_ORDER.map((family) => (
              <li key={family} className="inline-flex items-center gap-1.5">
                <span className={cn('size-2.5 rounded-[2px]', FAMILY_FILL[family])} aria-hidden="true" />
                {familyLabel(family)}
              </li>
            ))}
            <li className="text-muted-foreground">{t`estompat: turul anulat din 24 noiembrie 2024`}</li>
          </ul>
        </figure>
      ) : null}
    </HomeBand>
  )
}

/** The kinds of election the full list groups by, in the order they are listed. */
const KINDS: readonly string[] = ['presidential', 'parliamentary', 'european', 'local', 'referendum']

const isAnnulled = (event: ElectionEvent) => event.occurrences.length > 0 && event.occurrences.every((occurrence) => occurrence.status === 'annulled')

/** One election as a link: its year (its first day when the kind has two that year), an annulled one marked. */
function EventLink({ event, twice }: { readonly event: ElectionEvent; readonly twice: boolean }) {
  const format = useFormat()
  const first = event.occurrences.slice().sort((a, b) => a.ballotDate.localeCompare(b.ballotDate))[0]
  return (
    <a
      href={eventHref(event.eventKey)}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-1.5 text-sm tabular-nums text-foreground underline-offset-4 hover:bg-muted/60 hover:underline sm:min-h-8"
      aria-label={`${familyName(event.family)} ${twice && first ? format.day(first.ballotDate) : event.year}${isAnnulled(event) ? `, ${t`anulate`}` : ''}`}
    >
      {twice && first ? format.day(first.ballotDate) : event.year}
      {isAnnulled(event) ? <span className="text-xs text-muted-foreground">{t`anulate`}</span> : null}
    </a>
  )
}

/** Layout A: one row per kind of election, its years as links, oldest first. */
function ByKind({ events }: { readonly events: readonly ElectionEvent[] }) {
  return (
    <dl className="mt-10 divide-y border-y">
      {KINDS.map((kind) => {
        const list = events.filter((event) => event.family === kind).sort((a, b) => a.eventKey.localeCompare(b.eventKey))
        if (list.length === 0) return null
        return (
          <div key={kind} className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6">
            <dt className="text-sm font-medium text-foreground sm:pt-1.5">
              {familyName(kind)}
              <span className="ml-2 font-normal tabular-nums text-muted-foreground">{list.length}</span>
            </dt>
            <dd className="-mx-1.5 flex flex-wrap items-center gap-x-0.5 gap-y-0.5">
              {list.map((event) => (
                <EventLink key={event.eventKey} event={event} twice={list.filter((item) => item.year === event.year).length > 1} />
              ))}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

/** Layout B: one column per decade, its elections by kind, oldest first. */
function ByDecade({ events }: { readonly events: readonly ElectionEvent[] }) {
  const decades = [1990, 2000, 2010, 2020]
  return (
    <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-8 border-t pt-8 sm:grid-cols-2 lg:grid-cols-4">
      {decades.map((decade) => {
        const list = events.filter((event) => event.year >= decade && event.year < decade + 10)
        return (
          <section key={decade} aria-label={t`Anii ${decade}`}>
            <h3 className="text-sm font-semibold text-foreground">{t`Anii ${decade}`}</h3>
            <dl className="mt-3 space-y-2">
              {KINDS.flatMap((kind) => {
                const ofKind = list.filter((event) => event.family === kind).sort((a, b) => a.eventKey.localeCompare(b.eventKey))
                return ofKind.length
                  ? [
                      <div key={kind}>
                        <dt className="text-xs text-muted-foreground">{familyName(kind)}</dt>
                        <dd className="-mx-1.5 flex flex-wrap">
                          {ofKind.map((event) => (
                            <EventLink key={event.eventKey} event={event} twice={ofKind.filter((item) => item.year === event.year).length > 1} />
                          ))}
                        </dd>
                      </div>,
                    ]
                  : []
              })}
            </dl>
          </section>
        )
      })}
    </div>
  )
}

function AllElectionsBand({ events, layout }: { readonly events: readonly ElectionEvent[]; readonly layout: 'kind' | 'decade' }) {
  const days = events.reduce((sum, event) => sum + event.occurrences.length, 0)
  return (
    <HomeBand id="toate" labelledBy="alegeri-toate-titlu">
      <HubSectionHead
        titleId="alegeri-toate-titlu"
        title={t`Toate alegerile`}
        lede={t`${events.length} alegeri și referendumuri, cu ${days} zile de vot. Fiecare an duce la pagina alegerii, cu toate cursele ei.`}
      />
      {layout === 'kind' ? <ByKind events={events} /> : <ByDecade events={events} />}
    </HomeBand>
  )
}

/** Six places to start, each one view and section of the analytics page (the address the page itself writes). */
function StartBand() {
  const cards = [
    { title: t`Cele mai strânse curse la primărie`, text: t`Diferența dintre primii doi, în fiecare localitate.`, href: analyze('curse', 'stranse') },
    { title: t`Partidele din 1990 încoace`, text: t`Ponderea fiecărui partid la fiecare alegere, cu familiile politice legate.`, href: analyze('partide', 'timp') },
    { title: t`Ce a câștigat fiecare partid`, text: t`Voturi și mandate câștigate sau pierdute între două alegeri.`, href: analyze('partide', 'castiguri') },
    { title: t`Primăriile, pe județe`, text: t`Mandatele de primar și de consilier, județ cu județ.`, href: analyze('mandate', 'judete') },
    { title: t`Prezența, pe județe`, text: t`Câți au votat în fiecare județ, la fiecare alegere care o publică.`, href: analyze('prezenta', 'judete') },
    { title: t`Votul din străinătate`, text: t`Câți au votat în afara țării și ce pondere au avut.`, href: analyze('prezenta', 'strainatate') },
  ]
  return (
    <section aria-labelledby="alegeri-start-titlu" className="border-b">
      <RuledFrame className="py-14 sm:py-20">
        <HubSectionHead titleId="alegeri-start-titlu" title={t`De aici poți începe`} />
        <ul className="mt-8 grid gap-px border bg-border/70 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => (
            <li key={card.href}>
              <a href={card.href} className="group relative block h-full bg-background p-5 transition-colors hover:bg-muted/40">
                <span className="block pr-6 text-base font-semibold tracking-tight text-foreground">{card.title}</span>
                <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{card.text}</span>
                <ArrowUpRight aria-hidden="true" className="absolute right-4 top-5 size-4 text-muted-foreground transition-colors group-hover:text-foreground" />
              </a>
            </li>
          ))}
        </ul>
      </RuledFrame>
    </section>
  )
}

// ───────────────────────────────────────────────────────────── the page ──

export function ElectionsFrontDoor({ layout = 'kind' }: { readonly layout?: 'kind' | 'decade' }) {
  const { events, days } = useBallotDays()
  const sorted = days.data ?? []
  return (
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']" data-dev-marker={PROTOTYPE_MARKER}>
      <Head events={events.data} />
      <HomeSectionNav title={t`Alegeri`} sections={sections()} />
      <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
        <RuledFrame>{events.data?.length ? <Figures events={events.data} days={sorted} /> : events.isLoading ? <div className="h-36 animate-pulse bg-muted/30" /> : null}</RuledFrame>
      </section>
      {days.isError || events.isError ? (
        <RuledFrame className="py-10 text-sm text-muted-foreground">{t`Nu am putut citi rezultatele. Reîncearcă peste câteva secunde.`}</RuledFrame>
      ) : null}
      {events.data && days.data ? (
        <>
          <ParliamentBand days={sorted} />
          <LocalBand />
          <PresidentBand events={events.data} days={sorted} />
          <MapBand days={sorted} />
          <TurnoutBand />
        </>
      ) : null}
      {events.data ? <AllElectionsBand events={events.data} layout={layout} /> : null}
      <StartBand />
      <PageSources events={events.data} />
    </div>
  )
}

