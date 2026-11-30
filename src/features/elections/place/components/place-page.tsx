import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ArrowLeft, Building2, Flag, Landmark, Star, Users, Vote } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { HomeBand, HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import { CountsNotes, NoteMarks } from '../../analytics/components/prezenta-charts'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { NOTE_COUNT, distinctNotes } from '../../analytics/lib/turnout'
import { BandPending, ShareBars, type ShareRow } from '../../front-door/components/front-door-parts'
import { usePlaceBallots, usePlaceIdentity, usePlaceTurnouts } from '../hooks/use-place'
import { COMPARISONS, placeElections, shareIn, type PlaceBallot, type PlaceElection, type PlaceIdentity, type PlaceTurnout } from '../lib/place'

/**
 * `/alegeri/loc/<SIRUTA>`, one locality's elections (owner, 30 November 2026; design: `docs/design/elections/pages.md`,
 * Place page): local first, then Parliament, the president, the European Parliament and turnout, each compared
 * with the county where the data serves it. A candidate reads as on a contest page: an independent by the ballot
 * name, a party's candidate (served as the party) by the party's short name. The head follows companies' profile
 * head and the entity-header rule (the whole name, never clamped); the bar is the hubs' icon bar.
 *
 * The place and its turnout arrive rendered by the server (name-free); the vote rows, with the names, are read in
 * the browser.
 */

type Turnouts = Readonly<Record<string, PlaceTurnout | null>>
type Ballots = Readonly<Record<string, PlaceBallot | null>>

function sections(place: PlaceIdentity): readonly HomeSection[] {
  return [
    { id: 'primaria', label: place.shape === 'sector' ? t`Primăriile` : t`Primăria`, icon: Building2 },
    ...(place.shape === 'capital' ? [] : [{ id: 'consilii', label: t`Consiliile`, icon: Users }]),
    { id: 'parlament', label: t`Parlament`, icon: Landmark },
    { id: 'presedinte', label: t`Președinte`, icon: Flag },
    { id: 'europarlamentare', label: t`Europarlamentare`, icon: Star },
    { id: 'prezenta', label: t`Prezența`, icon: Vote },
  ]
}

/** The county as a reader names it: „județul Cluj", Bucharest as itself. */
const countyPhrase = (place: PlaceIdentity) => (place.countyCode === 'B' ? t`București` : t`județul ${countyNameRo(place.countyCode) ?? place.countyCode}`)

/** The headline's size by the name's length: a long name keeps its whole self, a step smaller (entity-header rule). */
const nameSize = (name: string) => (name.length > 22 ? 'text-[2.25rem] sm:text-5xl lg:text-6xl' : 'text-[2.75rem] sm:text-6xl lg:text-7xl')

/** The contest page's area for this place: none where the contest is the place's own, else the scope the page read. */
function scopeLoc(place: PlaceIdentity, election: PlaceElection & { readonly contest: string }): string | undefined {
  const scope = election.scope === 'county' ? `county:${place.countyCode}` : `uat:${place.siruta}`
  return election.contest.endsWith(`:${scope}`) ? undefined : scope
}

type BallotsState = { readonly data: Ballots | undefined; readonly pending: boolean; readonly failed: boolean }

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
  person = false,
  top = 6,
  before,
}: {
  readonly place: PlaceIdentity
  readonly election: PlaceElection | undefined
  readonly title: string
  readonly ballots: BallotsState
  readonly turnouts: Turnouts | undefined
  /** A single-seat race: each row a candidate. */
  readonly person?: boolean
  readonly top?: number
  /** The same place at an earlier election, for the short mark. */
  readonly before?: { readonly key: string; readonly year: string }
}) {
  const format = useAnalyticsFormat()
  if (!election) return null
  const ballot = ballots.data?.[election.key]
  const turnout = turnouts?.[election.key]
  const figure = turnout ? (turnout.rate !== null ? t`prezență ${format.pct(turnout.rate)}` : turnout.voted !== null ? t`au votat ${format.n(turnout.voted)}` : null) : null
  const earlier = before ? ballots.data?.[before.key] : undefined
  const shown = (ballot?.contenders ?? []).slice(0, person ? Math.min(top, 5) : top)
  // A share the API leaves out (votes that count other voters) is never made up: the rows then show the votes alone.
  const shared = shown.every((contender) => contender.share !== null)
  const rows: readonly ShareRow[] = shown.map((contender, index) => ({
    key: `${index}-${contender.name}`,
    name: contender.name,
    line: contender.line,
    share: contender.share ?? 0,
    suspect: contender.suspect,
    ...(!person && earlier ? { before: shareIn(earlier, contender) } : {}),
  }))
  // A first place only where the server computed the race, with no tie, over a complete list of contestants.
  const ranked = ballot !== null && ballot !== undefined && !ballot.incomplete && turnout?.race !== null && turnout?.race !== undefined && !turnout.race.tied
  const first = ranked ? ballot.contenders[0] : undefined
  const comparison = COMPARISONS[election.key]
  const inCounty = first && comparison?.county ? shareIn(ballots.data?.[comparison.county], first) : undefined
  const inNation = first && comparison ? shareIn(ballots.data?.[comparison.nation], first) : undefined
  return (
    <section aria-label={title} className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-4 text-sm">
        <h3 className="font-medium text-foreground">{title}</h3>
        {figure ? <span className="shrink-0 text-muted-foreground">{figure}</span> : null}
      </div>
      {ballot && shared ? (
        <ShareBars rows={rows} pct={(share) => format.pct(share)} wide={person} {...(before ? { beforeYear: before.year } : {})} />
      ) : ballot ? (
        <ol className="space-y-1.5 text-sm">
          {shown.map((contender, index) => (
            <li key={`${index}-${contender.name}`} className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 truncate text-foreground">{contender.name}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{t`${format.n(contender.votes)} voturi`}</span>
            </li>
          ))}
        </ol>
      ) : ballots.pending ? (
        <div className="h-24 animate-pulse bg-muted/30" aria-hidden="true" />
      ) : ballots.failed ? (
        <p className="text-sm text-muted-foreground">{t`Nu am putut citi voturile. Reîncearcă peste câteva secunde.`}</p>
      ) : (
        <p className="text-sm text-muted-foreground">{t`Nu avem date pentru această alegere aici.`}</p>
      )}
      {ballot?.incomplete ? (
        <p className="mt-2 text-xs text-muted-foreground">{t`Sursa nu stabilește lista completă a concurenților. Afișăm voturile raportate, fără clasament.`}</p>
      ) : ballot && turnout?.race === null ? (
        <p className="mt-2 text-xs text-muted-foreground">{t`Clasament necalculat: voturile nu numără aceiași votanți sau au un defect cunoscut.`}</p>
      ) : null}
      {ballot && !ballot.incomplete && turnout?.race?.tied ? <p className="mt-2 text-xs text-muted-foreground">{t`Egalitate între primii doi.`}</p> : null}
      {!shared && ballot ? <p className="mt-2 text-xs text-muted-foreground">{t`Ponderile lipsesc: sursa nu le calculează din voturile valabile ale locului.`}</p> : null}
      {first?.share != null && (inCounty !== undefined || inNation !== undefined) ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {[
            t`${first.name}: ${format.pct(first.share)} aici`,
            ...(inCounty !== undefined ? [t`${format.pct(inCounty)} în ${countyPhrase(place)}`] : []),
            ...(inNation !== undefined ? [t`${format.pct(inNation)} în țară`] : []),
          ].join(', ')}
          .
        </p>
      ) : null}
      {ballot && election.contest ? (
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

function Head({ place, turnouts }: { readonly place: PlaceIdentity; readonly turnouts: Turnouts | undefined }) {
  const format = useAnalyticsFormat()
  const name = formatEntityDisplayName(place.name, format.locale)
  const registered = turnouts?.['mayor2024']?.registered ?? turnouts?.['generalMayor2024']?.registered ?? null
  const shape = place.shape === 'capital' ? t`Capitala` : place.shape === 'sector' ? t`sector al Capitalei` : t`în ${countyPhrase(place)}`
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
            {t`Cum s-a votat aici la fiecare alegere din date: primăria, consiliile, Parlamentul, președintele și Parlamentul European.`}
          </p>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground" data-testid="loc-identitate">
            <span>{shape}</span>
            {registered !== null ? <span>{t`${format.n(registered)} alegători înscriși la localele din 2024`}</span> : null}
            <span className="font-mono text-xs tabular-nums">SIRUTA {place.siruta}</span>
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
  const local = turnouts['mayor2024'] ?? turnouts['generalMayor2024']
  const runoff = turnouts['p2025b']
  const european = turnouts['eu2024']
  const facts: HubFact[] = [
    ...(local?.voted != null
      ? [{ key: 'locale', value: local.voted, digits: 0, label: t`Au votat la alegerile locale`, note: local.registered != null ? t`din ${format.n(local.registered)} înscriși, 9 iunie 2024` : t`9 iunie 2024`, link: link('prezenta') }]
      : []),
    ...(runoff?.rate != null ? [{ key: 'prezidentiale', value: 100 * runoff.rate, digits: 2, unit: '%', label: t`Prezență, turul 2 al prezidențialelor`, note: t`18 mai 2025, cum o dă sursa`, link: link('presedinte') }] : []),
    ...(european?.rate != null ? [{ key: 'europarlamentare', value: 100 * european.rate, digits: 2, unit: '%', label: t`Prezență la europarlamentare`, note: t`9 iunie 2024, cum o dă sursa`, link: link('europarlamentare') }] : []),
  ]
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow="down" />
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
function TurnoutBand({ place, turnouts, failed }: { readonly place: PlaceIdentity; readonly turnouts: Turnouts | undefined; readonly failed: boolean }) {
  const format = useAnalyticsFormat()
  const keys = new Set(placeElections(place).map((election) => election.key))
  const rows = TURNOUT_ROWS.filter(([key]) => keys.has(key) && !(place.shape === 'sector' && key === 'generalMayor2024'))
  const notes = distinctNotes(rows.map(([key]) => turnouts?.[key]?.notes ?? []))
  const cell = (turnout: PlaceTurnout | null | undefined, count: 'registered' | 'voted') => {
    const value = turnout?.[count]
    if (value == null) return <span className="text-muted-foreground">{t`nu avem date`}</span>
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
        lede={
          <>
            {t`Alegătorii înscriși și cei care au votat, la fiecare alegere. Rata, doar unde o dă sursa.`}{' '}
            <HubInfoNote>{t`Înscrișii nu numără aceeași populație la toate alegerile (liste permanente, suplimentare), așa că o rată calculată din ei nu ar fi comparabilă.`}</HubInfoNote>
          </>
        }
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
                {rows.map(([key, name]) => {
                  const turnout = turnouts[key]
                  return (
                    <tr key={key}>
                      <th scope="row" className="py-2 pr-3 text-left font-normal text-foreground">{name()}</th>
                      <td className="py-2 pl-3 text-right tabular-nums">{cell(turnout, 'voted')}</td>
                      <td className="py-2 pl-3 text-right tabular-nums">{cell(turnout, 'registered')}</td>
                      <td className="py-2 pl-3 text-right tabular-nums">{turnout?.rate != null ? format.pct(turnout.rate) : <span className="text-muted-foreground">{t`nu e dată`}</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <CountsNotes notes={notes} />
        </>
      ) : failed ? (
        <p className="mt-10 text-sm text-muted-foreground">{t`Nu am putut citi prezența. Reîncearcă peste câteva secunde.`}</p>
      ) : (
        <BandPending>{t`Aici apar alegătorii înscriși și cei care au votat, la fiecare alegere.`}</BandPending>
      )}
    </HomeBand>
  )
}

export function PlacePage({
  siruta,
  initialIdentity,
  initialTurnouts,
}: {
  readonly siruta: string
  readonly initialIdentity?: PlaceIdentity
  readonly initialTurnouts?: Turnouts
}) {
  const format = useAnalyticsFormat()
  const identity = usePlaceIdentity(siruta, initialIdentity)
  const place = identity.data ?? undefined
  const turnoutRead = usePlaceTurnouts(place, initialTurnouts)
  const ballotRead = usePlaceBallots(place)
  if (!place) {
    return (
      <RuledFrame className="py-20 text-sm text-muted-foreground">
        {identity.isError ? t`Nu am putut citi localitatea. Reîncearcă peste câteva secunde.` : identity.data === null ? t`Nu avem alegeri pentru această localitate.` : t`Se citește localitatea…`}
      </RuledFrame>
    )
  }
  const turnouts = turnoutRead.data
  const ballots: BallotsState = { data: ballotRead.data, pending: ballotRead.isPending, failed: ballotRead.isError }
  const elections = new Map(placeElections(place).map((election) => [election.key, election]))
  const ballot = (key: string, title: string, options: Partial<Parameters<typeof Ballot>[0]> = {}) => (
    <Ballot key={key} place={place} election={elections.get(key)} title={title} ballots={ballots} turnouts={turnouts} {...options} />
  )
  const name = formatEntityDisplayName(place.name, format.locale)
  return (
    // `ss03`: Inter's round commas and quotes, as on the hubs.
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <Head place={place} turnouts={turnouts} />
      <HomeSectionNav title={name} sections={sections(place)} />
      <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
        <RuledFrame>
          {turnouts ? (
            <Figures turnouts={turnouts} />
          ) : turnoutRead.isError ? null : (
            <BandPending className="mt-0 min-h-36">{t`Aici apar câți au votat la locale și prezența la prezidențiale și europarlamentare.`}</BandPending>
          )}
        </RuledFrame>
      </section>

      <HomeBand id="primaria" labelledBy="loc-primaria">
        <HubSectionHead
          titleId="loc-primaria"
          title={place.shape === 'capital' ? t`Primarul general și Consiliul General, 2024` : place.shape === 'sector' ? t`Primăriile, 2012–2024` : t`Primăria, 2012–2024`}
          lede={
            <>
              {t`Candidații la fiecare alegere locală, cu ponderea voturilor valabile.`}{' '}
              <HubInfoNote>{t`Un candidat independent apare cu numele de pe buletin; candidatul unui partid apare cu numele partidului, cum îl dă sursa. Mandatul se stabilește după regulile turului și ale validării: pagina cursei are toate voturile.`}</HubInfoNote>
            </>
          }
        />
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2" data-testid="loc-primaria">
          {place.shape === 'capital'
            ? [ballot('generalMayor2024', t`Primarul general, 2024`, { person: true }), ballot('generalCouncil2024', t`Consiliul General, 2024`)]
            : [
                ...(place.shape === 'sector' ? [ballot('generalMayor2024', t`Primarul general, 2024 (voturile din sector)`, { person: true })] : []),
                ...(['2024', '2020', '2016', '2012'] as const).map((year) => ballot(`mayor${year}`, place.shape === 'sector' ? t`Primarul sectorului, ${year}` : t`Primar, ${year}`, { person: true, top: 4 })),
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
        <HubSectionHead titleId="loc-presedinte" title={t`Președintele, 2019–2025`} lede={t`Fiecare tur, cu voturile de aici. Primul tur din 24 noiembrie 2024 a fost anulat.`} />
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
          {ballot('p2025b', t`2025, turul 2 · 18 mai`, { person: true, top: 2 })}
          {ballot('p2025a', t`2025, turul 1 · 4 mai`, { person: true, top: 5 })}
          {ballot('p2024', t`2024, turul 1 · 24 noiembrie (anulat)`, { person: true, top: 5 })}
          {ballot('p2019b', t`2019, turul 2 · 24 noiembrie`, { person: true, top: 2 })}
        </div>
      </HomeBand>

      <HomeBand id="europarlamentare" labelledBy="loc-europarlamentare">
        <HubSectionHead titleId="loc-europarlamentare" title={t`Parlamentul European, 2019–2024`} lede={t`Voturile de aici pentru fiecare listă. Semnul scurt arată ponderea din 2019.`} />
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
          {ballot('eu2024', t`2024`, { before: { key: 'eu2019', year: '2019' } })}
          {ballot('eu2019', t`2019`)}
        </div>
      </HomeBand>

      <TurnoutBand place={place} turnouts={turnouts} failed={turnoutRead.isError} />
    </div>
  )
}
