import { useIssueDescriptionMap } from '../../hooks/use-issue-descriptions'
import { useLingui } from '@lingui/react'
import { hartaHeading, isReferendumBallot } from '../lib/map-ballots'
import { Fragment, useEffect, useLayoutEffect, useId, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { NotesMarker, ShareIcon } from '@/features/national-budget/analytics/components/analytics-parts'
import { ROMANIA_COUNTIES, countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import { DEFAULT_MAYORALTY_PAIR, ELECTIONS_ANALYTICS_DEFAULT_VIEW, type ElectionsAnalyticsSearch, type ElectionsAnalyticsView, type ElectionsCurseYear, type ElectionsReferendumKey } from '@/schemas/elections-search'
import { useAllElectionEvents, useCountyTurnout, useLocalMandates, useMapCounties, useMayoralties, useMayoraltyEditions, usePartyHistory, usePartyResults, usePlaceTurnout, usePresidentMap, useReferendumCounties, useReferendums, useTurnoutDays } from '../hooks/use-elections-analytics'
import { formatIsoDate } from '../../catalog/elections-catalog-text'
import { useInView } from 'react-intersection-observer'
import { MAYORALTY_YEARS } from '../lib/mayoralties'
import { countedOutside, mayoraltyRanking } from '../lib/mayoralty-ranking'
import { MayoraltyRankingTable } from './mayoralty-ranking'
import { stateOf } from './harta-shared'
import { partideNotes } from '../lib/partide-notes'
import { prezentaNotes } from '../lib/prezenta-notes'
import { PrezentaFigures, PrezentaSection } from './prezenta-view'
import { ReferendumPicker, ReferendumSection } from './referendum-view'
import { referendumNotes } from '../lib/referendum-notes'
import { curseYearLabel } from '../lib/curse-notes'
import { DEFAULT_REFERENDUM, REFERENDUM_MAP_KEYS, REFERENDUM_QUESTIONS, referendumDaysOf, referendumSources } from '../lib/referendums'
import { PartideFigures, PartideSection } from './partide-view'
import { sectionId, viewSpec, viewSpecs, type SectionSpec } from '../lib/analytics-views'
import type { LocalMandates } from '../lib/mandates'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { SectionPending } from './analytics-charts'
import { curseNotes } from '../lib/curse-notes'
import { mandateNotes } from '../lib/mandate-notes'
import { CurseFigures, CurseSection } from './curse-view'
import { MandateFigures, MandateSection, type SectionLink } from './mandate-view'
import { HartaSection } from './harta-view'
import { localitySection, useHartaLocalities, type HartaLocalities, type MapChoice } from '../hooks/use-harta-localities'
import { DEFAULT_MAP_BALLOT, isPresidentBallot } from '../lib/party-map'
import { hartaNotes } from '../lib/harta-notes'

/**
 * `/alegeri/analize` in the national budget's analysis head (owner,
 * 2026-11-28): the question as the headline over the lattice, a row of
 * controls under it with the one notes marker, a pinned bar of the five
 * views, and each view's sections stacked under a jump row. Every section is
 * listed from the first release; one not drawn yet says what it will draw.
 * The address holds the view, the section and the county.
 */

const PHRASE = 'cursor-pointer underline decoration-muted-foreground/35 decoration-dotted decoration-2 underline-offset-[0.18em] transition-colors hover:decoration-foreground'
const LINK = 'inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground sm:min-h-0'
const SEP = (
  <span aria-hidden="true" className="mx-2 text-muted-foreground/50">
    /
  </span>
)
/** The views that read a county: the others answer for the country, and the head says nothing of one. */
const COUNTY_VIEWS: readonly ElectionsAnalyticsView[] = ['mandate', 'curse', 'prezenta', 'harta']
/**
 * The county views that also answer for the whole country; the others read one county at a time (Curse, owner
 * 2026-11-28). Prezență and Hartă answer for the country and read a county's localities (owner, 2026-11-29).
 */
const COUNTRY_VIEWS: readonly ElectionsAnalyticsView[] = ['mandate', 'prezenta', 'harta']
const COUNTIES = [...ROMANIA_COUNTIES].sort((a, b) => a.nameRo.localeCompare(b.nameRo, 'ro'))

/** The way site-wide keys travel: the language only. */
const siteKeys = (previous: Record<string, unknown>) => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})

/** The section a reader is in: a line a quarter of the way down the screen (the national budget's rule). */
function useActiveSection(ids: readonly string[]): string | null {
  const [active, setActive] = useState<string | null>(null)
  const key = ids.join(' ')
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setActive((was) => (entry.isIntersecting ? entry.target.id : was === entry.target.id ? null : was))
      },
      { rootMargin: '-25% 0px -74% 0px' },
    )
    for (const id of key.split(' ')) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [key])
  return active
}

const scrollToSection = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' })

/** The elections a view draws, by event key, each named as the sources line names it. */
function sourcesOf(view: ElectionsAnalyticsView, curseYear: ElectionsCurseYear, locale: string): readonly (readonly [string, string])[] {
  const of = (family: string, name: (year: string) => string, years: readonly string[]) => years.map((year) => [`ro:${family}:${year}`, name(year)] as const)
  const parliament = (years: readonly string[]) => of('parliamentary', (year) => t`parlamentare ${year}`, years)
  const european = (years: readonly string[]) => of('european', (year) => t`europarlamentare ${year}`, years)
  const presidential = (years: readonly string[]) => of('presidential', (year) => t`prezidențiale ${year}`, years)
  const local = of('local', (year) => t`locale ${year}`, view === 'partide' ? MAYORALTY_YEARS : view === 'mandate' ? ['2016', '2020', '2024'] : ['2024'])
  const europe = european(['2007', '2009', '2014', '2019', '2024'])
  if (view === 'partide') return [...parliament(['1992', '1996', '2000', '2004', '2008', '2012', '2016', '2020', '2024']), ...europe, ...local]
  if (view === 'prezenta')
    return [
      ...presidential(['1990', '1992', '1996', '2000', '2004', '2009', '2014', '2019', '2024', '2025']),
      ...europe,
      ...parliament(['1990', '1992', '1996', '2000', '2004', '2008', '2012', '2016', '2020', '2024']),
      ...local,
    ]
  if (view === 'harta')
    return [
      ...parliament(['2012', '2020', '2024']),
      ...europe,
      ...of('local', (year) => t`locale ${year}`, ['2004', '2012', '2016', '2020', '2024']),
      ...presidential(['2000', '2014', '2019', '2024', '2025']),
      ...referendumSources().filter(([key]) => key !== 'ro:referendum:1991').map(([key, day]) => [key, t`referendum din ${formatIsoDate(locale, day)}`] as const),
    ]
  if (view === 'curse') return [[`ro:local:${String(curseYear).slice(0, 4)}`, t`locale ${curseYearLabel(curseYear)}`] as const]
  if (view === 'referendum') return referendumSources().map(([event, day]) => [event, t`referendum din ${formatIsoDate(locale, day)}`])
  return local
}

/**
 * The bar's long names with soft hyphens (U+00AD): a phone's six columns break them at a syllable with a hyphen. The
 * browsers' own Romanian hyphenation is not everywhere, so the two names too long for a column carry their breaks.
 */
const SYLLABLES: Readonly<Record<string, string>> = { Referendumuri: 'Referen\u00addumuri', Referendums: 'Referen\u00addums' }
const syllables = (label: string) => SYLLABLES[label] ?? label

/** The day each election the view draws was published on the platform, the elections of one day named together. */
function SourcesLine({ view, curseYear }: { readonly view: ElectionsAnalyticsView; readonly curseYear: ElectionsCurseYear }) {
  const events = useAllElectionEvents()
  const { locale } = useAnalyticsFormat()
  // In the reader's language, dated in Romania's zone: the same on the server and in any browser.
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bucharest' })
  const sources = sourcesOf(view, curseYear, locale)
  const byDay = new Map<string, string[]>()
  for (const [key, name] of sources) {
    const at = events.data?.items.find((event) => event.eventKey === key)?.publication?.activatedAt
    if (!at) continue
    const day = date.format(new Date(at))
    byDay.set(day, [...(byDay.get(day) ?? []), name])
  }
  const days = [...byDay]
  const only = days[0]
  // One election: named, so a year chosen on Curse says which year the figures are.
  if (sources.length === 1 && only) return <p className="text-sm text-muted-foreground">{t`Surse: rezultatele oficiale (${only[1].join(', ')}), publicate în platformă pe ${only[0]}.`}</p>
  if (days.length === 0) return <p className="text-sm text-muted-foreground">{t`Surse: rezultatele oficiale.`}</p>
  const list = days.map(([day, names]) => t`${names.join(', ')} pe ${day}`).join('; ')
  return <p className="text-sm text-muted-foreground">{t`Surse: rezultatele oficiale, publicate în platformă: ${list}.`}</p>
}

function CountyPicker({
  id,
  judet,
  country,
  onChange,
}: {
  readonly id: string
  readonly judet: string | undefined
  /** Whether the view answers for the whole country too; otherwise the empty choice asks for a county. */
  readonly country: boolean
  readonly onChange: (code: string | undefined) => void
}) {
  return (
    <select
      id={id}
      value={judet ?? ''}
      onChange={(event) => onChange(event.target.value || undefined)}
      className="h-11 rounded-md border bg-background px-2 text-base text-foreground sm:h-9 sm:text-sm"
      aria-label={t`Județul`}
    >
      <option value="">{country ? t`Toată țara` : t`Alege un județ`}</option>
      {COUNTIES.map((county) => (
        <option key={county.code} value={county.code}>
          {county.nameRo}
        </option>
      ))}
    </select>
  )
}

function Head({
  view,
  question,
  election,
  judet,
  notes,
  onJudet,
}: {
  readonly view: ElectionsAnalyticsView
  readonly judet: string | undefined
  readonly question: string
  readonly election?: string
  readonly notes: { readonly alerts: readonly string[]; readonly facts: readonly string[] } | null
  readonly onJudet: (code: string | undefined) => void
}) {
  const pickerId = useId()
  const byCounty = COUNTY_VIEWS.includes(view)
  const country = COUNTRY_VIEWS.includes(view)
  return (
    <section className="relative border-b" aria-labelledby="alegeri-analize-titlu">
      <TwoLayerLattice idPrefix="alegeri-analize" />
      <RuledFrame className="py-10 sm:py-12 lg:py-14">
        <CornerTicks />
        <nav aria-label={t`Ești aici`} className="text-sm text-muted-foreground">
          <Link to="/" search={siteKeys as never} className="-my-3 inline-block py-3 transition-colors hover:text-foreground">
            {t`Acasă`}
          </Link>
          {SEP}
          <Link to="/alegeri" search={siteKeys as never} className="-my-3 inline-block py-3 transition-colors hover:text-foreground">
            {t`Alegeri`}
          </Link>
          {SEP}
          <span className="text-foreground">{t`Analize`}</span>
        </nav>
        <h1 id="alegeri-analize-titlu" className="mt-6 max-w-5xl text-[clamp(2rem,6vw,3.75rem)] font-extrabold leading-[1.02] tracking-tighter text-foreground sm:mt-8">
          {question}
          {byCounty ? (
            <>
              ,{' '}
              <label htmlFor={pickerId} className={PHRASE}>
                {judet === 'B' ? t`în București` : judet ? t`în județul ${countyNameRo(judet) ?? judet}` : country ? t`în toată țara` : t`într-un județ`}
              </label>
            </>
          ) : null}
          {election ? ` · ${election}` : null}
        </h1>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
          {byCounty ? <CountyPicker id={pickerId} judet={judet} country={country} onChange={onJudet} /> : null}
          <ShareIcon className={cn(LINK, 'size-11 justify-center sm:size-auto')} />
          {notes ? <NotesMarker alerts={notes.alerts} facts={notes.facts} /> : null}
        </div>
        <span className="absolute inset-x-0 top-full z-30 mt-px">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}

function Bar({
  view,
  search,
  active,
  onSection,
}: {
  readonly view: ElectionsAnalyticsView
  readonly search: ElectionsAnalyticsSearch
  readonly active: string | null
  readonly onSection: (section: string) => void
}) {
  const spec = viewSpec(view, search.judet)
  // Under the sidebar (z-40), which widens over the page on hover.
  return (
    <div className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
      <nav aria-label={t`Ce citești`}>
        <RuledFrame className="py-0">
          <ol className="grid grid-cols-6 sm:flex sm:gap-6">
            {viewSpecs().map((item) => {
              const current = item.key === view
              // A real link (the SEO session, 2026-11-29): a crawler or an agent reaches every view; each stays noindex.
              // Every page key written: the view, no section, the county kept; the map's election and party only on Hartă.
              const map = item.key === 'harta'
              return (
                <li key={item.key}>
                  <Link
                    to="/alegeri/analize"
                    search={
                      ((previous: Record<string, unknown>) => ({
                        ...previous,
                        tip: item.key,
                        dupa: undefined,
                        judet: search.judet,
                        raspuns: map ? search.raspuns : undefined,
                        intindere: map ? search.intindere : undefined,
                        nivel: map ? search.nivel : undefined,
                        scrutin: map ? search.scrutin : undefined,
                        pereche: map ? search.pereche : undefined,
                        alegere: map ? search.alegere : undefined,
                        partid: map ? search.partid : undefined,
                        candidat: map ? search.candidat : undefined,
                        referendum: item.key === 'referendum' ? search.referendum : undefined,
                        an: item.key === 'curse' || (map && current) ? search.an : undefined,
                      })) as never
                    }
                    resetScroll={false}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'flex h-full min-h-11 w-full flex-col items-center gap-1 border-b-2 py-2 text-center text-[0.6875rem] leading-tight transition-colors sm:w-auto sm:flex-row sm:gap-2 sm:py-0 sm:text-sm',
                      current ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <item.icon className={cn('size-4 shrink-0', current && 'text-primary')} aria-hidden="true" />
                    {/* Six views on a phone: a long name breaks at a syllable, hyphenated, rather than run into its neighbour. */}
                    <span className="w-full min-w-0 hyphens-manual sm:w-auto">{syllables(item.label)}</span>
                  </Link>
                </li>
              )
            })}
          </ol>
        </RuledFrame>
      </nav>
      <nav aria-label={t`Secțiunile vederii`} className="border-t">
        <RuledFrame className="py-0">
          <ol className="-mx-2.5 flex overflow-x-auto">
            {spec.sections.map((section) => {
              const id = sectionId(view, section.key)
              return (
                <li key={section.key} className="shrink-0">
                  <SectionLinkTo
                    search={search}
                    section={section.key}
                    onSection={onSection}
                    current={active === id}
                    className={cn(
                      'relative inline-flex h-10 items-center gap-1.5 px-2.5 text-sm transition-colors hover:text-foreground',
                      'after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:bg-primary after:opacity-0',
                      active === id ? 'text-foreground after:opacity-100' : 'text-muted-foreground',
                    )}
                  >
                    {section.label}
                  </SectionLinkTo>
                </li>
              )
            })}
          </ol>
        </RuledFrame>
      </nav>
    </div>
  )
}

/**
 * A link to a section of the current view: the address with every page key and `dupa` set to it, so the link
 * shared or opened in a new tab lands on the section; the page scrolls by `dupa` alone (no hash beside it).
 */
function SectionLinkTo({
  search,
  section,
  onSection,
  current = false,
  className,
  children,
}: {
  readonly search: ElectionsAnalyticsSearch
  readonly section: string
  readonly onSection: (section: string) => void
  readonly current?: boolean
  readonly className: string
  readonly children: ReactNode
}) {
  return (
    <Link
      to="/alegeri/analize"
      search={((previous: Record<string, unknown>) => ({ ...previous, tip: search.tip, judet: search.judet, dupa: section })) as never}
      replace
      resetScroll={false}
      onClick={() => onSection(section)}
      aria-current={current ? 'location' : undefined}
      className={className}
    >
      {children}
    </Link>
  )
}

function SectionBody({
  view,
  section,
  judet,
  initial,
  choice,
  local,
  onChoice,
  onJudet,
  referendum,
  curseYear,
}: {
  readonly view: ElectionsAnalyticsView
  readonly section: SectionSpec
  readonly judet: string | undefined
  readonly initial: LocalMandates | undefined
  readonly local: HartaLocalities
  readonly choice: MapChoice
  readonly onChoice: (next: MapChoice) => void
  readonly onJudet: (code: string | undefined) => void
  readonly referendum: ElectionsReferendumKey | undefined
  readonly curseYear: ElectionsCurseYear
}) {
  if (section.state !== 'drawn') return <SectionPending state={section.state}>{section.note}</SectionPending>
  const body: ReactNode =
    view === 'mandate' ? (
      <MandateSection section={section.key} chosen={choice.dupa === section.key} judet={judet} initial={initial} onJudet={onJudet} />
    ) : view === 'curse' ? (
      <CurseSection section={section.key} judet={judet} year={curseYear} />
    ) : view === 'partide' ? (
      <PartideSection section={section.key} />
    ) : view === 'prezenta' ? (
      <PrezentaSection section={section.key} judet={judet} onJudet={onJudet} />
    ) : view === 'harta' ? (
      <HartaSection section={section.key} judet={judet} choice={choice} local={local} onChoice={onChoice} />
    ) : view === 'referendum' ? (
      <ReferendumSection section={section.key} referendum={referendum} />
    ) : null
  return (
    <>
      {body}
      {section.note && !(view === 'harta' && localitySection(choice, section.key)) ? <p className="mt-4 text-sm text-muted-foreground">{section.note}</p> : null}
    </>
  )
}

export function ElectionsAnalyticsPage({
  search,
  onSearchChange,
  initialMandates,
}: {
  readonly search: ElectionsAnalyticsSearch
  readonly onSearchChange: (next: ElectionsAnalyticsSearch) => void
  readonly initialMandates?: LocalMandates
}) {
  const { locale } = useAnalyticsFormat()
  const view = search.tip ?? ELECTIONS_ANALYTICS_DEFAULT_VIEW
  const judet = COUNTY_VIEWS.includes(view) ? search.judet : undefined
  const parties = usePartyResults(view === 'partide')
  const partyHistory = usePartyHistory(view === 'partide')
  // While the Partide sections above are skeletons the Clasament sits higher than it will, and `triggerOnce` latches:
  // its observer waits for their reads to settle, then fires when it is on screen.
  const aboveSettled = view === 'partide' && !parties.isPending && !partyHistory.isPending
  const { ref: rankingRef, inView } = useInView({ rootMargin: '0px', triggerOnce: true, skip: !aboveSettled })
  const readRanking = view === 'partide' && (search.dupa === 'clasament' || inView)
  // The Clasament reads the mandates only for the 2024 published-vs-counted note: they never gate its table.
  const mandates = useLocalMandates(initialMandates, view === 'mandate' || readRanking)
  const editions = useMayoraltyEditions(readRanking ? MAYORALTY_YEARS : [])
  const resolved = editions.flatMap(query => query.data ? [query.data] : [])
  const ranking = resolved.length === MAYORALTY_YEARS.length ? mayoraltyRanking({ editions: resolved }) : undefined
  const latest = resolved[MAYORALTY_YEARS.indexOf('2024')]
  // The Prezență notes read the flags of every figure the view shows: the days, the counties and the chosen county's localities.
  const days = useTurnoutDays(view === 'prezenta')
  const countyTurnout = useCountyTurnout(view === 'prezenta' || view === 'harta')
  const placeTurnout = usePlaceTurnout(view === 'prezenta' ? judet : undefined)
  const choice: MapChoice = { dupa: search.dupa, raspuns: search.raspuns, intindere: search.intindere, nivel: search.nivel, scrutin: search.scrutin, an: search.an, pereche: search.pereche, alegere: search.alegere, partid: search.partid, candidat: search.candidat }
  // The Hartă notes read every figure its maps draw: the same reads as the sections, from the cache.
  const harta = view === 'harta'
  const mayoralties = useMayoralties(choice.pereche ?? DEFAULT_MAYORALTY_PAIR, judet, harta).data
  const mapBallot = choice.alegere ?? DEFAULT_MAP_BALLOT
  const spec = viewSpec(view, judet, harta ? mapBallot : undefined)
  const mapCounties = useMapCounties(harta && !isPresidentBallot(mapBallot) && !isReferendumBallot(mapBallot) ? mapBallot : undefined).data
  const presidentMap = usePresidentMap(harta && isPresidentBallot(mapBallot) ? mapBallot : undefined).data
  // The Referendumuri notes read the questions and the chosen question's counties, from the cache the sections fill.
  const referendums = useReferendums(view === 'referendum').data
  const referendumEvents = useAllElectionEvents()
  const referendumDays = referendums
    ? referendumDaysOf(referendums, (occurrence) => referendumEvents.data?.items.flatMap((event) => event.occurrences).find((item) => item.occurrenceKey === occurrence)?.referendumValidity ?? null)
    : undefined
  const chosenReferendum = search.referendum && REFERENDUM_MAP_KEYS.includes(search.referendum) ? search.referendum : DEFAULT_REFERENDUM
  const referendumCounties = useReferendumCounties(view === 'referendum' ? chosenReferendum : undefined).data?.counties
  const chamber2020 = useMapCounties(harta ? 'c2020' : undefined).data
  const chamber2024 = useMapCounties(harta ? 'c2024' : undefined).data
  const local = useHartaLocalities(choice, judet, harta, mapCounties, presidentMap)
  const tables = [local.power.data, local.turnout.data, local.gap.data]
  const issues = {
    mandate: (judet ? mandates.data?.counties.find(row => row.code === judet)?.issues : mandates.data?.issues) ?? [],
    partide: Object.values({ ...partyHistory.data, ...parties.data }).flatMap(ballot => ballot?.issues ?? []),
    prezenta: [...(days.data ?? []).flatMap(day => day.issues), ...(countyTurnout.data?.issues ?? []), ...(placeTurnout.data?.issues ?? [])],
    harta: [...(mayoralties?.issues ?? []), ...tables.flatMap(table => table ? [...table.qualityDefaults, ...table.qualityExceptions.map(row => row.quality)].flatMap(q => q.issues) : [])],
    referendum: [...Object.values(referendums ?? {}).flatMap(result => result?.turnout?.flatMap(row => row.issues) ?? []), ...(referendumCounties ?? []).flatMap(county => county.issues ?? [])],
    curse: [],
  }
  const descriptions = useIssueDescriptionMap(issues[view])
  const notes =
    view === 'mandate'
      ? mandateNotes(mandates.data, judet)
      : view === 'curse'
        ? curseNotes(search.an ?? 2024)
        : view === 'partide'
          ? partideNotes(parties.data, partyHistory.data, {
              note: spec.sections.find(section => section.key === 'clasament')?.note,
              // Compared on the published scope: the counties the centralisation leaves out are left out of the count too.
              counted: ranking && latest ? countedOutside({ edition: latest, counties: mandates.data?.mayorMissing ?? [] }) : undefined,
              published: mandates.data?.mayors, missing: mandates.data?.mayorMissing, locale,
            })
          : view === 'prezenta'
            ? prezentaNotes(days.data, countyTurnout.data, placeTurnout.data)
            : view === 'harta'
              ? hartaNotes({
                  maps: [mapCounties, chamber2020, chamber2024],
                  tables,
                  keyless: local.keyless,
                  gapYear: local.showGap ? local.year : undefined,
                  ...(countyTurnout.data ? { turnout: countyTurnout.data } : {}),
                  ...(presidentMap ? { president: presidentMap } : {}),
                })
              : view === 'referendum'
                ? referendumNotes(referendumDays, referendumCounties)
                : null
  const { i18n } = useLingui()
  const heading = harta ? hartaHeading(search) : undefined
  const election = heading ? (heading.comparison ? undefined : i18n._(heading.message))
    : view === 'curse' ? t`locale ${curseYearLabel(search.an ?? 2024)}`
    : view === 'referendum' && search.referendum ? formatIsoDate(locale, REFERENDUM_QUESTIONS[chosenReferendum].day) : undefined
  const question = heading?.comparison ? i18n._(heading.message)
    : harta && localitySection(choice, 'prezenta') ? t`Prezența pe localități`
    : harta && localitySection(choice, 'diferente') ? t`Diferența dintre primii doi la primărie`
    : harta && isReferendumBallot(mapBallot) ? t`Cum au răspuns alegătorii la referendum`
    : harta && isPresidentBallot(mapBallot) ? t`Unde e puternic un candidat` : spec.question
  const active = useActiveSection(spec.sections.map((section) => sectionId(view, section.key)))
  const onJudet = (code: string | undefined) => onSearchChange({ ...search, judet: code, intindere: !code && choice.nivel === 'localitati' ? 'tara' : undefined })
  const onChoice = (next: MapChoice) => onSearchChange({ ...search, ...next })
  const onReferendum = (key: ElectionsReferendumKey) => onSearchChange({ ...search, referendum: key })

  // A shared address names its section: the page opens on it, once the sections are laid out.
  const { dupa } = search
  useLayoutEffect(() => {
    if (dupa) scrollToSection(sectionId(view, dupa))
  }, [view, dupa])
  // The same section again: the address doesn't change, so the page scrolls here.
  const onSection = (section: string) => {
    if (section === dupa) scrollToSection(sectionId(view, section))
  }
  const sectionLink: SectionLink = (section) =>
    function FigureLink(label: ReactNode, className: string) {
      return (
        <SectionLinkTo search={search} section={section} onSection={onSection} className={className}>
          {label}
        </SectionLinkTo>
      )
    }

  return (
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <Head view={view} question={question} election={election} judet={judet} notes={notes && { ...notes, facts: [...new Set([...descriptions.values(), ...notes.facts])] }} onJudet={onJudet} />
      <Bar view={view} search={search} active={active} onSection={onSection} />
      {view !== 'harta' && view !== 'referendum' ? (
        <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
          <RuledFrame>
            {view === 'mandate' ? (
              <MandateFigures judet={judet} initial={initialMandates} sectionLink={sectionLink} />
            ) : view === 'curse' ? (
              <CurseFigures judet={judet} year={search.an ?? 2024} sectionLink={sectionLink} onJudet={onJudet} onYear={(an) => onSearchChange({ ...search, an })} />
            ) : view === 'partide' ? (
              <PartideFigures sectionLink={sectionLink} />
            ) : (
              <PrezentaFigures sectionLink={sectionLink} />
            )}
          </RuledFrame>
        </section>
      ) : null}
      {spec.sections.map((section) => {
        const id = sectionId(view, section.key)
        const isRanking = view === 'partide' && section.key === 'clasament'
        return (
          <Fragment key={id}>
            {/* Referendumuri: one question picker, above the map and the turnout it switches. */}
            {view === 'referendum' && section.key === 'harta' ? (
              <section className="border-b bg-muted/20" aria-label={t`Întrebarea`}>
                <RuledFrame className="py-6">
                  <ReferendumPicker referendum={search.referendum} onReferendum={onReferendum} />
                </RuledFrame>
              </section>
            ) : null}
            <section ref={isRanking ? rankingRef : undefined} id={id} className="scroll-mt-28 border-b" aria-labelledby={`${id}-titlu`}>
              <RuledFrame className="py-12 sm:py-16">
                <h2 id={`${id}-titlu`} tabIndex={harta && (section.key === 'putere' || section.key === 'primarii') ? -1 : undefined} className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  {section.title}
                </h2>
                <div className="mt-8">
                  {isRanking
                    ? stateOf(editions, t`Nu am putut citi rezultatele pentru primării.`) ?? (ranking ? <MayoraltyRankingTable ranking={ranking} labelledBy={`${id}-titlu`} /> : <div className="h-64 animate-pulse bg-muted/30" aria-hidden="true" />)
                    : <SectionBody view={view} section={section} judet={judet} initial={initialMandates} choice={choice} local={{ ...local, issueDescriptions: descriptions }} onChoice={onChoice} onJudet={onJudet} referendum={search.referendum} curseYear={search.an ?? 2024} />}
                </div>
              </RuledFrame>
            </section>
          </Fragment>
        )
      })}
      <footer className="bg-muted/20">
        <RuledFrame className="py-6">
          <SourcesLine view={view} curseYear={search.an ?? 2024} />
        </RuledFrame>
      </footer>
    </div>
  )
}
