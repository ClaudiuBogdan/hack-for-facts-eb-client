import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useLingui } from '@lingui/react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import { Flag, Landmark, ListOrdered, Map as MapIcon, Users, Vote } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { HubWayHome } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import type { ElectionEvent, ElectionEventPage } from '@/schemas/elections-catalog'
import { formatPercent, placeName } from '../../catalog/elections-catalog-text'
import { electionContestsQueryOptions, useElectionResult } from '../../hooks/use-elections-catalog'
import { useAllElectionEvents, useLocalMandates, usePartyResults, useTurnoutDays } from '../../analytics/hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { isKnownLeader, leaderOf, lineLabel, rowShare, total } from '../../analytics/lib/lines'
import type { LocalMandates } from '../../analytics/lib/mandates'
import type { PartyResults } from '../../analytics/lib/parties'
import { specOf } from '../../analytics/lib/turnout-days'
import { analyticsSearch, dayName, latestDays } from '../lib/front-door'
import { LocalBand, ParliamentBand, PresidentBand } from './front-door-bands'
import { AllElectionsBand, StartBand } from './front-door-lists'
import { MapBand } from './front-door-map'
import { ElectionsHeadSearch } from './front-door-search'
import { BandPending } from './front-door-parts'
import { TurnoutBand } from './front-door-turnout'

/**
 * `/alegeri`, the elections front door (owner, 28–30 November 2026; design: `docs/design/elections/pages.md`): a hub
 * like legislation's and the national budget's, built from the shared hub parts. The head (the way home, the
 * headline, the places search, shortcuts, the latest elections and the sources), the pinned bar, three figures,
 * six bands each with one link onward, places to start and the full sources line.
 *
 * The events, the local mandates and the party results arrive rendered by the server when its reads succeed (the
 * route loader): none of them names a person. The turnout days are read in the browser; the president's band and
 * the map read when they come near, the president's ballot names never in the server's HTML.
 */

const SHORTCUT = 'inline-flex min-h-11 items-center text-sm font-medium text-foreground transition-colors hover:text-primary sm:min-h-0'
const SOURCE_LINK = 'font-medium text-foreground underline-offset-4 hover:underline'
const AEP_URL = 'https://www.roaep.ro/'
const BEC_URL = 'https://www.bec.ro/'
const electionsText = (count: number) => plural(count, { one: '# alegere', few: '# alegeri', other: '# de alegeri' })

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

// ───────────────────────────────────────────────────────────── the head ──

/** A day's figure beside its name: the figure and what it is. A dash, never a zero, where the data has none. */
function PanelFigure({ value, label }: { readonly value?: string; readonly label: string }) {
  return (
    <span className="shrink-0 text-right">
      <span className="block font-semibold tabular-nums text-foreground">{value ?? '—'}</span>
      <span className="block text-xs text-muted-foreground">{label}</span>
    </span>
  )
}

const PANEL_PENDING = <span className="mt-1 block h-8 w-16 shrink-0 animate-pulse bg-muted/50" aria-hidden="true" />

/**
 * A national ballot day's figure from the Prezență read: the rate where served, else how many voted, else a dash
 * (a day the series does not hold, such as a local by-election). A read that failed shows no figure: it is not
 * „not in the data".
 */
function DayFigure({ occurrenceKey }: { readonly occurrenceKey: string }) {
  const format = useAnalyticsFormat()
  const days = useTurnoutDays()
  if (days.isPending) return PANEL_PENDING
  if (days.isError) return null
  const day = days.data.find((item) => specOf(item.key).occurrence === occurrenceKey)
  if (day?.rate != null) return <PanelFigure value={format.pct(day.rate)} label={t`prezență`} />
  if (day?.voted != null) {
    const millions = new Intl.NumberFormat(format.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return <PanelFigure value={t`${millions.format(day.voted / 1_000_000)} mil.`} label={t`au votat`} />
  }
  return <PanelFigure label={t`prezență`} />
}

/**
 * A referendum with one contest has one reporting place, which may be a commune: its rate as the API serves it,
 * else how many voted there, else a dash. A read that failed shows no figure.
 */
function SingleReferendumFigure({ occurrenceKey, activatedAt }: { readonly occurrenceKey: string; readonly activatedAt: string }) {
  const { i18n } = useLingui()
  const format = useAnalyticsFormat()
  const contests = useQuery(electionContestsQueryOptions(occurrenceKey, {}, activatedAt))
  const contest = contests.data?.total === 1 && contests.data.items.length === 1 && !contests.data.hasMore ? contests.data.items[0] : undefined
  const result = useElectionResult(contest ? { ...contest, activatedAt } : undefined)
  if (contests.isPending || (contest && result.isPending)) return PANEL_PENDING
  if (contests.isError || result.isError) return null
  const percent = result.data?.participation?.percent
  const place = contest ? placeName(i18n, contest.jurisdiction) : undefined
  if (percent != null) return <PanelFigure value={formatPercent(i18n.locale, percent)} label={place ? t`prezență · ${place}` : t`prezență`} />
  const voted = result.data?.turnout.find((row) => row.measure === 'voted')?.value
  if (voted != null) return <PanelFigure value={format.n(Number(voted))} label={place ? t`au votat · ${place}` : t`au votat`} />
  return <PanelFigure label={place ? t`prezență · ${place}` : t`prezență`} />
}

/** The latest ballot days, one per election, each a link to its election on that day. */
export function LatestPanel({ events }: { readonly events: readonly ElectionEvent[] }) {
  const format = useAnalyticsFormat()
  const date = new Intl.DateTimeFormat(format.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const day = (iso: string) => date.format(new Date(`${iso}T00:00:00Z`))
  return (
    <div className="border bg-background p-5 shadow-sm sm:p-6" data-testid="alegeri-ultimele">
      <h2 className="text-sm font-semibold tracking-tight">{t`Ultimele alegeri`}</h2>
      <ul className="mt-4 divide-y">
        {latestDays(events, 4).map(({ event, occurrence, round }) => (
          <li key={event.eventKey}>
            <Link
              to="/alegeri/$electionKey"
              params={{ electionKey: event.eventKey }}
              search={{ data: occurrence.ballotDate, functie: undefined, total: undefined, zona: undefined, arie: undefined, judet: undefined, pagina: undefined }}
              className="group flex items-baseline justify-between gap-4 py-3 text-sm"
            >
              <span className="min-w-0">
                <span className="block font-medium text-foreground group-hover:underline group-hover:underline-offset-4">{dayName(event.family, event.year, round)}</span>
                <span className="block text-xs text-muted-foreground">
                  {day(occurrence.ballotDate)}
                  {occurrence.ballotEndDate ? ` – ${day(occurrence.ballotEndDate)}` : ''}
                  {occurrence.status === 'annulled' ? ` · ${t`anulate`}` : ''}
                </span>
              </span>
              {event.family === 'referendum' && occurrence.offices.length === 1 && occurrence.offices[0]?.contests === 1 ? (
                <SingleReferendumFigure occurrenceKey={occurrence.occurrenceKey} activatedAt={event.publication.activatedAt} />
              ) : (
                <DayFigure occurrenceKey={occurrence.occurrenceKey} />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The head's few words of sources, as the national budget's head says its own: the publishers, each a link. */
function HeadSources({ className }: { readonly className?: string }) {
  return (
    <p className={cn('text-sm text-muted-foreground', className)} data-testid="alegeri-surse-cap">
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

function Head({ events, failed }: { readonly events: ElectionEventPage | undefined; readonly failed: boolean }) {
  return (
    <section className="relative border-b">
      <TwoLayerLattice idPrefix="alegeri" />
      <RuledFrame marker="hero" className="py-12 sm:py-16 lg:py-20">
        <CornerTicks />
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-8 lg:pb-10">
          <div className="min-w-0 lg:col-span-7">
            <HubWayHome here={t`Alegeri`} />
            {/* The landing's headline: extra-bold, tight, the words given back their gaps, the lines apart enough for „â". */}
            <h1 className="mt-6 text-[2.75rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-6xl lg:text-7xl">
              <Trans>
                Cum a votat
                <br />
                România
              </Trans>
            </h1>
            <p className="mt-5 max-w-[46ch] text-balance text-lg leading-relaxed tracking-normal text-muted-foreground sm:text-xl">
              {t`Voturile, mandatele și prezența la alegerile publicate, pe județe și localități.`}
            </p>
            <div className="mt-6 sm:mt-7">
              <ElectionsHeadSearch />
            </div>
            <nav aria-label={t`Scurtături`} className="mt-4 flex flex-wrap items-baseline gap-x-4 sm:gap-x-5 sm:gap-y-1.5">
              <span className="basis-full text-sm text-muted-foreground sm:basis-auto">{t`Sau mergi direct la`}</span>
              <Link to="/alegeri/analize" search={analyticsSearch() as never} className={SHORTCUT}>
                {t`Analize`}
              </Link>
              <a href="#harta" className={SHORTCUT}>
                {t`Harta`}
              </a>
              <a href="#toate" className={SHORTCUT}>
                {t`Toate alegerile`}
              </a>
            </nav>
          </div>
          <div className="min-w-0 lg:col-span-5">
            {events?.items.length ? (
              <LatestPanel events={events.items} />
            ) : failed ? (
              <p className="border bg-background p-5 text-sm text-muted-foreground sm:p-6">{t`Nu am putut citi lista alegerilor. Reîncearcă peste câteva secunde.`}</p>
            ) : (
              <BandPending className="mt-0 min-h-72 border">{t`Aici apar ultimele alegeri, cu prezența la fiecare.`}</BandPending>
            )}
          </div>
          {/* The sources close the head: under the panel on a phone; from a wide screen, at the head's foot. */}
          <HeadSources className="min-w-0 lg:absolute lg:inset-x-8 lg:bottom-6" />
        </div>
        <span className="absolute inset-x-0 top-full z-30 mt-px" aria-hidden="true">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}

// ───────────────────────────────────────────────────────────── figures ──

/** Three figures, each from a read the server renders; one the data cannot give is left out, never shown as 0. */
function Figures({ events, mandates, parties }: { readonly events?: readonly ElectionEvent[]; readonly mandates?: LocalMandates; readonly parties?: PartyResults }) {
  const format = useAnalyticsFormat()
  const link = (hash: string) => (label: ReactNode, className: string) => (
    <a href={`#${hash}`} className={className}>
      {label}
    </a>
  )
  const years = (events ?? []).map((event) => event.year)
  const chamber = parties?.c2024
  const first = chamber ? leaderOf(chamber.votes) : null
  const share = chamber && isKnownLeader(first) ? rowShare(first, chamber.whole) : null
  const facts: HubFact[] = [
    ...(events?.length
      ? [
          {
            key: 'zile',
            value: events.reduce((sum, event) => sum + event.occurrences.length, 0),
            digits: 0,
            label: t`Zile de vot publicate`,
            note: `${electionsText(events.length)}, ${Math.min(...years)}–${Math.max(...years)}`,
            link: link('toate'),
          },
        ]
      : []),
    ...(mandates?.mayors
      ? [{ key: 'primari', value: total(mandates.mayors), digits: 0, label: t`Mandate de primar, 9 iunie 2024`, note: mandates.includesAnnulledMayorContest ? t`include scrutinul anulat din Costinești` : t`repartizarea finală`, link: link('primarii') }]
      : []),
    ...(isKnownLeader(first) && share !== null
      ? [{ key: 'camera', value: 100 * share.value, digits: 2, unit: '%', label: t`${lineLabel(first.line)}, cele mai multe voturi la Cameră`, note: t`parlamentare 2024`, link: link('parlament') }]
      : []),
  ]
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow="down" />
}

// ───────────────────────────────────────────────────────────── the foot ──

/** The page's full sources line, closing it as legislation's does: the publishers, what the data spans, the last publication. */
function PageSources({ events }: { readonly events: readonly ElectionEvent[] | undefined }) {
  const format = useAnalyticsFormat()
  const latest = events?.map((event) => event.publication.activatedAt).sort().reverse()[0]
  const years = events?.map((event) => event.year) ?? []
  const date = new Intl.DateTimeFormat(format.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bucharest' })
  return (
    <footer className="border-b bg-muted/20">
      <RuledFrame className="py-6">
        <p className="text-sm leading-relaxed text-muted-foreground" data-testid="alegeri-surse">
          <span className="mr-3 font-medium text-foreground">{t`Surse`}</span>
          <a href={AEP_URL} target="_blank" rel="noreferrer" className={SOURCE_LINK}>
            {t`Autoritatea Electorală Permanentă`}
          </a>
          {' · '}
          <a href={BEC_URL} target="_blank" rel="noreferrer" className={SOURCE_LINK}>
            {t`Biroul Electoral Central`}
          </a>
          {years.length ? ` · ${electionsText(years.length)}, ${Math.min(...years)}–${Math.max(...years)}` : null}
          {latest ? ` · ${t`Ultima publicare în platformă: ${date.format(new Date(latest))}`}` : null}
        </p>
      </RuledFrame>
    </footer>
  )
}

// ───────────────────────────────────────────────────────────── the page ──

export function ElectionsFrontDoorPage({
  initialEvents,
  initialMandates,
  initialParties,
}: {
  readonly initialEvents?: ElectionEventPage
  readonly initialMandates?: LocalMandates
  readonly initialParties?: PartyResults
}) {
  const events = useAllElectionEvents(initialEvents)
  const mandates = useLocalMandates(initialMandates)
  const parties = usePartyResults(true, initialParties)
  const items = events.data?.items
  // Each figure waits only for its own read: a failed one leaves its tile out, never the others.
  const figuresPending = events.isPending && mandates.isPending && parties.isPending
  return (
    // `ss03`: Inter's round commas and quotes, as on the landing and the other hubs.
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <Head events={events.data} failed={events.isError} />
      <HomeSectionNav title={t`Alegeri`} sections={sections()} />
      <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
        <RuledFrame>
          {figuresPending ? (
            <BandPending className="mt-0 min-h-36">{t`Aici apar zilele de vot, mandatele de primar și partidul cu cele mai multe voturi la Cameră.`}</BandPending>
          ) : (
            <Figures {...(items ? { events: items } : {})} {...(mandates.data ? { mandates: mandates.data } : {})} {...(parties.data ? { parties: parties.data } : {})} />
          )}
        </RuledFrame>
      </section>
      <ParliamentBand {...(initialParties ? { initial: initialParties } : {})} />
      <LocalBand {...(initialMandates ? { initial: initialMandates } : {})} />
      <PresidentBand events={items ?? []} />
      <MapBand {...(initialMandates ? { initialMandates } : {})} />
      <TurnoutBand />
      <AllElectionsBand events={items} pending={events.isPending} complete={!events.data?.hasMore && items?.length === events.data?.total} />
      <StartBand />
      <PageSources events={items} />
    </div>
  )
}
