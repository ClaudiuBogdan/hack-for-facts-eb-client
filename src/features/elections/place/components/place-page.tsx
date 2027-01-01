import { formatIsoDate } from '../../catalog/elections-catalog-text'
import { MAYOR_YEARS } from '../../lib/mayor-ballots'
import { useReferendumValidity } from '../../analytics/hooks/use-elections-analytics'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { ArrowLeft, Building2, Flag, Landmark, Star, Users, Vote } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { HomeBand, HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import { useIssueDescriptions } from '../../hooks/use-issue-descriptions'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { ValidityMark } from '../../catalog/referendum-validity-mark'
import { REFERENDUM_SECOND_DAY } from '../../analytics/lib/referendum-questions'
import { dayLabel } from '../../analytics/lib/turnout-days'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { CountsNotes, NoteMarks } from '../../analytics/components/prezenta-charts'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { lineLabel } from '../../analytics/lib/lines'
import { NOTE_COUNT, distinctNotes } from '../../analytics/lib/turnout'
import { BandPending, ShareBars, type ShareRow } from '../../front-door/components/front-door-parts'
import { usePlaceBallots, usePlaceIdentity, usePlaceTurnouts } from '../hooks/use-place'
import { placeDocumentTitle } from '../lib/place-head'
import { COMPARISONS, EARLIER_EUROPEAN, EARLIER_PRESIDENT, firstOf, isPersonRace, placeBatchOf, placeElections, presidentialRound, rowsShown, shareIn, type Contender, type PlaceBallot, type PlaceElection, type PlaceIdentity, type PlaceLead, type PlaceTurnout } from '../lib/place'

/**
 * `/alegeri/loc/<SIRUTA>`, one locality's elections (owner, 30 November 2026; design: `docs/design/elections/pages.md`,
 * Place page): local first, then Parliament, the president, the European Parliament and turnout, each compared
 * with the county where the data serves it. A candidate reads as on a contest page: an independent by the ballot
 * name, a party candidate by the printed name alongside the party when available. The head follows companies' profile
 * head and the entity-header rule (the whole name, never clamped); the bar is the hubs' icon bar.
 *
 * The server renders the place and, for a current place, its original turnout and each ballot's first place with the
 * link to its page. The browser reads the ballots, whose bars take the place of that sentence, the remaining turnout and
 * any identity the server could not resolve before its deadline.
 */

/** A row's name as the ballot prints it; several independents counted together under the contest page's word for them. */
const printedName = (contender: Contender) => (contender.bucket ? lineLabel('ind') : contender.name)

type Turnouts = Readonly<Record<string, PlaceTurnout | null>>
type Ballots = Readonly<Record<string, PlaceBallot | null>>
type Leads = Readonly<Record<string, PlaceLead | null>>

function sections(place: PlaceIdentity): readonly HomeSection[] {
  return [
    { id: 'primaria', label: place.shape === 'sector' ? t`Primăriile` : t`Primăria`, icon: Building2 },
    ...(place.shape === 'capital' ? [] : [{ id: 'consilii', label: t`Consiliile`, icon: Users }]),
    { id: 'parlament', label: t`Parlament`, icon: Landmark },
    { id: 'presedinte', label: t`Președinte`, icon: Flag },
    { id: 'europarlamentare', label: t`Europarlamentare`, icon: Star },
    { id: 'referendumuri', label: t`Referendumuri`, icon: Vote },
    { id: 'prezenta', label: t`Prezența`, icon: Vote },
  ]
}

/** The county as a reader names it: „județul Cluj", Bucharest as itself. */
const countyPhrase = (code: string) => (code === 'B' ? t`București` : t`județul ${countyNameRo(code) ?? code}`)

/** The headline's size by the name's length: a long name keeps its whole self, a step smaller (entity-header rule). */
const nameSize = (name: string) => (name.length > 22 ? 'text-[2.25rem] sm:text-5xl lg:text-6xl' : 'text-[2.75rem] sm:text-6xl lg:text-7xl')

/** The contest page's area for this place: none where the contest is the place's own, else the scope the page read. */
function scopeLoc(place: PlaceIdentity, election: PlaceElection & { readonly contest: string }): string | undefined {
  const scope = election.scope === 'county' ? `county:${place.countyCode}` : `uat:${place.siruta}`
  return election.contest.endsWith(`:${scope}`) ? undefined : scope
}

type BallotsState = { readonly data: Ballots | undefined; readonly pending: boolean; readonly failed: boolean; readonly retry: () => void }

/** A ballot's room, from the server's HTML on: the bars take the place of the sentence (`BALLOT_ROOM`). */
const ROOM_CLASS = 'min-h-(--room-phone) sm:min-h-(--room-wide)'

/**
 * One election's block: its title, the turnout as the source gives it, its rows, and the link to the race's page
 * with the full ballot. A race the server does not compute names no first place.
 */
function Ballot({
  place,
  election,
  title,
  ballots,
  turnouts,
  before,
  lead,
  children,
}: {
  readonly place: PlaceIdentity
  readonly election: PlaceElection | undefined
  readonly title: string
  readonly ballots: BallotsState
  readonly turnouts: Turnouts | undefined
  readonly children?: ReactNode
  /** The same place at an earlier election, for the short mark. */
  readonly before?: { readonly key: string; readonly year: string }
  /** What the server read of the ballot: its first place, said until the bars say it, and the room of the bars; null where there are no votes. */
  readonly lead?: PlaceLead | null
}) {
  const format = useAnalyticsFormat()
  if (!election) return null
  const ballot = ballots.data?.[election.key]
  const turnout = turnouts?.[election.key]
  const referendum = election.office.startsWith('referendum:')
  const counted = turnout ?? lead?.turnout
  const figure = counted ? (counted.rate !== null ? t`prezență ${format.pct(counted.rate)}` : counted.voted !== null ? t`au votat ${format.n(counted.voted)}` : null) : null
  const earlier = before ? ballots.data?.[before.key] : undefined
  const shown = (ballot?.contenders ?? []).slice(0, rowsShown(election.key))
  // A share the API leaves out (votes that count other voters) is never made up: the rows then show the votes alone.
  const shared = shown.every((contender) => contender.share !== null)
  const rows: readonly ShareRow[] = shown.map((contender, index) => ({
    key: `${index}-${contender.name}`,
    name: printedName(contender),
    full: contender.full,
    line: contender.line,
    share: contender.share ?? 0,
    suspect: contender.suspect,
    ...(!isPersonRace(election.key) && earlier ? { before: shareIn(earlier, contender) } : {}),
  }))
  const first = firstOf({ election, ballot, turnout })
  const said = ballot ? null : lead?.first
  const room = lead?.room
  const comparison = COMPARISONS[election.key]
  const inCounty = first && comparison?.county ? shareIn(ballots.data?.[comparison.county], first) : undefined
  const inNation = first && comparison ? shareIn(ballots.data?.[comparison.nation], first) : undefined
  return (
    <section aria-label={title} className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-4 text-sm">
        <h3 className="font-medium text-foreground">{title}</h3>
        {figure ? <span className="shrink-0 text-muted-foreground">{figure}</span> : null}
      </div>
      {ballot?.question ? <p className="mb-3 text-sm">{ballot.question}</p> : null}
      <div {...(room ? { 'data-ballot-room': '', className: ROOM_CLASS, style: { '--room-phone': `${room[0]}rem`, '--room-wide': `${room[1]}rem` } as CSSProperties } : {})}>
        {said ? <p className="text-sm text-foreground" data-testid="loc-primul">{firstLine({ format, election, first: said })}</p> : null}
        {ballot && shared && !referendum ? (
          <ShareBars rows={rows} pct={(share) => format.pct(share)} wide {...(before ? { beforeYear: before.year } : {})} />
        ) : ballot ? (
          <ol className="space-y-1.5 text-sm">
            {shown.map((contender, index) => (
              <li key={`${index}-${contender.name}`} className="flex items-baseline justify-between gap-4">
                <span className="min-w-0 break-words text-foreground" title={contender.full ?? printedName(contender)}>{printedName(contender)}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{t`${format.n(contender.votes)} voturi`}{referendum && contender.share !== null ? ` · ${format.pct(contender.share)}` : ''}</span>
              </li>
            ))}
          </ol>
        ) : ballots.pending && lead !== null ? (
          said ? null : <div className={cn('animate-pulse bg-muted/30', room ? ROOM_CLASS : 'h-24')} aria-hidden="true" />
        ) : ballots.failed ? (
          <ElectionsLoadError onRetry={ballots.retry}>{t`Nu am putut citi voturile.`}</ElectionsLoadError>
        ) : (
          <p className="text-sm text-muted-foreground">—</p>
        )}
        {turnout?.annulled ? null : ballot?.incomplete ? (
          <p className="mt-2 text-xs text-muted-foreground">{t`Sursa nu stabilește lista completă a concurenților. Afișăm voturile raportate, fără clasament.`}</p>
        ) : ballot && !referendum && turnout?.race === null ? (
          <p className="mt-2 text-xs text-muted-foreground">{t`Clasament necalculat: voturile nu numără aceiași votanți sau au un defect cunoscut.`}</p>
        ) : null}
        {ballot && !referendum && !ballot.incomplete && !turnout?.annulled && turnout?.race?.tied ? <p className="mt-2 text-xs text-muted-foreground">{t`Egalitate între primii doi.`}</p> : null}
        {!shared && ballot ? <p className="mt-2 text-xs text-muted-foreground">{t`Ponderile lipsesc: sursa nu le calculează din voturile valabile ale locului.`}</p> : null}
        {first?.share != null && (inCounty !== undefined || inNation !== undefined) ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {[
              t`${first.name}: ${format.pct(first.share)} aici`,
              ...(inCounty !== undefined && place.countyCode ? [t`${format.pct(inCounty)} în ${countyPhrase(place.countyCode)}`] : []),
              ...(inNation !== undefined ? [t`${format.pct(inNation)} în țară`] : []),
            ].join(', ')}
            .
          </p>
        ) : null}
      </div>
      {turnout?.annulled ? <p className="mt-2 text-xs text-muted-foreground">{t`Scrutin anulat`}</p> : null}
      {children}
      {(ballot || lead) && election.contest ? (
        <Link
          to="/alegeri/contest/$contestKey"
          params={{ contestKey: election.contest }}
          search={{ loc: scopeLoc(place, { ...election, contest: election.contest }) } as never}
          className="mt-3 inline-flex min-h-11 items-center text-xs font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0"
        >
          {t`Toate voturile, pe pagina cursei`}
        </Link>
      ) : null}
    </section>
  )
}

/**
 * Who received the most votes here, on which day and in which round. Of this place's votes, whatever the contest is for;
 * never that anybody won: the first of a first round goes to a second, and a council's first list has no majority by it.
 */
function firstLine({ format, election, first }: { readonly format: ReturnType<typeof useAnalyticsFormat>; readonly election: PlaceElection; readonly first: NonNullable<PlaceLead['first']> }) {
  const date = formatIsoDate(format.locale, election.occurrence.slice(-10))
  const round = presidentialRound(election.key)
  const { name } = first
  // A share the source leaves out is not computed: the votes stand in its place.
  const much = first.share !== null ? format.pct(first.share) : plural(first.votes, { one: '# vot', few: '# voturi', other: '# de voturi' })
  if (!isPersonRace(election.key) && first.line !== 'ind') return t`${date}: lista ${name} a primit cele mai multe voturi aici, ${much}.`
  if (round !== undefined) return t`Turul ${round}, ${date}: ${name} a primit cele mai multe voturi aici, ${much}.`
  return t`${date}: ${name} a primit cele mai multe voturi aici, ${much}.`
}

function juneTurnout(turnouts: Turnouts) {
  return 'mayor2024FirstDay' in turnouts ? turnouts.mayor2024FirstDay : turnouts.mayor2024 ?? turnouts.generalMayor2024
}

function Head({ place, turnouts, notes }: { readonly place: PlaceIdentity; readonly turnouts: Turnouts | undefined; readonly notes: readonly string[] }) {
  const format = useAnalyticsFormat()
  const name = formatEntityDisplayName(place.name, format.locale)
  const registered = turnouts ? juneTurnout(turnouts)?.registered ?? null : null
  const shape = place.shape === 'capital' ? t`Capitala` : place.shape === 'sector' ? t`sector al Capitalei` : place.countyCode ? t`în ${countyPhrase(place.countyCode)}` : null
  return (
    <section className="relative border-b" aria-labelledby="loc-titlu">
      <TwoLayerLattice idPrefix="alegeri-loc" />
      <RuledFrame className="py-10 sm:py-12 lg:py-12">
        <CornerTicks />
        <div className="min-w-0 max-w-4xl">
          <nav aria-label={t`Ești aici`} className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <Link to="/alegeri" className="group -my-3 inline-flex items-center gap-1.5 py-3 hover:text-foreground">
              <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
              {t`Alegeri`}
            </Link>
          </nav>
          <h1 id="loc-titlu" className={cn('mt-4 font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em]', nameSize(name))}>
            {name}
          </h1>
          <p className="mt-4 max-w-[64ch] text-base leading-relaxed tracking-normal text-muted-foreground sm:text-lg">
            {t`Cum au votat alegătorii din această localitate la alegeri și referendumuri.`}
          </p>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground" data-testid="loc-identitate">
            <span>{shape}</span>
            {registered !== null ? <span>{t`${format.n(registered)} alegători înscriși la localele din 2024`}</span> : null}
            <span className="font-mono text-xs tabular-nums">SIRUTA {place.siruta}</span>
            <CaveatsMarker notes={notes} />
          </p>
        </div>
        <span className="absolute inset-x-0 top-full z-30 mt-px" aria-hidden="true">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}

/** Three figures from the server's read (name-free); one the data cannot give is left out, never shown as 0. */
function Figures({ turnouts }: { readonly turnouts: Turnouts }) {
  const format = useAnalyticsFormat()
  const link = (hash: string) => (label: ReactNode, className: string) => (
    <a href={`#${hash}`} className={className}>
      {label}
    </a>
  )
  const local = juneTurnout(turnouts)
  const runoff = turnouts['p2025b']
  const european = turnouts['eu2024']
  const facts: HubFact[] = [
    ...(local?.voted != null
      ? [{ key: 'locale', value: local.voted, digits: 0, label: local.annulled ? t`Au votat la scrutinul anulat pentru primar` : t`Au votat la alegerile locale`, note: local.registered != null ? t`din ${format.n(local.registered)} înscriși, 9 iunie 2024` : t`9 iunie 2024`, link: link('prezenta') }]
      : []),
    ...(runoff?.rate != null ? [{ key: 'prezidentiale', value: 100 * runoff.rate, digits: 2, unit: '%', label: t`Prezență, turul 2 al prezidențialelor`, note: t`18 mai 2025, calculată din cifrele oficiale`, link: link('presedinte') }] : []),
    ...(european?.rate != null ? [{ key: 'europarlamentare', value: 100 * european.rate, digits: 2, unit: '%', label: t`Prezență la europarlamentare`, note: t`9 iunie 2024, calculată din cifrele oficiale`, link: link('europarlamentare') }] : []),
  ]
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow="down" />
}

function referendumTitle(election: PlaceElection, locale: string) {
  const start = election.occurrence.slice(-10)
  const end = REFERENDUM_SECOND_DAY[start]
  const first = formatIsoDate(locale, start)
  // „6–7 octombrie 2018”: both days are of one month, and the day is the first number in either language.
  const date = end ? first.replace(/\d+/u, (day) => `${day}–${Number(end.slice(-2))}`) : first
  const number = election.office.slice('referendum:q'.length)
  return election.contest?.endsWith(':national') ? t`Referendum național · ${date} · întrebarea ${number}` : t`Referendum local · ${date} · întrebarea ${number}`
}

function PlaceReferendums({ place, elections, ballots, turnouts, leads }: {
  readonly place: PlaceIdentity
  readonly elections: readonly PlaceElection[]
  readonly ballots: BallotsState
  readonly turnouts: Turnouts | undefined
  readonly leads: Leads | undefined
}) {
  const { locale } = useAnalyticsFormat()
  const validity = useReferendumValidity()
  const questions = elections.filter(e => e.office.startsWith('referendum:')).sort((a, b) => b.occurrence.slice(-10).localeCompare(a.occurrence.slice(-10)))
  return (
    <HomeBand id="referendumuri" labelledBy="loc-referendumuri">
      <HubSectionHead titleId="loc-referendumuri" title={t`Referendumuri`} />
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
        {questions.map(election => (
          <Ballot key={election.key} place={place} election={election} title={referendumTitle(election, locale)} ballots={ballots} turnouts={turnouts} lead={leads?.[election.key]}>
            <p className="mt-2"><ValidityMark state={validity} validity={validity.of(election.occurrence)} /></p>
          </Ballot>
        ))}
      </div>
    </HomeBand>
  )
}

const TURNOUT_ROWS: readonly (readonly [string, () => string])[] = [
  ['p2025b', () => t`Prezidențiale 2025, turul 2`],
  ['p2025a', () => t`Prezidențiale 2025, turul 1`],
  ['chamber2024', () => t`Parlamentare 2024`],
  ['p2024', () => t`Prezidențiale 2024, turul 1 (anulat)`],
  ['mayor2024', () => t`Locale 2024`],
  ['generalMayor2024', () => t`Locale 2024, primarul general`],
  ['eu2024', () => t`Europarlamentare 2024`],
  ['chamber2020', () => t`Parlamentare 2020`],
  ['mayor2020', () => t`Locale 2020`],
  ['p2019b', () => t`Prezidențiale 2019, turul 2`],
  ['eu2019', () => t`Europarlamentare 2019`],
  ['mayor2016', () => t`Locale 2016`],
  ['mayor2012', () => t`Locale 2012`],
]

/** How many voted here at each election: the counts as the source gives them, each with its notes; the rate only where served. */
function TurnoutBand({ place, turnouts, errors }: {
  readonly place: PlaceIdentity
  readonly turnouts: Turnouts | undefined
  readonly errors: readonly { readonly label: string; readonly retry: () => void }[]
}) {
  const format = useAnalyticsFormat()
  const elections = placeElections(place)
  const labels = new Map(TURNOUT_ROWS)
  for (const key of [...EARLIER_PRESIDENT, ...EARLIER_EUROPEAN]) labels.set(key, () => dayLabel(key))
  for (const election of elections) {
    if (!election.mayorDay) continue
    const date = formatIsoDate(format.locale, election.occurrence.slice(-10))
    // Only the mayor's ballot is ever annulled on these days, never the whole local elections.
    labels.set(election.key, () => turnouts?.[election.key]?.annulled ? t`Primar · ${date} (scrutin anulat)` : t`Locale · ${date}`)
  }
  const rows = elections.flatMap(election => {
    if (election.mayorDay === 'general' && !turnouts?.[election.key]) return []
    const name = election.office.startsWith('referendum:') ? () => referendumTitle(election, format.locale) : labels.get(election.key)
    if (!name || !turnouts || !(election.key in turnouts) || (place.shape === 'sector' && election.key === 'generalMayor2024')) return []
    return [{ key: election.key, name, date: election.occurrence.slice(-10) }]
  }).sort((a, b) => b.date.localeCompare(a.date))

  const notes = distinctNotes(rows.map(({ key }) => turnouts?.[key]?.notes ?? []))
  const cell = (turnout: PlaceTurnout | null | undefined, count: 'registered' | 'voted') => {
    const value = turnout?.[count]
    if (value == null) return <span className="text-muted-foreground">—</span>
    return (
      <>
        {format.n(value)}
        <NoteMarks notes={(turnout?.notes ?? []).filter((note) => NOTE_COUNT[note] === count)} all={notes} />
      </>
    )
  }
  return (
    <HomeBand id="prezenta" labelledBy="loc-prezenta">
      <HubSectionHead
        titleId="loc-prezenta"
        title={t`Câți au votat aici`}
        lede={t`Alegătorii înscriși și cei care au votat, la fiecare alegere. Rata prezenței este calculată din cifrele oficiale, acolo unde este disponibilă.`}
      />
      {turnouts ? (
        <>
          <div className="mt-10 max-w-3xl overflow-x-auto border-y" data-testid="loc-prezenta">
            <table className="w-full text-sm">
              <caption className="sr-only">{t`Câți au votat aici, la fiecare alegere`}</caption>
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-3 text-left font-medium">{t`Alegerea`}</th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">{t`Au votat`}</th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">{t`Înscriși`}</th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">{t`Prezență`}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map(({ key, name }) => {
                  const turnout = turnouts[key]
                  return (
                    <tr key={key}>
                      <th scope="row" className="py-2 pr-3 text-left font-normal text-foreground">{name()}</th>
                      <td className="py-2 pl-3 text-right tabular-nums">{cell(turnout, 'voted')}</td>
                      <td className="py-2 pl-3 text-right tabular-nums">{cell(turnout, 'registered')}</td>
                      <td className="py-2 pl-3 text-right tabular-nums">{turnout?.rate != null ? format.pct(turnout.rate) : <span className="text-muted-foreground">{turnout ? t`nu e dată` : '—'}</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <CountsNotes notes={notes} />
        </>
      ) : errors.length === 0 ? (
        <BandPending>{t`Aici apar alegătorii înscriși și cei care au votat, la fiecare alegere.`}</BandPending>
      ) : null}
      {errors.map(error => <ElectionsLoadError key={error.label} onRetry={error.retry}>{error.label}</ElectionsLoadError>)}
    </HomeBand>
  )
}

export function PlacePage({
  siruta,
  initialIdentity,
  initialTurnouts,
  leads,
}: {
  readonly siruta: string
  readonly initialIdentity?: PlaceIdentity
  readonly initialTurnouts?: Turnouts
  readonly leads?: Leads
}) {
  const format = useAnalyticsFormat()
  const identity = usePlaceIdentity(siruta, initialIdentity)
  const place = identity.data ?? undefined
  const { i18n } = useLingui()
  useClientDocumentTitle(place ? placeDocumentTitle(i18n, format.locale, place) : null)
  const turnoutRead = usePlaceTurnouts(place, initialTurnouts)
  const ballots = {
    base: usePlaceBallots(place, 'base'),
    earlier: usePlaceBallots(place, 'earlier'),
    referendums: usePlaceBallots(place, 'referendums'),
  }
  const turnouts = turnoutRead.data || ballots.earlier.turnouts || ballots.referendums.turnouts
    ? { ...turnoutRead.data, ...ballots.earlier.turnouts, ...ballots.referendums.turnouts }
    : undefined
  const descriptions = useIssueDescriptions([
    ...Object.values(turnouts ?? {}).flatMap(row => row?.issues ?? []),
    ...Object.values(ballots).flatMap(batch => Object.values(batch.data ?? {}).flatMap(row => row?.issues ?? [])),
  ])
  if (!place) {
    return (
      <RuledFrame className="py-20 text-sm text-muted-foreground">
        {identity.isError ? t`Nu am putut citi localitatea. Reîncearcă peste câteva secunde.` : identity.data === null ? t`Nu avem alegeri pentru această localitate.` : t`Se citește localitatea…`}
      </RuledFrame>
    )
  }
  const elections = new Map(placeElections(place).map((election) => [election.key, election]))
  const ballot = (key: string, title: string, options: Partial<Parameters<typeof Ballot>[0]> = {}) => (
    <Ballot key={key} place={place} election={elections.get(key)} title={title} ballots={ballots[placeBatchOf(key)]} turnouts={turnouts} lead={leads?.[key]} {...options} />
  )
  const name = formatEntityDisplayName(place.name, format.locale)
  return (
    // `ss03`: Inter's round commas and quotes, as on the hubs.
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <Head place={place} turnouts={turnouts} notes={[...descriptions, t`Înscrișii nu numără aceeași populație la toate alegerile (liste permanente, suplimentare), așa că o rată calculată din ei nu ar fi comparabilă.`]} />
      <HomeSectionNav title={name} sections={sections(place)} />
      <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
        <RuledFrame>
          {turnoutRead.data ? (
            <Figures turnouts={turnoutRead.data} />
          ) : turnoutRead.isError ? null : (
            <BandPending className="mt-0 min-h-36">{t`Aici apar câți au votat la locale și prezența la prezidențiale și europarlamentare.`}</BandPending>
          )}
        </RuledFrame>
      </section>

      <HomeBand id="primaria" labelledBy="loc-primaria">
        <HubSectionHead
          titleId="loc-primaria"
          title={place.shape === 'capital' ? t`Primarul general și Consiliul General, 2024` : place.shape === 'sector' ? t`Primăriile, 2012–2024` : t`Primăria, 2012–2024`}
          lede={t`Candidații la fiecare alegere locală, cu ponderea voturilor valabile.`}
        />
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2" data-testid="loc-primaria">
          {place.shape === 'capital'
            ? [ballot('generalMayor2024', t`Primarul general, 2024`), ballot('generalCouncil2024', t`Consiliul General, 2024`)]
            : [
                ...(place.shape === 'sector' ? [ballot('generalMayor2024', t`Primarul general, 2024 (voturile din sector)`)] : []),
                ...MAYOR_YEARS.map(year => {
                  const key = `mayor${year}`
                  const title = place.shape === 'sector' ? t`Primarul sectorului, ${year}` : t`Primar, ${year}`
                  const election = elections.get(key)
                  return ballot(key, election?.mayorDay ? `${title} · ${formatIsoDate(format.locale, election.occurrence.slice(-10))}` : title)
                }),
              ]}
        </div>
      </HomeBand>

      {place.shape === 'capital' ? null : (
        <HomeBand id="consilii" labelledBy="loc-consilii">
          <HubSectionHead titleId="loc-consilii" title={t`Consiliile, 2024`} lede={t`Voturile pentru liste la consiliul local și la cel județean, aici.`} />
          <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
            {ballot('council2024', place.shape === 'sector' ? t`Consiliul local al sectorului` : t`Consiliul local`)}
            {place.shape === 'sector' ? ballot('generalCouncil2024', t`Consiliul General (voturile din sector)`) : ballot('countyCouncil2024', t`Consiliul județean (voturile de aici)`)}
          </div>
        </HomeBand>
      )}

      <HomeBand id="parlament" labelledBy="loc-parlament">
        <HubSectionHead titleId="loc-parlament" title={t`Parlamentul, 2020–2024`} lede={t`Voturile de aici la Cameră și la Senat. Semnul scurt arată ponderea din 2020.`} />
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
          {ballot('chamber2024', t`Camera Deputaților, 2024`, { before: { key: 'chamber2020', year: '2020' } })}
          {ballot('senate2024', t`Senatul, 2024`, { before: { key: 'senate2020', year: '2020' } })}
        </div>
      </HomeBand>

      <HomeBand id="presedinte" labelledBy="loc-presedinte">
        <HubSectionHead titleId="loc-presedinte" title={t`Președintele, 2000–2025`} lede={t`Fiecare tur, cu voturile de aici. Primul tur din 24 noiembrie 2024 a fost anulat.`} />
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
          {ballot('p2025b', t`2025, turul 2 · 18 mai`)}
          {ballot('p2025a', t`2025, turul 1 · 4 mai`)}
          {ballot('p2024', t`2024, turul 1 · 24 noiembrie (anulat)`)}
          {ballot('p2019b', t`2019, turul 2 · 24 noiembrie`)}
          {EARLIER_PRESIDENT.map(key => ballot(key, dayLabel(key)))}
        </div>
      </HomeBand>

      <HomeBand id="europarlamentare" labelledBy="loc-europarlamentare">
        <HubSectionHead titleId="loc-europarlamentare" title={t`Parlamentul European, 2007–2024`} lede={t`Voturile de aici pentru fiecare listă. Semnul scurt arată ponderea din 2019.`} />
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
          {ballot('eu2024', t`2024`, { before: { key: 'eu2019', year: '2019' } })}
          {ballot('eu2019', t`2019`)}
          {EARLIER_EUROPEAN.map(key => ballot(key, dayLabel(key)))}
        </div>
      </HomeBand>

      <PlaceReferendums place={place} elections={[...elections.values()]} ballots={ballots.referendums} turnouts={turnouts} leads={leads} />
      <TurnoutBand place={place} turnouts={turnouts} errors={[
        ...(turnoutRead.isError ? [{ label: t`Nu am putut citi prezența.`, retry: () => void turnoutRead.refetch() }] : []),
        ...(ballots.earlier.failed ? [{ label: t`Nu am putut citi prezența la prezidențialele și europarlamentarele anterioare.`, retry: ballots.earlier.retry }] : []),
        ...(ballots.referendums.failed ? [{ label: t`Nu am putut citi prezența la referendumuri.`, retry: ballots.referendums.retry }] : []),
      ]} />
    </div>
  )
}
